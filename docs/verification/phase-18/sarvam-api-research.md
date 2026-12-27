# Sarvam AI — Official Documentation Research (Phase 18)

> Researched on **2026-12-26** directly from Sarvam's official documentation and website via HTTPS. No live API calls were made and no API key is present in this repository.
> This file records **official documentation findings only**. Technical recommendations are kept separate in `integration-roadmap.md` and `security-architecture.md`.
> Documentation changes frequently; the official docs themselves warn to look up model IDs/parameters at implementation time and treat the API response as authoritative if docs disagree.

## 1. Sources Consulted (Official)

| Source | URL | Used for |
|---|---|---|
| Sarvam developer docs home | https://docs.sarvam.ai/ | Product/model overview, SDK snippets, links |
| API reference landing | https://docs.sarvam.ai/api-reference | Capability/endpoint index |
| Build with AI agents | https://docs.sarvam.ai/api/developer-tools/build-with-ai.md | Auth header rules, model guidance, status-code differences |
| Models overview & model IDs | https://docs.sarvam.ai/api/getting-started/models.md | Current model IDs, language sets, legacy/removed models |
| Sarvam 105B model page | https://docs.sarvam.ai/api/token-factory/models/sarvam-105b.md | Model IDs, limits, pricing, endpoints, structured output notes |
| Chat completions guide | https://docs.sarvam.ai/api/token-factory/chat-completions.md | V1/V2 request/response, structured outputs, limits, errors |
| Mayura model page | https://docs.sarvam.ai/api/api-guides-tutorials/models/mayura.md | Model ID, languages, modes, limits |
| Sarvam Translate model page | https://docs.sarvam.ai/api/api-guides-tutorials/models/sarvam-translate.md | Model ID, languages, limits, modes |
| Translate text API reference | https://docs.sarvam.ai/api-reference/text/translate-text.md | `/translate` request/response/enums/errors |
| Saaras model page | https://docs.sarvam.ai/api/api-guides-tutorials/models/saaras.md | `saaras:v4`, modes, formats, limits |
| Transcribe audio API reference | https://docs.sarvam.ai/api-reference/speech-to-text/transcribe.md | `/speech-to-text` multipart schema, response, errors |
| Document AI overview | https://docs.sarvam.ai/doc-ai/getting-started/overview.md | Capabilities, endpoints, formats/limits summary |
| Document AI languages, formats & limits | https://docs.sarvam.ai/doc-ai/api/document-intelligence/languages-formats-limits.md | Formats, pages, file size, rate limits, retention |
| Document AI core concepts | https://docs.sarvam.ai/doc-ai/getting-started/concepts.md | Job lifecycle, endpoints, uploads |
| Parse a document API reference | https://docs.sarvam.ai/api-reference/doc-ai/job/parse.md | Parse request fields, response, errors |
| Authentication | https://docs.sarvam.ai/api-reference/authentication.md | Header name, Bearer caveats, status codes |
| Rate limits | https://docs.sarvam.ai/api/getting-started/rate-limits.md | Per-API plan limits |
| Errors & troubleshooting | https://docs.sarvam.ai/api/getting-started/errors-troubleshooting.md | Error codes, retries, auth status differences |
| SDKs & libraries | https://docs.sarvam.ai/api/getting-started/sdks.md | Official SDK packages, Document AI SDK call shapes |
| Pricing & credits | https://docs.sarvam.ai/api/getting-started/pricing.md | Plans, credits, per-unit prices |
| Data retention | https://docs.sarvam.ai/api/platform/data-retention.md | Workspace retention, zero-retention support |
| Sarvam Prism model page | https://docs.sarvam.ai/api/token-factory/models/sarvam-prism.md | Optional calibrated decision model (separate from 105B chat) |
| Terms of Service | https://www.sarvam.ai/terms-of-service | Usage restrictions, AI disclaimers, content/retention terms |
| Trust Center | https://www.sarvam.ai/trust-center | Vendor security/compliance statements |

## 2. Current Product & Model Names (Verified)

The docs current as of 2026-12-26 describe these products/models relevant to the hackathon:

