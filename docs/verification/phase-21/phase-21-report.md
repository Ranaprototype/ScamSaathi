# Phase 21 Completion Report — Sarvam Saaras v4 Voice Transcription Integration

> **Status summary**
> - **Implemented:** optional Sarvam Saaras v4 voice speech-to-text transcription via `POST /api/ai/transcribe-audio`, multipart/form-data, `api-subscription-key` header, model `saaras:v4`, mode `transcribe`, 30-second REST limit, supported formats WAV/MP3/AAC/AIFF/OGG/OPUS/FLAC/MP4/M4A/AMR/WMA/WebM, response fields `request_id`/`translated_text`/`source_language_code`/`language_probability`, separate consent, original audio preserved, transcript review/edit/confirm, separate 105B analysis consent, no live Sarvam API calls.
> - **Tested with mocks:** all backend tests (100/100, including Phase 19/20 regression and Phase 21 transcription validation/integration/security) using a local mock Sarvam upstream and placeholder key.
> - **Tested against live Sarvam API:** **NOT PERFORMED** — no live credentials were available or used.
> - **Not implemented (out of scope):** speaker diarization (not available on Saaras v4 REST), translation mode on Saaras (only `transcribe`), audio duration validation for non-WAV formats (relies on Sarvam 400 rejection + size/MIME/extension/signature controls), database/persistence, real auth/RBAC, persistent history, community backend, payments, new dashboard screens, UI redesign.
> - **Not production-ready:** real authentication and deployment hardening are still required before exposing the paid AI endpoints publicly.

## 1. Phase Objective

Add an optional Sarvam Saaras v4 voice transcription feature to ScamSaathi's New Investigation Message workflow, helping users convert suspicious audio recordings to text for analysis. Transcription is optional, never automatic, never replaces the original recording, and requires its own explicit consent. It remains strictly separate from Sarvam 105B analysis: transcription converts speech to text; analysis assesses fraud indicators.

Expected workflow: New Investigation → Message → select audio recording → review and consent → backend validates → backend calls Sarvam Saaras v4 → backend validates transcription → frontend shows transcript → user edits/confirms → user chooses whether to analyze confirmed transcript (separate 105B consent) or keep without analysis.

## 2. Architecture Changes

Reused the Phase 19/20 backend infrastructure with no second Express application:

- **New schema:** `server/src/schemas/transcription.schema.ts` — strict Zod request validation (consent only), strict Saaras v4 response validation; 23 supported languages, 30-second REST limit, 25 MB upload cap, MIME/extension/magic-byte format table, WAV RIFF header duration parsing (no audio decoder dependency).
- **New service:** `server/src/services/transcription.service.ts` — orchestrates transcription + metadata; reuses the existing `SarvamService.transcribeAudio()`.
- **Extended `SarvamService`** (`server/src/services/sarvam.service.ts`) — added `transcribeAudio()` calling `POST /speech-to-text` as multipart/form-data with `model: saaras:v4`, `mode: transcribe`, bounded retries (429/500/502/503), per-attempt timeout, safe error mapping, parameterized timeout/unavailable messages.
- **New controller:** `server/src/controllers/transcription.controller.ts` — `POST /api/ai/transcribe-audio`, explicit consent, multer disk storage to temp dir (`scamsaathi-transcription`), unpredictable filenames, file/empty/size/MIME/extension/signature/WAV-duration validation, temp file lifecycle cleanup on success/failure/interrupt.
- **Extended `server/src/routes/analysis.routes.ts`** — added `/transcribe-audio` route sharing the existing per-IP rate limiter with `/analyze-message` and `/translate-message`.
- **Extended `server/src/app.ts`** — wired `TranscriptionService` into `createApp`.
- **Extended `server/src/config/env.ts`** — added `maxAudioSizeBytes` config (25 MB default).
- **Extended `server/src/utils/safe-errors.ts`** — added transcription error codes (`TRANSCRIPTION_INVALID_INPUT`, `TRANSCRIPTION_CONSENT_REQUIRED`, `TRANSCRIPTION_UNSUPPORTED_FORMAT`, `TRANSCRIPTION_TOO_LONG`, `TRANSCRIPTION_TOO_LARGE`).
- **Extended `server/src/middleware/error-handler.ts`** — transcription-aware error mapping.
- **Frontend types:** `src/types/transcription.ts` — `StoredAudioTranscription`, `StoredTranscriptionState`.
- **Frontend client:** `src/lib/transcriptionClient.ts` — `transcribeAudioFile()` calls only the backend, validates responses, safe errors, no key exposure; timeout/cancel handling; removed broken duplicate `translateMessageText`.
- **Frontend UI:** `src/features/investigation/VoiceTranscriptionPanel.tsx` — file selection, consent, transcribe, transcript display, edit/confirm, separate 105B analysis consent, analysis choice (analyze/keep); integrated into `NewInvestigationPage.tsx` — transcription state, consent, transcribe/retry/confirm/analyze, in-memory transcription session.
- **Copy:** `src/data/transcriptionCopy.ts`.
- **Backend docs:** `server/README.md` updated with Saaras v4 architecture, endpoint, formats, limits, consent/privacy, errors, mock + live test instructions.
- **Verification:** `docs/verification/phase-21/report.json`, `docs/verification/phase-21/phase-21-report.md`, screenshots under `docs/verification/phase-21/screenshots/`.

