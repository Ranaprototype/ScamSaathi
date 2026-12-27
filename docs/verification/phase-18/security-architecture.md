# Phase 18 — Recommended Security Architecture for Sarvam AI Integrations

> Planning only. No backend, API route, environment file, secret, dependency, or application code was added in Phase 18.
> This document maps the 14 security requirements from the Phase 18 brief to a recommended architecture for the existing React SPA. Official Sarvam facts are in `sarvam-api-research.md`; sequencing and UI mapping are in `integration-roadmap.md`.

## 1. Current Security Posture (Audit Findings Relevant to Integration)

| Area | Current state (actual inspection) | Implication for Sarvam integration |
|---|---|---|
| Authentication | Frontend-only demo session stored in `localStorage` (`scamsaathi.demo-session.v1`) only when "Remember me" is chosen; fixed synthetic profile; password only requires non-empty except reserved `wrong-password` | **Not a security boundary.** Do not authorize paid Sarvam calls or store user content based on this session. Anyone can spoof the localStorage JSON. A real server-verified session/auth layer is required before production/exposed deployment |
| Authorization / RBAC | None; every protected screen (including `/admin/moderation`) is available to any demo session | No admin-only capability should be exposed through a backend until real authorization exists; demo moderation must remain local |
| Network | Zero `fetch`/XHR/WebSocket/beacon calls in `src`; only external request is Google Fonts `<link>` in `index.html` | No API layer exists; adding one requires explicit backend origin, CORS, CSP, error handling |
| Secrets / env | No `.env`/`.env.example`; only `import.meta.env.DEV` used; no API keys | New backend must read `SARVAM_API_KEY` from server env/secret manager; never from Vite env |
| User content handling | New Investigation stores raw artifact/mode/context/attachment metadata in React Router history state and renders/copies artifact unredacted on Results; `redaction.ts` is regex best-effort and only used on community/moderation surfaces | Real AI integration needs explicit minimization/consent, no sensitive content in URLs/localStorage/logs, and server-side validation/redaction policy |
| Uploads | Attachment picker reads only metadata (name/kind/size); 25 MB client-side cap; nothing uploaded/read | Real audio/document upload needs server-side validation (magic bytes, type/size/duration/pages), strict limits, no storage by default |
| Dependencies | `npm audit` reported 0 vulnerabilities (prod + dev); main JS bundle >500 kB | Backend adds new dependencies (official `sarvamai` SDK, server framework) — must be approved, pinned, audited |
| Headers/CSP | No CSP/security headers configured; Google Fonts third-party request; favicon 404; mobile CSS `overflow-x: hidden` | Harden deployment headers, self-host fonts (future hardening), do not mask layout errors |
| Error boundary | No React error boundary; honest missing states for some routes | API-driven screens need explicit loading/error/timeout/retry states and safe error envelopes |
| Logging | No console calls in `src`; verification scripts use console output only | Backend must log metadata/correlation IDs only, never raw messages/audio/documents/PII |

## 2. Target Architecture (Recommended)

```
┌─────────────────────────────┐        HTTPS (same-site or allowed origin)       ┌────────────────────────────────────────┐
│ ScamSaathi React SPA        │  ───────────────────────────────────────────▶    │ ScamSaathi Backend API (new)           │
│ (Vite build, static)        │                                                   │ Node.js/TypeScript (official JS SDK    │
│ - no Sarvam key             │  ◀───────────────────────────────────────────    │ `sarvamai`, or direct HTTPS with       │
│ - explicit AI consent/text  │        JSON envelopes / multipart uploads         │ `api-subscription-key`)                │
│ - shows AI output labelled  │                                                   │ - auth/session verification (real)     │
│   unverified                │                                                   │ - Zod validation + limits per route    │
│ - separate evidence lanes   │                                                   │ - server-side redaction/minimization   │
│ - no raw content in URL/    │                                                   │ - timeouts, retries, rate limiting     │
│   localStorage              │                                                   │ - safe error mapping                   │
└─────────────────────────────┘                                                   │ - no raw payload logging               │
                                                                                  │ - no upload storage by default         │
                                                                                  └───────────────────┬────────────────────┘
                                                                                                      │ HTTPS + api-subscription-key
                                                                                                      ▼
                                                                                  ┌────────────────────────────────────────┐
                                                                                  │ Sarvam AI APIs                         │
                                                                                  │ api.sarvam.ai                          │
                                                                                  │ - /v2/chat/completions (sarvam-105b)   │
                                                                                  │ - /translate (mayura/sarvam-translate) │
                                                                                  │ - /speech-to-text (saaras:v4)          │
                                                                                  │ - /doc-ai/v1/job/parse (async jobs)    │
                                                                                  └────────────────────────────────────────┘
```

