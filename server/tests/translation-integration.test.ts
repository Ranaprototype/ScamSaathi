import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_API_KEY,
  TEST_TRANSLATED_TEXT,
  TEST_TRANSLATION_INPUT,
  VALID_TRANSLATION_REQUEST,
  makeTestConfig,
  postJson,
  sarvamTranslationSuccessBody,
  startMockSarvam,
  startTestApp,
  type SuccessTranslationJson,
} from './helpers.js';

function okHandler(_req: unknown, res: import('node:http').ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(sarvamTranslationSuccessBody());
}

test('sends the documented Sarvam Mayura /translate request with server-selected model and documented parameters only', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
    ...VALID_TRANSLATION_REQUEST,
    sourceLanguage: 'hi-IN',
    targetLanguage: 'en-IN',
    mode: 'modern-colloquial',
    outputScript: 'roman',
    numeralsFormat: 'native',
  });
  assert.equal(response.status, 200);
  assert.equal(mock.requests.length, 1);

  const upstream = mock.requests[0]!;
  assert.equal(upstream.method, 'POST');
  assert.equal(upstream.url, '/translate');
  assert.equal(upstream.headers['api-subscription-key'], TEST_API_KEY);
  assert.match(String(upstream.headers['content-type']), /application\/json/);

  const body = upstream.bodyJson as Record<string, unknown>;
  assert.deepEqual(Object.keys(body).sort(), [
    'input',
    'mode',
    'model',
    'numerals_format',
    'output_script',
    'source_language_code',
    'target_language_code',
  ]);
  assert.equal(body.input, TEST_TRANSLATION_INPUT);
  assert.equal(body.source_language_code, 'hi-IN');
  assert.equal(body.target_language_code, 'en-IN');
  assert.equal(body.model, 'mayura:v1');
  assert.equal(body.mode, 'modern-colloquial');
  assert.equal(body.output_script, 'roman');
  assert.equal(body.numerals_format, 'native');
  assert.ok(!upstream.bodyText.includes('sarvam-translate'));
  assert.ok(!upstream.bodyText.includes('attacker'));
});

test('returns validated translation output with auto-detected source, selected target, and safe metadata', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      sarvamTranslationSuccessBody({
        request_id: null,
        translated_text: TEST_TRANSLATED_TEXT,
        source_language_code: 'hi-IN',
      }),
    );
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
    ...VALID_TRANSLATION_REQUEST,
    sourceLanguage: 'auto',
    targetLanguage: 'en-IN',
  });
  assert.equal(response.status, 200);
  assert.equal(mock.requests.length, 1);
  const upstream = mock.requests[0]!.bodyJson as Record<string, unknown>;
  assert.equal(upstream.source_language_code, 'auto');
  assert.equal(upstream.target_language_code, 'en-IN');
  assert.equal(upstream.model, 'mayura:v1');

  const body = response.json as SuccessTranslationJson;
  assert.equal(body.success, true);
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(response.headers.get('x-request-id'), body.requestId);
  assert.deepEqual(body.translation, {
    originalText: TEST_TRANSLATION_INPUT,
    translatedText: TEST_TRANSLATED_TEXT,
    sourceLanguage: 'hi-IN',
    targetLanguage: 'en-IN',
  });
  assert.deepEqual(body.metadata, {
    provider: 'Sarvam',
    model: 'mayura:v1',
    aiGenerated: true,
  });
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.ok(!response.text.includes('"request_id"'));
});

test('missing API key returns MISSING_API_CONFIGURATION without calling upstream or leaking configuration', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, sarvamApiKey: undefined }),
  );
  t.after(() => app.close());

  const health = await fetch(`${app.baseUrl}/api/health`);
  assert.equal(health.status, 200);

  const response = await postJson(
    `${app.baseUrl}/api/ai/translate-message`,
    VALID_TRANSLATION_REQUEST,
  );
  assert.equal(response.status, 503);
  const body = response.json as {
    success: false;
    requestId: string;
    error: { code: string; message: string };
  };
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'MISSING_API_CONFIGURATION');
  assert.match(body.error.message, /translation/i);
  assert.ok(!response.text.includes('SARVAM_API_KEY'));
  assert.ok(!response.text.includes(TEST_TRANSLATION_INPUT));
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.equal(mock.requests.length, 0);
  const logs = JSON.stringify(app.logs);
  assert.ok(!logs.includes('SARVAM_API_KEY'));
  assert.ok(!logs.includes(TEST_TRANSLATION_INPUT));
  assert.ok(!logs.includes(TEST_API_KEY));
});

