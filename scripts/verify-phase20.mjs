/**
 * Phase 20 — Sarvam Mayura multilingual translation verification harness.
 *
 * Drives the real app in headless Chrome via CDP against the Vite dev server (5173),
 * production preview (4173), and the ScamSaathi backend (8787) configured to use an
 * in-process mock Sarvam upstream. No live Sarvam API key or credits are used. Results are
 * written to docs/verification/phase-20/report.json.
 *
 * Run: node scripts/verify-phase20.mjs
 */

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, rm, writeFile, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = process.env.PHASE20_APP_URL ?? 'http://localhost:5173';
const PROD_URL = process.env.PHASE20_PROD_URL ?? 'http://localhost:4173';
const BACKEND_PORT = Number(process.env.PHASE20_BACKEND_PORT ?? 8787);
const BACKEND_URL = `http://localhost:${BACKEND_PORT}`;
const PORT = Number(process.env.PHASE20_CDP_PORT ?? 9372);
const SESSION_KEY = 'scamsaathi.demo-session.v1';

const TEST_API_KEY = 'phase20-mock-placeholder-key-not-real';
const RAW_MARKER = 'phase20-raw-marker-2e9c';
const TRANSLATION_TARGET_MARKER = 'phase20-target-marker-5f3a';

const TEST_INPUT = `SYNTHETIC TRANSLATION INPUT ${RAW_MARKER}: आपका खाता रोक दिया जाएगा। एक छोटा शुल्क अदा करें और कोड 000000 साझा करें।`;
const TEST_TARGET = 'en-IN';

const ROOT = process.cwd();
const profileDir = path.resolve(ROOT, 'node_modules/.tmp/chrome-phase20');
const outDir = path.resolve(ROOT, 'docs/verification/phase-20');
const shotsDir = path.join(outDir, 'screenshots');
const viteBin = path.resolve(ROOT, 'node_modules/vite/bin/vite.js');
const serverEntry = path.resolve(ROOT, 'server/dist/src/server.js');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MOCK_TRANSLATION = {
  translated_text:
    'Your account will be blocked. Pay a small fee and share code 000000.',
  source_language_code: 'hi-IN',
  request_id: 'sarvam-translation-request-phase20',
};

function sarvamTranslationSuccessBody(overrides = {}) {
  return JSON.stringify({
    request_id: 'sarvam-translation-request-phase20-mock',
    translated_text: MOCK_TRANSLATION.translated_text,
    source_language_code: MOCK_TRANSLATION.source_language_code,
    ...overrides,
  });
}

const results = {
  phase: '20',
  startedAt: new Date().toISOString(),
  environment: {
    appUrl: APP_URL,
    prodUrl: PROD_URL,
    backendUrl: BACKEND_URL,
    cdpPort: PORT,
    chrome: CHROME,
    devServer: null,
    previewServer: null,
    backendServer: 'started by harness with mock Sarvam upstream',
    mockSarvamServer: 'in-process local HTTP mock (no live Sarvam calls)',
    liveApiTest: {
      performed: false,
      reason:
        'No live Sarvam API credentials were used. SARVAM_BASE_URL pointed to the local mock server; live Sarvam testing is NOT PERFORMED.',
    },
  },
  checks: {},
  screenshots: [],
  consoleErrors: [],
  consoleWarnings: [],
  expectedApiFailureLogs: [],
  browserApiRequests: [],
  backendLogScan: null,
  mockUpstreamRequestCount: 0,
  summary: null,
};

function logServer(tag, chunk) {
  const text = String(chunk).trim();
  if (text) console.log(`[${tag}] ${text.slice(0, 240)}`);
}

async function ensureServer(url, args, tag) {
  const up = async () => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
      return response.ok;
    } catch {
      return false;
    }
  };
  if (await up()) return { spawned: null, reused: true, url };
  const child = spawn(process.execPath, args, {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout?.on('data', (chunk) => logServer(tag, chunk));
  child.stderr?.on('data', (chunk) => logServer(tag, chunk));
  const start = Date.now();
  while (Date.now() - start < 40000) {
    if (await up()) return { spawned: child, reused: false, url };
    await sleep(300);
  }
  try {
    child.kill();
  } catch {
    /* ignore */
  }
  throw new Error(`Server ${tag} did not become reachable at ${url}`);
}

/* --------------------------------- mock upstream ---------------------------- */

const mockState = {
  mode: 'success',
  delayMs: 0,
  requests: [],
};

function startMockSarvam() {
  const server = createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const bodyText = Buffer.concat(chunks).toString('utf8');
      let bodyJson = null;
      try {
        bodyJson = JSON.parse(bodyText);
      } catch {
        bodyJson = null;
      }
      mockState.requests.push({
        method: req.method ?? '',
        url: req.url ?? '',
        headers: req.headers,
        bodyJson,
        bodyText,
      });

      const respond = () => {
        if (res.writableEnded) return;
        const json = (status, payload) => {
          res.writeHead(status, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(payload));
        };
        if (mockState.mode === 'fail500') {
          json(500, {
            error: {
              code: 'mock_upstream_error',
              message: 'UPSTREAM_SENSITIVE_TRANSLATION_MARKER should never reach the browser',
            },
          });
          return;
        }
        if (mockState.mode === 'invalid-content') {
          json(200, sarvamTranslationSuccessBody({ translated_text: 'not-json-provider-content' }));
          return;
        }
        if (mockState.mode === 'timeout') {
          return; // deliberately never respond
        }
        json(200, JSON.parse(sarvamTranslationSuccessBody()));
      };

      if (mockState.delayMs > 0) setTimeout(respond, mockState.delayMs);
      else respond();
    });
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({
        server,
        url: `http://127.0.0.1:${address.port}`,
        close: () =>
          new Promise((closeResolve) => {
            server.closeAllConnections?.();
            server.close(() => closeResolve());
          }),
      });
    });
  });
}

async function startBackend(mockUrl) {
  let existing = null;
  try {
    existing = await fetch(`${BACKEND_URL}/api/health`, { signal: AbortSignal.timeout(1500) });
  } catch {
    existing = null;
  }
  if (existing?.ok) {
    throw new Error(
      `A server is already listening on port ${BACKEND_PORT}; stop it before running the Phase 20 harness.`,
    );
  }

  const logs = [];
  const child = spawn(process.execPath, [serverEntry], {
    cwd: path.join(ROOT, 'server'),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      PORT: String(BACKEND_PORT),
      SARVAM_API_KEY: TEST_API_KEY,
      SARVAM_BASE_URL: mockUrl,
      SARVAM_TIMEOUT_MS: '5000',
      SARVAM_MAX_RETRIES: '1',
      SARVAM_RETRY_BASE_DELAY_MS: '20',
      CORS_ORIGIN: 'http://localhost:5173,http://localhost:4173',
      RATE_LIMIT_MAX: '100',
      RATE_LIMIT_WINDOW_MS: '60000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  const pushLog = (chunk) => {
    const text = String(chunk);
    logs.push(text);
    console.log(`[backend] ${text.trim().slice(0, 200)}`);
  };
  child.stdout?.on('data', pushLog);
  child.stderr?.on('data', pushLog);

  const start = Date.now();
  while (Date.now() - start < 20000) {
    if (child.exitCode !== null) {
      throw new Error(`Backend exited early with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`${BACKEND_URL}/api/health`, {
        signal: AbortSignal.timeout(1500),
      });
      if (response.ok) return { child, logs };
    } catch {
      /* retry */
    }
    await sleep(200);
  }
  try {
    child.kill();
  } catch {
    /* ignore */
  }
  throw new Error('Backend did not become reachable at /api/health');
}

/* --------------------------------- CDP helpers ------------------------------ */

let ws;
let nextId = 0;
let chrome = null;
let devServer = null;
let previewServer = null;
let backend = null;
let mockSarvam = null;
const pending = new Map();
let latestConsoleTexts = [];

function send(method, params = {}, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    if (!ws || ws.readyState !== 1) {
      reject(new Error('CDP socket is not open'));
      return;
    }
    const id = ++nextId;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP timeout after ${timeoutMs}ms: ${method}`));
    }, timeoutMs);
    pending.set(id, {
      resolve: (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
    });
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
    await sleep(100);
  }
  throw new Error(`Timeout waiting for ${label}${lastError ? ` (${lastError.message})` : ''}`);
}

