import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE05_PROD_URL ?? 'http://localhost:4173';
const PORT = 9345;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase05');
const outDir = path.resolve('docs/verification/phase-05');

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

const RISK_CLASSIFICATIONS = ['High Risk', 'Suspicious', 'Inconclusive', 'Low Evidence of Risk'];
const FORBIDDEN_RISK = [/\bSafe\b/i, /\bNo Risk\b/i, /\bVerified Safe\b/i, /\bLow Risk\b/i];

const EXPECTED_ROWS = [
  {
    id: 'INV-2026-0418',
    artifact: 'pay-verify-billing[.]net',
    meta: '12m ago · Utility portal',
    source: 'Verified Intel',
    risk: 'High Risk',
    modalClassification: 'Verified Intel (Demo)',
    reviewNote: 'Corroborated (Demo)',
  },
  {
    id: 'INV-2026-0417',
    artifact: '+1-800-555-0194',
    meta: '1h ago · Courier callback',
    source: 'Community Report',
    risk: 'Suspicious',
    modalClassification: 'Community Report (Demo)',
    reviewNote: 'Unverified — awaiting analyst review',
  },
  {
    id: 'INV-2026-0415',
    artifact: 'support@parcel-fee-track[.]com',
    meta: '3h ago · Spoofed email',
    source: 'Verified Intel',
    risk: 'High Risk',
    modalClassification: 'Verified Intel (Demo)',
    reviewNote: 'Corroborated (Demo)',
  },
  {
    id: 'INV-2026-0412',
    artifact: 'accounts.legit-bank[.]in',
    meta: 'Yesterday · Domain check',
    source: 'Verified Intel',
    risk: 'Low Evidence of Risk',
    modalClassification: 'Verified Intel (Demo)',
    reviewNote: 'reviewed — limited indicators (Demo)'.replace('reviewed', 'Reviewed'),
  },
];

const EXPECTED_ACTIVITY = [
  {
    title: 'Investigation update',
    reference: 'INV-2026-0418',
    description: 'Sandbox check completed for lookalike utility domain.',
    time: '12m ago',
    unread: true,
  },
  {
    title: 'Security update',
    reference: 'PAT-8821',
    description: 'Advisory added to demonstration watchlist.',
    time: '25m ago',
    unread: true,
  },
  {
    title: 'Community report update',
    reference: 'SIG-3104',
    description: 'Anonymized cluster queued for analyst review.',
    time: '1h ago',
    unread: true,
  },
  {
    title: 'Account activity',
    reference: null,
    description: 'Personal Workspace session verified on desktop.',
    time: 'Yesterday',
    unread: false,
  },
];

const EXPECTED_THREATS = [
  {
    source: 'Verified Intel',
    id: 'PAT-8821',
    time: '25m ago',
    title: 'Utility Disconnection SMS Pattern',
    status: 'Corroborated (Demo)',
    action: 'Review Advisory',
    href: '/threat-intelligence',
  },
  {
    source: 'Community Report',
    id: 'SIG-3104',
    time: 'Demo cluster',
    title: 'Marketplace QR Refund Requests',
    status: 'Unverified · Awaiting review',
    action: 'View Cluster',
    href: '/community-reports',
  },
];

