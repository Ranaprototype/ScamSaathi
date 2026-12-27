# Phase 20 Completion Report — Sarvam Mayura Multilingual Translation Integration

> **Status summary**
> - **Implemented:** optional Sarvam Mayura (`mayura:v1`) message translation via the existing ScamSaathi backend (`POST /api/ai/translate-message`), with separate explicit translation consent, original-vs-translated display, explicit analysis-input choice, and full privacy/security protections.
> - **Tested with mocks:** all backend tests (63/63, including Phase 19 regression) and Phase 20 browser harness checks (22/22) using a local mock Sarvam upstream and placeholder key.
> - **Tested against live Sarvam API:** **NOT PERFORMED** — no live credentials were available or used.
> - **Not implemented (out of scope):** Sarvam Translate (`sarvam-translate:v1`), Saaras speech-to-text, Sarvam Vision/Document AI, audio/document processing, database/persistence, real auth/RBAC, persistent history, community backend, external threat intelligence, payments, new dashboard screens, UI redesign, unrelated analytics fixes.
> - **Not production-ready:** real authentication and deployment hardening are still required before exposing the paid AI endpoints publicly.

## 1. Phase Objective

Add an optional Sarvam Mayura multilingual text-translation feature to ScamSaathi's New Investigation Message workflow, helping users understand suspicious messages written in Indian languages or mixed-language formats. Translation is optional, never automatic, never replaces the original message, and requires its own explicit consent. It remains strictly separate from Sarvam 105B analysis: translation converts text; analysis assesses fraud indicators.

Expected workflow: New Investigation → Message → enter message → choose translation → select target language → review and consent → backend validates → backend calls Sarvam Mayura → backend validates translation → frontend shows original and translated separately → user chooses which text to analyze (or none).

## 2. Architecture Changes

Reused the Phase 19 backend infrastructure with no second Express application:

- **New schema:** `server/src/schemas/translation.schema.ts` — strict Zod request validation + strict Mayura response validation; language/mode/output-script/numerals enums; unsupported-language detection; 1,000-character Mayura limit.
- **New service:** `server/src/services/translation.service.ts` — orchestrates translation + metadata; reuses the existing `SarvamService`.
- **Extended `SarvamService`** (`server/src/services/sarvam.service.ts`) — added `translateText()` calling `POST /translate` with `model: mayura:v1`, bounded retries (429/500/502/503), per-attempt timeout, safe error mapping, parameterized timeout/unavailable messages.
- **New controller:** `server/src/controllers/translation.controller.ts` — `POST /api/ai/translate-message`, explicit consent, language validation, unsupported-language rejection, client-key/model rejection.
- **Extended `server/src/routes/analysis.routes.ts`** — added `/translate-message` route sharing the existing per-IP rate limiter with `/analyze-message`.
- **Extended `server/src/app.ts`** — wired `TranslationService` into `createApp`.
- **Extended `server/src/middleware/error-handler.ts`** — translation-aware `TRANSLATION_INVALID_INPUT` for body-parse errors on the translate route.
- **Extended `server/src/utils/safe-errors.ts`** — added translation error codes (`TRANSLATION_INVALID_INPUT`, `TRANSLATION_CONSENT_REQUIRED`, `TRANSLATION_UNSUPPORTED_LANGUAGE`, `TRANSLATION_TOO_LONG`).
- **Frontend types:** `src/types/translation.ts` — Mayura languages, modes, output scripts, numerals formats, request/response/result types, `StoredAnalysisTranslation`.
- **Frontend client:** `src/lib/translationClient.ts` — calls only the backend, validates responses, safe errors, no key exposure.
- **Frontend UI:** `src/features/investigation/MessageTranslationPanel.tsx`, `TranslationResultPanel.tsx`; updated `AiMessageConsent.tsx` for translated-input analysis; updated `InvestigationActions.tsx` (disabled while translating); `NewInvestigationPage.tsx` — translation state, consent, translate/retry/clear, original-vs-translated analysis input, in-memory translation session; `InvestigationResultsPage.tsx` + `AiMessageAnalysisResults.tsx` — translated-input labeling and metadata.
- **Copy:** `src/data/translationCopy.ts`; additions to `src/data/demoInvestigation.ts` and `src/data/aiResultsCopy.ts`.
- **Backend docs:** `server/README.md` updated with Mayura architecture, endpoint, languages, options, consent/privacy, errors, mock + live test instructions.
- **Verification:** `scripts/verify-phase20.mjs`, `docs/verification/phase-20/report.json`, `docs/verification/phase-20/phase-20-report.md`, 10 screenshots.

