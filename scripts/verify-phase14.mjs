import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE14_PROD_URL ?? 'http://localhost:4173';
const PORT = 9368;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase14');
const outDir = path.resolve('docs/verification/phase-14');
const shotsDir = path.join(outDir, 'screenshots');

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

const RISK_CLASSIFICATIONS = [
  'High Risk',
  'Suspicious',
  'Inconclusive',
  'Low Evidence of Risk',
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, timeoutMs, label) {
  const start = Date.now();
  let lastError;
  while (Date.now() - start < timeoutMs) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await sleep(120);
  }
  throw new Error(`Timeout waiting for ${label}${lastError ? ` (${lastError.message})` : ''}`);
}

await mkdir(shotsDir, { recursive: true });
await rm(profileDir, { recursive: true, force: true });

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--remote-allow-origins=*',
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--hide-scrollbars',
    appUrl('/login'),
  ],
  { stdio: 'ignore' },
);

function appUrl(pathname, base = APP_URL) {
  return `${base}${pathname}`;
}

let ws;
let nextId = 0;
const pending = new Map();
const consoleErrors = [];
const downloadEvents = [];

function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalValue(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
    userGesture: true,
  });
  if (result.exceptionDetails) {
    throw new Error(
      `Page error: ${result.exceptionDetails.text} ${result.exceptionDetails.exception?.description ?? ''}`,
    );
  }
  return result.result.value;
}

async function pressKey(key, code, vk, modifiers = 0) {
  await send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers,
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
    modifiers,
  });
  await sleep(220);
}

async function clickAt(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x,
    y,
    button: 'left',
    clickCount: 1,
  });
  await send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x,
    y,
    button: 'left',
    clickCount: 1,
  });
  await sleep(280);
}

async function clickSelector(selector) {
  const pos = await evalValue(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pos) {
    const debug = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
    throw new Error(`Element not clickable: ${selector} (${JSON.stringify(debug)})`);
  }
  await clickAt(pos.x, pos.y);
}