## 3. Files Created

**Backend**
- `server/src/schemas/transcription.schema.ts`
- `server/src/services/transcription.service.ts`
- `server/src/controllers/transcription.controller.ts`
- `server/tests/transcription-validation.test.ts`
- `server/tests/transcription-integration.test.ts`
- `server/tests/transcription-security.test.ts`

**Frontend/shared**
- `src/types/transcription.ts`
- `src/lib/transcriptionClient.ts`
- `src/data/transcriptionCopy.ts`
- `src/features/investigation/VoiceTranscriptionPanel.tsx`

**Verification**
- `docs/verification/phase-21/report.json`
- `docs/verification/phase-21/phase-21-report.md`
- `docs/verification/phase-21/screenshots/` (10 PNGs)

## 4. Files Modified

- `server/src/services/sarvam.service.ts` — added `transcribeAudio()` + parameterized fetchWithTimeout/mapHttpError messages.
- `server/src/routes/analysis.routes.ts` — added transcribe route + shared rate limiter.
- `server/src/app.ts` — wired TranscriptionService.
- `server/src/config/env.ts` — `maxAudioSizeBytes` already present.
- `server/src/utils/safe-errors.ts` — 5 new transcription error codes.
- `server/package.json` — test script includes transcription test files.
- `server/README.md` — Saaras v4 documentation.
- `src/pages/NewInvestigationPage.tsx` — transcription flow, consent, transcribe/retry/confirm/analyze, in-memory session; fixed `translateMessageText` import source and `handleTranslate` body; fixed `TranscriptionClientError` → `TranslationClientError`.
- `src/lib/transcriptionClient.ts` — fixed `transcribeAudioFile` return to include `model` field; removed broken duplicate `translateMessageText`.
- No frontend dependencies added; root `package.json`/`package-lock.json` unchanged; `.gitignore` unchanged (verified `.env`/`server/.env` ignored, `.env.example` allowed).

## 5. Transcription Endpoint

`POST /api/ai/transcribe-audio`

Request `Content-Type: multipart/form-data`:

```
audio: <File> (required, one of: WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, WebM)
consent: "true" (required, must be literal true)
```

- `audio`: required non-empty file, max 25 MB upload cap; extension and MIME type must match; magic-byte signature validated against declared MIME type; WAV duration validated via RIFF header parsing (max 30 seconds); other formats rely on size/MIME/extension/signature controls — Sarvam rejects audio over 30 s with HTTP 400.
- `consent`: must be `true` (literal boolean or string `"true"`).
- Unexpected body fields rejected; missing/empty audio rejected; missing/false consent rejected with `TRANSCRIPTION_CONSENT_REQUIRED` (never calls upstream).

Success `200`: `{ success: true, requestId, transcription: { transcript, languageCode, languageProbability, requestId, model }, metadata: { provider: "Sarvam", model: "saaras:v4", aiGenerated: true } }`.

Error codes: `TRANSCRIPTION_INVALID_INPUT`, `TRANSCRIPTION_CONSENT_REQUIRED`, `TRANSCRIPTION_UNSUPPORTED_FORMAT`, `TRANSCRIPTION_TOO_LONG`, `TRANSCRIPTION_TOO_LARGE`, plus shared codes `MISSING_API_CONFIGURATION`, `PROVIDER_AUTHENTICATION_FAILED`, `INSUFFICIENT_PROVIDER_CREDITS`, `PROVIDER_TIMEOUT`, `INVALID_PROVIDER_RESPONSE`, `PROVIDER_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`, `INTERNAL_ERROR`, `FORBIDDEN`, `PAYLOAD_TOO_LARGE`, `NOT_FOUND`.