## 3. Files Created

**Backend**
- `server/src/schemas/translation.schema.ts`
- `server/src/services/translation.service.ts`
- `server/src/controllers/translation.controller.ts`
- `server/tests/translation-validation.test.ts`
- `server/tests/translation-integration.test.ts`
- `server/tests/translation-security.test.ts`

**Frontend/shared**
- `src/types/translation.ts`
- `src/lib/translationClient.ts`
- `src/data/translationCopy.ts`
- `src/features/investigation/MessageTranslationPanel.tsx`
- `src/features/investigation/TranslationResultPanel.tsx`

**Verification**
- `scripts/verify-phase20.mjs`
- `docs/verification/phase-20/report.json`
- `docs/verification/phase-20/phase-20-report.md`
- `docs/verification/phase-20/screenshots/` (10 PNGs)

## 4. Files Modified

- `server/src/services/sarvam.service.ts` — added `translateText()` + parameterized fetchWithTimeout/mapHttpError.
- `server/src/routes/analysis.routes.ts` — added translate route + shared rate limiter.
- `server/src/app.ts` — wired TranslationService.
- `server/src/middleware/error-handler.ts` — TRANSLATION_INVALID_INPUT for translate route body errors.
- `server/src/utils/safe-errors.ts` — 4 new translation error codes.
- `server/package.json` — test script includes translation test files.
- `server/README.md` — Mayura documentation.
- `src/types/analysis.ts` — `StoredAiMessageResult` gains optional `analysisInput` and `translation`.
- `src/pages/NewInvestigationPage.tsx` — translation flow, consent, original/translated analysis input, in-memory session.
- `src/pages/InvestigationResultsPage.tsx` — translated-input description/meta.
- `src/features/investigation/AiMessageConsent.tsx` — translated-input consent variant.
- `src/features/investigation/InvestigationActions.tsx` — disabled while translating.
- `src/features/investigation-results/AiMessageAnalysisResults.tsx` — translated-input note, metadata, lanes, masked translated text.
- `src/data/demoInvestigation.ts` — page description, chip description, privacy note, translated consent copy.
- `src/data/aiResultsCopy.ts` — translated analysis metadata/lanes/notices.
- `src/lib/investigationValidation.ts` — (unchanged behavior; message validation retained).

No frontend dependencies added; root `package.json`/`package-lock.json` unchanged; `.gitignore` unchanged (verified `.env`/`server/.env` ignored, `.env.example` allowed).

## 5. Translation Endpoint

`POST /api/ai/translate-message`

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

- `input`: required non-empty string, max 1,000 characters (Mayura limit).
- `sourceLanguage`: `auto` (automatic detection) or a Mayura-supported code.
- `targetLanguage`: required Mayura-supported code; `auto` is **not** a valid target.
- `mode`: `formal` (default), `modern-colloquial`, `classic-colloquial`, `code-mixed`.
- `outputScript`: `null`/default, `roman`, `fully-native`, `spoken-form-in-native`.
- `numeralsFormat`: `international` (default) or `native`.
- `consent`: must be `true`.
- Unexpected fields rejected (including `apiKey`/`model`); unsupported languages rejected with `TRANSLATION_UNSUPPORTED_LANGUAGE` (never silently routed to `sarvam-translate:v1`).

Success `200`: `{ success: true, requestId, translation: { originalText, translatedText, sourceLanguage, targetLanguage }, metadata: { provider: "Sarvam", model: "mayura:v1", aiGenerated: true } }`.

