# Phase 18 — Sarvam AI Integration Roadmap (Planning Only)

> This is a recommendation document. **No integration is implemented.** No backend, API calls, environment variables, dependencies, or approved screens were added in Phase 18.
> Official API facts are in `sarvam-api-research.md`; security controls are in `security-architecture.md`. Where a detail requires a live API test or missing official confirmation, it is marked **verify live** rather than assumed.

## 1. Current State vs What Integration Needs

| Area | Exists today | Missing for real Sarvam integration |
|---|---|---|
| Text capture | New Investigation supports URL / Message / Phone / Email modes with local validation; message max 2,000 chars (`src/pages/NewInvestigationPage.tsx`, `src/features/investigation/ArtifactInput.tsx`, `src/data/demoInvestigation.ts`) | Real submit path to a backend; server-side validation/limits; loading/error/timeout/retry UI for real network calls; explicit AI disclosure/consent |
| Results display | Rich `InvestigationResultsPage` with risk card, indicators table/cards, four evidence lanes, metadata, next steps (`src/features/investigation-results/*`) | API-backed result model; rendering of model-generated Analytical Observations distinct from observed facts; no real per-mode classification; trend/indicator labels must not present AI output as verified |
| Translation UI | No translation UI exists; Settings language options are placeholders | Language source/target selectors limited to officially documented languages; side-by-side original/translation; model/char-limit choice; error/loading states |
| Voice reporting | New Investigation accepts audio attachment **metadata** only (MP3/WAV/M4A, 25 MB client cap) in `EvidenceAttachments.tsx`; no upload, recording, playback, or transcription | Browser recording/upload component; secure multipart upload; duration/size validation; review/edit transcript; explicit submit-transcript action; no auto-submit of PII |
| Document analysis | New Investigation accepts document attachment **metadata** only (PDF/TXT/EML, 25 MB client cap); Community report submission stores filename metadata | File upload + validation; async Document AI job status UI; extracted text review; optional explicit analysis handoff |
| Backend | None; no API code, database, or server env config | New backend service (`server/` or separate deployable), server-side secret `SARVAM_API_KEY`, official `sarvamai` Node SDK or HTTPS client, validation, rate limiting, timeouts, safe errors, logging redaction |
| Auth/session | Client-only demo session in localStorage (`auth not a security boundary`) | Real server-verified auth/session and authorization before storing or processing real user data; do not treat current demo session as sufficient for production |
| Privacy | Regex-based `redaction.ts` used on community/moderation views; raw investigation artifact currently kept in React Router history state and shown unredacted | Server-side minimization/redaction strategy for real AI requests; explicit consent; avoid raw content in URL/history/localStorage; retention disclosure; no raw content logs |
| Persistence | None beyond optional demo session localStorage | Decide whether job/result persistence is needed; if not, keep ephemeral; if yes, design with consent, retention, deletion, encryption, and access controls |
| Testing/CI | Phase harnesses only (`scripts/verify-phase*.mjs`), no npm test/lint/CI | Backend unit/integration tests with mocked Sarvam calls, contract/schema tests, privacy tests, live smoke tests gated by env key, frontend e2e updates |

## 2. Integration Mapping (Part 6)

