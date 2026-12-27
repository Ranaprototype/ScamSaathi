# Phase 18 — Full Project Audit

> Audit-only inspection of ScamSaathi (`R:\SCAMSAATHI`) completed on 2026-12-26.
> No application source, dependencies, datasets, risk classifications, or approved screens were changed.
> All 18 screens are frontend demonstrations backed by synthetic fixtures; there is no backend and no Sarvam AI integration.

## 1. Audit Scope & Method

- Inspected project structure, `src/App.tsx`, all 18 page components, all feature modules, shared UI/layout/form components, 13 synthetic data modules, 8 library modules, 3 Zustand stores, 4 hooks, layouts/routes, build configuration, package manifest, environment/README presence, and all 17 scripts in `scripts/`.
- Inspected every stored verification report under `docs/verification/phase-02` … `phase-17`.
- Ran the current required checks:
  - `npm run typecheck` → exit 0, no TypeScript errors.
  - `npm run build` → exit 0 (pre-existing warnings only; see §9).
  - `npm audit --omit=dev` and `npm audit` → 0 reported vulnerabilities.
- Performed read-only static scans for network APIs, storage writes, environment access, unsafe HTML/eval, timers/randomness, console calls, and dependency usage.
- Ran isolated read-only calculation checks for Analytics (bundled with the project's existing esbuild; temp script outside the repo) to confirm the time-series defect in §7.
- Did not rerun historical phase 02–17 browser harnesses (slow, Chrome/CDP-dependent, and at least one contains known stale assertions). Their stored reports were inspected instead.
- Official Sarvam documentation was researched separately via direct fetches of `docs.sarvam.ai` and `sarvam.ai` (see `sarvam-api-research.md`). No live Sarvam API calls were made; no credentials exist in the repo.

## 2. Technology Stack & Scale

| Item | Finding |
|---|---|
| Framework | React 19.2 (`react`, `react-dom`), TypeScript ~5.9, Vite 7.3.8 (`@vitejs/plugin-react` 5.1) |
| Routing | React Router DOM 7.9 (`BrowserRouter`, nested routes) |
| Styling | Tailwind CSS 3.4, PostCSS 8.5, Autoprefixer 10.4, `@tailwindcss/forms`, `@tailwindcss/container-queries` |
| State | Zustand 5 (`useAuthStore`, `useNotificationsStore`, `useSettingsStore`); page-local React state; URL query params; React Router `location.state` |
| Forms/validation | React Hook Form 7.65, `@hookform/resolvers` 5.2, Zod 4.1 (auth/settings); manual validators in investigation flow |
| Charts | Recharts 3.2 (Analytics only) |
| Icons | `lucide-react` 0.548 |
| Runtime environment | Node v24.19.0, npm 11.17.0 (audit machine); no `engines` field in `package.json` |
| Scripts | `dev`, `build`, `preview`, `typecheck` only — no `test`, `lint`, or format script |
| Source size | 206 files under `src`; 196 `.ts/.tsx` files; 29,314 lines |
| Pages | 18 page components: 5 auth pages + 13 dashboard pages |
| Data modules | 13 synthetic data files under `src/data/` totaling 249,286 bytes (~243 KiB) |
| Features | 99 `.tsx` files across 13 feature folders |
| Shared components | 26 UI components (`src/components/ui`), 3 form components, 9 layout/search/menu components |
| Types | `src/types/` contains only `.gitkeep`; domain types are declared inside individual `demo*.ts` modules |
| Repo state | Branch `main`, remote `origin` = `https://github.com/Ranaprototype/ScamSaathi.git`, one local commit `a8615bb` ("ScamSaathi Phase 01-07 progress"), 62 working-tree entries (8 modified, 54 untracked); no fetch/push/commit performed |

No backend, server, API client, database, migration, environment schema, Dockerfile, CI workflow, or test framework exists.

## 3. Routing Map

`src/App.tsx` defines:

| Path | Guard | Screen |
|---|---|---|
| `/` | none | Redirect → `/overview` |
| `/login`, `/register` | `GuestOnlyRoute` | `LoginPage`, `RegisterPage` |
| `/forgot-password`, `/reset-password`, `/verify-email` | public | Auth recovery/verification simulation pages |
| `/overview` | `ProtectedLayout` | `OverviewPage` |
| `/investigations/new` | protected | `NewInvestigationPage` |
| `/investigations/results/:id` | protected | `InvestigationResultsPage` |
| `/investigations/:id` | protected | `InvestigationDetailPage` |
| `/investigation-history` | protected | `InvestigationHistoryPage` |
| `/threat-intelligence` | protected | `ThreatIntelligencePage` |
| `/community-reports` | protected | `CommunityReportsPage` |
| `/community-reports/:id` | protected | `CommunityReportDetailPage` |
| `/scam-alerts` | protected | `ScamAlertsPage` |
| `/notifications` | protected | `NotificationsPage` |
| `/analytics` | protected | `AnalyticsPage` |
| `/settings` | protected | `SettingsPage` |
| `/admin/moderation` | protected | `AdminModerationPage` |
| `*` | none | Redirect → `/overview` |

- Sidebar (`src/components/layout/navigation.ts`): primary items Overview, New Investigation, Threat Intelligence, Community Reports, Scam Alerts, Investigation History, Analytics, Notifications; secondary items Admin Moderation, Settings.
- `PlaceholderPage.tsx` still exists in `src/routes/` but is no longer referenced by `App.tsx`.
- No route-level 404 screen; unknown paths redirect to `/overview` (then to `/login` if signed out).

## 4. Authentication & Demonstration Session

- `src/lib/demoSession.ts` + `src/store/useAuthStore.ts` implement a **frontend-only demonstration session**. Fixed synthetic profile: Ananya Kulkarni / `ananya.kulkarni@demo-workspace.scamsaathi`; storage key `scamsaathi.demo-session.v1` in `localStorage` only when "Remember me" is selected; otherwise the session is in memory only.
- No password, token, or visitor-entered value is stored. `LoginPage` accepts any non-empty password except the reserved `wrong-password` (which triggers the invalid-login preview); `StrongPass#2026` is a demo fill value. Registration, forgot password, reset password, and email verification are simulated with local timers (`useDemoRequest`, 700 ms request / 900 ms redirect) and no accounts or emails are created/sent.
- `useAuthPreviewState` exposes Stitch preview states (`?state=`) only when `import.meta.env.DEV` is true; production builds ignore the parameter.
- `ProtectedLayout` only checks presence of the demo session object and redirects to `/login` with `state.from`; `GuestOnlyRoute` redirects signed-in visitors to a safe internal destination via `resolvePostAuthDestination`.
- **Security boundary:** the guard is not authentication or authorization. Any visitor can inject the exact JSON shape into `localStorage` to access all protected screens, including `/admin/moderation`. There are no roles, permissions, or server checks. This is acceptable only because the app is a synthetic frontend demonstration; it must not be treated as a security control after a real backend is introduced.
- `ProfileMenu` "Log out" clears the demo session and navigates to `/login`.

## 5. Investigation Workflow

### 5.1 New Investigation (`src/pages/NewInvestigationPage.tsx`)
- Four modes: URL, Message, Phone Number, Email (`src/data/demoInvestigation.ts`). Local format validation in `src/lib/investigationValidation.ts`; no network call.
- Message max length 2,000 characters. Phone context and email subject are optional. URL requires `http(s)://` and a syntactically valid host.
- Evidence attachments (`EvidenceAttachments.tsx`, `src/lib/evidenceAttachments.ts`): drag/drop or file picker; metadata only (name/kind/size). Accepted extensions: PNG, JPG, JPEG, WebP, PDF, TXT, EML, MP3, WAV, M4A; 25 MB per-file cap checked client-side; file contents are never read or uploaded.
- Submit waits 1,000 ms (`DEMO_ANALYZE_DELAY_MS`), creates synthetic ID `INV-DEMO-XXXXXX` from `Date.now().toString(36)`, and navigates to `/investigations/results/:id` with React Router `location.state` containing the raw artifact, mode, optional context, `syntheticDemo: true`, and attachment metadata only.
- Attachment rows use `Date.now()` + `Math.random()` for local row IDs. No persistence.

### 5.2 Investigation Results (`src/pages/InvestigationResultsPage.tsx`)
- Reads `location.state` defensively via `parseInvestigationResultState`; invalid/missing state shows an honest "Investigation data unavailable" state with a link to run a new investigation. Reloading a results URL loses the report.
- Result content is **not derived from user input content**: `resultProfiles` in `src/data/demoResults.ts` are fixed illustrations per mode — URL → High Risk, Message → Suspicious, Phone → Inconclusive (empty indicators), Email → Low Evidence of Risk.
- The submitted artifact is displayed verbatim in `InvestigatedArtifact` (no redaction/defanging) and can be copied raw. The page explicitly labels results as synthetic demonstration content; threat-intel lanes state "Not checked"/"Not connected".
- Action toolbar (`ResultsActions.tsx`): "Download Report" shows an honest "export unavailable" toast (no file); "Copy Investigation ID" uses clipboard helper; "Save Investigation" toggles local state only; "Submit Community Report" opens a confirmation modal that never submits/stores anything (toast only). Results are not added to Investigation History.

### 5.3 Investigation Detail (`src/pages/InvestigationDetailPage.tsx`)
- Uses 7 fixed synthetic detail records (`INV-2026-0394`, `0361`, `0318`, `0418`, `0417`, `0415`, `0412`) from `demoInvestigationDetail.ts`.
- Supports local-only case status changes, mark reviewed, add note, archive confirmation toast, copy ID, timeline prepend; state resets on navigation/reload. Unknown IDs show a sanitized missing-record state.
- Not connected to newly generated `INV-DEMO-*` IDs or to results page.

### 5.4 Investigation History (`src/pages/InvestigationHistoryPage.tsx`)
- 10 fixed synthetic history records with search/type/risk/status/date filters, URL query sync, 7-row pagination, row action menu, local-only delete confirmation, local detail modal.
- Known demo limits/defects: the "Rows per page" `<select>` (options 7/10/25) has a no-op `onChange` and is fixed at 7; "Reopen report" only shows a toast; CSV/JSON export buttons only show toasts; copy-ID ignores the clipboard helper's boolean result and always shows success; all local state resets on reload/navigation.

## 6. Community Reporting & Moderation Workflow

### 6.1 Community Reports (`src/pages/CommunityReportsPage.tsx`)
- 8 synthetic reports (`CR-2026-0842` … `0780`), 4 synthetic pattern clusters, stats, filters/search/sort mirrored to URL query, inline detail panel, URL query sync (`report`), case/missing states.
- `CommunityReportSubmission.tsx`: modal with category/type/description/indicator/attachment filename/language/region/anonymous/consent; live preview uses `redactPii`/`redactIndicator`; success state shows redacted preview and explicitly states the draft was not transmitted. Submission is local UI state only and is discarded when the modal closes/reopens; no new report is added to the list.
- All records labelled unverified/demonstration; trust notices, four separated evidence lanes, and "no automated check" wording are present.

### 6.2 Community Report Detail (`src/pages/CommunityReportDetailPage.tsx`)
- `/community-reports/:id` resolves fixture ID from `demoCommunityReports.ts`; unknown IDs use `CommunityReportMissingState` with sanitized requested ID.
- Re-redacts description/evidence/indicators before rendering via `redaction.ts`; shows report summary, trust band, extracted indicators (masked copy buttons via `copyToClipboard`), evidence lanes (collapsible), timeline, related fixture reports.
- No network/verification/moderation actions.

### 6.3 Admin Moderation (`src/pages/AdminModerationPage.tsx`)
- 8 fixtures presented as a queue with fixture-derived summary counts (Pending 3, Under Review 2, Corroborated 2, Rejected 1); `Unverified` maps to queue status `Pending`; evidence status (`Complete`/`Partial`/`Insufficient`) is deterministically demo-derived (not a real assessment).
- Search/category/evidence/status filters, clear/reset, empty state, URL state (`q`, `category`, `evidence`, `status`, `report`), responsive table/cards, review panel with four evidence lanes, PII redaction preview, privacy notice, info dialog.
- Decisions require the evidence-inspection checkbox and a `ConfirmDialog`; confirmation records local-only demo action state (overwrites prior action per report), local demo status badge, panel note, audit entry, toast. Notes are local per-report, redacted when appended to the demo audit list, and no-op on reload. Nothing is persisted, submitted, or networked.
- All local moderation state (actions, notes, drafts, inspected flags) resets on reload and on route unmount (e.g., navigating to Community Report Detail and back).
- No real moderator identity, timestamps, RBAC, audit service, or verification exists. `Connected Services` in Settings labels "Sarvam AI Integration" and "External Threat Feed Sync" as `Not Connected (Demo State)` placeholders only.

## 7. Analytics Calculations

- `src/data/demoAnalytics.ts` holds 48 synthetic records (2026-11-25 … 2026-12-24); `src/lib/analyticsCalculations.ts` computes filters/distributions/time series/key metrics. Filters and date range are URL-synced.
- Verified distributions from the 48 records (when filtered with default 30-day window): Risk 11 High Risk / 16 Suspicious / 13 Inconclusive / 8 Low Evidence of Risk; Status 44 Completed / 3 Processing / 1 Failed; Categories 10/10/8/6/5/3/6; Key metrics total 48, High-Risk 11, Community Reports 8, Threat Indicators Reviewed 25.
- **Confirmed defect — Investigation Activity time series (`computeTimeSeries`):**
  - It calls `rangeStart('all', filtered)`, which returns `new Date(0)` (1970-01-01) instead of the earliest record date, then loops day-by-day to the latest record. The audit bundle check returned **20,811 points** (`1970-01-01` … `2026-12-23`), only 22 non-zero days, and **47 total instead of 48**.
  - Date keys use `cursor.toISOString().slice(0, 10)` on local-midnight `Date` values, so positive-offset timezones shift keys one day earlier; the 2026-12-24 record is dropped and the last key is 2026-12-23 on this machine.
  - `InvestigationTrendChart` renders the full 20,811-point series and an Average reference line (~0.002), so the trend chart is visually/mathematically incorrect. This is a pre-existing frontend bug and was **not fixed** in Phase 18.
- "Threat Indicators Reviewed" counts records with type URL or Payment/QR (25), while its description says "Domains, URLs & hashes checked" — label/semantics mismatch for a synthetic demo.
- "Export CSV" and "Export PDF" only wait 900 ms and show a toast; no file is generated.
- Static demo records are explicitly labelled; date range is anchored to the latest fixture date (2026-12-24) so the window is independent of real current date.

## 8. Other Screens

| Screen | Data & Behaviour | Demo-only / Limits |
|---|---|---|
| Overview (`/overview`) | 4 synthetic investigations, 4 recent activity entries, 4 artifact input modes, scam-alert overview, Quick Actions prefill New Investigation via `location.state`, Case Inspection modal | All fixtures; no real workspace/user activity |
| Threat Intelligence (`/threat-intelligence`) | 8 synthetic advisories, 4 source rows, filters/sort/date/search in URL, inspect details panel, masked indicator copy | No external feed/registry/advisory queried; sources are synthetic labels |
| Community Reports | 8 fixtures, 4 clusters, filters/sort, detail panel, submission modal | Submission not persisted; no real moderation/verification |
| Community Report Detail | Fixture record detail, masked indicators copy, related fixture links, timeline | Fixture-derived; no real reports |
| Scam Alerts (`/scam-alerts`) | 6 synthetic alerts, filters/sort/URL state, read/saved/dismiss/preferences local only, standards panel | No live alerts/official notices; resets on reload/navigation |
| Notifications (`/notifications`) | 8 synthetic notification records, search/status/category filters, mark read/all read local state | No real notification service; shell bell popover uses a separate 3-item Zustand feed, so read state/unread counts differ between shell and page |
| Analytics (`/analytics`) | 48-record synthetic dataset, filters, Recharts charts, summary, empty state | Trend chart bug in §7; export buttons fake |
| Settings (`/settings`) | 6 sections: profile, account prefs, security, privacy/data, notification prefs, connected services, account actions | All changes in-memory (Zustand) except sign-out clears demo session; fake password change/2FA/session clear/data download/delete account; privacy policy modal placeholder; connected services placeholders |
| Auth screens | Login/Register/Forgot/Reset/Verify simulation with RHF+Zod validation and preview states | No accounts, credentials, emails, tokens, or verification |
| Threat Intelligence / Scam Alerts / Notifications / History / Overview | Search/filter/sort/dialog/copy interactions operate on local synthetic fixtures | No server, persistence, or external lookups |

## 9. Synthetic Dataset Inventory

| Module | Records / Content | Notes |
|---|---|---|
| `demoOverview.ts` | 4 investigations, 4 recent activity entries, 3 artifact input modes, verified/community overview, quick-action samples | Overview fixtures |
| `demoInvestigation.ts` | Modes, fields, copy, attachment limits, synthetic ID helper | New Investigation |
| `demoResults.ts` | 4 mode result profiles, 5 next steps, 3 threat-intel rows | Results preview by mode only |
| `demoInvestigationDetail.ts` | 7 detail records | Case detail/case-management fixtures |
| `demoInvestigationHistory.ts` | 10 history records | History table fixtures |
| `demoThreatIntelligence.ts` | 8 advisories, 4 source rows | Synthetic advisories |
| `demoCommunityReports.ts` | 8 reports, 4 clusters, filter options | Community list/detail source |
| `demoCommunityReportDetail.ts` | Derived copy/helpers only | No separate record set |
| `demoAdminModeration.ts` | Derived copy/helpers only | Reads 8 community reports |
| `demoScamAlerts.ts` | 6 alerts, filter/sort options | Local preferences |
| `demoNotifications.ts` | 8 notification records, copy | Page-local state |
| `demoAnalytics.ts` | 48 analytics records | Source for calculations/charts |
| `demoSettings.ts` | Profile, preferences, 2 demo sessions, 2 connected-service placeholders, copy | Settings placeholders |

All fixture identifiers, names, dates, organizations, and sources are synthetic. Fixture dates are fixed around Dec 2026 and labelled Demonstration/Demo; no real people, organizations, advisories, or user activity are represented.

## 10. Privacy & Redaction Utilities

- `src/lib/redaction.ts` provides regex-based `redactPii`, `redactIndicator`, `defangDomain`:
  - masks emails (`r***@example[.]com`), phone-like digit runs (`+91-98***-**10`), 8+ digit runs; defangs domains; replaces URLs with scheme + defanged host + path (strips query/fragment); idempotent for already-defanged inputs.
  - Declared best-effort, not a complete anonymisation guarantee; does not detect personal names, addresses, Indic-script identifiers, or arbitrary context, and regex edge cases exist.
- Used in Community Reports submission preview, Community Report Detail, Admin Moderation review panel/audit, and helper tests. Invalid report IDs are sanitized/redacted by `formatRequestedReportId` / `formatRequestedDetailId`.
- **Not applied** to the New Investigation artifact shown/copied on the Results screen; raw entered message/URL/phone/email is rendered and stored in React Router `location.state` (browser history state) until reload/navigation. This is acceptable for the current synthetic demo but is a material privacy consideration for any real AI integration.
- `src/lib/demoSession.ts` has a separate `maskEmailAddress` (different output from `redactEmail`); duplicate email-masking concepts.
- No real secrets in frontend code. Demo password constants exist in auth page / verification scripts for synthetic preview/automation only.

## 11. State Management & Data Flow

- **Zustand:** `useAuthStore` (demo session, optional localStorage persistence); `useNotificationsStore` (3 synthetic shell notifications, memory only); `useSettingsStore` (profile, account/privacy/notification prefs, 2FA/session flags, memory only; survives SPA navigation, resets reload).
- **Page-local React state:** community report filters/submission, moderation local actions/notes, scam alert state, notification page state, history list state, investigation form/attachments, detail case-management state, results saved toggle.
- **URL state:** `useSearchParams` for Threat Intelligence, Community Reports, Admin Moderation, Scam Alerts, Notifications, Analytics, Investigation History, and auth preview `?state=` (DEV only).
- **React Router location state:** Overview quick-action prefill → New Investigation; New Investigation submission → Results; auth redirect `from`.
- **No network/data layer:** no API client, no fetch/XHR calls in `src`, no React Query/SWR, no cache, no persistence beyond the demo session key. No database.

## 12. Error Handling, Validation & Clipboard

- Validation: Zod + React Hook Form for auth and settings; custom pure validators for New Investigation (`investigationValidation.ts`); defensive parsers for route state (`parseIncomingInvestigationState`, `parseInvestigationResultState`, query filter coercion); graceful missing states for Results, Investigation Detail, Community Report Detail; accessible field errors/`role="alert"`.
- Async demo helpers: `useDemoRequest` cancels timers on unmount/new request; timers in settings data export and analytics export use cleanup/one-shot timeouts.
- No global React error boundary; no route-specific error boundary; no real network/timeout/retry error UI (not required yet, but needed once APIs are added).
- Clipboard: `src/lib/clipboard.ts` uses async Clipboard API with legacy `execCommand('copy')` fallback; returns boolean. Used by Results (ID/artifact), Investigation Detail (ID), Community Report Detail (masked indicators), Threat Intelligence (indicators), Investigation History (ID; return value ignored and success toast always shown). Tests stub the clipboard.
- No console logging calls in `src`; no `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, `WebSocket`, `EventSource`, `sendBeacon`, XHR, or `fetch`.

## 13. Reusable UI & Design System

- 26 components in `src/components/ui`: Badge, Breadcrumbs, Button, ButtonLink, Card, Checkbox, ConfirmDialog, DataTable, DropdownMenu, EmptyState, Field, IconButton, Input, MobileRecordCard, Modal, PageHeader, Pagination, PasswordInput, Select, Skeleton, Spinner, StateSwitcher, Tabs, Textarea, Toast, plus `index.ts` barrel.
- `ConfirmDialog` and `Modal` share focus-trap/Escape/focus-restore/body-scroll-lock behavior; `Toast` is portal-based.
- 3 form components (`AuthBanner`, `FormField`, `PasswordStrength`), 9 layout/shell components (BrandMark, GlobalSearch, NotificationsPopover, ProfileMenu, Sidebar, SidebarItem, TopBar, navigation, plus AppShell/AuthLayout in `src/layouts`).
- 4 hooks (`useAuthPreviewState`, `useDemoRequest`, `useMediaQuery`, `usePageTitle`).
- Design tokens are centralized in `tailwind.config.js` (monochrome palette `#111111/#FFFFFF/#666666/#EAEAEA/#FAFAFA/#F5F5F5`, Inter + JetBrains Mono, custom spacing/typography/motion tokens) and `src/styles/global.css` (focus-visible outline, reduced-motion support, mobile touch-target rules, `overflow-x: hidden` under 640 px).
- `src/dev/ComponentShowcase.tsx` (25,996 bytes) and root `preview.html` / `src/dev/preview.tsx` form a Dev-only component showcase; not routed in the app and not listed as a production entry in Vite config.

## 14. Current Technical Health

### Required commands
- `npm run typecheck`: **PASS** (`tsc -b`, exit 0).
- `npm run build`: **PASS** (`tsc -b && vite build`, exit 0). Outputs: `index.html` 0.80 kB (0.39 kB gzip), CSS 45.87 kB (8.91 kB gzip), JS 1,466.24 kB (392.90 kB gzip).
- `npm audit` (prod + dev): **0 vulnerabilities** reported (235 total dependencies: 52 prod, 183 dev, 53 optional, 1 peer).

### Warnings (pre-existing, non-blocking)
- Rollup annotation warnings for comments in `node_modules/zod/v4/core/regexes.js` and `node_modules/zod/v4/core/util.js`.
- Vite chunk-size warning: main JS bundle > 500 kB (1,466.24 kB; no code splitting).
- Browser verification (phase 15–17 reports): favicon 404 warnings on dev and preview; no console errors in phases 15–17.
- Phase 14 stored report recorded 45 `consoleErrors` entries (likely historical favicon/font noise; not re-investigated in this audit).

### Dependencies & duplication
- All runtime dependencies are used: react, react-dom, react-router-dom, lucide-react, recharts (analytics charts), react-hook-form + @hookform/resolvers + zod (auth/settings), zustand (stores). Dev tooling (vite, typescript, tailwindcss, postcss, autoprefixer, @types, @vitejs/plugin-react, @tailwindcss/forms) is used.
- `@tailwindcss/container-queries` is configured in `tailwind.config.js` but no container-query classes/usage exist in `src`; effectively unused plugin configuration.
- Duplicate/divergent definitions: `RiskClassification`/`RISK_CLASSIFICATIONS` declared separately in `demoOverview.ts` and `demoAnalytics.ts`; evidence-lane types repeated in 4+ data modules; `demoSession.maskEmailAddress` overlaps conceptually with `redaction.redactEmail`; password rules differ between `lib/password.ts` (12+, uppercase, number, special character) and `lib/settingsSchemas.ts` (12+, uppercase, lowercase, number; no special required).
- No eslint/prettier config, no test framework, no CI, no `license`/`engines` field.
- No `README.md`, no `.env.example`, no `.env` files present; `.gitignore` correctly ignores `.env`/`.env.*` and unignores `.env.example`.

## 15. Findings & Risks (Not Fixed in Phase 18)

| ID | Severity | Finding | Location / Evidence |
|---|---|---|---|
| F-01 | High (correctness) | Analytics time-series returns 20,811 daily points from 1970 and drops one record (47/48 total); timezone-shifted date keys | `src/lib/analyticsCalculations.ts` `computeTimeSeries`; audit bundle output in §7 |
| F-02 | High (before real backend) | Authentication/RBAC is entirely client-side demo state; localStorage session is spoofable; `/admin/moderation` has no role check | `demoSession.ts`, `useAuthStore.ts`, `ProtectedLayout.tsx`, `App.tsx` |
| F-03 | Medium (privacy) | Raw investigation artifact is rendered/copied unredacted and retained in React Router history state; no PII minimization before any future AI request | `NewInvestigationPage.tsx`, `demoResults.ts`, `EvidenceSummary.tsx` |
| F-04 | Medium (privacy) | PII redaction is regex best-effort (no names/addresses/Indic identifiers); does not guarantee anonymisation; currently client-only | `src/lib/redaction.ts` |
| F-05 | Medium (functionality) | Global search community report links (`/community-reports/demo-1042`, `demo-1039`) do not match any fixture ID → open the missing-state page | `src/lib/demoSearch.ts` vs `demoCommunityReports.ts` |
| F-06 | Medium (state consistency) | Shell notifications use a separate 3-item Zustand store; Notifications page uses its own 8-record local state; unread/read state is not synchronized | `useNotificationsStore.ts`, `NotificationsPage.tsx`, `NotificationsPopover.tsx` |
| F-07 | Low | Investigation History rows-per-page select is a no-op; reopen/export only toast; copy-ID ignores failure | `InvestigationHistoryPage.tsx` |
| F-08 | Low | Double page-title suffix on History and Notifications (`usePageTitle` already appends "— ScamSaathi") | `InvestigationHistoryPage.tsx`, `NotificationsPage.tsx`, `usePageTitle.ts` |
| F-09 | Low | Divergent password policy and duplicated risk/lane type declarations across data modules | `lib/password.ts`, `lib/settingsSchemas.ts`, `data/demo*.ts` |
| F-10 | Medium (privacy/security) | External Google Fonts requests from `index.html` (IP/UA disclosure, offline failure, no SRI); no CSP/security-header config; favicon 404; mobile `overflow-x: hidden` can mask overflow | `index.html`, `src/styles/global.css`, verification warnings |
| F-11 | Low | Analytics CSV/PDF export buttons only show a toast after 900 ms; no file generated (labelled demo) | `AnalyticsPage.tsx` |
| F-12 | Low (audit trail) | Verification asset gaps: phase-12 has screenshots only (no `report.json`); phase-03 contains stale assertion expecting no Admin Moderation sidebar item; `verify-phase12-copy.mjs` is byte-identical to `verify-phase11.mjs`; phase-11 and phase-13 each have 1 stored failure; no npm test/lint/CI | `docs/verification/`, `scripts/` |
| F-13 | Info | 18 screens and all workflows are frontend demonstration only; Sarvam appears only as a "Not Connected (Demo State)" placeholder in Settings | `src/data/demoSettings.ts`, `ConnectedServicesSection.tsx` |
| F-14 | Low | `src/types/` empty; no shared API contracts; 1 local commit with 62 uncommitted working-tree entries (phases 08–17 not committed locally) | Repo state, `git status` |

## 16. Verification Scripts & Reports Inventory

- `scripts/` contains 17 harness files: `verify-phase02.mjs` … `verify-phase17.mjs` plus `verify-phase12-copy.mjs`. Root also has ad-hoc `check-braces.mjs` and `test-localstorage.mjs`.
- Harnesses are standalone Node scripts driving Chrome via CDP with hardcoded Chrome path (`C:/Program Files/Google/Chrome/Application/chrome.exe`), hardcoded demo credentials, dev server 5173 / preview 4173, and CDP port 9370. They are not wired to npm scripts or CI.
- Stored reports under `docs/verification/`:

| Phase | Report | Result | Notes |
|---|---|---|---|
| 02 | yes | 24 checks, 0 failed (no `summary` key) | Early schema |
| 03 | yes | 43/43 | Contains stale assertion `!sidebarAdmin` for `/admin/moderation` (line ~793–795) that would now fail after Phase 17’s sidebar item |
| 04 | yes | 105/105 | Auth |
| 05 | yes | 55/55 | Overview |
| 06 | yes | 55/55 | New Investigation |
| 07 | yes | 46/46 | Results |
| 08 | yes | 54/54 | Investigation Detail |
| 09 | yes | 57/57 | Threat Intelligence |
| 10 | yes | 64/64 | Community Reports |
| 11 | yes | 59/60 | Failed check: production preview server unreachable at 4173 |
| 12 | **missing** | — | `docs/verification/phase-12/` has only `screenshots/` (4 PNGs); no `report.json` |
| 13 | yes | 24/25 | Failed check: timeout waiting for Notifications page in production check |
| 14 | yes | 20/20 | 45 consoleErrors recorded in stored report |
| 15 | yes | 37/37 | Settings; 0 errors, 2 favicon warnings |
| 16 | yes | 30/30 | Community Report Detail; 0 errors, 2 favicon warnings |
| 17 | yes | 59/59 | Admin Moderation; 0 errors, 2 favicon warnings, 0 downloads |

- Phase 17 was verified in the immediately preceding session (59/59, typecheck/build clean); Phase 18 did not rerun it, but the current `npm run typecheck` and `npm run build` are clean.

## 17. Documentation & Configuration Status

| File / Area | Exists? | Notes |
|---|---|---|
| `README.md` | No | No project overview, setup, commands, architecture, demo-data caveats, or integration status |
| `.env.example` | No | `.gitignore` anticipates it, but no env template exists; currently no env vars except `import.meta.env.DEV` |
| Architecture docs | No | Only code comments and verification reports |
| API / integration docs | No | No API contract, backend plan, or Sarvam integration documentation |
| Deployment docs | No | No hosting/build/preview/security-header instructions; no live app URL claimed |
| `docs/verification/phase-*` | Yes (02–17) | Screenshots + most reports; gaps noted in §16 |
| Repo-level dev artifacts | Yes | `preview.html`, `src/dev/ComponentShowcase.tsx`, `check-braces.mjs`, `test-localstorage.mjs` |

Recommended documentation updates are listed in `integration-roadmap.md` §Documentation Plan.

## 18. What Works / What Is Demonstration-Only / What Is Missing

**Implemented frontend functionality (works in-browser):**
- 18 routed screens; responsive shell/sidebar/topbar; local search/filter/sort/URL-state behaviour; forms with validation and accessible errors; modal/dialog focus management; masked PII display on community/moderation views; clipboard copying (with fallback); CSV/PDF/JSON "export" is not real; analytics charts render (with the F-01 trend-series defect); local case-management, moderation, alerts, notifications, settings interactions; honest missing-state handling for invalid IDs/routes; graceful reload of demo session when remembered.

**Local demonstration functionality (no server or persistence):**
- Login/register/password recovery/email verification; Overview/Threat Intel/Community/Scam Alerts/Notifications/Analytics/History/Settings fixtures; New Investigation validation + simulated loading + route-state results; fixed per-mode risk profiles; local case management; local-only community submission preview; local-only admin moderation decisions/notes; local-only saved/dismissed/read/preferences states; in-memory settings changes; clipboard actions on fixtures; synthetic audit entries.

**Actual backend functionality:**
- None. No API routes, server code, database, file storage, email, authentication service, or persistence beyond the optional demo-session localStorage key.

**External integrations:**
- None. The only external request in the app is the Google Fonts `<link>` in `index.html`; there are no API calls in `src`. Settings contains only placeholder rows for "Sarvam AI Integration" and "External Threat Feed Sync" (`Not Connected (Demo State)`).

**Not implemented:**
- Real authentication/authorization/RBAC; server-side validation/storage; real file reading/upload/storage; real investigation analysis or threat-intel lookup; real community report submission/moderation/verification; real alerts/notifications; real analytics export; real settings persistence/2FA/password change/account deletion; real AI/translation/speech/document extraction integrations; frontend API client/error states; automated test/CI pipeline; README/env/architecture/deployment documentation.