The response echoes `originalText` (the user's own submitted data) plus `translatedText`; it never includes the provider `request_id`, API key, upstream body, or reasoning trace. Error responses never echo input text.

Error codes: `TRANSLATION_INVALID_INPUT`, `TRANSLATION_CONSENT_REQUIRED`, `TRANSLATION_TOO_LONG`, `TRANSLATION_UNSUPPORTED_LANGUAGE`, plus shared codes `MISSING_API_CONFIGURATION`, `PROVIDER_AUTHENTICATION_FAILED`, `INSUFFICIENT_PROVIDER_CREDITS`, `PROVIDER_TIMEOUT`, `INVALID_PROVIDER_RESPONSE`, `PROVIDER_UNAVAILABLE`, `RATE_LIMIT_EXCEEDED`, `INTERNAL_ERROR`, `FORBIDDEN`, `PAYLOAD_TOO_LARGE`, `NOT_FOUND`.

## 6. Mayura API Configuration

Verified against official Sarvam documentation on 2026-12-27:

- Base URL: `https://api.sarvam.ai`; endpoint `POST /translate`; auth header `api-subscription-key`; model `mayura:v1` (fixed server-side).
- 1,000-character maximum input per request; `auto` valid only as source-language detection.
- Odia uses `od-IN` for the translation API.

Supported Mayura languages (11): Bengali (`bn-IN`), English (`en-IN`), Gujarati (`gu-IN`), Hindi (`hi-IN`), Kannada (`kn-IN`), Malayalam (`ml-IN`), Marathi (`mr-IN`), Odia (`od-IN`), Punjabi (`pa-IN`), Tamil (`ta-IN`), Telugu (`te-IN`). Mayura does **not** support all 22 Indian scheduled languages.

Translation modes: `formal` (default), `modern-colloquial`, `classic-colloquial`, `code-mixed`.

Output script: `null`/default, `roman`, `fully-native`, `spoken-form-in-native`.

Numerals format: `international` (default) or `native`.

Request body sent to Sarvam contains only documented Mayura parameters: `input`, `source_language_code`, `target_language_code`, `model`, `mode`, `output_script`, `numerals_format`. Response fields validated: `request_id` (string or null), `translated_text` (non-empty), `source_language_code` (Mayura language code).

Retries: only 429/500/502/503 with bounded exponential backoff; no retries for 400/401/402/403/404/413/422 or timeout. Per-attempt timeout via `AbortController` (default 30 s).

## 7. Supported Languages

Mayura supports bidirectional translation between English and these 10 Indian languages (11 total): Bengali, English, Gujarati, Hindi, Kannada, Malayalam, Marathi, Odia, Punjabi, Tamil, Telugu. `auto` source detection is supported; target must be explicit. Other Indian languages (e.g. Assamese, Urdu) are reported as currently unavailable for this feature — not silently switched to another model.

## 8. Translation Options

- Target language selector (English default, all 11 Mayura languages).
- Translation style: Formal / Modern colloquial / Classic colloquial / Code-mixed (default Formal).
- Output script: Default/native / Roman / Fully-native / Spoken-form-in-native (default default/native).
- Numerals format: International / Native (default International).
- Advanced options kept simple with sensible defaults; no new UI libraries; no new dashboard screen.

## 9. Consent Implementation

Translation requires its own explicit consent, separate from Sarvam 105B analysis consent:

- Consent panel states: message sent to Sarvam Mayura through the ScamSaathi backend; do not submit passwords/OTPs/PINs/account info; Sarvam Mayura is external with its own terms/retention; no automatic redaction (not an anonymisation guarantee); translation uses the message exactly as submitted; ScamSaathi does not store message/translation (tab memory only, cleared on message change/clear/leave); translation is text conversion only — not fraud analysis.
- Checkbox required; blocked submit shows `role="alert"` error and focuses the checkbox; no request sent without consent.
- Editing the message resets translation consent and invalidates any prior translation result.
- No automatic translation of every submitted message; no silent replacement of the original input.

## 10. Privacy Protections

- No original or translated text in URL parameters, React Router history state, `localStorage`, or `sessionStorage`. Translation results live only in tab React memory (and, only when translated text is chosen for analysis, in the single-entry in-memory investigation session).
- Explicit translation consent before any backend call.
- No pre-send redaction (explicitly disclosed); masking of AI/display text is best-effort only.
- Original message preserved unchanged; never overwritten by translation.
- Translation results cleared when message changes, form cleared, or page leaves/reloads.
- No original/translated text logged by backend (metadata-only logger); upstream error bodies drained and never logged.
- No database/file/cache/persistence; no analytics/telemetry submission of translation content.
- No claim that in-memory deletion is cryptographic wiping.

## 11. Frontend Integration

Optional translation section added to Message mode only:

1. Enter message in existing field.
2. Open optional "Translate Message" section; choose target language (+ advanced options).
3. Separate translation consent checkbox.
4. "Translate Message" button → honest loading state ("Translating message with Sarvam Mayura...", disabled/`aria-busy`/live region).
5. Result shows ORIGINAL MESSAGE vs Translated text in two clearly separated sections, with detected source/target language, model, disclaimer ("Automated translations may contain errors. Review the original message before taking action."), and separation note.
6. Copy action copies only the displayed translated text.
7. Explicit choice: Analyze original message or Analyze translated text (translated choice requires analysis consent again and labels input clearly). Original message preserved as Observed Facts; no silent substitution.
8. Manual retry on failure; no fabricated/demo translation fallback; original input retained.

URL/Phone/Email modes unaffected; remain synthetic demonstration previews.

## 12. Translation and Analysis Remain Separate

Mayura translates text; Sarvam 105B analyzes text. Translation does not determine fraud, verify sender/check URL/confirm identity/assign risk. Translation output is never displayed as verified evidence. Original text remains Observed Facts. If translated text is analyzed, Sarvam 105B consent is shown again and input labeled "Translated text (Sarvam Mayura)." Four evidence lanes stay separate; External Verified Intelligence remains "Not checked"; no numeric confidence; no final risk category from translation.

## 13. Types and Validation

TypeScript types for request/response/result/languages/modes/output script/numerals/error/metadata; strict Zod request validation; provider response validated with strict Zod (`request_id`, `translated_text`, `source_language_code`); response length limits; empty/malformed output handled safely; no raw HTML rendering (React text only).

## 14. Automated Test Results

**Backend (`cd server && npm test`): 63/63 passed** (Node test runner + local mock Sarvam HTTP servers, no real key):

- **Phase 19 regression (30 tests):** analysis validation, Sarvam V2 integration, security (CORS/body limit/rate limit/safe errors).
- **Translation validation (13 tests):** valid request/defaults, 1,000-char boundary, empty/whitespace/missing/non-string input, source language `auto`/explicit/invalid/unsupported, all 11 target languages accepted / `auto`/unsupported rejected, modes/output scripts/numerals validated, unexpected fields/client key/client model rejected, missing/false consent, malformed JSON/non-object/payload limit.
- **Translation integration (13 tests):** documented Mayura `/translate` request with `mayura:v1` + documented parameters only, validated output with auto-detected source/selected target, missing API key, malformed provider JSON, invalid provider response structures, timeout, 429/500/502/503 bounded retries & retry-then-success, 401/402/403 no-retry mapping, permanent errors not retried.
- **Translation security (7 tests):** CORS allowlist/preflight/disallowed origin, body limit 413, shared rate limit protecting both endpoints while health stays available, logs/responses free of original/translated text/API key/provider body/stack traces.

**Phase 20 browser/frontend harness (`node scripts/verify-phase20.mjs`): 22/22 checks passed** — consent required, honest loading, original vs translated displayed separately, original unchanged, no fabricated fallback, explicit analysis-input choice, error + manual retry, malformed provider output, URL demo regression, privacy (no raw text in URL/history/storage; memory cleared), security (browser never calls Sarvam; no key in bundle/browser/logs; live test NOT PERFORMED), responsive desktop/tablet/mobile, production preview, runtime console/leak.

**Existing approved verification:** `node scripts/verify-phase17.mjs` rerun — **59/59 passed**.

## 15. Backend Typecheck

`cd server && npm run typecheck` — **PASS** (exit 0, no errors).

## 16. Frontend Typecheck

`npm run typecheck` — **PASS** (exit 0, no errors).

## 17. Build Results

**Backend:** `cd server && npm run build` — **PASS** (exit 0).

**Frontend:** `npm run build` — **PASS** (exit 0): `index.html` 0.80 kB (0.39 kB gzip), CSS 46.10 kB (8.95 kB gzip), JS 1,527.67 kB (406.14 kB gzip).

Pre-existing warnings only: zod Rollup annotation comments; Vite >500 kB chunk warning. Browser harness: favicon 404 warnings on dev/preview; intentional API-failure network log entries separated; **0 unexpected console errors**.

## 18. Regression Results

- Phase 19 Sarvam 105B analysis: still works (verified via shared backend tests and the Phase 19 harness run with current code).
- Phase 17 Admin Moderation: rerun unchanged, **59/59 passed**.
- 18-screen frontend regression smoke: passed.
- Translation does not break analysis; existing 18 screens intact.

## 19. Responsive Verification

- **1440×900:** translation panel fits viewport, no horizontal overflow; controls positioned within bounds.
- **768×1024:** translation panel fits, primary controls (Translate, Clear Translation) ≥44 px touch minimum; translation result fits without overflow.
- **390×844:** translation panel stacks without overflow, controls ≥44 px; translation result stacks single-column without overflow; translation error state fits, retry ≥44×44.

Screenshots visually inspected: no clipping/overlap/truncation; Hindi/English text wraps; masked indicators readable.

## 20. Screenshots

Under `docs/verification/phase-20/screenshots/` (10, generated by `scripts/verify-phase20.mjs`):

| File | Size |
|---|---|
| `desktop-1440-translation-loading.png` | 1440×900 |
| `desktop-1440-translation-result.png` | 1440×2756 |
| `desktop-1440-translation-error.png` | 1440×2378 |
| `desktop-1440-translation-consent.png` | 1440×2234 |
| `tablet-768-translation-consent.png` | 768×2616 |
| `tablet-768-translation-result.png` | 768×3338 |
| `mobile-390-translation-consent.png` | 390×4297 |
| `mobile-390-translation-result.png` | 390×5622 |
| `mobile-390-translation-error.png` | 390×4664 |
| `production-preview-translation-result.png` | 1440×2756 |

## 21. API Key Configuration Status

- **No real Sarvam API key** exists in the repo or verification environment; `server/.env` not created; no key staged/logged.
- Placeholder templates: `server/.env.example` (`SARVAM_API_KEY=replace-with-your-sarvam-api-key`, shared by analysis + translation) and root `.env.example` (`VITE_API_BASE_URL=http://localhost:8787`, non-secret).
- `.gitignore` ignores `.env`/`.env.*` (including `server/.env`); allows `.env.example`; verified with `git check-ignore`.
- Missing key handled safely: server starts, `/api/health` returns 200, translation returns 503 `MISSING_API_CONFIGURATION` without calling upstream.
- For live testing: copy `server/.env.example` to `server/.env` locally, set a real key from the Sarvam dashboard, run `cd server && npm run build && npm start`; never paste keys into chat or commit them.

## 22. Live API Test Status

**NOT PERFORMED.** No live Sarvam API call was made; no real credentials/credits used. Harness set `SARVAM_BASE_URL` to the local mock server and used a synthetic placeholder key only in the backend process. Mocked integration tests pass and missing-credential behavior is verified. Real Mayura output quality/latency/limits must be tested separately after configuring credentials.

## 23. Known Limitations, Remaining Risks, and Out-of-Scope Confirmation

**Known limitations:**
- Live Sarvam Mayura output/quality/latency/quota not tested (no real key/credits).
- In-memory per-IP rate limiter is single-instance and resets on restart; reverse-proxy trust not configured.
- Backend has no real user authentication/RBAC; demo localStorage session is not a server security boundary.
- Translation results are memory-only; cleared on message change/clear/leave/reload; not persisted.
- Original message remains readable while viewing; users can manually copy it; not cryptographic wiping.
- Best-effort redaction only; no pre-send redaction (disclosed); not complete anonymisation.
- Sarvam retention/DPA/DPDP/legal compliance depends on workspace configuration and legal review.
- Frontend tests are browser-harness only; no unit test framework/CI added.

**Remaining risks:**
1. Unauthenticated AI endpoints/cost abuse if publicly exposed without real auth/gateway.
2. Live Mayura translation quality/prompt behavior unverified; ongoing evaluation needed.
3. Original text readable in browser while viewing; manual copy possible.
4. Sarvam retention/DPA/DPDP/legal compliance needs workspace config and legal review.
5. Single-instance in-memory rate limiting/no trusted-proxy setup.
6. No persistent audit/store for translations; future persistence needs consent/retention/authorization.
7. Pre-existing frontend issues from Phase 18 remain out of scope.
8. Mock-only verification; real Mayura headers/plan/model responses not observed yet.

**Out-of-scope confirmation:** No Sarvam Translate (`sarvam-translate:v1`), Saaras, Sarvam Vision/Document AI, audio/document processing, all-22-language support, database, real auth/RBAC, persistent history, community backend, external threat intelligence, payments, new dashboard screens, UI redesign, automatic translation of every investigation, or unrelated Phase 18 fixes were added. Server source calls only `POST /translate` (`mayura:v1`) and `POST /v2/chat/completions` (`sarvam-105b`) via `api-subscription-key`; no other Sarvam endpoints exist in code. No git commit or push was made. `git status` shows only intended Phase 20 source/docs/server additions plus pre-existing working-tree changes; no `.env` or keys present.

**STOP — Phase 20 complete; awaiting your review and explicit approval before Phase 21.**