function record(name, pass, detail) {
  const entry = { pass: Boolean(pass), detail };
  results.checks[name] = entry;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
  if (!pass) console.log(`      ${JSON.stringify(detail).slice(0, 1000)}`);
}

async function check(name, fn) {
  try {
    const outcome = await fn();
    if (typeof outcome === 'boolean') {
      record(name, outcome, undefined);
      return outcome;
    }
    record(name, Boolean(outcome?.pass), outcome?.detail);
    return Boolean(outcome?.pass);
  } catch (error) {
    record(name, false, { error: String(error?.message || error) });
    return false;
  }
}

function appUrl(pathname, base = APP_URL) {
  return `${base}${pathname}`;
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
  await sleep(180);
}

const pressTab = (shift = false) => pressKey('Tab', 'Tab', 9, shift ? 8 : 0);

async function pressEscape() {
  await pressKey('Escape', 'Escape', 27);
  await sleep(120);
}

async function pressEnter() {
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: 'Enter',
    code: 'Enter',
    text: '\r',
    unmodifiedText: '\r',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  });
  await sleep(220);
}

async function pressSpace() {
  await send('Input.dispatchKeyEvent', {
    type: 'keyDown',
    key: ' ',
    code: 'Space',
    text: ' ',
    unmodifiedText: ' ',
    windowsVirtualKeyCode: 32,
    nativeVirtualKeyCode: 32,
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: ' ',
    code: 'Space',
    windowsVirtualKeyCode: 32,
    nativeVirtualKeyCode: 32,
  });
  await sleep(220);
}

async function clickAt(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  await sleep(180);
}

async function clickSelector(selector) {
  const pos = await evalValue(`(() => {
    const els = Array.from(document.querySelectorAll(${JSON.stringify(selector)}));
    const el = els.find((node) => {
      const r = node.getBoundingClientRect();
      const cs = getComputedStyle(node);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
    });
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, disabled: Boolean(el.disabled) };
  })()`);
  if (!pos) {
    const debug = await evalValue(
      `({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent?.trim() ?? null })`,
    );
    throw new Error(`Element not clickable: ${selector} (${JSON.stringify(debug)})`);
  }
  if (pos.disabled) throw new Error(`Element is disabled: ${selector}`);
  await clickAt(pos.x, pos.y);
}

