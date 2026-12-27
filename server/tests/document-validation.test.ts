import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TEST_API_KEY,
  TEST_DOCUMENT_JOB_ID,
  TEST_DOCUMENT_RUN_ID,
  createPdfBuffer,
  createInvalidPdfBuffer,
  makeTestConfig,
  postMultipart,
  sarvamDocumentParseSuccessBody,
  startMockSarvam,
  startTestApp,
  type SuccessDocumentParseJson,
} from './helpers.js';
import {
  isSupportedExtension,
  isSupportedMime,
  parsePdfPageCount,
  validateFileSignature,
} from '../src/schemas/document.schema.js';

function okHandler(_req: unknown, res: import('node:http').ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(sarvamDocumentParseSuccessBody());
}

function pdfFile(): Blob {
  return new Blob([createPdfBuffer()], { type: 'application/pdf' });
}

function invalidPdfFile(): Blob {
  return new Blob([createInvalidPdfBuffer()], { type: 'application/pdf' });
}

function textFile(): Blob {
  return new Blob(['this is not a pdf'], { type: 'application/pdf' });
}

test('returns validated document parse submission for a valid consented PDF upload', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(
    `${app.baseUrl}/api/ai/parse-document`,
    {
      file: { data: pdfFile(), filename: 'invoice.pdf' },
      consent: 'true',
      content_type: 'printed',
    },
    { headers: { Origin: 'http://allowed.test' } },
  );
  assert.equal(response.status, 201);
  assert.equal(mock.requests.length, 1);

  const body = response.json as SuccessDocumentParseJson;
  assert.equal(body.success, true);
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(response.headers.get('x-request-id'), body.requestId);
  assert.equal(body.document.jobId, TEST_DOCUMENT_JOB_ID);
  assert.equal(body.document.status, 'pending');
  assert.equal(body.document.runId, TEST_DOCUMENT_RUN_ID);
  assert.deepEqual(body.metadata, {
    provider: 'Sarvam',
    model: 'sarvam-vision-v1',
    aiGenerated: true,
  });

  const upstream = mock.requests[0]!;
  assert.equal(upstream.method, 'POST');
  assert.equal(upstream.url, '/doc-ai/v1/job/parse');
  assert.equal(upstream.headers['api-subscription-key'], TEST_API_KEY);
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://allowed.test');
  assert.ok(!response.text.includes(TEST_API_KEY));
});

test('rejects a request with no document file', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 400);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'DOCUMENT_INVALID_INPUT');
  assert.equal(mock.requests.length, 0);
});

test('rejects an empty document file', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: new Blob([], { type: 'application/pdf' }), filename: 'empty.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 400);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'DOCUMENT_INVALID_INPUT');
  assert.equal(mock.requests.length, 0);
});

test('rejects missing consent', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: pdfFile(), filename: 'invoice.pdf' },
    content_type: 'printed',
  });
  assert.equal(response.status, 400);
  const body = response.json as { error: { code: string; message: string } };
  assert.equal(body.error.code, 'DOCUMENT_CONSENT_REQUIRED');
  assert.match(body.error.message, /consent/i);
  assert.equal(mock.requests.length, 0);
});

test('rejects false consent', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: pdfFile(), filename: 'invoice.pdf' },
    consent: 'false',
    content_type: 'printed',
  });
  assert.equal(response.status, 400);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'DOCUMENT_CONSENT_REQUIRED');
  assert.equal(mock.requests.length, 0);
});

test('rejects unsupported MIME type', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: new Blob(['not a document'], { type: 'application/x-msdownload' }),
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 400);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'DOCUMENT_UNSUPPORTED_FORMAT');
  assert.equal(mock.requests.length, 0);
});

test('rejects unsupported file extension', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: pdfFile(), filename: 'invoice.exe' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 400);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'DOCUMENT_UNSUPPORTED_FORMAT');
  assert.equal(mock.requests.length, 0);
});

test('rejects a file whose signature does not match its declared PDF type', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: textFile(), filename: 'notapdf.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 400);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'DOCUMENT_UNSUPPORTED_FORMAT');
  assert.equal(mock.requests.length, 0);
});

test('rejects oversized document with DOCUMENT_TOO_LARGE', async (t) => {
  const app = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: 'http://127.0.0.1:1', maxDocumentSizeBytes: 100 }),
  );
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: pdfFile(), filename: 'big.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 413);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'DOCUMENT_TOO_LARGE');
});

test('rejects invalid PDF structure with DOCUMENT_INVALID_INPUT', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postMultipart(`${app.baseUrl}/api/ai/parse-document`, {
    file: { data: invalidPdfFile(), filename: 'bad.pdf' },
    consent: 'true',
    content_type: 'printed',
  });
  assert.equal(response.status, 400);
  const body = response.json as { error: { code: string } };
  assert.equal(body.error.code, 'DOCUMENT_INVALID_INPUT');
  assert.equal(mock.requests.length, 0);
});

test('rejects malformed multipart JSON body with DOCUMENT_INVALID_INPUT', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const boundary = '----test-boundary';
  const body = `--${boundary}\r\nContent-Disposition: form-data; name="consent"\r\n\r\ntrue\r\n--${boundary}--\r\n`;
  const response = await fetch(`${app.baseUrl}/api/ai/parse-document`, {
    method: 'POST',
    headers: {
      Origin: 'http://allowed.test',
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
    },
    body,
  });
  const responseBody = (await response.json()) as { error: { code: string } };
  assert.equal(response.status, 400);
  assert.equal(responseBody.error.code, 'DOCUMENT_INVALID_INPUT');
  assert.equal(mock.requests.length, 0);
});

test('supported format helpers cover the documented document set', () => {
  assert.ok(isSupportedMime('application/pdf'));
  assert.ok(isSupportedMime('image/jpeg'));
  assert.ok(isSupportedMime('image/png'));
  assert.ok(isSupportedMime('image/tiff'));
  assert.ok(!isSupportedMime('application/x-msdownload'));

  assert.ok(isSupportedExtension('.pdf'));
  assert.ok(isSupportedExtension('.jpg'));
  assert.ok(isSupportedExtension('.jpeg'));
  assert.ok(isSupportedExtension('.png'));
  assert.ok(isSupportedExtension('.tif'));
  assert.ok(isSupportedExtension('.tiff'));
  assert.ok(!isSupportedExtension('.exe'));
});

test('parsePdfPageCount returns null for non-PDF', () => {
  assert.equal(parsePdfPageCount(Buffer.from('not-a-pdf')), null);
  assert.equal(parsePdfPageCount(Buffer.from('')), null);
});

test('parsePdfPageCount parses page count from PDF structure', () => {
  assert.equal(parsePdfPageCount(createPdfBuffer(1)), 1);
  assert.equal(parsePdfPageCount(createPdfBuffer(5)), 5);
});

test('validateFileSignature accepts valid PDF signature', () => {
  const pdf = createPdfBuffer();
  assert.ok(validateFileSignature(pdf, 'application/pdf'));
});

test('validateFileSignature rejects mismatched signature', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  assert.ok(!validateFileSignature(png, 'application/pdf'));
});
