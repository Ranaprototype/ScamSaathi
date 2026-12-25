import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE07_PROD_URL ?? 'http://localhost:4173';
const PORT = 9354;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase07');
const filesDir = path.resolve('node_modules/.tmp/phase07-files');
const outDir = path.resolve('docs/verification/phase-07');

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

const ALLOWED_RISK = ['High Risk', 'Suspicious', 'Inconclusive', 'Low Evidence of Risk'];
const H2_ORDER = [
  'Investigated Artifact',
  'Detected Warning Indicators',
  'Threat Intelligence Matches',
  'Why This Assessment?',
  'Recommended Next Steps',
  'Investigation Metadata',
];
const WHY_HEADINGS = [
  'Observed Facts',
  'Analytical Observations (Synthetic)',
  'External Verified Intelligence',
  'Unverified Community Claims',
];
const STEPS = [
  'Do not transfer money or enter payment details until independently verified.',
  'Avoid opening or forwarding suspicious links or attachments.',
  'Do not share OTPs, passwords, or banking credentials.',
  'Contact the organization using independently verified official contact details.',
  'Report suspected cybercrime through appropriate official channels.',
];
const META_LABELS = [
  'Investigation ID',
  'Artifact Type',
  'Analysis Status',
  'Evidence Sources',
  'Last Analyzed',
  'Processing Information',
];

const LONG_URL =
  'https://pay-verify-billing.net/verify-account/utility-billing-disconnection-notice?reference=ACCT1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ&campaign=urgent-payment';
const MESSAGE_TEXT =
  '  Urgent: Your electricity connection will be disconnected tonight.\nPay now at https://bit.ly/demo-pay or call +1-800-555-0194.  ';
const PHONE_CONTEXT = 'Unsolicited bank fraud desk call requesting remote screen access';
const EMAIL_SUBJECT = 'Action required: Unusual account sign-in';

const FLOW_PROFILES = {
  url: {
    tab: 'URL',
    modeLabel: 'URL',
    eyebrow: 'URL and Domain',
    typeLabel: 'URL (HTTPS)',
    risk: 'High Risk',
    strength: 'Synthetic illustration · 4 demo indicators',
    count: 4,
  },
  message: {
    tab: 'Message',
    modeLabel: 'Message',
    eyebrow: 'Message Content',
    typeLabel: 'Message text',
    risk: 'Suspicious',
    strength: 'Synthetic illustration · 3 demo indicators',
    count: 3,
  },
  phone: {
    tab: 'Phone Number',
    modeLabel: 'Phone Number',
    eyebrow: 'Phone Number',
    typeLabel: 'Phone number',
    risk: 'Inconclusive',
    strength: 'Insufficient evidence (demo state)',
    count: 0,
  },
  email: {
    tab: 'Email',
    modeLabel: 'Email',
    eyebrow: 'Sender Email Address',
    typeLabel: 'Email address',
    risk: 'Low Evidence of Risk',
    strength: 'Synthetic illustration · 1 demo indicator',
    count: 1,
  },
};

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
await mkdir(filesDir, { recursive: true });
await rm(profileDir, { recursive: true, force: true });

const FIXTURE_ATTACHMENT = path.join(filesDir, 'evidence_notice.png');
await writeFile(FIXTURE_ATTACHMENT, Buffer.alloc(2048));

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
  await sleep(200);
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
  await sleep(280);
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
  await sleep(190);
}

const setInputValue = (selector, value) => setFieldValue(selector, value, 'input');

async function setFileInputFiles(selector, files) {
  const { root } = await send('DOM.getDocument', { depth: -1 });
  const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector });
  if (!nodeId) throw new Error(`File input not found: ${selector}`);
  await send('DOM.setFileInputFiles', { nodeId, files });
  await sleep(360);
}

async function setViewport(width, height) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await sleep(360);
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

let freshCounter = 0;
async function gotoFreshInvestigation(base = APP_URL) {
  freshCounter += 1;
  await gotoPath(`/investigations/new?verify=7-${freshCounter}`, base);
}

async function waitPath(pathname, timeout = 4000) {
  await waitFor(async () => (await evalValue('location.pathname')) === pathname, timeout, `path ${pathname}`);
  await sleep(260);
}

async function waitPathStartsWith(prefix, timeout = 6000) {
  await waitFor(
    async () => (await evalValue('location.pathname')).startsWith(prefix),
    timeout,
    `path starting with ${prefix}`,
  );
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
  phase: '07',
  startedAt: new Date().toISOString(),
  checks: {},
  screenshots: [],
  consoleErrors,
};

// ------------------------------------------------------------
// Snapshot expressions
// ------------------------------------------------------------

const SNAPSHOT_RESULT = `(() => {
  const main = document.querySelector('main');
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const visible = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const crumbs = Array.from(main.querySelectorAll('nav[aria-label="Breadcrumb"] li')).map((li) => {
    const a = li.querySelector('a');
    const cur = li.querySelector('[aria-current="page"]');
    const label = cur ?? a ?? li;
    return { text: txt(label), href: a ? a.getAttribute('href') : null, current: Boolean(cur) };
  });
  const header = main.querySelector('header');
  const toolbarButtons = Array.from(header.querySelectorAll('button')).map((b) => ({
    id: b.id,
    text: txt(b),
    pressed: b.getAttribute('aria-pressed'),
    hasIcon: Boolean(b.querySelector('svg[aria-hidden="true"]')),
    h: Math.round(b.getBoundingClientRect().height),
  }));
  const riskSection = main.querySelector('section[aria-label="Risk assessment summary"]');
  const risk = riskSection ? {
    present: true,
    badge: txt(main.querySelector('#risk-badge')),
    strength: txt(main.querySelector('#evidence-strength')),
    timestamp: txt(main.querySelector('#risk-timestamp')),
    explanation: txt(main.querySelector('#risk-explanation')),
    footer: txt(riskSection.querySelector('p:last-of-type')),
  } : { present: false };
  const artifact = main.querySelector('#artifact-value');
  const artifactSection = main.querySelector('section[aria-label="Investigated Artifact"]');
  const expanded = main.querySelector('#artifact-expanded');
  const indicatorSection = main.querySelector('section[aria-label="Detected Warning Indicators"]');
  const tableRows = Array.from(main.querySelectorAll('#indicators-table-wrap tbody tr')).map((tr) => {
    const cells = Array.from(tr.querySelectorAll('td')).map((td) => txt(td));
    return { name: cells[0], evidence: cells[1], severity: txt(tr.querySelector('td:nth-child(3) span')), explanation: cells[3] };
  });
  const mobileCards = Array.from(main.querySelectorAll('#indicators-mobile-list > li')).map((li) => {
    const ps = Array.from(li.querySelectorAll('p')).map((p) => txt(p));
    return { name: txt(li.querySelector('h3')), severity: txt(li.querySelector('span')), evidence: ps[0] ?? '', explanation: ps[1] ?? '' };
  });
  const tableHeaders = Array.from(main.querySelectorAll('#indicators-table-wrap thead th')).map((th) => (th.textContent || '').trim());
  const intelRows = Array.from(main.querySelectorAll('#intel-matches-list > div')).map((row) => {
    const badgeEl = row.querySelector('span.inline-flex');
    return {
      badge: txt(badgeEl),
      badgeDashed: (badgeEl?.className || '').includes('border-dashed'),
      title: txt(row.querySelector('span.font-medium')),
      description: txt(row.querySelector('p')),
      status: txt(row.querySelector(':scope > span')),
      rowClass: row.className,
    };
  });
  const whySection = main.querySelector('section[aria-label="Why this assessment"]');
  const whyCells = Array.from(whySection?.querySelectorAll('.grid > div') ?? []).map((cell) => ({ heading: txt(cell.querySelector('h3')), body: txt(cell.querySelector('p')) }));
  const recSection = main.querySelector('section[aria-label="Recommended next steps"]');
  const steps = Array.from(recSection?.querySelectorAll('ul > li') ?? []).map((li) => ({ text: txt(li), iconHidden: li.querySelector('svg')?.getAttribute('aria-hidden') ?? null }));
  const details = main.querySelector('section[aria-label="Investigation metadata"] details');
  const metaFields = Array.from(details?.querySelectorAll('.grid > div') ?? []).map((field) => ({ label: txt(field.querySelector('span')), value: txt(field.querySelector('p')) }));
  const demoNotice = main.querySelector('#results-demo-notice');
  return {
    pathname: location.pathname,
    title: document.title,
    h1s: Array.from(main.querySelectorAll('h1')).map((h) => txt(h)),
    description: txt(header?.querySelector('p')),
    crumbs,
    idChip: txt(main.querySelector('#investigation-id-chip')),
    demoChip: txt(main.querySelector('#results-demo-chip')),
    headerStatus: txt(main.querySelector('#header-status-text')),
    metaStripText: txt(header?.querySelector('.tabular-nums')),
    toolbarButtons,
    risk,
    artifact: {
      present: Boolean(artifact),
      text: artifact?.textContent ?? null,
      eyebrow: (artifactSection?.querySelector('span.uppercase')?.textContent || '').trim(),
      time: txt(artifactSection?.querySelector('span.tabular-nums')),
      copyLabel: txt(main.querySelector('#copy-artifact-btn')),
      toggleLabel: txt(main.querySelector('#toggle-artifact-btn')),
      toggleExpanded: main.querySelector('#toggle-artifact-btn')?.getAttribute('aria-expanded') ?? null,
      expandedHidden: expanded?.hidden ?? null,
      expandedFields: Array.from(expanded?.querySelectorAll(':scope > div') ?? []).map((d) => ({ label: txt(d.querySelector('span')), value: txt(d.querySelector('p')) })),
    },
    indicators: {
      heading: txt(indicatorSection?.querySelector('h2')),
      count: txt(main.querySelector('#indicators-count')),
      tableVisible: visible(main.querySelector('#indicators-table-wrap')),
      mobileListVisible: visible(main.querySelector('#indicators-mobile-list')),
      tableWrapScrollOk: (() => { const el = main.querySelector('#indicators-table-wrap'); return el ? el.scrollWidth <= el.clientWidth + 1 : null; })(),
      tableHeaders,
      tableRows,
      mobileCards,
      caption: txt(main.querySelector('#indicators-table-wrap caption')),
      empty: txt(main.querySelector('#indicators-empty')),
      mobileListLabel: main.querySelector('#indicators-mobile-list')?.getAttribute('aria-label') ?? null,
    },
    intel: {
      heading: txt(main.querySelector('section[aria-label="Threat Intelligence Matches"] h2')),
      helper: txt(main.querySelector('section[aria-label="Threat Intelligence Matches"] h2 + span')),
      rows: intelRows,
    },
    why: { heading: txt(whySection?.querySelector('h2')), cells: whyCells },
    recommendations: { heading: txt(recSection?.querySelector('h2')), steps },
    metadata: {
      summaryText: txt(details?.querySelector('summary')),
      open: details?.open ?? null,
      summaryHeadingTag: details?.querySelector('summary h2')?.tagName ?? null,
      summaryHeading: txt(details?.querySelector('summary h2')),
      fields: metaFields,
    },
    demoNotice: { role: demoNotice?.getAttribute('role') ?? null, text: txt(demoNotice) },
    statusBanner: main.querySelector('#results-report-body') ? 'report' : 'missing',
    missingHeading: txt(main.querySelector('section[aria-label="Investigation data unavailable"] h2')),
    missingBody: txt(main.querySelector('section[aria-label="Investigation data unavailable"] p')),
    missingCta: (() => { const a = main.querySelector('section[aria-label="Investigation data unavailable"] a'); return a ? { text: txt(a), href: a.getAttribute('href') } : null; })(),
    sectionLabels: Array.from(main.querySelectorAll('section')).filter(visible).map((s) => s.getAttribute('aria-label')),
    bodyText: document.body.innerText,
    stateUsr: history.state?.usr ?? null,
  };
})()`;

