# ScamSaathi Backend — Phase 22 (Sarvam 105B Analysis + Sarvam Mayura Translation + Sarvam Saaras v4 Transcription + Sarvam Vision Document AI)

Independent TypeScript/Express backend for **four real AI integrations**, each separately consented:

1. **Sarvam 105B message analysis** (`sarvam-105b`) via `POST /v2/chat/completions` (Phase 19).
2. **Sarvam Mayura message translation** (`mayura:v1`) via `POST /translate` (Phase 20, optional).
3. **Sarvam Saaras v4 voice transcription** (`saaras:v4`) via `POST /speech-to-text` (Phase 21, optional).
4. **Sarvam Vision Document AI Parse** (`sarvam-vision-v1`) via `POST /doc-ai/v1/job/parse` (Phase 22, optional).

The frontend never calls Sarvam directly and never receives the Sarvam API key. Document parsing is optional, never automatic, and never replaces the original document.

> **Status:** Phase 22 implementation, tested against mocked Sarvam upstream(s) and verified through the browser harness. A live Sarvam API call was **NOT performed** (no real credentials were used). This is not production-ready: authentication, persistence, RBAC, and additional Sarvam products remain out of scope.

## Architecture

```
server/
  src/
    config/env.ts              Validated server environment configuration
    schemas/analysis.schema.ts Request validation + strict model-output schema + JSON Schema sent to Sarvam
    schemas/translation.schema.ts Translation request validation + strict Mayura response schema
    schemas/document.schema.ts      Document parse request validation + strict Saaras Vision response schema
    services/sarvam.service.ts        Sarvam client: analysis + Mayura translation + Saaras transcription + Vision document parse (timeouts, bounded retries, response validation)
    services/analysis.service.ts      Orchestrates message analysis + metadata
    services/translation.service.ts   Orchestrates message translation + metadata
    services/transcription.service.ts Orchestrates voice transcription + metadata
    services/document.service.ts      Orchestrates document parse + metadata
    controllers/analysis.controller.ts Handles POST /api/ai/analyze-message
    controllers/translation.controller.ts Handles POST /api/ai/translate-message
    controllers/transcription.controller.ts Handles POST /api/ai/transcribe-audio + upload middleware
    controllers/document.controller.ts Handles POST /api/ai/parse-document + GET /status + GET /results + upload middleware
    routes/health.routes.ts    GET /api/health
    routes/analysis.routes.ts  POST /api/ai/analyze-message + POST /api/ai/translate-message + POST /api/ai/transcribe-audio + POST /api/ai/parse-document + GET /parse-document/:jobId/status + GET /parse-document/:jobId/results + rate limit
    middleware/request-id.ts   UUID request IDs + X-Request-Id response header
    middleware/cors.ts         Strict origin allowlist
    middleware/rate-limit.ts   In-memory per-IP fixed-window limiter (shared across AI endpoints)
    middleware/error-handler.ts Safe error envelope, JSON parse/body-limit handling
    utils/safe-errors.ts       AppError + ErrorCode types
    utils/logger.ts            Metadata-only JSON logger
    app.ts                     Express app assembly
    server.ts                  Start-up, optional .env loading, graceful shutdown
  tests/                       Node test runner suites with local mock Sarvam HTTP servers
  package.json                 Backend scripts/dependencies (independent of Vite frontend)
  tsconfig.json
  .env.example                 Placeholder-only environment template
```

Request flow — translation (`POST /api/ai/translate-message`):