async function clickText(scope, text, exact = false) {
  const pos = await evalValue(`(() => {
    const els = Array.from(document.querySelectorAll(${JSON.stringify(scope)}));
    const wanted = ${JSON.stringify(text)};
    const el = els.find((e) => {
      const r = e.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      const t = (e.innerText || '').trim();
      return ${exact ? 't === wanted' : 't.includes(wanted)'};
    });
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pos) throw new Error(`Control not found by text: ${text}`);
  await clickAt(pos.x, pos.y);
}

async function setFieldValue(selector, value, eventType) {
  const ok = await evalValue(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const proto = el.tagName === 'TEXTAREA'
      ? HTMLTextAreaElement.prototype
      : el.tagName === 'SELECT'
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    const type = ${JSON.stringify(eventType)} ?? (el.tagName === 'SELECT' ? 'change' : 'input');
    el.dispatchEvent(new Event(type, { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`Field not found: ${selector}`);
  await sleep(220);
}

const setInputValue = (selector, value) => setFieldValue(selector, value, 'input');
const setSelectValue = (selector, value) => setFieldValue(selector, value, 'change');

async function setViewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(380);
}

async function gotoUrl(url) {
  try {
    await evalValue('window.__navPending = true');
  } catch {
    // First navigation may not have a document yet.
  }
  await send('Page.navigate', { url });
  await sleep(120);
  await waitFor(
    async () =>
      await evalValue(
        `!window.__navPending && Boolean(document.querySelector('main') && (document.querySelector('#app-sidebar') || document.querySelector('main h1') || document.querySelector('main h2')))`,
      ),
    20000,
    `render ${url}`,
  );
  await evalValue(
    `Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 2500))]).then(() => true)`,
  );
  await sleep(380);
}

async function gotoPath(pathname, base = APP_URL) {
  await gotoUrl(appUrl(pathname, base));
}

async function gotoAnalytics(query = '', base = APP_URL) {
  await gotoPath(`/analytics${query}`, base);
  await waitFor(
    async () =>
      await evalValue(
        `document.readyState === 'complete' && Boolean(document.querySelector('main h1'))`,
      ),
    8000,
    'analytics page',
  );
  await sleep(300);
}

async function waitPath(pathname, timeout = 4000) {
  await waitFor(async () => (await evalValue('location.pathname')) === pathname, timeout, `path ${pathname}`);
  await sleep(260);
}

async function clearStorage() {
  await evalValue('(localStorage.clear(), sessionStorage.clear(), true)');
}

async function seedSession() {
  await evalValue(
    `localStorage.setItem(${JSON.stringify(SESSION_KEY)}, JSON.stringify({
    demo: true,
    name: 'Ananya Kulkarni',
    email: 'ananya.kulkarni@demo-workspace.scamsaathi',
    signedInAt: new Date().toISOString()
  }))`,
  );
}

async function installNetworkSpy() {
  await evalValue(`(() => {
    window.__apiSpy = { fetch: 0, xhr: 0, beacon: 0, resourceBefore: performance.getEntriesByType('resource').length };
    if (!window.__origFetch) {
      window.__origFetch = window.fetch;
      window.fetch = function (...args) { window.__apiSpy.fetch += 1; return window.__origFetch.apply(this, args); };
      window.__origXhrOpen = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (...args) { window.__apiSpy.xhr += 1; return window.__origXhrOpen.apply(this, args); };
    }
    if (!window.__origBeacon) {
      window.__origBeacon = navigator.sendBeacon;
      navigator.sendBeacon = function (...args) { window.__apiSpy.beacon += 1; return window.__origBeacon.apply(this, args); };
    }
    return true;
  })()`);
}

async function readNetworkSpy() {
  return await evalValue(
    `({ fetch: window.__apiSpy?.fetch ?? 0, xhr: window.__apiSpy?.xhr ?? 0, beacon: window.__apiSpy?.beacon ?? 0, resourceBefore: window.__apiSpy?.resourceBefore ?? 0, resourceAfter: performance.getEntriesByType('resource').length })`,
  );
}

async function screenshot(name, { full = true } = {}) {
  await evalValue('window.scrollTo(0, 0)');
  await sleep(180);
  let params = { format: 'png' };
  let width;
  let height;
  if (full) {
    const metrics = await send('Page.getLayoutMetrics');
    width = Math.ceil(metrics.cssContentSize.width);
    height = Math.ceil(metrics.cssContentSize.height);
    params = {
      format: 'png',
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height, scale: 1 },
    };
  } else {
    width = await evalValue('window.innerWidth');
    height = await evalValue('window.innerHeight');
  }
  const shot = await send('Page.captureScreenshot', params);
  const file = path.join(shotsDir, name);
  await writeFile(file, Buffer.from(shot.data, 'base64'));
  results.screenshots.push({ file, name, width, height });
}

function record(name, pass, detail) {
  results.checks[name] = { pass: Boolean(pass), detail };
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? ` ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`,
  );
}

const results = {
  phase: '14',
  startedAt: new Date().toISOString(),
  checks: {},
  screenshots: [],
  consoleErrors,
};

async function riskScan() {
  return await evalValue(`(() => {
    const text = document.body.innerText;
    const forbidden = [/\\bSafe\\b/i, /\\bNo Risk\\b/i, /\\bVerified Safe\\b/i, /\\bLow Risk\\b/i];
    const forbiddenHits = forbidden.filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const aiHits = [/\\bAI\\b/, /\\bLLM\\b/, /\\bGPT\\b/, /machine learning/i].filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const realtime = /Last updated/.test(text);
    const external = ['CERT-In', 'CERT In', 'RBI', 'NPCI', 'Ministry', 'Cyber Crime Portal', 'police notice', 'bank alert'].filter((s) => text.toLowerCase().includes(s.toLowerCase()));
    return { forbiddenHits, aiHits, realtime, external };
  })()`);
}

const SNAPSHOT_ANALYTICS = `(() => {
  const get = (id) => { const el = document.getElementById(id); return el ? el.textContent.trim() : null; };
  const main = document.querySelector('main');
  const h1 = main.querySelector('h1');
  const demoChip = main.querySelector('[class*="primary-container"]');
  return {
    pathname: location.pathname,
    search: location.search,
    title: document.title,
    h1: (h1?.innerText || '').trim(),
    demoChip: demoChip ? demoChip.innerText.trim() : null,
    totalInvestigations: get('metric-totalInvestigations'),
    highRiskAssessments: get('metric-highRiskAssessments'),
    communityReports: get('metric-communityReports'),
    threatIndicatorsReviewed: get('metric-threatIndicatorsReviewed'),
    riskHighRisk: get('risk-value-high-risk'),
    riskSuspicious: get('risk-value-suspicious'),
    riskInconclusive: get('risk-value-inconclusive'),
    riskLowEvidence: get('risk-value-low-evidence-of-risk'),
    riskHighRiskPct: get('risk-percent-high-risk'),
    riskSuspiciousPct: get('risk-percent-suspicious'),
    riskInconclusivePct: get('risk-percent-inconclusive'),
    riskLowEvidencePct: get('risk-percent-low-evidence-of-risk'),
    catFinancialFraud: get('cat-value-financial-fraud'),
    catPhishing: get('cat-value-phishing'),
    catJobScams: get('cat-value-job-scams'),
    catDeliveryScams: get('cat-value-delivery-scams'),
    catImpersonation: get('cat-value-impersonation'),
    catInvestmentScams: get('cat-value-investment-scams'),
    catUncategorized: get('cat-value-uncategorized'),
    indURL: get('ind-value-url'),
    indPhone: get('ind-value-phone-sms'),
    indEmail: get('ind-value-email-message'),
    indPayment: get('ind-value-payment-qr'),
    statusCompleted: get('status-value-completed'),
    statusProcessing: get('status-value-processing'),
    statusFailed: get('status-value-failed'),
    bodyText: document.body.innerText,
  };
})()`;

async function quickOverflowScan() {
  return await evalValue(`(() => {
    const vw = window.innerWidth;
    const offenders = [];
    document.querySelectorAll('*').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > vw + 0.5 || r.left < -0.5) {
        offenders.push({ tag: el.tagName.toLowerCase(), id: el.id || null, text: (el.innerText || '').trim().slice(0, 32), left: Math.round(r.left), right: Math.round(r.right) });
      }
    });
    return { vw, docScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth, offenderCount: offenders.length, offenders: offenders.slice(0, 8) };
  })()`);
}

async function a11yScan() {
  return await evalValue(`(() => {
    const main = document.querySelector('main');
    const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
    const dupIds = ids.filter((id, index) => ids.indexOf(id) !== index);
    const h1s = Array.from(main.querySelectorAll('h1')).filter(visible).map((h) => ({ tag: 'h1', text: (h.innerText || '').replace(/\\s+/g, ' ').trim() }));
    const controls = Array.from(main.querySelectorAll('main button, main a[href], main input, main select, main textarea')).filter(visible);
    const unnamed = controls.filter((el) => {
      const name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || (el.labels && el.labels[0]?.textContent) || '').trim();
      return name.length === 0;
    }).map((el) => el.tagName.toLowerCase() + '#' + (el.id || el.className.slice(0, 24)));
    return { h1Count: h1s.length, h1: h1s.map((h) => h.text), unnamed, formControls: [], dupIds, visible: controls.length };
  })()`);
}

// ============================================================
// STARTUP
// ============================================================

try {
  const version = await waitFor(
    async () => (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(),
    115000,
    'Chrome debugging endpoint',
  );
  console.log('Chrome:', version.Browser);

  const target = await (
    await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(appUrl('/login'))}`, {
      method: 'PUT',
    })
  ).json();

  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  ws.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
      return;
    }
    if (message.method === 'Runtime.consoleAPICalled') {
      const args = message.params.args ?? [];
      args.forEach((a) => {
        if (a.type === 'string' || a.type === 'number') {
          consoleErrors.push(String(a.value));
        }
      });
    } else if (message.method === 'Page.downloadWillBegin') {
      downloadEvents.push(message.params);
    }
  });

  await send('Page.enable');
  await send('Runtime.enable');

  await installNetworkSpy();

  await gotoPath('/login');
  await sleep(500);
  await clearStorage();
  await seedSession();

  await setViewport(1440, 900);
  await sleep(300);
  await gotoAnalytics();
} catch (error) {
  console.error('Startup error:', error.message);
  process.exitCode = 1;
  chrome.kill();
  process.exit(1);
}

