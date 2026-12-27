/**
 * Phase 19 — Sarvam 105B AI message analysis verification harness.
 *
 * Drives the real app in headless Chrome via CDP against the Vite dev server (5173), production
 * preview (4173), and the ScamSaathi backend (8787) configured to use an in-process mock Sarvam
 * upstream. No live Sarvam API key or credits are used. Results are written to
 * docs/verification/phase-19/report.json.
 *
 * Run: node scripts/verify-phase19.mjs
 */

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = process.env.PHASE19_APP_URL ?? 'http://localhost:5173';
const PROD_URL = process.env.PHASE19_PROD_URL ?? 'http://localhost:4173';
const BACKEND_PORT = Number(process.env.PHASE19_BACKEND_PORT ?? 8787);
const BACKEND_URL = `http://localhost:${BACKEND_PORT}`;
const PORT = Number(process.env.PHASE19_CDP_PORT ?? 9371);
const SESSION_KEY = 'scamsaathi.demo-session.v1';

const TEST_API_KEY = 'phase19-mock-placeholder-key-not-real';
const RAW_MARKER = 'phase19-raw-marker-7f3a';
const TEST_MESSAGE = `SYNTHETIC TEST MESSAGE ${RAW_MARKER}: Your demo account will be paused. Pay a small fee at https://example-verify.test/pay?token=secret123, email demo.person@example.test, and share code 000000 with our agent on +91 90000 00000.`;

const ROOT = process.cwd();
const profileDir = path.resolve(ROOT, 'node_modules/.tmp/chrome-phase19');
const outDir = path.resolve(ROOT, 'docs/verification/phase-19');
const shotsDir = path.join(outDir, 'screenshots');
const viteBin = path.resolve(ROOT, 'node_modules/vite/bin/vite.js');
const serverEntry = path.resolve(ROOT, 'server/dist/src/server.js');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MOCK_ANALYSIS = {
  summary:
    'The synthetic message asks for a fee and a verification code. It mentions https://example-verify.test/pay?token=secret123, demo.person@example.test, and +91 90000 00000. AI-generated observation only.',
  observations: [
    {
      title: 'Payment request',
      explanation: 'The message asks for a small fee before an unspecified action.',
      evidence: 'Pay a small fee at https://example-verify.test/pay',
    },
    {
      title: 'Verification code request',
      explanation: 'The message asks the recipient to share a code; such requests can be risky.',
      evidence: 'share code 000000',
    },
  ],
  potential_indicators: [
    {
      label: 'Upfront payment request',
      explanation: 'Requests for an upfront fee can be a scam pattern, though this alone is not proof.',
      message_excerpt: 'Pay a small fee',
    },
  ],
  recommended_precautions: [
    'Verify the request through an independently found official contact channel.',
    'Do not share verification codes or payment credentials.',
  ],
  limitations: [
    'Only the supplied message text was reviewed; sender identity and links were not checked.',
    'AI-generated observations may be incorrect and are not proof of fraud.',
  ],
};

function sarvamSuccessBody(content = JSON.stringify(MOCK_ANALYSIS)) {
  return {
    id: 'chatcmpl-phase19-mock',
    object: 'chat.completion',
    created: 1730000000,
    model: 'sarvam-105b',
    choices: [
      {
        index: 0,
        finish_reason: 'stop',
        message: { role: 'assistant', content },
      },
    ],
    usage: { prompt_tokens: 20, completion_tokens: 30, total_tokens: 50 },
  };
}

const results = {
  phase: '19',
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
              message: 'UPSTREAM_SENSITIVE_MARKER should never reach the browser',
            },
          });
          return;
        }
        if (mockState.mode === 'invalid-content') {
          json(200, sarvamSuccessBody('not-json-provider-content'));
          return;
        }
        if (mockState.mode === 'timeout') {
          return; // deliberately never respond
        }
        json(200, sarvamSuccessBody());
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
      `A server is already listening on port ${BACKEND_PORT}; stop it before running the Phase 19 harness.`,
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
    async () => await evalValue(`Boolean(document.querySelector('#ai-consent-heading'))`),
    3000,
    'message mode consent panel',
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

async function waitForAiResults(timeout = 10000) {
  await waitFor(
    async () =>
      await evalValue(
        `location.pathname.startsWith('/investigations/results/INV-AI-') && Boolean(document.querySelector('#ai-results-report-body'))`,
      ),
    timeout,
    'AI results page',
  );
  await sleep(200);
}

async function waitForError(timeout = 8000) {
  await waitFor(
    async () => await evalValue(`Boolean(document.querySelector('#ai-analysis-error'))`),
    timeout,
    'AI analysis error panel',
  );
  await sleep(120);
}