| Sarvam Product | Proposed Feature | Existing Frontend Location(s) After Inspection | Backend Required | Implementation Status |
|---|---|---|---|---|
| Sarvam 105B (`sarvam-105b`) | Suspicious message analysis | `src/pages/NewInvestigationPage.tsx` (Message tab, `#message-input`, 2,000-char cap), `src/data/demoInvestigation.ts` (message mode), `src/pages/InvestigationResultsPage.tsx` + `src/features/investigation-results/{RiskAssessment,AnalysisBreakdown,EvidenceSummary,InvestigationMetadata,RecommendationsPanel}.tsx`, `src/data/demoResults.ts` (currently mode-only fixed profiles) | **Yes** — server holds key, builds privacy-conscious request, calls `POST /v2/chat/completions`, validates structured JSON, returns analytical output | **Not integrated** |
| Mayura (`mayura:v1`) / Sarvam Translate (`sarvam-translate:v1`) | Multilingual scam message translation | New/updated investigation input–result surface near `src/pages/NewInvestigationPage.tsx` (Message/Email tabs) and `src/features/investigation-results/*`; Settings `src/features/settings/ConnectedServicesSection.tsx` + `src/data/demoSettings.ts` has only a "Sarvam AI Integration — Not Connected (Demo State)" placeholder; account language preference UI exists in Settings (`demoSettings.ts` LANGUAGE_OPTIONS) but does not drive translation | **Yes** — server calls `POST /translate`, enforces model char limits, validates language codes, returns original + translated text + detected source language | **Not integrated** |
| Saaras (`saaras:v4`) | Voice-based scam reporting | **No recording/transcription UI exists.** Adjacent existing surfaces: `src/features/investigation/EvidenceAttachments.tsx` (audio file metadata only, `#file-input`), `src/data/demoInvestigation.ts` (`ATTACHMENT_ACCEPT`/audio kind), `src/pages/NewInvestigationPage.tsx`, `src/pages/InvestigationResultsPage.tsx` (would receive reviewed text) | **Yes** — server accepts validated audio, calls `POST /speech-to-text` (`saaras:v4`, `mode=transcribe` or `translate`), returns transcript + language metadata; longer audio would need Batch API flow (verify live); frontend review/edit then explicit analysis submit | **Not integrated** |
| Document AI — Sarvam Vision Parse (`sarvam-vision-v1`) | Suspicious document text extraction | **No document extraction UI exists.** Adjacent existing surfaces: `src/features/investigation/EvidenceAttachments.tsx` (PDF/TXT/EML metadata only), `src/pages/NewInvestigationPage.tsx`, `src/pages/InvestigationResultsPage.tsx` | **Yes** — server uploads to `POST /doc-ai/v1/job/parse`, polls status/results/download-url, returns extracted text for user review; optional explicit "Analyze reviewed text" via 105B endpoint | **Not integrated** |

Do not treat the Settings "Sarvam AI Integration" row, the "Investigate Artifact" button, audio/document attachment chips, or any "AI" words in UI copy as evidence of integration. None of them call a network endpoint.

## 3. Proposed Feature Contracts (Draft — Not Implemented)

These are planning contracts to be reviewed/approved before implementation. They deliberately avoid changing the existing approved risk classification system.

### 3.1 Sarvam 105B message analysis

- **Trigger:** User explicitly submits message text (or reviewed transcript/extracted document text) from the investigation flow with a visible "AI-generated analysis — not verified intelligence/proof of fraud" disclosure and consent.
- **Backend request (internal → Sarvam):** `POST https://api.sarvam.ai/v2/chat/completions` with `model: "sarvam-105b"`, a fixed system prompt that forbids claiming external verification, forbids citing real organizations/advisories unless provided, and requires the approved JSON shape; user message content marked as untrusted data; `temperature` low (e.g., 0.1–0.3 policy decision), explicit `max_tokens`, `n: 1`, `stream: false` for v1; `response_format` JSON schema (`strict: true`) with fields:
  - `summary` (string; concise description of what the message appears to be)
  - `suspiciousPhrases` (array of `{phrase, whySuspicious}` — quotes from user text; UI must treat as model-extracted, not verified)
  - `potentialScamIndicators` (array of `{label, evidenceFromMessage, explanation}` — no external claims)
  - `explanation` (string; reasoning in plain language)
  - `suggestedPrecautions` (array of strings)
  - `uncertaintyNote` (string; required qualitative caveat about what the model could not verify — **no numeric confidence/score**, because Chat Completions exposes no calibrated confidence field)
  - Optional `language` field if useful.
- **Reasoning mode:** Docs note thinking is on by default for `sarvam-105b`; either keep reasoning with generous `max_tokens` (reasoning tokens billed) or disable with `reasoning_effort: null` for lower latency/cost. Do not display raw `reasoning_content` as verified reasoning; if used for debugging, keep server-side and do not log raw user text.
- **Output handling:** Parse `content` JSON string; validate with Zod; enforce length limits and allowed fields; reject malformed output (show honest error with retry, or at most one controlled repair attempt); never render HTML; never auto-execute links or tool calls. No tool calling in v1.
- **Frontend display lanes:**
  - **Observed Facts:** the submitted message text (defanged/masked display as appropriate), character count, submitted mode — shown separately.
  - **Analytical Observations (AI-generated, unverified):** summary, suspicious phrases, potential scam indicators, explanation, suggested precautions, uncertainty note; labelled with model name/date and "AI-generated — may be wrong; not verified threat intelligence, not proof of fraud".
  - **External Verified Intelligence:** "Not checked / no external intelligence queried" (unless a separate verified integration is later approved).
  - **Unverified Community Claims:** "Not connected" separately.
