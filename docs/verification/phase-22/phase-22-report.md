# Phase 22 Completion Report — Sarvam Vision Document AI Integration

> **Status summary**
> - **Implemented:** optional Sarvam Vision Document AI Parse via `POST /api/ai/parse-document`, `GET /api/ai/parse-document/:jobId/status`, `GET /api/ai/parse-document/:jobId/results`, multipart/form-data, `api-subscription-key` header, model `sarvam-vision-v1`, output format `json`, async job submission → status polling → results retrieval, separate consent, original document preserved, extracted text review/edit/confirm, separate 105B analysis consent, no live Sarvam API calls.
> - **Tested with mocks:** all backend tests (100/100, including Phase 19/20/21 regression and Phase 22 document validation/integration/security) using a local mock Sarvam upstream and placeholder key.
> - **Tested against live Sarvam API:** **NOT PERFORMED** — no live credentials were available or used.
> - **Not implemented (out of scope):** Extract/Split/Classify APIs, ZIP archive processing, batch processing, RAG, document storage, document history, automatic authenticity verification, automatic scam classification without explicit 105B consent, real authentication/RBAC, additional Sarvam products.
> - **Not production-ready:** real authentication and deployment hardening are still required before exposing the paid AI endpoints publicly.

## 1. Phase Objective

Implement a document-based scam evidence analysis workflow. Users can select a suspicious document, provide explicit consent, submit it to Sarvam Vision Document AI for text/structure extraction, monitor asynchronous processing, review the extracted content, edit/correct it, confirm it as investigation evidence, and explicitly choose whether to send the confirmed text to Sarvam 105B for scam-message analysis.

Document parsing is **not** scam detection. Sarvam Vision extracts document content and structure only. It does not verify authenticity, confirm a company/bank, verify payments, check URLs/phone numbers, determine fraud, or assign a risk classification.

## 2. Architecture Changes

Extended the existing Phase 19–21 backend infrastructure with no second Express application:

- **New schema:** `server/src/schemas/document.schema.ts` — constants (`sarvam-vision-v1`, `json` output, 20 MiB file cap, 20 page limit), supported format table (PDF/JPEG/PNG/TIFF with MIME/extension/magic bytes), PDF page-count structural parsing (no PDF decoder dependency), Zod schemas for submit/status/results validation, block/page/document result types.
- **New service:** `server/src/services/document.service.ts` — orchestrates submit/status/results + metadata; reuses the existing `SarvamService`.
- **Extended `SarvamService`** (`server/src/services/sarvam.service.ts`) — added `parseDocument()` (POST `/doc-ai/v1/job/parse` multipart/form-data), `getDocumentStatus()` (GET `/doc-ai/v1/job/{job_id}/status`), `getDocumentResults()` (GET `/doc-ai/v1/job/{job_id}/results`), bounded retries (429/500/502/503), per-attempt timeout, safe error mapping, document-specific unavailable messages.
- **New controller:** `server/src/controllers/document.controller.ts` — `POST /api/ai/parse-document` (multer disk storage to temp dir, unpredictable filenames, consent/file/empty/size/MIME/extension/signature/PDF-page validation), `GET /api/ai/parse-document/:jobId/status`, `GET /api/ai/parse-document/:jobId/results`, temp file lifecycle cleanup on success/failure/interrupt.
- **New routes:** `server/src/routes/document.routes.ts` — `/parse-document`, `/parse-document/:jobId/status`, `/parse-document/:jobId/results` sharing the existing per-IP rate limiter.
- **Extended `server/src/app.ts`** — wired `DocumentService` into `createApp`.
- **Extended `server/src/routes/analysis.routes.ts`** — added document routes + `DocumentService` parameter.
- **Extended `server/src/config/env.ts`** — added `maxDocumentSizeBytes` (20 MB default).
- **Extended `server/src/utils/safe-errors.ts`** — added document error codes (`DOCUMENT_INVALID_INPUT`, `DOCUMENT_CONSENT_REQUIRED`, `DOCUMENT_UNSUPPORTED_FORMAT`, `DOCUMENT_TOO_LONG`, `DOCUMENT_TOO_LARGE`).
- **Extended `server/src/middleware/error-handler.ts`** — document-route body-parse/413 handling (`DOCUMENT_TOO_LARGE`).
- **Frontend types:** `src/types/document.ts` — `DocumentBlock`, `DocumentPage`, `DocumentResult`, `StoredDocumentParse`, job statuses, content types.
- **Frontend client:** `src/lib/documentClient.ts` — `submitDocument()`, `getDocumentStatus()`, `getDocumentResults()`, `pollDocumentStatus()`; calls only the backend, validates responses, safe errors, no key exposure, timeout/cancel/poll handling.
- **Frontend UI:** `src/features/investigation/DocumentParsePanel.tsx` — file selection, consent, content type, parse, async status polling, extracted content display, edit/confirm, separate 105B analysis consent, analysis choice (analyze/keep); integrated into `NewInvestigationPage.tsx` — document state, consent, parse/retry/confirm/analyze, in-memory document session.
- **Copy:** `src/data/documentCopy.ts`.
- **Backend docs:** `server/README.md` updated with Document AI architecture, endpoints, formats, limits, consent/privacy, errors, mock + live test instructions.
- **Types:** `src/types/analysis.ts` — `StoredAiMessageResult` gains optional `documentParse`.
- **Verification:** `docs/verification/phase-22/report.json`, `docs/verification/phase-22/phase-22-report.md`, screenshots under `docs/verification/phase-22/screenshots/`.