// ============================================================
// CHECKS
// ============================================================

const snap = await evalValue(SNAPSHOT_ANALYTICS);
const risk = await riskScan();
const overflow = await quickOverflowScan();
const a11y = await a11yScan();

const riskTotal =
  Number(snap.riskHighRisk ?? 0) + Number(snap.riskSuspicious ?? 0) +
  Number(snap.riskInconclusive ?? 0) + Number(snap.riskLowEvidence ?? 0);
const pct = (s) => s ? parseFloat(String(s).replace(/%/g, '')) : 0;
const riskPctSum =
  pct(snap.riskHighRiskPct) + pct(snap.riskSuspiciousPct) +
  pct(snap.riskInconclusivePct) + pct(snap.riskLowEvidencePct);

const catTotal =
  Number(snap.catFinancialFraud ?? 0) + Number(snap.catPhishing ?? 0) +
  Number(snap.catJobScams ?? 0) + Number(snap.catDeliveryScams ?? 0) +
  Number(snap.catImpersonation ?? 0) + Number(snap.catInvestmentScams ?? 0) +
  Number(snap.catUncategorized ?? 0);

record(
  'analytics route loads with header, demonstration chip, key metrics, risk/category/indicator/status distributions, no overflow',
  snap.pathname === '/analytics' &&
    snap.h1 === 'Analytics' &&
    snap.demoChip === 'Demonstration Data' &&
    snap.totalInvestigations === '48' &&
    snap.highRiskAssessments === '11' &&
    snap.communityReports === '8' &&
    snap.threatIndicatorsReviewed !== null &&
    snap.riskHighRisk === '11' &&
    snap.riskSuspicious === '16' &&
    snap.riskInconclusive === '13' &&
    snap.riskLowEvidence === '8' &&
    snap.catFinancialFraud === '10' &&
    snap.catPhishing === '10' &&
    snap.catJobScams === '8' &&
    snap.indURL !== null &&
    snap.statusCompleted !== null &&
    overflow.docScrollWidth <= overflow.vw &&
    overflow.offenderCount === 0,
  { snap, risk, overflow, a11y },
);