async function aiResultsSnapshot() {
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
    const aiOnlyText = [
      txt('#ai-results-notice'),
      txt('#ai-summary-card'),
      ...list('#ai-observations-list li'),
      ...list('#ai-indicators-list li'),
      txt('#ai-precautions'),
      txt('#ai-limitations'),
      ...list('#ai-evidence-lanes [data-ai-lane]'),
      document.querySelector('main details')?.textContent ?? '',
    ].join(' ');
    return {
      pathname: location.pathname,
      search: location.search,
      href: location.href,
      historyState: JSON.stringify(history.state ?? {}),
      h1: txt('main h1'),
      idChip: txt('#investigation-id-chip'),
      aiChip: txt('#results-ai-chip'),
      demoChip: document.querySelector('#results-demo-chip') ? txt('#results-demo-chip') : null,
      headerStatus: txt('#header-status-text'),
      notice: txt('#ai-results-notice'),
      summary: txt('#ai-summary-text'),
      noRisk: txt('#ai-no-risk-classification'),
      observedMessage: txt('#ai-observed-message'),
      observations: list('[data-ai-observation]'),
      indicators: list('[data-ai-indicator]'),
      precautions: list('#ai-precautions-list li'),
      limitations: list('#ai-limitations-list li'),
      lanes: Array.from(document.querySelectorAll('[data-ai-lane]')).map((el) => ({
        key: el.getAttribute('data-ai-lane'),
        text: norm(el.innerText),
      })),
      headings: Array.from(document.querySelectorAll('main h1, main h2, main h3'))
        .filter(visible)
        .map((h) => ({ level: Number(h.tagName[1]), text: norm(h.innerText) })),
      metadataText: norm(document.querySelector('main details')?.textContent),
      riskBadge: Boolean(document.querySelector('#risk-badge')),
      demoNotice: Boolean(document.querySelector('#results-demo-notice')),
      copyArtifactBtn: Boolean(document.querySelector('#copy-artifact-btn')),
      copyIdBtn: Boolean(document.querySelector('#copy-id-btn')),
      downloadBtn: Boolean(document.querySelector('#download-report-btn')),
      saveBtn: Boolean(document.querySelector('#save-inv-btn')),
      submitCommunityBtn: Boolean(document.querySelector('#submit-community-btn')),
      forbiddenLabels: (mainText.match(/\\b(?:Safe|No Risk|Verified Safe|Low Risk|High Risk|Suspicious|Inconclusive|Low Evidence of Risk)\\b/gi) ?? []),
      confidenceHits: (mainText.match(/\\b(?:confidence|probability)\\b|\\b\\d+(?:\\.\\d+)?%/gi) ?? []),
      aiOnlyText,
      mainText,
      storage: {
        local: JSON.stringify(localStorage),
        session: JSON.stringify(sessionStorage),
        localKeys: Object.keys(localStorage).sort(),
        sessionKeys: Object.keys(sessionStorage).sort(),
      },
      keyInDom: document.documentElement.outerHTML.includes(${JSON.stringify(TEST_API_KEY)}),
      markerInUrlOrHistory: location.href.includes(${JSON.stringify(RAW_MARKER)}) || JSON.stringify(history.state ?? {}).includes(${JSON.stringify(RAW_MARKER)}),
      markerInStorage: JSON.stringify(localStorage).includes(${JSON.stringify(RAW_MARKER)}) || JSON.stringify(sessionStorage).includes(${JSON.stringify(RAW_MARKER)}),
    };
  })()`);
}

/* ========================================================================== */
/* STARTUP                                                                    */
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
        if (where.includes('/api/ai/analyze-message') && where.startsWith(BACKEND_URL)) {
          // Intentional 502/503 responses exercised by the error/retry verification flows.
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
/* CHECKS                                                                     */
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

    await check('backend (mocked upstream): valid consented request returns validated structured analysis and sends documented Sarvam V2 payload', async () => {
      mockState.mode = 'success';
      mockState.delayMs = 0;
      const before = mockState.requests.length;
      const response = await fetch(`${BACKEND_URL}/api/ai/analyze-message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'http://localhost:5173',
        },
        body: JSON.stringify({ message: TEST_MESSAGE, language: 'auto', consent: true }),
      });
      const json = await response.json();
      const upstream = mockState.requests[before];
      const upstreamBody = upstream?.bodyJson ?? {};
      const userPayload = (() => {
        const content = upstreamBody.messages?.[1]?.content;
        try {
          return JSON.parse(content);
        } catch {
          return null;
        }
      })();
      const schema = upstreamBody.response_format?.json_schema?.schema;
      return {
        pass:
          response.status === 200 &&
          json.success === true &&
          /^[0-9a-f-]{36}$/.test(json.requestId ?? '') &&
          json.metadata?.provider === 'Sarvam' &&
          json.metadata?.model === 'sarvam-105b' &&
          json.metadata?.aiGenerated === true &&
          Array.isArray(json.analysis?.observations) &&
          json.analysis.observations.length === 2 &&
          Array.isArray(json.analysis?.potential_indicators) &&
          json.analysis.potential_indicators.length === 1 &&
          upstream?.method === 'POST' &&
          upstream?.url === '/v2/chat/completions' &&
          upstream?.headers?.['api-subscription-key'] === TEST_API_KEY &&
          upstream?.headers?.['content-type']?.includes('application/json') &&
          upstreamBody.model === 'sarvam-105b' &&
          upstreamBody.n === 1 &&
          upstreamBody.stream === false &&
          upstreamBody.reasoning_effort === null &&
          upstreamBody.response_format?.type === 'json_schema' &&
          upstreamBody.response_format?.json_schema?.strict === true &&
          schema?.additionalProperties === false &&
          !('risk' in (schema?.properties ?? {})) &&
          !('confidence' in (schema?.properties ?? {})) &&
          userPayload?.untrusted_user_message === TEST_MESSAGE &&
          response.headers.get('access-control-allow-origin') === 'http://localhost:5173' &&
          !JSON.stringify(json).includes(TEST_MESSAGE) &&
          !JSON.stringify(json).includes(TEST_API_KEY),
        detail: {
          status: response.status,
          requestId: json.requestId,
          upstreamUrl: upstream?.url,
          upstreamModel: upstreamBody.model,
          schemaHasRiskField: Boolean(schema?.properties?.risk),
          schemaHasConfidenceField: Boolean(schema?.properties?.confidence),
          validation: json.metadata,
        },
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

    await check('frontend: Message mode shows explicit external-AI consent, processed-content summary, AI action label, and honest privacy notice', async () => {
      const state = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        const txt = (sel) => norm(document.querySelector(sel)?.innerText);
        return {
          consentHeading: txt('#ai-consent-heading'),
          consentText: txt('#ai-consent-what-will-be-processed'),
          consentPanel: txt('[aria-labelledby="ai-consent-heading"]'),
          checkboxChecked: Boolean(document.querySelector('#ai-consent-checkbox')?.checked),
          checkboxLabel: norm(document.querySelector('label[for="ai-consent-checkbox"]')?.innerText),
          submitLabel: txt('#investigate-btn'),
          disclaimer: norm(document.querySelector('#investigate-btn')?.closest('div')?.parentElement?.querySelector('p')?.innerText),
          chip: norm(document.querySelector('main header [title]')?.innerText),
          pageDescription: norm(document.querySelector('main header p')?.innerText),
        };
      })()`);

      await clickSelector('#privacy-info-btn');
      await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 3000, 'privacy modal');
      const privacyNote = await evalValue(
        `(() => { const d = document.querySelector('[role="dialog"]'); return (d?.innerText ?? '').replace(/\\s+/g, ' ').trim(); })()`,
      );
      await pressEscape();
      await waitFor(async () => !(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 3000, 'privacy modal closed');

      const requiredPanel = [
        'Sarvam AI',
        'external AI service',
        'No automatic redaction is applied before sending',
        'not an anonymisation guarantee',
        'does not assign a final risk classification',
        'ScamSaathi does not store your message or the AI result',
        'Attachments are metadata only and are not sent for AI analysis',
        'I understand and consent to sending this message to Sarvam AI for analysis',
      ];
      const missing = requiredPanel.filter((phrase) => !state.consentPanel.includes(phrase));
      const requiredPrivacy = [
        'Message mode is different',
        'forwarded to Sarvam AI (an external service)',
        'No automatic redaction is applied before sending',
        'ScamSaathi does not store the message or AI result',
      ];
      const missingPrivacy = requiredPrivacy.filter((phrase) => !privacyNote.includes(phrase));
      return {
        pass:
          state.consentHeading === 'AI Analysis Consent' &&
          state.consentText.includes('Message to be processed: 0 characters') &&
          state.consentText.includes('Only the message text is sent; attachments are not sent.') &&
          state.checkboxChecked === false &&
          state.checkboxLabel.includes('I understand and consent to sending this message to Sarvam AI') &&
          state.submitLabel === 'Analyze Message with Sarvam AI' &&
          state.disclaimer ===
            'AI-generated observations are analytical assistance only, not verified intelligence or a final risk classification.' &&
          state.chip.startsWith('Sarvam AI Analysis') &&
          state.pageDescription.includes('consented AI-assisted message analysis') &&
          missing.length === 0 &&
          missingPrivacy.length === 0,
        detail: {
          consentHeading: state.consentHeading,
          consentText: state.consentText,
          submitLabel: state.submitLabel,
          disclaimer: state.disclaimer,
          chip: state.chip,
          missing,
          missingPrivacy,
        },
      };
    });

    await setInputValue('#message-input', TEST_MESSAGE);
    await check('frontend: consent is required before submission; blocked submit shows alert/focus and makes no backend call or navigation', async () => {
      const requestsBefore = mockState.requests.length;
      const storageBefore = await evalValue('JSON.stringify({ local: localStorage, session: sessionStorage })');
      await clickSelector('#investigate-btn');
      await sleep(260);
      const blocked = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        const err = document.querySelector('#ai-consent-error');
        return {
          pathname: location.pathname,
          consentError: norm(err?.innerText),
          role: err?.getAttribute('role') ?? null,
          activeId: document.activeElement?.id ?? null,
          checkboxInvalid: document.querySelector('#ai-consent-checkbox')?.getAttribute('aria-invalid') ?? null,
          checkboxDescribedBy: document.querySelector('#ai-consent-checkbox')?.getAttribute('aria-describedby') ?? null,
          processingText: norm(document.querySelector('#ai-consent-what-will-be-processed')?.innerText),
          analysisError: Boolean(document.querySelector('#ai-analysis-error')),
          resultsBody: Boolean(document.querySelector('#ai-results-report-body')),
          storage: JSON.stringify({ local: localStorage, session: sessionStorage }),
        };
      })()`);

      // Check consent, then verify that editing the message resets consent and clears the error.
      await clickSelector('#ai-consent-checkbox');
      const afterCheck = await evalValue(`({ checked: Boolean(document.querySelector('#ai-consent-checkbox')?.checked), error: document.querySelector('#ai-consent-error')?.innerText ?? null })`);
      await setInputValue('#message-input', `${TEST_MESSAGE} Updated.`);
      const afterEdit = await evalValue(`({ checked: Boolean(document.querySelector('#ai-consent-checkbox')?.checked), error: document.querySelector('#ai-consent-error')?.innerText ?? null })`);
      await setInputValue('#message-input', TEST_MESSAGE);

      return {
        pass:
          blocked.pathname === '/investigations/new' &&
          blocked.consentError === 'Confirm your consent before sending the message for AI analysis.' &&
          blocked.role === 'alert' &&
          blocked.activeId === 'ai-consent-checkbox' &&
          blocked.checkboxInvalid === 'true' &&
          blocked.checkboxDescribedBy === 'ai-consent-error' &&
          blocked.processingText.includes(`${TEST_MESSAGE.length.toLocaleString('en-US')} characters`) &&
          blocked.analysisError === false &&
          blocked.resultsBody === false &&
          mockState.requests.length === requestsBefore &&
          blocked.storage === storageBefore &&
          afterCheck.checked === true &&
          afterCheck.error === null &&
          afterEdit.checked === false &&
          afterEdit.error === null,
        detail: {
          consentError: blocked.consentError,
          role: blocked.role,
          activeId: blocked.activeId,
          processingText: blocked.processingText,
          requestsDelta: mockState.requests.length - requestsBefore,
          afterCheck,
          afterEdit,
        },
      };
    });

    await check('frontend: valid consent + message shows honest loading state, sends to backend (not Sarvam), and navigates with no raw message in URL/history/storage', async () => {
      mockState.mode = 'success';
      mockState.delayMs = 900;
      const before = mockState.requests.length;
      const browserReqBefore = results.browserApiRequests.length;
      await clickSelector('#ai-consent-checkbox');
      await clickSelector('#investigate-btn');
      await sleep(140);
      const loading = await evalValue(`(() => {
        const btn = document.querySelector('#investigate-btn');
        const status = btn?.closest('form')?.querySelector('p[role="status"]');
        return {
          pathname: location.pathname,
          btnText: (btn?.innerText || '').replace(/\\s+/g, ' ').trim(),
          btnDisabled: Boolean(btn?.disabled),
          ariaBusy: btn?.getAttribute('aria-busy') ?? null,
          liveStatus: (status?.innerText || '').replace(/\\s+/g, ' ').trim(),
          resultsBody: Boolean(document.querySelector('#ai-results-report-body')),
          errorPanel: Boolean(document.querySelector('#ai-analysis-error')),
        };
      })()`);
      await screenshot('desktop-1440-loading.png', { full: false });

      await waitForAiResults(12000);
      const snap = await aiResultsSnapshot();
      const browserReq = results.browserApiRequests.slice(browserReqBefore);
      const upstream = mockState.requests[before];
      return {
        pass:
          loading.pathname === '/investigations/new' &&
          loading.btnText.includes('Analyzing message with Sarvam AI...') &&
          loading.btnDisabled === true &&
          loading.ariaBusy === 'true' &&
          loading.liveStatus ===
            'Sending your message for AI analysis. Results are AI-generated and unverified.' &&
          loading.resultsBody === false &&
          loading.errorPanel === false &&
          snap.pathname.startsWith('/investigations/results/INV-AI-') &&
          snap.search === '' &&
          !snap.href.includes(RAW_MARKER) &&
          !snap.markerInUrlOrHistory &&
          !snap.markerInStorage &&
          snap.storage.localKeys.join(',') === SESSION_KEY &&
          snap.storage.sessionKeys.length === 0 &&
          !snap.storage.local.includes(RAW_MARKER) &&
          !snap.keyInDom &&
          snap.observedMessage === TEST_MESSAGE &&
          mockState.requests.length === before + 1 &&
          upstream?.url === '/v2/chat/completions' &&
          upstream?.headers?.['api-subscription-key'] === TEST_API_KEY &&
          browserReq.some((r) => r.url === `${BACKEND_URL}/api/ai/analyze-message` && r.method === 'POST') &&
          !browserReq.some((r) => r.url.includes('api.saram') || r.url.includes('api.sarvam.ai')) &&
          !browserReq.some((r) => r.url.includes(mockSarvam.url)),
        detail: {
          loading,
          pathname: snap.pathname,
          search: snap.search,
          historyStateKeys: Object.keys(JSON.parse(snap.historyState || '{}')),
          storageKeys: snap.storage.localKeys,
          upstreamUrl: upstream?.url,
          browserApiCalls: browserReq.map((r) => `${r.method} ${r.url}`),
        },
      };
    });

    await check('frontend: AI results keep four evidence lanes separate, label AI output, omit final risk classification/confidence, and mask URLs/emails/phones in AI text', async () => {
      const snap = await aiResultsSnapshot();
      await screenshot('desktop-1440-ai-results.png', { full: true });
      const laneByKey = Object.fromEntries(snap.lanes.map((lane) => [lane.key, lane.text]));
      const aiOnly = snap.aiOnlyText;
      return {
        pass:
          snap.h1 === 'Investigation Results' &&
          snap.aiChip === 'Sarvam AI Analysis' &&
          snap.demoChip === null &&
          snap.headerStatus === 'AI-generated (unverified)' &&
          snap.demoNotice === false &&
          snap.riskBadge === false &&
          snap.copyArtifactBtn === false &&
          snap.copyIdBtn === false &&
          snap.downloadBtn === false &&
          snap.saveBtn === false &&
          snap.submitCommunityBtn === false &&
          snap.notice.includes('AI-generated analysis.') &&
          snap.notice.includes('not verified intelligence or proof of fraud') &&
          snap.notice.includes('does not assign a final risk classification') &&
          snap.notice.includes('best-effort masking') &&
          snap.notice.includes('not a guarantee of complete anonymisation') &&
          snap.summary.includes('The synthetic message asks for a fee and a verification code.') &&
          !snap.summary.includes('secret123') &&
          !snap.summary.includes('demo.person@example.test') &&
          !snap.summary.includes('90000 00000') &&
          snap.summary.includes('example-verify[.]test') &&
          snap.summary.includes('d***@example[.]test') &&
          snap.summary.includes('+91-90***-**00') &&
          snap.noRisk === 'No final risk classification assigned' &&
          snap.observedMessage === TEST_MESSAGE &&
          snap.observations.length === 2 &&
          snap.observations[0].includes('Payment request') &&
          snap.observations.some((o) => o.includes('example-verify[.]test')) &&
          snap.indicators.length === 1 &&
          snap.indicators[0].includes('Upfront payment request') &&
          snap.precautions.length === 2 &&
          snap.limitations.length === 2 &&
          snap.lanes.length === 4 &&
          JSON.stringify(snap.lanes.map((l) => l.key)) ===
            JSON.stringify([
              'observed-facts',
              'analytical-observations',
              'external-intelligence',
              'unverified-community-claims',
            ]) &&
          laneByKey['observed-facts'].includes('Observed Facts') &&
          laneByKey['observed-facts'].includes('Contains only the message text supplied by you') &&
          laneByKey['analytical-observations'].includes('Analytical Observations (AI-Generated)') &&
          laneByKey['analytical-observations'].includes('AI-generated analytical observations') &&
          laneByKey['external-intelligence'].includes('External Verified Intelligence') &&
          laneByKey['external-intelligence'].includes('Not checked') &&
          laneByKey['external-intelligence'].includes('no external registry') &&
          laneByKey['unverified-community-claims'].includes('Unverified Community Claims') &&
          laneByKey['unverified-community-claims'].includes('Not connected') &&
          laneByKey['unverified-community-claims'].includes('No community reports were retrieved') &&
          snap.headings[0]?.level === 1 &&
          snap.headings[0]?.text === 'Investigation Results' &&
          snap.headings.some((h) => h.level === 2 && h.text === 'Observed Facts') &&
          snap.headings.some((h) => h.level === 2 && h.text === 'Analytical Observations (AI-Generated)') &&
          snap.headings.some((h) => h.level === 2 && h.text === 'Potential Scam Indicators') &&
          snap.headings.some((h) => h.level === 2 && h.text === 'Evidence Lanes (Kept Separate)') &&
          ['Observed Facts', 'Analytical Observations (AI-Generated)', 'External Verified Intelligence', 'Unverified Community Claims'].every(
            (title) => snap.headings.some((h) => h.level === 3 && h.text === title),
          ) &&
          snap.metadataText.includes('Sarvam') &&
          snap.metadataText.includes('sarvam-105b') &&
          snap.metadataText.includes('AI-generated observations only - no final risk classification assigned') &&
          snap.metadataText.includes('Not checked') &&
          snap.metadataText.includes('Held in this browser tab memory only') &&
          snap.forbiddenLabels.length === 0 &&
          snap.confidenceHits.length === 0 &&
          !aiOnly.includes('secret123') &&
          !aiOnly.includes('demo.person@example.test') &&
          !aiOnly.includes('90000 00000') &&
          snap.keyInDom === false,
        detail: {
          h1: snap.h1,
          aiChip: snap.aiChip,
          headerStatus: snap.headerStatus,
          summary: snap.summary,
          noRisk: snap.noRisk,
          observationCount: snap.observations.length,
          indicatorCount: snap.indicators.length,
          precautions: snap.precautions.length,
          limitations: snap.limitations.length,
          lanes: snap.lanes.map((l) => ({ key: l.key, title: l.text.slice(0, 60) })),
          forbiddenLabels: snap.forbiddenLabels,
          confidenceHits: snap.confidenceHits,
          metadataText: snap.metadataText.slice(0, 500),
        },
      };
    });

    /* ----------------------- PRIVACY / LIFETIME / RETRY -------------------- */
    await check('privacy: leaving AI results clears in-memory raw content; browser Back shows honest unavailable state with no fabricated or demo fallback', async () => {
      mockState.delayMs = 0;
      const resultsPath = await evalValue('location.pathname');
      await clickSelector('main header nav[aria-label="Breadcrumb"] a[href="/overview"]');
      await waitPath('/overview');
      await sleep(180);
      await evalValue('history.back()');
      await waitFor(
        async () => (await evalValue('location.pathname')) === resultsPath,
        6000,
        'back to results path',
      );
      await waitFor(
        async () =>
          await evalValue(
            `Boolean(Array.from(document.querySelectorAll('main h2')).find((h) => h.innerText.trim() === 'AI analysis result unavailable'))`,
          ),
        4000,
        'AI unavailable state',
      );
      const state = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        const main = document.querySelector('main');
        const text = main?.innerText ?? '';
        return {
          h1: norm(main?.querySelector('h1')?.innerText),
          heading: Array.from(main?.querySelectorAll('h2') ?? []).map((h) => norm(h.innerText)),
          text,
          hasResultsBody: Boolean(document.querySelector('#ai-results-report-body')),
          hasDemoNotice: Boolean(document.querySelector('#results-demo-notice')),
          hasSummary: text.includes('The synthetic message asks for a fee'),
          hasRawMarker: text.includes(${JSON.stringify(RAW_MARKER)}),
          hasCta: Array.from(main?.querySelectorAll('a[href="/investigations/new"]') ?? []).some((a) => norm(a.innerText) === 'Run New Analysis'),
          storage: JSON.stringify({ local: localStorage, session: sessionStorage }),
          history: JSON.stringify(history.state ?? {}),
        };
      })()`);
      return {
        pass:
          state.h1 === 'Investigation Results' &&
          state.heading.includes('AI analysis result unavailable') &&
          state.text.includes('AI-generated results are held only in this browser tab memory') &&
          state.text.includes('No stored or fabricated analysis is shown.') &&
          state.hasResultsBody === false &&
          state.hasDemoNotice === false &&
          state.hasSummary === false &&
          state.hasRawMarker === false &&
          state.hasCta === true &&
          !state.storage.includes(RAW_MARKER) &&
          !state.history.includes(RAW_MARKER),
        detail: {
          h1: state.h1,
          headings: state.heading,
          hasResultsBody: state.hasResultsBody,
          hasDemoNotice: state.hasDemoNotice,
          hasSummary: state.hasSummary,
          hasRawMarker: state.hasRawMarker,
          hasCta: state.hasCta,
        },
      };
    });

    await check('privacy: reloading an AI results URL clears the in-memory result and raw content, showing a safe unavailable state', async () => {
      mockState.mode = 'success';
      mockState.delayMs = 0;
      await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
      await selectMessageMode();
      await setInputValue('#message-input', TEST_MESSAGE);
      await clickSelector('#ai-consent-checkbox');
      await clickSelector('#investigate-btn');
      await waitForAiResults(10000);
      const resultsPath = await evalValue('location.pathname');
      await send('Page.reload');
      await waitFor(
        async () =>
          await evalValue(
            `Boolean(Array.from(document.querySelectorAll('main h2')).find((h) => h.innerText.trim() === 'AI analysis result unavailable'))`,
          ),
        12000,
        'AI unavailable after reload',
      );
      const state = await evalValue(`(() => {
        const main = document.querySelector('main');
        const text = main?.innerText ?? '';
        return {
          pathname: location.pathname,
          h1: (main?.querySelector('h1')?.innerText ?? '').trim(),
          hasResultsBody: Boolean(document.querySelector('#ai-results-report-body')),
          hasSummary: text.includes('The synthetic message asks for a fee'),
          hasRawMarker: text.includes(${JSON.stringify(RAW_MARKER)}),
          hasUnavailableBody: text.includes('Run a new message analysis to continue.'),
          storage: JSON.stringify({ local: localStorage, session: sessionStorage }),
          history: JSON.stringify(history.state ?? {}),
          localKeys: Object.keys(localStorage).sort(),
          sessionKeys: Object.keys(sessionStorage).sort(),
        };
      })()`);
      return {
        pass:
          state.pathname === resultsPath &&
          state.h1 === 'Investigation Results' &&
          state.hasResultsBody === false &&
          state.hasSummary === false &&
          state.hasRawMarker === false &&
          state.hasUnavailableBody === true &&
          !state.storage.includes(RAW_MARKER) &&
          !state.history.includes(RAW_MARKER) &&
          state.localKeys.join(',') === SESSION_KEY &&
          state.sessionKeys.length === 0,
        detail: {
          pathname: state.pathname,
          hasResultsBody: state.hasResultsBody,
          hasSummary: state.hasSummary,
          hasRawMarker: state.hasRawMarker,
          hasUnavailableBody: state.hasUnavailableBody,
          localKeys: state.localKeys,
          sessionKeys: state.sessionKeys,
        },
      };
    });

    const QUICK_MESSAGE =
      'SYNTHETIC QUICK MESSAGE phase19-quick-marker-91bc: Please share code 000000 with our agent.';

    await check('privacy: Overview Quick Actions Message prefill uses in-memory handoff only; raw message never enters history state, URL, or browser storage', async () => {
      await gotoPath('/overview', APP_URL, '/overview');
      await clickText('[role="tab"]', 'Message', {
        exact: true,
        rootSelector: 'main section[aria-labelledby="quick-investigate-heading"]',
      });
      await waitFor(
        async () => await evalValue(`document.querySelector('#artifact-input')?.value === ''`),
        2000,
        'quick action ready',
      );
      await setInputValue('#artifact-input', QUICK_MESSAGE);
      await clickText('button', 'Investigate', {
        exact: true,
        rootSelector: 'main section[aria-labelledby="quick-investigate-heading"]',
      });
      await waitPath('/investigations/new');
      await waitFor(
        async () => (await evalValue(`document.querySelector('#message-input')?.value ?? ''`)) === QUICK_MESSAGE,
        4000,
        'prefilled message',
      );
      const state = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        return {
          pathname: location.pathname,
          search: location.search,
          href: location.href,
          messageValue: document.querySelector('#message-input')?.value ?? null,
          history: JSON.stringify(history.state ?? {}),
          storage: JSON.stringify({ local: localStorage, session: sessionStorage }),
          consentChecked: Boolean(document.querySelector('#ai-consent-checkbox')?.checked),
          submitLabel: norm(document.querySelector('#investigate-btn')?.innerText),
          aiChipText: norm(document.querySelector('main header [title]')?.innerText),
          banner: norm(document.querySelector('#demo-context-banner')?.innerText),
          keyInDom: document.documentElement.outerHTML.includes(${JSON.stringify(TEST_API_KEY)}),
        };
      })()`);
      return {
        pass:
          state.pathname === '/investigations/new' &&
          state.search === '' &&
          !state.href.includes('phase19-quick-marker-91bc') &&
          state.messageValue === QUICK_MESSAGE &&
          !state.history.includes('phase19-quick-marker-91bc') &&
          !state.storage.includes('phase19-quick-marker-91bc') &&
          state.consentChecked === false &&
          state.submitLabel === 'Analyze Message with Sarvam AI' &&
          state.aiChipText.startsWith('Sarvam AI Analysis') &&
          state.banner.includes('Prefilled context.') &&
          state.banner.includes('Message analysis sends the message to Sarvam AI through the ScamSaathi backend only after explicit consent') &&
          state.keyInDom === false,
        detail: {
          pathname: state.pathname,
          search: state.search,
          prefilledCorrectly: state.messageValue === QUICK_MESSAGE,
          historyStateHasMarker: state.history.includes('phase19-quick-marker-91bc'),
          storageHasMarker: state.storage.includes('phase19-quick-marker-91bc'),
          consentChecked: state.consentChecked,
          submitLabel: state.submitLabel,
          aiChipText: state.aiChipText,
          banner: state.banner,
        },
      };
    });

    await check('frontend: failed analysis shows safe error + manual retry on New Investigation without any demo fallback; retry succeeds', async () => {
      mockState.mode = 'fail500';
      mockState.delayMs = 0;
      const before = mockState.requests.length;
      await clickSelector('#ai-consent-checkbox');
      await clickSelector('#investigate-btn');
      await waitForError(9000);
      const errorState = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        const panel = document.querySelector('#ai-analysis-error');
        const text = norm(panel?.innerText);
        const retry = document.querySelector('#ai-analysis-retry-btn');
        return {
          pathname: location.pathname,
          panelText: text,
          heading: norm(panel?.querySelector('h2')?.innerText),
          message: norm(document.querySelector('#ai-analysis-error-message')?.innerText),
          retryText: norm(retry?.innerText),
          retryDisabled: Boolean(retry?.disabled),
          hasResultsBody: Boolean(document.querySelector('#ai-results-report-body')),
          hasDemoChip: Boolean(document.querySelector('#results-demo-chip')),
          hasDemoNotice: Boolean(document.querySelector('#results-demo-notice')),
          containsUpstreamMarker: document.documentElement.outerHTML.includes('UPSTREAM_SENSITIVE_MARKER'),
          containsKey: document.documentElement.outerHTML.includes(${JSON.stringify(TEST_API_KEY)}),
          containsQuickMarkerInError: text.includes('phase19-quick-marker-91bc'),
          containsKeyInError: text.includes(${JSON.stringify(TEST_API_KEY)}),
          resultsInDom: document.documentElement.outerHTML.includes('The synthetic message asks for a fee'),
          history: JSON.stringify(history.state ?? {}),
          storage: JSON.stringify({ local: localStorage, session: sessionStorage }),
        };
      })()`);
      await screenshot('desktop-1440-ai-error.png', { full: true });
      const attempts = mockState.requests.length - before;

      mockState.mode = 'success';
      mockState.delayMs = 0;
      await clickSelector('#ai-analysis-retry-btn');
      await waitForAiResults(10000);
      const retrySnap = await aiResultsSnapshot();
      return {
        pass:
          errorState.pathname === '/investigations/new' &&
          errorState.heading === 'AI analysis could not be completed' &&
          errorState.message === 'AI analysis is temporarily unavailable. Please try again later.' &&
          errorState.panelText.includes('Reference:') &&
          errorState.panelText.includes('Your message was not submitted and no demo result was substituted.') &&
          errorState.retryText === 'Try Again' &&
          errorState.retryDisabled === false &&
          errorState.hasResultsBody === false &&
          errorState.hasDemoChip === false &&
          errorState.hasDemoNotice === false &&
          errorState.containsUpstreamMarker === false &&
          errorState.containsKey === false &&
          errorState.containsQuickMarkerInError === false &&
          errorState.containsKeyInError === false &&
          errorState.resultsInDom === false &&
          !errorState.history.includes('phase19-quick-marker-91bc') &&
          !errorState.storage.includes('phase19-quick-marker-91bc') &&
          attempts === 2 &&
          retrySnap.pathname.startsWith('/investigations/results/INV-AI-') &&
          retrySnap.observedMessage === QUICK_MESSAGE &&
          retrySnap.summary.includes('The synthetic message asks for a fee') &&
          retrySnap.search === '' &&
          !retrySnap.markerInUrlOrHistory &&
          !retrySnap.markerInStorage &&
          retrySnap.storage.localKeys.join(',') === SESSION_KEY &&
          retrySnap.storage.sessionKeys.length === 0 &&
          retrySnap.keyInDom === false,
        detail: {
          error: {
            pathname: errorState.pathname,
            heading: errorState.heading,
            message: errorState.message,
            retryText: errorState.retryText,
            attempts,
            hasResultsBody: errorState.hasResultsBody,
            containsUpstreamMarker: errorState.containsUpstreamMarker,
            containsKey: errorState.containsKey,
          },
          retry: {
            pathname: retrySnap.pathname,
            search: retrySnap.search,
            observedMatches: retrySnap.observedMessage === QUICK_MESSAGE,
            summaryMasked: retrySnap.summary.includes('example-verify[.]test'),
            storageKeys: retrySnap.storage.localKeys,
          },
        },
      };
    });

    await check('frontend: malformed provider output produces a safe error, never renders raw upstream content, and allows manual retry', async () => {
      mockState.mode = 'invalid-content';
      mockState.delayMs = 0;
      await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
      await selectMessageMode();
      const invalidMessage =
        'SYNTHETIC INVALID PROVIDER TEST phase19-invalid-marker: Please share code 000000.';
      await setInputValue('#message-input', invalidMessage);
      await clickSelector('#ai-consent-checkbox');
      await clickSelector('#investigate-btn');
      await waitForError(8000);
      const state = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        const panel = document.querySelector('#ai-analysis-error');
        return {
          pathname: location.pathname,
          message: norm(document.querySelector('#ai-analysis-error-message')?.innerText),
          panelText: norm(panel?.innerText),
          retryText: norm(document.querySelector('#ai-analysis-retry-btn')?.innerText),
          hasResultsBody: Boolean(document.querySelector('#ai-results-report-body')),
          hasRawProviderContent: document.documentElement.outerHTML.includes('not-json-provider-content'),
          hasMockSummary: document.documentElement.outerHTML.includes('The synthetic message asks for a fee'),
          hasDemoChip: Boolean(document.querySelector('#results-demo-chip')),
          hasKey: document.documentElement.outerHTML.includes(${JSON.stringify(TEST_API_KEY)}),
        };
      })()`);
      mockState.mode = 'success';
      await clickSelector('#ai-analysis-retry-btn');
      await waitForAiResults(10000);
      const retrySnap = await aiResultsSnapshot();
      return {
        pass:
          state.pathname === '/investigations/new' &&
          state.message === 'The AI service returned an unexpected response. Please try again later.' &&
          state.retryText === 'Try Again' &&
          state.hasResultsBody === false &&
          state.hasRawProviderContent === false &&
          state.hasMockSummary === false &&
          state.hasDemoChip === false &&
          state.hasKey === false &&
          !state.panelText.includes('not-json-provider-content') &&
          retrySnap.pathname.startsWith('/investigations/results/INV-AI-') &&
          retrySnap.observedMessage === invalidMessage &&
          retrySnap.summary.includes('The synthetic message asks for a fee') &&
          !retrySnap.markerInUrlOrHistory &&
          !retrySnap.markerInStorage,
        detail: {
          errorMessage: state.message,
          hasRawProviderContent: state.hasRawProviderContent,
          hasMockSummary: state.hasMockSummary,
          hasDemoChip: state.hasDemoChip,
          retryPathname: retrySnap.pathname,
        },
      };
    });

    await check('frontend regression: URL demo mode still renders a clearly labelled synthetic demo result from memory without raw artifact in history/URL/storage', async () => {
      mockState.mode = 'success';
      mockState.delayMs = 0;
      await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
      const demoUrl = 'https://example.test/demo-link-phase19';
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
        const main = document.querySelector('main');
        return {
          pathname: location.pathname,
          search: location.search,
          href: location.href,
          history: JSON.stringify(history.state ?? {}),
          storage: JSON.stringify({ local: localStorage, session: sessionStorage }),
          demoChip: norm(document.querySelector('#results-demo-chip')?.innerText),
          demoNotice: norm(document.querySelector('#results-demo-notice')?.innerText),
          riskBadge: norm(document.querySelector('#risk-badge')?.innerText),
          artifactValue: norm(document.querySelector('#artifact-value')?.innerText),
          hasAiNotice: Boolean(document.querySelector('#ai-results-notice')),
          hasAiChip: Boolean(document.querySelector('#results-ai-chip')),
          localKeys: Object.keys(localStorage).sort(),
          sessionKeys: Object.keys(sessionStorage).sort(),
        };
      })()`);
      return {
        pass:
          state.pathname.startsWith('/investigations/results/INV-DEMO-') &&
          state.search === '' &&
          !state.href.includes('example.test') &&
          !state.history.includes('example.test') &&
          !state.history.includes('demo-link-phase19') &&
          !state.storage.includes('demo-link-phase19') &&
          state.demoChip === 'Demonstration Data' &&
          state.demoNotice.includes('Demonstration preview.') &&
          state.riskBadge === 'High Risk' &&
          state.artifactValue === demoUrl &&
          state.hasAiNotice === false &&
          state.hasAiChip === false &&
          state.localKeys.join(',') === SESSION_KEY &&
          state.sessionKeys.length === 0,
        detail: {
          pathname: state.pathname,
          demoChip: state.demoChip,
          riskBadge: state.riskBadge,
          artifactValue: state.artifactValue,
          historyHasArtifact: state.history.includes('demo-link-phase19'),
          storageHasArtifact: state.storage.includes('demo-link-phase19'),
          hasAiNotice: state.hasAiNotice,
          hasAiChip: state.hasAiChip,
        },
      };
    });

    await check('privacy/security: browser never calls Sarvam directly, API key never reaches browser/bundle, live API test NOT PERFORMED, and backend logs contain no raw message or key', async () => {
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
        const { readdir } = await import('node:fs/promises');
        const files = await readdir(bundleDir);
        const jsFiles = files.filter((f) => f.endsWith('.js'));
        const patterns = [
          'SARVAM_API_KEY',
          'api-subscription-key',
          '/v2/chat/completions',
          'api.sarvam.ai',
          TEST_API_KEY,
        ];
        const hits = [];
        for (const file of jsFiles) {
          const content = await (await import('node:fs/promises')).readFile(path.join(bundleDir, file), 'utf8');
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
        hasQuickMarker: logs.includes('phase19-quick-marker-91bc'),
        hasInvalidMarker: logs.includes('phase19-invalid-marker'),
        hasUpstreamMarker: logs.includes('UPSTREAM_SENSITIVE_MARKER'),
        hasSecretQueryToken: logs.includes('secret123'),
        hasSarvamKeyName: logs.includes('SARVAM_API_KEY'),
        hasRequestCompleted: logs.includes('request_completed'),
        hasRetryLog: logs.includes('sarvam_retry'),
      };
      results.backendLogScan = logScan;
      results.mockUpstreamRequestCount = mockState.requests.length;

      const allMockUrlsValid = mockState.requests.every((r) => r.url === '/v2/chat/completions');
      const liveEnvKey = process.env.SARVAM_API_KEY;
      return {
        pass:
          apiRequests.length >= 5 &&
          apiRequests.every(
            (r) =>
              r.url === `${BACKEND_URL}/api/ai/analyze-message` &&
              (r.method === 'POST' || r.method === 'OPTIONS'),
          ) &&
          postApiRequests.length >= 4 &&
          sarcomRequests.length === 0 &&
          apiRequests.every((r) => !r.url.includes(RAW_MARKER) && !r.url.includes('phase19-quick-marker-91bc') && !r.url.includes('phase19-invalid-marker')) &&
          !currentState.local.includes(TEST_API_KEY) &&
          !currentState.session.includes(TEST_API_KEY) &&
          !currentState.html.includes(TEST_API_KEY) &&
          !currentState.text.includes(TEST_API_KEY) &&
          !logs.includes(TEST_API_KEY) &&
          logScan.hasKey === false &&
          logScan.hasRawMarker === false &&
          logScan.hasQuickMarker === false &&
          logScan.hasInvalidMarker === false &&
          logScan.hasUpstreamMarker === false &&
          logScan.hasSecretQueryToken === false &&
          logScan.hasSarvamKeyName === false &&
          logScan.hasRequestCompleted === true &&
          logScan.hasRetryLog === true &&
          allMockUrlsValid &&
          mockState.requests.length >= 4 &&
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
          liveEnvKeyPresent: typeof liveEnvKey === 'string',
        },
      };
    });

    /* ---------------------------- RESPONSIVE VISUAL ------------------------- */
    await setViewport(1440, 900);
    await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
    await selectMessageMode();
    await setInputValue('#message-input', TEST_MESSAGE);
    await sleep(180);
    const desktopConsentOverflow = await overflowScan();
    await screenshot('desktop-1440-message-consent.png', { full: true });

    await check('responsive: desktop 1440x900 New Investigation message consent fits the viewport with no horizontal overflow or clipped controls', async () => {
      const layout = await evalValue(`(() => {
        const box = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
        };
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          consent: box('[aria-labelledby="ai-consent-heading"]'),
          checkboxLabel: box('label[for="ai-consent-checkbox"]'),
          message: box('#message-input'),
          investigate: box('#investigate-btn'),
          clear: box('#clear-form-btn'),
          chip: norm(document.querySelector('main header [title]')?.innerText),
          submitLabel: norm(document.querySelector('#investigate-btn')?.innerText),
          docScrollWidth: document.documentElement.scrollWidth,
        };
      })()`);
      return {
        pass:
          layout.vw === 1440 &&
          layout.vh === 900 &&
          layout.consent.left >= 0 &&
          layout.consent.right <= 1440 &&
          layout.checkboxLabel.left >= 0 &&
          layout.checkboxLabel.right <= 1440 &&
          layout.message.left >= 0 &&
          layout.message.right <= 1440 &&
          layout.investigate.right <= 1440 &&
          layout.clear.left >= 0 &&
          layout.chip.startsWith('Sarvam AI Analysis') &&
          layout.submitLabel === 'Analyze Message with Sarvam AI' &&
          layout.docScrollWidth <= 1440 &&
          desktopConsentOverflow.offenderCount === 0,
        detail: { layout, overflow: desktopConsentOverflow },
      };
    });

    await setViewport(768, 1024);
    await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
    await selectMessageMode();
    await setInputValue('#message-input', TEST_MESSAGE);
    await sleep(200);
    const tabletConsentOverflow = await overflowScan();
    await screenshot('tablet-768-message-consent.png', { full: true });

    await check('responsive: tablet 768x1024 consent screen fits without overflow and primary controls meet the 44px touch minimum', async () => {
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
          checkboxLabel: box('label[for="ai-consent-checkbox"]'),
          investigate: box('#investigate-btn'),
          clear: box('#clear-form-btn'),
          consent: box('[aria-labelledby="ai-consent-heading"]'),
          docScrollWidth: document.documentElement.scrollWidth,
        };
      })()`);
      return {
        pass:
          layout.vw === 768 &&
          layout.vh === 1024 &&
          layout.consent.left >= 0 &&
          layout.consent.right <= 768 &&
          layout.checkboxLabel.width >= 44 &&
          layout.checkboxLabel.height >= 44 &&
          layout.investigate.width >= 44 &&
          layout.investigate.height >= 44 &&
          layout.clear.width >= 44 &&
          layout.clear.height >= 44 &&
          layout.docScrollWidth <= 768 &&
          tabletConsentOverflow.offenderCount === 0,
        detail: { layout, overflow: tabletConsentOverflow },
      };
    });

    mockState.mode = 'success';
    mockState.delayMs = 0;
    await clickSelector('#ai-consent-checkbox');
    await clickSelector('#investigate-btn');
    await waitForAiResults(10000);
    await sleep(200);
    const tabletResultsOverflow = await overflowScan();
    await screenshot('tablet-768-ai-results.png', { full: true });

    await check('responsive: tablet 768x1024 AI results fit without horizontal overflow and keep the four evidence lanes in a readable two-column grid', async () => {
      const snap = await aiResultsSnapshot();
      const layout = await evalValue(`(() => {
        const lanes = Array.from(document.querySelectorAll('[data-ai-lane]')).map((el) => {
          const r = el.getBoundingClientRect();
          return { key: el.getAttribute('data-ai-lane'), left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), width: Math.round(r.width) };
        });
        const summary = document.querySelector('#ai-summary-card')?.getBoundingClientRect();
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          lanes,
          summary: summary ? { left: Math.round(summary.left), right: Math.round(summary.right) } : null,
          docScrollWidth: document.documentElement.scrollWidth,
        };
      })()`);
      const laneByKey = Object.fromEntries(layout.lanes.map((l) => [l.key, l]));
      return {
        pass:
          layout.vw === 768 &&
          layout.vh === 1024 &&
          layout.docScrollWidth <= 768 &&
          tabletResultsOverflow.offenderCount === 0 &&
          layout.summary.left >= 0 &&
          layout.summary.right <= 768 &&
          layout.lanes.length === 4 &&
          layout.lanes.every((l) => l.left >= 0 && l.right <= 768) &&
          laneByKey['observed-facts'].top === laneByKey['analytical-observations'].top &&
          laneByKey['observed-facts'].left < laneByKey['analytical-observations'].left &&
          laneByKey['external-intelligence'].top > laneByKey['observed-facts'].top &&
          laneByKey['external-intelligence'].top === laneByKey['unverified-community-claims'].top &&
          snap.observedMessage === TEST_MESSAGE &&
          snap.summary.includes('example-verify[.]test') &&
          snap.lanes.length === 4 &&
          snap.forbiddenLabels.length === 0 &&
          snap.keyInDom === false,
        detail: { layout, overflow: tabletResultsOverflow, summary: snap.summary.slice(0, 120) },
      };
    });

    await setViewport(390, 844);
    await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
    await selectMessageMode();
    await setInputValue('#message-input', TEST_MESSAGE);
    await sleep(200);
    const mobileConsentOverflow = await overflowScan();
    await screenshot('mobile-390-message-consent.png', { full: true });

    await check('responsive: mobile 390x844 consent screen stacks cleanly without overflow and primary controls meet the 44px touch minimum', async () => {
      const layout = await evalValue(`(() => {
        const box = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) };
        };
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          checkboxLabel: box('label[for="ai-consent-checkbox"]'),
          investigate: box('#investigate-btn'),
          clear: box('#clear-form-btn'),
          consent: box('[aria-labelledby="ai-consent-heading"]'),
          chip: norm(document.querySelector('main header [title]')?.innerText),
          submitLabel: norm(document.querySelector('#investigate-btn')?.innerText),
          docScrollWidth: document.documentElement.scrollWidth,
          overflowX: getComputedStyle(document.documentElement).overflowX,
        };
      })()`);
      return {
        pass:
          layout.vw === 390 &&
          layout.vh === 844 &&
          layout.consent.left >= 0 &&
          layout.consent.right <= 390 &&
          layout.checkboxLabel.width >= 44 &&
          layout.checkboxLabel.height >= 44 &&
          layout.investigate.width >= 44 &&
          layout.investigate.height >= 44 &&
          layout.clear.width >= 44 &&
          layout.clear.height >= 44 &&
          layout.chip.startsWith('Sarvam AI Analysis') &&
          layout.submitLabel === 'Analyze Message with Sarvam AI' &&
          layout.docScrollWidth <= 390 &&
          mobileConsentOverflow.offenderCount === 0,
        detail: { layout, overflow: mobileConsentOverflow },
      };
    });

    mockState.mode = 'success';
    mockState.delayMs = 0;
    await clickSelector('#ai-consent-checkbox');
    await clickSelector('#investigate-btn');
    await waitForAiResults(10000);
    await sleep(220);
    const mobileResultsOverflow = await overflowScan();
    await screenshot('mobile-390-ai-results.png', { full: true });

    await check('responsive: mobile 390x844 AI results stack without horizontal overflow and keep all four evidence lanes readable', async () => {
      const snap = await aiResultsSnapshot();
      const layout = await evalValue(`(() => {
        const lanes = Array.from(document.querySelectorAll('[data-ai-lane]')).map((el) => {
          const r = el.getBoundingClientRect();
          return { key: el.getAttribute('data-ai-lane'), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), width: Math.round(r.width) };
        });
        const summary = document.querySelector('#ai-summary-card')?.getBoundingClientRect();
        return {
          vw: window.innerWidth,
          vh: window.innerHeight,
          lanes,
          summary: summary ? { left: Math.round(summary.left), right: Math.round(summary.right) } : null,
          docScrollWidth: document.documentElement.scrollWidth,
        };
      })()`);
      const sorted = [...layout.lanes].sort((a, b) => a.top - b.top);
      const stackedOrderOk =
        sorted.length === 4 &&
        sorted.every((lane, index) => index === 0 || (lane.top > sorted[index - 1].top && Math.abs(lane.left - sorted[0].left) <= 2));
      return {
        pass:
          layout.vw === 390 &&
          layout.vh === 844 &&
          layout.docScrollWidth <= 390 &&
          mobileResultsOverflow.offenderCount === 0 &&
          layout.summary.left >= 0 &&
          layout.summary.right <= 390 &&
          layout.lanes.length === 4 &&
          layout.lanes.every((l) => l.left >= 0 && l.right <= 390) &&
          stackedOrderOk &&
          snap.observedMessage === TEST_MESSAGE &&
          snap.summary.includes('example-verify[.]test') &&
          snap.lanes.length === 4 &&
          snap.forbiddenLabels.length === 0 &&
          snap.keyInDom === false &&
          snap.storage.localKeys.join(',') === SESSION_KEY &&
          snap.storage.sessionKeys.length === 0,
        detail: {
          layout: { vw: layout.vw, vh: layout.vh, summary: layout.summary, lanes: sorted, docScrollWidth: layout.docScrollWidth },
          overflow: mobileResultsOverflow,
          summary: snap.summary.slice(0, 120),
        },
      };
    });

    mockState.mode = 'fail500';
    mockState.delayMs = 0;
    await freshNewInvestigation(APP_URL, { value: (freshCounter += 1) });
    await selectMessageMode();
    await setInputValue('#message-input', TEST_MESSAGE);
    await clickSelector('#ai-consent-checkbox');
    await clickSelector('#investigate-btn');
    await waitForError(9000);
    const mobileErrorOverflow = await overflowScan();
    await screenshot('mobile-390-ai-error.png', { full: true });

    await check('responsive: mobile 390x844 error state fits without overflow and exposes an accessible retry control >=44px', async () => {
      const layout = await evalValue(`(() => {
        const panel = document.querySelector('#ai-analysis-error');
        const retry = document.querySelector('#ai-analysis-retry-btn');
        const r = panel?.getBoundingClientRect();
        const br = retry?.getBoundingClientRect();
        return {
          vw: window.innerWidth,
          panel: r ? { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) } : null,
          retry: br ? { left: Math.round(br.left), right: Math.round(br.right), width: Math.round(br.width), height: Math.round(br.height) } : null,
          message: (document.querySelector('#ai-analysis-error-message')?.innerText ?? '').trim(),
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
          layout.message === 'AI analysis is temporarily unavailable. Please try again later.' &&
          layout.role === 'alert' &&
          layout.docScrollWidth <= 390 &&
          mobileErrorOverflow.offenderCount === 0,
        detail: { layout, overflow: mobileErrorOverflow },
      };
    });
    mockState.mode = 'success';

    /* --------------------------- PRODUCTION PREVIEW ------------------------- */
    await setViewport(1440, 900);
    const PROD_MESSAGE =
      'SYNTHETIC PRODUCTION PREVIEW TEST phase19-prod-marker-64ad: Pay a small fee at https://example-verify.test/pay and share code 000000.';
    await gotoPath('/login', PROD_URL, '/login');
    await clearStorage();
    await seedSession();
    await freshNewInvestigation(PROD_URL, { value: (freshCounter += 1) });
    await selectMessageMode();
    await setInputValue('#message-input', PROD_MESSAGE);
    await clickSelector('#ai-consent-checkbox');
    await clickSelector('#investigate-btn');
    await waitForAiResults(12000);
    const prodSnap = await aiResultsSnapshot();
    const prodOverflow = await overflowScan();
    await screenshot('production-preview-ai-results.png', { full: true });

    await check('production preview: built frontend on 4173 calls the backend through allowed CORS and renders AI results with four lanes, masking, no risk label, and no raw message in URL/history/storage', async () => {
      const apiRequests = results.browserApiRequests.filter((r) => r.url.includes('/api/'));
      const laneByKey = Object.fromEntries(prodSnap.lanes.map((lane) => [lane.key, lane.text]));
      return {
        pass:
          prodSnap.h1 === 'Investigation Results' &&
          prodSnap.aiChip === 'Sarvam AI Analysis' &&
          prodSnap.headerStatus === 'AI-generated (unverified)' &&
          prodSnap.pathname.startsWith('/investigations/results/INV-AI-') &&
          prodSnap.search === '' &&
          prodSnap.observedMessage === PROD_MESSAGE &&
          prodSnap.summary.includes('The synthetic message asks for a fee and a verification code.') &&
          prodSnap.lanes.length === 4 &&
          laneByKey['external-intelligence'].includes('Not checked') &&
          laneByKey['unverified-community-claims'].includes('Not connected') &&
          prodSnap.noRisk === 'No final risk classification assigned' &&
          prodSnap.forbiddenLabels.length === 0 &&
          prodSnap.confidenceHits.length === 0 &&
          prodSnap.demoChip === null &&
          prodSnap.riskBadge === false &&
          prodSnap.markerInUrlOrHistory === false &&
          prodSnap.markerInStorage === false &&
          prodSnap.storage.localKeys.join(',') === SESSION_KEY &&
          prodSnap.storage.sessionKeys.length === 0 &&
          !prodSnap.storage.local.includes('phase19-prod-marker-64ad') &&
          prodSnap.keyInDom === false &&
          prodOverflow.offenderCount === 0 &&
          prodOverflow.docScrollWidth <= 1440 &&
          apiRequests.some((r) => r.url === `${BACKEND_URL}/api/ai/analyze-message` && r.method === 'POST'),
        detail: {
          pathname: prodSnap.pathname,
          h1: prodSnap.h1,
          aiChip: prodSnap.aiChip,
          summaryMasked: prodSnap.summary.includes('example-verify[.]test'),
          laneKeys: prodSnap.lanes.map((l) => l.key),
          storageKeys: prodSnap.storage.localKeys,
          overflow: prodOverflow,
          backendAnalysisRequestsObserved: apiRequests.filter((r) => r.url === `${BACKEND_URL}/api/ai/analyze-message`).length,
        },
      };
    });

    /* ------------------------- RUNTIME / CONSOLE --------------------------- */
    await check('runtime: no unexpected console errors, no console leakage of key/raw test markers, and live Sarvam API test marked NOT PERFORMED', async () => {
      const ignored = (entry) =>
        entry.includes('vite') ||
        entry.includes('React DevTools') ||
        entry.includes('font-weight:bold');
      const errors = results.consoleErrors.filter((entry) => !ignored(entry));
      const consoleText = latestConsoleTexts.join('\n');
      const leakedMarkers = [
        TEST_API_KEY,
        RAW_MARKER,
        'phase19-quick-marker-91bc',
        'phase19-invalid-marker',
        'phase19-prod-marker-64ad',
        'UPSTREAM_SENSITIVE_MARKER',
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
/* FINISH                                                                     */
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
  await writeFile(path.join(outDir, 'report.json'), JSON.stringify(results, null, 2));
  console.log(`\nReport written: ${path.join('docs', 'verification', 'phase-19', 'report.json')}`);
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