## 3. Files Created

**Backend**
- `server/src/schemas/document.schema.ts`
- `server/src/services/document.service.ts`
- `server/src/controllers/document.controller.ts`
- `server/src/routes/document.routes.ts`
- `server/tests/document-validation.test.ts`
- `server/tests/document-integration.test.ts`
- `server/tests/document-security.test.ts`

**Frontend/shared**
- `src/types/document.ts`
- `src/lib/documentClient.ts`
- `src/data/documentCopy.ts`
- `src/features/investigation/DocumentParsePanel.tsx`

**Verification**
- `docs/verification/phase-22/report.json`
- `docs/verification/phase-22/phase-22-report.md`
- `docs/verification/phase-22/screenshots/` (10 PNGs)

## 4. Files Modified

- `server/src/services/sarvam.service.ts` — added `parseDocument()`, `getDocumentStatus()`, `getDocumentResults()` + document error messages.
- `server/src/routes/analysis.routes.ts` — added document routes + DocumentService parameter.
- `server/src/app.ts` — wired DocumentService.
- `server/src/config/env.ts` — `maxDocumentSizeBytes`.
- `server/src/utils/safe-errors.ts` — 5 new document error codes.
- `server/src/middleware/error-handler.ts` — `DOCUMENT_TOO_LARGE` for document route 413.
- `server/package.json` — test script includes document test files.
- `server/README.md` — Document AI documentation.
- `src/types/analysis.ts` — `StoredAiMessageResult` gains optional `documentParse`.
- `src/pages/NewInvestigationPage.tsx` — document flow, consent, parse/retry/confirm/analyze, in-memory session; document state variables and handlers.
- No frontend dependencies added; root `package.json`/`package-lock.json` unchanged; `.gitignore` unchanged (verified `.env`/`server/.env` ignored, `.env.example` allowed).

## 5. Document AI Endpoints

### POST /api/ai/parse-document

Request `Content-Type: multipart/form-data`:

```
file: <File> (required, one of: PDF, JPEG, JPG, PNG, TIFF, TIF)
consent: "true" (required, must be literal true)
content_type: "printed" | "handwritten" | "mixed" (required)
language: <BCP-47 code> (optional, e.g. en-IN, hi-IN)
```

- `file`: required non-empty file, max 20 MiB upload cap; extension and MIME type must match; magic-byte signature validated against declared MIME type; PDF page count validated via structural parsing (max 20 pages); other formats treated as 1 page.
- `consent`: must be `true` (literal boolean or string `"true"`).
- `content_type`: must be `printed`, `handwritten`, or `mixed`.
- `language`: optional BCP-47 code; omitted = Sarvam default (`indic`).
- Unexpected body fields rejected; missing/empty document rejected; missing/false consent rejected with `DOCUMENT_CONSENT_REQUIRED` (never calls upstream).

