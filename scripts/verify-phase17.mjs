/**
 * Phase 17 — Admin Moderation verification harness.
 *
 * Drives the real app in headless Chrome via CDP against the Vite dev server (5173) and the
 * production preview (4173). Every check is recorded in docs/verification/phase-17/report.json,
 * which is written even if a step fails. All waits are bounded so the script always terminates.
 *
 * Run: node scripts/verify-phase17.mjs
 */

import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = process.env.PHASE17_APP_URL ?? 'http://localhost:5173';
const PROD_URL = process.env.PHASE17_PROD_URL ?? 'http://localhost:4173';
const PORT = Number(process.env.PHASE17_CDP_PORT ?? 9370);
const SESSION_KEY = 'scamsaathi.demo-session.v1';

const ROOT = process.cwd();
const profileDir = path.resolve(ROOT, 'node_modules/.tmp/chrome-phase17');
const outDir = path.resolve(ROOT, 'docs/verification/phase-17');
const shotsDir = path.join(outDir, 'screenshots');
const viteBin = path.resolve(ROOT, 'node_modules/vite/bin/vite.js');

const MODERATION_PATH = '/admin/moderation';
const DEFAULT_REPORT_ID = 'CR-2026-0842';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const results = {
  phase: '17',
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
    note: 'Pre-existing environment/build warnings observed during Phase 17 verification; unrelated to Phase 17 changes and not counted as verification failures.',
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
  await sleep(260);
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
  await sleep(260);
}

async function toastText() {
  return await evalValue(`(() => {
    const portal = Array.from(document.body.children).find((el) => el.id !== 'root' && el.tagName === 'DIV');
    return Array.from(portal?.querySelectorAll('[role="status"], [role="alert"]') ?? [])
      .map((el) => (el.innerText || '').replace(/\\s+/g, ' ').trim())
      .join(' | ');
  })()`);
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
    el.dispatchEvent(new Event(${JSON.stringify(eventType)} ?? 'input', { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`Field not found: ${selector}`);
  await sleep(160);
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

async function waitForModeration(selectedId = DEFAULT_REPORT_ID, timeout = 8000) {
  await waitFor(
    async () =>
      await evalValue(`(() => {
        const panelId = document.querySelector('#panel-report-id')?.innerText.trim() ?? null;
        return Boolean(document.querySelector('#admin-moderation-title')) && panelId === ${JSON.stringify(selectedId)};
      })()`),
    timeout,
    `moderation panel ${selectedId}`,
  );
  await sleep(160);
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
    localStorageKeys: Object.keys(localStorage).sort(),
    sessionStorageKeys: Object.keys(sessionStorage).sort(),
    localStorageSnapshot: JSON.stringify(localStorage),
    sessionStorageSnapshot: JSON.stringify(sessionStorage)
  })`);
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

const mainText = () => evalValue("document.querySelector('main')?.innerText ?? ''");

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
      activeId: active?.id || null,
      activeLabel: active ? (active.getAttribute('aria-label') || active.innerText || active.id || '').trim().slice(0, 60) : '',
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
      text: (h.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 80),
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
    const tabIndexInvalid = [];
    for (const el of controls) {
      const tag = el.tagName.toLowerCase();
      let name = (el.getAttribute('aria-label') || '').trim();
      if (!name && el.labels && el.labels.length) name = (el.labels[0].innerText || '').replace(/\\s+/g, ' ').trim();
      if (!name && (tag === 'button' || tag === 'a')) name = (el.innerText || el.getAttribute('title') || '').trim();
      if (!name) unnamed.push(tag + '#' + (el.id || '') + ':' + String(el.className).slice(0, 30));
      if (['input', 'select', 'textarea'].includes(tag) && (!el.labels || el.labels.length === 0) && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby')) {
        unlabeled.push(tag + '#' + (el.id || ''));
      }
      const ti = el.getAttribute('tabindex');
      if (ti !== null && Number(ti) > 0) tabIndexInvalid.push(tag + '#' + (el.id || '') + '=' + ti);
    }
    const sections = Array.from(main.querySelectorAll('section')).map((s) => {
      const labelledBy = s.getAttribute('aria-labelledby');
      const ariaLabel = (s.getAttribute('aria-label') || '').trim();
      const label = labelledBy ? (document.getElementById(labelledBy)?.innerText || labelledBy) : ariaLabel || null;
      return { id: s.id, label };
    });
    const unlabeledSections = sections.filter((s) => !s.label).map((s) => s.id || 'section');
    const tables = Array.from(main.querySelectorAll('table')).map((table) => ({
      caption: table.querySelector('caption')?.innerText?.trim() ?? null,
      headers: Array.from(table.querySelectorAll('thead th')).map((th) => ({ text: th.innerText.trim(), scope: th.getAttribute('scope') })),
    }));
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
      tabIndexInvalid,
      controls: controls.length,
      sections,
      unlabeledSections,
      tables,
      focusRule,
      ariaLiveRegions: Array.from(main.querySelectorAll('[aria-live], [role="status"], [role="alert"]')).map((el) => ({ id: el.id || null, role: el.getAttribute('role'), live: el.getAttribute('aria-live') })),
    };
  })()`);
}