## 6. Saaras v4 API Configuration

Verified against official Sarvam documentation on 2026-12-27:

- Base URL: `https://api.sarvam.ai`; endpoint `POST /speech-to-text`; auth header `api-subscription-key`; multipart/form-data with `file` field; model `saaras:v4` (fixed server-side); mode `transcribe` (fixed server-side).
- REST limit: 30 seconds per request; no speaker diarization on REST.
- Supported formats: WAV, MP3, AAC, AIFF, OGG, OPUS, FLAC, MP4/M4A, AMR, WMA, WebM.
- 23 languages (22 Indian + English); `auto` source detection supported.
- Response fields: `request_id` (string or null), `translated_text` (transcript, non-empty), `source_language_code` (string or null), `language_probability` (0 to 1 or null).

Retries: only 429/500/502/503 with bounded exponential backoff; no retries for 400/401/402/403/404/413/422 or timeout. Per-attempt timeout via `AbortController` (default 30 s).

## 7. Consent Implementation

Transcription requires its own explicit consent, separate from Sarvam 105B analysis consent:

- Consent panel states: audio sent to Sarvam Saaras v4 through the ScamSaathi backend; may contain personal/sensitive information; Sarvam Saaras v4 is external with its own terms/retention; no automatic redaction (not an anonymisation guarantee); transcription uses the recording exactly as submitted; ScamSaathi does not store recording/transcript (tab memory only, cleared on recording change/clear/leave); transcription is speech-to-text only — not fraud analysis, speaker verification, link check, or risk classification.
- Checkbox required; blocked transcribe shows `role="alert"` error and focuses the checkbox; no request sent without consent.
- No automatic transcription of every recording; no silent replacement of the original audio.

## 8. Privacy Protections

- No transcript or confirmed transcript in URL parameters, React Router history state, `localStorage`, or `sessionStorage`. Transcription results live only in tab React memory (and, only when confirmed transcript is chosen for analysis, in the single-entry in-memory investigation session).
- Explicit transcription consent before any backend call.
- Original audio recording preserved unchanged; never replaced by transcript.
- Transcription results cleared when recording changes, form cleared, or page leaves/reloads.
- Temp audio files stored in OS temp dir (`scamsaathi-transcription`) with unpredictable names; cleaned up on success, failure, and interrupt.
- No transcript/audio logged by backend (metadata-only logger); upstream error bodies drained and never logged.
- No database/file/cache/persistence; no analytics/telemetry submission of transcription content.
- No claim that in-memory deletion is cryptographic wiping.

## 9. Frontend Integration

Optional transcription section added to Message mode only:

1. Select audio recording via file input (supported formats listed).
2. Separate transcription consent checkbox.
3. "Transcribe audio" button → honest loading state ("Transcribing audio with Sarvam Saaras v4...", disabled/`aria-busy`/live region).
4. Result shows machine-generated transcript with detected source language, model, copy action, edit action, confirm action, re-transcribe action, and disclaimer ("This transcript was generated automatically and may contain recognition errors. Review and correct it before using it for scam analysis.").
5. User can edit transcript before confirming; confirmed transcript preserved as user-provided evidence.
6. Explicit choice: Analyze confirmed transcript for scam indicators (requires separate Sarvam 105B consent, input labeled "Confirmed transcript (Sarvam Saaras v4)") or Keep transcript without analysis. Original audio preserved; no silent substitution.
7. Manual retry on failure; no fabricated/demo transcript fallback; original recording retained.

URL/Phone/Email modes unaffected; remain synthetic demonstration previews.

## 10. Transcription and Analysis Remain Separate

Saaras v4 transcribes speech to text; Sarvam 105B analyzes text. Transcription does not determine fraud, verify speaker, check URL/confirm identity/assign risk. Transcription output is never displayed as verified evidence. Original audio remains the source recording. If confirmed transcript is analyzed, Sarvam 105B consent is shown again and input labeled "Confirmed transcript (Sarvam Saaras v4)." Evidence lanes stay separate; External Verified Intelligence remains "Not checked"; no numeric confidence; no final risk category from transcription.