const RESULT_LAYOUT_EXPR = `(() => {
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
  const wrapper = main.firstElementChild;
  const reportBody = main.querySelector('#results-report-body');
  const riskSection = main.querySelector('section[aria-label="Risk assessment summary"]');
  const riskBadge = main.querySelector('#risk-badge');
  const strength = main.querySelector('#evidence-strength');
  const riskTimestamp = main.querySelector('#risk-timestamp');
  const tableWrap = main.querySelector('#indicators-table-wrap');
  const mobileList = main.querySelector('#indicators-mobile-list');
  const artifact = main.querySelector('#artifact-value');
  const artifactCard = artifact?.closest('.rounded-md');
  const whySection = main.querySelector('section[aria-label="Why this assessment"]');
  const recSection = main.querySelector('section[aria-label="Recommended next steps"]');
  const whyGrid = whySection?.parentElement;
  const offenders = [];
  main.querySelectorAll('*').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    if (r.right > vw + 0.5 || r.left < -0.5) {
      offenders.push({ tag: el.tagName.toLowerCase(), id: el.id || null, text: (el.innerText || '').trim().slice(0, 32), left: Math.round(r.left), right: Math.round(r.right) });
    }
  });
  const interactive = Array.from(main.querySelectorAll('button, a[href], summary')).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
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
  const riskParts = [
    { id: 'risk-badge', el: riskBadge },
    { id: 'evidence-strength', el: strength },
    { id: 'risk-timestamp', el: riskTimestamp },
  ].filter((p) => p.el).map((p) => ({ id: p.id, ...box(p.el) }));
  const riskOverlaps = [];
  for (let i = 0; i < riskParts.length; i += 1) {
    for (let j = i + 1; j < riskParts.length; j += 1) {
      const a = riskParts[i];
      const b = riskParts[j];
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 1 && h > 1) riskOverlaps.push({ a: a.id, b: b.id });
    }
  }
  const clippedText = Array.from(main.querySelectorAll('button, summary, h1, h2, h3, code, label')).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
  }).map((el) => (el.id || el.tagName.toLowerCase() + ':' + (el.innerText || '').trim().slice(0, 24)));
  const riskRect = riskSection.getBoundingClientRect();
  const riskInside = [riskBadge, strength, riskTimestamp].filter(Boolean).every((el) => {
    const r = el.getBoundingClientRect();
    return r.left >= riskRect.left - 1 && r.right <= riskRect.right + 1 && r.top >= riskRect.top - 1 && r.bottom <= riskRect.bottom + 1;
  });
  const tableVisible = visible(tableWrap);
  const mobileVisible = visible(mobileList);
  const whyBox = box(whySection);
  const recBox = box(recSection);
  const summary = main.querySelector('section[aria-label="Investigation metadata"] summary');
  return {
    vw, vh,
    docScrollWidth: doc.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    mainScrollWidth: main.scrollWidth,
    mainClientWidth: main.clientWidth,
    wrapper: box(wrapper),
    reportBody: box(reportBody),
    riskSection: { ...box(riskSection), padding: getComputedStyle(riskSection).paddingLeft },
    riskParts, riskOverlaps, riskInside,
    artifact: { ...box(artifact), scrollWidth: artifact?.scrollWidth ?? 0, clientWidth: artifact?.clientWidth ?? 0, whiteSpace: artifact ? getComputedStyle(artifact).whiteSpace : null },
    artifactCard: box(artifactCard),
    indicators: {
      tableDisplay: tableWrap ? getComputedStyle(tableWrap).display : null,
      tableVisible,
      mobileDisplay: mobileList ? getComputedStyle(mobileList).display : null,
      mobileVisible,
      tableScrollOk: tableWrap ? tableWrap.scrollWidth <= tableWrap.clientWidth + 1 : null,
      tableBox: box(tableWrap),
      mobileBox: box(mobileList),
      mobileCards: Array.from(main.querySelectorAll('#indicators-mobile-list > li')).map(box),
    },
    grid: {
      display: whyGrid ? getComputedStyle(whyGrid).display : null,
      columns: whyGrid ? getComputedStyle(whyGrid).gridTemplateColumns : null,
      why: whyBox,
      rec: recBox,
    },
    toolbar: Array.from(main.querySelectorAll('header button')).map((b) => ({ id: b.id, text: b.innerText.trim(), ...box(b) })),
    interactive: interactive.map((el) => ({
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      label: (el.getAttribute('aria-label') || el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 34),
      w: Math.round(el.getBoundingClientRect().width),
      h: Math.round(el.getBoundingClientRect().height),
    })),
    offenderCount: offenders.length,
    offenders: offenders.slice(0, 8),
    overlapPairs,
    clippedText,
    summary: summary ? { ...box(summary), scrollWidth: summary.scrollWidth, clientWidth: summary.clientWidth } : null,
    menuButton: (() => { const b = document.querySelector('button[aria-label="Open navigation"]'); return b ? { ...box(b), display: getComputedStyle(b).display } : null; })(),
    aside: box(document.querySelector('#app-sidebar')),
    topbar: box(document.querySelector('header.sticky')),
  };
})()`;

const RESULT_A11Y_EXPR = `(() => {
  const main = document.querySelector('main');
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
  const dupIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  const headings = Array.from(main.querySelectorAll('h1, h2, h3, h4')).filter(visible).map((h) => ({ tag: h.tagName, text: txt(h) }));
  const controls = Array.from(document.querySelectorAll('main button, main a[href], main summary')).filter(visible);
  const unnamed = controls.filter((el) => !(el.getAttribute('aria-label') || el.getAttribute('title') || txt(el))).map((el) => el.tagName + '#' + el.id);
  const sections = Array.from(main.querySelectorAll('section')).filter(visible).map((s) => ({
    ariaLabel: s.getAttribute('aria-label'),
    labelledby: s.getAttribute('aria-labelledby'),
    labelledbyIsHeading: s.getAttribute('aria-labelledby') ? ['H1', 'H2', 'H3'].includes(document.getElementById(s.getAttribute('aria-labelledby'))?.tagName ?? '') : null,
  }));
  const table = main.querySelector('#indicators-table-wrap table');
  const tableVisible = table && visible(table);
  const tableInfo = tableVisible ? {
    caption: txt(table.querySelector('caption')),
    thScopes: Array.from(table.querySelectorAll('thead th')).map((th) => th.getAttribute('scope')),
    colCount: table.querySelectorAll('thead th').length,
  } : null;
  const mobileList = main.querySelector('#indicators-mobile-list');
  const mobileVisible = mobileList && visible(mobileList);
  const demoNotice = main.querySelector('#results-demo-notice');
  const riskSection = main.querySelector('section[aria-label="Risk assessment summary"]');
  const riskBadgeInside = riskSection ? riskSection.contains(main.querySelector('#risk-badge')) : false;
  const hiddenFocusable = Array.from(main.querySelectorAll('[hidden] button, [hidden] a[href], [hidden] input, [hidden] summary')).length;
  return {
    lang: document.documentElement.lang,
    h1Count: main.querySelectorAll('h1').length,
    h1: txt(main.querySelector('h1')),
    headings,
    h2s: headings.filter((h) => h.tag === 'H2').map((h) => h.text),
    h3s: headings.filter((h) => h.tag === 'H3').map((h) => h.text),
    unnamed,
    dupIds,
    sections,
    tableVisible,
    tableInfo,
    mobileVisible,
    mobileListLabel: mobileList?.getAttribute('aria-label') ?? null,
    demoNoticeRole: demoNotice?.getAttribute('role') ?? null,
    demoNoticePresent: Boolean(demoNotice),
    riskBadgeInside,
    riskSectionAriaLabel: riskSection?.getAttribute('aria-label') ?? null,
    hiddenFocusable,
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
      'Shell placeholder', 'Investigation queued', 'queued in isolated sandbox', 'sandbox', 'isolated retrieval',
      'active phishing feed', 'Anti-Phishing', 'PAT-8821', 'SIG-3104', 'ScamSaathi Advisory PAT', 'corroborated',
      'AI analyzed', 'model analyzed', 'AI model', 'Verified Feed', 'Community Queue', 'DNS/WHOIS', '1.8s elapsed',
      'Preview result states', 'No Intel', 'Updated 18m', 'Updated 25m', 'Updated 1h', 'anonymized user submissions'
    ];
    const badHits = badPhrases.filter((s) => text.toLowerCase().includes(s.toLowerCase()));
    const aiHits = [/\\bAI\\b/, /\\bLLM\\b/, /\\bGPT\\b/, /machine learning/i].filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const devSwitcher = Boolean(document.querySelector('[aria-label="Preview result states"], [data-result-state]'));
    return {
      forbiddenHits,
      badHits,
      aiHits,
      devSwitcher,
      hasDemoChip: text.includes('Demonstration Data'),
      hasDemoNotice: text.includes('Demonstration preview.'),
      hasSyntheticWord: /synthetic/i.test(text),
    };
  })()`);
}