1. Browser sends `{ input, sourceLanguage, targetLanguage, mode, outputScript, numeralsFormat, consent: true }`.
2. Backend validates strictly with Zod, requires `consent: true`, rejects empty/whitespace input, enforces Mayura's 1,000-character limit, validates source/target language/mode/output script/numerals format, rejects unexpected fields (including `apiKey`/`model`), applies rate limiting.
3. Backend calls `POST https://api.sarvam.ai/translate` with header `api-subscription-key: <SARVAM_API_KEY>`, `model: "mayura:v1"`, and only documented Mayura parameters; target language is an explicitly supported Mayura code (never `auto`); `auto` is valid only as source language detection.
4. Backend parses `{ request_id, translated_text, source_language_code }` and re-validates it with a strict Zod schema; unexpected provider fields are ignored.
5. Backend returns only original text, translated text, source/target language, and safe metadata. No raw input text, API key, upstream error body, or stack trace is returned.

## Requirements

- Node.js 20.12+ (developed/verified with Node v24.19.0). Uses built-in `fetch`, `AbortController`, and `process.loadEnvFile` (no `dotenv` dependency).
- npm.

## Installation

```powershell
# Backend
cd R:\SCAMSAATHI\server
npm install

# Frontend (from repository root)
cd R:\SCAMSAATHI
npm install
```

## Environment configuration

### Backend (`server/.env`)

Copy the placeholder template:

```powershell
cd R:\SCAMSAATHI\server
Copy-Item .env.example .env
```

Then edit `server/.env` locally. **Never commit `server/.env`** (it is ignored by `.gitignore`). Never put the API key in any `VITE_*` variable or frontend code.

| Variable | Default / required | Purpose |
|---|---|---|
| `SARVAM_API_KEY` | Empty / required for live AI | Sarvam API subscription key used by both analysis and translation. Generate manually in the Sarvam dashboard (shown once). Without it, `/api/health` still works; analysis and translation return `MISSING_API_CONFIGURATION`. |
| `SARVAM_BASE_URL` | `https://api.sarvam.ai` | Upstream base URL. Tests/harness point this to a local mock server. |
| `SARVAM_MODEL` | `sarvam-105b` | Server-side model choice for analysis; the frontend cannot specify a model. Mayura model `mayura:v1` is fixed server-side. |
| `SARVAM_TIMEOUT_MS` | `30000` | Per-attempt upstream request timeout (1000–120000). |
| `SARVAM_MAX_RETRIES` | `2` | Retries for transient HTTP statuses only (0–5). |
| `SARVAM_RETRY_BASE_DELAY_MS` | `500` | Exponential backoff base delay (0–10000). Attempt n waits `base * 2^(n-1)`. |
| `PORT` | `8787` | Backend listen port. |
| `CORS_ORIGIN` | `http://localhost:5173,http://localhost:4173` | Comma-separated exact browser origins allowed. |
| `MAX_MESSAGE_LENGTH` | `2000` | Maximum accepted message length for analysis (matches frontend counter). |
| `REQUEST_BODY_LIMIT_BYTES` | `16384` | Express JSON body size limit (1024–1048576). |
| `RATE_LIMIT_WINDOW_MS` | `60000` | In-memory rate-limit window. |
| `RATE_LIMIT_MAX` | `20` | Max AI requests per IP per window (shared by analysis + translation + transcription + document). |
| `MAX_DOCUMENT_SIZE_BYTES` | `20971520` (20 MB) | Maximum document upload size for parsing (1024–104857600). |

### Frontend (`.env`, optional; repository root)

Copy `.env.example` to `.env` only if the backend is not at `http://localhost:8787`:

```
VITE_API_BASE_URL=http://localhost:8787
```

`VITE_API_BASE_URL` is a non-secret base URL. **No secret may ever be placed in a `VITE_*` variable** because Vite exposes `VITE_*` values to browser JavaScript.

## Running

### Start the backend

```powershell
cd R:\SCAMSAATHI\server
npm run build
npm start
```

For local development without hot reload: `npm run dev` (builds then starts). Health check:

```powershell
Invoke-RestMethod http://localhost:8787/api/health
# status: ok, service: scamsaathi-api
```

Without `SARVAM_API_KEY`, the server starts in a safe unconfigured mode: `/api/health` returns 200; `/api/ai/analyze-message` and `/api/ai/translate-message` return 503 `MISSING_API_CONFIGURATION` without calling upstream.

