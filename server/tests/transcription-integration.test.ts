import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_API_KEY,
  TEST_TRANSCRIPT,
  createWavBuffer,
  makeTestConfig,
  postMultipart,
  sarvamTranscriptionSuccessBody,
  startMockSarvam,
  startTestApp,
  type SuccessTranscriptionJson,
} from './helpers.js';

function wavFile(): Blob {
  return new Blob([createWavBuffer(2)], { type: 'audio/wav' });
}

function okHandler(_req: unknown, res: import('node:http').ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(sarvamTranscriptionSuccessBody());
}

test('sends the documented Sarvam Saaras v4 /speech-to-text request with server-selected model', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
  );
  assert.equal(response.status, 200);
  assert.equal(mock.requests.length, 1);

  const upstream = mock.requests[0]!;
  assert.equal(upstream.method, 'POST');
  assert.equal(upstream.url, '/speech-to-text');
  assert.equal(upstream.headers['api-subscription-key'], TEST_API_KEY);

  const bodyText = upstream.bodyText;
  assert.ok(bodyText.includes('model'), 'multipart should include model field');
  assert.ok(bodyText.includes('saaras:v4'), 'server-selected model saaras:v4');
  assert.ok(bodyText.includes('mode'), 'multipart should include mode field');
  assert.ok(bodyText.includes('transcribe'), 'mode should be transcribe');
  assert.ok(!bodyText.includes('sarvam-translate'), 'no other Sarvam model');

  const body = response.json as SuccessTranscriptionJson;
  assert.equal(body.metadata.model, 'saaras:v4');
  assert.equal(body.metadata.provider, 'Sarvam');
  assert.equal(body.metadata.aiGenerated, true);
  assert.equal(body.transcription.transcript, TEST_TRANSCRIPT);
});

test('returns validated transcription output with detected language and request id', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      sarvamTranscriptionSuccessBody({
        language_code: 'en-IN',
        language_probability: 1,
      }),
    );
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
  );
  assert.equal(response.status, 200);
  const body = response.json as SuccessTranscriptionJson;
  assert.equal(body.transcription.languageCode, 'en-IN');
  assert.equal(body.transcription.languageProbability, 1);
  assert.equal(body.transcription.requestId, 'sarvam-transcription-request-test');
  assert.equal(mock.requests.length, 1);
});

test('missing API key returns MISSING_API_CONFIGURATION without calling upstream', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, sarvamApiKey: undefined }),
  );
  t.after(() => app.close());

  const health = await fetch(`${app.baseUrl}/api/health`);
  assert.equal(health.status, 200);

  const response = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
  );
  assert.equal(response.status, 503);
  const body = response.json as { error: { code: string; message: string } };
  assert.equal(body.error.code, 'MISSING_API_CONFIGURATION');
  assert.match(body.error.message, /transcription/i);
  assert.ok(!response.text.includes('SARVAM_API_KEY'));
  assert.equal(mock.requests.length, 0);
});

test('provider malformed JSON returns INVALID_PROVIDER_RESPONSE without leaking raw body', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html>UPSTREAM_TRANSCRIPTION_NOT_JSON</html>');
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
  );
  assert.equal(response.status, 502);
  const body = response.json as { error: { code: string; message: string } };
  assert.equal(body.error.code, 'INVALID_PROVIDER_RESPONSE');
  assert.equal(
    body.error.message,
    'The transcription service returned an unexpected response. Please try again later.',
  );
  assert.ok(!response.text.includes('UPSTREAM_TRANSCRIPTION_NOT_JSON'));
  assert.ok(!response.text.includes('stack'));
});