async function honestyScan() {
  return await evalValue(`(() => {
    const raw = [
      document.querySelector('main')?.innerText ?? '',
      document.querySelector('[role="dialog"]')?.innerText ?? '',
    ].join('\\n');
    const forbidden = [/\\bSafe\\b/i, /\\bNo Risk\\b/i, /\\bVerified Safe\\b/i, /\\bLow Risk\\b/i];
    const forbiddenHits = forbidden.filter((r) => r.test(raw)).map((r) => ({ pattern: String(r), match: (raw.match(r) || [])[0] }));
    const aiPatterns = [/\\bAI\\b/, /\\bLLM\\b/, /\\bGPT\\b/, /machine learning/i, /artificial intelligence/i, /\\bchatbot\\b/i];
    const aiHits = aiPatterns.filter((r) => r.test(raw)).map((r) => ({ pattern: String(r), match: (raw.match(r) || [])[0] }));
    const realtimePatterns = [/Last updated/i, /Last synced/i, /\\breal[- ]time\\b/i, /\\blive data\\b/i, /\\b\\d{2}:\\d{2}\\b/, /\\bUTC\\b/];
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
      'Ananya Kulkarni',
      'EXIF',
      'careers-onboarding-desk',
      'Automated PII redaction pass',
      '$35',
      'Internal Moderator View',
      'Opened for moderation review',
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

async function rawPiiScan() {
  return await evalValue(`(() => {
    const main = document.querySelector('main');
    const text = main.innerText;
    const reviewHtml = document.querySelector('#review-panel')?.outerHTML ?? '';
    const emailHits = [...new Set(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/gi) ?? [])];
    const longDigitHits = [...new Set(text.match(/\\b\\d{10,}\\b/g) ?? [])];
    const rawPhoneHits = [...new Set(text.match(/\\+?\\d{2,4}[\\s-]\\d{6,10}/g) ?? [])];
    const rawDomains = [
      'task-onboarding-pay.xyz',
      'parcel-fee-redelivery.com',
      'kyc-update-alert.info',
      'pay-verify-billing.net',
      'prime-yield-vault.xyz',
      'rewards-official-example.com',
    ];
    const rawDomainHits = rawDomains.filter((d) => text.toLowerCase().includes(d) || reviewHtml.toLowerCase().includes(d));
    const queryTokenHits = [...new Set(text.match(/(?:token|session|utm_[a-z]+|auth)=/gi) ?? [])];
    const queryMarkHits = /(?:https?:\\/\\/[^\\s]*[?#]|[a-z0-9-]+\\[\\.\\][a-z]{2,}[^\\s]*[?#])/i.test(text);
    const defangedHosts = [...new Set(text.match(/[a-z0-9-]+\\[\\.\\][a-z]{2,}/gi) ?? [])];
    return {
      emailHits,
      longDigitHits,
      rawPhoneHits,
      rawDomainHits,
      queryTokenHits,
      queryMarkHits,
      defangedHosts,
      panelRedactedText: (document.querySelector('#panel-redacted-text')?.innerText ?? '').trim(),
      panelIndicators: (document.querySelector('#panel-masked-indicators')?.innerText ?? '').trim(),
      privacyNotice: (document.querySelector('#moderation-privacy-notice')?.innerText ?? '').trim(),
      reviewHtmlRawDomainHits: rawDomains.filter((d) => reviewHtml.toLowerCase().includes(d)),
      reviewHtmlEmailHits: [...new Set(reviewHtml.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/gi) ?? [])],
    };
  })()`);
}

async function redactionHelperCheck() {
  return await evalValue(`(async () => {
    const m = await import('/src/lib/redaction.ts');
    const data = await import('/src/data/demoCommunityReports.ts');
    const formatted = await import('/src/data/demoCommunityReportDetail.ts');
    const fixtureOutputs = data.communityReports.map((report) => ({
      id: report.id,
      description: m.redactPii(report.description),
      evidence: m.redactPii(report.evidence),
      indicators: report.indicators.map((value) => m.redactIndicator(value)),
      idempotentIndicators: report.indicators.map((value) => m.redactIndicator(m.redactIndicator(value))),
      rawIndicators: report.indicators,
    }));
    return {
      urlQuery: m.redactIndicator('https://evil-pay.example/track?token=abc123&utm_source=x#frag'),
      defangedUrlQuery: m.redactIndicator('https://parcel-fee-redelivery[.]com/track?session=secret'),
      defangedDomainQuery: m.redactIndicator('task-onboarding-pay[.]xyz/pay?token=abc'),
      bareDomainQuery: m.redactPii('pay.example.com/pay?token=abc'),
      email: m.redactPii('contact raw.person@example.com'),
      phone: m.redactPii('call +91 98765 43210 now'),
      idempotentDomain: m.redactIndicator(m.redactIndicator('sub.evil-pay.xyz')),
      maskedPhoneStable: m.redactIndicator('+91-98***-**82'),
      fixtures: fixtureOutputs,
      invalidEmail: formatted.formatRequestedReportId('raw.person@example.com'),
      invalidPhone: formatted.formatRequestedReportId('%2B919876543210'),
      invalidUnknown: formatted.formatRequestedReportId('CR-2026-9999'),
    };
  })()`);
}

async function moderationSnapshot() {
  return await evalValue(`(() => {
    const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
    const text = (sel) => norm(document.querySelector(sel)?.innerText);
    const val = (sel) => document.querySelector(sel)?.value ?? null;
    const stat = (id) => {
      const el = document.querySelector('#moderation-stat-' + id);
      return {
        value: norm(el?.querySelector('[data-moderation-stat-value]')?.innerText),
        text: norm(el?.innerText),
        tag: norm(el?.querySelector('div > span:last-child')?.innerText),
      };
    };
    const rows = Array.from(document.querySelectorAll('#moderation-table-wrap tbody tr')).map((tr) => {
      const cells = Array.from(tr.children).map((td) => norm(td.innerText));
      return {
        id: cells[0], category: cells[1], date: cells[2], evidence: cells[3], status: cells[4], action: cells[5],
        selected: tr.querySelector('button')?.getAttribute('aria-pressed') === 'true',
        rowId: tr.getAttribute('data-moderation-row'),
      };
    });
    const cards = Array.from(document.querySelectorAll('#moderation-cards article')).map((card) => ({
      id: card.getAttribute('data-moderation-card'),
      text: norm(card.innerText),
      selected: card.querySelector('button')?.getAttribute('aria-pressed') === 'true',
    }));
    const sidebarLink = document.querySelector('#app-sidebar a[aria-label="Admin Moderation"]');
    const crumbContainer = document.querySelector('main header nav[aria-label="Breadcrumb"]');
    const breadcrumbs = Array.from(crumbContainer?.querySelectorAll('li') ?? []).map((li) => ({
      text: norm(li.innerText).replace(/^\\/\\s*/, ''),
      href: li.querySelector('a')?.getAttribute('href') ?? null,
      current: li.querySelector('[aria-current="page"]') !== null,
    }));
    const review = document.querySelector('#review-panel');
    const lanes = Array.from(review?.querySelectorAll('[data-evidence-lane]') ?? []).map((div) => ({
      key: div.getAttribute('data-evidence-lane'),
      label: norm(div.querySelector('dt')?.innerText),
      body: norm(div.querySelector('dd')?.innerText),
    }));
    const metadata = Array.from(review?.querySelectorAll('[data-review-metadata] > div') ?? []).map((div) => ({
      label: norm(div.querySelector('dt')?.innerText),
      value: norm(div.querySelector('dd')?.innerText),
    }));
    const audit = Array.from(review?.querySelectorAll('#panel-audit-list li') ?? []).map((li) => ({
      title: norm(li.querySelector('span + div > span:first-child')?.innerText),
      detail: norm(li.querySelector('span + div > span:last-child')?.innerText),
      text: norm(li.innerText),
    }));
    const decisions = Array.from(review?.querySelectorAll('button[data-decision]') ?? []).map((b) => ({
      id: b.id,
      decision: b.getAttribute('data-decision'),
      text: norm(b.innerText),
    }));
    const empty = document.querySelector('#moderation-empty-state');
    const invalid = document.querySelector('#moderation-invalid-report-notice');
    const clearBtn = document.querySelector('#moderation-clear-btn');
    return {
      pathname: location.pathname,
      search: location.search,
      title: document.title,
      h1: text('main h1'),
      chips: [text('#moderation-demo-chip')],
      description: norm(document.querySelector('main header p')?.innerText),
      snapshot: text('#moderation-snapshot'),
      publicFeedHref: document.querySelector('#public-community-feed-link')?.getAttribute('href') ?? null,
      publicFeedText: text('#public-community-feed-link'),
      notice: text('#moderation-demo-notice'),
      stats: {
        pending: stat('pending'),
        underReview: stat('under-review'),
        corroborated: stat('corroborated'),
        rejected: stat('rejected'),
      },
      filters: {
        q: val('#mod-search'),
        placeholder: document.querySelector('#mod-search')?.getAttribute('placeholder') ?? null,
        category: val('#filter-category'),
        evidence: val('#filter-evidence'),
        status: val('#filter-status'),
        categoryOptions: Array.from(document.querySelectorAll('#filter-category option')).map((o) => ({ value: o.value, label: norm(o.textContent) })),
        evidenceOptions: Array.from(document.querySelectorAll('#filter-evidence option')).map((o) => norm(o.textContent)),
        statusOptions: Array.from(document.querySelectorAll('#filter-status option')).map((o) => norm(o.textContent)),
        count: text('#moderation-count-label'),
        clearVisible: Boolean(clearBtn && clearBtn.getClientRects().length > 0),
        notice: norm(document.querySelector('[aria-label="Filter moderation queue"]')?.innerText),
      },
      breadcrumbs,
      rows,
      cards,
      queueHeading: text('#moderation-queue-heading'),
      queueCount: text('#moderation-queue-count'),
      emptyState: empty ? norm(empty.innerText) : null,
      emptyResetVisible: Boolean(document.querySelector('#moderation-empty-reset-btn')?.getClientRects().length),
      invalidNotice: invalid ? norm(invalid.innerText) : null,
      review: {
        id: text('#panel-report-id'),
        heading: text('#review-panel-heading'),
        status: text('#panel-status-badge'),
        statusAria: document.querySelector('#panel-status-badge')?.getAttribute('aria-label') ?? null,
        demoStatus: document.querySelector('#panel-demo-status')?.innerText ? norm(document.querySelector('#panel-demo-status').innerText) : null,
        viewLabel: text('#review-view-label'),
        evidenceSummary: text('#panel-evidence-summary'),
        metadata,
        lanes,
        inspectedChecked: Boolean(document.querySelector('#evidence-inspected-chk')?.checked),
        blockedMessage: document.querySelector('#decision-blocked-msg')?.innerText ? norm(document.querySelector('#decision-blocked-msg').innerText) : null,
        piiHeading: text('#pii-preview-heading'),
        redactedText: text('#panel-redacted-text'),
        maskedIndicators: text('#panel-masked-indicators'),
        privacyNotice: text('#moderation-privacy-notice'),
        audit,
        auditNotice: text('#moderation-audit-notice'),
        decisions,
        demoAction: document.querySelector('#panel-demo-action')?.innerText ? norm(document.querySelector('#panel-demo-action').innerText) : null,
        notesValue: val('#mod-notes'),
        notesLabel: norm(document.querySelector('label[for="mod-notes"]')?.innerText),
        noteStatus: text('#moderation-note-status'),
        noteError: document.querySelector('#mod-notes-error')?.innerText ? norm(document.querySelector('#mod-notes-error').innerText) : null,
        openDetailHref: document.querySelector('#open-report-detail-link')?.getAttribute('href') ?? null,
        openDetailText: text('#open-report-detail-link'),
        panelRect: (() => { const r = review?.getBoundingClientRect(); return r ? { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width) } : null; })(),
      },
      sidebar: {
        present: Boolean(sidebarLink),
        current: sidebarLink?.getAttribute('aria-current') ?? null,
        active: Boolean(sidebarLink?.className.includes('bg-primary-container')),
        href: sidebarLink?.getAttribute('href') ?? null,
      },
      hasPlaceholder: Boolean(document.querySelector('#placeholder-page')),
      dialogOpen: Boolean(document.querySelector('[role="dialog"]')),
      activeId: document.activeElement?.id ?? null,
      activeTag: document.activeElement?.tagName?.toLowerCase() ?? null,
    };
  })()`);
}

async function viewportLayout() {
  return await evalValue(`(() => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const visible = r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
      return { visible, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const rect = (sel) => box(document.querySelector(sel));
    const cols = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return 0;
      return getComputedStyle(el).gridTemplateColumns.split(' ').filter((p) => p && p !== 'none').length;
    };
    const tableWrap = document.querySelector('#moderation-table-wrap');
    const filterCardEl = document.querySelector('[aria-label="Filter moderation queue"] > div');
    const filterCard = box(filterCardEl);
    const filterSearch = rect('#mod-search');
    const filterCategory = rect('#filter-category');
    const filterEvidence = rect('#filter-evidence');
    const filterStatus = rect('#filter-status');
    const blocks = {};
    for (const key of ['evidence', 'pii', 'decision', 'notes', 'audit']) {
      blocks[key] = rect('[data-review-block="' + key + '"]');
    }
    const sidebar = document.querySelector('#app-sidebar');
    const sidebarCs = sidebar ? getComputedStyle(sidebar) : null;
    const sidebarRect = sidebar ? sidebar.getBoundingClientRect() : null;
    const queueHeading = document.querySelector('#moderation-queue-heading');
    const queueHeadingWrap = queueHeading?.parentElement ?? null;
    const queueHeadingWrapCs = queueHeadingWrap ? getComputedStyle(queueHeadingWrap) : null;
    const queueHeadingSrOnly = Boolean(
      queueHeadingWrapCs &&
        queueHeadingWrapCs.position === 'absolute' &&
        queueHeadingWrapCs.width === '1px' &&
        queueHeadingWrapCs.height === '1px' &&
        queueHeadingWrapCs.overflow === 'hidden',
    );
    const piiSuffixEl = document.querySelector('#pii-preview-heading .hidden');
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      summaryColumns: cols('[aria-label="Moderation queue summary"] > div'),
      tableVisible: Boolean(tableWrap && tableWrap.getClientRects().length && tableWrap.getBoundingClientRect().height > 0),
      cardsVisible: Boolean(document.querySelector('#moderation-cards')?.getBoundingClientRect().height > 0),
      cardCount: document.querySelectorAll('#moderation-cards article').length,
      tableRowCount: document.querySelectorAll('#moderation-table-wrap tbody tr').length,
      tableWrap: tableWrap
        ? { clientWidth: tableWrap.clientWidth, scrollWidth: tableWrap.scrollWidth, overflowX: getComputedStyle(tableWrap).overflowX, box: box(tableWrap) }
        : null,
      filterCard,
      filters: {
        search: filterSearch,
        category: filterCategory,
        evidence: filterEvidence,
        status: filterStatus,
        searchAboveCategory: Boolean(filterSearch && filterCategory && filterCategory.top >= filterSearch.bottom - 1),
        searchAndCategorySameRow: Boolean(filterSearch && filterCategory && Math.abs(filterSearch.top - filterCategory.top) <= 4 && filterCategory.left >= filterSearch.right - 2),
        categoryOwnRow: Boolean(filterCategory && filterEvidence && filterEvidence.top >= filterCategory.bottom - 1),
        selectRowAligned: Boolean(filterCategory && filterEvidence && filterStatus && Math.abs(filterCategory.top - filterEvidence.top) <= 2 && Math.abs(filterEvidence.top - filterStatus.top) <= 2 && filterEvidence.left >= filterCategory.right - 2 && filterStatus.left >= filterEvidence.right - 2),
        evidenceStatusSameRow: Boolean(filterEvidence && filterStatus && Math.abs(filterEvidence.top - filterStatus.top) <= 2 && filterStatus.left >= filterEvidence.right - 2),
        selectRowAlignedThree: Boolean(filterCategory && filterEvidence && filterStatus && Math.abs(filterCategory.top - filterEvidence.top) <= 2 && Math.abs(filterEvidence.top - filterStatus.top) <= 2 && filterCategory.left < filterEvidence.left && filterEvidence.left < filterStatus.left),
        searchFullWidth: Boolean(filterSearch && filterCard && filterSearch.left <= filterCard.left + 17 && filterSearch.right >= filterCard.right - 17),
      },
      review: {
        blocks,
        piiSuffixVisible: Boolean(piiSuffixEl && piiSuffixEl.getClientRects().length > 0 && piiSuffixEl.getBoundingClientRect().width > 0),
      },
      reviewPanel: rect('#review-panel'),
      queueHeading: queueHeading
        ? { text: queueHeading.innerText.trim(), visible: !queueHeadingSrOnly, srOnly: queueHeadingSrOnly }
        : null,
      sidebarInView: Boolean(sidebar && sidebarRect && sidebarRect.left >= 0 && sidebarRect.width > 0 && sidebarCs && sidebarCs.visibility !== 'hidden' && !sidebar.hasAttribute('inert')),
      hasHorizontalScroll: document.documentElement.scrollWidth > window.innerWidth,
      docScrollWidth: document.documentElement.scrollWidth,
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

let harnessReady = false;
let MOD_DEV = null;
let MOD_PROD = null;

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

const FIXTURE_ROWS = [
  { id: 'CR-2026-0842', category: 'Job Scams', date: 'Dec 24, 2026', evidence: 'Complete', status: 'Pending' },
  { id: 'CR-2026-0835', category: 'Delivery Scams', date: 'Dec 23, 2026', evidence: 'Partial', status: 'Corroborated' },
  { id: 'CR-2026-0829', category: 'Impersonation', date: 'Dec 22, 2026', evidence: 'Partial', status: 'Under Review' },
  { id: 'CR-2026-0821', category: 'Financial Fraud', date: 'Dec 21, 2026', evidence: 'Partial', status: 'Pending' },
  { id: 'CR-2026-0814', category: 'Phishing', date: 'Dec 20, 2026', evidence: 'Partial', status: 'Corroborated' },
  { id: 'CR-2026-0802', category: 'Investment Scams', date: 'Dec 17, 2026', evidence: 'Partial', status: 'Under Review' },
  { id: 'CR-2026-0791', category: 'Other', date: 'Dec 12, 2026', evidence: 'Insufficient', status: 'Rejected' },
  { id: 'CR-2026-0780', category: 'Impersonation', date: 'Dec 08, 2026', evidence: 'Partial', status: 'Pending' },
];

const FIXTURE_0842 = {
  description:
    'Synthetic submission: a WhatsApp message offered daily payouts for simple product-review work after a refundable onboarding deposit was paid via a UPI handle.',
  evidence:
    'Synthetic evidence summary: a redacted excerpt mentions an upfront onboarding deposit; personal contact details and identifiers are masked in this fixture.',
  moderationNotes: 'Awaiting synthetic moderator review in this demonstration dataset.',
};

const EXPECTED_DEMO_CHIP = 'Demonstration Data';
const EXPECTED_PAGE_DESCRIPTION =
  'Inspect synthetic submitted evidence, review masked PII redaction, and preview demonstration moderation decisions for community reports.';

if (harnessReady) {
  try {
    await setViewport(1440, 900);

    /* ---------------------------- ROUTE GUARD ----------------------------- */
    await check('routing: unauthenticated /admin/moderation redirects to /login remembering the requested URL', async () => {
      await gotoPath('/login', APP_URL, '/login');
      await clearStorage();
      await gotoPath(MODERATION_PATH);
      await waitPath('/login');
      await sleep(220);
      const state = await evalValue(
        `({ pathname: location.pathname, from: history.state?.usr?.from ?? null, hasLoginHeading: Boolean(document.querySelector('h1')), hasEmail: Boolean(document.querySelector('#email')), hasPassword: Boolean(document.querySelector('#password')) })`,
      );
      return {
        pass:
          state.pathname === '/login' &&
          state.from === MODERATION_PATH &&
          state.hasLoginHeading &&
          state.hasEmail &&
          state.hasPassword,
        detail: state,
      };
    });

    await seedSession();
    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    MOD_DEV = await moderationSnapshot();
    await screenshot('desktop-1440-default.png', { full: true });
    await screenshot('desktop-1440-default-viewport.png', { full: false });

    /* ------------------------------- ROUTING ------------------------------ */
    await check('routing: /admin/moderation loads the Admin Moderation screen (no placeholder), title, chips and active sidebar item', async () => {
      const snap = MOD_DEV;
      return {
        pass:
          snap.pathname === MODERATION_PATH &&
          snap.search === '' &&
          snap.title.startsWith('Admin Moderation') &&
          snap.h1 === 'Admin Moderation' &&
          snap.chips.includes(EXPECTED_DEMO_CHIP) &&
          snap.description === EXPECTED_PAGE_DESCRIPTION &&
          snap.snapshot === 'Synthetic snapshot · 8 fixture records' &&
          snap.notice.includes('Demonstration only.') &&
          snap.notice.includes('No real moderation action is submitted, saved, or persisted') &&
          snap.sidebar.present &&
          snap.sidebar.href === MODERATION_PATH &&
          snap.sidebar.current === 'page' &&
          snap.sidebar.active &&
          !snap.hasPlaceholder &&
          !snap.dialogOpen,
        detail: {
          pathname: snap.pathname,
          title: snap.title,
          h1: snap.h1,
          chips: snap.chips,
          snapshot: snap.snapshot,
          sidebar: snap.sidebar,
          hasPlaceholder: snap.hasPlaceholder,
        },
      };
    });

    await check('routing: breadcrumb hierarchy and header actions link to existing Community Reports routes', async () => {
      const snap = MOD_DEV;
      const crumbs = snap.breadcrumbs ?? [];
      return {
        pass:
          crumbs.length === 3 &&
          crumbs[0].text === 'Overview' &&
          crumbs[0].href === '/overview' &&
          crumbs[0].current === false &&
          crumbs[1].text === 'Community Reports' &&
          crumbs[1].href === '/community-reports' &&
          crumbs[1].current === false &&
          crumbs[2].text === 'Admin Moderation' &&
          crumbs[2].href === null &&
          crumbs[2].current === true &&
          snap.publicFeedHref === '/community-reports' &&
          snap.publicFeedText === 'Public Community Feed' &&
          snap.review.openDetailHref === '/community-reports/CR-2026-0842' &&
          snap.review.openDetailText === 'Open Community Report Detail',
        detail: { crumbs, publicFeed: [snap.publicFeedText, snap.publicFeedHref], detailLink: [snap.review.openDetailText, snap.review.openDetailHref] },
      };
    });

    await check('routing: Public Community Feed link navigates to the existing Community Reports list and Back returns to moderation', async () => {
      await clickSelector('#public-community-feed-link');
      await waitPath('/community-reports');
      const onList = await evalValue(
        `({ pathname: location.pathname, h1: document.querySelector('main h1')?.innerText.trim() ?? null, hasList: Boolean(document.querySelector('#cr-records')), hasModeration: Boolean(document.querySelector('#admin-moderation-title')) })`,
      );
      await evalValue('history.back()');
      await waitFor(async () => (await evalValue('location.pathname')) === MODERATION_PATH, 6000, 'back to moderation');
      await waitForModeration(DEFAULT_REPORT_ID);
      return {
        pass:
          onList.pathname === '/community-reports' &&
          onList.h1 === 'Community Reports' &&
          onList.hasList &&
          !onList.hasModeration,
        detail: { onList },
      };
    });

    await check('routing: Open Community Report Detail navigates to the matching fixture detail page and Back restores moderation selection', async () => {
      await gotoPath(`${MODERATION_PATH}?report=CR-2026-0835`, APP_URL, MODERATION_PATH);
      await waitForModeration('CR-2026-0835');
      await clickSelector('#open-report-detail-link');
      await waitPath('/community-reports/CR-2026-0835');
      await waitFor(
        async () => await evalValue(`document.querySelector('#summary-report-id')?.innerText.trim() === 'CR-2026-0835'`),
        6000,
        'detail CR-2026-0835',
      );
      const detail = await evalValue(
        `({ pathname: location.pathname, h1: document.querySelector('main h1')?.innerText.trim() ?? null, summaryId: document.querySelector('#summary-report-id')?.innerText.trim() ?? null, hasMissing: Boolean(document.querySelector('#report-missing-state')) })`,
      );
      await evalValue('history.back()');
      await waitFor(async () => (await evalValue('location.pathname')) === MODERATION_PATH, 6000, 'back to moderation');
      await waitForModeration('CR-2026-0835');
      const restored = await moderationSnapshot();
      return {
        pass:
          detail.pathname === '/community-reports/CR-2026-0835' &&
          detail.h1 === 'Community Report Detail' &&
          detail.summaryId === 'CR-2026-0835' &&
          !detail.hasMissing &&
          restored.search === '?report=CR-2026-0835' &&
          restored.review.id === 'CR-2026-0835' &&
          restored.review.status === 'Corroborated' &&
          restored.sidebar.current === 'page',
        detail: { detail, restored: { search: restored.search, panelId: restored.review.id, status: restored.review.status } },
      };
    });

    await check('routing: existing Community Reports list route remains functional with both Community Reports and Admin Moderation sidebar items present', async () => {
      await gotoPath('/community-reports', APP_URL, '/community-reports');
      const state = await evalValue(`(() => {
        const cr = document.querySelector('#app-sidebar a[aria-label="Community Reports"]');
        const admin = document.querySelector('#app-sidebar a[aria-label="Admin Moderation"]');
        return {
          h1: document.querySelector('main h1')?.innerText.trim() ?? null,
          hasRecords: Boolean(document.querySelector('#cr-records')),
          crCurrent: cr?.getAttribute('aria-current') ?? null,
          adminCurrent: admin?.getAttribute('aria-current') ?? null,
          adminHref: admin?.getAttribute('href') ?? null,
          adminHeight: admin ? Math.round(admin.getBoundingClientRect().height) : null,
        };
      })()`);
      await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
      await waitForModeration(DEFAULT_REPORT_ID);
      return {
        pass:
          state.h1 === 'Community Reports' &&
          state.hasRecords &&
          state.crCurrent === 'page' &&
          state.adminCurrent === null &&
          state.adminHref === '/admin/moderation',
        detail: state,
      };
    });

    await check('routing: unknown ?report= ID falls back gracefully to the default synthetic report with a redacted notice', async () => {
      await gotoPath(`${MODERATION_PATH}?report=CR-2026-9999`, APP_URL, MODERATION_PATH);
      await waitForModeration(DEFAULT_REPORT_ID);
      const snap = await moderationSnapshot();
      return {
        pass:
          snap.review.id === DEFAULT_REPORT_ID &&
          snap.invalidNotice ===
            'Requested report ID was not found in the synthetic dataset: CR-2026-9999. Showing the default synthetic report instead.' &&
          snap.search === '?report=CR-2026-9999' &&
          snap.rows.every((row) => row.selected === (row.id === DEFAULT_REPORT_ID)),
        detail: { invalidNotice: snap.invalidNotice, panelId: snap.review.id, search: snap.search },
      };
    });

    await check('routing: empty or unknown filter values are ignored and direct deep links restore filters, report selection and panel', async () => {
      await gotoPath(
        `${MODERATION_PATH}?category=Delivery%20Scams&evidence=Partial&status=Corroborated&report=CR-2026-0835&q=parcel`,
        APP_URL,
        MODERATION_PATH,
      );
      await waitForModeration('CR-2026-0835');
      const deep = await moderationSnapshot();
      await gotoPath(
        `${MODERATION_PATH}?category=NotARealCategory&evidence=bogus&status=bogus&report=`,
        APP_URL,
        MODERATION_PATH,
      );
      await waitForModeration(DEFAULT_REPORT_ID);
      const fallback = await moderationSnapshot();
      return {
        pass:
          deep.filters.category === 'Delivery Scams' &&
          deep.filters.evidence === 'Partial' &&
          deep.filters.status === 'Corroborated' &&
          deep.filters.q === 'parcel' &&
          deep.rows.length === 1 &&
          deep.rows[0].id === 'CR-2026-0835' &&
          deep.review.id === 'CR-2026-0835' &&
          deep.filters.clearVisible &&
          fallback.filters.category === 'all' &&
          fallback.filters.evidence === 'all' &&
          fallback.filters.status === 'all' &&
          fallback.filters.q === '' &&
          fallback.rows.length === 8 &&
          fallback.review.id === DEFAULT_REPORT_ID &&
          fallback.invalidNotice === null,
        detail: {
          deep: { filters: deep.filters, rows: deep.rows.map((r) => r.id), panel: deep.review.id },
          fallback: { filters: fallback.filters, rowCount: fallback.rows.length, panel: fallback.review.id, invalidNotice: fallback.invalidNotice },
        },
      };
    });

    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    MOD_DEV = await moderationSnapshot();

    /* --------------------------- DATA / TRUST ----------------------------- */
    await check('data: summary cards show fixture-derived counts 3 / 2 / 2 / 1 with honest captions and demo tags', async () => {
      const s = MOD_DEV.stats;
      return {
        pass:
          s.pending.value === '3' &&
          s.underReview.value === '2' &&
          s.corroborated.value === '2' &&
          s.rejected.value === '1' &&
          s.pending.text.includes('Pending Reports') &&
          s.pending.text.includes('Queue') &&
          s.pending.text.includes('Fixture status: Unverified') &&
          s.underReview.text.includes('Under Review') &&
          s.underReview.text.includes('Active') &&
          s.underReview.text.includes('Fixture status: Under Review') &&
          s.corroborated.text.includes('Corroborated') &&
          s.corroborated.text.includes('Demo') &&
          s.corroborated.text.includes('Separate from verified intelligence') &&
          s.rejected.text.includes('Rejected') &&
          s.rejected.text.includes('Closed') &&
          s.rejected.text.includes('Fixture status: Rejected'),
        detail: s,
      };
    });

    await check('data: queue table renders all 8 synthetic fixtures with matching ID, category, date, evidence and mapped moderation status', async () => {
      const rows = MOD_DEV.rows;
      const expected = FIXTURE_ROWS.map((row) => ({
        ...row,
        action: row.id === DEFAULT_REPORT_ID ? 'Reviewing' : 'Review',
        selected: row.id === DEFAULT_REPORT_ID,
        rowId: row.id,
      }));
      const normalized = rows.map((row) => ({
        id: row.id, category: row.category, date: row.date, evidence: row.evidence, status: row.status, action: row.action, selected: row.selected, rowId: row.rowId,
      }));
      return {
        pass:
          rows.length === 8 &&
          JSON.stringify(normalized) === JSON.stringify(expected) &&
          MOD_DEV.filters.count === 'Showing 8 of 8 synthetic reports' &&
          MOD_DEV.queueHeading === 'Moderation Queue' &&
          MOD_DEV.queueCount === '8 reports',
        detail: { rows: normalized, count: MOD_DEV.filters.count, queueHeading: MOD_DEV.queueHeading, queueCount: MOD_DEV.queueCount },
      };
    });

    await check('data: evidence statuses are demo-derived from fixture fields and labelled as non-assessment', async () => {
      const derived = await evalValue(`(async () => {
        const data = await import('/src/data/demoCommunityReports.ts');
        const mod = await import('/src/data/demoAdminModeration.ts');
        return data.communityReports.map((report) => ({ id: report.id, evidence: mod.deriveEvidenceStatus(report), status: mod.mapFixtureStatusToQueueStatus(report.status) }));
      })()`);
      const expected = FIXTURE_ROWS.map((row) => ({ id: row.id, evidence: row.evidence, status: row.status }));
      return {
        pass:
          JSON.stringify(derived) === JSON.stringify(expected) &&
          MOD_DEV.filters.notice.includes(
            'Evidence status is demo-derived from synthetic fixture fields; it is not a real evidence assessment.',
          ) &&
          MOD_DEV.filters.notice.includes(
            'Internal moderation queue — approving a community report does not automatically promote it to verified Threat Intelligence.',
          ),
        detail: { derived, expected },
      };
    });

    await check('data: review panel defaults to CR-2026-0842 with matching fixture evidence, metadata, masked preview and lanes', async () => {
      const r = MOD_DEV.review;
      const expectedMetadata = [
        { label: 'Category', value: 'Job Scams' },
        { label: 'Submission Type', value: 'WhatsApp' },
        { label: 'Submitted (fixture)', value: 'Dec 24, 2026' },
        { label: 'Region', value: 'Maharashtra' },
        { label: 'Language', value: 'English' },
        { label: 'Similar reports (fixture)', value: '14' },
      ];
      return {
        pass:
          r.id === DEFAULT_REPORT_ID &&
          r.heading === 'Report Review Panel' &&
          r.status === 'Pending' &&
          r.statusAria === 'Fixture moderation status: Pending' &&
          r.viewLabel === 'Demonstration Review View · Evidence Inspection Required' &&
          r.evidenceSummary === FIXTURE_0842.evidence &&
          JSON.stringify(r.metadata) === JSON.stringify(expectedMetadata) &&
          r.piiHeading === 'PII Redaction Preview (Public Display)' &&
          r.redactedText === `“${FIXTURE_0842.description}”` &&
          r.maskedIndicators === 'Masked indicators: +91-98***-**82 · task-onboarding-pay[.]xyz' &&
          r.privacyNotice.includes('Masking is best-effort and is not a guarantee of complete anonymisation.') &&
          r.audit.length === 2 &&
          r.audit[0].title === 'Fixture moderation note (synthetic dataset)' &&
          r.audit[0].detail === FIXTURE_0842.moderationNotes &&
          r.audit[1].title === 'PII redaction preview generated in browser' &&
          r.auditNotice.includes('No real audit log exists.') &&
          r.decisions.length === 3 &&
          r.decisions.map((d) => d.text).join(' | ') ===
            'Approve (Publish Anonymized Report) | Request Further Review | Reject' &&
          r.notesLabel === 'Internal Moderation Notes' &&
          r.noteStatus === 'Local demo only — not saved, submitted, or visible to anyone.' &&
          !r.inspectedChecked &&
          r.demoStatus === null &&
          r.demoAction === null,
        detail: r,
      };
    });

    await check('trust: moderation status and verification status remain separate with honest demonstration wording', async () => {
      const text = await mainText();
      const required = [
        'Demonstration Data',
        'Internal Review Queue',
        'Demonstration only.',
        'No real moderation action is submitted, saved, or persisted',
        'no moderator identity, audit log, or external intelligence check exists',
        'approving a community report does not automatically promote it to verified Threat Intelligence',
        'Separate from verified intelligence',
        'Synthetic Fixture',
        'No action here is submitted, saved, or published.',
        'No real audit log exists.',
      ];
      const missing = required.filter((phrase) => !text.includes(phrase));
      return {
        pass: missing.length === 0 && MOD_DEV.review.statusAria === 'Fixture moderation status: Pending',
        detail: { missing, statusAria: MOD_DEV.review.statusAria },
      };
    });

    await check('trust: four evidence lanes stay separate and external intelligence is explicitly not checked', async () => {
      const lanes = MOD_DEV.review.lanes;
      const expectedLabels = [
        'Observed Facts',
        'Analytical Observations',
        'External Verified Intelligence',
        'Unverified Community Claims',
      ];
      return {
        pass:
          lanes.length === 4 &&
          JSON.stringify(lanes.map((lane) => lane.key)) ===
            JSON.stringify(['observed-facts', 'analytical-observations', 'external-intelligence', 'community-claims']) &&
          JSON.stringify(lanes.map((lane) => lane.label)) === JSON.stringify(expectedLabels) &&
          new Set(lanes.map((lane) => lane.body)).size === 4 &&
          lanes[1].body.includes('Synthetic demonstration observation only. No automated or human analysis was performed on this record.') &&
          lanes[2].body.includes('Not checked.') &&
          lanes[2].body.includes('no advisory, registry, or feed was queried') &&
          lanes[3].body.includes('Unverified community claim:') &&
          lanes[3].body.includes('Not confirmed and not proof of fraud.'),
        detail: lanes,
      };
    });

    await check('trust: risk vocabulary is limited to approved labels and no fabricated analyst/verification claims appear', async () => {
      const scan = await honestyScan();
      const text = await mainText();
      const labels = ['High Risk', 'Suspicious', 'Inconclusive', 'Low Evidence of Risk'];
      return {
        pass:
          scan.forbiddenHits.length === 0 &&
          scan.fabricatedHits.length === 0 &&
          scan.aiHits.length === 0 &&
          scan.realtimeHits.length === 0 &&
          scan.externalNames.length === 0 &&
          !/Ananya Kulkarni|Last synced|EXIF|careers-onboarding-desk|\$35|UTC/i.test(text) &&
          labels.every((label) => !text.includes(label)),
        detail: scan,
      };
    });

    await check('data: category filter exposes every fixture category (including Investment Scams and Other) with no unreachable records', async () => {
      const values = MOD_DEV.filters.categoryOptions.map((option) => option.value);
      const expectedValues = [
        'all', 'Financial Fraud', 'Job Scams', 'Delivery Scams', 'Phishing', 'Impersonation', 'Investment Scams', 'Other',
      ];
      return {
        pass:
          JSON.stringify(values) === JSON.stringify(expectedValues) &&
          MOD_DEV.filters.categoryOptions[0].label === 'Category: All' &&
          JSON.stringify(MOD_DEV.filters.evidenceOptions) ===
            JSON.stringify(['Evidence: All', 'Complete', 'Partial', 'Insufficient']) &&
          JSON.stringify(MOD_DEV.filters.statusOptions) ===
            JSON.stringify(['Status: All', 'Pending', 'Under Review', 'Corroborated', 'Rejected']),
        detail: {
          categoryOptions: MOD_DEV.filters.categoryOptions,
          evidenceOptions: MOD_DEV.filters.evidenceOptions,
          statusOptions: MOD_DEV.filters.statusOptions,
        },
      };
    });

    /* ------------------------------ PRIVACY ------------------------------- */
    const initialPii = await rawPiiScan();
    await check('privacy: rendered page masks phones/emails/domains and strips query tokens before display', async () => {
      const helper = await redactionHelperCheck();
      return {
        pass:
          initialPii.emailHits.length === 0 &&
          initialPii.longDigitHits.length === 0 &&
          initialPii.rawPhoneHits.length === 0 &&
          initialPii.rawDomainHits.length === 0 &&
          initialPii.queryTokenHits.length === 0 &&
          !initialPii.queryMarkHits &&
          initialPii.defangedHosts.includes('task-onboarding-pay[.]xyz') &&
          initialPii.panelIndicators.includes('+91-98***-**82') &&
          initialPii.panelIndicators.includes('task-onboarding-pay[.]xyz') &&
          helper.fixtures.find((f) => f.id === 'CR-2026-0835').indicators.join(' ') ===
            'https://parcel-fee-redelivery[.]com/track' &&
          helper.fixtures.find((f) => f.id === 'CR-2026-0829').indicators.join(' ') ===
            'https://kyc-update-alert[.]info/verify' &&
          helper.fixtures.find((f) => f.id === 'CR-2026-0802').indicators.join(' ') ===
            'prime-yield-vault[.]xyz' &&
          helper.email === 'contact r***@example[.]com' &&
          helper.phone === 'call +91-98***-**10 now' &&
          helper.maskedPhoneStable === '+91-98***-**82' &&
          helper.idempotentDomain === 'sub[.]evil-pay[.]xyz',
        detail: { initialPii, helper: { ...helper, fixtures: helper.fixtures.length } },
      };
    });

    await check('privacy: redaction helper is idempotent and strips query/fragments across all synthetic fixture indicators', async () => {
      const helper = await redactionHelperCheck();
      const fixtureOk = helper.fixtures.every((fixture) => {
        const joined = [fixture.description, fixture.evidence, ...fixture.indicators].join(' ');
        const rawJoined = [fixture.description, fixture.evidence, ...fixture.rawIndicators].join(' ');
        const queryHits = /(?:token|session|utm_|auth)=|\?|#/.test(fixture.description + ' ' + fixture.evidence + ' ' + fixture.indicators.join(' '));
        const emailHits = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(joined.replace(/\[\.\]/g, '.'));
        const rawDomainHits = ['task-onboarding-pay.xyz', 'parcel-fee-redelivery.com', 'kyc-update-alert.info', 'pay-verify-billing.net', 'prime-yield-vault.xyz', 'rewards-official-example.com']
          .some((domain) => joined.toLowerCase().includes(domain));
        const idempotent = JSON.stringify(fixture.indicators) === JSON.stringify(fixture.idempotentIndicators);
        return !queryHits && !emailHits && !rawDomainHits && idempotent && !rawJoined.includes('@');
      });
      return {
        pass:
          helper.urlQuery === 'https://evil-pay[.]example/track' &&
          helper.defangedUrlQuery === 'https://parcel-fee-redelivery[.]com/track' &&
          helper.defangedDomainQuery === 'task-onboarding-pay[.]xyz/pay' &&
          helper.bareDomainQuery === 'pay[.]example[.]com/pay' &&
          !/token=|session=|utm_|\?|#/.test(
            [helper.urlQuery, helper.defangedUrlQuery, helper.defangedDomainQuery, helper.bareDomainQuery].join(' '),
          ) &&
          fixtureOk,
        detail: {
          urlQuery: helper.urlQuery,
          defangedUrlQuery: helper.defangedUrlQuery,
          defangedDomainQuery: helper.defangedDomainQuery,
          bareDomainQuery: helper.bareDomainQuery,
          fixtureOk,
          fixtures: helper.fixtures.map((f) => ({ id: f.id, indicators: f.indicators })),
        },
      };
    });

    await check('privacy: review panel DOM contains only redacted copies (no hidden raw values or CSS-only masking)', async () => {
      const pii = await rawPiiScan();
      const reviewHtml = await evalValue(`document.querySelector('#review-panel')?.outerHTML ?? ''`);
      const rawPresent = /parcel-fee-redelivery\.com|kyc-update-alert\.info|task-onboarding-pay\.xyz|pay-verify-billing\.net|prime-yield-vault\.xyz|rewards-official-example\.com/i.test(reviewHtml);
      return {
        pass:
          pii.reviewHtmlRawDomainHits.length === 0 &&
          pii.reviewHtmlEmailHits.length === 0 &&
          !rawPresent &&
          pii.privacyNotice.includes('Preview generated in-browser from synthetic fixture fields.') &&
          pii.privacyNotice.includes('best-effort') &&
          pii.privacyNotice.includes('not a guarantee of complete anonymisation') &&
          pii.panelRedactedText === `“${FIXTURE_0842.description}”`,
        detail: { privacyNotice: pii.privacyNotice, redactedText: pii.panelRedactedText, rawPresent },
      };
    });

    await check('privacy: PII in invalid report IDs is redacted in the visible notice and never rendered raw', async () => {
      await gotoPath(`${MODERATION_PATH}?report=raw.person%40example.com`, APP_URL, MODERATION_PATH);
      await waitForModeration(DEFAULT_REPORT_ID);
      const emailSnap = await moderationSnapshot();
      const emailPii = await rawPiiScan();
      await gotoPath(`${MODERATION_PATH}?report=%2B919876543210`, APP_URL, MODERATION_PATH);
      await waitForModeration(DEFAULT_REPORT_ID);
      const phoneSnap = await moderationSnapshot();
      const phonePii = await rawPiiScan();
      return {
        pass:
          emailSnap.review.id === DEFAULT_REPORT_ID &&
          emailSnap.invalidNotice.includes('r***@example[.]com') &&
          !emailSnap.invalidNotice.includes('raw.person@example.com') &&
          emailPii.emailHits.length === 0 &&
          phoneSnap.review.id === DEFAULT_REPORT_ID &&
          phoneSnap.invalidNotice.includes('+91-98***-**10') &&
          !phoneSnap.invalidNotice.includes('919876543210') &&
          phonePii.longDigitHits.length === 0 &&
          phonePii.rawPhoneHits.length === 0,
        detail: {
          emailNotice: emailSnap.invalidNotice,
          phoneNotice: phoneSnap.invalidNotice,
          emailHits: emailPii.emailHits,
          longDigitHits: phonePii.longDigitHits,
        },
      };
    });

    /* -------------------------- DATA — ALL FIXTURES ------------------------ */
    await check('data: each of the 8 synthetic fixtures renders its own metadata, status badge, evidence summary, redacted description and masked indicators', async () => {
      const fixtures = await evalValue(`(async () => {
        const data = await import('/src/data/demoCommunityReports.ts');
        const mod = await import('/src/data/demoAdminModeration.ts');
        const red = await import('/src/lib/redaction.ts');
        return data.communityReports.map((report) => ({
          id: report.id,
          category: report.category,
          submissionType: report.submissionType,
          dateLabel: report.dateLabel,
          region: report.region,
          language: report.language,
          similarCount: String(report.similarCount),
          queueStatus: mod.mapFixtureStatusToQueueStatus(report.status),
          evidenceSummary: red.redactPii(report.evidence),
          description: red.redactPii(report.description),
          maskedIndicators: report.indicators.map((i) => red.redactIndicator(i)).join(' \\u00b7 '),
          evidenceStatus: mod.deriveEvidenceStatus(report),
        }));
      })()`);
      const mismatches = [];
      for (const fixture of fixtures) {
        await gotoPath(`${MODERATION_PATH}?report=${fixture.id}`, APP_URL, MODERATION_PATH);
        await waitForModeration(fixture.id);
        const snap = await moderationSnapshot();
        const meta = Object.fromEntries(snap.review.metadata.map((m) => [m.label, m.value]));
        const row = snap.rows.find((r) => r.id === fixture.id);
        const ok =
          snap.review.id === fixture.id &&
          snap.review.status === fixture.queueStatus &&
          snap.review.statusAria === `Fixture moderation status: ${fixture.queueStatus}` &&
          snap.review.evidenceSummary === fixture.evidenceSummary &&
          snap.review.redactedText === `\u201c${fixture.description}\u201d` &&
          snap.review.maskedIndicators === `Masked indicators: ${fixture.maskedIndicators}` &&
          meta.Category === fixture.category &&
          meta['Submission Type'] === fixture.submissionType &&
          meta['Submitted (fixture)'] === fixture.dateLabel &&
          meta.Region === fixture.region &&
          meta.Language === fixture.language &&
          meta['Similar reports (fixture)'] === fixture.similarCount &&
          row &&
          row.evidence === fixture.evidenceStatus &&
          row.status === fixture.queueStatus &&
          row.selected === true;
        if (!ok) {
          mismatches.push({
            fixture: fixture.id,
            panel: {
              id: snap.review.id,
              status: snap.review.status,
              evidenceSummary: snap.review.evidenceSummary,
              redactedText: snap.review.redactedText,
              maskedIndicators: snap.review.maskedIndicators,
              meta,
            },
            row,
          });
        }
      }
      return {
        pass: fixtures.length === 8 && mismatches.length === 0,
        detail: { checked: fixtures.length, mismatches },
      };
    });

    /* ----------------------------- INTERACTIONS --------------------------- */
    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    const baselineSpy = await readSpy();
    const baselineDownloads = downloadEvents.length;

    await check('interactions: Demonstration Data chip opens the moderation info dialog with honest synthetic-only content, and Escape closes it restoring focus', async () => {
      await clickSelector('#moderation-demo-chip');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'info dialog');
      const info = await dialogInfo();
      const content = await evalValue(`(() => {
        const d = document.querySelector('[role="dialog"]');
        return {
          headings: Array.from(d?.querySelectorAll('h3') ?? []).map((h) => h.innerText.trim()),
          h2: Array.from(d?.querySelectorAll('h2') ?? []).map((h) => h.innerText.trim()),
          text: (d?.innerText ?? '').replace(/\\s+/g, ' ').trim(),
          labelledByResolves: Boolean(d?.getAttribute('aria-labelledby') && document.getElementById(d.getAttribute('aria-labelledby'))),
          describedByResolves: Boolean(d?.getAttribute('aria-describedby') && document.getElementById(d.getAttribute('aria-describedby'))),
          bodyLocked: document.body.style.overflow === 'hidden',
          triggerPopup: document.querySelector('#moderation-demo-chip')?.getAttribute('aria-haspopup'),
        };
      })()`);
      await screenshot('desktop-1440-dialog.png', { full: false });
      const required = [
        'No real community submission, moderator, or moderation activity exists.',
        'Moderation status is not verification',
        'never promote a community report to verified Threat Intelligence',
        'derived deterministically from synthetic fixture fields',
        'External intelligence is not queried or connected',
        'Nothing is submitted, saved, published, persisted, or logged.',
        'There are no moderator identities, timestamps, escalation records, or automated PII passes.',
        'not a guarantee of complete anonymisation',
        'No real admin authentication or role-based access control exists.',
      ];
      const missing = required.filter((phrase) => !info.text.includes(phrase));
      await pressEscape();
      await waitFor(async () => !(await dialogInfo()), 3000, 'info dialog closed');
      await sleep(180);
      const restored = await evalValue(`({ id: document.activeElement?.id ?? null, bodyOverflow: document.body.style.overflow })`);
      return {
        pass:
          info.title === 'About this demonstration moderation queue' &&
          info.description ===
            'How synthetic records, moderation statuses, evidence lanes, and demo-only actions work on this screen.' &&
          info.ariaModal === 'true' &&
          info.focusInside &&
          info.activeLabel === 'Close dialog' &&
          info.buttons.some((b) => b.label === 'Close dialog') &&
          info.buttons.some((b) => b.text === 'Close') &&
          content.h2.join('|') === 'About this demonstration moderation queue' &&
          content.headings.length === 7 &&
          content.headings.join(' | ') ===
            'Synthetic records only | Moderation status is not verification | Evidence status is demo-derived | Evidence lanes stay separate | No real moderation actions or audit log | Best-effort PII redaction | Frontend-only session' &&
          content.labelledByResolves &&
          content.describedByResolves &&
          content.bodyLocked &&
          content.triggerPopup === 'dialog' &&
          missing.length === 0 &&
          restored.id === 'moderation-demo-chip' &&
          restored.bodyOverflow !== 'hidden',
        detail: { info, content, missing, restored },
      };
    });

    await check('interactions: search filters the queue and URL, replaces history state, updates count/panel and exposes Clear filters', async () => {
      const beforeLen = await evalValue('history.length');
      await setInputValue('#mod-search', 'parcel');
      await waitFor(
        async () => (await evalValue(`document.querySelector('#panel-report-id')?.innerText.trim()`)) === 'CR-2026-0835',
        4000,
        'search result panel',
      );
      const snap = await moderationSnapshot();
      const afterLen = await evalValue('history.length');
      await screenshot('desktop-1440-search.png', { full: true });
      return {
        pass:
          snap.search === '?q=parcel' &&
          snap.rows.length === 1 &&
          snap.rows[0].id === 'CR-2026-0835' &&
          snap.cards.length === 1 &&
          snap.cards[0].id === 'CR-2026-0835' &&
          snap.filters.q === 'parcel' &&
          snap.filters.clearVisible &&
          snap.filters.count === 'Showing 1 of 8 synthetic reports' &&
          snap.review.id === 'CR-2026-0835' &&
          snap.review.status === 'Corroborated' &&
          afterLen === beforeLen,
        detail: {
          search: snap.search,
          rows: snap.rows,
          cards: snap.cards.map((c) => c.id),
          count: snap.filters.count,
          clearVisible: snap.filters.clearVisible,
          beforeLen,
          afterLen,
        },
      };
    });

    await clickSelector('#moderation-clear-btn');
    await waitFor(
      async () =>
        (await evalValue(
          `document.querySelectorAll('#moderation-table-wrap tbody tr').length === 8 && document.querySelector('#mod-search')?.value === ''`,
        )),
      4000,
      'clear filters',
    );

    await check('interactions: Category, Evidence and Status filters combine, show a labelled empty state with Reset, and restore the full queue', async () => {
      await setSelectValue('#filter-category', 'Impersonation');
      await waitFor(
        async () =>
          (await evalValue(`document.querySelectorAll('#moderation-table-wrap tbody tr').length`)) === 2,
        4000,
        'category filter',
      );
      const categorySnap = await moderationSnapshot();
      await setSelectValue('#filter-evidence', 'Partial');
      await sleep(220);
      const evidenceSnap = await moderationSnapshot();
      await setSelectValue('#filter-status', 'Pending');
      await waitFor(
        async () =>
          (await evalValue(`document.querySelectorAll('#moderation-table-wrap tbody tr').length`)) === 1,
        4000,
        'combined filters',
      );
      const combinedSnap = await moderationSnapshot();
      await screenshot('desktop-1440-filtered.png', { full: true });
      await setSelectValue('#filter-status', 'Rejected');
      await waitFor(
        async () => await evalValue(`Boolean(document.querySelector('#moderation-empty-state'))`),
        4000,
        'empty state',
      );
      const emptySnap = await moderationSnapshot();
      await clickSelector('#moderation-empty-reset-btn');
      await waitFor(
        async () =>
          (await evalValue(
            `document.querySelectorAll('#moderation-table-wrap tbody tr').length === 8 && !document.querySelector('#moderation-empty-state')`,
          )),
        4000,
        'empty-state reset',
      );
      const resetSnap = await moderationSnapshot();
      const expectedEmptyBody =
        'No demonstration records match the current search and filters. Reset the filters to view the full synthetic queue.';
      return {
        pass:
          categorySnap.search === '?category=Impersonation' &&
          categorySnap.rows.map((r) => r.id).join(',') === 'CR-2026-0829,CR-2026-0780' &&
          categorySnap.review.id === 'CR-2026-0829' &&
          categorySnap.filters.count === 'Showing 2 of 8 synthetic reports' &&
          categorySnap.filters.clearVisible &&
          evidenceSnap.rows.length === 2 &&
          evidenceSnap.search === '?category=Impersonation&evidence=Partial' &&
          combinedSnap.rows.length === 1 &&
          combinedSnap.rows[0].id === 'CR-2026-0780' &&
          combinedSnap.rows[0].evidence === 'Partial' &&
          combinedSnap.rows[0].status === 'Pending' &&
          combinedSnap.search === '?category=Impersonation&evidence=Partial&status=Pending' &&
          combinedSnap.review.id === 'CR-2026-0780' &&
          combinedSnap.review.status === 'Pending' &&
          combinedSnap.filters.count === 'Showing 1 of 8 synthetic reports' &&
          emptySnap.rows.length === 0 &&
          emptySnap.cards.length === 0 &&
          emptySnap.emptyState !== null &&
          emptySnap.emptyState.includes('No synthetic reports match these filters') &&
          emptySnap.emptyState.includes(expectedEmptyBody) &&
          emptySnap.emptyResetVisible &&
          emptySnap.filters.count === 'Showing 0 of 8 synthetic reports' &&
          emptySnap.filters.clearVisible &&
          emptySnap.review.id === DEFAULT_REPORT_ID &&
          resetSnap.rows.length === 8 &&
          resetSnap.emptyState === null &&
          resetSnap.filters.q === '' &&
          resetSnap.filters.category === 'all' &&
          resetSnap.filters.evidence === 'all' &&
          resetSnap.filters.status === 'all' &&
          resetSnap.filters.clearVisible === false &&
          resetSnap.filters.count === 'Showing 8 of 8 synthetic reports' &&
          resetSnap.review.id === DEFAULT_REPORT_ID &&
          (resetSnap.search === '' || resetSnap.search === '?'),
        detail: {
          category: { search: categorySnap.search, rows: categorySnap.rows.map((r) => r.id), panel: categorySnap.review.id },
          evidence: { search: evidenceSnap.search, rows: evidenceSnap.rows.length },
          combined: { search: combinedSnap.search, rows: combinedSnap.rows },
          empty: { emptyState: emptySnap.emptyState, count: emptySnap.filters.count, panel: emptySnap.review.id },
          reset: { filter: resetSnap.filters, rows: resetSnap.rows.length, search: resetSnap.search },
        },
      };
    });

    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);

    await check('interactions: selecting a queue row updates URL/panel, moves focus to the review heading, and Space activates a focused row button', async () => {
      const baseLen = await evalValue('history.length');
      await clickSelector('#moderation-table-wrap [data-review-report="CR-2026-0835"]');
      await waitForModeration('CR-2026-0835');
      await sleep(220);
      const afterClick = await moderationSnapshot();
      await screenshot('desktop-1440-detail.png', { full: true });
      await evalValue(`document.querySelector('#moderation-table-wrap [data-review-report="CR-2026-0814"]')?.focus()`);
      const focused = await evalValue(`document.activeElement?.getAttribute('data-review-report') ?? null`);
      await pressSpace();
      await waitForModeration('CR-2026-0814');
      await sleep(220);
      const afterSpace = await moderationSnapshot();
      const lenAfter = await evalValue('history.length');
      return {
        pass:
          focused === 'CR-2026-0814' &&
          afterClick.search === '?report=CR-2026-0835' &&
          afterClick.review.id === 'CR-2026-0835' &&
          afterClick.review.status === 'Corroborated' &&
          afterClick.review.maskedIndicators === 'Masked indicators: https://parcel-fee-redelivery[.]com/track' &&
          afterClick.review.openDetailHref === '/community-reports/CR-2026-0835' &&
          afterClick.review.statusAria === 'Fixture moderation status: Corroborated' &&
          afterClick.rows.every((r) => r.selected === (r.id === 'CR-2026-0835')) &&
          afterClick.activeId === 'review-panel-heading' &&
          afterSpace.search === '?report=CR-2026-0814' &&
          afterSpace.review.id === 'CR-2026-0814' &&
          afterSpace.review.status === 'Corroborated' &&
          afterSpace.rows.every((r) => r.selected === (r.id === 'CR-2026-0814')) &&
          afterSpace.activeId === 'review-panel-heading' &&
          lenAfter === baseLen + 2,
        detail: {
          focused,
          click: {
            search: afterClick.search,
            panel: afterClick.review.id,
            activeId: afterClick.activeId,
            indicators: afterClick.review.maskedIndicators,
          },
          space: {
            search: afterSpace.search,
            panel: afterSpace.review.id,
            activeId: afterSpace.activeId,
          },
          baseLen,
          lenAfter,
        },
      };
    });

    await check('interactions: browser Back and Forward restore previous report selections and the default selection', async () => {
      await evalValue('history.back()');
      await waitFor(async () => (await evalValue('location.search')) === '?report=CR-2026-0835', 5000, 'back to 0835');
      await waitForModeration('CR-2026-0835');
      const back1 = await moderationSnapshot();
      await evalValue('history.back()');
      await waitFor(async () => (await evalValue('location.search')) === '', 5000, 'back to default');
      await waitForModeration(DEFAULT_REPORT_ID);
      const back2 = await moderationSnapshot();
      await evalValue('history.forward()');
      await waitFor(async () => (await evalValue('location.search')) === '?report=CR-2026-0835', 5000, 'forward to 0835');
      await waitForModeration('CR-2026-0835');
      const fwd1 = await moderationSnapshot();
      await evalValue('history.forward()');
      await waitFor(async () => (await evalValue('location.search')) === '?report=CR-2026-0814', 5000, 'forward to 0814');
      await waitForModeration('CR-2026-0814');
      const fwd2 = await moderationSnapshot();
      return {
        pass:
          back1.review.id === 'CR-2026-0835' &&
          back2.review.id === DEFAULT_REPORT_ID &&
          back2.search === '' &&
          back2.rows.every((r) => r.selected === (r.id === DEFAULT_REPORT_ID)) &&
          fwd1.review.id === 'CR-2026-0835' &&
          fwd2.review.id === 'CR-2026-0814' &&
          fwd2.rows.every((r) => r.selected === (r.id === 'CR-2026-0814')),
        detail: {
          back1: back1.review.id,
          back2: back2.review.id,
          fwd1: fwd1.review.id,
          fwd2: fwd2.review.id,
        },
      };
    });

    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    const actionBaselineSpy = await readSpy();
    const actionBaselineStorage = await evalValue(
      `({ local: JSON.stringify(localStorage), session: JSON.stringify(sessionStorage) })`,
    );

    await check('interactions: moderation decisions require the evidence inspection checkbox; a blocked attempt shows an alert and focuses the checkbox', async () => {
      const before = await moderationSnapshot();
      await clickSelector('#decision-approve-btn');
      await sleep(220);
      const blocked = await evalValue(`({
        dialogOpen: Boolean(document.querySelector('[role="dialog"]')),
        blockedText: document.querySelector('#decision-blocked-msg')?.innerText?.replace(/\\s+/g, ' ').trim() ?? null,
        alertRole: document.querySelector('#decision-blocked-msg')?.getAttribute('role') ?? null,
        activeId: document.activeElement?.id ?? null,
        describedBy: document.querySelector('#evidence-inspected-chk')?.getAttribute('aria-describedby') ?? null,
        inspected: Boolean(document.querySelector('#evidence-inspected-chk')?.checked),
      })`);
      await pressSpace();
      await sleep(220);
      const afterCheck = await moderationSnapshot();
      return {
        pass:
          !before.review.inspectedChecked &&
          !before.review.blockedMessage &&
          blocked.dialogOpen === false &&
          blocked.blockedText ===
            'Confirm that you have reviewed the synthetic fixture and masked PII preview before previewing a demo action.' &&
          blocked.alertRole === 'alert' &&
          blocked.activeId === 'evidence-inspected-chk' &&
          blocked.describedBy === 'decision-blocked-msg' &&
          blocked.inspected === false &&
          afterCheck.review.inspectedChecked === true &&
          afterCheck.review.blockedMessage === null &&
          afterCheck.review.demoAction === null &&
          afterCheck.review.audit.length === 2,
        detail: {
          blocked,
          afterCheck: {
            inspected: afterCheck.review.inspectedChecked,
            blockedMessage: afterCheck.review.blockedMessage,
          },
        },
      };
    });

    await check('interactions: a decision opens the confirmation dialog first; Cancel and Escape close it without recording any demo action and restore focus', async () => {
      await clickSelector('#decision-review-btn');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'confirm dialog');
      const info = await dialogInfo();
      await screenshot('desktop-1440-confirmation.png', { full: false });
      const descExpected =
        'Apply "Request Further Review" to CR-2026-0842? This is a demonstration-only action: no moderation decision is submitted, saved, or persisted, no audit record is created, and no report is published or verified.';
      const focusOnCancel = info.activeLabel;
      await clickText('button', 'Cancel', { exact: true, rootSelector: '[role="dialog"]' });
      await waitFor(async () => !(await dialogInfo()), 3000, 'cancel closed');
      await sleep(200);
      const afterCancel = await moderationSnapshot();
      const cancelFocus = afterCancel.activeId;
      await clickSelector('#decision-approve-btn');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'confirm dialog reopened');
      const info2 = await dialogInfo();
      await pressEscape();
      await waitFor(async () => !(await dialogInfo()), 3000, 'escape closed');
      await sleep(200);
      const afterEscape = await moderationSnapshot();
      return {
        pass:
          info.title === 'Confirm Moderation Action' &&
          info.description === descExpected &&
          info.ariaModal === 'true' &&
          info.focusInside &&
          focusOnCancel === 'Cancel' &&
          info.buttons.some((b) => b.text === 'Cancel') &&
          info.buttons.some((b) => b.text === 'Confirm') &&
          info.buttons.some((b) => b.label === 'Close dialog') &&
          afterCancel.dialogOpen === false &&
          afterCancel.review.demoAction === null &&
          afterCancel.review.demoStatus === null &&
          afterCancel.review.audit.length === 2 &&
          cancelFocus === 'decision-review-btn' &&
          info2.description.startsWith('Apply "Approve for Community Feed" to CR-2026-0842?') &&
          afterEscape.dialogOpen === false &&
          afterEscape.review.demoAction === null &&
          afterEscape.review.audit.length === 2 &&
          afterEscape.activeId === 'decision-approve-btn',
        detail: {
          info: { title: info.title, description: info.description, focusOnCancel, buttons: info.buttons },
          descExpected,
          afterCancel: { activeId: cancelFocus, audit: afterCancel.review.audit.length },
          info2: { description: info2.description },
          afterEscape: { activeId: afterEscape.activeId, demoAction: afterEscape.review.demoAction },
        },
      };
    });

    await check('interactions: confirming previews a local-only demo action in status, panel, audit and toast while keeping fixture moderation status separate', async () => {
      await clickSelector('#decision-approve-btn');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'confirm dialog open');
      await clickText('button', 'Confirm', { exact: true, rootSelector: '[role="dialog"]' });
      await waitFor(
        async () =>
          Boolean(await evalValue(`document.querySelector('#panel-demo-status')?.innerText.trim()`)),
        3000,
        'demo status',
      );
      const toast = await toastText();
      await sleep(180);
      const snap = await moderationSnapshot();
      return {
        pass:
          snap.review.status === 'Pending' &&
          snap.review.statusAria === 'Fixture moderation status: Pending' &&
          snap.review.demoStatus === 'Demo preview: Approved (Community, Demo)' &&
          snap.review.demoAction !== null &&
          snap.review.demoAction.startsWith('Demo action (local only): Approved (Community, Demo)') &&
          snap.review.demoAction.includes('Not submitted, saved, or persisted; resets on reload.') &&
          snap.review.audit.length === 3 &&
          snap.review.audit[0].title === 'Demo action selected: Approve for Community Feed' &&
          snap.review.audit[0].detail ===
            'Local browser state only — not submitted, saved, or logged. Resets on reload.' &&
          snap.review.audit[1].title === 'Fixture moderation note (synthetic dataset)' &&
          snap.review.audit[2].title === 'PII redaction preview generated in browser' &&
          toast.includes('Demo action recorded in this browser session only — not submitted or saved.') &&
          snap.dialogOpen === false &&
          snap.activeId === 'decision-approve-btn',
        detail: {
          status: snap.review.status,
          demoStatus: snap.review.demoStatus,
          demoAction: snap.review.demoAction,
          audit: snap.review.audit,
          toast,
          activeId: snap.activeId,
        },
      };
    });

    await check('interactions: a later demo decision replaces the previous local action in place, and demo state stays isolated per report', async () => {
      await clickSelector('#decision-reject-btn');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'second confirm dialog');
      const secondDialog = await dialogInfo();
      await clickText('button', 'Confirm', { exact: true, rootSelector: '[role="dialog"]' });
      await waitFor(
        async () =>
          await evalValue(
            `document.querySelector('#panel-demo-status')?.innerText.trim() === 'Demo preview: Rejected (Demo)'`,
          ),
        3000,
        'rejected demo status',
      );
      await sleep(160);
      const snap = await moderationSnapshot();
      await clickSelector('#moderation-table-wrap [data-review-report="CR-2026-0835"]');
      await waitForModeration('CR-2026-0835');
      await sleep(180);
      const other = await moderationSnapshot();
      await clickSelector('#moderation-table-wrap [data-review-report="CR-2026-0842"]');
      await waitForModeration(DEFAULT_REPORT_ID);
      await sleep(180);
      const back = await moderationSnapshot();
      return {
        pass:
          secondDialog.description.startsWith('Apply "Reject Submission" to CR-2026-0842?') &&
          snap.review.demoStatus === 'Demo preview: Rejected (Demo)' &&
          snap.review.demoAction.startsWith('Demo action (local only): Rejected (Demo)') &&
          snap.review.audit.length === 3 &&
          snap.review.audit.filter((e) => e.title.startsWith('Demo action selected:')).length === 1 &&
          snap.review.audit[0].title === 'Demo action selected: Reject Submission' &&
          snap.review.status === 'Pending' &&
          other.review.id === 'CR-2026-0835' &&
          other.review.demoStatus === null &&
          other.review.demoAction === null &&
          other.review.audit.length === 2 &&
          other.review.inspectedChecked === false &&
          back.review.id === DEFAULT_REPORT_ID &&
          back.review.demoStatus === 'Demo preview: Rejected (Demo)' &&
          back.review.inspectedChecked === true &&
          back.review.audit.length === 3,
        detail: {
          secondDialog: secondDialog.description,
          snap: { demoStatus: snap.review.demoStatus, demoAction: snap.review.demoAction, audit: snap.review.audit },
          other: {
            id: other.review.id,
            demoStatus: other.review.demoStatus,
            audit: other.review.audit.length,
            inspected: other.review.inspectedChecked,
          },
          back: {
            demoStatus: back.review.demoStatus,
            audit: back.review.audit.length,
            inspected: back.review.inspectedChecked,
          },
        },
      };
    });

    await check('interactions: saving an empty note shows an accessible error; saving a note appends a redacted audit entry, updates status, clears the draft and shows a demo-only toast', async () => {
      await clickSelector('#save-note-btn');
      await sleep(220);
      const invalid = await evalValue(`({
        error: document.querySelector('#mod-notes-error')?.innerText?.replace(/\\s+/g, ' ').trim() ?? null,
        describedBy: document.querySelector('#mod-notes')?.getAttribute('aria-describedby') ?? null,
        invalidAttr: document.querySelector('#mod-notes')?.getAttribute('aria-invalid') ?? null,
        alertText: document.querySelector('#moderation-note-error-alert')?.innerText?.trim() ?? null,
        alertRole: document.querySelector('#moderation-note-error-alert')?.getAttribute('role') ?? null,
        auditLength: document.querySelectorAll('#panel-audit-list li').length,
        status: document.querySelector('#moderation-note-status')?.innerText?.trim() ?? null,
      })`);
      await setInputValue(
        '#mod-notes',
        'Call +91 98765 43210 or email raw.person@example.com with demo reference ABC-123',
      );
      await clickSelector('#save-note-btn');
      await waitFor(
        async () =>
          await evalValue(
            `document.querySelector('#moderation-note-status')?.innerText.includes('Saved locally (demo) for this report. Not persisted.')`,
          ),
        3000,
        'note saved status',
      );
      const toast = await toastText();
      const snap = await moderationSnapshot();
      return {
        pass:
          invalid.error === 'Enter a demo note before saving.' &&
          invalid.describedBy === 'mod-notes-error' &&
          invalid.invalidAttr === 'true' &&
          invalid.alertText === 'Enter a demo note before saving.' &&
          invalid.alertRole === 'alert' &&
          invalid.auditLength === 3 &&
          snap.review.notesValue === '' &&
          snap.review.noteError === null &&
          snap.review.noteStatus === 'Saved locally (demo) for this report. Not persisted.' &&
          snap.review.audit.length === 4 &&
          snap.review.audit[1].title === 'Demo note saved locally (not persisted)' &&
          snap.review.audit[1].detail ===
            'Call +91-98***-**10 or email r***@example[.]com with demo reference ABC-123' &&
          toast.includes('Demo note saved in this browser session only — not persisted or submitted.'),
        detail: {
          invalid,
          toast,
          notesValue: snap.review.notesValue,
          noteStatus: snap.review.noteStatus,
          audit: snap.review.audit,
        },
      };
    });

    await check('privacy: demo notes containing contact PII are redacted inside the DOM/audit list and never rendered raw', async () => {
      const pii = await rawPiiScan();
      const reviewHtml = await evalValue(`document.querySelector('#review-panel')?.outerHTML ?? ''`);
      return {
        pass:
          pii.emailHits.length === 0 &&
          pii.rawPhoneHits.length === 0 &&
          pii.longDigitHits.length === 0 &&
          !reviewHtml.includes('raw.person@example.com') &&
          !reviewHtml.includes('98765 43210') &&
          !reviewHtml.includes('9876543210') &&
          reviewHtml.includes('r***@example[.]com') &&
          reviewHtml.includes('+91-98***-**10') &&
          pii.privacyNotice.includes('not a guarantee of complete anonymisation'),
        detail: {
          pii: {
            emailHits: pii.emailHits,
            rawPhoneHits: pii.rawPhoneHits,
            longDigitHits: pii.longDigitHits,
            reviewHtmlEmailHits: pii.reviewHtmlEmailHits,
          },
          hasRedactedEmail: reviewHtml.includes('r***@example[.]com'),
          hasRedactedPhone: reviewHtml.includes('+91-98***-**10'),
        },
      };
    });

    await check('interactions: saved demo notes stay per-report, drafts survive switching, note status resets, and reloading clears all local demo state', async () => {
      await clickSelector('#moderation-table-wrap [data-review-report="CR-2026-0835"]');
      await waitForModeration('CR-2026-0835');
      await sleep(180);
      const other = await moderationSnapshot();
      await setInputValue('#mod-notes', 'Unsaved demo draft');
      await clickSelector('#moderation-table-wrap [data-review-report="CR-2026-0842"]');
      await waitForModeration(DEFAULT_REPORT_ID);
      await sleep(180);
      const back = await moderationSnapshot();
      await clickSelector('#moderation-table-wrap [data-review-report="CR-2026-0835"]');
      await waitForModeration('CR-2026-0835');
      await sleep(180);
      const draftBack = await moderationSnapshot();
      await send('Page.reload');
      await sleep(900);
      await waitForModeration('CR-2026-0835');
      await sleep(260);
      const reloaded = await moderationSnapshot();
      const spy = await readSpy();
      return {
        pass:
          other.review.audit.length === 2 &&
          other.review.noteStatus ===
            'Local demo only — not saved, submitted, or visible to anyone.' &&
          other.review.notesValue === '' &&
          back.review.id === DEFAULT_REPORT_ID &&
          back.review.demoStatus === 'Demo preview: Rejected (Demo)' &&
          back.review.audit.length === 4 &&
          back.review.notesValue === '' &&
          back.review.noteStatus ===
            'Local demo only — not saved, submitted, or visible to anyone.' &&
          draftBack.review.id === 'CR-2026-0835' &&
          draftBack.review.notesValue === 'Unsaved demo draft' &&
          draftBack.review.noteStatus ===
            'Local demo only — not saved, submitted, or visible to anyone.' &&
          reloaded.review.id === 'CR-2026-0835' &&
          reloaded.review.demoStatus === null &&
          reloaded.review.demoAction === null &&
          reloaded.review.audit.length === 2 &&
          reloaded.review.notesValue === '' &&
          reloaded.review.inspectedChecked === false &&
          reloaded.review.noteStatus ===
            'Local demo only — not saved, submitted, or visible to anyone.' &&
          reloaded.search === '?report=CR-2026-0835' &&
          spy.fetch === 0 &&
          spy.xhr === 0 &&
          spy.beacon === 0 &&
          spy.localStorageKeys.join(',') === SESSION_KEY &&
          spy.sessionStorageKeys.length === 0,
        detail: {
          other: { audit: other.review.audit.length, noteStatus: other.review.noteStatus, notesValue: other.review.notesValue },
          back: { demoStatus: back.review.demoStatus, audit: back.review.audit.length, noteStatus: back.review.noteStatus },
          draftBack: { id: draftBack.review.id, notesValue: draftBack.review.notesValue },
          reloaded: {
            id: reloaded.review.id,
            demoStatus: reloaded.review.demoStatus,
            demoAction: reloaded.review.demoAction,
            audit: reloaded.review.audit.length,
            notesValue: reloaded.review.notesValue,
            inspected: reloaded.review.inspectedChecked,
            search: reloaded.search,
          },
          spy: { fetch: spy.fetch, xhr: spy.xhr, beacon: spy.beacon, localStorageKeys: spy.localStorageKeys },
        },
      };
    });

    /* ------------------------------ RESPONSIVE ---------------------------- */
    await setViewport(1440, 900);
    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await sleep(260);
    const desktopLayout = await viewportLayout();

    await check('responsive: desktop 1440×900 shows 4 summary columns, the full queue table, and the two-column panel with Evidence/PII/Audit left and Decision/Notes right without horizontal overflow', async () => {
      const b = desktopLayout.review.blocks;
      const overflow = await overflowScan();
      const sameColLeft =
        Math.abs(b.evidence.left - b.pii.left) <= 2 && Math.abs(b.evidence.left - b.audit.left) <= 2;
      const sameColRight = Math.abs(b.decision.left - b.notes.left) <= 2;
      const rightOf = b.decision.left >= b.evidence.right - 2;
      const topAligned = Math.abs(b.evidence.top - b.decision.top) <= 8;
      const piiBelowEvidence = b.pii.top >= b.evidence.bottom - 1;
      const notesBelowDecision = b.notes.top >= b.decision.bottom - 1;
      const auditBelowPii = b.audit.top >= b.pii.bottom - 1;
      const filtersRow =
        desktopLayout.filters.searchAndCategorySameRow &&
        desktopLayout.filters.selectRowAlignedThree;
      return {
        pass:
          desktopLayout.vw === 1440 &&
          desktopLayout.vh === 900 &&
          desktopLayout.summaryColumns === 4 &&
          desktopLayout.tableVisible &&
          !desktopLayout.cardsVisible &&
          desktopLayout.tableRowCount === 8 &&
          desktopLayout.tableWrap.scrollWidth <= desktopLayout.tableWrap.clientWidth + 1 &&
          desktopLayout.tableWrap.box.left >= 0 &&
          desktopLayout.tableWrap.box.right <= 1440 &&
          filtersRow &&
          sameColLeft &&
          sameColRight &&
          rightOf &&
          topAligned &&
          piiBelowEvidence &&
          notesBelowDecision &&
          auditBelowPii &&
          desktopLayout.reviewPanel.left >= 0 &&
          desktopLayout.reviewPanel.right <= 1440 &&
          desktopLayout.review.piiSuffixVisible &&
          desktopLayout.queueHeading.text === 'Moderation Queue' &&
          desktopLayout.queueHeading.srOnly &&
          desktopLayout.sidebarInView &&
          !desktopLayout.hasHorizontalScroll &&
          overflow.offenderCount === 0,
        detail: {
          summaryColumns: desktopLayout.summaryColumns,
          tableVisible: desktopLayout.tableVisible,
          cardsVisible: desktopLayout.cardsVisible,
          tableRowCount: desktopLayout.tableRowCount,
          tableWrap: desktopLayout.tableWrap,
          filters: {
            searchAndCategorySameRow: desktopLayout.filters.searchAndCategorySameRow,
            selectRowAlignedThree: desktopLayout.filters.selectRowAlignedThree,
          },
          blocks: b,
          flags: {
            sameColLeft,
            sameColRight,
            rightOf,
            topAligned,
            piiBelowEvidence,
            notesBelowDecision,
            auditBelowPii,
          },
          reviewPanel: desktopLayout.reviewPanel,
          piiSuffixVisible: desktopLayout.review.piiSuffixVisible,
          queueHeading: desktopLayout.queueHeading,
          sidebarInView: desktopLayout.sidebarInView,
          hasHorizontalScroll: desktopLayout.hasHorizontalScroll,
          overflow,
        },
      };
    });

    await setViewport(768, 1024);
    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await sleep(320);
    const tabletLayout = await viewportLayout();
    await screenshot('tablet-768-default.png', { full: true });

    await check('responsive: tablet 768×1024 shows 2×2 summary, a fully visible queue table without clipping, Search above three selects, and single-column Evidence → PII → Audit → Decision → Notes order without page overflow', async () => {
      const b = tabletLayout.review.blocks;
      const overflow = await overflowScan();
      const orderOk =
        b.pii.top >= b.evidence.bottom - 1 &&
        b.audit.top >= b.pii.bottom - 1 &&
        b.decision.top >= b.audit.bottom - 1 &&
        b.notes.top >= b.decision.bottom - 1;
      const leftAligned = ['pii', 'audit', 'decision', 'notes'].every(
        (key) => Math.abs(b[key].left - b.evidence.left) <= 2,
      );
      return {
        pass:
          tabletLayout.vw === 768 &&
          tabletLayout.vh === 1024 &&
          tabletLayout.summaryColumns === 2 &&
          tabletLayout.tableVisible &&
          !tabletLayout.cardsVisible &&
          tabletLayout.tableRowCount === 8 &&
          tabletLayout.tableWrap.overflowX === 'auto' &&
          tabletLayout.tableWrap.scrollWidth <= tabletLayout.tableWrap.clientWidth + 1 &&
          tabletLayout.tableWrap.box.left >= 0 &&
          tabletLayout.tableWrap.box.right <= 768 &&
          tabletLayout.filters.searchAboveCategory &&
          tabletLayout.filters.selectRowAlignedThree &&
          tabletLayout.filters.searchFullWidth &&
          orderOk &&
          leftAligned &&
          tabletLayout.review.piiSuffixVisible &&
          tabletLayout.queueHeading.srOnly &&
          tabletLayout.reviewPanel.left >= 0 &&
          tabletLayout.reviewPanel.right <= 768 &&
          !tabletLayout.sidebarInView &&
          !tabletLayout.hasHorizontalScroll &&
          overflow.offenderCount === 0,
        detail: {
          summaryColumns: tabletLayout.summaryColumns,
          tableVisible: tabletLayout.tableVisible,
          tableRowCount: tabletLayout.tableRowCount,
          tableWrap: tabletLayout.tableWrap,
          filters: {
            searchAboveCategory: tabletLayout.filters.searchAboveCategory,
            selectRowAlignedThree: tabletLayout.filters.selectRowAlignedThree,
            searchFullWidth: tabletLayout.filters.searchFullWidth,
            search: tabletLayout.filters.search,
            filterCard: tabletLayout.filterCard,
          },
          blocks: b,
          orderOk,
          leftAligned,
          piiSuffixVisible: tabletLayout.review.piiSuffixVisible,
          queueHeading: tabletLayout.queueHeading,
          reviewPanel: tabletLayout.reviewPanel,
          sidebarInView: tabletLayout.sidebarInView,
          hasHorizontalScroll: tabletLayout.hasHorizontalScroll,
          overflow,
        },
      };
    });

    await clickSelector('#moderation-table-wrap [data-review-report="CR-2026-0835"]');
    await waitForModeration('CR-2026-0835');
    await sleep(260);
    const tabletDetail = await moderationSnapshot();
    await screenshot('tablet-768-detail.png', { full: true });

    await check('responsive: tablet detail selection updates the review panel and keeps the layout inside the viewport without overflow', async () => {
      const layout = await viewportLayout();
      const overflow = await overflowScan();
      const b = layout.review.blocks;
      const orderOk =
        b.pii.top >= b.evidence.bottom - 1 &&
        b.audit.top >= b.pii.bottom - 1 &&
        b.decision.top >= b.audit.bottom - 1 &&
        b.notes.top >= b.decision.bottom - 1;
      return {
        pass:
          tabletDetail.search === '?report=CR-2026-0835' &&
          tabletDetail.review.id === 'CR-2026-0835' &&
          tabletDetail.review.status === 'Corroborated' &&
          tabletDetail.review.openDetailHref === '/community-reports/CR-2026-0835' &&
          tabletDetail.rows.every((r) => r.selected === (r.id === 'CR-2026-0835')) &&
          layout.tableVisible &&
          layout.tableWrap.scrollWidth <= layout.tableWrap.clientWidth + 1 &&
          orderOk &&
          !layout.hasHorizontalScroll &&
          overflow.offenderCount === 0,
        detail: {
          search: tabletDetail.search,
          panel: tabletDetail.review.id,
          status: tabletDetail.review.status,
          tableWrap: layout.tableWrap,
          orderOk,
          hasHorizontalScroll: layout.hasHorizontalScroll,
          overflow,
        },
      };
    });

    await clickSelector('#moderation-demo-chip');
    await waitFor(async () => Boolean(await dialogInfo()), 3000, 'tablet info dialog');
    const tabletDialog = await dialogInfo();
    const tabletTouch = await touchTargetAudit();
    const tabletOverflowWithDialog = await overflowScan();
    await pressEscape();
    await waitFor(async () => !(await dialogInfo()), 3000, 'tablet info dialog closed');

    await check('responsive: all visible tablet controls, including the open info dialog, meet the 44×44 touch target minimum', async () => {
      return {
        pass:
          tabletTouch.total > 0 &&
          tabletTouch.smallCount === 0 &&
          tabletDialog.width <= 736 &&
          tabletDialog.focusInside &&
          tabletOverflowWithDialog.offenderCount === 0,
        detail: { touch: tabletTouch, dialog: { width: tabletDialog.width, height: tabletDialog.height }, overflow: tabletOverflowWithDialog },
      };
    });

    await setViewport(390, 844);
    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await sleep(340);
    const mobileLayout = await viewportLayout();
    const mobileSnap = await moderationSnapshot();
    await screenshot('mobile-390-default.png', { full: true });

    await check('responsive: mobile 390×844 shows the stacked Moderation Queue cards, compact Search above Category and Evidence/Status, and Evidence → PII → Decision → Notes → Audit order without overflow', async () => {
      const b = mobileLayout.review.blocks;
      const overflow = await overflowScan();
      const orderOk =
        b.pii.top >= b.evidence.bottom - 1 &&
        b.decision.top >= b.pii.bottom - 1 &&
        b.notes.top >= b.decision.bottom - 1 &&
        b.audit.top >= b.notes.bottom - 1;
      const leftAligned = ['pii', 'decision', 'notes', 'audit'].every(
        (key) => Math.abs(b[key].left - b.evidence.left) <= 2,
      );
      const piiHeadingMobile = await evalValue(
        `document.querySelector('#pii-preview-heading')?.innerText.trim() ?? null`,
      );
      return {
        pass:
          mobileLayout.vw === 390 &&
          mobileLayout.vh === 844 &&
          mobileLayout.summaryColumns === 2 &&
          !mobileLayout.tableVisible &&
          mobileLayout.cardsVisible &&
          mobileLayout.cardCount === 8 &&
          mobileSnap.cards.map((c) => c.id).join(',') ===
            'CR-2026-0842,CR-2026-0835,CR-2026-0829,CR-2026-0821,CR-2026-0814,CR-2026-0802,CR-2026-0791,CR-2026-0780' &&
          mobileLayout.queueHeading.visible &&
          !mobileLayout.queueHeading.srOnly &&
          mobileLayout.queueHeading.text === 'Moderation Queue' &&
          mobileSnap.queueCount === '8 reports' &&
          mobileLayout.filters.searchAboveCategory &&
          mobileLayout.filters.categoryOwnRow &&
          mobileLayout.filters.evidenceStatusSameRow &&
          mobileLayout.filters.searchFullWidth &&
          !mobileLayout.filters.selectRowAlignedThree &&
          mobileSnap.filters.placeholder === 'Search Report ID, category, indicator...' &&
          !mobileLayout.review.piiSuffixVisible &&
          piiHeadingMobile === 'PII Redaction Preview' &&
          orderOk &&
          leftAligned &&
          mobileLayout.reviewPanel.left >= 0 &&
          mobileLayout.reviewPanel.right <= 390 &&
          !mobileLayout.sidebarInView &&
          !mobileLayout.hasHorizontalScroll &&
          overflow.offenderCount === 0,
        detail: {
          summaryColumns: mobileLayout.summaryColumns,
          tableVisible: mobileLayout.tableVisible,
          cardsVisible: mobileLayout.cardsVisible,
          cardIds: mobileSnap.cards.map((c) => c.id),
          queueHeading: mobileLayout.queueHeading,
          queueCount: mobileSnap.queueCount,
          filters: {
            searchAboveCategory: mobileLayout.filters.searchAboveCategory,
            categoryOwnRow: mobileLayout.filters.categoryOwnRow,
            evidenceStatusSameRow: mobileLayout.filters.evidenceStatusSameRow,
            searchFullWidth: mobileLayout.filters.searchFullWidth,
            selectRowAlignedThree: mobileLayout.filters.selectRowAlignedThree,
            placeholder: mobileSnap.filters.placeholder,
            search: mobileLayout.filters.search,
            filterCard: mobileLayout.filterCard,
          },
          piiSuffixVisible: mobileLayout.review.piiSuffixVisible,
          piiHeadingMobile,
          blocks: b,
          orderOk,
          leftAligned,
          reviewPanel: mobileLayout.reviewPanel,
          sidebarInView: mobileLayout.sidebarInView,
          hasHorizontalScroll: mobileLayout.hasHorizontalScroll,
          overflow,
        },
      };
    });

    await setInputValue('#mod-search', 'parcel');
    await waitFor(
      async () =>
        (await evalValue(
          `document.querySelectorAll('#moderation-cards article').length === 1 && document.querySelector('#panel-report-id')?.innerText.trim() === 'CR-2026-0835'`,
        )),
      4000,
      'mobile filtered result',
    );
    const mobileFiltered = await moderationSnapshot();
    await screenshot('mobile-390-filtered.png', { full: true });

    await check('responsive: mobile search filters cards and keeps the URL state; selecting a mobile card updates the panel and moves focus to the review heading', async () => {
      const filteredOverflow = await overflowScan();
      await clickSelector('#moderation-clear-btn');
      await waitFor(
        async () =>
          (await evalValue(`document.querySelectorAll('#moderation-cards article').length`)) === 8,
        4000,
        'mobile clear filters',
      );
      await clickSelector('#moderation-cards [data-review-report="CR-2026-0829"]');
      await waitForModeration('CR-2026-0829');
      await sleep(220);
      const selected = await moderationSnapshot();
      const layout = await viewportLayout();
      const overflow = await overflowScan();
      const cardPressed = await evalValue(`(() => {
        return Array.from(document.querySelectorAll('#moderation-cards [data-review-report]'))
          .map((b) => ({ id: b.getAttribute('data-review-report'), pressed: b.getAttribute('aria-pressed'), label: b.getAttribute('aria-label'), controls: b.getAttribute('aria-controls') }));
      })()`);
      return {
        pass:
          mobileFiltered.search === '?q=parcel' &&
          mobileFiltered.cards.length === 1 &&
          mobileFiltered.cards[0].id === 'CR-2026-0835' &&
          mobileFiltered.rows.length === 1 &&
          mobileFiltered.review.id === 'CR-2026-0835' &&
          mobileFiltered.filters.clearVisible &&
          mobileFiltered.filters.count === 'Showing 1 of 8 synthetic reports' &&
          filteredOverflow.offenderCount === 0 &&
          selected.search === '?report=CR-2026-0829' &&
          selected.review.id === 'CR-2026-0829' &&
          selected.review.status === 'Under Review' &&
          selected.cards.find((c) => c.id === 'CR-2026-0829').selected === true &&
          selected.cards.filter((c) => c.selected).length === 1 &&
          selected.activeId === 'review-panel-heading' &&
          cardPressed.every((b) => b.controls === 'review-panel' && b.label === `Review synthetic report ${b.id}`) &&
          cardPressed.find((b) => b.id === 'CR-2026-0829').pressed === 'true' &&
          !layout.hasHorizontalScroll &&
          overflow.offenderCount === 0,
        detail: {
          mobileFiltered: {
            search: mobileFiltered.search,
            cards: mobileFiltered.cards.map((c) => c.id),
            rows: mobileFiltered.rows.length,
            panel: mobileFiltered.review.id,
            count: mobileFiltered.filters.count,
          },
          selected: { search: selected.search, panel: selected.review.id, status: selected.review.status, activeId: selected.activeId },
          cardPressed,
          hasHorizontalScroll: layout.hasHorizontalScroll,
          overflow,
        },
      };
    });

    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await sleep(260);
    await clickSelector('#moderation-demo-chip');
    await waitFor(async () => Boolean(await dialogInfo()), 3000, 'mobile info dialog');
    const mobileDialog = await dialogInfo();
    const mobileTouchInfo = await touchTargetAudit();
    const mobileDialogOverflow = await overflowScan();
    const mobileDialogText = await evalValue(
      `document.querySelector('[role="dialog"]')?.innerText ?? ''`,
    );
    await screenshot('mobile-390-dialog.png', { full: false });
    await pressEscape();
    await waitFor(async () => !(await dialogInfo()), 3000, 'mobile info dialog closed');
    await sleep(180);
    const mobileDialogFocusRestored = await evalValue(`document.activeElement?.id ?? null`);

    await check('responsive: on mobile, the info dialog fits the viewport, restores focus, and all visible main and dialog controls meet the 44×44 touch target minimum', async () => {
      return {
        pass:
          mobileDialog.width <= 358 &&
          mobileDialog.height <= 812 &&
          mobileDialog.focusInside &&
          mobileDialog.ariaModal === 'true' &&
          mobileDialog.title === 'About this demonstration moderation queue' &&
          mobileDialogText.includes('No real community submission, moderator, or moderation activity exists.') &&
          mobileTouchInfo.total > 0 &&
          mobileTouchInfo.smallCount === 0 &&
          mobileDialogOverflow.offenderCount === 0 &&
          mobileDialogFocusRestored === 'moderation-demo-chip',
        detail: {
          dialog: { width: mobileDialog.width, height: mobileDialog.height, focusInside: mobileDialog.focusInside, ariaModal: mobileDialog.ariaModal },
          touch: mobileTouchInfo,
          overflow: mobileDialogOverflow,
          focusRestored: mobileDialogFocusRestored,
        },
      };
    });

    await evalValue(`document.querySelector('#evidence-inspected-chk')?.focus()`);
    await pressSpace();
    await clickSelector('#decision-approve-btn');
    await waitFor(async () => Boolean(await dialogInfo()), 3000, 'mobile confirm dialog');
    const mobileConfirm = await dialogInfo();
    const mobileTouchConfirm = await touchTargetAudit();
    await screenshot('mobile-390-confirmation.png', { full: false });
    await pressEscape();
    await waitFor(async () => !(await dialogInfo()), 3000, 'mobile confirm dialog closed');
    await sleep(180);
    const mobileConfirmState = await evalValue(`({
      dialogOpen: Boolean(document.querySelector('[role="dialog"]')),
      activeId: document.activeElement?.id ?? null,
      demoAction: document.querySelector('#panel-demo-action')?.innerText ?? null,
      inspected: Boolean(document.querySelector('#evidence-inspected-chk')?.checked),
    })`);

    await check('responsive: on mobile, the decision confirmation dialog fits the viewport and all visible main and dialog controls meet the 44×44 touch target minimum', async () => {
      return {
        pass:
          mobileConfirm.title === 'Confirm Moderation Action' &&
          mobileConfirm.width <= 358 &&
          mobileConfirm.height <= 812 &&
          mobileConfirm.focusInside &&
          mobileConfirm.activeLabel === 'Cancel' &&
          mobileTouchConfirm.total > 0 &&
          mobileTouchConfirm.smallCount === 0 &&
          mobileConfirmState.dialogOpen === false &&
          mobileConfirmState.demoAction === null &&
          mobileConfirmState.inspected === true &&
          mobileConfirmState.activeId === 'decision-approve-btn',
        detail: {
          dialog: { title: mobileConfirm.title, width: mobileConfirm.width, height: mobileConfirm.height, activeLabel: mobileConfirm.activeLabel },
          touch: mobileTouchConfirm,
          state: mobileConfirmState,
        },
      };
    });

    const longId = `raw.person@example.com-${'A'.repeat(90)}-CR-2026`;
    await gotoPath(`${MODERATION_PATH}?report=${encodeURIComponent(longId)}`, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await sleep(200);
    const longNotice = await evalValue(`(() => {
      const el = document.querySelector('#moderation-invalid-report-notice');
      const r = el?.getBoundingClientRect();
      const p = el?.querySelector('p');
      return {
        text: el?.innerText?.replace(/\\s+/g, ' ').trim() ?? null,
        rect: r ? { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) } : null,
        pScrollWidth: p?.scrollWidth ?? null,
        pClientWidth: p?.clientWidth ?? null,
        role: el?.getAttribute('role') ?? null,
        rawEmailInDoc: (document.querySelector('main')?.innerHTML ?? '').includes('raw.person@example.com'),
        redactedEmail: el?.innerText.includes('r***@example[.]com') ?? false,
      };
    })()`);
    const longOverflow = await overflowScan();

    await check('responsive: long invalid report IDs wrap inside the status notice on mobile without horizontal overflow and stay redacted', async () => {
      return {
        pass:
          longNotice.text !== null &&
          longNotice.text.startsWith('Requested report ID was not found in the synthetic dataset:') &&
          longNotice.text.endsWith('Showing the default synthetic report instead.') &&
          longNotice.role === 'status' &&
          longNotice.redactedEmail &&
          !longNotice.rawEmailInDoc &&
          longNotice.rect.left >= 0 &&
          longNotice.rect.right <= 390 &&
          longNotice.pScrollWidth <= longNotice.pClientWidth + 1 &&
          longOverflow.offenderCount === 0,
        detail: { longNotice, longOverflow },
      };
    });

    /* ---------------------------- ACCESSIBILITY --------------------------- */
    await setViewport(1440, 900);
    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await sleep(280);
    const a11yDesktop = await a11yScan();

    await check('a11y: desktop default page has a single h1, ordered headings, labelled sections and controls, unique ids, valid tabindex and visible focus styling', async () => {
      const sectionLabels = a11yDesktop.sections.map((s) => s.label);
      const liveIds = a11yDesktop.ariaLiveRegions.map((r) => r.id);
      return {
        pass:
          a11yDesktop.h1Count === 1 &&
          a11yDesktop.h1[0] === 'Admin Moderation' &&
          a11yDesktop.skips.length === 0 &&
          a11yDesktop.dupIds.length === 0 &&
          a11yDesktop.unnamed.length === 0 &&
          a11yDesktop.unlabeled.length === 0 &&
          a11yDesktop.tabIndexInvalid.length === 0 &&
          a11yDesktop.unlabeledSections.length === 0 &&
          a11yDesktop.controls > 20 &&
          a11yDesktop.focusRule &&
          sectionLabels.includes('Moderation queue summary') &&
          sectionLabels.includes('Filter moderation queue') &&
          sectionLabels.includes('Moderation reports queue') &&
          sectionLabels.includes('Report Review Panel') &&
          liveIds.includes('moderation-count-label') &&
          liveIds.includes('moderation-note-status'),
        detail: {
          h1: a11yDesktop.h1,
          headings: a11yDesktop.headings,
          skips: a11yDesktop.skips,
          dupIds: a11yDesktop.dupIds,
          unnamed: a11yDesktop.unnamed,
          unlabeled: a11yDesktop.unlabeled,
          tabIndexInvalid: a11yDesktop.tabIndexInvalid,
          sections: a11yDesktop.sections,
          unlabeledSections: a11yDesktop.unlabeledSections,
          controls: a11yDesktop.controls,
          focusRule: a11yDesktop.focusRule,
          ariaLiveRegions: a11yDesktop.ariaLiveRegions,
        },
      };
    });

    const desktopSemantics = await evalValue(`(() => {
      const table = document.querySelector('#moderation-table-wrap table');
      return {
        tableAriaLabel: table?.getAttribute('aria-label') ?? null,
        caption: table?.querySelector('caption')?.innerText.trim() ?? null,
        captionClass: table?.querySelector('caption')?.className ?? null,
        headers: Array.from(table?.querySelectorAll('thead th') ?? []).map((th) => ({ text: th.innerText.trim().toLowerCase(), scope: th.getAttribute('scope') })),
        bodyRows: table?.querySelectorAll('tbody tr').length ?? 0,
        reviewButtons: Array.from(document.querySelectorAll('#moderation-table-wrap tbody [data-review-report]')).map((b) => ({
          id: b.getAttribute('data-review-report'),
          controls: b.getAttribute('aria-controls'),
          pressed: b.getAttribute('aria-pressed'),
          label: b.getAttribute('aria-label'),
          text: b.innerText.trim(),
        })),
        cardsListCount: document.querySelectorAll('#moderation-cards ul > li > article').length,
        cardsHidden: !document.querySelector('#moderation-cards')?.getBoundingClientRect().height,
      };
    })()`);

    await check('a11y: moderation table exposes a caption, scoped column headers, accessible row review buttons and an associated review panel', async () => {
      const expectedHeaders = [
        'report id',
        'category',
        'submission date',
        'evidence status',
        'moderation status',
        'action',
      ];
      return {
        pass:
          desktopSemantics.tableAriaLabel === 'Moderation reports table' &&
          desktopSemantics.caption === 'Synthetic community reports in the demonstration moderation queue' &&
          desktopSemantics.captionClass.includes('sr-only') &&
          JSON.stringify(desktopSemantics.headers.map((h) => h.text)) === JSON.stringify(expectedHeaders) &&
          desktopSemantics.headers.every((h) => h.scope === 'col') &&
          desktopSemantics.bodyRows === 8 &&
          desktopSemantics.reviewButtons.length === 8 &&
          desktopSemantics.reviewButtons.every(
            (b) =>
              b.controls === 'review-panel' &&
              b.label === `Review synthetic report ${b.id}` &&
              (b.pressed === 'true') === (b.id === DEFAULT_REPORT_ID) &&
              b.text === (b.id === DEFAULT_REPORT_ID ? 'Reviewing' : 'Review'),
          ) &&
          desktopSemantics.cardsListCount === 8 &&
          desktopSemantics.cardsHidden,
        detail: desktopSemantics,
      };
    });

    const controlNames = await evalValue(`(() => {
      const val = (sel, attr) => document.querySelector(sel)?.getAttribute(attr) ?? null;
      const chk = document.querySelector('#evidence-inspected-chk');
      return {
        search: { ariaLabel: val('#mod-search', 'aria-label'), type: val('#mod-search', 'type'), autocomplete: val('#mod-search', 'autocomplete'), placeholder: val('#mod-search', 'placeholder') },
        category: val('#filter-category', 'aria-label'),
        evidence: val('#filter-evidence', 'aria-label'),
        status: val('#filter-status', 'aria-label'),
        textareaLabel: document.querySelector('label[for="mod-notes"]')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
        textareaDescribedBy: val('#mod-notes', 'aria-describedby'),
        textareaPlaceholder: val('#mod-notes', 'placeholder'),
        checkboxLabelCount: chk?.labels?.length ?? 0,
        checkboxLabelText: chk?.labels?.[0]?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
        checkboxDescribedBy: val('#evidence-inspected-chk', 'aria-describedby'),
        chipAriaLabel: val('#moderation-demo-chip', 'aria-label'),
        chipPopup: val('#moderation-demo-chip', 'aria-haspopup'),
        decisionButtons: Array.from(document.querySelectorAll('button[data-decision]')).map((b) => ({ id: b.id, text: b.innerText.replace(/\\s+/g, ' ').trim() })),
        detailLink: { text: document.querySelector('#open-report-detail-link')?.innerText.replace(/\\s+/g, ' ').trim() ?? null, href: val('#open-report-detail-link', 'href') },
        publicFeed: { text: document.querySelector('#public-community-feed-link')?.innerText.replace(/\\s+/g, ' ').trim() ?? null, href: val('#public-community-feed-link', 'href') },
      };
    })()`);

    await check('a11y: search, filters, notes, inspection checkbox, demo chip, decision buttons and navigation links all have meaningful accessible names and relationships', async () => {
      return {
        pass:
          controlNames.search.ariaLabel === 'Search moderation queue by report ID, category, or indicator' &&
          controlNames.search.type === 'search' &&
          controlNames.search.autocomplete === 'off' &&
          controlNames.search.placeholder === 'Search by Report ID, category, or indicator...' &&
          controlNames.category === 'Filter by category' &&
          controlNames.evidence === 'Filter by evidence status' &&
          controlNames.status === 'Filter by moderation status' &&
          controlNames.textareaLabel === 'Internal Moderation Notes' &&
          controlNames.textareaDescribedBy === 'moderation-note-status' &&
          controlNames.textareaPlaceholder ===
            'Record internal review observations, redaction checks, or corroboration rationale...' &&
          controlNames.checkboxLabelCount === 1 &&
          controlNames.checkboxLabelText ===
            'I have reviewed the synthetic fixture and masked PII preview before previewing a demo action' &&
          controlNames.chipAriaLabel === 'About demonstration moderation data' &&
          controlNames.chipPopup === 'dialog' &&
          controlNames.decisionButtons.length === 3 &&
          controlNames.decisionButtons.map((b) => b.id).join(',') ===
            'decision-approve-btn,decision-review-btn,decision-reject-btn' &&
          controlNames.decisionButtons.map((b) => b.text).join(' | ') ===
            'Approve (Publish Anonymized Report) | Request Further Review | Reject' &&
          controlNames.detailLink.text === 'Open Community Report Detail' &&
          controlNames.detailLink.href === '/community-reports/CR-2026-0842' &&
          controlNames.publicFeed.text === 'Public Community Feed' &&
          controlNames.publicFeed.href === '/community-reports',
        detail: controlNames,
      };
    });

    await setInputValue('#mod-search', 'parcel');
    await waitFor(
      async () => await evalValue(`document.querySelector('#moderation-count-label')?.innerText.includes('Showing 1 of 8 synthetic reports')`),
      4000,
      'live count update',
    );
    const liveAttributes = await evalValue(`(() => {
      const attr = (sel, name) => document.querySelector(sel)?.getAttribute(name) ?? null;
      const text = (sel) => document.querySelector(sel)?.innerText?.replace(/\\s+/g, ' ').trim() ?? null;
      return {
        count: { text: text('#moderation-count-label'), role: attr('#moderation-count-label', 'role'), live: attr('#moderation-count-label', 'aria-live'), atomic: attr('#moderation-count-label', 'aria-atomic') },
        noteStatus: { text: text('#moderation-note-status'), role: attr('#moderation-note-status', 'role'), live: attr('#moderation-note-status', 'aria-live') },
        detailsPresent: Boolean(document.querySelector('#open-report-detail-link')),
      };
    })()`);
    await clickSelector('#moderation-clear-btn');
    await waitFor(
      async () => await evalValue(`document.querySelectorAll('#moderation-table-wrap tbody tr').length === 8`),
      4000,
      'clear live count',
    );
    await clickSelector('#decision-approve-btn');
    await sleep(180);
    const blockedAlert = await evalValue(`({
      text: document.querySelector('#decision-blocked-msg')?.innerText?.replace(/\\s+/g, ' ').trim() ?? null,
      role: document.querySelector('#decision-blocked-msg')?.getAttribute('role') ?? null,
      activeId: document.activeElement?.id ?? null,
    })`);
    await clickSelector('#save-note-btn');
    await sleep(180);
    const noteAlert = await evalValue(`({
      text: document.querySelector('#moderation-note-error-alert')?.innerText?.trim() ?? null,
      role: document.querySelector('#moderation-note-error-alert')?.getAttribute('role') ?? null,
      visibleErrorId: Boolean(document.querySelector('#mod-notes-error')),
      invalid: document.querySelector('#mod-notes')?.getAttribute('aria-invalid') ?? null,
    })`);

    await check('a11y: live regions announce filter counts and note status, while blocked decisions and empty notes expose alert messages', async () => {
      return {
        pass:
          liveAttributes.count.text === 'Showing 1 of 8 synthetic reports' &&
          liveAttributes.count.role === 'status' &&
          liveAttributes.count.live === 'polite' &&
          liveAttributes.count.atomic === 'true' &&
          liveAttributes.noteStatus.text ===
            'Local demo only — not saved, submitted, or visible to anyone.' &&
          liveAttributes.noteStatus.role === 'status' &&
          liveAttributes.noteStatus.live === 'polite' &&
          blockedAlert.role === 'alert' &&
          blockedAlert.text ===
            'Confirm that you have reviewed the synthetic fixture and masked PII preview before previewing a demo action.' &&
          blockedAlert.activeId === 'evidence-inspected-chk' &&
          noteAlert.role === 'alert' &&
          noteAlert.text === 'Enter a demo note before saving.' &&
          noteAlert.visibleErrorId &&
          noteAlert.invalid === 'true',
        detail: { liveAttributes, blockedAlert, noteAlert },
      };
    });

    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    const descriptor = () =>
      evalValue(`(() => {
        const el = document.activeElement;
        if (!el) return null;
        const rid = el.getAttribute('data-review-report');
        if (rid) return 'review:' + rid;
        return el.id || el.getAttribute('aria-label') || el.tagName.toLowerCase();
      })()`);
    await evalValue(`document.querySelector('#mod-search')?.focus()`);
    const searchFocusStyle = await evalValue(`(() => {
      const el = document.querySelector('#mod-search');
      const cs = el ? getComputedStyle(el) : null;
      return cs ? { outlineStyle: cs.outlineStyle, boxShadow: cs.boxShadow, borderColor: cs.borderColor } : null;
    })()`);
    const tabSequence = [await descriptor()];
    for (let i = 0; i < 18; i += 1) {
      await pressTab();
      tabSequence.push(await descriptor());
    }
    await pressTab(true);
    const shiftTabBack = await descriptor();
    const expectedTabs = [
      'mod-search',
      'filter-category',
      'filter-evidence',
      'filter-status',
      'review:CR-2026-0842',
      'review:CR-2026-0835',
      'review:CR-2026-0829',
      'review:CR-2026-0821',
      'review:CR-2026-0814',
      'review:CR-2026-0802',
      'review:CR-2026-0791',
      'review:CR-2026-0780',
      'open-report-detail-link',
      'evidence-inspected-chk',
      'decision-approve-btn',
      'decision-review-btn',
      'decision-reject-btn',
      'mod-notes',
      'save-note-btn',
    ];

    await check('a11y: keyboard Tab order moves logically from Search through filters, queue rows and review controls with no hidden stops, visible focus styling and Shift+Tab reversal', async () => {
      return {
        pass:
          tabSequence.length === expectedTabs.length &&
          tabSequence.join(' > ') === expectedTabs.join(' > ') &&
          shiftTabBack === 'mod-notes' &&
          Boolean(searchFocusStyle) &&
          (searchFocusStyle.outlineStyle !== 'none' ||
            (searchFocusStyle.boxShadow !== 'none' && searchFocusStyle.boxShadow !== '')),
        detail: { tabSequence, expectedTabs, shiftTabBack, searchFocusStyle },
      };
    });

    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await evalValue(`document.querySelector('#moderation-demo-chip')?.focus()`);
    await pressEnter();
    await waitFor(async () => Boolean(await dialogInfo()), 3000, 'keyboard info dialog');
    const infoA11y = await dialogInfo();
    const infoResolved = await evalValue(`(() => {
      const d = document.querySelector('[role="dialog"]');
      const title = d?.getAttribute('aria-labelledby') ? document.getElementById(d.getAttribute('aria-labelledby'))?.innerText.trim() : null;
      const desc = d?.getAttribute('aria-describedby') ? document.getElementById(d.getAttribute('aria-describedby'))?.innerText.trim() : null;
      return { title, desc, bodyOverflow: document.body.style.overflow };
    })()`);
    const infoLabel = () =>
      evalValue(
        `(() => { const el = document.activeElement; return el ? (el.getAttribute('aria-label') || el.innerText.replace(/\\\\s+/g, ' ').trim()) : null; })()`,
      );
    const infoCycle = [await infoLabel()];
    await pressTab();
    infoCycle.push(await infoLabel());
    await pressTab();
    infoCycle.push(await infoLabel());
    await pressTab(true);
    infoCycle.push(await infoLabel());
    const infoStillInside = await evalValue(`Boolean(document.querySelector('[role="dialog"]')?.contains(document.activeElement))`);
    await pressEscape();
    await waitFor(async () => !(await dialogInfo()), 3000, 'info dialog closed');
    await sleep(200);
    const infoFocusRestored = await evalValue(
      `({ id: document.activeElement?.id ?? null, bodyOverflow: document.body.style.overflow })`,
    );

    await check('a11y: the info dialog opened from the keyboard is a labelled modal that traps focus, closes on Escape, restores focus and unlocks body scroll', async () => {
      return {
        pass:
          infoA11y.title === 'About this demonstration moderation queue' &&
          infoA11y.ariaModal === 'true' &&
          infoA11y.focusInside &&
          infoResolved.title === 'About this demonstration moderation queue' &&
          infoResolved.desc ===
            'How synthetic records, moderation statuses, evidence lanes, and demo-only actions work on this screen.' &&
          infoResolved.bodyOverflow === 'hidden' &&
          infoCycle.join(' > ') === 'Close dialog > Close > Close dialog > Close' &&
          infoStillInside &&
          infoFocusRestored.id === 'moderation-demo-chip' &&
          infoFocusRestored.bodyOverflow !== 'hidden',
        detail: { infoA11y, infoResolved, infoCycle, infoStillInside, infoFocusRestored },
      };
    });

    await evalValue(`document.querySelector('#evidence-inspected-chk')?.focus()`);
    await pressSpace();
    await clickSelector('#decision-approve-btn');
    await waitFor(async () => Boolean(await dialogInfo()), 3000, 'keyboard confirm dialog');
    const confirmA11y = await dialogInfo();
    const confirmResolved = await evalValue(`(() => {
      const d = document.querySelector('[role="dialog"]');
      const title = d?.getAttribute('aria-labelledby') ? document.getElementById(d.getAttribute('aria-labelledby'))?.innerText.trim() : null;
      const desc = d?.getAttribute('aria-describedby') ? document.getElementById(d.getAttribute('aria-describedby'))?.innerText.trim() : null;
      return { title, desc };
    })()`);
    const confirmCycle = [await infoLabel()];
    await pressTab();
    confirmCycle.push(await infoLabel());
    await pressTab();
    confirmCycle.push(await infoLabel());
    await pressTab();
    confirmCycle.push(await infoLabel());
    const confirmStillInside = await evalValue(`Boolean(document.querySelector('[role="dialog"]')?.contains(document.activeElement))`);
    await pressEscape();
    await waitFor(async () => !(await dialogInfo()), 3000, 'confirm dialog closed');
    await sleep(220);
    const confirmAfter = await evalValue(`({
      activeId: document.activeElement?.id ?? null,
      demoAction: document.querySelector('#panel-demo-action')?.innerText ?? null,
      demoStatus: document.querySelector('#panel-demo-status')?.innerText ?? null,
      bodyOverflow: document.body.style.overflow,
    })`);

    await check('a11y: the confirmation dialog is labelled, starts focus on Cancel, traps Tab focus, closes on Escape without recording and restores focus to its trigger', async () => {
      return {
        pass:
          confirmA11y.title === 'Confirm Moderation Action' &&
          confirmA11y.ariaModal === 'true' &&
          confirmA11y.focusInside &&
          confirmResolved.title === 'Confirm Moderation Action' &&
          confirmResolved.desc ===
            'Apply "Approve for Community Feed" to CR-2026-0842? This is a demonstration-only action: no moderation decision is submitted, saved, or persisted, no audit record is created, and no report is published or verified.' &&
          confirmCycle.join(' > ') === 'Cancel > Confirm > Close dialog > Cancel' &&
          confirmStillInside &&
          confirmAfter.activeId === 'decision-approve-btn' &&
          confirmAfter.demoAction === null &&
          confirmAfter.demoStatus === null &&
          confirmAfter.bodyOverflow !== 'hidden',
        detail: { confirmA11y, confirmResolved, confirmCycle, confirmStillInside, confirmAfter },
      };
    });

    await setViewport(390, 844);
    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await sleep(320);
    const a11yMobile = await a11yScan();
    const mobileStructure = await evalValue(`(() => {
      const cards = Array.from(document.querySelectorAll('#moderation-cards > ul > li > article'));
      return {
        cardArticles: cards.length,
        eachCardHasButton: cards.every((c) => Boolean(c.querySelector('button[data-review-report]'))),
        eachCardHasText: cards.every((c) => c.innerText.trim().length > 20),
        cardsVisible: Boolean(document.querySelector('#moderation-cards')?.getBoundingClientRect().height),
        tableHidden: !document.querySelector('#moderation-table-wrap')?.getClientRects().length || getComputedStyle(document.querySelector('#moderation-table-wrap')).display === 'none',
        queueHeadingLevel: document.querySelector('#moderation-queue-heading')?.tagName ?? null,
        queueHeadingText: document.querySelector('#moderation-queue-heading')?.innerText.trim() ?? null,
      };
    })()`);

    await check('a11y: on mobile the card queue uses list/article structure under a real h2 heading, and the page keeps one h1, ordered headings, labelled sections and controls, unique ids and no unnamed controls', async () => {
      return {
        pass:
          a11yMobile.h1Count === 1 &&
          a11yMobile.h1[0] === 'Admin Moderation' &&
          a11yMobile.skips.length === 0 &&
          a11yMobile.dupIds.length === 0 &&
          a11yMobile.unnamed.length === 0 &&
          a11yMobile.unlabeled.length === 0 &&
          a11yMobile.tabIndexInvalid.length === 0 &&
          a11yMobile.unlabeledSections.length === 0 &&
          mobileStructure.cardArticles === 8 &&
          mobileStructure.eachCardHasButton &&
          mobileStructure.eachCardHasText &&
          mobileStructure.cardsVisible &&
          mobileStructure.tableHidden &&
          mobileStructure.queueHeadingLevel === 'H2' &&
          mobileStructure.queueHeadingText === 'Moderation Queue',
        detail: {
          h1: a11yMobile.h1,
          headings: a11yMobile.headings,
          skips: a11yMobile.skips,
          dupIds: a11yMobile.dupIds,
          unnamed: a11yMobile.unnamed,
          unlabeled: a11yMobile.unlabeled,
          sections: a11yMobile.sections,
          unlabeledSections: a11yMobile.unlabeledSections,
          mobileStructure,
        },
      };
    });

    await setViewport(1440, 900);
    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await setInputValue('#mod-search', 'zzzz-no-synthetic-match');
    await waitFor(
      async () => await evalValue(`Boolean(document.querySelector('#moderation-empty-state'))`),
      4000,
      'empty state',
    );
    const emptyA11y = await a11yScan();
    const emptyStructure = await evalValue(`(() => {
      const empty = document.querySelector('#moderation-empty-state');
      const heading = empty?.querySelector('h2');
      const reset = document.querySelector('#moderation-empty-reset-btn');
      const queue = document.querySelector('#moderation-queue');
      return {
        headingText: heading?.innerText.trim() ?? null,
        headingTag: heading?.tagName ?? null,
        resetText: reset?.innerText.trim() ?? null,
        resetHeight: reset ? Math.round(reset.getBoundingClientRect().height) : null,
        queueSectionLabel: queue?.getAttribute('aria-label') ?? null,
        countText: document.querySelector('#moderation-count-label')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
        countRole: document.querySelector('#moderation-count-label')?.getAttribute('role') ?? null,
      };
    })()`);
    await clickSelector('#moderation-empty-reset-btn');
    await waitFor(async () => (await evalValue(`document.querySelectorAll('#moderation-table-wrap tbody tr').length`)) === 8, 4000, 'empty reset');
    await gotoPath(`${MODERATION_PATH}?report=CR-2026-9999`, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    const invalidA11y = await a11yScan();
    const invalidStructure = await evalValue(`(() => {
      const n = document.querySelector('#moderation-invalid-report-notice');
      return { role: n?.getAttribute('role') ?? null, text: n?.innerText.replace(/\\s+/g, ' ').trim() ?? null };
    })()`);

    await check('a11y: the empty queue state and invalid-report notice keep valid heading order, labelled sections and status semantics with a reachable Reset control that meets touch size on mobile', async () => {
      const expectedLevels = [1, 2, 2, 3, 4, 3, 3];
      await gotoPath(`${MODERATION_PATH}?q=zzzz-no-synthetic-match`, APP_URL, MODERATION_PATH);
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('#moderation-empty-state'))`), 4000, 'mobile a11y empty state');
      await setViewport(390, 844);
      await sleep(300);
      const mobileReset = await evalValue(`(() => {
        const btn = document.querySelector('#moderation-empty-reset-btn');
        if (!btn) return null;
        const r = btn.getBoundingClientRect();
        const cs = getComputedStyle(btn);
        return {
          visible: r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden',
          width: Math.round(r.width),
          height: Math.round(r.height),
          left: Math.round(r.left),
          right: Math.round(r.right),
        };
      })()`);
      const mobileEmptyOverflow = await overflowScan();
      return {
        pass:
          emptyA11y.h1Count === 1 &&
          emptyA11y.skips.length === 0 &&
          emptyA11y.dupIds.length === 0 &&
          emptyA11y.unnamed.length === 0 &&
          emptyA11y.unlabeled.length === 0 &&
          emptyA11y.unlabeledSections.length === 0 &&
          JSON.stringify(emptyA11y.headings.map((h) => h.level)) === JSON.stringify(expectedLevels) &&
          emptyStructure.headingText === 'No synthetic reports match these filters' &&
          emptyStructure.headingTag === 'H2' &&
          emptyStructure.resetText === 'Reset filters' &&
          (emptyStructure.resetHeight ?? 0) >= 32 &&
          emptyStructure.queueSectionLabel === 'Moderation reports queue' &&
          emptyStructure.countText === 'Showing 0 of 8 synthetic reports' &&
          emptyStructure.countRole === 'status' &&
          Boolean(mobileReset) &&
          mobileReset.visible &&
          mobileReset.width >= 44 &&
          mobileReset.height >= 44 &&
          mobileReset.left >= 0 &&
          mobileReset.right <= 390 &&
          mobileEmptyOverflow.offenderCount === 0 &&
          invalidA11y.h1Count === 1 &&
          invalidA11y.skips.length === 0 &&
          invalidA11y.dupIds.length === 0 &&
          invalidA11y.unnamed.length === 0 &&
          invalidA11y.unlabeled.length === 0 &&
          invalidStructure.role === 'status' &&
          invalidStructure.text ===
            'Requested report ID was not found in the synthetic dataset: CR-2026-9999. Showing the default synthetic report instead.',
        detail: {
          emptyStructure,
          mobileReset,
          mobileEmptyOverflow,
          emptyHeadings: emptyA11y.headings,
          emptySkips: emptyA11y.skips,
          emptyDupIds: emptyA11y.dupIds,
          emptyUnlabeledSections: emptyA11y.unlabeledSections,
          invalidStructure,
          invalidHeadings: invalidA11y.headings,
        },
      };
    });

    /* ----------------------- RUNTIME / SECURITY HONESTY -------------------- */
    await setViewport(1440, 900);
    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await sleep(260);

    await check('security: moderation filters, selection, dialogs, decisions and notes trigger no fetch/XHR/beacon calls, no storage writes, and no downloads', async () => {
      const baseSpy = await readSpy();
      const baseDownloads = downloadEvents.length;
      await setInputValue('#mod-search', 'parcel');
      await waitFor(
        async () => (await evalValue(`document.querySelectorAll('#moderation-table-wrap tbody tr').length`)) === 1,
        4000,
        'security search filter',
      );
      await clickSelector('#moderation-clear-btn');
      await waitFor(
        async () => (await evalValue(`document.querySelectorAll('#moderation-table-wrap tbody tr').length`)) === 8,
        4000,
        'security clear filters',
      );
      await clickSelector('#moderation-table-wrap [data-review-report="CR-2026-0835"]');
      await waitForModeration('CR-2026-0835');
      await clickSelector('#moderation-demo-chip');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'security info dialog');
      await pressEscape();
      await waitFor(async () => !(await dialogInfo()), 3000, 'security info closed');
      await sleep(200);
      await evalValue(`document.querySelector('#evidence-inspected-chk')?.focus()`);
      await pressSpace();
      await clickSelector('#decision-approve-btn');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'security confirm dialog');
      await clickText('button', 'Confirm', { exact: true, rootSelector: '[role="dialog"]' });
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('#panel-demo-status'))`), 3000, 'security demo status');
      await setInputValue('#mod-notes', 'Synthetic browser-only check note.');
      await clickSelector('#save-note-btn');
      await waitFor(
        async () => (await evalValue(`document.querySelectorAll('#panel-audit-list li').length`)) === 4,
        3000,
        'security note saved',
      );
      await sleep(220);
      const endSpy = await readSpy();
      const endDownloads = downloadEvents.length;
      return {
        pass:
          endSpy.fetch === baseSpy.fetch &&
          endSpy.xhr === baseSpy.xhr &&
          endSpy.beacon === baseSpy.beacon &&
          JSON.stringify(endSpy.urls) === JSON.stringify(baseSpy.urls) &&
          endSpy.localStorageSnapshot === baseSpy.localStorageSnapshot &&
          endSpy.sessionStorageSnapshot === baseSpy.sessionStorageSnapshot &&
          baseSpy.localStorageKeys.join(',') === SESSION_KEY &&
          endSpy.localStorageKeys.join(',') === SESSION_KEY &&
          baseSpy.sessionStorageKeys.length === 0 &&
          endSpy.sessionStorageKeys.length === 0 &&
          endDownloads === baseDownloads,
        detail: {
          baseline: {
            fetch: baseSpy.fetch,
            xhr: baseSpy.xhr,
            beacon: baseSpy.beacon,
            localStorageKeys: baseSpy.localStorageKeys,
            sessionStorageKeys: baseSpy.sessionStorageKeys,
            downloads: baseDownloads,
          },
          after: {
            fetch: endSpy.fetch,
            xhr: endSpy.xhr,
            beacon: endSpy.beacon,
            urls: endSpy.urls,
            localStorageKeys: endSpy.localStorageKeys,
            sessionStorageKeys: endSpy.sessionStorageKeys,
            downloads: endDownloads,
          },
          storageUnchanged:
            endSpy.localStorageSnapshot === baseSpy.localStorageSnapshot &&
            endSpy.sessionStorageSnapshot === baseSpy.sessionStorageSnapshot,
        },
      };
    });

    await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
    await waitForModeration(DEFAULT_REPORT_ID);
    await sleep(240);

    await check('honesty: default, info dialog, confirmed demo action and saved note states keep clean honesty scans with no fabricated identities, timestamps, verification or AI claims', async () => {
      const clean = (scan) =>
        scan.forbiddenHits.length === 0 &&
        scan.aiHits.length === 0 &&
        scan.realtimeHits.length === 0 &&
        scan.fabricatedHits.length === 0 &&
        scan.externalNames.length === 0;
      const scanDefault = await honestyScan();
      await clickSelector('#moderation-demo-chip');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'honesty info dialog');
      const scanDialog = await honestyScan();
      await pressEscape();
      await waitFor(async () => !(await dialogInfo()), 3000, 'honesty info closed');
      await sleep(200);
      await evalValue(`document.querySelector('#evidence-inspected-chk')?.focus()`);
      await pressSpace();
      await clickSelector('#decision-approve-btn');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'honesty confirm dialog');
      const scanConfirm = await honestyScan();
      await clickText('button', 'Confirm', { exact: true, rootSelector: '[role="dialog"]' });
      await waitFor(async () => await evalValue(`Boolean(document.querySelector('#panel-demo-status'))`), 3000, 'honesty demo status');
      await sleep(200);
      const scanAction = await honestyScan();
      await setInputValue('#mod-notes', 'Synthetic demo observation only.');
      await clickSelector('#save-note-btn');
      await waitFor(
        async () => (await evalValue(`document.querySelectorAll('#panel-audit-list li').length`)) === 4,
        3000,
        'honesty note saved',
      );
      await sleep(180);
      const scanNote = await honestyScan();
      // Leave the page clean for the next checks.
      await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
      await waitForModeration(DEFAULT_REPORT_ID);
      const scans = { default: scanDefault, dialog: scanDialog, confirm: scanConfirm, action: scanAction, note: scanNote };
      return {
        pass: Object.values(scans).every(clean),
        detail: {
          clean: Object.fromEntries(Object.entries(scans).map(([key, scan]) => [key, clean(scan)])),
          hits: Object.fromEntries(
            Object.entries(scans).map(([key, scan]) => [
              key,
              {
                forbiddenHits: scan.forbiddenHits,
                aiHits: scan.aiHits,
                realtimeHits: scan.realtimeHits,
                fabricatedHits: scan.fabricatedHits,
                externalNames: scan.externalNames,
              },
            ]),
          ),
        },
      };
    });

    await check('trust: visible copy states demo-only simulation, non-persistence and the boundary between moderation, verification and external intelligence', async () => {
      await sleep(200);
      const trustTexts = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        return {
          notice: norm(document.querySelector('#moderation-demo-notice')?.innerText),
          filtersCard: norm(document.querySelector('[aria-label="Filter moderation queue"]')?.innerText),
          decision: norm(document.querySelector('[data-review-block="decision"]')?.innerText),
          notesBlock: norm(document.querySelector('[data-review-block="notes"]')?.innerText),
          auditBlock: norm(document.querySelector('[data-review-block="audit"]')?.innerText),
          demoActionPresent: Boolean(document.querySelector('#panel-demo-action')),
          badRoleCopy: /Internal Moderator View|Role Management|Moderator Admin/i.test(document.querySelector('main')?.innerText ?? ''),
        };
      })()`);
      await clickSelector('#moderation-demo-chip');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'trust info dialog');
      const infoText = (await dialogInfo()).text;
      await pressEscape();
      await waitFor(async () => !(await dialogInfo()), 3000, 'trust info closed');
      await sleep(200);
      await evalValue(`document.querySelector('#evidence-inspected-chk')?.focus()`);
      await pressSpace();
      await clickSelector('#decision-approve-btn');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'trust confirm dialog');
      const confirmText = (await dialogInfo()).description;
      await pressEscape();
      await waitFor(async () => !(await dialogInfo()), 3000, 'trust confirm closed');
      await sleep(200);
      const expectedNotice =
        'Demonstration only. All reports, moderation statuses, evidence summaries, and actions on this screen are synthetic frontend fixtures. No real moderation action is submitted, saved, or persisted; no moderator identity, audit log, or external intelligence check exists.';
      const infoPhrases = [
        'Synthetic records only',
        'Moderation status is not verification',
        'never promote a community report to verified Threat Intelligence',
        'External intelligence is not queried or connected',
        'Nothing is submitted, saved, published, persisted, or logged.',
        'There are no moderator identities, timestamps, escalation records, or automated PII passes.',
        'not a guarantee of complete anonymisation',
        'No real admin authentication or role-based access control exists.',
      ];
      const missingInfo = infoPhrases.filter((phrase) => !infoText.includes(phrase));
      const confirmSuffix =
        'This is a demonstration-only action: no moderation decision is submitted, saved, or persisted, no audit record is created, and no report is published or verified.';
      return {
        pass:
          trustTexts.notice === expectedNotice &&
          trustTexts.filtersCard.includes(
            'approving a community report does not automatically promote it to verified Threat Intelligence.',
          ) &&
          trustTexts.filtersCard.includes(
            'Evidence status is demo-derived from synthetic fixture fields; it is not a real evidence assessment.',
          ) &&
          trustTexts.decision.includes('No action here is submitted, saved, or published.') &&
          trustTexts.decision.includes('never happens automatically') &&
          trustTexts.notesBlock.includes('Local demo only — not saved, submitted, or visible to anyone.') &&
          trustTexts.auditBlock.includes(
            'No real audit log exists. Entries describe the synthetic fixture and local demo actions only.',
          ) &&
          trustTexts.demoActionPresent === false &&
          trustTexts.badRoleCopy === false &&
          confirmText.includes(confirmSuffix) &&
          missingInfo.length === 0,
        detail: {
          notice: trustTexts.notice,
          decision: trustTexts.decision,
          notesBlock: trustTexts.notesBlock,
          auditBlock: trustTexts.auditBlock,
          demoActionPresent: trustTexts.demoActionPresent,
          badRoleCopy: trustTexts.badRoleCopy,
          confirmText,
          missingInfo,
        },
      };
    });

    await check('security: Phase 17 source files contain no network, storage, clock/random, console or raw-HTML APIs and no fabricated Stitch literals or forbidden risk labels', async () => {
      const files = [
        'src/pages/AdminModerationPage.tsx',
        'src/data/demoAdminModeration.ts',
        'src/features/admin-moderation/AdminModerationBadges.tsx',
        'src/features/admin-moderation/AdminModerationFilters.tsx',
        'src/features/admin-moderation/AdminModerationHeader.tsx',
        'src/features/admin-moderation/AdminModerationInfoDialog.tsx',
        'src/features/admin-moderation/AdminModerationNotice.tsx',
        'src/features/admin-moderation/AdminModerationQueue.tsx',
        'src/features/admin-moderation/AdminModerationReviewPanel.tsx',
        'src/features/admin-moderation/AdminModerationSummary.tsx',
      ];
      const forbiddenPatterns = [
        ['network fetch', /\bfetch\s*\(/],
        ['network axios', /\baxios\b/i],
        ['network XHR', /XMLHttpRequest/],
        ['network WebSocket', /WebSocket/],
        ['network EventSource', /EventSource/],
        ['network beacon', /sendBeacon/],
        ['storage localStorage', /localStorage/],
        ['storage sessionStorage', /sessionStorage/],
        ['storage cookie', /document\.cookie/],
        ['storage indexedDB', /indexedDB/],
        ['clock new Date', /new\s+Date\b/],
        ['clock Date.now', /Date\.now\b/],
        ['random Math.random', /Math\.random\b/],
        ['timer setTimeout', /\bsetTimeout\s*\(/],
        ['timer setInterval', /\bsetInterval\s*\(/],
        ['console call', /\bconsole\./],
        ['raw HTML injection', /dangerouslySetInnerHTML|\.innerHTML\b|document\.write\b/],
        ['dynamic eval', /\beval\s*\(|new\s+Function\b/],
        ['fabricated report ID', /CR-2026-0841/],
        ['fabricated moderator identity', /Ananya Kulkarni/],
        ['fabricated domain', /careers-onboarding-desk/],
        ['fabricated amount', /\$35\b/],
        ['fabricated queue/AI label', /Analyst Queue|Automated Pre-Check|Preliminary Pattern Match|Elevated Pattern Similarity/],
        ['fabricated claim', /EXIF|Automated PII redaction pass|independently verified|confirmed fraud|verified fraud|proven fraud|\bsuccessfully\b/i],
        ['fabricated authority', /CERT-In|\bRBI\b|\bNPCI\b|Cyber Crime Portal|\bMinistry\b/],
        ['fabricated timestamp', /\b\d{2}:\d{2}\b|\bUTC\b/],
        ['fabricated role view', /Internal Moderator View/],
        ['forbidden risk label', /\bSafe\b|\bNo Risk\b|\bVerified Safe\b|\bLow Risk\b/],
      ];
      const matches = [];
      let reuseOk = false;
      for (const file of files) {
        const source = await readFile(path.join(ROOT, file), 'utf8');
        if (file.endsWith('demoAdminModeration.ts')) {
          reuseOk =
            source.includes("from '@/data/demoCommunityReports'") &&
            source.includes("from '@/lib/redaction'");
        }
        const stripped = source
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/(^|[^:])\/\/[^\n]*/g, '$1');
        for (const [label, pattern] of forbiddenPatterns) {
          const match = stripped.match(pattern);
          if (match) matches.push({ file, label, match: match[0].slice(0, 80) });
        }
      }
      const pageSource = await readFile(path.join(ROOT, 'src/pages/AdminModerationPage.tsx'), 'utf8');
      const reusesFixtures =
        pageSource.includes("from '@/data/demoCommunityReports'") &&
        pageSource.includes('getCommunityReport') &&
        pageSource.includes('communityReports') &&
        !pageSource.includes('const demoReports');
      return {
        pass: files.length === 10 && matches.length === 0 && reuseOk && reusesFixtures,
        detail: { scannedFiles: files.length, matches, reuseOk, reusesFixtures },
      };
    });

    await check('runtime: the moderation page exposes only working, honestly labelled controls with no placeholder navigation, TODO copy or fabricated internal-role controls', async () => {
      await gotoPath(MODERATION_PATH, APP_URL, MODERATION_PATH);
      await waitForModeration(DEFAULT_REPORT_ID);
      await sleep(240);
      const controlState = await evalValue(`(() => {
        const norm = (v) => (v || '').replace(/\\s+/g, ' ').trim();
        const main = document.querySelector('main');
        const visible = (el) => {
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
        };
        const anchors = Array.from(main.querySelectorAll('a[href]')).map((a) => ({
          href: a.getAttribute('href'),
          text: norm(a.innerText).slice(0, 40),
          visible: visible(a),
        }));
        const buttons = Array.from(main.querySelectorAll('button')).filter(visible).map((b) => ({
          id: b.id || null,
          review: b.getAttribute('data-review-report'),
          text: norm(b.innerText).slice(0, 48),
        }));
        const text = main.innerText;
        return {
          anchors,
          badAnchors: anchors.filter((a) => !a.href || a.href === '#' || a.href.startsWith('javascript:') || !a.href.startsWith('/')),
          buttons,
          todoHits: /\\bTODO\\b|coming soon|not implemented|placeholder page/i.test(text),
          placeholderEl: Boolean(document.querySelector('#placeholder-page')),
          badRoleControls: /Internal Moderator View|Role Management|Moderator Admin/i.test(text),
          emptyResetVisible: Boolean(document.querySelector('#moderation-empty-reset-btn')),
        };
      })()`);
      const knownIds = new Set([
        'moderation-demo-chip',
        'decision-approve-btn',
        'decision-review-btn',
        'decision-reject-btn',
        'save-note-btn',
      ]);
      const unknownButtons = controlState.buttons.filter(
        (b) => !b.review && !knownIds.has(b.id),
      );
      await clickSelector('#moderation-demo-chip');
      await waitFor(async () => Boolean(await dialogInfo()), 3000, 'dead-control info dialog');
      const dialogButtons = await evalValue(`(() => {
        const d = document.querySelector('[role="dialog"]');
        return Array.from(d?.querySelectorAll('button') ?? []).map((b) => ({
          id: b.id || null,
          label: b.getAttribute('aria-label'),
          text: (b.innerText || '').replace(/\\s+/g, ' ').trim(),
        }));
      })()`);
      await pressEscape();
      await waitFor(async () => !(await dialogInfo()), 3000, 'dead-control info closed');
      return {
        pass:
          controlState.anchors.length === 4 &&
          controlState.badAnchors.length === 0 &&
          controlState.buttons.length === 13 &&
          controlState.buttons.filter((b) => b.review).length === 8 &&
          unknownButtons.length === 0 &&
          controlState.todoHits === false &&
          controlState.placeholderEl === false &&
          controlState.badRoleControls === false &&
          controlState.emptyResetVisible === false &&
          dialogButtons.length === 2 &&
          dialogButtons.some((b) => b.label === 'Close dialog') &&
          dialogButtons.some((b) => b.text === 'Close'),
        detail: {
          anchors: controlState.anchors,
          badAnchors: controlState.badAnchors,
          buttons: controlState.buttons,
          unknownButtons,
          todoHits: controlState.todoHits,
          placeholderEl: controlState.placeholderEl,
          badRoleControls: controlState.badRoleControls,
          dialogButtons,
        },
      };
    });

    /* ====================================================================== */
    /* PRODUCTION PREVIEW                                                     */
    /* ====================================================================== */
    await setViewport(1440, 900);
    await check('production preview: deep-linked /admin/moderation renders fixture CR-2026-0835 with fixture-derived data, demo labels, redacted PII, valid a11y scan, clean honesty scan and no overflow', async () => {
      await gotoPath('/login', PROD_URL, '/login');
      await clearStorage();
      await seedSession();
      await gotoPath(`${MODERATION_PATH}?report=CR-2026-0835`, PROD_URL, MODERATION_PATH);
      await waitForModeration('CR-2026-0835');
      await sleep(260);
      const snap = await moderationSnapshot();
      const a11y = await a11yScan();
      const pii = await rawPiiScan();
      const scan = await honestyScan();
      const overflow = await overflowScan();
      const layout = await viewportLayout();
      await screenshot('production-preview.png', { full: true });
      return {
        pass:
          snap.pathname === MODERATION_PATH &&
          snap.title.startsWith('Admin Moderation') &&
          snap.h1 === 'Admin Moderation' &&
          snap.description === EXPECTED_PAGE_DESCRIPTION &&
          snap.chips[0] === EXPECTED_DEMO_CHIP &&
          snap.snapshot.startsWith('Synthetic snapshot') &&
          snap.snapshot.endsWith('8 fixture records') &&
          snap.stats.pending.value === '3' &&
          snap.stats.underReview.value === '2' &&
          snap.stats.corroborated.value === '2' &&
          snap.stats.rejected.value === '1' &&
          snap.rows.length === 8 &&
          snap.review.id === 'CR-2026-0835' &&
          snap.review.status === 'Corroborated' &&
          snap.review.statusAria === 'Fixture moderation status: Corroborated' &&
          snap.review.openDetailHref === '/community-reports/CR-2026-0835' &&
          snap.review.lanes.length === 4 &&
          snap.rows.every((r) => r.selected === (r.id === 'CR-2026-0835')) &&
          snap.sidebar.current === 'page' &&
          snap.sidebar.active &&
          !snap.hasPlaceholder &&
          !snap.dialogOpen &&
          a11y.h1Count === 1 &&
          a11y.skips.length === 0 &&
          a11y.dupIds.length === 0 &&
          a11y.unnamed.length === 0 &&
          a11y.unlabeled.length === 0 &&
          a11y.tabIndexInvalid.length === 0 &&
          a11y.unlabeledSections.length === 0 &&
          a11y.focusRule &&
          pii.emailHits.length === 0 &&
          pii.rawPhoneHits.length === 0 &&
          pii.longDigitHits.length === 0 &&
          pii.rawDomainHits.length === 0 &&
          pii.queryTokenHits.length === 0 &&
          pii.queryMarkHits === false &&
          pii.reviewHtmlEmailHits.length === 0 &&
          pii.reviewHtmlRawDomainHits.length === 0 &&
          pii.defangedHosts.includes('parcel-fee-redelivery[.]com') &&
          scan.forbiddenHits.length === 0 &&
          scan.aiHits.length === 0 &&
          scan.realtimeHits.length === 0 &&
          scan.fabricatedHits.length === 0 &&
          scan.externalNames.length === 0 &&
          overflow.docScrollWidth <= 1440 &&
          overflow.offenderCount === 0 &&
          layout.summaryColumns === 4 &&
          layout.tableVisible &&
          !layout.cardsVisible &&
          layout.sidebarInView &&
          !layout.hasHorizontalScroll,
        detail: {
          pathname: snap.pathname,
          title: snap.title,
          h1: snap.h1,
          descriptionMatches: snap.description === EXPECTED_PAGE_DESCRIPTION,
          snapshot: snap.snapshot,
          stats: snap.stats,
          rows: snap.rows.map((r) => `${r.id}:${r.status}`),
          panel: {
            id: snap.review.id,
            status: snap.review.status,
            statusAria: snap.review.statusAria,
            openDetailHref: snap.review.openDetailHref,
            lanes: snap.review.lanes.map((l) => l.label),
            maskedIndicators: snap.review.maskedIndicators,
          },
          sidebar: snap.sidebar,
          a11y: {
            h1Count: a11y.h1Count,
            skips: a11y.skips,
            dupIds: a11y.dupIds,
            unnamed: a11y.unnamed,
            unlabeled: a11y.unlabeled,
            unlabeledSections: a11y.unlabeledSections,
            focusRule: a11y.focusRule,
          },
          pii: {
            emailHits: pii.emailHits,
            rawPhoneHits: pii.rawPhoneHits,
            longDigitHits: pii.longDigitHits,
            rawDomainHits: pii.rawDomainHits,
            queryTokenHits: pii.queryTokenHits,
            queryMarkHits: pii.queryMarkHits,
            reviewHtmlEmailHits: pii.reviewHtmlEmailHits,
            reviewHtmlRawDomainHits: pii.reviewHtmlRawDomainHits,
            defangedHosts: pii.defangedHosts,
          },
          scan,
          overflow,
          layout: {
            summaryColumns: layout.summaryColumns,
            tableVisible: layout.tableVisible,
            cardsVisible: layout.cardsVisible,
            sidebarInView: layout.sidebarInView,
            hasHorizontalScroll: layout.hasHorizontalScroll,
          },
        },
      };
    });

    /* ------------------------- RUNTIME CONSOLE ---------------------------- */
    await check('runtime: no uncaught exceptions or unexpected console errors occurred during verification', async () => {
      const ignored = (entry) =>
        entry.includes('vite') ||
        entry.includes('React DevTools') ||
        entry.includes('font-weight:bold');
      const errors = results.consoleErrors.filter((entry) => !ignored(entry));
      return {
        pass: errors.length === 0 && downloadEvents.length === 0,
        detail: {
          errors: errors.slice(0, 10),
          rawCount: results.consoleErrors.length,
          warningCount: results.consoleWarnings.length,
          warnings: results.consoleWarnings.slice(0, 8),
          downloads: downloadEvents,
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
  console.log(`\nReport written: ${path.join('docs', 'verification', 'phase-17', 'report.json')}`);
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
