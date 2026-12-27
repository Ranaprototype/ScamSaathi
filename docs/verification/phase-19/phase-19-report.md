# Phase 19 Completion Report — Secure Backend Foundation + Sarvam 105B Message Analysis

> **Status summary**
> - **Implemented:** backend service, validated `POST /api/ai/analyze-message`, `GET /api/health`, Sarvam 105B V2 chat-completions integration, structured-output validation, consent UI, AI results view with four separate evidence lanes, privacy-safe in-memory handoff/session, error + retry UX, tests and harness.
> - **Tested with mocks:** all backend tests (30/30) and browser harness checks (23/23) using a local mock Sarvam upstream and placeholder key.
> - **Tested against live Sarvam API:** **NOT PERFORMED** — no live credentials were available or used.
> - **Not implemented (out of scope):** Mayura/Translate, Saaras, Sarvam Vision/Document AI, audio/document processing, database, real auth/RBAC, persistent history, community backend, external threat intelligence, payments, new dashboard screens, UI redesign, unrelated analytics fixes.
> - **Not production-ready:** real authentication and an exposure review are still required before deploying the paid AI endpoint publicly.

## 1. Phase Objective

Enable the first real AI-powered ScamSaathi workflow: a user opens **New Investigation**, selects **Message**, enters a suspicious message, reviews it, explicitly consents to external Sarvam AI processing, and submits it through a new secure ScamSaathi backend. The backend holds the Sarvam API key, validates the request, calls Sarvam 105B (`sarvam-105b`) via the official V2 Chat Completions API with structured JSON output, re-validates the model output, and returns analytical observations. The frontend displays these as clearly labelled, unverified AI-generated analytical observations while keeping the four evidence lanes separate and never assigning a final risk classification.

Approved frontend screens were preserved; only the controls and result presentation needed for this integration were added.

## 2. Architecture Implemented

- **Independent backend** at `server/` (TypeScript, Express 5, Zod 4, Node built-ins for env/fetch/timeouts). No database, no file storage, no persistence.
- **Layers:** `config/env.ts` → middleware (`request-id`, `cors`, `rate-limit`, `error-handler`) → routes (`health`, `analysis`) → controller → `analysis.service` → `sarvam.service` → official Sarvam V2 endpoint.
- **Frontend client** `src/lib/aiAnalysisClient.ts` calls only the ScamSaathi backend (`VITE_API_BASE_URL`, default `http://localhost:8787`); it never calls Sarvam and never has an API key.
- **Consent UI** `AiMessageConsent.tsx` and **error/retry UI** `AiAnalysisError.tsx` added to Message mode only.
- **AI results view** `AiMessageAnalysisResults.tsx` plus optional `ResultsHeader` overrides, with strict separation from synthetic demo result profiles.
- **Privacy-safe handoff** `src/lib/investigationSession.ts`: single-entry in-memory handoff for Quick Actions prefill and investigation results; no raw message/artifact in URL params, React Router history state, localStorage, or sessionStorage.
- **Backend documentation** `server/README.md`; placeholder env templates `.env.example` (root, frontend non-secret) and `server/.env.example` (server-only secrets).

## 3. Files Created

**Backend (`server/`)**
- `server/package.json`, `server/package-lock.json`, `server/tsconfig.json`, `server/.env.example`, `server/README.md`
- `server/src/app.ts`, `server/src/server.ts`
- `server/src/config/env.ts`
- `server/src/controllers/analysis.controller.ts`
- `server/src/middleware/cors.ts`, `error-handler.ts`, `rate-limit.ts`, `request-id.ts`
- `server/src/routes/analysis.routes.ts`, `health.routes.ts`
- `server/src/schemas/analysis.schema.ts`
- `server/src/services/analysis.service.ts`, `sarvam.service.ts`
- `server/src/types/express.d.ts`
- `server/src/utils/logger.ts`, `safe-errors.ts`
- `server/tests/helpers.ts`, `validation.test.ts`, `sarvam-integration.test.ts`, `security.test.ts`