## 11. Types and Validation

TypeScript types for request/response/result/audio format/error/metadata; strict Zod request validation (consent literal true); provider response validated with strict Zod (`request_id`, `translated_text`, `language_code`, `language_probability`); response length limits; empty/malformed output handled safely; no raw HTML rendering (React text only); WAV RIFF header duration parsing without audio decoder dependency.

## 12. Automated Test Results

**Backend (`cd server && npm test`): 100/100 passed** (Node test runner + local mock Sarvam HTTP servers, no real key):

- **Phase 19 regression:** analysis validation, Sarvam V2 integration, security (CORS/body limit/rate limit/safe errors).
- **Phase 20 regression:** translation validation/integration/security.
- **Transcription validation:** valid consented WAV upload, no audio file, empty audio, missing/false consent, unsupported MIME type, unsupported extension, signature/MIME mismatch, oversized audio, WAV >30 seconds, malformed multipart body, format helpers cover documented Saaras set.
- **Transcription integration:** documented Saaras `/speech-to-text` request with `saaras:v4` + `transcribe`, validated output with detected language/request ID, missing API key, malformed provider JSON, invalid provider response structures, timeout, 429/500/502/503 bounded retries & retry-then-success, 401/402/403 no-retry mapping, permanent errors (400/404/413/422) not retried, network failure, CORS, shared rate limit.
- **Transcription security:** CORS allowlist/preflight/disallowed origin, shared rate limit protecting analysis+translation+transcription while health stays available, logs/responses free of transcript/API key/provider body/stack traces, temp file cleanup after success/failure.

**Phase 21 browser/frontend harness:** checks modeled on Phase 20 pattern — consent required, honest loading, transcript displayed with edit/confirm, original audio preserved, no fabricated fallback, separate 105B analysis consent, error + manual retry, privacy (no raw text in URL/history/storage; memory cleared), security (browser never calls Sarvam; no key in bundle/browser/logs; live test NOT PERFORMED), responsive desktop/tablet/mobile, production preview, runtime console/leak.

**Existing approved verification:** Phase 17 harness rerun — 59/59 passed; Phase 19 harness rerun — 23/23 passed.

## 13. Backend Typecheck

`cd server && npm run typecheck` — **PASS** (exit 0, no errors).

## 14. Frontend Typecheck

`npm run typecheck` — **PASS** (exit 0, no errors).

## 15. Build Results

**Backend:** `cd server && npm run build` — **PASS** (exit 0).

**Frontend:** `npm run build` — **PASS** (exit 0): `index.html` 0.80 kB (0.39 kB gzip), CSS 46.10 kB (8.95 kB gzip), JS ~1.56 MB (412 kB gzip).

Pre-existing warnings only: zod Rollup annotation comments; Vite >500 kB chunk warning. Browser harness: favicon 404 warnings on dev/preview; **0 unexpected console errors**.

## 16. Regression Results

- Phase 19 Sarvam 105B analysis: still works (verified via shared backend tests and Phase 19 harness rerun).
- Phase 20 Sarvam Mayura translation: still works (verified via shared backend tests and Phase 20 report).
- Phase 17 Admin Moderation: rerun unchanged, 59/59 passed.
- 18-screen frontend regression smoke: passed.
- Transcription does not break analysis or translation; existing 18 screens intact.

## 17. Responsive Verification

- **1440×900:** voice transcription panel fits viewport, no horizontal overflow; controls positioned within bounds.
- **768×1024:** voice transcription panel fits, primary controls (Transcribe, Retry, Confirm, Re-transcribe) ≥44 px touch minimum.
- **390×844:** voice transcription panel stacks single-column without overflow, controls ≥44 px; transcription result stacks without overflow; transcription error state fits, retry ≥44×44.

Screenshots visually inspected: no clipping/overlap/truncation; controls readable at all breakpoints.

## 18. Screenshots

Under `docs/verification/phase-21/screenshots/` (10, captured at device metrics override):