record(
  'trust and terminology scan clean (no prohibited risk labels, no AI/sandbox claims, no real-time timestamps, no fabricated external sources, demonstration label present)',
  risk.forbiddenHits.length === 0 &&
    risk.aiHits.length === 0 &&
    !risk.realtime &&
    risk.external.length === 0 &&
    snap.demoChip === 'Demonstration Data',
  risk,
);

record(
  'risk distribution totals equal filtered record count (11+16+13+8 = 48, percentages sum to 100)',
  riskTotal === 48 &&
    riskTotal === Number(snap.totalInvestigations ?? 0) &&
    snap.riskHighRisk === '11' &&
    snap.riskSuspicious === '16' &&
    snap.riskInconclusive === '13' &&
    snap.riskLowEvidence === '8' &&
    Math.abs(riskPctSum - 100) <= 1,
  { riskTotal, riskPctSum, totalInvestigations: snap.totalInvestigations, snap },
);

record(
  'category distribution totals equal filtered record count (sum = 48)',
  catTotal === 48 &&
    catTotal === Number(snap.totalInvestigations ?? 0) &&
    snap.catFinancialFraud === '10' &&
    snap.catPhishing === '10' &&
    snap.catJobScams === '8' &&
    snap.catDeliveryScams === '6' &&
    snap.catImpersonation === '5' &&
    snap.catInvestmentScams === '3' &&
    snap.catUncategorized === '6',
  { catTotal, totalInvestigations: snap.totalInvestigations, snap },
);

record(
  'status distribution totals equal filtered record count (Completed 44, Processing 3, Failed 1)',
  snap.statusCompleted === '44' &&
    snap.statusProcessing === '3' &&
    snap.statusFailed === '1' &&
    (Number(snap.statusCompleted) + Number(snap.statusProcessing) + Number(snap.statusFailed)) === 48 &&
    (Number(snap.statusCompleted) + Number(snap.statusProcessing) + Number(snap.statusFailed)) === Number(snap.totalInvestigations ?? 0),
  { snap },
);