**Frontend / shared**
- `.env.example` (root; non-secret `VITE_API_BASE_URL` only)
- `src/types/analysis.ts`
- `src/lib/aiAnalysisClient.ts`
- `src/lib/investigationSession.ts`
- `src/data/aiResultsCopy.ts`
- `src/features/investigation/AiMessageConsent.tsx`
- `src/features/investigation/AiAnalysisError.tsx`
- `src/features/investigation-results/AiMessageAnalysisResults.tsx`

**Verification**
- `scripts/verify-phase19.mjs`
- `docs/verification/phase-19/report.json`
- `docs/verification/phase-19/phase-19-report.md`
- `docs/verification/phase-19/screenshots/` (10 PNGs listed in §14)

Build outputs (`dist/`, `server/dist/`) and installed packages (`node_modules/`, `server/node_modules/`) are gitignored and not source changes.

## 4. Files Modified

- `src/pages/NewInvestigationPage.tsx` — Message-mode consent flow, real backend call with loading/error/retry, in-memory result handoff, dynamic AI/demo chip, memory-only draft/result handling.
- `src/pages/InvestigationResultsPage.tsx` — reads in-memory sessions, clears AI results on unmount (StrictMode-safe deferred cleanup), renders AI results view or honest AI-unavailable state; synthetic demo branch preserved.
- `src/features/investigation/InvestigationActions.tsx` — AI vs demo labels/disclaimer, tablet 44px min-height for primary footer controls.
- `src/features/investigation/PrivacyNotice.tsx` — mode-specific honest privacy note for real AI processing.
- `src/features/investigation-results/ResultsHeader.tsx` — optional description/chip/status/meta overrides; defaults preserve approved demo header.
- `src/features/overview/QuickActions.tsx` — prefill uses in-memory handoff instead of React Router history state.
- `src/data/demoInvestigation.ts` — honest page/context copy, AI chip/copy, consent/error/action copy, message-too-long copy; synthetic URL/Phone/Email demo modes retained.
- `src/lib/investigationValidation.ts` — message max-length validation added.
- `src/vite-env.d.ts` — `VITE_API_BASE_URL` typing.

**Not modified:** root `package.json` / root `package-lock.json` (no frontend dependencies added), `.gitignore` (existing rules already ignore `.env`, `.env.*`, `node_modules`, `dist`, and allow `.env.example` at nested levels — verified with `git check-ignore`), all other approved screens/components/datasets/risk vocabulary.

**Verification artifact regeneration:** `node scripts/verify-phase17.mjs` was rerun unchanged (Phase 17 Admin Moderation regression); it re-generated its existing report/screenshots and passed **59/59**. No Phase 17 source changed.

## 5. Backend Endpoints

| Method | Path | Behaviour |
|---|---|---|
| `GET` | `/api/health` | Returns exactly `{ "status": "ok", "service": "scamsaathi-api" }`; sets `X-Request-Id`; no env/secret/config details. Not rate-limited. |
| `POST` | `/api/ai/analyze-message` | Validates JSON body strictly: `{ message: 1..2000 chars (non-whitespace), language: "auto" + 11 Sarvam codes, consent: true }`; rejects extra keys including `apiKey`/`model`; rate-limited per IP; calls Sarvam 105B; validates response; returns safe success/error envelope. |

Success response shape: `{ success: true, requestId, analysis: { summary, observations[], potential_indicators[], recommended_precautions[], limitations[] }, metadata: { provider: "Sarvam", model: "sarvam-105b", aiGenerated: true } }`.