### Recommended backend shape
- **One small dedicated API service** (not inside the Vite bundle), written in **Node.js + TypeScript** so the team can use the official `sarvamai` JavaScript/TypeScript SDK server-side and share Zod schemas/conventions with the frontend. (Python + FastAPI with the official `sarvamai` Python SDK is an acceptable alternative if the team prefers; do not mix both runtimes for one MVP.) The choice of server framework and adding `sarvamai`/server dependencies requires approval before implementation.
- Keep it stateless for MVP: no database; compute results in memory; discard uploads/temporary buffers after the upstream call and response. If persistence is ever required, design it separately with consent, retention, encryption, deletion, and access control.
- Deploy behind HTTPS with an explicit origin allowlist (`CORS_ORIGIN`), security headers (HSTS, CSP, X-Content-Type-Options, Referrer-Policy, Permissions-Policy), body-size caps, and structured logging without payloads. Frontend and API can share a site (same-origin `/api`) or use distinct origins with strict CORS; prefer same-site reverse proxy to simplify cookies/CSRF.
- **No direct browser → Sarvam calls.** The frontend calls only the ScamSaathi backend; the backend is the sole holder of the Sarvam key.
- For production, the existing demo localStorage session must be replaced or supplemented by real server-side authentication (session cookie/token verified by backend). For a hackathon demo without real auth, the backend should still avoid storing user content, should rate-limit aggressively, and must be clearly presented as a demonstration, not production-ready.

## 3. Mapping to the 14 Required Security Controls