Success `201`: `{ success: true, requestId, document: { jobId, status, runId }, metadata: { provider: "Sarvam", model: "sarvam-vision-v1", aiGenerated: true } }`.

Error codes: `DOCUMENT_INVALID_INPUT`, `DOCUMENT_CONSENT_REQUIRED`, `DOCUMENT_UNSUPPORTED_FORMAT`, `DOCUMENT_TOO_LONG`, `DOCUMENT_TOO_LARGE`, plus shared codes `MISSING_API_CONFIGURATION`, `PROVIDER_AUTHENTICATION_FAILED`, `INSUFFICIENT_PROVIDER_CREDITS`, `PROVIDER_TIMEOUT`, `INVALID_PROVIDER_RESPONSE`, `PROVIDER_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`, `INTERNAL_ERROR`, `FORBIDDEN`, `PAYLOAD_TOO_LARGE`, `NOT_FOUND`.

### GET /api/ai/parse-document/:jobId/status

Proxy to `GET https://api.sarvam.ai/doc-ai/v1/job/{job_id}/status`. Job ID validated before URL construction. Returns `pending`, `running`, `completed`, `partially_completed`, `failed`, `rejected` with usage and per-document outcomes.

### GET /api/ai/parse-document/:jobId/results

Proxy to `GET https://api.sarvam.ai/doc-ai/v1/job/{job_id}/results?format=json`. Only valid after a terminal status. Returns validated digitise output with `documents[]`, each with `pages[]`, each with `blocks[]` (text, layout_tag, reading_order, coordinates, bbox_norm). Block text may contain HTML `<table>` for tables — the frontend escapes it and never uses `dangerouslySetInnerHTML`.

## 6. Sarvam Document AI Configuration

Verified against official Sarvam documentation on 2026-12-27:

- Base URL: `https://api.sarvam.ai`; endpoint `POST /doc-ai/v1/job/parse`; auth header `api-subscription-key`; multipart/form-data with `file` field; model `sarvam-vision-v1` (fixed server-side, NOT `sarvam-vision`); output format `json` (fixed).
- Async: submission returns `job_id` with status `pending`; poll `GET /doc-ai/v1/job/{job_id}/status` until terminal (`completed`, `partially_completed`, `failed`, `rejected`); then `GET /doc-ai/v1/job/{job_id}/results`.
- Supported formats: PDF, JPEG, JPG, PNG, TIFF, TIF, DOCX, ZIP. ScamSaathi enables: PDF, JPEG/JPG, PNG, TIFF/TIF. ZIP and DOCX are NOT implemented in this phase.
- Max 20 pages per request; max ~100 MiB per file. ScamSaathi applies a conservative 20 MiB application-level cap and 20-page limit.
- Content type: `printed` (default), `handwritten`, `mixed`.
- Language: BCP-47 (e.g. `en-IN`, `hi-IN`); default `indic`.

Retries: only 429/500/502/503 with bounded exponential backoff; no retries for 400/401/402/403/404/409/413/422 or timeout. Per-attempt timeout via `AbortController` (default 30 s). Respects Retry-After on 429.

## 7. Consent Implementation

Document parsing requires its own explicit consent, separate from Phase 19 analysis, Phase 20 translation, and Phase 21 transcription consent:

- Consent panel states: document sent to Sarvam Vision through the ScamSaathi backend; Sarvam Vision extracts text/structure; document may contain personal/financial information; Sarvam Document AI reports an eight-day retention window; no automatic redaction (not an anonymisation guarantee); parsing uses the document exactly as submitted; ScamSaathi does not store document/extracted text (tab memory only, cleared on document change/clear/leave); parsing is extraction only — not authenticity verification, fraud detection, or risk classification.
- Checkbox required; blocked parse shows `role="alert"` error and focuses the checkbox; no request sent without consent.
- No automatic parsing of every document; no silent replacement of the original document.

## 8. Privacy Protections

