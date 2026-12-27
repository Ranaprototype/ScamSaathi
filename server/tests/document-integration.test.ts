import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_API_KEY,
  TEST_DOCUMENT_JOB_ID,
  createPdfBuffer,
  makeTestConfig,
  postMultipart,
  sarvamDocumentParseSuccessBody,
  sarvamDocumentStatusSuccessBody,
  sarvamDocumentResultsSuccessBody,
  startMockSarvam,
  startTestApp,
  type SuccessDocumentParseJson,
  type SuccessDocumentResultsJson,
  type SuccessDocumentStatusJson,
} from './helpers.js';

function parseHandler(status: string): (req: unknown, res: import('node:http').ServerResponse) => void {
  return (_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(sarvamDocumentParseSuccessBody({ status }));
  };
}

function statusHandler(status: string) {
  return (_req: unknown, res: import('node:http').ServerResponse) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(sarvamDocumentStatusSuccessBody({ status }));
  };
}

function resultsHandler(status: string) {
  return (_req: unknown, res: import('node:http').ServerResponse) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(sarvamDocumentResultsSuccessBody({ status }));
  };
}

test('returns validated pending job response from /parse-document', async (t) => {
  const mock = await startMockSarvam(parseHandler('pending'));
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([createPdfBuffer()], { type: 'application/pdf' }), filename: 'invoice.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 201);
  const body = response.json as SuccessDocumentParseJson;
  assert.equal(body.document.status, 'pending');
  assert.equal(mock.requests.length, 1);
});

test('returns validated running job status', async (t) => {
  const mock = await startMockSarvam(statusHandler('running'));
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await fetch(
    `${app.baseUrl}/api/ai/parse-document/${TEST_DOCUMENT_JOB_ID}/status`,
    { headers: { Origin: 'http://allowed.test' } },
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as SuccessDocumentStatusJson;
  assert.equal(body.document.status, 'running');
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0]!.headers['api-subscription-key'], TEST_API_KEY);
});

test('returns validated completed job status', async (t) => {
  const mock = await startMockSarvam(statusHandler('completed'));
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await fetch(
    `${app.baseUrl}/api/ai/parse-document/${TEST_DOCUMENT_JOB_ID}/status`,
    { headers: { Origin: 'http://allowed.test' } },
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as SuccessDocumentStatusJson;
  assert.equal(body.document.status, 'completed');
});

test('returns validated partially_completed job status', async (t) => {
  const mock = await startMockSarvam(statusHandler('partially_completed'));
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await fetch(
    `${app.baseUrl}/api/ai/parse-document/${TEST_DOCUMENT_JOB_ID}/status`,
    { headers: { Origin: 'http://allowed.test' } },
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as SuccessDocumentStatusJson;
  assert.equal(body.document.status, 'partially_completed');
});

test('returns validated failed job status', async (t) => {
  const mock = await startMockSarvam(statusHandler('failed'));
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await fetch(
    `${app.baseUrl}/api/ai/parse-document/${TEST_DOCUMENT_JOB_ID}/status`,
    { headers: { Origin: 'http://allowed.test' } },
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as SuccessDocumentStatusJson;
  assert.equal(body.document.status, 'failed');
});

test('returns validated rejected job status', async (t) => {
  const mock = await startMockSarvam(statusHandler('rejected'));
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await fetch(
    `${app.baseUrl}/api/ai/parse-document/${TEST_DOCUMENT_JOB_ID}/status`,
    { headers: { Origin: 'http://allowed.test' } },
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as SuccessDocumentStatusJson;
  assert.equal(body.document.status, 'rejected');
});

test('returns validated results for a completed job', async (t) => {
  const mock = await startMockSarvam(resultsHandler('completed'));
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await fetch(
    `${app.baseUrl}/api/ai/parse-document/${TEST_DOCUMENT_JOB_ID}/results`,
    { headers: { Origin: 'http://allowed.test' } },
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as SuccessDocumentResultsJson;
  assert.equal(body.document.status, 'completed');
  assert.equal(body.document.documents?.[0]?.filename, 'invoice.pdf');
  assert.equal(body.document.documents?.[0]?.pages?.[0]?.blocks?.[0]?.text, 'SYNTHETIC DOCUMENT CONTENT: This invoice is for payment of $5000 to Example Corp. Please share code 000000.');
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0]!.headers['api-subscription-key'], TEST_API_KEY);
});

test('returns validated results for a partially_completed job', async (t) => {
  const mock = await startMockSarvam(resultsHandler('partially_completed'));
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await fetch(
    `${app.baseUrl}/api/ai/parse-document/${TEST_DOCUMENT_JOB_ID}/results`,
    { headers: { Origin: 'http://allowed.test' } },
  );
  assert.equal(response.status, 200);
  const body = (await response.json()) as SuccessDocumentResultsJson;
  assert.equal(body.document.status, 'partially_completed');
});

test('results requested before completion returns provider 409 mapped safely', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(409, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ code: 'RESULTS_NOT_READY', message: 'Results not ready', job_status: 'pending' }));
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await fetch(
    `${app.baseUrl}/api/ai/parse-document/${TEST_DOCUMENT_JOB_ID}/results`,
    { headers: { Origin: 'http://allowed.test' } },
  );
  // 409 from provider is not retried; maps to PROVIDER_UNAVAILABLE
  assert.equal(response.status, 503);
  const body = (await response.json()) as { error: { code: string } };
  assert.equal(body.error.code, 'PROVIDER_UNAVAILABLE');
});

test('invalid job ID returns DOCUMENT_INVALID_INPUT without upstream call', async (t) => {
  const mock = await startMockSarvam(statusHandler('completed'));
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await fetch(`${app.baseUrl}/api/ai/parse-document/invalid!job%20id/status`, {
    headers: { Origin: 'http://allowed.test' },
  });
  assert.equal(response.status, 400);
  const body = (await response.json()) as { error: { code: string } };
  assert.equal(body.error.code, 'DOCUMENT_INVALID_INPUT');
  assert.equal(mock.requests.length, 0);
});

test('missing API key returns MISSING_API_CONFIGURATION without calling upstream', async (t) => {
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: 'http://127.0.0.1:1', sarvamApiKey: undefined }),
  );
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([createPdfBuffer()], { type: 'application/pdf' }), filename: 'invoice.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 503);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'MISSING_API_CONFIGURATION');
});