const SECTIONS = [
  ['quick-investigate-heading', 'Investigate an Artifact'],
  ['recent-investigations-heading', 'Recent Investigations'],
  ['recent-notifications-heading', 'Recent Notifications'],
  ['intelligence-feed-heading', 'Threat Intelligence'],
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const norm = (value) => (value ?? '').replace(/\s+/g, ' ').trim();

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
  await sleep(180);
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
  await sleep(260);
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
  if (!pos) throw new Error(`Element not clickable: ${selector}`);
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

async function setInputValue(selector, value) {
  const ok = await evalValue(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  if (!ok) throw new Error(`Input not found: ${selector}`);
  await sleep(180);
}

async function setViewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(320);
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

async function readSession() {
  return evalValue(`localStorage.getItem(${JSON.stringify(SESSION_KEY)})`);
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
  const file = path.join(outDir, name);
  await writeFile(file, Buffer.from(shot.data, 'base64'));
  results.screenshots.push({ file, name, width, height });
}

function record(name, pass, detail) {
  results.checks[name] = { pass: Boolean(pass), detail };
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`,
  );
}

const results = {
  phase: '05',
  startedAt: new Date().toISOString(),
  checks: {},
  screenshots: [],
  consoleErrors,
};

// ------------------------------------------------------------
// Snapshot expressions
// ------------------------------------------------------------

const SNAPSHOT_OVERVIEW = `(() => {
  const main = document.querySelector('main');
  const header = main.querySelector(':scope > header');
  const h1s = Array.from(main.querySelectorAll('h1')).map((h) => h.textContent.trim());
  const sectionEls = Array.from(main.querySelectorAll(':scope > section, :scope > div > section'));
  const chipEls = header ? Array.from(header.querySelectorAll('span.whitespace-nowrap')) : [];
  const chips = chipEls.map((s) => {
    const c = s.cloneNode(true);
    c.querySelectorAll('.sr-only').forEach((n) => n.remove());
    return { tag: s.tagName, text: c.textContent.replace(/\\s+/g, ' ').trim() };
  });
  return {
    pathname: location.pathname,
    documentTitle: document.title,
    lang: document.documentElement.lang,
    h1s,
    h1Count: main.querySelectorAll('h1').length,
    headerText: header ? header.innerText.replace(/\\s+/g, ' ').trim() : null,
    description: header?.querySelector('p')?.textContent.trim() ?? null,
    chips,
    breadcrumbs: main.querySelectorAll('nav[aria-label*="readcrumb" i], ol').length,
    topLevel: Array.from(main.children).map((el) => ({ tag: el.tagName, cls: el.className, heading: el.querySelector(':scope > h2, :scope > div > h2')?.textContent.trim() ?? null })),
    sections: sectionEls.map((s) => ({
      labelledby: s.getAttribute('aria-labelledby'),
      heading: s.querySelector('h2')?.textContent.trim() ?? null,
      headingId: s.querySelector('h2')?.id ?? null,
      top: Math.round(s.getBoundingClientRect().top + window.scrollY),
      left: Math.round(s.getBoundingClientRect().left),
      right: Math.round(s.getBoundingClientRect().right),
      width: Math.round(s.getBoundingClientRect().width),
    })),
    subHeadings: Array.from(main.querySelectorAll('h2, h3')).map((h) => ({ level: h.tagName, text: h.textContent.replace(/\\s+/g, ' ').trim() })),
    bodyText: document.body.innerText,
  };
})()`;

const SNAPSHOT_TABLE = `(() => {
  const inv = document.querySelector('main section[aria-labelledby="recent-investigations-heading"]');
  const table = inv.querySelector('table');
  const wrapper = table.parentElement;
  const mobileWrap = inv.querySelector('.sm\\\\:hidden');
  const tableBox = wrapper.getBoundingClientRect();
  return {
    headers: Array.from(table.querySelectorAll('thead th')).map((th) => th.innerText.trim()),
    headerScopes: Array.from(table.querySelectorAll('thead th')).map((th) => th.getAttribute('scope')),
    rows: Array.from(table.querySelectorAll('tbody tr')).map((tr) => {
      const cells = Array.from(tr.querySelectorAll('td'));
      return {
        cells: cells.map((td) => td.innerText.replace(/\\s+/g, ' ').trim()),
        source: cells[2]?.querySelector('span.inline-flex')?.textContent.trim() ?? null,
        risk: cells[3]?.querySelector('span.inline-flex')?.textContent.trim() ?? null,
        actionLabel: cells[4]?.querySelector('button')?.getAttribute('aria-label') ?? null,
        actionText: cells[4]?.querySelector('button')?.innerText.trim() ?? null,
        haspopup: cells[4]?.querySelector('button')?.getAttribute('aria-haspopup') ?? null,
      };
    }),
    ariaLabel: table.getAttribute('aria-label'),
    caption: table.querySelector('caption')?.textContent.trim() ?? null,
    wrapper: { display: getComputedStyle(wrapper).display, scrollWidth: wrapper.scrollWidth, clientWidth: wrapper.clientWidth, overflowX: getComputedStyle(wrapper).overflowX },
    tableRect: { left: Math.round(tableBox.left), right: Math.round(tableBox.right), width: Math.round(tableBox.width) },
    mobileWrap: mobileWrap ? { display: getComputedStyle(mobileWrap).display } : null,
    viewAll: (() => {
      const link = Array.from(inv.querySelectorAll('a')).find((a) => a.innerText.trim() === 'View all');
      return link ? { href: link.getAttribute('href'), h: Math.round(link.getBoundingClientRect().height), w: Math.round(link.getBoundingClientRect().width) } : null;
    })(),
  };
})()`;

const SNAPSHOT_CARDS = `(() => {
  const inv = document.querySelector('main section[aria-labelledby="recent-investigations-heading"]');
  const articles = Array.from(inv.querySelectorAll('article'));
  return articles.map((a) => {
    const r = a.getBoundingClientRect();
    const btn = a.querySelector('button');
    const badges = Array.from(a.querySelectorAll('span.inline-flex')).map((s) => s.textContent.trim());
    const br = btn ? btn.getBoundingClientRect() : null;
    return {
      identifier: a.querySelector('.font-mono')?.textContent.trim() ?? null,
      text: a.innerText.replace(/\\s+/g, ' ').trim(),
      badges,
      inspect: btn ? { label: btn.getAttribute('aria-label'), text: btn.innerText.trim(), w: Math.round(br.width), h: Math.round(br.height) } : null,
      rect: { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), height: Math.round(r.height) },
      visible: r.width > 0 && r.height > 0,
    };
  });
})()`;

const SNAPSHOT_ACTIVITY = `(() => {
  const sec = document.querySelector('main section[aria-labelledby="recent-notifications-heading"]');
  const items = Array.from(sec.querySelectorAll('li')).map((li) => {
    const dot = li.querySelector('span[aria-hidden="true"]');
    const sr = li.querySelector('.sr-only')?.textContent.trim() ?? null;
    const spans = Array.from(li.querySelectorAll('span'));
    return {
      text: li.innerText.replace(/\\s+/g, ' ').trim(),
      sr,
      dotFilled: dot ? getComputedStyle(dot).backgroundColor : null,
      dotBorder: dot ? getComputedStyle(dot).borderTopWidth : null,
      firstLabel: spans[1]?.textContent.trim() ?? null,
    };
  });
  const link = Array.from(sec.querySelectorAll('a')).find((a) => a.innerText.trim() === 'View all');
  const ul = sec.querySelector('ul');
  return {
    heading: sec.querySelector('h2')?.textContent.trim(),
    sub: sec.querySelector('p')?.textContent.trim(),
    items,
    viewAll: link ? { href: link.getAttribute('href') } : null,
    unreadCount: Array.from(sec.querySelectorAll('.sr-only')).filter((s) => s.textContent.includes('Unread:')).length,
    readCount: Array.from(sec.querySelectorAll('.sr-only')).filter((s) => s.textContent.includes('Read:')).length,
    borders: ul ? { top: getComputedStyle(ul).borderTopWidth, bottom: getComputedStyle(ul).borderBottomWidth } : null,
  };
})()`;

const SNAPSHOT_THREATS = `(() => {
  const sec = document.querySelector('main section[aria-labelledby="intelligence-feed-heading"]');
  const cards = Array.from(sec.querySelectorAll('article')).map((a) => {
    const r = a.getBoundingClientRect();
    const link = a.querySelector('a');
    return {
      badges: Array.from(a.querySelectorAll('span.inline-flex')).map((s) => s.textContent.trim()),
      headerMono: a.querySelector('header .font-mono')?.textContent.trim() ?? null,
      time: a.querySelector('header > span:last-child')?.textContent.trim() ?? null,
      title: a.querySelector('h3')?.textContent.trim() ?? null,
      description: a.querySelector('p')?.textContent.trim() ?? null,
      status: a.querySelector('div:last-child > span')?.textContent.trim() ?? null,
      action: link ? { text: link.innerText.trim(), href: link.getAttribute('href'), tag: link.tagName } : null,
      rect: { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top + window.scrollY), width: Math.round(r.width) },
    };
  });
  const secRect = sec.getBoundingClientRect();
  return {
    heading: sec.querySelector('h2')?.textContent.trim(),
    sub: sec.querySelector('p')?.textContent.trim(),
    eyebrow: Array.from(sec.querySelectorAll('span')).find((s) => s.textContent.trim() === 'Demonstration entries')?.textContent.trim() ?? null,
    cards,
    secRect: { left: Math.round(secRect.left), right: Math.round(secRect.right), width: Math.round(secRect.width) },
  };
})()`;

const SNAPSHOT_QUICK = `(() => {
  const sec = document.querySelector('main section[aria-labelledby="quick-investigate-heading"]');
  const input = sec.querySelector('input');
  const tablist = sec.querySelector('[role="tablist"]');
  const tabs = tablist ? Array.from(tablist.querySelectorAll('[role="tab"]')) : [];
  const errorEl = sec.querySelector('[id$="-error"]');
  const trigger = document.querySelector('main table tbody tr button');
  return {
    heading: sec.querySelector('h2')?.textContent.trim(),
    sub: sec.querySelector('p')?.textContent.trim(),
    tablistLabel: tablist?.getAttribute('aria-label') ?? null,
    tabs: tabs.map((t) => ({ text: t.innerText.trim(), selected: t.getAttribute('aria-selected'), tabIndex: t.tabIndex })),
    input: {
      placeholder: input?.getAttribute('placeholder') ?? null,
      value: input?.value ?? null,
      ariaLabel: input?.getAttribute('aria-label') ?? null,
      ariaInvalid: input?.getAttribute('aria-invalid') ?? null,
      ariaDescribedby: input?.getAttribute('aria-describedby') ?? null,
      focused: document.activeElement === input,
      height: input ? Math.round(input.getBoundingClientRect().height) : null,
      fontSize: input ? getComputedStyle(input).fontSize : null,
      bg: input ? getComputedStyle(input).backgroundColor : null,
    },
    error: errorEl ? errorEl.textContent.trim() : null,
    errorVisible: errorEl ? errorEl.getBoundingClientRect().height > 0 : false,
    sampleIntro: Array.from(sec.querySelectorAll('span')).find((s) => s.textContent.trim() === 'Try demonstration input:')?.textContent.trim() ?? null,
    chips: Array.from(sec.querySelectorAll('form button[type="button"]')).map((b) => b.innerText.trim()),
    buttons: Array.from(sec.querySelectorAll('form button[type="submit"], form button[type="button"]')).map((b) => ({ text: b.innerText.trim(), type: b.getAttribute('type'), h: Math.round(b.getBoundingClientRect().height) })),
    rect: (() => { const r = sec.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), top: Math.round(r.top + window.scrollY) }; })(),
  };
})()`;

const SNAPSHOT_MODAL = `(() => {
  const d = document.querySelector('[role="dialog"]');
  if (!d) return null;
  const r = d.getBoundingClientRect();
  const titleId = d.getAttribute('aria-labelledby');
  const labels = Array.from(d.querySelectorAll('span')).filter((s) => ['Submitted Artifact', 'Classification', 'Risk Status'].includes(s.textContent.trim())).map((s) => s.textContent.trim());
  const footerButtons = Array.from(d.querySelectorAll('button')).map((b) => ({ text: b.innerText.trim(), label: b.getAttribute('aria-label') }));
  return {
    modal: d.getAttribute('aria-modal'),
    labelledby: titleId,
    titleText: titleId ? document.getElementById(titleId)?.innerText.replace(/\\s+/g, ' ').trim() : null,
    text: d.innerText.replace(/\\s+/g, ' ').trim(),
    labels,
    footerButtons,
    focusInside: d.contains(document.activeElement),
    activeLabel: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.innerText?.trim() ?? null,
    rect: { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) },
    bodyOverflow: document.body.style.overflow,
  };
})()`;

const LAYOUT_EXPR = `(() => {
  const main = document.querySelector('main');
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const doc = document.documentElement;
  const sec = (id) => document.querySelector('main section[aria-labelledby="' + id + '"]');
  const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top + window.scrollY), bottom: Math.round(r.bottom + window.scrollY), width: Math.round(r.width), height: Math.round(r.height) }; };
  const inv = sec('recent-investigations-heading');
  const act = sec('recent-notifications-heading');
  const qi = sec('quick-investigate-heading');
  const ti = sec('intelligence-feed-heading');
  const grid = inv.parentElement;
  const offenders = [];
  main.querySelectorAll('*').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    if (r.right > vw + 0.5 || r.left < -0.5) {
      offenders.push({ tag: el.tagName.toLowerCase(), text: (el.innerText || '').trim().slice(0, 28), left: Math.round(r.left), right: Math.round(r.right) });
    }
  });
  const clippedSections = [qi, inv, act, ti].filter(Boolean).map((s) => {
    const r = s.getBoundingClientRect();
    return { id: s.getAttribute('aria-labelledby'), left: Math.round(r.left), right: Math.round(r.right), clipped: r.left < -0.5 || r.right > vw + 0.5, scrollOverflow: s.scrollWidth > s.clientWidth + 1 };
  });
  const articles = Array.from(document.querySelectorAll('main article')).map((a) => {
    const r = a.getBoundingClientRect();
    return r.width > 0 ? { left: Math.round(r.left), right: Math.round(r.right) } : null;
  }).filter(Boolean);
  const tableWrap = main.querySelector('section[aria-labelledby="recent-investigations-heading"] table')?.parentElement;
  const table = main.querySelector('table');
  const tableR = table ? table.getBoundingClientRect() : null;
  const mobileWrap = inv.querySelector('.sm\\\\:hidden');
  return {
    vw, vh,
    docScrollWidth: doc.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    mainScrollWidth: main.scrollWidth,
    mainClientWidth: main.clientWidth,
    main: box(main),
    grid: { ...box(grid), display: getComputedStyle(grid).display, columns: getComputedStyle(grid).gridTemplateColumns },
    investigations: box(inv),
    activity: box(act),
    quick: box(qi),
    threats: box(ti),
    threatCards: Array.from(ti.querySelectorAll('article')).map(box),
    quickButtons: Array.from(qi.querySelectorAll('form button')).map((b) => ({ text: b.innerText.trim(), ...box(b), display: getComputedStyle(b).display })),
    quickForm: box(qi.querySelector('form')),
    quickInput: box(qi.querySelector('input')),
    offenders: offenders.slice(0, 8),
    offenderCount: offenders.length,
    clippedSections,
    articles,
    tableWrap: tableWrap ? { display: getComputedStyle(tableWrap).display, scrollWidth: tableWrap.scrollWidth, clientWidth: tableWrap.clientWidth } : null,
    table: tableR ? { left: Math.round(tableR.left), right: Math.round(tableR.right), width: Math.round(tableR.width) } : null,
    mobileWrap: mobileWrap ? { display: getComputedStyle(mobileWrap).display } : null,
    topbar: box(document.querySelector('header.sticky, body > div header, #root > div > div > header')),
    aside: box(document.querySelector('aside')),
    menuButton: (() => { const b = document.querySelector('button[aria-label="Open navigation"]'); return b ? { ...box(b), display: getComputedStyle(b).display } : null; })(),
  };
})()`;

const TOUCH_EXPR = `(() => {
  const els = Array.from(document.querySelectorAll('main button, main a[href], main input, main [role="tab"]'));
  const seen = new Set();
  const out = [];
  for (const el of els) {
    if (seen.has(el)) continue;
    seen.add(el);
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (el.disabled) continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    out.push({
      tag: el.tagName.toLowerCase(),
      label: (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || '').trim().slice(0, 32),
      w: Math.round(r.width),
      h: Math.round(r.height),
    });
  }
  return out;
})()`;

const A11Y_EXPR = `(() => {
  const main = document.querySelector('main');
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
  const dupIds = ids.filter((id, i) => ids.indexOf(id) !== i);
  const labelled = Array.from(main.querySelectorAll('section[aria-labelledby]')).map((s) => {
    const id = s.getAttribute('aria-labelledby');
    const target = document.getElementById(id);
    return { id, exists: Boolean(target), isHeading: target ? ['H2', 'H3'].includes(target.tagName) : false };
  });
  const controls = Array.from(document.querySelectorAll('button, a[href], input, select, textarea')).filter(visible);
  const unnamed = controls.filter((el) => {
    const name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.labels?.[0]?.textContent || el.getAttribute('placeholder') || '').trim();
    return name.length === 0;
  }).map((el) => el.tagName.toLowerCase() + '.' + el.className.slice(0, 30));
  const inputNames = Array.from(main.querySelectorAll('input')).filter(visible).map((el) => ({ id: el.id, ariaLabel: el.getAttribute('aria-label'), labels: el.labels ? Array.from(el.labels).map((l) => l.textContent.trim()) : [] }));
  const table = main.querySelector('table');
  const tablist = main.querySelector('[role="tablist"]');
  const tabs = tablist ? Array.from(tablist.querySelectorAll('[role="tab"]')) : [];
  return {
    lang: document.documentElement.lang,
    h1Count: main.querySelectorAll('h1').length,
    h1: main.querySelector('h1')?.textContent.trim() ?? null,
    h2s: Array.from(main.querySelectorAll('h2')).map((h) => h.textContent.trim()),
    labelled,
    unnamed,
    inputNames,
    dupIds,
    table: table ? { ariaLabel: table.getAttribute('aria-label'), caption: table.querySelector('caption')?.textContent.trim() ?? null, thScopes: Array.from(table.querySelectorAll('thead th')).map((th) => th.getAttribute('scope')) } : null,
    tablist: tablist ? { label: tablist.getAttribute('aria-label'), count: tabs.length, selected: tabs.filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.innerText.trim()), tabbable: tabs.filter((t) => t.tabIndex === 0).length, arrowSelectable: true } : null,
    landmarks: { main: main.querySelectorAll(':scope').length, header: document.querySelectorAll('header').length, nav: document.querySelectorAll('nav').length },
    imagesWithoutAlt: Array.from(document.querySelectorAll('img')).filter((img) => !img.hasAttribute('alt')).length,
    skipLink: Boolean(document.querySelector('a[href="#main"], a.skip-link')),
    mainId: main.id || null,
  };
})()`;

// ------------------------------------------------------------
// Verification helpers
// ------------------------------------------------------------

async function riskScan() {
  const text = await evalValue('document.body.innerText');
  const hits = [];
  for (const pattern of FORBIDDEN_RISK) {
    const match = text.match(pattern);
    if (match) hits.push(match[0]);
  }
  return { forbiddenHits: hits, hasApprovedTerms: ['High Risk', 'Suspicious', 'Low Evidence of Risk'].filter((term) => text.includes(term)) };
}

function tableMatches(snapshot) {
  if (!snapshot || snapshot.rows.length !== EXPECTED_ROWS.length) return { ok: false, reason: 'row count', rows: snapshot?.rows?.length };
  const mismatches = [];
  EXPECTED_ROWS.forEach((expected, index) => {
    const row = snapshot.rows[index];
    const joined = row.cells.join(' | ');
    if (!row.cells[0].includes(expected.id)) mismatches.push(`${expected.id}: id (${joined})`);
    if (!row.cells[1].includes(expected.artifact)) mismatches.push(`${expected.id}: artifact (${joined})`);
    if (!row.cells[1].includes(expected.meta)) mismatches.push(`${expected.id}: meta (${joined})`);
    if (row.source !== expected.source) mismatches.push(`${expected.id}: source ${row.source}`);
    if (row.risk !== expected.risk) mismatches.push(`${expected.id}: risk ${row.risk}`);
    if (row.actionText !== 'Inspect') mismatches.push(`${expected.id}: action ${row.actionText}`);
    if (row.actionLabel !== `Inspect case ${expected.id}`) mismatches.push(`${expected.id}: aria-label ${row.actionLabel}`);
  });
  return { ok: mismatches.length === 0, mismatches, sources: snapshot.rows.map((r) => r.source), risks: snapshot.rows.map((r) => r.risk) };
}

function activityMatches(snapshot) {
  const mismatches = [];
  if (snapshot.items.length !== EXPECTED_ACTIVITY.length) mismatches.push(`count ${snapshot.items.length}`);
  EXPECTED_ACTIVITY.forEach((expected, index) => {
    const item = snapshot.items[index];
    if (!item) {
      mismatches.push(`missing item ${index}`);
      return;
    }
    if (!item.text.includes(expected.title)) mismatches.push(`item ${index} title`);
    if (expected.reference && !item.text.includes(expected.reference)) mismatches.push(`item ${index} reference`);
    if (!item.text.includes(expected.description)) mismatches.push(`item ${index} description`);
    if (!item.text.includes(expected.time)) mismatches.push(`item ${index} time`);
    const expectedPrefix = expected.unread ? 'Unread:' : 'Read:';
    if (item.sr !== expectedPrefix) mismatches.push(`item ${index} sr=${JSON.stringify(item.sr)}`);
  });
  return { ok: mismatches.length === 0 && snapshot.unreadCount === 3 && snapshot.readCount === 1, mismatches, unreadCount: snapshot.unreadCount, readCount: snapshot.readCount };
}

function threatsMatch(snapshot) {
  const mismatches = [];
  if (snapshot.cards.length !== EXPECTED_THREATS.length) mismatches.push(`card count ${snapshot.cards.length}`);
  EXPECTED_THREATS.forEach((expected, index) => {
    const card = snapshot.cards[index];
    if (!card) {
      mismatches.push(`missing card ${index}`);
      return;
    }
    if (!card.badges.includes(expected.source)) mismatches.push(`card ${index} badge ${JSON.stringify(card.badges)}`);
    if (card.headerMono !== expected.id) mismatches.push(`card ${index} id ${card.headerMono}`);
    if (card.time !== expected.time) mismatches.push(`card ${index} time ${card.time}`);
    if (card.title !== expected.title) mismatches.push(`card ${index} title ${card.title}`);
    if (card.status !== expected.status) mismatches.push(`card ${index} status ${card.status}`);
    if (!card.action || card.action.text !== expected.action || card.action.href !== expected.href || card.action.tag !== 'A') {
      mismatches.push(`card ${index} action ${JSON.stringify(card.action)}`);
    }
  });
  return { ok: mismatches.length === 0, mismatches };
}

function modalMatches(snapshot, expected) {
  if (!snapshot) return { ok: false, reason: 'no dialog' };
  const text = snapshot.text;
  const checks = {
    hasId: text.includes(expected.id),
    hasArtifact: text.includes(expected.artifact),
    hasClassification: text.includes(expected.modalClassification),
    hasRisk: text.includes(expected.risk),
    hasReviewNote: text.includes(expected.reviewNote),
    hasSyntheticNote: text.includes('Demonstration record — synthetic example, not a live finding.'),
    hasAllLabels: ['Submitted Artifact', 'Classification', 'Risk Status'].every((label) => snapshot.labels.includes(label)),
    ariaModal: snapshot.modal === 'true' && Boolean(snapshot.labelledby),
    focusInside: snapshot.focusInside,
  };
  const failed = Object.entries(checks).filter(([, value]) => !value).map(([key]) => key);
  return { ok: failed.length === 0, failed, checks, text: text.slice(0, 260), activeLabel: snapshot.activeLabel };
}

function modalFit(snapshot, vw, vh) {
  return snapshot.rect.left >= 0 && snapshot.rect.right <= vw + 0.5 && snapshot.rect.top >= 0 && snapshot.rect.bottom <= vh + 0.5;
}

async function openInspect(index) {
  await clickSelector(`main table tbody tr:nth-child(${index + 1}) button`);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 2500, `dialog for row ${index}`);
  await sleep(220);
}

async function closeDialogBy(method) {
  if (method === 'footer') {
    await clickText('[role="dialog"] button', 'Close', true);
  } else if (method === 'header') {
    await clickSelector('[role="dialog"] button[aria-label="Close dialog"]');
  } else if (method === 'escape') {
    await pressKey('Escape', 'Escape', 27);
  } else if (method === 'backdrop') {
    await clickAt(4, 4);
  }
  await waitFor(async () => !(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 2500, `dialog closed via ${method}`);
  await sleep(180);
}

async function auditViewport(label, width, height) {
  const layout = await evalValue(LAYOUT_EXPR);
  const a11y = await evalValue(A11Y_EXPR);
  const risk = await riskScan();
  const base = {
    vw: layout.vw,
    vh: layout.vh,
    docScrollWidth: layout.docScrollWidth,
    mainScrollWidth: layout.mainScrollWidth,
    mainClientWidth: layout.mainClientWidth,
    offenderCount: layout.offenderCount,
    offenders: layout.offenders,
    clippedSections: layout.clippedSections,
    articlesClipped: layout.articles.filter((a) => a.left < -0.5 || a.right > layout.vw + 0.5).length,
  };
  record(
    `${label}: no page horizontal overflow and no element extends past the viewport`,
    layout.docScrollWidth <= layout.vw &&
      layout.bodyScrollWidth <= layout.vw &&
      layout.mainScrollWidth <= layout.mainClientWidth + 1 &&
      layout.offenderCount === 0 &&
      layout.clippedSections.every((s) => !s.clipped && !s.scrollOverflow) &&
      layout.articles.every((a) => a.left >= -0.5 && a.right <= layout.vw + 0.5),
    base,
  );
  record(
    `${label}: risk terminology uses only approved classifications and never implies safety`,
    risk.forbiddenHits.length === 0 && risk.hasApprovedTerms.length >= 2,
    risk,
  );
  record(
    `${label}: accessibility structure (single h1, labelled sections, named controls, unique ids)`,
    a11y.lang === 'en' &&
      a11y.h1Count === 1 &&
      a11y.h1 === 'Overview' &&
      a11y.labelled.length === 4 &&
      a11y.labelled.every((l) => l.exists && l.isHeading) &&
      a11y.unnamed.length === 0 &&
      a11y.inputNames.length === 1 &&
      a11y.inputNames.every((i) => i.ariaLabel === 'Suspicious artifact' || i.labels.length > 0) &&
      a11y.dupIds.length === 0 &&
      a11y.table &&
      Boolean(a11y.table.ariaLabel) &&
      Boolean(a11y.table.caption) &&
      a11y.table.thScopes.every((s) => s === 'col') &&
      a11y.tablist &&
      a11y.tablist.label === 'Input mode' &&
      a11y.tablist.count === 3 &&
      a11y.tablist.tabbable === 1 &&
      a11y.imagesWithoutAlt === 0,
    {
      h1: a11y.h1,
      h1Count: a11y.h1Count,
      h2s: a11y.h2s,
      labelled: a11y.labelled,
      unnamed: a11y.unnamed,
      inputNames: a11y.inputNames,
      dupIds: a11y.dupIds,
      table: a11y.table,
      tablist: a11y.tablist,
    },
  );
  return { layout, a11y, risk };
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
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });

  await setViewport(1440, 900);
  await gotoPath('/login');
  await clearStorage();

  // ============================================================
  // 1. ROUTE PROTECTION & DEMO SESSION
  // ============================================================
  await gotoPath('/overview');
  const unauth = await evalValue(
    `({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim(), hasSession: Boolean(localStorage.getItem(${JSON.stringify(SESSION_KEY)})) })`,
  );
  record(
    'unauthenticated /overview redirects to /login and does not mount the dashboard',
    unauth.pathname === '/login' && unauth.h2 === 'Welcome back' && !unauth.hasSession,
    unauth,
  );

  await seedSession();
  await gotoPath('/overview');
  const rendered = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, hasSidebar: Boolean(document.getElementById('app-sidebar')), title: document.title })`);
  record(
    'seeded demo session renders /overview inside the application shell',
    rendered.pathname === '/overview' &&
      rendered.h1 === 'Overview' &&
      rendered.hasSidebar &&
      rendered.title === 'Overview — ScamSaathi',
    rendered,
  );

  // ============================================================
  // 2. HEADER, SECTIONS, SYNTHETIC LABELS (desktop 1440x900)
  // ============================================================
  const overview = await evalValue(SNAPSHOT_OVERVIEW);
  record(
    'header: approved title, description, workspace + Demonstration Data chips, no breadcrumbs',
    overview.h1s.length === 1 &&
      overview.h1s[0] === 'Overview' &&
      overview.description ===
        'Investigate suspicious messages, review verified advisories, and inspect community-reported patterns.' &&
      overview.chips.length === 2 &&
      overview.chips[0].text === 'Personal Workspace' &&
      overview.chips[0].tag === 'SPAN' &&
      overview.chips[1].text === 'Demonstration Data' &&
      overview.chips[1].tag === 'SPAN' &&
      overview.breadcrumbs === 0,
    { h1: overview.h1s, description: overview.description, chips: overview.chips, breadcrumbs: overview.breadcrumbs },
  );

  const topLevelTypes = overview.topLevel.map((el) => `${el.tag}:${el.heading ?? ''}`);
  record(
    'sections: Stitch order (header → Investigate an Artifact → two-column grid → Threat Intelligence) and headings',
    overview.sections.length === 4 &&
      SECTIONS.every(([id, heading], index) => {
        const section = overview.sections[index];
        return section && section.labelledby === id && section.heading === heading && section.headingId === id;
      }) &&
      overview.topLevel[0]?.tag === 'HEADER' &&
      overview.topLevel[1]?.tag === 'SECTION' &&
      overview.topLevel[2]?.tag === 'DIV' &&
      overview.topLevel[3]?.tag === 'SECTION' &&
      overview.subHeadings.map((h) => h.text).join(' | ') ===
        'Investigate an Artifact | Recent Investigations | pay-verify-billing[.]net | +1-800-555-0194 | support@parcel-fee-track[.]com | accounts.legit-bank[.]in | Recent Notifications | Threat Intelligence | Utility Disconnection SMS Pattern | Marketplace QR Refund Requests',
    { topLevel: topLevelTypes, sections: overview.sections.map((s) => `${s.labelledby}:${s.heading}`), subHeadings: overview.subHeadings },
  );

  const syntheticBody = overview.bodyText;
  record(
    'synthetic labelling: Demonstration Data chip, Demonstration entries, Corroborated (Demo), Unverified status, and (demo) activity copy are all visible',
    syntheticBody.includes('Demonstration Data') &&
      syntheticBody.includes('Demonstration entries') &&
      syntheticBody.includes('Corroborated (Demo)') &&
      syntheticBody.includes('Unverified · Awaiting review') &&
      syntheticBody.includes('Latest application activity updates (demo).') &&
      syntheticBody.includes('Sample demonstration cases distinguishing verified intelligence from community signals.'),
    {
      demoChip: syntheticBody.includes('Demonstration Data'),
      demoEntries: syntheticBody.includes('Demonstration entries'),
      corroboratedDemo: syntheticBody.includes('Corroborated (Demo)'),
      unverifiedStatus: syntheticBody.includes('Unverified · Awaiting review'),
      activityDemo: syntheticBody.includes('Latest application activity updates (demo).'),
    },
  );

  // ============================================================
  // 3. RECENT INVESTIGATIONS TABLE (desktop)
  // ============================================================
  const tableDesktop = await evalValue(SNAPSHOT_TABLE);
  const tableMatch = tableMatches(tableDesktop);
  record(
    'Recent Investigations (desktop): four demonstration cases with correct IDs, artifacts, meta, sources, and approved risk labels',
    tableMatch.ok,
    { mismatches: tableMatch.mismatches, sources: tableMatch.sources, risks: tableMatch.risks, headers: tableDesktop.headers },
  );
  record(
    'Recent Investigations (desktop): standard DataTable variant (5 columns, row borders, View all link) with no table overflow',
    tableDesktop.headers.join('|') === 'Case ID|Artifact|Source|Risk Level|Action' &&
      tableDesktop.rows.length === 4 &&
      tableDesktop.rows.every((r) => r.haspopup === 'dialog') &&
      tableDesktop.wrapper.scrollWidth <= tableDesktop.wrapper.clientWidth + 1 &&
      tableDesktop.viewAll?.href === '/investigation-history' &&
      tableDesktop.mobileWrap?.display === 'none',
    { headers: tableDesktop.headers, wrapper: tableDesktop.wrapper, viewAll: tableDesktop.viewAll, mobileWrap: tableDesktop.mobileWrap },
  );
  record(
    'risk terminology: table risk column contains only approved classifications',
    tableDesktop.rows.every((r) => RISK_CLASSIFICATIONS.includes(r.risk)) &&
      JSON.stringify(tableDesktop.rows.map((r) => r.risk)) === JSON.stringify(['High Risk', 'Suspicious', 'High Risk', 'Low Evidence of Risk']),
    tableDesktop.rows.map((r) => r.risk),
  );

  // ============================================================
  // 4. QUICK ACTIONS — "Investigate an Artifact" panel
  // ============================================================
  const quickInitial = await evalValue(SNAPSHOT_QUICK);
  record(
    'QuickActions: heading, description, Input mode tablist (URL / Message / Phone Number), input, sample chips, and both actions render',
    quickInitial.heading === 'Investigate an Artifact' &&
      quickInitial.sub ===
        'Select an input mode and paste a suspicious URL, message excerpt, or phone number for isolated inspection.' &&
      quickInitial.tablistLabel === 'Input mode' &&
      quickInitial.tabs.map((t) => t.text).join('|') === 'URL|Message|Phone Number' &&
      quickInitial.tabs[0].selected === 'true' &&
      quickInitial.input.placeholder === 'https://example-verify-billing.net/login' &&
      quickInitial.input.ariaLabel === 'Suspicious artifact' &&
      quickInitial.sampleIntro === 'Try demonstration input:' &&
      quickInitial.chips.join('|') === 'pay-verify-billing.net|+1-800-555-0194|Utility SMS text|Report Anonymously' &&
      quickInitial.buttons.some((b) => b.text === 'Investigate' && b.type === 'submit') &&
      quickInitial.input.height >= 44 &&
      quickInitial.input.fontSize === '13px',
    { heading: quickInitial.heading, tabs: quickInitial.tabs, placeholder: quickInitial.input.placeholder, input: quickInitial.input, chips: quickInitial.chips },
  );

  // Tab switching by click
  await clickText('main [role="tablist"] [role="tab"]', 'Message', true);
  const afterMessage = await evalValue(SNAPSHOT_QUICK);
  await clickText('main [role="tablist"] [role="tab"]', 'Phone Number', true);
  const afterPhone = await evalValue(SNAPSHOT_QUICK);
  await clickText('main [role="tablist"] [role="tab"]', 'URL', true);
  const afterUrl = await evalValue(SNAPSHOT_QUICK);
  record(
    'QuickActions: selecting URL / Message / Phone Number tabs updates aria-selected and the input placeholder',
    afterMessage.tabs.find((t) => t.text === 'Message')?.selected === 'true' &&
      afterMessage.input.placeholder.toLowerCase().includes('message') &&
      afterPhone.tabs.find((t) => t.text === 'Phone Number')?.selected === 'true' &&
      (afterPhone.input.placeholder.includes('+1-800-555-0194') || afterPhone.input.placeholder.toLowerCase().includes('phone')) &&
      afterUrl.tabs.find((t) => t.text === 'URL')?.selected === 'true' &&
      afterUrl.input.placeholder === 'https://example-verify-billing.net/login',
    { message: afterMessage.input.placeholder, phone: afterPhone.input.placeholder, url: afterUrl.input.placeholder },
  );

  // Keyboard navigation on the tablist
  await clickSelector('main [role="tablist"] [role="tab"]');
  await pressKey('ArrowRight', 'ArrowRight', 39);
  const kbMessage = await evalValue(`({ selected: document.querySelector('main [role="tablist"] [aria-selected="true"]')?.innerText.trim(), focused: document.activeElement?.innerText?.trim(), placeholder: document.querySelector('#artifact-input')?.getAttribute('placeholder') })`);
  await pressKey('End', 'End', 35);
  const kbEnd = await evalValue(`({ selected: document.querySelector('main [role="tablist"] [aria-selected="true"]')?.innerText.trim(), focused: document.activeElement?.innerText?.trim() })`);
  await pressKey('Home', 'Home', 36);
  const kbHome = await evalValue(`({ selected: document.querySelector('main [role="tablist"] [aria-selected="true"]')?.innerText.trim(), focused: document.activeElement?.innerText?.trim() })`);
  record(
    'QuickActions: tablist supports ArrowRight / End / Home roving keyboard navigation',
    kbMessage.selected === 'Message' &&
      kbMessage.focused === 'Message' &&
      kbMessage.placeholder.toLowerCase().includes('message') &&
      kbEnd.selected === 'Phone Number' &&
      kbEnd.focused === 'Phone Number' &&
      kbHome.selected === 'URL' &&
      kbHome.focused === 'URL',
    { kbMessage, kbEnd, kbHome },
  );

  // Sample chips
  const sampleResults = [];
  for (const sample of [
    { label: 'pay-verify-billing.net', mode: 'URL', value: 'https://pay-verify-billing.net/invoice' },
    { label: '+1-800-555-0194', mode: 'Phone Number', value: '+1-800-555-0194' },
    { label: 'Utility SMS text', mode: 'Message', value: 'Urgent: Your utility connection is scheduled for disconnection tonight.' },
  ]) {
    await clickText('main section[aria-labelledby="quick-investigate-heading"] form button', sample.label, true);
    const state = await evalValue(`({
      selected: document.querySelector('main [role="tablist"] [aria-selected="true"]')?.innerText.trim(),
      value: document.querySelector('#artifact-input')?.value,
      focused: document.activeElement?.id,
      error: document.querySelector('#artifact-input-error')?.textContent ?? null
    })`);
    sampleResults.push({ label: sample.label, ...state, ok: state.selected === sample.mode && state.value === sample.value && state.focused === 'artifact-input' && state.error === null });
  }
  record(
    'QuickActions: each demonstration sample chip fills the matching mode and value, clears errors, and returns focus to the input',
    sampleResults.every((r) => r.ok),
    sampleResults,
  );
  await screenshot('overview-desktop-1440-sample-filled.png', { full: false });

  // Empty submit validation
  await setInputValue('#artifact-input', '');
  await clickText('main section[aria-labelledby="quick-investigate-heading"] form button', 'Investigate', true);
  const emptySubmit = await evalValue(`(() => {
    const input = document.querySelector('#artifact-input');
    const err = document.querySelector('#artifact-input-error');
    return {
      pathname: location.pathname,
      error: err ? err.textContent.trim() : null,
      errorVisible: err ? err.getBoundingClientRect().height > 0 : false,
      ariaInvalid: input?.getAttribute('aria-invalid'),
      describedBy: input?.getAttribute('aria-describedby'),
      focused: document.activeElement === input,
    };
  })()`);
  record(
    'QuickActions: empty submit shows an inline validation message, marks the input invalid, keeps focus in the input, and stays on /overview (no fabricated check result)',
    emptySubmit.pathname === '/overview' &&
      emptySubmit.error === 'Enter a URL, message excerpt, or phone number to investigate.' &&
      emptySubmit.errorVisible &&
      emptySubmit.ariaInvalid === 'true' &&
      emptySubmit.describedBy === 'artifact-input-error' &&
      emptySubmit.focused,
    emptySubmit,
  );
  await screenshot('overview-desktop-1440-validation.png', { full: false });

  await setInputValue('#artifact-input', 'h');
  const afterTyping = await evalValue(`({ error: document.querySelector('#artifact-input-error')?.textContent ?? null, ariaInvalid: document.querySelector('#artifact-input')?.getAttribute('aria-invalid') })`);
  record(
    'QuickActions: typing after a validation error clears the error state',
    afterTyping.error === null && afterTyping.ariaInvalid === null,
    afterTyping,
  );

  // Valid submit → /investigations/new with prefilled route state, once per input mode
  const submitCases = [
    { label: 'URL', mode: 'url', value: 'https://verify-billing-portal.example/login' },
    {
      label: 'Message',
      mode: 'message',
      value: 'Urgent: Your parcel is held. Pay the redelivery fee at http://parcel-fee.example/pay now.',
    },
    { label: 'Phone Number', mode: 'phone', value: '+1-415-555-0132' },
  ];
  const submitResults = [];
  for (const testCase of submitCases) {
    await gotoPath('/overview');
    await clickText('main [role="tablist"] [role="tab"]', testCase.label, true);
    await setInputValue('#artifact-input', testCase.value);
    const beforeSubmit = await evalValue(`({
      selected: document.querySelector('main [role="tablist"] [aria-selected="true"]')?.innerText.trim() ?? null,
      value: document.querySelector('#artifact-input')?.value ?? null,
    })`);
    await clickText('main section[aria-labelledby="quick-investigate-heading"] form button', 'Investigate', true);
    await waitPath('/investigations/new');
    const result = await evalValue(`({
      pathname: location.pathname,
      h1: document.querySelector('main h1')?.textContent.trim() ?? null,
      state: history.state?.usr ?? null,
    })`);
    const ok =
      beforeSubmit.selected === testCase.label &&
      beforeSubmit.value === testCase.value &&
      result.pathname === '/investigations/new' &&
      result.h1 === 'New Investigation' &&
      result.state?.artifact === testCase.value &&
      result.state?.artifactMode === testCase.mode &&
      result.state?.syntheticDemo === true;
    submitResults.push({ label: testCase.label, expectedMode: testCase.mode, ok, beforeSubmit, ...result });
    record(
      `QuickActions: ${testCase.label} mode → /investigations/new with location.state { artifact, artifactMode: '${testCase.mode}', syntheticDemo: true }`,
      ok,
      { selectedTab: beforeSubmit.selected, pathname: result.pathname, state: result.state },
    );
  }
  record(
    'QuickActions: submission preserves the selected input mode independently for URL, Message, and Phone Number (artifactMode is never hardcoded to url)',
    submitResults.length === 3 &&
      submitResults.every((r) => r.ok) &&
      submitResults.map((r) => r.state?.artifactMode).join('|') === 'url|message|phone' &&
      submitResults.filter((r) => r.label !== 'URL').every((r) => r.state?.artifactMode !== 'url'),
    submitResults.map((r) => ({
      label: r.label,
      expectedMode: r.expectedMode,
      tab: r.beforeSubmit.selected,
      artifact: r.state?.artifact,
      artifactMode: r.state?.artifactMode,
      syntheticDemo: r.state?.syntheticDemo,
      ok: r.ok,
    })),
  );

  // Keyboard-selected mode also feeds the submitted route state
  await gotoPath('/overview');
  await clickSelector('main [role="tablist"] [role="tab"]');
  await pressKey('ArrowRight', 'ArrowRight', 39);
  const kbSelected = await evalValue(`document.querySelector('main [role="tablist"] [aria-selected="true"]')?.innerText.trim() ?? null`);
  await setInputValue('#artifact-input', 'Keyboard-selected SMS preview text');
  await clickText('main section[aria-labelledby="quick-investigate-heading"] form button', 'Investigate', true);
  await waitPath('/investigations/new');
  const kbSubmitted = await evalValue(`({
    pathname: location.pathname,
    state: history.state?.usr ?? null,
  })`);
  record(
    'QuickActions: a mode selected with the keyboard (ArrowRight → Message) is preserved in the submitted route state',
    kbSelected === 'Message' &&
      kbSubmitted.pathname === '/investigations/new' &&
      kbSubmitted.state?.artifact === 'Keyboard-selected SMS preview text' &&
      kbSubmitted.state?.artifactMode === 'message' &&
      kbSubmitted.state?.syntheticDemo === true,
    { selectedTab: kbSelected, ...kbSubmitted },
  );

  // Report Anonymously → /community-reports
  await gotoPath('/overview');
  await clickText('main section[aria-labelledby="quick-investigate-heading"] form button', 'Report Anonymously', true);
  await waitPath('/community-reports');
  const reported = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  record(
    'QuickActions: Report Anonymously navigates to /community-reports',
    reported.pathname === '/community-reports' && reported.h1 === 'Community Reports',
    reported,
  );

  // ============================================================
  // 5. RECENT NOTIFICATIONS (activity) + THREAT INTELLIGENCE
  // ============================================================
  await gotoPath('/overview');
  const activity = await evalValue(SNAPSHOT_ACTIVITY);
  const activityMatch = activityMatches(activity);
  record(
    'Recent Notifications (activity): four synthetic entries with timestamps, 3 unread + 1 read indicators, and View all link',
    activityMatch.ok &&
      activity.heading === 'Recent Notifications' &&
      activity.sub === 'Latest application activity updates (demo).' &&
      activity.viewAll?.href === '/notifications' &&
      activity.borders?.top === '1px' &&
      activity.borders?.bottom === '1px',
    { mismatches: activityMatch.mismatches, unreadCount: activity.unreadCount, readCount: activity.readCount, items: activity.items.map((i) => i.text), viewAll: activity.viewAll },
  );

  const threats = await evalValue(SNAPSHOT_THREATS);
  const threatMatch = threatsMatch(threats);
  record(
    'Threat Intelligence (ScamAlertsOverview): verified advisory and unverified community claim stay separate with correct badges, statuses, and navigation actions',
    threatMatch.ok &&
      threats.heading === 'Threat Intelligence' &&
      threats.sub === 'Verified advisories kept strictly separate from unverified community reports.' &&
      threats.eyebrow === 'Demonstration entries' &&
      threats.cards[0].badges.join('|') === 'Verified Intel' &&
      threats.cards[1].badges.join('|') === 'Community Report' &&
      !threats.cards[1].status.includes('Corroborated'),
    { mismatches: threatMatch.mismatches, cards: threats.cards.map((c) => ({ badges: c.badges, id: c.headerMono, title: c.title, status: c.status, action: c.action })) },
  );

  // ============================================================
  // 6. NAVIGATION — links, sidebar, top bar
  // ============================================================
  const linkChecks = [];
  for (const link of [
    { name: 'Recent Investigations · View all', scope: 'main section[aria-labelledby="recent-investigations-heading"] a', text: 'View all', path: '/investigation-history', h1: 'Investigation History' },
    { name: 'Recent Notifications · View all', scope: 'main section[aria-labelledby="recent-notifications-heading"] a', text: 'View all', path: '/notifications', h1: 'Notifications' },
    { name: 'Threat Intelligence · Review Advisory', scope: 'main section[aria-labelledby="intelligence-feed-heading"] a', text: 'Review Advisory', path: '/threat-intelligence', h1: 'Threat Intelligence' },
    { name: 'Threat Intelligence · View Cluster', scope: 'main section[aria-labelledby="intelligence-feed-heading"] a', text: 'View Cluster', path: '/community-reports', h1: 'Community Reports' },
  ]) {
    await gotoPath('/overview');
    await clickText(link.scope, link.text, true);
    await waitPath(link.path);
    const state = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
    const ok = state.pathname === link.path && state.h1 === link.h1;
    linkChecks.push({ name: link.name, ok, ...state });
    record(`navigation: ${link.name} → ${link.path}`, ok, state);
  }

  await gotoPath('/overview');
  const activeNav = await evalValue(`Array.from(document.querySelectorAll('#app-sidebar a[aria-current="page"]')).map((a) => a.getAttribute('aria-label'))`);
  const sidebarLinks = await evalValue(`Array.from(document.querySelectorAll('#app-sidebar a')).map((a) => ({ label: a.getAttribute('aria-label'), href: a.getAttribute('href'), h: Math.round(a.getBoundingClientRect().height), w: Math.round(a.getBoundingClientRect().width) }))`);
  record(
    'navigation: sidebar marks Overview as the active page on /overview',
    activeNav.length === 1 && activeNav[0] === 'Overview',
    { activeNav, sidebarLinks },
  );

  await clickSelector('#app-sidebar a[aria-label="Threat Intelligence"]');
  await waitPath('/threat-intelligence');
  const sidebarNav = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  await gotoPath('/overview');
  await clickText('header button', 'New Investigation', true);
  await waitPath('/investigations/new');
  const topbarNav = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  record(
    'navigation: sidebar link and top bar "New Investigation" route to their placeholder screens',
    sidebarNav.pathname === '/threat-intelligence' && sidebarNav.h1 === 'Threat Intelligence' && topbarNav.pathname === '/investigations/new' && topbarNav.h1 === 'New Investigation',
    { sidebarNav, topbarNav },
  );

  // ============================================================
  // 7. CASE INSPECTION MODAL (desktop)
  // ============================================================
  await gotoPath('/overview');
  const closeMethods = ['footer', 'escape', 'backdrop', 'header'];
  const modalResults = [];
  for (let i = 0; i < EXPECTED_ROWS.length; i += 1) {
    const expected = EXPECTED_ROWS[i];
    await openInspect(i);
    const modal = await evalValue(SNAPSHOT_MODAL);
    const match = modalMatches(modal, expected);
    const fit = modalFit(modal, 1440, 900);
    if (i === 1) {
      await screenshot('case-modal-desktop-1440.png', { full: false });
    }
    if (i === 1) {
      const dialogRisk = await evalValue(`(() => {
        const d = document.querySelector('[role="dialog"]');
        const text = d ? d.innerText : '';
        return { forbidden: [${FORBIDDEN_RISK.map((p) => `${p}.test(text)`).join(', ')}] };
      })()`);
      record(
        'case modal INV-2026-0417: unverified community claim is labelled Community Report (Demo) with risk Suspicious and an explicit unverified review note',
        dialogRisk.forbidden.every((v) => v === false) && match.ok,
        { match, dialogRisk },
      );
    }
    await closeDialogBy(closeMethods[i]);
    const after = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), pathname: location.pathname, activeLabel: document.activeElement?.getAttribute('aria-label') ?? null, bodyOverflow: document.body.style.overflow })`);
    const restored = after.activeLabel === `Inspect case ${expected.id}`;
    modalResults.push({ id: expected.id, openOk: match.ok, failed: match.failed, fit, closeMethod: closeMethods[i], closed: !after.dialog, focusRestored: restored, pathname: after.pathname, bodyOverflow: after.bodyOverflow });
  }
  record(
    'Case Inspection modal (desktop): all four Inspect actions open a labelled dialog with submitted artifact, classification, risk status, review note, and synthetic disclaimer',
    modalResults.every((r) => r.openOk && r.fit),
    modalResults.map((r) => ({ id: r.id, openOk: r.openOk, failed: r.failed, fit: r.fit })),
  );
  record(
    'Case Inspection modal: footer Close, Escape, backdrop click, and header close button all dismiss the dialog and restore focus to the Inspect trigger; body scroll lock is released',
    modalResults.every((r) => r.closed && r.focusRestored && r.pathname === '/overview' && r.bodyOverflow === ''),
    modalResults,
  );

  // ============================================================
  // 8. LOGOUT + RE-PROTECTION
  // ============================================================
  await clickSelector('button[aria-label="Open profile menu"]');
  await sleep(240);
  await clickText('[role="menu"] button, [role="menu"] [role="menuitem"], [role="menu"] a', 'Log out');
  await waitPath('/login');
  const logout = await evalValue(`({ pathname: location.pathname, session: localStorage.getItem(${JSON.stringify(SESSION_KEY)}), h2: document.querySelector('main h2')?.textContent.trim() ?? null })`);
  await gotoPath('/overview');
  const afterLogout = await evalValue(`({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null })`);
  record(
    'logout: clears the demo session, returns to /login, and /overview is protected again',
    logout.pathname === '/login' && logout.session === null && logout.h2 === 'Welcome back' && afterLogout.pathname === '/login' && afterLogout.h2 === 'Welcome back',
    { logout, afterLogout },
  );

  await seedSession();
  await gotoPath('/overview');

  // ============================================================
  // 9. RESPONSIVE — DESKTOP 1440x900
  // ============================================================
  await setViewport(1440, 900);
  const desktop = await auditViewport('desktop 1440×900', 1440, 900);
  const dInv = desktop.layout.investigations;
  const dAct = desktop.layout.activity;
  const ratio = dInv.width / dAct.width;
  record(
    'desktop 1440×900: Recent Investigations and Recent Notifications sit side by side (≈1.85fr : 1fr) with table visible and cards hidden',
    dInv.top === dAct.top &&
      dInv.right <= dAct.left - 16 &&
      ratio > 1.75 &&
      ratio < 1.95 &&
      desktop.layout.tableWrap.display !== 'none' &&
      desktop.layout.tableWrap.scrollWidth <= desktop.layout.tableWrap.clientWidth + 1 &&
      desktop.layout.mobileWrap.display === 'none' &&
      desktop.layout.threatCards.length === 2 &&
      desktop.layout.threatCards[0].top === desktop.layout.threatCards[1].top,
    { inv: dInv, act: dAct, ratio: Math.round(ratio * 100) / 100, grid: desktop.layout.grid.columns, tableWrap: desktop.layout.tableWrap, mobileWrap: desktop.layout.mobileWrap, threatCards: desktop.layout.threatCards },
  );
  record(
    'desktop 1440×900: quick-action controls are visible and usable (buttons ≥ 40px, input ≥ 44px)',
    desktop.layout.quickButtons.length === 5 &&
      desktop.layout.quickButtons.filter((b) => b.text === 'Investigate' || b.text === 'Report Anonymously').every((b) => b.height >= 40 && b.width >= 44) &&
      desktop.layout.quickInput.width > 300 &&
      desktop.layout.quickInput.height >= 44,
    { quickInput: desktop.layout.quickInput, quickButtons: desktop.layout.quickButtons.map((b) => ({ text: b.text, w: b.width, h: b.height })) },
  );
  await screenshot('overview-desktop-1440.png', { full: true });
  await screenshot('overview-desktop-1440-viewport.png', { full: false });

  // ============================================================
  // 10. RESPONSIVE — TABLET 768x1024
  // ============================================================
  await setViewport(768, 1024);
  const tablet = await auditViewport('tablet 768×1024', 768, 1024);
  const tInv = tablet.layout.investigations;
  const tAct = tablet.layout.activity;
  const tTable = await evalValue(SNAPSHOT_TABLE);
  const tTableMatch = tableMatches(tTable);
  record(
    'tablet 768×1024: sections stack (investigations before notifications), table stays readable and fits its container without clipping, cards remain hidden',
    tAct.top >= tInv.bottom &&
      tInv.left === tablet.layout.quick.left &&
      tInv.width === tablet.layout.quick.width &&
      tTableMatch.ok &&
      tTable.wrapper.scrollWidth <= tTable.wrapper.clientWidth + 1 &&
      tTable.tableRect.left >= 0 &&
      tTable.tableRect.right <= 768 &&
      tTable.mobileWrap.display === 'none' &&
      tablet.layout.tableWrap.display !== 'none' &&
      tablet.layout.threatCards.length === 2 &&
      tablet.layout.threatCards[0].top === tablet.layout.threatCards[1].top &&
      tablet.layout.threatCards.every((c) => c.left >= 0 && c.right <= 768),
    { inv: tInv, act: tAct, tableWrap: tTable.wrapper, tableRect: tTable.tableRect, mobileWrap: tTable.mobileWrap, threatCards: tablet.layout.threatCards, mismatches: tTableMatch.mismatches },
  );
  const tActionButtons = tablet.layout.quickButtons.filter((b) => b.text === 'Investigate' || b.text === 'Report Anonymously');
  record(
    'tablet 768×1024: quick-action form, actions, and input remain on-screen and usable; sample chips wrap inside the panel without clipping',
    tActionButtons.length === 2 &&
      tActionButtons.every((b) => b.height >= 40 && b.left >= tablet.layout.quick.left && b.right <= tablet.layout.quick.right) &&
      tablet.layout.quickButtons.every((b) => b.left >= tablet.layout.quick.left && b.right <= tablet.layout.quick.right) &&
      tablet.layout.quickInput.width >= 200 &&
      tablet.layout.quickInput.left >= tablet.layout.quick.left &&
      tablet.layout.quickInput.right <= tablet.layout.quick.right &&
      tablet.layout.grid.columns.split(' ').length === 1,
    { quickInput: tablet.layout.quickInput, quickButtons: tablet.layout.quickButtons.map((b) => ({ text: b.text, w: b.width, h: b.height, left: b.left, right: b.right })) },
  );
  await screenshot('overview-tablet-768.png', { full: true });
  await screenshot('overview-tablet-768-viewport.png', { full: false });

  // Tablet modal
  await openInspect(0);
  const tabletModal = await evalValue(SNAPSHOT_MODAL);
  await screenshot('case-modal-tablet-768.png', { full: false });
  const tabletModalOk = modalMatches(tabletModal, EXPECTED_ROWS[0]);
  const tabletModalFit = modalFit(tabletModal, 768, 1024);
  await closeDialogBy('escape');
  record(
    'tablet 768×1024: Case Inspection dialog opens with row data and fits inside the viewport',
    tabletModalOk.ok && tabletModalFit,
    { fit: tabletModalFit, rect: tabletModal.rect, failed: tabletModalOk.failed },
  );

  // Tablet navigation drawer
  const tabletMenuBefore = await evalValue(`(() => {
    const b = document.querySelector('button[aria-label="Open navigation"]');
    const r = b?.getBoundingClientRect();
    const aside = document.querySelector('#app-sidebar');
    const ar = aside?.getBoundingClientRect();
    return { display: b ? getComputedStyle(b).display : null, w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0, drawerClosed: aside ? aside.getAttribute('aria-hidden') === 'true' && aside.hasAttribute('inert') && ar.right <= 1 : true };
  })()`);
  await clickSelector('button[aria-label="Open navigation"]');
  await sleep(320);
  const drawerExpr = `(() => {
    const aside = document.querySelector('#app-sidebar');
    const links = aside ? Array.from(aside.querySelectorAll('a')).map((a) => { const r = a.getBoundingClientRect(); return { label: a.getAttribute('aria-label'), href: a.getAttribute('href'), h: Math.round(r.height), w: Math.round(r.width), left: Math.round(r.left), right: Math.round(r.right), visible: r.width > 0 && r.height > 0 }; }) : [];
    const r = aside?.getBoundingClientRect();
    return {
      open: Boolean(aside) && aside.getAttribute('aria-hidden') !== 'true' && !aside.hasAttribute('inert'),
      expanded: document.querySelector('button[aria-label="Open navigation"]')?.getAttribute('aria-expanded'),
      bodyOverflow: document.body.style.overflow,
      rect: r ? { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) } : null,
      links,
    };
  })()`;
  const tabletDrawer = await evalValue(drawerExpr);
  await screenshot('overview-tablet-768-nav-drawer.png', { full: false });
  await clickSelector('#app-sidebar a[aria-label="Threat Intelligence"]');
  await waitPath('/threat-intelligence');
  const tabletNavAfter = await evalValue(`(() => {
    const aside = document.querySelector('#app-sidebar');
    const ar = aside.getBoundingClientRect();
    return { pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, drawerClosed: aside.getAttribute('aria-hidden') === 'true' && aside.hasAttribute('inert') && ar.right <= 1, bodyOverflow: document.body.style.overflow };
  })()`);
  record(
    'tablet 768×1024: off-canvas navigation drawer opens from the top bar, shows all labelled links, navigates, and closes',
    tabletMenuBefore.display !== 'none' &&
      tabletMenuBefore.w >= 44 &&
      tabletMenuBefore.h >= 44 &&
      tabletMenuBefore.drawerClosed &&
      tabletDrawer.open &&
      tabletDrawer.expanded === 'true' &&
      tabletDrawer.links.length === 10 &&
      tabletDrawer.links.every((l) => l.visible && l.h >= 44 && l.left >= 0 && l.right <= 768) &&
      tabletNavAfter.pathname === '/threat-intelligence' &&
      tabletNavAfter.h1 === 'Threat Intelligence' &&
      tabletNavAfter.drawerClosed &&
      tabletNavAfter.bodyOverflow === '',
    { tabletMenuBefore, tabletDrawer, tabletNavAfter },
  );
  await gotoPath('/overview');

  // ============================================================
  // 11. RESPONSIVE — MOBILE 390x844
  // ============================================================
  await setViewport(390, 844);
  const mobile = await auditViewport('mobile 390×844', 390, 844);
  const mCards = await evalValue(SNAPSHOT_CARDS);
  const mTable = await evalValue(SNAPSHOT_TABLE);
  const mCardsMatch = EXPECTED_ROWS.every((expected, index) => {
    const card = mCards[index];
    if (!card || !card.visible) return false;
    return (
      card.identifier === expected.id &&
      card.text.includes(expected.artifact) &&
      card.text.includes(expected.meta) &&
      card.badges.includes(expected.source) &&
      card.badges.includes(expected.risk) &&
      card.inspect?.label === `Inspect case ${expected.id}` &&
      card.inspect.text === 'Inspect' &&
      card.inspect.h >= 44 &&
      card.rect.left >= 0 &&
      card.rect.right <= 390
    );
  });
  record(
    'mobile 390×844: table is replaced by four stacked MobileRecordCards below 640px with IDs, artifacts, meta, source/risk badges, and ≥44px Inspect buttons',
    mCards.length === 4 &&
      mCardsMatch &&
      mTable.wrapper.display === 'none' &&
      mobile.layout.tableWrap.display === 'none' &&
      mobile.layout.mobileWrap.display === 'flex' &&
      mobile.layout.investigations.top < mobile.layout.activity.top &&
      mobile.layout.threatCards.length === 2 &&
      mobile.layout.threatCards[1].top >= mobile.layout.threatCards[0].bottom,
    { cards: mCards.map((c) => ({ id: c.identifier, badges: c.badges, inspect: c.inspect, rect: c.rect })), tableWrap: mTable.wrapper, mobileWrap: mobile.layout.mobileWrap, inv: mobile.layout.investigations, act: mobile.layout.activity, threatCards: mobile.layout.threatCards },
  );

  const touchTargets = await evalValue(TOUCH_EXPR);
  const smallTargets = touchTargets.filter((t) => t.h < 44 || t.w < 44);
  record(
    'mobile 390×844: every visible interactive control in the main column meets the 44×44px minimum touch target',
    touchTargets.length === 17 && smallTargets.length === 0,
    { count: touchTargets.length, smallTargets, targets: touchTargets },
  );

  await screenshot('overview-mobile-390.png', { full: true });
  await screenshot('overview-mobile-390-viewport.png', { full: false });

  // Mobile modal
  const mobileInspectSelector =
    'main section[aria-labelledby="recent-investigations-heading"] .sm\\:hidden button[aria-label="Inspect case INV-2026-0418"]';
  await clickSelector(mobileInspectSelector);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 2500, 'mobile dialog');
  await sleep(220);
  const mobileModal = await evalValue(SNAPSHOT_MODAL);
  await screenshot('case-modal-mobile-390.png', { full: false });
  const mobileModalOk = modalMatches(mobileModal, EXPECTED_ROWS[0]);
  const mobileModalFits = modalFit(mobileModal, 390, 844);
  await closeDialogBy('footer');
  const mobileModalAfter = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), activeLabel: document.activeElement?.getAttribute('aria-label') ?? null })`);
  record(
    'mobile 390×844: card Inspect opens the Case Inspection dialog, fits the viewport, and footer Close restores focus to the card button',
    mobileModalOk.ok && mobileModalFits && !mobileModalAfter.dialog && mobileModalAfter.activeLabel === 'Inspect case INV-2026-0418',
    { fit: mobileModalFits, rect: mobileModal.rect, failed: mobileModalOk.failed, after: mobileModalAfter },
  );

  // Mobile navigation drawer
  await clickSelector('button[aria-label="Open navigation"]');
  await sleep(320);
  const mobileDrawer = await evalValue(drawerExpr);
  await screenshot('overview-mobile-390-nav-drawer.png', { full: false });
  await clickSelector('#app-sidebar a[aria-label="Overview"]');
  await sleep(380);
  const mobileDrawerAfter = await evalValue(`(() => {
    const aside = document.querySelector('#app-sidebar');
    const ar = aside.getBoundingClientRect();
    return { pathname: location.pathname, drawerClosed: aside.getAttribute('aria-hidden') === 'true' && aside.hasAttribute('inert') && ar.right <= 1, bodyOverflow: document.body.style.overflow };
  })()`);
  record(
    'mobile 390×844: off-canvas drawer opens with 44px-tall labelled links, fits the viewport, and closes when navigating',
    mobileDrawer.open &&
      mobileDrawer.expanded === 'true' &&
      mobileDrawer.links.length === 10 &&
      mobileDrawer.links.every((l) => l.visible && l.h >= 44 && l.left >= 0 && l.right <= 390) &&
      mobileDrawer.rect.left >= 0 &&
      mobileDrawer.rect.right <= 390 &&
      mobileDrawerAfter.pathname === '/overview' &&
      mobileDrawerAfter.drawerClosed &&
      mobileDrawerAfter.bodyOverflow === '',
    { mobileDrawer, mobileDrawerAfter },
  );

  // ============================================================
  // 12. PRODUCTION BUILD CHECK (vite preview on :4173)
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
    await gotoPath('/overview', PROD_URL);
    const prodGuard = await evalValue(`({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null })`);
    record(
      'production build: unauthenticated /overview redirects to /login',
      prodGuard.pathname === '/login' && prodGuard.h2 === 'Welcome back',
      prodGuard,
    );

    await setInputValue('#email', DEMO_EMAIL);
    await setInputValue('#password', DEMO_PASSWORD);
    await clickSelector('main button[type="submit"]');
    await waitPath('/overview');
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('main table'))`)), 6000, 'production overview table');
    await sleep(400);

    const prodOverview = await evalValue(SNAPSHOT_OVERVIEW);
    const prodTable = await evalValue(SNAPSHOT_TABLE);
    const prodActivity = await evalValue(SNAPSHOT_ACTIVITY);
    const prodThreats = await evalValue(SNAPSHOT_THREATS);
    const prodRisk = await riskScan();
    const prodQuick = await evalValue(SNAPSHOT_QUICK);
    const prodMatch = tableMatches(prodTable);
    const prodHasDevState =
      prodOverview.bodyText.includes('State:') ||
      Boolean(await evalValue(`document.querySelector('main [role="group"][aria-label*="preview" i]')`));
    record(
      'production build: demo login opens the built Overview with all Stitch sections, data, and no development-only state controls',
      prodOverview.pathname === '/overview' &&
        prodOverview.h1s.join('|') === 'Overview' &&
        prodOverview.chips.length === 2 &&
        prodOverview.sections.length === 4 &&
        prodMatch.ok &&
        activityMatches(prodActivity).ok &&
        threatsMatch(prodThreats).ok &&
        prodRisk.forbiddenHits.length === 0 &&
        prodQuick.tabs.length === 3 &&
        !prodHasDevState,
      { pathname: prodOverview.pathname, h1: prodOverview.h1s, sections: prodOverview.sections.map((s) => s.heading), risks: prodMatch.risks, mismatches: prodMatch.mismatches, devState: prodHasDevState, risk: prodRisk },
    );

    const prodLayout = await evalValue(LAYOUT_EXPR);
    record(
      'production build: no horizontal overflow or clipped sections at 1440×900',
      prodLayout.docScrollWidth <= prodLayout.vw && prodLayout.offenderCount === 0 && prodLayout.clippedSections.every((s) => !s.clipped && !s.scrollOverflow),
      { docScrollWidth: prodLayout.docScrollWidth, vw: prodLayout.vw, offenderCount: prodLayout.offenderCount, clippedSections: prodLayout.clippedSections },
    );
    await screenshot('overview-production-desktop-1440.png', { full: false });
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
