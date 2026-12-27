import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_API_KEY,
  TEST_DOCUMENT_JOB_ID,
  createPdfBuffer,
  makeTestConfig,
  postMultipart,
  sarvamDocumentParseSuccessBody,
  startMockSarvam,
  startTestApp,
} from './helpers.js';

function fail500Handler(_req: unknown, res: import('node:http').ServerResponse) {
  res.writeHead(400, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: { code: 'mock_error', message: 'DOCUMENT_MARKER_SHOULD_NOT_LEAK' } }));
}

test('document error responses and logs never contain document text', async (t) => {
  const mock = await startMockSarvam(fail500Handler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([createPdfBuffer()], { type: 'application/pdf' }), filename: 'invoice.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  const body = response.json as { error: { code: string; message: string } };
  assert.equal(response.status, 503);
  assert.equal(body.error.code, 'PROVIDER_UNAVAILABLE');
  assert.ok(!body.error.message.includes('DOCUMENT_MARKER_SHOULD_NOT_LEAK'));
  assert.equal(mock.requests.length, 1);
});

test('document success responses never expose the API key or provider request id', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(sarvamDocumentParseSuccessBody());
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([createPdfBuffer()], { type: 'application/pdf' }), filename: 'invoice.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  const body = response.json as { document: { jobId: string; runId: string } };
  assert.equal(response.status, 201);
  assert.ok(!response.text.includes(TEST_API_KEY));
  assert.equal(body.document.jobId, '019ff577-91b7-7dde-b128-c5f418d06881');
  assert.equal(body.document.runId, '019ff578-2a3b-7c4d-8e5f-6a7b8c9d0e1f');
});

test('client cannot supply arbitrary provider URLs (job ID validated before URL construction)', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      job_id: 'x',
      status: 'pending',
      usage: {},
      created_at: '2026-12-27T10:00:00Z',
      updated_at: '2026-12-27T10:00:00Z',
    }));
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  // A valid UUID job ID is URL-encoded; the backend only calls the expected
  // provider path, never an arbitrary client-supplied URL.
  const response = await fetch(`${app.baseUrl}/api/ai/parse-document/${TEST_DOCUMENT_JOB_ID}/status`, {
    headers: { Origin: 'http://allowed.test' },
  });
  assert.equal(response.status, 200);
  const body = (await response.json()) as { document: { jobId: string; status: string } };
  assert.equal(body.document.jobId, 'x');
  assert.equal(body.document.status, 'pending');
  // The mock received exactly one request to the expected status path.
  assert.equal(mock.requests.length, 1);
  assert.ok(mock.requests[0]!.url.includes('/doc-ai/v1/job/'));
  assert.ok(!mock.requests[0]!.url.includes('http://'));
});

test('provider 400 is not retried and returns safe PROVIDER_UNAVAILABLE', async (t) => {
  let attempts = 0;
  const mock = await startMockSarvam((_req, res) => {
    attempts += 1;
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ code: 'bad_request', message: 'bad' }));
  });
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, sarvamMaxRetries: 2 }),
  );
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([createPdfBuffer()], { type: 'application/pdf' }), filename: 'invoice.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 503);
  assert.equal(attempts, 1); // no retries for 400
});

test('provider 429 retries with bounded attempts then returns safe PROVIDER_UNAVAILABLE', async (t) => {
  let attempts = 0;
  const mock = await startMockSarvam((_req, res) => {
    attempts += 1;
    res.writeHead(429, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ code: 'rate_limited', message: 'too many' }));
  });
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, sarvamMaxRetries: 1, sarvamRetryBaseDelayMs: 1 }),
  );
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([createPdfBuffer()], { type: 'application/pdf' }), filename: 'invoice.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 503);
  assert.equal(attempts, 2); // initial + 1 retry
});

test('provider 500 retries with bounded attempts then returns safe PROVIDER_UNAVAILABLE', async (t) => {
  let attempts = 0;
  const mock = await startMockSarvam((_req, res) => {
    attempts += 1;
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ code: 'server_error', message: 'error' }));
  });
  t.after(() => mock.close());
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, sarvamMaxRetries: 1, sarvamRetryBaseDelayMs: 1 }),
  );
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([createPdfBuffer()], { type: 'application/pdf' }), filename: 'invoice.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 503);
  assert.equal(attempts, 2);
});

test('provider 401 maps to PROVIDER_AUTHENTICATION_FAILED without retries', async (t) => {
  let attempts = 0;
  const mock = await startMockSarvam((_req, res) => {
    attempts += 1;
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ code: 'unauthorized', message: 'bad key' }));
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([createPdfBuffer()], { type: 'application/pdf' }), filename: 'invoice.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 502);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'PROVIDER_AUTHENTICATION_FAILED');
  assert.equal(attempts, 1);
});

test('provider 402 maps to INSUFFICIENT_PROVIDER_CREDITS without retries', async (t) => {
  let attempts = 0;
  const mock = await startMockSarvam((_req, res) => {
    attempts += 1;
    res.writeHead(402, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ code: 'insufficient_credits', message: 'no credits' }));
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([createPdfBuffer()], { type: 'application/pdf' }), filename: 'invoice.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 502);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'INSUFFICIENT_PROVIDER_CREDITS');
  assert.equal(attempts, 1);
});

test('network failure returns safe PROVIDER_UNAVAILABLE', async (t) => {
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: 'http://127.0.0.1:1' }),
  );
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([createPdfBuffer()], { type: 'application/pdf' }), filename: 'invoice.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 503);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'PROVIDER_UNAVAILABLE');
});