| Product / capability | Verified official name | Verified model ID(s) | Status |
|---|---|---|---|
| Scam message analysis (LLM) | Sarvam 105B / Sarvam-105B (flagship chat LLM, current weights Sarvam-105B-1711) | `sarvam-105b` (128K context; reasoning on by default, `low`), `sarvam-105b-conversations` (32K context; reasoning always off) | Current |
| Translation (11 languages, colloquial/code-mixed) | Mayura | `mayura:v1` | Current, default translation model |
| Translation (23 languages, formal) | Sarvam-Translate | `sarvam-translate:v1` | Current |
| Speech-to-text | Saaras v4 | `saaras:v4` | Current, default/recommended for REST, Batch, Realtime, WebSocket |
| Document intelligence | Sarvam Vision / Document AI | `sarvam-vision-v1` (only accepted value; `sarvam-vision` returns `400 MODEL_INVALID`) | Current, default for Parse/Extract |
| Optional calibrated decision model (not in original 4 products) | Sarvam Prism | `sarvam-prism` (`POST /v2/systemone`) | Current; returns calibrated probabilities for typed yes/no, choice, score questions |

Deprecated/removed or legacy names (do not use for new code):
- `sarvam-m` (Sarvam-M 24B) and `sarvam-30b` (Sarvam-30B) are **removed** from the API.
- `saaras:v3` is legacy; `saarika:v2.5` / `saaras:v2.5` (`/speech-to-text-translate`) are deprecated. Docs direct new code to `saaras:v4` on `/speech-to-text` with `mode`.
- Naming note: Mayura and Sarvam Translate are two separate translation models on the same `POST /translate` endpoint.

The official docs also note a zero-key endpoint `GET https://api.sarvam.ai/v2/models` that lists Token Factory models (ID, status, context length, endpoints, reasoning defaults, prices), and `GET /doc-ai/v1/capabilities` for account-specific Document AI formats/limits/options.

## 3. Authentication (Official)

- Base REST host: `https://api.sarvam.ai`.
- Header on every endpoint: `api-subscription-key: <SARVAM_API_KEY>`.
- `Authorization: Bearer <key>` is accepted **only** by the speech-to-text, text-to-speech, translation, and chat APIs. It is **not** accepted by Document AI (`/doc-ai/v1`), Dubbing, Document Translation, or the Voice Cloning voice library.
- Bad/missing key status differs by service:
  - Speech-to-text, TTS, translation, transliteration, language ID, chat: **403** with `{"error":{"code":"invalid_api_key_error","message":...,"request_id":...}}`.
  - Document AI (`/doc-ai/v1`): **401** with `{"title":"Unauthorized","status":401,"code":"UNAUTHORIZED","message":"unauthenticated","request_id":...}`.
- Keys are created manually in the Sarvam dashboard; the full key value is shown only once (lost keys must be deleted and regenerated). Docs advise storing the key in environment variables and never in public repos or client-side code.
- `402 Payment Required` / `insufficient_quota_error` means the organisation credit balance is empty (not a rate limit; do not retry). `429` indicates account rate limit/model capacity/seat budget depending on `error.code`; `500/502/503` are transient and retryable with exponential backoff. Document AI has its own error body shape.

## 4. Product 1 — Sarvam 105B (Chat Completions)