| # | Requirement | Recommended implementation |
|---|---|---|
| 1 | API keys must never be exposed in frontend JavaScript | Store `SARVAM_API_KEY` only in backend env/secret manager; backend injects `api-subscription-key` on upstream calls; frontend bundle contains no key. Add a CI/build check grepping `dist/` for key patterns and forbid `sarvamai`/Sarvam URLs in frontend code |
| 2 | Do not store secrets in Vite `VITE_*` variables | Only non-secret config such as `VITE_API_BASE_URL=/api` may be exposed; document and review every `VITE_*`; never place keys/tokens in `.env` imported by Vite (Vite exposes `VITE_*` to client). Backend env file is separate and never imported by Vite |
| 3 | Do not commit API keys | `.env`/`.env.*` already gitignored (`.env.example` allowed); provide placeholder-only `.env.example` in implementation phase; use platform secret manager in deployment; add pre-commit/CI secret scanning (e.g., gitleaks) if approved; rotate leaked keys immediately in Sarvam dashboard |
| 4 | Use environment variables on the backend | Validate env at startup with Zod (`SARVAM_API_KEY` required, `SARVAM_BASE_URL`, ports, limits, CORS, timeouts); fail fast without printing secret values; separate dev/staging/prod keys |
| 5 | Validate user inputs server-side | Every route: Zod schema validation, type/length/allowlist checks, reject unknown fields; enforce message/translation char caps (1,000/2,000 for translation; message input max 2,000); validate language codes against official per-model allowlists; never trust client validation; strip control chars; treat user text as untrusted data in prompts |
| 6 | Validate uploaded files server-side | For audio/documents: enforce allowlisted MIME + extension + magic-byte signature; reject unsupported/executable/archives (ZIP only if explicitly needed and safe); validate size cap and audio duration (≤30 s REST or batch flow) / PDF page count (≤20 Parse) where feasible; sanitize filenames; never execute or render uploaded content; use memory parsing or isolated temp with immediate cleanup; consider malware scanning for production |
| 7 | Set request size limits | Reverse proxy + framework body limits: JSON bodies small (e.g., 64–256 KB policy); multipart limits per route (audio/document caps below Sarvam official limits: audio REST ≤30 s/conservative MB, documents <100 MiB official and ≤20 Parse pages); limit number of files/fields/parts; reject oversized requests early with safe errors (413) |
| 8 | Add appropriate timeouts | Per-upstream timeouts via `AbortController`/SDK timeout (chat/translate e.g., 30–60 s policy; STT short ~30–60 s; Document AI submit ~30 s; polling bounded total wait with 5 s interval per docs); client fetch timeout/abort; cap request queue/concurrency; return a safe timeout error and allow retry |
| 9 | Handle API errors safely | Map upstream status/code to internal safe error envelope (e.g., `{error:{code,message,requestId?}}`) without leaking key, raw upstream body, or stack traces; branch on status/code because Sarvam differs by service (403 vs 401; 402 credits no retry; 429/500/502/503 retry with exponential backoff only; honor `Retry-After` where present; never retry 400/402/403/422); log request_id for support; use generic auth/config errors to users |
| 10 | Avoid logging raw messages or personal information unnecessarily | Never log request/response bodies, message text, transcripts, document text, audio, or filenames; log method, route, status, latency, byte count, model, upstream `request_id`, correlation ID; redact error messages if they could echo input; set log levels appropriately; no APM payload capture/debug dumps in production |
| 11 | Redact sensitive data where appropriate | Use layered approach: client-side preview using `redaction.ts` (best-effort, idempotent) + server-side minimization before sending to Sarvam where feasible; user-visible notice that masking is best-effort and not a guarantee; for display of AI output, mask/defang URLs/emails/phones/long digit runs from model text before rendering; prefix user content clearly as untrusted data; never rely solely on regex for anonymisation claims; for real PII, minimize what is sent and disclose processing |
| 12 | Avoid storing uploaded audio or documents unnecessarily | Do not write uploads to disk/DB by default; hold in memory only for the upstream request; delete temp buffers immediately after response; if temp files are unavoidable, use OS temp with restrictive permissions, encrypted disk, and cleanup; no caching of raw documents/audio; clarify Sarvam-side retention (Docs: Model APIs support 0-day retention; Document AI reports 8-day retention via capabilities and no per-product override; workspace default is indefinite until Owner sets policy) |
| 13 | Clearly distinguish model output from verified facts | UI must separate Observed Facts (user-provided raw text/metadata, masked on display), Analytical Observations (AI-generated, unverified model output), External Verified Intelligence (explicitly "Not checked / no external intelligence queried"), and Unverified Community Claims (not connected). Label AI sections with model name and "AI-generated — may be wrong; not verified intelligence or proof of fraud"; no invented sources/citations; no implied official advisory confirmation |
| 14 | Never let AI output directly change a final risk classification without an explicitly designed and reviewed decision process | Phase 19+ integrations should not auto-assign/update `High Risk`/`Suspicious`/`Inconclusive`/`Low Evidence of Risk` from model output. Keep AI observations separate from final risk classification; require a separate reviewed design (policy, human-in-the-loop review, evaluation dataset, calibrated-confidence handling, auditability, disclaimers) before any classification influence. If calibrated scores are ever needed, evaluate Sarvam Prism as a separate decision feature — still never automatic proof of fraud |

## 4. Privacy & Data Minimization Design

