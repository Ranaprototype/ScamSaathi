/**
 * Phase 15 — Settings & Profile verification harness.
 *
 * Drives the real app in headless Chrome via CDP against the Vite dev server (5173) and the
 * production preview (4173). Every check is recorded in docs/verification/phase-15/report.json,
 * which is written even if a step fails. All waits are bounded so the script always terminates.
 *
 * Run: node scripts/verify-phase15.mjs
 */

import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = process.env.PHASE15_APP_URL ?? 'http://localhost:5173';
const PROD_URL = process.env.PHASE15_PROD_URL ?? 'http://localhost:4173';
const PORT = Number(process.env.PHASE15_CDP_PORT ?? 9368);
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

const ROOT = process.cwd();
const profileDir = path.resolve(ROOT, 'node_modules/.tmp/chrome-phase15');
const outDir = path.resolve(ROOT, 'docs/verification/phase-15');
const shotsDir = path.join(outDir, 'screenshots');
const viteBin = path.resolve(ROOT, 'node_modules/vite/bin/vite.js');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = {
  phase: '15',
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
    note: 'Pre-existing environment/build warnings observed during Phase 15 verification; unrelated to Phase 15 changes and not counted as verification failures.',
    build: [
      'Rollup annotation warnings from node_modules/zod/v4/core/regexes.js and util.js (pre-existing dependency comments).',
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
    type: 'rawKeyDown',
    key: 'Enter',
    code: 'Enter',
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
  await sleep(200);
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

async function clickDialogButton(text, exact = true) {
  await clickText('button', text, { exact, rootSelector: '[role="dialog"]' });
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
    el.dispatchEvent(new Event(${JSON.stringify(eventType)} ?? 'input', { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`Field not found: ${selector}`);
  await sleep(140);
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

async function waitPath(pathname, timeout = 5000) {
  await waitFor(
    async () => (await evalValue('location.pathname')) === pathname,
    timeout,
    `path ${pathname}`,
  );
  await sleep(220);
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
const hasText = async (text) => (await bodyText()).includes(text);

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

async function loadSettings(base = APP_URL) {
  await gotoPath('/settings', base, '/settings');
  await waitFor(
    async () =>
      await evalValue(
        `Boolean(document.querySelector('#sec-profile') && document.querySelector('#sec-services') && document.querySelector('#sec-account-actions') !== null)`,
      ),
    8000,
    'settings sections',
  );
  await sleep(260);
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
    const headings = Array.from(main.querySelectorAll('h1,h2,h3')).filter(visible).map((h) => ({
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
    const sections = Array.from(main.querySelectorAll('section')).map((s) => ({ id: s.id, label: s.getAttribute('aria-labelledby') || s.getAttribute('aria-label') || null }));
    const unlabeledSections = sections.filter((s) => !s.label || !document.getElementById(s.label)).map((s) => s.id || 'section');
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
    const raw = document.body.innerText;
    const text = raw.replace(/Sarvam AI Integration/g, 'Sarvam Integration');
    const forbidden = [/\\bSafe\\b/i, /\\bNo Risk\\b/i, /\\bVerified Safe\\b/i, /\\bLow Risk\\b/i];
    const forbiddenHits = forbidden.filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const aiPatterns = [/\\bAI\\b/, /\\bLLM\\b/, /\\bGPT\\b/, /machine learning/i, /artificial intelligence/i, /\\bchatbot\\b/i];
    const aiHits = aiPatterns.filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const realtimePatterns = [/Last updated/i, /\\breal[- ]time\\b/i, /\\blive data\\b/i, /\\b\\d{2}:\\d{2}:\\d{2}\\b/];
    const realtimeHits = realtimePatterns.filter((r) => r.test(raw)).map((r) => ({ pattern: String(r), match: (raw.match(r) || [])[0] }));
    const externalNames = ['CERT-In', 'CERT In', 'RBI', 'NPCI', 'Ministry', 'Cyber Crime Portal', 'police notice', 'bank alert'];
    const external = externalNames.filter((s) => raw.toLowerCase().includes(s.toLowerCase()));
    const falseClaims = [
      /successfully/i,
      /\\bwe (have )?sent\\b/i,
      /sent to the server/i,
      /download (has )?started/i,
      /\\bpassword (changed|updated)\\b/i,
      /\\baccount (has been )?deleted\\b/i,
      /\\baccount (has been )?removed\\b/i,
      /\\bemail (address )?(has been |was )?verified\\b/i,
    ];
    const falseClaimHits = falseClaims.filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    return { forbiddenHits, aiHits, realtimeHits, external, falseClaimHits };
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
        let target = el;
        let effective = false;
        if (el.tagName === 'INPUT' && el.type === 'checkbox' && el.closest('label')) {
          target = el.closest('label');
          effective = true;
        }
        const r = target.getBoundingClientRect();
        controls.push({
          tag: el.tagName.toLowerCase(),
          type: el.type || null,
          id: el.id || null,
          label: (el.getAttribute('aria-label') || (el.labels && el.labels[0] ? el.labels[0].innerText : '') || el.innerText || el.id || '').replace(/\\s+/g, ' ').trim().slice(0, 48),
          w: Math.round(r.width),
          h: Math.round(r.height),
          effective,
        });
      });
    }
    const small = controls.filter((c) => c.w < 44 || c.h < 44);
    return { total: controls.length, smallCount: small.length, small: small.slice(0, 12), checkboxRows: controls.filter((c) => c.type === 'checkbox').map((c) => ({ id: c.id, w: c.w, h: c.h, effective: c.effective })) };
  })()`);
}

async function navState() {
  return await evalValue(`(() => {
    const visible = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
    };
    const navs = Array.from(document.querySelectorAll('nav[aria-label="Settings sections"]')).map((nav) => ({
      visible: visible(nav),
      links: nav.querySelectorAll('a').length,
      select: Boolean(nav.querySelector('select')),
      position: getComputedStyle(nav).position,
      rect: (() => { const r = nav.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) }; })(),
    }));
    const links = Array.from(document.querySelectorAll('main nav a[data-sec]')).map((a) => ({
      sec: a.getAttribute('data-sec'),
      current: a.getAttribute('aria-current'),
      visible: visible(a),
      height: Math.round(a.getBoundingClientRect().height),
      inScrollable: (() => { let p = a.parentElement; while (p) { const cs = getComputedStyle(p); if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') return true; p = p.parentElement; } return false; })(),
    }));
    const select = document.querySelector('#settings-section-select');
    const selectNav = select ? select.closest('nav') : null;
    const selectVisible = visible(select);
    const selectRect = select ? select.getBoundingClientRect() : null;
    const sidebarLink = document.querySelector('#app-sidebar a[aria-label="Settings"]');
    return {
      navs,
      links,
      selectVisible,
      selectValue: select ? select.value : null,
      selectRect: selectRect ? { w: Math.round(selectRect.width), h: Math.round(selectRect.height) } : null,
      selectInHiddenNav: selectNav ? !visible(selectNav) : null,
      sidebarSettingsCurrent: sidebarLink ? sidebarLink.getAttribute('aria-current') : null,
      sidebarSettingsActiveClass: sidebarLink ? sidebarLink.className.includes('bg-primary-container') : false,
      location: { pathname: location.pathname, hash: location.hash, search: location.search },
    };
  })()`);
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

if (harnessReady) {
  try {
    await setViewport(1440, 900);

    /* ---------------------------- ROUTE GUARD ----------------------------- */
    await check('route guard: unauthenticated /settings redirects to /login remembering /settings', async () => {
      await gotoPath('/login', APP_URL, '/login');
      await clearStorage();
      await gotoPath('/settings');
      await waitPath('/login');
      await sleep(220);
      const state = await evalValue(
        `({ pathname: location.pathname, from: history.state?.usr?.from ?? null, hasLoginHeading: Boolean(document.querySelector('h1')), hasEmail: Boolean(document.querySelector('#email')) })`,
      );
      return {
        pass:
          state.pathname === '/login' &&
          state.from === '/settings' &&
          state.hasLoginHeading &&
          state.hasEmail,
        detail: state,
      };
    });

    await seedSession();
    await loadSettings();

    /* ------------------------- ROUTE / SHELL / CONTENT --------------------- */
    await check('settings route loads with header, demonstration chip, breadcrumb, description, demo notice and active sidebar entry', async () => {
      const snap = await evalValue(`(() => {
        const main = document.querySelector('main');
        const h1 = main.querySelector('h1');
        const crumb = main.querySelector('nav[aria-label="Breadcrumb"], nav[aria-label="breadcrumb"]');
        const overviewLink = main.querySelector('a[href="/overview"]');
        const sidebarSettings = document.querySelector('#app-sidebar a[aria-label="Settings"]');
        const navActive = document.querySelector('#app-sidebar [aria-current="page"]');
        return {
          pathname: location.pathname,
          title: document.title,
          h1: h1 ? h1.innerText.trim() : null,
          chip: document.querySelector('#settings-demo-chip')?.innerText.trim() ?? null,
          description: main.querySelector('header p')?.innerText.trim() ?? null,
          breadcrumbText: crumb ? crumb.innerText.replace(/\\s+/g, ' ').trim() : (main.querySelector('header nav')?.innerText.replace(/\\s+/g, ' ').trim() ?? null),
          overviewHref: overviewLink ? overviewLink.getAttribute('href') : null,
          demoNotice: document.querySelector('#settings-demo-notice')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
          hasShellTopbar: Boolean(document.querySelector('header.sticky')),
          hasSidebar: Boolean(document.querySelector('#app-sidebar')),
          sidebarSettingsCurrent: sidebarSettings ? sidebarSettings.getAttribute('aria-current') : null,
          sidebarSettingsActiveClass: sidebarSettings ? sidebarSettings.className.includes('bg-primary-container') : false,
          activeNavLabel: navActive ? (navActive.getAttribute('aria-label') || navActive.innerText.trim()) : null,
          unsavedHidden: !document.querySelector('#unsaved-banner'),
          noPlaceholder: !main.innerText.includes('PlaceholderPage'),
        };
      })()`);
      const noticeOk =
        typeof snap.demoNotice === 'string' &&
        snap.demoNotice.includes('synthetic demonstration data') &&
        snap.demoNotice.includes('nothing is sent to a server');
      return {
        pass:
          snap.pathname === '/settings' &&
          snap.title.startsWith('Settings') &&
          snap.title.includes('ScamSaathi') &&
          snap.h1 === 'Settings' &&
          snap.chip === 'Demonstration Workspace' &&
          snap.description ===
            'Manage your account, security, privacy, and workspace preferences.' &&
          /Overview/.test(snap.breadcrumbText || '') &&
          /Settings/.test(snap.breadcrumbText || '') &&
          snap.overviewHref === '/overview' &&
          noticeOk &&
          snap.hasShellTopbar &&
          snap.hasSidebar &&
          snap.sidebarSettingsCurrent === 'page' &&
          snap.sidebarSettingsActiveClass &&
          snap.activeNavLabel === 'Settings' &&
          snap.unsavedHidden &&
          snap.noPlaceholder,
        detail: snap,
      };
    });

    await check('all Stitch sections and controls render with expected default content', async () => {
      const snap = await evalValue(`(() => {
        const main = document.querySelector('main');
        const text = (sel) => { const el = main.querySelector(sel); return el ? el.innerText.replace(/\\s+/g, ' ').trim() : null; };
        const h2s = Array.from(main.querySelectorAll('section h2')).map((h) => h.innerText.replace(/\\s+/g, ' ').trim());
        const selects = Array.from(main.querySelectorAll('#sec-account select')).map((s) => ({ id: s.id, value: s.value, options: Array.from(s.options).map((o) => o.value) }));
        const checkboxes = Array.from(main.querySelectorAll('input[type="checkbox"]')).map((c) => ({ id: c.id, checked: c.checked }));
        const guarantees = Array.from(main.querySelectorAll('#sec-privacy .grid > div')).map((d) => d.innerText.replace(/\\s+/g, ' ').trim().slice(0, 80));
        const sessions = Array.from(main.querySelectorAll('#sessions-list > div')).map((d) => d.innerText.replace(/\\s+/g, ' ').trim());
        return {
          h2s,
          avatar: text('#profile-avatar'),
          summaryFullName: text('#summary-full-name'),
          summaryDisplayName: text('#summary-display-name'),
          summaryEmail: text('#summary-email'),
          profileSummary: text('#profile-summary'),
          editProfileBtn: text('#edit-profile-btn'),
          selects,
          languageOptions: selects[0]?.options ?? [],
          timeZoneOptions: selects[1]?.options ?? [],
          dateFormatOptions: selects[2]?.options ?? [],
          inputModeOptions: selects[3]?.options ?? [],
          densityOptions: selects[4]?.options ?? [],
          passwordInputs: Array.from(main.querySelectorAll('#password-form input')).map((i) => ({ id: i.id, type: i.type, autocomplete: i.autocomplete })),
          passwordToggleLabels: Array.from(main.querySelectorAll('#password-form button')).map((b) => b.getAttribute('aria-label')),
          requirements: text('#password-requirements'),
          updatePasswordBtn: text('#update-password-btn'),
          twoFaBadge: text('#twofa-badge'),
          twoFaBtn: text('#toggle-twofa-btn'),
          sessions,
          signOutOtherBtn: text('#signout-sessions-btn'),
          privacyPolicyBtn: text('#privacy-policy-link'),
          guarantees,
          checkboxes,
          downloadBtn: text('#download-data-btn'),
          privacyDeleteBtn: text('#privacy-delete-account-btn'),
          saveNotifBtn: text('#save-notif-prefs-btn'),
          services: Array.from(main.querySelectorAll('#sec-services .divide-y > div')).map((d) => d.innerText.replace(/\\s+/g, ' ').trim()),
          serviceButtons: Array.from(main.querySelectorAll('#sec-services button')).map((b) => ({ text: b.innerText.trim(), id: b.id })),
          signOutBtn: text('#signout-btn'),
          dangerDeleteBtn: text('#danger-delete-account-btn'),
          actionRows: text('#sec-account-actions'),
        };
      })()`);
      const expectedH2 = [
        'Profile',
        'Account Preferences',
        'Security',
        'Privacy & Data',
        'Notification Preferences',
        'Connected Services',
        'Account Actions',
      ];
      const langOk = JSON.stringify(snap.languageOptions) === JSON.stringify(['English', 'Hindi', 'Marathi', 'Tamil']);
      const tzOk = JSON.stringify(snap.timeZoneOptions) === JSON.stringify([
        'UTC+05:30 (Asia/Kolkata)',
        'UTC+00:00 (UTC)',
        'UTC-08:00 (America/Los_Angeles)',
        'UTC+01:00 (Europe/Berlin)',
      ]);
      const dateOk = Array.isArray(snap.dateFormatOptions) && snap.dateFormatOptions.length === 3;
      const inputOk = JSON.stringify(snap.inputModeOptions) === JSON.stringify(['URL / Website', 'Text / Message', 'Phone Number', 'Payment / QR']);
      const densityOk = Array.isArray(snap.densityOptions) && snap.densityOptions.length === 2;
      const checkboxMap = Object.fromEntries(snap.checkboxes.map((c) => [c.id, c.checked]));
      const checkboxOk =
        checkboxMap['privacy-community-opt-in'] === false &&
        checkboxMap['privacy-strict-redaction'] === true &&
        checkboxMap['notif-high-priority-alerts'] === true &&
        checkboxMap['notif-investigation-completion'] === true &&
        checkboxMap['notif-community-report-updates'] === true &&
        checkboxMap['notif-security-notifications'] === true &&
        checkboxMap['notif-product-announcements'] === false;
      return {
        pass:
          JSON.stringify(snap.h2s) === JSON.stringify(expectedH2) &&
          snap.avatar === 'AK' &&
          snap.summaryFullName === 'Ananya Kulkarni' &&
          snap.summaryDisplayName === 'Ananya K.' &&
          snap.summaryEmail === 'ananya.kulkarni@demo-workspace.scamsaathi' &&
          /Personal Workspace \(Demo\)/.test(snap.profileSummary || '') &&
          /Oct 14, 2026/.test(snap.profileSummary || '') &&
          snap.editProfileBtn === 'Edit Profile' &&
          langOk && tzOk && dateOk && inputOk && densityOk &&
          snap.passwordInputs.length === 3 &&
          snap.passwordInputs.every((i) => i.type === 'password') &&
          snap.passwordToggleLabels.filter((l) => l === 'Show password').length === 3 &&
          (snap.requirements || '').startsWith('Requirements: at least 12 characters') &&
          snap.updatePasswordBtn === 'Update Password' &&
          snap.twoFaBadge === 'Disabled (Demo State)' &&
          snap.twoFaBtn === 'Enable 2FA' &&
          snap.sessions.length === 2 &&
          /Chrome 131 on macOS/.test(snap.sessions[0] || '') &&
          /Active/.test(snap.sessions[0] || '') &&
          /Safari on iOS/.test(snap.sessions[1] || '') &&
          /Session \(Demo\)/.test(snap.sessions[1] || '') &&
          snap.signOutOtherBtn === 'Sign Out Other Sessions' &&
          snap.privacyPolicyBtn === 'Privacy Policy (Placeholder)' &&
          snap.guarantees.length === 4 &&
          snap.guarantees.join(' ').includes('Investigation Data Retention') &&
          snap.guarantees.join(' ').includes('Community Sharing Consent') &&
          checkboxOk &&
          snap.downloadBtn === 'Download My Data' &&
          snap.privacyDeleteBtn === 'Delete Account...' &&
          snap.saveNotifBtn === 'Save Preferences' &&
          snap.services.length === 2 &&
          snap.services.every((s) => s.includes('Not Connected (Demo State)')) &&
          snap.services[0].includes('Sarvam AI Integration') &&
          snap.services[1].includes('External Threat Feed Sync') &&
          JSON.stringify(snap.serviceButtons.map((b) => b.text)) === JSON.stringify(['Configure', 'Manage']) &&
          snap.signOutBtn === 'Sign Out' &&
          snap.dangerDeleteBtn === 'Delete Account',
        detail: snap,
      };
    });

    await check('accessibility: single h1, no skipped heading levels, labelled controls/sections, unique ids, focus-visible CSS present', async () => {
      const a11y = await a11yScan();
      return {
        pass:
          a11y.h1Count === 1 &&
          a11y.h1[0] === 'Settings' &&
          a11y.skips.length === 0 &&
          a11y.dupIds.length === 0 &&
          a11y.unnamed.length === 0 &&
          a11y.unlabeled.length === 0 &&
          a11y.unlabeledSections.length === 0 &&
          a11y.sections.length >= 7 &&
          a11y.focusRule === true,
        detail: a11y,
      };
    });

    await check('trust scan: approved risk vocabulary only, no AI/LLM claims beyond the Stitch service name, no real-time timestamps, no fabricated external sources or false completion claims', async () => {
      const scan = await honestyScan();
      return {
        pass:
          scan.forbiddenHits.length === 0 &&
          scan.aiHits.length === 0 &&
          scan.realtimeHits.length === 0 &&
          scan.external.length === 0 &&
          scan.falseClaimHits.length === 0,
        detail: { ...scan, note: 'The literal Stitch name "Sarvam AI Integration" is excluded from the generic AI-term scan as a product label, not a claim.' },
      };
    });

    await check('profile data is synthetic demonstration data with no unmasked real PII (no phone/real IDs, reserved demo domain only)', async () => {
      const snap = await evalValue(`(() => {
        const text = document.querySelector('main').innerText;
        const emails = Array.from(text.matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/g)).map((m) => m[0]);
        const phones = Array.from(text.matchAll(/\\+?\\d[\\d\\s().-]{8,}\\d/g))
          .map((m) => m[0].trim())
          .filter((candidate) => { const digits = candidate.replace(/\\D/g, '').length; return digits >= 10 && digits <= 15; });
        const idNumbers = Array.from(text.matchAll(/\\b(?:\\d{4}\\s?\\d{4}\\s?\\d{4}|[A-Z]{5}\\d{4}[A-Z])\\b/g)).map((m) => m[0]);
        const profileText = document.querySelector('#sec-profile').innerText;
        return { emails: [...new Set(emails)], phones: [...new Set(phones)], idNumbers: [...new Set(idNumbers)], hasDemoBadge: profileText.includes('Demo Profile'), avatar: document.querySelector('#profile-avatar')?.innerText.trim() ?? null };
      })()`);
      const emailOk =
        snap.emails.length === 1 &&
        snap.emails[0] === 'ananya.kulkarni@demo-workspace.scamsaathi';
      return {
        pass:
          emailOk &&
          snap.phones.length === 0 &&
          snap.idNumbers.length === 0 &&
          snap.hasDemoBadge &&
          snap.avatar === 'AK',
        detail: snap,
      };
    });

    await check('desktop 1440x900 layout: no horizontal overflow/offenders, sticky left nav visible, tablet tabs and mobile select hidden, two-column layout', async () => {
      const overflow = await overflowScan();
      const nav = await navState();
      const geometry = await evalValue(`(() => {
        const navs = Array.from(document.querySelectorAll('nav[aria-label="Settings sections"]'));
        const asideNav = navs.find((n) => getComputedStyle(n).position === 'sticky') || navs[navs.length - 1];
        const content = document.querySelector('#sec-profile');
        const header = document.querySelector('main h1');
        const nr = asideNav.getBoundingClientRect();
        const cr = content.getBoundingClientRect();
        const h1r = header.getBoundingClientRect();
        return {
          scrollW: document.documentElement.scrollWidth,
          sticky: getComputedStyle(asideNav).position,
          navRight: Math.round(nr.right),
          contentLeft: Math.round(cr.left),
          navWidth: Math.round(nr.width),
          sameRow: nr.bottom > cr.top + 40 && nr.right <= cr.left + 1,
          h1AboveNav: h1r.bottom <= nr.top + 5,
        };
      })()`);
      const visibleNavs = nav.navs.filter((n) => n.visible);
      return {
        pass:
          overflow.docScrollWidth <= 1440 &&
          overflow.offenderCount === 0 &&
          visibleNavs.length === 1 &&
          visibleNavs[0].position === 'sticky' &&
          visibleNavs[0].links === 6 &&
          nav.selectVisible === false &&
          geometry.sticky === 'sticky' &&
          geometry.sameRow &&
          geometry.navWidth >= 200 &&
          nav.links.filter((l) => l.visible).length === 6 &&
          nav.links.filter((l) => l.visible).every((l) => l.current === 'true' || l.current === null) &&
          nav.links.find((l) => l.sec === 'sec-profile')?.current === 'true' &&
          nav.links.filter((l) => l.visible).every((l) => !l.inScrollable),
        detail: { overflow, nav, geometry },
      };
    });

    // Desktop default screenshots
    await screenshot('settings-desktop-1440-full.png', { full: true });
    await screenshot('settings-desktop-1440-viewport.png', { full: false });

    await check('internal section nav: clicking Security moves active state and hash, scrolls section into view; keyboard Enter on nav link works; scroll-spy updates active section', async () => {
      // Mouse click on desktop nav Security link
      await clickSelector('main nav[data-nav="desktop"] a[data-sec="sec-security"]');
      await sleep(450);
      const afterClick = await evalValue(`(() => {
        const link = Array.from(document.querySelectorAll('main nav a[data-sec="sec-security"]')).find((a) => a.getBoundingClientRect().width > 0);
        const sec = document.getElementById('sec-security');
        const r = sec.getBoundingClientRect();
        return {
          hash: location.hash,
          currentDesktop: document.querySelector('main nav a[data-sec="sec-security"]')?.getAttribute('aria-current') ?? null,
          securityTop: Math.round(r.top),
          scrollY: Math.round(window.scrollY),
          linkCurrent: link ? link.getAttribute('aria-current') : null,
        };
      })()`);

      // Keyboard: focus Privacy & Data link and activate with Enter
      const focused = await evalValue(`(() => {
        const link = Array.from(document.querySelectorAll('main nav a[data-sec="sec-privacy"]')).find((a) => a.getBoundingClientRect().width > 0);
        if (!link) return false;
        link.focus();
        return document.activeElement === link;
      })()`);
      await pressEnter();
      await sleep(450);
      const afterKey = await evalValue(`(() => {
        const sec = document.getElementById('sec-privacy');
        const r = sec.getBoundingClientRect();
        const link = Array.from(document.querySelectorAll('main nav a[data-sec="sec-privacy"]')).find((a) => a.getBoundingClientRect().width > 0);
        return { hash: location.hash, privacyTop: Math.round(r.top), linkCurrent: link ? link.getAttribute('aria-current') : null, scrollY: Math.round(window.scrollY) };
      })()`);

      // Scroll-spy: jump to notifications section without clicking nav
      await evalValue(`(document.getElementById('sec-notifications').scrollIntoView({ block: 'start' }), true)`);
      await sleep(450);
      const afterScroll = await evalValue(`(() => {
        const link = Array.from(document.querySelectorAll('main nav a[data-sec="sec-notifications"]')).find((a) => a.getBoundingClientRect().width > 0);
        return { hash: location.hash, linkCurrent: link ? link.getAttribute('aria-current') : null, scrollY: Math.round(window.scrollY) };
      })()`);

      await evalValue('window.scrollTo(0, 0)');
      await sleep(300);
      const backAtTop = await evalValue(`document.querySelector('main nav a[data-sec="sec-profile"]')?.getAttribute('aria-current') ?? null`);

      return {
        pass:
          afterClick.hash === '#sec-security' &&
          afterClick.linkCurrent === 'true' &&
          afterClick.securityTop >= -10 &&
          afterClick.securityTop <= 150 &&
          afterClick.scrollY > 100 &&
          focused === true &&
          afterKey.hash === '#sec-privacy' &&
          afterKey.linkCurrent === 'true' &&
          afterKey.privacyTop >= -10 &&
          afterKey.privacyTop <= 150 &&
          afterKey.scrollY > afterClick.scrollY &&
          afterScroll.linkCurrent === 'true' &&
          afterScroll.hash === '#sec-privacy' &&
          backAtTop === 'true',
        detail: { afterClick, afterKey, afterScroll, backAtTop },
      };
    });

    // Snapshot the network/storage baseline after page load for the desktop interaction phase.
    await sleep(300);
    const baselineSpy = await readSpy();

    /* ------------------------------ PROFILE ------------------------------- */
    await check('profile: Edit Profile opens inline form, pre-fills synthetic values, moves focus to Full Name', async () => {
      await clickSelector('#edit-profile-btn');
      await sleep(260);
      const state = await evalValue(`({
        formOpen: Boolean(document.querySelector('#profile-edit-form')),
        summaryHidden: !document.querySelector('#profile-summary'),
        editBtnHidden: !document.querySelector('#edit-profile-btn'),
        fullName: document.querySelector('#profile-full-name')?.value ?? null,
        displayName: document.querySelector('#profile-display-name')?.value ?? null,
        email: document.querySelector('#profile-email')?.value ?? null,
        focusId: document.activeElement ? document.activeElement.id : null,
        formNoValidate: document.querySelector('#profile-edit-form')?.noValidate ?? false,
        cancelLabel: document.querySelector('#cancel-profile-btn')?.innerText.trim() ?? null,
        saveLabel: document.querySelector('#save-profile-btn')?.innerText.trim() ?? null,
      })`);
      return {
        pass:
          state.formOpen &&
          state.summaryHidden &&
          state.editBtnHidden &&
          state.fullName === 'Ananya Kulkarni' &&
          state.displayName === 'Ananya K.' &&
          state.email === 'ananya.kulkarni@demo-workspace.scamsaathi' &&
          state.focusId === 'profile-full-name' &&
          state.formNoValidate === true &&
          state.cancelLabel === 'Cancel' &&
          state.saveLabel === 'Save Changes',
        detail: state,
      };
    });

    await check('profile validation: short full name and invalid email show error box + field messages and block save; empty email shows required message', async () => {
      await setInputValue('#profile-full-name', 'A');
      await setInputValue('#profile-email', 'invalid-email');
      await clickSelector('#save-profile-btn');
      await sleep(260);
      const first = await evalValue(`({
        errorBox: document.querySelector('#profile-error-box')?.innerText.trim() ?? null,
        fullNameError: document.querySelector('#profile-full-name-error')?.innerText.trim() ?? null,
        emailError: document.querySelector('#profile-email-error')?.innerText.trim() ?? null,
        fullNameInvalid: document.querySelector('#profile-full-name')?.getAttribute('aria-invalid'),
        emailInvalid: document.querySelector('#profile-email')?.getAttribute('aria-invalid'),
        formOpen: Boolean(document.querySelector('#profile-edit-form')),
        focusId: document.activeElement ? document.activeElement.id : null,
      })`);
      await setInputValue('#profile-full-name', 'Ananya Kulkarni');
      await setInputValue('#profile-email', '');
      await clickSelector('#save-profile-btn');
      await sleep(260);
      const second = await evalValue(`({
        errorBox: document.querySelector('#profile-error-box')?.innerText.trim() ?? null,
        emailError: document.querySelector('#profile-email-error')?.innerText.trim() ?? null,
        fullNameInvalid: document.querySelector('#profile-full-name')?.getAttribute('aria-invalid'),
        emailInvalid: document.querySelector('#profile-email')?.getAttribute('aria-invalid'),
        formOpen: Boolean(document.querySelector('#profile-edit-form')),
        focusId: document.activeElement ? document.activeElement.id : null,
      })`);
      return {
        pass:
          first.errorBox === 'Please enter a valid full name and email address before saving.' &&
          (first.fullNameError || '').includes('at least 2 characters') &&
          first.emailError === 'Enter a valid email address.' &&
          first.fullNameInvalid === 'true' &&
          first.emailInvalid === 'true' &&
          first.formOpen &&
          first.focusId === 'profile-full-name' &&
          second.errorBox === 'Please enter a valid full name and email address before saving.' &&
          second.emailError === 'Email address is required.' &&
          second.emailInvalid === 'true' &&
          second.formOpen &&
          second.focusId === 'profile-email',
        detail: { first, second },
      };
    });

    await check('profile save: valid edit updates local summary + avatar initials (blank display name falls back to full name), shows honest local-only success box and toast', async () => {
      await setInputValue('#profile-full-name', 'Rohan Mehta');
      await setInputValue('#profile-display-name', '');
      await setInputValue('#profile-email', 'rohan.mehta@demo-workspace.scamsaathi');
      await clickSelector('#save-profile-btn');
      await waitFor(
        async () =>
          await evalValue(
            `Boolean(document.querySelector('#profile-save-success') && document.querySelector('#summary-full-name'))`,
          ),
        3000,
        'profile save success',
      );
      const after = await evalValue(`({
        formOpen: Boolean(document.querySelector('#profile-edit-form')),
        fullName: document.querySelector('#summary-full-name')?.innerText.trim() ?? null,
        displayName: document.querySelector('#summary-display-name')?.innerText.trim() ?? null,
        email: document.querySelector('#summary-email')?.innerText.trim() ?? null,
        avatar: document.querySelector('#profile-avatar')?.innerText.trim() ?? null,
        success: document.querySelector('#profile-save-success')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
        editBtnBack: Boolean(document.querySelector('#edit-profile-btn')),
      })`);
      const toastOk = await waitForText(
        'Profile details updated for this demonstration workspace (local session only).',
        1600,
      );
      return {
        pass:
          after.formOpen === false &&
          after.fullName === 'Rohan Mehta' &&
          after.displayName === 'Rohan Mehta' &&
          after.email === 'rohan.mehta@demo-workspace.scamsaathi' &&
          after.avatar === 'RM' &&
          after.editBtnBack &&
          (after.success || '').includes('Profile details updated for this demonstration workspace') &&
          (after.success || '').toLowerCase().includes('local') &&
          (after.success || '').includes('reset on reload') &&
          toastOk,
        detail: { after, toastOk },
      };
    });

    await check('profile Cancel discards typed changes and restores saved summary (no store update)', async () => {
      await clickSelector('#edit-profile-btn');
      await sleep(220);
      await setInputValue('#profile-full-name', 'Discarded Person');
      await setInputValue('#profile-email', 'discarded@demo-workspace.scamsaathi');
      await clickSelector('#cancel-profile-btn');
      await sleep(240);
      const state = await evalValue(`({
        formOpen: Boolean(document.querySelector('#profile-edit-form')),
        fullName: document.querySelector('#summary-full-name')?.innerText.trim() ?? null,
        displayName: document.querySelector('#summary-display-name')?.innerText.trim() ?? null,
        email: document.querySelector('#summary-email')?.innerText.trim() ?? null,
        avatar: document.querySelector('#profile-avatar')?.innerText.trim() ?? null,
        successHidden: !document.querySelector('#profile-save-success'),
      })`);
      return {
        pass:
          state.formOpen === false &&
          state.fullName === 'Rohan Mehta' &&
          state.displayName === 'Rohan Mehta' &&
          state.email === 'rohan.mehta@demo-workspace.scamsaathi' &&
          state.avatar === 'RM' &&
          state.successHidden,
        detail: state,
      };
    });

    /* ------------------------- ACCOUNT PREFERENCES ------------------------ */
    await check('account preferences: changing a select shows the Unsaved changes banner; Discard restores saved value, hides banner and toasts', async () => {
      await setSelectValue('#pref-language', 'Hindi');
      await sleep(180);
      const dirtyState = await evalValue(`({
        banner: Boolean(document.querySelector('#unsaved-banner')),
        bannerText: document.querySelector('#unsaved-banner')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
        language: document.querySelector('#pref-language')?.value ?? null,
        hasDiscard: Boolean(document.querySelector('#discard-all-btn')),
        hasSave: Boolean(document.querySelector('#save-all-btn')),
      })`);
      await clickSelector('#discard-all-btn');
      await sleep(220);
      const discarded = await evalValue(`({
        bannerHidden: !document.querySelector('#unsaved-banner'),
        language: document.querySelector('#pref-language')?.value ?? null,
        timeZone: document.querySelector('#pref-time-zone')?.value ?? null,
      })`);
      const toastOk = await waitForText('Unsaved changes discarded.', 1200);
      return {
        pass:
          dirtyState.banner &&
          dirtyState.hasDiscard &&
          dirtyState.hasSave &&
          dirtyState.language === 'Hindi' &&
          discarded.bannerHidden &&
          discarded.language === 'English' &&
          discarded.timeZone === 'UTC+05:30 (Asia/Kolkata)' &&
          toastOk,
        detail: { dirtyState, discarded, toastOk },
      };
    });

    await check('account preferences + privacy draft: header Save persists draft locally, hides banner and shows honest local-only toast; Discard after a new edit reverts to saved draft', async () => {
      await setSelectValue('#pref-language', 'Hindi');
      await setSelectValue('#pref-time-zone', 'UTC+00:00 (UTC)');
      await setSelectValue('#pref-input-mode', 'Payment / QR');
      await clickSelector('label[for="privacy-strict-redaction"]');
      await sleep(220);
      const draftState = await evalValue(`({
        banner: Boolean(document.querySelector('#unsaved-banner')),
        language: document.querySelector('#pref-language')?.value ?? null,
        timeZone: document.querySelector('#pref-time-zone')?.value ?? null,
        inputMode: document.querySelector('#pref-input-mode')?.value ?? null,
        dateFormat: document.querySelector('#pref-date-format')?.value ?? null,
        density: document.querySelector('#pref-density')?.value ?? null,
        strictRedaction: document.querySelector('#privacy-strict-redaction')?.checked ?? null,
        optIn: document.querySelector('#privacy-community-opt-in')?.checked ?? null,
      })`);
      await clickSelector('#save-all-btn');
      await sleep(260);
      const saved = await evalValue(`({
        bannerHidden: !document.querySelector('#unsaved-banner'),
        language: document.querySelector('#pref-language')?.value ?? null,
        timeZone: document.querySelector('#pref-time-zone')?.value ?? null,
        inputMode: document.querySelector('#pref-input-mode')?.value ?? null,
        strictRedaction: document.querySelector('#privacy-strict-redaction')?.checked ?? null,
      })`);
      const toastOk = await waitForText(
        'Workspace preferences saved for this demonstration only. Nothing was sent to a server.',
        1600,
      );
      await setSelectValue('#pref-date-format', 'YYYY-MM-DD (2026-12-24)');
      await sleep(180);
      const dirtyAgain = await evalValue(`Boolean(document.querySelector('#unsaved-banner'))`);
      await clickSelector('#discard-all-btn');
      await sleep(220);
      const discarded = await evalValue(`({
        bannerHidden: !document.querySelector('#unsaved-banner'),
        dateFormat: document.querySelector('#pref-date-format')?.value ?? null,
        language: document.querySelector('#pref-language')?.value ?? null,
        strictRedaction: document.querySelector('#privacy-strict-redaction')?.checked ?? null,
      })`);
      return {
        pass:
          draftState.banner &&
          draftState.language === 'Hindi' &&
          draftState.timeZone === 'UTC+00:00 (UTC)' &&
          draftState.inputMode === 'Payment / QR' &&
          draftState.dateFormat === 'MMM DD, YYYY (Dec 24, 2026)' &&
          draftState.density === 'Standard (Recommended for 1440×900)' &&
          draftState.strictRedaction === false &&
          draftState.optIn === false &&
          saved.bannerHidden &&
          saved.language === 'Hindi' &&
          saved.timeZone === 'UTC+00:00 (UTC)' &&
          saved.inputMode === 'Payment / QR' &&
          saved.strictRedaction === false &&
          toastOk &&
          dirtyAgain &&
          discarded.bannerHidden &&
          discarded.dateFormat === 'MMM DD, YYYY (Dec 24, 2026)' &&
          discarded.language === 'Hindi' &&
          discarded.strictRedaction === false,
        detail: { draftState, saved, toastOk, dirtyAgain, discarded },
      };
    });

    /* ------------------------------ SECURITY ------------------------------ */
    await check('security: password visibility toggles switch type and aria-label', async () => {
      const before = await evalValue(`({
        type: document.querySelector('#current-password')?.type ?? null,
        newType: document.querySelector('#new-password')?.type ?? null,
      })`);
      await clickSelector('#password-form button[aria-label="Show password"]');
      await sleep(160);
      const shown = await evalValue(`({
        type: document.querySelector('#current-password')?.type ?? null,
        newType: document.querySelector('#new-password')?.type ?? null,
        label: document.querySelector('#password-form button[aria-label="Hide password"]')?.getAttribute('aria-label') ?? null,
        pressed: document.querySelector('#password-form button[aria-label="Hide password"]')?.getAttribute('aria-pressed') ?? null,
      })`);
      await clickSelector('#password-form button[aria-label="Hide password"]');
      await sleep(160);
      const hidden = await evalValue(`({
        type: document.querySelector('#current-password')?.type ?? null,
        label: document.querySelector('#password-form button[aria-label="Show password"]')?.getAttribute('aria-label') ?? null,
      })`);
      return {
        pass:
          before.type === 'password' &&
          before.newType === 'password' &&
          shown.type === 'text' &&
          shown.newType === 'password' &&
          shown.label === 'Hide password' &&
          shown.pressed === 'true' &&
          hidden.type === 'password' &&
          hidden.label === 'Show password',
        detail: { before, shown, hidden },
      };
    });

    await check('security: change-password validation rejects empty fields, short password, missing uppercase/number, and mismatched confirmation', async () => {
      // Empty submit
      await clickSelector('#update-password-btn');
      await sleep(240);
      const empty = await evalValue(`({
        errorBox: document.querySelector('#password-error-box')?.innerText.trim() ?? null,
        current: document.querySelector('#current-password-error')?.innerText.trim() ?? null,
        next: document.querySelector('#new-password-error')?.innerText.trim() ?? null,
        confirm: document.querySelector('#confirm-password-error')?.innerText.trim() ?? null,
        focusId: document.activeElement ? document.activeElement.id : null,
        demoStatus: Boolean(document.querySelector('#password-demo-status')),
      })`);
      // Short new password
      await setInputValue('#current-password', 'OldPass#2026');
      await setInputValue('#new-password', 'short1A');
      await setInputValue('#confirm-password', 'short1A');
      await clickSelector('#update-password-btn');
      await sleep(240);
      const short = await evalValue(`({
        errorBox: document.querySelector('#password-error-box')?.innerText.trim() ?? null,
        next: document.querySelector('#new-password-error')?.innerText.trim() ?? null,
        confirm: document.querySelector('#confirm-password-error')?.innerText.trim() ?? null,
        focusId: document.activeElement ? document.activeElement.id : null,
      })`);
      // Long but no uppercase / number
      await setInputValue('#new-password', 'alllowercase12');
      await setInputValue('#confirm-password', 'alllowercase12');
      await clickSelector('#update-password-btn');
      await sleep(240);
      const weak = await evalValue(`({
        next: document.querySelector('#new-password-error')?.innerText.trim() ?? null,
        focusId: document.activeElement ? document.activeElement.id : null,
      })`);
      // Mismatch with otherwise valid password
      await setInputValue('#new-password', 'StrongPass#2026');
      await setInputValue('#confirm-password', 'DifferentPass#2026');
      await clickSelector('#update-password-btn');
      await sleep(240);
      const mismatch = await evalValue(`({
        errorBox: document.querySelector('#password-error-box')?.innerText.trim() ?? null,
        next: document.querySelector('#new-password-error')?.innerText.trim() ?? null,
        confirm: document.querySelector('#confirm-password-error')?.innerText.trim() ?? null,
        focusId: document.activeElement ? document.activeElement.id : null,
        demoStatus: Boolean(document.querySelector('#password-demo-status')),
      })`);
      const stillNoDemoClaim = !(await hasText('Validation passed, but no password was changed'));
      const reqOk = (await hasText('Requirements: at least 12 characters, including uppercase, lowercase, and a number.')) === true;
      return {
        pass:
          empty.errorBox === 'Check the highlighted password fields and try again.' &&
          empty.current === 'Current password is required.' &&
          empty.next === 'New password is required.' &&
          empty.confirm === 'Re-enter the new password.' &&
          empty.focusId === 'current-password' &&
          empty.demoStatus === false &&
          short.errorBox === 'Check the highlighted password fields and try again.' &&
          (short.next || '').includes('at least 12 characters') &&
          short.focusId === 'new-password' &&
          (weak.next || '').includes('uppercase letter') &&
          weak.focusId === 'new-password' &&
          mismatch.errorBox === 'Check the highlighted password fields and try again.' &&
          (mismatch.confirm || '').includes('Passwords do not match.') &&
          mismatch.demoStatus === false &&
          stillNoDemoClaim &&
          reqOk,
        detail: { empty, short, weak, mismatch, stillNoDemoClaim, reqOk },
      };
    });

    await check('security: valid password form submission resets fields and shows honest demo status/toast (no password changed) with zero network calls', async () => {
      const spyBefore = await readSpy();
      await setInputValue('#current-password', 'OldPass#2026');
      await setInputValue('#new-password', 'StrongPass#2026');
      await setInputValue('#confirm-password', 'StrongPass#2026');
      await clickSelector('#update-password-btn');
      await waitFor(
        async () => await evalValue(`Boolean(document.querySelector('#password-demo-status'))`),
        2500,
        'password demo status',
      );
      const after = await evalValue(`({
        status: document.querySelector('#password-demo-status')?.innerText.trim() ?? null,
        current: document.querySelector('#current-password')?.value ?? null,
        next: document.querySelector('#new-password')?.value ?? null,
        confirm: document.querySelector('#confirm-password')?.value ?? null,
        type: document.querySelector('#new-password')?.type ?? null,
        errorBox: Boolean(document.querySelector('#password-error-box')),
      })`);
      const toastOk = await waitForText(
        'Validation passed, but no password was changed or sent. Password updates are not connected in this demonstration.',
        1600,
      );
      const spyAfter = await readSpy();
      return {
        pass:
          (after.status || '').includes('no password was changed or sent') &&
          (after.status || '').includes('not connected') &&
          after.current === '' &&
          after.next === '' &&
          after.confirm === '' &&
          after.type === 'password' &&
          after.errorBox === false &&
          toastOk &&
          spyAfter.fetch === spyBefore.fetch &&
          spyAfter.xhr === spyBefore.xhr &&
          spyAfter.beacon === spyBefore.beacon,
        detail: { after, toastOk, spyBefore, spyAfter },
      };
    });

    await check('security: 2FA confirm dialog is accessible (aria-modal, initial focus, Tab trap, Escape closes and restores focus) and Cancel makes no change', async () => {
      await clickSelector('#toggle-twofa-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, '2FA dialog');
      const openInfo = await dialogInfo();
      let trapOk = openInfo.focusInside;
      const focusTrail = [];
      for (let i = 0; i < 6; i += 1) {
        await pressTab();
        const current = await evalValue(
          `(() => { const d = document.querySelector('[role="dialog"]'); return { inside: Boolean(d && d.contains(document.activeElement)), label: document.activeElement ? (document.activeElement.getAttribute('aria-label') || document.activeElement.innerText || '').trim().slice(0, 30) : '' }; })()`,
        );
        focusTrail.push(current.label);
        if (!current.inside) trapOk = false;
      }
      await pressTab(true);
      const shiftTabInside = await evalValue(
        `Boolean(document.querySelector('[role="dialog"]')?.contains(document.activeElement))`,
      );
      await pressEscape();
      await sleep(200);
      const closed = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        focusId: document.activeElement ? document.activeElement.id : null,
        badge: document.querySelector('#twofa-badge')?.innerText.trim() ?? null,
        button: document.querySelector('#toggle-twofa-btn')?.innerText.trim() ?? null,
      })`);
      return {
        pass:
          openInfo.title === 'Enable Two-Factor Authentication?' &&
          openInfo.ariaModal === 'true' &&
          openInfo.focusInside &&
          openInfo.activeTag === 'button' &&
          openInfo.activeLabel === 'Cancel' &&
          trapOk &&
          shiftTabInside &&
          closed.dialogGone &&
          closed.focusId === 'toggle-twofa-btn' &&
          closed.badge === 'Disabled (Demo State)' &&
          closed.button === 'Enable 2FA',
        detail: { openInfo, focusTrail, trapOk, shiftTabInside, closed },
      };
    });

    await check('security: 2FA enable/disable confirmations toggle the demo state badge and show honest preview toasts', async () => {
      await clickSelector('#toggle-twofa-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, '2FA dialog');
      await clickDialogButton('Confirm');
      await sleep(260);
      const enabled = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        badge: document.querySelector('#twofa-badge')?.innerText.trim() ?? null,
        button: document.querySelector('#toggle-twofa-btn')?.innerText.trim() ?? null,
      })`);
      const enabledToast = await waitForText(
        '2FA preview enabled for this demonstration only. No authenticator is connected.',
        1600,
      );
      await clickSelector('#toggle-twofa-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, '2FA disable dialog');
      const disableInfo = await dialogInfo();
      await clickDialogButton('Confirm');
      await sleep(260);
      const disabled = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        badge: document.querySelector('#twofa-badge')?.innerText.trim() ?? null,
        button: document.querySelector('#toggle-twofa-btn')?.innerText.trim() ?? null,
      })`);
      const disabledToast = await waitForText(
        '2FA preview disabled for this demonstration only.',
        1600,
      );
      return {
        pass:
          enabled.dialogGone &&
          enabled.badge === 'Enabled (Demo State)' &&
          enabled.button === 'Disable 2FA' &&
          enabledToast &&
          disableInfo.title === 'Disable Two-Factor Authentication?' &&
          (disableInfo.text || '').includes('No authenticator app or backend enrollment is connected') &&
          disabled.dialogGone &&
          disabled.badge === 'Disabled (Demo State)' &&
          disabled.button === 'Enable 2FA' &&
          disabledToast,
        detail: { enabled, enabledToast, disableInfo, disabled, disabledToast },
      };
    });

    await check('security: Sign Out Other Sessions requires confirmation, removes the secondary demo session, toasts honestly, and reports when none remain', async () => {
      await clickSelector('#signout-sessions-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, 'sessions dialog');
      const info = await dialogInfo();
      await clickDialogButton('Cancel');
      await sleep(220);
      const afterCancel = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        rows: document.querySelectorAll('#sessions-list > div').length,
      })`);
      await clickSelector('#signout-sessions-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, 'sessions dialog');
      await clickDialogButton('Confirm');
      await sleep(260);
      const afterConfirm = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        rows: document.querySelectorAll('#sessions-list > div').length,
        secondary: Boolean(document.querySelector('#secondary-session-row')),
        current: document.querySelector('#sessions-list')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
      })`);
      const confirmToast = await waitForText(
        'Other sessions cleared from this preview. No real session was signed out.',
        1600,
      );
      await clickSelector('#signout-sessions-btn');
      await sleep(260);
      const noneDialog = await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`);
      const noneToast = await waitForText('No other demonstration sessions remain to clear.', 1600);
      return {
        pass:
          info.title === 'Sign out all other sessions?' &&
          (info.description || '').includes('No real browser or mobile session is terminated') &&
          afterCancel.dialogGone &&
          afterCancel.rows === 2 &&
          afterConfirm.dialogGone &&
          afterConfirm.rows === 1 &&
          afterConfirm.secondary === false &&
          (afterConfirm.current || '').includes('Chrome 131 on macOS · Current Session') &&
          confirmToast &&
          noneDialog === false &&
          noneToast,
        detail: { info, afterCancel, afterConfirm, confirmToast, noneDialog, noneToast },
      };
    });

    /* --------------------------- PRIVACY & DATA --------------------------- */
    await check('privacy: Privacy Policy (Placeholder) opens an honest placeholder modal, focus stays inside, Escape closes and restores focus', async () => {
      await clickSelector('#privacy-policy-link');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, 'privacy modal');
      const info = await dialogInfo();
      await pressEscape();
      await sleep(220);
      const closed = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        focusId: document.activeElement ? document.activeElement.id : null,
      })`);
      return {
        pass:
          info.title === 'Privacy Policy (Placeholder)' &&
          info.description === 'Placeholder notice' &&
          info.ariaModal === 'true' &&
          info.focusInside === true &&
          (info.text || '').includes('placeholder for a future privacy policy') &&
          (info.text || '').includes('no personal data is collected') &&
          closed.dialogGone &&
          closed.focusId === 'privacy-policy-link',
        detail: { info, closed },
      };
    });

    await check('privacy: clicking the checkbox rows toggles both draft privacy consents, shows Unsaved changes banner, and Discard restores saved values', async () => {
      const before = await evalValue(`({
        optIn: document.querySelector('#privacy-community-opt-in')?.checked ?? null,
        strict: document.querySelector('#privacy-strict-redaction')?.checked ?? null,
        optInRowH: Math.round(document.querySelector('label[for="privacy-community-opt-in"]').getBoundingClientRect().height),
        strictRowH: Math.round(document.querySelector('label[for="privacy-strict-redaction"]').getBoundingClientRect().height),
      })`);
      await clickSelector('label[for="privacy-community-opt-in"]');
      await clickSelector('label[for="privacy-strict-redaction"]');
      await sleep(200);
      const changed = await evalValue(`({
        optIn: document.querySelector('#privacy-community-opt-in')?.checked ?? null,
        strict: document.querySelector('#privacy-strict-redaction')?.checked ?? null,
        banner: Boolean(document.querySelector('#unsaved-banner')),
      })`);
      await clickSelector('#discard-all-btn');
      await sleep(220);
      const restored = await evalValue(`({
        optIn: document.querySelector('#privacy-community-opt-in')?.checked ?? null,
        strict: document.querySelector('#privacy-strict-redaction')?.checked ?? null,
        bannerHidden: !document.querySelector('#unsaved-banner'),
      })`);
      return {
        pass:
          before.optIn === false &&
          before.strict === false &&
          before.optInRowH >= 44 &&
          before.strictRowH >= 44 &&
          changed.optIn === true &&
          changed.strict === true &&
          changed.banner === true &&
          restored.optIn === false &&
          restored.strict === false &&
          restored.bannerHidden === true,
        detail: { before, changed, restored },
      };
    });

    await check('privacy: Download My Data shows demonstration progress state, then honest toast (no file created/downloaded) with zero network calls', async () => {
      const spyBefore = await readSpy();
      const downloadsBefore = downloadEvents.length;
      await clickSelector('#download-data-btn');
      await sleep(120);
      const during = await evalValue(`({
        progress: document.querySelector('#data-export-progress')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
        disabled: document.querySelector('#download-data-btn')?.disabled ?? null,
        ariaBusy: document.querySelector('#download-data-btn')?.getAttribute('aria-busy') ?? null,
      })`);
      const toastOk = await waitForText(
        'Demonstration preview: preparation finished, but no archive file was created or downloaded.',
        3500,
      );
      await sleep(180);
      const after = await evalValue(`({
        progressGone: !document.querySelector('#data-export-progress'),
        disabled: document.querySelector('#download-data-btn')?.disabled ?? null,
        ariaBusy: document.querySelector('#download-data-btn')?.getAttribute('aria-busy') ?? null,
      })`);
      const spyAfter = await readSpy();
      return {
        pass:
          during.progress === 'Preparing personal workspace archive (demonstration export)...' &&
          during.disabled === true &&
          during.ariaBusy === 'true' &&
          toastOk &&
          after.progressGone &&
          after.disabled === false &&
          after.ariaBusy === null &&
          spyAfter.fetch === spyBefore.fetch &&
          spyAfter.xhr === spyBefore.xhr &&
          spyAfter.beacon === spyBefore.beacon &&
          downloadEvents.length === downloadsBefore &&
          downloadEvents.length === 0,
        detail: { during, toastOk, after, spyBefore, spyAfter, downloads: downloadEvents.length },
      };
    });

    await check('privacy/account actions: Delete Account dialog requires typed DELETE, keeps confirm disabled otherwise, Cancel makes no change, and confirming shows honest no-data-removed toast with profile intact', async () => {
      await clickSelector('#privacy-delete-account-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, 'delete dialog');
      const info = await dialogInfo();
      const initial = await evalValue(`({
        confirmDisabled: document.querySelector('#delete-confirm-btn')?.disabled ?? null,
        inputValue: document.querySelector('#delete-confirm-input')?.value ?? null,
        notice: document.querySelector('#delete-demo-notice')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
        inputLabelled: Boolean(document.querySelector('label[for="delete-confirm-input"]') && document.querySelector('#delete-confirm-input')),
        labelText: document.querySelector('label[for="delete-confirm-input"]')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
        dialogRect: (() => { const r = document.querySelector('[role="dialog"]').getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom) }; })(),
      })`);
      await setInputValue('#delete-confirm-input', 'delete');
      await sleep(160);
      const lower = await evalValue(`({ value: document.querySelector('#delete-confirm-input')?.value ?? null, confirmDisabled: document.querySelector('#delete-confirm-btn')?.disabled ?? null })`);
      await setInputValue('#delete-confirm-input', 'DELETE');
      await sleep(160);
      const upper = await evalValue(`({ value: document.querySelector('#delete-confirm-input')?.value ?? null, confirmDisabled: document.querySelector('#delete-confirm-btn')?.disabled ?? null })`);
      await clickDialogButton('Cancel');
      await sleep(220);
      const afterCancel = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        noDeleteToast: !document.body.innerText.includes('no account was deleted'),
        profileName: document.querySelector('#summary-full-name')?.innerText.trim() ?? null,
      })`);

      await clickSelector('#danger-delete-account-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, 'delete dialog reopen');
      const reopened = await evalValue(`({
        inputValue: document.querySelector('#delete-confirm-input')?.value ?? null,
        confirmDisabled: document.querySelector('#delete-confirm-btn')?.disabled ?? null,
      })`);
      await setInputValue('#delete-confirm-input', 'DELETE');
      await sleep(160);
      await clickSelector('#delete-confirm-btn');
      await sleep(260);
      const toastOk = await waitForText(
        'Demonstration preview: no account was deleted and no data was removed.',
        1800,
      );
      const afterConfirm = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        pathname: location.pathname,
        fullName: document.querySelector('#summary-full-name')?.innerText.trim() ?? null,
        displayName: document.querySelector('#summary-display-name')?.innerText.trim() ?? null,
        email: document.querySelector('#summary-email')?.innerText.trim() ?? null,
        avatar: document.querySelector('#profile-avatar')?.innerText.trim() ?? null,
        twoFa: document.querySelector('#twofa-badge')?.innerText.trim() ?? null,
        sessionsRows: document.querySelectorAll('#sessions-list > div').length,
        language: document.querySelector('#pref-language')?.value ?? null,
      })`);
      return {
        pass:
          info.title === 'Delete your ScamSaathi account?' &&
          (info.description || '').includes('This permanently deletes your personal workspace') &&
          (info.description || '').includes('Anonymized community patterns already published cannot be un-aggregated.') &&
          info.ariaModal === 'true' &&
          info.focusInside === true &&
          initial.confirmDisabled === true &&
          initial.inputValue === '' &&
          (initial.notice || '').includes('not connected') &&
          (initial.notice || '').includes('will not delete') &&
          initial.inputLabelled === true &&
          /DELETE/.test(initial.labelText || '') &&
          initial.dialogRect.left >= 0 &&
          initial.dialogRect.right <= 1440 &&
          initial.dialogRect.top >= 0 &&
          initial.dialogRect.bottom <= 900 &&
          lower.confirmDisabled === true &&
          upper.confirmDisabled === false &&
          afterCancel.dialogGone &&
          afterCancel.noDeleteToast &&
          afterCancel.profileName === 'Rohan Mehta' &&
          reopened.inputValue === '' &&
          reopened.confirmDisabled === true &&
          toastOk &&
          afterConfirm.dialogGone &&
          afterConfirm.pathname === '/settings' &&
          afterConfirm.fullName === 'Rohan Mehta' &&
          afterConfirm.displayName === 'Rohan Mehta' &&
          afterConfirm.email === 'rohan.mehta@demo-workspace.scamsaathi' &&
          afterConfirm.avatar === 'RM' &&
          afterConfirm.twoFa === 'Disabled (Demo State)' &&
          afterConfirm.sessionsRows === 1 &&
          afterConfirm.language === 'Hindi',
        detail: { info, initial, lower, upper, afterCancel, reopened, toastOk, afterConfirm },
      };
    });

    /* ----------------------- NOTIFICATION PREFERENCES --------------------- */
    await check('notifications: five checkbox rows toggle via row labels, Save Preferences shows honest local-only toast/status and keeps values', async () => {
      const initial = await evalValue(`(() => {
        const ids = ['notif-high-priority-alerts','notif-investigation-completion','notif-community-report-updates','notif-security-notifications','notif-product-announcements'];
        return {
          states: Object.fromEntries(ids.map((id) => [id, document.querySelector('#' + id)?.checked ?? null])),
          rowHeights: ids.map((id) => Math.round(document.querySelector('label[for="' + id + '"]').getBoundingClientRect().height)),
          status: document.querySelector('#notification-prefs-status')?.innerText.trim() ?? null,
        };
      })()`);
      await clickSelector('label[for="notif-product-announcements"]');
      await clickSelector('label[for="notif-high-priority-alerts"]');
      await sleep(220);
      const changed = await evalValue(`(() => {
        const ids = ['notif-high-priority-alerts','notif-investigation-completion','notif-community-report-updates','notif-security-notifications','notif-product-announcements'];
        return {
          states: Object.fromEntries(ids.map((id) => [id, document.querySelector('#' + id)?.checked ?? null])),
          status: document.querySelector('#notification-prefs-status')?.innerText.trim() ?? null,
        };
      })()`);
      await clickSelector('#save-notif-prefs-btn');
      await sleep(240);
      const saved = await evalValue(`(() => {
        const ids = ['notif-high-priority-alerts','notif-investigation-completion','notif-community-report-updates','notif-security-notifications','notif-product-announcements'];
        return {
          states: Object.fromEntries(ids.map((id) => [id, document.querySelector('#' + id)?.checked ?? null])),
          status: document.querySelector('#notification-prefs-status')?.innerText.trim() ?? null,
        };
      })()`);
      const toastOk = await waitForText(
        'Notification preferences saved for this demonstration only. No email or push notifications are sent.',
        1600,
      );
      return {
        pass:
          initial.states['notif-high-priority-alerts'] === true &&
          initial.states['notif-investigation-completion'] === true &&
          initial.states['notif-community-report-updates'] === true &&
          initial.states['notif-security-notifications'] === true &&
          initial.states['notif-product-announcements'] === false &&
          initial.rowHeights.every((h) => h >= 44) &&
          changed.states['notif-product-announcements'] === true &&
          changed.states['notif-high-priority-alerts'] === false &&
          (changed.status || '').includes('Unsaved changes') &&
          saved.states['notif-product-announcements'] === true &&
          saved.states['notif-high-priority-alerts'] === false &&
          saved.states['notif-investigation-completion'] === true &&
          saved.states['notif-community-report-updates'] === true &&
          saved.states['notif-security-notifications'] === true &&
          (saved.status || '').includes('Saved locally for this demonstration only') &&
          (saved.status || '').includes('No email or push notifications are delivered') &&
          toastOk,
        detail: { initial, changed, saved, toastOk },
      };
    });

    /* -------------------------- CONNECTED SERVICES ------------------------ */
    await check('connected services: Configure and Manage open honest demonstration-preview modals, Escape/Close dismiss and restore focus, statuses stay Not Connected', async () => {
      await clickSelector('#service-sarvam-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, 'sarvam modal');
      const info1 = await dialogInfo();
      await pressEscape();
      await sleep(220);
      const closed1 = await evalValue(`({ dialogGone: !document.querySelector('[role="dialog"]'), focusId: document.activeElement ? document.activeElement.id : null })`);

      await clickSelector('#service-threat-feed-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, 'threat feed modal');
      const info2 = await dialogInfo();
      await clickDialogButton('Close', true);
      await sleep(220);
      const closed2 = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        focusId: document.activeElement ? document.activeElement.id : null,
        servicesText: document.querySelector('#sec-services')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
      })`);
      return {
        pass:
          info1.title === 'Sarvam AI Integration — Demonstration Preview' &&
          info1.description === 'Not Connected (Demo State)' &&
          info1.ariaModal === 'true' &&
          info1.focusInside === true &&
          (info1.text || '').includes('demonstration placeholder') &&
          (info1.text || '').includes('No external account') &&
          closed1.dialogGone &&
          closed1.focusId === 'service-sarvam-btn' &&
          info2.title === 'External Threat Feed Sync — Demonstration Preview' &&
          (info2.text || '').includes('No external advisory feed is queried') &&
          closed2.dialogGone &&
          closed2.focusId === 'service-threat-feed-btn' &&
          (closed2.servicesText.match(/Not Connected \(Demo State\)/g) || []).length === 2,
        detail: { info1, closed1, info2, closed2 },
      };
    });

    /* --------------------------- ACCOUNT ACTIONS -------------------------- */
    let desktopEndSpy = null;
    await check('account actions: Sign Out confirm dialog Cancel keeps session and /settings; confirming ends the real local demo session, clears storage and returns to /login with honest toast', async () => {
      await clickSelector('#signout-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, 'sign-out dialog');
      const info = await dialogInfo();
      await clickDialogButton('Cancel');
      await sleep(220);
      const afterCancel = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        pathname: location.pathname,
        sessionPresent: Boolean(localStorage.getItem('scamsaathi.demo-session.v1')),
      })`);

      desktopEndSpy = await readSpy();
      await clickSelector('#signout-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, 'sign-out dialog');
      await clickDialogButton('Sign Out', true);
      await waitPath('/login', 6000);
      await sleep(200);
      const afterConfirm = await evalValue(`({
        pathname: location.pathname,
        loginEmailField: Boolean(document.querySelector('#email')),
        sessionValue: localStorage.getItem('scamsaathi.demo-session.v1'),
        storageKeys: Object.keys(localStorage),
      })`);
      const toastOk = await waitForText(
        'Signed out of the demonstration session on this browser.',
        1600,
      );
      return {
        pass:
          info.title === 'Sign out of ScamSaathi?' &&
          (info.description || '').includes('local demonstration session on this browser') &&
          info.ariaModal === 'true' &&
          info.focusInside === true &&
          afterCancel.dialogGone &&
          afterCancel.pathname === '/settings' &&
          afterCancel.sessionPresent === true &&
          afterConfirm.pathname === '/login' &&
          afterConfirm.loginEmailField === true &&
          afterConfirm.sessionValue === null &&
          afterConfirm.storageKeys.length === 0 &&
          toastOk,
        detail: { info, afterCancel, afterConfirm, toastOk },
      };
    });

    await check('runtime: zero fetch/XHR/beacon calls, zero new resource entries and zero downloads during desktop interactions; only the demo session key in localStorage (no settings persistence)', async () => {
      const start = baselineSpy;
      const end = desktopEndSpy;
      const delta = end
        ? {
            fetch: end.fetch - start.fetch,
            xhr: end.xhr - start.xhr,
            beacon: end.beacon - start.beacon,
            resources: end.resources - start.resources,
          }
        : null;
      return {
        pass:
          Boolean(end) &&
          delta.fetch === 0 &&
          delta.xhr === 0 &&
          delta.beacon === 0 &&
          delta.resources === 0 &&
          downloadEvents.length === 0 &&
          JSON.stringify(start.localStorageKeys) === JSON.stringify([SESSION_KEY]) &&
          JSON.stringify(end.localStorageKeys) === JSON.stringify([SESSION_KEY]) &&
          start.sessionStorageKeys.length === 0 &&
          end.sessionStorageKeys.length === 0,
        detail: { delta, downloads: downloadEvents.length, start, end },
      };
    });

    /* ---------------------------- OTHER ROUTES ---------------------------- */
    await check('other app routes still work with the shell/sidebar, and clicking Settings in the sidebar returns to /settings with fresh in-memory defaults (reset on reload)', async () => {
      await seedSession();
      const routes = ['/overview', '/investigations/new', '/scam-alerts', '/analytics', '/notifications'];
      const visited = [];
      for (const pathname of routes) {
        await gotoPath(pathname, APP_URL, pathname);
        await sleep(260);
        visited.push(
          await evalValue(`({
            pathname: location.pathname,
            h1: document.querySelector('main h1')?.innerText.trim() ?? null,
            title: document.title,
            hasSidebar: Boolean(document.querySelector('#app-sidebar')),
            settingsActive: Boolean(document.querySelector('#app-sidebar a[aria-label="Settings"][aria-current="page"]')),
            hasTopbar: Boolean(document.querySelector('header.sticky')),
          })`),
        );
      }
      const otherRoutesOk =
        visited.length === routes.length &&
        visited.every(
          (v, index) =>
            v.pathname === routes[index] &&
            Boolean(v.h1) &&
            v.title.includes('ScamSaathi') &&
            v.hasSidebar &&
            v.hasTopbar &&
            v.settingsActive === false,
        );

      await clickSelector('#app-sidebar a[aria-label="Settings"]');
      await waitPath('/settings', 6000);
      await waitFor(
        async () => await evalValue(`Boolean(document.querySelector('#sec-profile') && document.querySelector('#summary-full-name'))`),
        6000,
        'settings after sidebar click',
      );
      await sleep(280);
      const fresh = await evalValue(`({
        pathname: location.pathname,
        h1: document.querySelector('main h1')?.innerText.trim() ?? null,
        fullName: document.querySelector('#summary-full-name')?.innerText.trim() ?? null,
        displayName: document.querySelector('#summary-display-name')?.innerText.trim() ?? null,
        email: document.querySelector('#summary-email')?.innerText.trim() ?? null,
        avatar: document.querySelector('#profile-avatar')?.innerText.trim() ?? null,
        twoFa: document.querySelector('#twofa-badge')?.innerText.trim() ?? null,
        language: document.querySelector('#pref-language')?.value ?? null,
        timeZone: document.querySelector('#pref-time-zone')?.value ?? null,
        strictRedaction: document.querySelector('#privacy-strict-redaction')?.checked ?? null,
        sessionsRows: document.querySelectorAll('#sessions-list > div').length,
        notifProduct: document.querySelector('#notif-product-announcements')?.checked ?? null,
        notifHigh: document.querySelector('#notif-high-priority-alerts')?.checked ?? null,
        banner: Boolean(document.querySelector('#unsaved-banner')),
        settingsActive: Boolean(document.querySelector('#app-sidebar a[aria-label="Settings"][aria-current="page"]')),
      })`);
      return {
        pass:
          otherRoutesOk &&
          fresh.pathname === '/settings' &&
          fresh.h1 === 'Settings' &&
          fresh.fullName === 'Ananya Kulkarni' &&
          fresh.displayName === 'Ananya K.' &&
          fresh.email === 'ananya.kulkarni@demo-workspace.scamsaathi' &&
          fresh.avatar === 'AK' &&
          fresh.twoFa === 'Disabled (Demo State)' &&
          fresh.language === 'English' &&
          fresh.timeZone === 'UTC+05:30 (Asia/Kolkata)' &&
          fresh.strictRedaction === true &&
          fresh.sessionsRows === 2 &&
          fresh.notifProduct === false &&
          fresh.notifHigh === true &&
          fresh.banner === false &&
          fresh.settingsActive === true,
        detail: { visited, otherRoutesOk, fresh },
      };
    });

    /* ====================================================================== */
    /* RESPONSIVE AUDITS: TABLET 768x1024 and MOBILE 390x844                  */
    /* ====================================================================== */

    await setViewport(768, 1024);
    await loadSettings();
    const tabletOverflow = await overflowScan();
    const tabletNav = await navState();
    const tabletTouch = await touchTargetAudit();
    const tabletGeom = await evalValue(`(() => {
      const nav = document.querySelector('nav[data-nav="tablet"]');
      const ul = nav.querySelector('ul');
      const sec = document.querySelector('#sec-profile');
      const nr = nav.getBoundingClientRect();
      const sr = sec.getBoundingClientRect();
      const lastLink = ul.querySelector('li:last-child a');
      const lr = lastLink.getBoundingClientRect();
      const firstLink = ul.querySelector('li:first-child a');
      const fr = firstLink.getBoundingClientRect();
      return {
        navVisible: nr.width > 0 && nr.height > 0,
        overflowX: getComputedStyle(ul).overflowX,
        ulScrollWidth: ul.scrollWidth,
        ulClientWidth: ul.clientWidth,
        navBottom: Math.round(nr.bottom + window.scrollY),
        secTop: Math.round(sr.top + window.scrollY),
        navLeft: Math.round(nr.left),
        navRight: Math.round(nr.right),
        firstLinkHeight: Math.round(fr.height),
        lastLinkHeight: Math.round(lr.height),
        tabLabels: Array.from(ul.querySelectorAll('a')).map((a) => a.innerText.trim()),
      };
    })()`);
    await check('tablet 768x1024: no page overflow, horizontal scrollable section tabs replace the side nav, selects hidden, 44px touch targets', async () => {
      const visibleNavs = tabletNav.navs.filter((n) => n.visible);
      const visibleLinks = tabletNav.links.filter((l) => l.visible);
      const checkboxRows = tabletTouch.checkboxRows;
      return {
        pass:
          tabletOverflow.docScrollWidth <= 768 &&
          tabletOverflow.offenderCount === 0 &&
          visibleNavs.length === 1 &&
          visibleNavs[0].links === 6 &&
          visibleNavs[0].select === false &&
          tabletNav.selectVisible === false &&
          tabletNav.selectInHiddenNav === true &&
          visibleLinks.length === 6 &&
          visibleLinks.every((l) => l.height >= 44) &&
          visibleLinks.every((l) => l.inScrollable === true) &&
          tabletGeom.navVisible === true &&
          tabletGeom.overflowX === 'auto' &&
          tabletGeom.ulScrollWidth >= tabletGeom.ulClientWidth &&
          tabletGeom.navBottom <= tabletGeom.secTop + 1 &&
          tabletGeom.navLeft >= 0 &&
          tabletGeom.navRight <= 768 &&
          tabletGeom.firstLinkHeight >= 44 &&
          tabletGeom.lastLinkHeight >= 44 &&
          JSON.stringify(tabletGeom.tabLabels) ===
            JSON.stringify(['Profile', 'Account Preferences', 'Security', 'Privacy & Data', 'Notifications', 'Connected Services']) &&
          tabletTouch.total > 20 &&
          tabletTouch.smallCount === 0 &&
          checkboxRows.length === 7 &&
          checkboxRows.every((c) => c.effective === true && c.w >= 44 && c.h >= 44),
        detail: {
          overflow: tabletOverflow,
          visibleNavs,
          visibleLinks,
          tabletGeom,
          small: tabletTouch.small,
          totalControls: tabletTouch.total,
          checkboxRows,
        },
      };
    });
    await screenshot('settings-tablet-768-full.png', { full: true });
    await screenshot('settings-tablet-768-viewport.png', { full: false });

    await setViewport(390, 844);
    await loadSettings();
    const mobileOverflow = await overflowScan();
    const mobileNav = await navState();
    const mobileTouch = await touchTargetAudit();
    const mobileGeom = await evalValue(`(() => {
      const sel = document.querySelector('#settings-section-select');
      const label = document.querySelector('label[for="settings-section-select"]');
      const sr = sel.getBoundingClientRect();
      return {
        selectVisible: sr.width > 0 && sr.height > 0,
        selectHeight: Math.round(sr.height),
        selectWidth: Math.round(sr.width),
        left: Math.round(sr.left),
        right: Math.round(sr.right),
        labelText: label ? label.innerText.replace(/\\s+/g, ' ').trim() : null,
        options: Array.from(sel.options).map((o) => o.value),
        optionLabels: Array.from(sel.options).map((o) => o.textContent.trim()),
        selected: sel.value,
      };
    })()`);
    await check('mobile 390x844: no page overflow, "Settings Section" select replaces tabs/side nav, labelled with 6 options, 44px touch targets', async () => {
      const visibleNavs = mobileNav.navs.filter((n) => n.visible);
      const visibleLinks = mobileNav.links.filter((l) => l.visible);
      const checkboxRows = mobileTouch.checkboxRows;
      return {
        pass:
          mobileOverflow.docScrollWidth <= 390 &&
          mobileOverflow.offenderCount === 0 &&
          visibleNavs.length === 1 &&
          visibleNavs[0].select === true &&
          visibleNavs[0].links === 0 &&
          visibleLinks.length === 0 &&
          mobileNav.selectVisible === true &&
          mobileGeom.selectVisible === true &&
          mobileGeom.selectHeight >= 44 &&
          mobileGeom.left >= 0 &&
          mobileGeom.right <= 390 &&
          mobileGeom.labelText === 'Settings Section' &&
          mobileGeom.selected === 'sec-profile' &&
          JSON.stringify(mobileGeom.optionLabels) ===
            JSON.stringify(['Profile', 'Account Preferences', 'Security', 'Privacy & Data', 'Notifications', 'Connected Services']) &&
          mobileTouch.total > 20 &&
          mobileTouch.smallCount === 0 &&
          checkboxRows.length === 7 &&
          checkboxRows.every((c) => c.effective === true && c.w >= 44 && c.h >= 44),
        detail: {
          overflow: mobileOverflow,
          visibleNavs,
          visibleLinks,
          mobileGeom,
          small: mobileTouch.small,
          totalControls: mobileTouch.total,
          checkboxRows,
        },
      };
    });
    await screenshot('settings-mobile-390-full.png', { full: true });
    await screenshot('settings-mobile-390-viewport.png', { full: false });

    await check('mobile: Settings Section select navigates to a section (scroll + hash + active state sync)', async () => {
      await setSelectValue('#settings-section-select', 'sec-notifications');
      await sleep(450);
      const state = await evalValue(`(() => {
        const sec = document.getElementById('sec-notifications');
        const r = sec.getBoundingClientRect();
        const tabletLink = document.querySelector('nav[data-nav="tablet"] a[data-sec="sec-notifications"]');
        return {
          hash: location.hash,
          selectValue: document.querySelector('#settings-section-select')?.value ?? null,
          secTop: Math.round(r.top),
          scrollY: Math.round(window.scrollY),
          tabletAriaCurrent: tabletLink ? tabletLink.getAttribute('aria-current') : null,
          activeLinks: document.querySelectorAll('main nav a[aria-current="true"]').length,
        };
      })()`);
      return {
        pass:
          state.hash === '#sec-notifications' &&
          state.selectValue === 'sec-notifications' &&
          state.secTop >= -10 &&
          state.secTop <= 150 &&
          state.scrollY > 100 &&
          state.tabletAriaCurrent === 'true' &&
          state.activeLinks === 2,
        detail: state,
      };
    });

    await check('mobile: Delete Account modal fits the 390px viewport, keeps focus inside, has 44px controls, and Escape closes it', async () => {
      await clickSelector('#danger-delete-account-btn');
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`), 2000, 'mobile delete dialog');
      const info = await dialogInfo();
      const dialogTouch = await touchTargetAudit();
      const buttonHeights = await evalValue(`Array.from(document.querySelectorAll('[role="dialog"] button')).map((b) => ({ text: (b.innerText || b.getAttribute('aria-label') || '').trim(), h: Math.round(b.getBoundingClientRect().height), w: Math.round(b.getBoundingClientRect().width) }))`);
      const rect = await evalValue(`(() => { const r = document.querySelector('[role="dialog"]').getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width) }; })()`);
      await pressEscape();
      await sleep(220);
      const closed = await evalValue(`({
        dialogGone: !document.querySelector('[role="dialog"]'),
        bodyOverflow: document.body.style.overflow,
        docScrollWidth: document.documentElement.scrollWidth,
      })`);
      return {
        pass:
          info.title === 'Delete your ScamSaathi account?' &&
          info.ariaModal === 'true' &&
          info.focusInside === true &&
          rect.left >= 0 &&
          rect.right <= 390 &&
          rect.top >= 0 &&
          rect.bottom <= 844 &&
          rect.w <= 390 &&
          dialogTouch.smallCount === 0 &&
          buttonHeights.every((b) => b.h >= 44) &&
          closed.dialogGone &&
          closed.bodyOverflow === '' &&
          closed.docScrollWidth <= 390,
        detail: { info, rect, dialogTouch: { total: dialogTouch.total, smallCount: dialogTouch.smallCount, small: dialogTouch.small }, buttonHeights, closed },
      };
    });

    /* ====================================================================== */
    /* PRODUCTION BUILD CHECK                                                 */
    /* ====================================================================== */

    await setViewport(1440, 900);
    await check('production build: unauthenticated /settings redirects to /login remembering /settings', async () => {
      await gotoPath('/login', PROD_URL, '/login');
      await clearStorage();
      await gotoPath('/settings', PROD_URL);
      await waitPath('/login', 6000);
      await sleep(220);
      const state = await evalValue(`({
        pathname: location.pathname,
        from: history.state?.usr?.from ?? null,
        hasEmail: Boolean(document.querySelector('#email')),
        hasPassword: Boolean(document.querySelector('#password')),
      })`);
      return {
        pass: state.pathname === '/login' && state.from === '/settings' && state.hasEmail && state.hasPassword,
        detail: state,
      };
    });

    await check('production build: demo login opens /settings with all sections, clean trust scan and no horizontal overflow', async () => {
      await setInputValue('#email', DEMO_EMAIL);
      await setInputValue('#password', DEMO_PASSWORD);
      await clickSelector('main button[type="submit"]');
      await waitPath('/settings', 8000);
      await waitFor(
        async () => await evalValue(`Boolean(document.querySelector('#sec-profile') && document.querySelector('#sec-account-actions'))`),
        8000,
        'production settings page',
      );
      await sleep(320);
      const snap = await evalValue(`({
        pathname: location.pathname,
        title: document.title,
        h1: document.querySelector('main h1')?.innerText.trim() ?? null,
        chip: document.querySelector('#settings-demo-chip')?.innerText.trim() ?? null,
        fullName: document.querySelector('#summary-full-name')?.innerText.trim() ?? null,
        sectionCount: document.querySelectorAll('main section').length,
        hasSidebar: Boolean(document.querySelector('#app-sidebar')),
        settingsActive: Boolean(document.querySelector('#app-sidebar a[aria-label="Settings"][aria-current="page"]')),
        placeholder: Boolean(document.querySelector('#placeholder-page')),
      })`);
      const scan = await honestyScan();
      const overflow = await overflowScan();
      return {
        pass:
          snap.pathname === '/settings' &&
          snap.title.startsWith('Settings') &&
          snap.h1 === 'Settings' &&
          snap.chip === 'Demonstration Workspace' &&
          snap.fullName === 'Ananya Kulkarni' &&
          snap.sectionCount === 7 &&
          snap.hasSidebar &&
          snap.settingsActive &&
          scan.forbiddenHits.length === 0 &&
          scan.aiHits.length === 0 &&
          scan.realtimeHits.length === 0 &&
          scan.external.length === 0 &&
          scan.falseClaimHits.length === 0 &&
          overflow.docScrollWidth <= 1440 &&
          overflow.offenderCount === 0,
        detail: { snap, scan, overflow },
      };
    });
    await screenshot('settings-production-preview.png', { full: true });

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
          warnings: results.consoleWarnings.slice(0, 6),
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
  console.log(`\nReport written: ${path.join('docs', 'verification', 'phase-15', 'report.json')}`);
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