### Verified capabilities and endpoints
- **Model IDs:** `sarvam-105b` (128K context, reasoning on by default with `reasoning_effort` default `low`; can be disabled with `reasoning_effort: null`/`None`), `sarvam-105b-conversations` (32K context, conversational, reasoning always off, 32K).
- **Endpoints:** recommended `POST /v2/chat/completions`; legacy `POST /v1/chat/completions` (still supported for these two models); also `POST /v2/responses`. OpenAI-compatible chat completions format (model, messages, temperature, top_p, max_tokens, stream, tools, response_format, etc.).
- **Languages:** 11 languages (10 Indian + English): Hindi `hi-IN`, Bengali `bn-IN`, Tamil `ta-IN`, Telugu `te-IN`, Gujarati `gu-IN`, Kannada `kn-IN`, Malayalam `ml-IN`, Marathi `mr-IN`, Punjabi `pa-IN`, Odia `od-IN`, English `en-IN`; native script, romanized and code-mixed input supported.
- **Structured output:** Chat Completions documents `response_format` with `{"type":"json_schema","json_schema":{"name":...,"strict":true,"schema":{...}}}` (structured outputs) and `{"type":"json_object"}` (valid JSON, no enforced schema). Output arrives as a JSON **string** in `choices[0].message.content` and must be parsed and validated by the caller. Docs state both `/v1` and `/v2` expose `response_format` as a typed parameter, and recommend validating parsed JSON against a schema (e.g., Zod). JSON mode/JSON schema do not guarantee semantic correctness.
- **Response fields:** `id`, `object`, `created`, `model`, `choices[].message.role/content/reasoning_content/tool_calls`, `choices[].finish_reason` (`stop`, `length`, `tool_calls`, `content_filter`, `function_call` legacy), `usage.prompt_tokens/completion_tokens/total_tokens`.
- **No calibrated confidence field** is documented for the Chat Completions response — only token usage, finish reason, and generated text (and optionally `reasoning_content`). Any probability/confidence number would have to come from a separate model (see Sarvam Prism below) or would be model-authored text, not a calibrated API metric.
- **Limits documented:** context 128K (`sarvam-105b`) / 32K (`sarvam-105b-conversations`); `max_tokens` Starter 4096 / Pro 16384 / Business 128000; default `max_tokens` 2048 on `/v1`, while on `/v2` omitting it allows generation until context limit (docs advise setting it explicitly); `temperature` 0–2; `top_p` 0–1; `n` must be 1 (higher returns 400); `frequency_penalty`/`presence_penalty` -2 to 2; `stop` up to 4 sequences; reasoning tokens count toward completion tokens/billing and can consume a small `max_tokens` leaving `content` empty and `finish_reason: "length"`.
- **Rate limits (documented):** Sarvam 105B: Pay as you go 60 req/min, Pro 200, Growth 1,000, Business 2,000. Limits are per account, not per key; no `X-RateLimit-*` response headers documented.
- **Pricing (documented):** `sarvam-105b` and `sarvam-105b-conversations`: ₹10 input / ₹0.25 cached input / ₹25 output per 1M tokens (introductory pricing through the end of 2026; exclude GST). ₹100 free credits on verified signup (per pricing page).
- **ToS/AI terms:** output must be independently verified/reviewed by the user; AI output is not professional advice; human oversight required; use of output to train competing models is prohibited.

### Note: Sarvam Prism (separate, optional)
- Official docs describe **Sarvam Prism** (`sarvam-prism`, built on Sarvam 105B) at `POST /v2/systemone`: synchronous JSON returning **calibrated probabilities** for typed `noul` (yes/no), `choice`, and `score` questions over a `state` (text/JSON). It generates no text. Pricing ₹4 per 1M input tokens, ₹0 output. Input limit 32,768 tokens per question; 2–255 choice options; 2–10 score levels; 60 s per request. Supports English, 10 Indian languages, Hinglish.
- Prism is **not** one of the four selected products and is **not** a drop-in replacement for free-form Sarvam 105B analysis; it is mentioned because it is the only officially documented Sarvam model with calibrated uncertainty. If calibrated confidence is ever required, Prism would be a separate, explicitly designed decision integration.

## 5. Product 2 — Mayura / Sarvam Translate (Text Translation)

### Endpoint & schema (verified)
- `POST https://api.sarvam.ai/translate`, `Content-Type: application/json`, auth header `api-subscription-key`.
- **Request fields:**
  - `input` (string, required): max **1,000 characters for `mayura:v1`**, max **2,000 characters for `sarvam-translate:v1`**.
  - `source_language_code` (enum, required): Mayura accepts `auto` or its 11 languages; Sarvam-Translate accepts the 23-language set (no `auto` documented for Sarvam-Translate).
  - `target_language_code` (enum, required): allowed list in API reference includes all 23 language codes; model-specific support notes state Mayura supports 11 languages and Sarvam-Translate supports all 23.
  - `model` (enum, optional): `mayura:v1` (default per model table) or `sarvam-translate:v1`.
  - `mode` (enum, optional): `formal` (default), `modern-colloquial`, `classic-colloquial`, `code-mixed`. Mayura supports all four; Sarvam-Translate supports **formal only**.
  - `speaker_gender` (enum, optional): `Male` | `Female` (for code-mixed translations per Mayura docs).
  - `output_script` (enum, optional, nullable): `roman`, `fully-native`, `spoken-form-in-native`; **Mayura only** (not supported by Sarvam-Translate).
  - `numerals_format` (enum, optional): `international` (default) | `native`.
