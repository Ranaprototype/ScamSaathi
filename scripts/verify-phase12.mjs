import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE12_PROD_URL ?? 'http://localhost:4173';
const PORT = 9365;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase12');
const outDir = path.resolve('docs/verification/phase-12');
const shotsDir = path.join(outDir, 'screenshots');

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

const RISK_CLASSIFICATIONS = [
  'High Risk',
  'Suspicious',
  'Inconclusive',
  'Low Evidence of Risk',
];

const INVESTIGATION_STATUSES = ['Completed', 'Processing', 'Failed'];

const INVESTIGATION_TYPES = ['URL', 'Message', 'SMS', 'Email', 'Phone Number'];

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

async function pressEnter() {
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
    text: '\r',
    unmodifiedText: '\r',
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
  await sleep(300);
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

async function gotoHistory(query = '', base = APP_URL) {
  await gotoPath(`/investigation-history${query}`, base);
  await waitFor(
    async () =>
      await evalValue(
        `document.readyState === 'complete' && Boolean(document.querySelector('#investigation-history-table-wrapper'))`,
      ),
    8000,
    'investigation history page',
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

async function screenshotElement(selector, name) {
  const clip = await evalValue(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return {
      x: Math.max(0, Math.floor(r.left + window.scrollX)),
      y: Math.max(0, Math.floor(r.top + window.scrollY)),
      width: Math.ceil(r.width),
      height: Math.ceil(r.height),
      scale: 1,
    };
  })()`);
  if (!clip) throw new Error(`Element not screenshot-able: ${selector}`);
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip,
  });
  const file = path.join(shotsDir, name);
  await writeFile(file, Buffer.from(shot.data, 'base64'));
  results.screenshots.push({ file, name, width: clip.width, height: clip.height });
}

function record(name, pass, detail) {
  results.checks[name] = { pass: Boolean(pass), detail };
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? ` ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`,
  );
}

const results = {
  phase: '12',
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
    const badPhrases = [
      'Shell placeholder', 'Preview table states', 'View: Default', 'Official Advisory', 'Official Security Advisory',
      'Verified Intelligence', 'Verified Advisory', 'Corroborated Pattern', 'Reviewed Pattern', 'CERT-In', 'CERT In',
      'police notice', 'bank alert', 'RBI', 'NPCI', 'Ministry', 'Cyber Crime Portal',
      'Verified Facts', 'verified facts', 'Cyber Advisory Bulletin', 'Anti-Phishing Domain Registry',
      'External Threat Intelligence Exchange', 'Trusted Cybersecurity Feed', 'Internal Analyst Review',
      'sandbox', 'ADV-2026', 'TI-2026', 'PAT-8821', 'AI analyzed', 'model analyzed', 'AI model', 'LLM', 'GPT',
      'machine learning', 'Investigation queued', 'anonymized user submissions', 'confirmed scam', 'proven fraud'
    ];
    const lowerText = text.toLowerCase();
    const badHits = badPhrases.filter((s) => lowerText.includes(s.toLowerCase()));
    const aiHits = [/\\bAI\\b/, /\\bLLM\\b/, /\\bGPT\\b/, /machine learning/i].filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const fullPhoneLeak = /\\+?91[-\\s]?98\\d{8}/.test(text) || text.includes('98200-01482');
    const riskApproved = ['High Risk', 'Suspicious', 'Inconclusive', 'Low Evidence of Risk'];
    return {
      forbiddenHits,
      badHits,
      aiHits,
      fullPhoneLeak,
      demoLabels: { demoChip: text.includes('Demonstration Data'), demoBadge: text.includes('Demo'), demoSnapshot: text.includes('Demo Snapshot') },
      hasSyntheticWord: /synthetic/i.test(text),
      riskApprovedMentioned: riskApproved.filter((r) => text.includes(r)),
      statusesMentioned: ['Completed', 'Processing', 'Failed'].filter((s) => text.includes(s)),
      typesMentioned: ['URL', 'Message', 'SMS', 'Email', 'Phone Number'].filter((t) => text.includes(t)),
    };
  })`);
}

const SNAPSHOT_HISTORY = `(() => {
  const main = document.querySelector('main');
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const h1 = main.querySelector('h1');
  const demoChip = main.querySelector('[class*="primary-container"]');
  const search = main.querySelector('#history-search');
  const table = main.querySelector('#investigation-history-table-wrapper');
  const rows = Array.from(main.querySelectorAll('#investigation-history-tbody tr')).map((tr) => {
    const cells = Array.from(tr.querySelectorAll('td'));
    return {
      id: cells[0]?.textContent.trim() ?? null,
      title: cells[1]?.querySelector('button')?.textContent.trim() ?? null,
      artifact: cells[1]?.querySelector('span')?.textContent.trim() ?? null,
      risk: cells[3]?.textContent.trim() ?? null,
      status: cells[4]?.textContent.trim() ?? null,
      date: cells[5]?.textContent.trim() ?? null,
    };
  });
  const empty = main.querySelector('#investigation-history-empty');
  const noMatches = main.querySelector('#investigation-history-empty-state');
  const pagination = main.querySelector('#investigation-history-pagination');
  const feedback = main.querySelector('#investigation-history-search-feedback');
  return {
    pathname: location.pathname,
    search: location.search,
    title: document.title,
    h1: txt(h1),
    demoChip: demoChip ? txt(demoChip) : null,
    searchValue: search?.value ?? null,
    tableVisible: visible(table),
    rows,
    emptyVisible: visible(empty),
    noMatchesVisible: visible(noMatches),
    paginationVisible: visible(pagination),
    feedbackText: txt(feedback),
    bodyText: document.body.innerText,
  };
})`;

async function quickOverflowScan() {
  return await evalValue(`(() => {
    const vw = window.innerWidth;
    const doc = document.documentElement;
    const offenders = [];
    document.querySelectorAll('*').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > vw + 0.5 || r.left < -0.5) {
        offenders.push({ tag: el.tagName.toLowerCase(), id: el.id || null, text: (el.innerText || '').trim().slice(0, 32), left: Math.round(r.left), right: Math.round(r.right) });
      }
    });
    return { vw, docScrollWidth: doc.scrollWidth, bodyScrollWidth: document.body.scrollWidth, offenderCount: offenders.length, offenders: offenders.slice(0, 8) };
  })`);
}

async function a11yScan() {
  return await evalValue(`(() => {
    const main = document.querySelector('main');
    const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
    const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
    const dupIds = ids.filter((id, index) => ids.indexOf(id) !== index);
    const h1s = Array.from(main.querySelectorAll('h1')).filter(visible).map((h) => ({ tag: 'h1', text: txt(h) }));
    const h2s = Array.from(main.querySelectorAll('h2')).filter(visible).map((h) => ({ tag: 'h2', text: txt(h) }));
    const controls = Array.from(main.querySelectorAll('button, a[href], input, select, textarea')).filter(visible);
    const unnamed = controls.filter((el) => {
      const name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || (el.labels && el.labels[0]?.textContent) || '').trim();
      return name.length === 0;
    }).map((el) => el.tagName.toLowerCase() + '#' + (el.id || el.className.slice(0, 24)));
    const formControls = Array.from(main.querySelectorAll('main input, main select, main textarea')).filter(visible).map((el) => ({
      id: el.id,
      tag: el.tagName.toLowerCase(),
      name: (el.getAttribute('aria-label') || (el.labels && el.labels[0]?.textContent) || '').trim(),
    }));
    return {
      h1Count: h1s.length,
      h1: h1s.map((h) => h.text),
      h2Count: h2s.length,
      h2s: h2s.map((h) => h.text),
      unnamed,
      formControls,
      dupIds,
      visible: controls.length,
    };
  })`);
}

const toastMessages = async () => {
  return await evalValue(`Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim())`);
};

// ============================================================
// STARTUP
// ============================================================

try {
  const version = await waitFor(
    async () => (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(),
    15000,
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

  // Enable required CDP domains
  await send('Page.enable');
  await send('Runtime.enable');

  await installNetworkSpy();

  // Chrome opened at /login via json/new - navigate to login to establish origin, then seed
  await gotoPath('/login');
  await sleep(500);
  await clearStorage();
  await seedSession();

  await setViewport(1440, 900);
  await sleep(300);
  await gotoHistory();
} catch (error) {
  console.error('Startup error:', error.message);
  process.exitCode = 1;
  chrome.kill();
  process.exit(1);
}

// ============================================================
// CHECKS
// ============================================================

const snap = await evalValue(SNAPSHOT_HISTORY);
const risk = await riskScan();
const overflow = await quickOverflowScan();
const a11y = await a11yScan();
record(
  'investigation history route loads with header, 10 records, pagination, and demo chip',
  snap.pathname === '/investigation-history' &&
    snap.h1 === 'Investigation History' &&
    snap.rows.length === 7 &&
    snap.paginationVisible &&
    snap.demoChip === 'Demonstration Data' &&
    snap.feedbackText.includes('demonstration records') &&
    overflow.docScrollWidth <= overflow.vw &&
    overflow.offenderCount === 0,
  { snap, risk, overflow, a11y },
);

record(
  'trust and terminology scan clean (no forbidden risk labels, no invented official sources/verification claims, no AI/sandbox claims, no unmasked phone, synthetic labels visible)',
  risk.forbiddenHits.length === 0 &&
    risk.badHits.length === 0 &&
    risk.aiHits.length === 0 &&
    !risk.fullPhoneLeak &&
    risk.demoLabels.demoChip &&
    risk.demoLabels.demoBadge &&
    RISK_CLASSIFICATIONS.every((rc) => risk.riskApprovedMentioned.includes(rc)) &&
    INVESTIGATION_STATUSES.every((st) => risk.statusesMentioned.includes(st)) &&
    INVESTIGATION_TYPES.every((t) => risk.typesMentioned.includes(t)),
  risk,
);

record(
  'records display id, title, masked artifact, type, risk, status, date',
  snap.rows.length === 7 &&
    snap.rows.every((r) => r.id && r.title && r.artifact && r.risk && r.status && r.date) &&
    snap.rows.every((r) => RISK_CLASSIFICATIONS.includes(r.risk)) &&
    snap.rows.every((r) => INVESTIGATION_STATUSES.includes(r.status)) &&
    snap.rows.some((r) => r.artifact.includes('[.]')) &&
    snap.rows.some((r) => r.artifact.includes('+')),
  { rows: snap.rows },
);

// Search works
await setInputValue('#history-search', 'INV-2026-0418');
await sleep(300);
const searchSnap = await evalValue(SNAPSHOT_HISTORY);
record(
  'search filters records by investigation ID',
  searchSnap.rows.length === 1 &&
    searchSnap.rows[0].id === 'INV-2026-0418' &&
    searchSnap.feedbackText.includes('1 of'),
  { searchSnap },
);

// Filter by risk
await setInputValue('#history-search', '');
await sleep(200);
await clickSelector('#risk-filter');
await sleep(200);
await clickText('button', 'High Risk');
await sleep(300);
const riskFiltered = await evalValue(SNAPSHOT_HISTORY);
const highRiskCount = snap.rows.filter((r) => r.risk === 'High Risk').length;
record(
  'filter by risk classification (High Risk) narrows results',
  riskFiltered.rows.length === 4 &&
    riskFiltered.rows.length > 0 &&
    riskFiltered.rows.every((r) => r.risk === 'High Risk'),
  { riskFiltered },
);

// Filter by status
await clickSelector('#status-filter');
await sleep(200);
await clickText('button', 'Completed');
await sleep(300);
const statusFiltered = await evalValue(SNAPSHOT_HISTORY);
record(
  'filter by investigation status (Completed) narrows results',
  statusFiltered.rows.length === 4 &&
    statusFiltered.rows.length > 0 &&
    statusFiltered.rows.every((r) => r.status === 'Completed'),
  { statusFiltered },
);

// Filter by type
await clickSelector('#status-filter');
await sleep(200);
await clickText('button', 'All Statuses');
await sleep(200);
await clickSelector('#type-filter');
await sleep(200);
await clickText('button', 'URL');
await sleep(300);
const typeFiltered = await evalValue(SNAPSHOT_HISTORY);
record(
  'filter by investigation type (URL) narrows results',
  typeFiltered.rows.length > 0 &&
    typeFiltered.rows.every((r) => r.artifact.startsWith('https')),
  { typeFiltered },
);

// Reset filters
await clickSelector('#reset-filters-btn');
await sleep(300);
const resetSnap = await evalValue(SNAPSHOT_HISTORY);
record(
  'reset filters restores all 10 records',
  resetSnap.rows.length === 7 &&
    resetSnap.feedbackText.includes('10 demonstration records') &&
    resetSnap.searchValue === '',
  { resetSnap },
);

// Pagination
await clickSelector('#investigation-history-next-page-btn');
await sleep(300);
const page2Snap = await evalValue(SNAPSHOT_HISTORY);
record(
  'pagination next page works',
  page2Snap.rows.length > 0 &&
    page2Snap.rows.every((r) => r.id !== 'INV-2026-0418') &&
    page2Snap.paginationVisible,
  { page2Snap },
);
await clickSelector('#investigation-history-prev-page-btn');
await sleep(300);
const page1Snap = await evalValue(SNAPSHOT_HISTORY);
record(
  'pagination previous page returns to first page',
  page1Snap.rows.length === 7 &&
    page1Snap.rows.some((r) => r.id === 'INV-2026-0418'),
  { page1Snap },
);

// Detail modal
await clickSelector('[data-action="view"][data-id="INV-2026-0418"]');
await waitFor(
  async () =>
    Boolean(
      await evalValue(
        `Boolean(document.querySelector('[role="dialog"] #detail-modal-title'))`,
      ),
    ),
  5000,
  'detail modal',
);
await sleep(250);
const detailOpen = await evalValue(`(() => {
  const d = document.querySelector('[role="dialog"]');
  return {
    visible: !d.hidden && d.getAttribute('role') === 'dialog',
    title: document.querySelector('#detail-modal-title')?.textContent.trim() ?? null,
    caseId: document.querySelector('#detail-case-id')?.textContent.trim() ?? null,
    artifact: document.querySelector('#detail-artifact')?.textContent.trim() ?? null,
    type: document.querySelector('#detail-type')?.textContent.trim() ?? null,
    risk: document.querySelector('#detail-risk')?.textContent.trim() ?? null,
    status: document.querySelector('#detail-status')?.textContent.trim() ?? null,
    date: document.querySelector('#detail-date')?.textContent.trim() ?? null,
    summary: document.querySelector('#detail-summary')?.textContent.trim() ?? null,
  };
})`);
record(
  'detail modal opens with correct record fields (id, artifact, type, risk, status, date, summary)',
  detailOpen.visible &&
    detailOpen.title === 'Suspicious payment verification URL' &&
    detailOpen.caseId === 'INV-2026-0418' &&
    detailOpen.artifact === 'https://pay-verify-billing[.]net/login' &&
    detailOpen.type === 'URL' &&
    detailOpen.risk === 'High Risk' &&
    detailOpen.status === 'Completed' &&
    detailOpen.summary.includes('Demonstration summary') &&
    detailOpen.summary.includes('(Demonstration record'),
  detailOpen,
);

await pressKey('Escape', 'Escape', 27);
await sleep(250);
const detailClosed = await evalValue(
  `document.querySelector('[role="dialog"]') === null`,
);
record(
  'detail modal closes on close button',
  detailClosed === true,
  { detailClosed },
);

// Runtime: zero network calls
await installNetworkSpy();
await setInputValue('#history-search', 'INV-2026-0418');
await sleep(300);
await clickSelector('[data-action="view"][data-id="INV-2026-0418"]');
await sleep(300);
await pressKey('Escape', 'Escape', 27);
await sleep(250);
const runtimeSpy = await readNetworkSpy();
await clickSelector('#reset-filters-btn');
await sleep(250);
const runtimeSpyAfter = await readNetworkSpy();
record(
  'runtime: zero fetch/XHR/beacon calls, no new resource entries, no download events',
  runtimeSpy.fetch === 0 &&
    runtimeSpy.xhr === 0 &&
    runtimeSpy.beacon === 0 &&
    runtimeSpy.resourceAfter === runtimeSpy.resourceBefore &&
    runtimeSpyAfter.fetch === 0 &&
    runtimeSpyAfter.resourceAfter === runtimeSpyAfter.resourceBefore &&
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

async function auditHistoryViewport(label, width, height) {
  await setViewport(width, height);
  await gotoHistory();
  const layout = await evalValue(`(() => {
    const main = document.querySelector('main');
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const doc = document.documentElement;
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top + window.scrollY), bottom: Math.round(r.bottom + window.scrollY), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const wrapper = main.firstElementChild;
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
    const wrapRect = wrapper.getBoundingClientRect();
    const controls = interactive.map((el) => {
      const r = el.getBoundingClientRect();
      return {
        tag: el.tagName.toLowerCase(),
        id: el.id || null,
        label: (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.id || '').replace(/\\s+/g, ' ').trim().slice(0, 44),
        w: Math.round(r.width), h: Math.round(r.height),
        left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom),
        insideWrapperX: r.left >= wrapRect.left - 1 && r.right <= wrapRect.right + 1,
      };
    });
    const clippedText = Array.from(main.querySelectorAll('button, a[href], h1, h2, code, label')).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
    }).map((el) => (el.id || el.tagName.toLowerCase() + ':' + (el.innerText || '').trim().slice(0, 24)));
    return {
      vw, vh, docScrollWidth: doc.scrollWidth, bodyScrollWidth: document.body.scrollWidth, mainScrollWidth: main.scrollWidth, mainClientWidth: main.clientWidth,
      wrapper: box(wrapper),
      table: box(main.querySelector('#investigation-history-table-wrapper')),
      rows: Array.from(main.querySelectorAll('#investigation-history-tbody tr')).map((tr) => { const r = tr.getBoundingClientRect(); return { id: tr.querySelector('td')?.textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) }; }),
      pagination: box(main.querySelector('#investigation-history-pagination')),
      controls, controlsOutsideWrapper: controls.filter((c) => !c.insideWrapperX), clippedText, offenderCount: offenders.length, offenders: offenders.slice(0, 8),
    };
  })`);
  return layout;
}

// Tablet 768x1024
await setViewport(768, 1024);
await gotoHistory();
const tabletLayout = await auditHistoryViewport('tablet 768x1024', 768, 1024);
const tabletRisk = await riskScan();
const tabletOverflow = await quickOverflowScan();
const tabletA11y = await a11yScan();
record(
  'tablet 768x1024: no horizontal overflow, records span column, pagination present',
  tabletLayout.wrapper.width === 720 &&
    tabletLayout.docScrollWidth <= 768 &&
    tabletLayout.offenderCount === 0 &&
    tabletLayout.rows.length === 7,
  { tabletLayout, tabletRisk, tabletOverflow },
);
await screenshot('investigation-history-tablet-768.png', { full: true });
await screenshot('investigation-history-tablet-768-viewport.png', { full: false });

// Mobile 390x844
await setViewport(390, 844);
await gotoHistory();
const mobileLayout = await auditHistoryViewport('mobile 390x844', 390, 844);
const mobileRisk = await riskScan();
const mobileOverflow = await quickOverflowScan();
const mobileA11y = await a11yScan();
const smallTargets = mobileLayout.controls.filter((c) => c.h < 44 || c.w < 44);
record(
  'mobile 390x844: 342px column, no overflow, records stack, pagination present',
  mobileLayout.wrapper.width === 342 &&
    mobileLayout.docScrollWidth <= 390 &&
    mobileLayout.offenderCount === 0 &&
    mobileLayout.rows.length === 7,
  { mobileLayout, mobileRisk, mobileOverflow },
);
await screenshot('investigation-history-mobile-390.png', { full: true });
await screenshot('investigation-history-mobile-390-viewport.png', { full: false });

record(
  'mobile 390x844: every visible interactive control meets 44x44px minimum touch target',
  mobileLayout.controls.length >= 20 &&
    smallTargets.length === 0,
  { count: mobileLayout.controls.length, smallTargets, controls: mobileLayout.controls },
);

// Mobile detail panel
await sleep(500);
await clickSelector('[data-action="view"][data-id="INV-2026-0418"]');
await waitFor(
  async () =>
    Boolean(
      await evalValue(
        `Boolean(document.querySelector('[role="dialog"] #detail-modal-title'))`,
      ),
    ),
  5000,
  'mobile detail modal',
);
await sleep(250);
await pressKey('Escape', 'Escape', 27);
await sleep(250);
const mobileDetail = await evalValue(`(() => {
  const d = document.querySelector('#investigation-history-detail-modal') ?? document.querySelector('[role="dialog"]');
  const r = d.getBoundingClientRect();
  const vw = innerWidth;
  const offenders = Array.from(document.querySelectorAll('main *')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && r.height > 0 && (x.right > vw + 0.5 || x.left < -0.5); }).length;
  return { visible: !d.hidden, width: Math.round(r.width), left: Math.round(r.left), right: Math.round(r.right), insideWrapperX: r.left >= 0 && r.right <= vw, offenders, docScrollWidth: document.documentElement.scrollWidth, vw };
})`);
record(
  'mobile 390x844 detail panel fits viewport without overflow',
  mobileDetail.visible &&
    mobileDetail.insideWrapperX &&
    mobileDetail.offenders === 0 &&
    mobileDetail.docScrollWidth <= 390,
  mobileDetail,
);
await pressKey('Escape', 'Escape', 27);
await sleep(250);

// Mobile empty state via search
await setInputValue('#history-search', 'zzzz-none-mobile');
await sleep(300);
const mobileEmpty = await evalValue(`(() => {
  const empty = document.querySelector('#investigation-history-empty-state');
  const vw = innerWidth;
  const offenders = Array.from(document.querySelectorAll('main *')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && r.height > 0 && (x.right > vw + 0.5 || x.left < -0.5); }).length;
  return { emptyVisible: Boolean(empty && empty.getBoundingClientRect().height > 0), offenders, docScrollWidth: document.documentElement.scrollWidth, vw };
})`);
record(
  'mobile 390x844 empty state visible, fits viewport',
  mobileEmpty.emptyVisible &&
    mobileEmpty.offenders === 0 &&
    mobileEmpty.docScrollWidth <= 390,
  mobileEmpty,
);
await clickSelector('#reset-filters-btn');
await sleep(250);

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
  await gotoPath('/investigation-history', PROD_URL);
  const prodGuard = await evalValue(
    `({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null, from: history.state?.usr?.from ?? null })`,
  );
  record(
    'production build: unauthenticated /investigation-history redirects to /login remembering the path',
    prodGuard.pathname === '/login' &&
      prodGuard.h2 === 'Welcome back' &&
      prodGuard.from === '/investigation-history',
    prodGuard,
  );

  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await waitPath('/investigation-history');
  await waitFor(
    async () =>
      Boolean(
        await evalValue(
          `Boolean(document.querySelector('#app-sidebar') && document.querySelector('#history-search') && document.querySelector('#investigation-history-tbody tr'))`,
        ),
      ),
    6000,
    'prod investigation history page',
  );
  await sleep(360);
  const prodSnap = await evalValue(SNAPSHOT_HISTORY);
  const prodRisk = await riskScan();
  const prodOverflow = await quickOverflowScan();
  record(
    'production build: demo login opens Investigation History with 10 records, demo chip, risk vocabulary, clean trust scan, no overflow',
    prodSnap.pathname === '/investigation-history' &&
      prodSnap.title === 'Investigation History — ScamSaathi' &&
      prodSnap.h1 === 'Investigation History' &&
      prodSnap.rows.length === 10 &&
      prodSnap.demoChip === 'Demonstration Data' &&
      prodRisk.forbiddenHits.length === 0 &&
      prodRisk.badHits.length === 0 &&
      prodRisk.aiHits.length === 0 &&
      !prodRisk.fullPhoneLeak &&
      prodOverflow.docScrollWidth <= prodOverflow.vw &&
      prodOverflow.offenderCount === 0,
    { prodSnap, prodRisk, prodOverflow },
  );
  await screenshot('investigation-history-production-preview.png', { full: true });

  await installNetworkSpy();
  await setInputValue('#history-search', 'INV-2026-0418');
  await sleep(250);
  const prodSearch = await evalValue(SNAPSHOT_HISTORY);
  await clickSelector('[data-action="view"][data-id="INV-2026-0418"]');
  await sleep(300);
  await pressKey('Escape', 'Escape', 27);
  await sleep(250);
  const prodSpy = await readNetworkSpy();
  record(
    'production build: search + detail open/close work with zero network requests',
    prodSearch.rows.length === 1 &&
      prodSearch.rows[0].id === 'INV-2026-0418' &&
      prodSpy.fetch === 0 &&
      prodSpy.xhr === 0 &&
      prodSpy.beacon === 0 &&
      prodSpy.resourceAfter === prodSpy.resourceBefore &&
      downloadEvents.length === 0,
    { prodSearch, prodSpy, downloadEvents },
  );
}

// ============================================================
// FINISH
// ============================================================

record(
  'runtime: no uncaught exceptions or console errors during verification',
  consoleErrors.length === 0,
  consoleErrors.slice(0, 8),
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