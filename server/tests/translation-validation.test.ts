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
import {
  MAYURA_LANGUAGES,
  MAYURA_MAX_INPUT_LENGTH,
  TRANSLATION_MODES,
  TRANSLATION_NUMERALS_FORMATS,
  TRANSLATION_OUTPUT_SCRIPTS,
} from '../src/schemas/translation.schema.js';

function okHandler(_req: unknown, res: import('node:http').ServerResponse) {
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(sarvamTranslationSuccessBody());
}

test('returns validated translation for a valid consented request and default options', async (t) => {
  const mock = await startMockSarvam((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      sarvamTranslationSuccessBody({
        translated_text: TEST_TRANSLATED_TEXT,
        source_language_code: 'en-IN',
      }),
    );
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(
    `${app.baseUrl}/api/ai/translate-message`,
    VALID_TRANSLATION_REQUEST,
  );
  assert.equal(response.status, 200);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0]!.url, '/translate');

  const body = response.json as SuccessTranslationJson;
  assert.equal(body.success, true);
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
  assert.equal(response.headers.get('x-request-id'), body.requestId);
  assert.deepEqual(body.translation, {
    originalText: TEST_TRANSLATION_INPUT,
    translatedText: TEST_TRANSLATED_TEXT,
    sourceLanguage: 'en-IN',
    targetLanguage: 'hi-IN',
  });
  assert.deepEqual(body.metadata, {
    provider: 'Sarvam',
    model: 'mayura:v1',
    aiGenerated: true,
  });
  assert.deepEqual(Object.keys(body).sort(), ['metadata', 'requestId', 'success', 'translation']);
  assert.deepEqual(Object.keys(body.translation).sort(), [
    'originalText',
    'sourceLanguage',
    'targetLanguage',
    'translatedText',
  ]);
  assert.ok(!response.text.includes('sarvam-translation-request-test'));
  assert.ok(!response.text.includes(TEST_API_KEY));
});

test('applies documented defaults when optional translation options are omitted', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
    input: TEST_TRANSLATION_INPUT,
    sourceLanguage: 'auto',
    targetLanguage: 'en-IN',
    consent: true,
  });
  assert.equal(response.status, 200);
  const upstream = mock.requests[0]!.bodyJson as Record<string, unknown>;
  assert.equal(upstream.model, 'mayura:v1');
  assert.equal(upstream.mode, 'formal');
  assert.equal(upstream.output_script, null);
  assert.equal(upstream.numerals_format, 'international');
});

test('accepts input exactly at the Mayura 1,000-character limit and rejects longer input with TRANSLATION_TOO_LONG', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const maxResponse = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
    ...VALID_TRANSLATION_REQUEST,
    input: 'a'.repeat(MAYURA_MAX_INPUT_LENGTH),
  });
  assert.equal(maxResponse.status, 200);
  assert.equal(mock.requests.length, 1);
  assert.equal(mock.requests[0]!.bodyJson !== undefined, true);

  const before = mock.requests.length;
  const tooLong = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
    ...VALID_TRANSLATION_REQUEST,
    input: 'b'.repeat(MAYURA_MAX_INPUT_LENGTH + 1),
  });
  assert.equal(tooLong.status, 400);
  const body = tooLong.json as {
    success: false;
    requestId: string;
    error: { code: string; message: string };
  };
  assert.equal(body.success, false);
  assert.equal(body.error.code, 'TRANSLATION_TOO_LONG');
  assert.match(body.error.message, /1000/);
  assert.match(body.requestId, /^[0-9a-f-]{36}$/);
  assert.ok(!tooLong.text.includes('bbbbbbbb'));
  assert.equal(mock.requests.length, before);
});

test('rejects empty, whitespace-only, missing, and non-string input safely', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const marker = 'validation-input-marker-never-echoed';
  const bodies: unknown[] = [
    { ...VALID_TRANSLATION_REQUEST, input: '' },
    { ...VALID_TRANSLATION_REQUEST, input: '   \n\t  ' },
    { ...VALID_TRANSLATION_REQUEST, input: undefined },
    { ...VALID_TRANSLATION_REQUEST, input: 12345 },
    { ...VALID_TRANSLATION_REQUEST, input: null },
    { ...VALID_TRANSLATION_REQUEST, input: `   ${marker}   `, targetLanguage: 'xx' },
  ];
  for (const payload of bodies) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, payload);
    assert.equal(response.status, 400);
    const body = response.json as {
      success: false;
      requestId: string;
      error: { code: string; message: string };
    };
    assert.equal(body.success, false);
    assert.equal(body.error.code, 'TRANSLATION_INVALID_INPUT');
    assert.equal(typeof body.error.message, 'string');
    assert.ok(!response.text.includes(marker));
    assert.ok(!response.text.includes('stack'));
    assert.ok(!response.text.includes(TEST_API_KEY));
  }
  assert.equal(mock.requests.length, 0);
});