- **Response (200):** `request_id` (string|null), `translated_text` (string), `source_language_code` (string). No confidence field documented.
- **Errors documented:** 400, 402, 403, 422, 429, 500 with `error` object (`request_id`, `message`, `code`).
- **Rate limits:** text translation `POST /translate` Pay as you go 60 req/min, Pro 200, Growth 1,000, Business 2,000; transliteration/language identification share these limits.
- **Pricing:** ₹2.00 per 1,000 characters (Pay as you go), tiered by plan; rounded to nearest character.
- **No streaming** is documented for this endpoint.

### Language coverage (verified lists)
- **Mayura (`mayura:v1`) — 11 languages (bidirectional with English):** Hindi `hi-IN`, Bengali `bn-IN`, Tamil `ta-IN`, Telugu `te-IN`, Gujarati `gu-IN`, Kannada `kn-IN`, Malayalam `ml-IN`, Marathi `mr-IN`, Punjabi `pa-IN`, Odia `od-IN`, English `en-IN`. `source_language_code: "auto"` enables automatic detection.
- **Sarvam-Translate (`sarvam-translate:v1`) — 23 languages (22 Indian + English, bidirectional):** the 11 above plus Assamese `as-IN`, Bodo `brx-IN`, Dogri `doi-IN`, Kashmiri `ks-IN`, Konkani `kok-IN`, Maithili `mai-IN`, Manipuri `mni-IN`, Nepali `ne-IN`, Sanskrit `sa-IN`, Santali `sat-IN`, Sindhi `sd-IN`, Urdu `ur-IN`. Formal mode only; no `output_script`.
- **Documentation discrepancy to verify before implementation:** the Translate API reference overview says `mayura:v1` supports “12 languages” in one note, while the Mayura model page, Models overview, and model-support notes say 11 languages (10 Indian + English). The model page's explicit 11-language list should be treated as authoritative pending a live test; do not assume Mayura accepts the other 12 codes without verification.

## 6. Product 3 — Saaras / Speech-to-Text

### Endpoint, request, response (verified)
- `POST https://api.sarvam.ai/speech-to-text`, `Content-Type: multipart/form-data`, auth header `api-subscription-key`.
- **Model:** `saaras:v4` (default, recommended, latest). `saaras:v3` is legacy. `saaras:v2.5`/`/speech-to-text-translate` is deprecated; use `saaras:v4` `mode="translate"` instead.
- **Modes (`mode`):** `transcribe` (default; original language, number normalization), `translate` (any supported Indic language or English input → English text), `verbatim` (word-for-word, filler words, spoken numbers as words), `translit` (romanized Latin script), `codemix` (English words in Latin script, Indic words native, spoken numbers as digits).
- **Other multipart fields:** `language_code` (optional; `unknown` or omitted triggers auto-detect; otherwise BCP-47 code among the 23 languages), `timestamp_granularity` (`word` only with `saaras:v4` in transcribe/codemix/verbatim/translit, or `segment`), `with_timestamps` (legacy segment-level parallel arrays; docs say use `timestamp_granularity` instead), `keyterms` (JSON-encoded array string of up to 50 terms, each ≤64 characters; supported only on `saaras:v4`; not `keyterm`/`hotwords`), `input_audio_codec` for PCM (`pcm_s16le`, 16 kHz mono 16-bit for REST).
- **Response (200):** `request_id`, `transcript`, `language_code`, optional `language_probability` (0.0–1.0) **only when language_code is omitted/`unknown`** (this is language detection confidence, not scam/risk confidence), optional `words` (`{text,start,end}`) or `segments` (`{text,start,end}`), legacy `timestamps`. No risk/scam confidence is provided.
- **Duration / format limits (documented):**
  - REST: maximum **30 seconds** of audio per request. Longer audio: use the **Batch API** (up to 2 hours per file; diarization only via Batch, separate pricing).
  - Supported formats: WAV, MP3, AAC, M4A, AIFF, OGG, OPUS, FLAC, MP4, AMR, WMA, WebM (auto-detected); raw PCM via `input_audio_codec="pcm_s16le"` (16 kHz, mono, 16-bit). Recommended 16 kHz; multi-channel merged.
  - **No explicit maximum file-size (MB) for the REST upload was found in the docs reviewed** — only the 30-second duration cap and format list. Do not claim an official MB limit; enforce a sensible server-side byte limit and verify audio duration.
