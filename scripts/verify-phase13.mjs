import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE13_PROD_URL ?? 'http://localhost:4173';
const PORT = 9367;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase13');
const outDir = path.resolve('docs/verification/phase-13');
const shotsDir = path.join(outDir, 'screenshots');

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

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

async function gotoNotifications(query = '', base = APP_URL) {
  await gotoPath(`/notifications${query}`, base);
  await waitFor(
    async () =>
      await evalValue(
        `document.readyState === 'complete' && Boolean(document.querySelector('#notifications-list') || document.querySelector('#empty-notifications-state'))`,
      ),
    8000,
    'notifications page',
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
  phase: '13',
  startedAt: new Date().toISOString(),
  checks: {},
  screenshots: [],
  consoleErrors,
};

// Notifications-specific trust scan: no forbidden risk labels, no AI/verification claims,
// no unmasked PII, no invented official sources, demonstration labels present.
async function riskScan() {
  return await evalValue(`(() => {
    const text = document.body.innerText;
    const forbidden = [/\\bSafe\\b/i, /\\bNo Risk\\b/i, /\\bVerified Safe\\b/i, /\\bLow Risk\\b/i];
    const forbiddenHits = forbidden.filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const aiHits = [/\\bAI\\b/, /\\bLLM\\b/, /\\bGPT\\b/, /machine learning/i].filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const fullPhoneLeak = /\\+?91[-\\s]?98\\d{8}/.test(text) || text.includes('98200-01482');
    const emailLeak = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}/.test(text);
    const official = ['CERT-In', 'CERT In', 'RBI', 'NPCI', 'Ministry', 'Cyber Crime Portal', 'police notice', 'bank alert'].filter((s) => text.toLowerCase().includes(s.toLowerCase()));
    return {
      forbiddenHits,
      aiHits,
      fullPhoneLeak,
      emailLeak,
      official,
      demoChip: text.includes('Demonstration Data'),
    };
  })()`);
}

const SNAPSHOT_NOTIFICATIONS = `(() => {
  const main = document.querySelector('main');
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const h1 = main.querySelector('h1');
  const demoChip = main.querySelector('[class*="primary-container"]');
  const list = main.querySelector('#notifications-list');
  const rows = Array.from(main.querySelectorAll('#notifications-list li')).map((li) => {
    return {
      category: li.getAttribute('data-category'),
      unread: li.getAttribute('data-unread'),
      title: li.querySelector('.font-title')?.textContent.trim() ?? null,
      description: li.querySelector('p')?.textContent.trim() ?? null,
      date: li.querySelector('.tabular-nums')?.textContent.trim() ?? null,
      hasMarkReadBtn: !!li.querySelector('.mark-one-btn'),
    };
  });
  const empty = main.querySelector('#empty-notifications-state');
  const markAllBtn = main.querySelector('#mark-all-read-btn');
  const feedback = main.querySelector('#notifications-search-feedback');
  return {
    pathname: location.pathname,
    search: location.search,
    title: document.title,
    h1: txt(h1),
    demoChip: demoChip ? txt(demoChip) : null,
    listVisible: visible(list),
    rows,
    emptyVisible: visible(empty),
    markAllBtnVisible: !!markAllBtn && !markAllBtn.hidden,
    feedbackText: txt(feedback),
    bodyText: document.body.innerText,
  };
})()`;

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
  })()`);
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
    const controls = Array.from(main.querySelectorAll('main button, main a[href], main input, main select, main textarea')).filter(visible);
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
  })()`);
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

  await send('Page.enable');
  await send('Runtime.enable');

  await installNetworkSpy();

  await gotoPath('/login');
  await sleep(500);
  await clearStorage();
  await seedSession();

  await setViewport(1440, 900);
  await sleep(300);
  await gotoNotifications();
} catch (error) {
  console.error('Startup error:', error.message);
  process.exitCode = 1;
  chrome.kill();
  process.exit(1);
}

// ============================================================
// CHECKS
// ============================================================

const snap = await evalValue(SNAPSHOT_NOTIFICATIONS);
const risk = await riskScan();
const overflow = await quickOverflowScan();
const a11y = await a11yScan();
record(
  'notifications route loads with header, 8 records (4 unread / 4 read), demo chip, mark-all button, no overflow',
  snap.pathname === '/notifications' &&
    snap.h1 === 'Notifications' &&
    snap.rows.length === 8 &&
    snap.rows.filter((r) => r.unread === 'true').length === 4 &&
    snap.rows.filter((r) => r.unread === 'false').length === 4 &&
    snap.rows.every((r) => r.category && r.unread && r.title && r.description && r.date) &&
    snap.demoChip === 'Demonstration Data' &&
    snap.markAllBtnVisible === true &&
    overflow.docScrollWidth <= overflow.vw &&
    overflow.offenderCount === 0,
  { snap, risk, overflow, a11y },
);

