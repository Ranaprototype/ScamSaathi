import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_ALLOWED_ORIGIN,
  TEST_API_KEY,
  TEST_MESSAGE,
  TEST_TRANSLATED_TEXT,
  TEST_TRANSLATION_INPUT,
  VALID_TRANSLATION_REQUEST,
  makeTestConfig,
  postJson,
  sarvamSuccessBody,
  sarvamTranslationSuccessBody,
  startMockSarvam,
  startTestApp,
} from './helpers.js';

function dualOkHandler(req: { url: string }, res: import('node:http').ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(req.url === '/translate' ? sarvamTranslationSuccessBody() : sarvamSuccessBody());
}

test('CORS allows configured origins, handles preflight, and rejects disallowed origins on the translation endpoint', async (t) => {
  const mock = await startMockSarvam(dualOkHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const allowed = await postJson(
    `${app.baseUrl}/api/ai/translate-message`,
    VALID_TRANSLATION_REQUEST,
    { headers: { Origin: TEST_ALLOWED_ORIGIN } },
  );
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('access-control-allow-origin'), TEST_ALLOWED_ORIGIN);
  assert.equal(allowed.headers.get('vary'), 'Origin');

  const preflight = await fetch(`${app.baseUrl}/api/ai/translate-message`, {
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
    `${app.baseUrl}/api/ai/translate-message`,
    VALID_TRANSLATION_REQUEST,
    { headers: { Origin: 'http://evil.example' } },
  );
  assert.equal(disallowed.status, 403);
  assert.equal(disallowed.headers.get('access-control-allow-origin'), null);
  const body = disallowed.json as {
    success: false;
    requestId: string;
    error: { code: string };
  };
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'FORBIDDEN');
  assert.equal(body.requestId, disallowed.headers.get('x-request-id'));
  assert.equal(mock.requests.length, before);

  const disallowedPreflight = await fetch(`${app.baseUrl}/api/ai/translate-message`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://evil.example' },
  });
  assert.equal(disallowedPreflight.status, 403);
  assert.equal(disallowedPreflight.headers.get('access-control-allow-origin'), null);
});

test('request body size limit returns safe 413 envelope on translation without calling upstream', async (t) => {
  const mock = await startMockSarvam(dualOkHandler);
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, requestBodyLimitBytes: 1024 }),
  );
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
    ...VALID_TRANSLATION_REQUEST,
    input: `SYNTHETIC OVERSIZED TRANSLATION ${'y'.repeat(2000)}`,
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
  assert.ok(!response.text.includes('yyyyy'));
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.ok(!response.text.includes('stack'));
  assert.equal(mock.requests.length, 0);
});

test('a shared per-IP rate limit protects both analysis and translation endpoints while health stays available', async (t) => {
  const mock = await startMockSarvam(dualOkHandler);
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, rateLimitMax: 2, rateLimitWindowMs: 60000 }),
  );
  t.after(() => app.close());

  const analysis = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: true,
  });
  assert.equal(analysis.status, 200);

  const translation = await postJson(
    `${app.baseUrl}/api/ai/translate-message`,
    VALID_TRANSLATION_REQUEST,
  );
  assert.equal(translation.status, 200);
  assert.equal(mock.requests.length, 2);
  assert.deepEqual(
    mock.requests.map((request) => request.url).sort(),
    ['/translate', '/v2/chat/completions'],
  );

  const limited = await postJson(
    `${app.baseUrl}/api/ai/translate-message`,
    VALID_TRANSLATION_REQUEST,
  );
  assert.equal(limited.status, 429);
  assert.match(limited.headers.get('retry-after') ?? '', /^\d+$/);
  const body = limited.json as {
    success: false;
    requestId: string;
    error: { code: string; message: string };
  };
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'RATE_LIMIT_EXCEEDED');
  assert.equal(body.error.message, 'Too many AI requests. Please wait and try again.');
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);

  const analysisLimited = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: true,
  });
  assert.equal(analysisLimited.status, 429);
  assert.equal(
    (analysisLimited.json as { error: { code: string } }).error.code,
    'RATE_LIMIT_EXCEEDED',
  );
  assert.equal(mock.requests.length, 2);

  const health = await fetch(`${app.baseUrl}/api/health`);
  assert.equal(health.status, 200);
});

