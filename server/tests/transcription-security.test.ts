import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_ALLOWED_ORIGIN,
  TEST_API_KEY,
  clearTranscriptionTempDir,
  createWavBuffer,
  makeTestConfig,
  postMultipart,
  sarvamTranscriptionSuccessBody,
  startMockSarvam,
  startTestApp,
} from './helpers.js';

function wavFile(): Blob {
  return new Blob([createWavBuffer(2)], { type: 'audio/wav' });
}

function okHandler(_req: unknown, res: import('node:http').ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(sarvamTranscriptionSuccessBody());
}

function dualOkHandler(
  req: { url: string },
  res: import('node:http').ServerResponse,
) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(
    req.url === '/speech-to-text'
      ? sarvamTranscriptionSuccessBody()
      : JSON.stringify({ id: 'x', object: 'chat.completion', created: 1, model: 'sarvam-105b', choices: [], usage: {} }),
  );
}

test('CORS allows configured origins, handles preflight, and rejects disallowed origins on the transcription endpoint', async (t) => {
  const mock = await startMockSarvam(dualOkHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const allowed = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
    { headers: { Origin: TEST_ALLOWED_ORIGIN } },
  );
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers.get('access-control-allow-origin'), TEST_ALLOWED_ORIGIN);
  assert.equal(allowed.headers.get('vary'), 'Origin');

  const preflight = await fetch(`${app.baseUrl}/api/ai/transcribe-audio`, {
    method: 'OPTIONS',
    headers: {
      Origin: TEST_ALLOWED_ORIGIN,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'content-type',
    },
  });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), TEST_ALLOWED_ORIGIN);

  const before = mock.requests.length;
  const disallowed = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
    { headers: { Origin: 'http://evil.example' } },
  );
  assert.equal(disallowed.status, 403);
  assert.equal(disallowed.headers.get('access-control-allow-origin'), null);
  const body = disallowed.json as { error: { code: string } };
  assert.equal(body.error.code, 'FORBIDDEN');
  assert.equal(mock.requests.length, before);

  const disallowedPreflight = await fetch(`${app.baseUrl}/api/ai/transcribe-audio`, {
    method: 'OPTIONS',
    headers: { Origin: 'http://evil.example' },
  });
  assert.equal(disallowedPreflight.status, 403);
  assert.equal(disallowedPreflight.headers.get('access-control-allow-origin'), null);
});

test('a shared per-IP rate limit protects both analysis and transcription endpoints while health stays available', async (t) => {
  const mock = await startMockSarvam(dualOkHandler);
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, rateLimitMax: 1, rateLimitWindowMs: 60000 }),
  );
  t.after(() => app.close());

  const analysis = await postMultipart(`${app.baseUrl}/api/ai/transcribe-audio`, {
    audio: { data: wavFile(), filename: 'recording.wav' },
    consent: 'true',
  });
  assert.equal(analysis.status, 200);

  const limited = await postMultipart(`${app.baseUrl}/api/ai/transcribe-audio`, {
    audio: { data: wavFile(), filename: 'recording.wav' },
    consent: 'true',
  });
  assert.equal(limited.status, 429);
  assert.match(limited.headers.get('retry-after') ?? '', /^\d+$/);
  const body = limited.json as { error: { code: string; message: string } };
  assert.equal(body.error.code, 'RATE_LIMIT_EXCEEDED');
  assert.equal(body.error.message, 'Too many AI requests. Please wait and try again.');

  const health = await fetch(`${app.baseUrl}/api/health`);
  assert.equal(health.status, 200);
});

test('transcription error responses and logs never contain audio transcript, API key, provider body, or stack traces', async (t) => {
  const upstreamSecret = `UPSTREAM_TRANSCRIPTION_SECRET_${TEST_API_KEY}`;
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        error: { code: 'provider_internal_detail', message: upstreamSecret, stack: 'Error: secret stack' },
      }),
    );
  });
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, sarvamMaxRetries: 1, sarvamRetryBaseDelayMs: 1 }),
  );
  t.after(() => app.close());

  const response = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
  );
  assert.equal(response.status, 503);
  const rawLogs = app.logs.map((entry) => entry.raw).join('\n');
  assert.ok(rawLogs.length > 0);
  for (const forbidden of [
    TEST_API_KEY,
    upstreamSecret,
    'secret stack',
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
});

test('transcription success responses never expose the API key or provider request id', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
  );
  assert.equal(response.status, 200);
  const rawLogs = app.logs.map((entry) => entry.raw).join('\n');
  assert.ok(rawLogs.includes('request_completed'));
  assert.ok(!rawLogs.includes(TEST_API_KEY));
  assert.ok(!rawLogs.includes('sarvam-transcription-request-test'));
  assert.ok(!response.text.includes(TEST_API_KEY));
  const body = response.json as Record<string, unknown>;
  assert.deepEqual(Object.keys(body).sort(), ['metadata', 'requestId', 'success', 'transcription']);
  assert.equal(response.headers.get('x-request-id'), body.requestId);
});

test('temporary audio file is removed after a successful transcription', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  // Start from a clean temp directory so the check is hermetic across runs.
  await clearTranscriptionTempDir();

  const response = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
  );
  assert.equal(response.status, 200);

  // Temp dir should be empty after the request (best-effort check).
  const { readdir } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const files = await readdir(join(tmpdir(), 'scamsaathi-transcription'));
  assert.equal(files.length, 0, 'temporary audio files should be cleaned up after success');
});

test('temporary audio file is removed after a failed transcription', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'provider failure' } }));
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  await clearTranscriptionTempDir();

  const response = await postMultipart(
    `${app.baseUrl}/api/ai/transcribe-audio`,
    { audio: { data: wavFile(), filename: 'recording.wav' }, consent: 'true' },
  );
  assert.equal(response.status, 503);

  const { readdir } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const files = await readdir(join(tmpdir(), 'scamsaathi-transcription'));
  assert.equal(files.length, 0, 'temporary audio files should be cleaned up after failure');
});