Error envelope: `{ success: false, requestId, error: { code, message } }` with codes `INVALID_INPUT`, `CONSENT_REQUIRED`, `PAYLOAD_TOO_LARGE`, `FORBIDDEN`, `NOT_FOUND`, `MISSING_API_CONFIGURATION`, `RATE_LIMIT_EXCEEDED`, `PROVIDER_AUTHENTICATION_FAILED`, `INSUFFICIENT_PROVIDER_CREDITS`, `PROVIDER_TIMEOUT`, `INVALID_PROVIDER_RESPONSE`, `PROVIDER_UNAVAILABLE`, `INTERNAL_ERROR`.

## 6. Sarvam Integration Details

Official docs verified 2026-12-26 (V2 API reference, Chat Completions guide, Sarvam 105B model page, authentication):

- Base URL `https://api.sarvam.ai`; endpoint `POST /v2/chat/completions` (not legacy `/v1`).
- Header `api-subscription-key: <SARVAM_API_KEY>` and `Content-Type: application/json`.
- Server-selected model `sarvam-105b` (configurable only on server via `SARVAM_MODEL`, default fixed).
- Request: system instruction + untrusted user message passed as JSON payload (`{ language_hint, untrusted_user_message }`); `temperature: 0.2`; `max_tokens: 2048`; `n: 1`; `stream: false`; `reasoning_effort: null` (disables 105B thinking mode for lower latency/cost); `response_format` JSON Schema (`name: "scam_message_analysis"`, `strict: true`, `additionalProperties: false`, required fields summary/observations/potential_indicators/recommended_precautions/limitations; no risk/confidence fields).
- Model output arrives as a JSON string in `choices[0].message.content`; backend parses it and re-validates with a strict Zod schema: required fields, types, max string lengths (summary 1000, observation title 160/explanation 600/evidence 300, indicator label 120/explanation 500/excerpt 300, precautions 1–8 × 300, limitations 1–6 × 300, observations ≤8, indicators ≤10), no extra fields (rejects `risk`, `confidence`, nested extras).
- Upstream errors/retries: retry only HTTP 429, 500, 502, 503 with bounded exponential backoff (`SARVAM_MAX_RETRIES` default 2, base delay 500 ms); no retries for 400/401/402/403/404/413/422 or timeout. Timeout per attempt `SARVAM_TIMEOUT_MS` default 30 s via `AbortController`. Map 401/403 → `PROVIDER_AUTHENTICATION_FAILED`; 402 → `INSUFFICIENT_PROVIDER_CREDITS`; timeout → `PROVIDER_TIMEOUT`; malformed/absent content or schema-invalid output → `INVALID_PROVIDER_RESPONSE`; exhausted transient/network → `PROVIDER_UNAVAILABLE`.
- Prompt instructs cautious scam-indicator identification (money/payment requests, OTP/PIN/credentials, urgency, impersonation cues, suspicious links/instructions, personal-information requests), Indian English/Hindi/other supported languages/code-mixed input, practical precautions, uncertainty/limitations; forbids invented facts/sources/advisories/community reports, claiming verified identities or external checks, declaring a message risk-free/guaranteed fraudulent, outputting final risk classifications, or numeric confidence.
- No other Sarvam product endpoint is called or implemented.

## 7. Security Measures

- API key readable only from server environment (`SARVAM_API_KEY`); never in `VITE_*`, frontend source/bundle, responses, logs, docs examples, or git (no `.env` created; `.env.example` placeholders only).
- Strict Zod request validation + explicit consent check; rejects unexpected fields such as `apiKey`/`model`; body size limit (16 KB default) and per-IP in-memory rate limiter (429 with `Retry-After`).
- Strict CORS allowlist (`CORS_ORIGIN` exact origins; disallowed browser origins receive 403 with no ACAO header; OPTIONS preflight allowed for configured origins only).
- UUID request IDs (`X-Request-Id` and response `requestId`) on all requests including errors.
- Safe error mapping; no stack traces, no raw upstream body, no message echo, no internal configuration details in responses; unknown routes return JSON 404.
- Upstream timeout on every request; bounded retry/backoff only for documented transient statuses; no infinite loops.
- Metadata-only JSON logger (method/path/status/duration/requestId, retry status/delay) — no request bodies, raw messages, provider response bodies, API keys, or headers.
- No storage of messages/AI responses; no database/cache; no upstream error bodies logged.
- No raw HTML rendering: React text rendering only; backend/frontend strict schema validation of model output; no tool calls / no automatic actions from model output.
- Frontend bundle scan confirms absence of `SARVAM_API_KEY`, `api-subscription-key`, `/v2/chat/completions`, `api.sarvam.ai`, and the test placeholder key. Browser network capture confirms all `/api/` calls go only to `http://localhost:8787/api/ai/analyze-message` (POST + CORS OPTIONS), never to Sarvam or mock upstream.
- Existing client-side demo auth is **not** treated as a security boundary; backend has no real user authentication/RBAC in this phase (documented as remaining risk).