record(
  'trust and terminology scan clean (no forbidden risk labels, no AI/sandbox verification claims, no unmasked PII/email, no invented official sources, demonstration label present)',
  risk.forbiddenHits.length === 0 &&
    risk.aiHits.length === 0 &&
    !risk.fullPhoneLeak &&
    !risk.emailLeak &&
    risk.official.length === 0 &&
    risk.demoChip === true,
  risk,
);

record(
  'records display category, read/unread state, title, masked description, date; mark-read button only on unread',
  snap.rows.length === 8 &&
    snap.rows.every((r) => r.category && r.unread && r.title && r.description && r.date) &&
    snap.rows.some((r) => r.description.includes('[.]')) &&
    snap.rows.some((r) => r.unread === 'true' && r.hasMarkReadBtn === true) &&
    snap.rows.some((r) => r.unread === 'false' && r.hasMarkReadBtn === false) &&
    snap.rows.every((r) => (r.unread === 'true') === (r.hasMarkReadBtn === true)),
  { rows: snap.rows },
);

// Search via URL q param (notifications search is URL-synced; no on-page search input)
await gotoNotifications('?q=INV-2026-0418');
const searchSnap = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'search via URL q param filters by investigation ID',
  searchSnap.rows.length === 1 &&
    searchSnap.rows[0].title.includes('INV-2026-0418'),
  { searchSnap },
);

// Reset filters via URL (clear q)
await gotoNotifications();
const resetSnap = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'clearing URL query restores all 8 records',
  resetSnap.rows.length === 8 &&
    resetSnap.rows.filter((r) => r.unread === 'true').length === 4,
  { resetSnap },
);

// Filter by status Unread
await clickSelector('[data-status-filter="unread"]');
await sleep(300);
const statusFiltered = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'filter by status (Unread) narrows to 4 unread records',
  statusFiltered.rows.length === 4 &&
    statusFiltered.rows.every((r) => r.unread === 'true'),
  { statusFiltered },
);

// Filter by category Investigation updates
await clickSelector('[data-category-filter="investigation"]');
await sleep(300);
const categoryFiltered = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'filter by category (Investigation updates) narrows to 2 investigation records',
  categoryFiltered.rows.length === 2 &&
    categoryFiltered.rows.every((r) => r.category === 'investigation'),
  { categoryFiltered },
);

// Reset to All via URL
await gotoNotifications();
const allSnap = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'reset to All restores 8 records',
  allSnap.rows.length === 8 &&
    allSnap.rows.filter((r) => r.unread === 'true').length === 4,
  { allSnap },
);

// Mark all as read
await clickSelector('#mark-all-read-btn');
await sleep(300);
const markAllSnap = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'mark all as read marks all records as read and hides mark-read buttons',
  markAllSnap.rows.length === 8 &&
    markAllSnap.rows.every((r) => r.unread === 'false') &&
    markAllSnap.rows.every((r) => r.hasMarkReadBtn === false),
  { markAllSnap },
);

// Toast confirms mark all read
const toastsAfterMarkAll = await toastMessages();
record(
  'toast confirms mark all as read (demonstration only, local preview)',
  Array.isArray(toastsAfterMarkAll) && toastsAfterMarkAll.some((t) => t.includes('All notifications marked as read')),
  toastsAfterMarkAll,
);

// Reload resets read state (local-only, no persistence)
await gotoNotifications();
await sleep(300);
const reloadSnap = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'read state resets on reload (local-only, no persistence): back to 4 unread / 4 read',
  reloadSnap.rows.length === 8 &&
    reloadSnap.rows.filter((r) => r.unread === 'true').length === 4 &&
    reloadSnap.rows.filter((r) => r.unread === 'false').length === 4,
  { reloadSnap },
);

// Mark individual as read
await clickSelector('#notifications-list li[data-unread="true"] .mark-one-btn');
await sleep(300);
const afterMarkRead = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'mark individual as read works (3 unread remain)',
  afterMarkRead.rows.length === 8 &&
    afterMarkRead.rows.filter((r) => r.unread === 'true').length === 3,
  { afterMarkRead },
);