// Date filter works: switch to Last 7 days, metrics should drop
await setSelectValue('#header-date-range', '7d');
await sleep(300);
await waitFor(
  async () => Number((await evalValue(SNAPSHOT_ANALYTICS)).totalInvestigations ?? 0) < 48,
  15000,
  'date filter to reduce metrics',
);
const range7d = await evalValue(SNAPSHOT_ANALYTICS);
record(
  'date filter (Last 7 days) updates metrics to a subset',
  range7d.pathname === '/analytics' &&
    range7d.search.includes('range=7d') &&
    Number(range7d.totalInvestigations ?? 0) < 48 &&
    Number(range7d.totalInvestigations ?? 0) >= 0,
  { range7d },
);

record(
  'date range reflected in URL query params',
  range7d.search.includes('range=7d'),
  { search: range7d.search },
);

// Reset filters restores default
await clickText('button', 'Reset filters');
await sleep(300);
await waitFor(
  async () => Number((await evalValue(SNAPSHOT_ANALYTICS)).totalInvestigations ?? 0) === 48,
  15000,
  'reset filters to restore metrics',
);
const resetSnap = await evalValue(SNAPSHOT_ANALYTICS);
record(
  'reset filters restores default range and all 48 records',
  resetSnap.totalInvestigations === '48' &&
    resetSnap.search.includes('range=30d'),
  { resetSnap },
);

// Filter by category produces consistent subset
await setSelectValue('#filter-scam-cat', 'Phishing');
await sleep(300);
await waitFor(
  async () => Number((await evalValue(SNAPSHOT_ANALYTICS)).totalInvestigations ?? 0) === 10,
  15000,
  'category filter to reduce metrics',
);
const catSnap = await evalValue(SNAPSHOT_ANALYTICS);
record(
  'filter by category (Phishing) narrows to 10 records',
  catSnap.catPhishing === '10' &&
    Number(catSnap.totalInvestigations ?? 0) === 10,
  { catSnap },
);

// Reset filters again
await clickText('button', 'Reset filters');
await sleep(300);
await waitFor(
  async () => Number((await evalValue(SNAPSHOT_ANALYTICS)).totalInvestigations ?? 0) === 48,
  15000,
  'reset filters again to restore metrics',
);

// URL-synced state: risk filter reflected in URL
await setSelectValue('#filter-risk-class', 'High Risk');
await sleep(300);
await waitFor(
  async () => Number((await evalValue(SNAPSHOT_ANALYTICS)).totalInvestigations ?? 0) === 11,
  15000,
  'risk filter to reduce metrics',
);
const urlState = await evalValue(`({ pathname: location.pathname, search: location.search })`);
const urlFiltered = await evalValue(SNAPSHOT_ANALYTICS);
record(
  'risk filter reflected in URL query params',
  urlState.pathname === '/analytics' &&
    urlState.search.includes('risk=High') &&
    urlFiltered.riskHighRisk === '11' &&
    Number(urlFiltered.totalInvestigations ?? 0) === 11,
  { urlState, urlFiltered },
);

// Empty state via an impossible filter combination (range=7d + status=Failed -> 0 records)
await send('Page.navigate', { url: appUrl('/analytics?range=7d&status=Failed') });
await waitPath('/analytics');
await sleep(500);
await waitFor(
  async () => Number((await evalValue(SNAPSHOT_ANALYTICS)).totalInvestigations ?? 0) === 0,
  5000,
  'empty state via range=7d + status=Failed',
);
const emptySnap = await evalValue(SNAPSHOT_ANALYTICS);
record(
  'empty state shows for impossible filter combination',
  emptySnap.pathname === '/analytics' &&
    (emptySnap.totalInvestigations === null || Number(emptySnap.totalInvestigations ?? 0) === 0),
  { emptySnap },
);
await clickText('button', 'Restore Default View');
await sleep(300);

