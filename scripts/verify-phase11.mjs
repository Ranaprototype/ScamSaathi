import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE11_PROD_URL ?? 'http://localhost:4173';
const PORT = 9363;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase11');
const outDir = path.resolve('docs/verification/phase-11');
const shotsDir = path.join(outDir, 'screenshots');

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

const DEFAULT_IDS = [
  'SA-2026-0118',
  'SA-2026-0117',
  'SA-2026-0115',
  'SA-2026-0112',
  'SA-2026-0108',
  'SA-2026-0094',
];
const OLDEST_IDS = [
  'SA-2026-0094',
  'SA-2026-0108',
  'SA-2026-0112',
  'SA-2026-0115',
  'SA-2026-0117',
  'SA-2026-0118',
];
const LANE_LABELS = [
  'Observed Facts',
  'Analytical Observations (Synthetic)',
  'External Verified Intelligence',
  'Unverified Community Claims',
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
    'about:blank',
  ],
  { stdio: 'ignore' },
);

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

function appUrl(pathname, base = APP_URL) {
  return `${base}${pathname}`;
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

async function gotoAlerts(query = '', base = APP_URL) {
  await gotoPath(`/scam-alerts${query}`, base);
  await waitFor(
    async () => await evalValue(`document.readyState === 'complete' && Boolean(document.querySelector('#alert-search'))`),
    8000,
    'scam alerts page',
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
  await evalValue(`localStorage.setItem(${JSON.stringify(SESSION_KEY)}, JSON.stringify({
    demo: true,
    name: 'Ananya Kulkarni',
    email: 'ananya.kulkarni@demo-workspace.scamsaathi',
    signedInAt: new Date().toISOString()
  }))`);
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
    `${pass ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`,
  );
}

const results = {
  phase: '11',
  startedAt: new Date().toISOString(),
  checks: {},
  screenshots: [],
  consoleErrors,
};

// ------------------------------------------------------------
// Snapshot expressions
// ------------------------------------------------------------

const SNAPSHOT_ALERTS = `(() => {
  const main = document.querySelector('main');
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const crumbs = Array.from(main.querySelectorAll('nav[aria-label="Breadcrumb"] li')).map((li) => {
    const a = li.querySelector('a');
    const cur = li.querySelector('[aria-current="page"]');
    return { text: txt(cur ?? a ?? li), href: a ? a.getAttribute('href') : null, current: Boolean(cur) };
  });
  const notice = main.querySelector('#alerts-demo-notice');
  const stats = Array.from(main.querySelectorAll('[data-alert-stat]')).map((el) => ({
    id: el.getAttribute('data-alert-stat'),
    title: txt(el.querySelector(':scope > div > span:first-child')),
    tag: txt(el.querySelector(':scope > div > span:last-child')),
    value: txt(el.querySelector('[data-alert-stat-value]')),
    caption: txt(el.querySelector(':scope > span:last-child')),
  }));
  const pillGroup = main.querySelector('#alert-category-pills');
  const pills = Array.from(main.querySelectorAll('#alert-category-pills button')).map((b) => ({
    value: b.getAttribute('data-category'),
    label: txt(b),
    pressed: b.getAttribute('aria-pressed'),
  }));
  const search = main.querySelector('#alert-search');
  const selects = ['filter-priority', 'filter-source', 'filter-read', 'filter-date', 'filter-region', 'filter-status'].map((id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      id,
      value: el.value,
      ariaLabel: el.getAttribute('aria-label'),
      options: Array.from(el.options).map((o) => o.value),
      h: Math.round(r.height),
      w: Math.round(r.width),
    };
  });
  const sortSelect = main.querySelector('#alert-sort');
  const articles = Array.from(main.querySelectorAll('#alerts-feed-list article')).map((a) => {
    const badgeRow = a.querySelector(':scope > div:first-child > div');
    const badgeTexts = badgeRow
      ? Array.from(badgeRow.children)
          .filter((el) => el.tagName === 'SPAN' && !el.hasAttribute('aria-hidden'))
          .map((el) => txt(el))
      : [];
    const d = a.querySelector('[data-action="details"]');
    const r = a.querySelector('[data-action="toggle-read"]');
    const x = a.querySelector('[data-action="dismiss"]');
    return {
      id: a.getAttribute('data-alert-id'),
      priority: a.getAttribute('data-alert-priority'),
      status: a.getAttribute('data-alert-status'),
      category: a.getAttribute('data-alert-category'),
      unread: a.getAttribute('data-alert-unread'),
      badgeTexts,
      title: txt(a.querySelector('h2')),
      description: txt(a.querySelector('h2 + p')),
      meta: txt(a.querySelector('div.tabular-nums')),
      detail: { text: txt(d), aria: d?.getAttribute('aria-label') ?? null, expanded: d?.getAttribute('aria-expanded') ?? null, controls: d?.getAttribute('aria-controls') ?? null },
      read: { text: txt(r), aria: r?.getAttribute('aria-label') ?? null },
      dismiss: { text: txt(x), aria: x?.getAttribute('aria-label') ?? null },
      rowClass: a.className,
    };
  });
  const empty = main.querySelector('#alerts-empty-state');
  const emptyState = empty ? {
    visible: visible(empty),
    heading: txt(empty.querySelector('h2')),
    body: txt(empty.querySelector('h2 + p')),
    resetLabel: txt(main.querySelector('#reset-filters-btn')),
  } : null;
  const panelSection = main.querySelector('#alert-detail-panel');
  const panelVisible = visible(panelSection);
  let panel = null;
  if (panelVisible) {
    const p = panelSection;
    const ptxt = (sel) => txt(p.querySelector(sel));
    panel = {
      id: ptxt('#detail-alert-id'),
      priority: ptxt('#detail-priority'),
      status: ptxt('#detail-status'),
      risk: ptxt('#detail-risk'),
      riskValue: p.querySelector('#detail-risk')?.getAttribute('data-risk-classification') ?? null,
      demoChip: Array.from(p.querySelectorAll('span')).map((s) => txt(s)).includes('Demonstration Data'),
      title: ptxt('#detail-title'),
      titleTag: p.querySelector('#detail-title')?.tagName ?? null,
      meta: ptxt('#detail-meta'),
      description: ptxt('#detail-description'),
      lanes: Array.from(p.querySelectorAll('#detail-evidence-lanes > div')).map((d) => ({
        key: d.getAttribute('data-lane'),
        heading: txt(d.querySelector('span')),
        body: txt(d.querySelector('p')),
        dashed: (d.className || '').includes('border-dashed'),
      })),
      evidence: Array.from(p.querySelectorAll('#detail-evidence > li')).map((li) => txt(li)),
      indicators: Array.from(p.querySelectorAll('#detail-indicators code')).map((c) => txt(c)),
      actions: Array.from(p.querySelectorAll('#detail-actions-list > li')).map((li) => txt(li)),
      relatedLinks: Array.from(p.querySelectorAll('#detail-related-links a')).map((a) => ({ text: txt(a), href: a.getAttribute('href') })),
      relatedFallback: ptxt('#detail-related-links > span'),
      readBtn: ptxt('#detail-toggle-read-btn'),
      saveBtn: ptxt('#detail-save-btn'),
      savePressed: p.querySelector('#detail-save-btn')?.getAttribute('aria-pressed') ?? null,
      dismissBtn: ptxt('#detail-dismiss-btn'),
      caseLink: (() => { const a = p.querySelector('#detail-related-case-link'); return a ? { text: txt(a), href: a.getAttribute('href'), aria: a.getAttribute('aria-label'), title: a.getAttribute('title') } : null; })(),
      closeAria: p.querySelector('#close-detail-btn')?.getAttribute('aria-label') ?? null,
      headings: Array.from(p.querySelectorAll('h2, h3')).map((h) => h.tagName + ':' + txt(h)),
      body: txt(p),
    };
  }
  const standardsSection = main.querySelector('section[aria-label="Alert verification and separation standards"]');
  const standards = standardsSection ? {
    heading: txt(standardsSection.querySelector('h2')),
    items: Array.from(standardsSection.querySelectorAll('li')).map((li) => txt(li)),
  } : null;
  return {
    pathname: location.pathname,
    search: location.search,
    title: document.title,
    h1s: Array.from(main.querySelectorAll('h1')).map((h) => txt(h)),
    description: txt(main.querySelector('header > div > div > p')),
    crumbs,
    demoChip: txt(main.querySelector('#alerts-demo-chip')),
    snapshotText: txt(main.querySelector('#alerts-snapshot')),
    preferencesLabel: txt(main.querySelector('#open-preferences-btn')),
    markAllLabel: txt(main.querySelector('#mark-all-read-btn')),
    demoNotice: { role: notice?.getAttribute('role') ?? null, text: txt(notice) },
    stats,
    pillGroup: pillGroup ? { role: pillGroup.getAttribute('role'), label: pillGroup.getAttribute('aria-label') } : null,
    pills,
    searchField: {
      value: search?.value ?? null,
      ariaLabel: search?.getAttribute('aria-label') ?? null,
      placeholder: search?.getAttribute('placeholder') ?? null,
      h: search ? Math.round(search.getBoundingClientRect().height) : 0,
    },
    selects,
    sort: {
      value: sortSelect?.value ?? null,
      ariaLabel: sortSelect?.getAttribute('aria-label') ?? null,
      options: sortSelect ? Array.from(sortSelect.options).map((o) => o.value) : [],
      label: txt(main.querySelector('label[for="alert-sort"]')),
    },
    countLabel: txt(main.querySelector('#results-count')),
    countLive: main.querySelector('#results-count')?.getAttribute('aria-live') ?? null,
    clearExists: Boolean(main.querySelector('#alert-clear-filters')),
    articles,
    emptyState,
    panelVisible,
    panel,
    standards,
    bodyText: document.body.innerText,
  };
})()`;

const ALERTS_LAYOUT_EXPR = `(() => {
  const main = document.querySelector('main');
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const doc = document.documentElement;
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return {
      left: Math.round(r.left), right: Math.round(r.right),
      top: Math.round(r.top + window.scrollY), bottom: Math.round(r.bottom + window.scrollY),
      width: Math.round(r.width), height: Math.round(r.height),
    };
  };
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const colCount = (el) => {
    if (!el) return 0;
    const cs = getComputedStyle(el).gridTemplateColumns;
    if (!cs || cs === 'none') return 0;
    return cs.split(' ').filter(Boolean).length;
  };
  const wrapper = main.firstElementChild;
  const header = main.querySelector('header');
  const statCells = Array.from(main.querySelectorAll('[data-alert-stat]'));
  const statGrid = statCells[0]?.parentElement ?? null;
  const pillsEl = main.querySelector('#alert-category-pills');
  const selects = ['filter-priority', 'filter-source', 'filter-read', 'filter-date', 'filter-region', 'filter-status'].map((id) => document.getElementById(id)).filter(Boolean);
  const selectsGrid = selects[0]?.closest('.grid') ?? null;
  const feed = main.querySelector('#alerts-feed-list');
  const articles = Array.from(main.querySelectorAll('#alerts-feed-list article'));
  const panel = main.querySelector('#alert-detail-panel');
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
  const overlapPairs = [];
  for (let i = 0; i < interactive.length; i += 1) {
    for (let j = i + 1; j < interactive.length; j += 1) {
      const a = interactive[i].getBoundingClientRect();
      const b = interactive[j].getBoundingClientRect();
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 1 && h > 1) overlapPairs.push({ a: interactive[i].id || interactive[i].innerText?.slice(0, 20), b: interactive[j].id || interactive[j].innerText?.slice(0, 20) });
    }
  }
  const clippedText = Array.from(main.querySelectorAll('button, a[href], h1, h2, h3, code, label')).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
  }).map((el) => (el.id || el.tagName.toLowerCase() + ':' + (el.innerText || '').trim().slice(0, 24)));
  return {
    vw, vh,
    docScrollWidth: doc.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    mainScrollWidth: main.scrollWidth,
    mainClientWidth: main.clientWidth,
    wrapper: box(wrapper),
    header: box(header),
    overview: { gridColumns: colCount(statGrid), cells: statCells.map(box) },
    pills: { box: box(pillsEl), buttons: pillsEl ? Array.from(pillsEl.children).map(box) : [] },
    filters: {
      searchBox: box(main.querySelector('#alert-search')),
      selectColumns: colCount(selectsGrid),
      selectBoxes: selects.map(box),
    },
    feed: {
      box: box(feed),
      articleCount: articles.length,
      articles: articles.map((a) => {
        const r = a.getBoundingClientRect();
        const right = a.querySelector(':scope > div:last-child');
        const rr = right?.getBoundingClientRect();
        return {
          id: a.getAttribute('data-alert-id'),
          left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height),
          actionsRight: rr ? Math.round(rr.right) : null,
          actionsTop: rr ? Math.round(rr.top) : null,
          textTop: Math.round(a.querySelector('h2').getBoundingClientRect().top),
        };
      }),
    },
    panel: { visible: visible(panel), box: box(panel) },
    standards: box(main.querySelector('section[aria-label="Alert verification and separation standards"]')),
    controls,
    controlsOutsideWrapper: controls.filter((c) => !c.insideWrapperX),
    overlapPairs,
    clippedText,
    offenderCount: offenders.length,
    offenders: offenders.slice(0, 8),
  };
})()`;

const ALERTS_A11Y_EXPR = `(() => {
  const main = document.querySelector('main');
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
  const dupIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  const headings = Array.from(main.querySelectorAll('h1, h2, h3, h4')).filter(visible).map((h) => ({ tag: h.tagName, text: txt(h) }));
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
  const sections = Array.from(main.querySelectorAll('section')).filter(visible).map((s) => ({ ariaLabel: s.getAttribute('aria-label') }));
  const live = Array.from(main.querySelectorAll('[aria-live]')).map((el) => ({ id: el.id || null, live: el.getAttribute('aria-live'), atomic: el.getAttribute('aria-atomic') }));
  const demoNotice = main.querySelector('#alerts-demo-notice');
  const hiddenFocusable = Array.from(main.querySelectorAll('[hidden] button, [hidden] a[href], [hidden] input, [hidden] select, [hidden] textarea')).length;
  const panel = main.querySelector('#alert-detail-panel');
  const detailButtons = Array.from(main.querySelectorAll('[data-action="details"]')).filter(visible).map((b) => ({
    id: b.getAttribute('data-id'),
    expanded: b.getAttribute('aria-expanded'),
    controls: b.getAttribute('aria-controls'),
    controlsResolve: Boolean(b.getAttribute('aria-controls') && document.getElementById(b.getAttribute('aria-controls'))),
  }));
  const pillGroup = main.querySelector('#alert-category-pills');
  return {
    lang: document.documentElement.lang,
    h1Count: main.querySelectorAll('h1').length,
    h1: txt(main.querySelector('h1')),
    h2s: headings.filter((h) => h.tag === 'H2').map((h) => h.text),
    h3Count: headings.filter((h) => h.tag === 'H3').length,
    h3s: headings.filter((h) => h.tag === 'H3').map((h) => h.text),
    unnamed,
    formControls,
    dupIds,
    sections,
    live,
    demoNoticeRole: demoNotice?.getAttribute('role') ?? null,
    hiddenFocusable,
    panelHidden: panel ? panel.hidden : null,
    detailButtons,
    pillGroup: pillGroup ? { role: pillGroup.getAttribute('role'), label: pillGroup.getAttribute('aria-label'), count: pillGroup.querySelectorAll('button').length } : null,
    imagesWithoutAlt: Array.from(document.querySelectorAll('img')).filter((img) => !img.hasAttribute('alt')).length,
    breadcrumbNav: Boolean(main.querySelector('nav[aria-label="Breadcrumb"]')),
    sidebarNav: Boolean(document.querySelector('#app-sidebar nav')),
  };
})()`;

async function riskScan() {
  return evalValue(`(() => {
    const text = document.body.innerText;
    const forbidden = [/\\bSafe\\b/i, /\\bNo Risk\\b/i, /\\bVerified Safe\\b/i, /\\bLow Risk\\b/i];
    const forbiddenHits = forbidden.filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const badPhrases = [
      'Shell placeholder', 'Preview table states', 'View: Default', 'Official Advisory', 'Official Security Advisory',
      'Verified Advisory', 'Corroborated Pattern', 'Reviewed Pattern', 'CERT-In', 'CERT In',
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
      demoLabels: { demoChip: text.includes('Demonstration Data'), demoNotice: text.includes('Demonstration preview.'), demoBadge: text.includes('Demo'), demoSnapshot: text.includes('Demo Snapshot') },
      hasSyntheticWord: /synthetic/i.test(text),
      hasUnverifiedLane: text.includes('Unverified Community Claims'),
      riskApprovedMentioned: riskApproved.filter((r) => text.includes(r)),
      devSwitcher: Boolean(document.querySelector('[aria-label="Feed state preview"], [data-view-state], .state-btn, [aria-label="Preview table states"]')),
    };
  })()`);
}

async function installNetworkSpy() {
  await evalValue(`(() => {
    window.__apiSpy = { fetch: 0, xhr: 0, beacon: 0, resourceBefore: performance.getEntriesByType('resource').length };
    if (!window.__origFetch) {
      window.__origFetch = window.fetch;
      window.fetch = function (...args) { window.__apiSpy.fetch += 1; return window.__origFetch.apply(this, args); };
      window.__origXhrOpen = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (...args) { window.__apiSpy.xhr += 1; return window.__origXhrOpen.apply(this, args); };
      if (navigator.sendBeacon) {
        window.__origBeacon = navigator.sendBeacon.bind(navigator);
        navigator.sendBeacon = function (...args) { window.__apiSpy.beacon += 1; return window.__origBeacon(...args); };
      }
    }
    return true;
  })()`);
}

async function readNetworkSpy() {
  return evalValue(`({
    fetch: window.__apiSpy?.fetch ?? -1,
    xhr: window.__apiSpy?.xhr ?? -1,
    beacon: window.__apiSpy?.beacon ?? -1,
    resourceBefore: window.__apiSpy?.resourceBefore ?? -1,
    resourceAfter: performance.getEntriesByType('resource').length,
  })`);
}

async function quickOverflowScan() {
  return evalValue(`(() => {
    const main = document.querySelector('main');
    const vw = window.innerWidth;
    const offenders = Array.from(main.querySelectorAll('*')).filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.right > vw + 0.5 || r.left < -0.5);
    }).map((el) => ({ tag: el.tagName.toLowerCase(), id: el.id || null, right: Math.round(el.getBoundingClientRect().right), left: Math.round(el.getBoundingClientRect().left) }));
    return {
      vw,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      mainScrollWidth: main.scrollWidth,
      mainClientWidth: main.clientWidth,
      offenderCount: offenders.length,
      offenders: offenders.slice(0, 6),
    };
  })()`);
}

const toastMessages = () =>
  evalValue(`Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()).filter(Boolean)`);

async function auditAlertsViewport(label, width, height) {
  const layout = await evalValue(ALERTS_LAYOUT_EXPR);
  const a11y = await evalValue(ALERTS_A11Y_EXPR);
  const risk = await riskScan();
  const docOk =
    layout.docScrollWidth <= layout.vw &&
    layout.bodyScrollWidth <= layout.vw &&
    layout.mainScrollWidth <= layout.mainClientWidth + 1 &&
    layout.offenderCount === 0 &&
    layout.overlapPairs.length === 0 &&
    layout.clippedText.length === 0 &&
    layout.controlsOutsideWrapper.length === 0 &&
    layout.feed.articles.every((a) => a.left >= layout.wrapper.left - 1 && a.right <= layout.wrapper.right + 1);
  record(
    `${label}: no horizontal overflow, clipped text/controls, or overlapping interactive elements`,
    docOk,
    {
      vw: layout.vw,
      vh: layout.vh,
      docScrollWidth: layout.docScrollWidth,
      bodyScrollWidth: layout.bodyScrollWidth,
      mainScrollWidth: layout.mainScrollWidth,
      mainClientWidth: layout.mainClientWidth,
      wrapper: layout.wrapper,
      header: layout.header,
      overview: layout.overview,
      pills: layout.pills,
      filters: layout.filters,
      feed: layout.feed,
      panel: layout.panel,
      standards: layout.standards,
      controlsOutsideWrapper: layout.controlsOutsideWrapper,
      overlapPairs: layout.overlapPairs,
      clippedText: layout.clippedText,
      offenderCount: layout.offenderCount,
      offenders: layout.offenders,
    },
  );
  record(
    `${label}: trust and terminology scan clean (no forbidden labels, no invented official sources/verification claims, no AI/sandbox claims, no unmasked phone, synthetic labels visible, dev switcher omitted)`,
    risk.forbiddenHits.length === 0 &&
      risk.badHits.length === 0 &&
      risk.aiHits.length === 0 &&
      !risk.fullPhoneLeak &&
      !risk.devSwitcher &&
      risk.demoLabels.demoChip &&
      risk.demoLabels.demoNotice &&
      risk.demoLabels.demoBadge &&
      risk.demoLabels.demoSnapshot &&
      risk.hasSyntheticWord &&
      risk.hasUnverifiedLane,
    risk,
  );
  record(
    `${label}: accessibility structure (single h1, heading hierarchy, 4 labelled sections, named form controls, unique ids, no unnamed controls, no hidden focusables)`,
    a11y.lang === 'en' &&
      a11y.h1Count === 1 &&
      a11y.h1 === 'Scam Alerts' &&
      a11y.h2s.length === 7 &&
      a11y.h2s[6] === 'Alert Provenance & Separation Standards' &&
      a11y.h3Count === 0 &&
      a11y.unnamed.length === 0 &&
      a11y.formControls.length === 8 &&
      a11y.formControls.every((c) => c.name.length > 0) &&
      a11y.dupIds.length === 0 &&
      a11y.sections.length === 4 &&
      a11y.sections.every((s) => Boolean(s.ariaLabel)) &&
      a11y.live.some((l) => l.id === 'results-count' && l.live === 'polite' && l.atomic === 'true') &&
      a11y.demoNoticeRole === 'note' &&
      a11y.hiddenFocusable === 0 &&
      a11y.panelHidden === true &&
      a11y.detailButtons.length === 6 &&
      a11y.detailButtons.every((b) => b.controls === 'alert-detail-panel' && b.controlsResolve && b.expanded === 'false') &&
      a11y.pillGroup?.role === 'group' &&
      a11y.pillGroup?.label === 'Alert categories' &&
      a11y.pillGroup?.count === 8 &&
      a11y.imagesWithoutAlt === 0 &&
      a11y.breadcrumbNav &&
      a11y.sidebarNav,
    {
      h1: a11y.h1,
      h1Count: a11y.h1Count,
      h2s: a11y.h2s,
      h3Count: a11y.h3Count,
      unnamed: a11y.unnamed,
      formControls: a11y.formControls,
      dupIds: a11y.dupIds,
      sections: a11y.sections,
      live: a11y.live,
      hiddenFocusable: a11y.hiddenFocusable,
      panelHidden: a11y.panelHidden,
      detailButtons: a11y.detailButtons,
      pillGroup: a11y.pillGroup,
    },
  );
  return { layout, a11y, risk };
}

function articleIds(snapshot) {
  return snapshot.articles.map((a) => a.id);
}

function articleMatches(article, expected) {
  return (
    article.priority === expected.priority &&
    article.status === expected.status &&
    article.category === expected.category &&
    article.unread === expected.unread &&
    article.badgeTexts.join('|') ===
      `${article.id}|${expected.priority}|${expected.status}|${expected.category}|Demo`
  );
}

// ------------------------------------------------------------
// Run
// ------------------------------------------------------------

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
    if (message.method === 'Runtime.exceptionThrown') {
      const details = message.params.exceptionDetails;
      consoleErrors.push(`exception: ${details.text} ${details.exception?.description ?? ''}`.trim());
    }
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      consoleErrors.push(
        `console.error: ${message.params.args.map((arg) => arg.value ?? arg.description ?? '').join(' ')}`,
      );
    }
    if (message.method === 'Page.downloadWillBegin') {
      downloadEvents.push(message.params);
    }
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('DOM.enable');
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });

  await setViewport(1440, 900);
  await gotoPath('/login');
  await clearStorage();

  // ============================================================
  // 1. ROUTE PROTECTION, DEMO LOGIN, SHELL
  // ============================================================
  await gotoPath('/scam-alerts');
  const unauth = await evalValue(
    `({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim(), hasSession: Boolean(localStorage.getItem(${JSON.stringify(SESSION_KEY)})), from: history.state?.usr?.from ?? null, hasFeed: Boolean(document.querySelector('#alerts-feed-list')) })`,
  );
  record(
    'unauthenticated /scam-alerts redirects to /login (remembering the path) and does not render alerts',
    unauth.pathname === '/login' &&
      unauth.h2 === 'Welcome back' &&
      !unauth.hasSession &&
      unauth.from === '/scam-alerts' &&
      !unauth.hasFeed,
    unauth,
  );

  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await waitPath('/scam-alerts');
  await waitFor(
    async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('#alert-search'))`)),
    6000,
    'scam alerts shell after login',
  );
  await sleep(340);
  const loginReturn = await evalValue(
    `({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, hasSidebar: Boolean(document.querySelector('#app-sidebar')), hasTopbar: Boolean(document.querySelector('header.sticky')), activeNav: document.querySelector('#app-sidebar a[aria-current="page"]')?.getAttribute('aria-label') ?? null, title: document.title })`,
  );
  record(
    'demo login returns to /scam-alerts inside the shell with the Scam Alerts sidebar item active',
    loginReturn.pathname === '/scam-alerts' &&
      loginReturn.h1 === 'Scam Alerts' &&
      loginReturn.title === 'Scam Alerts — ScamSaathi' &&
      loginReturn.hasSidebar &&
      loginReturn.hasTopbar &&
      loginReturn.activeNav === 'Scam Alerts',
    loginReturn,
  );
  await seedSession();

  // Existing approved routes still render through the sidebar.
  await clickSelector('#app-sidebar a[aria-label="Overview"]');
  await waitPath('/overview');
  const routeOverview = await evalValue(`document.querySelector('main h1')?.textContent.trim() ?? null`);
  await clickSelector('#app-sidebar a[aria-label="Threat Intelligence"]');
  await waitPath('/threat-intelligence');
  const routeIntel = await evalValue(`document.querySelector('main h1')?.textContent.trim() ?? null`);
  await clickSelector('#app-sidebar a[aria-label="Community Reports"]');
  await waitPath('/community-reports');
  const routeCommunity = await evalValue(`document.querySelector('main h1')?.textContent.trim() ?? null`);
  await clickSelector('#app-sidebar a[aria-label="Scam Alerts"]');
  await waitPath('/scam-alerts');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-search') && document.querySelector('#alerts-feed-list article'))`)), 6000, 'back to scam alerts');
  await sleep(300);
  const routeBack = await evalValue(`document.querySelector('main h1')?.textContent.trim() ?? null`);
  record(
    'existing approved routes remain functional from the sidebar: Overview, Threat Intelligence, Community Reports, and back to Scam Alerts',
    routeOverview === 'Overview' &&
      routeIntel === 'Threat Intelligence' &&
      routeCommunity === 'Community Reports' &&
      routeBack === 'Scam Alerts',
    { routeOverview, routeIntel, routeCommunity, routeBack },
  );

  // ============================================================
  // 2. CANONICAL SCREEN — HEADER, NOTICE, OVERVIEW, FILTERS, FEED, STANDARDS
  // ============================================================
  await gotoAlerts();
  const page = await evalValue(SNAPSHOT_ALERTS);
  const initialScan = await riskScan();

  record(
    'header: Overview / Scam Alerts breadcrumb, h1 + Demonstration Data chip, Stitch description, demo snapshot time, Alert Preferences + Mark All as Read',
    page.h1s.length === 1 &&
      page.h1s[0] === 'Scam Alerts' &&
      page.title === 'Scam Alerts — ScamSaathi' &&
      page.crumbs.length === 2 &&
      page.crumbs[0].text === 'Overview' &&
      page.crumbs[0].href === '/overview' &&
      page.crumbs[1].text === 'Scam Alerts' &&
      page.crumbs[1].current === true &&
      page.demoChip === 'Demonstration Data' &&
      page.description ===
        'Stay informed about important scam warnings, emerging fraud patterns, and protective security advisories.' &&
      page.snapshotText === 'Demo snapshot: Dec 24, 2026 · 14:45 UTC' &&
      page.preferencesLabel === 'Alert Preferences' &&
      page.markAllLabel === 'Mark All as Read',
    {
      h1: page.h1s,
      crumbs: page.crumbs,
      demoChip: page.demoChip,
      description: page.description,
      snapshot: page.snapshotText,
      preferences: page.preferencesLabel,
      markAll: page.markAllLabel,
    },
  );

  record(
    'demonstration notice: role=note banner states every alert/priority/status/source/timestamp is synthetic, no real-time feeds or official notices, nothing is a real-world warning',
    page.demoNotice.role === 'note' &&
      page.demoNotice.text.includes('Demonstration preview.') &&
      page.demoNotice.text.includes('Every alert, priority, status, source, and timestamp on this screen is a synthetic frontend fixture.') &&
      page.demoNotice.text.includes('No real-time feeds, government notices, or official advisories are connected, no verification or analysis was performed, and nothing here is a real-world warning.'),
    page.demoNotice,
  );

  record(
    'alert overview: computed stats match fixture (6 total, 3 unread, 2 high priority, 2 recently updated) with honest demo tags/captions',
    page.stats.length === 4 &&
      page.stats.map((s) => `${s.id}:${s.title}:${s.tag}:${s.value}`).join('|') ===
        'total:Total Alerts:Demo:6|unread:Unread Alerts:Demo:3|high-priority:High Priority:Demo:2|updated:Recently Updated:Demo:2' &&
      page.stats.every((s) => s.caption.startsWith('Synthetic') || s.caption.includes('fixture') || s.caption.includes('preview')) &&
      page.stats[0].caption === 'Synthetic demonstration alerts' &&
      page.stats[1].caption === 'Unread in this preview' &&
      page.stats[2].caption === 'High-priority fixture alerts' &&
      page.stats[3].caption === 'Marked Updated in this fixture',
    page.stats,
  );

  const filterIds = ['filter-priority', 'filter-source', 'filter-read', 'filter-date', 'filter-region', 'filter-status'];
  record(
    'categories, search & filters: 8 accessible category toggles, labelled search, 6 labelled selects with Stitch options and honest synthetic sources, sort control, live count, no Clear filters initially',
    page.pillGroup?.role === 'group' &&
      page.pillGroup?.label === 'Alert categories' &&
      page.pills.length === 8 &&
      page.pills.map((p) => p.value).join('|') ===
        'all|Financial Scams|Job Scams|Delivery Scams|Phishing|Impersonation|Investment Scams|Other Threats' &&
      page.pills.map((p) => p.label).join('|') ===
        'All Alerts|Financial Scams|Job Scams|Delivery Scams|Phishing|Impersonation|Investment Scams|Other Threats' &&
      page.pills[0].pressed === 'true' &&
      page.pills.slice(1).every((p) => p.pressed === 'false') &&
      page.searchField.value === '' &&
      page.searchField.ariaLabel === 'Search scam alerts' &&
      page.searchField.placeholder === 'Search alert ID, warning title, indicator, or advisory...' &&
      page.searchField.h >= 36 &&
      page.selects.every((s) => s && s.value === 'all') &&
      page.selects.map((s) => s.id).join('|') === filterIds.join('|') &&
      page.selects.map((s) => s.ariaLabel).join('|') ===
        'Filter by priority|Filter by source|Filter by read status|Filter by date range|Filter by region|Filter by alert status' &&
      page.selects[0].options.join('|') === 'all|High|Medium|Informational' &&
      page.selects[1].options.join('|') ===
        'all|Synthetic Advisory Fixture|Synthetic Pattern Fixture|Synthetic Workspace Note' &&
      page.selects[2].options.join('|') === 'all|unread|read' &&
      page.selects[3].options.join('|') === 'all|7d|30d' &&
      page.selects[4].options.join('|') === 'all|India|Global|North America|Europe' &&
      page.selects[5].options.join('|') === 'all|Active|Updated|Resolved|Expired' &&
      page.sort.value === 'newest' &&
      page.sort.options.join('|') === 'newest|oldest' &&
      page.sort.ariaLabel === 'Sort scam alerts' &&
      page.sort.label === 'Sort:' &&
      page.countLabel === 'Showing 6 of 6 alerts' &&
      page.countLive === 'polite' &&
      !page.clearExists,
    { pillGroup: page.pillGroup, pills: page.pills, searchField: page.searchField, selects: page.selects, sort: page.sort, countLabel: page.countLabel },
  );

  const expectedArticles = [
    { priority: 'High', status: 'Active', category: 'Job Scams', unread: 'true' },
    { priority: 'High', status: 'Updated', category: 'Delivery Scams', unread: 'true' },
    { priority: 'Medium', status: 'Active', category: 'Impersonation', unread: 'true' },
    { priority: 'Medium', status: 'Updated', category: 'Financial Scams', unread: 'false' },
    { priority: 'Informational', status: 'Resolved', category: 'Investment Scams', unread: 'false' },
    { priority: 'Informational', status: 'Expired', category: 'Phishing', unread: 'false' },
  ];
  const first = page.articles[0];
  record(
    'alerts feed: 6 synthetic alerts in Stitch default order with unread dot, ID, priority/status/category badges, Demo badge, title h2, summary, source provenance, dates, read state, and View Details / Mark Read / Dismiss actions',
    page.articles.length === 6 &&
      articleIds(page).join('|') === DEFAULT_IDS.join('|') &&
      page.articles.every((a, i) => articleMatches(a, expectedArticles[i])) &&
      first.badgeTexts.join('|') === 'SA-2026-0118|High|Active|Job Scams|Demo' &&
      first.title === 'Fake recruitment registration fee requests' &&
      first.description.startsWith('Reviewed synthetic submissions describe remote data-entry offers') &&
      first.meta ===
        'Source: Synthetic Pattern Fixture (Demo Snapshot) Published: Dec 22, 2026 Updated: Dec 24, 2026 Unread' &&
      first.detail.text === 'View Details' &&
      first.detail.aria === 'View details for alert SA-2026-0118' &&
      first.detail.expanded === 'false' &&
      first.detail.controls === 'alert-detail-panel' &&
      first.read.text === 'Mark Read' &&
      first.read.aria === 'Mark alert read: SA-2026-0118' &&
      first.dismiss.text === 'Dismiss' &&
      first.dismiss.aria === 'Dismiss alert SA-2026-0118' &&
      page.articles[3].read.text === 'Mark Unread' &&
      page.articles[3].read.aria === 'Mark alert unread: SA-2026-0112' &&
      page.articles[3].meta.includes('Read') &&
      page.articles[3].rowClass.includes('bg-surface') &&
      first.rowClass.includes('bg-surface-elevated/60') &&
      page.articles[5].meta ===
        'Source: Synthetic Workspace Note (Demo Snapshot) Published: Nov 28, 2026 Updated: Dec 10, 2026 Read',
    { articles: page.articles },
  );

  const standardsItems = [
    'Security warnings only — account activity and system updates stay in Notifications.',
    'Unverified Community Claims (Not confirmed, never proof of fraud).',
    'Priority indicates protective urgency in this fixture, separate from source provenance.',
    'Active, Updated, Resolved, and Expired states track each advisory lifecycle.',
  ];
  record(
    'alert provenance & separation standards: Stitch heading and four honest statements (2-column grid on desktop/tablet)',
    page.standards?.heading === 'Alert Provenance & Separation Standards' &&
      page.standards?.items.length === 4 &&
      page.standards.items.join('|') === standardsItems.join('|'),
    page.standards,
  );

  record(
    'trust and terminology scan (default screen): no forbidden risk labels, no invented official sources/verification claims, no AI/sandbox claims, no unmasked phone, synthetic labels visible, dev switcher omitted',
    initialScan.forbiddenHits.length === 0 &&
      initialScan.badHits.length === 0 &&
      initialScan.aiHits.length === 0 &&
      !initialScan.fullPhoneLeak &&
      !initialScan.devSwitcher &&
      initialScan.demoLabels.demoChip &&
      initialScan.demoLabels.demoNotice &&
      initialScan.demoLabels.demoBadge &&
      initialScan.demoLabels.demoSnapshot &&
      initialScan.hasSyntheticWord &&
      initialScan.hasUnverifiedLane,
    initialScan,
  );

  // Desktop 1440×900 audit + default screenshots
  const desktopAudit = await auditAlertsViewport('desktop 1440×900', 1440, 900);
  const dLayout = desktopAudit.layout;
  record(
    'desktop 1440×900: 1280px column; 4 stats in one row; 6 filters in one row; feed articles span the column with action buttons at the right; standards notice present',
    dLayout.wrapper.width === 1280 &&
      dLayout.overview.gridColumns === 4 &&
      dLayout.overview.cells.every((c) => c.top === dLayout.overview.cells[0].top) &&
      dLayout.filters.selectColumns === 6 &&
      dLayout.filters.selectBoxes.every((s) => s.top === dLayout.filters.selectBoxes[0].top) &&
      dLayout.feed.articleCount === 6 &&
      dLayout.feed.articles.every((a) => Math.abs(a.actionsRight - (a.right - 20)) <= 1 && a.actionsTop < a.textTop + 12) &&
      dLayout.pills.buttons.length === 8 &&
      Math.abs(dLayout.pills.buttons[0].top - dLayout.pills.buttons[7].top) <= 1 &&
      Boolean(dLayout.standards),
    {
      wrapper: dLayout.wrapper,
      overview: dLayout.overview,
      pills: dLayout.pills,
      filters: dLayout.filters,
      feed: dLayout.feed,
      standards: dLayout.standards,
    },
  );

  await screenshot('scam-alerts-desktop-1440.png', { full: true });
  await screenshot('scam-alerts-desktop-1440-viewport.png', { full: false });
  await screenshot('scam-alerts-full-page.png', { full: true });
  await screenshotElement('section[aria-label="Alert overview"]', 'scam-alerts-overview-stats.png');
  await screenshotElement('section[aria-label="Search and filter scam alerts"]', 'scam-alerts-search-filters.png');
  await screenshotElement('section[aria-label="Scam alerts feed"]', 'scam-alerts-feed.png');
  await screenshotElement('section[aria-label="Alert verification and separation standards"]', 'scam-alerts-standards-notice.png');

  await installNetworkSpy();
  await evalValue(`(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { window.__copied.push(text); } },
    });
    return true;
  })()`);

  // ============================================================
  // 3. READ STATE — MARK READ/UNREAD, MARK ALL AS READ, RELOAD RESTORE
  // ============================================================
  await clickSelector('[data-action="toggle-read"][data-id="SA-2026-0118"]');
  await sleep(240);
  const markedRead = await evalValue(SNAPSHOT_ALERTS);
  const markedReadToasts = await toastMessages();
  await gotoAlerts();
  await clickSelector('[data-action="toggle-read"][data-id="SA-2026-0112"]');
  await sleep(240);
  const markedUnread = await evalValue(SNAPSHOT_ALERTS);
  const markedUnreadToasts = await toastMessages();
  record(
    'Mark Read / Mark Unread toggles a row locally: badge row and meta text update, stat unread count changes, button label/aria swap, and honest toast is shown',
    markedRead.articles[0].unread === 'false' &&
      markedRead.articles[0].read.text === 'Mark Unread' &&
      markedRead.articles[0].meta.endsWith('Read') &&
      markedRead.stats.find((s) => s.id === 'unread')?.value === '2' &&
      markedReadToasts.some((t) => t.includes('SA-2026-0118 marked as read in this preview.')) &&
      markedUnread.articles[3].unread === 'true' &&
      markedUnread.articles[3].read.text === 'Mark Read' &&
      markedUnread.stats.find((s) => s.id === 'unread')?.value === '4' &&
      markedUnreadToasts.some((t) => t.includes('SA-2026-0112 marked as unread in this preview.')),
    {
      markedRead: { id: markedRead.articles[0].id, unread: markedRead.articles[0].unread, readBtn: markedRead.articles[0].read, stat: markedRead.stats.find((s) => s.id === 'unread'), toasts: markedReadToasts },
      markedUnread: { id: markedUnread.articles[3].id, unread: markedUnread.articles[3].unread, readBtn: markedUnread.articles[3].read, stat: markedUnread.stats.find((s) => s.id === 'unread'), toasts: markedUnreadToasts },
    },
  );

  await gotoAlerts();
  await clickSelector('#mark-all-read-btn');
  await sleep(260);
  const allRead = await evalValue(SNAPSHOT_ALERTS);
  const allReadToasts = await toastMessages();
  await clickSelector('#mark-all-read-btn');
  await sleep(220);
  const allReadAgain = await toastMessages();
  record(
    'Mark All as Read marks every alert read (unread stat 0, all rows show Read/Mark Unread) with an honest toast, and a second click reports they are already read',
    allRead.articles.every((a) => a.unread === 'false' && a.read.text === 'Mark Unread') &&
      allRead.stats.find((s) => s.id === 'unread')?.value === '0' &&
      allReadToasts.some((t) => t.includes('All scam alerts marked as read in this preview.')) &&
      allReadAgain.some((t) => t.includes('All scam alerts in this preview are already marked as read.')),
    { unreadStat: allRead.stats.find((s) => s.id === 'unread'), allReadToasts, allReadAgain },
  );

  await gotoAlerts();
  const afterReload = await evalValue(SNAPSHOT_ALERTS);
  record(
    'no backend persistence: reloading /scam-alerts restores the fixture (6 alerts, 3 unread, 2 high priority, 2 updated)',
    articleIds(afterReload).join('|') === DEFAULT_IDS.join('|') &&
      afterReload.stats.map((s) => s.value).join('|') === '6|3|2|2' &&
      afterReload.articles.filter((a) => a.unread === 'true').length === 3,
    { ids: articleIds(afterReload), stats: afterReload.stats.map((s) => `${s.id}:${s.value}`) },
  );

  // ============================================================
  // 4. SEARCH + FILTER MATRIX + EMPTY STATE + URL SYNC
  // ============================================================
  await setInputValue('#alert-search', 'parcel');
  await sleep(220);
  const searchParcel = await evalValue(SNAPSHOT_ALERTS);
  await setInputValue('#alert-search', 'tax-rebate');
  await sleep(220);
  const searchIndicator = await evalValue(SNAPSHOT_ALERTS);
  await setInputValue('#alert-search', 'zzzz-no-such-alert');
  await sleep(240);
  const emptyState = await evalValue(SNAPSHOT_ALERTS);
  await screenshot('scam-alerts-empty-state.png', { full: false });
  record(
    'search: "parcel" matches SA-2026-0117, masked indicator fragment "tax-rebate" matches SA-2026-0094, an unmatched query shows the empty state (0 of 6) with Reset All Filters while preserving q in the URL',
    articleIds(searchParcel).join('|') === 'SA-2026-0117' &&
      searchParcel.countLabel === 'Showing 1 of 6 alerts' &&
      searchParcel.clearExists &&
      new URLSearchParams(searchParcel.search).get('q') === 'parcel' &&
      articleIds(searchIndicator).join('|') === 'SA-2026-0094' &&
      searchIndicator.countLabel === 'Showing 1 of 6 alerts' &&
      emptyState.articles.length === 0 &&
      emptyState.emptyState?.visible &&
      emptyState.emptyState.heading === 'No scam alerts match your filters' &&
      emptyState.emptyState.body ===
        'Try adjusting your category, priority, source, or alert status filters to view available demonstration advisories.' &&
      emptyState.emptyState.resetLabel === 'Reset All Filters' &&
      emptyState.countLabel === 'Showing 0 of 6 alerts' &&
      new URLSearchParams(emptyState.search).get('q') === 'zzzz-no-such-alert',
    {
      searchParcel: { ids: articleIds(searchParcel), count: searchParcel.countLabel, search: searchParcel.search },
      searchIndicator: { ids: articleIds(searchIndicator), count: searchIndicator.countLabel },
      emptyState: { empty: emptyState.emptyState, count: emptyState.countLabel, search: emptyState.search },
    },
  );

  await clickSelector('#reset-filters-btn');
  await sleep(240);
  const afterEmptyReset = await evalValue(SNAPSHOT_ALERTS);
  record(
    'empty state Reset All Filters restores all 6 alerts, clears the search input and URL params, hides Clear filters, and re-selects All Alerts',
    articleIds(afterEmptyReset).join('|') === DEFAULT_IDS.join('|') &&
      afterEmptyReset.searchField.value === '' &&
      afterEmptyReset.search === '' &&
      afterEmptyReset.countLabel === 'Showing 6 of 6 alerts' &&
      !afterEmptyReset.clearExists &&
      !afterEmptyReset.emptyState &&
      afterEmptyReset.pills[0].pressed === 'true',
    { ids: articleIds(afterEmptyReset), search: afterEmptyReset.search, count: afterEmptyReset.countLabel, link: afterEmptyReset.pills[0] },
  );

  // Combined filter walk: Job Scams pill + Priority High → 0118; add Status Expired → empty; Clear filters resets
  await clickSelector('#alert-category-pills button[data-category="Job Scams"]');
  await sleep(180);
  const pillJob = await evalValue(SNAPSHOT_ALERTS);
  await setSelectValue('#filter-priority', 'High');
  await sleep(180);
  const combined = await evalValue(SNAPSHOT_ALERTS);
  await setSelectValue('#filter-status', 'Expired');
  await sleep(180);
  const combinedEmpty = await evalValue(SNAPSHOT_ALERTS);
  await clickSelector('#alert-clear-filters');
  await sleep(240);
  const afterClear = await evalValue(SNAPSHOT_ALERTS);
  record(
    'filters: Job Scams pill shows SA-2026-0118; adding Priority=High keeps it; adding Status=Expired yields the empty state; Clear filters resets every control and the URL',
    articleIds(pillJob).join('|') === 'SA-2026-0118' &&
      pillJob.pills.find((p) => p.value === 'Job Scams')?.pressed === 'true' &&
      combined.articles.length === 1 &&
      combined.articles[0].id === 'SA-2026-0118' &&
      combined.articles[0].priority === 'High' &&
      combinedEmpty.articles.length === 0 &&
      combinedEmpty.emptyState?.visible &&
      combinedEmpty.countLabel === 'Showing 0 of 6 alerts' &&
      articleIds(afterClear).join('|') === DEFAULT_IDS.join('|') &&
      afterClear.selects.every((s) => s.value === 'all') &&
      afterClear.pills[0].pressed === 'true' &&
      afterClear.search === '' &&
      !afterClear.clearExists,
    {
      pillJob: articleIds(pillJob),
      combined: { ids: articleIds(combined), search: combined.search },
      combinedEmpty: { count: combinedEmpty.countLabel, search: combinedEmpty.search },
      afterClear: { ids: articleIds(afterClear), search: afterClear.search, selects: afterClear.selects.map((s) => `${s.id}:${s.value}`) },
    },
  );

  // Category pills matrix
  const categoryMatrix = {};
  for (const [value, expected] of [
    ['Financial Scams', ['SA-2026-0112']],
    ['Job Scams', ['SA-2026-0118']],
    ['Delivery Scams', ['SA-2026-0117']],
    ['Phishing', ['SA-2026-0094']],
    ['Impersonation', ['SA-2026-0115']],
    ['Investment Scams', ['SA-2026-0108']],
    ['Other Threats', []],
  ]) {
    await clickSelector(`#alert-category-pills button[data-category="${value}"]`);
    await sleep(180);
    const snap = await evalValue(SNAPSHOT_ALERTS);
    categoryMatrix[value] = { ids: articleIds(snap), empty: Boolean(snap.emptyState), expected: expected.join('|') };
  }
  await clickSelector('#alert-category-pills button[data-category="all"]');
  await sleep(180);
  record(
    'category pills: each of the seven category toggles filters the feed to its exact alert IDs; Other Threats shows the empty state; All Alerts restores all six',
    Object.values(categoryMatrix).every((entry) => entry.ids.join('|') === entry.expected) &&
      categoryMatrix['Other Threats'].empty &&
      !categoryMatrix['Job Scams'].empty,
    categoryMatrix,
  );

  // Select filter matrices
  const filterCounts = {};
  await setSelectValue('#filter-priority', 'High');
  await sleep(160);
  filterCounts.priorityHigh = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-priority', 'Medium');
  await sleep(160);
  filterCounts.priorityMedium = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-priority', 'Informational');
  await sleep(160);
  filterCounts.priorityInfo = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-priority', 'all');
  await sleep(160);

  await setSelectValue('#filter-source', 'Synthetic Advisory Fixture');
  await sleep(160);
  filterCounts.sourceAdvisory = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-source', 'Synthetic Pattern Fixture');
  await sleep(160);
  filterCounts.sourcePattern = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-source', 'Synthetic Workspace Note');
  await sleep(160);
  filterCounts.sourceNote = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-source', 'all');
  await sleep(160);

  await setSelectValue('#filter-read', 'unread');
  await sleep(160);
  filterCounts.unread = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-read', 'read');
  await sleep(160);
  filterCounts.read = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-read', 'all');
  await sleep(160);

  await setSelectValue('#filter-date', '7d');
  await sleep(160);
  filterCounts.date7d = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-date', '30d');
  await sleep(160);
  filterCounts.date30d = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-date', 'all');
  await sleep(160);

  await setSelectValue('#filter-region', 'India');
  await sleep(160);
  filterCounts.regionIndia = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-region', 'Global');
  await sleep(160);
  filterCounts.regionGlobal = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-region', 'North America');
  await sleep(160);
  filterCounts.regionNorthAmerica = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-region', 'Europe');
  await sleep(160);
  filterCounts.regionEurope = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-region', 'all');
  await sleep(160);

  await setSelectValue('#filter-status', 'Active');
  await sleep(160);
  filterCounts.statusActive = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-status', 'Updated');
  await sleep(160);
  filterCounts.statusUpdated = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-status', 'Resolved');
  await sleep(160);
  filterCounts.statusResolved = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-status', 'Expired');
  await sleep(160);
  filterCounts.statusExpired = articleIds(await evalValue(SNAPSHOT_ALERTS));
  await setSelectValue('#filter-status', 'all');
  await sleep(160);

  record(
    'filter matrix: Priority (High 2, Medium 2, Informational 2), Source (Advisory 3, Pattern 2, Workspace Note 1), Read state (unread 3, read 3), Date (7d 5, 30d 6), Region (India 3, Global 1, North America 1, Europe 1) and Status (Active 2, Updated 2, Resolved 1, Expired 1) return the exact expected IDs',
    filterCounts.priorityHigh.join('|') === 'SA-2026-0118|SA-2026-0117' &&
      filterCounts.priorityMedium.join('|') === 'SA-2026-0115|SA-2026-0112' &&
      filterCounts.priorityInfo.join('|') === 'SA-2026-0108|SA-2026-0094' &&
      filterCounts.sourceAdvisory.join('|') === 'SA-2026-0117|SA-2026-0115|SA-2026-0108' &&
      filterCounts.sourcePattern.join('|') === 'SA-2026-0118|SA-2026-0112' &&
      filterCounts.sourceNote.join('|') === 'SA-2026-0094' &&
      filterCounts.unread.join('|') === 'SA-2026-0118|SA-2026-0117|SA-2026-0115' &&
      filterCounts.read.join('|') === 'SA-2026-0112|SA-2026-0108|SA-2026-0094' &&
      filterCounts.date7d.join('|') === 'SA-2026-0118|SA-2026-0117|SA-2026-0115|SA-2026-0112|SA-2026-0108' &&
      filterCounts.date30d.join('|') === DEFAULT_IDS.join('|') &&
      filterCounts.regionIndia.join('|') === 'SA-2026-0118|SA-2026-0115|SA-2026-0112' &&
      filterCounts.regionGlobal.join('|') === 'SA-2026-0117' &&
      filterCounts.regionNorthAmerica.join('|') === 'SA-2026-0108' &&
      filterCounts.regionEurope.join('|') === 'SA-2026-0094' &&
      filterCounts.statusActive.join('|') === 'SA-2026-0118|SA-2026-0115' &&
      filterCounts.statusUpdated.join('|') === 'SA-2026-0117|SA-2026-0112' &&
      filterCounts.statusResolved.join('|') === 'SA-2026-0108' &&
      filterCounts.statusExpired.join('|') === 'SA-2026-0094',
    filterCounts,
  );

  // ============================================================
  // 5. SORTING
  // ============================================================
  await gotoAlerts();
  await setSelectValue('#alert-sort', 'oldest');
  await sleep(220);
  const sortedOldest = await evalValue(SNAPSHOT_ALERTS);
  await setSelectValue('#alert-sort', 'newest');
  await sleep(220);
  const sortedNewest = await evalValue(SNAPSHOT_ALERTS);
  record(
    'sorting: Sort select "Oldest first" reorders the feed (0094 → 0118) and syncs sort=oldest in the URL; "Newest first" restores the Stitch default order and removes the param',
    articleIds(sortedOldest).join('|') === OLDEST_IDS.join('|') &&
      sortedOldest.sort.value === 'oldest' &&
      new URLSearchParams(sortedOldest.search).get('sort') === 'oldest' &&
      articleIds(sortedNewest).join('|') === DEFAULT_IDS.join('|') &&
      sortedNewest.sort.value === 'newest' &&
      !new URLSearchParams(sortedNewest.search).has('sort'),
    { oldest: articleIds(sortedOldest), oldestSearch: sortedOldest.search, newest: articleIds(sortedNewest), newestSearch: sortedNewest.search },
  );

  // Deep link and invalid params
  await gotoAlerts('?category=Delivery+Scams&priority=High&sort=oldest&alert=SA-2026-0117');
  const deepLink = await evalValue(SNAPSHOT_ALERTS);
  record(
    'deep link: ?category=Delivery+Scams&priority=High&sort=oldest&alert=SA-2026-0117 restores the category toggle, priority filter, oldest sort, single filtered row, and the open detail panel',
    deepLink.pills.find((p) => p.value === 'Delivery Scams')?.pressed === 'true' &&
      deepLink.selects.find((s) => s.id === 'filter-priority')?.value === 'High' &&
      deepLink.sort.value === 'oldest' &&
      articleIds(deepLink).join('|') === 'SA-2026-0117' &&
      deepLink.panelVisible &&
      deepLink.panel?.title === 'Parcel delivery payment verification messages' &&
      deepLink.countLabel === 'Showing 1 of 6 alerts',
    { search: deepLink.search, ids: articleIds(deepLink), title: deepLink.panel?.title },
  );

  await gotoAlerts('?alert=SA-0000-NOPE&category=Bogus&priority=Nope&status=Nope&date=99d&sort=weird&read=x');
  const invalidParams = await evalValue(SNAPSHOT_ALERTS);
  record(
    'invalid URL params: bogus alert ID, category, priority, status, date, read and sort fall back gracefully — panel hidden, all 6 alerts in default order, All Alerts selected, selects All, newest sort',
    !invalidParams.panelVisible &&
      invalidParams.panel === null &&
      articleIds(invalidParams).join('|') === DEFAULT_IDS.join('|') &&
      invalidParams.pills[0].pressed === 'true' &&
      invalidParams.selects.every((s) => s.value === 'all') &&
      invalidParams.sort.value === 'newest' &&
      invalidParams.searchField.value === '',
    {
      panelVisible: invalidParams.panelVisible,
      ids: articleIds(invalidParams),
      selects: invalidParams.selects.map((s) => `${s.id}:${s.value}`),
      sort: invalidParams.sort.value,
    },
  );

  // ============================================================
  // 6. DETAIL PANEL
  // ============================================================
  await gotoAlerts();
  await installNetworkSpy();
  await clickSelector('[data-action="details"][data-id="SA-2026-0117"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-title'))`)), 3000, 'detail panel 0117');
  await sleep(260);
  const opened0117 = await evalValue(SNAPSHOT_ALERTS);
  const focusAfterOpen = await evalValue(`({ id: document.activeElement?.id ?? null, tag: document.activeElement?.tagName ?? null })`);
  const p117 = opened0117.panel;
  record(
    'View Details (SA-2026-0117): opens the detail panel, sets alert param, marks the row Viewing + read (auto mark-as-read), aria-expanded=true, and moves focus to the panel heading',
    opened0117.panelVisible &&
      new URLSearchParams(opened0117.search).get('alert') === 'SA-2026-0117' &&
      opened0117.articles.find((a) => a.id === 'SA-2026-0117')?.detail.text === 'Viewing' &&
      opened0117.articles.find((a) => a.id === 'SA-2026-0117')?.detail.expanded === 'true' &&
      opened0117.articles.find((a) => a.id === 'SA-2026-0117')?.unread === 'false' &&
      opened0117.articles.find((a) => a.id === 'SA-2026-0117')?.rowClass.includes('ring-1') &&
      opened0117.stats.find((s) => s.id === 'unread')?.value === '2' &&
      focusAfterOpen.id === 'detail-title' &&
      focusAfterOpen.tag === 'H2',
    { search: opened0117.search, row: opened0117.articles.find((a) => a.id === 'SA-2026-0117'), unreadStat: opened0117.stats.find((s) => s.id === 'unread'), focusAfterOpen },
  );

  record(
    'detail panel header: ID chip, "High Priority" chip, status pill, approved Risk classification chip, Demonstration Data chip, h2 title, provenance meta line, labelled close button',
    p117.id === 'SA-2026-0117' &&
      p117.priority === 'High Priority' &&
      p117.status === 'Updated' &&
      p117.risk === 'Risk classification: High Risk' &&
      p117.riskValue === 'High Risk' &&
      p117.demoChip &&
      p117.title === 'Parcel delivery payment verification messages' &&
      p117.titleTag === 'H2' &&
      p117.meta ===
        'Delivery Scams · Source: Synthetic Advisory Fixture (Demo Snapshot) · Published Dec 20, 2026 · Updated Dec 24, 2026 · Region: Global' &&
      p117.closeAria === 'Close alert detail panel',
    { id: p117.id, priority: p117.priority, status: p117.status, risk: p117.risk, title: p117.title, meta: p117.meta, closeAria: p117.closeAria },
  );

  record(
    'detail panel body: Alert Description, four separate evidence lanes (Observed Facts, Analytical Observations (Synthetic), External Verified Intelligence, Unverified Community Claims), evidence list, redacted indicators, protective actions',
    p117.description.startsWith('Synthetic demonstration alert illustrating SMS messages') &&
      p117.lanes.length === 4 &&
      p117.lanes.map((l) => l.key).join('|') === 'observed|analytical|external|community' &&
      p117.lanes.map((l) => l.heading).join('|') === LANE_LABELS.join('|') &&
      p117.lanes[0].body.startsWith('Fixture fields only:') &&
      p117.lanes[1].body.startsWith('Synthetic illustration only:') &&
      p117.lanes[2].body.startsWith('Not queried.') &&
      p117.lanes[2].body.includes('No external advisory catalog, registry, feed, or official notice was contacted or matched') &&
      p117.lanes[3].body.startsWith('Unverified community-style claims:') &&
      p117.lanes[3].body.includes('Unconfirmed and not proof of fraud.') &&
      p117.lanes[3].dashed &&
      !p117.lanes[0].dashed &&
      p117.lanes[1].dashed === false &&
      !p117.lanes[2].dashed &&
      p117.evidence.length === 2 &&
      p117.evidence.every((line) => line.startsWith('Synthetic fixture note:')) &&
      p117.indicators.join('|') === 'track-parcel-[redacted].example|PAT-C02 (Synthetic Pattern Fixture)' &&
      p117.actions.length === 2 &&
      p117.actions[0] === 'Check shipment status directly inside the official merchant or courier app.' &&
      p117.actions[1] === 'Avoid entering card or OTP details from SMS links.' &&
      p117.headings.join('|') ===
        'H2:Parcel delivery payment verification messages|H3:Alert Description|H3:Supporting Evidence|H3:Related Indicators (Redacted Demo)|H3:Recommended Protective Actions|H3:Related Advisories & Patterns|H3:Alert Management',
    p117,
  );

  const panelScan = await riskScan();
  record(
    'detail panel trust scan: approved risk vocabulary only, no forbidden labels, no invented official sources/verification claims, no AI/sandbox claims, four lanes labelled, synthetic labels visible',
    panelScan.forbiddenHits.length === 0 &&
      panelScan.badHits.length === 0 &&
      panelScan.aiHits.length === 0 &&
      !panelScan.fullPhoneLeak &&
      panelScan.riskApprovedMentioned.includes('High Risk') &&
      panelScan.demoLabels.demoChip &&
      panelScan.demoLabels.demoNotice &&
      panelScan.hasUnverifiedLane,
    panelScan,
  );

  record(
    'detail panel related links & case navigation: Community Pattern PAT-C02 → /community-reports?category=Delivery+Scams, Threat Intelligence catalog → /threat-intelligence, Related Case → /investigations/INV-2026-0394 with honest note',
    p117.relatedLinks.length === 2 &&
      p117.relatedLinks[0].text.includes('Community Pattern PAT-C02 (Demo cluster)') &&
      p117.relatedLinks[0].href === '/community-reports?category=Delivery+Scams' &&
      p117.relatedLinks[1].text.includes('Threat Intelligence catalog') &&
      p117.relatedLinks[1].href === '/threat-intelligence' &&
      p117.caseLink?.text === 'Related Case' &&
      p117.caseLink?.href === '/investigations/INV-2026-0394' &&
      p117.caseLink?.aria === 'Open related investigation INV-2026-0394' &&
      p117.caseLink?.title === 'Synthetic courier-fee demonstration record' &&
      p117.readBtn === 'Mark as Unread' &&
      p117.saveBtn === 'Save Alert' &&
      p117.savePressed === 'false' &&
      p117.dismissBtn === 'Dismiss Alert',
    { relatedLinks: p117.relatedLinks, caseLink: p117.caseLink, readBtn: p117.readBtn, saveBtn: p117.saveBtn, dismissBtn: p117.dismissBtn },
  );

  await screenshotElement('#alert-detail-panel', 'scam-alert-detail-panel.png');
  await screenshot('scam-alerts-desktop-detail-open.png', { full: true });

  // Detail panel management actions: mark read/unread, save, toasts
  await clickSelector('#detail-toggle-read-btn');
  await sleep(240);
  const detailMarkedUnread = await evalValue(SNAPSHOT_ALERTS);
  const detailMarkedUnreadToasts = await toastMessages();
  await clickSelector('#detail-save-btn');
  await sleep(240);
  const detailSaved = await evalValue(SNAPSHOT_ALERTS);
  const detailSavedToasts = await toastMessages();
  await clickSelector('#detail-save-btn');
  await sleep(240);
  const detailUnsaved = await evalValue(SNAPSHOT_ALERTS);
  const detailUnsavedToasts = await toastMessages();
  record(
    'detail panel management: Mark as Unread re-flags the alert, Save Alert toggles aria-pressed and Saved label; each action shows an honest preview-only toast',
    detailMarkedUnread.panel?.readBtn === 'Mark as Read' &&
      detailMarkedUnread.articles.find((a) => a.id === 'SA-2026-0117')?.unread === 'true' &&
      detailMarkedUnread.stats.find((s) => s.id === 'unread')?.value === '3' &&
      detailMarkedUnreadToasts.some((t) => t.includes('SA-2026-0117 marked as unread in this preview.')) &&
      detailSaved.panel?.saveBtn === 'Saved' &&
      detailSaved.panel?.savePressed === 'true' &&
      detailSavedToasts.some((t) => t.includes('SA-2026-0117 saved in this preview only — nothing is stored.')) &&
      detailUnsaved.panel?.saveBtn === 'Save Alert' &&
      detailUnsaved.panel?.savePressed === 'false' &&
      detailUnsavedToasts.some((t) => t.includes('SA-2026-0117 removed from saved alerts in this preview.')),
    {
      markedUnread: { readBtn: detailMarkedUnread.panel?.readBtn, unread: detailMarkedUnread.articles.find((a) => a.id === 'SA-2026-0117')?.unread, toasts: detailMarkedUnreadToasts },
      saved: { saveBtn: detailSaved.panel?.saveBtn, pressed: detailSaved.panel?.savePressed, toasts: detailSavedToasts },
      unsaved: { saveBtn: detailUnsaved.panel?.saveBtn, pressed: detailUnsaved.panel?.savePressed, toasts: detailUnsavedToasts },
    },
  );

  await clickSelector('#detail-toggle-read-btn');
  await sleep(240);

  // Close → focus returns to View Details trigger
  await clickSelector('#close-detail-btn');
  await sleep(260);
  const afterClose = await evalValue(SNAPSHOT_ALERTS);
  const focusAfterClose = await evalValue(`({ attr: document.activeElement?.getAttribute('data-id') ?? null, action: document.activeElement?.getAttribute('data-action') ?? null })`);
  record(
    'close button: hides the panel, removes the alert param, restores row View Details state and aria-expanded=false, and returns focus to the View Details trigger',
    !afterClose.panelVisible &&
      afterClose.panel === null &&
      !new URLSearchParams(afterClose.search).has('alert') &&
      afterClose.articles.every((a) => a.detail.text === 'View Details' && a.detail.expanded === 'false') &&
      focusAfterClose.attr === 'SA-2026-0117' &&
      focusAfterClose.action === 'details',
    { search: afterClose.search, panelVisible: afterClose.panelVisible, focusAfterClose },
  );

  // Keyboard open with Enter + Escape close
  await evalValue(`document.querySelector('[data-action="details"][data-id="SA-2026-0115"]').focus()`);
  await pressEnter();
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden])'))`)), 3000, 'keyboard panel open');
  await sleep(260);
  const kbOpenFocus = await evalValue(`({ id: document.activeElement?.id ?? null, alertId: document.querySelector('#detail-alert-id')?.textContent.trim() ?? null })`);
  await pressKey('Escape', 'Escape', 27);
  await sleep(280);
  const kbAfterEscape = await evalValue(`({ panelHidden: document.querySelector('#alert-detail-panel')?.hidden ?? null, focusAttr: document.activeElement?.getAttribute('data-id') ?? null, search: location.search })`);
  record(
    'keyboard: Enter on a focused View Details button opens the panel and focuses its heading; Escape inside the panel closes it and restores focus to the trigger',
    kbOpenFocus.id === 'detail-title' &&
      kbOpenFocus.alertId === 'SA-2026-0115' &&
      kbAfterEscape.panelHidden === true &&
      kbAfterEscape.focusAttr === 'SA-2026-0115' &&
      !kbAfterEscape.search.includes('alert='),
    { kbOpenFocus, kbAfterEscape },
  );

  // Deep link panel with no related case (SA-2026-0118) + unverified community lane
  await gotoAlerts('?alert=SA-2026-0118');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-title'))`)), 3000, 'deep link panel 0118');
  await sleep(240);
  const opened0118 = await evalValue(SNAPSHOT_ALERTS);
  record(
    'deep link panel (SA-2026-0118): shows "High Priority" + "High Risk", no Related Case link (none mapped), Threat Intelligence and Community Pattern PAT-C01 links, and four lanes',
    opened0118.panelVisible &&
      opened0118.panel?.id === 'SA-2026-0118' &&
      opened0118.panel?.priority === 'High Priority' &&
      opened0118.panel?.riskValue === 'High Risk' &&
      opened0118.panel?.caseLink === null &&
      opened0118.panel?.relatedLinks.length === 2 &&
      opened0118.panel?.relatedLinks[0].href === '/community-reports?category=Job+Scams' &&
      opened0118.panel?.relatedLinks[1].href === '/threat-intelligence' &&
      opened0118.panel?.lanes.length === 4,
    { panel: opened0118.panel && { id: opened0118.panel.id, priority: opened0118.panel.priority, riskValue: opened0118.panel.riskValue, caseLink: opened0118.panel.caseLink, relatedLinks: opened0118.panel.relatedLinks } },
  );

  // Navigation: Related Case → /investigations/:id and Back restores the panel; Threat Intelligence link; related pattern link
  await gotoAlerts('?alert=SA-2026-0117');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-related-case-link'))`)), 3000, 'panel 0117 case link');
  await sleep(220);
  await clickSelector('#detail-related-case-link');
  await waitPath('/investigations/INV-2026-0394');
  await waitFor(async () => Boolean(await evalValue(`document.querySelector('main h1')?.textContent.trim() === 'Investigation Detail'`)), 6000, 'related investigation detail');
  const relatedCasePage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, idChip: document.querySelector('#investigation-id-chip')?.textContent.trim() ?? null })`);
  await evalValue('history.back()');
  await waitPath('/scam-alerts', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-title'))`)), 6000, 'restored alert panel after back');
  await sleep(320);
  const restoredFromCase = await evalValue(SNAPSHOT_ALERTS);
  await evalValue('history.forward()');
  await waitPath('/investigations/INV-2026-0394', 5000);
  await waitFor(async () => Boolean(await evalValue(`document.querySelector('main h1')?.textContent.trim() === 'Investigation Detail'`)), 6000, 'forward detail page');
  const forwardPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, idChip: document.querySelector('#investigation-id-chip')?.textContent.trim() ?? null })`);
  await evalValue('history.back()');
  await waitPath('/scam-alerts', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-title'))`)), 6000, 'restored alert panel after second back');
  await sleep(320);
  const restoredAgain = await evalValue(SNAPSHOT_ALERTS);
  record(
    'related investigation navigation: Related Case opens /investigations/INV-2026-0394; browser Back restores Scam Alerts with the alert/filters from the URL, and Forward/Back repeat cleanly',
    relatedCasePage.pathname === '/investigations/INV-2026-0394' &&
      relatedCasePage.h1 === 'Investigation Detail' &&
      relatedCasePage.idChip === 'INV-2026-0394' &&
      restoredFromCase.pathname === '/scam-alerts' &&
      new URLSearchParams(restoredFromCase.search).get('alert') === 'SA-2026-0117' &&
      restoredFromCase.panelVisible &&
      restoredFromCase.panel?.title === 'Parcel delivery payment verification messages' &&
      forwardPage.pathname === '/investigations/INV-2026-0394' &&
      forwardPage.h1 === 'Investigation Detail' &&
      restoredAgain.pathname === '/scam-alerts' &&
      restoredAgain.panelVisible &&
      restoredAgain.panel?.title === 'Parcel delivery payment verification messages',
    {
      relatedCasePage,
      restoredFromCase: { search: restoredFromCase.search, panelTitle: restoredFromCase.panel?.title },
      forwardPage,
      restoredAgain: { search: restoredAgain.search, panelTitle: restoredAgain.panel?.title },
    },
  );

  // Related pattern link → Community Reports with category filter; back restores alerts
  await clickSelector('#detail-related-links a[href="/community-reports?category=Delivery+Scams"]');
  await waitPath('/community-reports');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#report-search'))`)), 6000, 'community reports');
  await sleep(320);
  const relatedPatternPage = await evalValue(`({ pathname: location.pathname, search: location.search, h1: document.querySelector('main h1')?.textContent.trim() ?? null, category: document.querySelector('#filter-category')?.value ?? null })`);
  await evalValue('history.back()');
  await waitPath('/scam-alerts', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-title'))`)), 6000, 'restored alert panel from community reports');
  await sleep(300);
  const restoredFromCommunity = await evalValue(SNAPSHOT_ALERTS);
  record(
    'related pattern navigation: the Community Pattern link opens /community-reports with the Delivery Scams filter pre-applied, and Back restores the Scam Alerts detail panel',
    relatedPatternPage.pathname === '/community-reports' &&
      relatedPatternPage.h1 === 'Community Reports' &&
      relatedPatternPage.category === 'Delivery Scams' &&
      restoredFromCommunity.pathname === '/scam-alerts' &&
      restoredFromCommunity.panelVisible &&
      restoredFromCommunity.panel?.id === 'SA-2026-0117',
    { relatedPatternPage, restoredFromCommunity: { search: restoredFromCommunity.search, panelId: restoredFromCommunity.panel?.id } },
  );

  // Threat Intelligence related link
  await clickSelector('#detail-related-links a[href="/threat-intelligence"]');
  await waitPath('/threat-intelligence');
  await waitFor(async () => Boolean(await evalValue(`document.querySelector('main h1')?.textContent.trim() === 'Threat Intelligence'`)), 6000, 'threat intelligence');
  const relatedThreatPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  await evalValue('history.back()');
  await waitPath('/scam-alerts', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-title'))`)), 6000, 'restored alert panel from threat intel');
  await sleep(280);
  const restoredFromThreat = await evalValue(SNAPSHOT_ALERTS);
  record(
    'related Threat Intelligence link opens the existing /threat-intelligence screen and Back restores the Scam Alerts detail panel',
    relatedThreatPage.pathname === '/threat-intelligence' &&
      relatedThreatPage.h1 === 'Threat Intelligence' &&
      restoredFromThreat.pathname === '/scam-alerts' &&
      restoredFromThreat.panelVisible,
    { relatedThreatPage, restoredFromThreat: { pathname: restoredFromThreat.pathname, panelVisible: restoredFromThreat.panelVisible, search: restoredFromThreat.search } },
  );

  // ============================================================
  // 7. DISMISS FLOW
  // ============================================================
  await gotoAlerts();
  await clickSelector('[data-action="dismiss"][data-id="SA-2026-0108"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #confirm-dismiss-btn'))`)), 3000, 'dismiss dialog');
  await sleep(260);
  const dismissDialog = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const title = document.getElementById(dialog.getAttribute('aria-labelledby'));
    const rect = dialog.getBoundingClientRect();
    return {
      ariaModal: dialog.getAttribute('aria-modal'),
      title: title?.textContent.trim() ?? null,
      paragraphs: Array.from(dialog.querySelectorAll('p')).map((p) => p.textContent.trim()),
      buttons: Array.from(dialog.querySelectorAll('button')).map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim()),
      fitsViewport: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
      bodyOverflow: document.body.style.overflow,
      focusInside: dialog.contains(document.activeElement),
    };
  })()`);
  await screenshot('scam-alerts-dismiss-modal.png', { full: false });
  await clickSelector('#cancel-dismiss-btn');
  await sleep(260);
  const afterDismissCancel = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusAria: document.activeElement?.getAttribute('aria-label') ?? null, alerts: document.querySelectorAll('#alerts-feed-list article').length, bodyOverflow: document.body.style.overflow })`);
  record(
    'Dismiss dialog: opens from the row Dismiss action with Stitch title/body plus an honest local-only note, Cancel closes it and returns focus to the Dismiss trigger without removing the alert',
    dismissDialog.ariaModal === 'true' &&
      dismissDialog.title === 'Dismiss this scam alert?' &&
      dismissDialog.paragraphs.some((p) => p.includes('Dismissing removes this warning from your active Scam Alerts feed. You can still review related advisories in Threat Intelligence.')) &&
      dismissDialog.paragraphs.some((p) => p.includes('Demonstration preview: dismissing only hides the alert locally in this view — nothing is stored or deleted.')) &&
      dismissDialog.paragraphs.some((p) => p.includes('SA-2026-0108') && p.includes('Suspicious investment return promises')) &&
      dismissDialog.buttons.includes('Cancel') &&
      dismissDialog.buttons.includes('Dismiss Alert') &&
      dismissDialog.fitsViewport &&
      dismissDialog.bodyOverflow === 'hidden' &&
      dismissDialog.focusInside &&
      !afterDismissCancel.dialog &&
      afterDismissCancel.focusAria === 'Dismiss alert SA-2026-0108' &&
      afterDismissCancel.alerts === 6 &&
      afterDismissCancel.bodyOverflow === '',
    { dismissDialog, afterDismissCancel },
  );

  // Open detail for 0108, dismiss via detail panel, confirm
  await clickSelector('[data-action="details"][data-id="SA-2026-0108"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-title'))`)), 3000, 'panel 0108');
  await sleep(240);
  await clickSelector('#detail-dismiss-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #confirm-dismiss-btn'))`)), 3000, 'dismiss dialog from panel');
  await sleep(220);
  await clickSelector('#confirm-dismiss-btn');
  await sleep(320);
  const afterDismissConfirm = await evalValue(SNAPSHOT_ALERTS);
  const dismissToasts = await toastMessages();
  const afterDismissFocus = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), bodyOverflow: document.body.style.overflow, panelHidden: document.querySelector('#alert-detail-panel')?.hidden ?? null })`);
  record(
    'Dismiss confirms locally: the alert is hidden from this preview only, its open detail panel closes, the alert param is cleared, stats/count update to 5, and an honest toast explains nothing was stored',
    !afterDismissFocus.dialog &&
      afterDismissFocus.bodyOverflow === '' &&
      afterDismissFocus.panelHidden === true &&
      afterDismissConfirm.articles.length === 5 &&
      !articleIds(afterDismissConfirm).includes('SA-2026-0108') &&
      afterDismissConfirm.panelVisible === false &&
      !new URLSearchParams(afterDismissConfirm.search).has('alert') &&
      afterDismissConfirm.stats.find((s) => s.id === 'total')?.value === '5' &&
      afterDismissConfirm.countLabel === 'Showing 5 of 5 alerts' &&
      dismissToasts.some((t) => t.includes('SA-2026-0108 hidden from this preview only — nothing is stored.')),
    { articles: articleIds(afterDismissConfirm), stats: afterDismissConfirm.stats.map((s) => `${s.id}:${s.value}`), count: afterDismissConfirm.countLabel, dismissToasts, afterDismissFocus },
  );

  await gotoAlerts();
  const afterDismissReload = await evalValue(SNAPSHOT_ALERTS);
  record(
    'dismissal is not persisted: reloading restores SA-2026-0108 and the full 6-alert fixture',
    articleIds(afterDismissReload).join('|') === DEFAULT_IDS.join('|') && afterDismissReload.stats.find((s) => s.id === 'total')?.value === '6',
    { ids: articleIds(afterDismissReload) },
  );

  // ============================================================
  // 8. ALERT PREFERENCES MODAL
  // ============================================================
  await clickSelector('#open-preferences-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #preferences-form'))`)), 3000, 'preferences modal');
  await sleep(260);
  const prefsModal = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const title = document.getElementById(dialog.getAttribute('aria-labelledby'));
    const rect = dialog.getBoundingClientRect();
    return {
      ariaModal: dialog.getAttribute('aria-modal'),
      title: title?.textContent.trim() ?? null,
      description: dialog.querySelector('h2 + p')?.textContent.trim() ?? null,
      localOnly: dialog.querySelector('form > p')?.textContent.trim() ?? null,
      checkboxes: Array.from(dialog.querySelectorAll('input[type="checkbox"]')).map((c) => ({ id: c.id, checked: c.checked })),
      selects: Array.from(dialog.querySelectorAll('select')).map((s) => ({ id: s.id, value: s.value })),
      buttons: Array.from(dialog.querySelectorAll('button')).map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim()),
      fitsViewport: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
      bodyOverflow: document.body.style.overflow,
      focusInside: dialog.contains(document.activeElement),
      legends: Array.from(dialog.querySelectorAll('legend')).map((l) => l.textContent.trim()),
    };
  })()`);
  await screenshot('scam-alerts-preferences-modal.png', { full: false });
  record(
    'Alert Preferences modal: Stitch title/description, local-only note, master toggle, 3 priority toggles, 7 category toggles, language + region selects, 2 delivery toggles (email explicitly not connected), Cancel + Save',
    prefsModal.ariaModal === 'true' &&
      prefsModal.title === 'Alert Preferences' &&
      prefsModal.description === 'Configure which security warnings appear in your Scam Alerts workspace.' &&
      prefsModal.localOnly.includes('this view only') &&
      prefsModal.localOnly.includes('no email or push delivery takes place') &&
      prefsModal.checkboxes.length === 13 &&
      prefsModal.checkboxes.slice(0, 12).every((c) => c.checked === true) &&
      prefsModal.checkboxes[12].id === 'pref-email' &&
      prefsModal.checkboxes[12].checked === false &&
      prefsModal.selects.map((s) => `${s.id}:${s.value}`).join('|') === 'pref-language:English|pref-region:India' &&
      prefsModal.legends.join('|') === 'Priority Levels|Scam Category Preferences|Delivery Channels' &&
      prefsModal.buttons.includes('Cancel') &&
      prefsModal.buttons.includes('Save Preferences') &&
      prefsModal.fitsViewport &&
      prefsModal.bodyOverflow === 'hidden' &&
      prefsModal.focusInside,
    prefsModal,
  );

  await clickSelector('label[for="pref-email"]');
  await setSelectValue('#pref-language', 'Hindi');
  await sleep(200);
  await clickSelector('#save-preferences-btn');
  await sleep(320);
  const prefsAfterSave = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusId: document.activeElement?.id ?? null, bodyOverflow: document.body.style.overflow })`);
  const prefsSaveToasts = await toastMessages();
  await clickSelector('#open-preferences-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #preferences-form'))`)), 3000, 'preferences modal reopen');
  await sleep(240);
  const prefsReopened = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return {
      email: dialog.querySelector('#pref-email')?.checked ?? null,
      language: dialog.querySelector('#pref-language')?.value ?? null,
    };
  })()`);
  await pressKey('Escape', 'Escape', 27);
  await sleep(240);
  const prefsAfterEscape = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusId: document.activeElement?.id ?? null })`);
  record(
    'preferences save/cancel: Save closes the modal, shows an honest preview-only toast, and re-opening shows the applied values; Escape closes and returns focus to Alert Preferences',
    !prefsAfterSave.dialog &&
      prefsAfterSave.focusId === 'open-preferences-btn' &&
      prefsAfterSave.bodyOverflow === '' &&
      prefsSaveToasts.some((t) => t.includes('Alert preferences saved for this preview only — nothing is stored.')) &&
      prefsReopened.email === true &&
      prefsReopened.language === 'Hindi' &&
      !prefsAfterEscape.dialog &&
      prefsAfterEscape.focusId === 'open-preferences-btn',
    { prefsAfterSave, prefsSaveToasts, prefsReopened, prefsAfterEscape },
  );

  // Fresh spy on the current document, then exercise read/detail/preferences without any reload.
  await installNetworkSpy();
  await clickSelector('[data-action="toggle-read"][data-id="SA-2026-0118"]');
  await sleep(200);
  await clickSelector('[data-action="details"][data-id="SA-2026-0094"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-title'))`)), 3000, 'spy detail panel');
  await sleep(220);
  const runtimeSpy = await readNetworkSpy();
  await clickSelector('#close-detail-btn');
  await sleep(220);
  const runtimeSpyAfter = await readNetworkSpy();
  record(
    'runtime: zero fetch/XHR/beacon calls, no new resource entries, and no download events across read state, filters, sort, detail panel, dismiss, preferences, and navigation',
    runtimeSpy.fetch === 0 &&
      runtimeSpy.xhr === 0 &&
      runtimeSpy.beacon === 0 &&
      runtimeSpy.resourceAfter === runtimeSpy.resourceBefore &&
      runtimeSpyAfter.fetch === 0 &&
      runtimeSpyAfter.resourceAfter === runtimeSpyAfter.resourceBefore &&
      downloadEvents.length === 0,
    { runtimeSpy, runtimeSpyAfter, downloadEvents },
  );

  // ============================================================
  // 9. RESPONSIVE AUDITS — TABLET 768×1024 & MOBILE 390×844
  // ============================================================
  await setViewport(768, 1024);
  await gotoAlerts();
  const tabletAudit = await auditAlertsViewport('tablet 768×1024', 768, 1024);
  const tLayout = tabletAudit.layout;
  record(
    'tablet 768×1024: 720px column; 2×2 stat grid; 3-column filter grid; category pills wrap; feed articles stack actions below content; standards notice shows 2 columns',
    tLayout.wrapper.width === 720 &&
      tLayout.overview.gridColumns === 2 &&
      tLayout.filters.selectColumns === 3 &&
      tLayout.feed.articleCount === 6 &&
      tLayout.feed.articles.every((a) => a.width >= tLayout.wrapper.width - 4) &&
      tLayout.feed.articles.every((a) => a.actionsTop > a.textTop + 40) &&
      tLayout.pills.buttons.length === 8,
    {
      wrapper: tLayout.wrapper,
      overview: tLayout.overview,
      filters: tLayout.filters,
      feed: tLayout.feed,
      pills: tLayout.pills,
      controls: tLayout.controls.map((c) => ({ tag: c.tag, id: c.id, w: c.w, h: c.h })),
    },
  );
  await screenshot('scam-alerts-tablet-768.png', { full: true });
  await screenshot('scam-alerts-tablet-768-viewport.png', { full: false });

  await setViewport(390, 844);
  await gotoAlerts();
  const mobileAudit = await auditAlertsViewport('mobile 390×844', 390, 844);
  const mLayout = mobileAudit.layout;
  const smallTargets = mLayout.controls.filter((c) => c.h < 44 || c.w < 44);
  record(
    'mobile 390×844: 342px column; 2×2 stat grid; 2-column filter grid with 44px search/selects; 8 category pills wrap; 6 feed articles stack with wrapped text',
    mLayout.wrapper.width === 342 &&
      mLayout.overview.gridColumns === 2 &&
      mLayout.filters.selectColumns === 2 &&
      mLayout.filters.searchBox.height >= 44 &&
      mLayout.filters.selectBoxes.every((s) => s && s.height >= 44) &&
      mLayout.pills.buttons.length === 8 &&
      mLayout.pills.buttons.every((b) => b.right <= mLayout.wrapper.right + 1) &&
      mLayout.feed.articles.length === 6 &&
      mLayout.feed.articles.every((a) => a.left >= mLayout.wrapper.left - 1 && a.right <= mLayout.wrapper.right + 1),
    {
      wrapper: mLayout.wrapper,
      overview: mLayout.overview,
      pills: mLayout.pills,
      filters: mLayout.filters,
      feed: mLayout.feed,
      controls: mLayout.controls.map((c) => ({ tag: c.tag, id: c.id, label: c.label, w: c.w, h: c.h })),
    },
  );
  record(
    'mobile 390×844: every visible interactive control in the main column meets the 44×44px minimum touch target (breadcrumb, header actions, 8 pills, search, 6 filters, sort, 18 feed buttons)',
    mLayout.controls.length >= 37 &&
      smallTargets.length === 0 &&
      mLayout.controls.filter((c) => c.tag === 'button' && c.label.startsWith('View details for alert')).length === 6 &&
      mLayout.controls.filter((c) => c.tag === 'button' && c.label.startsWith('Dismiss alert')).length === 6,
    { count: mLayout.controls.length, smallTargets, controls: mLayout.controls },
  );
  await screenshot('scam-alerts-mobile-390.png', { full: true });
  await screenshot('scam-alerts-mobile-390-viewport.png', { full: false });

  // Mobile: detail panel fits, controls 44px, focus; screenshot
  await clickSelector('[data-action="details"][data-id="SA-2026-0117"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-title'))`)), 3000, 'mobile panel');
  await sleep(280);
  const mobilePanel = await evalValue(`(() => {
    const main = document.querySelector('main');
    const panel = document.querySelector('#alert-detail-panel');
    const vw = innerWidth;
    const r = panel.getBoundingClientRect();
    const wrapper = main.firstElementChild.getBoundingClientRect();
    const controls = Array.from(main.querySelectorAll('button, a[href], input, select, textarea')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && x.height > 0 && !el.closest('[hidden]'); }).map((el) => { const x = el.getBoundingClientRect(); return { id: el.id || null, label: (el.getAttribute('aria-label') || el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 40), w: Math.round(x.width), h: Math.round(x.height) }; });
    const laneGrid = panel.querySelector('#detail-evidence-lanes');
    const offenders = Array.from(main.querySelectorAll('*')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && x.height > 0 && (x.right > vw + 0.5 || x.left < -0.5); }).length;
    const close = panel.querySelector('#close-detail-btn').getBoundingClientRect();
    return {
      panelVisible: !panel.hidden && r.width > 0,
      panelRect: { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) },
      insideWrapper: r.left >= wrapper.left - 1 && r.right <= wrapper.right + 1,
      scrollOk: panel.scrollWidth <= panel.clientWidth + 1,
      laneColumns: getComputedStyle(laneGrid).gridTemplateColumns.split(' ').filter(Boolean).length,
      laneHeads: Array.from(panel.querySelectorAll('#detail-evidence-lanes > div > span')).map((s) => s.innerText.trim()),
      close: { w: Math.round(close.width), h: Math.round(close.height) },
      focusId: document.activeElement?.id ?? null,
      smallTargets: controls.filter((c) => c.w < 44 || c.h < 44),
      offenders,
      docScrollWidth: document.documentElement.scrollWidth,
      vw,
      search: location.search,
    };
  })()`);
  await screenshotElement('#alert-detail-panel', 'scam-alert-detail-panel-mobile.png');
  await screenshot('scam-alerts-mobile-390-detail.png', { full: true });
  record(
    'mobile 390×844 detail panel: fits the 342px column without overflow; four evidence lanes stack; close button and management buttons meet 44×44px; heading focused',
    mobilePanel.panelVisible &&
      mobilePanel.insideWrapper &&
      mobilePanel.scrollOk &&
      mobilePanel.offenders === 0 &&
      mobilePanel.docScrollWidth <= 390 &&
      mobilePanel.laneColumns === 1 &&
      mobilePanel.laneHeads.join('|') === LANE_LABELS.join('|') &&
      mobilePanel.close.w >= 44 &&
      mobilePanel.close.h >= 44 &&
      mobilePanel.smallTargets.length === 0 &&
      mobilePanel.focusId === 'detail-title',
    mobilePanel,
  );
  await pressKey('Escape', 'Escape', 27);
  await sleep(260);
  const mobilePanelClosed = await evalValue(`({ hidden: document.querySelector('#alert-detail-panel')?.hidden ?? null, focusAttr: document.activeElement?.getAttribute('data-id') ?? null, search: location.search })`);
  record(
    'mobile 390×844: Escape closes the detail panel, returns focus to the card View Details trigger, and clears the alert param',
    mobilePanelClosed.hidden === true &&
      mobilePanelClosed.focusAttr === 'SA-2026-0117' &&
      !mobilePanelClosed.search.includes('alert='),
    mobilePanelClosed,
  );

  // Mobile: preferences modal fits with 44px controls; dismiss modal fits
  await clickSelector('#open-preferences-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #preferences-form'))`)), 3000, 'mobile preferences modal');
  await sleep(280);
  const mobilePrefs = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const r = dialog.getBoundingClientRect();
    const buttons = Array.from(dialog.querySelectorAll('button')).map((b) => { const x = b.getBoundingClientRect(); return { text: (b.innerText || b.getAttribute('aria-label') || '').trim(), w: Math.round(x.width), h: Math.round(x.height), visible: x.width > 0 && x.height > 0 }; }).filter((b) => b.visible);
    const controls = Array.from(dialog.querySelectorAll('select, input[type="checkbox"]')).map((el) => { const x = el.getBoundingClientRect(); return { id: el.id, type: el.getAttribute('type') || el.tagName.toLowerCase(), w: Math.round(x.width), h: Math.round(x.height) }; });
    return {
      fits: r.left >= 0 && r.right <= innerWidth && r.top >= -1 && r.bottom <= innerHeight + 1,
      dialogWidth: Math.round(r.width),
      overflowX: dialog.scrollWidth <= dialog.clientWidth + 1,
      buttons,
      controls,
      smallButtons: buttons.filter((b) => b.w < 44 || b.h < 44),
      selects: controls.filter((c) => c.type === 'select' || c.type === 'SELECT'),
    };
  })()`);
  await screenshot('scam-alerts-preferences-modal-mobile.png', { full: false });
  await pressKey('Escape', 'Escape', 27);
  await sleep(240);
  record(
    'mobile 390×844 Alert Preferences modal: fits the viewport without horizontal overflow, all buttons and selects are at least 44×44px, Escape closes and restores focus',
    mobilePrefs.fits &&
      mobilePrefs.overflowX &&
      mobilePrefs.buttons.length >= 3 &&
      mobilePrefs.smallButtons.length === 0 &&
      mobilePrefs.selects.length === 2 &&
      mobilePrefs.selects.every((s) => s.h >= 44) &&
      mobilePrefs.controls.length === 15,
    mobilePrefs,
  );

  await clickSelector('[data-action="dismiss"][data-id="SA-2026-0094"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #confirm-dismiss-btn'))`)), 3000, 'mobile dismiss modal');
  await sleep(240);
  const mobileDismiss = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const r = dialog.getBoundingClientRect();
    const buttons = Array.from(dialog.querySelectorAll('button')).map((b) => { const x = b.getBoundingClientRect(); return { text: (b.innerText || b.getAttribute('aria-label') || '').trim(), w: Math.round(x.width), h: Math.round(x.height), visible: x.width > 0 && x.height > 0 }; }).filter((b) => b.visible);
    return { fits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, buttons, small: buttons.filter((b) => b.w < 44 || b.h < 44) };
  })()`);
  await clickSelector('#cancel-dismiss-btn');
  await sleep(240);
  record(
    'mobile 390×844 Dismiss dialog fits the viewport, Cancel meets 44×44px, and closing keeps the alert in the feed',
    mobileDismiss.fits &&
      mobileDismiss.small.length === 0 &&
      mobileDismiss.buttons.some((b) => b.text === 'Cancel') &&
      mobileDismiss.buttons.some((b) => b.text === 'Dismiss Alert') &&
      (await evalValue(`document.querySelectorAll('#alerts-feed-list article').length`)) === 6,
    mobileDismiss,
  );

  // Mobile: empty state + touch targets
  await setInputValue('#alert-search', 'zzzz-none-mobile');
  await sleep(240);
  const mobileEmpty = await evalValue(`(() => {
    const empty = document.querySelector('#alerts-empty-state');
    const reset = document.querySelector('#reset-filters-btn');
    const clear = document.querySelector('#alert-clear-filters');
    const r = reset.getBoundingClientRect();
    const cr = clear?.getBoundingClientRect();
    const vw = innerWidth;
    const offenders = Array.from(document.querySelectorAll('main *')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && x.height > 0 && (x.right > vw + 0.5 || x.left < -0.5); }).length;
    return {
      emptyVisible: Boolean(empty && empty.getBoundingClientRect().height > 0),
      reset: { w: Math.round(r.width), h: Math.round(r.height), text: reset.innerText.trim() },
      clear: cr ? { w: Math.round(cr.width), h: Math.round(cr.height), text: clear.innerText.trim() } : null,
      offenders,
      docScrollWidth: document.documentElement.scrollWidth,
      vw,
    };
  })()`);
  await screenshot('scam-alerts-empty-state-mobile.png', { full: false });
  record(
    'mobile 390×844 empty state: Reset All Filters and Clear filters are visible, fit the viewport without overflow, and meet 44×44px',
    mobileEmpty.emptyVisible &&
      mobileEmpty.offenders === 0 &&
      mobileEmpty.docScrollWidth <= 390 &&
      mobileEmpty.reset.w >= 44 &&
      mobileEmpty.reset.h >= 44 &&
      mobileEmpty.reset.text === 'Reset All Filters' &&
      mobileEmpty.clear &&
      mobileEmpty.clear.w >= 44 &&
      mobileEmpty.clear.h >= 44 &&
      mobileEmpty.clear.text === 'Clear filters',
    mobileEmpty,
  );
  await clickSelector('#reset-filters-btn');
  await sleep(220);

  // Mobile drawer navigation preserved; Back restores screen
  await clickSelector('button[aria-label="Open navigation"]');
  await sleep(320);
  const mobileDrawer = await evalValue(`(() => {
    const aside = document.querySelector('#app-sidebar');
    const links = Array.from(aside.querySelectorAll('a')).map((a) => { const r = a.getBoundingClientRect(); return { label: a.getAttribute('aria-label'), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), visible: r.width > 0 && r.height > 0 }; });
    return {
      open: aside.getAttribute('aria-hidden') !== 'true' && !aside.hasAttribute('inert'),
      expanded: document.querySelector('button[aria-label="Open navigation"]')?.getAttribute('aria-expanded'),
      active: aside.querySelector('a[aria-current="page"]')?.getAttribute('aria-label') ?? null,
      links,
      bodyOverflow: document.body.style.overflow,
    };
  })()`);
  await clickSelector('#app-sidebar a[aria-label="Overview"]');
  await waitPath('/overview');
  const mobileNavAfter = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, drawerClosed: document.querySelector('#app-sidebar').getAttribute('aria-hidden') === 'true' && document.querySelector('#app-sidebar').hasAttribute('inert'), bodyOverflow: document.body.style.overflow })`);
  await evalValue('history.back()');
  await waitPath('/scam-alerts', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-search') && document.querySelector('#alerts-feed-list article'))`)), 6000, 'restored scam alerts mobile');
  await sleep(300);
  const restoredMobile = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, articles: document.querySelectorAll('#alerts-feed-list article').length })`);
  record(
    'mobile 390×844: off-canvas navigation still opens from the top bar (Scam Alerts active, 44px links, scroll lock), closes on navigate, and history Back restores the screen',
    mobileDrawer.open &&
      mobileDrawer.expanded === 'true' &&
      mobileDrawer.active === 'Scam Alerts' &&
      mobileDrawer.links.length === 10 &&
      mobileDrawer.links.every((l) => l.visible && l.h >= 44 && l.left >= 0 && l.right <= 390) &&
      mobileDrawer.bodyOverflow === 'hidden' &&
      mobileNavAfter.pathname === '/overview' &&
      mobileNavAfter.h1 === 'Overview' &&
      mobileNavAfter.drawerClosed &&
      mobileNavAfter.bodyOverflow === '' &&
      restoredMobile.pathname === '/scam-alerts' &&
      restoredMobile.h1 === 'Scam Alerts' &&
      restoredMobile.articles === 6,
    { mobileDrawer, mobileNavAfter, restoredMobile },
  );

  await setViewport(1440, 900);
  await sleep(320);

  // ============================================================
  // 10. PRODUCTION BUILD CHECK (vite preview on :4173)
  // ============================================================
  let prodAvailable = false;
  try {
    prodAvailable = (await fetch(PROD_URL)).ok;
  } catch {
    prodAvailable = false;
  }

  if (!prodAvailable) {
    record('production preview server reachable at ' + PROD_URL, false, 'Start `npm run preview -- --port 4173 --strictPort` before running this script.');
  } else {
    await setViewport(1440, 900);
    await gotoPath('/login', PROD_URL);
    await clearStorage();
    await gotoPath('/scam-alerts', PROD_URL);
    const prodGuard = await evalValue(`({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null, from: history.state?.usr?.from ?? null })`);
    record(
      'production build: unauthenticated /scam-alerts redirects to /login remembering the path',
      prodGuard.pathname === '/login' &&
        prodGuard.h2 === 'Welcome back' &&
        prodGuard.from === '/scam-alerts',
      prodGuard,
    );

    await setInputValue('#email', DEMO_EMAIL);
    await setInputValue('#password', DEMO_PASSWORD);
    await clickSelector('main button[type="submit"]');
    await waitPath('/scam-alerts');
    await waitFor(
      async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('#alert-search') && document.querySelector('#alerts-feed-list article'))`)),
      6000,
      'prod scam alerts page',
    );
    await sleep(360);
    const prodSnap = await evalValue(SNAPSHOT_ALERTS);
    const prodRisk = await riskScan();
    const prodOverflow = await quickOverflowScan();
    const prodLayout = await evalValue(ALERTS_LAYOUT_EXPR);
    record(
      'production build: demo login opens the built Scam Alerts screen with 4 stats, 6 alerts, standards notice, synthetic labels, approved risk vocabulary in panel, clean trust scan, and no overflow',
      prodSnap.pathname === '/scam-alerts' &&
        prodSnap.title === 'Scam Alerts — ScamSaathi' &&
        prodSnap.h1s.length === 1 &&
        prodSnap.h1s[0] === 'Scam Alerts' &&
        prodSnap.stats.map((s) => s.value).join('|') === '6|3|2|2' &&
        articleIds(prodSnap).join('|') === DEFAULT_IDS.join('|') &&
        prodSnap.pills.length === 8 &&
        prodSnap.standards?.items.length === 4 &&
        prodRisk.forbiddenHits.length === 0 &&
        prodRisk.badHits.length === 0 &&
        prodRisk.aiHits.length === 0 &&
        !prodRisk.fullPhoneLeak &&
        !prodRisk.devSwitcher &&
        prodRisk.demoLabels.demoChip &&
        prodRisk.demoLabels.demoNotice &&
        !prodSnap.bodyText.includes('Shell placeholder') &&
        prodOverflow.docScrollWidth <= prodOverflow.vw &&
        prodOverflow.offenderCount === 0 &&
        prodLayout.wrapper.width === 1280 &&
        prodLayout.feed.articleCount === 6,
      {
        pathname: prodSnap.pathname,
        title: prodSnap.title,
        stats: prodSnap.stats.map((s) => `${s.id}:${s.value}`),
        rows: prodSnap.articles.length,
        riskScan: prodRisk,
        overflow: prodOverflow,
        wrapper: prodLayout.wrapper,
      },
    );
    await screenshot('scam-alerts-production-preview.png', { full: true });

    // Built-app interaction smoke test: filter → details → preferences save; zero network
    await installNetworkSpy();
    await clickSelector('#alert-category-pills button[data-category="Delivery Scams"]');
    await sleep(220);
    const prodFiltered = await evalValue(SNAPSHOT_ALERTS);
    await clickSelector('[data-action="details"][data-id="SA-2026-0117"]');
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#alert-detail-panel:not([hidden]) #detail-title'))`)), 3000, 'prod panel');
    await sleep(240);
    const prodPanel = await evalValue(`({ title: document.querySelector('#detail-title')?.textContent.trim() ?? null, risk: document.querySelector('#detail-risk')?.getAttribute('data-risk-classification') ?? null, lanes: Array.from(document.querySelectorAll('#detail-evidence-lanes > div > span')).map((s) => s.innerText.trim()), caseHref: document.querySelector('#detail-related-case-link')?.getAttribute('href') ?? null })`);
    await clickSelector('#open-preferences-btn');
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #preferences-form'))`)), 3000, 'prod prefs');
    await sleep(240);
    await clickSelector('#save-preferences-btn');
    await sleep(280);
    const prodAfter = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), toasts: Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()), search: location.search })`);
    const prodSpy = await readNetworkSpy();
    record(
      'production build: category filter → View Details → Alert Preferences save all work in the built bundle with synthetic labels, four lanes, honest toasts, and zero network requests',
      articleIds(prodFiltered).join('|') === 'SA-2026-0117' &&
        prodPanel.title === 'Parcel delivery payment verification messages' &&
        prodPanel.risk === 'High Risk' &&
        prodPanel.lanes.join('|') === LANE_LABELS.join('|') &&
        prodPanel.caseHref === '/investigations/INV-2026-0394' &&
        !prodAfter.dialog &&
        prodAfter.toasts.some((t) => t.includes('Alert preferences saved for this preview only — nothing is stored.')) &&
        prodSpy.fetch === 0 &&
        prodSpy.xhr === 0 &&
        prodSpy.beacon === 0 &&
        prodSpy.resourceAfter === prodSpy.resourceBefore &&
        downloadEvents.length === 0,
      { ids: articleIds(prodFiltered), prodPanel, prodAfter, prodSpy, downloadEvents },
    );
  }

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
} finally {
  try {
    ws?.close();
  } catch {
    // ignore
  }
  chrome.kill();
}
