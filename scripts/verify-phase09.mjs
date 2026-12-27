import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE09_PROD_URL ?? 'http://localhost:4173';
const PORT = 9359;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase09');
const outDir = path.resolve('docs/verification/phase-09');

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

const ALL_IDS = [
  'ADV-2026-0412',
  'ADV-2026-0409',
  'ADV-2026-0405',
  'ADV-2026-0398',
  'ADV-2026-0391',
  'ADV-2026-0384',
  'ADV-2026-0372',
  'ADV-2026-0340',
];
const PHONE_MASK = '+91-98200-****2';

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

await mkdir(outDir, { recursive: true });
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

async function gotoIntel(query = '', base = APP_URL) {
  await gotoPath(`/threat-intelligence${query}`, base);
  await waitFor(
    async () => await evalValue(`document.readyState === 'complete' && Boolean(document.querySelector('#intel-search'))`),
    8000,
    'threat intelligence page',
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

async function screenshot(name, { full = true, fast = false } = {}) {
  if (!fast) {
    await evalValue('window.scrollTo(0, 0)');
    await sleep(180);
  }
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
  const file = path.join(outDir, name);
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
  const file = path.join(outDir, name);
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
  phase: '09',
  startedAt: new Date().toISOString(),
  checks: {},
  screenshots: [],
  consoleErrors,
};

// ------------------------------------------------------------
// Snapshot expressions
// ------------------------------------------------------------

const SNAPSHOT_INTEL = `(() => {
  const main = document.querySelector('main');
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const crumbs = Array.from(main.querySelectorAll('nav[aria-label="Breadcrumb"] li')).map((li) => {
    const a = li.querySelector('a');
    const cur = li.querySelector('[aria-current="page"]');
    return { text: txt(cur ?? a ?? li), href: a ? a.getAttribute('href') : null, current: Boolean(cur) };
  });
  const notice = main.querySelector('#threat-demo-notice');
  const stats = Array.from(main.querySelectorAll('[data-stat]')).map((el) => ({
    id: el.getAttribute('data-stat'),
    title: txt(el.querySelector(':scope > div > span:first-child')),
    tag: txt(el.querySelector(':scope > div > span:last-child')),
    value: txt(el.querySelector('[data-stat-value]')),
    caption: txt(el.querySelector(':scope > span:last-child')),
  }));
  const search = main.querySelector('#intel-search');
  const selects = ['filter-category', 'filter-type', 'filter-severity', 'filter-status', 'filter-source', 'filter-date'].map((id) => {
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
  const tableWrap = main.querySelector('#intel-table-wrap');
  const headers = Array.from(main.querySelectorAll('#intel-table-wrap thead th')).map((th) => ({
    text: (th.textContent || '').trim(),
    ariaSort: th.getAttribute('aria-sort'),
    hasButton: Boolean(th.querySelector('button')),
    buttonLabel: th.querySelector('button')?.getAttribute('aria-label') ?? null,
  }));
  const rows = Array.from(main.querySelectorAll('#intel-table-wrap tbody tr')).map((tr) => {
    const tds = Array.from(tr.querySelectorAll('td'));
    const btn = tr.querySelector('[data-inspect-id]');
    const indicatorSpan = tds[3]?.querySelector('span.font-mono');
    return {
      id: txt(tds[0]),
      name: txt(tds[1]),
      category: txt(tds[2]),
      indicator: (indicatorSpan?.textContent || '').trim(),
      indicatorTitle: indicatorSpan?.getAttribute('title') ?? null,
      indicatorType: txt(tds[3]?.querySelector('span.font-label')),
      severity: txt(tds[4]?.querySelector('span')),
      source: txt(tds[5]),
      status: txt(tds[6]?.querySelector('span')),
      updated: txt(tds[7]),
      actionText: txt(btn),
      actionAria: btn?.getAttribute('aria-label') ?? null,
      ariaExpanded: btn?.getAttribute('aria-expanded') ?? null,
      ariaControls: btn?.getAttribute('aria-controls') ?? null,
      rowClass: tr.className,
    };
  });
  const cards = Array.from(main.querySelectorAll('#intel-cards > li > article')).map((card) => {
    const top = card.children[0];
    const bottom = card.children[2];
    const btn = card.querySelector('[data-inspect-id]');
    const middle = card.querySelector('h3')?.parentElement;
    const indicatorSpans = middle ? Array.from(middle.querySelectorAll('span.font-mono')) : [];
    return {
      id: txt(top?.querySelector('span.font-mono')),
      updated: txt(top?.querySelector('span.font-body')),
      name: txt(card.querySelector('h3')),
      indicator: (indicatorSpans[0]?.textContent || '').trim(),
      typeCategory: txt(middle?.querySelector('div > span.font-body')),
      badges: Array.from(bottom?.querySelectorAll(':scope > div > span') ?? []).map((s) => txt(s)),
      source: txt(bottom?.querySelector(':scope > span')),
      actionText: txt(btn),
      actionAria: btn?.getAttribute('aria-label') ?? null,
      ariaExpanded: btn?.getAttribute('aria-expanded') ?? null,
      ariaControls: btn?.getAttribute('aria-controls') ?? null,
      cardClass: card.className,
    };
  });
  const empty = main.querySelector('#intel-empty-state');
  const emptyState = empty ? {
    visible: visible(empty),
    heading: txt(empty.querySelector('h2')),
    body: txt(empty.querySelector('p')),
    resetLabel: txt(main.querySelector('#empty-reset-btn')),
  } : null;
  const panelSection = main.querySelector('#advisory-detail-panel');
  const panelVisible = visible(panelSection);
  let panel = null;
  if (panelVisible) {
    const p = panelSection;
    const ptxt = (sel) => txt(p.querySelector(sel));
    panel = {
      advisoryId: ptxt('#detail-advisory-id'),
      name: ptxt('#detail-threat-name'),
      nameTag: p.querySelector('#detail-threat-name')?.tagName ?? null,
      status: ptxt('#detail-status-pill'),
      statusDashed: (p.querySelector('#detail-status-pill span')?.className || '').includes('border-dashed'),
      closeLabel: ptxt('#close-detail-btn'),
      meta: Array.from(p.querySelectorAll('.grid.grid-cols-2 > div')).map((d) => ({ label: txt(d.querySelector('span')), value: txt(d.querySelector('p')) })),
      description: ptxt('#detail-description'),
      indicators: Array.from(p.querySelectorAll('#detail-indicators-list > li')).map((li) => {
        const b = li.querySelector('button');
        const r = b?.getBoundingClientRect();
        return {
          value: (li.querySelector('code')?.textContent || '').trim(),
          copyText: txt(b),
          copyAria: b?.getAttribute('aria-label') ?? null,
          copyH: r ? Math.round(r.height) : 0,
          copyW: r ? Math.round(r.width) : 0,
        };
      }),
      observedFacts: ptxt('#detail-observed-facts'),
      analytical: ptxt('#detail-analytical-obs'),
      supporting: ptxt('#detail-evidence'),
      external: ptxt('#detail-external-intel'),
      community: ptxt('#detail-community-claims'),
      sources: ptxt('#detail-sources'),
      actions: Array.from(p.querySelectorAll('#detail-actions-list > li')).map((li) => txt(li)),
      related: Array.from(p.querySelectorAll('#detail-related-list a')).map((a) => {
        const r = a.getBoundingClientRect();
        return { text: txt(a), href: a.getAttribute('href'), aria: a.getAttribute('aria-label'), h: Math.round(r.height), w: Math.round(r.width) };
      }),
      relatedEmpty: ptxt('#detail-related-empty'),
      headings: Array.from(p.querySelectorAll('h3')).map((h) => txt(h)),
      body: txt(p),
    };
  }
  const sourcesSection = main.querySelector('section[aria-label="Intelligence sources"]');
  const sourceRows = Array.from(main.querySelectorAll('[data-source-row]')).map((row) => ({
    id: row.getAttribute('data-source-row'),
    title: txt(row.querySelector('span.font-medium')),
    badge: txt(row.querySelector('span.rounded-sm')),
    description: txt(row.querySelector('div.flex-col > span.font-body')),
    status: txt(row.querySelector('div.shrink-0 > span.inline-flex')),
    sync: txt(row.querySelector('div.shrink-0 > span.tabular-nums')),
  }));
  return {
    pathname: location.pathname,
    search: location.search,
    title: document.title,
    h1s: Array.from(main.querySelectorAll('h1')).map((h) => txt(h)),
    description: txt(main.querySelector('header > div > div > p')),
    crumbs,
    demoChip: txt(main.querySelector('#threat-demo-chip')),
    snapshotText: txt(main.querySelector('#intel-last-updated')),
    refreshLabel: txt(main.querySelector('#refresh-intel-btn')),
    exportLabel: txt(main.querySelector('#export-intel-btn')),
    demoNotice: { role: notice?.getAttribute('role') ?? null, text: txt(notice) },
    stats,
    searchField: {
      value: search?.value ?? null,
      ariaLabel: search?.getAttribute('aria-label') ?? null,
      placeholder: search?.getAttribute('placeholder') ?? null,
      h: search ? Math.round(search.getBoundingClientRect().height) : 0,
    },
    selects,
    countLabel: txt(main.querySelector('#results-count-label')),
    countLive: main.querySelector('#results-count-label')?.getAttribute('aria-live') ?? null,
    clearExists: Boolean(main.querySelector('#clear-filters-btn')),
    tableVisible: visible(tableWrap),
    tableScrollOk: tableWrap ? tableWrap.scrollWidth <= tableWrap.clientWidth + 1 : null,
    headers,
    rows,
    cardsVisible: visible(main.querySelector('#intel-cards')),
    cards,
    emptyState,
    panelVisible,
    panel,
    sourcesHeading: txt(sourcesSection?.querySelector('h2')),
    sourcesSubtitle: txt(sourcesSection?.querySelector('h2 + p')),
    sourcesHelper: txt(sourcesSection?.querySelector(':scope > div > span')),
    sourceRows,
    bodyText: document.body.innerText,
  };
})()`;

const INTEL_LAYOUT_EXPR = `(() => {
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
  const notice = main.querySelector('#threat-demo-notice');
  const overviewSection = main.querySelector('section[aria-label="Intelligence overview"]');
  const statCells = Array.from(main.querySelectorAll('[data-stat]'));
  const statGrid = statCells[0]?.parentElement ?? null;
  const filtersSection = main.querySelector('section[aria-label="Search and filter threat intelligence"]');
  const selects = ['filter-category', 'filter-type', 'filter-severity', 'filter-status', 'filter-source', 'filter-date'].map((id) => document.getElementById(id)).filter(Boolean);
  const selectsGrid = selects[0]?.closest('.grid') ?? null;
  const recordsSection = main.querySelector('section[aria-label="Threat intelligence records"]');
  const tableWrap = main.querySelector('#intel-table-wrap');
  const cardsWrap = main.querySelector('#intel-cards');
  const sourcesSection = main.querySelector('section[aria-label="Intelligence sources"]');
  const panel = main.querySelector('#advisory-detail-panel');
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
    notice: box(notice),
    refreshBtn: box(main.querySelector('#refresh-intel-btn')),
    exportBtn: box(main.querySelector('#export-intel-btn')),
    snapshot: box(main.querySelector('#intel-last-updated')),
    overview: { box: box(overviewSection), gridColumns: colCount(statGrid), cells: statCells.map(box) },
    filters: {
      box: box(filtersSection),
      searchBox: box(main.querySelector('#intel-search')),
      selectColumns: colCount(selectsGrid),
      selectBoxes: selects.map(box),
      noticeBox: box(main.querySelector('#results-count-label')),
    },
    records: {
      box: box(recordsSection),
      tableVisible: visible(tableWrap),
      tableDisplay: tableWrap ? getComputedStyle(tableWrap).display : null,
      tableScrollOk: tableWrap ? tableWrap.scrollWidth <= tableWrap.clientWidth + 1 : null,
      tableBox: box(tableWrap),
      cardsVisible: visible(cardsWrap),
      cardsDisplay: cardsWrap ? getComputedStyle(cardsWrap).display : null,
      cardsBox: box(cardsWrap),
      cards: Array.from(main.querySelectorAll('#intel-cards > li > article')).map(box),
      cardIndicators: Array.from(main.querySelectorAll('#intel-cards > li > article span.font-mono.break-all')).map((el) => ({ ...box(el), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth })),
    },
    sources: { box: box(sourcesSection), rows: Array.from(main.querySelectorAll('[data-source-row]')).map(box) },
    panel: { visible: visible(panel), box: box(panel) },
    controls,
    controlsOutsideWrapper: controls.filter((c) => !c.insideWrapperX),
    overlapPairs,
    clippedText,
    offenderCount: offenders.length,
    offenders: offenders.slice(0, 8),
  };
})()`;

const INTEL_A11Y_EXPR = `(() => {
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
  const sortButtons = Array.from(main.querySelectorAll('#intel-table-wrap thead button')).filter(visible).map((b) => b.getAttribute('aria-label'));
  const inspectButtons = Array.from(main.querySelectorAll('[data-inspect-id]')).filter(visible).map((b) => ({
    id: b.getAttribute('data-inspect-id'),
    expanded: b.getAttribute('aria-expanded'),
    controls: b.getAttribute('aria-controls'),
    controlsResolve: Boolean(b.getAttribute('aria-controls') && document.getElementById(b.getAttribute('aria-controls'))),
  }));
  const sections = Array.from(main.querySelectorAll('section')).filter(visible).map((s) => ({ ariaLabel: s.getAttribute('aria-label') }));
  const live = Array.from(main.querySelectorAll('[aria-live]')).map((el) => ({ id: el.id || null, live: el.getAttribute('aria-live'), atomic: el.getAttribute('aria-atomic') }));
  const demoNotice = main.querySelector('#threat-demo-notice');
  const hiddenFocusable = Array.from(main.querySelectorAll('[hidden] button, [hidden] a[href], [hidden] input, [hidden] select, [hidden] textarea')).length;
  const panel = main.querySelector('#advisory-detail-panel');
  return {
    lang: document.documentElement.lang,
    h1Count: main.querySelectorAll('h1').length,
    h1: txt(main.querySelector('h1')),
    h2s: headings.filter((h) => h.tag === 'H2').map((h) => h.text),
    h3s: headings.filter((h) => h.tag === 'H3').map((h) => h.text),
    unnamed,
    formControls,
    dupIds,
    tables,
    sortButtons,
    inspectButtons,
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
      'Shell placeholder', 'Official Security Advisory', 'National Cyber Advisory Bulletin', 'Anti-Phishing Domain Registry',
      'Trusted Cybersecurity Feed', 'Verified External Intel', 'Internal Analyst Review', 'ScamSaathi Analyst Review Desk',
      'Verified Internal', 'Last verified', 'lastVerified', 'sandbox', 'PAT-8821', 'corroborated', 'SPF/DKIM',
      'Preview table states', 'View: Default', 'Verified threat intelligence', 'Active · Verified', 'CISA', 'MITRE',
      'VirusTotal', 'AbuseIPDB', 'active phishing feed', 'AI analyzed', 'model analyzed', 'AI model', 'LLM', 'GPT',
      'machine learning', 'Investigation queued', 'anonymized user submissions', 'Verified Facts', 'Last Verified'
    ];
    const lowerText = text.toLowerCase();
    const badHits = badPhrases.filter((s) => lowerText.includes(s.toLowerCase()));
    const aiHits = [/\\bAI\\b/, /\\bLLM\\b/, /\\bGPT\\b/, /machine learning/i].filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const fullPhoneLeak = text.includes('98200-01482') || text.includes('98200 01482');
    return {
      forbiddenHits,
      badHits,
      aiHits,
      fullPhoneLeak,
      devSwitcher: Boolean(document.querySelector('[aria-label="Preview table states"], [data-intel-view], .intel-view-btn')),
      hasDemoChip: text.includes('Demonstration Data'),
      hasDemoNotice: text.includes('Demonstration preview.'),
      hasSyntheticWord: /synthetic/i.test(text),
      hasMaskedPhone: text.includes('98200-****2'),
      hasNotConnected: text.includes('Not Connected') && text.includes('External live feeds disabled in demo mode'),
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

async function auditIntelViewport(label, width, height, expected = { rows: 8 }) {
  const layout = await evalValue(INTEL_LAYOUT_EXPR);
  const a11y = await evalValue(INTEL_A11Y_EXPR);
  const risk = await riskScan();
  const docOk =
    layout.docScrollWidth <= layout.vw &&
    layout.bodyScrollWidth <= layout.vw &&
    layout.mainScrollWidth <= layout.mainClientWidth + 1 &&
    layout.offenderCount === 0 &&
    layout.overlapPairs.length === 0 &&
    layout.clippedText.length === 0 &&
    layout.controlsOutsideWrapper.length === 0 &&
    layout.records.tableScrollOk !== false &&
    layout.records.cardIndicators.every((el) => el.scrollWidth <= el.clientWidth + 1);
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
      sources: layout.sources,
      panel: layout.panel,
      controlsOutsideWrapper: layout.controlsOutsideWrapper,
      overlapPairs: layout.overlapPairs,
      clippedText: layout.clippedText,
      offenderCount: layout.offenderCount,
      offenders: layout.offenders,
    },
  );
  record(
    `${label}: risk, terminology, and honesty scan clean (approved risk vocabulary, no forbidden labels, no invented sources/feeds/sandbox/AI/corroboration claims, masked phone, synthetic + not-connected labels visible)`,
    risk.forbiddenHits.length === 0 &&
      risk.badHits.length === 0 &&
      risk.aiHits.length === 0 &&
      !risk.fullPhoneLeak &&
      !risk.devSwitcher &&
      risk.hasDemoChip &&
      risk.hasDemoNotice &&
      risk.hasSyntheticWord &&
      risk.hasMaskedPhone &&
      risk.hasNotConnected,
    risk,
  );
  const expectedH3 = width < 1024 ? expected.rows : 0;
  const tablesOk =
    width >= 1024
      ? a11y.tables.length === 1 &&
        Boolean(a11y.tables[0].caption) &&
        a11y.tables[0].colCount === 9 &&
        a11y.tables[0].thScopes.every((s) => s === 'col') &&
        a11y.tables[0].ariaSorts.filter(Boolean).length === 4
      : a11y.tables.length === 0;
  record(
    `${label}: accessibility structure (single h1, heading hierarchy, labelled sections, named form controls, table/card semantics, unique ids, no unnamed controls)`,
    a11y.lang === 'en' &&
      a11y.h1Count === 1 &&
      a11y.h1 === 'Threat Intelligence' &&
      a11y.h2s.join('|') === 'Intelligence Sources' &&
      a11y.h3s.length === expectedH3 &&
      a11y.unnamed.length === 0 &&
      a11y.formControls.length === 7 &&
      a11y.formControls.every((c) => c.name.length > 0) &&
      a11y.dupIds.length === 0 &&
      tablesOk &&
      a11y.sortButtons.length === (width >= 1024 ? 4 : 0) &&
      a11y.inspectButtons.length === expected.rows &&
      a11y.inspectButtons.every((b) => b.controls === 'advisory-detail-panel' && b.controlsResolve && b.expanded === 'false') &&
      a11y.sections.length === 4 &&
      a11y.sections.every((s) => Boolean(s.ariaLabel)) &&
      a11y.live.some((l) => l.id === 'results-count-label' && l.live === 'polite' && l.atomic === 'true') &&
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
      h3Count: a11y.h3s.length,
      unnamed: a11y.unnamed,
      formControls: a11y.formControls,
      dupIds: a11y.dupIds,
      tables: a11y.tables,
      sortButtons: a11y.sortButtons,
      inspectCount: a11y.inspectButtons.length,
      sections: a11y.sections,
      live: a11y.live,
      hiddenFocusable: a11y.hiddenFocusable,
      panelHidden: a11y.panelHidden,
    },
  );
  return { layout, a11y, risk };
}

function checkCardParity(card, row) {
  return (
    card.id === row.id &&
    card.updated === `Updated ${row.updated}` &&
    card.name === row.name &&
    card.indicator === row.indicator &&
    card.typeCategory === `${row.indicatorType} · ${row.category}` &&
    card.badges.join('|') === `${row.severity}|${row.status}` &&
    card.source === row.source &&
    card.actionText === row.actionText &&
    card.actionAria === row.actionAria &&
    card.ariaExpanded === row.ariaExpanded &&
    card.ariaControls === row.ariaControls
  );
}

function tableIds(snapshot) {
  return snapshot.rows.map((r) => r.id);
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
  await gotoPath('/threat-intelligence');
  const unauth = await evalValue(
    `({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim(), hasSession: Boolean(localStorage.getItem(${JSON.stringify(SESSION_KEY)})), from: history.state?.usr?.from ?? null, hasTable: Boolean(document.querySelector('#intel-table-wrap')) })`,
  );
  record(
    'unauthenticated /threat-intelligence redirects to /login (remembering the path) and does not render records',
    unauth.pathname === '/login' &&
      unauth.h2 === 'Welcome back' &&
      !unauth.hasSession &&
      unauth.from === '/threat-intelligence' &&
      !unauth.hasTable,
    unauth,
  );

  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await waitPath('/threat-intelligence');
  await waitFor(
    async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('#intel-search'))`)),
    6000,
    'intel shell after login',
  );
  await sleep(340);
  const loginReturn = await evalValue(
    `({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, hasSidebar: Boolean(document.querySelector('#app-sidebar')), hasTopbar: Boolean(document.querySelector('header.sticky')), activeNav: document.querySelector('#app-sidebar a[aria-current="page"]')?.getAttribute('aria-label') ?? null, title: document.title })`,
  );
  record(
    'demo login returns to /threat-intelligence inside the shell with the Threat Intelligence sidebar item active',
    loginReturn.pathname === '/threat-intelligence' &&
      loginReturn.h1 === 'Threat Intelligence' &&
      loginReturn.title === 'Threat Intelligence — ScamSaathi' &&
      loginReturn.hasSidebar &&
      loginReturn.hasTopbar &&
      loginReturn.activeNav === 'Threat Intelligence',
    loginReturn,
  );
  await seedSession();

  // ============================================================
  // 2. CANONICAL SCREEN — HEADER, NOTICE, STATS, FILTERS, TABLE, CARDS, SOURCES
  // ============================================================
  const page = await evalValue(SNAPSHOT_INTEL);
  const initialScan = await riskScan();

  record(
    'header: Overview / Threat Intelligence breadcrumb, h1 + Demonstration Data chip, honest description, demo snapshot time, Refresh + Export buttons',
    page.h1s.length === 1 &&
      page.h1s[0] === 'Threat Intelligence' &&
      page.title === 'Threat Intelligence — ScamSaathi' &&
      page.crumbs.length === 2 &&
      page.crumbs[0].text === 'Overview' &&
      page.crumbs[0].href === '/overview' &&
      page.crumbs[1].text === 'Threat Intelligence' &&
      page.crumbs[1].current === true &&
      page.demoChip === 'Demonstration Data' &&
      page.description ===
        'Explore synthetic demonstration advisories, masked indicators, and documented scam-pattern examples.' &&
      page.snapshotText === 'Demo snapshot: Dec 24, 2026 · 14:30 UTC' &&
      page.refreshLabel === 'Refresh' &&
      page.exportLabel === 'Export',
    {
      h1: page.h1s,
      crumbs: page.crumbs,
      demoChip: page.demoChip,
      description: page.description,
      snapshot: page.snapshotText,
      refresh: page.refreshLabel,
      export: page.exportLabel,
    },
  );

  record(
    'demonstration notice: role=note banner states every advisory/indicator/status/source is synthetic, no feeds connected, no verification/analysis performed',
    page.demoNotice.role === 'note' &&
      page.demoNotice.text.includes('Demonstration preview.') &&
      page.demoNotice.text.includes('Every advisory, indicator, severity, status, and source on this screen is a synthetic frontend fixture.') &&
      page.demoNotice.text.includes('No external feeds or advisory catalogs are connected, no verification or analysis was performed, and nothing here is a real-world threat finding.'),
    page.demoNotice,
  );

  record(
    'intelligence overview: four computed stat cells match fixture data (8 total, 5 Active, 3 recent within 24h, 2 pending) with honest demo captions',
    page.stats.length === 4 &&
      page.stats.map((s) => `${s.id}:${s.title}:${s.tag}:${s.value}`).join('|') ===
        'total:Total Advisories:Demo:8|active:Active Advisories:Fixture:5|recent:Recently Updated:Last 24h:3|pending:Indicators Under Review:Pending:2' &&
      page.stats[0].caption === 'Synthetic advisory & indicator records' &&
      page.stats[1].caption === 'Marked Active in this demo dataset' &&
      page.stats[2].caption === 'Fixture updates within 24 hours' &&
      page.stats[3].caption === 'Pending verification in this fixture',
    page.stats,
  );

  const selectIds = ['filter-category', 'filter-type', 'filter-severity', 'filter-status', 'filter-source', 'filter-date'];
  record(
    'search & filters: labelled search input with icon/placeholder, six labelled selects with Stitch option sets (synthetic sources, no fake feeds), honest separation notice, live results count, no Clear filters initially',
    page.searchField.value === '' &&
      page.searchField.ariaLabel === 'Search domains, URLs, phone numbers, IP addresses, and advisory IDs' &&
      page.searchField.placeholder === 'Search domains, URLs, phone numbers, IP addresses, or advisory IDs...' &&
      page.searchField.h >= 36 &&
      page.selects.every((s) => s && s.value === 'all') &&
      page.selects.map((s) => s.id).join('|') === selectIds.join('|') &&
      page.selects.map((s) => s.ariaLabel).join('|') ===
        'Threat Category|Indicator Type|Severity|Advisory Status|Source|Date Range' &&
      page.selects[0].options.join('|') ===
        'all|Phishing|Financial Fraud|Impersonation|Job Scams|Delivery Scams|Credential Theft' &&
      page.selects[1].options.join('|') === 'all|Domain|URL|Phone Number|Email|IP Address' &&
      page.selects[2].options.join('|') === 'all|High|Elevated|Moderate|Low' &&
      page.selects[3].options.join('|') === 'all|Active|Pending Verification|Outdated' &&
      page.selects[4].options.join('|') ===
        'all|Synthetic Advisory Fixture|Synthetic Indicator Fixture|Synthetic Workspace Note|Unverified Community Claim' &&
      page.selects[5].options.join('|') === 'all|7d|30d|90d' &&
      page.countLabel === 'Showing 8 of 8 advisories' &&
      page.countLive === 'polite' &&
      !page.clearExists,
    { searchField: page.searchField, selects: page.selects, countLabel: page.countLabel, countLive: page.countLive, clearExists: page.clearExists },
  );

  const defaultIds = tableIds(page);
  const firstRow = page.rows[0];
  record(
    'verified records table (desktop): 8 synthetic rows in Stitch default order with 9 labelled headers, caption, sortable header buttons, masked phone, synthetic sources, and Inspect controls',
    page.tableVisible &&
      page.tableScrollOk &&
      !page.cardsVisible &&
      page.rows.length === 8 &&
      defaultIds.join('|') === ALL_IDS.join('|') &&
      page.headers.length === 9 &&
      page.headers.map((h) => h.text).join('|') ===
        'Advisory ID|Threat Name|Category|Indicator|Severity|Source|Status|Updated|Action' &&
      page.headers.filter((h) => h.hasButton).map((h) => h.buttonLabel).join('|') ===
        'Sort by Advisory ID|Sort by Threat Name|Sort by Severity|Sort by Updated' &&
      page.headers.filter((h) => h.hasButton).every((h) => h.ariaSort === 'none') &&
      page.headers.filter((h) => !h.hasButton).every((h) => h.ariaSort === null) &&
      firstRow.id === 'ADV-2026-0412' &&
      firstRow.name === 'Utility Disconnection Billing Phishing' &&
      firstRow.category === 'Phishing' &&
      firstRow.indicator === 'pay-verify-billing[.]net' &&
      firstRow.indicatorTitle === 'pay-verify-billing[.]net' &&
      firstRow.indicatorType === 'Domain' &&
      firstRow.severity === 'High' &&
      firstRow.source === 'Synthetic Indicator Fixture' &&
      firstRow.status === 'Active' &&
      firstRow.updated === '18m ago' &&
      firstRow.actionText === 'Inspect' &&
      firstRow.actionAria === 'Inspect advisory ADV-2026-0412' &&
      firstRow.ariaExpanded === 'false' &&
      firstRow.ariaControls === 'advisory-detail-panel' &&
      page.rows[3].indicator === PHONE_MASK &&
      page.rows[5].source === 'Synthetic Workspace Note' &&
      page.rows[5].status === 'Pending Verification' &&
      page.rows[6].source === 'Unverified Community Claim' &&
      page.rows[7].status === 'Outdated' &&
      page.rows[7].severity === 'Low' &&
      page.rows.every((row) => row.actionAria === `Inspect advisory ${row.id}` && row.ariaExpanded === 'false'),
    {
      tableVisible: page.tableVisible,
      tableScrollOk: page.tableScrollOk,
      cardsVisible: page.cardsVisible,
      headers: page.headers,
      rows: page.rows,
      defaultIds,
    },
  );

  record(
    'mobile/tablet card records mirror table data for all 8 advisories (ID, updated, name, indicator, type · category, badges, source, Inspect state)',
    page.cards.length === 8 &&
      page.cards.every((card, index) => checkCardParity(card, page.rows[index])) &&
      page.cards[3].indicator === PHONE_MASK &&
      page.cards[7].badges.join('|') === 'Low|Outdated',
    { cards: page.cards },
  );

  const sources = page.sourceRows;
  record(
    'intelligence sources: four evidence-lane rows (Observed Facts, Analytical Observations, External Verified Intelligence, Unverified Community Claims) honestly show Demo Snapshot / Not Connected and "Last sync: —" with no invented feed names',
    page.sourcesHeading === 'Intelligence Sources' &&
      page.sourcesSubtitle === 'Provenance status for the four evidence lanes in this demonstration preview.' &&
      page.sourcesHelper === 'External live feeds disabled in demo mode' &&
      sources.length === 4 &&
      sources.map((s) => s.id).join('|') ===
        'observed-facts|analytical-observations|external-verified-intelligence|unverified-community-claims' &&
      sources.map((s) => s.title).join('|') ===
        'Observed Facts|Analytical Observations|External Verified Intelligence|Unverified Community Claims' &&
      sources.map((s) => s.badge).join('|') ===
        'Synthetic Workspace Records|Synthetic Illustration|External Advisory Lane|Community Reports Lane' &&
      sources.map((s) => s.status).join('|') === 'Demo Snapshot|Demo Snapshot|Not Connected|Not Connected' &&
      sources.every((s) => s.sync === 'Last sync: —') &&
      sources[2].description.includes('No external advisory catalog, registry, or threat feed is connected in this demo. No external verification was performed.') &&
      sources[3].description.includes('never mixed with or treated as confirmed threats here'),
    { heading: page.sourcesHeading, subtitle: page.sourcesSubtitle, helper: page.sourcesHelper, sources },
  );

  record(
    'trust and terminology scan (default screen): approved vocabulary only, no forbidden labels, no invented sources/feeds/sandbox/AI/corroboration claims, masked phone, synthetic + not-connected labels visible, dev switcher omitted',
    initialScan.forbiddenHits.length === 0 &&
      initialScan.badHits.length === 0 &&
      initialScan.aiHits.length === 0 &&
      !initialScan.fullPhoneLeak &&
      !initialScan.devSwitcher &&
      initialScan.hasDemoChip &&
      initialScan.hasDemoNotice &&
      initialScan.hasSyntheticWord &&
      initialScan.hasMaskedPhone &&
      initialScan.hasNotConnected,
    initialScan,
  );

  // Desktop 1440×900 audit + default screenshots
  const desktopAudit = await auditIntelViewport('desktop 1440×900', 1440, 900);
  const dLayout = desktopAudit.layout;
  record(
    'desktop 1440×900: 1280px column; 4 stats in one row; 6 filters in one row; nine-column table visible without horizontal scroll (cards hidden); sources rows horizontal',
    dLayout.wrapper.width === 1280 &&
      dLayout.overview.gridColumns === 4 &&
      dLayout.overview.cells.every((c) => c.top === dLayout.overview.cells[0].top) &&
      dLayout.filters.selectColumns === 6 &&
      dLayout.filters.selectBoxes.every((s) => s.top === dLayout.filters.selectBoxes[0].top) &&
      dLayout.records.tableVisible &&
      !dLayout.records.cardsVisible &&
      dLayout.records.tableScrollOk &&
      dLayout.overview.cells.every((c) => c.left >= dLayout.wrapper.left - 1 && c.right <= dLayout.wrapper.right + 1) &&
      dLayout.refreshBtn.top === dLayout.exportBtn.top &&
      dLayout.sources.rows.every((r) => r.left >= dLayout.wrapper.left - 1 && r.right <= dLayout.wrapper.right + 1),
    {
      wrapper: dLayout.wrapper,
      overview: dLayout.overview,
      filters: dLayout.filters,
      records: dLayout.records,
      sources: dLayout.sources,
      headerButtons: { refresh: dLayout.refreshBtn, export: dLayout.exportBtn, snapshot: dLayout.snapshot },
    },
  );

  await screenshot('intel-desktop-1440.png', { full: true });
  await screenshot('intel-full-page.png', { full: true });
  await screenshot('intel-desktop-1440-viewport.png', { full: false });
  await screenshotElement('section[aria-label="Intelligence overview"]', 'intel-overview-stats.png');
  await screenshotElement('section[aria-label="Search and filter threat intelligence"]', 'intel-search-filters.png');
  await screenshotElement('section[aria-label="Threat intelligence records"]', 'intel-records-table.png');
  await screenshotElement('section[aria-label="Intelligence sources"]', 'intel-sources-section.png');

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
  await setInputValue('#intel-search', 'utility');
  await sleep(220);
  const searchUtility = await evalValue(SNAPSHOT_INTEL);
  record(
    'search: querying "utility" filters to ADV-2026-0412, updates live count to 1 of 8, reveals Clear filters, and mirrors q in the URL',
    searchUtility.searchField.value === 'utility' &&
      tableIds(searchUtility).join('|') === 'ADV-2026-0412' &&
      searchUtility.countLabel === 'Showing 1 of 8 advisories' &&
      searchUtility.clearExists &&
      new URLSearchParams(searchUtility.search).get('q') === 'utility',
    { search: searchUtility.search, ids: tableIds(searchUtility), count: searchUtility.countLabel, clearExists: searchUtility.clearExists },
  );

  await setInputValue('#intel-search', '98200');
  await sleep(220);
  const searchMasked = await evalValue(SNAPSHOT_INTEL);
  record(
    'search: masked phone fragment "98200" matches ADV-2026-0398 and never exposes the unmasked number',
    tableIds(searchMasked).join('|') === 'ADV-2026-0398' &&
      searchMasked.rows[0].indicator === PHONE_MASK &&
      !/98200-01482/.test(searchMasked.bodyText),
    { ids: tableIds(searchMasked), indicator: searchMasked.rows[0]?.indicator },
  );

  await setInputValue('#intel-search', 'zzzz-no-such-advisory');
  await sleep(240);
  const emptyState = await evalValue(SNAPSHOT_INTEL);
  await screenshot('intel-empty-state.png', { full: false });
  record(
    'empty state: unmatched search hides table/cards, shows "No matching advisories found" with Reset filters, announces 0 of 8, and preserves the q param',
    emptyState.rows.length === 0 &&
      emptyState.emptyState?.visible &&
      emptyState.emptyState.heading === 'No matching advisories found' &&
      emptyState.emptyState.body ===
        'Try broadening your search query or resetting one or more intelligence filters.' &&
      emptyState.emptyState.resetLabel === 'Reset filters' &&
      emptyState.countLabel === 'Showing 0 of 8 advisories' &&
      !emptyState.tableVisible &&
      new URLSearchParams(emptyState.search).get('q') === 'zzzz-no-such-advisory',
    { emptyState: emptyState.emptyState, count: emptyState.countLabel, tableVisible: emptyState.tableVisible, search: emptyState.search },
  );

  await clickSelector('#empty-reset-btn');
  await sleep(240);
  const afterEmptyReset = await evalValue(SNAPSHOT_INTEL);
  record(
    'empty state Reset filters restores all 8 advisories, clears the search input and URL params, and hides Clear filters',
    tableIds(afterEmptyReset).join('|') === ALL_IDS.join('|') &&
      afterEmptyReset.searchField.value === '' &&
      afterEmptyReset.search === '' &&
      afterEmptyReset.countLabel === 'Showing 8 of 8 advisories' &&
      !afterEmptyReset.clearExists &&
      !afterEmptyReset.emptyState,
    { ids: tableIds(afterEmptyReset), search: afterEmptyReset.search, count: afterEmptyReset.countLabel, searchValue: afterEmptyReset.searchField.value },
  );

  // Combined filter walk: category → type → severity → status → source → date → 0 results → reset
  await setSelectValue('#filter-category', 'Phishing');
  await sleep(180);
  const catPhishing = await evalValue(SNAPSHOT_INTEL);
  await setSelectValue('#filter-type', 'URL');
  await sleep(180);
  const catType = await evalValue(SNAPSHOT_INTEL);
  await setSelectValue('#filter-severity', 'Moderate');
  await sleep(180);
  await setSelectValue('#filter-status', 'Pending Verification');
  await sleep(180);
  await setSelectValue('#filter-source', 'Unverified Community Claim');
  await sleep(180);
  await setSelectValue('#filter-date', '30d');
  await sleep(180);
  const combinedFilters = await evalValue(SNAPSHOT_INTEL);
  await setSelectValue('#filter-date', '7d');
  await sleep(200);
  const combinedEmpty = await evalValue(SNAPSHOT_INTEL);
  record(
    'filters: Category=Phishing narrows to 0412+0372; adding Type=URL, Severity=Moderate, Status=Pending Verification, Source=Unverified Community Claim, Date=30d narrows to ADV-2026-0372; narrowing to Date=7d yields the empty state',
    tableIds(catPhishing).join('|') === 'ADV-2026-0412|ADV-2026-0372' &&
      catPhishing.countLabel === 'Showing 2 of 8 advisories' &&
      tableIds(catType).join('|') === 'ADV-2026-0372' &&
      combinedFilters.rows.length === 1 &&
      combinedFilters.rows[0].id === 'ADV-2026-0372' &&
      combinedFilters.rows[0].source === 'Unverified Community Claim' &&
      combinedFilters.rows[0].status === 'Pending Verification' &&
      combinedFilters.emptyState === null &&
      combinedEmpty.rows.length === 0 &&
      combinedEmpty.emptyState?.visible &&
      combinedEmpty.countLabel === 'Showing 0 of 8 advisories',
    {
      catPhishing: tableIds(catPhishing),
      catType: tableIds(catType),
      combinedFilters: { ids: tableIds(combinedFilters), row: combinedFilters.rows[0], search: combinedFilters.search },
      combinedEmpty: { count: combinedEmpty.countLabel, empty: combinedEmpty.emptyState, search: combinedEmpty.search },
    },
  );

  await clickSelector('#clear-filters-btn').catch(async () => {
    // With zero results the Clear filters control still exists in the filter header; fall back to empty reset.
    await clickSelector('#empty-reset-btn');
  });
  await sleep(240);
  const afterCombinedReset = await evalValue(SNAPSHOT_INTEL);
  record(
    'Clear filters reset: clears all six select filters and search, restores 8 rows, clears URL query, hides Clear filters',
    tableIds(afterCombinedReset).join('|') === ALL_IDS.join('|') &&
      afterCombinedReset.selects.every((s) => s.value === 'all') &&
      afterCombinedReset.searchField.value === '' &&
      afterCombinedReset.search === '' &&
      !afterCombinedReset.clearExists,
    { ids: tableIds(afterCombinedReset), search: afterCombinedReset.search, selects: afterCombinedReset.selects.map((s) => `${s.id}:${s.value}`) },
  );

  // Independent filter matrices
  const filterCounts = {};
  await setSelectValue('#filter-date', '7d');
  await sleep(160);
  filterCounts.date7d = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-date', '30d');
  await sleep(160);
  filterCounts.date30d = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-date', '90d');
  await sleep(160);
  filterCounts.date90d = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-date', 'all');
  await sleep(160);

  await setSelectValue('#filter-status', 'Active');
  await sleep(160);
  filterCounts.active = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-status', 'Pending Verification');
  await sleep(160);
  filterCounts.pending = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-status', 'Outdated');
  await sleep(160);
  filterCounts.outdated = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-status', 'all');
  await sleep(160);

  await setSelectValue('#filter-severity', 'High');
  await sleep(160);
  filterCounts.severityHigh = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-severity', 'Elevated');
  await sleep(160);
  filterCounts.severityElevated = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-severity', 'Moderate');
  await sleep(160);
  filterCounts.severityModerate = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-severity', 'Low');
  await sleep(160);
  filterCounts.severityLow = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-severity', 'all');
  await sleep(160);

  await setSelectValue('#filter-type', 'Domain');
  await sleep(160);
  filterCounts.typeDomain = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-type', 'URL');
  await sleep(160);
  filterCounts.typeUrl = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-type', 'Phone Number');
  await sleep(160);
  filterCounts.typePhone = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-type', 'Email');
  await sleep(160);
  filterCounts.typeEmail = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-type', 'IP Address');
  await sleep(160);
  filterCounts.typeIp = tableIds(await evalValue(SNAPSHOT_INTEL));
  await setSelectValue('#filter-type', 'all');
  await sleep(160);

  const categoryMatrix = {};
  for (const category of ['Phishing', 'Financial Fraud', 'Impersonation', 'Job Scams', 'Delivery Scams', 'Credential Theft']) {
    await setSelectValue('#filter-category', category);
    await sleep(160);
    categoryMatrix[category] = tableIds(await evalValue(SNAPSHOT_INTEL));
  }
  await setSelectValue('#filter-category', 'all');
  await sleep(160);

  record(
    'filter matrix: Date (7d=6, 30d=7, 90d=8), Status (Active 5, Pending 2, Outdated 1), Severity (High 3, Elevated 3, Moderate 1, Low 1), Type (Domain 3, URL 2, Phone/Email/IP 1 each), and all six Categories return the exact expected IDs',
    filterCounts.date7d.join('|') === 'ADV-2026-0412|ADV-2026-0409|ADV-2026-0405|ADV-2026-0398|ADV-2026-0391|ADV-2026-0384' &&
      filterCounts.date30d.length === 7 &&
      filterCounts.date30d.includes('ADV-2026-0372') &&
      filterCounts.date30d.every((id) => id !== 'ADV-2026-0340') &&
      filterCounts.date90d.length === 8 &&
      filterCounts.active.join('|') === 'ADV-2026-0412|ADV-2026-0409|ADV-2026-0405|ADV-2026-0398|ADV-2026-0391' &&
      filterCounts.pending.join('|') === 'ADV-2026-0384|ADV-2026-0372' &&
      filterCounts.outdated.join('|') === 'ADV-2026-0340' &&
      filterCounts.severityHigh.join('|') === 'ADV-2026-0412|ADV-2026-0409|ADV-2026-0391' &&
      filterCounts.severityElevated.join('|') === 'ADV-2026-0405|ADV-2026-0398|ADV-2026-0384' &&
      filterCounts.severityModerate.join('|') === 'ADV-2026-0372' &&
      filterCounts.severityLow.join('|') === 'ADV-2026-0340' &&
      filterCounts.typeDomain.join('|') === 'ADV-2026-0412|ADV-2026-0384|ADV-2026-0340' &&
      filterCounts.typeUrl.join('|') === 'ADV-2026-0409|ADV-2026-0372' &&
      filterCounts.typePhone.join('|') === 'ADV-2026-0398' &&
      filterCounts.typeEmail.join('|') === 'ADV-2026-0405' &&
      filterCounts.typeIp.join('|') === 'ADV-2026-0391' &&
      categoryMatrix.Phishing.join('|') === 'ADV-2026-0412|ADV-2026-0372' &&
      categoryMatrix['Financial Fraud'].join('|') === 'ADV-2026-0384' &&
      categoryMatrix.Impersonation.join('|') === 'ADV-2026-0405|ADV-2026-0340' &&
      categoryMatrix['Job Scams'].join('|') === 'ADV-2026-0398' &&
      categoryMatrix['Delivery Scams'].join('|') === 'ADV-2026-0409' &&
      categoryMatrix['Credential Theft'].join('|') === 'ADV-2026-0391',
    { filterCounts, categoryMatrix },
  );

  // ============================================================
  // 4. SORTING
  // ============================================================
  const SORT_ASC_IDS = ['ADV-2026-0340', 'ADV-2026-0372', 'ADV-2026-0384', 'ADV-2026-0391', 'ADV-2026-0398', 'ADV-2026-0405', 'ADV-2026-0409', 'ADV-2026-0412'];
  await gotoIntel();
  await clickSelector('#intel-table-wrap button[aria-label="Sort by Advisory ID"]');
  await sleep(220);
  const idAsc = await evalValue(SNAPSHOT_INTEL);
  await clickSelector('#intel-table-wrap button[aria-label="Sort by Advisory ID"]');
  await sleep(220);
  const idDesc = await evalValue(SNAPSHOT_INTEL);
  record(
    'sorting (Advisory ID): header button toggles ascending/descending, aria-sort reflects direction, URL syncs sort=id_asc/id_desc, and both table and card lists reorder',
    tableIds(idAsc).join('|') === SORT_ASC_IDS.join('|') &&
      idAsc.headers.find((h) => h.text === 'Advisory ID')?.ariaSort === 'ascending' &&
      new URLSearchParams(idAsc.search).get('sort') === 'id_asc' &&
      idAsc.cards.map((c) => c.id).join('|') === SORT_ASC_IDS.join('|') &&
      tableIds(idDesc).join('|') === [...SORT_ASC_IDS].reverse().join('|') &&
      idDesc.headers.find((h) => h.text === 'Advisory ID')?.ariaSort === 'descending' &&
      new URLSearchParams(idDesc.search).get('sort') === 'id_desc',
    {
      ascIds: tableIds(idAsc),
      ascAriaSort: idAsc.headers.find((h) => h.text === 'Advisory ID')?.ariaSort,
      ascSearch: idAsc.search,
      descIds: tableIds(idDesc),
      descAriaSort: idDesc.headers.find((h) => h.text === 'Advisory ID')?.ariaSort,
      descSearch: idDesc.search,
    },
  );

  await gotoIntel();
  await clickSelector('#intel-table-wrap button[aria-label="Sort by Updated"]');
  await sleep(220);
  const updatedAsc = await evalValue(SNAPSHOT_INTEL);
  await clickSelector('#intel-table-wrap button[aria-label="Sort by Updated"]');
  await sleep(220);
  const updatedDesc = await evalValue(SNAPSHOT_INTEL);
  record(
    'sorting (Updated): ascending lists oldest first (0340 → 0412) and descending lists newest first (0412 → 0340) with aria-sort updated',
    tableIds(updatedAsc).join('|') === [...ALL_IDS].reverse().join('|') &&
      updatedAsc.headers.find((h) => h.text === 'Updated')?.ariaSort === 'ascending' &&
      tableIds(updatedDesc).join('|') === ALL_IDS.join('|') &&
      updatedDesc.headers.find((h) => h.text === 'Updated')?.ariaSort === 'descending',
    { asc: tableIds(updatedAsc), desc: tableIds(updatedDesc), ascAria: updatedAsc.headers.find((h) => h.text === 'Updated')?.ariaSort },
  );

  await gotoIntel();
  await clickSelector('#intel-table-wrap button[aria-label="Sort by Severity"]');
  await sleep(220);
  const severityAsc = await evalValue(SNAPSHOT_INTEL);
  await clickSelector('#intel-table-wrap button[aria-label="Sort by Severity"]');
  await sleep(220);
  const severityDesc = await evalValue(SNAPSHOT_INTEL);
  record(
    'sorting (Severity): ascending places Low → High and descending places the three High rows first followed by Elevated, Moderate, Low',
    severityAsc.rows.map((r) => r.severity).join('|') === 'Low|Moderate|Elevated|Elevated|Elevated|High|High|High' &&
      severityDesc.rows.map((r) => r.severity).join('|') === 'High|High|High|Elevated|Elevated|Elevated|Moderate|Low' &&
      severityDesc.rows[0].id === 'ADV-2026-0412' &&
      severityDesc.rows[7].id === 'ADV-2026-0340' &&
      severityDesc.headers.find((h) => h.text === 'Severity')?.ariaSort === 'descending',
    { asc: severityAsc.rows.map((r) => `${r.id}:${r.severity}`), desc: severityDesc.rows.map((r) => `${r.id}:${r.severity}`) },
  );

  await gotoIntel();
  const originalNames = (await evalValue(SNAPSHOT_INTEL)).rows.map((r) => r.name);
  await clickSelector('#intel-table-wrap button[aria-label="Sort by Threat Name"]');
  await sleep(220);
  const nameAsc = await evalValue(SNAPSHOT_INTEL);
  const expectedNameAsc = [...originalNames].sort((a, b) => a.localeCompare(b));
  await clickSelector('#intel-table-wrap button[aria-label="Sort by Threat Name"]');
  await sleep(220);
  const nameDesc = await evalValue(SNAPSHOT_INTEL);
  record(
    'sorting (Threat Name): ascending orders names alphabetically (A → Z) and descending reverses the order',
    nameAsc.rows.map((r) => r.name).join('|') === expectedNameAsc.join('|') &&
      nameDesc.rows.map((r) => r.name).join('|') === [...expectedNameAsc].reverse().join('|') &&
      nameAsc.headers.find((h) => h.text === 'Threat Name')?.ariaSort === 'ascending',
    { asc: nameAsc.rows.map((r) => r.name), desc: nameDesc.rows.map((r) => r.name), expected: expectedNameAsc },
  );

  // ============================================================
  // 5. INSPECT / ADVISORY DETAILS PANEL
  // ============================================================
  await gotoIntel();
  await installNetworkSpy();
  await evalValue(`(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { window.__copied.push(text); } },
    });
    return true;
  })()`);

  await clickSelector('#intel-table-wrap [data-inspect-id="ADV-2026-0409"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#advisory-detail-panel:not([hidden]) #detail-threat-name'))`)), 3000, 'panel 0409');
  await sleep(240);
  const opened0409 = await evalValue(SNAPSHOT_INTEL);
  const focusAfterOpen = await evalValue(`({ id: document.activeElement?.id ?? null, tag: document.activeElement?.tagName ?? null })`);
  const panel0409 = opened0409.panel;
  const panelExpectedHeadings = [
    'Threat Description',
    'Affected Indicators',
    'Observed Facts',
    'Analytical Observations (Synthetic)',
    'Supporting Evidence',
    'External Verified Intelligence',
    'Unverified Community Claims',
    'Source References',
    'Related Investigations',
    'Recommended Protective Actions',
  ];
  record(
    'Inspect (ADV-2026-0409): opens the details panel, sets advisory param, marks row Inspecting (aria-expanded=true), and moves focus to the panel heading',
    opened0409.panelVisible &&
      new URLSearchParams(opened0409.search).get('advisory') === 'ADV-2026-0409' &&
      opened0409.rows.find((r) => r.id === 'ADV-2026-0409')?.actionText === 'Inspecting' &&
      opened0409.rows.find((r) => r.id === 'ADV-2026-0409')?.ariaExpanded === 'true' &&
      opened0409.rows.find((r) => r.id === 'ADV-2026-0409')?.rowClass.includes('bg-surface-elevated') &&
      opened0409.rows.filter((r) => r.actionText === 'Inspecting').length === 1 &&
      focusAfterOpen.id === 'detail-threat-name' &&
      focusAfterOpen.tag === 'H2',
    { search: opened0409.search, row: opened0409.rows.find((r) => r.id === 'ADV-2026-0409'), focusAfterOpen },
  );

  record(
    'panel header + metadata (0409): ID chip, h2 name, Active status pill, Close button, and four metadata fields with Demo Reference Time (no "Last Verified" claim)',
    panel0409.advisoryId === 'ADV-2026-0409' &&
      panel0409.name === 'Fake Courier Customs Clearance Link' &&
      panel0409.nameTag === 'H2' &&
      panel0409.status === 'Active' &&
      !panel0409.statusDashed &&
      panel0409.closeLabel === 'Close' &&
      panel0409.meta.length === 4 &&
      panel0409.meta.map((m) => m.label).join('|') === 'Threat Category|Severity|First Observed|Demo Reference Time' &&
      panel0409.meta.map((m) => m.value).join('|') === 'Delivery Scams|High|Dec 15, 2026 (Demo)|Dec 24, 2026 · 12:30 UTC (Demo)',
    { id: panel0409.advisoryId, name: panel0409.name, status: panel0409.status, meta: panel0409.meta },
  );

  record(
    'panel body (0409): description, two masked indicators with Copy buttons, separate evidence lanes, synthetic source reference, related investigations, and protective actions',
    panel0409.headings.join('|') === panelExpectedHeadings.join('|') &&
      panel0409.description.includes('Synthetic demonstration advisory illustrating SMS notices') &&
      panel0409.description.includes('No real message, URL, or courier was contacted.') &&
      panel0409.indicators.length === 2 &&
      panel0409.indicators[0].value === 'https://parcel-fee-redelivery[.]com/track' &&
      panel0409.indicators[1].value === 'parcel-fee-redelivery[.]com' &&
      panel0409.indicators.every((ind) => ind.copyText === 'Copy' && ind.copyAria === `Copy indicator ${ind.value}`) &&
      panel0409.observedFacts.includes('Observed fixture fields:') &&
      panel0409.observedFacts.includes('No page was opened, redirected, or inspected.') &&
      panel0409.analytical.includes('Illustrative pattern only:') &&
      panel0409.analytical.includes('Demonstration content, not a finding.') &&
      panel0409.supporting.startsWith('Synthetic fixture note only.') &&
      panel0409.external ===
        'Not queried. No external advisory catalog, registry, feed, or verification source was contacted or matched for this record.' &&
      panel0409.community ===
        'None connected. No community reports were retrieved, and unverified claims are never treated as confirmed or as proof of fraud.' &&
      panel0409.sources ===
        'Synthetic demonstration origin: Synthetic Advisory Fixture. No real advisory source or reference identifier is cited.' &&
      panel0409.related.length === 2 &&
      panel0409.related.map((r) => r.href).join('|') === '/investigations/INV-2026-0394|/investigations/INV-2026-0361' &&
      panel0409.related[0].text === 'View INV-2026-0394 · High Risk' &&
      panel0409.related[0].aria === 'View related investigation INV-2026-0394' &&
      panel0409.related[1].text === 'View INV-2026-0361 · High Risk' &&
      panel0409.related[1].aria === 'View related investigation INV-2026-0361' &&
      panel0409.actions.length === 2 &&
      panel0409.actions[0] === 'Check tracking numbers directly on the official courier website.' &&
      panel0409.actions[1] === 'Never pay redelivery fees through unsolicited SMS links.',
    panel0409,
  );

  const panelRiskScan = await riskScan();
  record(
    'panel trust scan (0409): approved risk vocabulary only, no forbidden labels, no invented advisory/source/feed/sandbox/corroboration claims, masked identifiers, synthetic labels visible',
    panelRiskScan.forbiddenHits.length === 0 &&
      panelRiskScan.badHits.length === 0 &&
      panelRiskScan.aiHits.length === 0 &&
      !panelRiskScan.fullPhoneLeak &&
      panelRiskScan.hasDemoChip &&
      panelRiskScan.hasDemoNotice &&
      panelRiskScan.hasSyntheticWord &&
      panelRiskScan.hasNotConnected,
    panelRiskScan,
  );

  await screenshotElement('#advisory-detail-panel', 'intel-advisory-panel.png');
  await screenshot('intel-desktop-panel-open.png', { full: true });

  // Copy indicator
  const firstIndicator = panel0409.indicators[0].value;
  await clickSelector('#detail-indicators-list button[data-copy-indicator]');
  await sleep(240);
  const copyIndicator = await evalValue(`({ copied: window.__copied.slice(), toasts: Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()) })`);
  record(
    'panel Copy indicator: copies the exact masked indicator to the clipboard and announces success via toast',
    copyIndicator.copied.includes(firstIndicator) &&
      copyIndicator.toasts.some((t) => t.includes('Masked indicator copied to clipboard.')),
    copyIndicator,
  );

  // Switch to another record while open
  await clickSelector('#intel-table-wrap [data-inspect-id="ADV-2026-0412"]');
  await waitFor(async () => Boolean(await evalValue(`document.querySelector('#detail-advisory-id')?.textContent.trim() === 'ADV-2026-0412'`)), 3000, 'panel 0412');
  await sleep(240);
  const opened0412 = await evalValue(SNAPSHOT_INTEL);
  const focusAfterSwitch = await evalValue(`document.activeElement?.id ?? null`);
  record(
    'panel switching: Inspect on another row (ADV-2026-0412) updates panel content, URL advisory param, selected row state, and heading focus',
    opened0412.panel?.advisoryId === 'ADV-2026-0412' &&
      opened0412.panel?.name === 'Utility Disconnection Billing Phishing' &&
      opened0412.panel?.indicators.map((i) => i.value).join('|') ===
        'pay-verify-billing[.]net|https://pay-verify-billing[.]net/login' &&
      opened0412.panel?.related.length === 1 &&
      opened0412.panel?.related[0].href === '/investigations/INV-2026-0418' &&
      opened0412.panel?.related[0].text === 'View INV-2026-0418 · High Risk' &&
      new URLSearchParams(opened0412.search).get('advisory') === 'ADV-2026-0412' &&
      opened0412.rows.find((r) => r.id === 'ADV-2026-0412')?.actionText === 'Inspecting' &&
      opened0412.rows.find((r) => r.id === 'ADV-2026-0409')?.actionText === 'Inspect' &&
      opened0412.rows.find((r) => r.id === 'ADV-2026-0412')?.ariaExpanded === 'true' &&
      focusAfterSwitch === 'detail-threat-name',
    { search: opened0412.search, panelId: opened0412.panel?.advisoryId, related: opened0412.panel?.related, focusAfterSwitch },
  );

  // Close panel → focus returns to Inspect trigger
  await clickSelector('#close-detail-btn');
  await sleep(260);
  const afterClose = await evalValue(SNAPSHOT_INTEL);
  const focusAfterClose = await evalValue(`({ attr: document.activeElement?.getAttribute('data-inspect-id') ?? null, id: document.activeElement?.id ?? null })`);
  record(
    'panel Close: hides the panel, removes advisory param, restores all Inspect labels/aria-expanded=false, and returns focus to the visible Inspect trigger',
    !afterClose.panelVisible &&
      afterClose.panel === null &&
      !new URLSearchParams(afterClose.search).has('advisory') &&
      afterClose.rows.every((r) => r.actionText === 'Inspect' && r.ariaExpanded === 'false') &&
      focusAfterClose.attr === 'ADV-2026-0412',
    { search: afterClose.search, panelVisible: afterClose.panelVisible, focusAfterClose },
  );

  // Keyboard open with Enter + Escape close
  await evalValue(`document.querySelector('#intel-table-wrap [data-inspect-id="ADV-2026-0409"]').focus()`);
  await pressEnter();
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#advisory-detail-panel:not([hidden])'))`)), 3000, 'keyboard panel open');
  await sleep(240);
  const kbOpenFocus = await evalValue(`({ id: document.activeElement?.id ?? null, panelId: document.querySelector('#detail-advisory-id')?.textContent.trim() ?? null })`);
  await pressKey('Escape', 'Escape', 27);
  await sleep(260);
  const kbAfterEscape = await evalValue(`({ panelHidden: document.querySelector('#advisory-detail-panel')?.hidden ?? null, focusAttr: document.activeElement?.getAttribute('data-inspect-id') ?? null, search: location.search })`);
  record(
    'keyboard: Enter on a focused Inspect button opens the panel and focuses its heading; Escape inside the panel closes it and restores focus to the Inspect button',
    kbOpenFocus.id === 'detail-threat-name' &&
      kbOpenFocus.panelId === 'ADV-2026-0409' &&
      kbAfterEscape.panelHidden === true &&
      kbAfterEscape.focusAttr === 'ADV-2026-0409' &&
      !kbAfterEscape.search.includes('advisory='),
    { kbOpenFocus, kbAfterEscape },
  );

  // 0372 unverified community claim panel (direct deep link)
  await gotoIntel('?advisory=ADV-2026-0372');
  const unverifiedPanel = await evalValue(SNAPSHOT_INTEL);
  const up = unverifiedPanel.panel;
  record(
    'unverified community record (0372): Pending Verification pill (dashed), indicative marker only in External lane, community claims explicitly unconfirmed and never proof of fraud, empty related state',
    unverifiedPanel.panelVisible &&
      up.advisoryId === 'ADV-2026-0372' &&
      up.status === 'Pending Verification' &&
      up.statusDashed &&
      up.meta.map((m) => m.value).join('|') === 'Phishing|Moderate|Dec 10, 2026 (Demo)|Pending verification (Demo)' &&
      up.external.startsWith('Not queried.') &&
      up.community.startsWith('Seeded from an unverified synthetic community-style claim.') &&
      up.community.includes('It is not confirmed, has not been reviewed, and is never treated as proof of fraud or used as a volume signal.') &&
      up.sources ===
        'Synthetic demonstration origin: Unverified Community Claim. No real advisory source or reference identifier is cited.' &&
      up.relatedEmpty === 'No related synthetic investigation is linked to this record.' &&
      up.related.length === 0 &&
      up.indicators.length === 1 &&
      up.indicators[0].value === 'https://kyc-update-alert[.]info/verify',
    up,
  );
  await screenshotElement('#advisory-detail-panel', 'intel-panel-0372-unverified.png');

  // Invalid advisory param graceful
  await gotoIntel('?advisory=ADV-0000-NOPE&category=Bogus&status=Nope&date=999d&sort=weird');
  const invalidParams = await evalValue(SNAPSHOT_INTEL);
  record(
    'invalid URL params: bogus advisory ID, filters, date, and sort fall back gracefully — panel stays hidden, all 8 rows render, selects show All, and sort buttons report aria-sort=none',
    !invalidParams.panelVisible &&
      invalidParams.panel === null &&
      tableIds(invalidParams).join('|') === ALL_IDS.join('|') &&
      invalidParams.selects.every((s) => s.value === 'all') &&
      invalidParams.headers.filter((h) => h.hasButton).every((h) => h.ariaSort === 'none') &&
      invalidParams.searchField.value === '',
    {
      panelVisible: invalidParams.panelVisible,
      ids: tableIds(invalidParams),
      selects: invalidParams.selects.map((s) => `${s.id}:${s.value}`),
      sorts: invalidParams.headers.filter((h) => h.hasButton).map((h) => h.ariaSort),
    },
  );

  // Deep link with search + filter + sort + panel
  await gotoIntel('?q=kyc&status=Pending+Verification&sort=id_asc&advisory=ADV-2026-0372');
  const deepLink = await evalValue(SNAPSHOT_INTEL);
  record(
    'deep link: ?q=kyc&status=Pending+Verification&sort=id_asc&advisory=ADV-2026-0372 restores search text, filter value, filtered row, sort direction, and open details panel',
    deepLink.searchField.value === 'kyc' &&
      deepLink.selects.find((s) => s.id === 'filter-status')?.value === 'Pending Verification' &&
      tableIds(deepLink).join('|') === 'ADV-2026-0372' &&
      deepLink.headers.find((h) => h.text === 'Advisory ID')?.ariaSort === 'ascending' &&
      deepLink.panelVisible &&
      deepLink.panel?.advisoryId === 'ADV-2026-0372' &&
      deepLink.countLabel === 'Showing 1 of 8 advisories',
    { search: deepLink.search, searchValue: deepLink.searchField.value, ids: tableIds(deepLink), panelId: deepLink.panel?.advisoryId, ariaSort: deepLink.headers.find((h) => h.text === 'Advisory ID')?.ariaSort },
  );

  // ============================================================
  // 6. RELATED INVESTIGATION NAVIGATION + BROWSER BACK/FORWARD
  // ============================================================
  await gotoIntel();
  await setInputValue('#intel-search', 'courier');
  await setSelectValue('#filter-category', 'Delivery Scams');
  await sleep(200);
  await clickSelector('#intel-table-wrap [data-inspect-id="ADV-2026-0409"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#advisory-detail-panel:not([hidden]) #detail-related-list'))`)), 3000, 'filtered panel 0409');
  await sleep(240);
  const beforeRelated = await evalValue(SNAPSHOT_INTEL);
  await clickSelector('#detail-related-list a[href="/investigations/INV-2026-0394"]');
  await waitPath('/investigations/INV-2026-0394');
  await waitFor(async () => Boolean(await evalValue(`document.querySelector('main h1')?.textContent.trim() === 'Investigation Detail'`)), 6000, 'related detail page');
  const relatedPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, idChip: document.querySelector('#investigation-id-chip')?.textContent.trim() ?? null, artifact: document.querySelector('#detail-artifact-value')?.textContent ?? null })`);

  await evalValue('history.back()');
  await waitPath('/threat-intelligence', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#advisory-detail-panel:not([hidden]) #detail-threat-name'))`)), 6000, 'restored panel after back');
  await sleep(320);
  const restoredFromDetail = await evalValue(SNAPSHOT_INTEL);
  await evalValue('history.forward()');
  await waitPath('/investigations/INV-2026-0394', 5000);
  await waitFor(async () => Boolean(await evalValue(`document.querySelector('main h1')?.textContent.trim() === 'Investigation Detail'`)), 6000, 'forward detail page');
  const forwardPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, idChip: document.querySelector('#investigation-id-chip')?.textContent.trim() ?? null })`);
  await evalValue('history.back()');
  await waitPath('/threat-intelligence', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#advisory-detail-panel:not([hidden]) #detail-threat-name'))`)), 6000, 'restored panel after back again');
  await sleep(300);
  const restoredAgain = await evalValue(SNAPSHOT_INTEL);

  const restoredParams = new URLSearchParams(restoredFromDetail.search);
  record(
    'related investigation navigation: panel View INV-2026-0394 opens the existing detail record; browser Back restores Threat Intelligence with search, filter, row, and open panel from the URL, and Forward/Back repeat cleanly',
    beforeRelated.panelVisible &&
      beforeRelated.searchField.value === 'courier' &&
      beforeRelated.selects.find((s) => s.id === 'filter-category')?.value === 'Delivery Scams' &&
      relatedPage.pathname === '/investigations/INV-2026-0394' &&
      relatedPage.h1 === 'Investigation Detail' &&
      relatedPage.idChip === 'INV-2026-0394' &&
      relatedPage.artifact === 'https://parcel-fee-redelivery[.]com/track?ref=pkg_****41' &&
      restoredFromDetail.pathname === '/threat-intelligence' &&
      restoredFromDetail.searchField.value === 'courier' &&
      restoredFromDetail.selects.find((s) => s.id === 'filter-category')?.value === 'Delivery Scams' &&
      tableIds(restoredFromDetail).join('|') === 'ADV-2026-0409' &&
      restoredFromDetail.panelVisible &&
      restoredFromDetail.panel?.advisoryId === 'ADV-2026-0409' &&
      restoredParams.get('q') === 'courier' &&
      restoredParams.get('category') === 'Delivery Scams' &&
      restoredParams.get('advisory') === 'ADV-2026-0409' &&
      forwardPage.pathname === '/investigations/INV-2026-0394' &&
      forwardPage.h1 === 'Investigation Detail' &&
      forwardPage.idChip === 'INV-2026-0394' &&
      restoredAgain.pathname === '/threat-intelligence' &&
      restoredAgain.panelVisible &&
      restoredAgain.panel?.advisoryId === 'ADV-2026-0409' &&
      tableIds(restoredAgain).join('|') === 'ADV-2026-0409',
    {
      beforeRelated: { search: beforeRelated.search, ids: tableIds(beforeRelated), panelId: beforeRelated.panel?.advisoryId },
      relatedPage,
      restoredFromDetail: { search: restoredFromDetail.search, searchValue: restoredFromDetail.searchField.value, category: restoredFromDetail.selects.find((s) => s.id === 'filter-category')?.value, ids: tableIds(restoredFromDetail), panelId: restoredFromDetail.panel?.advisoryId },
      forwardPage,
      restoredAgain: { search: restoredAgain.search, ids: tableIds(restoredAgain), panelId: restoredAgain.panel?.advisoryId },
    },
  );

  // Integration: Phase 08 detail "View Advisory" now leads to the real Threat Intelligence screen (not placeholder)
  await gotoPath('/investigations/INV-2026-0394');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#detail-body'))`)), 6000, 'detail 0394');
  await sleep(280);
  await clickSelector('#view-advisory-link');
  await waitPath('/threat-intelligence');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#intel-search') && document.querySelector('#intel-table-wrap tbody tr'))`)), 6000, 'threat intel via detail');
  await sleep(280);
  const viaDetail = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, rows: document.querySelectorAll('#intel-table-wrap tbody tr').length, bodyHasPlaceholder: document.body.innerText.includes('Shell placeholder') })`);
  // Existing Overview "Review Advisory" link also opens this screen
  await gotoPath('/overview');
  await waitFor(async () => Boolean(await evalValue(`document.querySelector('main h1')?.textContent.trim() === 'Overview'`)), 6000, 'overview');
  await sleep(280);
  await clickText('main a', 'Review Advisory', true);
  await waitPath('/threat-intelligence');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#intel-search') && document.querySelector('#intel-table-wrap tbody tr'))`)), 6000, 'threat intel via overview');
  await sleep(280);
  const viaOverview = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, rows: document.querySelectorAll('#intel-table-wrap tbody tr').length, title: document.title })`);
  record(
    'route integration: Phase 08 View Advisory link and Overview "Review Advisory" action both navigate to the real Threat Intelligence screen (8 rows, no placeholder text)',
    viaDetail.pathname === '/threat-intelligence' &&
      viaDetail.h1 === 'Threat Intelligence' &&
      viaDetail.rows === 8 &&
      !viaDetail.bodyHasPlaceholder &&
      viaOverview.pathname === '/threat-intelligence' &&
      viaOverview.h1 === 'Threat Intelligence' &&
      viaOverview.rows === 8 &&
      viaOverview.title === 'Threat Intelligence — ScamSaathi',
    { viaDetail, viaOverview },
  );

  // ============================================================
  // 7. HEADER ACTIONS + RUNTIME NETWORK/TOAST CHECKS
  // ============================================================
  await gotoIntel();
  await installNetworkSpy();
  await clickSelector('#refresh-intel-btn');
  await sleep(220);
  const refreshToasts = await toastMessages();
  await clickSelector('#export-intel-btn');
  await sleep(220);
  const exportToasts = await toastMessages();
  const headerSpy = await readNetworkSpy();
  record(
    'header actions: Refresh explains the catalog is a static synthetic snapshot (nothing refreshed); Export explains unavailability with no file/download/network call',
    refreshToasts.some((t) => t.includes('static synthetic snapshot, so nothing was refreshed')) &&
      exportToasts.some((t) => t.includes('export is unavailable, so no file was generated')) &&
      downloadEvents.length === 0 &&
      headerSpy.fetch === 0 &&
      headerSpy.xhr === 0 &&
      headerSpy.beacon === 0 &&
      headerSpy.resourceAfter === headerSpy.resourceBefore,
    { refreshToasts, exportToasts, headerSpy, downloadEvents },
  );

  // ============================================================
  // 8. RESPONSIVE AUDITS — TABLET 768×1024 & MOBILE 390×844
  // ============================================================
  await setViewport(768, 1024);
  await gotoIntel();
  const tabletAudit = await auditIntelViewport('tablet 768×1024', 768, 1024);
  const tLayout = tabletAudit.layout;
  record(
    'tablet 768×1024: 720px column; 2×2 stat grid; 3-column filter grid; desktop table hidden and all 8 advisory cards stacked in single column; sources rows wrap cleanly',
    tLayout.wrapper.width === 720 &&
      tLayout.overview.gridColumns === 2 &&
      tLayout.overview.cells.length === 4 &&
      tLayout.filters.selectColumns === 3 &&
      !tLayout.records.tableVisible &&
      tLayout.records.cardsVisible &&
      tLayout.records.cards.length === 8 &&
      tLayout.records.cards.every((c) => c.left >= tLayout.wrapper.left - 1 && c.right <= tLayout.wrapper.right + 1 && c.width === tLayout.wrapper.width) &&
      tLayout.records.cardIndicators.every((el) => el.scrollWidth <= el.clientWidth + 1) &&
      tLayout.sources.rows.every((r) => r.left >= tLayout.wrapper.left - 1 && r.right <= tLayout.wrapper.right + 1),
    {
      wrapper: tLayout.wrapper,
      overview: tLayout.overview,
      filters: tLayout.filters,
      records: tLayout.records,
      sources: tLayout.sources,
      controls: tLayout.controls.map((c) => ({ tag: c.tag, id: c.id, w: c.w, h: c.h })),
    },
  );
  await screenshot('intel-tablet-768.png', { full: true });
  await screenshot('intel-tablet-768-viewport.png', { full: false });

  await setViewport(390, 844);
  await gotoIntel();
  const mobileAudit = await auditIntelViewport('mobile 390×844', 390, 844);
  const mLayout = mobileAudit.layout;
  const smallTargets = mLayout.controls.filter((c) => c.h < 44 || c.w < 44);
  record(
    'mobile 390×844: 342px column; 2×2 stat grid; 2-column filter grid; all 8 advisories as stacked cards (no table); long indicators wrap inside cards; sources stack cleanly',
    mLayout.wrapper.width === 342 &&
      mLayout.overview.gridColumns === 2 &&
      mLayout.filters.selectColumns === 2 &&
      mLayout.filters.selectBoxes.every((s) => s && s.height >= 44) &&
      mLayout.filters.searchBox.height >= 44 &&
      !mLayout.records.tableVisible &&
      mLayout.records.cardsVisible &&
      mLayout.records.cards.length === 8 &&
      mLayout.records.cards.every((c) => c.left >= mLayout.wrapper.left - 1 && c.right <= mLayout.wrapper.right + 1) &&
      mLayout.records.cardIndicators.length === 8 &&
      mLayout.records.cardIndicators.every((el) => el.scrollWidth <= el.clientWidth + 1) &&
      mLayout.sources.rows.every((r) => r.left >= mLayout.wrapper.left - 1 && r.right <= mLayout.wrapper.right + 1),
    {
      wrapper: mLayout.wrapper,
      overview: mLayout.overview,
      filters: mLayout.filters,
      records: mLayout.records,
      sources: mLayout.sources,
      controls: mLayout.controls.map((c) => ({ tag: c.tag, id: c.id, label: c.label, w: c.w, h: c.h })),
    },
  );
  record(
    'mobile 390×844: every visible interactive control in the main column meets the 44×44px minimum touch target (breadcrumb, Refresh/Export, search, six filters, eight Inspect buttons)',
    mLayout.controls.length >= 18 &&
      smallTargets.length === 0 &&
      mLayout.controls.filter((c) => c.label.startsWith('Inspect advisory')).length === 8,
    { count: mLayout.controls.length, smallTargets, controls: mLayout.controls },
  );
  await screenshot('intel-mobile-390.png', { full: true });
  await screenshot('intel-mobile-390-viewport.png', { full: false });

  // Mobile: sorted cards via deep link
  await gotoIntel('?sort=id_asc');
  const mobileSorted = await evalValue(SNAPSHOT_INTEL);
  record(
    'mobile 390×844: sorting applies to the stacked card layout (deep link sort=id_asc orders the 8 cards 0340 → 0412)',
    mobileSorted.cardsVisible &&
      mobileSorted.cards.map((c) => c.id).join('|') === SORT_ASC_IDS.join('|') &&
      mobileSorted.rows.map((r) => r.id).join('|') === SORT_ASC_IDS.join('|'),
    { cards: mobileSorted.cards.map((c) => c.id) },
  );

  // Mobile: Inspect opens panel; panel layout, touch targets, focus, and screenshot
  await gotoIntel();
  await clickSelector('#intel-cards [data-inspect-id="ADV-2026-0409"]');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#advisory-detail-panel:not([hidden]) #detail-threat-name'))`)), 3000, 'mobile panel');
  await sleep(260);
  const mobilePanel = await evalValue(`(() => {
    const main = document.querySelector('main');
    const panel = document.querySelector('#advisory-detail-panel');
    const vw = innerWidth;
    const r = panel.getBoundingClientRect();
    const wrapper = main.firstElementChild.getBoundingClientRect();
    const metaGrid = panel.querySelector('.grid.grid-cols-2');
    const copyBtns = Array.from(panel.querySelectorAll('#detail-indicators-list button')).map((b) => { const x = b.getBoundingClientRect(); return { w: Math.round(x.width), h: Math.round(x.height) }; });
    const close = panel.querySelector('#close-detail-btn').getBoundingClientRect();
    const related = Array.from(panel.querySelectorAll('#detail-related-list a')).map((a) => { const x = a.getBoundingClientRect(); return { text: a.innerText.replace(/\\s+/g, ' ').trim(), w: Math.round(x.width), h: Math.round(x.height) }; });
    const controls = Array.from(main.querySelectorAll('button, a[href], input, select, textarea')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && x.height > 0 && !el.closest('[hidden]'); }).map((el) => { const x = el.getBoundingClientRect(); return { id: el.id || null, label: (el.getAttribute('aria-label') || el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 36), w: Math.round(x.width), h: Math.round(x.height) }; });
    const offenders = Array.from(main.querySelectorAll('*')).filter((el) => { const x = el.getBoundingClientRect(); return x.width > 0 && x.height > 0 && (x.right > vw + 0.5 || x.left < -0.5); }).length;
    return {
      panelVisible: !panel.hidden && r.width > 0,
      panelRect: { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) },
      insideWrapper: r.left >= wrapper.left - 1 && r.right <= wrapper.right + 1,
      scrollOk: panel.scrollWidth <= panel.clientWidth + 1,
      metaColumns: getComputedStyle(metaGrid).gridTemplateColumns.split(' ').filter(Boolean).length,
      copyBtns,
      close: { w: Math.round(close.width), h: Math.round(close.height) },
      related,
      focusId: document.activeElement?.id ?? null,
      headings: Array.from(panel.querySelectorAll('h2, h3')).map((h) => h.innerText.trim()),
      controls,
      smallTargets: controls.filter((c) => c.w < 44 || c.h < 44),
      offenders,
      docScrollWidth: document.documentElement.scrollWidth,
      vw,
      search: location.search,
    };
  })()`);
  await screenshotElement('#advisory-detail-panel', 'intel-advisory-panel-mobile.png');
  await screenshot('intel-mobile-390-panel.png', { full: true });
  record(
    'mobile 390×844 panel: fits the 342px column without overflow; metadata 2 columns; Close, indicator Copy buttons, and related investigation links meet 44×44px; heading focused; focus returns after Close',
    mobilePanel.panelVisible &&
      mobilePanel.insideWrapper &&
      mobilePanel.scrollOk &&
      mobilePanel.offenders === 0 &&
      mobilePanel.docScrollWidth <= 390 &&
      mobilePanel.metaColumns === 2 &&
      mobilePanel.close.w >= 44 &&
      mobilePanel.close.h >= 44 &&
      mobilePanel.copyBtns.length === 2 &&
      mobilePanel.copyBtns.every((b) => b.w >= 44 && b.h >= 44) &&
      mobilePanel.related.length === 2 &&
      mobilePanel.related.every((l) => l.w >= 44 && l.h >= 44) &&
      mobilePanel.smallTargets.length === 0 &&
      mobilePanel.focusId === 'detail-threat-name' &&
      mobilePanel.headings.includes('Observed Facts') &&
      mobilePanel.headings.includes('Analytical Observations (Synthetic)') &&
      mobilePanel.headings.includes('External Verified Intelligence') &&
      mobilePanel.headings.includes('Unverified Community Claims'),
    mobilePanel,
  );
  await clickSelector('#close-detail-btn');
  await sleep(260);
  const mobilePanelClosed = await evalValue(`({ hidden: document.querySelector('#advisory-detail-panel')?.hidden ?? null, focusAttr: document.activeElement?.getAttribute('data-inspect-id') ?? null, search: location.search })`);
  record(
    'mobile 390×844: closing the panel returns focus to the card Inspect trigger and clears advisory param',
    mobilePanelClosed.hidden === true &&
      mobilePanelClosed.focusAttr === 'ADV-2026-0409' &&
      !mobilePanelClosed.search.includes('advisory='),
    mobilePanelClosed,
  );

  // Mobile: empty state + clear filters touch targets
  await setInputValue('#intel-search', 'no-such-advisory-mobile');
  await sleep(240);
  const mobileEmpty = await evalValue(`(() => {
    const empty = document.querySelector('#intel-empty-state');
    const reset = document.querySelector('#empty-reset-btn');
    const clear = document.querySelector('#clear-filters-btn');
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
  await screenshot('intel-mobile-390-empty.png', { full: false });
  record(
    'mobile 390×844 empty state: Reset filters and Clear filters are visible, fit the viewport with no overflow, and meet 44×44px touch targets',
    mobileEmpty.emptyVisible &&
      mobileEmpty.offenders === 0 &&
      mobileEmpty.docScrollWidth <= 390 &&
      mobileEmpty.reset.w >= 44 &&
      mobileEmpty.reset.h >= 44 &&
      mobileEmpty.reset.text === 'Reset filters' &&
      mobileEmpty.clear &&
      mobileEmpty.clear.w >= 44 &&
      mobileEmpty.clear.h >= 44 &&
      mobileEmpty.clear.text === 'Clear filters',
    mobileEmpty,
  );
  await clickSelector('#empty-reset-btn');
  await sleep(220);

  // Mobile drawer navigation preserved; Back restores the screen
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
  await waitPath('/threat-intelligence', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#intel-search') && document.querySelector('#intel-table-wrap tbody tr'))`)), 6000, 'restored intel mobile');
  await sleep(300);
  const restoredMobile = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, rows: document.querySelectorAll('#intel-table-wrap tbody tr').length })`);
  record(
    'mobile 390×844: off-canvas navigation still opens from the top bar (Threat Intelligence active, 44px links, scroll lock), closes on navigate, and history Back restores the screen',
    mobileDrawer.open &&
      mobileDrawer.expanded === 'true' &&
      mobileDrawer.active === 'Threat Intelligence' &&
      mobileDrawer.links.length === 10 &&
      mobileDrawer.links.every((l) => l.visible && l.h >= 44 && l.left >= 0 && l.right <= 390) &&
      mobileDrawer.bodyOverflow === 'hidden' &&
      mobileNavAfter.pathname === '/overview' &&
      mobileNavAfter.h1 === 'Overview' &&
      mobileNavAfter.drawerClosed &&
      mobileNavAfter.bodyOverflow === '' &&
      restoredMobile.pathname === '/threat-intelligence' &&
      restoredMobile.h1 === 'Threat Intelligence' &&
      restoredMobile.rows === 8,
    { mobileDrawer, mobileNavAfter, restoredMobile },
  );

  await setViewport(1440, 900);
  await sleep(320);

  // ============================================================
  // 9. PRODUCTION BUILD CHECK (vite preview on :4173)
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
    await gotoPath('/threat-intelligence', PROD_URL);
    const prodGuard = await evalValue(`({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null, from: history.state?.usr?.from ?? null })`);
    record(
      'production build: unauthenticated /threat-intelligence redirects to /login remembering the path',
      prodGuard.pathname === '/login' &&
        prodGuard.h2 === 'Welcome back' &&
        prodGuard.from === '/threat-intelligence',
      prodGuard,
    );

    await setInputValue('#email', DEMO_EMAIL);
    await setInputValue('#password', DEMO_PASSWORD);
    await clickSelector('main button[type="submit"]');
    await waitPath('/threat-intelligence');
    await waitFor(
      async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('#intel-search') && document.querySelector('#intel-table-wrap tbody tr'))`)),
      6000,
      'prod intel page',
    );
    await sleep(360);
    const prodSnap = await evalValue(SNAPSHOT_INTEL);
    const prodRisk = await riskScan();
    const prodOverflow = await quickOverflowScan();
    const prodLayout = await evalValue(INTEL_LAYOUT_EXPR);
    record(
      'production build: demo login opens the built Threat Intelligence screen with 4 stats, 8 records, synthetic labels, honest Not Connected sources, clean trust scan, and no overflow',
      prodSnap.pathname === '/threat-intelligence' &&
        prodSnap.title === 'Threat Intelligence — ScamSaathi' &&
        prodSnap.h1s.length === 1 &&
        prodSnap.h1s[0] === 'Threat Intelligence' &&
        prodSnap.stats.map((s) => s.value).join('|') === '8|5|3|2' &&
        prodSnap.rows.length === 8 &&
        tableIds(prodSnap).join('|') === ALL_IDS.join('|') &&
        prodSnap.tableVisible &&
        prodSnap.sourceRows.length === 4 &&
        prodSnap.sourceRows.map((s) => s.status).join('|') === 'Demo Snapshot|Demo Snapshot|Not Connected|Not Connected' &&
        prodSnap.demoChip === 'Demonstration Data' &&
        prodSnap.demoNotice.role === 'note' &&
        prodRisk.forbiddenHits.length === 0 &&
        prodRisk.badHits.length === 0 &&
        prodRisk.aiHits.length === 0 &&
        !prodRisk.fullPhoneLeak &&
        !prodRisk.devSwitcher &&
        prodRisk.hasMaskedPhone &&
        prodRisk.hasNotConnected &&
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
        sources: prodSnap.sourceRows.map((s) => `${s.title}:${s.status}`),
        riskScan: prodRisk,
        overflow: prodOverflow,
        wrapper: prodLayout.wrapper,
      },
    );
    await screenshot('intel-production-preview.png', { full: true });

    // Built-app interaction smoke test: search → inspect → close → export toast; zero network/downloads
    await installNetworkSpy();
    await setInputValue('#intel-search', 'kyc');
    await sleep(240);
    const prodFiltered = await evalValue(SNAPSHOT_INTEL);
    await clickSelector('#intel-table-wrap [data-inspect-id="ADV-2026-0372"]');
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#advisory-detail-panel:not([hidden]) #detail-threat-name'))`)), 3000, 'prod panel');
    await sleep(220);
    const prodPanel = await evalValue(`({ id: document.querySelector('#detail-advisory-id')?.textContent.trim() ?? null, name: document.querySelector('#detail-threat-name')?.textContent.trim() ?? null, community: document.querySelector('#detail-community-claims')?.textContent.trim() ?? null })`);
    await clickSelector('#close-detail-btn');
    await sleep(240);
    await clickSelector('#export-intel-btn');
    await sleep(220);
    const prodAfter = await evalValue(`({ panelHidden: document.querySelector('#advisory-detail-panel')?.hidden ?? null, toasts: Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()), search: location.search })`);
    const prodSpy = await readNetworkSpy();
    record(
      'production build: search + Inspect + Close + Export work in the built bundle (honest export toast), with zero network requests and no downloads',
      tableIds(prodFiltered).join('|') === 'ADV-2026-0372' &&
        prodPanel.id === 'ADV-2026-0372' &&
        prodPanel.name === 'KYC Expiry Bank Account Suspension SMS' &&
        prodPanel.community?.startsWith('Seeded from an unverified synthetic community-style claim.') &&
        prodAfter.panelHidden === true &&
        !prodAfter.search.includes('advisory=') &&
        prodAfter.toasts.some((t) => t.includes('export is unavailable, so no file was generated')) &&
        downloadEvents.length === 0 &&
        prodSpy.fetch === 0 &&
        prodSpy.xhr === 0 &&
        prodSpy.beacon === 0 &&
        prodSpy.resourceAfter === prodSpy.resourceBefore,
      { ids: tableIds(prodFiltered), prodPanel, prodAfter, prodSpy, downloadEvents },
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
