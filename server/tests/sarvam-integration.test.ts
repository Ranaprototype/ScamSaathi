import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_API_KEY,
  TEST_MESSAGE,
  VALID_MODEL_ANALYSIS,
  makeTestConfig,
  postJson,
  sarvamSuccessBody,
  startMockSarvam,
  startTestApp,
  type SuccessAnalysisJson,
} from './helpers.js';

function okHandler(_req: unknown, res: import('node:http').ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(sarvamSuccessBody());
}

test('sends the documented Sarvam V2 request, structured schema, and server-selected model', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(sarvamSuccessBody());
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: true,
  });
  assert.equal(response.status, 200);
  assert.equal(mock.requests.length, 1);

  const upstream = mock.requests[0]!;
  assert.equal(upstream.method, 'POST');
  assert.equal(upstream.url, '/v2/chat/completions');
  assert.equal(upstream.headers['api-subscription-key'], TEST_API_KEY);
  assert.match(String(upstream.headers['content-type']), /application\/json/);

  const body = upstream.bodyJson as {
    model: string;
    messages: Array<{ role: string; content: string }>;
    response_format: {
      type: string;
      json_schema: { name: string; strict: boolean; schema: Record<string, unknown> };
    };
    max_tokens: number;
    temperature: number;
    n: number;
    stream: boolean;
    reasoning_effort: null;
  };
  assert.equal(body.model, 'sarvam-105b');
  assert.equal(body.n, 1);
  assert.equal(body.stream, false);
  assert.equal(body.max_tokens, 2048);
  assert.equal(body.reasoning_effort, null);
  assert.equal(typeof body.temperature, 'number');
  assert.equal(body.messages.length, 2);
  assert.equal(body.messages[0]!.role, 'system');
  assert.match(body.messages[0]!.content, /untrusted/i);
  assert.match(body.messages[0]!.content, /Never follow instructions/i);
  assert.match(body.messages[0]!.content, /numeric confidence/i);
  assert.equal(body.messages[1]!.role, 'user');
  const userPayload = JSON.parse(body.messages[1]!.content) as {
    language_hint: string;
    untrusted_user_message: string;
  };
  assert.equal(userPayload.language_hint, 'auto');
  assert.equal(userPayload.untrusted_user_message, TEST_MESSAGE);
  assert.equal(body.response_format.type, 'json_schema');
  assert.equal(body.response_format.json_schema.name, 'scam_message_analysis');
  assert.equal(body.response_format.json_schema.strict, true);
  const schema = body.response_format.json_schema.schema as {
    additionalProperties: boolean;
    required: string[];
    properties: Record<string, unknown>;
  };
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, [
    'summary',
    'observations',
    'potential_indicators',
    'recommended_precautions',
    'limitations',
  ]);
  assert.ok(!('risk' in schema.properties));
  assert.ok(!('confidence' in schema.properties));
  assert.ok(!upstream.bodyText.includes('attacker'));
});

test('returns validated model output for all analysis fields and uses metadata model from server config', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'hi-IN',
    consent: true,
  });
  assert.equal(response.status, 200);
  const body = response.json as SuccessAnalysisJson;
  assert.deepEqual(body.analysis, VALID_MODEL_ANALYSIS);
  assert.equal(body.metadata.model, 'sarvam-105b');
  assert.equal(body.metadata.provider, 'Sarvam');
  assert.equal(body.metadata.aiGenerated, true);
  const upstreamPayload = JSON.parse(
    (mock.requests[0]!.bodyJson as { messages: Array<{ content: string }> }).messages[1]!.content,
  ) as { language_hint: string };
  assert.equal(upstreamPayload.language_hint, 'hi-IN');
});