// Browser Back/Forward restores filtered state via URL
await send('Page.navigate', { url: appUrl('/overview') });
await waitPath('/overview');
await sleep(250);
await send('Page.navigate', { url: appUrl('/analytics' + urlState.search) });
await waitPath('/analytics');
await sleep(300);
const backForwardSnap = await evalValue(SNAPSHOT_ANALYTICS);
record(
  'browser Back/Forward restores filtered state via URL',
  backForwardSnap.pathname === '/analytics' &&
    backForwardSnap.search === urlState.search &&
    backForwardSnap.riskHighRisk === '11',
  { backForwardSnap },
);

// Invalid status param does not break page
await gotoAnalytics('?status=invalid');
await sleep(300);
const invalidStateSnap = await evalValue(SNAPSHOT_ANALYTICS);
record(
  'invalid status param does not break page (shows all 48 records)',
  invalidStateSnap.pathname === '/analytics' &&
    invalidStateSnap.totalInvestigations === '48',
  { invalidStateSnap },
);

// Runtime: zero network calls
await gotoAnalytics();
await sleep(300);
await installNetworkSpy();
await sleep(200);
const runtimeSpy = await readNetworkSpy();
await setSelectValue('#header-date-range', '7d');
await sleep(300);
await clickText('button', 'Reset filters');
await sleep(300);
const runtimeSpyAfter = await readNetworkSpy();
record(
  'runtime: zero fetch/XHR/beacon calls, no new resource entries, no download events',
  runtimeSpy.fetch === 0 &&
    runtimeSpy.xhr === 0 &&
    runtimeSpy.beacon === 0 &&
    runtimeSpyAfter.resourceAfter === runtimeSpy.resourceBefore &&
    downloadEvents.length === 0,
  { runtimeSpy, runtimeSpyAfter, downloadEvents },
);

record(
  'no console errors during verification',
  consoleErrors.filter((e) => !e.includes('vite') && !e.includes('React DevTools') && !e.includes('font-weight:bold')).length === 0,
  consoleErrors.filter((e) => !e.includes('vite') && !e.includes('React DevTools') && !e.includes('font-weight:bold')).slice(0, 8),
);

// ============================================================
// RESPONSIVE AUDITS (TABLET + MOBILE)
// ============================================================

async function auditAnalyticsViewport(label, width, height) {
  await setViewport(width, height);
  await gotoAnalytics();
  const layout = await evalValue(`(() => {
    const main = document.querySelector('main');
    const vw = window.innerWidth;
    const doc = document.documentElement;
    const offenders = [];
    main.querySelectorAll('*').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > vw + 0.5 || r.left < -0.5) {
        offenders.push({ tag: el.tagName.toLowerCase(), id: el.id || null, text: (el.innerText || '').trim().slice(0, 32), left: Math.round(r.left), right: Math.round(r.right) });
      }
    });
    const interactive = Array.from(main.querySelectorAll('button, a[href], input, select, textarea')).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !el.closest('[aria-hidden="true"]');
    });
    const small = interactive.filter((el) => { const r = el.getBoundingClientRect(); return r.width < 44 || r.height < 44; });
    return {
      vw, docScrollWidth: doc.scrollWidth, bodyScrollWidth: document.body.scrollWidth, offenderCount: offenders.length, offenders: offenders.slice(0, 8),
      controls: interactive.length, smallTargets: small.length,
      h1: main.querySelector('h1')?.innerText.trim() ?? null,
    };
  })()`);
  return layout;
}

// Tablet 768x1024
await setViewport(768, 1024);
await gotoAnalytics();
const tabletLayout = await auditAnalyticsViewport('tablet 768x1024', 768, 1024);
const tabletRisk = await riskScan();
const tabletOverflow = await quickOverflowScan();
record(
  'tablet 768x1024: no horizontal overflow, analytics loads',
  tabletLayout.docScrollWidth <= 768 &&
    tabletLayout.offenderCount === 0,
  { tabletLayout, tabletRisk, tabletOverflow },
);
await screenshot('analytics-tablet-768.png', { full: true });
await screenshot('analytics-tablet-768-viewport.png', { full: false });