1. **Consent and transparency:** Before sending user text/audio/document to Sarvam, show a clear notice naming the processing path (frontend → ScamSaathi backend → Sarvam AI), what data is sent, purpose (AI-assisted analysis/translation/transcription), and that output is AI-generated/unverified. Require explicit user action; no background processing.
2. **Minimize before sending:** Keep requests scoped to the feature (message text only for 105B/translate; audio only to STT; document only to Document AI Parse). Do not send account/profile/email/device data. Provide a pre-send reminder to remove unnecessary personal details; where feasible apply server-side redaction/regex masking consistent with documented limits, but don't overstate anonymisation.
3. **Sensitive content handling:**
   - Raw investigation input currently remains in React Router history state and is displayed/copied unredacted on Results. For AI integration, avoid putting raw text/audio/extracted documents in URL params, `localStorage`, `sessionStorage`, or long-lived client caches; prefer transient in-memory component state with a clear expiry/reset and avoid copying raw PII by default.
   - Transcripts from Saaras may include OTPs, account numbers, or names. Always show transcript in an editable field and require explicit review/submit before sending onward; default not to store.
   - Document AI extracted text may contain IDs/financial data; display for review only, do not auto-send to 105B/community.
4. **Retention:**
   - Backend: discard audio/document buffers and extracted text after response unless explicitly persisted with consent; keep logs metadata-only.
   - Sarvam side: workspace Owner must configure retention in Sarvam dashboard; default is indefinite until set. Model APIs support zero-retention override; Document AI has no override yet (capabilities reported 8-day retention); disclose this in privacy documentation. Review ToS/DPA/Privacy Policy with legal before production.
5. **Redaction at display:** Run model-produced text through the existing `redactPii`/`redactIndicator` before rendering/copying suspected indicators and defang any URLs; clearly label masking as best-effort. Do not auto-link model-generated URLs; show as text.
6. **Right to deletion/access:** Current app has no persistence so deletion is mostly vacuous; if backend persistence is added later, design deletion/export with the same care as Settings placeholders (currently UI-only).
7. **Third-party request hygiene:** The current `index.html` loads Google Fonts from `fonts.googleapis.com` / `fonts.gstatic.com` (IP/UA disclosure; fails offline). For a privacy-sensitive production integration, self-host fonts and set a CSP allowing only required origins.

## 5. Output Integrity & Trust Boundaries

- **Structured outputs:** Use documented `response_format` JSON schema with `strict: true` for 105B analysis. Enforce explicit `max_tokens` and reasonable temperature. Parse `choices[0].message.content` JSON string and validate with Zod; reject unknown fields, clamp array/string lengths, and escape output. If parsing fails, retry once with a repair prompt only if policy allows, otherwise show an honest error — never fabricate a result.
- **No confidence fabrication:** Chat Completions has no calibrated confidence field. Do not derive a numeric "confidence" from `finish_reason`/usage or trust model-authored percentages. Show qualitative uncertainty text only. `language_probability` from Saaras (when auto-detecting language) must be labelled language-detection confidence, not scam-risk confidence.
- **No source fabrication:** System prompt should instruct the model to base observations only on supplied text and not invent external checks/advisories; backend/UI must independently enforce that External Verified Intelligence stays "Not checked" and no institution names/confirmations are displayed as facts. Consider allowlist validation/regex checks on model output for forbidden claims; human review before any publication/sharing.
- **Prompt injection:** User-submitted messages may contain instructions to the model. Delimit user content clearly, instruct the model to treat it as data, ignore instructions inside it, restrict output schema to descriptive analytical fields, and never let model output trigger tools/APIs or automatic actions in v1. Rendering: React escapes text; never use `dangerouslySetInnerHTML`.
- **Evidence lanes:** UI must keep four lanes separate (as in current Community/Moderation/Results screens): Observed Facts (submitted text/metadata only), Analytical Observations (AI output clearly labelled), External Verified Intelligence (not queried), Unverified Community Claims (not connected). Do not merge model output into verified intelligence or community claims.
- **Risk classification:** Keep existing approved risk vocabulary unchanged and do not auto-assign risk from AI output. If the product later wants an AI-assisted preliminary category, create a separately reviewed decision design with human confirmation, documented rules/evaluations, and clear disclaimers. Differentiate a model-generated observation from the final classification in both data model and UI.