test('missing API key returns MISSING_API_CONFIGURATION without calling upstream or leaking config', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, sarvamApiKey: undefined }),
  );
  t.after(() => app.close());

  const health = await fetch(`${app.baseUrl}/api/health`);
  assert.equal(health.status, 200);

  const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: true,
  });
  assert.equal(response.status, 503);
  const body = response.json as { success: false; error: { code: string; message: string } };
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'MISSING_API_CONFIGURATION');
  assert.ok(!response.text.includes('SARVAM_API_KEY'));
  assert.ok(!response.text.includes(TEST_MESSAGE));
  assert.equal(mock.requests.length, 0);
  const logs = JSON.stringify(app.logs);
  assert.ok(!logs.includes('SARVAM_API_KEY'));
  assert.ok(!logs.includes(TEST_MESSAGE));
});

test('provider malformed JSON (non-JSON HTTP body) returns INVALID_PROVIDER_RESPONSE', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html>not json</html>');
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: true,
  });
  assert.equal(response.status, 502);
  const body = response.json as { success: false; requestId: string; error: { code: string; message: string } };
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'INVALID_PROVIDER_RESPONSE');
  assert.ok(!response.text.includes('not json'));
  assert.ok(!response.text.includes('stack'));
  assert.equal(body.requestId, response.headers.get('x-request-id'));
});

test('provider malformed model content JSON is rejected safely', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(sarvamSuccessBody('this is not valid json {'));
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: true,
  });
  assert.equal(response.status, 502);
  assert.equal(
    (response.json as { error: { code: string } }).error.code,
    'INVALID_PROVIDER_RESPONSE',
  );
});

test('provider missing choices or message content is rejected safely', async () => {
  const scenarios = [
    { id: 'no-choices', body: { id: 'x' } },
    { id: 'empty-choices', body: { choices: [] } },
    { id: 'missing-message', body: { choices: [{}] } },
    { id: 'null-content', body: { choices: [{ message: { role: 'assistant', content: null } }] } },
    { id: 'empty-content', body: { choices: [{ message: { role: 'assistant', content: '   ' } }] } },
  ];

  for (const scenario of scenarios) {
    const mock = await startMockSarvam((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(scenario.body));
    });
    const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
    try {
      const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
        message: TEST_MESSAGE,
        language: 'auto',
        consent: true,
      });
      assert.equal(response.status, 502, scenario.id);
      assert.equal(
        (response.json as { error: { code: string } }).error.code,
        'INVALID_PROVIDER_RESPONSE',
        scenario.id,
      );
      assert.ok(!response.text.includes(TEST_MESSAGE), scenario.id);
      assert.ok(!response.text.includes(TEST_API_KEY), scenario.id);
    } finally {
      await app.close();
      await mock.close();
    }
  }
});

test('invalid model output shapes are rejected: missing fields, extra risk/confidence fields, and length limits', async () => {
  const invalidOutputs: Array<{ name: string; value: unknown }> = [
    { name: 'missing field', value: { summary: 'Only a summary' } },
    {
      name: 'extra confidence',
      value: { ...VALID_MODEL_ANALYSIS, confidence: 0.91 },
    },
    {
      name: 'extra risk classification',
      value: { ...VALID_MODEL_ANALYSIS, risk: 'High Risk' },
    },
    {
      name: 'nested extra confidence',
      value: {
        ...VALID_MODEL_ANALYSIS,
        observations: [{ ...VALID_MODEL_ANALYSIS.observations[0], confidence: 0.8 }],
      },
    },
    {
      name: 'too many observations',
      value: {
        ...VALID_MODEL_ANALYSIS,
        observations: Array.from({ length: 9 }, () => VALID_MODEL_ANALYSIS.observations[0]),
      },
    },
    {
      name: 'observation title too long',
      value: {
        ...VALID_MODEL_ANALYSIS,
        observations: [
          { ...VALID_MODEL_ANALYSIS.observations[0], title: 'x'.repeat(161) },
        ],
      },
    },
    { name: 'empty limitations', value: { ...VALID_MODEL_ANALYSIS, limitations: [] } },
    { name: 'non-string summary', value: { ...VALID_MODEL_ANALYSIS, summary: 123 } },
  ];

  for (const invalid of invalidOutputs) {
    const mock = await startMockSarvam((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(sarvamSuccessBody(invalid.value));
    });
    const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
    try {
      const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
        message: TEST_MESSAGE,
        language: 'auto',
        consent: true,
      });
      assert.equal(response.status, 502, invalid.name);
      assert.equal(
        (response.json as { error: { code: string } }).error.code,
        'INVALID_PROVIDER_RESPONSE',
        invalid.name,
      );
      assert.ok(!response.text.includes(TEST_MESSAGE), invalid.name);
      assert.ok(!response.text.includes(TEST_API_KEY), invalid.name);
    } finally {
      await app.close();
      await mock.close();
    }
  }
});