- **Risk classification:** Do **not** map AI output directly to `High Risk` / `Suspicious` / `Inconclusive` / `Low Evidence of Risk` in the first integration. Keep existing demo risk previews clearly separated or replace/disable them for real analyses only under a separately reviewed decision design (policy, human review, test set, confidence handling, disclaimers). If a "preliminary AI observation" label is needed, keep it outside the final risk vocabulary.
- **Uncertainty/confidence:** No calibrated numeric confidence from 105B. Show qualitative uncertainty wording only. If calibrated probabilities become a requirement, evaluate **Sarvam Prism (`sarvam-prism`, `/v2/systemone`)** as a separate, reviewed decision feature (it returns calibrated probabilities); do not present Prism probabilities as proof of fraud either.

### 3.2 Mayura / Sarvam Translate

- **Model choice policy:** Use `mayura:v1` for colloquial/code-mixed styles and 11-language coverage with optional `auto` source detection + `output_script` control; use `sarvam-translate:v1` for all 23 languages and formal-only style (max 2,000 chars). For simple UI, offer target language + optional style; keep source language explicit or `auto` only when using Mayura.
- **Limits:** Server enforces 1,000 chars (Mayura) / 2,000 chars (Sarvam-Translate). For longer messages, split at sentence boundaries into chunks within the model limit, translate sequentially, and reassemble server-side with explicit chunking indicator; do not silently truncate. (Verify chunk quality and response ordering.)
- **Backend request:** `POST https://api.sarvam.ai/translate` JSON `{ input, source_language_code, target_language_code, model, ...optional mode/output_script/numerals_format/speaker_gender }`, validate against official enum lists; do not send undocumented fields. Default `numerals_format: "international"` unless product decision.
- **Response:** `{ request_id, translated_text, source_language_code }`; return to frontend along with original input, requested model/mode, detected source language. No confidence exists.
- **Frontend:** Show original and translation side by side; preserve original content unchanged; allow copy of translation (clipboard helper); label "Machine translation (AI-generated) — may contain errors"; do not replace the original report/evidence; no auto-analysis from translation unless user explicitly submits.
- **Open item:** Confirm Mayura language list vs Sarvam-Translate with live tests; the docs conflict on one "12 languages" note vs 11-language model table; implementation must allowlist only verified codes.

### 3.3 Saaras voice reporting

- **Flow:**
  1. New/updated investigation UI offers audio upload (and optionally browser recording in a future approved UI change; MediaRecorder output format must be validated against supported formats).
  2. Client-side pre-check: allowed extension/MIME, size cap; backend repeats validation (magic bytes + extension + content-type + duration check if feasible).
  3. Backend sends multipart `file` + `model=saaras:v4` + `mode=transcribe` (or configurable `mode` with explicit UI copy; default `transcribe`) + optional `language_code` (`unknown` or explicit) to `POST /speech-to-text`. REST is limited to **30 seconds**; if product needs longer recordings, implement the Batch API after reading its full docs (verify live; diarization is Batch-only).
  4. Return `transcript`, `language_code`, optional `language_probability` (label as language-detection confidence only, shown only when API returns it), and request_id/usage if present.
  5. Frontend shows transcript in an **editable** textarea with original language label; user must review/edit and **explicitly click** a separate action to send the reviewed text for scam analysis/translation. Never auto-send transcript to 105B or save it elsewhere; warn that transcripts may contain personal information and suggest removing OTPs/account numbers.
  6. Discard audio buffer after upstream response; do not store audio on disk/DB; no raw audio/transcript logging.
- **Backend limits:** Official REST duration cap is 30 s; formats WAV, MP3, AAC, M4A, AIFF, OGG, OPUS, FLAC, MP4, AMR, WMA, WebM. No official REST MB cap was found — enforce a conservative configurable upload limit (e.g., 10–25 MB to be decided) plus duration check; reject unsupported formats before calling Sarvam.
- **Errors:** 400 validation, 402 credits, 403 bad key, 429 rate limit, 500/503 transient with backoff; show honest failure state and never fabricate transcript.
- **Open items:** Verify exact max byte/duration enforcement options at backend (decode audio metadata via approved dependency or browser-reported duration verified server-side), Batch API schema if >30 s is needed, and whether `translate` mode is desired (it outputs English only; docs verify).

### 3.4 Document AI (Parse) workflow