test('validates source language: auto, explicit Mayura codes, invalid, and unsupported codes', async (t) => {
  const mock = await startMockSarvam((req, res) => {
    const body = req.bodyJson as { source_language_code?: string };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      sarvamTranslationSuccessBody({
        source_language_code:
          body.source_language_code === 'auto' ? 'en-IN' : body.source_language_code,
      }),
    );
  });
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const auto = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
    ...VALID_TRANSLATION_REQUEST,
    sourceLanguage: 'auto',
  });
  assert.equal(auto.status, 200);
  assert.equal(
    (auto.json as SuccessTranslationJson).translation.sourceLanguage,
    'en-IN',
  );

  const explicit = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
    ...VALID_TRANSLATION_REQUEST,
    sourceLanguage: 'hi-IN',
    targetLanguage: 'en-IN',
  });
  assert.equal(explicit.status, 200);
  assert.equal(mock.requests.length, 2);
  assert.equal(
    (mock.requests[1]!.bodyJson as { source_language_code: string }).source_language_code,
    'hi-IN',
  );

  for (const sourceLanguage of ['hindi', 'HI-IN', 'hi_IN', '', 'auto ', 123]) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
      ...VALID_TRANSLATION_REQUEST,
      sourceLanguage,
    });
    assert.equal(response.status, 400, String(sourceLanguage));
    assert.equal(
      (response.json as { error: { code: string } }).error.code,
      'TRANSLATION_INVALID_INPUT',
      String(sourceLanguage),
    );
  }

  for (const sourceLanguage of ['as-IN', 'ur-IN', 'or-IN', 'fr-FR']) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
      ...VALID_TRANSLATION_REQUEST,
      sourceLanguage,
    });
    assert.equal(response.status, 400, sourceLanguage);
    assert.equal(
      (response.json as { error: { code: string } }).error.code,
      'TRANSLATION_UNSUPPORTED_LANGUAGE',
      sourceLanguage,
    );
    assert.ok(!response.text.includes('sarvam-translate'), sourceLanguage);
  }
  assert.equal(mock.requests.length, 2);
});

test('validates target language: all 11 Mayura languages accepted; auto and unsupported languages rejected', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  for (const targetLanguage of MAYURA_LANGUAGES) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
      ...VALID_TRANSLATION_REQUEST,
      sourceLanguage: 'en-IN',
      targetLanguage,
    });
    assert.equal(response.status, 200, targetLanguage);
    assert.equal(
      (response.json as SuccessTranslationJson).translation.targetLanguage,
      targetLanguage,
    );
    const lastUpstream = mock.requests[mock.requests.length - 1]!.bodyJson as {
      target_language_code: string;
      model: string;
    };
    assert.equal(lastUpstream.target_language_code, targetLanguage);
    assert.equal(lastUpstream.model, 'mayura:v1');
  }
  assert.equal(mock.requests.length, MAYURA_LANGUAGES.length);

  for (const targetLanguage of ['hi', 'EN-IN', 'hi_IN', '', 123]) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
      ...VALID_TRANSLATION_REQUEST,
      targetLanguage,
    });
    assert.equal(response.status, 400, String(targetLanguage));
    assert.equal(
      (response.json as { error: { code: string } }).error.code,
      'TRANSLATION_INVALID_INPUT',
      String(targetLanguage),
    );
  }

  for (const targetLanguage of ['auto', 'as-IN', 'ur-IN', 'or-IN', 'fr-FR']) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
      ...VALID_TRANSLATION_REQUEST,
      targetLanguage,
    });
    assert.equal(response.status, 400, targetLanguage);
    const body = response.json as { error: { code: string; message: string } };
    assert.equal(body.error.code, 'TRANSLATION_UNSUPPORTED_LANGUAGE', targetLanguage);
    if (targetLanguage === 'auto') {
      assert.match(body.error.message, /not a valid target language/i);
    }
    assert.ok(!response.text.includes('sarvam-translate'), targetLanguage);
  }
  assert.equal(mock.requests.length, MAYURA_LANGUAGES.length);
});