## 8. Privacy Measures

- **No raw message in URL params, React Router history state, localStorage, or sessionStorage.** Quick Actions → New Investigation uses in-memory handoff; New Investigation → Results passes only an opaque `INV-AI-*` ID; Results reads the single in-memory session entry; entry clears on leaving Results or reload (StrictMode-safe deferred cleanup); reload shows an honest unavailable state with no raw message and no fabricated/demo fallback.
- Attachments remain metadata-only and are explicitly not sent to Sarvam.
- **Explicit consent panel in Message mode** states: the message text will be sent to ScamSaathi backend and forwarded to Sarvam AI (external service) using `sarvam-105b`; Sarvam processes it under its own terms/retention; **no automatic redaction is applied before sending** and this is not an anonymisation guarantee; users should remove OTPs/passwords/PINs/card/account numbers; output is AI-generated, may be wrong, not verified intelligence/proof of fraud, and assigns no final risk classification; ScamSaathi does not store message/AI result (tab memory only; cleared on leaving results/reload). Consent checkbox is required; editing the message resets consent; blocked attempt shows alert and focuses checkbox; no request is sent without consent.
- Submitted content is **not silently changed**: analysis uses the message exactly as submitted; Observed Facts lane shows raw message as entered (no copy button offered on AI results); AI-generated text is plain-text rendered with best-effort `redactPii` masking of URLs/emails/phone-like numbers/long digit runs, with an explicit note that masking is not a complete anonymisation guarantee.
- No raw message/key in backend logs (verified by scanning captured backend output and tests); no browser console logging of raw content (no console calls in new frontend code; browser console captured and scanned by harness).
- No persistence of submitted messages or AI responses; no database; no file/audio/document upload.

## 9. Frontend Integration

- **New Investigation (`/investigations/new`)**: existing URL/Message/Phone/Email tabs and layout preserved. Message mode adds the consent panel, honest AI chip/copy, AI disclaimer, action label **“Analyze Message with Sarvam AI”**, loading state **“Analyzing message with Sarvam AI...”** with `aria-busy` + live-region announcement, and safe error panel with **“Try Again”** manual retry. Backend failure/network error/invalid response leaves user on the form with no demo fallback and no fabricated result. Editing message resets consent. URL/Phone/Email modes retain their synthetic demonstration previews (now delivered via in-memory handoff rather than history state).
- **Results (`/investigations/results/:id`)**: real AI results use a distinct header chip **“Sarvam AI Analysis”**, status **“AI-generated (unverified)”**, model metadata, AI-generated notice, summary card with **“No final risk classification assigned”**, Observed Facts lane (as entered, in-memory note), Analytical Observations (AI-Generated), Potential Scam Indicators, Recommended Precautions, Limitations & Uncertainty, four separate Evidence Lanes, and expandable metadata (provider/model/AI-generated/request reference/data handling/external checks). No synthetic demo chip/notice/risk badge, no demo action toolbar, no raw-message copy button. Reload/Back after leaving shows honest **AI analysis result unavailable** state.
- **Overview Quick Actions**: message prefill now uses in-memory handoff; previous offline/external copy updated to describe consented AI message processing and remaining synthetic demo modes.
- Frontend checks confirm no final risk labels, no numeric confidence/probability/percentages, no fabricated verification, no API key in DOM/storage or bundle, and no raw message in route state/storage/URL.