- **Scope:** Use Parse for extracting document text for user review. Do not claim Extract/Split/Classify or arbitrary Office support unless each is approved and account capabilities confirm it.
- **Flow:**
  1. User uploads suspicious document (start with formats explicitly documented for Parse API: PDF, PNG, JPEG, TIFF, DOCX; ZIP may be deferred). Backend validates magic bytes, MIME, extension, size; if PDF, enforce ≤20 pages for Parse (official page limit) or reject/split with clear message. The official Parse file limit is 100 MiB (direct multipart cap ~100 MiB); configure a stricter app-level limit for cost/security.
  2. Backend calls `POST https://api.sarvam.ai/doc-ai/v1/job/parse` (`multipart/form-data`) with `file`, `model: "sarvam-vision-v1"`, `output_format: "md"` (or `json` if blocks needed), optional `language` if known (defaults to `indic` per docs; always supply expected language when possible), optional `Idempotency-Key`. Expect 201 `{job_id, status, run_id}`. Verify account capabilities via `GET /doc-ai/v1/capabilities` at startup/admin/health check.
  3. Poll `GET /doc-ai/v1/job/{job_id}/status` every ~5 s (bounded max wait/timeout); on terminal state (`completed`, `partially_completed`, `failed`, `rejected`) fetch `GET /doc-ai/v1/job/{job_id}/results` and/or `download-url`; handle `409` before terminal. Do not poll in a tight loop; consider webhook only if HTTPS endpoint with signature verification is built (verify official webhook details).
  4. Return job status and extracted text (or selected blocks) to frontend; show extracted text in an editable review area with document name, page count if returned, language, and explicit retention/processing notice.
  5. User explicitly chooses whether to run scam analysis on (edited) extracted text; never auto-submit extracted personal data to 105B or community reporting.
  6. Do not persist uploaded documents/results beyond the in-memory request/cache TTL needed for the flow; avoid disk writes; if caching job status, use short TTL and encrypted store approved separately. Document AI data retention is reported as 8 days via capabilities and has no per-product override in docs; disclose to users/DPA review.
- **Errors:** Document AI auth failure is **401** with a different JSON shape; 402/403/404/409/413/422/429/503 documented; map safely; no raw file/message logging.
- **Open items:** Full Parse results/download response schema; account capabilities (DOCX/other Office, limits, retention); encrypted/password PDF handling not documented in reviewed pages (do not assume); page-count detection method; Batch/document status endpoint schema verification.

## 4. Recommended Integration Order (Part 7)

The proposed order is sensible; a minor refinement is to build a shared backend foundation first, then integrate in this order:

1. **Backend foundation + Sarvam 105B message analysis** (Phase 19+)
   - Rationale: highest user value and hackathon demo clarity; text JSON API has no upload/async complexity; exercises the entire backend security stack (env secret, validation, timeouts, error mapping, structured output validation, honesty UI); can reuse existing Message input and results layout. Structured output is officially documented; verify live reliability and thinking-mode/max_tokens behavior first. Avoids any final-risk auto-classification.
2. **Mayura / Sarvam Translate** (second)
   - Rationale: low technical complexity (simple JSON endpoint), reuses backend/text validation/error/auth patterns; high user value for Indian-language scam messages; strong demo visual (original vs translation). Constraints are small (1,000/2,000 chars, model/ language allowlists); may be developed in parallel with 105B after backend skeleton, but keep it second in rollout because 105B is the core analysis differentiator.
3. **Saaras speech transcription** (third)
   - Rationale: high demo “wow” and real accessibility value for voice scam reports, but adds audio capture/upload, multipart handling, duration/format validation, 30-second REST limit (or Batch complexity), transcript review/edit UX, and sensitive-audio privacy controls. Better after secure request/upload patterns exist. If hackathon time is tight, use short ≤30 s clips with strict validation and no storage.
4. **Document AI Parse** (fourth)
   - Rationale: highest integration/UX complexity (async job submit/poll/results/download, OCR/extraction review, page/file limits, account capabilities, longer latency, higher privacy sensitivity for documents/IDs, retention considerations). Valuable but least necessary for a first convincing demo; defer until async job infrastructure and review UX are stable. It can be demonstrated on a small synthetic PDF (≤20 pages) after the other three.

**Why not a different order?** Saaras has the strongest emotional demo impact for a hackathon, but its technical and privacy surface is larger than translation and it depends on the same reviewed-text handoff to 105B; doing 105B first gives a working end-to-end “record → transcribe → analyze” story once Saaras lands. Document AI is similarly dependent on 105B for follow-up analysis and adds asynchronous job handling, so it is last. Sarvam Prism (calibrated decisions) is optional and should not be inserted into the initial sequence unless the team explicitly designs a reviewed decision feature.

