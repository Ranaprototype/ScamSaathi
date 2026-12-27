/**
 * Phase 16 — Community Report Detail verification harness.
 *
 * Drives the real app in headless Chrome via CDP against the Vite dev server (5173) and the
 * production preview (4173). Every check is recorded in docs/verification/phase-16/report.json,
 * which is written even if a step fails. All waits are bounded so the script always terminates.
 *
 * Run: node scripts/verify-phase16.mjs
 */

import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = process.env.PHASE16_APP_URL ?? 'http://localhost:5173';
const PROD_URL = process.env.PHASE16_PROD_URL ?? 'http://localhost:4173';
const PORT = Number(process.env.PHASE16_CDP_PORT ?? 9370);
const SESSION_KEY = 'scamsaathi.demo-session.v1';

const ROOT = process.cwd();
const profileDir = path.resolve(ROOT, 'node_modules/.tmp/chrome-phase16');
const outDir = path.resolve(ROOT, 'docs/verification/phase-16');
const shotsDir = path.join(outDir, 'screenshots');
const viteBin = path.resolve(ROOT, 'node_modules/vite/bin/vite.js');

const DETAIL_ID = 'CR-2026-0842';
const DETAIL_PATH = `/community-reports/${DETAIL_ID}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = {
  phase: '16',
  startedAt: new Date().toISOString(),
  environment: {
    appUrl: APP_URL,
    prodUrl: PROD_URL,
    cdpPort: PORT,
    chrome: CHROME,
    devServer: null,
    previewServer: null,
  },
  checks: {},
  screenshots: [],
  consoleErrors: [],
  consoleWarnings: [],
  downloads: [],
  serverLog: [],
  preExistingWarnings: {
    note: 'Pre-existing environment/build warnings observed during Phase 16 verification; unrelated to Phase 16 changes and not counted as verification failures.',
    build: [
      'Rollup annotation warnings from node_modules/zod/v4/core/regexes.js and util.js (pre-existing dependency comments).',
      'Vite chunk-size recommendation notice (>500 kB) from the existing application bundle.',
    ],
    browser: [
      'External Google Fonts stylesheet failures and favicon requests are recorded as warnings when offline/blocked; counted separately from app runtime errors.',
    ],
  },
};

function logServer(tag, chunk) {
  const text = String(chunk).trim();
  if (text) results.serverLog.push(`[${tag}] ${text.slice(0, 400)}`);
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

let ws;
let nextId = 0;
let chrome = null;
let devServer = null;
let previewServer = null;
const pending = new Map();
const downloadEvents = [];
results.downloads = downloadEvents;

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
  if (!pass) console.log(`      ${JSON.stringify(detail).slice(0, 900)}`);
}

/** Runs a verification unit, capturing thrown errors as failed checks instead of aborting. */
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

/* ------------------------------- input helpers ------------------------------ */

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

async function pressTab(shift = false) {
  await pressKey('Tab', 'Tab', 9, shift ? 8 : 0);
}

async function pressEscape() {
  await send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key: 'Escape',
    code: 'Escape',
    windowsVirtualKeyCode: 27,
    nativeVirtualKeyCode: 27,
  });
  await sleep(250);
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
  await sleep(240);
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
  await sleep(240);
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
  await sleep(220);
}

async function clickSelector(selector) {
  const pos = await evalValue(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, disabled: Boolean(el.disabled) };
  })()`);
  if (!pos) {
    const debug = await evalValue(
      `({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent?.trim() ?? null, dialog: Boolean(document.querySelector('[role="dialog"]')) })`,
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
    const visible = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden'; };
    let found = null;
    for (const root of roots) {
      const els = Array.from(root.querySelectorAll(${JSON.stringify(scope)})).filter(visible);
      found = els.find((e) => { const t = (e.innerText || '').replace(/\\s+/g, ' ').trim(); return ${exact ? 't === wanted' : 't.includes(wanted)'}; });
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

async function setViewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(300);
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
    `Promise.race([document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 2000))]).then(() => true)`,
  );
  await sleep(260);
}

async function gotoPath(pathname, base = APP_URL, expectPath = null) {
  await gotoUrl(appUrl(pathname, base), expectPath);
}

async function waitPath(pathname, timeout = 6000) {
  await waitFor(
    async () => (await evalValue('location.pathname')) === pathname,
    timeout,
    `path ${pathname}`,
  );
  await sleep(240);
}

async function waitForDetail(id, timeout = 8000) {
  await waitFor(
    async () =>
      await evalValue(
        `document.querySelector('#summary-report-id')?.innerText.trim() === ${JSON.stringify(id)}`,
      ),
    timeout,
    `detail ${id}`,
  );
  await sleep(180);
}

async function waitForMissing(timeout = 6000) {
  await waitFor(
    async () => await evalValue(`Boolean(document.querySelector('#report-missing-state'))`),
    timeout,
    'missing-report state',
  );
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

async function readSpy() {
  return await evalValue(`({
    fetch: window.__apiSpy?.fetch ?? 0,
    xhr: window.__apiSpy?.xhr ?? 0,
    beacon: window.__apiSpy?.beacon ?? 0,
    urls: (window.__apiSpy?.urls ?? []).slice(0, 12),
    resources: performance.getEntriesByType('resource').length,
    localStorageKeys: Object.keys(localStorage).sort(),
    sessionStorageKeys: Object.keys(sessionStorage).sort()
  })`);
}

/* ------------------------------ clipboard stubs ----------------------------- */

async function installClipboardStub() {
  await evalValue(`(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { window.__copied.push(text); } },
    });
    return true;
  })()`);
}

async function installFailingClipboard() {
  await evalValue(`(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__copied.push('attempted:' + text);
          throw new Error('Clipboard permission denied for verification');
        },
      },
    });
    window.__origExecCommand = document.execCommand.bind(document);
    document.execCommand = () => false;
    return true;
  })()`);
}

async function restoreClipboardAfterFailure() {
  await evalValue(`(() => {
    try { delete document.execCommand; } catch (error) { document.execCommand = window.__origExecCommand; }
    return true;
  })()`);
  await installClipboardStub();
}

async function readCopied() {
  return await evalValue('window.__copied ?? []');
}

/* --------------------------------- captures -------------------------------- */

async function screenshot(name, { full = true } = {}) {
  await evalValue('window.scrollTo(0, 0)');
  await sleep(160);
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

const bodyText = () => evalValue('document.body.innerText');
const mainText = () => evalValue("document.querySelector('main')?.innerText ?? ''");
const hasText = async (text) => (await mainText()).includes(text);

async function waitForText(text, timeout = 2500) {
  await waitFor(() => hasText(text), timeout, `text "${text.slice(0, 60)}"`);
  return true;
}

async function dialogInfo() {
  return await evalValue(`(() => {
    const d = document.querySelector('[role="dialog"]');
    if (!d) return null;
    const labeled = d.getAttribute('aria-labelledby');
    const titleEl = labeled ? document.getElementById(labeled) : null;
    const descId = d.getAttribute('aria-describedby');
    const descEl = descId ? document.getElementById(descId) : null;
    const active = document.activeElement;
    const r = d.getBoundingClientRect();
    return {
      title: titleEl ? titleEl.innerText.trim() : '',
      description: descEl ? descEl.innerText.trim() : '',
      text: d.innerText.replace(/\\s+/g, ' ').trim(),
      ariaModal: d.getAttribute('aria-modal'),
      focusInside: d.contains(active),
      activeTag: active ? active.tagName.toLowerCase() : null,
      activeLabel: active ? (active.getAttribute('aria-label') || active.innerText || active.id || '').trim().slice(0, 50) : '',
      width: Math.round(r.width),
      height: Math.round(r.height),
      buttons: Array.from(d.querySelectorAll('button')).map((b) => ({
        text: (b.innerText || '').trim(),
        label: b.getAttribute('aria-label'),
        disabled: b.disabled,
      })),
    };
  })()`);
}

/* ========================================================================== */
/* PAGE-LEVEL SCANNERS                                                        */
/* ========================================================================== */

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
      bodyScrollWidth: document.body.scrollWidth,
      offenderCount: offenders.length,
      offenders: offenders.slice(0, 10),
    };
  })()`);
}

async function a11yScan() {
  return await evalValue(`(() => {
    const main = document.querySelector('main');
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none';
    };
    const h1s = Array.from(main.querySelectorAll('h1')).filter(visible).map((h) => (h.innerText || '').trim());
    const headings = Array.from(main.querySelectorAll('h1,h2,h3,h4')).filter(visible).map((h) => ({
      level: Number(h.tagName[1]),
      text: (h.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 70),
      id: h.id || null,
    }));
    const skips = [];
    for (let i = 1; i < headings.length; i += 1) {
      if (headings[i].level > headings[i - 1].level + 1) skips.push({ from: headings[i - 1], to: headings[i] });
    }
    const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
    const dupIds = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    const controls = Array.from(main.querySelectorAll('button, a[href], input, select, textarea')).filter(visible);
    const unnamed = [];
    const unlabeled = [];
    for (const el of controls) {
      const tag = el.tagName.toLowerCase();
      let name = (el.getAttribute('aria-label') || '').trim();
      if (!name && el.labels && el.labels.length) name = (el.labels[0].innerText || '').replace(/\\s+/g, ' ').trim();
      if (!name && (tag === 'button' || tag === 'a')) name = (el.innerText || el.getAttribute('title') || '').trim();
      if (!name) unnamed.push(tag + '#' + (el.id || '') + ':' + String(el.className).slice(0, 30));
      if (['input', 'select', 'textarea'].includes(tag) && (!el.labels || el.labels.length === 0) && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) {
        unlabeled.push(tag + '#' + (el.id || ''));
      }
    }
    const sections = Array.from(main.querySelectorAll('section')).map((s) => {
      const labelledBy = s.getAttribute('aria-labelledby');
      const ariaLabel = (s.getAttribute('aria-label') || '').trim();
      const label = labelledBy ? (document.getElementById(labelledBy)?.innerText || labelledBy) : ariaLabel || null;
      return { id: s.id, label };
    });
    const unlabeledSections = sections.filter((s) => !s.label).map((s) => s.id || 'section');
    let focusRule = false;
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        if (Array.from(sheet.cssRules || []).some((rule) => String(rule.cssText).includes(':focus-visible'))) focusRule = true;
      } catch (error) { /* cross-origin sheet */ }
    }
    return {
      h1Count: h1s.length,
      h1: h1s,
      headings,
      skips,
      dupIds,
      unnamed,
      unlabeled,
      controls: controls.length,
      sections,
      unlabeledSections,
      focusRule,
    };
  })()`);
}

async function honestyScan() {
  return await evalValue(`(() => {
    const raw = document.querySelector('main')?.innerText ?? '';
    const forbidden = [/\\bSafe\\b/i, /\\bNo Risk\\b/i, /\\bVerified Safe\\b/i, /\\bLow Risk\\b/i];
    const forbiddenHits = forbidden.filter((r) => r.test(raw)).map((r) => ({ pattern: String(r), match: (raw.match(r) || [])[0] }));
    const aiPatterns = [/\\bAI\\b/, /\\bLLM\\b/, /\\bGPT\\b/, /machine learning/i, /artificial intelligence/i, /\\bchatbot\\b/i];
    const aiHits = aiPatterns.filter((r) => r.test(raw)).map((r) => ({ pattern: String(r), match: (raw.match(r) || [])[0] }));
    const realtimePatterns = [/Last updated/i, /\\breal[- ]time\\b/i, /\\blive data\\b/i, /\\b\\d{2}:\\d{2}\\b/, /\\bUTC\\b/];
    const realtimeHits = realtimePatterns.filter((r) => r.test(raw)).map((r) => ({ pattern: String(r), match: (raw.match(r) || [])[0] }));
    const fabricatedTerms = [
      'Analyst Queue',
      'Automated Pre-Check',
      'Preliminary Pattern Match',
      'Elevated Pattern Similarity',
      'Pattern Similarity',
      'Assigned to moderator',
      'escalated to',
      'verified advisory',
      'CERT-In',
      'Cyber Crime Portal',
      'RBI',
      'NPCI',
      'Ministry',
      'police notice',
      'bank confirmation',
      'confirmed fraud',
      'verified fraud',
      'proven fraud',
      'independently verified',
      'successfully',
    ];
    const fabricatedHits = fabricatedTerms.filter((term) => raw.toLowerCase().includes(term.toLowerCase()));
    const externalNames = ['Advisory', 'Registry', 'Threat Feed'].filter((term) => {
      const idx = raw.toLowerCase().indexOf(term.toLowerCase());
      if (idx < 0) return false;
      const before = raw.slice(Math.max(0, idx - 30), idx).toLowerCase();
      return !before.includes('no ') && !before.includes('not ') && !before.includes('never');
    });
    return { forbiddenHits, aiHits, realtimeHits, fabricatedHits, externalNames };
  })()`);
}

async function touchTargetAudit() {
  return await evalValue(`(() => {
    const scope = Array.from(document.querySelectorAll('main, [role="dialog"]'));
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[aria-hidden="true"]');
    };
    const controls = [];
    const seen = new Set();
    for (const root of scope) {
      root.querySelectorAll('button, a[href], input, select, textarea').forEach((el) => {
        if (seen.has(el) || !visible(el)) return;
        seen.add(el);
        const r = el.getBoundingClientRect();
        controls.push({
          tag: el.tagName.toLowerCase(),
          id: el.id || null,
          label: (el.getAttribute('aria-label') || (el.labels && el.labels[0] ? el.labels[0].innerText : '') || el.innerText || el.id || '').replace(/\\s+/g, ' ').trim().slice(0, 48),
          w: Math.round(r.width),
          h: Math.round(r.height),
        });
      });
    }
    const small = controls.filter((c) => c.w < 44 || c.h < 44);
    return { total: controls.length, smallCount: small.length, small: small.slice(0, 12) };
  })()`);
}

async function ensureEvidenceCollapsed() {
  const expanded = await evalValue(
    `document.querySelector('#toggle-evidence-lanes-btn')?.getAttribute('aria-expanded') === 'true'`,
  );
  if (expanded) {
    await clickSelector('#toggle-evidence-lanes-btn');
    await waitFor(
      async () =>
        await evalValue(
          `document.querySelector('#toggle-evidence-lanes-btn')?.getAttribute('aria-expanded') === 'false'`,
        ),
      3000,
      'evidence lanes collapsed',
    );
  }
}

async function layoutSnapshot() {
  return await evalValue(`(() => {
    const rect = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { visible: r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden', left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const visible = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
    };
    const summaryDl = document.querySelector('#report-summary dl');
    const columnCount = (el) => (el ? getComputedStyle(el).gridTemplateColumns.split(' ').filter((part) => part && part !== 'none').length : 0);
    const desc = rect('#report-description-card');
    const evid = rect('#report-evidence-card');
    const timeline = rect('#report-timeline-section');
    const related = rect('#report-related-section');
    const back = rect('#back-to-reports-btn');
    const investigate = rect('#investigate-indicators-btn');
    const root = document.querySelector('#report-summary')?.parentElement;
    const rootRect = root ? (() => { const r = root.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) }; })() : null;
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      h1: document.querySelector('main h1')?.innerText.trim() ?? null,
      rootRect,
      summaryColumns: columnCount(summaryDl),
      desc,
      evid,
      timeline,
      related,
      back,
      investigate,
      descEvidenceSideBySide: Boolean(desc && evid && desc.visible && evid.visible && evid.left >= desc.right - 5 && Math.abs(evid.top - desc.top) <= 8),
      descEvidenceStacked: Boolean(desc && evid && desc.visible && evid.visible && evid.top >= desc.bottom - 1),
      timelineRelatedSideBySide: Boolean(timeline && related && timeline.visible && related.visible && related.left >= timeline.right - 5 && Math.abs(related.top - timeline.top) <= 8),
      timelineRelatedStacked: Boolean(timeline && related && timeline.visible && related.visible && related.top >= timeline.bottom - 1),
      indicatorsTableVisible: visible('#indicators-table-wrap'),
      indicatorsCardsVisible: visible('#indicators-cards'),
      indicatorCardCount: document.querySelectorAll('#indicators-cards article').length,
      indicatorTableRowCount: document.querySelectorAll('#indicators-table-wrap tbody tr').length,
      relatedTableVisible: visible('#related-table-wrap'),
      relatedCardsVisible: visible('#related-mobile-cards'),
      relatedCardCount: document.querySelectorAll('#related-mobile-cards article').length,
      relatedTableRowCount: document.querySelectorAll('#related-table-wrap tbody tr').length,
      evidenceExpanded: document.querySelector('#toggle-evidence-lanes-btn')?.getAttribute('aria-expanded') ?? null,
      evidencePanelVisible: visible('#evidence-lanes-panel'),
      docScrollHeight: document.documentElement.scrollHeight,
    };
  })()`);
}

async function rawPiiScan() {
  return await evalValue(`(() => {
    const main = document.querySelector('main');
    const text = main.innerText;
    const visibleValueCells = Array.from(
      document.querySelectorAll(
        '#indicators-table-wrap tbody tr td:nth-child(2), #indicators-cards article p[id^="indicator-card-value-"]',
      ),
    )
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      })
      .map((el) => el.innerText.trim());
    const emailHits = [...new Set(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/gi) ?? [])];
    const longDigitHits = [...new Set(text.match(/\\b\\d{10,}\\b/g) ?? [])];
    const rawPhoneHits = [...new Set(text.match(/\\+?\\d{2,4}[\\s-]\\d{6,10}/g) ?? [])];
    const rawDomainHits = ['task-onboarding-pay.xyz', 'parcel-fee-redelivery.com', 'kyc-update-alert.info', 'pay-verify-billing.net', 'prime-yield-vault.xyz'].filter((d) => text.toLowerCase().includes(d));
    const queryTokenHits = [...new Set(text.match(/(?:token|session|utm_[a-z]+|auth)=/gi) ?? [])];
    const queryMarkHits = /(?:https?:\\/\\/[^\\s]*[?#]|[a-z0-9-]+\\[\\.\\][a-z]{2,}[^\\s]*[?#])/i.test(text);
    const defangedHosts = ['task-onboarding-pay[.]xyz', 'parcel-fee-redelivery[.]com', 'kyc-update-alert[.]info'].filter((d) => text.includes(d));
    return {
      visibleValueCells,
      emailHits,
      longDigitHits,
      rawPhoneHits,
      rawDomainHits,
      queryTokenHits,
      queryMarkHits,
      defangedHosts,
      maskedContact: document.querySelector('#detail-masked-contact')?.innerText.trim() ?? null,
      description: document.querySelector('#detail-description')?.innerText.trim() ?? null,
      excerpt: document.querySelector('#detail-redacted-excerpt')?.innerText.replace(/[“”]/g, '').trim() ?? null,
    };
  })()`);
}

async function redactionHelperCheck() {
  return await evalValue(`(async () => {
    const m = await import('/src/lib/redaction.ts');
    return {
      urlQuery: m.redactIndicator('https://evil-pay.example/track?token=abc123&utm_source=x#frag'),
      defangedUrlQuery: m.redactIndicator('https://parcel-fee-redelivery[.]com/track?session=secret'),
      defangedDomainQuery: m.redactIndicator('task-onboarding-pay[.]xyz/pay?token=abc'),
      bareDomainQuery: m.redactPii('pay.example.com/pay?token=abc'),
      email: m.redactPii('contact raw.person@example.com'),
      phone: m.redactPii('call +91 98765 43210 now'),
      idempotentDomain: m.redactIndicator(m.redactIndicator('sub.evil-pay.xyz')),
      maskedPhoneStable: m.redactIndicator('+91-98***-**82'),
    };
  })()`);
}

async function detailSnapshot() {
  return await evalValue(`(() => {
    const text = (sel) => (document.querySelector(sel)?.innerText ?? '').trim();
    const norm = (value) => (value || '').replace(/\\s+/g, ' ').trim();
    const header = document.querySelector('main header');
    const breadcrumbItems = Array.from(header?.querySelectorAll('nav[aria-label="Breadcrumb"] li') ?? []).map((li) => ({
      text: norm(li.innerText).replace(/^\\/\\s*/, ''),
      href: li.querySelector('a')?.getAttribute('href') ?? null,
      current: li.querySelector('[aria-current="page"]') !== null,
    }));
    const indicatorRows = Array.from(document.querySelectorAll('#indicators-table-wrap tbody tr')).map((tr) =>
      Array.from(tr.children).map((cell) => norm(cell.innerText)),
    );
    const relatedRows = Array.from(document.querySelectorAll('#related-table-wrap tbody tr')).map((tr) =>
      Array.from(tr.children).map((cell) => norm(cell.innerText)),
    );
    const summaryCells = Array.from(document.querySelectorAll('#report-summary dl > div')).map((cell) => ({
      label: norm(cell.querySelector('dt')?.textContent),
      value: norm(cell.querySelector('dd')?.innerText),
    }));
    const timeline = Array.from(document.querySelectorAll('#report-timeline li')).map((li) => ({
      title: norm(li.querySelector(':scope > div > span:nth-child(1)')?.innerText),
      description: norm(li.querySelector(':scope > div > span:nth-child(2)')?.innerText),
      meta: norm(li.querySelector(':scope > div > span:nth-child(3)')?.innerText),
    }));
    const sidebarLink = document.querySelector('#app-sidebar a[aria-label="Community Reports"]');
    return {
      pathname: location.pathname,
      title: document.title,
      h1: text('main h1'),
      idChip: text('#detail-report-id-chip'),
      statusChip: text('#detail-status-chip'),
      demoChip: text('#detail-demo-chip'),
      headerDescription: norm(header?.querySelector('p')?.innerText),
      breadcrumbItems,
      back: { text: norm(document.querySelector('#back-to-reports-btn')?.innerText), href: document.querySelector('#back-to-reports-btn')?.getAttribute('href') ?? null },
      investigate: { text: norm(document.querySelector('#investigate-indicators-btn')?.innerText), href: document.querySelector('#investigate-indicators-btn')?.getAttribute('href') ?? null },
      trustBand: norm(text('#report-trust-band')),
      clusterChip: text('#detail-cluster-chip'),
      submitted: text('#detail-submitted'),
      summaryPrivacy: norm(document.querySelector('#summary-privacy-note')?.innerText),
      summaryCells,
      descriptionHeading: norm(document.querySelector('#report-description-card h2')?.innerText),
      descriptionEyebrow: norm(document.querySelector('#detail-description-eyebrow')?.innerText),
      description: text('#detail-description'),
      excerpt: norm(document.querySelector('#detail-redacted-excerpt')?.innerText.replace(/[“”]/g, '')),
      reporterHandle: text('#detail-reporter-handle'),
      maskedContact: text('#detail-masked-contact'),
      regionChannel: text('#detail-region-channel'),
      evidenceText: norm(text('#report-evidence-card')),
      indicatorsHeading: text('#report-indicators-section h2'),
      indicatorsCount: text('#indicators-count-label'),
      indicatorRows,
      timelineHeading: text('#report-timeline-section h2'),
      timeline,
      relatedHeading: text('#report-related-section h2'),
      relatedNote: norm(document.querySelector('#report-related-section h2 + p')?.innerText),
      relatedRows,
      moderationDialogOpen: Boolean(document.querySelector('[role="dialog"]')),
      sidebar: {
        current: sidebarLink?.getAttribute('aria-current') ?? null,
        active: Boolean(sidebarLink?.className.includes('bg-primary-container')),
      },
      hasPlaceholder: Boolean(document.querySelector('#placeholder-page')),
      hasMissingState: Boolean(document.querySelector('#report-missing-state')),
    };
  })()`);
}

/* ========================================================================== */
/* STARTUP                                                                    */
/* ========================================================================== */

const spySource = `(() => {
  window.__apiSpy = { fetch: 0, xhr: 0, beacon: 0, urls: [] };
  if (!window.__origFetch) {
    window.__origFetch = window.fetch;
    window.fetch = function (...args) {
      window.__apiSpy.fetch += 1;
      window.__apiSpy.urls.push('fetch:' + String(args[0]).slice(0, 120));
      return window.__origFetch.apply(this, args);
    };
    window.__origXhrOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (...args) {
      window.__apiSpy.xhr += 1;
      window.__apiSpy.urls.push('xhr:' + String(args[1]).slice(0, 120));
      return window.__origXhrOpen.apply(this, args);
    };
    window.__origBeacon = navigator.sendBeacon;
    navigator.sendBeacon = function (...args) {
      window.__apiSpy.beacon += 1;
      return window.__origBeacon.apply(this, args);
    };
  }
  return true;
})()`;

async function loadDetail(id, base = APP_URL) {
  await gotoPath(`/community-reports/${id}`, base, `/community-reports/${id}`);
  await waitForDetail(id);
}

async function loadMissing(rawId, base = APP_URL) {
  const pathName = `/community-reports/${rawId}`;
  await gotoPath(pathName, base, pathName);
  await waitForMissing();
}

let harnessReady = false;
try {
  devServer = await ensureServer(APP_URL, [viteBin, '--port', '5173', '--strictPort'], 'dev');
  results.environment.devServer = devServer.reused ? 'reused existing server on 5173' : 'started by harness on 5173';
  previewServer = await ensureServer(
    PROD_URL,
    [viteBin, 'preview', '--port', '4173', '--strictPort'],
    'preview',
  );
  results.environment.previewServer = previewServer.reused ? 'reused existing server on 4173' : 'started by harness on 4173';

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
        if (externalFont || where.includes('favicon.ico')) results.consoleWarnings.push(text);
        else results.consoleErrors.push(text);
      }
    } else if (message.method === 'Page.downloadWillBegin') {
      downloadEvents.push({ url: message.params.url, suggestedFilename: message.params.suggestedFilename });
    }
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: spySource });
  harnessReady = true;
  record('harness: dev server, preview server, headless Chrome and CDP connected', true, {
    devServer: results.environment.devServer,
    previewServer: results.environment.previewServer,
    chrome: results.environment.chromeVersion,
  });
} catch (error) {
  record('harness: dev server, preview server, headless Chrome and CDP connected', false, {
    error: String(error?.message || error),
  });
}

/* ========================================================================== */
/* CHECKS                                                                     */
/* ========================================================================== */

const FIXTURE_0842 = {
  description:
    'Synthetic submission: a WhatsApp message offered daily payouts for simple product-review work after a refundable onboarding deposit was paid via a UPI handle.',
  evidence:
    'Synthetic evidence summary: a redacted excerpt mentions an upfront onboarding deposit; personal contact details and identifiers are masked in this fixture.',
  moderationNotes: 'Awaiting synthetic moderator review in this demonstration dataset.',
};

const EXPECTED_PAGE_DESCRIPTION =
  'Review masked community submission details, extracted indicators, and demonstration moderation status.';

const STATUS_BY_ID = {
  'CR-2026-0842': 'Unverified',
  'CR-2026-0835': 'Corroborated',
  'CR-2026-0829': 'Under Review',
  'CR-2026-0821': 'Unverified',
  'CR-2026-0814': 'Corroborated',
  'CR-2026-0802': 'Under Review',
  'CR-2026-0791': 'Rejected',
  'CR-2026-0780': 'Unverified',
};

const CLUSTER_BY_CATEGORY = {
  'Job Scams': 'PAT-C01',
  'Delivery Scams': 'PAT-C02',
  Impersonation: 'PAT-C03',
  'Financial Fraud': 'PAT-C04',
};

if (harnessReady) {
  try {
    await setViewport(1440, 900);

    /* ---------------------------- ROUTE GUARD ----------------------------- */
    await check('route guard: unauthenticated detail URL redirects to /login remembering the requested report', async () => {
      await gotoPath('/login', APP_URL, '/login');
      await clearStorage();
      await gotoPath(DETAIL_PATH);
      await waitPath('/login');
      await sleep(220);
      const state = await evalValue(
        `({ pathname: location.pathname, from: history.state?.usr?.from ?? null, hasLoginHeading: Boolean(document.querySelector('h1')), hasEmail: Boolean(document.querySelector('#email')), hasPassword: Boolean(document.querySelector('#password')) })`,
      );
      return {
        pass:
          state.pathname === '/login' &&
          state.from === DETAIL_PATH &&
          state.hasLoginHeading &&
          state.hasEmail &&
          state.hasPassword,
        detail: state,
      };
    });

    await seedSession();

    /* ------------------ DESKTOP DEFAULT LOAD + DATA MATCH ----------------- */
    await loadDetail(DETAIL_ID);
    await installClipboardStub();
    const initialSnap = await detailSnapshot();
    await screenshot('desktop-1440-default.png', { full: true });
    await screenshot('desktop-1440-default-viewport.png', { full: false });

    await check('route: /community-reports/CR-2026-0842 loads the detail page with header, trust band, summary, actions and active sidebar', async () => {
      const snap = initialSnap;
      const breadcrumbOk =
        snap.breadcrumbItems.length === 2 &&
        snap.breadcrumbItems[0].text === 'Community Reports' &&
        snap.breadcrumbItems[0].href === '/community-reports' &&
        snap.breadcrumbItems[0].current === false &&
        snap.breadcrumbItems[1].text === 'Report Detail' &&
        snap.breadcrumbItems[1].current === true;
      return {
        pass:
          snap.pathname === DETAIL_PATH &&
          snap.title.startsWith('Community Report Detail') &&
          snap.h1 === 'Community Report Detail' &&
          snap.idChip === DETAIL_ID &&
          snap.statusChip === 'Unverified' &&
          snap.demoChip === 'Demonstration Data' &&
          snap.headerDescription === EXPECTED_PAGE_DESCRIPTION &&
          breadcrumbOk &&
          snap.back.text === 'Back to Community Reports' &&
          snap.back.href === '/community-reports' &&
          snap.investigate.text === 'Investigate Indicators' &&
          snap.investigate.href === '/investigations/new' &&
          snap.trustBand.includes('Community Submission · Unverified Claim') &&
          snap.trustBand.includes('Demonstration Cluster: PAT-C01 (Unverified)') &&
          snap.trustBand.includes('Submitted Dec 24, 2026 · Synthetic fixture') &&
          snap.sidebar.current === 'page' &&
          snap.sidebar.active &&
          !snap.hasPlaceholder &&
          !snap.hasMissingState &&
          !snap.moderationDialogOpen,
        detail: {
          pathname: snap.pathname,
          title: snap.title,
          h1: snap.h1,
          idChip: snap.idChip,
          statusChip: snap.statusChip,
          demoChip: snap.demoChip,
          breadcrumbItems: snap.breadcrumbItems,
          back: snap.back,
          investigate: snap.investigate,
          sidebar: snap.sidebar,
          trustBand: snap.trustBand.slice(0, 260),
        },
      };
    });

    await check('data: rendered fields match the CR-2026-0842 synthetic fixture (summary, description, evidence, indicators, timeline, related)', async () => {
      const snap = initialSnap;
      const expectedSummary = [
        { label: 'Report ID', value: 'CR-2026-0842' },
        { label: 'Category', value: 'Job Scams · WhatsApp' },
        { label: 'Moderation Status', value: 'Unverified (Demo)' },
        { label: 'Risk Classification', value: 'Not classified (Unverified claim)' },
      ];
      const expectedIndicatorRows = [
        ['Phone Number', '+91-98***-**82', 'Unverified', 'Partial digits masked before render'],
        ['Domain', 'task-onboarding-pay[.]xyz', 'Unverified', 'Defanged host before render'],
      ];
      const expectedRelatedRows = [
        ['CR-2026-0814', 'Same reported region (Maharashtra)', 'Corroborated', 'Dec 20, 2026'],
        ['CR-2026-0835', 'Other synthetic demo record', 'Corroborated', 'Dec 23, 2026'],
      ];
      const evidenceOk =
        snap.evidenceText.includes('Demo Summary · No Automated Check') &&
        snap.evidenceText.includes('Submitted Artifacts') &&
        snap.evidenceText.includes('Observed Signals') &&
        snap.evidenceText.includes('Verification Boundary') &&
        snap.evidenceText.includes(
          'Synthetic submission text and 2 masked indicators. No real file, attachment, or upload is stored in this demonstration.',
        ) &&
        snap.evidenceText.includes(
          'None independently observed. 2 submitter-supplied indicators listed below; all remain unverified.',
        ) &&
        snap.evidenceText.includes(
          'Not checked. No external advisory, registry, or intelligence feed was queried for this record, and community claims are not verified Threat Intelligence.',
        );
      const timelineOk =
        snap.timelineHeading === 'Timeline of Report Updates' &&
        snap.timeline.length === 4 &&
        snap.timeline[0].title === 'Listed as Unverified in the demonstration dataset' &&
        snap.timeline[0].description === FIXTURE_0842.moderationNotes &&
        snap.timeline[0].meta === 'Dec 24, 2026 · Demo status' &&
        snap.timeline[1].title === 'Linked to demonstration cluster PAT-C01' &&
        snap.timeline[1].description.includes('Repeated fake recruitment fee requests') &&
        snap.timeline[1].description.includes('not a verified pattern match') &&
        snap.timeline[1].meta === 'Dec 24, 2026 · Demo cluster' &&
        snap.timeline[2].title === 'PII masking applied before display' &&
        snap.timeline[3].title === 'Synthetic fixture record';
      return {
        pass:
          snap.summaryPrivacy === 'PII Masked · Reporter Identity Not Shown' &&
          JSON.stringify(snap.summaryCells) === JSON.stringify(expectedSummary) &&
          snap.descriptionHeading === 'Report Description & Redacted Submission' &&
          snap.descriptionEyebrow === 'Redacted Excerpt' &&
          snap.description === FIXTURE_0842.description &&
          snap.excerpt === FIXTURE_0842.evidence &&
          snap.reporterHandle === 'Anonymous (#R-0842)' &&
          snap.maskedContact === '+91-98***-**82' &&
          snap.regionChannel === 'Maharashtra · WhatsApp' &&
          evidenceOk &&
          snap.indicatorsHeading === 'Extracted Indicators' &&
          snap.indicatorsCount === '2 indicators · PII masked' &&
          JSON.stringify(snap.indicatorRows) === JSON.stringify(expectedIndicatorRows) &&
          timelineOk &&
          snap.relatedHeading === 'Related Community Reports' &&
          snap.relatedNote ===
            'Links are derived from matching synthetic fixture fields; no similarity score is computed.' &&
          JSON.stringify(snap.relatedRows) === JSON.stringify(expectedRelatedRows),
        detail: {
          summaryCells: snap.summaryCells,
          descriptionOk: snap.description === FIXTURE_0842.description,
          excerptOk: snap.excerpt === FIXTURE_0842.evidence,
          reporterHandle: snap.reporterHandle,
          maskedContact: snap.maskedContact,
          regionChannel: snap.regionChannel,
          evidenceOk,
          indicatorRows: snap.indicatorRows,
          timeline: snap.timeline,
          relatedRows: snap.relatedRows,
        },
      };
    });

    await check('data: demonstration labels are shown and Stitch preview/analyst claims are not fabricated', async () => {
      const text = await mainText();
      const scan = await honestyScan();
      const demoLabels = [
        'Demonstration Data',
        'Demo Summary · No Automated Check',
        'Unverified (Demo)',
        'Synthetic fixture',
        'synthetic community submission',
        'Synthetic fixture record',
      ];
      const missing = demoLabels.filter((label) => !text.includes(label));
      return {
        pass:
          missing.length === 0 &&
          scan.fabricatedHits.length === 0 &&
          scan.realtimeHits.length === 0 &&
          scan.aiHits.length === 0 &&
          scan.externalNames.length === 0,
        detail: { missing, fabricatedHits: scan.fabricatedHits, realtimeHits: scan.realtimeHits, aiHits: scan.aiHits, externalNames: scan.externalNames },
      };
    });

    await check('safety: risk vocabulary avoids forbidden labels and assigns no fabricated verdict', async () => {
      const scan = await honestyScan();
      const snap = await detailSnapshot();
      const riskValue = snap.summaryCells.find((cell) => cell.label === 'Risk Classification')?.value ?? null;
      return {
        pass:
          scan.forbiddenHits.length === 0 &&
          riskValue === 'Not classified (Unverified claim)' &&
          !(await mainText()).includes('Elevated Pattern Similarity'),
        detail: { forbiddenHits: scan.forbiddenHits, riskValue },
      };
    });

    await check('privacy: PII is masked and hosts defanged before rendering, with no raw email/phone/domain in the DOM', async () => {
      const pii = await rawPiiScan();
      const helper = await redactionHelperCheck();
      const expectedCells = ['+91-98***-**82', 'task-onboarding-pay[.]xyz'];
      return {
        pass:
          JSON.stringify(pii.visibleValueCells) === JSON.stringify(expectedCells) &&
          pii.maskedContact === '+91-98***-**82' &&
          pii.description === FIXTURE_0842.description &&
          pii.excerpt === FIXTURE_0842.evidence &&
          pii.emailHits.length === 0 &&
          pii.longDigitHits.length === 0 &&
          pii.rawPhoneHits.length === 0 &&
          pii.rawDomainHits.length === 0 &&
          pii.defangedHosts.includes('task-onboarding-pay[.]xyz') &&
          helper.email === 'contact r***@example[.]com' &&
          helper.phone === 'call +91-98***-**10 now' &&
          helper.maskedPhoneStable === '+91-98***-**82' &&
          helper.idempotentDomain === 'sub[.]evil-pay[.]xyz',
        detail: { pii, helper },
      };
    });

    await check('privacy: URL query tokens and fragments are stripped when indicators are re-redacted', async () => {
      const helper = await redactionHelperCheck();
      const pii = await rawPiiScan();
      return {
        pass:
          helper.urlQuery === 'https://evil-pay[.]example/track' &&
          helper.defangedUrlQuery === 'https://parcel-fee-redelivery[.]com/track' &&
          helper.defangedDomainQuery === 'task-onboarding-pay[.]xyz/pay' &&
          helper.bareDomainQuery === 'pay[.]example[.]com/pay' &&
          !/token=|session=|utm_|\?|#/.test(
            [helper.urlQuery, helper.defangedUrlQuery, helper.defangedDomainQuery, helper.bareDomainQuery].join(' '),
          ) &&
          pii.queryTokenHits.length === 0 &&
          !pii.queryMarkHits &&
          pii.visibleValueCells.every((value) => !value.includes('?') && !value.includes('#')),
        detail: { helper, queryTokenHits: pii.queryTokenHits, queryMarkHits: pii.queryMarkHits },
      };
    });

    /* ---------------------- ACCESSIBILITY (COLLAPSED) --------------------- */
    const a11yCollapsed = await a11yScan();
    await check('a11y: single h1, ordered headings, labelled sections/controls, unique ids and visible focus styling', async () => {
      const expectedHeadingLevels = a11yCollapsed.headings.map((h) => h.level);
      return {
        pass:
          a11yCollapsed.h1Count === 1 &&
          a11yCollapsed.h1[0] === 'Community Report Detail' &&
          a11yCollapsed.skips.length === 0 &&
          a11yCollapsed.dupIds.length === 0 &&
          a11yCollapsed.unnamed.length === 0 &&
          a11yCollapsed.unlabeled.length === 0 &&
          a11yCollapsed.unlabeledSections.length === 0 &&
          a11yCollapsed.focusRule &&
          a11yCollapsed.controls >= 8 &&
          expectedHeadingLevels.every((level) => level >= 1 && level <= 3) &&
          a11yCollapsed.headings.filter((h) => h.level === 2).map((h) => h.text).join(' | ') ===
            'Report Summary | Report Description & Redacted Submission | Evidence Summary | Extracted Indicators | Timeline of Report Updates | Related Community Reports',
        detail: a11yCollapsed,
      };
    });

    /* -------------------------- EVIDENCE LANES ---------------------------- */
    await check('safety: four evidence lanes stay separate in an accessible expandable panel', async () => {
      const before = await evalValue(`(() => {
        const btn = document.querySelector('#toggle-evidence-lanes-btn');
        const panel = document.querySelector('#evidence-lanes-panel');
        const r = panel.getBoundingClientRect();
        return {
          expanded: btn?.getAttribute('aria-expanded') ?? null,
          controls: btn?.getAttribute('aria-controls') ?? null,
          label: (btn?.innerText ?? '').trim(),
          panelHidden: panel?.hasAttribute('hidden') ?? null,
          panelVisible: r.width > 0 && r.height > 0,
        };
      })()`);
      await clickSelector('#toggle-evidence-lanes-btn');
      await waitFor(
        async () =>
          await evalValue(
            `document.querySelector('#toggle-evidence-lanes-btn')?.getAttribute('aria-expanded') === 'true' && document.querySelector('#evidence-lanes-panel')?.getBoundingClientRect().height > 0`,
          ),
        3000,
        'expanded evidence lanes',
      );
      const expanded = await evalValue(`(() => {
        const btn = document.querySelector('#toggle-evidence-lanes-btn');
        const panel = document.querySelector('#evidence-lanes-panel');
        const lanes = Array.from(panel.querySelectorAll('[data-lane]')).map((lane) => ({
          key: lane.getAttribute('data-lane'),
          heading: (lane.querySelector('h4')?.innerText ?? '').trim(),
          body: (lane.querySelector('p')?.innerText ?? '').trim(),
          dashed: lane.className.includes('border-dashed'),
        }));
        return {
          expanded: btn?.getAttribute('aria-expanded') ?? null,
          controls: btn?.getAttribute('aria-controls') ?? null,
          label: (btn?.innerText ?? '').trim(),
          panelHidden: panel.hasAttribute('hidden'),
          panelId: panel.id,
          heading: (panel.querySelector('h3')?.innerText ?? '').trim(),
          lanes,
          note: panel.innerText.includes('Community claims are never proof of fraud.'),
        };
      })()`);
      const a11yExpanded = await a11yScan();
      await screenshot('desktop-1440-expanded-evidence.png', { full: true });
      const expectedLabels = [
        'Observed Facts',
        'Analytical Observations (Synthetic)',
        'External Verified Intelligence',
        'Unverified Community Claims',
      ];
      return {
        pass:
          before.expanded === 'false' &&
          before.controls === 'evidence-lanes-panel' &&
          before.label === 'Show evidence lanes' &&
          before.panelHidden === true &&
          before.panelVisible === false &&
          expanded.expanded === 'true' &&
          expanded.label === 'Hide evidence lanes' &&
          expanded.panelHidden === false &&
          expanded.panelId === 'evidence-lanes-panel' &&
          expanded.heading === 'Evidence Lanes (Kept Separate)' &&
          expanded.note === true &&
          expanded.lanes.length === 4 &&
          JSON.stringify(expanded.lanes.map((lane) => lane.key)) ===
            JSON.stringify(['observed-facts', 'analytical-observations', 'external-intelligence', 'community-claims']) &&
          JSON.stringify(expanded.lanes.map((lane) => lane.heading)) === JSON.stringify(expectedLabels) &&
          expanded.lanes.every((lane) => lane.body.length > 30) &&
          new Set(expanded.lanes.map((lane) => lane.body)).size === 4 &&
          expanded.lanes[3].dashed === true &&
          expanded.lanes.slice(0, 3).every((lane) => lane.dashed === false) &&
          a11yExpanded.skips.length === 0 &&
          a11yExpanded.dupIds.length === 0 &&
          a11yExpanded.headings.some((h) => h.level === 3 && h.text === 'Evidence Lanes (Kept Separate)') &&
          a11yExpanded.headings.filter((h) => h.level === 4).length === 4,
        detail: { before, expanded, a11yExpandedHeadings: a11yExpanded.headings, skips: a11yExpanded.skips, dupIds: a11yExpanded.dupIds },
      };
    });

    await check('safety: unverified community claims are never presented as verified intelligence, proof or established fraud', async () => {
      const text = await mainText();
      const scan = await honestyScan();
      const required = [
        'Unverified Community Claims',
        'Unverified community claim:',
        'Not confirmed and not proof of fraud.',
        'This record is a masked synthetic community submission and is not verified Threat Intelligence.',
        'Community reports do not independently establish fraud.',
        'all remain unverified',
        'No external advisory, registry, or intelligence feed was queried',
        'Synthetic demonstration observation only. No automated or human analysis was performed on this record.',
      ];
      const missing = required.filter((phrase) => !text.includes(phrase));
      const risky = scan.fabricatedHits;
      return {
        pass: missing.length === 0 && risky.length === 0,
        detail: { missing, fabricatedHits: risky },
      };
    });

    // Collapse the evidence lanes again before continuing the remaining checks.
    await clickSelector('#toggle-evidence-lanes-btn');
    await waitFor(
      async () =>
        await evalValue(
          `document.querySelector('#toggle-evidence-lanes-btn')?.getAttribute('aria-expanded') === 'false' && document.querySelector('#evidence-lanes-panel')?.hasAttribute('hidden')`,
        ),
      3000,
      'collapsed evidence lanes',
    );

    /* -------------------------- MODERATION DIALOG ------------------------- */
    await check('interaction: moderation info dialog is accessible, states the status is demo-only fixture data, traps focus, and restores focus on Escape/Close', async () => {
      await clickSelector('#moderation-info-btn');
      const dialog = await waitFor(async () => await dialogInfo(), 3000, 'moderation dialog');
      await sleep(220);
      await screenshot('desktop-1440-moderation-dialog.png', { full: false });
      const buttonsBefore = dialog.buttons.map((b) => b.text || b.label);
      const tabTrail = [];
      for (let index = 0; index < 4; index += 1) {
        await pressTab();
        tabTrail.push(
          await evalValue(`(() => {
            const d = document.querySelector('[role="dialog"]');
            const active = document.activeElement;
            return { inside: Boolean(d && d.contains(active)), id: active?.id || null, label: (active?.getAttribute('aria-label') || active?.innerText || '').trim().slice(0, 40) };
          })()`),
        );
      }
      await pressEscape();
      await waitFor(async () => !(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 3000, 'dialog closed by Escape');
      await sleep(200);
      const afterEscape = await evalValue(
        `({ activeId: document.activeElement?.id ?? null, dialog: Boolean(document.querySelector('[role="dialog"]')) })`,
      );
      await clickSelector('#moderation-info-btn');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'moderation dialog reopened');
      await clickText('button', 'Close', { exact: true, rootSelector: '[role="dialog"]' });
      await waitFor(async () => !(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 3000, 'dialog closed by Close button');
      await sleep(200);
      const afterClose = await evalValue(
        `({ activeId: document.activeElement?.id ?? null, dialog: Boolean(document.querySelector('[role="dialog"]')) })`,
      );
      return {
        pass:
          dialog.title === 'Moderation status (demonstration only)' &&
          dialog.ariaModal === 'true' &&
          dialog.focusInside &&
          dialog.text.includes('Unverified (Demo)') &&
          dialog.text.includes(FIXTURE_0842.moderationNotes) &&
          dialog.text.includes('This moderation status is a synthetic fixture value.') &&
          dialog.text.includes('No real moderator, queue, review, or escalation exists') &&
          buttonsBefore.includes('Close') &&
          buttonsBefore.some((label) => label.toLowerCase().includes('close')) &&
          tabTrail.every((step) => step.inside) &&
          afterEscape.dialog === false &&
          afterEscape.activeId === 'moderation-info-btn' &&
          afterClose.dialog === false &&
          afterClose.activeId === 'moderation-info-btn',
        detail: { dialog: { ...dialog, text: dialog.text.slice(0, 320) }, buttonsBefore, tabTrail, afterEscape, afterClose },
      };
    });

    /* ------------------------------ COPY ACTION --------------------------- */
    await check('interaction: copy controls copy only the masked indicator and announce success via status toast', async () => {
      await installClipboardStub();
      const labels = await evalValue(`(() => {
        const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        return Array.from(document.querySelectorAll('#indicators-table-wrap button, #indicators-cards button'))
          .filter(visible)
          .map((b) => ({ id: b.id, label: b.getAttribute('aria-label'), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
      })()`);
      await clickSelector('#copy-indicator-table-1');
      await waitFor(async () => (await readCopied()).length >= 1, 3000, 'first copy');
      const firstCopied = await readCopied();
      const firstToast = await waitFor(
        async () =>
          await evalValue(
            `Array.from(document.querySelectorAll('[role="status"]')).map((el) => el.innerText.trim()).find((text) => text.includes('Masked indicator copied')) ?? null`,
          ),
        3000,
        'copy success toast',
      );
      await clickSelector('#copy-indicator-table-0');
      await waitFor(async () => (await readCopied()).length >= 2, 3000, 'second copy');
      const secondCopied = await readCopied();
      const combined = secondCopied.join('|');
      return {
        pass:
          labels.length === 2 &&
          labels[0].label === 'Copy masked indicator 1: +91-98***-**82' &&
          labels[1].label === 'Copy masked indicator 2: task-onboarding-pay[.]xyz' &&
          labels.every((item) => item.w >= 44 && item.h >= 44) &&
          JSON.stringify(firstCopied) === JSON.stringify(['task-onboarding-pay[.]xyz']) &&
          firstToast === 'Masked indicator copied to the clipboard.' &&
          secondCopied[1] === '+91-98***-**82' &&
          !combined.includes('https://') &&
          !combined.includes('task-onboarding-pay.xyz') &&
          !/\\d{10,}/.test(combined),
        detail: { labels, firstCopied, secondCopied, firstToast },
      };
    });

    await check('interaction: clipboard failure is handled honestly with an error alert and no false success message', async () => {
      // Let any prior success toast auto-dismiss so the two states cannot be confused.
      await waitFor(
        async () => await evalValue(`document.querySelectorAll('[role="status"]').length === 0`),
        6000,
        'previous toasts dismissed',
      );
      await installFailingClipboard();
      await clickSelector('#copy-indicator-table-0');
      const alertText = await waitFor(
        async () =>
          await evalValue(
            `document.querySelector('[role="alert"]')?.innerText.trim() ?? null`,
          ),
        3000,
        'clipboard failure alert',
      );
      const state = await evalValue(
        `({ statusCount: document.querySelectorAll('[role="status"]').length, alertCount: document.querySelectorAll('[role="alert"]').length })`,
      );
      const attempted = await readCopied();
      await restoreClipboardAfterFailure();
      return {
        pass:
          alertText ===
            'Could not copy the masked indicator. Select and copy it manually instead.' &&
          state.alertCount === 1 &&
          state.statusCount === 0 &&
          attempted.length === 1 &&
          attempted[0] === 'attempted:+91-98***-**82',
        detail: { alertText, state, attempted },
      };
    });

    /* ------------------------------- KEYBOARD ----------------------------- */
    await check('a11y: keyboard navigation reaches controls in order, toggles evidence lanes with Enter/Space, and opens/closes the dialog with focus restoration', async () => {
      await evalValue(`document.querySelector('#back-to-reports-btn').focus()`);
      await pressTab();
      const afterTab = await evalValue(`document.activeElement?.id ?? null`);
      await pressTab(true);
      const afterShiftTab = await evalValue(`document.activeElement?.id ?? null`);

      await evalValue(`document.querySelector('#toggle-evidence-lanes-btn').focus()`);
      await pressEnter();
      const afterEnter = await evalValue(`(() => {
        const btn = document.querySelector('#toggle-evidence-lanes-btn');
        const panel = document.querySelector('#evidence-lanes-panel');
        return { expanded: btn?.getAttribute('aria-expanded'), visible: panel.getBoundingClientRect().height > 0 };
      })()`);
      await pressSpace();
      const afterSpace = await evalValue(`(() => {
        const btn = document.querySelector('#toggle-evidence-lanes-btn');
        const panel = document.querySelector('#evidence-lanes-panel');
        return { expanded: btn?.getAttribute('aria-expanded'), hidden: panel.hasAttribute('hidden') };
      })()`);

      await evalValue(`document.querySelector('#moderation-info-btn').focus()`);
      await pressEnter();
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'keyboard-opened dialog');
      const dialogOpen = await dialogInfo();
      await pressEscape();
      await waitFor(async () => !(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 3000, 'keyboard-closed dialog');
      await sleep(200);
      const restored = await evalValue(`document.activeElement?.id ?? null`);

      return {
        pass:
          afterTab === 'investigate-indicators-btn' &&
          afterShiftTab === 'back-to-reports-btn' &&
          afterEnter.expanded === 'true' &&
          afterEnter.visible === true &&
          afterSpace.expanded === 'false' &&
          afterSpace.hidden === true &&
          Boolean(dialogOpen?.focusInside) &&
          restored === 'moderation-info-btn',
        detail: { afterTab, afterShiftTab, afterEnter, afterSpace, dialogOpen: Boolean(dialogOpen), restored },
      };
    });

    /* --------------------------- DESKTOP LAYOUT --------------------------- */
    await check('layout: desktop 1440x900 renders the two-column detail layout with no overflow, clipping or overlap', async () => {
      await ensureEvidenceCollapsed();
      const layout = await layoutSnapshot();
      const overflow = await overflowScan();
      return {
        pass:
          layout.vw === 1440 &&
          layout.h1 === 'Community Report Detail' &&
          layout.rootRect.width >= 1200 &&
          layout.rootRect.width <= 1280 &&
          layout.summaryColumns === 4 &&
          layout.descEvidenceSideBySide &&
          !layout.descEvidenceStacked &&
          layout.timelineRelatedSideBySide &&
          !layout.timelineRelatedStacked &&
          layout.indicatorsTableVisible &&
          !layout.indicatorsCardsVisible &&
          layout.indicatorTableRowCount === 2 &&
          layout.relatedTableVisible &&
          !layout.relatedCardsVisible &&
          layout.relatedTableRowCount === 2 &&
          layout.evidenceExpanded === 'false' &&
          !layout.evidencePanelVisible &&
          overflow.docScrollWidth <= 1440 &&
          overflow.offenderCount === 0,
        detail: { layout, overflow },
      };
    });

    /* ------------------------ RELATED REPORT NAV -------------------------- */
    await check('navigation: related community report link opens another existing detail page with new content, top scroll and heading focus', async () => {
      await clickSelector('#related-link-CR-2026-0814');
      await waitPath('/community-reports/CR-2026-0814');
      await waitForDetail('CR-2026-0814');
      await sleep(320);
      const snap = await detailSnapshot();
      const focusState = await evalValue(
        `({ scrollY: Math.round(window.scrollY), activeId: document.activeElement?.id ?? null, evidenceExpanded: document.querySelector('#toggle-evidence-lanes-btn')?.getAttribute('aria-expanded') ?? null })`,
      );
      await screenshot('desktop-1440-related-navigation.png', { full: true });
      const expectedRelated0814 = [
        ['CR-2026-0842', 'Same reported region (Maharashtra)', 'Unverified', 'Dec 24, 2026'],
        ['CR-2026-0791', 'Same channel (Website / URL)', 'Rejected', 'Dec 12, 2026'],
      ];
      const expectedRows0814 = [
        ['Domain', 'pay-verify-billing[.]net', 'Unverified', 'Defanged host before render'],
      ];
      return {
        pass:
          snap.pathname === '/community-reports/CR-2026-0814' &&
          snap.idChip === 'CR-2026-0814' &&
          snap.statusChip === 'Corroborated' &&
          snap.h1 === 'Community Report Detail' &&
          snap.summaryCells[0]?.value === 'CR-2026-0814' &&
          snap.summaryCells[1]?.value === 'Phishing · Website / URL' &&
          snap.clusterChip === 'No Demonstration Cluster Linked' &&
          snap.description.startsWith('Synthetic submission: a website was described as mimicking a regional electricity provider') &&
          JSON.stringify(snap.indicatorRows) === JSON.stringify(expectedRows0814) &&
          JSON.stringify(snap.relatedRows) === JSON.stringify(expectedRelated0814) &&
          snap.sidebar.current === 'page' &&
          snap.sidebar.active &&
          focusState.scrollY === 0 &&
          focusState.activeId === 'community-report-detail-title' &&
          focusState.evidenceExpanded === 'false',
        detail: { snap: { idChip: snap.idChip, statusChip: snap.statusChip, summaryCells: snap.summaryCells, clusterChip: snap.clusterChip, indicatorRows: snap.indicatorRows, relatedRows: snap.relatedRows }, focusState },
      };
    });

    /* --------------------------- HISTORY BACK/FWD ------------------------- */
    await check('navigation: browser Back and Forward restore the previous and next community report detail pages', async () => {
      await evalValue('history.back(); true');
      await waitPath('/community-reports/CR-2026-0842');
      await waitForDetail('CR-2026-0842');
      const backSnap = await detailSnapshot();
      await evalValue('history.forward(); true');
      await waitPath('/community-reports/CR-2026-0814');
      await waitForDetail('CR-2026-0814');
      const forwardSnap = await detailSnapshot();
      // Return to the primary detail record through the related-report link.
      await clickSelector('#related-link-CR-2026-0842');
      await waitPath('/community-reports/CR-2026-0842');
      await waitForDetail('CR-2026-0842');
      return {
        pass:
          backSnap.pathname === '/community-reports/CR-2026-0842' &&
          backSnap.idChip === 'CR-2026-0842' &&
          backSnap.description === FIXTURE_0842.description &&
          backSnap.sidebar.current === 'page' &&
          forwardSnap.pathname === '/community-reports/CR-2026-0814' &&
          forwardSnap.idChip === 'CR-2026-0814' &&
          forwardSnap.summaryCells[0]?.value === 'CR-2026-0814' &&
          forwardSnap.sidebar.current === 'page' &&
          (await evalValue('location.pathname')) === '/community-reports/CR-2026-0842',
        detail: {
          back: { pathname: backSnap.pathname, idChip: backSnap.idChip },
          forward: { pathname: forwardSnap.pathname, idChip: forwardSnap.idChip },
          returned: await evalValue('location.pathname'),
        },
      };
    });

    /* ------------------------- BACK NAV + LIST ROUTE ---------------------- */
    await check('navigation: Back to Community Reports returns to the working list route, and browser Back restores the detail page', async () => {
      await clickSelector('#back-to-reports-btn');
      await waitPath('/community-reports');
      const list = await evalValue(`(() => {
        const text = (sel) => (document.querySelector(sel)?.innerText ?? '').trim();
        const rows = Array.from(document.querySelectorAll('#cr-table-wrap tbody tr')).map((tr) => (tr.innerText || '').replace(/\\s+/g, ' ').trim());
        const sidebarLink = document.querySelector('#app-sidebar a[aria-label="Community Reports"]');
        return {
          pathname: location.pathname,
          h1: text('main h1'),
          headingCount: document.querySelectorAll('main h1').length,
          demoChip: text('#community-demo-chip'),
          recordsPresent: Boolean(document.querySelector('#cr-records')),
          tablePresent: Boolean(document.querySelector('#cr-table-wrap')),
          rowCount: rows.length,
          has0842: rows.some((row) => row.includes('CR-2026-0842')),
          hasDetailSummary: Boolean(document.querySelector('#report-summary')),
          sidebarCurrent: sidebarLink?.getAttribute('aria-current') ?? null,
          sidebarActive: Boolean(sidebarLink?.className.includes('bg-primary-container')),
        };
      })()`);
      const overflow = await overflowScan();
      await evalValue('history.back(); true');
      await waitPath(DETAIL_PATH);
      await waitForDetail(DETAIL_ID);
      const restored = await evalValue(
        `({ pathname: location.pathname, idChip: document.querySelector('#detail-report-id-chip')?.innerText.trim() ?? null })`,
      );
      return {
        pass:
          list.pathname === '/community-reports' &&
          list.headingCount === 1 &&
          list.h1.length > 0 &&
          list.demoChip.length > 0 &&
          list.recordsPresent &&
          list.tablePresent &&
          list.rowCount === 8 &&
          list.has0842 &&
          !list.hasDetailSummary &&
          list.sidebarCurrent === 'page' &&
          list.sidebarActive &&
          overflow.docScrollWidth <= 1440 &&
          overflow.offenderCount === 0 &&
          restored.pathname === DETAIL_PATH &&
          restored.idChip === DETAIL_ID,
        detail: { list, overflow, restored },
      };
    });

    /* --------------------- NO NETWORK / NO DOWNLOADS ---------------------- */
    await check('network: detail interactions make zero fetch/XHR/beacon requests and trigger zero downloads', async () => {
      const spy = await readSpy();
      return {
        pass:
          spy.fetch === 0 &&
          spy.xhr === 0 &&
          spy.beacon === 0 &&
          spy.urls.length === 0 &&
          downloadEvents.length === 0 &&
          JSON.stringify(spy.localStorageKeys) === JSON.stringify([SESSION_KEY]) &&
          spy.sessionStorageKeys.length === 0,
        detail: { spy, downloads: downloadEvents.slice(0, 5) },
      };
    });

    /* ------------------------- VALID FIXTURE IDS -------------------------- */
    await check('route: all eight synthetic report IDs render their own matching detail record', async () => {
      const ids = Object.keys(STATUS_BY_ID);
      const observed = [];
      let allPass = true;
      for (const id of ids) {
        await loadDetail(id);
        const snap = await detailSnapshot();
        const category = snap.summaryCells[1]?.value.split(' · ')[0] ?? '';
        const expectedCluster = CLUSTER_BY_CATEGORY[category];
        const expectedChip = expectedCluster
          ? `Demonstration Cluster: ${expectedCluster} (Unverified)`
          : 'No Demonstration Cluster Linked';
        const relatedIds = snap.relatedRows.map((row) => row[0]);
        const ok =
          snap.pathname === `/community-reports/${id}` &&
          snap.h1 === 'Community Report Detail' &&
          snap.idChip === id &&
          snap.statusChip === STATUS_BY_ID[id] &&
          snap.summaryCells[0]?.value === id &&
          snap.summaryCells[2]?.value === `${STATUS_BY_ID[id]} (Demo)` &&
          snap.clusterChip === expectedChip &&
          snap.description.length > 30 &&
          snap.excerpt.length > 30 &&
          snap.indicatorRows.length >= 1 &&
          snap.indicatorRows.every((row) => row[2] === 'Unverified') &&
          snap.timeline.length >= 3 &&
          snap.relatedRows.length === 2 &&
          relatedIds.every((relatedId) => relatedId !== id && relatedId in STATUS_BY_ID) &&
          !snap.hasMissingState &&
          snap.sidebar.current === 'page' &&
          snap.sidebar.active;
        observed.push({
          id,
          ok,
          statusChip: snap.statusChip,
          category: snap.summaryCells[1]?.value,
          clusterChip: snap.clusterChip,
          indicators: snap.indicatorRows.map((row) => row[1]),
          relatedIds,
        });
        if (!ok) allPass = false;
      }
      await loadDetail(DETAIL_ID);
      return { pass: allPass && observed.length === 8, detail: { observed } };
    });

    /* ---------------------- INVALID / MISSING ID STATES ------------------- */
    await check('route: unknown, malformed and PII-shaped report IDs render a graceful missing-record state with masked requested ID', async () => {
      const cases = [
        { segment: 'CR-2026-9999', expectedRequested: 'CR-2026-9999', mustNotContain: [] },
        { segment: 'not-a-report', expectedRequested: 'not-a-report', mustNotContain: [] },
        {
          segment: 'raw.person@example.com',
          expectedRequested: 'r***@example[.]com',
          mustNotContain: ['raw.person@example.com'],
        },
        { segment: '%20%20', expectedRequested: 'Not provided', mustNotContain: [] },
      ];
      const observed = [];
      let allPass = true;
      for (const testCase of cases) {
        await loadMissing(testCase.segment);
        const snap = await evalValue(`(() => {
          const text = (sel) => (document.querySelector(sel)?.innerText ?? '').trim();
          const norm = (value) => (value || '').replace(/\\s+/g, ' ').trim();
          const missing = document.querySelector('#report-missing-state');
          const sidebarLink = document.querySelector('#app-sidebar a[aria-label="Community Reports"]');
          return {
            pathname: location.pathname,
            h1: text('main h1'),
            demoChip: text('#detail-demo-chip'),
            idChipPresent: Boolean(document.querySelector('#detail-report-id-chip')),
            statusChipPresent: Boolean(document.querySelector('#detail-status-chip')),
            investigatePresent: Boolean(document.querySelector('#investigate-indicators-btn')),
            backButton: {
              text: norm(document.querySelector('#back-to-reports-btn')?.innerText),
              href: document.querySelector('#back-to-reports-btn')?.getAttribute('href') ?? null,
            },
            missingPresent: Boolean(missing),
            missingHeading: text('#report-missing-state h2'),
            missingText: norm(missing?.innerText),
            requestedId: text('#missing-requested-id'),
            missingBack: {
              text: norm(document.querySelector('#missing-back-btn')?.innerText),
              href: document.querySelector('#missing-back-btn')?.getAttribute('href') ?? null,
            },
            missingOverview: {
              text: norm(document.querySelector('#missing-overview-btn')?.innerText),
              href: document.querySelector('#missing-overview-btn')?.getAttribute('href') ?? null,
            },
            summaryPresent: Boolean(document.querySelector('#report-summary')),
            sidebarCurrent: sidebarLink?.getAttribute('aria-current') ?? null,
            sidebarActive: Boolean(sidebarLink?.className.includes('bg-primary-container')),
          };
        })()`);
        const ok =
          snap.pathname === `/community-reports/${testCase.segment}` &&
          snap.h1 === 'Community Report Detail' &&
          snap.demoChip === 'Demonstration Data' &&
          !snap.idChipPresent &&
          !snap.statusChipPresent &&
          !snap.investigatePresent &&
          !snap.summaryPresent &&
          snap.backButton.text === 'Back to Community Reports' &&
          snap.backButton.href === '/community-reports' &&
          snap.missingPresent &&
          snap.missingHeading === 'Community report not found' &&
          snap.missingText.includes('No synthetic community report matches this requested ID.') &&
          snap.missingText.includes('No record was created or fetched.') &&
          snap.requestedId === `Requested ID: ${testCase.expectedRequested}` &&
          testCase.mustNotContain.every((needle) => !snap.missingText.includes(needle)) &&
          snap.missingBack.text === 'Back to Community Reports' &&
          snap.missingBack.href === '/community-reports' &&
          snap.missingOverview.text === 'Go to Overview' &&
          snap.missingOverview.href === '/overview' &&
          snap.sidebarCurrent === 'page' &&
          snap.sidebarActive;
        observed.push({ segment: testCase.segment, ok, requestedId: snap.requestedId, missingHeading: snap.missingHeading });
        if (!ok) allPass = false;
        if (testCase.segment === 'CR-2026-9999') {
          const overflow = await overflowScan();
          await screenshot('desktop-1440-invalid-id.png', { full: true });
          if (overflow.docScrollWidth > 1440 || overflow.offenderCount > 0) allPass = false;
        }
      }
      // Missing-state actions must navigate.
      await loadMissing('CR-2026-9999');
      await clickSelector('#missing-back-btn');
      await waitPath('/community-reports');
      const backTo = await evalValue(`({ pathname: location.pathname, hasRecords: Boolean(document.querySelector('#cr-records')), h1: document.querySelector('main h1')?.innerText.trim() ?? null })`);
      await loadMissing('missing-id');
      await clickSelector('#missing-overview-btn');
      await waitPath('/overview');
      const overviewTo = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.innerText.trim() ?? null })`);
      const navOk =
        backTo.pathname === '/community-reports' &&
        backTo.hasRecords &&
        Boolean(backTo.h1) &&
        overviewTo.pathname === '/overview' &&
        Boolean(overviewTo.h1);
      return {
        pass: allPass && navOk,
        detail: { observed, backTo, overviewTo, navOk },
      };
    });

    /* ------------------------------- TABLET ------------------------------- */
    await setViewport(768, 1024);
    await loadDetail(DETAIL_ID);
    await installClipboardStub();
    const tabletLayout = await layoutSnapshot();
    const tabletOverflow = await overflowScan();
    const tabletTouch = await touchTargetAudit();
    await screenshot('tablet-768-default.png', { full: true });
    await clickSelector('#toggle-evidence-lanes-btn');
    await waitFor(
      async () => await evalValue(`document.querySelector('#toggle-evidence-lanes-btn')?.getAttribute('aria-expanded') === 'true'`),
      3000,
      'tablet expanded evidence',
    );
    const tabletExpandedLayout = await layoutSnapshot();
    const tabletExpandedOverflow = await overflowScan();
    await screenshot('tablet-768-expanded-evidence.png', { full: true });
    await clickSelector('#toggle-evidence-lanes-btn');
    await waitFor(
      async () => await evalValue(`document.querySelector('#toggle-evidence-lanes-btn')?.getAttribute('aria-expanded') === 'false'`),
      3000,
      'tablet collapsed evidence',
    );

    await check('layout: tablet 768x1024 reflows summary to two columns, stacks sections, keeps tables, and expands lanes without overflow', async () => {
      const actionRowOk =
        tabletLayout.investigate.left > tabletLayout.back.left &&
        Math.abs(tabletLayout.investigate.top - tabletLayout.back.top) <= 4;
      return {
        pass:
          tabletLayout.vw === 768 &&
          tabletLayout.rootRect.width >= 620 &&
          tabletLayout.rootRect.width <= 768 &&
          tabletLayout.summaryColumns === 2 &&
          tabletLayout.descEvidenceStacked &&
          !tabletLayout.descEvidenceSideBySide &&
          tabletLayout.timelineRelatedStacked &&
          !tabletLayout.timelineRelatedSideBySide &&
          tabletLayout.indicatorsTableVisible &&
          !tabletLayout.indicatorsCardsVisible &&
          tabletLayout.indicatorTableRowCount === 2 &&
          tabletLayout.relatedTableVisible &&
          !tabletLayout.relatedCardsVisible &&
          tabletLayout.relatedTableRowCount === 2 &&
          actionRowOk &&
          tabletLayout.evidenceExpanded === 'false' &&
          !tabletLayout.evidencePanelVisible &&
          tabletOverflow.docScrollWidth <= 768 &&
          tabletOverflow.offenderCount === 0 &&
          tabletExpandedLayout.evidenceExpanded === 'true' &&
          tabletExpandedLayout.evidencePanelVisible &&
          tabletExpandedLayout.descEvidenceStacked &&
          tabletExpandedOverflow.docScrollWidth <= 768 &&
          tabletExpandedOverflow.offenderCount === 0,
        detail: { tabletLayout, tabletOverflow, tabletExpandedLayout, tabletExpandedOverflow, actionRowOk },
      };
    });

    await check('a11y: tablet touch targets are at least 44x44 and the page keeps one h1 with labelled controls', async () => {
      const a11y = await a11yScan();
      return {
        pass:
          tabletTouch.total >= 8 &&
          tabletTouch.smallCount === 0 &&
          a11y.h1Count === 1 &&
          a11y.skips.length === 0 &&
          a11y.dupIds.length === 0 &&
          a11y.unnamed.length === 0 &&
          a11y.unlabeled.length === 0 &&
          a11y.unlabeledSections.length === 0,
        detail: { tabletTouch, a11y: { ...a11y, headings: a11y.headings.map((h) => `${h.level}:${h.text}`) } },
      };
    });

    /* ------------------------------- MOBILE ------------------------------- */
    await setViewport(390, 844);
    await loadDetail(DETAIL_ID);
    await installClipboardStub();
    const mobileLayout = await layoutSnapshot();
    const mobileOverflow = await overflowScan();
    const mobileTouch = await touchTargetAudit();
    const mobileA11y = await a11yScan();
    const mobilePii = await rawPiiScan();
    await screenshot('mobile-390-default.png', { full: true });
    await clickSelector('#toggle-evidence-lanes-btn');
    await waitFor(
      async () => await evalValue(`document.querySelector('#toggle-evidence-lanes-btn')?.getAttribute('aria-expanded') === 'true'`),
      3000,
      'mobile expanded evidence',
    );
    const mobileExpandedLayout = await layoutSnapshot();
    const mobileExpandedOverflow = await overflowScan();
    await screenshot('mobile-390-expanded-evidence.png', { full: true });
    await clickSelector('#toggle-evidence-lanes-btn');
    await waitFor(
      async () => await evalValue(`document.querySelector('#toggle-evidence-lanes-btn')?.getAttribute('aria-expanded') === 'false'`),
      3000,
      'mobile collapsed evidence',
    );
    // Mobile copy control uses the stacked-card button.
    await clickSelector('#copy-indicator-card-1');
    await waitFor(async () => (await readCopied()).length >= 1, 3000, 'mobile copy');
    const mobileCopied = await readCopied();

    await check('layout: mobile 390x844 stacks content, uses stacked indicator/related cards, puts primary action on top, and has no overflow', async () => {
      const actionsOk =
        mobileLayout.investigate.visible &&
        mobileLayout.back.visible &&
        mobileLayout.investigate.top < mobileLayout.back.top &&
        mobileLayout.investigate.width >= 300 &&
        Math.abs(mobileLayout.investigate.width - mobileLayout.back.width) <= 2;
      const copyOk = JSON.stringify(mobileCopied) === JSON.stringify(['task-onboarding-pay[.]xyz']);
      return {
        pass:
          mobileLayout.vw === 390 &&
          mobileLayout.rootRect.width <= 390 &&
          mobileLayout.summaryColumns === 1 &&
          mobileLayout.descEvidenceStacked &&
          !mobileLayout.descEvidenceSideBySide &&
          mobileLayout.timelineRelatedStacked &&
          !mobileLayout.timelineRelatedSideBySide &&
          !mobileLayout.indicatorsTableVisible &&
          mobileLayout.indicatorsCardsVisible &&
          mobileLayout.indicatorCardCount === 2 &&
          !mobileLayout.relatedTableVisible &&
          mobileLayout.relatedCardsVisible &&
          mobileLayout.relatedCardCount === 2 &&
          actionsOk &&
          mobileLayout.evidenceExpanded === 'false' &&
          mobileOverflow.docScrollWidth <= 390 &&
          mobileOverflow.offenderCount === 0 &&
          mobileExpandedLayout.evidenceExpanded === 'true' &&
          mobileExpandedLayout.evidencePanelVisible &&
          mobileExpandedOverflow.docScrollWidth <= 390 &&
          mobileExpandedOverflow.offenderCount === 0 &&
          copyOk,
        detail: { mobileLayout, mobileOverflow, mobileExpandedLayout, mobileExpandedOverflow, actionsOk, mobileCopied },
      };
    });

    await check('a11y: mobile touch targets are at least 44x44, PII stays masked in stacked cards, and headings/labels remain valid', async () => {
      return {
        pass:
          mobileTouch.total >= 8 &&
          mobileTouch.smallCount === 0 &&
          mobileA11y.h1Count === 1 &&
          mobileA11y.skips.length === 0 &&
          mobileA11y.dupIds.length === 0 &&
          mobileA11y.unnamed.length === 0 &&
          mobileA11y.unlabeled.length === 0 &&
          mobileA11y.unlabeledSections.length === 0 &&
          JSON.stringify(mobilePii.visibleValueCells) ===
            JSON.stringify(['+91-98***-**82', 'task-onboarding-pay[.]xyz']) &&
          mobilePii.emailHits.length === 0 &&
          mobilePii.longDigitHits.length === 0 &&
          mobilePii.rawDomainHits.length === 0 &&
          mobilePii.queryTokenHits.length === 0 &&
          mobilePii.maskedContact === '+91-98***-**82',
        detail: { mobileTouch, mobileA11y: { ...mobileA11y, headings: mobileA11y.headings.map((h) => `${h.level}:${h.text}`) }, mobilePii },
      };
    });

    await loadMissing('CR-2026-9999');
    const mobileMissingOverflow = await overflowScan();
    await screenshot('mobile-390-invalid-id.png', { full: true });
    await check('layout: mobile invalid-ID state is usable with no overflow', async () => {
      const state = await evalValue(
        `({ hasMissing: Boolean(document.querySelector('#report-missing-state')), missingButtons: document.querySelectorAll('#report-missing-state a[href]').length, docWidth: document.documentElement.scrollWidth })`,
      );
      return {
        pass:
          state.hasMissing &&
          state.missingButtons === 2 &&
          mobileMissingOverflow.docScrollWidth <= 390 &&
          mobileMissingOverflow.offenderCount === 0,
        detail: { state, mobileMissingOverflow },
      };
    });

    /* --------------------------- OTHER ROUTES ----------------------------- */
    await setViewport(1440, 900);
    await check('runtime: other application routes still render and the Community Reports sidebar item stays active on detail', async () => {
      const routes = [
        '/overview',
        '/investigations/new',
        '/investigation-history',
        '/threat-intelligence',
        '/community-reports',
        '/settings',
      ];
      const observed = [];
      let allPass = true;
      for (const route of routes) {
        await gotoPath(route, APP_URL, route);
        await sleep(200);
        const state = await evalValue(`(() => {
          const h1 = document.querySelector('main h1');
          return {
            pathname: location.pathname,
            heading: h1?.innerText.trim() ?? null,
            headingCount: document.querySelectorAll('main h1').length,
            hasSidebar: Boolean(document.querySelector('#app-sidebar')),
            placeholder: Boolean(document.querySelector('#placeholder-page')),
            hasDetailSummary: Boolean(document.querySelector('#report-summary')),
          };
        })()`);
        const ok =
          state.pathname === route &&
          Boolean(state.heading) &&
          state.heading.length > 1 &&
          state.headingCount === 1 &&
          state.hasSidebar &&
          !state.placeholder &&
          !state.hasDetailSummary;
        observed.push({ route, ok, ...state });
        if (!ok) allPass = false;
      }
      await loadDetail(DETAIL_ID);
      const detailSidebar = await evalValue(`(() => {
        const link = document.querySelector('#app-sidebar a[aria-label="Community Reports"]');
        return {
          current: link?.getAttribute('aria-current') ?? null,
          active: Boolean(link?.className.includes('bg-primary-container')),
          detailId: document.querySelector('#detail-report-id-chip')?.innerText.trim() ?? null,
        };
      })()`);
      return {
        pass:
          allPass &&
          detailSidebar.current === 'page' &&
          detailSidebar.active &&
          detailSidebar.detailId === DETAIL_ID,
        detail: { observed, detailSidebar },
      };
    });

    /* ====================================================================== */
    /* PRODUCTION BUILD CHECK                                                 */
    /* ====================================================================== */

    await setViewport(1440, 900);
    await check('production build: deep-linked detail page renders the fixture with masked indicators, clean honesty scan and no overflow', async () => {
      await gotoPath('/login', PROD_URL, '/login');
      await clearStorage();
      await seedSession();
      await loadDetail(DETAIL_ID, PROD_URL);
      await installClipboardStub();
      const snap = await detailSnapshot();
      const pii = await rawPiiScan();
      const scan = await honestyScan();
      const overflow = await overflowScan();
      await screenshot('production-preview-detail.png', { full: true });
      return {
        pass:
          snap.pathname === DETAIL_PATH &&
          snap.title.startsWith('Community Report Detail') &&
          snap.h1 === 'Community Report Detail' &&
          snap.idChip === DETAIL_ID &&
          snap.summaryCells[0]?.value === DETAIL_ID &&
          snap.summaryCells[2]?.value === 'Unverified (Demo)' &&
          !snap.hasPlaceholder &&
          !snap.hasMissingState &&
          JSON.stringify(pii.visibleValueCells) ===
            JSON.stringify(['+91-98***-**82', 'task-onboarding-pay[.]xyz']) &&
          pii.emailHits.length === 0 &&
          pii.longDigitHits.length === 0 &&
          pii.rawDomainHits.length === 0 &&
          pii.queryTokenHits.length === 0 &&
          scan.forbiddenHits.length === 0 &&
          scan.fabricatedHits.length === 0 &&
          scan.realtimeHits.length === 0 &&
          scan.aiHits.length === 0 &&
          scan.externalNames.length === 0 &&
          overflow.docScrollWidth <= 1440 &&
          overflow.offenderCount === 0 &&
          snap.sidebar.current === 'page' &&
          snap.sidebar.active,
        detail: {
          pathname: snap.pathname,
          title: snap.title,
          h1: snap.h1,
          idChip: snap.idChip,
          summaryCells: snap.summaryCells,
          pii: { visibleValueCells: pii.visibleValueCells, emailHits: pii.emailHits, longDigitHits: pii.longDigitHits, rawDomainHits: pii.rawDomainHits, queryTokenHits: pii.queryTokenHits },
          scan,
          overflow,
          sidebar: snap.sidebar,
        },
      };
    });

    /* ------------------------- RUNTIME CONSOLE ---------------------------- */
    await check('runtime: no uncaught exceptions or unexpected console errors during verification', async () => {
      const ignored = (entry) =>
        entry.includes('vite') ||
        entry.includes('React DevTools') ||
        entry.includes('font-weight:bold');
      const errors = results.consoleErrors.filter((entry) => !ignored(entry));
      return {
        pass: errors.length === 0,
        detail: {
          errors: errors.slice(0, 10),
          rawCount: results.consoleErrors.length,
          warningCount: results.consoleWarnings.length,
          warnings: results.consoleWarnings.slice(0, 8),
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
  console.log(`\nReport written: ${path.join('docs', 'verification', 'phase-16', 'report.json')}`);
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