## 10. Automated Test Results

**Backend tests (`cd server && npm test`): 30/30 passed** (Node test runner, local mock Sarvam HTTP server, placeholder key only; 0 failures).

- **Validation (8 tests):** health route safe metadata; config defaults/validation without echoing values; valid consented request returns structured analysis; max-length boundary; empty/whitespace/missing/oversized/non-string message rejection; invalid/missing language and extra `apiKey`/`model` rejection; missing/false consent vs invalid consent type; malformed/non-object JSON rejection.
- **Sarvam integration (16 tests):** documented V2 endpoint/headers/model/schema and untrusted user payload; full structured output; missing API key safe `MISSING_API_CONFIGURATION` without upstream call; non-JSON upstream body; malformed model content JSON; missing choices/message/null/empty content; invalid model shapes (missing fields, extra confidence, extra risk, nested extra confidence, too many observations, overlong strings, empty limitations, non-string); timeout without retries; provider 429/500/502/503 bounded retries (3 attempts with maxRetries 2) → safe `PROVIDER_UNAVAILABLE`; 429/500 retry-then-success; provider 401/402/403 mapped without retries or detail leakage.
- **Security (6 tests):** CORS allowed origin/preflight/disallowed origin (403, no ACAO); request body 413 safe envelope without upstream call; per-IP rate limit 429 + `Retry-After` + health remains available; logs/error responses omit raw message/key/provider body/stack; success responses/logs omit key/raw message/`reasoning_content`; unknown route safe JSON 404.

**Browser/frontend harness (`node scripts/verify-phase19.mjs`): 23/23 checks passed.**

1. Harness connection; 2. health endpoint; 3. backend mocked upstream request/schema/response; 4. 18-screen regression smoke; 5. Message-mode consent/privacy panel copy/labels; 6. consent required + no request/focus/reset on edit; 7. loading state + backend-only call + success navigation + no raw message in URL/history/storage; 8. AI results structure/four lanes/masking/no risk label/no confidence/no demo actions; 9. leaving results clears memory + Back unavailable; 10. reload clears memory/unavailable; 11. Quick Actions in-memory prefill; 12. failed analysis safe error/retry success/no demo fallback; 13. malformed provider output safe error/retry; 14. URL demo-mode regression with memory handoff; 15. browser/bundle/log privacy scan + live test NOT PERFORMED; 16–21. responsive desktop/tablet/mobile consent/results/error checks; 22. production preview via 4173; 23. runtime console/leak check.

## 11. Typecheck Results

- **Backend:** `cd server && npm run typecheck` → **PASS** (exit 0, no errors).
- **Frontend:** `npm run typecheck` → **PASS** (exit 0, no errors).

## 12. Build Results

- **Backend:** `cd server && npm run build` → **PASS** (`tsc -p tsconfig.json`, exit 0).
- **Frontend:** `npm run build` → **PASS** (`tsc -b && vite build`, exit 0). Output: `index.html` 0.80 kB (0.39 kB gzip), CSS 45.92 kB (8.92 kB gzip), JS 1,496.42 kB (399.73 kB gzip).
- **Pre-existing warnings (unchanged):** zod Rollup annotation comments (`node_modules/zod/v4/core/regexes.js`, `util.js`); Vite >500 kB chunk-size warning. Browser harness warnings: favicon.ico 404 on dev and preview; expected intentional API failure network log entries (503/502) from error-flow tests were separated from unexpected console errors; **0 unexpected console errors**.

## 13. Responsive Verification