- **Languages:** 23 (22 Indian + English) — same list as Sarvam-Translate/Sarvam Vision. `saaras:v4` adds Global English alongside Indian English.
- **Rate limits:** REST 150 req/min Pay as you go (Pro 200, Growth 1,000, Business 4,000); Batch 20 req/min Pay as you go; Realtime/WebSocket 150 req/min Pay as you go. Batch polling: docs warn not to poll tighter than plan limits (e.g., ~3 s PAYG Batch; SDK default 5 s).
- **Pricing:** Speech to Text (REST/realtime/batch) ₹0.49 per minute Pay as you go, billed per second; batch diarization ₹0.59/min PAYG.
- **Errors:** 400, 402, 403, 429, 500, 503 (speech APIs use 403 for bad key).
- **Other documented capabilities:** keyterm prompting (up to 50 terms), telephony 8 kHz optimization, multi-speaker diarization (Batch only), global English v4. REST does not support diarization.

## 7. Product 4 — Document AI (Sarvam Vision)

### Product naming & capabilities (verified)
- Product name: **Document AI**; model: **Sarvam Vision**, model ID **`sarvam-vision-v1`** (only accepted value; `sarvam-vision` returns `400 MODEL_INVALID`; Split and Classify take no `model` value).
- Methods: **Parse** (whole document → HTML/Markdown/JSON with layout/reading order/tables), **Extract** (schema-defined fields with confidence/source), **Split** (find documents in a bundle), **Classify** (document type with confidence/reason). **Translate** is a separate Document Translation API under `/translate/document/jobs` (not extraction) and is not part of Document AI Parse/Extract.
- Endpoints are **asynchronous jobs**:
  - Submit: `POST /doc-ai/v1/job/parse`, `/extract`, `/split`, `/classify`.
  - Optional pre-upload: `POST /doc-ai/v1/job/upload`.
  - Poll: `GET /doc-ai/v1/job/{job_id}/status`.
  - Fetch: `GET /doc-ai/v1/job/{job_id}/results` (JSON blocks with text/layout/bounding boxes) and `GET /doc-ai/v1/job/{job_id}/download-url` (ZIP with HTML/MD/JSON output).
  - Account capabilities: `GET /doc-ai/v1/capabilities` (formats, limits, options, retention).
- Job states: Parse/Extract: `pending` → `running` → terminal `completed`, `partially_completed`, `failed`, `rejected`; Split/Classify: `accepted` → `running` → `completed`/`partially_completed`/`failed`/`cancelled`. Calling results/download before terminal state returns `409`.

### Parse request fields (verified)
- `POST /doc-ai/v1/job/parse`, multipart/form-data, auth header `api-subscription-key`. Send **exactly one of** `file` (repeatable), `upload_ids`, or `source_url`.
- Optional fields: `language` (BCP-47 e.g. `en-IN`, `hi-IN`; defaults to `indic`; always pass document language for best accuracy), `output_format` (`html` default, `md`, or `json` — `markdown` returns 400), `content_type` (`printed`, `handwritten`, `mixed`), `model` (optional; default `sarvam-vision-v1`), `config_id`, `digital_text` (use PDF text layer with OCR fallback), `text_layout` (requires `digital_text=true`), `anchoring`, `auto_orient`, `webhook_url` (HTTPS public, up to 2048 bytes), `webhook_secret` (32–512 bytes, HMAC-SHA256 `Akshar-Signature: v1=<hex>`). Optional `Idempotency-Key` header prevents duplicate jobs; reuse with a changed request returns `409 IDEMPOTENCY_KEY_REUSED`.
- Response 201: `job_id`, `status` (`pending`), `run_id`.
- Errors: 400/401/402/403/404/409/413/422/429/503 with a different error schema (`title`, `status`, `code`, `detail`, `message`, `request_id`, `retryable`, etc.); bad key is **401** (not 403).

### Formats, languages, limits (verified)
- **Languages:** 22 Constitutionally recognized Indian languages + English (same 23-code set as above).
- **Supported input formats (API):**
  - Parse and Extract: PDF, PNG, JPEG, TIFF, Word `.docx`, and ZIP (flat archive of JPG/PNG pages only, no nested folders) — ZIP is Parse/Extract only.
  - Split and Classify: PDF, PNG, JPEG, TIFF, `.docx`. GIF is rejected.
  - The app supports PDF/JPEG/PNG/TIFF/ZIP for Parse/Extract/Classify/Split (differences per capability and run limits); other Office formats (e.g., spreadsheets/presentations) appear only if enabled for the account in `GET /doc-ai/v1/capabilities` — **do not assume** them. Document **Translation** supports PDF, Word, Excel, PowerPoint, OpenDocument, HTML, Markdown, plain text up to 500 pages / 300 MB (separate product).