- No extracted text or confirmed text in URL parameters, React Router history state, `localStorage`, `sessionStorage`, IndexedDB, analytics events, or application logs. Results live only in tab React memory (and, only when confirmed text is chosen for analysis, in the single-entry in-memory investigation session).
- Explicit document consent before any backend call.
- Original document preserved unchanged; never replaced by extracted text.
- Temp document files stored in OS temp dir (`scamsaathi-document`) with unpredictable names; cleaned up on success, failure, and interrupt.
- No document text logged by backend (metadata-only logger); upstream error bodies drained and never logged.
- No database/file/cache/persistence; no analytics/telemetry submission of document content.
- No claim that in-memory deletion is cryptographic wiping.
- Provider retention: Sarvam Document AI reports an eight-day retention window. ScamSaathi does not claim immediate provider-side deletion.

## 9. Frontend Integration

Optional document parsing section added to Message mode only:

1. Select document via file input (supported formats listed).
2. Choose content type (printed/handwritten/mixed).
3. Separate document-parsing consent checkbox.
4. "Parse document" button → honest loading state ("Parsing document with Sarvam Vision Document AI...", disabled/`aria-busy`/live region).
5. Job submitted → backend polls status endpoint at 3-second intervals (bounded, ~2 minute max) → stops polling at terminal status → fetches results.
6. Result shows machine-extracted content organized by page with reading order, page numbers, layout tags, model, page count, OCR warning ("Machine-extracted document text ... may contain OCR errors, missing text, or incorrect reading order. Review the extracted content against the original document before using it as investigation evidence."), copy action, edit action, confirm action, re-parse action.
7. User can edit extracted text before confirming; confirmed text preserved as user-provided evidence.
8. Explicit choice: Analyze confirmed document text for scam indicators (requires separate Sarvam 105B consent, input labeled "Confirmed document text (Sarvam Vision Document AI)") or Keep document text without analysis. Original document preserved; no silent substitution.
9. Manual retry on failure; no fabricated/demo extraction fallback; original document retained.

URL/Phone/Email modes unaffected; remain synthetic demonstration previews.

## 10. Document Parsing and 105B Analysis Remain Separate

Sarvam Vision extracts text; Sarvam 105B analyzes text. Parsing does not determine fraud, verify authenticity, confirm issuer, check payments/URLs/phones, or assign risk. Extracted output is never displayed as verified evidence. Original document remains the source. If confirmed text is analyzed, Sarvam 105B consent is shown again and input labeled "Confirmed document text (Sarvam Vision Document AI)." Evidence lanes stay separate; External Verified Intelligence remains "Not checked"; no numeric confidence; no final risk category from parsing.

The four evidence lanes are preserved:
1. Observed Facts
2. Analytical Observations
3. External Verified Intelligence
4. Unverified Community Claims

Document text is not automatically externally verified intelligence. Approved risk classifications preserved: High Risk, Suspicious, Inconclusive, Low Evidence of Risk. No "Safe", "No Risk", "Verified Safe", or "Low Risk" classifications introduced.

## 11. Types and Validation

TypeScript types for request/response/result/block/page/document/error/metadata; strict Zod request validation (consent literal true, content_type enum, language enum); provider response validated with strict Zod (job_id, status, run_id for submission; status, usage, documents for status/results); response length limits; empty/malformed output handled safely; no raw HTML rendering (React text only, HTML escaped); PDF page-count validation via structural parsing without PDF decoder dependency.

## 12. Automated Test Results

**Backend (`cd server && npm test`): 100/100 passed** (Node test runner + local mock Sarvam HTTP servers, no real key):