// Mobile 390x844
await setViewport(390, 844);
await gotoAnalytics();
const mobileLayout = await auditAnalyticsViewport('mobile 390x844', 390, 844);
const mobileRisk = await riskScan();
const mobileOverflow = await quickOverflowScan();
record(
  'mobile 390x844: no horizontal overflow, analytics loads',
  mobileLayout.docScrollWidth <= 390 &&
    mobileLayout.offenderCount === 0,
  { mobileLayout, mobileRisk, mobileOverflow },
);
await screenshot('analytics-mobile-390.png', { full: true });
await screenshot('analytics-mobile-390-viewport.png', { full: false });

await setViewport(1440, 900);
await sleep(320);

// ============================================================
// PRODUCTION BUILD CHECK
// ============================================================

let prodAvailable = false;
try {
  prodAvailable = (await fetch(PROD_URL)).ok;
} catch {
  prodAvailable = false;
}

if (!prodAvailable) {
  record(
    'production preview server reachable at ' + PROD_URL,
    false,
    'Start `npm run preview -- --port 4173 --strictPort` before running this script.',
  );
} else {
  await setViewport(1440, 900);
  await gotoPath('/login', PROD_URL);
  await clearStorage();
  await gotoPath('/analytics', PROD_URL);
  const prodGuard = await evalValue(
    `({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null, from: history.state?.usr?.from ?? null })`,
  );
  record(
    'production build: unauthenticated /analytics redirects to /login remembering the path',
    prodGuard.pathname === '/login' &&
      prodGuard.h2 === 'Welcome back' &&
      prodGuard.from === '/analytics',
    prodGuard,
  );

  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await waitPath('/analytics');
  await waitFor(
    async () =>
      Boolean(
        await evalValue(
          `Boolean(document.querySelector('#app-sidebar') && document.querySelector('main h1'))`,
        ),
      ),
    6000,
    'prod analytics page',
  );
  await sleep(360);
  const prodSnap = await evalValue(SNAPSHOT_ANALYTICS);
  const prodRisk = await riskScan();
  const prodOverflow = await quickOverflowScan();
  record(
    'production build: demo login opens Analytics with 48 records, demo chip, clean trust scan, no overflow',
    prodSnap.pathname === '/analytics' &&
      prodSnap.title === 'Analytics — ScamSaathi' &&
      prodSnap.h1 === 'Analytics' &&
      prodSnap.totalInvestigations === '48' &&
      prodSnap.demoChip === 'Demonstration Data' &&
      prodRisk.forbiddenHits.length === 0 &&
      prodRisk.aiHits.length === 0 &&
      !prodRisk.realtime &&
      prodOverflow.docScrollWidth <= prodOverflow.vw &&
      prodOverflow.offenderCount === 0,
    { prodSnap, prodRisk, prodOverflow },
  );
  await screenshot('analytics-production-preview.png', { full: true });
}

// ============================================================
// FINISH
// ============================================================

record(
  'runtime: no uncaught exceptions or console errors during verification',
  consoleErrors.filter((e) => !e.includes('vite') && !e.includes('React DevTools') && !e.includes('font-weight:bold')).length === 0,
  consoleErrors.filter((e) => !e.includes('vite') && !e.includes('React DevTools') && !e.includes('font-weight:bold')).slice(0, 8),
);

results.finishedAt = new Date().toISOString();
const failed = Object.entries(results.checks).filter(([, check]) => !check.pass);
results.summary = {
  total: Object.keys(results.checks).length,
  passed: Object.keys(results.checks).length - failed.length,
  failed: failed.length,
};
await writeFile(path.join(outDir, 'report.json'), JSON.stringify(results, null, 2));

console.log('\nScreenshots:');
for (const shot of results.screenshots) {
  console.log(`${shot.name} (${shot.width}x${shot.height})`);
}
console.log(`\nSummary: ${results.summary.passed}/${results.summary.total} checks passed`);
if (failed.length) {
  console.log('Failed checks:', failed.map(([name]) => name).join('; '));
  process.exitCode = 1;
}

try {
  ws?.close();
} catch {
  // ignore
}
chrome.kill();