### Suggested work packages (future phases; require approval)
- **Pre-work (separate approval):** fix Analytics F-01 trend-series defect; decide real auth/session approach before production; self-host fonts/CSP (security hardening); documentation package (README/.env.example/architecture/security/deployment).
- **WP0 Backend foundation:** standalone Node/TypeScript API service, env validation, health endpoint, structured error envelope, rate limiting, logging redaction, test harness with mocked SDK; no Sarvam key in frontend; `.env.example` with placeholders only.
- **WP1 105B:** message analysis endpoint + structured JSON validation + results UI integration with four-lane separation, AI labels, error/retry states, tests/verification.
- **WP2 Translate:** translation endpoint + language allowlists + side-by-side UI, char limits/chunking, tests.
- **WP3 Saaras:** audio upload/validation + transcription endpoint + review/edit UI + explicit handoff, tests.
- **WP4 Document AI Parse:** document upload + async job endpoints + extraction review UI + explicit handoff, tests, capability checks.
- **Each WP gate:** typecheck/build, mocked API tests, privacy/security checks (no raw content logs, limits, auth header server-side), honesty checks (model output never verified/definitive, no auto risk classification), and manual/live smoke test only with provided key.

## 5. Missing Credentials & Configuration

**None of these exist in the repository today.** Do not add keys during Phase 18. When implementation is approved:

| Variable / config | Scope | Secret? | Purpose / notes |
|---|---|---|---|
| `SARVAM_API_KEY` | Backend only (environment/secret manager) | **Yes** | Required by all Sarvam APIs via `api-subscription-key` header (or Bearer only for chat/speech/text/translate; prefer `api-subscription-key` everywhere). Never `VITE_*`, never committed, never in frontend bundle |
| `SARVAM_BASE_URL` | Backend only | No | Optional default `https://api.sarvam.ai`; useful for tests/mocking; validate HTTPS |
| `PORT` / `HOST` | Backend | No | API server bind config |
| `CORS_ORIGIN` / `ALLOWED_ORIGINS` | Backend | No | Restrict browser origins (no wildcard with credentials) |
| `REQUEST_TIMEOUT_MS` | Backend | No | Upstream request timeout (per route: chat/translate ~30–60 s policy; STT/doc submit shorter; doc polling total budget separate) |
| `MAX_TEXT_CHARS` / `MAX_TRANSLATE_CHARS` | Backend | No | Enforce app limits within official 1,000/2,000-char limits (and message input 2,000) |
| `MAX_AUDIO_SECONDS` / `MAX_AUDIO_BYTES` | Backend | No | Enforce official 30 s REST cap + conservative byte cap (choose after audio validation design) |
| `MAX_DOCUMENT_BYTES` / `MAX_DOCUMENT_PAGES` | Backend | No | Conservative below official 100 MiB / 20 Parse pages |
| `DOC_AI_POLL_INTERVAL_MS` / `DOC_AI_MAX_WAIT_MS` | Backend | No | ≥5 s polling per docs guidance; bounded total wait |
| `RATE_LIMIT_*` | Backend | No | Per-client/IP/session limits well below Sarvam account limits (105B 60 req/min PAYG; translate 60 req/min; STT REST 150 req/min; doc parse 200 req/min PAYG) |
| `LOG_LEVEL` | Backend | No | Avoid payload logging at all levels |
| `VITE_API_BASE_URL` (proposed frontend var) | Frontend build | No (never put a key in any `VITE_*`) | Base URL of ScamSaathi backend API, e.g., `/api` or deployed API origin |

Non-env prerequisites:
- Sarvam dashboard account + manually generated API key (shown once) and billing/credits (₹100 free credits documented on signup).
- Workspace **Owner** must configure data retention policy (default indefinite until set; Model APIs support 0 days; Document AI no override and capabilities reports 8 days — verify live).
- Live capability checks (`GET /v2/models`, `GET /doc-ai/v1/capabilities`) with the key.
- Legal/DPA/Privacy review before handling real personal data.
- Backend hosting/secrets manager and production auth/session design (current localStorage demo session is not security).
- Latest official `sarvamai` npm/Python SDK version (look up at implementation time; not pinned in this audit).

## 6. Documentation Preparation Plan (Part 8)