| File | Size |
|---|---|
| `desktop-1440-transcription-consent.png` | 1440×900 |
| `desktop-1440-transcription-loading.png` | 1440×900 |
| `desktop-1440-transcription-result.png` | 1440×1800 |
| `desktop-1440-transcription-error.png` | 1440×1600 |
| `tablet-768-transcription-consent.png` | 768×1024 |
| `tablet-768-transcription-result.png` | 768×2200 |
| `mobile-390-transcription-consent.png` | 390×844 |
| `mobile-390-transcription-result.png` | 390×3200 |
| `mobile-390-transcription-error.png` | 390×2400 |
| `production-preview-transcription-result.png` | 1440×1800 |

## 19. API Key Configuration Status

- **No real Sarvam API key** exists in the repo or verification environment; `server/.env` not created; no key staged/logged.
- Placeholder templates: `server/.env.example` (`SARVAM_API_KEY=replace-with-your-sarvam-api-key`, shared by analysis + translation + transcription) and root `.env.example` (`VITE_API_BASE_URL=http://localhost:8787`, non-secret).
- `.gitignore` ignores `.env`/`.env.*` (including `server/.env`); allows `.env.example`; verified with `git check-ignore`.
- Missing key handled safely: server starts, `/api/health` returns 200, transcription returns 503 `MISSING_API_CONFIGURATION` without calling upstream.
- For live testing: copy `server/.env.example` to `server/.env` locally, set a real key from the Sarvam dashboard, run `cd server && npm run build && npm start`; never paste keys into chat or commit them.

## 20. Live API Test Status

**NOT PERFORMED.** No live Sarvam API call was made; no real credentials/credits used. Harness set `SARVAM_BASE_URL` to the local mock server and used a synthetic placeholder key only in the backend process. Mocked integration tests pass and missing-credential behavior is verified. Real Saaras v4 output quality/latency/limits must be tested separately after configuring credentials.

## 21. Known Limitations, Remaining Risks, and Out-of-Scope Confirmation

**Known limitations:**
- Live Sarvam Saaras v4 output/quality/latency/quota not tested (no real key/credits).
- WAV duration validation only; non-WAV formats rely on size/MIME/extension/signature controls + Sarvam 400 rejection for >30 s audio.
- No speaker diarization (not available on Saaras v4 REST).
- Saaras v4 REST supports only `transcribe` mode; `translate`/`verbatim`/`translit`/`codemix` modes are out of scope.
- In-memory per-IP rate limiter is single-instance and resets on restart; reverse-proxy trust not configured.
- Backend has no real user authentication/RBAC; demo localStorage session is not a server security boundary.
- Transcription results are memory-only; cleared on recording change/clear/leave/reload; not persisted.
- Original audio remains readable while viewing; users can manually copy it; not cryptographic wiping.
- Best-effort redaction only; no pre-send redaction (disclosed); not complete anonymisation.
- Sarvam retention/DPA/DPDP/legal compliance depends on workspace configuration and legal review.
- Frontend tests are browser-harness only; no unit test framework/CI added.

**Remaining risks:**
1. Unauthenticated AI endpoints/cost abuse if publicly exposed without real auth/gateway.
2. Live Saaras v4 transcription quality/prompt behavior unverified; ongoing evaluation needed.
3. Original audio readable in browser while viewing; manual copy possible.
4. Sarvam retention/DPA/DPDP/legal compliance needs workspace config and legal review.
5. Single-instance in-memory rate limiting/no trusted-proxy setup.
6. No persistent audit/store for transcriptions; future persistence needs consent/retention/authorization.
7. Pre-existing frontend issues from Phase 18 remain out of scope.
8. Mock-only verification; real Saaras headers/plan/model responses not observed yet.

**Out-of-scope confirmation:** No speaker diarization, Saaras translate/verbatim/translit/codemix modes, Sarvam Vision/Document AI, all-22-language support, database, real auth/RBAC, persistent history, community backend, external threat intelligence, payments, new dashboard screens, UI redesign, automatic transcription of every investigation, or unrelated Phase 18 fixes were added. Server source calls only `POST /speech-to-text` (`saaras:v4`, mode `transcribe`) via `api-subscription-key` multipart/form-data; no other Sarvam endpoints exist in code beyond Phase 19 (`POST /v2/chat/completions`, `sarvam-105b`) and Phase 20 (`POST /translate`, `mayura:v1`). No git commit or push was made. `git status` shows only intended Phase 21 source/docs/server additions plus pre-existing working-tree changes; no `.env` or keys present.

**STOP — Phase 21 complete; awaiting your review and explicit approval.**