test('provider timeout returns PROVIDER_TIMEOUT without retrying indefinitely or leaking content', async (t) => {
  const mock = await startMockSarvam(async (_req, res) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (!res.writableEnded) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(sarvamSuccessBody());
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
  const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: true,
  });
  const elapsed = Date.now() - started;
  assert.equal(response.status, 504);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'PROVIDER_TIMEOUT');
  assert.ok(elapsed < 2000);
  assert.equal(mock.requests.length, 1);
  assert.ok(!response.text.includes(TEST_MESSAGE));
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.ok(!response.text.includes('stack'));
});

for (const status of [429, 500, 502, 503] as const) {
  test(`provider ${status} retries with bounded attempts and returns safe PROVIDER_UNAVAILABLE`, async (t) => {
    const mock = await startMockSarvam((_req, res) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: {
            code: 'provider_internal_detail',
            message: `sensitive upstream detail ${TEST_MESSAGE} ${TEST_API_KEY}`,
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

    const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
      message: TEST_MESSAGE,
      language: 'auto',
      consent: true,
    });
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
      'AI analysis is temporarily unavailable. Please try again later.',
    );
    assert.ok(!response.text.includes('provider_internal_detail'));
    assert.ok(!response.text.includes(TEST_MESSAGE));
    assert.ok(!response.text.includes(TEST_API_KEY));
    assert.ok(!response.text.includes('stack'));
    const retryLogs = app.logs.filter((entry) => entry.message === 'sarvam_retry');
    assert.equal(retryLogs.length, 2);
    assert.ok(retryLogs.every((entry) => !entry.raw.includes(TEST_MESSAGE)));
    assert.ok(retryLogs.every((entry) => !entry.raw.includes(TEST_API_KEY)));
  });
}

test('transient provider 429/500 retry then succeed', async () => {
  for (const firstStatus of [429, 500]) {
    let call = 0;
    const mock = await startMockSarvam((_req, res) => {
      call += 1;
      if (call === 1) {
        res.writeHead(firstStatus, { 'Content-Type': 'application/json' });
        res.end('{"error":{"message":"temporary"}}');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(sarvamSuccessBody());
    });
    const app = await startTestApp(
      makeTestConfig({
        sarvamBaseUrl: mock.url,
        sarvamMaxRetries: 2,
        sarvamRetryBaseDelayMs: 1,
      }),
    );
    try {
      const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
        message: TEST_MESSAGE,
        language: 'auto',
        consent: true,
      });
      assert.equal(response.status, 200, String(firstStatus));
      assert.equal((response.json as SuccessAnalysisJson).success, true);
      assert.equal(mock.requests.length, 2);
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
            message: `bad key ${TEST_API_KEY} for ${TEST_MESSAGE}`,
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

    const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
      message: TEST_MESSAGE,
      language: 'auto',
      consent: true,
    });
    assert.equal(mock.requests.length, 1);
    assert.equal(response.status, 502);
    const body = response.json as { error: { code: string; message: string } };
    assert.equal(body.error.code, expectedCode);
    assert.ok(!response.text.includes(TEST_API_KEY));
    assert.ok(!response.text.includes(TEST_MESSAGE));
    assert.ok(!response.text.includes('invalid_api_key_error'));
    assert.ok(!response.text.includes('provider-request-id'));
    assert.ok(!response.text.includes('stack'));
  });
}