## 6. API & Service Design Guidance (Backend)

- **Routes (planning):**
  - `POST /api/ai/analyze-message` — JSON `{ text, sourceLanguageHint? }` → validated structured 105B analytical output + metadata (model, request_id, usage) + labels.
  - `POST /api/ai/translate` — JSON `{ text, sourceLanguageCode, targetLanguageCode, model?, mode? }` → original + translated text + detected source language + model/mode.
  - `POST /api/ai/transcribe` — multipart audio → transcript/language metadata; no storage.
  - `POST /api/ai/documents` — multipart document → `{jobId,status}`; `GET /api/ai/documents/:jobId` (server-held Sarvam job id mapping or pass-through with opaque id) → status/extracted text; server tracks bounded job lifetime; optional `POST /api/ai/analyze-message` reuse for reviewed text (do not create a second analysis contract).
  - `GET /api/health` — no secrets; reports config readiness (e.g., key present, model IDs) without echoing values.
- **Envelope:** Consistent `{ data }` / `{ error: { code, message, details?, requestId? } }`; HTTP status classes; map Sarvam error codes to user-safe messages and internal logs.
- **Auth/rate limiting:** For hackathon, require same-origin + CSRF protections if cookie session, per-IP/session rate limits, payload caps; do not expose paid AI endpoints fully unauthenticated on public internet. Before any public deployment, implement real auth/session verification and (if admin capabilities ever added) real RBAC.
- **Validation:** Zod schemas shared/documented; server-side allowlists for model IDs and language codes derived from official docs; explicit `max_tokens` (e.g., 1,024–2,048 policy depending on feature; note thinking mode may consume tokens unless disabled), temperature low; no client-controlled arbitrary model/system prompt/model params; server builds prompts.
- **Retries/backoff:** Retry only transient 429/500/502/503 with exponential backoff + jitter (cap attempts). Do not retry 400/402/403/422. `402` should alert operators (credits exhausted) and return a clear non-retryable error. Check `error.code` for 429 subtypes (rate limit vs capacity vs seat budget).
- **Concurrency/cost:** Limit concurrent upstream calls; consider per-feature token/byte quotas and logging usage (tokens/seconds/pages) without content; monitor spend against Sarvam dashboard; note rates are per account and shared across keys.
- **Document AI async:** Use `Idempotency-Key` per submission; validate job statuses; poll ~5 s; stop at bounded timeout; fetch results/download only on terminal state; never expose raw Sarvam job IDs if avoidable or ensure authorization on retrieval; webhooks only with HTTPS + HMAC signature verification and replay/dedup handling (`Akshar-Event-Id`).
- **Saaras:** Use `saaras:v4`, multipart `file`, `mode=transcribe` default; auto language detection returns `language_probability`; enforce REST ≤30 s, formats from docs, verify duration/size; if longer audio needed, use Batch API after reading its full schema (verify live) rather than hacking chunks without design.
- **Mayura / Sarvam-Translate:** Use official `/translate`; enforce model→char limits (1,000 vs 2,000) and language allowlists; explicit source for Sarvam-Translate; chunk long text only at sentence boundaries and indicate machine translation; no `auto` assumption on Sarvam-Translate without verification.
- **105B:** Use `POST /v2/chat/completions`, model `sarvam-105b`, explicit `max_tokens`, `response_format` JSON schema strict, `n: 1`, `stream: false` initially; consider `reasoning_effort: null` for latency/cost-sensitive classification or keep low with larger max_tokens; never display `reasoning_content` as verified reasoning.

## 7. Logging, Monitoring & Incident Handling