### Existing documentation status
- `README.md`: **missing**
- `.env.example`: **missing**
- Architecture documentation: **missing**
- API integration documentation: **missing** (this Phase 18 folder is an audit plan, not user-facing product docs)
- Deployment documentation: **missing**
- `docs/verification/phase-02` … `phase-17`: present (screenshots/reports; gaps noted in `project-audit.md` §16)

### Recommended updates (future documentation work; do not claim integration exists)
1. **`README.md` (create):**
   - Project description: ScamSaathi cyber-defense workspace for suspicious messages/URLs/emails/phones/community reports; explicitly state current build is a **frontend demonstration** with synthetic data and no backend.
   - Features list separated into “Available as interactive demo” vs “Not implemented (planned)”.
   - Technology stack and architecture summary (React/Vite SPA, TypeScript, Tailwind, Zustand, RHF/Zod, Recharts; no backend yet).
   - Installation & development commands (`npm install`, `npm run dev`, `npm run typecheck`, `npm run build`, `npm run preview`); note Node version used for verification; no fake test/lint commands.
   - Environment configuration: currently no app env vars (only dev-only `import.meta.env.DEV`); planned backend env documented only when implemented; link to `.env.example` (future) and warn `VITE_*` must never hold secrets.
   - Demonstration-data limitations: all reports/advisories/moderation/analytics/settings are synthetic; client-side auth is not security; no real persistence/network.
   - Actual Sarvam integration status: **Not integrated**; Settings placeholder is non-functional; link to Phase 18 research/roadmap; do not claim any live API/URL.
   - Deployment instructions: static build/preview notes and that SPA hosting must rewrite routes to `index.html`; a live URL should be added only when actually deployed.
   - Verification/harness notes: existing historical scripts require local Chrome/ports and include known stale assertions; no CI yet.
2. **`.env.example` (create only in implementation phase; placeholders only):**
   - Separate frontend (non-secret) vs backend (server-only) sections with comments; placeholder `SARVAM_API_KEY=replace-with-server-only-key` (never a real key); `SARVAM_BASE_URL=https://api.sarvam.ai`; API limits/port/CORS; note `.env` is gitignored and keys never go in `VITE_*`.
3. **Architecture documentation (`docs/ARCHITECTURE.md` recommended):**
   - Current SPA data flow, state stores, fixtures, routing, URL state, demo session boundary; planned backend/API architecture (diagram, responsibilities, deployment topology), no false claims about implemented services.
4. **API integration documentation (`docs/API_INTEGRATION.md` recommended):**
   - Official Sarvam endpoint/model/auth facts (with sources/version date), internal backend API contracts (request/response/error/limits), privacy/redaction rules, human-review requirements, feature flags/demo fallback policy, live-test instructions without checked-in secrets.
5. **Deployment documentation (`docs/DEPLOYMENT.md` recommended):**
   - Static frontend hosting, SPA rewrite, HTTPS, security headers (CSP/HSTS/etc.), backend deployment + secret manager, allowed origins, health checks, logging/monitoring without PII, rate limits/quotas, rollback, and explicit “no production-ready claim until backend/auth/security review”.
6. **Verification docs:**
   - Add Phase 18 audit files to index if/when docs index exists; repair phase-12 missing report and phase-03 stale assertion in a future maintenance task (not Phase 18); document how to run future Phase 19+ backend tests without embedding credentials.
7. **Honesty rules for all docs:** never state Sarvam is integrated; never present synthetic data as real; never invent a live application URL; mark AI output as unverified model output; state data-retention/legal caveats.

## 7. Readiness Summary

- **Ready now:** frontend input surfaces, validation patterns, reusable modal/toast/clipboard/error patterns, four-lane evidence presentation, honest demonstration labelling, typecheck/build health, official API/auth/limits knowledge, clear backend boundary.
- **Requires credentials:** Sarvam API key, billing/credits, live model ID/capability checks, optional SDK latest versions.
- **Requires backend development:** all four integrations; secret handling; server-side validation/limits; timeouts/retries; safe error handling; no raw payload logging; file/audio handling; async Document AI jobs; privacy minimization; rate limiting; mocked + live tests.
- **Requires external documentation/verification:** Mayura language-count discrepancy; Sarvam-Translate `auto` source; STT REST byte limit/duration validation; Batch API schema if >30 s audio is needed; Document AI Parse full response schema and account capabilities; structured-output reliability on live 105B; legal/DPA/EULA review.
- **Not planned here / do not claim:** production-ready status, live deployment URL, real auth/RBAC, database persistence, final risk classification changes, Sarvam Prism integration (optional future reviewed decision feature), or any API integration before explicit approval.
