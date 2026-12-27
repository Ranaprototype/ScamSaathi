import test from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config/env.js';
import {
  TEST_ALLOWED_ORIGIN,
  TEST_API_KEY,
  TEST_MESSAGE,
  makeTestConfig,
  postJson,
  sarvamSuccessBody,
  startMockSarvam,
  startTestApp,
  type SuccessAnalysisJson,
} from './helpers.js';

test('health endpoint returns only safe status metadata', async (t) => {
  const app = await startTestApp(makeTestConfig());
  t.after(() => app.close());

  const response = await fetch(`${app.baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type') ?? '', /application\/json/);
  const body = await response.json();
  assert.deepEqual(body, { status: 'ok', service: 'scamsaathi-api' });
  assert.equal(response.headers.get('x-powered-by'), null);
  assert.match(response.headers.get('x-request-id') ?? '', /^[0-9a-f-]{36}$/);
  assert.ok(!JSON.stringify(body).includes('key'));
  assert.ok(!JSON.stringify(body).includes('env'));
});

test('config loading uses safe defaults and rejects invalid numbers without echoing values', () => {
  const defaults = loadConfig({});
  assert.equal(defaults.port, 8787);
  assert.equal(defaults.sarvamApiKey, undefined);
  assert.equal(defaults.sarvamModel, 'sarvam-105b');
  assert.deepEqual(defaults.corsOrigins, ['http://localhost:5173', 'http://localhost:4173']);

  const configured = loadConfig({
    SARVAM_API_KEY: '  placeholder-key  ',
    SARVAM_BASE_URL: 'https://api.sarvam.ai/',
    PORT: '9000',
    CORS_ORIGIN: 'http://localhost:5173, https://example.test',
  });
  assert.equal(configured.sarvamApiKey, 'placeholder-key');
  assert.equal(configured.sarvamBaseUrl, 'https://api.sarvam.ai');
  assert.equal(configured.port, 9000);
  assert.deepEqual(configured.corsOrigins, ['http://localhost:5173', 'https://example.test']);

  assert.throws(() => loadConfig({ PORT: 'not-a-number' }), /PORT/);
  assert.throws(() => loadConfig({ PORT: '99999' }), /PORT/);
  assert.throws(() => loadConfig({ SARVAM_BASE_URL: 'not-a-url' }), /SARVAM_BASE_URL/);
  assert.throws(() => loadConfig({ CORS_ORIGIN: 'ftp://example.test' }), /CORS_ORIGIN/);
});

test('returns validated structured analysis for a valid consented request', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(sarvamSuccessBody());
  });
  t.after(() => mock.close());

  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(
    `${app.baseUrl}/api/ai/analyze-message`,
    { message: TEST_MESSAGE, language: 'auto', consent: true },
    { headers: { Origin: TEST_ALLOWED_ORIGIN } },
  );

  assert.equal(response.status, 200);
  const body = response.json as SuccessAnalysisJson;
  assert.equal(body.success, true);
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(response.headers.get('x-request-id'), body.requestId);
  assert.equal(body.metadata.provider, 'Sarvam');
  assert.equal(body.metadata.model, 'sarvam-105b');
  assert.equal(body.metadata.aiGenerated, true);
  assert.equal(body.analysis.summary, body.analysis.summary.trim());
  assert.ok(body.analysis.observations.length >= 1);
  assert.ok(body.analysis.limitations.length >= 1);
  assert.equal(mock.requests.length, 1);
  assert.ok(!response.text.includes(TEST_MESSAGE));
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.equal(response.headers.get('access-control-allow-origin'), TEST_ALLOWED_ORIGIN);
});

test('accepts a message exactly at the configured maximum length', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(sarvamSuccessBody());
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: 'a'.repeat(2000),
    language: 'en-IN',
    consent: true,
  });
  assert.equal(response.status, 200);
  assert.equal(mock.requests.length, 1);
});

test('rejects empty, whitespace-only, missing, and oversized messages with safe errors', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(500);
    res.end('should not be called');
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const invalidBodies: unknown[] = [
    { message: '', language: 'auto', consent: true },
    { message: '   \n\t ', language: 'auto', consent: true },
    { language: 'auto', consent: true },
    { message: 'a'.repeat(2001), language: 'auto', consent: true },
    { message: 123, language: 'auto', consent: true },
  ];

  for (const payload of invalidBodies) {
    const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, payload);
    assert.equal(response.status, 400);
    const body = response.json as {
      success: false;
      requestId: string;
      error: { code: string; message: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'INVALID_INPUT');
    assert.match(body.requestId, /^[0-9a-f-]{36}$/);
    assert.equal(typeof body.error.message, 'string');
    assert.ok(!response.text.includes('stack'));
  }
  assert.equal(mock.requests.length, 0);
});

test('rejects invalid or missing language values', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(500);
    res.end();
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  for (const payload of [
    { message: TEST_MESSAGE, language: 'fr-FR', consent: true },
    { message: TEST_MESSAGE, language: 'hi', consent: true },
    { message: TEST_MESSAGE, consent: true },
    { message: TEST_MESSAGE, language: 'auto' },
    { message: TEST_MESSAGE, language: 'auto', consent: true, model: 'other-model' },
    { message: TEST_MESSAGE, language: 'auto', consent: true, apiKey: 'attacker-key' },
  ]) {
    const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, payload);
    assert.equal(response.status, 400);
    const body = response.json as { success: false; error: { code: string } };
    assert.equal(body.success, false);
    if (!('consent' in payload)) {
      assert.equal(body.error.code, 'CONSENT_REQUIRED');
    } else {
      assert.equal(body.error.code, 'INVALID_INPUT');
    }
    assert.ok(!response.text.includes('attacker-key'));
  }
  assert.equal(mock.requests.length, 0);
});

test('rejects missing and false consent, but distinguishes invalid consent types', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(500);
    res.end();
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  for (const payload of [
    { message: TEST_MESSAGE, language: 'auto' },
    { message: TEST_MESSAGE, language: 'auto', consent: false },
  ]) {
    const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, payload);
    assert.equal(response.status, 400);
    const body = response.json as { success: false; error: { code: string; message: string } };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'CONSENT_REQUIRED');
    assert.match(body.error.message, /consent/i);
  }

  const stringConsent = await postJson(`${app.baseUrl}/api/ai/analyze-message`, {
    message: TEST_MESSAGE,
    language: 'auto',
    consent: 'true',
  });
  assert.equal(stringConsent.status, 400);
  assert.equal(
    (stringConsent.json as { error: { code: string } }).error.code,
    'INVALID_INPUT',
  );
  assert.equal(mock.requests.length, 0);
});

test('rejects malformed JSON and non-object JSON bodies safely', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(500);
    res.end();
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const malformed = await postJson(`${app.baseUrl}/api/ai/analyze-message`, null, {
    rawBody: '{"message": "unterminated',
  });
  assert.equal(malformed.status, 400);
  const malformedBody = malformed.json as {
    success: false;
    requestId: string;
    error: { code: string; message: string };
  };
  assert.equal(malformedBody.success, false);
  assert.equal(malformedBody.error.code, 'INVALID_INPUT');
  assert.equal(malformedBody.error.message, 'Request body must be valid JSON.');
  assert.ok(!malformed.text.includes('unterminated'));
  assert.ok(!malformed.text.includes('stack'));

  for (const rawBody of ['[]', '"just a string"', '42', 'null']) {
    const response = await postJson(`${app.baseUrl}/api/ai/analyze-message`, null, { rawBody });
    assert.equal(response.status, 400);
    assert.equal(
      (response.json as { error: { code: string } }).error.code,
      'INVALID_INPUT',
    );
  }
  assert.equal(mock.requests.length, 0);
});