test('provider malformed JSON (non-JSON HTTP body) returns INVALID_PROVIDER_RESPONSE without leaking raw body', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html>UPSTREAM_RAW_NOT_JSON_TRANSLATION</html>');
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(
    `${app.baseUrl}/api/ai/translate-message`,
    VALID_TRANSLATION_REQUEST,
  );
  assert.equal(response.status, 502);
  const body = response.json as {
    success: false;
    requestId: string;
    error: { code: string; message: string };
  };
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'INVALID_PROVIDER_RESPONSE');
  assert.equal(
    body.error.message,
    'The translation service returned an unexpected response. Please try again later.',
  );
  assert.ok(!response.text.includes('UPSTREAM_RAW_NOT_JSON_TRANSLATION'));
  assert.ok(!response.text.includes(TEST_TRANSLATION_INPUT));
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.ok(!response.text.includes('stack'));
  assert.equal(body.requestId, response.headers.get('x-request-id'));
});

test('invalid provider response structures are rejected safely', async () => {
  const scenarios: Array<{ name: string; body: string }> = [
    {
      name: 'empty translated_text',
      body: sarvamTranslationSuccessBody({ translated_text: '' }),
    },
    {
      name: 'whitespace translated_text',
      body: sarvamTranslationSuccessBody({ translated_text: '   \n\t ' }),
    },
    {
      name: 'missing translated_text',
      body: JSON.stringify({
        request_id: 'req-1',
        source_language_code: 'en-IN',
      }),
    },
    {
      name: 'missing source_language_code',
      body: JSON.stringify({
        request_id: 'req-1',
        translated_text: 'Translated text',
      }),
    },
    {
      name: 'missing request_id',
      body: JSON.stringify({
        translated_text: 'Translated text',
        source_language_code: 'en-IN',
      }),
    },
    {
      name: 'request_id wrong type',
      body: JSON.stringify({
        request_id: 123,
        translated_text: 'Translated text',
        source_language_code: 'en-IN',
      }),
    },
    {
      name: 'source_language_code auto',
      body: sarvamTranslationSuccessBody({ source_language_code: 'auto' }),
    },
    {
      name: 'source_language_code unsupported',
      body: sarvamTranslationSuccessBody({ source_language_code: 'as-IN' }),
    },
    {
      name: 'translated_text wrong type',
      body: JSON.stringify({
        request_id: 'req-1',
        translated_text: 42,
        source_language_code: 'en-IN',
      }),
    },
    {
      name: 'translated_text too long',
      body: sarvamTranslationSuccessBody({ translated_text: 'x'.repeat(4001) }),
    },
    {
      name: 'extra unexpected provider field',
      body: JSON.stringify({
        request_id: 'req-1',
        translated_text: 'Translated text',
        source_language_code: 'en-IN',
        raw_debug: 'UPSTREAM_EXTRA_FIELD',
      }),
    },
    {
      name: 'array body',
      body: JSON.stringify([]),
    },
    {
      name: 'null body',
      body: JSON.stringify(null),
    },
  ];

  for (const scenario of scenarios) {
    const mock = await startMockSarvam((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(scenario.body);
    });
    const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
    try {
      const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
        ...VALID_TRANSLATION_REQUEST,
        input: `${TEST_TRANSLATION_INPUT} ${scenario.name} marker-secret-input`,
      });
      assert.equal(response.status, 502, scenario.name);
      const body = response.json as { error: { code: string; message: string } };
      assert.equal(body.error.code, 'INVALID_PROVIDER_RESPONSE', scenario.name);
      assert.ok(!response.text.includes('marker-secret-input'), scenario.name);
      assert.ok(!response.text.includes(TEST_API_KEY), scenario.name);
      assert.ok(!response.text.includes('UPSTREAM_EXTRA_FIELD'), scenario.name);
      assert.ok(!response.text.includes('stack'), scenario.name);
      assert.equal(mock.requests.length, 1, scenario.name);
    } finally {
      await app.close();
      await mock.close();
    }
  }
});