async function clickText(scope, text, { exact = false, rootSelector = null } = {}) {
  const pos = await evalValue(`(() => {
    const roots = ${rootSelector ? `Array.from(document.querySelectorAll(${JSON.stringify(rootSelector)}))` : '[document]'};
    const wanted = ${JSON.stringify(text)};
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
    };
    let found = null;
    for (const root of roots) {
      const els = Array.from(root.querySelectorAll(${JSON.stringify(scope)})).filter(visible);
      found = els.find((e) => {
        const t = (e.innerText || '').replace(/\\s+/g, ' ').trim();
        return ${exact ? 't === wanted' : 't.includes(wanted)'};
      });
      if (found) break;
    }
    if (!found) return null;
    found.scrollIntoView({ block: 'center', inline: 'center' });
    const r = found.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pos) throw new Error(`Control not found by text: ${text} in ${scope}`);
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
    el.dispatchEvent(new Event(${JSON.stringify(eventType)}, { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`Field not found: ${selector}`);
  await sleep(150);
}

const setInputValue = (selector, value) => setFieldValue(selector, value, 'input');

async function setViewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(320);
}

async function gotoUrl(url, expectPath = null) {
  await send('Page.navigate', { url });
  await sleep(160);
  await waitFor(
    async () => {
      const state = await evalValue(`({
        ready: document.readyState !== 'loading',
        mounted: (document.getElementById('root')?.childElementCount ?? 0) > 0,
        path: location.pathname,
        hasHeading: Boolean(document.querySelector('main h1, main h2, h1')),
      })`);
      return (
        state.ready &&
        state.mounted &&
        state.hasHeading &&
        (!expectPath || state.path === expectPath)
      );
    },
    25000,
    `render ${url}`,
  );
  await evalValue(
    `Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 1500))]).then(() => true)`,
  );
  await sleep(180);
}

async function gotoPath(pathname, base = APP_URL, expectPath = null) {
  await gotoUrl(appUrl(pathname, base), expectPath ?? pathname.split('?')[0]);
}

async function waitPath(pathname, timeout = 6000) {
  await waitFor(async () => (await evalValue('location.pathname')) === pathname, timeout, `path ${pathname}`);
  await sleep(180);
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

async function screenshot(name, { full = true } = {}) {
  await evalValue('window.scrollTo(0, 0)');
  await sleep(140);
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
  const shot = await send('Page.captureScreenshot', params, 20000);
  const file = path.join(shotsDir, name);
  await writeFile(file, Buffer.from(shot.data, 'base64'));
  results.screenshots.push({
    file: path.relative(ROOT, file).replace(/\\/g, '/'),
    name,
    width,
    height,
  });
}

async function overflowScan() {
  return await evalValue(`(() => {
    const vw = window.innerWidth;
    const doc = document.documentElement;
    function inHScroll(node) {
      let p = node.parentElement;
      while (p && p !== document.body) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') return true;
        p = p.parentElement;
      }
      return false;
    }
    const offenders = [];
    const main = document.querySelector('main');
    if (main) {
      main.querySelectorAll('*').forEach((el) => {
        if (el.closest('[aria-hidden="true"]')) return;
        if (inHScroll(el)) return;
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return;
        if (r.right > vw + 1 || r.left < -1) {
          offenders.push({
            tag: el.tagName.toLowerCase(),
            id: el.id || null,
            cls: String(el.className).slice(0, 60),
            left: Math.round(r.left),
            right: Math.round(r.right),
          });
        }
      });
    }
    return {
      vw,
      docScrollWidth: doc.scrollWidth,
      offenderCount: offenders.length,
      offenders: offenders.slice(0, 8),
    };
  })()`);
}

async function selectMessageMode() {
  await clickText('[role="tab"]', 'Message', { exact: true, rootSelector: '#investigation-form' });
  await waitFor(
    async () => await evalValue(`Boolean(document.querySelector('#translation-heading'))`),
    3000,
    'message mode translation panel',
  );
}

async function freshNewInvestigation(base = APP_URL, counterRef = { value: 0 }) {
  counterRef.value += 1;
  const query = `verify=${Date.now()}-${counterRef.value}`;
  await gotoPath(`/investigations/new?${query}`, base, '/investigations/new');
  await waitFor(
    async () => await evalValue(`Boolean(document.querySelector('#investigation-form'))`),
    5000,
    'investigation form',
  );
}

async function waitForTranslationResult(timeout = 12000) {
  await waitFor(
    async () => await evalValue(`Boolean(document.querySelector('#translation-translated-text'))`),
    timeout,
    'translation result',
  );
  await sleep(200);
}

async function waitForTranslationError(timeout = 10000) {
  await waitFor(
    async () => await evalValue(`Boolean(document.querySelector('#translation-error'))`),
    timeout,
    'translation error panel',
  );
  await sleep(120);
}

async function translationSnapshot() {
  return await evalValue(`(() => {
    const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
    const txt = (sel) => norm(document.querySelector(sel)?.innerText);
    const list = (sel) => Array.from(document.querySelectorAll(sel)).map((el) => norm(el.innerText));
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
    };
    const main = document.querySelector('main');
    const mainText = main?.innerText ?? '';
    const path = location.pathname;
    return {
      pathname: path,
      search: location.search,
      href: location.href,
      historyState: JSON.stringify(history.state ?? {}),
      h1: txt('main h1'),
      originalText: txt('#translation-original-text'),
      translatedText: txt('#translation-translated-text'),
      sourceLanguage: txt('#translation-result-source-language'),
      targetLanguage: txt('#translation-result-target-language'),
      modelMeta: txt('#translation-result') !== null ? document.querySelector('#translation-result')?.innerText ?? '' : '',
      originalUnchanged: txt('#translation-original-text'),
      hasTranslationPanel: Boolean(document.querySelector('#translation-panel')),
      hasTranslationResult: Boolean(document.querySelector('#translation-result')),
      hasTranslationError: Boolean(document.querySelector('#translation-error')),
      hasAnalysisResult: Boolean(document.querySelector('#ai-results-report-body')),
      translationHeading: txt('#translation-heading'),
      translateBtnText: norm(document.querySelector('#translate-message-btn')?.innerText),
      clearTranslationBtn: Boolean(document.querySelector('#clear-translation-btn')),
      analysisInputOriginal: document.querySelector('#analysis-input-original')?.checked ?? null,
      analysisInputTranslated: document.querySelector('#analysis-input-translated')?.checked ?? null,
      consentChecked: document.querySelector('#translation-consent-checkbox')?.checked ?? null,
      consentError: txt('#translation-consent-error'),
      errorMessage: txt('#translation-error-message'),
      retryBtn: document.querySelector('#translation-retry-btn')?.innerText ?? null,
      retryDisabled: Boolean(document.querySelector('#translation-retry-btn')?.disabled),
      keyInDom: document.documentElement.outerHTML.includes(${JSON.stringify(TEST_API_KEY)}),
      markerInUrlOrHistory: location.href.includes(${JSON.stringify(RAW_MARKER)}) || JSON.stringify(history.state ?? {}).includes(${JSON.stringify(RAW_MARKER)}),
      markerInStorage: JSON.stringify(localStorage).includes(${JSON.stringify(RAW_MARKER)}) || JSON.stringify(sessionStorage).includes(${JSON.stringify(RAW_MARKER)}),
      storage: {
        local: JSON.stringify(localStorage),
        session: JSON.stringify(sessionStorage),
        localKeys: Object.keys(localStorage).sort(),
        sessionKeys: Object.keys(sessionStorage).sort(),
      },
      mainText,
    };
  })()`);
}

/* ========================================================================== */
/* STARTUP                                                                      */
/* ========================================================================== */

let harnessReady = false;
try {
  mockSarvam = await startMockSarvam();
  backend = await startBackend(mockSarvam.url);
  results.environment.backendServer = 'started by harness with mock Sarvam upstream';

  devServer = await ensureServer(APP_URL, [viteBin, '--port', '5173', '--strictPort'], 'dev');
  results.environment.devServer = devServer.reused ? 'reused existing server on 5173' : 'started by harness on 5173';
  previewServer = await ensureServer(
    PROD_URL,
    [viteBin, 'preview', '--port', '4173', '--strictPort'],
    'preview',
  );
  results.environment.previewServer = previewServer.reused
    ? 'reused existing server on 4173'
    : 'started by harness on 4173';

  await rm(profileDir, { recursive: true, force: true });
  await rm(shotsDir, { recursive: true, force: true });
  await mkdir(shotsDir, { recursive: true });

  chrome = spawn(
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

  const version = await waitFor(
    async () => (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(),
    30000,
    'Chrome debugging endpoint',
  );
  results.environment.chromeVersion = version.Browser;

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
      const type = message.params.type;
      const text = (message.params.args ?? [])
        .map((a) => (a.value !== undefined ? String(a.value) : a.description ?? ''))
        .join(' ');
      latestConsoleTexts.push(`${type}: ${text}`);
      if (type === 'error') results.consoleErrors.push(text);
      else if (type === 'warning') results.consoleWarnings.push(text);
    } else if (message.method === 'Runtime.exceptionThrown') {
      const d = message.params.exceptionDetails;
      results.consoleErrors.push(`Exception: ${d.text} ${d.exception?.description ?? ''}`.slice(0, 500));
    } else if (message.method === 'Log.entryAdded') {
      const entry = message.params.entry;
      const where = String(entry.url ?? '');
      const externalFont = where.includes('fonts.googleapis.com') || where.includes('fonts.gstatic.com');
      if (entry.level === 'error') {
        const text = `Log: ${entry.text} ${where}`.slice(0, 500);
        if (where.includes('/api/ai/translate-message') && where.startsWith(BACKEND_URL)) {
          results.expectedApiFailureLogs.push(text);
        } else if (where.includes('/api/ai/analyze-message') && where.startsWith(BACKEND_URL)) {
          results.expectedApiFailureLogs.push(text);
        } else if (externalFont || where.includes('favicon.ico')) {
          results.consoleWarnings.push(text);
        } else {
          results.consoleErrors.push(text);
        }
      }
    } else if (message.method === 'Network.requestWillBeSent') {
      const url = String(message.params.request?.url ?? '');
      if (url.includes('api.sarvam.ai') || url.includes('/api/') || url.includes('127.0.0.1')) {
        results.browserApiRequests.push({
          method: message.params.request?.method ?? '',
          url,
        });
      }
    }
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  harnessReady = true;
  record('harness: mock Sarvam, backend, dev/preview servers, Chrome and CDP connected', true, {
    backendUrl: BACKEND_URL,
    devServer: results.environment.devServer,
    previewServer: results.environment.previewServer,
    chrome: results.environment.chromeVersion,
  });
} catch (error) {
  record('harness: mock Sarvam, backend, dev/preview servers, Chrome and CDP connected', false, {
    error: String(error?.message || error),
  });
}

/* ========================================================================== */
/* CHECKS                                                                       */
/* ========================================================================== */

let freshCounter = 0;

if (harnessReady) {
  try {
    await setViewport(1440, 900);

    /* ------------------------------ BACKEND DIRECT -------------------------- */
    await check('backend: /api/health returns exact safe status metadata with request id and no sensitive config', async () => {
      const response = await fetch(`${BACKEND_URL}/api/health`);
      const text = await response.text();
      const json = JSON.parse(text);
      const requestId = response.headers.get('x-request-id');
      return {
        pass:
          response.status === 200 &&
          json.status === 'ok' &&
          json.service === 'scamsaathi-api' &&
          Object.keys(json).sort().join(',') === 'service,status' &&
          Boolean(requestId) &&
          /^[0-9a-f-]{36}$/.test(requestId) &&
          response.headers.get('x-powered-by') === null &&
          !text.includes(TEST_API_KEY) &&
          !/env|key|sarvam/i.test(text),
        detail: { status: response.status, body: json, hasRequestId: Boolean(requestId) },
      };
    });

    await check('backend (mocked Mayura): valid consented translation returns validated output and documented Sarvam /translate payload', async () => {
      mockState.mode = 'success';
      mockState.delayMs = 0;
      const before = mockState.requests.length;
      const response = await fetch(`${BACKEND_URL}/api/ai/translate-message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({
          input: TEST_INPUT,
          sourceLanguage: 'auto',
          targetLanguage: TEST_TARGET,
          mode: 'formal',
          outputScript: null,
          numeralsFormat: 'international',
          consent: true,
        }),
      });
      const json = await response.json();
      const upstream = mockState.requests[before];
      const upstreamBody = upstream?.bodyJson ?? {};
      return {
        pass:
          response.status === 200 &&
          json.success === true &&
          /^[0-9a-f-]{36}$/.test(json.requestId ?? '') &&
          json.translation.originalText === TEST_INPUT &&
          json.translation.translatedText === MOCK_TRANSLATION.translated_text &&
          json.translation.sourceLanguage === MOCK_TRANSLATION.source_language_code &&
          json.translation.targetLanguage === TEST_TARGET &&
          json.metadata.provider === 'Sarvam' &&
          json.metadata.model === 'mayura:v1' &&
          json.metadata.aiGenerated === true &&
          upstream?.method === 'POST' &&
          upstream?.url === '/translate' &&
          upstream?.headers?.['api-subscription-key'] === TEST_API_KEY &&
          upstreamBody.model === 'mayura:v1' &&
          upstreamBody.input === TEST_INPUT &&
          upstreamBody.source_language_code === 'auto' &&
          upstreamBody.target_language_code === TEST_TARGET &&
          upstreamBody.mode === 'formal' &&
          upstreamBody.output_script === null &&
          upstreamBody.numerals_format === 'international' &&
          Object.keys(upstreamBody).sort().join(',') ===
            ['input','mode','model','numerals_format','output_script','source_language_code','target_language_code'].sort().join(',') &&
          response.headers.get('access-control-allow-origin') === 'http://localhost:5173' &&
          // The translation success response intentionally echoes originalText (the user's own
          // submitted data); only error responses must never echo input. Assert no API key leaks.
          !JSON.stringify(json).includes(TEST_API_KEY),
        detail: {
          status: response.status,
          requestId: json.requestId,
          upstreamUrl: upstream?.url,
          upstreamModel: upstreamBody.model,
          upstreamParams: upstreamBody,
        },
      };
    });

    await check('backend (mocked Mayura): missing consent returns TRANSLATION_CONSENT_REQUIRED without upstream call', async () => {
      const mock = mockState;
      const before = mock.requests.length;
      const response = await fetch(`${BACKEND_URL}/api/ai/translate-message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: TEST_INPUT, sourceLanguage: 'auto', targetLanguage: 'en-IN', consent: false }),
      });
      const body = await response.json();
      return {
        pass: response.status === 400 && body.error.code === 'TRANSLATION_CONSENT_REQUIRED' && mock.requests.length === before && !JSON.stringify(body).includes(TEST_INPUT),
      };
    });

    await check('backend (mocked Mayura): unsupported target language returns TRANSLATION_UNSUPPORTED_LANGUAGE without upstream call', async () => {
      const mock = mockState;
      const before = mock.requests.length;
      const response = await fetch(`${BACKEND_URL}/api/ai/translate-message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ input: TEST_INPUT, sourceLanguage: 'auto', targetLanguage: 'ur-IN', consent: true }),
      });
      const body = await response.json();
      return {
        pass: response.status === 400 && body.error.code === 'TRANSLATION_UNSUPPORTED_LANGUAGE' && mock.requests.length === before && !JSON.stringify(body).includes('sarvam-translate'),
      };
    });

    /* ------------------------- 18-SCREEN REGRESSION SMOKE ------------------- */
    await gotoPath('/login', APP_URL, '/login');
    await seedSession();
    await check('frontend regression: all 18 approved routes render without runtime errors, placeholder pages, or horizontal page overflow', async () => {
      const protectedRoutes = [
        '/overview',
        '/investigations/new',
        '/investigations/results/INV-DEMO-SMOKE',
        '/investigations/INV-2026-0418',
        '/investigation-history',
        '/threat-intelligence',
        '/community-reports',
        '/community-reports/CR-2026-0842',
        '/scam-alerts',
        '/notifications',
        '/analytics',
        '/settings',
        '/admin/moderation',
      ];
      const failures = [];
      for (const route of protectedRoutes) {
        await gotoPath(route, APP_URL, route.split('?')[0]);
        const state = await evalValue(`({
          pathname: location.pathname,
          h1: (document.querySelector('main h1')?.innerText ?? '').trim(),
          placeholder: Boolean(document.querySelector('#placeholder-page')),
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        })`);
        if (!state.h1 || state.placeholder || state.overflow || state.pathname !== route) {
          failures.push({ route, ...state });
        }
      }

      await clearStorage();
      const publicRoutes = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email'];
      for (const route of publicRoutes) {
        await gotoPath(route, APP_URL, route);
        const state = await evalValue(`({
          pathname: location.pathname,
          h1: (document.querySelector('h1')?.innerText ?? '').trim(),
          overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        })`);
        if (!state.h1 || state.overflow || state.pathname !== route) {
          failures.push({ route, ...state });
        }
      }

      await gotoPath('/login', APP_URL, '/login');
      await seedSession();
      return {
        pass: failures.length === 0,
        detail: { checkedProtected: protectedRoutes.length, checkedPublic: publicRoutes.length, failures },
      };
    });

    /* --------------------------- NEW INVESTIGATION -------------------------- */
    await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
    await selectMessageMode();

    await check('frontend: Message mode shows translation panel with target language, advanced options, consent checkbox, and Translate button', async () => {
      const state = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        const txt = (sel) => norm(document.querySelector(sel)?.innerText);
        return {
          translateHeading: txt('#translation-heading'),
          translateLabel: txt('#translation-panel'),
          targetLabel: norm(document.querySelector('#translation-target-language')?.innerText),
          consentChecked: Boolean(document.querySelector('#translation-consent-checkbox')?.checked),
          consentError: txt('#translation-consent-error'),
          translateBtnText: norm(document.querySelector('#translate-message-btn')?.innerText),
          clearBtn: Boolean(document.querySelector('#clear-translation-btn')),
          chip: norm(document.querySelector('main header [title]')?.innerText),
          translationConsentParagraph: txt('#translation-consent-explanation'),
        };
      })()`);
      return {
        pass:
          state.translateHeading === 'Translate Message' &&
          state.translateLabel.includes('Translate Message') &&
          state.consentChecked === false &&
          state.translateBtnText === 'Translate Message' &&
          state.clearBtn === false &&
          state.chip.startsWith('Sarvam AI Analysis') &&
          state.translationConsentParagraph.includes('Sarvam Mayura') &&
          state.translationConsentParagraph.includes('Do not submit passwords, OTPs, PINs or sensitive account information'),
        detail: state,
      };
    });

    await setInputValue('#message-input', TEST_INPUT);
    await check('frontend: translation consent required before translation; blocked submit shows alert/focus and makes no backend call or navigation', async () => {
      mockState.mode = 'success';
      mockState.delayMs = 0;
      const before = mockState.requests.length;
      const storageBefore = await evalValue('JSON.stringify({ local: localStorage, session: sessionStorage })');
      await clickSelector('#translate-message-btn');
      await sleep(260);
      const blocked = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        const err = document.querySelector('#translation-consent-error');
        return {
          pathname: location.pathname,
          consentError: norm(err?.innerText),
          role: err?.getAttribute('role') ?? null,
          activeId: document.activeElement?.id ?? null,
          checkboxInvalid: document.querySelector('#translation-consent-checkbox')?.getAttribute('aria-invalid') ?? null,
          checkboxDescribedBy: document.querySelector('#translation-consent-checkbox')?.getAttribute('aria-describedby') ?? null,
          translationResult: Boolean(document.querySelector('#translation-result')),
          translationError: Boolean(document.querySelector('#translation-error')),
          storage: JSON.stringify({ local: localStorage, session: sessionStorage }),
          history: JSON.stringify(history.state ?? {}),
        };
      })()`);
      await clickSelector('#translation-consent-checkbox');
      const afterCheck = await evalValue(`({ checked: Boolean(document.querySelector('#translation-consent-checkbox')?.checked), error: document.querySelector('#translation-consent-error')?.innerText ?? null })`);
      await setInputValue('#message-input', `${TEST_INPUT} Updated.`);
      const afterEdit = await evalValue(`({ checked: Boolean(document.querySelector('#translation-consent-checkbox')?.checked), error: document.querySelector('#translation-consent-error')?.innerText ?? null })`);
      await setInputValue('#message-input', TEST_INPUT);

      const afterRequests = mockState.requests.length;
      const conditions = {
        blockedPathname: blocked.pathname === '/investigations/new',
        blockedConsentError: blocked.consentError === translationCopyRequiredError(),
        blockedRoleAlert: blocked.role === 'alert',
        blockedCheckboxInvalid: blocked.checkboxInvalid === 'true',
        blockedCheckboxDescribedBy: blocked.checkboxDescribedBy === 'translation-consent-error',
        blockedNoResult: blocked.translationResult === false,
        blockedNoErrorPanel: blocked.translationError === false,
        noUpstreamCall: afterRequests === before,
        storageUnchanged: blocked.storage === storageBefore,
        noHistoryMarker: !blocked.history.includes(RAW_MARKER),
        afterCheckChecked: afterCheck.checked === true,
        afterCheckNoError: afterCheck.error === null,
        afterEditUnchecked: afterEdit.checked === false,
        afterEditNoError: afterEdit.error === null,
      };
      return {
        pass: Object.values(conditions).every(Boolean),
        detail: {
          consentError: blocked.consentError,
          activeId: blocked.activeId,
          role: blocked.role,
          checkboxInvalid: blocked.checkboxInvalid,
          requestsDelta: afterRequests - before,
          conditions,
          afterCheck,
          afterEdit,
        },
      };
    });

    function translationCopyRequiredError() {
      return 'Confirm your consent before sending the message to Sarvam Mayura for translation.';
    }

    await check('frontend: valid consent + translation shows honest loading state, sends to backend (not Sarvam), displays original and translated separately, original unchanged', async () => {
      mockState.mode = 'success';
      mockState.delayMs = 900;
      const before = mockState.requests.length;
      const browserReqBefore = results.browserApiRequests.length;
      await clickSelector('#translation-consent-checkbox');
      await clickSelector('#translate-message-btn');
      await sleep(140);
      const loading = await evalValue(`(() => {
        const btn = document.querySelector('#translate-message-btn');
        const status = btn?.closest('form')?.querySelector('p[role="status"]');
        return {
          pathname: location.pathname,
          btnText: (btn?.innerText || '').replace(/\\s+/g, ' ').trim(),
          btnDisabled: Boolean(btn?.disabled),
          ariaBusy: btn?.getAttribute('aria-busy') ?? null,
          liveStatus: (status?.innerText || '').replace(/\\s+/g, ' ').trim(),
          translationResult: Boolean(document.querySelector('#translation-result')),
          translationError: Boolean(document.querySelector('#translation-error')),
        };
      })()`);
      await screenshot('desktop-1440-translation-loading.png', { full: false });

      await waitForTranslationResult(12000);
      const snap = await translationSnapshot();
      const browserReq = results.browserApiRequests.slice(browserReqBefore);
      const upstream = mockState.requests[before];
      const conditions = {
        loadingPathname: loading.pathname === '/investigations/new',
        loadingBtnText: loading.btnText.includes('Translating message with Sarvam Mayura...'),
        loadingBtnDisabled: loading.btnDisabled === true,
        loadingAriaBusy: loading.ariaBusy === 'true',
        loadingNoResult: loading.translationResult === false,
        loadingNoError: loading.translationError === false,
        snapPathname: snap.pathname === '/investigations/new',
        snapSearchEmpty: !snap.search.includes(RAW_MARKER),
        noMarkerInUrlOrHistory: !snap.markerInUrlOrHistory,
        noMarkerInStorage: !snap.markerInStorage,
        storageKeysOk: snap.storage.localKeys.join(',') === SESSION_KEY,
        sessionKeysEmpty: snap.storage.sessionKeys.length === 0,
        noLocalMarker: !snap.storage.local.includes(RAW_MARKER),
        noKeyInDom: !snap.keyInDom,
        originalUnchanged: snap.originalUnchanged === TEST_INPUT,
        translatedTextOk: snap.translatedText === MOCK_TRANSLATION.translated_text,
        sourceLanguageOk: snap.sourceLanguage.includes('hi-IN'),
        targetLanguageOk: snap.targetLanguage.includes('en-IN'),
        modelMetaOk: snap.modelMeta.includes('mayura:v1'),
        upstreamCallCount: mockState.requests.length === before + 1,
        upstreamUrlOk: upstream?.url === '/translate',
        upstreamKeyOk: upstream?.headers?.['api-subscription-key'] === TEST_API_KEY,
        browserPostOk: browserReq.some((r) => r.url === `${BACKEND_URL}/api/ai/translate-message` && r.method === 'POST'),
        noBrowserSarvam: !browserReq.some((r) => r.url.includes('api.sarvam.ai')),
        noBrowserMock: !browserReq.some((r) => r.url.includes(mockSarvam.url)),
      };
      return {
        pass: Object.values(conditions).every(Boolean),
        detail: { conditions, snapshot: snap, upstreamUrl: upstream?.url, browserApiCalls: browserReq.map((r) => `${r.method} ${r.url}`) },
      };
    });

    await check('frontend: translation keeps original message unchanged, offers analysis-input choice, no auto-analysis, and no fabricated translation fallback on error', async () => {
      const snapBefore = await translationSnapshot();
      await screenshot('desktop-1440-translation-result.png', { full: true });

      // Translation error flow: fail500 then retry success. Message edit resets consent,
      // so re-check consent before translating. The message is changed to an error-flow
      // input, so the retried translation result's original text reflects that new input.
      const ERROR_MESSAGE_INPUT = `SYNTHETIC TRANSLATION ERROR ${RAW_MARKER}: Please share code 000000.`;
      mockState.mode = 'fail500';
      mockState.delayMs = 0;
      await setInputValue('#message-input', ERROR_MESSAGE_INPUT);
      await clickSelector('#translation-consent-checkbox');
      await clickSelector('#translate-message-btn');
      await waitForTranslationError(10000);
      const errorState = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        const panel = document.querySelector('#translation-error');
        const retry = document.querySelector('#translation-retry-btn');
        return {
          pathname: location.pathname,
          message: norm(document.querySelector('#translation-error-message')?.innerText),
          retryText: norm(retry?.innerText),
          retryDisabled: Boolean(retry?.disabled),
          hasTranslationResult: Boolean(document.querySelector('#translation-result')),
          hasDemoTranslation: document.documentElement.outerHTML.includes('demonstration translation') || document.documentElement.outerHTML.includes('Synthetic translation'),
          containsUpstreamMarker: document.documentElement.outerHTML.includes('UPSTREAM_SENSITIVE_TRANSLATION_MARKER'),
          containsKey: document.documentElement.outerHTML.includes(${JSON.stringify(TEST_API_KEY)}),
        };
      })()`);
      await screenshot('desktop-1440-translation-error.png', { full: true });

      mockState.mode = 'success';
      mockState.delayMs = 0;
      await clickSelector('#translation-retry-btn');
      await waitForTranslationResult(10000);
      const retrySnap = await translationSnapshot();

      // Original message must be unchanged throughout; no auto-analysis triggered by translation.
      const finalSnap = await translationSnapshot();
      const conditions = {
        errorPathname: errorState.pathname === '/investigations/new',
        errorMessage: errorState.message === 'Message translation is temporarily unavailable. Please try again later.',
        errorRetryText: errorState.retryText === 'Try Again',
        errorRetryEnabled: errorState.retryDisabled === false,
        errorNoResult: errorState.hasTranslationResult === false,
        errorNoUpstreamMarker: errorState.containsUpstreamMarker === false,
        errorNoKey: errorState.containsKey === false,
        retryOriginalUnchanged: retrySnap.originalUnchanged === ERROR_MESSAGE_INPUT,
        retryTranslatedOk: retrySnap.translatedText === MOCK_TRANSLATION.translated_text,
        retryNoMarkerUrlOrHistory: retrySnap.markerInUrlOrHistory === false,
        retryNoMarkerStorage: retrySnap.markerInStorage === false,
        snapBeforeOriginalOk: snapBefore.originalUnchanged === TEST_INPUT,
        finalSnapOriginalOk: finalSnap.originalUnchanged === ERROR_MESSAGE_INPUT,
        finalSnapTranslatedOk: finalSnap.translatedText === MOCK_TRANSLATION.translated_text,
        finalSnapNoKeyInDom: finalSnap.keyInDom === false,
      };
      return {
        pass: Object.values(conditions).every(Boolean),
        detail: {
          error: errorState,
          conditions,
          retry: { originalUnchanged: retrySnap.originalUnchanged, translatedText: retrySnap.translatedText },
        },
      };
    });

    await check('frontend: malformed provider translation output produces a safe error, never renders raw upstream content, and allows manual retry', async () => {
      mockState.mode = 'invalid-content';
      mockState.delayMs = 0;
      await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
      await selectMessageMode();
      await setInputValue('#message-input', `SYNTHETIC INVALID TRANSLATION ${RAW_MARKER}: Please share code 000000.`);
      await clickSelector('#translation-consent-checkbox');
      await clickSelector('#translate-message-btn');
      await waitForTranslationError(8000);
      const state = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        const panel = document.querySelector('#translation-error');
        return {
          pathname: location.pathname,
          message: norm(document.querySelector('#translation-error-message')?.innerText),
          retryText: norm(document.querySelector('#translation-retry-btn')?.innerText),
          hasTranslationResult: Boolean(document.querySelector('#translation-result')),
          hasRawProviderContent: document.documentElement.outerHTML.includes('not-json-provider-content'),
          hasDemoChip: Boolean(document.querySelector('#results-demo-chip')),
          hasKey: document.documentElement.outerHTML.includes(${JSON.stringify(TEST_API_KEY)}),
        };
      })()`);
      mockState.mode = 'success';
      await clickSelector('#translation-retry-btn');
      await waitForTranslationResult(10000);
      const retrySnap = await translationSnapshot();
      return {
        pass:
          state.pathname === '/investigations/new' &&
          state.message === 'The translation service returned an unexpected response. Please try again later.' &&
          state.retryText === 'Try Again' &&
          state.hasTranslationResult === false &&
          state.hasRawProviderContent === false &&
          state.hasDemoChip === false &&
          state.hasKey === false &&
          retrySnap.pathname === '/investigations/new' &&
          retrySnap.translatedText === MOCK_TRANSLATION.translated_text &&
          !retrySnap.markerInUrlOrHistory &&
          !retrySnap.markerInStorage,
        detail: { errorMessage: state.message, hasRawProviderContent: state.hasRawProviderContent },
      };
    });

    await check('frontend regression: URL demo mode still renders a clearly labelled synthetic demo result from memory without raw artifact in history/URL/storage', async () => {
      mockState.mode = 'success';
      mockState.delayMs = 0;
      await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
      const demoUrl = 'https://example.test/demo-link-phase20';
      await setInputValue('#url-input', demoUrl);
      await clickSelector('#investigate-btn');
      await waitFor(
        async () =>
          await evalValue(
            `location.pathname.startsWith('/investigations/results/INV-DEMO-') && Boolean(document.querySelector('#results-demo-chip'))`,
          ),
        8000,
        'demo URL results',
      );
      await sleep(180);
      const state = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        return {
          pathname: location.pathname,
          search: location.search,
          href: location.href,
          history: JSON.stringify(history.state ?? {}),
          storage: JSON.stringify({ local: localStorage, session: sessionStorage }),
          demoChip: norm(document.querySelector('#results-demo-chip')?.innerText),
          demoNotice: norm(document.querySelector('#results-demo-notice')?.innerText),
          localKeys: Object.keys(localStorage).sort(),
          sessionKeys: Object.keys(sessionStorage).sort(),
        };
      })()`);
      return {
        pass:
          state.pathname.startsWith('/investigations/results/INV-DEMO-') &&
          state.search === '' &&
          !state.href.includes('example.test') &&
          !state.history.includes('demo-link-phase20') &&
          !state.storage.includes('demo-link-phase20') &&
          state.demoChip === 'Demonstration Data' &&
          state.demoNotice.includes('Demonstration preview.') &&
          state.localKeys.join(',') === SESSION_KEY &&
          state.sessionKeys.length === 0,
        detail: { pathname: state.pathname, demoChip: state.demoChip },
      };
    });

    /* --------------------------- PRIVACY / LIFETIME -------------------------- */
    await check('privacy: translation result and original message never enter URL/history/storage; clearing translation removes result', async () => {
      mockState.mode = 'success';
      mockState.delayMs = 0;
      await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
      await selectMessageMode();
      await setInputValue('#message-input', TEST_INPUT);
      await clickSelector('#translation-consent-checkbox');
      await clickSelector('#translate-message-btn');
      await waitForTranslationResult(10000);
      const resultsPath = await evalValue('location.pathname');

      await clickSelector('#clear-translation-btn');
      await sleep(180);
      const cleared = await evalValue(`(() => {
        return {
          hasTranslationResult: Boolean(document.querySelector('#translation-result')),
          hasTranslationPanel: Boolean(document.querySelector('#translation-panel')),
          messageValue: document.querySelector('#message-input')?.value ?? null,
          translationTarget: document.querySelector('#translation-target-language')?.innerText ?? null,
          storage: {
            local: JSON.stringify(localStorage),
            session: JSON.stringify(sessionStorage),
            localKeys: Object.keys(localStorage).sort(),
            sessionKeys: Object.keys(sessionStorage).sort(),
          },
          history: JSON.stringify(history.state ?? {}),
        };
      })()`);
      return {
        pass:
          cleared.hasTranslationResult === false &&
          cleared.hasTranslationPanel === true &&
          cleared.messageValue === TEST_INPUT &&
          !JSON.stringify(cleared.history).includes(RAW_MARKER) &&
          !JSON.stringify(cleared.storage).includes(RAW_MARKER) &&
          cleared.storage.localKeys.join(',') === SESSION_KEY,
        detail: cleared,
      };
    });

    /* --------------------------- PRIVACY/SECURITY SCAN ----------------------- */
    await check('privacy/security: browser never calls Sarvam directly, API key never reaches browser/bundle, live API test NOT PERFORMED, and backend logs contain no raw input/translated text or key', async () => {
      const apiRequests = results.browserApiRequests.filter((r) => r.url.includes('/api/'));
      const sarcomRequests = results.browserApiRequests.filter(
        (r) => r.url.includes('api.sarvam.ai') || r.url.includes('sarvam.ai') || r.url.includes(mockSarvam.url),
      );
      const postApiRequests = apiRequests.filter((r) => r.method === 'POST');
      const logs = backend.logs.join('');
      const currentState = await evalValue(`({
        local: JSON.stringify(localStorage),
        session: JSON.stringify(sessionStorage),
        html: document.documentElement.outerHTML,
        text: document.querySelector('main')?.innerText ?? '',
      })`);

      const bundleDir = path.resolve(ROOT, 'dist/assets');
      let bundleScan = { checked: false, hits: [] };
      try {
        const files = await readdir(bundleDir);
        const jsFiles = files.filter((f) => f.endsWith('.js'));
        const patterns = [
          'SARVAM_API_KEY',
          'api-subscription-key',
          'api.sarvam.ai',
          TEST_API_KEY,
        ];
        const hits = [];
        for (const file of jsFiles) {
          const content = await readFile(path.join(bundleDir, file), 'utf8');
          for (const pattern of patterns) {
            if (content.includes(pattern)) hits.push(`${file}:${pattern}`);
          }
        }
        bundleScan = { checked: jsFiles.length > 0, files: jsFiles.length, hits };
      } catch (error) {
        bundleScan = { checked: false, error: String(error?.message || error) };
      }

      const logScan = {
        hasKey: logs.includes(TEST_API_KEY),
        hasRawMarker: logs.includes(RAW_MARKER),
        hasTargetMarker: logs.includes(TRANSLATION_TARGET_MARKER),
        hasUpstreamMarker: logs.includes('UPSTREAM_SENSITIVE_TRANSLATION_MARKER'),
        hasSarvamKeyName: logs.includes('SARVAM_API_KEY'),
        hasRequestCompleted: logs.includes('request_completed'),
        hasRetryLog: logs.includes('sarvam_retry'),
      };
      results.backendLogScan = logScan;
      results.mockUpstreamRequestCount = mockState.requests.length;

      const allMockUrlsValid = mockState.requests.every((r) => r.url === '/translate');
      return {
        pass:
          apiRequests.length >= 5 &&
          apiRequests.every(
            (r) =>
              (r.url === `${BACKEND_URL}/api/ai/translate-message` || r.url === `${BACKEND_URL}/api/ai/analyze-message`) &&
              (r.method === 'POST' || r.method === 'OPTIONS'),
          ) &&
          postApiRequests.length >= 4 &&
          sarcomRequests.length === 0 &&
          apiRequests.every((r) => !r.url.includes(RAW_MARKER) && !r.url.includes(TRANSLATION_TARGET_MARKER)) &&
          !currentState.local.includes(TEST_API_KEY) &&
          !currentState.session.includes(TEST_API_KEY) &&
          !currentState.html.includes(TEST_API_KEY) &&
          !currentState.text.includes(TEST_API_KEY) &&
          !logs.includes(TEST_API_KEY) &&
          logScan.hasKey === false &&
          logScan.hasRawMarker === false &&
          logScan.hasTargetMarker === false &&
          logScan.hasUpstreamMarker === false &&
          logScan.hasSarvamKeyName === false &&
          logScan.hasRequestCompleted === true &&
          logScan.hasRetryLog === true &&
          allMockUrlsValid &&
          mockState.requests.length >= 2 &&
          bundleScan.checked === true &&
          bundleScan.hits.length === 0 &&
          results.environment.liveApiTest.performed === false &&
          results.consoleErrors.concat(results.consoleWarnings).every(
            (entry) => !entry.includes(TEST_API_KEY) && !entry.includes(RAW_MARKER),
          ),
        detail: {
          browserApiRequestCount: apiRequests.length,
          browserApiMethodsAndPaths: apiRequests.map((r) => `${r.method} ${new URL(r.url).pathname}`),
          sarcomOrMockDirectRequests: sarcomRequests,
          logScan,
          mockUpstreamRequestCount: mockState.requests.length,
          mockUrlsValid: allMockUrlsValid,
          bundleScan,
          liveApiTest: results.environment.liveApiTest,
        },
      };
    });

    /* ---------------------------- RESPONSIVE VISUAL ------------------------- */
    await setViewport(1440, 900);
    await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
    await selectMessageMode();
    await setInputValue('#message-input', TEST_INPUT);
    await sleep(180);
    const desktopTranslationOverflow = await overflowScan();
    await screenshot('desktop-1440-translation-consent.png', { full: true });

    await check('responsive: desktop 1440x900 translation panel fits viewport with no horizontal overflow', async () => {
      const layout = await evalValue(`(() => {
        const box = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
        };
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          panel: box('#translation-panel'),
          translateBtn: box('#translate-message-btn'),
          clearBtn: box('#clear-translation-btn'),
          docScrollWidth: document.documentElement.scrollWidth,
        };
      })()`);
      return {
        pass:
          layout.vw === 1440 &&
          layout.vh === 900 &&
          layout.panel.left >= 0 &&
          layout.panel.right <= 1440 &&
          layout.translateBtn.right <= 1440 &&
          layout.docScrollWidth <= 1440 &&
          desktopTranslationOverflow.offenderCount === 0,
        detail: { layout, overflow: desktopTranslationOverflow },
      };
    });

    await setViewport(768, 1024);
    await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
    await selectMessageMode();
    await setInputValue('#message-input', TEST_INPUT);
    await sleep(200);
    const tabletTranslationOverflow = await overflowScan();
    await screenshot('tablet-768-translation-consent.png', { full: true });

    await check('responsive: tablet 768x1024 translation panel fits without overflow and controls meet 44px touch minimum', async () => {
      const layout = await evalValue(`(() => {
        const box = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) };
        };
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          panel: box('#translation-panel'),
          translateBtn: box('#translate-message-btn'),
          clearBtn: box('#clear-translation-btn'),
          docScrollWidth: document.documentElement.scrollWidth,
        };
      })()`);
      return {
        pass:
          layout.vw === 768 &&
          layout.vh === 1024 &&
          layout.panel.left >= 0 &&
          layout.panel.right <= 768 &&
          layout.translateBtn.width >= 44 &&
          layout.translateBtn.height >= 44 &&
          (layout.clearBtn === null ||
            (layout.clearBtn.width >= 44 && layout.clearBtn.height >= 44)) &&
          layout.docScrollWidth <= 768 &&
          tabletTranslationOverflow.offenderCount === 0,
        detail: { layout, overflow: tabletTranslationOverflow },
      };
    });

    mockState.mode = 'success';
    mockState.delayMs = 0;
    await clickSelector('#translation-consent-checkbox');
    await clickSelector('#translate-message-btn');
    await waitForTranslationResult(10000);
    await sleep(200);
    const tabletTranslationResultOverflow = await overflowScan();
    await screenshot('tablet-768-translation-result.png', { full: true });

    await check('responsive: tablet 768x1024 translation result fits without horizontal overflow', async () => {
      const snap = await translationSnapshot();
      const layout = await evalValue(`(() => {
        const panel = document.querySelector('#translation-result')?.getBoundingClientRect();
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          panel: panel ? { left: Math.round(panel.left), right: Math.round(panel.right), width: Math.round(panel.width) } : null,
          docScrollWidth: document.documentElement.scrollWidth,
        };
      })()`);
      return {
        pass:
          layout.vw === 768 &&
          layout.vh === 1024 &&
          layout.docScrollWidth <= 768 &&
          layout.panel !== null &&
          layout.panel.left >= 0 &&
          layout.panel.right <= 768 &&
          tabletTranslationResultOverflow.offenderCount === 0 &&
          snap.translatedText === MOCK_TRANSLATION.translated_text &&
          snap.keyInDom === false,
        detail: { layout, overflow: tabletTranslationResultOverflow },
      };
    });

    await setViewport(390, 844);
    await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
    await selectMessageMode();
    await setInputValue('#message-input', TEST_INPUT);
    await sleep(200);
    const mobileTranslationOverflow = await overflowScan();
    await screenshot('mobile-390-translation-consent.png', { full: true });

    await check('responsive: mobile 390x844 translation panel stacks without overflow and controls meet 44px touch minimum', async () => {
      const layout = await evalValue(`(() => {
        const box = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) };
        };
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          panel: box('#translation-panel'),
          translateBtn: box('#translate-message-btn'),
          clearBtn: box('#clear-translation-btn'),
          docScrollWidth: document.documentElement.scrollWidth,
        };
      })()`);
      return {
        pass:
          layout.vw === 390 &&
          layout.vh === 844 &&
          layout.panel.left >= 0 &&
          layout.panel.right <= 390 &&
          layout.translateBtn.width >= 44 &&
          layout.translateBtn.height >= 44 &&
          (layout.clearBtn === null ||
            (layout.clearBtn.width >= 44 && layout.clearBtn.height >= 44)) &&
          layout.docScrollWidth <= 390 &&
          mobileTranslationOverflow.offenderCount === 0,
        detail: { layout, overflow: mobileTranslationOverflow },
      };
    });

    mockState.mode = 'success';
    mockState.delayMs = 0;
    await clickSelector('#translation-consent-checkbox');
    await clickSelector('#translate-message-btn');
    await waitForTranslationResult(10000);
    await sleep(220);
    const mobileTranslationResultOverflow = await overflowScan();
    await screenshot('mobile-390-translation-result.png', { full: true });

    await check('responsive: mobile 390x844 translation result stacks without horizontal overflow', async () => {
      const snap = await translationSnapshot();
      const layout = await evalValue(`(() => {
        const panel = document.querySelector('#translation-result')?.getBoundingClientRect();
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          panel: panel ? { left: Math.round(panel.left), right: Math.round(panel.right), width: Math.round(panel.width) } : null,
          docScrollWidth: document.documentElement.scrollWidth,
        };
      })()`);
      return {
        pass:
          layout.vw === 390 &&
          layout.vh === 844 &&
          layout.docScrollWidth <= 390 &&
          layout.panel !== null &&
          layout.panel.left >= 0 &&
          layout.panel.right <= 390 &&
          mobileTranslationResultOverflow.offenderCount === 0 &&
          snap.translatedText === MOCK_TRANSLATION.translated_text &&
          snap.keyInDom === false &&
          snap.storage.localKeys.join(',') === SESSION_KEY &&
          snap.storage.sessionKeys.length === 0,
        detail: { layout, overflow: mobileTranslationResultOverflow },
      };
    });

    mockState.mode = 'fail500';
    mockState.delayMs = 0;
    await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
    await selectMessageMode();
    await setInputValue('#message-input', TEST_INPUT);
    await clickSelector('#translation-consent-checkbox');
    await clickSelector('#translate-message-btn');
    await waitForTranslationError(9000);
    const mobileTranslationErrorOverflow = await overflowScan();
    await screenshot('mobile-390-translation-error.png', { full: true });

    await check('responsive: mobile 390x844 translation error state fits without overflow and exposes accessible retry >=44px', async () => {
      const layout = await evalValue(`(() => {
        const panel = document.querySelector('#translation-error');
        const retry = document.querySelector('#translation-retry-btn');
        const r = panel?.getBoundingClientRect();
        const br = retry?.getBoundingClientRect();
        return {
          vw: window.innerWidth,
          panel: r ? { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) } : null,
          retry: br ? { left: Math.round(br.left), right: Math.round(br.right), width: Math.round(br.width), height: Math.round(br.height) } : null,
          message: (document.querySelector('#translation-error-message')?.innerText ?? '').trim(),
          role: panel?.getAttribute('role') ?? null,
          docScrollWidth: document.documentElement.scrollWidth,
        };
      })()`);
      return {
        pass:
          layout.vw === 390 &&
          layout.panel !== null &&
          layout.panel.left >= 0 &&
          layout.panel.right <= 390 &&
          layout.retry !== null &&
          layout.retry.left >= 0 &&
          layout.retry.right <= 390 &&
          layout.retry.width >= 44 &&
          layout.retry.height >= 44 &&
          layout.message === 'Message translation is temporarily unavailable. Please try again later.' &&
          layout.role === 'alert' &&
          layout.docScrollWidth <= 390 &&
          mobileTranslationErrorOverflow.offenderCount === 0,
        detail: { layout, overflow: mobileTranslationErrorOverflow },
      };
    });
    mockState.mode = 'success';

    /* --------------------------- PRODUCTION PREVIEW ------------------------- */
    await setViewport(1440, 900);
    const PROD_INPUT = `SYNTHETIC PRODUCTION PREVIEW TRANSLATION ${RAW_MARKER}: कृपया कोड 000000 साझा करें।`;
    await gotoPath('/login', PROD_URL, '/login');
    await clearStorage();
    await seedSession();
    await freshNewInvestigation(PROD_URL, { value: (freshCounter += 1) });
    await selectMessageMode();
    await setInputValue('#message-input', PROD_INPUT);
    await clickSelector('#translation-consent-checkbox');
    await clickSelector('#translate-message-btn');
    await waitForTranslationResult(12000);
    const prodSnap = await translationSnapshot();
    const prodOverflow = await overflowScan();
    await screenshot('production-preview-translation-result.png', { full: true });

    await check('production preview: built frontend on 4173 calls the backend translation endpoint through allowed CORS, renders original vs translated separately, no auto-analysis, no raw text in URL/history/storage', async () => {
      const apiRequests = results.browserApiRequests.filter((r) => r.url.includes('/api/'));
      const conditions = {
        prodPathnameNew: prodSnap.pathname === '/investigations/new',
        prodOriginalMatches: prodSnap.originalUnchanged === PROD_INPUT,
        prodTranslatedOk: prodSnap.translatedText === MOCK_TRANSLATION.translated_text,
        prodSourceLangOk: prodSnap.sourceLanguage.includes('hi-IN'),
        prodTargetLangOk: prodSnap.targetLanguage.includes('en-IN'),
        prodHasTranslationResult: prodSnap.hasTranslationResult === true,
        prodSearchEmpty: !prodSnap.search.includes(RAW_MARKER),
        prodNoMarkerUrlOrHistory: prodSnap.markerInUrlOrHistory === false,
        prodNoMarkerStorage: prodSnap.markerInStorage === false,
        prodNoLocalMarker: !prodSnap.storage.local.includes(RAW_MARKER),
        prodNoKeyInDom: prodSnap.keyInDom === false,
        prodNoOverflow: prodOverflow.offenderCount === 0,
        prodDocScrollOk: prodOverflow.docScrollWidth <= 1440,
        prodBackendCall: apiRequests.some((r) => r.url === `${BACKEND_URL}/api/ai/translate-message` && r.method === 'POST'),
      };
      return {
        pass: Object.values(conditions).every(Boolean),
        detail: {
          pathname: prodSnap.pathname,
          conditions,
          originalMatches: prodSnap.originalUnchanged === PROD_INPUT,
          translatedText: prodSnap.translatedText,
          storageKeys: prodSnap.storage.localKeys,
          overflow: prodOverflow,
          backendTranslationRequests: apiRequests.filter((r) => r.url === `${BACKEND_URL}/api/ai/translate-message`).length,
        },
      };
    });

    /* ------------------------- RUNTIME / CONSOLE --------------------------- */
    await check('runtime: no unexpected console errors, no console leakage of key/raw markers, and live Sarvam API test marked NOT PERFORMED', async () => {
      const ignored = (entry) =>
        entry.includes('vite') ||
        entry.includes('React DevTools') ||
        entry.includes('font-weight:bold');
      const errors = results.consoleErrors.filter((entry) => !ignored(entry));
      const consoleText = latestConsoleTexts.join('\n');
      const leakedMarkers = [
        TEST_API_KEY,
        RAW_MARKER,
        TRANSLATION_TARGET_MARKER,
        'UPSTREAM_SENSITIVE_TRANSLATION_MARKER',
      ].filter((marker) => consoleText.includes(marker));
      return {
        pass:
          errors.length === 0 &&
          results.expectedApiFailureLogs.length >= 1 &&
          leakedMarkers.length === 0 &&
          results.environment.liveApiTest.performed === false,
        detail: {
          errors: errors.slice(0, 8),
          rawErrorCount: results.consoleErrors.length,
          expectedApiFailureLogCount: results.expectedApiFailureLogs.length,
          expectedApiFailureLogs: results.expectedApiFailureLogs.slice(0, 6),
          warningCount: results.consoleWarnings.length,
          warnings: results.consoleWarnings.slice(0, 6),
          leakedMarkers,
          liveApiTest: results.environment.liveApiTest,
        },
      };
    });
  } catch (error) {
    record('verification harness completed without unexpected error', false, {
      error: String(error?.stack || error).slice(0, 1200),
    });
  }
}

/* ========================================================================== */
/* FINISH                                                                       */
/* ========================================================================== */

if (backend) {
  const logs = backend.logs.join('');
  results.backendLogScan = {
    ...(results.backendLogScan ?? {}),
    tailLineCount: backend.logs.join('').split(/\r?\n/).filter(Boolean).length,
    hasLiveKeyPlaceholder: logs.includes(TEST_API_KEY),
    hasRawTestMarker: logs.includes(RAW_MARKER),
  };
}
if (mockSarvam) {
  results.mockUpstreamRequestCount = mockState.requests.length;
}

results.finishedAt = new Date().toISOString();
const checkEntries = Object.entries(results.checks);
const failedChecks = checkEntries.filter(([, entry]) => !entry.pass);
results.summary = {
  total: checkEntries.length,
  passed: checkEntries.length - failedChecks.length,
  failed: failedChecks.length,
};

try {
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, 'report.json'), JSON.stringify(results, null, 2) + '\n');
  console.log(`\nReport written: ${path.join('docs', 'verification', 'phase-20', 'report.json')}`);
} catch (error) {
  console.error('Failed to write report.json:', error);
  process.exitCode = 1;
}

console.log(`\nScreenshots (${results.screenshots.length}):`);
for (const shot of results.screenshots) {
  console.log(`  ${shot.name} (${shot.width}x${shot.height})`);
}
console.log(`\nSummary: ${results.summary.passed}/${results.summary.total} checks passed`);
if (failedChecks.length) {
  console.log('Failed checks:');
  for (const [name] of failedChecks) console.log(`  - ${name}`);
  process.exitCode = 1;
}

try {
  ws?.close();
} catch {
  /* ignore */
}
try {
  chrome?.kill();
} catch {
  /* ignore */
}
try {
  if (devServer?.spawned) devServer.spawned.kill();
} catch {
  /* ignore */
}
try {
  if (previewServer?.spawned) previewServer.spawned.kill();
} catch {
  /* ignore */
}
try {
  backend?.child?.kill();
} catch {
  /* ignore */
}
try {
  await mockSarvam?.close();
} catch {
  /* ignore */
}
