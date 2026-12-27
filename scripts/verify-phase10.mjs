import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE10_PROD_URL ?? 'http://localhost:4173';
const PORT = 9361;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase10');
const outDir = path.resolve('docs/verification/phase-10');
const shotsDir = path.join(outDir, 'screenshots');

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

const DEFAULT_IDS = [
  'CR-2026-0842',
  'CR-2026-0835',
  'CR-2026-0829',
  'CR-2026-0821',
  'CR-2026-0814',
  'CR-2026-0802',
  'CR-2026-0791',
  'CR-2026-0780',
];
const OLDEST_IDS = [
  'CR-2026-0780',
  'CR-2026-0791',
  'CR-2026-0802',
  'CR-2026-0814',
  'CR-2026-0821',
  'CR-2026-0829',
  'CR-2026-0835',
  'CR-2026-0842',
];
const MASKED_PHONE = '+91-98***-**82';
const SUBMISSION_DESCRIPTION =
  'Call me on +91-98200-01482 or email ravi.sharma@example.com. Pay at https://pay-verify-billing.net/login?token=abc123 and account 123456789012.';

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

async function gotoReports(query = '', base = APP_URL) {
  await gotoPath(`/community-reports${query}`, base);
  await waitFor(
    async () => await evalValue(`document.readyState === 'complete' && Boolean(document.querySelector('#report-search'))`),
    8000,
    'community reports page',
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
  phase: '10',
  startedAt: new Date().toISOString(),
  checks: {},
  screenshots: [],
  consoleErrors,
};

// ------------------------------------------------------------
// Snapshot expressions
// ------------------------------------------------------------

const SNAPSHOT_CR = `(() => {
  const main = document.querySelector('main');
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const crumbs = Array.from(main.querySelectorAll('nav[aria-label="Breadcrumb"] li')).map((li) => {
    const a = li.querySelector('a');
    const cur = li.querySelector('[aria-current="page"]');
    return { text: txt(cur ?? a ?? li), href: a ? a.getAttribute('href') : null, current: Boolean(cur) };
  });
  const notice = main.querySelector('#community-demo-notice');
  const stats = Array.from(main.querySelectorAll('[data-report-stat]')).map((el) => ({
    id: el.getAttribute('data-report-stat'),
    title: txt(el.querySelector(':scope > div > span:first-child')),
    tag: txt(el.querySelector(':scope > div > span:last-child')),
    value: txt(el.querySelector('[data-report-stat-value]')),
    caption: txt(el.querySelector(':scope > span:last-child')),
  }));
  const search = main.querySelector('#report-search');
  const selects = ['filter-category', 'filter-submission', 'filter-status', 'filter-date', 'filter-language', 'filter-region'].map((id) => {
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
  const sortSelect = main.querySelector('#report-sort');
  const tableWrap = main.querySelector('#cr-table-wrap');
  const headers = Array.from(main.querySelectorAll('#cr-table-wrap thead th')).map((th) => ({
    text: (th.textContent || '').trim(),
    ariaSort: th.getAttribute('aria-sort'),
    hasButton: Boolean(th.querySelector('button')),
    buttonLabel: th.querySelector('button')?.getAttribute('aria-label') ?? null,
  }));
  const rows = Array.from(main.querySelectorAll('#cr-table-wrap tbody tr')).map((tr) => {
    const tds = Array.from(tr.querySelectorAll('td'));
    const btn = tr.querySelector('[data-view-report]');
    return {
      id: txt(tds[0]),
      title: txt(tds[1]),
      category: txt(tds[2]),
      type: txt(tds[3]),
      date: txt(tds[4]),
      status: txt(tds[5]?.querySelector('span')),
      similar: txt(tds[6]),
      actionText: txt(btn),
      actionAria: btn?.getAttribute('aria-label') ?? null,
      ariaExpanded: btn?.getAttribute('aria-expanded') ?? null,
      ariaControls: btn?.getAttribute('aria-controls') ?? null,
      rowClass: tr.className,
    };
  });
  const cards = Array.from(main.querySelectorAll('#cr-cards > li > article')).map((card) => {
    const top = card.children[0];
    const bottom = card.children[2];
    const btn = card.querySelector('[data-view-report]');
    return {
      id: txt(top?.querySelector('span.font-mono')),
      date: txt(top?.querySelector('span.font-body')),
      actionText: txt(btn),
      actionAria: btn?.getAttribute('aria-label') ?? null,
      ariaExpanded: btn?.getAttribute('aria-expanded') ?? null,
      ariaControls: btn?.getAttribute('aria-controls') ?? null,
      title: txt(card.querySelector('h3')),
      categoryType: txt(card.querySelector('h3 + span')),
      status: txt(bottom?.querySelector(':scope > span')),
      similar: txt(bottom?.querySelector('span.font-mono')),
      cardClass: card.className,
    };
  });
  const empty = main.querySelector('#cr-empty-state');
  const emptyState = empty ? {
    visible: visible(empty),
    heading: txt(empty.querySelector('h2')),
    body: txt(empty.querySelector('p')),
    resetLabel: txt(main.querySelector('#cr-empty-reset-btn')),
  } : null;
  const panelSection = main.querySelector('#cr-detail-panel');
  const panelVisible = visible(panelSection);
  let panel = null;
  if (panelVisible) {
    const p = panelSection;
    const ptxt = (sel) => txt(p.querySelector(sel));
    panel = {
      advisoryIdText: ptxt('#detail-report-id'),
      title: ptxt('#detail-report-title'),
      titleTag: p.querySelector('#detail-report-title')?.tagName ?? null,
      status: ptxt('#detail-report-status'),
      statusDashed: (p.querySelector('#detail-report-status span')?.className || '').includes('border-dashed'),
      abuseLabel: ptxt('#flag-abuse-btn'),
      closeLabel: ptxt('#close-cr-detail-btn'),
      meta: Array.from(p.querySelectorAll('.grid.grid-cols-2 > div')).map((d) => ({ label: txt(d.querySelector('span')), value: txt(d.querySelector('p')) })),
      description: ptxt('#detail-cr-desc'),
      evidence: ptxt('#detail-cr-evidence'),
      indicators: Array.from(p.querySelectorAll('#detail-cr-indicators > li')).map((li) => txt(li)),
      moderation: ptxt('#detail-cr-mod-notes'),
      h3s: Array.from(p.querySelectorAll('h3')).map((h) => txt(h)),
      h4s: Array.from(p.querySelectorAll('h4')).map((h) => txt(h)),
      lanes: Array.from(p.querySelectorAll('.grid.xl\\\\:grid-cols-4 > div')).map((d) => ({ heading: txt(d.querySelector('h4')), body: txt(d.querySelector('p')), dashed: (d.className || '').includes('border-dashed') })),
      body: txt(p),
    };
  }
  const patternsSection = main.querySelector('section[aria-label="Emerging community patterns"]');
  const patterns = Array.from(main.querySelectorAll('[data-cluster]')).map((c) => {
    const btn = c.querySelector('[data-cluster-filter]');
    return {
      id: c.getAttribute('data-cluster'),
      monoId: txt(c.querySelector('span.font-mono')),
      status: txt(c.querySelector(':scope > div > div > span.inline-flex')),
      title: txt(c.querySelector('h3')),
      description: txt(c.querySelector('h3 + p')),
      countLine: txt(c.querySelector('strong')?.parentElement),
      count: txt(c.querySelector('strong')),
      viewLabel: txt(btn),
      aria: btn?.getAttribute('aria-label') ?? null,
      clusterFilter: btn?.getAttribute('data-cluster-filter') ?? null,
    };
  });
  const privacySection = main.querySelector('section[aria-label="Privacy and trust notice"]');
  const privacy = privacySection ? {
    heading: txt(privacySection.querySelector('h2')),
    items: Array.from(privacySection.querySelectorAll('li')).map((li) => txt(li)),
  } : null;
  return {
    pathname: location.pathname,
    search: location.search,
    title: document.title,
    h1s: Array.from(main.querySelectorAll('h1')).map((h) => txt(h)),
    description: txt(main.querySelector('header > div > div > p')),
    crumbs,
    demoChip: txt(main.querySelector('#community-demo-chip')),
    headerCount: txt(main.querySelector('#header-total-count-wrap')),
    snapshotText: txt(main.querySelector('#community-snapshot')),
    submitLabel: txt(main.querySelector('#open-submit-modal-btn')),
    demoNotice: { role: notice?.getAttribute('role') ?? null, text: txt(notice) },
    stats,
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
      label: txt(main.querySelector('label[for="report-sort"]')),
    },
    countLabel: txt(main.querySelector('#cr-count-label')),
    countLive: main.querySelector('#cr-count-label')?.getAttribute('aria-live') ?? null,
    clearExists: Boolean(main.querySelector('#cr-clear-btn')),
    tableVisible: visible(tableWrap),
    tableScrollOk: tableWrap ? tableWrap.scrollWidth <= tableWrap.clientWidth + 1 : null,
    tableCaption: txt(main.querySelector('#cr-table-wrap caption')),
    headers,
    rows,
    cardsVisible: visible(main.querySelector('#cr-cards')),
    cards,
    emptyState,
    panelVisible,
    panel,
    patternsHeading: txt(patternsSection?.querySelector('h2')),
    patternsSubtitle: txt(patternsSection?.querySelector('h2 + p')),
    patternsBadge: txt(patternsSection?.querySelector('h2 + p + span, :scope > div > span')),
    patterns,
    privacy,
    bodyText: document.body.innerText,
  };
})()`;

const CR_LAYOUT_EXPR = `(() => {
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
  const statCells = Array.from(main.querySelectorAll('[data-report-stat]'));
  const statGrid = statCells[0]?.parentElement ?? null;
  const selects = ['filter-category', 'filter-submission', 'filter-status', 'filter-date', 'filter-language', 'filter-region'].map((id) => document.getElementById(id)).filter(Boolean);
  const selectsGrid = selects[0]?.closest('.grid') ?? null;
  const recordsSection = main.querySelector('section[aria-label="Community reports list"]');
  const tableWrap = main.querySelector('#cr-table-wrap');
  const cardsWrap = main.querySelector('#cr-cards');
  const patternsGrid = main.querySelector('[data-cluster]')?.parentElement ?? null;
  const panel = main.querySelector('#cr-detail-panel');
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
      label: (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.id || '').replace(/\\s+/g, ' ').trim().slice(0, 40),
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
  const clippedText = Array.from(main.querySelectorAll('button, a[href], h1, h2, h3, h4, code, label')).filter((el) => {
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
    filters: {
      searchBox: box(main.querySelector('#report-search')),
      selectColumns: colCount(selectsGrid),
      selectBoxes: selects.map(box),
    },
    records: {
      tableVisible: visible(tableWrap),
      tableDisplay: tableWrap ? getComputedStyle(tableWrap).display : null,
      tableScrollOk: tableWrap ? tableWrap.scrollWidth <= tableWrap.clientWidth + 1 : null,
      tableBox: box(tableWrap),
      cardsVisible: visible(cardsWrap),
      cardsDisplay: cardsWrap ? getComputedStyle(cardsWrap).display : null,
      cards: Array.from(main.querySelectorAll('#cr-cards > li > article')).map(box),
    },
    patternsGridColumns: colCount(patternsGrid),
    panel: { visible: visible(panel), box: box(panel) },
    controls,
    controlsOutsideWrapper: controls.filter((c) => !c.insideWrapperX),
    overlapPairs,
    clippedText,
    offenderCount: offenders.length,
    offenders: offenders.slice(0, 8),
  };
})()`;

const CR_A11Y_EXPR = `(() => {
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
  const tables = Array.from(main.querySelectorAll('table')).filter(visible).map((table) => ({
    id: table.closest('[id]')?.id ?? null,
    caption: txt(table.querySelector('caption')),
    colCount: table.querySelectorAll('thead th').length,
    thScopes: Array.from(table.querySelectorAll('thead th')).map((th) => th.getAttribute('scope')),
    ariaSorts: Array.from(table.querySelectorAll('thead th')).map((th) => th.getAttribute('aria-sort')),
  }));
  const viewButtons = Array.from(main.querySelectorAll('[data-view-report]')).filter(visible).map((b) => ({
    id: b.getAttribute('data-view-report'),
    expanded: b.getAttribute('aria-expanded'),
    controls: b.getAttribute('aria-controls'),
    controlsResolve: Boolean(b.getAttribute('aria-controls') && document.getElementById(b.getAttribute('aria-controls'))),
  }));
  const sections = Array.from(main.querySelectorAll('section')).filter(visible).map((s) => ({ ariaLabel: s.getAttribute('aria-label') }));
  const live = Array.from(main.querySelectorAll('[aria-live]')).map((el) => ({ id: el.id || null, live: el.getAttribute('aria-live'), atomic: el.getAttribute('aria-atomic') }));
  const demoNotice = main.querySelector('#community-demo-notice');
  const hiddenFocusable = Array.from(main.querySelectorAll('[hidden] button, [hidden] a[href], [hidden] input, [hidden] select, [hidden] textarea')).length;
  const panel = main.querySelector('#cr-detail-panel');
  return {
    lang: document.documentElement.lang,
    h1Count: main.querySelectorAll('h1').length,
    h1: txt(main.querySelector('h1')),
    h2s: headings.filter((h) => h.tag === 'H2').map((h) => h.text),
    h3Count: headings.filter((h) => h.tag === 'H3').length,
    h4Count: headings.filter((h) => h.tag === 'H4').length,
    unnamed,
    formControls,
    dupIds,
    tables,
    viewButtons,
    sections,
    live,
    demoNoticeRole: demoNotice?.getAttribute('role') ?? null,
    hiddenFocusable,
    panelHidden: panel ? panel.hidden : null,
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
      'Shell placeholder', 'Preview table states', 'View: Default', 'Confirmed legitimate', 'Verified as legitimate',
      'verified legitimate', 'Corroborated across 11', 'confirmed scam', 'confirmed threat.', 'proves fraud',
      'AI analyzed', 'model analyzed', 'AI model', 'LLM', 'GPT', 'machine learning', 'Investigation queued',
      'sandbox', 'ADV-2026', 'Internal Analyst Review', 'Official Security Advisory', 'Trusted Cybersecurity Feed',
      'Matched verified advisory', 'anonymized user submissions', 'No Intel'
    ];
    const lowerText = text.toLowerCase();
    const badHits = badPhrases.filter((s) => lowerText.includes(s.toLowerCase()));
    const extraSafe = ['proven fraud', 'guaranteed fraud', 'definitely a scam'].filter((s) => lowerText.includes(s));
    const aiHits = [/\\bAI\\b/, /\\bLLM\\b/, /\\bGPT\\b/, /machine learning/i].filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const fullPhoneLeak = text.includes('98200-01482') || text.includes('98200 01482') || text.includes('01482');
    return {
      forbiddenHits,
      badHits,
      extraSafe,
      aiHits,
      fullPhoneLeak,
      devSwitcher: Boolean(document.querySelector('[aria-label="Preview table states"], [data-cr-view], .cr-view-btn')),
      hasDemoChip: text.includes('Demonstration Data'),
      hasDemoNotice: text.includes('Demonstration preview.'),
      hasSyntheticWord: /synthetic/i.test(text),
      hasMaskedPhone: text.includes('+91-98***-**82'),
      hasUnverifiedLabel: text.includes('Unverified'),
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

async function auditCrViewport(label, width, height) {
  const layout = await evalValue(CR_LAYOUT_EXPR);
  const a11y = await evalValue(CR_A11Y_EXPR);
  const risk = await riskScan();
  const docOk =
    layout.docScrollWidth <= layout.vw &&
    layout.bodyScrollWidth <= layout.vw &&
    layout.mainScrollWidth <= layout.mainClientWidth + 1 &&
    layout.offenderCount === 0 &&
    layout.overlapPairs.length === 0 &&
    layout.clippedText.length === 0 &&
    layout.controlsOutsideWrapper.length === 0 &&
    layout.records.tableScrollOk !== false;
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
      filters: layout.filters,
      records: layout.records,
      patternsGridColumns: layout.patternsGridColumns,
      panel: layout.panel,
      controlsOutsideWrapper: layout.controlsOutsideWrapper,
      overlapPairs: layout.overlapPairs,
      clippedText: layout.clippedText,
      offenderCount: layout.offenderCount,
      offenders: layout.offenders,
    },
  );
  record(
    `${label}: trust and terminology scan clean (no forbidden labels, no fabricated verification claims, no invented sources/AI claims, masked phone, synthetic + Unverified labels visible)`,
    risk.forbiddenHits.length === 0 &&
      risk.badHits.length === 0 &&
      risk.extraSafe.length === 0 &&
      risk.aiHits.length === 0 &&
      !risk.fullPhoneLeak &&
      !risk.devSwitcher &&
      risk.hasDemoChip &&
      risk.hasDemoNotice &&
      risk.hasSyntheticWord &&
      risk.hasUnverifiedLabel,
    risk,
  );
  const expectedH3 = width < 1024 ? 8 + 4 : 4;
  const tablesOk =
    width >= 1024
      ? a11y.tables.length === 1 &&
        Boolean(a11y.tables[0].caption) &&
        a11y.tables[0].colCount === 8 &&
        a11y.tables[0].thScopes.every((s) => s === 'col') &&
        a11y.tables[0].ariaSorts.filter(Boolean).length === 1
      : a11y.tables.length === 0;
  const formControlNames = a11y.formControls.map((c) => `${c.id}:${c.name}`).join('|');
  record(
    `${label}: accessibility structure (single h1, heading hierarchy, labelled sections, named form controls, table/card semantics, unique ids, no unnamed controls)`,
    a11y.lang === 'en' &&
      a11y.h1Count === 1 &&
      a11y.h1 === 'Community Reports' &&
      a11y.h2s.join('|') === 'Emerging Community Patterns|Privacy & Community Trust Standards' &&
      a11y.h3Count === expectedH3 &&
      a11y.h4Count === 0 &&
      a11y.unnamed.length === 0 &&
      a11y.formControls.length === 8 &&
      formControlNames ===
        'report-search:Search community reports|filter-category:Report Category|filter-submission:Submission Type|filter-status:Review Status|filter-date:Date Range|filter-language:Language|filter-region:Region|report-sort:Sort community reports' &&
      a11y.dupIds.length === 0 &&
      tablesOk &&
      a11y.viewButtons.length === 8 &&
      a11y.viewButtons.every((b) => b.controls === 'cr-detail-panel' && b.controlsResolve && b.expanded === 'false') &&
      a11y.sections.length === 5 &&
      a11y.sections.every((s) => Boolean(s.ariaLabel)) &&
      a11y.live.some((l) => l.id === 'cr-count-label' && l.live === 'polite' && l.atomic === 'true') &&
      a11y.demoNoticeRole === 'note' &&
      a11y.hiddenFocusable === 0 &&
      a11y.panelHidden === true &&
      a11y.imagesWithoutAlt === 0 &&
      a11y.breadcrumbNav &&
      a11y.sidebarNav,
    {
      h1: a11y.h1,
      h1Count: a11y.h1Count,
      h2s: a11y.h2s,
      h3Count: a11y.h3Count,
      h4Count: a11y.h4Count,
      unnamed: a11y.unnamed,
      formControls: a11y.formControls,
      dupIds: a11y.dupIds,
      tables: a11y.tables,
      viewCount: a11y.viewButtons.length,
      sections: a11y.sections,
      live: a11y.live,
      hiddenFocusable: a11y.hiddenFocusable,
      panelHidden: a11y.panelHidden,
    },
  );
  return { layout, a11y, risk };
}

function rowIds(snapshot) {
  return snapshot.rows.map((r) => r.id);
}

function cardParity(card, row) {
  return (
    card.id === row.id &&
    card.date === row.date &&
    card.actionText === row.actionText &&
    card.actionAria === row.actionAria &&
    card.ariaExpanded === row.ariaExpanded &&
    card.ariaControls === row.ariaControls &&
    card.title === row.title &&
    card.categoryType === `${row.category} · ${row.type}` &&
    card.status === row.status &&
    card.similar === `${row.similar}${' similar'}`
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
  await gotoPath('/community-reports');
  const unauth = await evalValue(
    `({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim(), hasSession: Boolean(localStorage.getItem(${JSON.stringify(SESSION_KEY)})), from: history.state?.usr?.from ?? null, hasTable: Boolean(document.querySelector('#cr-table-wrap')) })`,
  );
  record(
    'unauthenticated /community-reports redirects to /login (remembering the path) and does not render reports',
    unauth.pathname === '/login' &&
      unauth.h2 === 'Welcome back' &&
      !unauth.hasSession &&
      unauth.from === '/community-reports' &&
      !unauth.hasTable,
    unauth,
  );

  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await waitPath('/community-reports');
  await waitFor(
    async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('#report-search'))`)),
    6000,
    'community reports shell after login',
  );
  await sleep(340);
  const loginReturn = await evalValue(
    `({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, hasSidebar: Boolean(document.querySelector('#app-sidebar')), hasTopbar: Boolean(document.querySelector('header.sticky')), activeNav: document.querySelector('#app-sidebar a[aria-current="page"]')?.getAttribute('aria-label') ?? null, title: document.title })`,
  );
  record(
    'demo login returns to /community-reports inside the shell with the Community Reports sidebar item active',
    loginReturn.pathname === '/community-reports' &&
      loginReturn.h1 === 'Community Reports' &&
      loginReturn.title === 'Community Reports — ScamSaathi' &&
      loginReturn.hasSidebar &&
      loginReturn.hasTopbar &&
      loginReturn.activeNav === 'Community Reports',
    loginReturn,
  );
  await seedSession();

  // ============================================================
  // 2. CANONICAL SCREEN — HEADER, NOTICE, OVERVIEW, FILTERS, TABLE, CARDS, PATTERNS, PRIVACY
  // ============================================================
  const page = await evalValue(SNAPSHOT_CR);
  const initialScan = await riskScan();

  record(
    'header: Overview / Community Reports breadcrumb, h1 + Demonstration Data chip, Stitch description, 8 community submissions (Demo), demo snapshot time, Submit a Report button',
    page.h1s.length === 1 &&
      page.h1s[0] === 'Community Reports' &&
      page.title === 'Community Reports — ScamSaathi' &&
      page.crumbs.length === 2 &&
      page.crumbs[0].text === 'Overview' &&
      page.crumbs[0].href === '/overview' &&
      page.crumbs[1].text === 'Community Reports' &&
      page.crumbs[1].current === true &&
      page.demoChip === 'Demonstration Data' &&
      page.description ===
        'Explore anonymously shared suspicious activities and help identify emerging scam patterns.' &&
      page.headerCount === '8 community submissions (Demo)' &&
      page.snapshotText === 'Demo snapshot: Dec 24, 2026 · 14:40 UTC' &&
      page.submitLabel === 'Submit a Report',
    {
      h1: page.h1s,
      crumbs: page.crumbs,
      demoChip: page.demoChip,
      description: page.description,
      headerCount: page.headerCount,
      snapshot: page.snapshotText,
      submitLabel: page.submitLabel,
    },
  );

  record(
    'demonstration notice: role=note banner states every report/status/cluster/count is synthetic, no real submissions/moderators, not verified threat intelligence or proof of fraud',
    page.demoNotice.role === 'note' &&
      page.demoNotice.text.includes('Demonstration preview.') &&
      page.demoNotice.text.includes('Every report, moderation status, pattern cluster, and count on this screen is a synthetic frontend fixture.') &&
      page.demoNotice.text.includes('No real user submissions exist, no moderator reviewed anything, and nothing here is verified threat intelligence or proof of fraud.'),
    page.demoNotice,
  );

  record(
    'community overview: computed stats match fixture (8 total, 3 Unverified awaiting, 2 Under Review, 3 reviewed = 2 Corroborated · 1 Rejected)',
    page.stats.length === 4 &&
      page.stats.map((s) => `${s.id}:${s.title}:${s.tag}:${s.value}`).join('|') ===
        'total:Total Reports:Demo:8|awaiting-review:Awaiting Review:Unverified:3|under-verification:Under Verification:In Review:2|reviewed:Reviewed Reports:Demo:3' &&
      page.stats[0].caption === 'Anonymized community records' &&
      page.stats[1].caption === 'Not yet evaluated by moderators' &&
      page.stats[2].caption === 'Being checked for corroboration' &&
      page.stats[3].caption === '2 Corroborated · 1 Rejected',
    page.stats,
  );

  const filterIds = ['filter-category', 'filter-submission', 'filter-status', 'filter-date', 'filter-language', 'filter-region'];
  record(
    'search, filters & sort controls: labelled search input, six labelled selects with Stitch options, honest separation notice, live count, Sort select (newest first default), no Clear filters initially',
    page.searchField.value === '' &&
      page.searchField.ariaLabel === 'Search community reports' &&
      page.searchField.placeholder === 'Search report ID, pattern title, category, or redacted indicator...' &&
      page.searchField.h >= 36 &&
      page.selects.every((s) => s && s.value === 'all') &&
      page.selects.map((s) => s.id).join('|') === filterIds.join('|') &&
      page.selects.map((s) => s.ariaLabel).join('|') ===
        'Report Category|Submission Type|Review Status|Date Range|Language|Region' &&
      page.selects[0].options.join('|') ===
        'all|Financial Fraud|Job Scams|Delivery Scams|Phishing|Impersonation|Investment Scams|Other' &&
      page.selects[1].options.join('|') === 'all|SMS|WhatsApp|Email|Phone Call|Website / URL|Other' &&
      page.selects[2].options.join('|') === 'all|Unverified|Under Review|Corroborated|Rejected' &&
      page.selects[3].options.join('|') === 'all|7d|30d|90d' &&
      page.selects[4].options.join('|') === 'all|English|Hindi|Bilingual' &&
      page.selects[5].options.join('|') === 'all|National|Maharashtra|Karnataka|Delhi NCR|Tamil Nadu' &&
      page.sort.value === 'newest' &&
      page.sort.options.join('|') === 'newest|oldest' &&
      page.sort.ariaLabel === 'Sort community reports' &&
      page.sort.label === 'Sort:' &&
      page.countLabel === 'Showing 8 of 8 reports' &&
      page.countLive === 'polite' &&
      !page.clearExists,
    { searchField: page.searchField, selects: page.selects, sort: page.sort, countLabel: page.countLabel, clearExists: page.clearExists },
  );

  const firstRow = page.rows[0];
  record(
    'reports table (desktop): 8 synthetic rows in Stitch default order with 8 labelled headers, caption, sortable Reported Date header, masked phone, honest moderation statuses and View Report controls',
    page.tableVisible &&
      page.tableScrollOk &&
      !page.cardsVisible &&
      page.rows.length === 8 &&
      rowIds(page).join('|') === DEFAULT_IDS.join('|') &&
      page.tableCaption === 'Synthetic community report demonstration records' &&
      page.headers.length === 8 &&
      page.headers.map((h) => h.text).join('|') ===
        'Report ID|Report Title / Pattern|Category|Submission Type|Reported Date|Review Status|Similar|Action' &&
      page.headers.filter((h) => h.hasButton).length === 1 &&
      page.headers[4].ariaSort === 'descending' &&
      page.headers[4].hasButton &&
      page.headers[4].buttonLabel === 'Sort reported date ascending (oldest first)' &&
      firstRow.id === 'CR-2026-0842' &&
      firstRow.title === 'Fake remote data-entry registration fee request' &&
      firstRow.category === 'Job Scams' &&
      firstRow.type === 'WhatsApp' &&
      firstRow.date === 'Dec 24, 2026' &&
      firstRow.status === 'Unverified' &&
      firstRow.similar === '14' &&
      firstRow.actionText === 'View Report' &&
      firstRow.actionAria === 'View community report CR-2026-0842' &&
      firstRow.ariaExpanded === 'false' &&
      firstRow.ariaControls === 'cr-detail-panel' &&
      page.rows[1].status === 'Corroborated' &&
      page.rows[2].status === 'Under Review' &&
      page.rows[6].status === 'Rejected' &&
      page.rows.every((r) => r.actionAria === `View community report ${r.id}` && r.ariaExpanded === 'false' && r.ariaControls === 'cr-detail-panel') &&
      !page.bodyText.includes('98200-01482'),
    { tableVisible: page.tableVisible, headers: page.headers, rows: page.rows, defaultIds: rowIds(page) },
  );

  record(
    'stacked cards mirror table data for all 8 reports (ID, date, title, category · type, status badge, similar count, View Report state) with masked phone indicator',
    page.cards.length === 8 &&
      page.cards.every((card, index) => cardParity(card, page.rows[index])) &&
      !page.bodyText.includes('98200-01482'),
    { cards: page.cards },
  );

  record(
    'emerging community patterns: four labelled pattern clusters with Stitch ids/statuses/counts, "(Demo)" submission counts, and "report volume alone does not prove fraud" subtitle',
    page.patternsHeading === 'Emerging Community Patterns' &&
      page.patternsSubtitle ===
        'Anonymized clusters of similar user submissions. Report volume alone does not prove fraud.' &&
      page.patternsBadge === 'Demonstration Pattern Clusters' &&
      page.patterns.length === 4 &&
      page.patterns.map((p) => `${p.id}:${p.status}:${p.count}`).join('|') ===
        'PAT-C01:Under Review:14|PAT-C02:Corroborated:11|PAT-C03:Under Review:9|PAT-C04:Unverified:6' &&
      page.patterns[0].title === 'Repeated fake recruitment fee requests' &&
      page.patterns[0].countLine.includes('submissions (Demo) · Dec 02 – Dec 24, 2026') &&
      page.patterns.every((p) => p.viewLabel === 'View Cluster' && p.aria === `View cluster for ${p.clusterFilter}`) &&
      page.patterns[0].clusterFilter === 'Job Scams' &&
      page.patterns[1].clusterFilter === 'Delivery Scams' &&
      page.patterns[2].clusterFilter === 'Impersonation' &&
      page.patterns[3].clusterFilter === 'Financial Fraud',
    page.patterns,
  );

  const privacyItems = [
    'Personal information is redacted before public display.',
    'Reports remain Unverified until reviewed by moderators.',
    'Community reports are not automatically treated as confirmed threats.',
    'Corroborated reports do not automatically become verified external intelligence.',
    'Users can report incorrect or abusive submissions from any report detail view.',
  ];
  record(
    'privacy & community trust standards: Stitch heading + all five statements (5th spans both columns)',
    page.privacy?.heading === 'Privacy & Community Trust Standards' &&
      page.privacy?.items.length === 5 &&
      page.privacy.items.join('|') === privacyItems.join('|'),
    page.privacy,
  );

  record(
    'trust and terminology scan (default screen): no forbidden risk labels, no fabricated verification claims, no invented sources/AI/sandbox claims, masked phone, synthetic + Unverified labels visible, dev switcher omitted',
    initialScan.forbiddenHits.length === 0 &&
      initialScan.badHits.length === 0 &&
      initialScan.extraSafe.length === 0 &&
      initialScan.aiHits.length === 0 &&
      !initialScan.fullPhoneLeak &&
      !initialScan.devSwitcher &&
      initialScan.hasDemoChip &&
      initialScan.hasDemoNotice &&
      initialScan.hasSyntheticWord &&
      initialScan.hasUnverifiedLabel,
    initialScan,
  );

  // Desktop 1440×900 audit + default screenshots
  const desktopAudit = await auditCrViewport('desktop 1440×900', 1440, 900);
  const dLayout = desktopAudit.layout;
  record(
    'desktop 1440×900: 1280px column; 4 stats in one row; 6 filters in one row; eight-column table visible without horizontal scroll (cards hidden); patterns in 2 columns',
    dLayout.wrapper.width === 1280 &&
      dLayout.overview.gridColumns === 4 &&
      dLayout.overview.cells.every((c) => c.top === dLayout.overview.cells[0].top) &&
      dLayout.filters.selectColumns === 6 &&
      dLayout.filters.selectBoxes.every((s) => s.top === dLayout.filters.selectBoxes[0].top) &&
      dLayout.records.tableVisible &&
      !dLayout.records.cardsVisible &&
      dLayout.records.tableScrollOk &&
      dLayout.patternsGridColumns === 2,
    {
      wrapper: dLayout.wrapper,
      overview: dLayout.overview,
      filters: dLayout.filters,
      records: dLayout.records,
      patternsGridColumns: dLayout.patternsGridColumns,
    },
  );

  await screenshot('community-reports-desktop-1440.png', { full: true });
  await screenshot('community-reports-desktop-1440-viewport.png', { full: false });
  await screenshot('community-reports-full-page.png', { full: true });
  await screenshotElement('section[aria-label="Community overview"]', 'community-overview-stats.png');
  await screenshotElement('section[aria-label="Search and filter community reports"]', 'community-search-filters.png');
  await screenshotElement('section[aria-label="Community reports list"]', 'community-reports-table.png');
  await screenshotElement('section[aria-label="Emerging community patterns"]', 'community-pattern-clusters.png');
  await screenshotElement('section[aria-label="Privacy and trust notice"]', 'community-privacy-notice.png');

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
  // 3. SEARCH + FILTER MATRIX + EMPTY STATE + URL SYNC
  // ============================================================
  await setInputValue('#report-search', 'voucher');
  await sleep(220);
  const searchVoucher = await evalValue(SNAPSHOT_CR);
  record(
    'search: querying "voucher" filters to CR-2026-0791, updates live count to 1 of 8, reveals Clear filters, and mirrors q in the URL',
    searchVoucher.searchField.value === 'voucher' &&
      rowIds(searchVoucher).join('|') === 'CR-2026-0791' &&
      searchVoucher.countLabel === 'Showing 1 of 8 reports' &&
      searchVoucher.clearExists &&
      new URLSearchParams(searchVoucher.search).get('q') === 'voucher',
    { search: searchVoucher.search, ids: rowIds(searchVoucher), count: searchVoucher.countLabel, clearExists: searchVoucher.clearExists },
  );

  await setInputValue('#report-search', '98***');
  await sleep(220);
  const searchMasked = await evalValue(SNAPSHOT_CR);
  record(
    'search: masked phone fragment "98***" matches CR-2026-0842 and never exposes the unmasked number',
    rowIds(searchMasked).join('|') === 'CR-2026-0842' &&
      !searchMasked.bodyText.includes('98200-01482') &&
      searchMasked.rows[0].id === 'CR-2026-0842',
    { ids: rowIds(searchMasked) },
  );

  await setInputValue('#report-search', 'zzzz-no-such-report');
  await sleep(240);
  const emptyState = await evalValue(SNAPSHOT_CR);
  await screenshot('community-empty-state.png', { full: false });
  record(
    'empty state: unmatched search hides table/cards, shows "No matching community reports" with Reset filters, announces 0 of 8, and preserves the q param',
    emptyState.rows.length === 0 &&
      emptyState.emptyState?.visible &&
      emptyState.emptyState.heading === 'No matching community reports' &&
      emptyState.emptyState.body === 'Try adjusting your search terms or clearing active filters.' &&
      emptyState.emptyState.resetLabel === 'Reset filters' &&
      emptyState.countLabel === 'Showing 0 of 8 reports' &&
      !emptyState.tableVisible &&
      new URLSearchParams(emptyState.search).get('q') === 'zzzz-no-such-report',
    { emptyState: emptyState.emptyState, count: emptyState.countLabel, tableVisible: emptyState.tableVisible, search: emptyState.search },
  );

  await clickSelector('#cr-empty-reset-btn');
  await sleep(240);
  const afterEmptyReset = await evalValue(SNAPSHOT_CR);
  record(
    'empty state Reset filters restores all 8 reports, clears the search input and URL params, and hides Clear filters',
    rowIds(afterEmptyReset).join('|') === DEFAULT_IDS.join('|') &&
      afterEmptyReset.searchField.value === '' &&
      afterEmptyReset.search === '' &&
      afterEmptyReset.countLabel === 'Showing 8 of 8 reports' &&
      !afterEmptyReset.clearExists &&
      !afterEmptyReset.emptyState,
    { ids: rowIds(afterEmptyReset), search: afterEmptyReset.search, count: afterEmptyReset.countLabel, searchValue: afterEmptyReset.searchField.value },
  );

  // Combined filter walk: Phishing + Corroborated → 0814; adding SMS → empty; Clear filters resets
  await setSelectValue('#filter-category', 'Phishing');
  await sleep(160);
  const catPhishing = await evalValue(SNAPSHOT_CR);
  await setSelectValue('#filter-status', 'Corroborated');
  await sleep(160);
  const combined = await evalValue(SNAPSHOT_CR);
  await setSelectValue('#filter-submission', 'SMS');
  await sleep(180);
  const combinedEmpty = await evalValue(SNAPSHOT_CR);
  await clickSelector('#cr-clear-btn');
  await sleep(240);
  const afterCombinedReset = await evalValue(SNAPSHOT_CR);
  record(
    'filters: Category=Phishing → CR-2026-0814; adding Status=Corroborated keeps it; adding Type=SMS yields the empty state; Clear filters resets every select and the URL',
    rowIds(catPhishing).join('|') === 'CR-2026-0814' &&
      combined.rows.length === 1 &&
      combined.rows[0].id === 'CR-2026-0814' &&
      combined.rows[0].status === 'Corroborated' &&
      combined.emptyState === null &&
      combinedEmpty.rows.length === 0 &&
      combinedEmpty.emptyState?.visible &&
      combinedEmpty.countLabel === 'Showing 0 of 8 reports' &&
      rowIds(afterCombinedReset).join('|') === DEFAULT_IDS.join('|') &&
      afterCombinedReset.selects.every((s) => s.value === 'all') &&
      afterCombinedReset.search === '' &&
      !afterCombinedReset.clearExists,
    {
      catPhishing: rowIds(catPhishing),
      combined: { ids: rowIds(combined), status: combined.rows[0]?.status, search: combined.search },
      combinedEmpty: { count: combinedEmpty.countLabel, empty: combinedEmpty.emptyState, search: combinedEmpty.search },
      afterCombinedReset: { ids: rowIds(afterCombinedReset), search: afterCombinedReset.search, selects: afterCombinedReset.selects.map((s) => `${s.id}:${s.value}`) },
    },
  );

  // Independent filter matrices
  const filterCounts = {};
  await setSelectValue('#filter-date', '7d');
  await sleep(160);
  filterCounts.date7d = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-date', '30d');
  await sleep(160);
  filterCounts.date30d = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-date', '90d');
  await sleep(160);
  filterCounts.date90d = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-date', 'all');
  await sleep(160);

  await setSelectValue('#filter-status', 'Unverified');
  await sleep(160);
  filterCounts.unverified = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-status', 'Under Review');
  await sleep(160);
  filterCounts.underReview = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-status', 'Corroborated');
  await sleep(160);
  filterCounts.corroborated = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-status', 'Rejected');
  await sleep(160);
  filterCounts.rejected = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-status', 'all');
  await sleep(160);

  await setSelectValue('#filter-submission', 'SMS');
  await sleep(160);
  filterCounts.typeSms = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-submission', 'WhatsApp');
  await sleep(160);
  filterCounts.typeWhatsapp = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-submission', 'Email');
  await sleep(160);
  filterCounts.typeEmail = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-submission', 'Phone Call');
  await sleep(160);
  filterCounts.typePhone = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-submission', 'Website / URL');
  await sleep(160);
  filterCounts.typeWeb = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-submission', 'Other');
  await sleep(160);
  filterCounts.typeOther = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-submission', 'all');
  await sleep(160);

  await setSelectValue('#filter-language', 'Hindi');
  await sleep(160);
  filterCounts.hindi = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-language', 'Bilingual');
  await sleep(160);
  filterCounts.bilingual = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-language', 'English');
  await sleep(160);
  filterCounts.english = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-language', 'all');
  await sleep(160);

  await setSelectValue('#filter-region', 'Maharashtra');
  await sleep(160);
  filterCounts.maharashtra = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-region', 'Karnataka');
  await sleep(160);
  filterCounts.karnataka = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-region', 'Delhi NCR');
  await sleep(160);
  filterCounts.delhi = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-region', 'Tamil Nadu');
  await sleep(160);
  filterCounts.tamilNadu = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-region', 'National');
  await sleep(160);
  filterCounts.national = rowIds(await evalValue(SNAPSHOT_CR));
  await setSelectValue('#filter-region', 'all');
  await sleep(160);

  const categoryMatrix = {};
  for (const category of ['Job Scams', 'Delivery Scams', 'Phishing', 'Impersonation', 'Financial Fraud', 'Investment Scams', 'Other']) {
    await setSelectValue('#filter-category', category);
    await sleep(160);
    categoryMatrix[category] = rowIds(await evalValue(SNAPSHOT_CR));
  }
  await setSelectValue('#filter-category', 'all');
  await sleep(160);

  record(
    'filter matrix: Date (7d=6, 30d=8, 90d=8), Status, Submission Type, Language, Region and all seven Categories return the exact expected IDs',
    filterCounts.date7d.join('|') === 'CR-2026-0842|CR-2026-0835|CR-2026-0829|CR-2026-0821|CR-2026-0814|CR-2026-0802' &&
      filterCounts.date30d.length === 8 &&
      filterCounts.date90d.length === 8 &&
      filterCounts.unverified.join('|') === 'CR-2026-0842|CR-2026-0821|CR-2026-0780' &&
      filterCounts.underReview.join('|') === 'CR-2026-0829|CR-2026-0802' &&
      filterCounts.corroborated.join('|') === 'CR-2026-0835|CR-2026-0814' &&
      filterCounts.rejected.join('|') === 'CR-2026-0791' &&
      filterCounts.typeSms.join('|') === 'CR-2026-0835|CR-2026-0829' &&
      filterCounts.typeWhatsapp.join('|') === 'CR-2026-0842' &&
      filterCounts.typeEmail.join('|') === 'CR-2026-0802' &&
      filterCounts.typePhone.join('|') === 'CR-2026-0821|CR-2026-0780' &&
      filterCounts.typeWeb.join('|') === 'CR-2026-0814|CR-2026-0791' &&
      filterCounts.typeOther.length === 0 &&
      filterCounts.hindi.join('|') === 'CR-2026-0821' &&
      filterCounts.bilingual.join('|') === 'CR-2026-0829' &&
      filterCounts.english.join('|') === 'CR-2026-0842|CR-2026-0835|CR-2026-0814|CR-2026-0802|CR-2026-0791|CR-2026-0780' &&
      filterCounts.maharashtra.join('|') === 'CR-2026-0842|CR-2026-0814' &&
      filterCounts.karnataka.join('|') === 'CR-2026-0821|CR-2026-0780' &&
      filterCounts.delhi.join('|') === 'CR-2026-0829' &&
      filterCounts.tamilNadu.join('|') === 'CR-2026-0802' &&
      filterCounts.national.join('|') === 'CR-2026-0835|CR-2026-0791' &&
      categoryMatrix['Job Scams'].join('|') === 'CR-2026-0842' &&
      categoryMatrix['Delivery Scams'].join('|') === 'CR-2026-0835' &&
      categoryMatrix.Phishing.join('|') === 'CR-2026-0814' &&
      categoryMatrix.Impersonation.join('|') === 'CR-2026-0829|CR-2026-0780' &&
      categoryMatrix['Financial Fraud'].join('|') === 'CR-2026-0821' &&
      categoryMatrix['Investment Scams'].join('|') === 'CR-2026-0802' &&
      categoryMatrix.Other.join('|') === 'CR-2026-0791',
    { filterCounts, categoryMatrix },
  );

  // ============================================================
  // 4. SORTING
  // ============================================================
  await gotoReports();
  await setSelectValue('#report-sort', 'oldest');
  await sleep(220);
  const sortOldest = await evalValue(SNAPSHOT_CR);
  record(
    'sorting: Sort select "Oldest first" reorders table and cards (0780 → 0842), updates URL sort=oldest and the Reported Date header to aria-sort=ascending',
    rowIds(sortOldest).join('|') === OLDEST_IDS.join('|') &&
      sortOldest.cards.map((c) => c.id).join('|') === OLDEST_IDS.join('|') &&
      sortOldest.sort.value === 'oldest' &&
      new URLSearchParams(sortOldest.search).get('sort') === 'oldest' &&
      sortOldest.headers[4].ariaSort === 'ascending' &&
      sortOldest.headers[4].buttonLabel === 'Sort reported date descending (newest first)',
    { ids: rowIds(sortOldest), search: sortOldest.search, ariaSort: sortOldest.headers[4].ariaSort },
  );

  await clickSelector('#sort-reported-date');
  await sleep(220);
  const sortNewest = await evalValue(SNAPSHOT_CR);
  record(
    'sorting: clicking the sortable Reported Date header toggles back to newest-first (0842 → 0780), clears the sort param, and sets aria-sort=descending',
    rowIds(sortNewest).join('|') === DEFAULT_IDS.join('|') &&
      sortNewest.sort.value === 'newest' &&
      !new URLSearchParams(sortNewest.search).has('sort') &&
      sortNewest.headers[4].ariaSort === 'descending' &&
      sortNewest.headers[4].buttonLabel === 'Sort reported date ascending (oldest first)',
    { ids: rowIds(sortNewest), search: sortNewest.search, ariaSort: sortNewest.headers[4].ariaSort },
  );

  // Deep link with sort + filter + panel
  await gotoReports('?category=Impersonation&status=Under+Review&sort=oldest&report=CR-2026-0829');
  const deepLink = await evalValue(SNAPSHOT_CR);
  record(
    'deep link: ?category=Impersonation&status=Under+Review&sort=oldest&report=CR-2026-0829 restores filters, oldest-first sort, the single filtered row, and the open detail panel',
    deepLink.selects.find((s) => s.id === 'filter-category')?.value === 'Impersonation' &&
      deepLink.selects.find((s) => s.id === 'filter-status')?.value === 'Under Review' &&
      deepLink.sort.value === 'oldest' &&
      rowIds(deepLink).join('|') === 'CR-2026-0829' &&
      deepLink.headers[4].ariaSort === 'ascending' &&
      deepLink.panelVisible &&
      deepLink.panel?.title === 'Urgent bank KYC expiry suspension alert' &&
      deepLink.countLabel === 'Showing 1 of 8 reports',
    { search: deepLink.search, ids: rowIds(deepLink), panelTitle: deepLink.panel?.title, sort: deepLink.sort.value },
  );

  // Invalid params fallback
  await gotoReports('?report=CR-0000-NOPE&category=Bogus&status=Nope&date=99d&sort=weird');
  const invalidParams = await evalValue(SNAPSHOT_CR);
  record(
    'invalid URL params: bogus advisory/report ID, category, status, date and sort fall back gracefully — panel hidden, all 8 rows in default order, selects show All, newest-first sort',
    !invalidParams.panelVisible &&
      invalidParams.panel === null &&
      rowIds(invalidParams).join('|') === DEFAULT_IDS.join('|') &&
      invalidParams.selects.every((s) => s.value === 'all') &&
      invalidParams.sort.value === 'newest' &&
      invalidParams.headers[4].ariaSort === 'descending' &&
      invalidParams.searchField.value === '',
    {
      panelVisible: invalidParams.panelVisible,
      ids: rowIds(invalidParams),
      selects: invalidParams.selects.map((s) => `${s.id}:${s.value}`),
      sort: invalidParams.sort.value,
    },
  );

  // ============================================================
  // 5. DETAIL PANEL (VIEW REPORT)
  // ============================================================
  await gotoReports();
  await installNetworkSpy();
  await clickSelector('#cr-table-wrap [data-view-report="CR-2026-0835"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#cr-detail-panel:not([hidden]) #detail-report-title'))`)), 3000, 'detail panel 0835');
  await sleep(240);
  const opened0835 = await evalValue(SNAPSHOT_CR);
  const focusAfterOpen = await evalValue(`({ id: document.activeElement?.id ?? null, tag: document.activeElement?.tagName ?? null })`);
  const p0835 = opened0835.panel;
  record(
    'View Report (CR-2026-0835): opens the detail panel, sets report param, marks the row Viewing (aria-expanded=true), and moves focus to the panel heading',
    opened0835.panelVisible &&
      new URLSearchParams(opened0835.search).get('report') === 'CR-2026-0835' &&
      opened0835.rows.find((r) => r.id === 'CR-2026-0835')?.actionText === 'Viewing' &&
      opened0835.rows.find((r) => r.id === 'CR-2026-0835')?.ariaExpanded === 'true' &&
      opened0835.rows.find((r) => r.id === 'CR-2026-0835')?.rowClass.includes('bg-surface-elevated') &&
      opened0835.rows.filter((r) => r.actionText === 'Viewing').length === 1 &&
      focusAfterOpen.id === 'detail-report-title' &&
      focusAfterOpen.tag === 'H2',
    { search: opened0835.search, row: opened0835.rows.find((r) => r.id === 'CR-2026-0835'), focusAfterOpen },
  );

  record(
    'detail panel header + metadata (0835): report ID chip, h2 title, status pill, Report Abuse + Close buttons, and four metadata fields with labelled similar-report count (Demo)',
    p0835.advisoryIdText === 'CR-2026-0835' &&
      p0835.title === 'Parcel held for small customs clearance fee' &&
      p0835.titleTag === 'H2' &&
      p0835.status === 'Corroborated' &&
      !p0835.statusDashed &&
      p0835.abuseLabel === 'Report Abuse' &&
      p0835.closeLabel === 'Close' &&
      p0835.meta.length === 4 &&
      p0835.meta.map((m) => m.label).join('|') === 'Scam Category|Submission Type|Reported Date|Similar Community Reports' &&
      p0835.meta.map((m) => m.value).join('|') === 'Delivery Scams|SMS|Dec 23, 2026|11 anonymized reports (Demo)',
    { id: p0835.advisoryIdText, title: p0835.title, status: p0835.status, meta: p0835.meta },
  );

  record(
    'detail panel body (0835): labelled claim description, anonymized evidence summary, masked indicators, synthetic moderation note, and four separate evidence lanes (h4)',
    p0835.h3s.join('|') ===
      'Report Description (User-Submitted Claim)|Anonymized Evidence Summary|Extracted Suspicious Indicators|Moderation Notes (Independent Review)|Evidence Lanes' &&
      p0835.description.startsWith('Synthetic submission:') &&
      p0835.evidence.startsWith('Synthetic evidence summary:') &&
      p0835.indicators.join('|') === 'https://parcel-fee-redelivery[.]com/track' &&
      p0835.moderation.includes('marked Corroborated in this synthetic dataset') &&
      p0835.moderation.includes('No real moderator cross-check or pattern confirmation occurred.') &&
      p0835.h4s.join('|') ===
        'Observed Facts|Analytical Observations (Synthetic)|External Verified Intelligence|Unverified Community Claims' &&
      p0835.lanes.length === 4 &&
      p0835.lanes[0].body.startsWith('No independently observed facts are attached to this synthetic community record.') &&
      p0835.lanes[1].body ===
        'Synthetic demonstration observation only. No automated or human analysis was performed on this record.' &&
      p0835.lanes[2].body ===
        'Not checked. Community reports are never treated as verified external intelligence, and no advisory, registry, or feed was queried.' &&
      p0835.lanes[3].body.includes('Unverified community claim:') &&
      p0835.lanes[3].body.includes('Not confirmed and not proof of fraud.') &&
      p0835.lanes[3].dashed &&
      !p0835.lanes[0].dashed &&
      !p0835.lanes[1].dashed &&
      !p0835.lanes[2].dashed,
    p0835,
  );

  await screenshotElement('#cr-detail-panel', 'community-detail-panel.png');
  await screenshot('community-reports-desktop-panel-open.png', { full: true });

  // Report Abuse toast (honest, local only)
  await clickSelector('#flag-abuse-btn');
  await sleep(220);
  const abuseToasts = await toastMessages();
  record(
    'Report Abuse: honest toast confirms a local-only flag (nothing sent to moderators)',
    abuseToasts.some((t) => t.includes('flagged locally only — nothing was sent to moderators')),
    abuseToasts,
  );

  // Switch to another report (annotated with masked phone indicator) and verify switching
  await clickSelector('#cr-table-wrap [data-view-report="CR-2026-0842"]');
  await waitFor(async () => Boolean(await evalValue(`document.querySelector('#detail-report-id')?.textContent.trim() === 'CR-2026-0842'`)), 3000, 'detail 0842');
  await sleep(240);
  const opened0842 = await evalValue(SNAPSHOT_CR);
  const focusAfterSwitch = await evalValue(`document.activeElement?.id ?? null`);
  record(
    'panel switching: View Report on CR-2026-0842 updates panel content, URL report param, selected row and heading focus; its masked phone indicator never exposes raw digits',
    opened0842.panel?.title === 'Fake remote data-entry registration fee request' &&
      opened0842.panel?.status === 'Unverified' &&
      opened0842.panel?.statusDashed &&
      opened0842.panel?.indicators.join('|') === `${MASKED_PHONE}|task-onboarding-pay[.]xyz` &&
      opened0842.panel?.lanes[3].body.includes('Not confirmed and not proof of fraud.') &&
      new URLSearchParams(opened0842.search).get('report') === 'CR-2026-0842' &&
      opened0842.rows.find((r) => r.id === 'CR-2026-0842')?.actionText === 'Viewing' &&
      opened0842.rows.find((r) => r.id === 'CR-2026-0835')?.actionText === 'View Report' &&
      opened0842.rows.find((r) => r.id === 'CR-2026-0842')?.ariaExpanded === 'true' &&
      focusAfterSwitch === 'detail-report-title' &&
      !opened0842.bodyText.includes('98200-01482'),
    {
      search: opened0842.search,
      title: opened0842.panel?.title,
      status: opened0842.panel?.status,
      indicators: opened0842.panel?.indicators,
      focusAfterSwitch,
      rawLeak: opened0842.bodyText.includes('98200-01482'),
    },
  );

  await clickSelector('#close-cr-detail-btn');
  await sleep(260);
  const afterClose = await evalValue(SNAPSHOT_CR);
  const focusAfterClose = await evalValue(`({ attr: document.activeElement?.getAttribute('data-view-report') ?? null, id: document.activeElement?.id ?? null })`);
  record(
    'panel Close: hides the panel, removes the report param, restores all View Report labels and aria-expanded=false, and returns focus to the visible View Report trigger',
    !afterClose.panelVisible &&
      afterClose.panel === null &&
      !new URLSearchParams(afterClose.search).has('report') &&
      afterClose.rows.every((r) => r.actionText === 'View Report' && r.ariaExpanded === 'false') &&
      focusAfterClose.attr === 'CR-2026-0842',
    { search: afterClose.search, panelVisible: afterClose.panelVisible, focusAfterClose },
  );

  // Keyboard open with Enter + Escape close
  await evalValue(`document.querySelector('#cr-table-wrap [data-view-report="CR-2026-0829"]').focus()`);
  await pressEnter();
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#cr-detail-panel:not([hidden])'))`)), 3000, 'keyboard panel open');
  await sleep(240);
  const kbOpenFocus = await evalValue(`({ id: document.activeElement?.id ?? null, title: document.querySelector('#detail-report-id')?.textContent.trim() ?? null })`);
  await pressKey('Escape', 'Escape', 27);
  await sleep(260);
  const kbAfterEscape = await evalValue(`({ panelHidden: document.querySelector('#cr-detail-panel')?.hidden ?? null, focusAttr: document.activeElement?.getAttribute('data-view-report') ?? null, search: location.search })`);
  record(
    'keyboard: Enter on a focused View Report button opens the panel and focuses its heading; Escape inside the panel closes it and restores focus to the trigger',
    kbOpenFocus.id === 'detail-report-title' &&
      kbOpenFocus.title === 'CR-2026-0829' &&
      kbAfterEscape.panelHidden === true &&
      kbAfterEscape.focusAttr === 'CR-2026-0829' &&
      !kbAfterEscape.search.includes('report='),
    { kbOpenFocus, kbAfterEscape },
  );

  // ============================================================
  // 6. PATTERN CLUSTER -> CATEGORY FILTER
  // ============================================================
  await gotoReports();
  await clickSelector('[data-cluster="PAT-C02"] [data-cluster-filter]');
  await sleep(320);
  const afterCluster = await evalValue(SNAPSHOT_CR);
  record(
    'View Cluster (PAT-C02): applies the Delivery Scams category filter, shows only CR-2026-0835, mirrors category in the URL, and reveals Clear filters',
    afterCluster.selects.find((s) => s.id === 'filter-category')?.value === 'Delivery Scams' &&
      rowIds(afterCluster).join('|') === 'CR-2026-0835' &&
      new URLSearchParams(afterCluster.search).get('category') === 'Delivery Scams' &&
      afterCluster.countLabel === 'Showing 1 of 8 reports' &&
      afterCluster.clearExists,
    { search: afterCluster.search, ids: rowIds(afterCluster), count: afterCluster.countLabel, category: afterCluster.selects.find((s) => s.id === 'filter-category')?.value },
  );

  // ============================================================
  // 7. NAVIGATION + BACK/FORWARD
  // ============================================================
  await gotoReports('?report=CR-2026-0835');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#cr-detail-panel:not([hidden])'))`)), 3000, 'panel via deep link');
  await sleep(240);
  await clickText('main nav[aria-label="Breadcrumb"] a', 'Overview', true);
  await waitPath('/overview');
  const overviewPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  await evalValue('history.back()');
  await waitPath('/community-reports', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#cr-detail-panel:not([hidden]) #detail-report-title'))`)), 6000, 'restored panel after back');
  await sleep(300);
  const restoredBack = await evalValue(SNAPSHOT_CR);
  await evalValue('history.forward()');
  await waitPath('/overview', 5000);
  const forwardPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  await evalValue('history.back()');
  await waitPath('/community-reports', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#cr-detail-panel:not([hidden]) #detail-report-title'))`)), 6000, 'restored panel after second back');
  await sleep(300);
  const restoredAgain = await evalValue(SNAPSHOT_CR);

  record(
    'navigation: Overview breadcrumb works; browser Back restores Community Reports with the report, filter and sort params intact; Forward/Back repeat cleanly',
    overviewPage.pathname === '/overview' &&
      overviewPage.h1 === 'Overview' &&
      restoredBack.pathname === '/community-reports' &&
      new URLSearchParams(restoredBack.search).get('report') === 'CR-2026-0835' &&
      restoredBack.panelVisible &&
      restoredBack.panel?.title === 'Parcel held for small customs clearance fee' &&
      forwardPage.pathname === '/overview' &&
      restoredAgain.pathname === '/community-reports' &&
      restoredAgain.panelVisible &&
      restoredAgain.panel?.title === 'Parcel held for small customs clearance fee',
    {
      overviewPage,
      restoredBack: { search: restoredBack.search, panelTitle: restoredBack.panel?.title },
      forwardPage,
      restoredAgain: { search: restoredAgain.search, panelTitle: restoredAgain.panel?.title },
    },
  );

  // Integration: Overview "View Cluster" navigates here
  await gotoPath('/overview');
  await waitFor(async () => Boolean(await evalValue(`document.querySelector('main h1')?.textContent.trim() === 'Overview'`)), 6000, 'overview');
  await sleep(300);
  await clickText('main a', 'View Cluster', true);
  await waitFor(async () => (await evalValue('location.pathname')) === '/community-reports', 6000, 'overview to community reports');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#report-search') && document.querySelector('#cr-table-wrap tbody tr'))`)), 6000, 'community reports via overview');
  await sleep(300);
  const viaOverview = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, rows: document.querySelectorAll('#cr-table-wrap tbody tr').length, title: document.title, bodyHasPlaceholder: document.body.innerText.includes('Shell placeholder') })`);
  record(
    'route integration: Overview "View Cluster" link opens the real Community Reports screen (8 rows, no placeholder text) with the Community Reports nav active',
    viaOverview.pathname === '/community-reports' &&
      viaOverview.h1 === 'Community Reports' &&
      viaOverview.rows === 8 &&
      viaOverview.title === 'Community Reports — ScamSaathi' &&
      !viaOverview.bodyHasPlaceholder,
    viaOverview,
  );

  // ============================================================
  // 8. SUBMIT REPORT — MODAL, VALIDATION, REDACTION PREVIEW, CONSENT, LOCAL-ONLY CONFIRMATION
  // ============================================================
  await gotoReports();
  await installNetworkSpy();
  await clickSelector('#open-submit-modal-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #submit-report-form'))`)), 3000, 'submit modal');
  await sleep(260);
  const modalOpen = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const rect = dialog.getBoundingClientRect();
    const title = document.getElementById(dialog.getAttribute('aria-labelledby'));
    const submit = dialog.querySelector('#submit-report-btn');
    const anonymous = dialog.querySelector('#sub-anonymous');
    return {
      ariaModal: dialog.getAttribute('aria-modal'),
      title: title?.textContent.trim() ?? null,
      localOnlyText: dialog.querySelector('#submit-report-form > p')?.textContent.trim() ?? null,
      fields: Array.from(dialog.querySelectorAll('select, textarea, input')).map((el) => ({ id: el.id, tag: el.tagName.toLowerCase(), name: el.getAttribute('aria-label') || (el.labels && el.labels[0]?.textContent.trim()) || '' })),
      submitDisabled: submit?.disabled ?? null,
      submitHint: dialog.querySelector('#submit-report-hint')?.textContent.trim() ?? null,
      submitDescribedBy: submit?.getAttribute('aria-describedby') ?? null,
      consentChecked: dialog.querySelector('#sub-confirm-checkbox')?.checked ?? null,
      anonymousChecked: anonymous?.checked ?? null,
      anonymousDisabled: anonymous?.disabled ?? null,
      previewTitle: dialog.querySelector('#redaction-preview h3')?.textContent.trim() ?? null,
      previewDescription: dialog.querySelector('#redaction-description-preview')?.textContent.trim() ?? null,
      previewIndicator: dialog.querySelector('#redaction-indicator-preview')?.textContent.trim() ?? null,
      publicItems: Array.from(dialog.querySelectorAll('#redaction-preview li')).map((li) => li.innerText.replace(/\\s+/g, ' ').trim()),
      consentText: dialog.querySelector('label[for="sub-confirm-checkbox"]')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
      fitsViewport: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
      bodyOverflow: document.body.style.overflow,
      focusInside: dialog.contains(document.activeElement),
      footerButtons: Array.from(dialog.querySelectorAll('#clear-form-btn, #cancel-submit-btn, #submit-report-btn')).map((b) => b.innerText.trim()),
    };
  })()`);
  await screenshot('community-submit-modal.png', { full: false });

  record(
    'submit modal opens from "Submit a Report": Stitch title + fields (category, type, description, indicator, attachment, language, region, anonymous, consent) plus an explicit local-only notice; Submit is disabled until consent with an accessible hint',
    modalOpen.ariaModal === 'true' &&
      modalOpen.title === 'Submit a Community Report' &&
      modalOpen.localOnlyText.includes('this form is local-only') &&
      modalOpen.localOnlyText.includes('Submitting does not send, store, queue, or publish anything, and no moderator will see it.') &&
      modalOpen.fields.map((f) => f.id).join('|') ===
        'sub-category|sub-type|sub-description|sub-indicator|sub-attachment|sub-language|sub-region|sub-anonymous|sub-confirm-checkbox' &&
      modalOpen.fields.every((f) => f.name.length > 0) &&
      modalOpen.submitDisabled === true &&
      modalOpen.submitHint === 'Confirm the redaction statement to enable submission.' &&
      modalOpen.submitDescribedBy === 'submit-report-hint' &&
      modalOpen.consentChecked === false &&
      modalOpen.anonymousChecked === true &&
      modalOpen.anonymousDisabled === true &&
      modalOpen.previewTitle === 'What will be shown publicly (redaction preview)' &&
      modalOpen.previewDescription ===
        'Your description will appear here with phone numbers, emails, links and long numbers masked.' &&
      modalOpen.previewIndicator === 'No indicator supplied.' &&
      modalOpen.publicItems.length === 5 &&
      modalOpen.publicItems[0] === 'Report category and incident type' &&
      modalOpen.publicItems[4] === 'Anonymous handle only — no reporter identity' &&
      modalOpen.consentText.includes('I confirm personal information has been removed and want to submit this report.') &&
      modalOpen.fitsViewport &&
      modalOpen.bodyOverflow === 'hidden' &&
      modalOpen.focusInside &&
      modalOpen.footerButtons.join('|') === 'Clear Form|Cancel|Submit Report',
    modalOpen,
  );

  // Fill description with PII → redaction preview must mask it
  await setInputValue('#sub-description', SUBMISSION_DESCRIPTION);
  await setInputValue('#sub-indicator', 'https://pay-verify-billing.net/login?token=xyz789');
  await setSelectValue('#sub-category', 'Job Scams');
  await setSelectValue('#sub-type', 'WhatsApp');
  await sleep(220);
  const previewState = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return {
      description: dialog.querySelector('#redaction-description-preview')?.textContent.trim() ?? null,
      indicator: dialog.querySelector('#redaction-indicator-preview')?.textContent.trim() ?? null,
      dialogText: dialog.innerText,
    };
  })()`);
  await screenshotElement('[role="dialog"]', 'community-submit-redaction-preview.png');
  const leaks = ['98200-01482', 'ravi.sharma@example.com', 'token=abc123', '123456789012', 'token=xyz789'];
  const leakHits = leaks.filter((leak) => previewState.description.includes(leak) || previewState.indicator.includes(leak) || previewState.dialogText.includes(leak));
  record(
    'PII redaction preview: phone, email, URL query token and long account number in the description and indicator are masked live before submission (raw values never appear in the preview)',
    previewState.description.includes('+91-98***-**82') &&
      previewState.description.includes('r***@example[.]com') &&
      previewState.description.includes('https://pay-verify-billing[.]net/login') &&
      previewState.indicator === 'https://pay-verify-billing[.]net/login' &&
      leakHits.length === 0,
    { preview: previewState, leakHits },
  );

  // Consent gates submit
  await clickSelector('label[for="sub-confirm-checkbox"]');
  await sleep(220);
  const afterConsent = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const submit = dialog.querySelector('#submit-report-btn');
    return {
      checked: dialog.querySelector('#sub-confirm-checkbox')?.checked ?? null,
      submitDisabled: submit?.disabled ?? null,
      describedBy: submit?.getAttribute('aria-describedby') ?? null,
      hint: Boolean(dialog.querySelector('#submit-report-hint')),
    };
  })()`);
  record(
    'consent safeguard: checking the explicit redaction/consent statement enables "Submit Report" (disabled state and hint removed)',
    afterConsent.checked === true &&
      afterConsent.submitDisabled === false &&
      afterConsent.describedBy === null &&
      afterConsent.hint === false,
    afterConsent,
  );

  // Submit → local-only confirmation state
  await clickSelector('#submit-report-btn');
  await sleep(320);
  const successState = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const box = dialog.querySelector('#submit-success-state');
    return {
      present: Boolean(box),
      heading: box?.querySelector('h3')?.textContent.trim() ?? null,
      body: box?.querySelector('h3 + p')?.textContent.trim() ?? null,
      previewLabel: box?.querySelector('h4')?.textContent.trim() ?? null,
      category: box?.querySelector('#success-category')?.textContent.trim() ?? null,
      type: box?.querySelector('#success-type')?.textContent.trim() ?? null,
      description: box?.querySelector('#success-description')?.textContent.trim() ?? null,
      indicator: box?.querySelector('#success-indicator')?.textContent.trim() ?? null,
      dialogText: dialog.innerText,
      formPresent: Boolean(dialog.querySelector('#submit-report-form')),
      buttons: Array.from(dialog.querySelectorAll('button')).map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim()),
    };
  })()`);
  const successToasts = await toastMessages();
  await screenshot('community-submit-confirmation.png', { full: false });
  const successLeakHits = leaks.filter((leak) => successState.dialogText.includes(leak));
  record(
    'submit confirmation: clearly states the draft was NOT transmitted/stored/queued/shared, shows the redacted preview, and shows a success toast saying no report was sent — no fabricated submission claim',
    successState.present &&
      successState.heading === 'Report draft not transmitted' &&
      successState.body ===
        'This is a local demonstration only. Nothing was sent, stored, queued, or shared with any moderation team. In the full product a report would be marked Unverified until reviewed.' &&
      successState.previewLabel === 'Redacted preview that would be shown' &&
      successState.category === 'Job Scams' &&
      successState.type === 'WhatsApp' &&
      successState.description.includes('+91-98***-**82') &&
      successState.description.includes('r***@example[.]com') &&
      !successState.description.includes('98200-01482') &&
      successState.indicator === 'https://pay-verify-billing[.]net/login' &&
      !successState.formPresent &&
      successState.buttons.some((b) => b === 'Close') &&
      successToasts.some((t) => t.includes('Demonstration preview only — no report was sent, stored, or submitted.')) &&
      successLeakHits.length === 0,
    { successState, successToasts, successLeakHits },
  );

  // Close confirmation
  await clickSelector('#submit-done-btn');
  await sleep(260);
  const afterDone = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusId: document.activeElement?.id ?? null, bodyOverflow: document.body.style.overflow })`);
  record(
    'closing the confirmation returns focus to "Submit a Report" and releases the modal scroll lock',
    !afterDone.dialog && afterDone.focusId === 'open-submit-modal-btn' && afterDone.bodyOverflow === '',
    afterDone,
  );

  // Reopen → form reset; validation on empty description; Clear Form
  await clickSelector('#open-submit-modal-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #submit-report-form'))`)), 3000, 'submit modal reopen');
  await sleep(240);
  const reopened = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return {
      description: dialog.querySelector('#sub-description')?.value ?? null,
      indicator: dialog.querySelector('#sub-indicator')?.value ?? null,
      consentChecked: dialog.querySelector('#sub-confirm-checkbox')?.checked ?? null,
      category: dialog.querySelector('#sub-category')?.value ?? null,
      submitDisabled: dialog.querySelector('#submit-report-btn')?.disabled ?? null,
    };
  })()`);

  await clickSelector('label[for="sub-confirm-checkbox"]');
  await sleep(200);
  await clickSelector('#submit-report-btn');
  await sleep(280);
  const validation = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const desc = dialog.querySelector('#sub-description');
    const err = dialog.querySelector('#sub-description-error');
    return {
      successPresent: Boolean(dialog.querySelector('#submit-success-state')),
      formPresent: Boolean(dialog.querySelector('#submit-report-form')),
      ariaInvalid: desc?.getAttribute('aria-invalid') ?? null,
      describedby: desc?.getAttribute('aria-describedby') ?? null,
      errorText: err?.textContent.trim() ?? null,
      errorResolves: Boolean(err),
      focusId: document.activeElement?.id ?? null,
    };
  })()`);
  record(
    'submit validation: reopening resets the draft; submitting with consent but an empty description is rejected with an accessible linked error and focus on the textarea (no confirmation shown)',
    reopened.description === '' &&
      reopened.indicator === '' &&
      reopened.consentChecked === false &&
      reopened.category === 'Phishing' &&
      reopened.submitDisabled === true &&
      validation.successPresent === false &&
      validation.formPresent === true &&
      validation.ariaInvalid === 'true' &&
      validation.describedby === 'sub-description-error' &&
      validation.errorText === 'Enter a short description of the suspicious pattern.' &&
      validation.errorResolves &&
      validation.focusId === 'sub-description',
    { reopened, validation },
  );

  // Clearing the error on typing + Clear Form reset
  await setInputValue('#sub-description', 'Some text');
  await setInputValue('#sub-indicator', 'example.org');
  await sleep(160);
  const afterTyping = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return {
      ariaInvalid: dialog.querySelector('#sub-description')?.getAttribute('aria-invalid') ?? null,
      errorExists: Boolean(dialog.querySelector('#sub-description-error')),
    };
  })()`);
  await clickSelector('#clear-form-btn');
  await sleep(240);
  const afterClear = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return {
      description: dialog.querySelector('#sub-description')?.value ?? null,
      indicator: dialog.querySelector('#sub-indicator')?.value ?? null,
      consentChecked: dialog.querySelector('#sub-confirm-checkbox')?.checked ?? null,
      submitDisabled: dialog.querySelector('#submit-report-btn')?.disabled ?? null,
      toasts: Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()),
    };
  })()`);
  record(
    'submit form: typing clears the validation error; Clear Form resets every field and consent, re-disables Submit, and confirms with a toast',
    afterTyping.ariaInvalid === null &&
      afterTyping.errorExists === false &&
      afterClear.description === '' &&
      afterClear.indicator === '' &&
      afterClear.consentChecked === false &&
      afterClear.submitDisabled === true &&
      afterClear.toasts.some((t) => t.includes('Report form cleared locally.')),
    { afterTyping, afterClear },
  );

  // Cancel closes; Escape closes
  await clickSelector('#cancel-submit-btn');
  await sleep(240);
  const afterCancel = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusId: document.activeElement?.id ?? null, bodyOverflow: document.body.style.overflow })`);
  await clickSelector('#open-submit-modal-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 3000, 'submit modal for escape');
  await sleep(220);
  await pressKey('Escape', 'Escape', 27);
  await sleep(220);
  const afterEscape = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusId: document.activeElement?.id ?? null, bodyOverflow: document.body.style.overflow })`);
  record(
    'modal close paths: Cancel button and Escape both close the dialog, restore focus to "Submit a Report", and release the body scroll lock',
    !afterCancel.dialog &&
      afterCancel.focusId === 'open-submit-modal-btn' &&
      afterCancel.bodyOverflow === '' &&
      !afterEscape.dialog &&
      afterEscape.focusId === 'open-submit-modal-btn' &&
      afterEscape.bodyOverflow === '',
    { afterCancel, afterEscape },
  );

  const submissionScan = await riskScan();
  record(
    'trust scan after modal interactions: no forbidden risk labels, no fabricated verification/submission claims, no raw PII leak, synthetic + Unverified labels intact',
    submissionScan.forbiddenHits.length === 0 &&
      submissionScan.badHits.length === 0 &&
      submissionScan.extraSafe.length === 0 &&
      submissionScan.aiHits.length === 0 &&
      !submissionScan.fullPhoneLeak &&
      submissionScan.hasDemoChip &&
      submissionScan.hasDemoNotice &&
      submissionScan.hasUnverifiedLabel,
    submissionScan,
  );

  const runtimeSpy = await readNetworkSpy();
  record(
    'runtime: zero fetch/XHR/beacon calls, no new resource entries, and no download events across search, filters, sort, panel, cluster filter, modal, validation, and submission',
    runtimeSpy.fetch === 0 &&
      runtimeSpy.xhr === 0 &&
      runtimeSpy.beacon === 0 &&
      runtimeSpy.resourceAfter === runtimeSpy.resourceBefore &&
      downloadEvents.length === 0,
    { runtimeSpy, downloadEvents },
  );

  // ============================================================
  // 9. RESPONSIVE AUDITS — TABLET 768×1024 & MOBILE 390×844
  // ============================================================
  await setViewport(768, 1024);
  await gotoReports();
  const tabletAudit = await auditCrViewport('tablet 768×1024', 768, 1024);
  const tLayout = tabletAudit.layout;
  record(
    'tablet 768×1024: 720px column; 2×2 stat grid; 3-column filter grid; desktop table hidden and all 8 report cards stacked single column; pattern clusters 2 columns',
    tLayout.wrapper.width === 720 &&
      tLayout.overview.gridColumns === 2 &&
      tLayout.filters.selectColumns === 3 &&
      !tLayout.records.tableVisible &&
      tLayout.records.cardsVisible &&
      tLayout.records.cards.length === 8 &&
      tLayout.records.cards.every((c) => c.left >= tLayout.wrapper.left - 1 && c.right <= tLayout.wrapper.right + 1) &&
      tLayout.patternsGridColumns === 2,
    {
      wrapper: tLayout.wrapper,
      overview: tLayout.overview,
      filters: tLayout.filters,
      records: tLayout.records,
      patternsGridColumns: tLayout.patternsGridColumns,
      controls: tLayout.controls.map((c) => ({ tag: c.tag, id: c.id, w: c.w, h: c.h })),
    },
  );
  await screenshot('community-reports-tablet-768.png', { full: true });
  await screenshot('community-reports-tablet-768-viewport.png', { full: false });

  await setViewport(390, 844);
  await gotoReports();
  const mobileAudit = await auditCrViewport('mobile 390×844', 390, 844);
  const mLayout = mobileAudit.layout;
  const smallTargets = mLayout.controls.filter((c) => c.h < 44 || c.w < 44);
  record(
    'mobile 390×844: 342px column; 2×2 stat grid; 2-column filter grid with 44px search/selects; all 8 reports as stacked cards (no table); pattern clusters stack',
    mLayout.wrapper.width === 342 &&
      mLayout.overview.gridColumns === 2 &&
      mLayout.filters.selectColumns === 2 &&
      mLayout.filters.searchBox.height >= 44 &&
      mLayout.filters.selectBoxes.every((s) => s && s.height >= 44) &&
      !mLayout.records.tableVisible &&
      mLayout.records.cardsVisible &&
      mLayout.records.cards.length === 8 &&
      mLayout.records.cards.every((c) => c.left >= mLayout.wrapper.left - 1 && c.right <= mLayout.wrapper.right + 1) &&
      mLayout.patternsGridColumns === 1,
    {
      wrapper: mLayout.wrapper,
      overview: mLayout.overview,
      filters: mLayout.filters,
      records: mLayout.records,
      patternsGridColumns: mLayout.patternsGridColumns,
      controls: mLayout.controls.map((c) => ({ tag: c.tag, id: c.id, label: c.label, w: c.w, h: c.h })),
    },
  );
  record(
    'mobile 390×844: every visible interactive control in the main column meets the 44×44px minimum touch target (breadcrumb, Submit, search, filters, sort, 8 View Report buttons, 4 View Cluster buttons)',
    mLayout.controls.length >= 20 &&
      smallTargets.length === 0 &&
      mLayout.controls.filter((c) => c.label.startsWith('View community report')).length === 8 &&
      mLayout.controls.filter((c) => c.label.startsWith('View cluster for')).length === 4,
    { count: mLayout.controls.length, smallTargets, controls: mLayout.controls },
  );
  await screenshot('community-reports-mobile-390.png', { full: true });
  await screenshot('community-reports-mobile-390-viewport.png', { full: false });

  // Mobile: card View Report opens panel; panel fits, controls 44px, focus, screenshot
  await clickSelector('#cr-cards [data-view-report="CR-2026-0835"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#cr-detail-panel:not([hidden]) #detail-report-title'))`)), 3000, 'mobile panel');
  await sleep(260);
  const mobilePanel = await evalValue(`(() => {
    const main = document.querySelector('main');
    const panel = document.querySelector('#cr-detail-panel');
    const vw = innerWidth;
    const r = panel.getBoundingClientRect();
    const wrapper = main.firstElementChild.getBoundingClientRect();
    const controls = Array.from(main.querySelectorAll('button, a[href], input, select, textarea')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && x.height > 0 && !el.closest('[hidden]'); }).map((el) => { const x = el.getBoundingClientRect(); return { id: el.id || null, label: (el.getAttribute('aria-label') || el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 36), w: Math.round(x.width), h: Math.round(x.height) }; });
    const offenders = Array.from(main.querySelectorAll('*')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && x.height > 0 && (x.right > vw + 0.5 || x.left < -0.5); }).length;
    const laneGrid = panel.querySelector('.grid.xl\\\\:grid-cols-4');
    return {
      panelVisible: !panel.hidden && r.width > 0,
      panelRect: { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) },
      insideWrapper: r.left >= wrapper.left - 1 && r.right <= wrapper.right + 1,
      scrollOk: panel.scrollWidth <= panel.clientWidth + 1,
      laneColumns: laneGrid ? getComputedStyle(laneGrid).gridTemplateColumns.split(' ').filter(Boolean).length : 0,
      laneHeads: Array.from(panel.querySelectorAll('h4')).map((h) => h.innerText.trim()),
      close: (() => { const b = panel.querySelector('#close-cr-detail-btn').getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; })(),
      abuse: (() => { const b = panel.querySelector('#flag-abuse-btn').getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; })(),
      focusId: document.activeElement?.id ?? null,
      smallTargets: controls.filter((c) => c.w < 44 || c.h < 44),
      offenders,
      docScrollWidth: document.documentElement.scrollWidth,
      vw,
      search: location.search,
    };
  })()`);
  await screenshotElement('#cr-detail-panel', 'community-detail-panel-mobile.png');
  await screenshot('community-reports-mobile-390-panel.png', { full: true });
  record(
    'mobile 390×844 panel: fits the 342px column without overflow; lanes stack; Report Abuse and Close meet 44×44px; heading focused; no small targets introduced',
    mobilePanel.panelVisible &&
      mobilePanel.insideWrapper &&
      mobilePanel.scrollOk &&
      mobilePanel.offenders === 0 &&
      mobilePanel.docScrollWidth <= 390 &&
      mobilePanel.laneColumns === 1 &&
      mobilePanel.laneHeads.join('|') ===
        'Observed Facts|Analytical Observations (Synthetic)|External Verified Intelligence|Unverified Community Claims' &&
      mobilePanel.close.w >= 44 &&
      mobilePanel.close.h >= 44 &&
      mobilePanel.abuse.w >= 44 &&
      mobilePanel.abuse.h >= 44 &&
      mobilePanel.smallTargets.length === 0 &&
      mobilePanel.focusId === 'detail-report-title',
    mobilePanel,
  );
  await clickSelector('#close-cr-detail-btn');
  await sleep(240);
  const mobilePanelClosed = await evalValue(`({ hidden: document.querySelector('#cr-detail-panel')?.hidden ?? null, focusAttr: document.activeElement?.getAttribute('data-view-report') ?? null, search: location.search })`);
  record(
    'mobile 390×844: closing the panel returns focus to the card View Report trigger and clears the report param',
    mobilePanelClosed.hidden === true &&
      mobilePanelClosed.focusAttr !== null &&
      !mobilePanelClosed.search.includes('report='),
    mobilePanelClosed,
  );

  // Mobile: submit modal fits viewport; submit disabled state visible
  await clickSelector('#open-submit-modal-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #submit-report-form'))`)), 3000, 'mobile modal');
  await sleep(280);
  const mobileModal = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const r = dialog.getBoundingClientRect();
    const btns = Array.from(dialog.querySelectorAll('button')).map((b) => { const x = b.getBoundingClientRect(); return { text: (b.innerText || b.getAttribute('aria-label') || '').trim(), w: Math.round(x.width), h: Math.round(x.height), visible: x.width > 0 && x.height > 0 }; });
    const fields = Array.from(dialog.querySelectorAll('select, input:not([type="file"]), textarea')).map((el) => { const x = el.getBoundingClientRect(); return { id: el.id, type: el.getAttribute('type') || el.tagName.toLowerCase(), w: Math.round(x.width), h: Math.round(x.height) }; });
    const labelTargets = ['sub-confirm-checkbox', 'sub-anonymous'].map((id) => { const input = dialog.querySelector('#' + id); const label = input ? input.closest('label') : null; const x = label ? label.getBoundingClientRect() : null; return { id, w: x ? Math.round(x.width) : 0, h: x ? Math.round(x.height) : 0 }; });
    return {
      fits: r.left >= 0 && r.right <= innerWidth && r.top >= -1 && r.bottom <= innerHeight + 1,
      dialogWidth: Math.round(r.width),
      overflowX: dialog.scrollWidth <= dialog.clientWidth + 1,
      submitDisabled: dialog.querySelector('#submit-report-btn')?.disabled ?? null,
      buttons: btns.filter((b) => b.visible),
      fields,
      labelTargets,
      bodyOverflow: document.body.style.overflow,
    };
  })()`);
  await screenshot('community-submit-modal-mobile.png', { full: false });
  record(
    'mobile 390×844 submit modal: fits the viewport without horizontal overflow; Submit stays disabled until consent; visible dialog controls meet 44×44px',
    mobileModal.fits &&
      mobileModal.overflowX &&
      mobileModal.submitDisabled === true &&
      mobileModal.buttons.length >= 3 &&
      mobileModal.buttons.every((b) => b.w >= 44 && b.h >= 44) &&
      mobileModal.fields.length === 8 &&
      mobileModal.fields.filter((f) => f.type !== 'checkbox').every((f) => f.w >= 44 && f.h >= 44) &&
      mobileModal.fields.filter((f) => f.type === 'checkbox').length === 2 &&
      mobileModal.labelTargets.length === 2 &&
      mobileModal.labelTargets.every((l) => l.w >= 44 && l.h >= 44),
    mobileModal,
  );
  await pressKey('Escape', 'Escape', 27);
  await sleep(240);

  // Mobile: empty state + sort select on cards
  await gotoReports('?sort=oldest&q=zzzz-none');
  const mobileEmpty = await evalValue(`(() => {
    const empty = document.querySelector('#cr-empty-state');
    const reset = document.querySelector('#cr-empty-reset-btn');
    const clear = document.querySelector('#cr-clear-btn');
    const r = reset.getBoundingClientRect();
    const cr = clear?.getBoundingClientRect();
    const vw = innerWidth;
    const offenders = Array.from(document.querySelectorAll('main *')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && x.height > 0 && (x.right > vw + 0.5 || x.left < -0.5); }).length;
    return {
      emptyVisible: Boolean(empty && empty.getBoundingClientRect().height > 0),
      reset: { w: Math.round(r.width), h: Math.round(r.height), text: reset.innerText.trim() },
      clear: cr ? { w: Math.round(cr.width), h: Math.round(cr.height), text: clear.innerText.trim() } : null,
      sortValue: document.querySelector('#report-sort')?.value ?? null,
      offenders,
      docScrollWidth: document.documentElement.scrollWidth,
      vw,
    };
  })()`);
  await screenshot('community-empty-state-mobile.png', { full: false });
  record(
    'mobile 390×844 empty state: Reset filters and Clear filters are visible, fit the viewport without overflow, and meet 44×44px; the Sort select keeps its URL value',
    mobileEmpty.emptyVisible &&
      mobileEmpty.offenders === 0 &&
      mobileEmpty.docScrollWidth <= 390 &&
      mobileEmpty.reset.w >= 44 &&
      mobileEmpty.reset.h >= 44 &&
      mobileEmpty.reset.text === 'Reset filters' &&
      mobileEmpty.clear &&
      mobileEmpty.clear.w >= 44 &&
      mobileEmpty.clear.h >= 44 &&
      mobileEmpty.clear.text === 'Clear filters' &&
      mobileEmpty.sortValue === 'oldest',
    mobileEmpty,
  );

  // Mobile: sorted cards check (oldest first)
  await gotoReports('?sort=oldest');
  const mobileSorted = await evalValue(SNAPSHOT_CR);
  record(
    'mobile 390×844: sorting applies to the stacked card layout (sort=oldest orders the 8 cards 0780 → 0842)',
    mobileSorted.cardsVisible &&
      mobileSorted.cards.map((c) => c.id).join('|') === OLDEST_IDS.join('|') &&
      mobileSorted.rows.map((r) => r.id).join('|') === OLDEST_IDS.join('|'),
    { cards: mobileSorted.cards.map((c) => c.id) },
  );

  // Mobile drawer navigation preserved; Back restores screen
  await gotoReports();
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
  await waitPath('/community-reports', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#report-search') && document.querySelector('#cr-cards article'))`)), 6000, 'restored community reports mobile');
  await sleep(300);
  const restoredMobile = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, cards: document.querySelectorAll('#cr-cards article').length })`);
  record(
    'mobile 390×844: off-canvas navigation still opens from the top bar (Community Reports active, 44px links, scroll lock), closes on navigate, and history Back restores the screen',
    mobileDrawer.open &&
      mobileDrawer.expanded === 'true' &&
      mobileDrawer.active === 'Community Reports' &&
      mobileDrawer.links.length === 10 &&
      mobileDrawer.links.every((l) => l.visible && l.h >= 44 && l.left >= 0 && l.right <= 390) &&
      mobileDrawer.bodyOverflow === 'hidden' &&
      mobileNavAfter.pathname === '/overview' &&
      mobileNavAfter.h1 === 'Overview' &&
      mobileNavAfter.drawerClosed &&
      mobileNavAfter.bodyOverflow === '' &&
      restoredMobile.pathname === '/community-reports' &&
      restoredMobile.h1 === 'Community Reports' &&
      restoredMobile.cards === 8,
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
    await gotoPath('/community-reports', PROD_URL);
    const prodGuard = await evalValue(`({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null, from: history.state?.usr?.from ?? null })`);
    record(
      'production build: unauthenticated /community-reports redirects to /login remembering the path',
      prodGuard.pathname === '/login' &&
        prodGuard.h2 === 'Welcome back' &&
        prodGuard.from === '/community-reports',
      prodGuard,
    );

    await setInputValue('#email', DEMO_EMAIL);
    await setInputValue('#password', DEMO_PASSWORD);
    await clickSelector('main button[type="submit"]');
    await waitPath('/community-reports');
    await waitFor(
      async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('#report-search') && document.querySelector('#cr-table-wrap tbody tr'))`)),
      6000,
      'prod community reports page',
    );
    await sleep(360);
    const prodSnap = await evalValue(SNAPSHOT_CR);
    const prodRisk = await riskScan();
    const prodOverflow = await quickOverflowScan();
    const prodLayout = await evalValue(CR_LAYOUT_EXPR);
    record(
      'production build: demo login opens the built Community Reports screen with 4 stats, 8 rows, 4 pattern clusters, privacy notice, synthetic labels, masked phone, clean trust scan, and no overflow',
      prodSnap.pathname === '/community-reports' &&
        prodSnap.title === 'Community Reports — ScamSaathi' &&
        prodSnap.h1s.length === 1 &&
        prodSnap.h1s[0] === 'Community Reports' &&
        prodSnap.stats.map((s) => s.value).join('|') === '8|3|2|3' &&
        prodSnap.rows.length === 8 &&
        rowIds(prodSnap).join('|') === DEFAULT_IDS.join('|') &&
        prodSnap.tableVisible &&
        prodSnap.patterns.length === 4 &&
        prodSnap.privacy?.items.length === 5 &&
        prodSnap.demoChip === 'Demonstration Data' &&
        prodSnap.demoNotice.role === 'note' &&
        prodRisk.forbiddenHits.length === 0 &&
        prodRisk.badHits.length === 0 &&
        prodRisk.extraSafe.length === 0 &&
        prodRisk.aiHits.length === 0 &&
        !prodRisk.fullPhoneLeak &&
        !prodRisk.devSwitcher &&
        prodRisk.hasUnverifiedLabel &&
        !prodSnap.bodyText.includes('Shell placeholder') &&
        prodOverflow.docScrollWidth <= prodOverflow.vw &&
        prodOverflow.offenderCount === 0 &&
        prodLayout.wrapper.width === 1280 &&
        prodLayout.records.tableVisible &&
        prodLayout.records.tableScrollOk,
      {
        pathname: prodSnap.pathname,
        title: prodSnap.title,
        stats: prodSnap.stats.map((s) => `${s.id}:${s.value}`),
        rows: prodSnap.rows.length,
        patterns: prodSnap.patterns.length,
        riskScan: prodRisk,
        overflow: prodOverflow,
        wrapper: prodLayout.wrapper,
      },
    );
    await screenshot('community-reports-production-preview.png', { full: true });

    // Built-app interaction smoke test: filter → View Report → modal redaction → consent → confirm; zero network
    await installNetworkSpy();
    await setSelectValue('#filter-status', 'Unverified');
    await sleep(240);
    const prodFiltered = await evalValue(SNAPSHOT_CR);
    await clickSelector('#cr-table-wrap [data-view-report="CR-2026-0842"]');
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#cr-detail-panel:not([hidden]) #detail-report-title'))`)), 3000, 'prod panel');
    await sleep(220);
    const prodPanel = await evalValue(`({ title: document.querySelector('#detail-report-title')?.textContent.trim() ?? null, lanes: Array.from(document.querySelectorAll('#cr-detail-panel h4')).map((h) => h.textContent.trim()), rawLeak: document.body.innerText.includes('98200-01482') })`);
    await clickSelector('#flag-abuse-btn');
    await sleep(220);
    const prodAbuse = await toastMessages();
    await clickSelector('#open-submit-modal-btn');
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"] #submit-report-form'))`)), 3000, 'prod modal');
    await sleep(240);
    await setInputValue('#sub-description', 'Synthetic test report from +91-90000-11122 about https://scam-check.example/path?ref=xyz');
    await sleep(200);
    const prodPreview = await evalValue(`({ description: document.querySelector('#redaction-description-preview')?.textContent.trim() ?? null, indicator: document.querySelector('#redaction-indicator-preview')?.textContent.trim() ?? null, dialogText: document.querySelector('[role="dialog"]')?.innerText ?? '' })`);
    await clickSelector('label[for="sub-confirm-checkbox"]');
    await sleep(200);
    await clickSelector('#submit-report-btn');
    await sleep(300);
    const prodSuccess = await evalValue(`({ heading: document.querySelector('#submit-success-state h3')?.textContent.trim() ?? null, body: document.querySelector('#submit-success-state h3 + p')?.textContent.trim() ?? null, rawLeak: (document.querySelector('[role="dialog"]')?.innerText ?? '').includes('90000-11122') })`);
    await clickSelector('#submit-done-btn');
    await sleep(220);
    const prodSpy = await readNetworkSpy();
    record(
      'production build: filter + View Report + Report Abuse + submit modal redaction/consent/confirmation all work in the built bundle, mask PII, make zero network requests, and never claim submission',
      rowIds(prodFiltered).join('|') === 'CR-2026-0842|CR-2026-0821|CR-2026-0780' &&
        prodPanel.title === 'Fake remote data-entry registration fee request' &&
        prodPanel.lanes.join('|') === 'Observed Facts|Analytical Observations (Synthetic)|External Verified Intelligence|Unverified Community Claims' &&
        !prodPanel.rawLeak &&
        prodAbuse.some((t) => t.includes('flagged locally only')) &&
        prodPreview.description.includes('+91-90***-**22') &&
        prodPreview.description.includes('https://scam-check[.]example/path') &&
        !prodPreview.dialogText.includes('90000-11122') &&
        !prodPreview.dialogText.includes('ref=xyz') &&
        prodSuccess.heading === 'Report draft not transmitted' &&
        !prodSuccess.rawLeak &&
        prodSpy.fetch === 0 &&
        prodSpy.xhr === 0 &&
        prodSpy.beacon === 0 &&
        prodSpy.resourceAfter === prodSpy.resourceBefore &&
        downloadEvents.length === 0,
      { ids: rowIds(prodFiltered), prodPanel, prodAbuse, prodPreview, prodSuccess, prodSpy, downloadEvents },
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