- **Desktop 1440×900:** Message consent screen fits with no horizontal overflow/offenders; AI results page renders all sections with no overflow; error state fits; loading state captured. 18-screen smoke at 1440×900 passed with no placeholder pages/horizontal page overflow.
- **Tablet 768×1024:** consent panel fits (`docScrollWidth 768`, 0 overflow offenders); primary controls (`Clear Form`, `Investigate`, consent label) ≥44 px height; AI results fit; four evidence lanes render in a 2-column grid (Observed + Analytical Side-by-side, External + Community below); production build preview verified at desktop.
- **Mobile 390×844:** consent screen stacks without overflow (`docScrollWidth 390`, 0 offenders); primary controls ≥44 px; AI results stack in a single column (4 lanes ordered vertically, same left alignment, no overflow); error panel fits viewport and `Try Again` ≥44×44. All screenshots visually inspected (no clipping/overlap/truncation; long AI text wraps; masked indicators readable). Screenshot `desktop-1440-loading.png` captures the top viewport while loading (loading button is below the fold in the viewport crop); loading state/text/disabled/aria-busy/live-region are asserted programmatically in the harness.

## 14. Screenshots

All under `docs/verification/phase-19/screenshots/` (generated by `scripts/verify-phase19.mjs`, visually inspected):

| File | Size |
|---|---|
| `desktop-1440-loading.png` | 1440×900 |
| `desktop-1440-ai-results.png` | 1440×2177 |
| `desktop-1440-ai-error.png` | 1440×1864 |
| `desktop-1440-message-consent.png` | 1440×1617 |
| `tablet-768-message-consent.png` | 768×1850 |
| `tablet-768-ai-results.png` | 768×2621 |
| `mobile-390-message-consent.png` | 390×3022 |
| `mobile-390-ai-results.png` | 390×3763 |
| `mobile-390-ai-error.png` | 390×3339 |
| `production-preview-ai-results.png` | 1440×2158 |

## 15. Known Limitations

- **Live Sarvam output not exercised:** real model latency, quota behavior, prompt robustness, and structured-output compliance under live conditions remain unverified; all provider scenarios were mocked.
- **Rate limiter is in-memory per backend instance** and resets on restart; `trust proxy` is not configured for deployment behind a reverse proxy.
- **No real authentication/RBAC on backend:** CORS/rate limits/body limits are not a substitute for authentication; a publicly reachable endpoint could consume credits if deployed without an auth/proxy layer. Current demo session (`localStorage`) is not a server-verified identity.
- **AI result memory-only by design:** reloading/leaving clears results and shows unavailable; results are not added to Investigation History; no persistence/export of live AI analysis.
- **Raw Observed Facts content** is displayed as entered while viewing Results (necessary for the Observed Facts lane) and remains in component/input memory while the page is open; no copy button is provided on AI results, but the user can still manually read/select text. Memory clearing is logical map deletion, not cryptographic memory wiping.
- **Model-output trust:** strict schema + prompt reduce but cannot eliminate misleading model text; no automated evaluation/adversarial test suite against live model outputs exists yet. No final risk classification is assigned; no calibrated confidence is shown.
- **Regex masking is best-effort** (URLs/emails/phones/long digits/domains) and not complete anonymisation; raw message is intentionally not pre-redacted (explicitly disclosed in consent).
- **Sarvam-side retention/legal:** message processing is subject to Sarvam's terms and workspace data-retention settings (default workspace retention may be indefinite until configured); no DPA/legal review completed here. Only Sarvam's documented vendor claims were reviewed in Phase 18/19.
- **Frontend tests are browser-harness tests, not unit tests**; no Vitest/Jest/CI workflow was added (to avoid extra dependencies). Backend tests use Node's built-in test runner.
- **Historical verification harness compatibility:** Quick Actions prefill and New Investigation submissions intentionally no longer put raw artifact/message in `history.state` (privacy requirement); old phase-05/06/07 harness assertions that inspect `history.state.usr` for artifact content were not rerun and would not match this privacy-driven change. Phase 17 harness was rerun and passed 59/59; Phase 19 includes an 18-screen smoke test.
- **Pre-existing issues untouched (out of scope):** Analytics time-series defect (Phase 18 F-01), demo auth/RBAC, Google Fonts/CSP, notification state split, search dead links, history no-op controls, favicon 404, etc.
- **Loading screenshot** is viewport-only (button below fold), as noted in §13.