async function activeSnapshot() {
  return evalValue(SNAPSHOT_RESULT);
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

async function auditResultViewport(label, width, height, expectedMode = FLOW_PROFILES.url) {
  const layout = await evalValue(RESULT_LAYOUT_EXPR);
  const a11y = await evalValue(RESULT_A11Y_EXPR);
  const risk = await riskScan();
  const interactiveSmall = layout.interactive.filter((t) => t.h < 44 || t.w < 44);
  const docOk =
    layout.docScrollWidth <= layout.vw &&
    layout.bodyScrollWidth <= layout.vw &&
    layout.mainScrollWidth <= layout.mainClientWidth + 1 &&
    layout.offenderCount === 0 &&
    layout.overlapPairs.length === 0 &&
    layout.clippedText.length === 0 &&
    layout.riskOverlaps.length === 0 &&
    layout.riskInside &&
    layout.artifact.scrollWidth <= layout.artifact.clientWidth + 1 &&
    layout.riskSection.padding === '24px' &&
    (layout.summary ? layout.summary.scrollWidth <= layout.summary.clientWidth + 1 : true);
  record(
    `${label}: no horizontal overflow, clipped cards/text, or overlapping badges/controls`,
    docOk,
    {
      vw: layout.vw,
      vh: layout.vh,
      docScrollWidth: layout.docScrollWidth,
      bodyScrollWidth: layout.bodyScrollWidth,
      mainScrollWidth: layout.mainScrollWidth,
      mainClientWidth: layout.mainClientWidth,
      wrapper: layout.wrapper,
      reportBody: layout.reportBody,
      riskSection: layout.riskSection,
      riskParts: layout.riskParts,
      riskOverlaps: layout.riskOverlaps,
      riskInside: layout.riskInside,
      artifact: layout.artifact,
      artifactCard: layout.artifactCard,
      offenderCount: layout.offenderCount,
      offenders: layout.offenders,
      overlapPairs: layout.overlapPairs,
      clippedText: layout.clippedText,
      summary: layout.summary,
    },
  );
  record(
    `${label}: risk, terminology, and honesty scan clean (approved classification only, synthetic labels visible, no invented sources or real-analysis claims)`,
    risk.forbiddenHits.length === 0 &&
      risk.badHits.length === 0 &&
      risk.aiHits.length === 0 &&
      !risk.devSwitcher &&
      risk.hasDemoChip &&
      risk.hasDemoNotice &&
      risk.hasSyntheticWord,
    risk,
  );
  const expectedMobileH3Count = 4 + expectedMode.count;
  const whyH3s = a11y.h3s.filter((text) => WHY_HEADINGS.includes(text));
  const otherH3s = a11y.h3s.filter((text) => !WHY_HEADINGS.includes(text));
  const headingsOk =
    a11y.h1Count === 1 &&
    a11y.h1 === 'Investigation Results' &&
    a11y.h2s.join('|') === H2_ORDER.join('|') &&
    whyH3s.join('|') === WHY_HEADINGS.join('|') &&
    (width < 640 ? otherH3s.length === expectedMode.count : otherH3s.length === 0);
  const h3Ok =
    width < 640
      ? a11y.h3s.length === expectedMobileH3Count
      : a11y.h3s.length === 4;
  const sectionsOk =
    a11y.sections.length === 7 &&
    a11y.sections.every((s) => Boolean(s.ariaLabel) || Boolean(s.labelledby)) &&
    a11y.riskSectionAriaLabel === 'Risk assessment summary' &&
    a11y.riskBadgeInside &&
    a11y.breadcrumbNav &&
    a11y.sidebarNav;
  const tableOk =
    width < 640
      ? !a11y.tableVisible && a11y.mobileVisible && Boolean(a11y.mobileListLabel)
      : a11y.tableVisible && Boolean(a11y.tableInfo?.caption) && a11y.tableInfo.colCount === 4 && a11y.tableInfo.thScopes.every((s) => s === 'col');
  record(
    `${label}: accessibility structure (single h1, heading hierarchy, labelled sections, named controls, table/card semantics, unique ids)`,
    a11y.lang === 'en' &&
      headingsOk &&
      h3Ok &&
      sectionsOk &&
      tableOk &&
      a11y.unnamed.length === 0 &&
      a11y.dupIds.length === 0 &&
      a11y.imagesWithoutAlt === 0 &&
      a11y.demoNoticeRole === 'note' &&
      a11y.hiddenFocusable === 0,
    {
      h1: a11y.h1,
      h1Count: a11y.h1Count,
      h2s: a11y.h2s,
      h3s: a11y.h3s,
      unnamed: a11y.unnamed,
      dupIds: a11y.dupIds,
      sections: a11y.sections,
      tableVisible: a11y.tableVisible,
      tableInfo: a11y.tableInfo,
      mobileVisible: a11y.mobileVisible,
      mobileListLabel: a11y.mobileListLabel,
      demoNoticeRole: a11y.demoNoticeRole,
      hiddenFocusable: a11y.hiddenFocusable,
    },
  );
  return { layout, a11y, risk, interactiveSmall };
}

function checkProfileFlow(spec, run, risk, overflow) {
  const s = run.snapshot;
  const profile = FLOW_PROFILES[spec.mode];
  const stateOk =
    s.stateUsr?.investigationId === run.id &&
    s.stateUsr?.artifact === spec.artifact &&
    s.stateUsr?.artifactMode === spec.mode &&
    s.stateUsr?.syntheticDemo === true &&
    (spec.expectedContext
      ? s.stateUsr?.context === spec.expectedContext
      : !('context' in (s.stateUsr ?? {}))) &&
    (spec.expectedAttachments
      ? Array.isArray(s.stateUsr?.attachments) && s.stateUsr.attachments.length === spec.expectedAttachments
      : true);
  const loadingOk =
    run.loading.label === 'Analyzing artifact...' &&
    run.loading.disabled === true &&
    run.loading.pathname === '/investigations/new';
  const headerOk =
    s.h1s.length === 1 &&
    s.h1s[0] === 'Investigation Results' &&
    s.title === 'Investigation Results — ScamSaathi' &&
    /^INV-DEMO-[A-Z0-9]+$/.test(run.id) &&
    s.idChip === run.id &&
    s.demoChip === 'Demonstration Data' &&
    s.headerStatus === 'Synthetic preview' &&
    s.crumbs.map((c) => c.text).join('|') === 'Overview|New Investigation|Investigation Results' &&
    s.crumbs[0].href === '/overview' &&
    s.crumbs[1].href === '/investigations/new' &&
    s.crumbs[2].current === true &&
    s.crumbs[2].href === null &&
    s.description ===
      'Review the evidence, risk indicators, and intelligence associated with this investigation.' &&
    s.metaStripText.includes('Demo timestamp: Dec 24, 2026 · 14:12 UTC') &&
    s.toolbarButtons.length === 4 &&
    s.toolbarButtons.map((b) => b.text).join('|') ===
      'Download Report|Copy Investigation ID|Save Investigation|Submit Community Report' &&
    s.toolbarButtons.every((b) => b.hasIcon) &&
    s.toolbarButtons[2].pressed === 'false';
  const artifactOk =
    s.artifact.present &&
    s.artifact.text === spec.artifact &&
    s.artifact.eyebrow === profile.eyebrow &&
    s.artifact.time.includes('Demo submission time: Dec 24, 2026 · 14:11 UTC') &&
    s.artifact.copyLabel === 'Copy' &&
    s.artifact.toggleLabel === 'Expand details' &&
    s.artifact.toggleExpanded === 'false' &&
    s.artifact.expandedHidden === true;
  const riskOk =
    s.risk.present &&
    s.risk.badge === profile.risk &&
    ALLOWED_RISK.includes(profile.risk) &&
    s.risk.strength === `Evidence strength: ${profile.strength}` &&
    s.risk.timestamp === 'Demo assessment time: Dec 24, 2026 · 14:12 UTC' &&
    s.risk.explanation.startsWith('Synthetic demonstration') &&
    s.risk.footer.includes('not a real finding') &&
    s.risk.footer.includes('safety') &&
    s.risk.footer.includes('fraud');
  const noticeOk =
    s.demoNotice.role === 'note' &&
    s.demoNotice.text.includes('Demonstration preview.') &&
    s.demoNotice.text.includes('synthetic sample content generated in the browser for interface preview') &&
    s.demoNotice.text.includes('Nothing was visited, uploaded, queried, verified, or analyzed') &&
    s.demoNotice.text.includes('nothing here is a real finding about the submitted artifact');
  const spyOk =
    run.spy.fetch === 0 &&
    run.spy.xhr === 0 &&
    run.spy.beacon === 0 &&
    run.spy.resourceAfter === run.spy.resourceBefore;
  const sectionsOk =
    s.sectionLabels.includes('Risk assessment summary') &&
    s.sectionLabels.includes('Investigated Artifact') &&
    s.sectionLabels.includes('Detected Warning Indicators') &&
    s.sectionLabels.includes('Threat Intelligence Matches') &&
    s.sectionLabels.includes('Why this assessment') &&
    s.sectionLabels.includes('Recommended next steps') &&
    s.sectionLabels.includes('Investigation metadata') &&
    !s.bodyText.includes('Shell placeholder');
  const riskClean =
    risk.forbiddenHits.length === 0 &&
    risk.badHits.length === 0 &&
    risk.aiHits.length === 0 &&
    !risk.devSwitcher &&
    risk.hasDemoChip &&
    risk.hasDemoNotice &&
    risk.hasSyntheticWord;
  const overflowOk = overflow.docScrollWidth <= overflow.vw && overflow.offenderCount === 0 && overflow.mainScrollWidth <= overflow.mainClientWidth + 1;
  return {
    headerOk, artifactOk, riskOk, noticeOk, spyOk, sectionsOk, riskClean, overflowOk, loadingOk, stateOk,
    detail: { id: run.id, loading: run.loading, headerOk, artifactOk, riskOk, noticeOk, spyOk, sectionsOk, riskClean, overflowOk, loadingOk, stateOk, state: s.stateUsr, risk: s.risk, riskScan: risk, overflow },
  };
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
  // 1. ROUTE PROTECTION, DEMO LOGIN, MISSING STATE AFTER REDIRECT
  // ============================================================
  await gotoPath('/investigations/results/INV-DEMO-NOAUTH');
  const unauth = await evalValue(
    `({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim(), hasSession: Boolean(localStorage.getItem(${JSON.stringify(SESSION_KEY)})), from: history.state?.usr?.from ?? null, hasResultsForm: Boolean(document.querySelector('#risk-badge')) })`,
  );
  record(
    'unauthenticated /investigations/results/:id redirects to /login (remembering the requested path) and does not render a report',
    unauth.pathname === '/login' &&
      unauth.h2 === 'Welcome back' &&
      !unauth.hasSession &&
      unauth.from === '/investigations/results/INV-DEMO-NOAUTH' &&
      !unauth.hasResultsForm,
    unauth,
  );

  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await waitPath('/investigations/results/INV-DEMO-NOAUTH');
  await waitFor(
    async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('main h1'))`)),
    6000,
    'results shell after login',
  );
  await sleep(320);
  const loginReturn = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, h2: Array.from(document.querySelectorAll('main h2')).map((h) => h.textContent.trim()), status: document.querySelector('#header-status-text')?.textContent.trim() ?? null, idChip: document.querySelector('#investigation-id-chip')?.textContent.trim() ?? null, demoChip: document.querySelector('#results-demo-chip')?.textContent.trim() ?? null, hasRisk: Boolean(document.querySelector('#risk-badge')), hasReport: Boolean(document.querySelector('#results-report-body')) })`);
  record(
    'demo login returns to the requested results URL; missing route state opens the clearly labelled unavailable state with no fabricated report',
    loginReturn.pathname === '/investigations/results/INV-DEMO-NOAUTH' &&
      loginReturn.h1 === 'Investigation Results' &&
      loginReturn.h2.join('|') === 'Investigation data unavailable' &&
      loginReturn.status === 'No data' &&
      loginReturn.idChip === 'INV-DEMO-NOAUTH' &&
      loginReturn.demoChip === 'Demonstration Data' &&
      !loginReturn.hasRisk &&
      !loginReturn.hasReport,
    loginReturn,
  );

  // Persist the same synthetic demo session so full-page reloads in later checks stay signed in.
  await seedSession();

  // ============================================================
  // 2. URL FLOW — NEW INVESTIGATION → RESULTS (DESKTOP 1440×900)
  // ============================================================
  await gotoFreshInvestigation();
  await setInputValue('#url-input', LONG_URL);
  await installNetworkSpy();
  await clickSelector('#investigate-btn');
  const urlLoading = await evalValue(`({ label: (document.querySelector('#investigate-btn')?.innerText || '').trim(), disabled: document.querySelector('#investigate-btn')?.disabled ?? null, pathname: location.pathname })`);
  await waitPathStartsWith('/investigations/results/', 6000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#results-report-body'))`)), 6000, 'URL result report');
  await sleep(360);
  const urlId = await evalValue(`location.pathname.split('/').pop()`);
  const urlSpy = await readNetworkSpy();
  const urlResult = await evalValue(SNAPSHOT_RESULT);
  const urlRiskScan = await riskScan();
  const urlOverflow = await quickOverflowScan();
  const urlFlowCheck = checkProfileFlow(
    { mode: 'url', artifact: LONG_URL },
    { loading: urlLoading, spy: urlSpy, id: urlId, snapshot: urlResult },
    urlRiskScan,
    urlOverflow,
  );

  record(
    'results (URL flow): loading → /investigations/results/:id, route state preserves ID/artifact/mode/syntheticDemo, header shows correct ID/type/status/demo labels, zero network requests',
    urlFlowCheck.loadingOk &&
      urlFlowCheck.stateOk &&
      urlFlowCheck.headerOk &&
      urlFlowCheck.spyOk &&
      urlFlowCheck.noticeOk &&
      urlFlowCheck.sectionsOk,
    {
      id: urlId,
      loading: urlLoading,
      spy: urlSpy,
      state: urlResult.stateUsr,
      header: { h1: urlResult.h1s, crumbs: urlResult.crumbs, idChip: urlResult.idChip, demoChip: urlResult.demoChip, status: urlResult.headerStatus, meta: urlResult.metaStripText, toolbar: urlResult.toolbarButtons },
      demoNotice: urlResult.demoNotice,
      flags: { loadingOk: urlFlowCheck.loadingOk, stateOk: urlFlowCheck.stateOk, headerOk: urlFlowCheck.headerOk, spyOk: urlFlowCheck.spyOk, noticeOk: urlFlowCheck.noticeOk, sectionsOk: urlFlowCheck.sectionsOk },
    },
  );

  record(
    'results (URL flow): long URL artifact is preserved exactly as submitted, with Stitch eyebrow/timestamp and Copy/Expand controls',
    urlFlowCheck.artifactOk,
    urlResult.artifact,
  );

  record(
    'results (URL flow): risk assessment shows approved High Risk classification, synthetic evidence strength, explanation, and safety/fraud disclaimer',
    urlFlowCheck.riskOk,
    urlResult.risk,
  );

  const urlIndicators = urlResult.indicators;
  const expectedUrlNames = [
    'Urgent payment request',
    'Lookalike domain pattern',
    'Credential request wording',
    'Unverified sender identity',
  ];
  const tableMatchesMobile =
    urlIndicators.tableRows.length === urlIndicators.mobileCards.length &&
    urlIndicators.tableRows.every((row, index) => {
      const card = urlIndicators.mobileCards[index];
      return (
        row.name === card.name &&
        row.evidence === card.evidence &&
        row.severity === card.severity &&
        row.explanation === card.explanation
      );
    });
  record(
    'results (URL flow): Detected Warning Indicators table has four labelled synthetic rows matching the mobile card data (Elevated ×3, Moderate ×1)',
    urlIndicators.heading === 'Detected Warning Indicators' &&
      urlIndicators.count === 'Synthetic demonstration · 4 indicators' &&
      urlIndicators.tableHeaders.join('|') === 'Indicator|Evidence|Severity|Explanation' &&
      urlIndicators.tableRows.length === 4 &&
      urlIndicators.tableRows.map((r) => r.name).join('|') === expectedUrlNames.join('|') &&
      urlIndicators.tableRows.map((r) => r.severity).join('|') === 'Elevated|Elevated|Elevated|Moderate' &&
      urlIndicators.tableRows.every((r) => allowedSeverity(r.severity) && r.evidence.length > 10 && r.explanation.length > 30) &&
      urlIndicators.caption === 'Synthetic demonstration indicators — not real findings' &&
      urlIndicators.mobileCards.length === 4 &&
      tableMatchesMobile,
    urlIndicators,
  );

  const intel = urlResult.intel;
  record(
    'results (URL flow): Threat Intelligence Matches keeps external, advisory, and unverified community lanes separate and names no invented source (all "not checked/not connected")',
    intel.heading === 'Threat Intelligence Matches' &&
      intel.helper.includes('Separate lanes') &&
      intel.helper.includes('never mixed with unverified community claims') &&
      intel.rows.length === 3 &&
      intel.rows.map((r) => r.badge).join('|') ===
        'External Verified Intelligence|Previously Reviewed Advisory|Unverified Community Claims' &&
      intel.rows.map((r) => r.title).join('|') ===
        'No external verification performed|No advisory references queried|No community claims connected' &&
      intel.rows.map((r) => r.status).join('|') === 'Not checked|Not checked|Not connected' &&
      intel.rows[0].description.includes('No external registry, feed, or advisory source was contacted, matched, or cited') &&
      intel.rows[2].badgeDashed &&
      intel.rows[2].rowClass.includes('bg-surface-elevated/40') &&
      !intel.rows[0].badgeDashed &&
      !intel.rows[1].badgeDashed &&
      intel.rows[2].description.includes('never treated as confirmed or as proof of fraud'),
    intel,
  );

  const urlWhy = urlResult.why;
  record(
    'results (URL flow): Why This Assessment separates Observed Facts, Analytical Observations (Synthetic), External Verified Intelligence, and Unverified Community Claims',
    urlWhy.heading === 'Why This Assessment?' &&
      urlWhy.cells.length === 4 &&
      urlWhy.cells.map((c) => c.heading).join('|') === WHY_HEADINGS.join('|') &&
      urlWhy.cells[0].body.includes('Submitted artifact type: URL.') &&
      urlWhy.cells[0].body.includes('The artifact is shown above exactly as entered.') &&
      urlWhy.cells[0].body.includes('No additional context was supplied.') &&
      urlWhy.cells[1].body.includes('Synthetic demonstration only: 4 illustrative indicators paired with the High Risk layout state.') &&
      urlWhy.cells[1].body.includes('No automated or human analysis was performed.') &&
      urlWhy.cells[2].body.includes('Not queried.') &&
      urlWhy.cells[2].body.includes('No external registry, feed, or advisory source was contacted or matched for this demonstration.') &&
      urlWhy.cells[3].body.includes('None connected.') &&
      urlWhy.cells[3].body.includes('never presented as confirmed or counted as proof of fraud.'),
    urlWhy,
  );

  const recSteps = urlResult.recommendations;
  const metaInitial = urlResult.metadata;
  record(
    'results (URL flow): Recommended Next Steps matches Stitch (5 items with hidden decorative icons); Investigation Metadata is a labelled collapsed disclosure with an h2 heading',
    recSteps.heading === 'Recommended Next Steps' &&
      recSteps.steps.length === 5 &&
      recSteps.steps.map((s) => s.text).join('|') === STEPS.join('|') &&
      recSteps.steps.every((s) => s.iconHidden === 'true') &&
      metaInitial.summaryHeading === 'Investigation Metadata' &&
      metaInitial.summaryHeadingTag === 'H2' &&
      metaInitial.open === false &&
      metaInitial.summaryText.includes('Investigation Metadata') &&
      metaInitial.summaryText.includes('Technical details') &&
      metaInitial.fields.length === 6,
    { recSteps, metaInitial },
  );

  record(
    'results (URL flow): trust and terminology scan passes (no forbidden risk labels, no invented sources/sandbox/AI claims, synthetic labels present, no prototype state switcher)',
    urlFlowCheck.riskClean,
    urlRiskScan,
  );

  // Desktop 1440×900 audit (layout, accessibility, trust scan)
  const desktopAudit = await auditResultViewport('desktop 1440×900', 1440, 900);
  const dLayout = desktopAudit.layout;
  const dButtons = dLayout.interactive.filter((el) => ['copy-artifact-btn', 'toggle-artifact-btn'].includes(el.id));
  record(
    'desktop 1440×900: 1280px wrapper, 4-column indicator table visible (cards hidden), Why This Assessment and Recommended Next Steps share a 12-column row, toolbar sits in one row',
    dLayout.wrapper.width === 1280 &&
      dLayout.riskSection.padding === '24px' &&
      dLayout.indicators.tableVisible &&
      !dLayout.indicators.mobileVisible &&
      dLayout.indicators.tableScrollOk &&
      dLayout.grid.display === 'grid' &&
      dLayout.grid.columns.split(' ').length === 12 &&
      dLayout.grid.why.top === dLayout.grid.rec.top &&
      dLayout.grid.why.width > dLayout.grid.rec.width &&
      dLayout.grid.why.right < dLayout.grid.rec.left &&
      dLayout.toolbar.length === 4 &&
      dLayout.toolbar.every((b) => b.top === dLayout.toolbar[0].top && b.height >= 36) &&
      dButtons.length === 2 &&
      dButtons.every((b) => b.h >= 32),
    {
      wrapper: dLayout.wrapper,
      riskSection: dLayout.riskSection,
      indicators: dLayout.indicators,
      grid: dLayout.grid,
      toolbar: dLayout.toolbar,
      artifactButtons: dButtons,
    },
  );

  // Required desktop screenshots + section captures
  await screenshot('results-desktop-1440.png', { full: true });
  await screenshot('results-full-page.png', { full: true });
  await screenshot('results-desktop-1440-viewport.png', { full: false });
  await screenshotElement('section[aria-label="Risk assessment summary"]', 'results-risk-assessment.png');
  await screenshotElement('section[aria-label="Investigated Artifact"]', 'results-evidence-section.png');
  await screenshotElement('section[aria-label="Detected Warning Indicators"]', 'results-warning-indicators.png');
  await screenshotElement('section[aria-label="Threat Intelligence Matches"]', 'results-threat-intelligence-lanes.png');
  await screenshotElement('section[aria-label="Why this assessment"]', 'results-evidence-lanes.png');

  // ============================================================
  // 3. RESPONSIVE AUDITS — TABLET 768×1024 & MOBILE 390×844
  // ============================================================
  await setViewport(768, 1024);
  await sleep(320);
  const tabletAudit = await auditResultViewport('tablet 768×1024', 768, 1024);
  const tLayout = tabletAudit.layout;
  record(
    'tablet 768×1024: 720px column with 4-column indicator table (no horizontal scroll), stacked Why/Recommended sections, no clipped toolbar/labels',
    tLayout.wrapper.width === 720 &&
      tLayout.riskSection.padding === '24px' &&
      tLayout.indicators.tableVisible &&
      !tLayout.indicators.mobileVisible &&
      tLayout.indicators.tableScrollOk &&
      tLayout.offenderCount === 0 &&
      tLayout.riskOverlaps.length === 0 &&
      tLayout.grid.rec.top > tLayout.grid.why.bottom &&
      tLayout.grid.why.width === tLayout.grid.rec.width &&
      tLayout.toolbar.every((b) => b.height >= 36) &&
      tLayout.interactive.filter((el) => ['copy-artifact-btn', 'toggle-artifact-btn'].includes(el.id)).every((el) => el.h >= 32),
    {
      wrapper: tLayout.wrapper,
      riskSection: tLayout.riskSection,
      indicators: tLayout.indicators,
      grid: tLayout.grid,
      riskParts: tLayout.riskParts,
      toolbar: tLayout.toolbar,
      interactiveHeights: tLayout.interactive.map((el) => ({ id: el.id, w: el.w, h: el.h })),
    },
  );
  await screenshot('results-tablet-768.png', { full: true });
  await screenshot('results-tablet-768-viewport.png', { full: false });

  await setViewport(390, 844);
  await sleep(320);
  const mobileAudit = await auditResultViewport('mobile 390×844', 390, 844);
  const mLayout = mobileAudit.layout;
  record(
    'mobile 390×844: 342px column; long URL wraps inside its card; Stitch table becomes four readable indicator cards (no clipped columns); Why/Recommended stack',
    mLayout.wrapper.width === 342 &&
      mLayout.riskSection.padding === '24px' &&
      !mLayout.indicators.tableVisible &&
      mLayout.indicators.mobileVisible &&
      mLayout.indicators.mobileCards.length === 4 &&
      mLayout.indicators.mobileCards.every((card) => card.left >= mLayout.wrapper.left - 1 && card.right <= mLayout.wrapper.right + 1) &&
      mLayout.artifact.right <= mLayout.artifactCard.right + 1 &&
      mLayout.artifact.scrollWidth <= mLayout.artifact.clientWidth + 1 &&
      mLayout.artifact.height > 40 &&
      mLayout.offenderCount === 0 &&
      mLayout.overlapPairs.length === 0 &&
      mLayout.riskOverlaps.length === 0 &&
      mLayout.grid.rec.top > mLayout.grid.why.bottom &&
      mLayout.grid.why.width === mLayout.grid.rec.width,
    {
      wrapper: mLayout.wrapper,
      riskSection: mLayout.riskSection,
      artifact: mLayout.artifact,
      artifactCard: mLayout.artifactCard,
      indicators: {
        tableVisible: mLayout.indicators.tableVisible,
        mobileVisible: mLayout.indicators.mobileVisible,
        mobileCards: mLayout.indicators.mobileCards,
      },
      grid: mLayout.grid,
      riskParts: mLayout.riskParts,
      toolbar: mLayout.toolbar,
    },
  );
  record(
    'mobile 390×844: every visible interactive control in the main column meets the 44×44px minimum touch target (including breadcrumb links, toolbar, Copy/Expand, metadata summary)',
    mLayout.interactive.length >= 9 &&
      mobileAudit.interactiveSmall.length === 0 &&
      mLayout.interactive.some((el) => el.tag === 'summary') &&
      mLayout.interactive.some((el) => el.id === 'copy-artifact-btn') &&
      mLayout.interactive.some((el) => el.id === 'download-report-btn'),
    { count: mLayout.interactive.length, smallTargets: mobileAudit.interactiveSmall, targets: mLayout.interactive },
  );
  await screenshot('results-mobile-390.png', { full: true });
  await screenshot('results-mobile-390-viewport.png', { full: false });

  // Mobile navigation drawer still works from the results screen; navigating away and Back restores the result.
  await clickSelector('button[aria-label="Open navigation"]');
  await sleep(320);
  const mobileDrawer = await evalValue(`(() => {
    const aside = document.querySelector('#app-sidebar');
    const links = Array.from(aside.querySelectorAll('a')).map((a) => { const r = a.getBoundingClientRect(); return { label: a.getAttribute('aria-label'), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), visible: r.width > 0 && r.height > 0 }; });
    return {
      open: aside.getAttribute('aria-hidden') !== 'true' && !aside.hasAttribute('inert'),
      expanded: document.querySelector('button[aria-label="Open navigation"]')?.getAttribute('aria-expanded'),
      links,
      bodyOverflow: document.body.style.overflow,
    };
  })()`);
  await clickSelector('#app-sidebar a[aria-label="New Investigation"]');
  await waitPath('/investigations/new');
  const mobileNavAfter = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, drawerClosed: document.querySelector('#app-sidebar').getAttribute('aria-hidden') === 'true' && document.querySelector('#app-sidebar').hasAttribute('inert'), bodyOverflow: document.body.style.overflow })`);
  await evalValue('history.back()');
  await waitPathStartsWith('/investigations/results/', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#results-report-body') && document.querySelector('#artifact-value'))`)), 6000, 'restored result after back');
  await sleep(320);
  const restoredMobile = await evalValue(`({ pathname: location.pathname, artifact: document.querySelector('#artifact-value')?.textContent ?? null, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  record(
    'mobile 390×844: off-canvas navigation remains functional from results (44px links, body scroll lock, closes on navigate) and history Back restores the synthetic result',
    mobileDrawer.open &&
      mobileDrawer.expanded === 'true' &&
      mobileDrawer.links.length === 10 &&
      mobileDrawer.links.every((l) => l.visible && l.h >= 44 && l.left >= 0 && l.right <= 390) &&
      mobileDrawer.bodyOverflow === 'hidden' &&
      mobileNavAfter.pathname === '/investigations/new' &&
      mobileNavAfter.h1 === 'New Investigation' &&
      mobileNavAfter.drawerClosed &&
      mobileNavAfter.bodyOverflow === '' &&
      restoredMobile.pathname.startsWith('/investigations/results/') &&
      restoredMobile.h1 === 'Investigation Results' &&
      restoredMobile.artifact === LONG_URL,
    { mobileDrawer, mobileNavAfter, restoredMobile },
  );

  await setViewport(1440, 900);
  await sleep(360);

  // ============================================================
  // 4. ACTIONS, ARTIFACT DETAILS, METADATA, COMMUNITY MODAL, KEYBOARD
  // ============================================================
  await installNetworkSpy();
  await evalValue(`(() => {
    window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => { window.__copied.push(text); } },
    });
    return true;
  })()`);

  const toastTexts = () =>
    evalValue(`Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()).filter(Boolean)`);

  // Copy artifact
  await clickSelector('#copy-artifact-btn');
  await sleep(200);
  const copyArtifact = await evalValue(`({ copied: window.__copied.slice(), toasts: Array.from(document.querySelectorAll('[role="status"]')).map((el) => el.textContent.trim()) })`);

  // Expand details via click
  await clickSelector('#toggle-artifact-btn');
  await sleep(200);
  const expanded = await evalValue(SNAPSHOT_RESULT);
  await screenshotElement('section[aria-label="Investigated Artifact"]', 'results-artifact-expanded.png');
  await clickSelector('#toggle-artifact-btn');
  await sleep(200);
  const collapsed = await evalValue(`({ expanded: document.querySelector('#toggle-artifact-btn')?.getAttribute('aria-expanded'), hidden: document.querySelector('#artifact-expanded')?.hidden, label: document.querySelector('#toggle-artifact-btn')?.innerText.trim() })`);

  // Copy investigation ID
  await clickSelector('#copy-id-btn');
  await sleep(200);
  const copyId = await evalValue(`({ copied: window.__copied.slice(), toasts: Array.from(document.querySelectorAll('[role="status"]')).map((el) => el.textContent.trim()) })`);

  // Download report (honest unavailability toast; no download event)
  await clickSelector('#download-report-btn');
  await sleep(220);
  const downloadState = await evalValue(`({ toasts: Array.from(document.querySelectorAll('[role="status"]')).map((el) => el.textContent.trim()), downloadEvents: ${JSON.stringify(downloadEvents.length)} })`);

  // Save toggle via click
  await clickSelector('#save-inv-btn');
  await sleep(200);
  const savedState = await evalValue(`({ pressed: document.querySelector('#save-inv-btn')?.getAttribute('aria-pressed'), label: document.querySelector('#save-inv-btn')?.innerText.trim(), toasts: Array.from(document.querySelectorAll('[role="status"]')).map((el) => el.textContent.trim()) })`);
  await clickSelector('#save-inv-btn');
  await sleep(200);
  const unsavedState = await evalValue(`({ pressed: document.querySelector('#save-inv-btn')?.getAttribute('aria-pressed'), label: document.querySelector('#save-inv-btn')?.innerText.trim(), toasts: Array.from(document.querySelectorAll('[role="status"]')).map((el) => el.textContent.trim()) })`);

  record(
    'results actions: Copy artifact and Copy Investigation ID copy the exact values, Download Report stays an honest demo without generating a file, and Save toggles locally with truthful labels/toasts',
    copyArtifact.copied.includes(LONG_URL) &&
      copyArtifact.toasts.some((t) => t.includes('Copied artifact to clipboard.')) &&
      copyId.copied.includes(urlId) &&
      copyId.toasts.some((t) => t.includes('Copied investigation ID to clipboard.')) &&
      downloadState.toasts.some((t) => t.includes('report export is unavailable, so no file was downloaded')) &&
      downloadEvents.length === 0 &&
      savedState.pressed === 'true' &&
      savedState.label === 'Saved (Demo)' &&
      savedState.toasts.some((t) => t.includes('Saved to this demonstration preview only. Nothing is stored on a server.')) &&
      unsavedState.pressed === 'false' &&
      unsavedState.label === 'Save Investigation' &&
      unsavedState.toasts.some((t) => t.includes('Removed from saved items in this preview.')),
    { copyArtifact, copyId, downloadState, savedState, unsavedState, downloadEvents },
  );

  record(
    'investigated artifact details: Expand details reveals observed type/context and "not performed" verification unambiguously, without masking, defanging, or claiming a lookup',
    expanded.artifact.toggleExpanded === 'true' &&
      expanded.artifact.toggleLabel === 'Collapse details' &&
      expanded.artifact.expandedHidden === false &&
      expanded.artifact.expandedFields.length === 3 &&
      expanded.artifact.expandedFields.map((f) => f.label).join('|') ===
        'Artifact Type|Submission Context|External Verification' &&
      expanded.artifact.expandedFields[0].value === 'URL (HTTPS)' &&
      expanded.artifact.expandedFields[1].value === 'None supplied' &&
      expanded.artifact.expandedFields[2].value === 'Not performed — demonstration preview' &&
      expanded.artifact.text === LONG_URL &&
      collapsed.expanded === 'false' &&
      collapsed.hidden === true &&
      collapsed.label === 'Expand details',
    { expanded: expanded.artifact, collapsed },
  );

  // Keyboard: Tab from Copy ID to Save Investigation with visible focus ring; Enter activates Save.
  await evalValue(`document.querySelector('#copy-id-btn').focus()`);
  await pressKey('Tab', 'Tab', 9);
  const kbFocus = await evalValue(`(() => {
    const el = document.activeElement;
    const cs = getComputedStyle(el);
    return { id: el?.id ?? null, boxShadow: cs.boxShadow, outlineStyle: cs.outlineStyle };
  })()`);
  await pressEnter();
  await sleep(200);
  const kbSaveOn = await evalValue(`({ pressed: document.querySelector('#save-inv-btn')?.getAttribute('aria-pressed'), activeId: document.activeElement?.id ?? null })`);
  await pressEnter();
  await sleep(200);
  const kbSaveOff = await evalValue(`({ pressed: document.querySelector('#save-inv-btn')?.getAttribute('aria-pressed'), activeId: document.activeElement?.id ?? null })`);

  // Keyboard: Enter toggles artifact details button
  await evalValue(`document.querySelector('#toggle-artifact-btn').focus()`);
  await pressEnter();
  await sleep(200);
  const kbExpandOn = await evalValue(`({ expanded: document.querySelector('#toggle-artifact-btn')?.getAttribute('aria-expanded'), hidden: document.querySelector('#artifact-expanded')?.hidden })`);
  await pressEnter();
  await sleep(200);
  const kbExpandOff = await evalValue(`({ expanded: document.querySelector('#toggle-artifact-btn')?.getAttribute('aria-expanded'), hidden: document.querySelector('#artifact-expanded')?.hidden })`);
  const kbFocusVisible = kbFocus.boxShadow !== 'none' || kbFocus.outlineStyle !== 'none';
  record(
    'keyboard: Tab moves between header toolbar buttons with a visible focus indicator, and Enter activates Save Investigation and Expand details',
    kbFocus.id === 'save-inv-btn' &&
      kbFocusVisible &&
      kbSaveOn.pressed === 'true' &&
      kbSaveOn.activeId === 'save-inv-btn' &&
      kbSaveOff.pressed === 'false' &&
      kbExpandOn.expanded === 'true' &&
      kbExpandOn.hidden === false &&
      kbExpandOff.expanded === 'false' &&
      kbExpandOff.hidden === true,
    { kbFocus, kbFocusVisible, kbSaveOn, kbSaveOff, kbExpandOn, kbExpandOff },
  );

  // Let toast notifications dismiss before capturing the metadata and modal screenshots cleanly.
  await sleep(3300);

  // Investigation Metadata disclosure: click + keyboard + field values
  await clickSelector('section[aria-label="Investigation metadata"] summary');
  await sleep(220);
  const metaOpen = await evalValue(SNAPSHOT_RESULT);
  await screenshotElement('section[aria-label="Investigation metadata"]', 'results-metadata-expanded.png');
  await evalValue(`(document.querySelector('section[aria-label="Investigation metadata"] details').open = false, true)`);
  await evalValue(`document.querySelector('section[aria-label="Investigation metadata"] summary').focus()`);
  await pressEnter();
  await sleep(220);
  const metaKbOpen = await evalValue(`document.querySelector('section[aria-label="Investigation metadata"] details').open`);
  await pressEnter();
  await sleep(220);
  const metaKbClosed = await evalValue(`document.querySelector('section[aria-label="Investigation metadata"] details').open`);
  const metaFields = metaOpen.metadata.fields;
  record(
    'investigation metadata disclosure: native details/summary opens by click and Enter, exposes six honest technical fields (demo preview, no queries, not analyzed, no processing)',
    metaOpen.metadata.open === true &&
      metaFields.length === 6 &&
      metaFields.map((f) => f.label).join('|') === META_LABELS.join('|') &&
      metaFields[0].value === urlId &&
      metaFields[1].value === 'URL' &&
      metaFields[2].value === 'Demonstration preview only' &&
      metaFields[3].value === 'None queried — observed facts plus synthetic demonstration content' &&
      metaFields[4].value.includes('Not analyzed — demo reference time Dec 24, 2026 · 14:12:08 UTC') &&
      metaFields[5].value === 'No processing performed — frontend demonstration fixture (Demo)' &&
      metaKbOpen === true &&
      metaKbClosed === false,
    { metaOpen: metaOpen.metadata, metaKbOpen, metaKbClosed },
  );

  await clickSelector('#submit-community-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 2500, 'community dialog');
  await sleep(220);
  const modalOpen = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const rect = dialog.getBoundingClientRect();
    const checkbox = dialog.querySelector('#confirm-redact-checkbox');
    const confirm = dialog.querySelector('#confirm-community-btn');
    const cancel = dialog.querySelector('#cancel-community-btn');
    const title = document.getElementById(dialog.getAttribute('aria-labelledby'));
    return {
      present: true,
      ariaModal: dialog.getAttribute('aria-modal'),
      title: title?.textContent.trim() ?? null,
      paragraphs: Array.from(dialog.querySelectorAll('p')).map((p) => p.textContent.trim()),
      checkboxChecked: checkbox?.checked ?? null,
      confirmDisabled: confirm?.disabled ?? null,
      cancelDisabled: cancel?.disabled ?? null,
      buttons: Array.from(dialog.querySelectorAll('button')).map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim()),
      checkboxLabelText: dialog.querySelector('label[for="confirm-redact-checkbox"]')?.innerText.replace(/\\s+/g, ' ').trim() ?? null,
      fitsViewport: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
      bodyOverflow: document.body.style.overflow,
      focusInside: dialog.contains(document.activeElement),
    };
  })()`);
  await screenshot('results-community-modal.png', { full: false });

  // Focus trap: tabbing repeatedly stays inside the dialog
  let trapOk = true;
  for (let i = 0; i < 6; i += 1) {
    await pressKey('Tab', 'Tab', 9);
    const inside = await evalValue(`Boolean(document.querySelector('[role="dialog"]')?.contains(document.activeElement))`);
    if (!inside) trapOk = false;
  }

  // Confirm is disabled until checked; clicking it while disabled must keep the dialog open.
  await clickSelector('#confirm-community-btn');
  await sleep(200);
  const afterDisabledConfirm = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), checked: Boolean(document.querySelector('#confirm-redact-checkbox')?.checked) })`);

  // Toggle the boxed checkbox via its label
  await clickSelector('label[for="confirm-redact-checkbox"]');
  await sleep(220);
  const afterCheck = await evalValue(`({ checked: document.querySelector('#confirm-redact-checkbox')?.checked ?? null, confirmDisabled: document.querySelector('#confirm-community-btn')?.disabled ?? null })`);
  await clickSelector('#confirm-community-btn');
  await sleep(260);
  const afterConfirm = await evalValue(`({
    dialog: Boolean(document.querySelector('[role="dialog"]')),
    focusOnTrigger: document.activeElement?.id === 'submit-community-btn',
    bodyOverflow: document.body.style.overflow,
    toasts: Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()),
  })`);

  // Reopen → Cancel closes and restores focus
  await clickSelector('#submit-community-btn');
  await sleep(260);
  await clickSelector('#cancel-community-btn');
  await sleep(240);
  const afterCancel = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusOnTrigger: document.activeElement?.id === 'submit-community-btn', bodyOverflow: document.body.style.overflow })`);

  // Reopen → Escape closes and restores focus
  await clickSelector('#submit-community-btn');
  await sleep(260);
  await pressKey('Escape', 'Escape', 27);
  await sleep(200);
  const afterEscape = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusOnTrigger: document.activeElement?.id === 'submit-community-btn', bodyOverflow: document.body.style.overflow })`);

  record(
    'community report modal: Stitch confirmation dialog with Unverified copy + demo note, checkbox gates Confirm, focus trap works, Confirm/Cancel/Escape close it honestly and restore focus',
    modalOpen.ariaModal === 'true' &&
      modalOpen.title === 'Submit Community Report' &&
      modalOpen.paragraphs.some((p) => p.includes('marked Unverified until reviewed')) &&
      modalOpen.paragraphs.some((p) => p.includes('Demonstration preview: no report will be sent, stored, or published from this screen.')) &&
      modalOpen.checkboxLabelText?.includes('I confirm personal information has been removed and I want to submit this anonymized report.') &&
      modalOpen.checkboxChecked === false &&
      modalOpen.confirmDisabled === true &&
      modalOpen.buttons.includes('Cancel') &&
      modalOpen.buttons.includes('Confirm Submission') &&
      modalOpen.fitsViewport &&
      modalOpen.bodyOverflow === 'hidden' &&
      modalOpen.focusInside &&
      trapOk &&
      afterDisabledConfirm.dialog === true &&
      afterDisabledConfirm.checked === false &&
      afterCheck.checked === true &&
      afterCheck.confirmDisabled === false &&
      afterConfirm.dialog === false &&
      afterConfirm.focusOnTrigger &&
      afterConfirm.bodyOverflow === '' &&
      afterConfirm.toasts.some((t) => t.includes('Demonstration preview only — no community report was submitted or shared.')) &&
      afterCancel.dialog === false &&
      afterCancel.focusOnTrigger &&
      afterCancel.bodyOverflow === '' &&
      afterEscape.dialog === false &&
      afterEscape.focusOnTrigger &&
      afterEscape.bodyOverflow === '',
    { modalOpen, trapOk, afterDisabledConfirm, afterCheck, afterConfirm, afterCancel, afterEscape },
  );

  const actionsSpy = await readNetworkSpy();
  record(
    'results actions runtime: zero fetch/XHR/beacon calls, no new resource requests, and no download events during all toolbar, modal, and disclosure interactions',
    actionsSpy.fetch === 0 &&
      actionsSpy.xhr === 0 &&
      actionsSpy.beacon === 0 &&
      actionsSpy.resourceAfter === actionsSpy.resourceBefore &&
      downloadEvents.length === 0,
    { actionsSpy, downloadEvents },
  );

  // ============================================================
  // 5. NAVIGATION — SIDEBAR HISTORY, BREADCRUMBS, HISTORY BACK
  // ============================================================
  await clickSelector('#app-sidebar a[aria-label="Investigation History"]');
  await waitPath('/investigation-history');
  const historyPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, body: document.querySelector('main').innerText.replace(/\\s+/g, ' ').trim() })`);
  await evalValue('history.back()');
  await waitPathStartsWith('/investigations/results/', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#results-report-body') && document.querySelector('#artifact-value'))`)), 6000, 'result restored from history');
  await sleep(300);
  const restoredFromHistory = await evalValue(`({ pathname: location.pathname, artifact: document.querySelector('#artifact-value')?.textContent ?? null, status: document.querySelector('#header-status-text')?.textContent.trim() ?? null, idChip: document.querySelector('#investigation-id-chip')?.textContent.trim() ?? null })`);

  await clickText('main nav[aria-label="Breadcrumb"] a', 'Overview', true);
  await waitPath('/overview');
  const overviewPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  await evalValue('history.back()');
  await waitPathStartsWith('/investigations/results/', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#results-report-body') && document.querySelector('#artifact-value'))`)), 6000, 'result restored after overview');
  await sleep(300);
  const restoredAfterOverview = await evalValue(`({ pathname: location.pathname, artifact: document.querySelector('#artifact-value')?.textContent ?? null })`);

  await clickText('main nav[aria-label="Breadcrumb"] a', 'New Investigation', true);
  await waitPath('/investigations/new');
  const newInvestigationPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, urlValue: document.querySelector('#url-input')?.value ?? null, banner: Boolean(document.querySelector('#demo-context-banner')) })`);

  record(
    'navigation: Investigation History sidebar route and Overview/New Investigation breadcrumbs work; browser Back restores the result with its synthetic state intact',
    historyPage.pathname === '/investigation-history' &&
      historyPage.h1 === 'Investigation History' &&
      historyPage.body.includes('synthetic demonstration data') &&
      restoredFromHistory.pathname.startsWith('/investigations/results/') &&
      restoredFromHistory.artifact === LONG_URL &&
      restoredFromHistory.status === 'Synthetic preview' &&
      restoredFromHistory.idChip === urlId &&
      overviewPage.pathname === '/overview' &&
      overviewPage.h1 === 'Overview' &&
      restoredAfterOverview.pathname.startsWith('/investigations/results/') &&
      restoredAfterOverview.artifact === LONG_URL &&
      newInvestigationPage.pathname === '/investigations/new' &&
      newInvestigationPage.h1 === 'New Investigation' &&
      newInvestigationPage.urlValue === '' &&
      !newInvestigationPage.banner,
    { historyPage, restoredFromHistory, overviewPage, restoredAfterOverview, newInvestigationPage },
  );

  // ============================================================
  // 6. OTHER MODES — MESSAGE, PHONE NUMBER, EMAIL
  // ============================================================
  async function runResultFlow(spec) {
    await setViewport(1440, 900);
    await gotoFreshInvestigation();
    await clickText('main [role="tab"]', spec.tab, true);
    for (const [selector, value, eventType] of spec.fill) {
      await setFieldValue(selector, value, eventType);
    }
    if (spec.attachFile) await setFileInputFiles('#file-input', [spec.attachFile]);
    await installNetworkSpy();
    await clickSelector('#investigate-btn');
    const loading = await evalValue(`({ label: (document.querySelector('#investigate-btn')?.innerText || '').trim(), disabled: document.querySelector('#investigate-btn')?.disabled ?? null, pathname: location.pathname })`);
    await waitPathStartsWith('/investigations/results/', 6000);
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#results-report-body'))`)), 6000, `${spec.mode} result report`);
    await sleep(340);
    const snapshot = await evalValue(SNAPSHOT_RESULT);
    const spy = await readNetworkSpy();
    const risk = await riskScan();
    const overflow = await quickOverflowScan();
    const id = snapshot.pathname.split('/').pop();
    return { loading, snapshot, spy, risk, overflow, id };
  }

  // Message flow
  const messageRun = await runResultFlow({
    mode: 'message',
    tab: 'Message',
    fill: [['#message-input', MESSAGE_TEXT, 'input']],
  });
  const messageCheck = checkProfileFlow(
    { mode: 'message', artifact: MESSAGE_TEXT },
    messageRun,
    messageRun.risk,
    messageRun.overflow,
  );
  const messageSnapshot = messageRun.snapshot;
  record(
    'results (Message flow): preserves multiline message text verbatim (including leading/trailing spaces), correct ID/type, Suspicious classification, demo labels, zero network requests',
    messageCheck.loadingOk &&
      messageCheck.stateOk &&
      messageCheck.headerOk &&
      messageCheck.artifactOk &&
      messageCheck.riskOk &&
      messageCheck.noticeOk &&
      messageCheck.spyOk &&
      messageCheck.sectionsOk &&
      messageSnapshot.artifact.text === MESSAGE_TEXT &&
      messageSnapshot.risk.badge === 'Suspicious' &&
      messageCheck.overflowOk,
    { id: messageRun.id, flags: messageCheck.detail, artifactExact: messageSnapshot.artifact.text === MESSAGE_TEXT, risk: messageSnapshot.risk, overflow: messageRun.overflow },
  );
  const messageIndicators = messageSnapshot.indicators;
  record(
    'results (Message flow): three synthetic indicators, separated evidence lanes, recommendations, collapsed metadata, and clean trust scan',
    messageCheck.riskClean &&
      messageIndicators.count === 'Synthetic demonstration · 3 indicators' &&
      messageIndicators.tableRows.length === 3 &&
      messageIndicators.tableRows.map((r) => r.name).join('|') ===
        'Urgency and deadline pressure|Payment or link prompt|Unverified sender identity' &&
      messageIndicators.tableRows.map((r) => r.severity).join('|') === 'Elevated|Elevated|Moderate' &&
      messageIndicators.mobileCards.length === 3 &&
      messageSnapshot.intel.rows.length === 3 &&
      messageSnapshot.why.cells.length === 4 &&
      messageSnapshot.why.cells[0].body.includes('Submitted artifact type: Message.') &&
      messageSnapshot.why.cells[0].body.includes('No additional context was supplied.') &&
      messageSnapshot.why.cells[1].body.includes('Synthetic demonstration only: 3 illustrative indicators paired with the Suspicious layout state.') &&
      messageSnapshot.why.cells[2].body.includes('Not queried.') &&
      messageSnapshot.why.cells[3].body.includes('None connected.') &&
      messageSnapshot.recommendations.steps.length === 5 &&
      messageSnapshot.metadata.open === false &&
      messageCheck.riskClean,
    { id: messageRun.id, indicators: messageIndicators, why: messageSnapshot.why, intel: messageSnapshot.intel, risk: messageRun.risk },
  );
  await screenshot('results-message-mode.png', { full: true });

  // Phone Number flow — Inconclusive state (no indicators, empty state)
  const phoneRun = await runResultFlow({
    mode: 'phone',
    tab: 'Phone Number',
    fill: [
      ['#phone-country', '+91', 'change'],
      ['#phone-input', '98765 43210', 'input'],
      ['#phone-context', PHONE_CONTEXT, 'input'],
    ],
  });
  const phoneCheck = checkProfileFlow(
    { mode: 'phone', artifact: '+91 98765 43210', expectedContext: PHONE_CONTEXT },
    phoneRun,
    phoneRun.risk,
    phoneRun.overflow,
  );
  const phoneSnapshot = phoneRun.snapshot;
  const phoneIndicators = phoneSnapshot.indicators;
  record(
    'results (Phone Number flow): preserves +country-code artifact and context in state, shows Inconclusive (dashed badge), demo labels, and zero network requests',
    phoneCheck.loadingOk &&
      phoneCheck.stateOk &&
      phoneCheck.headerOk &&
      phoneCheck.artifactOk &&
      phoneCheck.riskOk &&
      phoneCheck.noticeOk &&
      phoneCheck.spyOk &&
      phoneCheck.sectionsOk &&
      phoneSnapshot.risk.badge === 'Inconclusive' &&
      phoneSnapshot.risk.strength === 'Evidence strength: Insufficient evidence (demo state)' &&
      phoneSnapshot.why.cells[0].body.includes('Context supplied: ' + PHONE_CONTEXT + '.') &&
      phoneCheck.overflowOk,
    { id: phoneRun.id, flags: phoneCheck.detail, risk: phoneSnapshot.risk, state: phoneSnapshot.stateUsr, whyObserved: phoneSnapshot.why.cells?.[0] },
  );
  record(
    'results (Phone Number flow): Inconclusive state renders the honest insufficient-indicators empty state (no rows/cards, no fabricated findings) with clean trust scan',
    phoneCheck.riskClean &&
      phoneIndicators.count === 'Synthetic demonstration · 0 indicators' &&
      phoneIndicators.tableRows.length === 0 &&
      phoneIndicators.mobileCards.length === 0 &&
      phoneIndicators.empty.includes('Insufficient illustrative indicators are included for this phone-number demonstration.') &&
      phoneIndicators.empty.includes('no artifact inspection was performed.') &&
      phoneSnapshot.why.cells[1].body.includes('Synthetic demonstration only: 0 illustrative indicators paired with the Inconclusive layout state.') &&
      phoneSnapshot.why.cells[2].body.includes('Not queried.') &&
      phoneSnapshot.why.cells[3].body.includes('None connected.') &&
      phoneCheck.riskClean,
    { id: phoneRun.id, indicators: phoneIndicators, why: phoneSnapshot.why, risk: phoneRun.risk },
  );
  await screenshot('results-phone-inconclusive.png', { full: true });

  // Email flow — Low Evidence of Risk + context + local attachment reference
  const emailRun = await runResultFlow({
    mode: 'email',
    tab: 'Email',
    fill: [
      ['#email-sender', 'support@example-verify.com', 'input'],
      ['#email-subject', EMAIL_SUBJECT, 'input'],
      ['#email-body', 'Please verify your account immediately at the link below.', 'input'],
    ],
    attachFile: FIXTURE_ATTACHMENT,
  });
  const emailCheck = checkProfileFlow(
    {
      mode: 'email',
      artifact: 'support@example-verify.com',
      expectedContext: EMAIL_SUBJECT,
      expectedAttachments: 1,
    },
    emailRun,
    emailRun.risk,
    emailRun.overflow,
  );
  const emailSnapshot = emailRun.snapshot;
  const emailIndicators = emailSnapshot.indicators;
  record(
    'results (Email flow): preserves sender artifact, subject context, and attachment reference in state; shows Low Evidence of Risk (approved vocabulary, not "Low Risk"), demo labels, zero network requests',
    emailCheck.loadingOk &&
      emailCheck.stateOk &&
      emailCheck.headerOk &&
      emailCheck.artifactOk &&
      emailCheck.riskOk &&
      emailCheck.noticeOk &&
      emailCheck.spyOk &&
      emailCheck.sectionsOk &&
      emailSnapshot.risk.badge === 'Low Evidence of Risk' &&
      emailSnapshot.why.cells[0].body.includes('Context supplied: ' + EMAIL_SUBJECT + '.') &&
      emailSnapshot.why.cells[0].body.includes('1 local attachment reference supplied (metadata only; not uploaded).') &&
      emailCheck.overflowOk,
    { id: emailRun.id, flags: emailCheck.detail, risk: emailSnapshot.risk, state: emailSnapshot.stateUsr, whyObserved: emailSnapshot.why.cells?.[0] },
  );
  record(
    'results (Email flow): one Moderate illustrative indicator, separated lanes, and clean trust scan',
    emailCheck.riskClean &&
      emailIndicators.count === 'Synthetic demonstration · 1 indicator' &&
      emailIndicators.tableRows.length === 1 &&
      emailIndicators.tableRows[0].name === 'Urgent account-warning subject' &&
      emailIndicators.tableRows[0].severity === 'Moderate' &&
      emailIndicators.mobileCards.length === 1 &&
      emailSnapshot.why.cells[1].body.includes('Synthetic demonstration only: 1 illustrative indicator paired with the Low Evidence of Risk layout state.') &&
      emailSnapshot.why.cells[2].body.includes('Not queried.') &&
      emailSnapshot.why.cells[3].body.includes('None connected.') &&
      emailCheck.riskClean,
    { id: emailRun.id, indicators: emailIndicators, why: emailSnapshot.why, risk: emailRun.risk },
  );
  await screenshot('results-email-low-evidence.png', { full: true });

  // ============================================================
  // 7. MISSING / INVALID ROUTE STATE
  // ============================================================
  await setViewport(1440, 900);
  freshCounter += 1;
  await gotoPath(`/investigations/results/INV-DEMO-MISSING?verify=7-${freshCounter}`);
  await sleep(300);
  const missing = await evalValue(SNAPSHOT_RESULT);
  const missingRisk = await riskScan();
  const missingOverflow = await quickOverflowScan();
  await screenshot('results-missing-state.png', { full: false });
  record(
    'missing route state: direct link renders the Stitch-style unavailable card with no risk classification, no fabricated report, and a working "Run New Investigation" link',
    missing.statusBanner === 'missing' &&
      missing.h1s.length === 1 &&
      missing.h1s[0] === 'Investigation Results' &&
      missing.idChip === 'INV-DEMO-MISSING' &&
      missing.demoChip === 'Demonstration Data' &&
      missing.headerStatus === 'No data' &&
      missing.missingHeading === 'Investigation data unavailable' &&
      missing.missingBody.includes('opened without valid demonstration submission data') &&
      missing.missingBody.includes('No analysis was performed.') &&
      missing.missingCta?.text === 'Run New Investigation' &&
      missing.missingCta?.href === '/investigations/new' &&
      !missing.risk.present &&
      missing.sectionLabels.join('|') === 'Investigation data unavailable' &&
      missing.toolbarButtons.length === 0 &&
      missingRisk.forbiddenHits.length === 0 &&
      missingRisk.badHits.length === 0 &&
      missingRisk.aiHits.length === 0 &&
      !missingRisk.devSwitcher &&
      missingRisk.hasDemoChip &&
      missingOverflow.offenderCount === 0 &&
      missingOverflow.docScrollWidth <= missingOverflow.vw,
    { missing, missingRisk, missingOverflow },
  );

  await setViewport(390, 844);
  await sleep(320);
  const missingMobile = await evalValue(`(() => {
    const main = document.querySelector('main');
    const vw = innerWidth;
    const cta = main.querySelector('section[aria-label="Investigation data unavailable"] a');
    const r = cta?.getBoundingClientRect();
    const offenders = Array.from(main.querySelectorAll('*')).filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (b.right > vw + 0.5 || b.left < -0.5); }).length;
    return {
      wrapperWidth: Math.round(main.firstElementChild.getBoundingClientRect().width),
      docScrollWidth: document.documentElement.scrollWidth,
      vw,
      offenders,
      cta: r ? { w: Math.round(r.width), h: Math.round(r.height), text: cta.innerText.trim() } : null,
    };
  })()`);
  await screenshot('results-missing-state-mobile.png', { full: false });
  record(
    'missing route state (mobile 390×844): unavailable card fits the viewport with no overflow and a ≥44px Run New Investigation action',
    missingMobile.wrapperWidth === 342 &&
      missingMobile.docScrollWidth <= 390 &&
      missingMobile.offenders === 0 &&
      missingMobile.cta?.w >= 44 &&
      missingMobile.cta?.h >= 44 &&
      missingMobile.cta?.text === 'Run New Investigation',
    missingMobile,
  );
  await clickSelector('main section[aria-label="Investigation data unavailable"] a');
  await waitPath('/investigations/new');
  const ctaNav = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, urlValue: document.querySelector('#url-input')?.value ?? null })`);
  record(
    'missing route state: "Run New Investigation" navigates to /investigations/new with a clean empty form',
    ctaNav.pathname === '/investigations/new' && ctaNav.h1 === 'New Investigation' && ctaNav.urlValue === '',
    ctaNav,
  );

  // Malformed route state variants (reload keeps history.state.usr)
  async function resultWithState(routeId, usr) {
    await setViewport(1440, 900);
    freshCounter += 1;
    await gotoPath(`/investigations/results/${routeId}?verify=bad-${freshCounter}`);
    await evalValue(`(history.replaceState({ usr: ${JSON.stringify(usr)}, key: 'v7-${freshCounter}', idx: 0 }, '', ${JSON.stringify(`/investigations/results/${routeId}`)}), true)`);
    await send('Page.reload');
    await sleep(600);
    await waitFor(
      async () => await evalValue(`document.readyState === 'complete' && Boolean(document.querySelector('main h1'))`),
      15000,
      `reload ${routeId}`,
    );
    await sleep(450);
    return evalValue(SNAPSHOT_RESULT);
  }

  const badMode = await resultWithState('INV-DEMO-BADMODE', {
    artifact: 'https://example.com',
    artifactMode: 'bogus',
    syntheticDemo: true,
  });
  const notDemo = await resultWithState('INV-DEMO-NOTDEMO', {
    artifact: 'https://example.com',
    artifactMode: 'url',
    syntheticDemo: false,
  });
  const blankArtifact = await resultWithState('INV-DEMO-BLANK', {
    artifact: '   ',
    artifactMode: 'url',
    syntheticDemo: true,
  });
  const missingArtifact = await resultWithState('INV-DEMO-NOARTIFACT', {
    artifactMode: 'phone',
    syntheticDemo: true,
  });
  const malformedOk = [badMode, notDemo, blankArtifact, missingArtifact].every(
    (s) =>
      s.statusBanner === 'missing' &&
      s.missingHeading === 'Investigation data unavailable' &&
      s.headerStatus === 'No data' &&
      !s.risk.present &&
      s.toolbarButtons.length === 0 &&
      s.idChip.startsWith('INV-DEMO-'),
  );
  record(
    'invalid route state: unsupported mode, syntheticDemo=false, blank artifact, and missing artifact all open the unavailable state instead of fabricating a report or risk classification',
    malformedOk,
    {
      badMode: { id: badMode.idChip, heading: badMode.missingHeading, status: badMode.headerStatus, risk: badMode.risk.present },
      notDemo: { id: notDemo.idChip, heading: notDemo.missingHeading, status: notDemo.headerStatus, risk: notDemo.risk.present },
      blankArtifact: { id: blankArtifact.idChip, heading: blankArtifact.missingHeading, status: blankArtifact.headerStatus, risk: blankArtifact.risk.present },
      missingArtifact: { id: missingArtifact.idChip, heading: missingArtifact.missingHeading, status: missingArtifact.headerStatus, risk: missingArtifact.risk.present },
    },
  );

  // Investigation Detail remains the existing clearly labelled placeholder (out of Phase 07 scope)
  await gotoPath('/investigations/INV-DEMO-DETAIL');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('main h1'))`)), 6000, 'detail placeholder');
  const detailPlaceholder = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, body: document.querySelector('main').innerText.replace(/\\s+/g, ' ').trim() })`);
  record(
    'Investigation Detail route /investigations/:id remains the existing clearly labelled shell placeholder (not implemented in Phase 07)',
    detailPlaceholder.pathname === '/investigations/INV-DEMO-DETAIL' &&
      detailPlaceholder.h1 === 'Investigation Detail' &&
      detailPlaceholder.body.includes('Shell placeholder. Screen content will be implemented in a later phase.') &&
      detailPlaceholder.body.includes('All data in this build is synthetic demonstration data. No backend services are connected.'),
    detailPlaceholder,
  );

  // ============================================================
  // 8. PRODUCTION BUILD CHECK (vite preview on :4173)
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
    await gotoPath('/investigations/results/INV-DEMO-PROD', PROD_URL);
    const prodGuard = await evalValue(`({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null, from: history.state?.usr?.from ?? null })`);
    record(
      'production build: unauthenticated results URL redirects to /login remembering the path',
      prodGuard.pathname === '/login' &&
        prodGuard.h2 === 'Welcome back' &&
        prodGuard.from === '/investigations/results/INV-DEMO-PROD',
      prodGuard,
    );

    await setInputValue('#email', DEMO_EMAIL);
    await setInputValue('#password', DEMO_PASSWORD);
    await clickSelector('main button[type="submit"]');
    await waitPath('/investigations/results/INV-DEMO-PROD');
    await waitFor(
      async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('main h1'))`)),
      6000,
      'prod results shell',
    );
    await sleep(300);
    const prodMissing = await evalValue(`({ h1: document.querySelector('main h1')?.textContent.trim() ?? null, heading: Array.from(document.querySelectorAll('main h2')).map((h) => h.textContent.trim()).join('|'), status: document.querySelector('#header-status-text')?.textContent.trim() ?? null, hasReport: Boolean(document.querySelector('#results-report-body')) })`);
    record(
      'production build: demo login returns to the requested results URL and shows the unavailable state when no submission state exists',
      prodMissing.h1 === 'Investigation Results' &&
        prodMissing.heading === 'Investigation data unavailable' &&
        prodMissing.status === 'No data' &&
        !prodMissing.hasReport,
      prodMissing,
    );

    // Stay in the SPA session (login without "remember" is memory-only) and run a real submit in the built app.
    await clickSelector('#app-sidebar a[aria-label="New Investigation"]');
    await waitPath('/investigations/new');
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#investigate-btn'))`)), 6000, 'prod investigation form');
    await sleep(280);
    await setInputValue('#url-input', 'https://pay-verify-billing.net/invoice?ref=acct_1234567890');
    await installNetworkSpy();
    await clickSelector('#investigate-btn');
    const prodLoading = await evalValue(`({ label: (document.querySelector('#investigate-btn')?.innerText || '').trim(), disabled: document.querySelector('#investigate-btn')?.disabled ?? null, pathname: location.pathname })`);
    await waitPathStartsWith('/investigations/results/', 6000);
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#results-report-body'))`)), 6000, 'prod result report');
    await sleep(360);
    const prodId = await evalValue(`location.pathname.split('/').pop()`);
    const prodResult = await evalValue(SNAPSHOT_RESULT);
    const prodRisk = await riskScan();
    const prodOverflow = await quickOverflowScan();
    const prodSpy = await readNetworkSpy();
    const prodProfile = checkProfileFlow(
      { mode: 'url', artifact: 'https://pay-verify-billing.net/invoice?ref=acct_1234567890' },
      { loading: prodLoading, spy: prodSpy, id: prodId, snapshot: prodResult },
      prodRisk,
      prodOverflow,
    );
    record(
      'production build: full URL flow renders the built results screen with synthetic labels, approved High Risk classification, preserved artifact, separated evidence lanes, no dev state switcher, and zero network requests',
      prodProfile.loadingOk &&
        prodProfile.stateOk &&
        prodProfile.headerOk &&
        prodProfile.artifactOk &&
        prodProfile.riskOk &&
        prodProfile.noticeOk &&
        prodProfile.spyOk &&
        prodProfile.sectionsOk &&
        prodProfile.riskClean &&
        prodProfile.overflowOk &&
        prodResult.indicators.tableRows.length === 4 &&
        prodResult.intel.rows.length === 3 &&
        prodResult.why.cells.length === 4 &&
        !prodResult.bodyText.includes('Preview result states') &&
        !prodResult.bodyText.includes('No Intel'),
      {
        id: prodId,
        loading: prodLoading,
        flags: {
          loadingOk: prodProfile.loadingOk,
          stateOk: prodProfile.stateOk,
          headerOk: prodProfile.headerOk,
          artifactOk: prodProfile.artifactOk,
          riskOk: prodProfile.riskOk,
          noticeOk: prodProfile.noticeOk,
          spyOk: prodProfile.spyOk,
          sectionsOk: prodProfile.sectionsOk,
          riskClean: prodProfile.riskClean,
          overflowOk: prodProfile.overflowOk,
        },
        spy: prodSpy,
        risk: prodRisk,
        riskBadge: prodResult.risk.badge,
        artifact: prodResult.artifact.text,
        state: prodResult.stateUsr,
      },
    );
    await screenshot('results-production-preview.png', { full: true });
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

function allowedSeverity(value) {
  return value === 'Elevated' || value === 'Moderate';
}