test('validates translation mode, output script, and numerals format', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  for (const mode of TRANSLATION_MODES) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
      ...VALID_TRANSLATION_REQUEST,
      mode,
    });
    assert.equal(response.status, 200, mode);
    assert.equal(
      (mock.requests[mock.requests.length - 1]!.bodyJson as { mode: string }).mode,
      mode,
    );
  }
  for (const outputScript of [null, ...TRANSLATION_OUTPUT_SCRIPTS]) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
      ...VALID_TRANSLATION_REQUEST,
      outputScript,
    });
    assert.equal(response.status, 200, String(outputScript));
    assert.equal(
      (mock.requests[mock.requests.length - 1]!.bodyJson as { output_script: unknown })
        .output_script,
      outputScript,
    );
  }
  for (const numeralsFormat of TRANSLATION_NUMERALS_FORMATS) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
      ...VALID_TRANSLATION_REQUEST,
      numeralsFormat,
    });
    assert.equal(response.status, 200, numeralsFormat);
    assert.equal(
      (
        mock.requests[mock.requests.length - 1]!.bodyJson as {
          numerals_format: string;
        }
      ).numerals_format,
      numeralsFormat,
    );
  }
  const acceptedCount = mock.requests.length;

  for (const payload of [
    { ...VALID_TRANSLATION_REQUEST, mode: 'casual' },
    { ...VALID_TRANSLATION_REQUEST, mode: 'sarvam-translate' },
    { ...VALID_TRANSLATION_REQUEST, outputScript: 'native' },
    { ...VALID_TRANSLATION_REQUEST, outputScript: 'latin' },
    { ...VALID_TRANSLATION_REQUEST, numeralsFormat: 'western' },
    { ...VALID_TRANSLATION_REQUEST, numeralsFormat: 'indian' },
  ]) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, payload);
    assert.equal(response.status, 400);
    assert.equal(
      (response.json as { error: { code: string } }).error.code,
      'TRANSLATION_INVALID_INPUT',
    );
  }
  assert.equal(mock.requests.length, acceptedCount);
});

test('requires explicit consent and distinguishes missing/false consent from invalid types', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  for (const payload of [
    { ...VALID_TRANSLATION_REQUEST, consent: undefined },
    { ...VALID_TRANSLATION_REQUEST, consent: false },
  ]) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, payload);
    assert.equal(response.status, 400);
    const body = response.json as { error: { code: string; message: string } };
    assert.equal(body.error.code, 'TRANSLATION_CONSENT_REQUIRED');
    assert.match(body.error.message, /consent/i);
  }

  const stringConsent = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
    ...VALID_TRANSLATION_REQUEST,
    consent: 'true',
  });
  assert.equal(stringConsent.status, 400);
  assert.equal(
    (stringConsent.json as { error: { code: string } }).error.code,
    'TRANSLATION_INVALID_INPUT',
  );
  assert.equal(mock.requests.length, 0);
});

test('rejects unexpected fields, client-supplied API keys, and client-supplied models without echoing them', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  for (const extra of [
    { apiKey: 'attacker-key' },
    { api_key: 'attacker-key' },
    { model: 'sarvam-translate:v1' },
    { speaker_gender: 'Female' },
    { extra: true },
  ]) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, {
      ...VALID_TRANSLATION_REQUEST,
      ...extra,
    });
    assert.equal(response.status, 400);
    assert.equal(
      (response.json as { error: { code: string } }).error.code,
      'TRANSLATION_INVALID_INPUT',
    );
    assert.ok(!response.text.includes('attacker-key'));
    assert.ok(!response.text.includes('sarvam-translate:v1'));
  }
  assert.equal(mock.requests.length, 0);
});

test('rejects malformed JSON, non-object JSON, and payload limit violations safely', async (t) => {
  const mock = await startMockSarvam(okHandler);
  t.after(() => mock.close());
  const app = await startTestApp(makeTestConfig({ sarvamBaseUrl: mock.url }));
  t.after(() => app.close());

  const malformed = await postJson(`${app.baseUrl}/api/ai/translate-message`, null, {
    rawBody: '{"input": "unterminated',
  });
  assert.equal(malformed.status, 400);
  const malformedBody = malformed.json as {
    success: false;
    requestId: string;
    error: { code: string; message: string };
  };
  assert.equal(malformedBody.success, false);
  assert.equal(malformedBody.error.code, 'TRANSLATION_INVALID_INPUT');
  assert.equal(malformedBody.error.message, 'Request body must be valid JSON.');
  assert.ok(!malformed.text.includes('unterminated'));
  assert.ok(!malformed.text.includes('stack'));

  for (const rawBody of ['[]', '"just a string"', '42', 'null']) {
    const response = await postJson(`${app.baseUrl}/api/ai/translate-message`, null, {
      rawBody,
    });
    assert.equal(response.status, 400);
    assert.equal(
      (response.json as { error: { code: string } }).error.code,
      'TRANSLATION_INVALID_INPUT',
    );
  }

  const oversized = await startTestApp(
    makeTestConfig({ sarvamBaseUrl: mock.url, requestBodyLimitBytes: 1024 }),
  );
  t.after(() => oversized.close());
  const tooLarge = await postJson(`${oversized.baseUrl}/api/ai/translate-message`, {
    ...VALID_TRANSLATION_REQUEST,
    input: 'x'.repeat(2000),
  });
  assert.equal(tooLarge.status, 413);
  assert.equal(
    (tooLarge.json as { error: { code: string } }).error.code,
    'PAYLOAD_TOO_LARGE',
  );
  assert.ok(!tooLarge.text.includes('xxxxxxxx'));
  assert.equal(mock.requests.length, 0);
});
