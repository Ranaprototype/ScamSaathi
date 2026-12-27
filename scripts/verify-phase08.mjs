import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE08_PROD_URL ?? 'http://localhost:4173';
const PORT = 9356;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase08');
const outDir = path.resolve('docs/verification/phase-08');

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

const ALLOWED_RISK = ['High Risk', 'Suspicious', 'Inconclusive', 'Low Evidence of Risk'];
const H2_ORDER = [
  'Submitted Evidence',
  'Investigation Findings',
  'Threat Intelligence References',
  'Activity Timeline',
  'Analyst Notes & Case Management',
  'Related Investigations',
];
const LANES = [
  'Observed Facts',
  'Analytical Observations (Synthetic)',
  'External Verified Intelligence',
  'Unverified Community Claims',
];

const CANONICAL_ID = 'INV-2026-0394';
const CANONICAL_ARTIFACT = 'https://parcel-fee-redelivery[.]com/track?ref=pkg_****41';

const RECORD_MATRIX = [
  {
    id: 'INV-2026-0418',
    risk: 'High Risk',
    artifact: 'pay-verify-billing[.]net',
    type: 'URL',
    findings: 3,
    status: 'Completed (Demo)',
    related: 0,
  },
  {
    id: 'INV-2026-0417',
    risk: 'Suspicious',
    artifact: '+1-800-555-0194',
    type: 'Phone Number',
    findings: 2,
    status: 'Requires Review (Demo)',
    related: 0,
  },
  {
    id: 'INV-2026-0415',
    risk: 'High Risk',
    artifact: 'support@parcel-fee-track[.]com',
    type: 'Email',
    findings: 3,
    status: 'Completed (Demo)',
    related: 0,
  },
  {
    id: 'INV-2026-0412',
    risk: 'Low Evidence of Risk',
    artifact: 'accounts.legit-bank[.]in',
    type: 'Domain',
    findings: 1,
    status: 'Completed (Demo)',
    related: 0,
  },
  {
    id: 'INV-2026-0361',
    risk: 'High Risk',
    artifact: 'https://parcel-fee-redelivery[.]com/track?ref=pkg_****09',
    type: 'URL',
    findings: 3,
    status: 'Completed (Demo)',
    related: 1,
  },
  {
    id: 'INV-2026-0318',
    risk: 'Suspicious',
    artifact: '+91-98200-****2',
    type: 'Phone Number',
    findings: 2,
    status: 'Completed (Demo)',
    related: 1,
  },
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

async function gotoDetail(id, base = APP_URL) {
  await gotoPath(`/investigations/${id}`, base);
  await waitFor(
    async () => await evalValue(`document.readyState === 'complete' && Boolean(document.querySelector('main h1'))`),
    8000,
    `detail ${id}`,
  );
  await sleep(300);
}

async function waitPath(pathname, timeout = 4000) {
  await waitFor(async () => (await evalValue('location.pathname')) === pathname, timeout, `path ${pathname}`);
  await sleep(280);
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
  phase: '08',
  startedAt: new Date().toISOString(),
  checks: {},
  screenshots: [],
  consoleErrors,
};

// ------------------------------------------------------------
// Snapshot expressions
// ------------------------------------------------------------

const SNAPSHOT_DETAIL = `(() => {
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
  const notice = main.querySelector('#detail-demo-notice');
  const backLink = header?.querySelector('#back-to-history-btn');
  const toolbarButtons = Array.from(header?.querySelectorAll('button') ?? []).map((b) => ({
    id: b.id,
    text: txt(b),
    ariaHaspopup: b.getAttribute('aria-haspopup'),
    ariaExpanded: b.getAttribute('aria-expanded'),
    hasIcon: Boolean(b.querySelector('svg[aria-hidden="true"]')),
    h: Math.round(b.getBoundingClientRect().height),
  }));
  const summary = main.querySelector('section[aria-label="Investigation summary"]');
  const overview = summary ? {
    present: true,
    badge: txt(main.querySelector('#summary-risk-badge')),
    strength: txt(main.querySelector('#summary-evidence-strength')),
    timestamp: txt(main.querySelector('#summary-timestamp')),
    artifact: txt(main.querySelector('#summary-artifact')),
    type: txt(main.querySelector('#summary-artifact-type')),
    risk: txt(main.querySelector('#summary-risk')),
    status: txt(main.querySelector('#summary-status-text')),
    footer: txt(summary.querySelector(':scope > p:last-of-type')),
    labels: Array.from(summary.querySelectorAll('.grid > div > span')).map((s) => txt(s)),
  } : { present: false };
  const evidenceSection = main.querySelector('section[aria-label="Submitted evidence"]');
  const evidence = evidenceSection ? {
    present: true,
    heading: txt(evidenceSection.querySelector('h2')),
    privacyNote: txt(evidenceSection.querySelector('h2 + span')),
    eyebrow: (evidenceSection.querySelector('span.uppercase')?.textContent || '').trim(),
    artifactText: evidenceSection.querySelector('#detail-artifact-value')?.textContent ?? null,
    copyLabel: txt(main.querySelector('#copy-evidence-btn')),
    toggleLabel: txt(main.querySelector('#toggle-raw-btn')),
    toggleExpanded: main.querySelector('#toggle-raw-btn')?.getAttribute('aria-expanded') ?? null,
    rawHidden: main.querySelector('#raw-attachment-panel')?.hidden ?? null,
    rawLabel: txt(main.querySelector('#raw-attachment-panel > span')),
    rawText: txt(main.querySelector('#raw-attachment-panel pre')),
    meta: Array.from(evidenceSection.querySelectorAll('.grid > div')).map((d) => ({ label: txt(d.querySelector('span')), value: txt(d.querySelector('p')) })),
    extractedHeaders: Array.from(main.querySelectorAll('#extracted-table-wrap thead th')).map((th) => (th.textContent || '').trim()),
    extractedRows: Array.from(main.querySelectorAll('#extracted-table-wrap tbody tr')).map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => txt(td))),
    extractedCards: Array.from(main.querySelectorAll('#extracted-mobile-list > li')).map((li) => ({
      type: txt(li.querySelector('span')),
      value: li.querySelector('code')?.textContent ?? '',
      redaction: txt(li.querySelector('span:last-child')),
    })),
    tableVisible: visible(main.querySelector('#extracted-table-wrap')),
    mobileVisible: visible(main.querySelector('#extracted-mobile-list')),
    caption: txt(main.querySelector('#extracted-table-wrap caption')),
    mobileLabel: main.querySelector('#extracted-mobile-list')?.getAttribute('aria-label') ?? null,
  } : { present: false };
  const findingsSection = main.querySelector('section[aria-label="Investigation findings"]');
  const findings = findingsSection ? {
    present: true,
    heading: txt(findingsSection.querySelector('h2')),
    count: txt(main.querySelector('#findings-count')),
    tableVisible: visible(main.querySelector('#findings-table-wrap')),
    mobileVisible: visible(main.querySelector('#findings-mobile-list')),
    headers: Array.from(main.querySelectorAll('#findings-table-wrap thead th')).map((th) => (th.textContent || '').trim()),
    rows: Array.from(main.querySelectorAll('#findings-table-wrap tbody tr')).map((tr) => {
      const tds = Array.from(tr.querySelectorAll('td')).map((td) => txt(td));
      return { indicator: tds[0], evidence: tds[1], severity: txt(tr.querySelector('td:nth-child(3) span')), confidence: tds[3], explanation: tds[4] };
    }),
    cards: Array.from(main.querySelectorAll('#findings-mobile-list > li')).map((li) => {
      const ps = Array.from(li.querySelectorAll('p')).map((p) => txt(p));
      const labels = Array.from(li.querySelectorAll(':scope > div')).filter((d) => Boolean(d.querySelector('p'))).map((d) => txt(d.querySelector('span')));
      return {
        indicator: txt(li.querySelector('h3')),
        severity: txt(li.querySelector(':scope > div > span')),
        confidenceLine: ps[0] ?? '',
        evidence: ps[1] ?? '',
        explanation: ps[2] ?? '',
        labels,
      };
    }),
    caption: txt(main.querySelector('#findings-table-wrap caption')),
    mobileLabel: main.querySelector('#findings-mobile-list')?.getAttribute('aria-label') ?? null,
    lanes: Array.from(findingsSection.querySelectorAll('.grid > div')).map((card) => ({
      heading: txt(card.querySelector('h3')),
      body: txt(card.querySelector('p')),
      dashed: (card.className || '').includes('border-dashed'),
    })),
  } : { present: false };
  const intelSection = main.querySelector('section[aria-label="Threat intelligence references"]');
  const intel = intelSection ? {
    present: true,
    heading: txt(intelSection.querySelector('h2')),
    helper: txt(intelSection.querySelector('h2 + span')),
    badge: txt(main.querySelector('#threat-intel-reference span.inline-flex')),
    title: txt(main.querySelector('#threat-intel-reference span.font-medium')),
    status: txt(main.querySelector('#threat-intel-reference .border-dashed')),
    body: txt(main.querySelector('#threat-intel-reference p')),
    footer: txt(main.querySelector('#threat-intel-reference div.flex-col > span:last-child')),
    actionText: txt(main.querySelector('#view-advisory-link')),
    actionHref: main.querySelector('#view-advisory-link')?.getAttribute('href') ?? null,
  } : { present: false };
  const timelineSection = main.querySelector('section[aria-label="Investigation activity timeline"]');
  const timeline = timelineSection ? {
    present: true,
    heading: txt(timelineSection.querySelector('h2')),
    badge: txt(timelineSection.querySelector('h2 + span')),
    items: Array.from(main.querySelectorAll('#activity-timeline > li')).map((li) => ({
      title: txt(li.querySelector('span.font-medium')),
      description: txt(li.querySelector('span.font-body')),
      timestamp: txt(li.querySelector('span.font-mono')),
      dotPrimary: (li.querySelector(':scope > span')?.className || '').includes('bg-primary'),
    })),
  } : { present: false };
  const caseSection = main.querySelector('section[aria-label="Analyst notes and case management"]');
  const caseMgmt = caseSection ? {
    present: true,
    heading: txt(caseSection.querySelector('h2')),
    statusLabel: txt(caseSection.querySelector('label[for="case-status-select"]')),
    statusValue: main.querySelector('#case-status-select')?.value ?? null,
    statusOptions: Array.from(main.querySelectorAll('#case-status-select option')).map((o) => ({ value: o.value, label: (o.textContent || '').trim() })),
    updateLabel: txt(main.querySelector('#update-status-btn')),
    markLabel: txt(main.querySelector('#mark-reviewed-btn')),
    archivePrompt: txt(main.querySelector('#archive-case-btn')?.parentElement?.querySelector('span')),
    archiveLabel: txt(main.querySelector('#archive-case-btn')),
    noteLabel: txt(caseSection.querySelector('label[for="new-note-input"]')),
    notePlaceholder: main.querySelector('#new-note-input')?.getAttribute('placeholder') ?? null,
    noteValue: main.querySelector('#new-note-input')?.value ?? null,
    addNoteLabel: txt(main.querySelector('#add-note-btn')),
    existingLabel: (Array.from(caseSection.querySelectorAll('span')).find((s) => (s.textContent || '').trim() === 'Existing Notes')?.textContent || '').trim(),
    notes: Array.from(main.querySelectorAll('#notes-list > li')).map((li) => ({
      author: txt(li.querySelector('span.font-medium')),
      timestamp: txt(li.querySelector('span.font-mono')),
      text: txt(li.querySelector('p')),
    })),
  } : { present: false };
  const relatedSection = main.querySelector('section[aria-label="Related investigations"]');
  const related = relatedSection ? {
    present: true,
    heading: txt(relatedSection.querySelector('h2')),
    helper: txt(relatedSection.querySelector('h2 + span')),
    tableVisible: visible(main.querySelector('#related-table-wrap')),
    mobileVisible: visible(main.querySelector('#related-mobile-list')),
    headers: Array.from(main.querySelectorAll('#related-table-wrap thead th')).map((th) => (th.textContent || '').trim()),
    rows: Array.from(main.querySelectorAll('#related-table-wrap tbody tr')).map((tr) => {
      const tds = Array.from(tr.querySelectorAll('td')).map((td) => txt(td));
      const a = tr.querySelector('a');
      return {
        id: tds[0], shared: tds[1], why: tds[2],
        risk: txt(tr.querySelector('td:nth-child(4) span')),
        date: tds[4],
        actionText: txt(a), actionHref: a?.getAttribute('href') ?? null, actionAria: a?.getAttribute('aria-label') ?? null,
      };
    }),
    cards: Array.from(main.querySelectorAll('#related-mobile-list > li')).map((li) => {
      const a = li.querySelector('a');
      const ps = Array.from(li.querySelectorAll('p')).map((p) => txt(p));
      return {
        id: txt(li.querySelector('span.font-mono')),
        risk: txt(li.querySelector('span.inline-flex')),
        shared: ps[0] ?? '',
        why: ps[1] ?? '',
        dateLine: txt(li.querySelector('span.tabular-nums')),
        actionText: txt(a), actionHref: a?.getAttribute('href') ?? null, actionAria: a?.getAttribute('aria-label') ?? null,
        actionHeight: a ? Math.round(a.getBoundingClientRect().height) : 0,
      };
    }),
    empty: txt(main.querySelector('#related-empty p')),
    caption: txt(main.querySelector('#related-table-wrap caption')),
    mobileLabel: main.querySelector('#related-mobile-list')?.getAttribute('aria-label') ?? null,
  } : { present: false };
  return {
    pathname: location.pathname,
    title: document.title,
    h1s: Array.from(main.querySelectorAll('h1')).map((h) => txt(h)),
    description: txt(header?.querySelector('p')),
    crumbs,
    idChip: txt(main.querySelector('#investigation-id-chip')),
    statusPill: txt(main.querySelector('#header-status-pill')),
    statusPillDashed: (main.querySelector('#header-status-pill')?.className || '').includes('border-dashed'),
    demoChip: txt(main.querySelector('#detail-demo-chip')),
    createdText: txt(header?.querySelector('.tabular-nums')),
    backLink: backLink ? { text: txt(backLink), href: backLink.getAttribute('href') } : null,
    exportExists: Boolean(main.querySelector('#export-case-btn')),
    toolbarButtons,
    demoNotice: { role: notice?.getAttribute('role') ?? null, text: txt(notice) },
    overview, evidence, findings, intel, timeline, caseMgmt, related,
    missing: {
      heading: txt(main.querySelector('section[aria-label="Investigation record unavailable"] h2')),
      body: txt(main.querySelector('section[aria-label="Investigation record unavailable"] p')),
      links: Array.from(main.querySelectorAll('section[aria-label="Investigation record unavailable"] a')).map((a) => ({
        id: a.id, text: txt(a), href: a.getAttribute('href'), h: Math.round(a.getBoundingClientRect().height), w: Math.round(a.getBoundingClientRect().width),
      })),
    },
    statusBanner: main.querySelector('#detail-body') ? 'record' : 'missing',
    sectionLabels: Array.from(main.querySelectorAll('section')).filter(visible).map((s) => s.getAttribute('aria-label')),
    bodyText: document.body.innerText,
  };
})()`;

const DETAIL_LAYOUT_EXPR = `(() => {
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
  const backLink = main.querySelector('#back-to-history-btn');
  const exportBtn = main.querySelector('#export-case-btn');
  const moreBtn = main.querySelector('#more-actions-btn');
  const summary = main.querySelector('section[aria-label="Investigation summary"]');
  const summaryGrid = summary?.querySelector('.grid');
  const summaryRiskBadge = main.querySelector('#summary-risk-badge');
  const summaryStrength = main.querySelector('#summary-evidence-strength');
  const summaryTimestamp = main.querySelector('#summary-timestamp');
  const evidenceSection = main.querySelector('section[aria-label="Submitted evidence"]');
  const evidenceMetaGrid = evidenceSection?.querySelector('.grid');
  const evidenceArtifact = main.querySelector('#detail-artifact-value');
  const extractedWrap = main.querySelector('#extracted-table-wrap');
  const extractedMobile = main.querySelector('#extracted-mobile-list');
  const findingsSection = main.querySelector('section[aria-label="Investigation findings"]');
  const findingsWrap = main.querySelector('#findings-table-wrap');
  const findingsMobile = main.querySelector('#findings-mobile-list');
  const lanesGrid = findingsSection?.querySelector('.grid');
  const timelineGrid = main.querySelector('#detail-timeline-grid');
  const timelineSection = main.querySelector('section[aria-label="Investigation activity timeline"]');
  const caseSection = main.querySelector('section[aria-label="Analyst notes and case management"]');
  const relatedSection = main.querySelector('section[aria-label="Related investigations"]');
  const relatedWrap = main.querySelector('#related-table-wrap');
  const relatedMobile = main.querySelector('#related-mobile-list');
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
      label: (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.id || '').replace(/\\s+/g, ' ').trim().slice(0, 36),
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
  const riskParts = [
    { id: 'summary-risk-badge', el: summaryRiskBadge },
    { id: 'summary-evidence-strength', el: summaryStrength },
    { id: 'summary-timestamp', el: summaryTimestamp },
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
  const summaryRect = summary.getBoundingClientRect();
  const riskInside = [summaryRiskBadge, summaryStrength, summaryTimestamp].filter(Boolean).every((el) => {
    const r = el.getBoundingClientRect();
    return r.left >= summaryRect.left - 1 && r.right <= summaryRect.right + 1 && r.top >= summaryRect.top - 1 && r.bottom <= summaryRect.bottom + 1;
  });
  const summaryArtifact = main.querySelector('#summary-artifact');
  const tableInfo = (wrap) => {
    const isVisible = visible(wrap);
    const table = wrap?.querySelector('table');
    return {
      visible: isVisible,
      display: wrap ? getComputedStyle(wrap).display : null,
      scrollOk: wrap ? wrap.scrollWidth <= wrap.clientWidth + 1 : null,
      box: box(wrap),
      tableBox: table ? box(table) : null,
    };
  };
  const extractedTable = tableInfo(extractedWrap);
  const findingsTable = tableInfo(findingsWrap);
  const relatedTable = tableInfo(relatedWrap);
  return {
    vw, vh,
    docScrollWidth: doc.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    mainScrollWidth: main.scrollWidth,
    mainClientWidth: main.clientWidth,
    wrapper: box(wrapper),
    header: box(header),
    headerParts: { back: box(backLink), export: box(exportBtn), more: box(moreBtn), idChip: box(main.querySelector('#investigation-id-chip')), statusPill: box(main.querySelector('#header-status-pill')), demoChip: box(main.querySelector('#detail-demo-chip')) },
    summary: { box: box(summary), padding: summary ? getComputedStyle(summary).paddingLeft : null, gridColumns: colCount(summaryGrid), riskParts, riskOverlaps, riskInside },
    artifact: {
      evidence: { ...box(evidenceArtifact), scrollWidth: evidenceArtifact?.scrollWidth ?? 0, clientWidth: evidenceArtifact?.clientWidth ?? 0 },
      summary: { ...box(summaryArtifact), scrollWidth: summaryArtifact?.scrollWidth ?? 0, clientWidth: summaryArtifact?.clientWidth ?? 0 },
    },
    evidence: {
      box: box(evidenceSection),
      metaColumns: colCount(evidenceMetaGrid),
      table: extractedTable,
      mobileListVisible: visible(extractedMobile),
      mobileListBox: box(extractedMobile),
    },
    findings: {
      box: box(findingsSection),
      table: findingsTable,
      mobileListVisible: visible(findingsMobile),
      mobileListBox: box(findingsMobile),
      lanesColumns: colCount(lanesGrid),
      laneBoxes: lanesGrid ? Array.from(lanesGrid.children).map(box) : [],
    },
    timelineGrid: {
      box: box(timelineGrid),
      display: timelineGrid ? getComputedStyle(timelineGrid).display : null,
      columns: colCount(timelineGrid),
      timeline: box(timelineSection),
      caseMgmt: box(caseSection),
    },
    related: {
      box: box(relatedSection),
      table: relatedTable,
      mobileListVisible: visible(relatedMobile),
      mobileCardCount: relatedMobile ? relatedMobile.children.length : 0,
      mobileCards: relatedMobile ? Array.from(relatedMobile.children).map(box) : [],
    },
    controls,
    controlsOutsideWrapper: controls.filter((c) => !c.insideWrapperX),
    overlapPairs,
    clippedText,
    offenderCount: offenders.length,
    offenders: offenders.slice(0, 8),
    noteInput: box(main.querySelector('#new-note-input')),
    statusSelect: box(main.querySelector('#case-status-select')),
  };
})()`;

const DETAIL_A11Y_EXPR = `(() => {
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
    name: ((el.labels && el.labels[0]?.textContent.trim()) || el.getAttribute('aria-label') || '').trim(),
  }));
  const tables = Array.from(main.querySelectorAll('table')).filter(visible).map((table) => ({
    id: table.closest('[id]')?.id ?? null,
    caption: txt(table.querySelector('caption')),
    colCount: table.querySelectorAll('thead th').length,
    thScopes: Array.from(table.querySelectorAll('thead th')).map((th) => th.getAttribute('scope')),
  }));
  const mobileLists = ['extracted-mobile-list', 'findings-mobile-list', 'related-mobile-list'].map((id) => {
    const el = document.getElementById(id);
    return { id, exists: Boolean(el), visible: el ? visible(el) : false, label: el?.getAttribute('aria-label') ?? null };
  });
  const sections = Array.from(main.querySelectorAll('section')).filter(visible).map((s) => ({
    ariaLabel: s.getAttribute('aria-label'),
    labelledby: s.getAttribute('aria-labelledby'),
  }));
  const demoNotice = main.querySelector('#detail-demo-notice');
  const summary = main.querySelector('section[aria-label="Investigation summary"]');
  const hiddenFocusable = Array.from(main.querySelectorAll('[hidden] button, [hidden] a[href], [hidden] input, [hidden] select, [hidden] textarea')).length;
  return {
    lang: document.documentElement.lang,
    h1Count: main.querySelectorAll('h1').length,
    h1: txt(main.querySelector('h1')),
    headings,
    h2s: headings.filter((h) => h.tag === 'H2').map((h) => h.text),
    h3s: headings.filter((h) => h.tag === 'H3').map((h) => h.text),
    unnamed,
    formControls,
    dupIds,
    tables,
    mobileLists,
    sections,
    demoNoticeRole: demoNotice?.getAttribute('role') ?? null,
    riskBadgeInside: summary ? summary.contains(main.querySelector('#summary-risk-badge')) : false,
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
      'Shell placeholder', 'Sandbox inspection', 'sandbox', 'ADV-2026-0409', 'Official Security Advisory', 'Active · Verified',
      'Last verified', 'Matched verified advisory', 'PAT-8821', 'SIG-3104', 'Verified Feed', 'Community Queue', 'DNS/WHOIS',
      'Use the canvas Export toolbar', 'corroborated', 'AI analyzed', 'model analyzed', 'AI model', 'LLM', 'GPT', 'machine learning',
      'Investigation queued', 'anonymized user submissions', 'Preview result states', 'No Intel'
    ];
    const lowerText = text.toLowerCase();
    const badHits = badPhrases.filter((s) => lowerText.includes(s.toLowerCase()));
    const aiHits = [/\\bAI\\b/, /\\bLLM\\b/, /\\bGPT\\b/, /machine learning/i].filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const advisoryIdHits = (text.match(/ADV-\\d{4}-\\d{4}/g) || []);
    const bareCompletedHits = (text.match(/\\bCompleted\\b(?! \\(Demo\\))/g) || []);
    const fullPhoneLeak = text.includes('98200-01482') || text.includes('98200 01482');
    return {
      forbiddenHits,
      badHits,
      aiHits,
      advisoryIdHits,
      bareCompletedHits,
      fullPhoneLeak,
      devSwitcher: Boolean(document.querySelector('[aria-label="Preview result states"], [data-result-state]')),
      hasDemoChip: text.includes('Demonstration Data'),
      hasDemoNotice: text.includes('Demonstration preview.'),
      hasSyntheticWord: /synthetic/i.test(text),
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

async function auditDetailViewport(label, width, height, expected = { findings: 3 }) {
  const layout = await evalValue(DETAIL_LAYOUT_EXPR);
  const a11y = await evalValue(DETAIL_A11Y_EXPR);
  const risk = await riskScan();
  const docOk =
    layout.docScrollWidth <= layout.vw &&
    layout.bodyScrollWidth <= layout.vw &&
    layout.mainScrollWidth <= layout.mainClientWidth + 1 &&
    layout.offenderCount === 0 &&
    layout.overlapPairs.length === 0 &&
    layout.clippedText.length === 0 &&
    layout.controlsOutsideWrapper.length === 0 &&
    layout.summary.riskOverlaps.length === 0 &&
    layout.summary.riskInside &&
    layout.artifact.evidence.scrollWidth <= layout.artifact.evidence.clientWidth + 1 &&
    layout.artifact.summary.scrollWidth <= layout.artifact.summary.clientWidth + 1 &&
    layout.evidence.table.scrollOk !== false &&
    layout.findings.table.scrollOk !== false &&
    layout.related.table.scrollOk !== false;
  record(
    `${label}: no horizontal overflow, clipped text/controls, or overlapping badges/controls`,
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
      headerParts: layout.headerParts,
      summary: layout.summary,
      artifact: layout.artifact,
      evidence: layout.evidence,
      findings: layout.findings,
      timelineGrid: layout.timelineGrid,
      related: layout.related,
      controlsOutsideWrapper: layout.controlsOutsideWrapper,
      overlapPairs: layout.overlapPairs,
      clippedText: layout.clippedText,
      offenderCount: layout.offenderCount,
      offenders: layout.offenders,
    },
  );
  record(
    `${label}: risk, terminology, and honesty scan clean (approved classification only, synthetic labels visible, all timestamps/statuses marked Demo, no invented sources or real-analysis claims, no unmasked phone)`,
    risk.forbiddenHits.length === 0 &&
      risk.badHits.length === 0 &&
      risk.aiHits.length === 0 &&
      risk.advisoryIdHits.length === 0 &&
      risk.bareCompletedHits.length === 0 &&
      !risk.fullPhoneLeak &&
      !risk.devSwitcher &&
      risk.hasDemoChip &&
      risk.hasDemoNotice &&
      risk.hasSyntheticWord,
    risk,
  );
  const whyH3s = a11y.h3s.filter((text) => LANES.includes(text));
  const otherH3s = a11y.h3s.filter((text) => !LANES.includes(text));
  const headingsOk =
    a11y.h1Count === 1 &&
    a11y.h1 === 'Investigation Detail' &&
    a11y.h2s.join('|') === H2_ORDER.join('|') &&
    whyH3s.join('|') === LANES.join('|') &&
    (width < 768 ? otherH3s.length === expected.findings : otherH3s.length === 0);
  const expectedTables = width >= 1280 ? 3 : width >= 768 ? 2 : 0;
  const tablesOk =
    a11y.tables.length === expectedTables &&
    a11y.tables.every((t) => Boolean(t.caption) && t.thScopes.every((s) => s === 'col') && t.colCount >= 3);
  const expectedMobileLists = width < 640 ? 3 : width < 1280 ? 1 : 0;
  const mobileVisibleLists = a11y.mobileLists.filter((m) => m.visible);
  const listsOk =
    mobileVisibleLists.length === expectedMobileLists &&
    mobileVisibleLists.every((m) => Boolean(m.label));
  record(
    `${label}: accessibility structure (single h1, heading hierarchy, 7 labelled sections, named form controls, table/card semantics, unique ids, no hidden focusables)`,
    a11y.lang === 'en' &&
      headingsOk &&
      tablesOk &&
      listsOk &&
      a11y.sections.length === 7 &&
      a11y.sections.every((s) => Boolean(s.ariaLabel) || Boolean(s.labelledby)) &&
      a11y.unnamed.length === 0 &&
      a11y.formControls.length === 2 &&
      a11y.formControls.every((c) => c.name.length > 0) &&
      a11y.dupIds.length === 0 &&
      a11y.demoNoticeRole === 'note' &&
      a11y.riskBadgeInside &&
      a11y.hiddenFocusable === 0 &&
      a11y.imagesWithoutAlt === 0 &&
      a11y.breadcrumbNav &&
      a11y.sidebarNav,
    {
      h1: a11y.h1,
      h1Count: a11y.h1Count,
      h2s: a11y.h2s,
      h3s: a11y.h3s,
      unnamed: a11y.unnamed,
      formControls: a11y.formControls,
      dupIds: a11y.dupIds,
      tables: a11y.tables,
      mobileLists: a11y.mobileLists,
      sections: a11y.sections,
      demoNoticeRole: a11y.demoNoticeRole,
      riskBadgeInside: a11y.riskBadgeInside,
      hiddenFocusable: a11y.hiddenFocusable,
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
  // 1. ROUTE PROTECTION, DEMO LOGIN, DETAIL RENDER
  // ============================================================
  await gotoPath(`/investigations/${CANONICAL_ID}`);
  const unauth = await evalValue(
    `({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim(), hasSession: Boolean(localStorage.getItem(${JSON.stringify(SESSION_KEY)})), from: history.state?.usr?.from ?? null, hasDetail: Boolean(document.querySelector('#detail-body')) })`,
  );
  record(
    'unauthenticated /investigations/:id redirects to /login (remembering the requested path) and does not render a detail record',
    unauth.pathname === '/login' &&
      unauth.h2 === 'Welcome back' &&
      !unauth.hasSession &&
      unauth.from === `/investigations/${CANONICAL_ID}` &&
      !unauth.hasDetail,
    unauth,
  );

  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await waitPath(`/investigations/${CANONICAL_ID}`);
  await waitFor(
    async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('#detail-body'))`)),
    6000,
    'detail shell after login',
  );
  await sleep(320);
  const loginReturn = await evalValue(
    `({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, idChip: document.querySelector('#investigation-id-chip')?.textContent.trim() ?? null, hasSidebar: Boolean(document.querySelector('#app-sidebar')), hasTopbar: Boolean(document.querySelector('header.sticky')) })`,
  );
  record(
    'demo login returns to the requested /investigations/:id URL and renders the Investigation Detail screen inside the authenticated shell',
    loginReturn.pathname === `/investigations/${CANONICAL_ID}` &&
      loginReturn.h1 === 'Investigation Detail' &&
      loginReturn.idChip === CANONICAL_ID &&
      loginReturn.hasSidebar &&
      loginReturn.hasTopbar,
    loginReturn,
  );
  await seedSession();

  // ============================================================
  // 2. CANONICAL RECORD (INV-2026-0394) — STRUCTURE, TRUST, DATA
  // ============================================================
  const page = await evalValue(SNAPSHOT_DETAIL);
  const initialRiskScan = await riskScan();

  record(
    'header: Stitch breadcrumb (Overview / Investigation History / Investigation Detail), h1, ID chip, status pill, Demonstration Data chip, description, created timestamp, Back link + Export + More actions',
    page.h1s.length === 1 &&
      page.h1s[0] === 'Investigation Detail' &&
      page.title === 'Investigation Detail — ScamSaathi' &&
      page.crumbs.map((c) => c.text).join('|') === 'Overview|Investigation History|Investigation Detail' &&
      page.crumbs[0].href === '/overview' &&
      page.crumbs[1].href === '/investigation-history' &&
      page.crumbs[2].current === true &&
      page.crumbs[2].href === null &&
      page.idChip === CANONICAL_ID &&
      page.statusPill === 'Completed (Demo)' &&
      !page.statusPillDashed &&
      page.demoChip === 'Demonstration Data' &&
      page.description ===
        'Review the complete evidence, assessment history, and activity associated with this investigation.' &&
      page.createdText === 'Created Dec 22, 2026 · 09:14 UTC (Demo)' &&
      page.backLink?.text === 'Back to Investigation History' &&
      page.backLink?.href === '/investigation-history' &&
      page.exportExists &&
      page.toolbarButtons.length === 2 &&
      page.toolbarButtons[0].id === 'export-case-btn' &&
      page.toolbarButtons[0].text === 'Export Investigation' &&
      page.toolbarButtons[1].id === 'more-actions-btn' &&
      page.toolbarButtons[1].text === 'More actions' &&
      page.toolbarButtons[1].ariaHaspopup === 'menu' &&
      page.toolbarButtons.every((b) => b.hasIcon),
    {
      h1: page.h1s,
      title: page.title,
      crumbs: page.crumbs,
      idChip: page.idChip,
      statusPill: page.statusPill,
      demoChip: page.demoChip,
      description: page.description,
      createdText: page.createdText,
      backLink: page.backLink,
      toolbarButtons: page.toolbarButtons,
    },
  );

  record(
    'demonstration notice: role=note banner states synthetic fixture, no investigation/evidence inspection, and no external or community queries',
    page.demoNotice.role === 'note' &&
      page.demoNotice.text.includes('Demonstration preview.') &&
      page.demoNotice.text.includes('synthetic frontend fixture created for interface preview') &&
      page.demoNotice.text.includes('No investigation was performed, no evidence was collected or inspected, and no external intelligence or community source was queried.') &&
      page.demoNotice.text.includes('illustrative demonstration content'),
    page.demoNotice,
  );

  const overview = page.overview;
  record(
    'investigation summary: approved High Risk badge, synthetic evidence strength, demo assessment time, 4 metadata fields, and synthetic-classification footer',
    overview.present &&
      overview.badge === 'High Risk' &&
      ALLOWED_RISK.includes(overview.badge) &&
      overview.strength === 'Evidence strength: Synthetic illustration · 3 demo indicators' &&
      overview.timestamp === 'Demo assessment time: Dec 24, 2026 · 14:05 UTC (Demo)' &&
      overview.artifact === CANONICAL_ARTIFACT &&
      overview.type === 'URL' &&
      overview.risk === 'High Risk' &&
      overview.status === 'Completed (Demo)' &&
      overview.labels.join('|') ===
        'Investigated Artifact|Artifact Type|Risk Assessment|Investigation Status' &&
      overview.footer.includes('Synthetic demonstration classification only') &&
      overview.footer.includes('not a real risk assessment') &&
      overview.footer.includes('does not guarantee safety or establish fraud'),
    overview,
  );

  const evidence = page.evidence;
  record(
    'submitted evidence: masked artifact, PII note, Copy/Expand controls, submission metadata, collapsed synthetic preview, and extracted-artifacts table + mobile cards',
    evidence.present &&
      evidence.heading === 'Submitted Evidence' &&
      evidence.privacyNote ===
        'PII Masked · Recipient & account identifiers redacted in these synthetic fixtures' &&
      evidence.eyebrow === 'Original Submitted Artifact' &&
      evidence.artifactText === CANONICAL_ARTIFACT &&
      evidence.copyLabel === 'Copy' &&
      evidence.toggleLabel === 'Expand attachment' &&
      evidence.toggleExpanded === 'false' &&
      evidence.rawHidden === true &&
      evidence.meta.length === 4 &&
      evidence.meta.map((m) => m.label).join('|') ===
        'Submission Method|Submission Timestamp|Attached File|Privacy & Redaction' &&
      evidence.meta[0].value === 'Manual URL & SMS Capture (Demo)' &&
      evidence.meta[1].value === 'Dec 22, 2026 · 09:14:22 UTC (Demo)' &&
      evidence.meta[2].value === 'courier-sms-capture.txt (1.4 KB · Demo)' &&
      evidence.meta[3].value === 'Recipient phone & tracking token masked' &&
      evidence.extractedHeaders.join('|') === 'Extracted Type|Indicator Value|Redaction Status' &&
      evidence.extractedRows.length === 3 &&
      evidence.extractedRows[0].join('|') === `URL|${CANONICAL_ARTIFACT}|Query token masked` &&
      evidence.extractedRows[1].join('|') === 'Domain|parcel-fee-redelivery[.]com|Public host' &&
      evidence.extractedRows[2].join('|') === 'Phone Number|+91-98200-****2|Sender SMS origin masked' &&
      evidence.extractedCards.length === 3 &&
      evidence.extractedCards.every((c, i) => {
        const row = evidence.extractedRows[i];
        return c.type === row[0] && c.value === row[1] && c.redaction === row[2];
      }) &&
      evidence.caption === 'Synthetic extracted artifacts — demonstration preview' &&
      evidence.mobileLabel === 'Extracted artifacts (synthetic demonstration)',
    evidence,
  );

  const findings = page.findings;
  const findingsParity =
    findings.rows.length === findings.cards.length &&
    findings.rows.every((row, i) => {
      const card = findings.cards[i];
      return (
        card.indicator === row.indicator &&
        card.severity === row.severity &&
        card.evidence === row.evidence &&
        card.explanation === row.explanation &&
        card.confidenceLine === `Confidence: ${row.confidence}`
      );
    });
  record(
    'investigation findings: Stitch 5-column table has 3 synthetic rows matching the mobile cards, synthetic count label, caption, and hidden-icon semantics',
    findings.present &&
      findings.heading === 'Investigation Findings' &&
      findings.count === 'Synthetic demonstration · 3 indicators' &&
      findings.headers.join('|') ===
        'Warning Indicator|Supporting Evidence|Severity|Confidence|Explanation' &&
      findings.rows.length === 3 &&
      findings.rows.map((r) => r.indicator).join('|') ===
        'Impersonated courier domain|Low-fee credential lure|Sender origin pattern' &&
      findings.rows.map((r) => r.severity).join('|') === 'Elevated|Elevated|Moderate' &&
      findings.rows.map((r) => r.confidence).join('|') === 'High|High|Moderate' &&
      findings.rows[0].evidence.includes('parcel-fee-redelivery pattern') &&
      findings.rows[0].explanation.includes('No registration record or ownership lookup was performed.') &&
      findings.rows[1].explanation.includes('Demonstration content only.') &&
      findings.rows[2].explanation.includes('No telecom or advisory lookup was performed.') &&
      findings.caption === 'Synthetic demonstration findings — not real analysis' &&
      findings.mobileLabel === 'Investigation findings (synthetic demonstration)' &&
      findings.cards.length === 3 &&
      findingsParity &&
      findings.cards[0].labels.join('|') === 'Supporting Evidence|Explanation',
    findings,
  );

  record(
    'evidence separation: Observed Facts, Analytical Observations (Synthetic), External Verified Intelligence, and Unverified Community Claims render as four distinct cards with honest lane copy',
    findings.lanes.length === 4 &&
      findings.lanes.map((l) => l.heading).join('|') === LANES.join('|') &&
      findings.lanes[0].body.includes('Submitted artifact: a masked courier-redelivery URL with synthetic attachment courier-sms-capture.txt.') &&
      findings.lanes[0].body.includes('Only the entered artifact, masked identifiers, and local attachment reference are observed facts.') &&
      findings.lanes[1].body ===
        'Synthetic demonstration only: 3 illustrative indicators paired with the High Risk layout state. No automated or human analysis was performed.' &&
      findings.lanes[2].body ===
        'Not queried. No external registry, feed, or advisory source was contacted or matched for this synthetic record.' &&
      findings.lanes[3].body ===
        'None connected. No community reports were retrieved, and unverified community claims are never treated as confirmed or as proof of fraud.' &&
      findings.lanes[3].dashed &&
      !findings.lanes[0].dashed &&
      !findings.lanes[1].dashed &&
      !findings.lanes[2].dashed,
    findings.lanes,
  );

  const intel = page.intel;
  record(
    'threat intelligence references: single external lane row admits no lookup was performed, cites no invented advisory/source/verification, and links to the existing Threat Intelligence route',
    intel.present &&
      intel.heading === 'Threat Intelligence References' &&
      intel.helper === 'External verified intelligence lane · unverified community claims excluded' &&
      intel.badge === 'External Verified Intelligence' &&
      intel.title === 'No external advisory linked in this demonstration' &&
      intel.status === 'Not checked' &&
      intel.body ===
        'No external registry, feed, or advisory lookup was performed for this synthetic record, and no real advisory identifier or source is cited.' &&
      intel.footer ===
        'Lane status: Not queried · Unverified community submissions are never included here.' &&
      intel.actionText === 'View Advisory' &&
      intel.actionHref === '/threat-intelligence',
    intel,
  );

  const timeline = page.timeline;
  const caseMgmt = page.caseMgmt;
  record(
    'activity timeline: Demo Audit Log with 5 honest fixture entries, latest dot highlighted, timestamps marked (Demo)',
    timeline.present &&
      timeline.heading === 'Activity Timeline' &&
      timeline.badge === 'Demo Audit Log' &&
      timeline.items.length === 5 &&
      timeline.items.map((i) => i.title).join('|') ===
        'Demo review state set|Synthetic assessment prepared|Evidence lanes separated|Submitted artifact recorded|Demo record created' &&
      timeline.items[0].description.includes('Reference status Completed (Demo) recorded in fixture data. No real triage or analyst review occurred.') &&
      timeline.items[0].timestamp === 'Dec 24, 2026 · 14:05 UTC (Demo)' &&
      timeline.items[1].description.includes('High Risk layout state paired with 3 illustrative indicators; no real analysis was performed.') &&
      timeline.items.every((i) => i.timestamp.includes('(Demo)')) &&
      timeline.items.every((i, idx) => i.dotPrimary === (idx === 0)),
    timeline,
  );

  record(
    'analyst notes & case management: status select (4 demo-suffixed options), Update/Mark/Archive controls, labelled note form, and one synthetic existing note',
    caseMgmt.present &&
      caseMgmt.heading === 'Analyst Notes & Case Management' &&
      caseMgmt.statusLabel === 'Investigation Status' &&
      caseMgmt.statusValue === 'Completed (Demo)' &&
      caseMgmt.statusOptions.map((o) => o.value).join('|') ===
        'Completed (Demo)|Requires Review (Demo)|Processing (Demo)|Failed (Demo)' &&
      caseMgmt.updateLabel === 'Update Status' &&
      caseMgmt.markLabel === 'Mark as Reviewed' &&
      caseMgmt.archivePrompt === 'Need to close or remove this case from active history?' &&
      caseMgmt.archiveLabel === 'Archive Investigation' &&
      caseMgmt.noteLabel === 'Add Internal Note or Follow-Up Information' &&
      caseMgmt.notePlaceholder ===
        'Document analyst observations, follow-up verification, or case context...' &&
      caseMgmt.noteValue === '' &&
      caseMgmt.addNoteLabel === 'Add Note' &&
      caseMgmt.existingLabel === 'Existing Notes' &&
      caseMgmt.notes.length === 1 &&
      caseMgmt.notes[0].author === 'Ananya Kulkarni (Demo)' &&
      caseMgmt.notes[0].timestamp === 'Dec 23, 2026 · 11:40 UTC (Demo)' &&
      caseMgmt.notes[0].text.includes('Synthetic note:') &&
      caseMgmt.notes[0].text.includes('No real analyst review, verification, or advisory link occurred.'),
    caseMgmt,
  );

  const related = page.related;
  record(
    'related investigations: two synthetic linked records with approved classifications, masked shared indicators, demo dates, and working /investigations/:id actions',
    related.present &&
      related.heading === 'Related Investigations' &&
      related.helper === 'Linked by shared indicators in this synthetic dataset' &&
      related.headers.join('|') === 'Case ID|Shared Indicator|Why Related|Risk Assessment|Date|Action' &&
      related.rows.length === 2 &&
      related.rows[0].id === 'INV-2026-0361' &&
      related.rows[0].shared === 'parcel-fee-redelivery[.]com' &&
      related.rows[0].risk === 'High Risk' &&
      related.rows[0].date === 'Dec 16, 2026 (Demo)' &&
      related.rows[0].actionText === 'View Investigation' &&
      related.rows[0].actionHref === '/investigations/INV-2026-0361' &&
      related.rows[0].actionAria === 'View investigation INV-2026-0361' &&
      related.rows[1].id === 'INV-2026-0318' &&
      related.rows[1].shared === '+91-98200-****2' &&
      related.rows[1].risk === 'Suspicious' &&
      related.rows[1].date === 'Dec 09, 2026 (Demo)' &&
      related.rows[1].actionHref === '/investigations/INV-2026-0318' &&
      related.rows[1].actionAria === 'View investigation INV-2026-0318' &&
      related.cards.length === 2 &&
      related.cards.every((c, i) => {
        const row = related.rows[i];
        return (
          c.id === row.id &&
          c.risk === row.risk &&
          c.shared === row.shared &&
          c.why === row.why &&
          c.actionText === row.actionText &&
          c.actionHref === row.actionHref &&
          c.actionAria === row.actionAria &&
          c.dateLine.includes(row.date)
        );
      }) &&
      related.caption === 'Related synthetic demonstration investigations' &&
      related.mobileLabel === 'Related synthetic demonstration investigations',
    related,
  );

  record(
    'trust and terminology scan (canonical record): approved classification only, no forbidden labels, no invented advisory/source IDs, no sandbox/AI/corroboration claims, no bare "Completed", no unmasked phone, synthetic labels present',
    initialRiskScan.forbiddenHits.length === 0 &&
      initialRiskScan.badHits.length === 0 &&
      initialRiskScan.aiHits.length === 0 &&
      initialRiskScan.advisoryIdHits.length === 0 &&
      initialRiskScan.bareCompletedHits.length === 0 &&
      !initialRiskScan.fullPhoneLeak &&
      !initialRiskScan.devSwitcher &&
      initialRiskScan.hasDemoChip &&
      initialRiskScan.hasDemoNotice &&
      initialRiskScan.hasSyntheticWord,
    initialRiskScan,
  );

  // Desktop 1440×900 audit + screenshots
  const desktopAudit = await auditDetailViewport('desktop 1440×900', 1440, 900);
  const dLayout = desktopAudit.layout;
  record(
    'desktop 1440×900: 1280px column, summary 5-column grid, Stitch tables visible (mobile cards hidden), 4 evidence-lane cards side by side, timeline + case management share a 12-column row, related table visible',
    dLayout.wrapper.width === 1280 &&
      dLayout.summary.padding === '24px' &&
      dLayout.summary.gridColumns === 5 &&
      dLayout.evidence.metaColumns === 4 &&
      dLayout.evidence.table.visible &&
      !dLayout.evidence.mobileListVisible &&
      dLayout.findings.table.visible &&
      !dLayout.findings.mobileListVisible &&
      dLayout.findings.lanesColumns === 4 &&
      dLayout.findings.laneBoxes.every((b) => b.top === dLayout.findings.laneBoxes[0].top) &&
      dLayout.timelineGrid.columns === 12 &&
      dLayout.timelineGrid.timeline.top === dLayout.timelineGrid.caseMgmt.top &&
      dLayout.timelineGrid.timeline.width < dLayout.timelineGrid.caseMgmt.width &&
      dLayout.timelineGrid.timeline.right < dLayout.timelineGrid.caseMgmt.left &&
      dLayout.related.table.visible &&
      !dLayout.related.mobileListVisible &&
      dLayout.timelineGrid.caseMgmt.width > 600,
    {
      wrapper: dLayout.wrapper,
      summary: dLayout.summary,
      evidence: dLayout.evidence,
      findings: dLayout.findings,
      timelineGrid: dLayout.timelineGrid,
      related: dLayout.related,
      headerParts: dLayout.headerParts,
      statusSelect: dLayout.statusSelect,
      noteInput: dLayout.noteInput,
    },
  );

  await screenshot('detail-desktop-1440.png', { full: true });
  await screenshot('detail-full-page.png', { full: true });
  await screenshot('detail-desktop-1440-viewport.png', { full: false });
  await screenshotElement('section[aria-label="Investigation summary"]', 'detail-summary-section.png');
  await screenshotElement('section[aria-label="Submitted evidence"]', 'detail-submitted-evidence.png');
  await screenshotElement('section[aria-label="Investigation findings"]', 'detail-findings-section.png');
  await screenshotElement('section[aria-label="Threat intelligence references"]', 'detail-threat-intel-section.png');
  await screenshotElement('#detail-timeline-grid', 'detail-timeline-case-management.png');
  await screenshotElement('section[aria-label="Related investigations"]', 'detail-related-section.png');

  // ============================================================
  // 3. VISUAL INTERACTION STATES + BEHAVIOUR (DESKTOP 1440×900)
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

  // More actions menu — visual + focus behavior + Escape
  await clickSelector('#more-actions-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="menu"]'))`)), 2500, 'more actions menu');
  await sleep(200);
  const menuOpen = await evalValue(`(() => {
    const menu = document.querySelector('[role="menu"]');
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]')).map((item) => ({ text: item.innerText.trim(), h: Math.round(item.getBoundingClientRect().height), focused: document.activeElement === item }));
    const rect = menu.getBoundingClientRect();
    return {
      label: menu.getAttribute('aria-label'),
      items,
      fitViewport: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
      separatorCount: menu.querySelectorAll('[role="separator"]').length,
      triggerExpanded: document.querySelector('#more-actions-btn')?.getAttribute('aria-expanded'),
    };
  })()`);
  await screenshot('detail-more-actions-menu.png', { full: false });
  await pressKey('Escape', 'Escape', 27);
  const menuAfterEscape = await evalValue(`({ menu: Boolean(document.querySelector('[role="menu"]')), expanded: document.querySelector('#more-actions-btn')?.getAttribute('aria-expanded'), focusOnTrigger: document.activeElement?.id === 'more-actions-btn' })`);
  record(
    'More actions menu: labelled menu with Copy Case ID / Mark as Reviewed / Archive Investigation (separator before Archive), first item auto-focused, fits viewport, Escape closes and restores focus to trigger',
    menuOpen.label === 'More actions' &&
      menuOpen.items.map((i) => i.text).join('|') ===
        'Copy Case ID|Mark as Reviewed|Archive Investigation' &&
      menuOpen.items[0].focused &&
      menuOpen.items.every((i) => i.h >= 28) &&
      menuOpen.fitViewport &&
      menuOpen.separatorCount === 1 &&
      menuOpen.triggerExpanded === 'true' &&
      !menuAfterEscape.menu &&
      menuAfterEscape.expanded === 'false' &&
      menuAfterEscape.focusOnTrigger,
    { menuOpen, menuAfterEscape },
  );

  // Archive modal — visual capture, focus trap, Escape restores focus, scroll lock released
  await clickSelector('#archive-case-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 2500, 'archive dialog');
  await sleep(220);
  const archiveModalOpen = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const rect = dialog.getBoundingClientRect();
    const title = document.getElementById(dialog.getAttribute('aria-labelledby'));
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
  await screenshot('detail-archive-modal.png', { full: false });
  let archiveTrapOk = true;
  for (let i = 0; i < 6; i += 1) {
    await pressKey('Tab', 'Tab', 9);
    const inside = await evalValue(`Boolean(document.querySelector('[role="dialog"]')?.contains(document.activeElement))`);
    if (!inside) archiveTrapOk = false;
  }
  await pressKey('Escape', 'Escape', 27);
  await sleep(200);
  const archiveAfterEscape = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusOnTrigger: document.activeElement?.id === 'archive-case-btn', bodyOverflow: document.body.style.overflow })`);
  record(
    'Archive confirmation dialog: Stitch title/copy with honest local-only body, Cancel + Confirm Archive actions, focus trap, Escape closes, focus returns to trigger, body scroll lock released',
    archiveModalOpen.ariaModal === 'true' &&
      archiveModalOpen.title === 'Archive Investigation?' &&
      archiveModalOpen.paragraphs.some((p) => p.includes('INV-2026-0394') && p.includes('only affect local preview state') && p.includes('Nothing is deleted, archived, or stored, and no audit records exist.')) &&
      archiveModalOpen.buttons.includes('Cancel') &&
      archiveModalOpen.buttons.includes('Confirm Archive') &&
      archiveModalOpen.fitsViewport &&
      archiveModalOpen.bodyOverflow === 'hidden' &&
      archiveModalOpen.focusInside &&
      archiveTrapOk &&
      !archiveAfterEscape.dialog &&
      archiveAfterEscape.focusOnTrigger &&
      archiveAfterEscape.bodyOverflow === '',
    { archiveModalOpen, archiveTrapOk, archiveAfterEscape },
  );

  // Attachment preview expand / collapse (click + keyboard) + screenshot
  await clickSelector('#toggle-raw-btn');
  await sleep(200);
  const rawOpen = await evalValue(`(() => {
    const btn = document.querySelector('#toggle-raw-btn');
    const panel = document.querySelector('#raw-attachment-panel');
    return {
      expanded: btn.getAttribute('aria-expanded'),
      label: btn.innerText.trim(),
      hidden: panel.hidden,
      visible: panel.getBoundingClientRect().height > 0,
      previewLabel: panel.querySelector('span')?.textContent.trim() ?? null,
      previewText: panel.querySelector('pre')?.textContent.trim() ?? null,
    };
  })()`);
  await screenshotElement('section[aria-label="Submitted evidence"]', 'detail-evidence-expanded.png');
  await evalValue(`document.querySelector('#toggle-raw-btn').focus()`);
  await pressEnter();
  await sleep(180);
  const rawKbCollapsed = await evalValue(`({ expanded: document.querySelector('#toggle-raw-btn')?.getAttribute('aria-expanded'), hidden: document.querySelector('#raw-attachment-panel')?.hidden, label: document.querySelector('#toggle-raw-btn')?.innerText.trim() })`);
  await pressEnter();
  await sleep(180);
  const rawKbExpanded = await evalValue(`({ expanded: document.querySelector('#toggle-raw-btn')?.getAttribute('aria-expanded'), hidden: document.querySelector('#raw-attachment-panel')?.hidden })`);
  await clickSelector('#toggle-raw-btn');
  await sleep(180);
  record(
    'submitted evidence attachment preview: Expand attachment reveals the labelled synthetic redacted transcript and Hide attachment collapses it; click and keyboard Enter toggle aria-expanded/hidden state',
    rawOpen.expanded === 'true' &&
      rawOpen.label === 'Hide attachment' &&
      rawOpen.hidden === false &&
      rawOpen.visible &&
      rawOpen.previewLabel === 'Synthetic Redacted Attachment Preview — courier-sms-capture.txt' &&
      rawOpen.previewText.includes('Parcel #PKG-****41 is held at customs.') &&
      rawOpen.previewText.includes('(synthetic sample)') &&
      rawKbCollapsed.expanded === 'false' &&
      rawKbCollapsed.hidden === true &&
      rawKbCollapsed.label === 'Expand attachment' &&
      rawKbExpanded.expanded === 'true' &&
      rawKbExpanded.hidden === false,
    { rawOpen, rawKbCollapsed, rawKbExpanded },
  );

  // Copy artifact + export
  await clickSelector('#copy-evidence-btn');
  await sleep(200);
  const copyArtifact = await evalValue(`({ copied: window.__copied.slice(), toasts: Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()) })`);
  await clickSelector('#export-case-btn');
  await sleep(220);
  const exportState = await evalValue(`({ toasts: Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()), downloadCount: ${JSON.stringify(downloadEvents.length)} })`);

  // Menu: Copy Case ID
  await clickSelector('#more-actions-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="menu"]'))`)), 2500, 'menu copy');
  await sleep(160);
  await clickText('[role="menu"] [role="menuitem"]', 'Copy Case ID', true);
  await sleep(320);
  const menuCopy = await evalValue(`({ copied: window.__copied.slice(), menu: Boolean(document.querySelector('[role="menu"]')), focusOnTrigger: document.activeElement?.id === 'more-actions-btn', toasts: Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()) })`);

  // Menu: Mark as Reviewed (then button again -> already reviewed, no duplicate)
  await clickSelector('#more-actions-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="menu"]'))`)), 2500, 'menu mark');
  await sleep(160);
  await clickText('[role="menu"] [role="menuitem"]', 'Mark as Reviewed', true);
  await sleep(340);
  const menuMark = await evalValue(SNAPSHOT_DETAIL);
  const markToasts = await toastMessages();
  await clickSelector('#mark-reviewed-btn');
  await sleep(220);
  const markAgain = await evalValue(SNAPSHOT_DETAIL);
  const markAgainToasts = await toastMessages();

  // Status update
  await setFieldValue('#case-status-select', 'Requires Review (Demo)', 'change');
  await clickSelector('#update-status-btn');
  await sleep(260);
  const statusUpdated = await evalValue(SNAPSHOT_DETAIL);
  const statusToasts = await toastMessages();

  // Add note: blank is ignored; real note prepends note + timeline
  await setFieldValue('#new-note-input', '   ', 'input');
  await clickSelector('#add-note-btn');
  await sleep(220);
  const blankNote = await evalValue(SNAPSHOT_DETAIL);
  await setFieldValue('#new-note-input', 'Synthetic follow-up note for preview.', 'input');
  await clickSelector('#add-note-btn');
  await sleep(260);
  const noteAdded = await evalValue(SNAPSHOT_DETAIL);
  const noteToasts = await toastMessages();

  // Menu: Archive Investigation -> dialog opens (after menu closes) -> Cancel closes and restores focus to trigger
  await clickSelector('#more-actions-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="menu"]'))`)), 2500, 'menu archive');
  await sleep(160);
  await clickText('[role="menu"] [role="menuitem"]', 'Archive Investigation', true);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 2500, 'archive dialog from menu');
  await sleep(220);
  const archiveFromMenu = await evalValue(`({ menu: Boolean(document.querySelector('[role="menu"]')), dialog: Boolean(document.querySelector('[role="dialog"]')), focusInside: document.querySelector('[role="dialog"]')?.contains(document.activeElement) })`);
  await clickSelector('#cancel-archive-btn');
  await sleep(240);
  const archiveAfterCancel = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusOnTrigger: document.activeElement?.id === 'more-actions-btn', bodyOverflow: document.body.style.overflow })`);

  // Reopen via Case Management button and Confirm Archive -> closes, focus returns to archive-case-btn, local-only toast, timeline/status unchanged
  await clickSelector('#archive-case-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 2500, 'archive dialog reopen');
  await sleep(200);
  await clickSelector('#confirm-archive-btn');
  await sleep(260);
  const archiveConfirmed = await evalValue(SNAPSHOT_DETAIL);
  const archiveToasts = await toastMessages();
  const archiveFocus = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusOnTrigger: document.activeElement?.id === 'archive-case-btn', bodyOverflow: document.body.style.overflow })`);

  record(
    'results actions: Copy artifact, Export (honest unavailable toast, no download), and More actions Copy Case ID work with exact values, return focus to the trigger, and make no network calls',
    copyArtifact.copied.includes(CANONICAL_ARTIFACT) &&
      copyArtifact.toasts.some((t) => t.includes('Submitted artifact copied to clipboard.')) &&
      exportState.toasts.some((t) => t.includes('export is unavailable, so no file was generated')) &&
      downloadEvents.length === 0 &&
      menuCopy.copied.includes(CANONICAL_ID) &&
      !menuCopy.menu &&
      menuCopy.focusOnTrigger &&
      menuCopy.toasts.some((t) => t.includes('Case ID copied to clipboard.')),
    { copyArtifact, exportState, menuCopy, downloadEvents },
  );

  record(
    'Mark as Reviewed (menu + button) appends one local "Marked as reviewed" timeline entry (Just now (Demo)) with honest toast, ignores repeated clicks, and never persists',
    menuMark.timeline.items.length === 6 &&
      menuMark.timeline.items[0].title === 'Marked as reviewed' &&
      menuMark.timeline.items[0].timestamp === 'Just now (Demo)' &&
      menuMark.timeline.items[0].description ===
        'Case marked as reviewed in this local demonstration preview. Nothing was saved.' &&
      menuMark.timeline.items[0].dotPrimary &&
      !menuMark.timeline.items[1].dotPrimary &&
      markToasts.some((t) => t.includes('Marked as reviewed in this preview only — nothing is stored.')) &&
      markAgain.timeline.items.length === 6 &&
      markAgainToasts.some((t) => t.includes('Already marked as reviewed in this preview.')),
    {
      timelineAfterMenuMark: menuMark.timeline.items.slice(0, 2),
      markToasts,
      countAfterRepeatedClick: markAgain.timeline.items.length,
      markAgainToasts,
    },
  );

  record(
    'Update Status: changing the select and pressing Update Status updates header pill + summary status locally, prepends timeline entry and shows honest local-only toast',
    statusUpdated.statusPill === 'Requires Review (Demo)' &&
      statusUpdated.overview.status === 'Requires Review (Demo)' &&
      statusUpdated.caseMgmt.statusValue === 'Requires Review (Demo)' &&
      statusUpdated.timeline.items.length === 7 &&
      statusUpdated.timeline.items[0].title === 'Investigation status updated' &&
      statusUpdated.timeline.items[0].description ===
        'Status changed to Requires Review (Demo) in this local demonstration preview.' &&
      statusUpdated.timeline.items[0].timestamp === 'Just now (Demo)' &&
      statusUpdated.timeline.items[0].dotPrimary &&
      statusToasts.some((t) => t.includes('Status set to Requires Review (Demo) in this preview only — nothing is stored.')),
    {
      statusPill: statusUpdated.statusPill,
      summaryStatus: statusUpdated.overview.status,
      firstTimeline: statusUpdated.timeline.items[0],
      timelineCount: statusUpdated.timeline.items.length,
      statusToasts,
    },
  );

  record(
    'Add Internal Note: blank input is ignored; a real note prepends a local note (Clear textarea, demo author/timestamp) and timeline entry with honest toast',
    blankNote.caseMgmt.notes.length === 1 &&
      blankNote.timeline.items.length === 7 &&
      noteAdded.caseMgmt.notes.length === 2 &&
      noteAdded.caseMgmt.notes[0].author === 'Ananya Kulkarni (Demo)' &&
      noteAdded.caseMgmt.notes[0].timestamp === 'Just now (Demo)' &&
      noteAdded.caseMgmt.notes[0].text === 'Synthetic follow-up note for preview.' &&
      noteAdded.caseMgmt.notes[1].text.includes('Synthetic note:') &&
      noteAdded.caseMgmt.noteValue === '' &&
      noteAdded.timeline.items.length === 8 &&
      noteAdded.timeline.items[0].title === 'Internal note added' &&
      noteAdded.timeline.items[0].description ===
        'Follow-up note recorded in this local demonstration preview. Nothing was saved.' &&
      noteAdded.timeline.items[0].timestamp === 'Just now (Demo)' &&
      noteToasts.some((t) => t.includes('Internal note added to this preview only — nothing is stored.')),
    {
      blankNotesCount: blankNote.caseMgmt.notes.length,
      blankTimelineCount: blankNote.timeline.items.length,
      notes: noteAdded.caseMgmt.notes,
      noteValueAfter: noteAdded.caseMgmt.noteValue,
      firstTimeline: noteAdded.timeline.items[0],
      noteToasts,
    },
  );

  record(
    'Archive from More actions: menu closes before dialog opens, Cancel restores focus to More actions trigger; Confirm Archive closes dialog, restores focus to the Case Management trigger, shows honest local-only toast, and leaves status/timeline untouched',
    archiveFromMenu.dialog &&
      !archiveFromMenu.menu &&
      archiveFromMenu.focusInside &&
      !archiveAfterCancel.dialog &&
      archiveAfterCancel.focusOnTrigger &&
      archiveAfterCancel.bodyOverflow === '' &&
      !archiveFocus.dialog &&
      archiveFocus.focusOnTrigger &&
      archiveFocus.bodyOverflow === '' &&
      archiveToasts.some((t) => t.includes('archive state is local only — nothing was removed or stored.')) &&
      archiveConfirmed.statusPill === 'Requires Review (Demo)' &&
      archiveConfirmed.timeline.items.length === 8 &&
      archiveConfirmed.caseMgmt.notes.length === 2,
    { archiveFromMenu, archiveAfterCancel, archiveFocus, archiveToasts, timelineCount: archiveConfirmed.timeline.items.length, status: archiveConfirmed.statusPill },
  );

  const interactionSpy = await readNetworkSpy();
  record(
    'local-only interactions runtime: zero fetch/XHR/beacon calls, no new resource entries, and no download events across menu, modal, status, note, archive, and copy actions',
    interactionSpy.fetch === 0 &&
      interactionSpy.xhr === 0 &&
      interactionSpy.beacon === 0 &&
      interactionSpy.resourceAfter === interactionSpy.resourceBefore &&
      downloadEvents.length === 0,
    { interactionSpy, downloadEvents },
  );

  // Clean screenshot of updated case management + timeline after toasts dismiss
  await sleep(3300);
  await screenshotElement('#detail-timeline-grid', 'detail-case-management-updated.png');

  // Reload proves nothing persisted
  await gotoPath(`/investigations/${CANONICAL_ID}`);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#detail-body'))`)), 6000, 'detail reload');
  await sleep(340);
  const afterReload = await evalValue(SNAPSHOT_DETAIL);
  record(
    'no backend persistence: reloading the detail route restores fixture defaults — status Completed (Demo), 5 timeline entries, 1 note, empty note textarea',
    afterReload.statusPill === 'Completed (Demo)' &&
      afterReload.overview.status === 'Completed (Demo)' &&
      afterReload.caseMgmt.statusValue === 'Completed (Demo)' &&
      afterReload.timeline.items.length === 5 &&
      afterReload.timeline.items[0].title === 'Demo review state set' &&
      afterReload.caseMgmt.notes.length === 1 &&
      afterReload.caseMgmt.noteValue === '',
    {
      statusPill: afterReload.statusPill,
      summaryStatus: afterReload.overview.status,
      select: afterReload.caseMgmt.statusValue,
      timelineCount: afterReload.timeline.items.length,
      timelineFirst: afterReload.timeline.items[0].title,
      notesCount: afterReload.caseMgmt.notes.length,
    },
  );

  // ============================================================
  // 4. RESPONSIVE AUDITS — TABLET 768×1024 & MOBILE 390×844
  // ============================================================
  await setViewport(768, 1024);
  await sleep(360);
  const tabletAudit = await auditDetailViewport('tablet 768×1024', 768, 1024);
  const tLayout = tabletAudit.layout;
  record(
    'tablet 768×1024: 720px column; summary 2-column grid; extracted + findings tables fit without horizontal scroll; lanes 2×2; timeline/case stack; Related Investigations uses stacked cards',
    tLayout.wrapper.width === 720 &&
      tLayout.summary.gridColumns === 2 &&
      tLayout.evidence.metaColumns === 2 &&
      tLayout.evidence.table.visible &&
      tLayout.evidence.table.scrollOk &&
      !tLayout.evidence.mobileListVisible &&
      tLayout.findings.table.visible &&
      tLayout.findings.table.scrollOk &&
      !tLayout.findings.mobileListVisible &&
      tLayout.findings.lanesColumns === 2 &&
      tLayout.findings.laneBoxes.every((b) => b.left >= tLayout.wrapper.left - 1 && b.right <= tLayout.wrapper.right + 1) &&
      tLayout.timelineGrid.columns === 1 &&
      tLayout.timelineGrid.caseMgmt.top > tLayout.timelineGrid.timeline.bottom &&
      tLayout.timelineGrid.timeline.width === tLayout.timelineGrid.caseMgmt.width &&
      !tLayout.related.table.visible &&
      tLayout.related.mobileListVisible &&
      tLayout.related.mobileCardCount === 2 &&
      tLayout.related.mobileCards.every((c) => c.left >= tLayout.wrapper.left - 1 && c.right <= tLayout.wrapper.right + 1),
    {
      wrapper: tLayout.wrapper,
      summary: tLayout.summary,
      evidence: tLayout.evidence,
      findings: tLayout.findings,
      timelineGrid: tLayout.timelineGrid,
      related: tLayout.related,
      headerParts: tLayout.headerParts,
      controls: tLayout.controls.map((c) => ({ tag: c.tag, id: c.id, w: c.w, h: c.h })),
    },
  );
  await screenshot('detail-tablet-768.png', { full: true });
  await screenshot('detail-tablet-768-viewport.png', { full: false });

  await setViewport(390, 844);
  await sleep(360);
  const mobileAudit = await auditDetailViewport('mobile 390×844', 390, 844);
  const mLayout = mobileAudit.layout;
  const smallTargets = mLayout.controls.filter((c) => c.h < 44 || c.w < 44);
  record(
    'mobile 390×844: 342px column; all three tables replaced by readable stacked cards; summary 1 column; lanes stack; timeline/case stack; long masked artifacts wrap inside cards',
    mLayout.wrapper.width === 342 &&
      mLayout.summary.gridColumns === 1 &&
      mLayout.evidence.metaColumns === 1 &&
      !mLayout.evidence.table.visible &&
      mLayout.evidence.mobileListVisible &&
      !mLayout.findings.table.visible &&
      mLayout.findings.mobileListVisible &&
      mLayout.findings.lanesColumns === 1 &&
      !mLayout.related.table.visible &&
      mLayout.related.mobileListVisible &&
      mLayout.related.mobileCardCount === 2 &&
      mLayout.related.mobileCards.every((c) => c.left >= mLayout.wrapper.left - 1 && c.right <= mLayout.wrapper.right + 1) &&
      mLayout.timelineGrid.columns === 1 &&
      mLayout.timelineGrid.caseMgmt.top > mLayout.timelineGrid.timeline.bottom &&
      mLayout.timelineGrid.timeline.width === mLayout.timelineGrid.caseMgmt.width &&
      mLayout.offenderCount === 0 &&
      mLayout.overlapPairs.length === 0 &&
      mLayout.clippedText.length === 0,
    {
      wrapper: mLayout.wrapper,
      summary: mLayout.summary,
      evidence: mLayout.evidence,
      findings: mLayout.findings,
      timelineGrid: mLayout.timelineGrid,
      related: mLayout.related,
      headerParts: mLayout.headerParts,
      noteInput: mLayout.noteInput,
      statusSelect: mLayout.statusSelect,
    },
  );
  record(
    'mobile 390×844: every visible interactive control in the main column meets the 44×44px minimum touch target (breadcrumbs, header actions, Copy/Expand, View Advisory, status select, case controls, note textarea/Add Note, related View Investigation links)',
    mLayout.controls.length >= 16 &&
      smallTargets.length === 0 &&
      mLayout.controls.some((c) => c.tag === 'summary' || c.tag === 'select') &&
      mLayout.controls.some((c) => c.id === 'new-note-input') &&
      mLayout.controls.filter((c) => c.tag === 'textarea').every((c) => c.h >= 44) &&
      mLayout.controls.filter((c) => c.label.startsWith('View investigation')).length === 2,
    { count: mLayout.controls.length, smallTargets, controls: mLayout.controls },
  );
  await screenshot('detail-mobile-390.png', { full: true });
  await screenshot('detail-mobile-390-viewport.png', { full: false });

  // Mobile: More actions menu fits viewport and menu items are 44px tall
  await clickSelector('#more-actions-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="menu"]'))`)), 2500, 'mobile menu');
  await sleep(220);
  const mobileMenu = await evalValue(`(() => {
    const menu = document.querySelector('[role="menu"]');
    const r = menu.getBoundingClientRect();
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]')).map((i) => ({ text: i.innerText.trim(), h: Math.round(i.getBoundingClientRect().height) }));
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), fits: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, items };
  })()`);
  await pressKey('Escape', 'Escape', 27);
  await sleep(160);
  const mobileMenuClosed = await evalValue(`({ menu: Boolean(document.querySelector('[role="menu"]')), focusOnTrigger: document.activeElement?.id === 'more-actions-btn' })`);
  record(
    'mobile 390×844: More actions menu fits inside the viewport with 44px menu items and closes with Escape back to its trigger',
    mobileMenu.fits &&
      mobileMenu.items.length === 3 &&
      mobileMenu.items.every((i) => i.h >= 44) &&
      !mobileMenuClosed.menu &&
      mobileMenuClosed.focusOnTrigger,
    { mobileMenu, mobileMenuClosed },
  );

  // Mobile: off-canvas drawer navigation preserved; navigating away and Back restores the detail record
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
  await clickSelector('#app-sidebar a[aria-label="Investigation History"]');
  await waitPath('/investigation-history');
  const mobileNavAfter = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, drawerClosed: document.querySelector('#app-sidebar').getAttribute('aria-hidden') === 'true' && document.querySelector('#app-sidebar').hasAttribute('inert'), bodyOverflow: document.body.style.overflow })`);
  await evalValue('history.back()');
  await waitPath(`/investigations/${CANONICAL_ID}`, 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#detail-artifact-value'))`)), 6000, 'detail restored mobile');
  await sleep(320);
  const restoredMobile = await evalValue(`({ pathname: location.pathname, idChip: document.querySelector('#investigation-id-chip')?.textContent.trim() ?? null, artifact: document.querySelector('#detail-artifact-value')?.textContent ?? null, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  record(
    'mobile 390×844: off-canvas navigation still works from Investigation Detail (44px links, scroll lock, closes on navigate) and history Back restores the record',
    mobileDrawer.open &&
      mobileDrawer.expanded === 'true' &&
      mobileDrawer.links.length === 10 &&
      mobileDrawer.links.every((l) => l.visible && l.h >= 44 && l.left >= 0 && l.right <= 390) &&
      mobileDrawer.bodyOverflow === 'hidden' &&
      mobileNavAfter.pathname === '/investigation-history' &&
      mobileNavAfter.h1 === 'Investigation History' &&
      mobileNavAfter.drawerClosed &&
      mobileNavAfter.bodyOverflow === '' &&
      restoredMobile.pathname === `/investigations/${CANONICAL_ID}` &&
      restoredMobile.h1 === 'Investigation Detail' &&
      restoredMobile.idChip === CANONICAL_ID &&
      restoredMobile.artifact === CANONICAL_ARTIFACT,
    { mobileDrawer, mobileNavAfter, restoredMobile },
  );

  await setViewport(1440, 900);
  await sleep(360);

  // ============================================================
  // 5. NAVIGATION — HISTORY, OVERVIEW, SEARCH, RELATED, ADVISORY
  // ============================================================
  await clickSelector('#back-to-history-btn');
  await waitPath('/investigation-history');
  const historyPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, body: document.querySelector('main').innerText.replace(/\\s+/g, ' ').trim() })`);
  await evalValue('history.back()');
  await waitPath(`/investigations/${CANONICAL_ID}`, 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#detail-body'))`)), 6000, 'detail after history back');
  await sleep(300);

  await clickText('main nav[aria-label="Breadcrumb"] a', 'Overview', true);
  await waitPath('/overview');
  const overviewPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  await evalValue('history.back()');
  await waitPath(`/investigations/${CANONICAL_ID}`, 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#detail-body'))`)), 6000, 'detail after overview back');
  await sleep(300);

  // Global search → INV-2026-0418 detail
  await setInputValue('#global-search', 'INV-2026-0418');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('a[data-search-result][href="/investigations/INV-2026-0418"]'))`)), 3000, 'search result 0418');
  await clickSelector('a[data-search-result][href="/investigations/INV-2026-0418"]');
  await waitPath('/investigations/INV-2026-0418');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#detail-body'))`)), 6000, '0418 detail');
  await sleep(320);
  const searchDetail = await evalValue(SNAPSHOT_DETAIL);
  await evalValue('history.back()');
  await waitPath(`/investigations/${CANONICAL_ID}`, 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#detail-body'))`)), 6000, 'detail after search back');
  await sleep(300);

  // Related investigations: 0394 → 0361 → 0394
  await clickSelector('#related-table-wrap a[href="/investigations/INV-2026-0361"]');
  await waitPath('/investigations/INV-2026-0361');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#detail-body'))`)), 6000, '0361 detail');
  await sleep(320);
  const related0361 = await evalValue(SNAPSHOT_DETAIL);
  await clickSelector('#related-table-wrap a[href="/investigations/INV-2026-0394"]');
  await waitPath(`/investigations/${CANONICAL_ID}`);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#detail-body'))`)), 6000, '0394 detail via related');
  await sleep(320);
  const relatedBack = await evalValue(SNAPSHOT_DETAIL);

  // View Advisory → Threat Intelligence placeholder → back
  await clickSelector('#view-advisory-link');
  await waitPath('/threat-intelligence');
  const advisoryPage = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, body: document.querySelector('main').innerText.replace(/\\s+/g, ' ').trim() })`);
  await evalValue('history.back()');
  await waitPath(`/investigations/${CANONICAL_ID}`, 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#detail-body'))`)), 6000, 'detail after advisory back');
  await sleep(300);

  record(
    'navigation: Back to Investigation History and Overview breadcrumb work (existing labelled placeholders/Overview intact) and browser Back restores the detail record',
    historyPage.pathname === '/investigation-history' &&
      historyPage.h1 === 'Investigation History' &&
      historyPage.body.includes('Shell placeholder. Screen content will be implemented in a later phase.') &&
      overviewPage.pathname === '/overview' &&
      overviewPage.h1 === 'Overview',
    { historyPage, overviewPage },
  );

  record(
    'global search integration: shell search result for INV-2026-0418 opens its synthetic detail record (High Risk, pay-verify-billing[.]net, 3 findings, empty related state) and Back returns to INV-2026-0394',
    searchDetail.pathname === '/investigations/INV-2026-0418' &&
      searchDetail.idChip === 'INV-2026-0418' &&
      searchDetail.overview.badge === 'High Risk' &&
      searchDetail.overview.artifact === 'pay-verify-billing[.]net' &&
      searchDetail.overview.type === 'URL' &&
      searchDetail.overview.status === 'Completed (Demo)' &&
      searchDetail.findings.rows.length === 3 &&
      searchDetail.findings.count === 'Synthetic demonstration · 3 indicators' &&
      searchDetail.related.rows.length === 0 &&
      searchDetail.related.empty ===
        'No related synthetic demonstration records are linked to this case.' &&
      searchDetail.timeline.items.length === 5 &&
      searchDetail.caseMgmt.notes.length === 1,
    {
      pathname: searchDetail.pathname,
      idChip: searchDetail.idChip,
      badge: searchDetail.overview.badge,
      artifact: searchDetail.overview.artifact,
      findings: searchDetail.findings.rows.length,
      relatedEmpty: searchDetail.related.empty,
    },
  );

  record(
    'related investigations navigation: View Investigation opens INV-2026-0361 with its own record (artifact pkg_****09) and its related link returns to INV-2026-0394 with fresh default local state',
    related0361.pathname === '/investigations/INV-2026-0361' &&
      related0361.idChip === 'INV-2026-0361' &&
      related0361.overview.artifact === 'https://parcel-fee-redelivery[.]com/track?ref=pkg_****09' &&
      related0361.overview.badge === 'High Risk' &&
      related0361.related.rows.length === 1 &&
      related0361.related.rows[0].id === 'INV-2026-0394' &&
      related0361.related.rows[0].actionHref === '/investigations/INV-2026-0394' &&
      relatedBack.pathname === `/investigations/${CANONICAL_ID}` &&
      relatedBack.idChip === CANONICAL_ID &&
      relatedBack.statusPill === 'Completed (Demo)' &&
      relatedBack.timeline.items.length === 5 &&
      relatedBack.caseMgmt.notes.length === 1,
    {
      related0361: { pathname: related0361.pathname, idChip: related0361.idChip, artifact: related0361.overview.artifact, relatedRows: related0361.related.rows },
      relatedBack: { pathname: relatedBack.pathname, idChip: relatedBack.idChip, statusPill: relatedBack.statusPill },
    },
  );

  record(
    'Threat Intelligence References: View Advisory navigates to the existing /threat-intelligence placeholder and Back returns to the detail screen',
    advisoryPage.pathname === '/threat-intelligence' &&
      advisoryPage.h1 === 'Threat Intelligence' &&
      advisoryPage.body.includes('Shell placeholder. Screen content will be implemented in a later phase.'),
    advisoryPage,
  );

  // ============================================================
  // 6. SYNTHETIC RECORD MATRIX
  // ============================================================
  const matrixResults = [];
  for (const item of RECORD_MATRIX) {
    await gotoDetail(item.id);
    const snap = await evalValue(SNAPSHOT_DETAIL);
    const scan = await riskScan();
    const overflow = await quickOverflowScan();
    const expectedCount = `${item.findings} ${item.findings === 1 ? 'indicator' : 'indicators'}`;
    const ok =
      snap.pathname === `/investigations/${item.id}` &&
      snap.statusBanner === 'record' &&
      snap.h1s.length === 1 &&
      snap.h1s[0] === 'Investigation Detail' &&
      snap.title === 'Investigation Detail — ScamSaathi' &&
      snap.idChip === item.id &&
      snap.statusPill === item.status &&
      snap.demoChip === 'Demonstration Data' &&
      snap.overview.badge === item.risk &&
      ALLOWED_RISK.includes(snap.overview.badge) &&
      snap.overview.artifact === item.artifact &&
      snap.overview.type === item.type &&
      snap.overview.status === item.status &&
      snap.findings.rows.length === item.findings &&
      snap.findings.cards.length === item.findings &&
      snap.findings.count === `Synthetic demonstration · ${expectedCount}` &&
      snap.findings.lanes.length === 4 &&
      snap.intel.badge === 'External Verified Intelligence' &&
      snap.intel.status === 'Not checked' &&
      snap.timeline.items.length >= 5 &&
      snap.caseMgmt.notes.length >= 1 &&
      snap.related.rows.length === item.related &&
      (item.related > 0 ? snap.related.cards.length === item.related : snap.related.empty.length > 20) &&
      scan.forbiddenHits.length === 0 &&
      scan.badHits.length === 0 &&
      scan.aiHits.length === 0 &&
      scan.advisoryIdHits.length === 0 &&
      scan.bareCompletedHits.length === 0 &&
      !scan.fullPhoneLeak &&
      scan.hasDemoChip &&
      scan.hasDemoNotice &&
      scan.hasSyntheticWord &&
      overflow.docScrollWidth <= overflow.vw &&
      overflow.offenderCount === 0;
    matrixResults.push({
      id: item.id,
      ok,
      risk: snap.overview.badge,
      status: snap.statusPill,
      artifact: snap.overview.artifact,
      findings: snap.findings.rows.length,
      related: snap.related.rows.length,
      scan: { forbidden: scan.forbiddenHits.length, bad: scan.badHits.length, bareCompleted: scan.bareCompletedHits.length, phoneLeak: scan.fullPhoneLeak },
    });
  }
  record(
    'synthetic record matrix: all six other records (0418, 0417, 0415, 0412, 0361, 0318) render approved classifications, expected artifacts/status/finding counts, separated lanes, honest empty/related states, and clean trust scans',
    matrixResults.every((r) => r.ok),
    matrixResults,
  );

  // 0417 specific unverified community handling
  await gotoDetail('INV-2026-0417');
  const rec0417 = await evalValue(SNAPSHOT_DETAIL);
  record(
    'unverified community provenance (INV-2026-0417): Requires Review (Demo) status, Suspicious classification, unverified community lane + timeline entry, never presented as confirmed or as proof of fraud',
    rec0417.overview.status === 'Requires Review (Demo)' &&
      rec0417.overview.badge === 'Suspicious' &&
      rec0417.findings.lanes[3].body.includes('One unverified synthetic community claim is referenced in the Overview demonstration.') &&
      rec0417.findings.lanes[3].body.includes('It is not confirmed, and report volume is never treated as proof of fraud.') &&
      rec0417.timeline.items.some((i) => i.title === 'Unverified community claim recorded' && i.description.includes('never treated as confirmed')) &&
      rec0417.findings.rows.some((r) => r.indicator === 'Unverified community claim' && r.severity === 'Moderate') &&
      rec0417.related.empty.length > 20 &&
      rec0417.caseMgmt.notes[0].text.includes('remains unverified in this preview'),
    {
      status: rec0417.overview.status,
      risk: rec0417.overview.badge,
      communityLane: rec0417.findings.lanes[3],
      timeline: rec0417.timeline.items.map((i) => i.title),
    },
  );
  await screenshot('detail-record-0417.png', { full: false });

  // 0412 Low Evidence of Risk copy check
  await gotoDetail('INV-2026-0412');
  const rec0412 = await evalValue(SNAPSHOT_DETAIL);
  record(
    'Low Evidence of Risk (INV-2026-0412): single limited indicator and explicit "not a verdict of safety" wording; forbidden "Low Risk" label absent',
    rec0412.overview.badge === 'Low Evidence of Risk' &&
      rec0412.findings.rows.length === 1 &&
      rec0412.findings.rows[0].indicator === 'Brand-like domain keyword' &&
      rec0412.findings.rows[0].explanation.includes('limited evidence and is not a verdict of safety') &&
      rec0412.findings.lanes[3].body.includes('limited synthetic evidence is never presented as a safety verdict'),
    { risk: rec0412.overview.badge, finding: rec0412.findings.rows[0], community: rec0412.findings.lanes[3].body },
  );

  // ============================================================
  // 7. MISSING / INVALID INVESTIGATION IDs
  // ============================================================
  await setViewport(1440, 900);
  await gotoDetail('INV-UNKNOWN-9999');
  const missing = await evalValue(SNAPSHOT_DETAIL);
  const missingScan = await riskScan();
  const missingOverflow = await quickOverflowScan();
  await screenshot('detail-missing-state.png', { full: false });
  record(
    'missing investigation ID: header shows requested ID + No record pill + Demonstration Data chip, no created timestamp/toolbar, and the unavailable card has honest copy + two working navigation CTAs',
    missing.statusBanner === 'missing' &&
      missing.h1s.length === 1 &&
      missing.h1s[0] === 'Investigation Detail' &&
      missing.idChip === 'INV-UNKNOWN-9999' &&
      missing.statusPill === 'No record' &&
      missing.statusPillDashed &&
      missing.demoChip === 'Demonstration Data' &&
      missing.createdText === '' &&
      missing.backLink === null &&
      !missing.exportExists &&
      missing.toolbarButtons.length === 0 &&
      missing.demoNotice.role === null &&
      missing.missing.heading === 'Investigation record unavailable' &&
      missing.missing.body.includes('No synthetic demonstration record exists for this ID.') &&
      missing.missing.body.includes('new investigation submissions are not stored and do not create detail records') &&
      missing.missing.body.includes('No real investigation data was queried.') &&
      missing.missing.links.length === 2 &&
      missing.missing.links[0].id === 'missing-back-btn' &&
      missing.missing.links[0].text === 'Back to Investigation History' &&
      missing.missing.links[0].href === '/investigation-history' &&
      missing.missing.links[1].id === 'missing-overview-btn' &&
      missing.missing.links[1].text === 'Go to Overview' &&
      missing.missing.links[1].href === '/overview' &&
      missing.sectionLabels.length === 1 &&
      missing.sectionLabels[0] === 'Investigation record unavailable' &&
      missingScan.forbiddenHits.length === 0 &&
      missingScan.badHits.length === 0 &&
      missingScan.aiHits.length === 0 &&
      missingScan.hasDemoChip &&
      missingOverflow.docScrollWidth <= missingOverflow.vw &&
      missingOverflow.offenderCount === 0,
    { missing, missingScan, missingOverflow },
  );

  await setViewport(390, 844);
  await sleep(340);
  const missingMobile = await evalValue(`(() => {
    const main = document.querySelector('main');
    const vw = innerWidth;
    const wrapper = main.firstElementChild.getBoundingClientRect();
    const links = Array.from(main.querySelectorAll('section[aria-label="Investigation record unavailable"] a')).map((a) => { const r = a.getBoundingClientRect(); return { id: a.id, w: Math.round(r.width), h: Math.round(r.height), text: a.innerText.trim(), inside: r.left >= wrapper.left - 1 && r.right <= wrapper.right + 1 }; });
    const offenders = Array.from(main.querySelectorAll('*')).filter((el) => { const b = el.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (b.right > vw + 0.5 || b.left < -0.5); }).length;
    return { wrapperWidth: Math.round(wrapper.width), docScrollWidth: document.documentElement.scrollWidth, vw, offenders, links };
  })()`);
  await screenshot('detail-missing-state-mobile.png', { full: false });
  record(
    'missing investigation state (mobile 390×844): fits the viewport with no overflow and both navigation actions meet 44×44px',
    missingMobile.wrapperWidth === 342 &&
      missingMobile.docScrollWidth <= 390 &&
      missingMobile.offenders === 0 &&
      missingMobile.links.length === 2 &&
      missingMobile.links.every((l) => l.w >= 44 && l.h >= 44 && l.inside),
    missingMobile,
  );

  // Missing CTAs work
  await clickSelector('#missing-back-btn');
  await waitPath('/investigation-history');
  const missingBackNav = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  await evalValue('history.back()');
  await waitPath('/investigations/INV-UNKNOWN-9999', 5000);
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('section[aria-label="Investigation record unavailable"]'))`)), 6000, 'missing restored');
  await sleep(300);
  await clickSelector('#missing-overview-btn');
  await waitPath('/overview');
  const missingOverviewNav = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  record(
    'missing investigation CTAs: Back to Investigation History and Go to Overview navigate to their existing routes',
    missingBackNav.pathname === '/investigation-history' &&
      missingBackNav.h1 === 'Investigation History' &&
      missingOverviewNav.pathname === '/overview' &&
      missingOverviewNav.h1 === 'Overview',
    { missingBackNav, missingOverviewNav },
  );

  // Invalid variants
  await setViewport(1440, 900);
  const invalidResults = [];
  for (const [id, label] of [
    ['not-a-real-id', 'not-a-real-id'],
    ['INV-DEMO-ABC123', 'INV-DEMO-ABC123'],
    ['X'.repeat(120), 'long-id'],
  ]) {
    await gotoPath(`/investigations/${id}`);
    await waitFor(async () => Boolean(await evalValue(`document.readyState === 'complete' && Boolean(document.querySelector('main h1'))`)), 8000, label);
    await sleep(320);
    const snap = await evalValue(SNAPSHOT_DETAIL);
    const overflow = await quickOverflowScan();
    invalidResults.push({
      label,
      idChip: snap.idChip,
      statusBanner: snap.statusBanner,
      heading: snap.missing.heading,
      statusPill: snap.statusPill,
      overflowOk: overflow.docScrollWidth <= overflow.vw && overflow.offenderCount === 0,
      truncated: label === 'long-id' ? snap.idChip.endsWith('…') && snap.idChip.length <= 48 : true,
    });
  }
  record(
    'invalid/malformed investigation IDs (arbitrary slug, runtime-style INV-DEMO id, 120-character ID): all open the unavailable state with No record pill, truncated safe ID chip for oversized input, and no overflow',
    invalidResults.every(
      (r) =>
        r.statusBanner === 'missing' &&
        r.heading === 'Investigation record unavailable' &&
        r.statusPill === 'No record' &&
        r.overflowOk &&
        r.truncated,
    ),
    invalidResults,
  );

  // Empty /investigations/ path redirects via existing catch-all route
  await gotoPath('/investigations/');
  await waitFor(async () => (await evalValue('location.pathname')) === '/overview', 5000, 'empty investigations path redirect');
  const emptyPath = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  record(
    '/investigations/ with no ID follows the existing catch-all redirect to Overview',
    emptyPath.pathname === '/overview' && emptyPath.h1 === 'Overview',
    emptyPath,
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
    await gotoPath(`/investigations/${CANONICAL_ID}`, PROD_URL);
    const prodGuard = await evalValue(`({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null, from: history.state?.usr?.from ?? null })`);
    record(
      'production build: unauthenticated detail URL redirects to /login remembering the path',
      prodGuard.pathname === '/login' &&
        prodGuard.h2 === 'Welcome back' &&
        prodGuard.from === `/investigations/${CANONICAL_ID}`,
      prodGuard,
    );

    await setInputValue('#email', DEMO_EMAIL);
    await setInputValue('#password', DEMO_PASSWORD);
    await clickSelector('main button[type="submit"]');
    await waitPath(`/investigations/${CANONICAL_ID}`);
    await waitFor(
      async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('#detail-body'))`)),
      6000,
      'prod detail body',
    );
    await sleep(360);
    const prodSnap = await evalValue(SNAPSHOT_DETAIL);
    const prodRisk = await riskScan();
    const prodOverflow = await quickOverflowScan();
    const prodLayout = await evalValue(DETAIL_LAYOUT_EXPR);
    record(
      'production build: demo login returns to the built Investigation Detail screen with canonical record data, Stitch sections/tables, synthetic labels, clean trust scan, and no overflow',
      prodSnap.pathname === `/investigations/${CANONICAL_ID}` &&
        prodSnap.title === 'Investigation Detail — ScamSaathi' &&
        prodSnap.h1s.length === 1 &&
        prodSnap.h1s[0] === 'Investigation Detail' &&
        prodSnap.idChip === CANONICAL_ID &&
        prodSnap.statusPill === 'Completed (Demo)' &&
        prodSnap.demoChip === 'Demonstration Data' &&
        prodSnap.overview.badge === 'High Risk' &&
        prodSnap.overview.artifact === CANONICAL_ARTIFACT &&
        prodSnap.evidence.extractedRows.length === 3 &&
        prodSnap.findings.rows.length === 3 &&
        prodSnap.findings.lanes.length === 4 &&
        prodSnap.timeline.items.length === 5 &&
        prodSnap.caseMgmt.notes.length === 1 &&
        prodSnap.related.rows.length === 2 &&
        prodRisk.forbiddenHits.length === 0 &&
        prodRisk.badHits.length === 0 &&
        prodRisk.aiHits.length === 0 &&
        prodRisk.advisoryIdHits.length === 0 &&
        prodRisk.bareCompletedHits.length === 0 &&
        !prodRisk.fullPhoneLeak &&
        prodRisk.hasDemoChip &&
        prodRisk.hasDemoNotice &&
        !prodSnap.bodyText.includes('Shell placeholder') &&
        prodOverflow.docScrollWidth <= prodOverflow.vw &&
        prodOverflow.offenderCount === 0 &&
        prodLayout.wrapper.width === 1280 &&
        prodLayout.related.table.visible &&
        prodLayout.findings.table.visible,
      {
        pathname: prodSnap.pathname,
        title: prodSnap.title,
        idChip: prodSnap.idChip,
        statusPill: prodSnap.statusPill,
        risk: prodSnap.overview.badge,
        findings: prodSnap.findings.rows.length,
        related: prodSnap.related.rows.length,
        riskScan: prodRisk,
        overflow: prodOverflow,
        wrapper: prodLayout.wrapper,
      },
    );
    await screenshot('detail-production-preview.png', { full: true });

    // Built-app interaction smoke test: More actions menu + export toast, zero network calls
    await installNetworkSpy();
    await clickSelector('#more-actions-btn');
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="menu"]'))`)), 2500, 'prod menu');
    await sleep(200);
    const prodMenu = await evalValue(`({ items: Array.from(document.querySelectorAll('[role="menu"] [role="menuitem"]')).map((i) => i.innerText.trim()), expanded: document.querySelector('#more-actions-btn')?.getAttribute('aria-expanded') })`);
    await pressKey('Escape', 'Escape', 27);
    await sleep(160);
    const prodMenuClosed = await evalValue(`({ menu: Boolean(document.querySelector('[role="menu"]')), focusOnTrigger: document.activeElement?.id === 'more-actions-btn' })`);
    await clickSelector('#export-case-btn');
    await sleep(220);
    const prodActions = await evalValue(`({ menu: Boolean(document.querySelector('[role="menu"]')), toasts: Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()) })`);
    const prodSpy = await readNetworkSpy();
    record(
      'production build: More actions menu and Export Investigation work in the built bundle with honest unavailability toast, zero network requests, and no downloads',
      prodMenu.items.join('|') === 'Copy Case ID|Mark as Reviewed|Archive Investigation' &&
        prodMenu.expanded === 'true' &&
        !prodMenuClosed.menu &&
        prodMenuClosed.focusOnTrigger &&
        !prodActions.menu &&
        prodActions.toasts.some((t) => t.includes('export is unavailable, so no file was generated')) &&
        downloadEvents.length === 0 &&
        prodSpy.fetch === 0 &&
        prodSpy.xhr === 0 &&
        prodSpy.beacon === 0 &&
        prodSpy.resourceAfter === prodSpy.resourceBefore,
      { prodMenu, prodMenuClosed, prodActions, prodSpy, downloadEvents },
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