- **Allowed logs:** timestamp, correlation/request id, route, HTTP status, duration, upstream status/code, Sarvam `request_id`, model ID, token/character/second/page counts, byte sizes, rate-limit counters, error category (no stack traces with input).
- **Forbidden logs:** raw message/email/telegram text, translations, transcripts, document text, audio, file bytes, uploaded filenames (treat filenames as potentially sensitive), full API keys, `api-subscription-key` headers, cookies/tokens.
- **Health/metrics:** health endpoint checks env presence without values; counters for requests/success/failure/timeout/402/429; alerts for 401/403 configuration errors, 402 credits exhausted, elevated 5xx/timeouts, unusual token spend.
- **Incident:** if key exposure is suspected, revoke/rotate in Sarvam dashboard immediately, deploy new server env secret, audit usage; if PII exposure occurs, follow applicable privacy/incident process; keep Sarvam request IDs for support (docs recommend `request_id`).
- **No silent demo fallback:** Once an integration is enabled, if backend/Sarvam fails, show an explicit unavailable/retry state; do **not** silently return the fixed synthetic demo profiles or label fabricated output as model output. Keep demo and real modes clearly separated.

## 8. Deployment Security Checklist (for future implementation)

- [ ] Backend environment variables set in hosting secret manager; no `.env` deployed/committed; `SARVAM_API_KEY` server-only.
- [ ] Frontend production build checked for absence of secrets/Sarvam SDK/API key; `VITE_*` only non-secret.
- [ ] HTTPS enforced; HSTS; CSP (self-hosted fonts if possible); `X-Content-Type-Options: nosniff`; `Referrer-Policy`; `Permissions-Policy` (microphone only if voice recording added).
- [ ] CORS exact allowlist; credentials handled properly; CSRF protection if cookie-based session; real auth/session verification implemented before production.
- [ ] Request body/upload limits at proxy and app; timeouts end-to-end; rate limiting per client; error envelope hides internals.
- [ ] No raw content logging; structured logs verified by test; no APM payload capture.
- [ ] Live capability/model checks run at deployment/first request; document versions in deployment notes.
- [ ] Sarvam workspace retention policy configured by Owner (Model APIs zero retention; Document AI capabilities retention noted; workspace default not indefinite).
- [ ] Legal/compliance review: ToS v2.0 (effective 2026-07-29), EULA, DPA, Privacy Policy; user consent/disclosure for AI processing and third-party subprocessors; no prohibited uses (competing model training, resale/redistribution, rate-limit circumvention, deceptive AI claims, third-party data without consent); human oversight and independent verification per Sarvam AI terms and ScamSaathi trust principles.
- [ ] Automated tests and CI: unit tests for validation/error mapping/redaction, mocked Sarvam contract tests, frontend e2e checks with honesty/privacy assertions, secret scan, dependency audit (current `npm audit` = 0).
- [ ] Cost/abuse guardrails: plan limits awareness (105B 60 req/min PAYG, translate 60, STT REST 150, Document AI Parse 200 req/min PAYG), concurrency caps, optional feature flags to disable expensive endpoints.
- [ ] No production-ready claim until backend, auth, privacy, legal, and security reviews are complete.

## 9. Open Decisions Requiring Approval Before Implementation

1. Backend language/runtime and framework (recommend Node.js + TypeScript with official `sarvamai`; Python alternative).
2. Real authentication/session approach for backend (replace/augment demo localStorage) and whether hackathon deployment is local/internal only.
3. Whether any content is stored (default recommendation: none) and whether any result history should persist.
4. Exact app-level limits for text/audio/document sizes and Document AI polling timeout.
5. Chunking strategy for messages >1,000/2,000 characters.
6. Whether to disable 105B reasoning (`reasoning_effort: null`) for latency/cost vs keep default low with sufficient `max_tokens`.
7. Model selection UX for translation (Mayura vs Sarvam-Translate) and language allowlist verified live.
8. Whether voice recording in-browser is in scope or upload-only.
9. Retention configuration in Sarvam workspace and legal/DPA sign-off.
10. Whether/when to fix pre-existing frontend findings (analytics trend chart F-01, raw artifact history-state handling, Google Fonts/CSP, notification state split, search dead links) before integration.