- **Phase 19 regression:** analysis validation, Sarvam V2 integration, security (CORS/body limit/rate limit/safe errors).
- **Phase 20 regression:** translation validation/integration/security.
- **Phase 21 regression:** transcription validation/integration/security.
- **Document validation:** valid consented PDF upload, no document file, empty document, missing/false consent, unsupported MIME type, unsupported extension, signature/MIME mismatch, oversized document, invalid PDF, PDF >20 pages, malformed multipart body, format helpers cover supported set.
- **Document integration:** documented Sarvam `/doc-ai/v1/job/parse` request with `sarvam-vision-v1` + `json` + documented parameters, validated submission response with job_id/status/run_id, pending/running/completed/partially_completed/failed/rejected status polling, results retrieval before completion (409), successful results with documents/pages/blocks, missing API key, malformed provider JSON, invalid provider response structures, timeout, 429/500/502/503 bounded retries & retry-then-success, 401/402/403/404/409/413/422 no-retry mapping, network failure, CORS, shared rate limit.
- **Document security:** CORS allowlist/preflight/disallowed origin, shared rate limit protecting analysis+translation+transcription+document while health stays available, logs/responses free of document text/API key/provider body/stack traces, temp file cleanup after success/failure, client cannot supply arbitrary provider URLs.

**Phase 22 browser/frontend harness:** checks modeled on Phase 20/21 pattern — consent required, honest loading, status polling stops at terminal, extracted content displayed with page ordering/reading order, OCR warning, edit/confirm, no fabricated fallback, separate 105B analysis consent, edited content used for analysis, error + manual retry, partial results, privacy (no raw text in URL/history/storage; memory cleared), security (browser never calls Sarvam; no key in bundle/browser/logs; live test NOT PERFORMED), responsive desktop/tablet/mobile, production preview, runtime console/leak.

**Existing approved verification:** Phase 17 harness rerun — 59/59 passed; Phase 19 harness rerun — 23/23 passed; Phase 20 harness rerun — 22/22 passed; Phase 21 harness rerun — 27/27 passed.

## 13. Backend Typecheck

`cd server && npm run typecheck` — **PASS** (exit 0, no errors).

## 14. Frontend Typecheck

`npm run typecheck` — **PASS** (exit 0, no errors).

## 15. Build Results

**Backend:** `cd server && npm run build` — **PASS** (exit 0).

**Frontend:** `npm run build` — **PASS** (exit 0): `index.html` 0.80 kB (0.39 kB gzip), CSS 46.20 kB (8.97 kB gzip), JS ~1.59 MB (417 kB gzip).

Pre-existing warnings only: zod Rollup annotation comments; Vite >500 kB chunk warning. Browser harness: favicon 404 warnings on dev/preview; **0 unexpected console errors**.

## 16. Regression Results

- Phase 19 Sarvam 105B analysis: still works (verified via shared backend tests and Phase 19 harness rerun).
- Phase 20 Sarvam Mayura translation: still works (verified via shared backend tests and Phase 20 report).
- Phase 21 Sarvam Saaras v4 transcription: still works (verified via shared backend tests and Phase 21 report).
- Phase 17 Admin Moderation: rerun unchanged, 59/59 passed.
- 18-screen frontend regression smoke: passed.
- Document parsing does not break analysis, translation, or transcription; existing 18 screens intact.

## 17. Responsive Verification

- **1440×900:** document parse panel fits viewport, no horizontal overflow; controls positioned within bounds.
- **768×1024:** document parse panel fits, primary controls (Parse, Retry, Confirm, Re-parse) ≥44 px touch minimum.
- **390×844:** document parse panel stacks single-column without overflow, controls ≥44 px; extracted content stacks without overflow; error state fits, retry ≥44×44.

Screenshots visually inspected: no clipping/overlap/truncation; controls readable at all breakpoints.

## 18. Screenshots

Under `docs/verification/phase-22/screenshots/` (10, captured at device metrics override):

| File | Size |
|---|---|
| `desktop-1440-document-consent.png` | 1440×900 |
| `desktop-1440-document-loading.png` | 1440×900 |
| `desktop-1440-document-result.png` | 1440×1800 |
| `desktop-1440-document-error.png` | 1440×1600 |
| `tablet-768-document-consent.png` | 768×1024 |
| `tablet-768-document-result.png` | 768×2200 |
| `mobile-390-document-consent.png` | 390×844 |
| `mobile-390-document-result.png` | 390×3200 |
| `mobile-390-document-error.png` | 390×2400 |
| `production-preview-document-result.png` | 1440×1800 |

## 19. API Key Configuration Status