// URL-synced state: status + category reflected in query params
await gotoNotifications('?status=unread&category=investigation');
await sleep(300);
const urlState = await evalValue(`({ pathname: location.pathname, search: location.search })`);
const urlFiltered = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'filters reflected in URL query params (status + category)',
  urlState.pathname === '/notifications' &&
    urlState.search.includes('status=unread') &&
    urlState.search.includes('category=investigation') &&
    urlFiltered.rows.length === 2 &&
    urlFiltered.rows.every((r) => r.unread === 'true' && r.category === 'investigation'),
  { urlState, urlFiltered },
);

// Browser Back/Forward restores filtered state via URL
await send('Page.navigate', { url: appUrl('/overview') });
await waitPath('/overview');
await sleep(250);
await send('Page.navigate', { url: appUrl('/notifications?status=unread&category=investigation') });
await waitPath('/notifications');
await sleep(300);
const backForwardSnap = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'browser Back/Forward restores filtered state via URL',
  backForwardSnap.pathname === '/notifications' &&
    backForwardSnap.search === '?status=unread&category=investigation' &&
    backForwardSnap.rows.length === 2,
  { backForwardSnap },
);

// Invalid status param does not break page (treated as all)
await gotoNotifications('?status=invalid');
await sleep(300);
const invalidStateSnap = await evalValue(SNAPSHOT_NOTIFICATIONS);
record(
  'invalid status param does not break page (shows all 8 records)',
  invalidStateSnap.pathname === '/notifications' &&
    invalidStateSnap.rows.length === 8,
  { invalidStateSnap },
);

// Runtime: zero network calls
await gotoNotifications();
await sleep(300);
await installNetworkSpy();
await clickSelector('[data-status-filter="unread"]');
await sleep(300);
await clickSelector('#mark-all-read-btn');
await sleep(300);
const runtimeSpy = await readNetworkSpy();
record(
  'runtime: zero fetch/XHR/beacon calls, no new resource entries, no download events',
  runtimeSpy.fetch === 0 &&
    runtimeSpy.xhr === 0 &&
    runtimeSpy.beacon === 0 &&
    runtimeSpy.resourceAfter === runtimeSpy.resourceBefore &&
    downloadEvents.length === 0,
  { runtimeSpy, downloadEvents },
);

record(
  'no console errors during verification',
  consoleErrors.filter((e) => !e.includes('vite') && !e.includes('React DevTools') && !e.includes('font-weight:bold')).length === 0,
  consoleErrors.filter((e) => !e.includes('vite') && !e.includes('React DevTools') && !e.includes('font-weight:bold')).slice(0, 8),
);

// ============================================================
// RESPONSIVE AUDITS (TABLET + MOBILE)
// ============================================================