- **Limits per request (API):**
  - Pages: Parse **20**, Classify **20**, Extract **500**, Split **500**.
  - File size: Parse/Extract **100 MiB (104,857,600 bytes)** per file; Split/Classify **512 MiB**. A direct multipart `file` request is capped at about 100 MiB total; larger Split/Classify files require `POST /doc-ai/v1/job/upload` then `upload_ids`. Over-limit returns `413 FILE_TOO_LARGE` (Parse/Extract) or `413`/`422 INPUT_TOO_LARGE`.
  - App vs API limits differ: e.g., app Parse up to 10 files or 20 pages total; API Parse 20 pages per request.
- **Rate limits (Pay as you go):** Parse 200 req/min (Pro 300, Growth/Business 400); Extract 30 req/min; Split 60 req/min; Classify 100 req/min; org-wide status/results/download 6,000 req/min; 300 uploaded files waiting at a time; over-limit returns 429 with `Retry-After`. Poll every few seconds, not in a tight loop (SDK examples use ~5 s).
- **Data retention:** `GET /doc-ai/v1/capabilities` reports a retention window of **8 days** (`retention_seconds: 691200`) for Document AI. The platform Data Retention page says a workspace default applies until overridden, Model APIs support zero retention (0 days), but **Document AI does not yet have a product override**. Workspace data is retained indefinitely until an Owner configures a retention period.
- **Pricing:** Parse ₹0.50 per page (Pay as you go; Business ₹0.375); Extract basic ₹1.00/page, advanced ₹2.50/page; Split ₹0.75/page; Classify ₹0.50/page.
- **Parse output:** `results` returns text blocks (text, layout tag, reading order, bounding boxes) as JSON regardless of `output_format`; download URL returns a ZIP with the HTML/Markdown/JSON file. Do not claim support for unsupported operations/formats beyond what `capabilities` and docs confirm.

## 8. Cross-Cutting Official Findings

### Official SDKs and tools
- Official first-class SDKs: **Python `sarvamai`** (PyPI) and **JavaScript/TypeScript `sarvamai`** (npm). Other language snippets in API Reference are auto-generated examples, not first-class SDKs.
- SDK usage: `SarvamAI(api_subscription_key=...)` (Python) / `new SarvamAIClient({ apiSubscriptionKey })` (JS); reads `SARVAM_API_KEY` by default in examples. Methods verified in docs: `chat.completions` / `chat.completionsV2`, `text.translate`, `speechToText.transcribe`, `docAi.parse/getStatus/getDownloadUrl/...`, `speech_to_text.transcribe`.
- Document AI JS SDK call-shape gotchas documented: `file` is a list; `getStatus(job_id)` is positional; `schema` is a JSON string; JS request/response fields use wire names (`output_format`, `job_id`, `pages_processed`).
- SDKs support timeouts/retries and typed errors; docs note `sarvamai` versions referenced in pages (e.g., Prism quickstart mentions Python ≥0.1.43 / JS ≥1.1.15) and instruct checking the latest version at implementation time. Latest npm/PyPI versions were **not** queried in this audit.
- Official agent tooling: `npx skills add sarvamai/skills`; docs MCP server `https://docs.sarvam.ai/_mcp/server`; OpenAPI/AsyncAPI files at `https://docs.sarvam.ai/openapi.json` / `asyncapi.json` (linked from docs).
- API key env var convention in docs: `SARVAM_API_KEY`.

### Rate limits, retries, errors (general)
- Limits are per account (not per key), continuously replenished token bucket; current account limits are on Dashboard → Rate Limits; responses do not include `X-RateLimit-*` headers.
- Retry only `429`, `500`, `502`, `503` with exponential backoff (honor `Retry-After` where present); **do not retry** `400`, `402`, `403`, `422`. `402` requires adding credits; `429` can mean rate limit, model capacity, or seat budget (`error.code` differs).
- Error body/status conventions differ by service (chat/speech/translate use nested `error {message, code, request_id}` with 403 for bad key; Document AI uses 401 and a different problem-details-like body). Branch on HTTP status/code before parsing shape.