### Start the frontend

```powershell
cd R:\SCAMSAATHI
npm run dev
```

Open `http://localhost:5173`, sign in with the existing demonstration session, New Investigation → **Message** tab. Translation is optional: enter a message, open the translation section, choose a target language, tick the separate translation consent, and click **Translate Message**.

For the production build/preview:

```powershell
npm run build
npm run preview -- --port 4173 --strictPort
```

## API Endpoints

### `GET /api/health`

Response `200`:

```json
{ "status": "ok", "service": "scamsaathi-api" }
```

No environment variables, credentials, or internal paths are exposed. `X-Request-Id` header is set.

### `POST /api/ai/translate-message`

Request `Content-Type: application/json`:

```json
{
  "input": "Suspicious message in an Indian language",
  "sourceLanguage": "auto",
  "targetLanguage": "en-IN",
  "mode": "formal",
  "outputScript": null,
  "numeralsFormat": "international",
  "consent": true
}
```

- `input`: required non-empty string (whitespace-only rejected), max 1,000 characters (Mayura limit).
- `sourceLanguage`: required; `auto` (automatic detection) or a Mayura-supported code.
- `targetLanguage`: required; a Mayura-supported code (`auto` is **not** a valid target).
- `mode`: optional; `formal` (default), `modern-colloquial`, `classic-colloquial`, or `code-mixed`.
- `outputScript`: optional; `null` (default), `roman`, `fully-native`, or `spoken-form-in-native`.
- `numeralsFormat`: optional; `international` (default) or `native`.
- `consent`: must be `true`; missing/false returns `TRANSLATION_CONSENT_REQUIRED`.
- Unexpected fields are rejected (including `apiKey` or `model`).
- Un-supported Mayura languages return `TRANSLATION_UNSUPPORTED_LANGUAGE`; input over 1,000 characters returns `TRANSLATION_TOO_LONG`.

Success `200`:

```json
{
  "success": true,
  "requestId": "uuid-from-backend",
  "translation": {
    "originalText": "Suspicious message in an Indian language",
    "translatedText": "Translated message",
    "sourceLanguage": "hi-IN",
    "targetLanguage": "en-IN"
  },
  "metadata": {
    "provider": "Sarvam",
    "model": "mayura:v1",
    "aiGenerated": true
  }
}
```