test('translation error responses and logs never contain original text, translated text, API key, provider body, or stack traces', async (t) => {
  const upstreamSecret = `UPSTREAM_TRANSLATION_SECRET_${TEST_TRANSLATION_INPUT}_${TEST_TRANSLATED_TEXT}_${TEST_API_KEY}`;
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        error: {
          code: 'provider_internal_detail',
          message: upstreamSecret,
          stack: 'Error: provider secret stack',
        },
      }),
    );
  });
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({
      sarvamBaseUrl: mock.url,
      sarvamMaxRetries: 1,
      sarvamRetryBaseDelayMs: 1,
    }),
  );
  t.after(() => app.close());

  const response = await postJson(
    `${app.baseUrl}/api/ai/translate-message`,
    VALID_TRANSLATION_REQUEST,
  );
  assert.equal(response.status, 503);
  const rawLogs = app.logs.map((entry) => entry.raw).join('\n');
  assert.ok(rawLogs.length > 0);
  for (const forbidden of [
    TEST_TRANSLATION_INPUT,
    TEST_TRANSLATED_TEXT,
    TEST_API_KEY,
    upstreamSecret,
    'provider secret stack',
    'provider_internal_detail',
    'Error:',
  ]) {
    assert.ok(!rawLogs.includes(forbidden), `logs must not include ${forbidden}`);
    assert.ok(!response.text.includes(forbidden), `response must not include ${forbidden}`);
  }
  assert.ok(!response.text.includes('"stack"'));
  assert.ok(!/\bat\s+\w+/.test(response.text));

  const errorBody = response.json as Record<string, unknown>;
  assert.deepEqual(Object.keys(errorBody).sort(), ['error', 'requestId', 'success']);
  assert.deepEqual(Object.keys(errorBody.error as object).sort(), ['code', 'message']);
  const error = errorBody.error as { code: string; message: string };
  assert.equal(error.code, 'PROVIDER_UNAVAILABLE');
  assert.equal(
    error.message,
    'Message translation is temporarily unavailable. Please try again later.',
  );
  const retryLogs = app.logs.filter((entry) => entry.message === 'sarvam_retry');
  assert.equal(retryLogs.length, 1);
  assert.ok(
    retryLogs.every(
      (entry) =>
        !entry.raw.includes(TEST_TRANSLATION_INPUT) &&
        !entry.raw.includes(TEST_TRANSLATED_TEXT) &&
        !entry.raw.includes(TEST_API_KEY),
    ),
  );
});

test('translation success responses never expose API key or provider request id, and logs never contain original or translated text', async (t) => {
  const mock = await startMockSarvam(dualOkHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(
    `${app.baseUrl}/api/ai/translate-message`,
    VALID_TRANSLATION_REQUEST,
  );
  assert.equal(response.status, 200);
  const rawLogs = app.logs.map((entry) => entry.raw).join('\n');
  assert.ok(rawLogs.includes('request_completed'));
  assert.ok(!rawLogs.includes(TEST_API_KEY));
  assert.ok(!rawLogs.includes(TEST_TRANSLATION_INPUT));
  assert.ok(!rawLogs.includes(TEST_TRANSLATED_TEXT));
  assert.ok(!rawLogs.includes('SARVAM_API_KEY'));
  assert.ok(!rawLogs.includes('sarvam-translation-request-test'));
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.ok(!response.text.includes('sarvam-translation-request-test'));
  const body = response.json as Record<string, unknown>;
  assert.deepEqual(Object.keys(body).sort(), ['metadata', 'requestId', 'success', 'translation']);
  assert.equal(response.headers.get('x-request-id'), body.requestId);
});