test('provider timeout returns PROVIDER_TIMEOUT without retrying or leaking content', async (t) => {
  const mock = await startMockSarvam(async (_req, res) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (!res.writableEnded) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(sarvamTranslationSuccessBody());
    }
  });
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({
      sarvamBaseUrl: mock.url,
      sarvamTimeoutMs: 80,
      sarvamMaxRetries: 2,
      sarvamRetryBaseDelayMs: 1,
    }),
  );
  t.after(() => app.close());

  const started = Date.now();
  const response = await postJson(
    `${app.baseUrl}/api/ai/translate-message`,
    VALID_TRANSLATION_REQUEST,
  );
  const elapsed = Date.now() - started;
  assert.equal(response.status, 504);
  const body = response.json as { error: { code: string; message: string } };
  assert.equal(body.error.code, 'PROVIDER_TIMEOUT');
  assert.equal(body.error.message, 'Message translation took too long. Please try again.');
  assert.ok(elapsed < 2000);
  assert.equal(mock.requests.length, 1);
  assert.ok(!response.text.includes(TEST_TRANSLATION_INPUT));
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.ok(!response.text.includes('stack'));
});

for (const status of [429, 500, 502, 503] as const) {
  test(`provider ${status} retries with bounded attempts, logs metadata only, and returns safe PROVIDER_UNAVAILABLE`, async (t) => {
    const mock = await startMockSarvam((_req, res) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: {
            code: 'provider_internal_detail',
            message: `sensitive upstream translation detail ${TEST_TRANSLATION_INPUT} ${TEST_TRANSLATED_TEXT} ${TEST_API_KEY}`,
          },
        }),
      );
    });
    t.after(() => mock.close());
    const app = await startTestApp(
      makeTestConfig({
        sarvamBaseUrl: mock.url,
        sarvamMaxRetries: 2,
        sarvamRetryBaseDelayMs: 1,
      }),
    );
    t.after(() => app.close());

    const response = await postJson(
      `${app.baseUrl}/api/ai/translate-message`,
      VALID_TRANSLATION_REQUEST,
    );
    assert.equal(mock.requests.length, 3);
    assert.equal(response.status, 503);
    const body = response.json as {
      success: false;
      requestId: string;
      error: { code: string; message: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'PROVIDER_UNAVAILABLE');
    assert.equal(
      body.error.message,
      'Message translation is temporarily unavailable. Please try again later.',
    );
    assert.ok(!response.text.includes('provider_internal_detail'));
    assert.ok(!response.text.includes(TEST_TRANSLATION_INPUT));
    assert.ok(!response.text.includes(TEST_API_KEY));
    assert.ok(!response.text.includes('stack'));

    const rawLogs = app.logs.map((entry) => entry.raw).join('\n');
    assert.ok(!rawLogs.includes(TEST_TRANSLATION_INPUT));
    assert.ok(!rawLogs.includes(TEST_TRANSLATED_TEXT));
    assert.ok(!rawLogs.includes(TEST_API_KEY));
    assert.ok(!rawLogs.includes('provider_internal_detail'));
    const retryLogs = app.logs.filter((entry) => entry.message === 'sarvam_retry');
    assert.equal(retryLogs.length, 2);
    assert.ok(
      retryLogs.every(
        (entry) =>
          entry.meta?.operation === 'translation' &&
          !entry.raw.includes(TEST_TRANSLATION_INPUT) &&
          !entry.raw.includes(TEST_API_KEY),
      ),
    );
  });
}