## 16. API Key Configuration Status

- **No real Sarvam API key exists in the repository or environment used for verification.** `server/.env` was not created; `SARVAM_API_KEY` was not present in the harness environment; no `.env` or credential file is staged/tracked.
- Placeholder templates created: `server/.env.example` (`SARVAM_API_KEY=replace-with-your-sarvam-api-key`) and root `.env.example` (`VITE_API_BASE_URL=http://localhost:8787`, non-secret).
- `.gitignore` already ignores `.env`/`.env.*` (including `server/.env`) and allows `.env.example`; verified with `git check-ignore`. Root/frontend bundle contains no key; backend reads key only from server env (`SARVAM_API_KEY`); harness supplied a synthetic placeholder key only to the backend pointed at the local mock upstream.
- The backend handles a missing key safely: starts normally, `/api/health` returns 200, analysis returns 503 `MISSING_API_CONFIGURATION` without calling upstream (tested). **The user must configure a real key locally in `server/.env` for live testing; no key should be pasted into chat or committed.**

## 17. Live API Test Status

**NOT PERFORMED.** No live Sarvam API call was made; no real credentials or credits were used. `report.json` records `environment.liveApiTest.performed = false` and the harness browser/backend network capture confirms Sarvam was never called directly or via the mock URL (all upstream calls from the backend went to the local mock Sarvam server). Mocked integration tests pass and missing-credential handling is verified.

To perform a live test after approval/credential setup: copy `server/.env.example` to `server/.env`, set the real `SARVAM_API_KEY` locally in that server-only file, run `cd server && npm run build && npm start`, then submit a synthetic message via the UI or `POST http://localhost:8787/api/ai/analyze-message`. Ensure workspace data-retention settings and credits are configured first.

## 18. Remaining Risks

1. **Unauthenticated AI endpoint / cost abuse** if backend is exposed without a real auth/API-gateway layer; current CORS/rate limit/body limit are basic local protections only.
2. **Live model quality/safety unknowns** (hallucinated advice, prompt injection, inconsistent structured output) require real-key evaluation and ongoing prompt/schema guardrails; no automatic final classification is ever produced.
3. **Sensitive content displayed in browser memory** while viewing Observed Facts; users may still manually copy/read; no pre-send redaction by design (yet disclosure tries to prevent PII entry).
4. **Sarvam retention/compliance** depends on Sarvam workspace settings/terms; no DPA/legal sign-off yet.
5. **Single-instance in-memory rate limiter** and no reverse-proxy IP trust config; not suitable for horizontally scaled production.
6. **No persistence/audit trail for analyses** (request metadata logged only); future history/audit needs consent, retention, and authorization design.
7. **Pre-existing frontend issues noted in Phase 18** remain (analytics trend bug, demo auth, fonts/CSP, search dead links, etc.).
8. **Mock-only verification** means real Sarvam headers/plan/model responses/limits have not been observed from this codebase yet.

## 19. Confirmation of Scope Boundaries

Confirmed **no out-of-scope integrations were added**: no Mayura/Sarvam Translate, no Saaras speech-to-text, no Sarvam Vision/Document AI, no audio/document processing, no database, no real user authentication/RBAC, no persistent investigation history, no community report backend, no external threat-intelligence API, no payments, no new dashboard screens, no UI redesign, and no unrelated analytics fixes. Server source references only `POST /v2/chat/completions` (`sarvam-105b`) via `api-subscription-key`; no other Sarvam endpoints exist in code. No git commit or push was made. Existing approved Phase 17 harness rerun passed 59/59; 18-screen smoke passed. **STOP — awaiting review and explicit approval before Phase 20 or any further integration.**