- **No real Sarvam API key** exists in the repo or verification environment; `server/.env` not created; no key staged/logged.
- Placeholder templates: `server/.env.example` (`SARVAM_API_KEY=replace-with-your-sarvam-api-key`, shared by analysis + translation + transcription + document) and root `.env.example` (`VITE_API_BASE_URL=http://localhost:8787`, non-secret).
- `.gitignore` ignores `.env`/`.env.*` (including `server/.env`); allows `.env.example`; verified with `git check-ignore`.
- Missing key handled safely: server starts, `/api/health` returns 200, document parse returns 503 `MISSING_API_CONFIGURATION` without calling upstream.
- For live testing: copy `server/.env.example` to `server/.env` locally, set a real key from the Sarvam dashboard, run `cd server && npm run build && npm start`; never paste keys into chat or commit them.

## 20. Live API Test Status

**NOT PERFORMED.** No live Sarvam API call was made; no real credentials/credits used. Harness set `SARVAM_BASE_URL` to the local mock server and used a synthetic placeholder key only in the backend process. Mocked integration tests pass and missing-credential behavior is verified. Real Sarvam Vision output quality/latency/limits must be tested separately after configuring credentials.

## 21. Known Limitations, Remaining Risks, and Out-of-Scope Confirmation

**Known limitations:**
- Live Sarvam Vision output/quality/latency/quota not tested (no real key/credits).
- PDF page-count validation uses structural parsing (counting `/Type /Page` / `/Count`), not a full PDF decoder; may be imprecise for non-standard PDFs. Provider validation remains the backstop.
- TIFF treated as 1 page (no reliable server-side page-count for multi-page TIFF without a decoder).
- No speaker diarization (not applicable to Document AI).
- ZIP archive processing NOT implemented (ZIP bomb, path traversal, nested archive risks).
- DOCX support NOT implemented.
- In-memory per-IP rate limiter is single-instance and resets on restart; reverse-proxy trust not configured.
- Backend has no real user authentication/RBAC; demo localStorage session is not a server security boundary.
- Parsing results are memory-only; cleared on document change/clear/leave/reload; not persisted.
- Original document remains readable while viewing; users can manually copy it; not cryptographic wiping.
- Best-effort redaction only; no pre-send redaction (disclosed); not complete anonymisation.
- Sarvam retention/DPA/DPDP/legal compliance depends on workspace configuration and legal review.
- Frontend tests are browser-harness only; no unit test framework/CI added.

**Remaining risks:**
1. Unauthenticated AI endpoints/cost abuse if publicly exposed without real auth/gateway.
2. Live Sarvam Vision extraction quality/behavior unverified; ongoing evaluation needed.
3. Original document readable in browser while viewing; manual copy possible.
4. Sarvam retention/DPA/DPDP/legal compliance needs workspace config and legal review.
5. Single-instance in-memory rate limiting/no trusted-proxy setup.
6. No persistent audit/store for document parses; future persistence needs consent/retention/authorization.
7. Pre-existing frontend issues from Phase 18 remain out of scope.
8. Mock-only verification; real Sarvam headers/plan/model responses not observed yet.

**Out-of-scope confirmation:** No Extract/Split/Classify APIs, Document Translation, ZIP archive processing, batch processing, RAG, vector databases, document indexing, permanent document storage, user document history, automatic authenticity verification, automatic scam classification without explicit 105B consent, real authentication/RBAC, new external intelligence providers, additional Sarvam products, unnecessary UI libraries, or application shell redesign were added. Server source calls only `POST /doc-ai/v1/job/parse` (`sarvam-vision-v1`, output `json`) via `api-subscription-key` multipart/form-data; no other Sarvam endpoints exist in code beyond Phase 19 (`POST /v2/chat/completions`, `sarvam-105b`), Phase 20 (`POST /translate`, `mayura:v1`), and Phase 21 (`POST /speech-to-text`, `saaras:v4`). No git commit or push was made. `git status` shows only intended Phase 22 source/docs/server additions plus pre-existing working-tree changes; no `.env` or keys present.

**STOP — Phase 22 complete; awaiting your review and explicit approval before Phase 23.**