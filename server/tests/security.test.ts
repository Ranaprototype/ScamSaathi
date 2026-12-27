import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_ALLOWED_ORIGIN,
  TEST_API_KEY,
  TEST_MESSAGE,
  makeTestConfig,
  postJson,
  sarvamSuccessBody,
  startMockSarvam,
  startTestApp,
} from './helpers.js';

function okHandler(_req: unknown, res: import('node:http').ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(sarvamSuccessBody());
}

test('CORS allows configured origins, handles preflight, and rejects disallowed origins', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const allowed = await postJson(
    `${app.baseUrl}/api/ai/analyze-message`,
    { message: TEST_MESSAGE, language: 'auto', consent: true },
    { headers: { Origin: TEST_ALLOWED_ORIGIN } },
  );
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('access-control-allow-origin'), TEST_ALLOWED_ORIGIN);
  assert.equal(allowed.headers.get('vary'), 'Origin');

  const preflight = await fetch(`${app.baseUrl}/api/ai/analyze-message`, {
    method: 'OPTIONS',
    headers: {
      Origin: TEST_ALLOWED_ORIGIN,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), TEST_ALLOWED_ORIGIN);
  assert.equal(preflight.headers.get('access-control-allow-methods'), 'GET,POST,OPTIONS');
  assert.equal(preflight.headers.get('access-control-allow-headers'), 'Content-Type');

  const before = mock.requests.length;
  const disallowed = await postJson(
    `${app.baseUrl}/api/ai/analyze-message`,
    { message: TEST_MESSAGE, language: 'auto', consent: true },
    { headers: { Origin: 'http://evil.example' } },
  );
  assert.equal(disallowed.status, 403);
  assert.equal(disallowed.headers.get('access-control-allow-origin'), null);
  const disallowedBody = disallowed.json as {
    success: false;
    requestId: string;
    error: { code: string };
  };
  assert.equal(disallowedBody.success, false);
  assert.equal(disallowedBody.error.code, 'FORBIDDEN');
  assert.equal(disallowedBody.requestId, disallowed.headers.get('x-request-id'));
  assert.equal(mock.requests.length, before);

  const disallowedPreflight = await fetch(`${app.baseUrl}/api/ai/analyze-message`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://evil.example' },
  });
  assert.equal(disallowedPreflight.status, 403);
  assert.equal(disallowedPreflight.headers.get('access-control-allow-origin'), null);

  const noOrigin = await fetch(`${app.baseUrl}/api/health`);
  assert.equal(noOrigin.status, 200);
});

test('request body size limit returns safe 413 envelope without calling upstream', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, requestBodyLimitBytes: 2048 }),
  );
  t.after(() => app.close());

  const oversizedMessage = `SYNTHETIC ${'x'.repeat(5000)}`;
  const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: oversizedMessage,
    language: 'auto',
    consent: true,
  });
  assert.equal(response.status, 413);
  const body = response.json as {
    success: false;
    requestId: string;
    error: { code: string; message: string };
  };
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'PAYLOAD_TOO_LARGE');
  assert.equal(body.error.message, 'Request body is too large.');
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
  assert.ok(!response.text.includes('xxxxx'));
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.ok(!response.text.includes('stack'));
  assert.equal(mock.requests.length, 0);
});

test('per-IP rate limiting returns 429 with Retry-After and protects upstream; health remains available', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, rateLimitMax: 2, rateLimitWindowMs: 60000 }),
  );
  t.after(() => app.close());

  for (let i = 0; i < 2; i += 1) {
    const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
      message: TEST_MESSAGE,
      language: 'auto',
      consent: true,
    });
    assert.equal(response.status, 200);
  }
  assert.equal(mock.requests.length, 2);

  const limited = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: true,
  });
  assert.equal(limited.status, 429);
  assert.match(limited.headers.get('retry-after') ?? '', /^\d+$/);
  const body = limited.json as {
    success: false;
    requestId: string;
    error: { code: string; message: string };
  };
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'RATE_LIMIT_EXCEEDED');
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(mock.requests.length, 2);

  const health = await fetch(`${app.baseUrl}/api/health`);
  assert.equal(health.status, 200);
});

test('server logs and error responses never contain raw message, API key, provider body, or stack traces', async (t) => {
  const upstreamSecret = `UPSTREAM-INTERNAL-${TEST_MESSAGE}-${TEST_API_KEY}`;
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: upstreamSecret, stack: 'Error: secret stack' } }));
  });
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, sarvamMaxRetries: 1, sarvamRetryBaseDelayMs: 1 }),
  );
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: true,
  });
  assert.equal(response.status, 503);
  const rawLogs = app.logs.map((entry) => entry.raw).join('\n');
  assert.ok(rawLogs.length > 0);
  assert.ok(!rawLogs.includes(TEST_MESSAGE));
  assert.ok(!rawLogs.includes(TEST_API_KEY));
  assert.ok(!rawLogs.includes(upstreamSecret));
  assert.ok(!rawLogs.includes('secret stack'));
  assert.ok(!response.text.includes(TEST_MESSAGE));
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.ok(!response.text.includes(upstreamSecret));
  assert.ok(!response.text.includes('secret stack'));
  assert.ok(!response.text.includes('"stack"'));
  assert.ok(!/\bat\s+\w+/.test(response.text));

  const errorBody = response.json as Record<string, unknown>;
  assert.deepEqual(Object.keys(errorBody).sort(), ['error', 'requestId', 'success']);
  assert.deepEqual(Object.keys(errorBody.error as object).sort(), ['code', 'message']);
});

test('success responses and logs never contain the API key or raw message', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: true,
  });
  assert.equal(response.status, 200);
  const rawLogs = app.logs.map((entry) => entry.raw).join('\n');
  assert.ok(rawLogs.includes('request_completed'));
  assert.ok(!rawLogs.includes(TEST_API_KEY));
  assert.ok(!rawLogs.includes(TEST_MESSAGE));
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.ok(!response.text.includes(TEST_MESSAGE));
  assert.ok(!response.text.includes('reasoning_content'));
});

test('unknown routes return a safe 404 envelope without framework HTML or stack traces', async (t) => {
  const app = await startTestApp(makeTestConfig());
  t.after(() => app.close());

  const response = await fetch(`${app.baseUrl}/api/does-not-exist`);
  assert.equal(response.status, 404);
  const text = await response.text();
  assert.match(response.headers.get('content-type') ?? '', /application\/json/);
  assert.ok(!text.includes('<html'));
  assert.ok(!text.includes('Cannot GET'));
  const body = JSON.parse(text) as { success: false; requestId: string; error: { code: string } };
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'NOT_FOUND');
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
});