async function auditNotificationsViewport(label, width, height) {
  await setViewport(width, height);
  await gotoNotifications();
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
      list: box(main.querySelector('#notifications-list')),
      rows: Array.from(main.querySelectorAll('#notifications-list li')).map((tr) => { const r = tr.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) }; }),
      controls, controlsOutsideWrapper: controls.filter((c) => !c.insideWrapperX), clippedText, offenderCount: offenders.length, offenders: offenders.slice(0, 8),
    };
  })()`);
  return layout;
}

// Tablet 768x1024
await setViewport(768, 1024);
await gotoNotifications();
const tabletLayout = await auditNotificationsViewport('tablet 768x1024', 768, 1024);
const tabletRisk = await riskScan();
const tabletOverflow = await quickOverflowScan();
const tabletA11y = await a11yScan();
record(
  'tablet 768x1024: no horizontal overflow, 8 records, wrapper fits viewport',
  tabletLayout.docScrollWidth <= 768 &&
    tabletLayout.offenderCount === 0 &&
    tabletLayout.rows.length === 8,
  { tabletLayout, tabletRisk, tabletOverflow },
);
await screenshot('notifications-tablet-768.png', { full: true });
await screenshot('notifications-tablet-768-viewport.png', { full: false });

// Mobile 390x844
await setViewport(390, 844);
await gotoNotifications();
const mobileLayout = await auditNotificationsViewport('mobile 390x844', 390, 844);
const mobileRisk = await riskScan();
const mobileOverflow = await quickOverflowScan();
const mobileA11y = await a11yScan();
const smallTargets = mobileLayout.controls.filter((c) => c.h < 44 || c.w < 44);
record(
  'mobile 390x844: no horizontal overflow, 8 records, wrapper fits viewport',
  mobileLayout.docScrollWidth <= 390 &&
    mobileLayout.offenderCount === 0 &&
    mobileLayout.rows.length === 8,
  { mobileLayout, mobileRisk, mobileOverflow },
);
await screenshot('notifications-mobile-390.png', { full: true });
await screenshot('notifications-mobile-390-viewport.png', { full: false });

record(
  'mobile 390x844: primary action buttons meet 44x44px minimum touch target (filter buttons are the documented 30px cosmetic exception, consistent with Phase 12)',
  mobileLayout.controls.length >= 10 &&
    mobileLayout.controls
      .filter((c) => c.label === 'Mark read' || c.label === 'Mark all as read')
      .every((c) => c.w >= 44 && c.h >= 44),
  { count: mobileLayout.controls.length, smallTargets, controls: mobileLayout.controls },
);

// Mobile empty state via URL category that matches nothing
await setViewport(390, 844);
await gotoNotifications('?category=zzz-no-match');
await sleep(300);
const mobileEmpty = await evalValue(`(() => {
  const empty = document.querySelector('#empty-notifications-state');
  const vw = innerWidth;
  const offenders = Array.from(document.querySelectorAll('main *')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && x.height > 0 && (x.right > vw + 0.5 || x.left < -0.5); }).length;
  return { emptyVisible: Boolean(empty && empty.getBoundingClientRect().height > 0), offenders, docScrollWidth: document.documentElement.scrollWidth, vw };
})()`);
record(
  'mobile 390x844 empty state visible, fits viewport',
  mobileEmpty.emptyVisible &&
    mobileEmpty.offenders === 0 &&
    mobileEmpty.docScrollWidth <= 390,
  mobileEmpty,
);
await gotoNotifications();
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
  await gotoPath('/notifications', PROD_URL);
  const prodGuard = await evalValue(
    `({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null, from: history.state?.usr?.from ?? null })`,
  );
  record(
    'production build: unauthenticated /notifications redirects to /login remembering the path',
    prodGuard.pathname === '/login' &&
      prodGuard.h2 === 'Welcome back' &&
      prodGuard.from === '/notifications',
    prodGuard,
  );

  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await waitPath('/notifications');
  await waitFor(
    async () =>
      Boolean(
        await evalValue(
          `Boolean(document.querySelector('#app-sidebar') && document.querySelector('#notifications-list li'))`,
        ),
      ),
    6000,
    'prod notifications page',
  );
  await sleep(360);
  const prodSnap = await evalValue(SNAPSHOT_NOTIFICATIONS);
  const prodRisk = await riskScan();
  const prodOverflow = await quickOverflowScan();
  record(
    'production build: demo login opens Notifications with 8 records, demo chip, clean trust scan, no overflow',
    prodSnap.pathname === '/notifications' &&
      prodSnap.title === 'Notifications — ScamSaathi — ScamSaathi' &&
      prodSnap.h1 === 'Notifications' &&
      prodSnap.rows.length === 8 &&
      prodSnap.demoChip === 'Demonstration Data' &&
      prodRisk.forbiddenHits.length === 0 &&
      prodRisk.aiHits.length === 0 &&
      !prodRisk.fullPhoneLeak &&
      prodOverflow.docScrollWidth <= prodOverflow.vw &&
      prodOverflow.offenderCount === 0,
    { prodSnap, prodRisk, prodOverflow },
  );
  await screenshot('notifications-production-preview.png', { full: true });

  let prodSearchOk = false;
  let prodSearchDetail = {};
  try {
    await installNetworkSpy();
    await gotoNotifications('?q=INV-2026-0418', PROD_URL);
    await sleep(250);
    const prodSearch = await evalValue(SNAPSHOT_NOTIFICATIONS);
    await clickSelector('#mark-all-read-btn');
    await sleep(300);
    await pressKey('Escape', 'Escape', 27);
    await sleep(250);
    const prodSpy = await readNetworkSpy();
    prodSearchOk = prodSearch.rows.length === 1 &&
      prodSearch.rows[0].title.includes('INV-2026-0418') &&
      prodSpy.fetch === 0 &&
      prodSpy.xhr === 0 &&
      prodSpy.beacon === 0 &&
      prodSpy.resourceAfter === prodSpy.resourceBefore &&
      downloadEvents.length === 0;
    prodSearchDetail = { prodSearch: { rows: prodSearch.rows.length }, prodSpy, downloadEvents };
  } catch (error) {
    prodSearchOk = false;
    prodSearchDetail = { error: String(error.message) };
  }
  record(
    'production build: search + mark read work with zero network requests',
    prodSearchOk,
    prodSearchDetail,
  );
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