The response returns only original text, translated text, source/target language, and safe metadata
(both texts are the user's own data — the original was submitted by the user). The response never
includes the provider `request_id`, API key, upstream error body, or reasoning trace. Error responses
never echo the submitted input text. `X-Request-Id` matches `requestId`.

### `POST /api/ai/analyze-message`

Request `Content-Type: application/json`:

```json
{
  "message": "Synthetic example message text",
  "language": "auto",
  "consent": true
}
```

- `message`: required non-empty string (whitespace-only rejected), max 2000 characters (configurable).
- `language`: required; `auto` or one of `hi-IN`, `bn-IN`, `ta-IN`, `te-IN`, `gu-IN`, `kn-IN`, `ml-IN`, `mr-IN`, `pa-IN`, `od-IN`, `en-IN`.
- `consent`: must be `true`; missing/false returns `CONSENT_REQUIRED`.
- Unexpected fields are rejected (including `apiKey` or `model`).

Success `200`: `{ success: true, requestId, analysis: { summary, observations[], potential_indicators[], recommended_precautions[], limitations[] }, metadata: { provider: "Sarvam", model: "sarvam-105b", aiGenerated: true } }`.

### `POST /api/ai/parse-document`

Request `Content-Type: multipart/form-data`:

```
file: <File> (required; PDF, JPEG/JPG, PNG, TIFF/TIF)
consent: "true" (required)
content_type: "printed" | "handwritten" | "mixed" (required)
language: <BCP-47 code> (optional; e.g. en-IN, hi-IN)
```

- `file`: required non-empty file, max 20 MiB; extension/MIME/magic-byte validated; PDF page count validated (max 20 pages).
- `consent`: must be `true`; missing/false returns `DOCUMENT_CONSENT_REQUIRED` without calling upstream.
- `content_type`: must be `printed`, `handwritten`, or `mixed`.
- `language`: optional BCP-47 code; omitted = Sarvam default (`indic`).
- Unsupported formats return `DOCUMENT_UNSUPPORTED_FORMAT`; oversized files return `DOCUMENT_TOO_LARGE`; PDFs over 20 pages return `DOCUMENT_TOO_LONG`.

Success `201`:
```json
{
  "success": true,
  "requestId": "uuid-from-backend",
  "document": {
    "jobId": "sarvam-job-id",
    "status": "pending",
    "runId": "sarvam-run-id"
  },
  "metadata": {
    "provider": "Sarvam",
    "model": "sarvam-vision-v1",
    "aiGenerated": true
  }
}
```

### `GET /api/ai/parse-document/:jobId/status`

Proxy to Sarvam `GET /doc-ai/v1/job/{job_id}/status`. Returns `pending`, `running`, `completed`, `partially_completed`, `failed`, `rejected` with usage and per-document outcomes. Job ID is validated before URL construction; arbitrary client-supplied URLs are never fetched.

### `GET /api/ai/parse-document/:jobId/results`

Proxy to Sarvam `GET /doc-ai/v1/job/{job_id}/results?format=json`. Only valid after a terminal status. Returns validated digitise output with `documents[]`, each with `pages[]` and `blocks[]` (text, layout_tag, reading_order, coordinates, bbox_norm). Block text is HTML-escaped by the frontend and never rendered as raw HTML.

### Error responses

Consistent envelope:

```json
{ "success": false, "requestId": "uuid", "error": { "code": "...", "message": "..." } }
```

| HTTP | `error.code` | When |
|---|---|---|
| 400 | `TRANSLATION_INVALID_INPUT` | Malformed JSON, non-object body, invalid/missing/oversized input, invalid language/mode/output script/numerals format, unexpected fields |
| 400 | `TRANSLATION_CONSENT_REQUIRED` | Translation `consent` missing or false |
| 400 | `TRANSLATION_TOO_LONG` | Translation input exceeds Mayura's 1,000-character limit |
| 400 | `TRANSLATION_UNSUPPORTED_LANGUAGE` | Source/target language not supported by Sarvam Mayura (`auto` as target, or codes outside Mayura's 11 languages) |
| 400 | `INVALID_INPUT` | Analysis malformed JSON / non-object body / invalid message / invalid language / unexpected fields |
| 400 | `CONSENT_REQUIRED` | Analysis `consent` missing or false |
| 403 | `FORBIDDEN` | Browser `Origin` not in CORS allowlist |
| 404 | `NOT_FOUND` | Unknown route |
| 413 | `PAYLOAD_TOO_LARGE` | Request body exceeds `REQUEST_BODY_LIMIT_BYTES` |
| 429 | `RATE_LIMIT_EXCEEDED` | Per-IP AI request rate limit hit; includes `Retry-After` |
| 502 | `PROVIDER_AUTHENTICATION_FAILED` | Upstream 401/403; no retries |
| 502 | `INSUFFICIENT_PROVIDER_CREDITS` | Upstream 402; no retries |
| 502 | `INVALID_PROVIDER_RESPONSE` | Upstream non-JSON body, missing fields, or schema-invalid output |
| 503 | `MISSING_API_CONFIGURATION` | Server `SARVAM_API_KEY` not set |
| 503 | `PROVIDER_UNAVAILABLE` | Upstream 429/500/502/503 after bounded retries, or network failure |
| 504 | `PROVIDER_TIMEOUT` | Per-attempt upstream timeout (no retries) |
| 500 | `INTERNAL_ERROR` | Unexpected server error; internal details are not returned |

No stack traces are included in responses. Request validation errors do not echo the submitted message.

## Sarvam configuration details (Phase 20 — Mayura translation)

Verified against official Sarvam documentation on 2026-12-27:

- Base URL: `https://api.sarvam.ai`
- Endpoint: `POST /translate` (not `/v2/chat/completions`)
- Auth header: `api-subscription-key: <SARVAM_API_KEY>`
- Model: `mayura:v1` (fixed server-side; the browser cannot choose a model)
- 1,000-character maximum input per request
- Automatic source-language detection via `source_language_code: "auto"` (source only; not a target)
- Odia uses `od-IN` for the translation API

Supported Mayura languages (11): Bengali (`bn-IN`), English (`en-IN`), Gujarati (`gu-IN`), Hindi (`hi-IN`), Kannada (`kn-IN`), Malayalam (`ml-IN`), Marathi (`mr-IN`), Odia (`od-IN`), Punjabi (`pa-IN`), Tamil (`ta-IN`), Telugu (`te-IN`). Sarvam Mayura does **not** support all 22 Indian scheduled languages; unsupported languages are rejected with `TRANSLATION_UNSUPPORTED_LANGUAGE` and are not silently routed to `sarvam-translate:v1`.

Translation modes (Mayura): `formal` (default), `modern-colloquial`, `classic-colloquial`, `code-mixed`.

Output script options: `null`/default (no transliteration), `roman`, `fully-native`, `spoken-form-in-native`.

Numerals format: `international` (default) or `native`.

Request body sent to Sarvam contains only documented Mayura parameters: `input`, `source_language_code`, `target_language_code`, `model`, `mode`, `output_script`, `numerals_format`. No speaker gender or undocumented fields.

Response fields validated: `request_id` (string or null), `translated_text` (non-empty), `source_language_code` (a Mayura language code).

Retry policy: only upstream HTTP 429, 500, 502, 503 are retried (max `SARVAM_MAX_RETRIES`, exponential backoff). 400/401/402/403/404/413/422 and timeouts are not retried. Timeout per attempt `SARVAM_TIMEOUT_MS` default 30 s via `AbortController`. Map 401/403 → `PROVIDER_AUTHENTICATION_FAILED`; 402 → `INSUFFICIENT_PROVIDER_CREDITS`; timeout → `PROVIDER_TIMEOUT`; malformed/absent content → `INVALID_PROVIDER_RESPONSE`; exhausted transient/network → `PROVIDER_UNAVAILABLE`.

Mayura translates text only. It does not determine whether a message is fraudulent, verify a sender, check a link, confirm identity, or assign a risk classification.

## Privacy behaviour

- Raw input text and translated text are **not** logged by backend request logging (only method, path, HTTP status, duration, request ID, retry metadata are logged). Upstream error bodies are drained and never logged.
- No database, file storage, cache, or persistence of submitted messages, translations, or AI responses exists in this phase. All live in request/response memory only.
- No raw input or translated text is returned in backend error responses.
- On the frontend, Message-mode raw content is held in component memory for the request, then in a single-entry in-memory session store for the Results view; translation results live only in tab memory until cleared. Nothing is put in URL parameters, React Router history state, `localStorage`, or `sessionStorage`.
- Before translation, the UI shows an explicit consent panel explaining what will be sent, that it goes to Sarvam Mayura via the ScamSaathi backend, that no automatic redaction is applied before sending, that consent is not an anonymisation guarantee, and that translation is text conversion only (not fraud analysis).
- Translation consent is separate from analysis consent: ticking analysis consent does not cover translation and vice versa.
- Translation output is rendered as plain text with best-effort `redactPii` masking; masking is not a guarantee of complete anonymisation. The original message remains unchanged and is preserved as Observed Facts.

## Testing (mocked upstream; no key required)

```powershell
cd R:\SCAMSAATHI\server
npm run typecheck
npm test
```

Tests spin up local mock Sarvam HTTP servers and assert:

- **Validation (analysis):** health route, config loading, valid consented request, max-length boundary, empty/whitespace/missing/oversized messages, invalid/missing language + extra fields, missing/false consent, malformed/non-object JSON.
- **Sarvam integration (analysis):** documented V2 endpoint/headers/model/schema, structured output, missing API key, malformed upstream/provider JSON, missing choices/content, invalid model shapes (extra `risk`/`confidence`), timeout, 429/500/502/503 bounded retries & retry-then-success, 401/402/403 no-retry mapping.
- **Translation validation:** valid request with defaults, 1,000-character boundary, empty/whitespace/missing/non-string input, source language `auto`/explicit/invalid/unsupported, all 11 target languages accepted / `auto`/unsupported rejected, translation modes/output scripts/numerals formats validated, unexpected fields / client API key / client model rejected, missing/false consent, malformed JSON/non-object JSON/payload limit.
- **Translation integration:** documented Mayura `/translate` request with server-selected `mayura:v1` and documented parameters only, validated output with auto-detected source/selected target, missing API key, malformed provider JSON, invalid provider response structures (empty/missing/wrong-type fields, wrong `source_language_code`), timeout, 429/500/502/503 bounded retries & retry-then-success, 401/402/403 no-retry mapping, permanent errors not retried.
- **Security:** CORS allowlist/preflight/disallowed origin on both endpoints, request body limit 413, shared per-IP rate limit 429 + `Retry-After` protecting both endpoints while health stays available, logs/responses free of raw input/translated text/API key/provider body/stack traces, success responses/logs clean.

Browser/frontend verification (requires backend built + frontend build):

```powershell
# Build backend if needed
cd R:\SCAMSAATHI\server; npm run build

cd R:\SCAMSAATHI
npm run typecheck
npm run build
node scripts/verify-phase19.mjs
node scripts/verify-phase20.mjs
```

`verify-phase20.mjs` verifies the optional Mayura translation flow: consent required, target language selection, translation result with original vs translated separated, explicit analysis-input choice, no fabricated translations, no auto-translation, responsive rendering, and privacy (no raw text in URL/history/storage). It writes `docs/verification/phase-20/report.json` and screenshots.

## Optional live Sarvam API test (not performed by the automated harness)

A real key is **not** present in this repository. Obtain one manually from the Sarvam dashboard (and ensure credits are available; ₹100 free credits are documented on signup). Then configure it locally in `server/.env` only:

```powershell
cd R:\SCAMSAATHI\server
Copy-Item .env.example .env
notepad .env   # set SARVAM_API_KEY to your real key; never share or commit this file
npm run build
npm start
```

Call translation from another terminal (never expose the key to the frontend):

```powershell
$body = @{
  input = "आपका खाता रोक दिया जाएगा"
  sourceLanguage = "hi-IN"
  targetLanguage = "en-IN"
  mode = "formal"
  outputScript = $null
  numeralsFormat = "international"
  consent = $true
} | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://localhost:8787/api/ai/translate-message -ContentType 'application/json' -Body $body
```

Or use the browser UI at `http://localhost:5173` with the backend running. In the Phase 20 verification run, **live Sarvam testing was NOT PERFORMED**; all provider success/error scenarios were exercised against local mock Sarvam servers. Real Mayura output quality, latency, quota limits, and structured-output compliance must be validated separately with a real key.

## Out of scope in Phase 20

- Sarvam Translate (`sarvam-translate:v1`) — Mayura only, 11 languages.
- Saaras speech-to-text, audio uploads, Sarvam Vision / Document AI, document parsing.
- All 22 Indian scheduled languages; database; persistent translation history; real authentication; admin RBAC; community backend; external threat-intelligence APIs; payments; new dashboard screens; UI redesign; automatic translation of every investigation; unrelated Phase 18 bug fixes.
- Production deployment; real secrets management service; distributed rate limiting. The current in-memory rate limiter is single-instance only; the existing frontend demo session is not a security boundary.