test('invalid provider response structures are rejected safely', async () => {
  const scenarios: Array<{ name: string; body: string }> = [
    {
      name: 'empty transcript',
      body: sarvamTranscriptionSuccessBody({ transcript: '' }),
    },
    {
      name: 'whitespace transcript',
      body: sarvamTranscriptionSuccessBody({ transcript: '   \n\t ' }),
    },
    {
      name: 'missing transcript',
      body: JSON.stringify({ request_id: 'req-1', language_code: 'en-IN' }),
    },
    {
      name: 'missing language_code',
      body: JSON.stringify({ request_id: 'req-1', transcript: 'some transcript' }),
    },
    {
      name: 'transcript wrong type',
      body: JSON.stringify({
        request_id: 'req-1',
        transcript: 42,
        language_code: 'en-IN',
      }),
    },
    {
      name: 'language_probability out of range',
      body: sarvamTranscriptionSuccessBody({ language_probability: 1.5 }),
    },
    {
      name: 'extra unexpected provider field',
      body: JSON.stringify({
        request_id: 'req-1',
        transcript: 'some transcript',
        language_code: 'en-IN',
        raw_debug: 'UPSTREAM_EXTRA_FIELD',
      }),
    },
    {
      name: 'array body',
      body: JSON.stringify([]),
    },
  ];

  for (const scenario of scenarios) {
    const mock = await startMockSarvam((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(scenario.body);
    });
    const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
    try {
      const response = await postMultipart(
        `${app.baseUrl}/api/ai/transcribe-audio`,
        { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
      );
      assert.equal(response.status, 502, scenario.name);
      const body = response.json as { error: { code: string } };
      assert.equal(body.error.code, 'INVALID_PROVIDER_RESPONSE', scenario.name);
      assert.ok(!response.text.includes('UPSTREAM_EXTRA_FIELD'), scenario.name);
      assert.ok(!response.text.includes(TEST_API_KEY), scenario.name);
      assert.ok(!response.text.includes('stack'), scenario.name);
      assert.equal(mock.requests.length, 1, scenario.name);
    } finally {
      await app.close();
      await mock.close();
    }
  }
});

test('provider timeout returns PROVIDER_TIMEOUT without retrying', async (t) => {
  const mock = await startMockSarvam(async (_req, res) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (!res.writableEnded) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(sarvamTranscriptionSuccessBody());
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
  const response = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
  );
  const elapsed = Date.now() - started;
  assert.equal(response.status, 504);
  const body = response.json as { error: { code: string; message: string } };
  assert.equal(body.error.code, 'PROVIDER_TIMEOUT');
  assert.equal(body.error.message, 'Audio transcription took too long. Please try again.');
  assert.ok(elapsed < 2000);
  assert.equal(mock.requests.length, 1);
});

for (const status of [429, 500, 502, 503] as const) {
  test(`provider ${status} retries with bounded attempts and returns safe PROVIDER_UNAVAILABLE`, async (t) => {
    const mock = await startMockSarvam((_req, res) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          error: {
            code: 'provider_internal_detail',
            message: `sensitive transcription detail ${TEST_API_KEY}`,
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

    const response = await postMultipart(
      `${app.baseUrl}/api/ai/transcribe-audio`,
      { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
    );
    assert.equal(mock.requests.length, 3);
    assert.equal(response.status, 503);
    const body = response.json as { error: { code: string; message: string } };
    assert.equal(body.error.code, 'PROVIDER_UNAVAILABLE');
    assert.equal(
      body.error.message,
      'Audio transcription is temporarily unavailable. Please try again later.',
    );
    assert.ok(!response.text.includes('provider_internal_detail'));
    assert.ok(!response.text.includes(TEST_API_KEY));
    assert.ok(!response.text.includes('stack'));

    const rawLogs = JSON.stringify(app.logs);
    assert.ok(!rawLogs.includes(TEST_API_KEY));
    const retryLogs = app.logs.filter((entry) => entry.message === 'sarvam_retry');
    assert.equal(retryLogs.length, 2);
    assert.ok(retryLogs.every((entry) => entry.meta?.operation === 'transcription'));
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
      res.end(sarvamTranscriptionSuccessBody());
    });
    const app = await startTestApp(
      makeTestConfig({
        sarvamBaseUrl: mock.url,
        sarvamMaxRetries: 2,
        sarvamRetryBaseDelayMs: 1,
      }),
    );
    try {
      const response = await postMultipart(
        `${app.baseUrl}/api/ai/transcribe-audio`,
        { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
      );
      assert.equal(response.status, 200, String(firstStatus));
      assert.equal((response.json as SuccessTranscriptionJson).success, true);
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
            message: `bad key ${TEST_API_KEY}`,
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

    const response = await postMultipart(
      `${app.baseUrl}/api/ai/transcribe-audio`,
      { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
    );
    assert.equal(mock.requests.length, 1);
    assert.equal(response.status, 502);
    const body = response.json as { error: { code: string; message: string } };
    assert.equal(body.error.code, expectedCode);
    assert.equal(
      body.error.message,
      'Audio transcription is temporarily unavailable. Please try again later.',
    );
    assert.ok(!response.text.includes(TEST_API_KEY));
    assert.ok(!response.text.includes('invalid_api_key_error'));
    assert.ok(!response.text.includes('provider-request-id'));
    assert.ok(!response.text.includes('stack'));
    const rawLogs = JSON.stringify(app.logs);
    assert.ok(!rawLogs.includes(TEST_API_KEY));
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
            message: 'permanent provider rejection',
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

    const response = await postMultipart(
      `${app.baseUrl}/api/ai/transcribe-audio`,
      { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
    );
    assert.equal(mock.requests.length, 1);
    assert.equal(response.status, 503);
    const body = response.json as { error: { code: string; message: string } };
    assert.equal(body.error.code, 'PROVIDER_UNAVAILABLE');
    assert.equal(
      body.error.message,
      'Audio transcription is temporarily unavailable. Please try again later.',
    );
    assert.ok(!response.text.includes('permanent provider rejection'));
    assert.ok(!response.text.includes(TEST_API_KEY));
  });
}

test('network failure returns safe PROVIDER_UNAVAILABLE', async (t) => {
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: 'http://127.0.0.1:1', sarvamMaxRetries: 0 }),
  );
  t.after(() => app.close());

  const response = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
  );
  assert.equal(response.status, 503);
  const body = response.json as { error: { code: string; message: string } };
  assert.equal(body.error.code, 'PROVIDER_UNAVAILABLE');
  assert.ok(!response.text.includes(TEST_API_KEY));
});