test('transient provider 429/500/502/503 retry then succeed', async () => {
  for (const firstStatus of [429, 500, 502, 503]) {
    let call = 0;
    const mock = await startMockSarvam((_req, res) => {
      call += 1;
      if (call === 1) {
        res.writeHead(firstStatus, { 'Content-Type': 'application/json' });
        res.end('{"error":{"message":"temporary"}}');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(sarvamTranslationSuccessBody());
    });
    const app = await startTestApp(
      makeTestConfig({
        sarvamBaseUrl: mock.url,
        sarvamMaxRetries: 2,
        sarvamRetryBaseDelayMs: 1,
      }),
    );
    try {
      const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
        ...VALID_TRANSLATION_REQUEST,
      });
      assert.equal(response.status, 200, String(firstStatus));
      assert.equal((response.json as SuccessTranslationJson).success, true);
      assert.equal(mock.requests.length, 2, String(firstStatus));
    } finally {
      await app.close();
      await mock.close();
    }
  }
});

for (const [status, expectedCode] of [
  [401, 'PROVIDER_AUTHENTICATION_FAILED'],
  [402, 'INSUFFICIENT_PROVIDER_CREDITS'],
  [403, 'PROVIDER_AUTHENTICATION_FAILED'],
] as const) {
  test(`provider ${status} maps to ${expectedCode} without retries or detail leakage`, async (t) => {
    const mock = await startMockSarvam((_req, res) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: {
            code: 'invalid_api_key_error',
            message: `bad key ${TEST_API_KEY} for ${TEST_TRANSLATION_INPUT} translated ${TEST_TRANSLATED_TEXT}`,
            request_id: 'provider-request-id',
          },
        }),
      );
    });
    t.after(() => mock.close());
    const app = await startTestApp(
      makeTestConfig({ sarvamBaseUrl: mock.url, sarvamMaxRetries: 2 }),
    );
    t.after(() => app.close());

    const response = await postJson(
      `${app.baseUrl}/api/ai/translate-message`,
      VALID_TRANSLATION_REQUEST,
    );
    assert.equal(mock.requests.length, 1);
    assert.equal(response.status, 502);
    const body = response.json as {
      success: false;
      requestId: string;
      error: { code: string; message: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, expectedCode);
    assert.equal(
      body.error.message,
      'Message translation is temporarily unavailable. Please try again later.',
    );
    assert.ok(!response.text.includes(TEST_API_KEY));
    assert.ok(!response.text.includes(TEST_TRANSLATION_INPUT));
    assert.ok(!response.text.includes(TEST_TRANSLATED_TEXT));
    assert.ok(!response.text.includes('invalid_api_key_error'));
    assert.ok(!response.text.includes('provider-request-id'));
    assert.ok(!response.text.includes('stack'));
    const rawLogs = app.logs.map((entry) => entry.raw).join('\n');
    assert.ok(!rawLogs.includes(TEST_API_KEY));
    assert.ok(!rawLogs.includes(TEST_TRANSLATION_INPUT));
    assert.ok(!rawLogs.includes(TEST_TRANSLATED_TEXT));
  });
}

for (const status of [400, 404, 413, 422] as const) {
  test(`permanent provider ${status} is not retried and returns safe PROVIDER_UNAVAILABLE`, async (t) => {
    const mock = await startMockSarvam((_req, res) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: {
            code: 'invalid_request_error',
            message: `permanent provider rejection ${TEST_TRANSLATION_INPUT}`,
          },
        }),
      );
    });
    t.after(() => mock.close());
    const app = await startTestApp(
      makeTestConfig({
        sarvamBaseUrl: mock.url,
        sarvamMaxRetries: 2,
        sarvamRetryBaseDelayMs: 1,
      }),
    );
    t.after(() => app.close());

    const response = await postJson(
      `${app.baseUrl}/api/ai/translate-message`,
      VALID_TRANSLATION_REQUEST,
    );
    assert.equal(mock.requests.length, 1);
    assert.equal(response.status, 503);
    const body = response.json as { error: { code: string; message: string } };
    assert.equal(body.error.code, 'PROVIDER_UNAVAILABLE');
    assert.equal(
      body.error.message,
      'Message translation is temporarily unavailable. Please try again later.',
    );
    assert.ok(!response.text.includes(TEST_TRANSLATION_INPUT));
    assert.ok(!response.text.includes(TEST_API_KEY));
    assert.ok(!response.text.includes('permanent provider rejection'));
  });
}