### Data retention & privacy controls (official docs)
- Workspace default retention is configured by the workspace **Owner** in Settings → Workspace → Data policy; **until configured, workspace data is retained indefinitely**. Changing retention is not retroactive.
- Model APIs support **No retention (0 days)** overrides; Voice Agents do not support zero retention; **Document AI has no per-product override yet** (capabilities currently reports 8-day retention for Document AI).
- Vendor Trust Center states (vendor claims, not independently verified by this audit): ISO 27001:2022 certified, SOC 2 Type II attested, ISO 42001 in progress, DPDP in progress, India-only residency for Indian deployments, AES-256 at rest, TLS 1.2+ in transit, configurable retention, customer-managed keys/BYOK for Enterprise, PII masking/pseudonymisation, no cross-tenant training, 2-hour incident notification commitment.
- Terms of Service (version 2.0 effective 2026-07-29) points to Product-Specific Terms, EULA, DPA, Privacy Policy. Key sections reviewed: user retains ownership of Content/Inputs; limited licence to Sarvam to operate/provide services; users must have rights/consents for inputs including third-party personal data and voice; AI outputs are generative and may be inaccurate/non-unique, must be independently verified, human oversight required, not for high-risk activities; prohibited conduct includes reselling/sub-licensing/hosted-service access to APIs, using outputs to train competing models, reverse engineering, exceeding/circumventing rate limits/credits, scraping, deceptive representation of AI output; India DPDP Act 2023 referenced. Commercial licensing applies to generated audio products (Bulbul/Content Studio/cloned voices) per pricing docs. Full EULA/DPA/Privacy Policy text was not reviewed here; legal review is recommended before handling real user PII.

## 9. Items Requiring Live Verification / Credentials / Not Confirmed by Docs

| Item | Status / What is needed |
|---|---|
| Sarvam API key | No key in repo. Needs Sarvam account + manually generated key; ₹100 free credits per verified signup documented; live availability/plan limits are account-specific |
| Latest official SDK versions | Not queried; check npm `sarvamai` / PyPI at implementation time and pin after review |
| Mayura `mayura:v1` exact supported language count | Docs conflict (11 vs one “12 languages” note); test with target language codes before enabling |
| `source_language_code: "auto"` support on Sarvam-Translate | Not documented (only Mayura supports `auto`); send explicit source language for Sarvam-Translate |
| Speech-to-text REST max file size / duration validation details | Docs specify 30 s REST max and formats, but no explicit REST MB cap found; must test/validate and set own server-side limit |
| Saaras Batch API complete request/response schema | Batch overview/limits referenced but Batch endpoint schema not fully inspected in this audit; needed before supporting >30 s audio |
| Document AI account capabilities | Must call `GET /doc-ai/v1/capabilities` with a live key to confirm formats (e.g., DOCX/other Office), limits, retention for the account |
| Document AI Parse response JSON exact block schema | Concepts/API reference summarize text/layout/bounding boxes; complete block schema should be read/tested before rendering |
| Sarvam 105B structured output reliability | `response_format` JSON schema is documented; must test with `sarvam-105b` on `/v2/chat/completions` (thinking mode can consume `max_tokens`; JSON must still be validated) |
| Calibrated confidence for 105B analysis | Not provided by Chat Completions; only optional separate Sarvam Prism returns calibrated probabilities. Do not fabricate confidence for 105B output |
| Workspace data-retention configuration | Requires Sarvam dashboard Owner access; default is indefinite until set; Document AI has no override |
| Legal/DPA/EULA/Privacy Policy review | Full legal documents not read; required before processing real user personal data/audio/documents |
| Live API error behavior/rate limits/pricing | Account-specific; docs say API responses and dashboard are authoritative; prices change |

## 10. Bottom Line for Phase 18

- All four requested Sarvam capabilities are documented as current, usable REST APIs with official Python/JS SDKs and clear auth/rate-limit/error contracts (with service-specific differences documented above).
- None of them is integrated into ScamSaathi today. No Sarvam endpoint, SDK, API key, environment variable, or backend exists in the repository.
- Model IDs have changed versus older references: use `sarvam-105b` (or `sarvam-105b-conversations`), `mayura:v1`/`sarvam-translate:v1`, `saaras:v4`, and `sarvam-vision-v1`; avoid removed/deprecated names (`sarvam-m`, `sarvam-30b`, `saaras:v3`, `saaras:v2.5`, `saarika:v2.5`).
- Any implementation must use a backend that holds `SARVAM_API_KEY`; browser-side calls with embedded keys are incompatible with Sarvam's own best-practice guidance and this project's Phase 18 boundaries.
