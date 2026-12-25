import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE06_PROD_URL ?? 'http://localhost:4173';
const PORT = 9350;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase06');
const filesDir = path.resolve('node_modules/.tmp/phase06-files');
const outDir = path.resolve('docs/verification/phase-06');

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

const PAGE_TITLE = 'New Investigation';
const PAGE_DESCRIPTION =
  'Analyze suspicious URLs, messages, emails, and phone numbers using evidence-based threat intelligence.';
const TAB_LABELS = ['URL', 'Message', 'Phone Number', 'Email'];
const GUIDELINE_HEADINGS = [
  'Supported Investigation Types',
  'Accepted File Formats',
  'How Investigation Works',
];
const PHONE_OPTIONS = ['+1', '+91', '+44', '+61', '+65', '+49'];

const EXPECTED_INCOMING = {
  url: {
    label: 'URL',
    tabText: 'URL',
    artifact: 'https://pay-verify-billing.net/invoice',
    mode: 'url',
    overviewTab: 'URL',
    chip: 'pay-verify-billing.net',
  },
  message: {
    label: 'Message',
    tabText: 'Message',
    artifact: 'Urgent: Your utility connection is scheduled for disconnection tonight.',
    mode: 'message',
    overviewTab: 'Message',
    chip: 'Utility SMS text',
  },
  phone: {
    label: 'Phone Number',
    tabText: 'Phone Number',
    artifact: '+1-800-555-0194',
    mode: 'phone',
    overviewTab: 'Phone Number',
    chip: '+1-800-555-0194',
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

// Local fixture files for the metadata-only attachment picker. Contents are zeroed
// placeholders; nothing is ever uploaded or read by the app.
const FIXTURE_FILES = {
  screenshot: path.join(filesDir, 'payment_notice_screenshot.png'),
  audio: path.join(filesDir, 'voicemail.mp3'),
  document: path.join(filesDir, 'email_headers.eml'),
  unsupported: path.join(filesDir, 'script.exe'),
};
await writeFile(FIXTURE_FILES.screenshot, Buffer.alloc(418 * 1024));
await writeFile(FIXTURE_FILES.audio, Buffer.alloc(2457));
await writeFile(FIXTURE_FILES.document, Buffer.alloc(100));
await writeFile(FIXTURE_FILES.unsupported, Buffer.alloc(10));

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
    const debug = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, hasSession: Boolean(localStorage.getItem(${JSON.stringify(SESSION_KEY)})) })`);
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

let freshCounter = 0;
// Navigating to the exact same URL would keep history.state on reload; a unique query string
// forces a clean entry so the missing-state behavior can be verified after prefilled visits.
async function gotoFreshInvestigation(base = APP_URL) {
  freshCounter += 1;
  await gotoPath(`/investigations/new?verify=${freshCounter}`, base);
}

async function waitPath(pathname, timeout = 4000) {
  await waitFor(async () => (await evalValue('location.pathname')) === pathname, timeout, `path ${pathname}`);
  await sleep(260);
}

async function waitPathStartsWith(prefix, timeout = 5000) {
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

function record(name, pass, detail) {
  results.checks[name] = { pass: Boolean(pass), detail };
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`,
  );
}

const results = {
  phase: '06',
  startedAt: new Date().toISOString(),
  checks: {},
  screenshots: [],
  consoleErrors,
};

// ------------------------------------------------------------
// Snapshot expressions
// ------------------------------------------------------------

const SNAPSHOT_PAGE = `(() => {
  const main = document.querySelector('main');
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const header = main.querySelector('header');
  const chips = header
    ? Array.from(header.querySelectorAll('span[class*="rounded-sm"][class*="border-outline"]')).map((chip) => ({
        text: txt(chip.querySelector('.truncate') || chip),
        title: chip.getAttribute('title'),
      }))
    : [];
  const crumbs = Array.from(main.querySelectorAll('nav[aria-label="Breadcrumb"] li')).map((li) => {
    const a = li.querySelector('a');
    const label = li.querySelector('[aria-current="page"]') ?? a ?? li;
    return { text: txt(label), href: a ? a.getAttribute('href') : null };
  });
  const tablist = main.querySelector('[role="tablist"]');
  const tabs = tablist ? Array.from(tablist.querySelectorAll('[role="tab"]')) : [];
  const panels = Array.from(main.querySelectorAll('[role="tabpanel"]'));
  const sections = Array.from(main.querySelectorAll('section')).map((s) => ({
    label: s.getAttribute('aria-label'),
    labelledby: s.getAttribute('aria-labelledby'),
    heading: txt(s.querySelector(':scope > div:first-child h2, :scope > div:first-child h3, :scope > h2')),
  }));
  const workspace = main.querySelector('section[aria-label="Investigation input workspace"]');
  const guidelines = main.querySelector('section[aria-label="Investigation guidelines and supported formats"]');
  const form = main.querySelector('form#investigation-form');
  const wrapper = main.firstElementChild;
  const urlInput = main.querySelector('#url-input');
  const msgInput = main.querySelector('#message-input');
  const country = main.querySelector('#phone-country');
  const privacy = main.querySelector('#privacy-info-btn')?.closest('div');
  const actionRow = main.querySelector('#investigate-btn')?.parentElement?.parentElement;
  const demoNote = Array.from(main.querySelectorAll('p')).find((p) => (p.innerText || '').includes('stay in this browser tab'));
  const urlHelper = main.querySelector('#url-helper');
  const badge = main.querySelector('#url-validation-badge');
  return {
    pathname: location.pathname,
    title: document.title,
    h1s: Array.from(main.querySelectorAll('h1')).map((h) => txt(h)),
    description: txt(header?.querySelector('p')),
    crumbs,
    chips,
    h2s: Array.from(main.querySelectorAll('h2')).map((h) => txt(h)),
    h3s: Array.from(main.querySelectorAll('h3')).map((h) => txt(h)),
    sections,
    wrapperChildren: wrapper ? Array.from(wrapper.children).map((el) => el.tagName) : [],
    form: { exists: Boolean(form), noValidate: form?.hasAttribute('novalidate') ?? false },
    workspace: workspace ? { paddingLeft: getComputedStyle(workspace).paddingLeft, ariaLabel: workspace.getAttribute('aria-label') } : null,
    tablist: tablist
      ? {
          label: tablist.getAttribute('aria-label'),
          count: tabs.length,
          labels: tabs.map((t) => txt(t)),
          selected: tabs.filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => txt(t)),
          tabbable: tabs.filter((t) => t.tabIndex === 0).length,
          allHaveIcons: tabs.every((t) => Boolean(t.querySelector('svg'))),
          iconsHidden: tabs.every((t) => Array.from(t.querySelectorAll('svg')).every((svg) => svg.getAttribute('aria-hidden') === 'true')),
          controlsAllResolve: tabs.every((t) => Boolean(t.getAttribute('aria-controls') && document.getElementById(t.getAttribute('aria-controls')))),
        }
      : null,
    panels: panels.map((p) => ({
      id: p.id,
      labelledby: p.getAttribute('aria-labelledby'),
      labelledbyResolves: Boolean(p.getAttribute('aria-labelledby') && document.getElementById(p.getAttribute('aria-labelledby'))),
      hidden: p.hidden,
      visible: !p.hidden && p.getBoundingClientRect().height > 0,
    })),
    url: {
      badgeText: txt(badge),
      badgeLive: badge?.getAttribute('aria-live') ?? null,
      helper: txt(urlHelper),
      hasStatusIcon: Boolean(main.querySelector('#url-status-icon')),
      value: urlInput?.value ?? null,
      type: urlInput?.getAttribute('type') ?? null,
      fontFamily: urlInput ? getComputedStyle(urlInput).fontFamily : null,
      height: urlInput ? Math.round(urlInput.getBoundingClientRect().height) : 0,
    },
    message: {
      value: msgInput?.value ?? null,
      rows: msgInput?.getAttribute('rows') ?? null,
      maxLength: msgInput?.getAttribute('maxlength') ?? null,
      placeholder: msgInput?.getAttribute('placeholder') ?? null,
      counter: txt(main.querySelector('#message-char-count')),
      helper: txt(main.querySelector('#message-helper')),
    },
    phone: {
      options: country ? Array.from(country.options).map((o) => o.value) : [],
      country: country?.value ?? null,
      countryLabel: country?.getAttribute('aria-label') ?? null,
      inputType: main.querySelector('#phone-input')?.getAttribute('type') ?? null,
      placeholder: main.querySelector('#phone-input')?.getAttribute('placeholder') ?? null,
      contextLabel: txt(main.querySelector('label[for="phone-context"]')),
      contextPlaceholder: main.querySelector('#phone-context')?.getAttribute('placeholder') ?? null,
      value: main.querySelector('#phone-input')?.value ?? null,
      contextValue: main.querySelector('#phone-context')?.value ?? null,
      height: main.querySelector('#phone-input') ? Math.round(main.querySelector('#phone-input').getBoundingClientRect().height) : 0,
      selectHeight: country ? Math.round(country.getBoundingClientRect().height) : 0,
    },
    email: {
      senderPlaceholder: main.querySelector('#email-sender')?.getAttribute('placeholder') ?? null,
      subjectPlaceholder: main.querySelector('#email-subject')?.getAttribute('placeholder') ?? null,
      bodyPlaceholder: main.querySelector('#email-body')?.getAttribute('placeholder') ?? null,
      sender: main.querySelector('#email-sender')?.value ?? null,
      subject: main.querySelector('#email-subject')?.value ?? null,
      body: main.querySelector('#email-body')?.value ?? null,
    },
    attachments: {
      listPresent: Boolean(main.querySelector('#attachment-list')),
      demoNote: txt(demoNote),
      dropTitle: txt(Array.from(main.querySelectorAll('p')).find((p) => (p.innerText || '').includes('Drag and drop files here'))),
      formats: txt(Array.from(main.querySelectorAll('p')).find((p) => (p.innerText || '').includes('Max 25 MB each'))),
      browseLabel: txt(main.querySelector('#browse-files-btn')),
      accept: main.querySelector('#file-input')?.getAttribute('accept') ?? null,
      multiple: main.querySelector('#file-input')?.hasAttribute('multiple') ?? false,
    },
    privacy: {
      title: txt(main.querySelector('h3')),
      bullets: Array.from(main.querySelectorAll('h3 + ul li')).map((li) => txt(li)),
      button: txt(main.querySelector('#privacy-info-btn')),
    },
    actions: {
      disclaimer: txt(actionRow?.querySelector('p')),
      clearLabel: txt(main.querySelector('#clear-form-btn')),
      submitLabel: txt(main.querySelector('#investigate-btn')),
      liveRegion: txt(main.querySelector('#investigate-btn')?.closest('form')?.querySelector('p[role="status"]')),
      rowButtons: Array.from(main.querySelectorAll('#clear-form-btn, #investigate-btn')).map((b) => txt(b)),
    },
    guidelines: guidelines
      ? {
          ariaLabel: guidelines.getAttribute('aria-label'),
          columns: Array.from(guidelines.children).map((col) => ({
            heading: txt(col.querySelector('h2')),
            body: txt(col.querySelector('p')),
            hasIcon: Boolean(col.querySelector('svg[aria-hidden="true"]')),
          })),
        }
      : null,
    demoBanner: Boolean(main.querySelector('#demo-context-banner')),
    bodyText: document.body.innerText,
  };
})()`;

const SNAPSHOT_ACTIVE = `(() => {
  const main = document.querySelector('main');
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const tabs = Array.from(main.querySelectorAll('[role="tab"]'));
  const panels = Array.from(main.querySelectorAll('[role="tabpanel"]'));
  const activeTab = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
  return {
    selectedLabel: activeTab ? txt(activeTab) : null,
    selectedCount: tabs.filter((t) => t.getAttribute('aria-selected') === 'true').length,
    tabbable: tabs.filter((t) => t.tabIndex === 0).map((t) => txt(t)),
    visiblePanels: panels.filter((p) => !p.hidden && p.getBoundingClientRect().height > 0).map((p) => p.id),
    visiblePanelCount: panels.filter((p) => !p.hidden && p.getBoundingClientRect().height > 0).length,
    activeControls: activeTab ? activeTab.getAttribute('aria-controls') : null,
    activePanelLabelledby: activeTab
      ? (document.getElementById(activeTab.getAttribute('aria-controls') || '')?.getAttribute('aria-labelledby') ?? null)
      : null,
    activeTabId: activeTab?.id ?? null,
    activeControl: document.activeElement?.getAttribute('role') === 'tab' ? txt(document.activeElement) : null,
    activeElementId: document.activeElement?.id ?? null,
    activeElementOutline: (() => {
      const el = document.activeElement;
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, boxShadow: cs.boxShadow };
    })(),
  };
})()`;

const SNAPSHOT_ERRORS = `(() => {
  const main = document.querySelector('main');
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const fields = ['url-input', 'message-input', 'phone-input', 'email-sender', 'email-subject', 'email-body'];
  const read = (id) => {
    const el = document.getElementById(id);
    if (!el) return null;
    const describedby = (el.getAttribute('aria-describedby') || '').split(/\\s+/).filter(Boolean);
    return {
      ariaInvalid: el.getAttribute('aria-invalid'),
      describedby,
      describedbyResolve: describedby.map((token) => ({ token, exists: Boolean(document.getElementById(token)) })),
      errorText: describedby.map((token) => txt(document.getElementById(token))).filter(Boolean).join(' | '),
    };
  };
  const alerts = Array.from(main.querySelectorAll('[role="alert"]')).map((el) => txt(el));
  const out = { alerts, activeElementId: document.activeElement?.id ?? null, pathname: location.pathname };
  fields.forEach((id) => { out[id] = read(id); });
  return out;
})()`;

const SNAPSHOT_LIST = `(() => {
  const list = document.querySelector('#attachment-list');
  if (!list) return { present: false, items: [] };
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  return {
    present: true,
    ariaLabel: list.getAttribute('aria-label'),
    items: Array.from(list.querySelectorAll('li')).map((li) => {
      const btn = li.querySelector('button');
      const r = btn?.getBoundingClientRect();
      return {
        text: txt(li),
        name: txt(li.querySelector('.font-mono')),
        meta: txt(li.querySelector('.font-mono')?.parentElement?.querySelector('span:last-child')),
        removeLabel: btn?.getAttribute('aria-label') ?? null,
        removeText: txt(btn),
        removeHeight: r ? Math.round(r.height) : 0,
        hasIcon: Boolean(li.querySelector('svg[aria-hidden="true"]')),
      };
    }),
  };
})()`;

const LAYOUT_EXPR = `(() => {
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
  const section = main.querySelector('section[aria-label="Investigation input workspace"]');
  const guidelines = main.querySelector('section[aria-label="Investigation guidelines and supported formats"]');
  const tablist = main.querySelector('[role="tablist"]');
  const wrapper = main.firstElementChild;
  const offenders = [];
  main.querySelectorAll('*').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    if (r.right > vw + 0.5 || r.left < -0.5) {
      offenders.push({ tag: el.tagName.toLowerCase(), text: (el.innerText || '').trim().slice(0, 32), left: Math.round(r.left), right: Math.round(r.right) });
    }
  });
  const sectionR = section.getBoundingClientRect();
  const interactive = Array.from(main.querySelectorAll('button, [role="tab"], a[href], input, select, textarea')).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !el.closest('[aria-hidden="true"]');
  });
  const controls = interactive.map((el) => {
    const r = el.getBoundingClientRect();
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      label: (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || el.id || '').replace(/\\s+/g, ' ').trim().slice(0, 36),
      left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom),
      w: Math.round(r.width), h: Math.round(r.height),
      inWorkspaceSection: section.contains(el),
      insideSectionX: r.left >= sectionR.left - 1 && r.right <= sectionR.right + 1,
      insideSectionY: r.top >= sectionR.top - 1 && r.bottom <= sectionR.bottom + 1,
    };
  });
  const overlapPairs = [];
  for (let i = 0; i < interactive.length; i += 1) {
    for (let j = i + 1; j < interactive.length; j += 1) {
      const a = interactive[i].getBoundingClientRect();
      const b = interactive[j].getBoundingClientRect();
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 1 && h > 1) {
        overlapPairs.push({ a: interactive[i].id || interactive[i].innerText?.slice(0, 20), b: interactive[j].id || interactive[j].innerText?.slice(0, 20) });
      }
    }
  }
  const buttons = Array.from(main.querySelectorAll('button')).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  const clippedButtons = buttons.filter((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map((b) => (b.innerText || b.id || '').replace(/\\s+/g, ' ').trim().slice(0, 32));
  const clippedLabels = Array.from(main.querySelectorAll('label, h1, h2, h3')).filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
  }).map((el) => (el.innerText || '').trim().slice(0, 32));
  const tabs = Array.from(main.querySelectorAll('[role="tab"]')).map((t) => ({ text: t.innerText.trim(), ...box(t) }));
  const actionRow = main.querySelector('#clear-form-btn')?.parentElement?.parentElement;
  const actionButtons = Array.from(main.querySelectorAll('#clear-form-btn, #investigate-btn')).map((b) => ({ id: b.id, text: b.innerText.trim(), ...box(b), fontSize: getComputedStyle(b).fontSize }));
  const actionNote = actionRow?.querySelector('p');
  const privacyCard = main.querySelector('#privacy-info-btn')?.closest('div');
  const privacyBtn = main.querySelector('#privacy-info-btn');
  const menuButton = document.querySelector('button[aria-label="Open navigation"]');
  return {
    vw, vh,
    docScrollWidth: doc.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    mainScrollWidth: main.scrollWidth,
    mainClientWidth: main.clientWidth,
    wrapper: box(wrapper),
    main: box(main),
    section: { ...box(section), display: getComputedStyle(section).display, flexDirection: getComputedStyle(section).flexDirection, paddingLeft: getComputedStyle(section).paddingLeft },
    guidelines: { ...box(guidelines), columns: getComputedStyle(guidelines).gridTemplateColumns, columnBoxes: guidelines ? Array.from(guidelines.children).map(box) : [] },
    tablist: { ...box(tablist), columns: getComputedStyle(tablist).gridTemplateColumns, display: getComputedStyle(tablist).display },
    tabs,
    tabsRowLayout: tabs.length === 4 && tabs[0].top === tabs[1].top && tabs[1].top === tabs[2].top && tabs[2].top === tabs[3].top,
    tabsGridLayout: tabs.length === 4 && tabs[0].top === tabs[1].top && tabs[2].top === tabs[3].top && tabs[0].left === tabs[2].left && tabs[1].left === tabs[3].left && tabs[2].top > tabs[0].bottom,
    offenderCount: offenders.length,
    offenders: offenders.slice(0, 8),
    controls,
    controlsOutsideSection: controls.filter((c) => c.inWorkspaceSection && (!c.insideSectionX || !c.insideSectionY)),
    overlapPairs,
    clippedButtons,
    clippedLabels,
    actionButtons,
    actionNote: box(actionNote),
    privacyCard: box(privacyCard),
    privacyBtn: box(privacyBtn),
    menuButton: menuButton ? { ...box(menuButton), display: getComputedStyle(menuButton).display } : null,
    aside: box(document.querySelector('#app-sidebar')),
    topbar: box(document.querySelector('header.sticky')),
  };
})()`;

const TOUCH_EXPR = `(() => {
  const els = Array.from(document.querySelectorAll('main button, main a[href], main input, main select, main textarea, main [role="tab"]'));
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
      id: el.id || null,
      label: (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder') || '').replace(/\\s+/g, ' ').trim().slice(0, 34),
      w: Math.round(r.width),
      h: Math.round(r.height),
    });
  }
  return out;
})()`;

const A11Y_EXPR = `(() => {
  const main = document.querySelector('main');
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const txt = (el) => (el?.innerText || '').replace(/\\s+/g, ' ').trim();
  const ids = Array.from(document.querySelectorAll('[id]')).map((el) => el.id);
  const dupIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  const headings = Array.from(main.querySelectorAll('h1, h2, h3, h4, h5, h6')).filter(visible).map((h) => ({ tag: h.tagName, text: txt(h) }));
  const controls = Array.from(document.querySelectorAll('main button, main a[href], main input, main select, main textarea')).filter(visible);
  const unnamed = controls.filter((el) => {
    const name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || (el.labels && el.labels[0]?.textContent) || '').trim();
    return name.length === 0;
  }).map((el) => el.tagName.toLowerCase() + '#' + (el.id || el.className.slice(0, 24)));
  const formControls = Array.from(main.querySelectorAll('input:not([type="hidden"]), select, textarea')).map((el) => ({
    id: el.id,
    type: el.getAttribute('type'),
    visible: visible(el),
    name: ((el.labels && el.labels[0]?.textContent.trim()) || el.getAttribute('aria-label') || '').trim(),
    ariaHidden: el.getAttribute('aria-hidden'),
    tabIndex: el.tabIndex,
  }));
  const tablist = main.querySelector('[role="tablist"]');
  const tabs = tablist ? Array.from(tablist.querySelectorAll('[role="tab"]')) : [];
  const tabInfo = tabs.map((t) => {
    const controlsId = t.getAttribute('aria-controls');
    const panel = controlsId ? document.getElementById(controlsId) : null;
    return {
      id: t.id,
      label: txt(t),
      selected: t.getAttribute('aria-selected'),
      tabIndex: t.tabIndex,
      controls: controlsId,
      controlsResolve: Boolean(panel),
      panelRole: panel?.getAttribute('role') ?? null,
      panelLabelledbyMatches: panel?.getAttribute('aria-labelledby') === t.id,
      panelHidden: panel?.hidden ?? null,
    };
  });
  const liveRegions = Array.from(document.querySelectorAll('[aria-live], [role="status"], [role="alert"]')).map((el) => ({
    tag: el.tagName.toLowerCase(),
    role: el.getAttribute('role'),
    live: el.getAttribute('aria-live'),
    text: txt(el).slice(0, 48),
  }));
  const sections = Array.from(main.querySelectorAll('section')).filter(visible).map((s) => ({
    ariaLabel: s.getAttribute('aria-label'),
    ariaLabelledby: s.getAttribute('aria-labelledby'),
    labelledbyIsHeading: s.getAttribute('aria-labelledby') ? ['H1', 'H2', 'H3'].includes(document.getElementById(s.getAttribute('aria-labelledby'))?.tagName ?? '') : null,
  }));
  const fileInput = main.querySelector('#file-input');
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
    tablist: tablist ? { label: tablist.getAttribute('aria-label'), count: tabs.length } : null,
    tabs: tabInfo,
    liveRegions,
    sections,
    breadcrumbNav: Boolean(main.querySelector('nav[aria-label="Breadcrumb"]')),
    sidebarNav: Boolean(document.querySelector('#app-sidebar nav')),
    imagesWithoutAlt: Array.from(document.querySelectorAll('img')).filter((img) => !img.hasAttribute('alt')).length,
    fileInput: fileInput ? { ariaHidden: fileInput.getAttribute('aria-hidden'), tabIndex: fileInput.tabIndex } : null,
  };
})()`;

async function riskScan() {
  return evalValue(`(() => {
    const text = document.body.innerText;
    const forbidden = [/\\bSafe\\b/i, /\\bNo Risk\\b/i, /\\bVerified Safe\\b/i, /\\bLow Risk\\b/i];
    const forbiddenHits = forbidden.filter((r) => r.test(text)).map((r) => ({ pattern: String(r), match: (text.match(r) || [])[0] }));
    const badClaims = ['Investigation queued in isolated sandbox', 'queued in isolated sandbox', 'interactive sandbox'].filter((s) => text.includes(s));
    return {
      forbiddenHits,
      badClaims,
      hasDemoChip: text.includes('Demonstration Mode'),
      hasAssessmentNote: text.includes('not guarantees of safety or fraud'),
    };
  })()`);
}

async function activeSnapshot() {
  return evalValue(SNAPSHOT_ACTIVE);
}

async function readErrors() {
  return evalValue(SNAPSHOT_ERRORS);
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

async function auditViewport(label, width, height) {
  const layout = await evalValue(LAYOUT_EXPR);
  const a11y = await evalValue(A11Y_EXPR);
  const risk = await riskScan();
  const docOk =
    layout.docScrollWidth <= layout.vw &&
    layout.bodyScrollWidth <= layout.vw &&
    layout.mainScrollWidth <= layout.mainClientWidth + 1 &&
    layout.offenderCount === 0;
  const controlsOk =
    layout.controlsOutsideSection.length === 0 &&
    layout.overlapPairs.length === 0 &&
    layout.clippedButtons.length === 0 &&
    layout.clippedLabels.length === 0;
  record(
    `${label}: no horizontal overflow, no element past the viewport, no overlapping or clipped controls`,
    docOk && controlsOk,
    {
      vw: layout.vw,
      vh: layout.vh,
      docScrollWidth: layout.docScrollWidth,
      bodyScrollWidth: layout.bodyScrollWidth,
      mainScrollWidth: layout.mainScrollWidth,
      mainClientWidth: layout.mainClientWidth,
      wrapper: layout.wrapper,
      section: layout.section,
      offenderCount: layout.offenderCount,
      offenders: layout.offenders,
      controlsOutsideSection: layout.controlsOutsideSection,
      overlapPairs: layout.overlapPairs,
      clippedButtons: layout.clippedButtons,
      clippedLabels: layout.clippedLabels,
    },
  );
  record(
    `${label}: risk and honesty scan — no forbidden risk terms, no dishonest sandbox/safety claims, demonstration labelling present`,
    risk.forbiddenHits.length === 0 &&
      risk.badClaims.length === 0 &&
      risk.hasDemoChip &&
      risk.hasAssessmentNote,
    risk,
  );
  const expectedHeadings =
    a11y.h1Count === 1 &&
    a11y.h1 === PAGE_TITLE &&
    a11y.h2s.join(' | ') === '1. Select Artifact Type | 2. Evidence Attachments | Supported Investigation Types | Accepted File Formats | How Investigation Works' &&
    a11y.h3s.join(' | ') === 'Privacy & Data Handling';
  const tabsOk =
    a11y.tablist &&
    a11y.tablist.label === 'Artifact input modes' &&
    a11y.tablist.count === 4 &&
    a11y.tabs.length === 4 &&
    a11y.tabs.every((t) => t.controlsResolve && t.panelRole === 'tabpanel' && t.panelLabelledbyMatches) &&
    a11y.tabs.filter((t) => t.selected === 'true').length === 1 &&
    a11y.tabs.filter((t) => t.tabIndex === 0).length === 1 &&
    a11y.tabs.filter((t) => t.selected === 'true').every((t) => t.panelHidden === false) &&
    a11y.tabs.filter((t) => t.selected !== 'true').every((t) => t.panelHidden === true);
  const controlsOkA11y =
    a11y.unnamed.length === 0 &&
    a11y.formControls
      .filter((c) => c.id !== 'file-input')
      .every((c) => c.name.length > 0) &&
    a11y.fileInput &&
    a11y.fileInput.ariaHidden === 'true' &&
    a11y.fileInput.tabIndex === -1;
  const sectionsOk =
    a11y.sections.some((s) => s.ariaLabel === 'Investigation input workspace') &&
    a11y.sections.some((s) => s.ariaLabel === 'Investigation guidelines and supported formats') &&
    a11y.breadcrumbNav &&
    a11y.sidebarNav;
  record(
    `${label}: accessibility structure (heading hierarchy, named controls, tab/panel wiring, unique ids, live regions)`,
    a11y.lang === 'en' &&
      expectedHeadings &&
      controlsOkA11y &&
      tabsOk &&
      sectionsOk &&
      a11y.dupIds.length === 0 &&
      a11y.imagesWithoutAlt === 0 &&
      a11y.liveRegions.some((r) => r.live === 'polite') &&
      a11y.liveRegions.some((r) => r.role === 'status'),
    {
      h1: a11y.h1,
      h1Count: a11y.h1Count,
      h2s: a11y.h2s,
      h3s: a11y.h3s,
      unnamed: a11y.unnamed,
      formControls: a11y.formControls,
      dupIds: a11y.dupIds,
      tablist: a11y.tablist,
      tabs: a11y.tabs,
      liveRegions: a11y.liveRegions,
      sections: a11y.sections,
      fileInput: a11y.fileInput,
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
  await send('DOM.enable');
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });

  await setViewport(1440, 900);
  await gotoPath('/login');
  await clearStorage();

  // ============================================================
  // 1. ROUTE PROTECTION, DEMO LOGIN, SHELL NAVIGATION
  // ============================================================
  await gotoPath('/investigations/new');
  const unauth = await evalValue(
    `({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim(), hasSession: Boolean(localStorage.getItem(${JSON.stringify(SESSION_KEY)})), from: history.state?.usr?.from ?? null })`,
  );
  record(
    'unauthenticated /investigations/new redirects to /login (remembering the requested path) and does not mount the investigation form',
    unauth.pathname === '/login' &&
      unauth.h2 === 'Welcome back' &&
      !unauth.hasSession &&
      unauth.from === '/investigations/new',
    unauth,
  );

  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  // Login returns to the originally requested protected path recorded in location.state.from.
  await waitPath('/investigations/new');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar'))`)), 5000, 'shell sidebar');
  const loginReturn = await evalValue(`({ pathname: location.pathname, hasShell: Boolean(document.querySelector('#app-sidebar')), h1: document.querySelector('main h1')?.textContent.trim() ?? null })`);
  record(
    'demo login after a protected redirect returns to /investigations/new inside the authenticated shell',
    loginReturn.pathname === '/investigations/new' &&
      loginReturn.hasShell &&
      loginReturn.h1 === PAGE_TITLE,
    loginReturn,
  );
  // The login form without "remember" keeps the demo session in memory only; persist the same
  // synthetic session so full-page reloads in later verification groups stay authenticated.
  await seedSession();
  // Exercise sidebar navigation between Overview and New Investigation.
  await clickSelector('#app-sidebar a[aria-label="Overview"]');
  await waitPath('/overview');
  await clickSelector('#app-sidebar a[aria-label="New Investigation"]');
  await waitPath('/investigations/new');
  const viaShell = await evalValue(`(() => {
    const link = document.querySelector('#app-sidebar a[aria-label="New Investigation"]');
    const main = document.querySelector('main');
    return {
      pathname: location.pathname,
      h1: main.querySelector('h1')?.textContent.trim() ?? null,
      title: document.title,
      navActive: link?.getAttribute('aria-current') === 'page',
      navLabel: link?.getAttribute('aria-label') ?? null,
      hasSidebar: Boolean(document.querySelector('#app-sidebar')),
      hasTopbar: Boolean(document.querySelector('header.sticky')),
      topbarNewInvestigation: Array.from(document.querySelectorAll('header.sticky a, header.sticky button')).some((el) => (el.innerText || '').trim() === 'New Investigation'),
      state: history.state?.usr ?? null,
    };
  })()`);
  record(
    'demo login + sidebar navigation: opens /investigations/new inside the shell with active New Investigation nav item and title',
    viaShell.pathname === '/investigations/new' &&
      viaShell.h1 === PAGE_TITLE &&
      viaShell.title === `${PAGE_TITLE} — ScamSaathi` &&
      viaShell.navActive &&
      viaShell.navLabel === 'New Investigation' &&
      viaShell.hasSidebar &&
      viaShell.hasTopbar &&
      viaShell.topbarNewInvestigation &&
      viaShell.state === null,
    viaShell,
  );

  // ============================================================
  // 2. PAGE STRUCTURE + STITCH CONTENT (desktop 1440x900)
  // ============================================================
  const page = await evalValue(SNAPSHOT_PAGE);
  record(
    'header: breadcrumb, single h1, Stitch description, Personal Workspace + Demonstration Mode chips',
    page.h1s.length === 1 &&
      page.h1s[0] === PAGE_TITLE &&
      page.description === PAGE_DESCRIPTION &&
      page.crumbs.length === 2 &&
      page.crumbs[0].text === 'Overview' &&
      page.crumbs[0].href === '/overview' &&
      page.crumbs[1].text === PAGE_TITLE &&
      page.crumbs[1].href === null &&
      page.chips.length === 2 &&
      page.chips[0].text === 'Personal Workspace' &&
      page.chips[1].text === 'Demonstration Mode' &&
      Boolean(page.chips[1].title?.includes('no real analysis')),
    { h1: page.h1s, description: page.description, crumbs: page.crumbs, chips: page.chips },
  );
  record(
    'structure: header → form workspace → guidelines, Stitch headings (h2/h3), privacy card, and actions',
    page.wrapperChildren.join('|') === 'HEADER|FORM|SECTION' &&
      page.form.exists &&
      page.form.noValidate &&
      page.sections.some((s) => s.label === 'Investigation input workspace') &&
      page.h2s.join(' | ') === '1. Select Artifact Type | 2. Evidence Attachments | Supported Investigation Types | Accepted File Formats | How Investigation Works' &&
      page.h3s.join(' | ') === 'Privacy & Data Handling' &&
      page.privacy.bullets.length === 3 &&
      page.privacy.bullets[0] === 'Personal information is handled carefully and isolated to your workspace.' &&
      page.privacy.bullets[1] === 'Sensitive identifiers should be removed before any community sharing.' &&
      page.privacy.bullets[2] === 'Submitting an investigation does not automatically publish a community report.' &&
      page.privacy.button === 'Privacy details' &&
      page.actions.disclaimer === 'Investigation results are evidence-based assessments, not guarantees of safety or fraud.' &&
      page.actions.clearLabel === 'Clear Form' &&
      page.actions.submitLabel === 'Investigate Artifact' &&
      page.actions.rowButtons.join('|') === 'Clear Form|Investigate Artifact' &&
      page.guidelines?.ariaLabel === 'Investigation guidelines and supported formats' &&
      page.guidelines.columns.map((c) => c.heading).join(' | ') === GUIDELINE_HEADINGS.join(' | ') &&
      page.guidelines.columns.every((c) => c.hasIcon && c.body.length > 40),
    {
      wrapperChildren: page.wrapperChildren,
      h2s: page.h2s,
      h3s: page.h3s,
      privacy: page.privacy,
      actions: page.actions,
      guidelines: page.guidelines,
    },
  );
  record(
    'honest demonstration copy: URL helper and How Investigation Works describe the full product without implying live analysis here',
    page.url.helper.includes('In the full product') &&
      page.url.helper.includes('This demonstration preview checks URL format only.') &&
      page.guidelines.columns[2].body.includes('This demonstration preview performs no external checks.') &&
      page.attachments.demoNote.includes('not uploaded, stored, or analyzed') &&
      !page.bodyText.includes('queued in isolated sandbox'),
    {
      urlHelper: page.url.helper,
      worksBody: page.guidelines.columns[2].body,
      demoNote: page.attachments.demoNote,
    },
  );
  record(
    'mode selector: Stitch 4-tab tablist with icons and matching tabpanels; URL selected by default',
    page.tablist?.label === 'Artifact input modes' &&
      page.tablist.count === 4 &&
      page.tablist.labels.join('|') === TAB_LABELS.join('|') &&
      page.tablist.selected.join('|') === 'URL' &&
      page.tablist.tabbable === 1 &&
      page.tablist.allHaveIcons &&
      page.tablist.iconsHidden &&
      page.tablist.controlsAllResolve &&
      page.panels.length === 4 &&
      page.panels.every((p) => p.labelledbyResolves) &&
      page.panels.filter((p) => !p.hidden && p.visible).length === 1 &&
      page.panels.every((p) => p.hidden === (p.id !== page.panels.find((x) => !x.hidden)?.id)),
    { tablist: page.tablist, panels: page.panels },
  );
  record(
    'initial URL panel: exact Stitch label, idle badge, mono input, and no fabricated attachments or fake seeded file',
    page.url.badgeText === 'Include http:// or https://' &&
      page.url.badgeLive === 'polite' &&
      page.url.type === 'url' &&
      page.url.value === '' &&
      page.url.height >= 44 &&
      page.url.fontFamily?.includes('JetBrains Mono') &&
      page.message.counter === '0 / 2,000 characters' &&
      page.message.maxLength === '2000' &&
      page.message.rows === '6' &&
      page.phone.options.join('|') === PHONE_OPTIONS.join('|') &&
      page.phone.country === '+1' &&
      page.phone.countryLabel === 'Country code' &&
      page.phone.inputType === 'tel' &&
      page.phone.placeholder === '555-0194' &&
      page.email.senderPlaceholder === 'support@example-verify.com' &&
      page.email.bodyPlaceholder === 'Paste the email body, links, or raw authentication headers here...' &&
      !page.attachments.listPresent &&
      page.attachments.dropTitle === 'Drag and drop files here, or browse from your device' &&
      page.attachments.formats === 'Screenshots (PNG, JPG, WebP), Documents (PDF, TXT, EML), Audio (MP3, WAV, M4A) · Max 25 MB each' &&
      page.attachments.browseLabel === 'Browse files' &&
      page.attachments.accept === '.png,.jpg,.jpeg,.webp,.pdf,.txt,.eml,.mp3,.wav,.m4a' &&
      page.attachments.multiple &&
      page.actions.liveRegion === '',
    {
      url: page.url,
      message: page.message,
      phone: page.phone,
      email: page.email,
      attachments: page.attachments,
      actions: page.actions,
    },
  );
  await screenshot('new-investigation-desktop-1440.png', { full: true });
  await screenshot('new-investigation-desktop-1440-viewport.png', { full: false });

  // ============================================================
  // 3. URL MODE — LIVE FORMAT FEEDBACK
  // ============================================================
  await setInputValue('#url-input', 'pay-verify-billing.net');
  const urlBad = await evalValue(`({
    badge: document.querySelector('#url-validation-badge')?.textContent.trim(),
    icon: Boolean(document.querySelector('#url-status-icon')),
    error: Boolean(document.querySelector('#url-input-error')),
  })`);
  await setInputValue('#url-input', 'https://pay-verify-billing.net/invoice');
  const urlGood = await evalValue(`({
    badge: document.querySelector('#url-validation-badge')?.textContent.trim(),
    icon: Boolean(document.querySelector('#url-status-icon')),
    iconHidden: document.querySelector('#url-status-icon svg')?.getAttribute('aria-hidden'),
    error: Boolean(document.querySelector('#url-input-error')),
    value: document.querySelector('#url-input')?.value,
    badgeWeight: (() => { const el = document.querySelector('#url-validation-badge'); return el ? getComputedStyle(el).fontWeight : null; })(),
    badgeLive: document.querySelector('#url-validation-badge')?.getAttribute('aria-live'),
  })`);
  record(
    'URL mode: live format badge and status icon track invalid vs valid URL format; demonstration helper is shown',
    urlBad.badge === 'Enter a complete URL (e.g. https://example.com)' &&
      !urlBad.icon &&
      !urlBad.error &&
      urlGood.badge === 'Valid URL format' &&
      urlGood.icon &&
      urlGood.iconHidden === 'true' &&
      !urlGood.error &&
      urlGood.value === 'https://pay-verify-billing.net/invoice' &&
      urlGood.badgeLive === 'polite' &&
      Number(urlGood.badgeWeight) >= 500,
    { urlBad, urlGood },
  );
  await screenshot('new-investigation-url-mode.png', { full: true });

  // ============================================================
  // 4. MESSAGE MODE — MODE SWITCH, COUNTER, VERBATIM TEXT
  // ============================================================
  await clickText('main [role="tab"]', 'Message', true);
  const messageActive = await activeSnapshot();
  const msgText =
    'Urgent: Your utility connection is scheduled for disconnection tonight.\nPay now: https://bit.ly/demo';
  await setInputValue('#message-input', msgText);
  const messageData = await evalValue(`(() => {
    const el = document.querySelector('#message-input');
    return {
      value: el.value,
      counter: document.querySelector('#message-char-count')?.textContent.trim(),
      helper: document.querySelector('#message-helper')?.textContent.trim(),
    };
  })()`);
  record(
    'Message mode: selecting the tab shows only its panel (aria-controls/labelledby synced), and the textarea preserves text verbatim with live character count',
    messageActive.selectedLabel === 'Message' &&
      messageActive.selectedCount === 1 &&
      messageActive.tabbable.join('|') === 'Message' &&
      messageActive.visiblePanelCount === 1 &&
      messageActive.activeControls === messageActive.visiblePanels[0] &&
      messageActive.activePanelLabelledby === messageActive.activeTabId &&
      messageData.value === msgText &&
      messageData.counter === `${msgText.length.toLocaleString('en-US')} / 2,000 characters` &&
      messageData.helper === 'Remove personal account numbers, OTPs, or private addresses if they are not needed for analysis.',
    { messageActive, messageData: { ...messageData, valueLength: messageData.value.length, expectedCounter: `${msgText.length.toLocaleString('en-US')} / 2,000 characters` } },
  );
  await screenshot('new-investigation-message-mode.png', { full: true });

  // ============================================================
  // 5. PHONE MODE — COUNTRY SELECT, NUMBER, OPTIONAL CONTEXT
  // ============================================================
  await clickText('main [role="tab"]', 'Phone Number', true);
  const phoneActive = await activeSnapshot();
  await setFieldValue('#phone-country', '+91', 'change');
  await setInputValue('#phone-input', '98765 43210');
  await setInputValue('#phone-context', 'Unsolicited bank fraud desk call requesting remote screen access');
  const phoneData = await evalValue(`(() => {
    const country = document.querySelector('#phone-country');
    const input = document.querySelector('#phone-input');
    const context = document.querySelector('#phone-context');
    return {
      country: country.value,
      options: Array.from(country.options).map((o) => ({ value: o.value, label: o.textContent.trim() })),
      number: input.value,
      numberHeight: Math.round(input.getBoundingClientRect().height),
      selectHeight: Math.round(country.getBoundingClientRect().height),
      context: context.value,
      contextPlaceholder: context.getAttribute('placeholder'),
      countryLabel: country.getAttribute('aria-label'),
    };
  })()`);
  record(
    'Phone Number mode: country-code select, mono phone input, and optional context render and accept input without country-specific ownership claims',
    phoneActive.selectedLabel === 'Phone Number' &&
      phoneActive.visiblePanelCount === 1 &&
      phoneActive.activePanelLabelledby === phoneActive.activeTabId &&
      phoneData.country === '+91' &&
      phoneData.options.length === 6 &&
      phoneData.options[0].label === '+1 (US / CA)' &&
      phoneData.options[1].label === '+91 (IN)' &&
      phoneData.number === '98765 43210' &&
      phoneData.numberHeight >= 44 &&
      phoneData.selectHeight >= 44 &&
      phoneData.context === 'Unsolicited bank fraud desk call requesting remote screen access' &&
      phoneData.contextPlaceholder === 'e.g., Unsolicited bank fraud desk call requesting remote screen access' &&
      phoneData.countryLabel === 'Country code',
    { phoneActive, phoneData },
  );
  await screenshot('new-investigation-phone-mode.png', { full: true });

  // ============================================================
  // 6. EMAIL MODE + KEYBOARD TAB NAVIGATION
  // ============================================================
  await clickText('main [role="tab"]', 'Email', true);
  const emailActive = await activeSnapshot();
  await setInputValue('#email-sender', 'support@example-verify.com');
  await setInputValue('#email-subject', 'Action required: Unusual account sign-in');
  await setInputValue('#email-body', 'Please verify your account immediately at the link below.');
  const emailData = await evalValue(`({
    sender: document.querySelector('#email-sender').value,
    subject: document.querySelector('#email-subject').value,
    body: document.querySelector('#email-body').value,
    senderFont: getComputedStyle(document.querySelector('#email-sender')).fontFamily,
    bodyRows: document.querySelector('#email-body').getAttribute('rows'),
  })`);
  record(
    'Email tab (Stitch fourth mode): panel switches cleanly and captures sender, subject, and body as an honest extra frontend-only mode',
    emailActive.selectedLabel === 'Email' &&
      emailActive.visiblePanelCount === 1 &&
      emailActive.activePanelLabelledby === emailActive.activeTabId &&
      emailData.sender === 'support@example-verify.com' &&
      emailData.senderFont.includes('JetBrains Mono') &&
      emailData.subject === 'Action required: Unusual account sign-in' &&
      emailData.body === 'Please verify your account immediately at the link below.' &&
      emailData.bodyRows === '5',
    { emailActive, emailData },
  );
  await screenshot('new-investigation-email-mode.png', { full: true });

  // Keyboard tab navigation (roving tabindex, Arrow/Home/End, visible focus)
  await evalValue(`document.querySelector('main [role="tab"]').focus()`);
  await pressKey('ArrowRight', 'ArrowRight', 39);
  const key1 = await activeSnapshot();
  await pressKey('ArrowRight', 'ArrowRight', 39);
  const key2 = await activeSnapshot();
  await pressKey('End', 'End', 35);
  const key3 = await activeSnapshot();
  await pressKey('Home', 'Home', 36);
  const key4 = await activeSnapshot();
  await pressKey('ArrowLeft', 'ArrowLeft', 37);
  const key5 = await activeSnapshot();
  const focusVisible =
    key1.activeElementOutline &&
    (key1.activeElementOutline.boxShadow !== 'none' || key1.activeElementOutline.outlineStyle !== 'none');
  record(
    'keyboard: tablist ArrowLeft/ArrowRight/Home/End move selection and DOM focus with a visible focus indicator, wrapping at the ends',
    key1.selectedLabel === 'Message' &&
      key1.activeControl === 'Message' &&
      key2.selectedLabel === 'Phone Number' &&
      key2.activeControl === 'Phone Number' &&
      key3.selectedLabel === 'Email' &&
      key3.activeControl === 'Email' &&
      key4.selectedLabel === 'URL' &&
      key4.activeControl === 'URL' &&
      key5.selectedLabel === 'Email' &&
      key5.activeControl === 'Email' &&
      focusVisible &&
      key5.tabbable.join('|') === 'Email',
    { key1, key2, key3, key4, key5, focusVisible },
  );

  // ============================================================
  // 7. VALIDATION — EMPTY, INVALID, ACCESSIBLE ERRORS, CLEARING
  // ============================================================
  await gotoFreshInvestigation();
  await clickSelector('#investigate-btn');
  const emptyUrl = await readErrors();
  record(
    'validation (URL empty): submit is rejected in place, aria-invalid + aria-describedby link error and helper, role=alert message appears, focus moves to field',
    emptyUrl.pathname === '/investigations/new' &&
      emptyUrl['url-input']?.ariaInvalid === 'true' &&
      emptyUrl['url-input']?.describedby.includes('url-input-error') &&
      emptyUrl['url-input']?.describedby.includes('url-helper') &&
      emptyUrl['url-input']?.describedbyResolve.every((t) => t.exists) &&
      emptyUrl['url-input']?.errorText.includes('Enter a suspicious URL or domain to investigate.') &&
      emptyUrl.alerts.some((a) => a.includes('Enter a suspicious URL or domain to investigate.')) &&
      emptyUrl.activeElementId === 'url-input',
    emptyUrl,
  );

  await setInputValue('#url-input', 'https://example.com');
  const urlCorrected = await evalValue(`(() => {
    const el = document.querySelector('#url-input');
    return {
      invalid: el.getAttribute('aria-invalid'),
      describedby: el.getAttribute('aria-describedby'),
      errorExists: Boolean(document.querySelector('#url-input-error')),
      alerts: Array.from(document.querySelectorAll('main [role="alert"]')).map((a) => a.textContent.trim()),
    };
  })()`);
  record(
    'validation: correcting the URL immediately clears the error, aria-invalid, and restores helper-only aria-describedby',
    urlCorrected.invalid === null &&
      urlCorrected.describedby === 'url-helper' &&
      !urlCorrected.errorExists &&
      urlCorrected.alerts.length === 0,
    urlCorrected,
  );

  await setInputValue('#url-input', 'pay-verify-billing.net');
  await clickSelector('#investigate-btn');
  const invalidUrl = await readErrors();
  await screenshot('new-investigation-validation-error.png', { full: true });
  record(
    'validation (invalid URL): malformed URL is rejected with accessible error text, stays on the page, and focuses the URL field',
    invalidUrl.pathname === '/investigations/new' &&
      invalidUrl['url-input']?.ariaInvalid === 'true' &&
      invalidUrl['url-input']?.errorText.includes('Enter a complete URL starting with http:// or https://') &&
      invalidUrl.alerts.some((a) => a.includes('Enter a complete URL starting with http:// or https://')) &&
      invalidUrl.activeElementId === 'url-input' &&
      invalidUrl['url-input']?.describedbyResolve.every((t) => t.exists),
    invalidUrl,
  );
  await setInputValue('#url-input', 'https://example.com');
  const urlFixed = await evalValue(`({ invalid: document.querySelector('#url-input').getAttribute('aria-invalid'), errorExists: Boolean(document.querySelector('#url-input-error')) })`);
  record('validation: fixing an invalid URL clears the error', urlFixed.invalid === null && !urlFixed.errorExists, urlFixed);

  // Message empty
  await clickText('main [role="tab"]', 'Message', true);
  await clickSelector('#investigate-btn');
  const emptyMessage = await readErrors();
  await setInputValue('#message-input', 'Hello');
  const fixedMessage = await evalValue(`({ invalid: document.querySelector('#message-input').getAttribute('aria-invalid'), errorExists: Boolean(document.querySelector('#message-input-error')) })`);
  record(
    'validation (Message empty): rejected with role=alert error linked to message field and helper, focus on textarea; typing clears it',
    emptyMessage.pathname === '/investigations/new' &&
      emptyMessage['message-input']?.ariaInvalid === 'true' &&
      emptyMessage['message-input']?.describedby.includes('message-input-error') &&
      emptyMessage['message-input']?.describedby.includes('message-helper') &&
      emptyMessage['message-input']?.describedbyResolve.every((t) => t.exists) &&
      emptyMessage['message-input']?.errorText.includes('Enter or paste the suspicious message content.') &&
      emptyMessage['url-input']?.ariaInvalid === null &&
      emptyMessage.activeElementId === 'message-input' &&
      fixedMessage.invalid === null &&
      !fixedMessage.errorExists,
    { emptyMessage, fixedMessage },
  );

  // Phone: empty, too short, letters, corrected
  await clickText('main [role="tab"]', 'Phone Number', true);
  await clickSelector('#investigate-btn');
  const emptyPhone = await readErrors();
  await setInputValue('#phone-input', '123');
  await clickSelector('#investigate-btn');
  const shortPhone = await readErrors();
  await setInputValue('#phone-input', 'abc123456');
  await clickSelector('#investigate-btn');
  const lettersPhone = await readErrors();
  await setInputValue('#phone-input', '555-0194');
  const fixedPhone = await evalValue(`({ invalid: document.querySelector('#phone-input').getAttribute('aria-invalid'), errorExists: Boolean(document.querySelector('#phone-input-error')) })`);
  record(
    'validation (Phone Number): empty, too-short, and non-phone inputs are rejected with accessible messages (no country assumption); valid input clears the error',
    emptyPhone['phone-input']?.ariaInvalid === 'true' &&
      emptyPhone['phone-input']?.errorText.includes('Enter the phone number you want to investigate.') &&
      emptyPhone.activeElementId === 'phone-input' &&
      shortPhone['phone-input']?.ariaInvalid === 'true' &&
      shortPhone['phone-input']?.errorText.includes('6–15 digits') &&
      lettersPhone['phone-input']?.ariaInvalid === 'true' &&
      lettersPhone['phone-input']?.errorText.includes('6–15 digits') &&
      shortPhone.alerts.length === 1 &&
      fixedPhone.invalid === null &&
      !fixedPhone.errorExists,
    { emptyPhone: emptyPhone['phone-input'], shortPhone: shortPhone['phone-input'], lettersPhone: lettersPhone['phone-input'], fixedPhone },
  );

  // Email validation (extra mode)
  await clickText('main [role="tab"]', 'Email', true);
  await clickSelector('#investigate-btn');
  const emptyEmail = await readErrors();
  await setInputValue('#email-sender', 'not-an-email');
  await setInputValue('#email-body', 'Body text');
  await clickSelector('#investigate-btn');
  const invalidEmail = await readErrors();
  await setInputValue('#email-sender', 'support@example-verify.com');
  const fixedEmail = await evalValue(`({ invalid: document.querySelector('#email-sender').getAttribute('aria-invalid'), errorExists: Boolean(document.querySelector('#email-sender-error')) })`);
  record(
    'validation (Email): empty email and malformed sender are rejected accessibly and clear on correction',
    emptyEmail['email-sender']?.ariaInvalid === 'true' &&
      emptyEmail['email-sender']?.errorText.includes('Enter a sender email address or paste the email content.') &&
      emptyEmail.activeElementId === 'email-sender' &&
      invalidEmail['email-sender']?.ariaInvalid === 'true' &&
      invalidEmail['email-sender']?.errorText.includes('Enter a valid sender email address') &&
      fixedEmail.invalid === null &&
      !fixedEmail.errorExists,
    { emptyEmail: emptyEmail['email-sender'], invalidEmail: invalidEmail['email-sender'], fixedEmail },
  );

  // ============================================================
  // 8. ATTACHMENTS (LOCAL METADATA ONLY), PRIVACY MODAL, CLEAR FORM
  // ============================================================
  await gotoFreshInvestigation();
  await setInputValue('#url-input', 'https://pay-verify-billing.net/invoice');
  await setFileInputFiles('#file-input', [
    FIXTURE_FILES.screenshot,
    FIXTURE_FILES.audio,
    FIXTURE_FILES.document,
    FIXTURE_FILES.unsupported,
  ]);
  await sleep(300);
  const listAfterAdd = await evalValue(SNAPSHOT_LIST);
  const toastsAfterAdd = await evalValue(`Array.from(document.querySelectorAll('[role="status"], [role="alert"]')).map((el) => el.textContent.trim()).filter(Boolean)`);
  const removeTargets = listAfterAdd.items.map((i) => i.removeLabel);
  record(
    'attachments: file picker lists accepted files by metadata only (Screenshot/Audio/Document with size), skips unsupported types with a clear toast, and shows demo storage note',
    listAfterAdd.present &&
      listAfterAdd.ariaLabel === 'Attached evidence files' &&
      listAfterAdd.items.length === 3 &&
      listAfterAdd.items[0].name === 'payment_notice_screenshot.png' &&
      listAfterAdd.items[0].meta === 'Screenshot · 418 KB' &&
      listAfterAdd.items[1].name === 'voicemail.mp3' &&
      listAfterAdd.items[1].meta === 'Audio recording · 2 KB' &&
      listAfterAdd.items[2].name === 'email_headers.eml' &&
      listAfterAdd.items[2].meta === 'Document · 100 B' &&
      listAfterAdd.items.every((i) => i.hasIcon && i.removeLabel?.startsWith('Remove ') && i.removeText === 'Remove') &&
      removeTargets.join('|') === 'Remove payment_notice_screenshot.png|Remove voicemail.mp3|Remove email_headers.eml' &&
      toastsAfterAdd.some((t) => t.includes('Attached locally (demonstration only).')) &&
      toastsAfterAdd.some((t) => t.includes('Some files were not attached.')) &&
      !listAfterAdd.items.some((i) => i.text.includes('script.exe')),
    { listAfterAdd, toastsAfterAdd },
  );
  await screenshot('new-investigation-attachments.png', { full: true });
  await clickSelector('button[aria-label="Remove payment_notice_screenshot.png"]');
  await sleep(240);
  const listAfterRemove = await evalValue(SNAPSHOT_LIST);
  const removeToast = await evalValue(`Array.from(document.querySelectorAll('[role="status"]')).some((el) => el.textContent.includes('Attachment removed.'))`);
  record(
    'attachments: Remove button (accessible name + visible label) removes only that file and confirms with a toast',
    listAfterRemove.items.length === 2 &&
      !listAfterRemove.items.some((i) => i.name === 'payment_notice_screenshot.png') &&
      listAfterRemove.items[0].name === 'voicemail.mp3' &&
      removeToast,
    { items: listAfterRemove.items, removeToast },
  );

  // Privacy modal — wait for attachment toasts to dismiss so the screenshot is uncluttered.
  await sleep(5200);
  await clickSelector('#privacy-info-btn');
  await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('[role="dialog"]'))`)), 2500, 'privacy dialog');
  await sleep(200);
  const modalOpen = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const rect = dialog.getBoundingClientRect();
    const title = document.getElementById(dialog.getAttribute('aria-labelledby'));
    return {
      present: Boolean(dialog),
      ariaModal: dialog.getAttribute('aria-modal'),
      title: title?.textContent.trim() ?? null,
      titleTag: title?.tagName ?? null,
      paragraphs: Array.from(dialog.querySelectorAll('p')).map((p) => p.textContent.trim()),
      buttons: Array.from(dialog.querySelectorAll('button')).map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim()),
      fitsViewport: rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
      bodyOverflow: document.body.style.overflow,
      focusInside: dialog.contains(document.activeElement),
    };
  })()`);
  await screenshot('new-investigation-privacy-modal.png', { full: false });
  await pressKey('Escape', 'Escape', 27);
  const modalAfterEscape = await evalValue(`({
    dialog: Boolean(document.querySelector('[role="dialog"]')),
    focusOnTrigger: document.activeElement?.id === 'privacy-info-btn',
    bodyOverflow: document.body.style.overflow,
  })`);
  await clickSelector('#privacy-info-btn');
  await sleep(240);
  await clickText('[role="dialog"] button', 'Understood', true);
  await sleep(240);
  const modalAfterUnderstood = await evalValue(`({ dialog: Boolean(document.querySelector('[role="dialog"]')), focusOnTrigger: document.activeElement?.id === 'privacy-info-btn', bodyOverflow: document.body.style.overflow })`);
  record(
    'privacy details modal: Stitch title/paragraphs plus demonstration note, fits viewport, Escape and Understood close it, restore focus, and release scroll lock',
    modalOpen.present &&
      modalOpen.ariaModal === 'true' &&
      modalOpen.title === 'Privacy & Data Handling' &&
      modalOpen.titleTag === 'H2' &&
      modalOpen.paragraphs.length === 3 &&
      modalOpen.paragraphs[0].startsWith('Investigations you submit remain private to your Personal Workspace by default.') &&
      modalOpen.paragraphs[1].startsWith('Before any optional community sharing, ScamSaathi prompts you to redact') &&
      modalOpen.paragraphs[2].includes('this screen does not send, store, or analyze anything you enter') &&
      modalOpen.buttons.includes('Understood') &&
      modalOpen.fitsViewport &&
      modalOpen.bodyOverflow === 'hidden' &&
      modalOpen.focusInside &&
      !modalAfterEscape.dialog &&
      modalAfterEscape.focusOnTrigger &&
      modalAfterEscape.bodyOverflow === '' &&
      !modalAfterUnderstood.dialog &&
      modalAfterUnderstood.focusOnTrigger &&
      modalAfterUnderstood.bodyOverflow === '',
    { modalOpen, modalAfterEscape, modalAfterUnderstood },
  );

  // Clear Form
  await clickText('main [role="tab"]', 'Message', true);
  await setInputValue('#message-input', 'Hello there');
  const beforeClear = await evalValue(`({ counter: document.querySelector('#message-char-count').textContent.trim(), attachments: Boolean(document.querySelector('#attachment-list')), urlValue: document.querySelector('#url-input').value })`);
  await clickSelector('#clear-form-btn');
  await sleep(240);
  const afterClear = await evalValue(`({
    selected: Array.from(document.querySelectorAll('main [role="tab"]')).find((t) => t.getAttribute('aria-selected') === 'true')?.innerText.trim(),
    messageValue: document.querySelector('#message-input').value,
    counter: document.querySelector('#message-char-count').textContent.trim(),
    urlValue: document.querySelector('#url-input').value,
    phoneValue: document.querySelector('#phone-input').value,
    phoneContext: document.querySelector('#phone-context').value,
    phoneCountry: document.querySelector('#phone-country').value,
    attachments: Boolean(document.querySelector('#attachment-list')),
    errors: document.querySelectorAll('main [role="alert"]').length,
    toast: Array.from(document.querySelectorAll('[role="status"]')).some((el) => el.textContent.includes('Investigation form cleared.')),
    urlBadge: document.querySelector('#url-validation-badge').textContent.trim(),
  })`);
  record(
    'Clear Form: resets every field, message counter, URL badge, and local attachments while keeping the selected mode; confirms with a toast',
    beforeClear.counter === '11 / 2,000 characters' &&
      beforeClear.attachments &&
      beforeClear.urlValue === 'https://pay-verify-billing.net/invoice' &&
      afterClear.selected === 'Message' &&
      afterClear.messageValue === '' &&
      afterClear.counter === '0 / 2,000 characters' &&
      afterClear.urlValue === '' &&
      afterClear.phoneValue === '' &&
      afterClear.phoneContext === '' &&
      afterClear.phoneCountry === '+1' &&
      !afterClear.attachments &&
      afterClear.errors === 0 &&
      afterClear.toast &&
      afterClear.urlBadge === 'Include http:// or https://',
    { beforeClear, afterClear },
  );

  // ============================================================
  // 9. OVERVIEW QUICK-ACTIONS INTEGRATION (URL / MESSAGE / PHONE)
  // ============================================================
  const overviewIntegration = [];
  for (const key of ['url', 'message', 'phone']) {
    const expected = EXPECTED_INCOMING[key];
    const quickScope = 'section[aria-labelledby="quick-investigate-heading"]';
    await gotoPath('/overview');
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector(${JSON.stringify(quickScope)}))`)), 5000, 'overview quick actions');
    await clickText(`${quickScope} [role="tab"]`, expected.overviewTab, true);
    await clickText(`${quickScope} button`, expected.chip, true);
    const overviewValue = await evalValue(`document.querySelector('#artifact-input')?.value ?? null`);
    await clickText(`${quickScope} button`, 'Investigate', true);
    await waitPath('/investigations/new');
    await sleep(320);
    const integration = await evalValue(`(() => {
      const main = document.querySelector('main');
      const tabs = Array.from(main.querySelectorAll('[role="tab"]'));
      const active = tabs.find((t) => t.getAttribute('aria-selected') === 'true');
      const panel = active ? document.getElementById(active.getAttribute('aria-controls')) : null;
      const banner = document.querySelector('#demo-context-banner');
      return {
        pathname: location.pathname,
        title: document.title,
        selectedTab: active ? active.innerText.trim() : null,
        visiblePanels: Array.from(main.querySelectorAll('[role="tabpanel"]')).filter((p) => !p.hidden).length,
        panelLabel: panel?.innerText.replace(/\\s+/g, ' ').trim().slice(0, 48) ?? null,
        values: {
          url: main.querySelector('#url-input').value,
          message: main.querySelector('#message-input').value,
          phone: main.querySelector('#phone-input').value,
          phoneCountry: main.querySelector('#phone-country').value,
          phoneContext: main.querySelector('#phone-context').value,
          emailSender: main.querySelector('#email-sender').value,
          emailSubject: main.querySelector('#email-subject').value,
          emailBody: main.querySelector('#email-body').value,
        },
        banner: banner ? banner.innerText.replace(/\\s+/g, ' ').trim() : null,
        bannerRole: banner?.getAttribute('role') ?? null,
        state: history.state?.usr ?? null,
        demoChip: document.body.innerText.includes('Demonstration Mode'),
        invalidFields: Array.from(main.querySelectorAll('[aria-invalid="true"]')).length,
      };
    })()`);
    overviewIntegration.push({ key, overviewValue, integration });
    const valueOk =
      key === 'url'
        ? integration.values.url === expected.artifact &&
          integration.values.message === '' &&
          integration.values.phone === '' &&
          integration.values.emailSender === ''
        : key === 'message'
          ? integration.values.message === expected.artifact &&
            integration.values.url === '' &&
            integration.values.phone === '' &&
            integration.values.emailSender === ''
          : integration.values.phone === expected.artifact &&
            integration.values.phoneCountry === '+1' &&
            integration.values.phoneContext === '' &&
            integration.values.url === '' &&
            integration.values.message === '';
    record(
      `Overview → New Investigation (${expected.label}): Quick Actions submits synthetic state; matching tab, prefilled artifact, and demonstration context banner are shown`,
      overviewValue === expected.artifact &&
        integration.pathname === '/investigations/new' &&
        integration.selectedTab === expected.label &&
        integration.visiblePanels === 1 &&
        valueOk &&
        integration.banner?.includes('Demonstration context.') &&
        integration.banner?.includes('Opened from Overview Quick Actions with synthetic demonstration data.') &&
        integration.banner?.includes('no external lookup, upload, or real analysis is performed') &&
        integration.bannerRole === 'status' &&
        integration.state?.artifact === expected.artifact &&
        integration.state?.artifactMode === expected.mode &&
        integration.state?.syntheticDemo === true &&
        Object.keys(integration.state).sort().join('|') === 'artifact|artifactMode|syntheticDemo' &&
        integration.demoChip &&
        integration.invalidFields === 0 &&
        integration.title === `${PAGE_TITLE} — ScamSaathi`,
      { overviewValue, integration },
    );
    await setViewport(1440, 900);
    await screenshot(`new-investigation-prefilled-${expected.mode}-overview.png`, { full: true });
  }

  // Missing / malformed route state is handled gracefully.
  await gotoFreshInvestigation();
  const noState = await evalValue(`({
    pathname: location.pathname,
    selected: Array.from(document.querySelectorAll('main [role="tab"]')).find((t) => t.getAttribute('aria-selected') === 'true')?.innerText.trim(),
    url: document.querySelector('#url-input').value,
    banner: Boolean(document.querySelector('#demo-context-banner')),
    state: history.state?.usr ?? null,
  })`);
  await evalValue(`(history.replaceState({ usr: { artifact: 'value-that-should-be-ignored', artifactMode: 'bogus-mode', syntheticDemo: true }, key: 'malformed', idx: 0 }, '', '/investigations/new'), true)`);
  await send('Page.reload');
  await sleep(600);
  await waitFor(async () => await evalValue(`document.readyState === 'complete' && Boolean(document.querySelector('main h1'))`), 15000, 'reload malformed state');
  await sleep(450);
  const malformedState = await evalValue(`({
    pathname: location.pathname,
    selected: Array.from(document.querySelectorAll('main [role="tab"]')).find((t) => t.getAttribute('aria-selected') === 'true')?.innerText.trim(),
    url: document.querySelector('#url-input').value,
    message: document.querySelector('#message-input').value,
    phone: document.querySelector('#phone-input').value,
    banner: Boolean(document.querySelector('#demo-context-banner')),
    errors: document.querySelectorAll('main [role="alert"]').length,
  })`);
  await evalValue(`(history.replaceState({ usr: { artifact: null, artifactMode: 'phone', syntheticDemo: true }, key: 'partial', idx: 0 }, '', '/investigations/new'), true)`);
  await send('Page.reload');
  await sleep(600);
  await waitFor(async () => await evalValue(`document.readyState === 'complete' && Boolean(document.querySelector('main h1'))`), 15000, 'reload partial state');
  await sleep(450);
  const partialState = await evalValue(`({
    selected: Array.from(document.querySelectorAll('main [role="tab"]')).find((t) => t.getAttribute('aria-selected') === 'true')?.innerText.trim(),
    phone: document.querySelector('#phone-input').value,
    phoneCountry: document.querySelector('#phone-country').value,
    banner: Boolean(document.querySelector('#demo-context-banner')),
  })`);
  record(
    'route state: missing state opens the normal empty URL screen; malformed mode is ignored; valid mode with missing artifact still prefills gracefully',
    noState.pathname === '/investigations/new' &&
      noState.selected === 'URL' &&
      noState.url === '' &&
      !noState.banner &&
      noState.state === null &&
      malformedState.pathname === '/investigations/new' &&
      malformedState.selected === 'URL' &&
      malformedState.url === '' &&
      malformedState.message === '' &&
      malformedState.phone === '' &&
      !malformedState.banner &&
      malformedState.errors === 0 &&
      partialState.selected === 'Phone Number' &&
      partialState.phone === '' &&
      partialState.phoneCountry === '+1' &&
      partialState.banner,
    { noState, malformedState, partialState },
  );

  // ============================================================
  // 10. SUBMISSION — LOADING STATE, NAVIGATION, DEMO LABELLING, NO API CALLS
  // ============================================================
  await setViewport(1440, 900);
  await gotoFreshInvestigation();
  await setInputValue('#url-input', 'https://pay-verify-billing.net/invoice?id=42');
  await installNetworkSpy();
  await clickSelector('#investigate-btn');
  // Observe the loading state immediately, well inside the 1000ms simulated delay.
  const loading = await evalValue(`(() => {
    const btn = document.querySelector('#investigate-btn');
    const clear = document.querySelector('#clear-form-btn');
    const tabs = Array.from(document.querySelectorAll('main [role="tab"]'));
    const live = Array.from(document.querySelectorAll('form p[role="status"]')).map((p) => p.textContent.trim());
    const spinner = btn?.querySelector('svg');
    return {
      pathname: location.pathname,
      disabled: btn?.disabled ?? null,
      ariaBusy: btn?.getAttribute('aria-busy'),
      label: (btn?.innerText || '').trim(),
      spinnerClass: spinner?.getAttribute('class') ?? null,
      clearDisabled: clear?.disabled ?? null,
      activeTabDisabled: tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.disabled ?? null, // property is false when enabled
      inactiveTabsDisabled: tabs.filter((t) => t.getAttribute('aria-selected') !== 'true').every((t) => t.disabled),
      live,
      toastSandbox: document.body.innerText.includes('queued in isolated sandbox'),
    };
  })()`);
  // Reset scroll immediately (without the regular settle delay) so the full-page capture shows
  // the sticky top bar at the top while the 1000ms simulated delay is still in progress.
  await evalValue('window.scrollTo(0, 0)');
  await screenshot('new-investigation-loading.png', { full: true, fast: true });
  record(
    'submission loading state: approved disabled "Analyzing artifact..." button with spinner, other controls locked, and polite status announcement (no sandbox claim)',
    loading.pathname === '/investigations/new' &&
      loading.disabled === true &&
      loading.ariaBusy === 'true' &&
      loading.label === 'Analyzing artifact...' &&
      loading.spinnerClass?.includes('animate-spin-mono') &&
      loading.clearDisabled === true &&
      loading.activeTabDisabled === false &&
      loading.inactiveTabsDisabled === true &&
      loading.live.join('|') === 'Analyzing artifact. Preparing a demonstration investigation preview.' &&
      !loading.toastSandbox,
    loading,
  );

  await waitPathStartsWith('/investigations/results/', 5000);
  const resultDash = await evalValue(`(() => {
    const main = document.querySelector('main');
    const text = document.body.innerText;
    return {
      pathname: location.pathname,
      h1: main.querySelector('h1')?.textContent.trim() ?? null,
      bodyIncludesSynthetic: text.includes('synthetic demonstration data'),
      bodyIncludesNoBackend: text.includes('No backend services are connected.'),
      state: history.state?.usr ?? null,
      toastSandbox: text.includes('queued in isolated sandbox'),
    };
  })()`);
  const spy1 = await readNetworkSpy();
  const resultId1 = resultDash.pathname.split('/').pop();
  record(
    'submission (URL): navigates to /investigations/results/:id with synthetic INV-DEMO id, preserves artifact+mode+context in route state, and results screen reiterates demonstration data',
    /^INV-DEMO-[A-Z0-9]+$/.test(resultId1) &&
      resultDash.h1 === 'Investigation Results' &&
      resultDash.bodyIncludesSynthetic &&
      resultDash.bodyIncludesNoBackend &&
      resultDash.state?.investigationId === resultId1 &&
      resultDash.state?.artifact === 'https://pay-verify-billing.net/invoice?id=42' &&
      resultDash.state?.artifactMode === 'url' &&
      resultDash.state?.syntheticDemo === true &&
      Object.keys(resultDash.state).sort().join('|') === 'artifact|artifactMode|investigationId|syntheticDemo' &&
      !resultDash.toastSandbox &&
      spy1.fetch === 0 &&
      spy1.xhr === 0 &&
      spy1.beacon === 0 &&
      spy1.resourceAfter === spy1.resourceBefore,
    { resultDash, id: resultId1, spy: spy1 },
  );
  await screenshot('new-investigation-results-demo.png', { full: false });

  async function submitMode({ tab, fill, expectedArtifact, expectedContext, checkId }) {
    await gotoFreshInvestigation();
    await clickText('main [role="tab"]', tab, true);
    for (const [selector, value, eventType] of fill) {
      await setFieldValue(selector, value, eventType);
    }
    await installNetworkSpy();
    await clickSelector('#investigate-btn');
    const loadingNow = await evalValue(`(() => { const btn = document.querySelector('#investigate-btn'); return { label: (btn?.innerText || '').trim(), disabled: btn?.disabled ?? null, pathname: location.pathname }; })()`);
    await waitPathStartsWith('/investigations/results/', 5000);
    const arrived = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, state: history.state?.usr ?? null, text: document.body.innerText })`);
    const spy = await readNetworkSpy();
    const id = arrived.pathname.split('/').pop();
    const stateOk =
      /^INV-DEMO-[A-Z0-9]+$/.test(id) &&
      arrived.state?.investigationId === id &&
      arrived.state?.artifact === expectedArtifact &&
      arrived.state?.artifactMode === checkId &&
      arrived.state?.syntheticDemo === true &&
      (expectedContext === undefined
        ? !('context' in (arrived.state ?? {}))
        : arrived.state?.context === expectedContext);
    const ok =
      loadingNow.label === 'Analyzing artifact...' &&
      loadingNow.disabled === true &&
      loadingNow.pathname === '/investigations/new' &&
      arrived.h1 === 'Investigation Results' &&
      arrived.text.includes('synthetic demonstration data') &&
      !arrived.text.includes('queued in isolated sandbox') &&
      stateOk &&
      spy.fetch === 0 &&
      spy.xhr === 0 &&
      spy.beacon === 0 &&
      spy.resourceAfter === spy.resourceBefore;
    return { ok, loadingNow, arrived: { pathname: arrived.pathname, h1: arrived.h1, state: arrived.state }, spy, id };
  }

  const messageSubmission = await submitMode({
    tab: 'Message',
    fill: [['#message-input', '  Urgent: pay immediately\nSecond line with spaces  ', 'input']],
    expectedArtifact: '  Urgent: pay immediately\nSecond line with spaces  ',
    checkId: 'message',
  });
  record(
    'submission (Message): shows loading then navigates with message text preserved verbatim (including whitespace/newlines) and mode=syntheticDemo, with zero network requests',
    messageSubmission.ok,
    messageSubmission,
  );

  const phoneSubmission = await submitMode({
    tab: 'Phone Number',
    fill: [
      ['#phone-country', '+91', 'change'],
      ['#phone-input', '98765 43210', 'input'],
      ['#phone-context', 'Unsolicited bank fraud desk call', 'input'],
    ],
    expectedArtifact: '+91 98765 43210',
    expectedContext: 'Unsolicited bank fraud desk call',
    checkId: 'phone',
  });
  record(
    'submission (Phone Number): builds artifact with selected +country code, preserves optional context and mode in route state, with zero network requests',
    phoneSubmission.ok,
    phoneSubmission,
  );

  const emailSubmission = await submitMode({
    tab: 'Email',
    fill: [
      ['#email-sender', 'support@example-verify.com', 'input'],
      ['#email-subject', 'Action required: Unusual account sign-in', 'input'],
      ['#email-body', 'Please verify your account immediately.', 'input'],
    ],
    expectedArtifact: 'support@example-verify.com',
    expectedContext: 'Action required: Unusual account sign-in',
    checkId: 'email',
  });
  record(
    'submission (Email): extra Stitch mode also submits through the same simulated loading → synthetic results flow with zero network requests',
    emailSubmission.ok,
    emailSubmission,
  );

  // ============================================================
  // 11. KEYBOARD FLOW (tab order + Enter submit + focus visibility)
  // ============================================================
  await gotoFreshInvestigation();
  await evalValue(`document.querySelector('#url-input').focus()`);
  await pressKey('Tab', 'Tab', 9);
  const afterTab1 = await evalValue(`({ id: document.activeElement?.id ?? null, tag: document.activeElement?.tagName ?? null })`);
  await pressKey('Tab', 'Tab', 9);
  const afterTab2 = await evalValue(`({ id: document.activeElement?.id ?? null, tag: document.activeElement?.tagName ?? null })`);
  await pressKey('Tab', 'Tab', 9);
  const afterTab3 = await evalValue(`({ id: document.activeElement?.id ?? null, tag: document.activeElement?.tagName ?? null })`);
  await pressKey('Tab', 'Tab', 9);
  const afterTab4 = await evalValue(`({ id: document.activeElement?.id ?? null, tag: document.activeElement?.tagName ?? null, boxShadow: getComputedStyle(document.activeElement).boxShadow, outlineStyle: getComputedStyle(document.activeElement).outlineStyle })`);
  await pressEnter();
  const enterSubmit = await evalValue(`(() => {
    const input = document.querySelector('#url-input');
    return {
      pathname: location.pathname,
      invalid: input.getAttribute('aria-invalid'),
      describedby: input.getAttribute('aria-describedby'),
      activeElementId: document.activeElement?.id ?? null,
      error: document.querySelector('#url-input-error')?.textContent.trim() ?? null,
    };
  })()`);
  const tab4FocusVisible = afterTab4.boxShadow !== 'none' || afterTab4.outlineStyle !== 'none';
  record(
    'keyboard flow: Tab moves from URL input to visible controls only (hidden panels skipped), focused submit shows a focus ring, and Enter on the form triggers accessible validation',
    afterTab1.id === 'browse-files-btn' &&
      afterTab2.id === 'privacy-info-btn' &&
      afterTab3.id === 'clear-form-btn' &&
      afterTab4.id === 'investigate-btn' &&
      tab4FocusVisible &&
      enterSubmit.pathname === '/investigations/new' &&
      enterSubmit.invalid === 'true' &&
      enterSubmit.describedby?.includes('url-input-error') &&
      enterSubmit.activeElementId === 'url-input' &&
      Boolean(enterSubmit.error),
    { afterTab1, afterTab2, afterTab3, afterTab4, tab4FocusVisible, enterSubmit },
  );

  // ============================================================
  // 12. RESPONSIVE + ACCESSIBILITY — DESKTOP 1440×900
  // ============================================================
  await gotoFreshInvestigation();
  const desktop = await auditViewport('desktop 1440×900', 1440, 900);
  const dLayout = desktop.layout;
  record(
    'desktop 1440×900: page wrapper is 1160px, four tabs in one row, three guideline columns side by side, actions share a row',
    dLayout.wrapper.width === 1160 &&
      dLayout.section.paddingLeft === '32px' &&
      dLayout.tabsRowLayout &&
      dLayout.tablist.columns.split(' ').length === 4 &&
      dLayout.guidelines.columns.split(' ').length === 3 &&
      dLayout.guidelines.columnBoxes.every((b) => b.top === dLayout.guidelines.columnBoxes[0].top) &&
      dLayout.actionButtons.length === 2 &&
      dLayout.actionButtons[0].top === dLayout.actionButtons[1].top &&
      dLayout.actionButtons[0].left > dLayout.actionNote.right &&
      dLayout.actionButtons.every((b) => b.height >= 40 && b.fontSize === '13px'),
    {
      wrapper: dLayout.wrapper,
      section: dLayout.section,
      tablist: dLayout.tablist,
      guidelines: dLayout.guidelines,
      actionButtons: dLayout.actionButtons,
      actionNote: dLayout.actionNote,
    },
  );

  // ============================================================
  // 13. RESPONSIVE + ACCESSIBILITY — TABLET 768×1024
  // ============================================================
  await setViewport(768, 1024);
  await gotoFreshInvestigation();
  const tablet = await auditViewport('tablet 768×1024', 768, 1024);
  const tLayout = tablet.layout;
  const tabletTabs = await evalValue(`(() => {
    const list = document.querySelector('main [role="tablist"]');
    const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
    return {
      columns: getComputedStyle(list).gridTemplateColumns,
      rows: new Set(tabs.map((t) => Math.round(t.getBoundingClientRect().top))).size,
      allFit: tabs.every((t) => t.scrollWidth <= t.clientWidth + 1),
    };
  })()`);
  record(
    'tablet 768×1024: four tabs stay in a single row, guidelines show three columns, buttons share a row, and page width fills the shell column',
    tLayout.wrapper.width === 720 &&
      tLayout.tabsRowLayout &&
      tabletTabs.columns.split(' ').length === 4 &&
      tabletTabs.rows === 1 &&
      tabletTabs.allFit &&
      tLayout.guidelines.columns.split(' ').length === 3 &&
      tLayout.guidelines.columnBoxes.every((b) => b.top === tLayout.guidelines.columnBoxes[0].top) &&
      tLayout.actionButtons[0].top === tLayout.actionButtons[1].top &&
      tLayout.actionButtons.every((b) => b.height >= 40) &&
      tLayout.section.paddingLeft === '24px',
    { wrapper: tLayout.wrapper, tablist: tLayout.tablist, tabs: tabletTabs, guidelines: tLayout.guidelines, actionButtons: tLayout.actionButtons, section: tLayout.section },
  );
  await screenshot('new-investigation-tablet-768.png', { full: true });
  await screenshot('new-investigation-tablet-768-viewport.png', { full: false });

  // ============================================================
  // 14. RESPONSIVE + ACCESSIBILITY — MOBILE 390×844
  // ============================================================
  await setViewport(390, 844);
  await gotoFreshInvestigation();
  const mobile = await auditViewport('mobile 390×844', 390, 844);
  const mLayout = mobile.layout;
  const mobileTabs = await evalValue(`(() => {
    const list = document.querySelector('main [role="tablist"]');
    const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
    const rects = tabs.map((t) => { const r = t.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width), sw: t.scrollWidth, cw: t.clientWidth, text: t.innerText.trim() }; });
    return { columns: getComputedStyle(list).gridTemplateColumns, rects, allFit: tabs.every((t) => t.scrollWidth <= t.clientWidth + 1) };
  })()`);
  const mobileTouch = await evalValue(TOUCH_EXPR);
  const mobileSmall = mobileTouch.filter((t) => t.h < 44 || t.w < 44);
  record(
    'mobile 390×844: 2×2 mode tabs (44px tall, unclipped), stacked guidelines (one column), action note above side-by-side buttons, 24px section padding',
    mLayout.wrapper.width === 342 &&
      mLayout.section.paddingLeft === '24px' &&
      mobileTabs.columns.split(' ').length === 2 &&
      mLayout.tabsGridLayout &&
      mobileTabs.allFit &&
      mobileTabs.rects.every((r) => r.h >= 44 && r.l >= 0 && r.r <= 390) &&
      mLayout.guidelines.columns.split(' ').length === 1 &&
      mLayout.guidelines.columnBoxes.every((b, i, arr) => i === 0 || b.top >= arr[i - 1].bottom) &&
      mLayout.actionNote.bottom <= mLayout.actionButtons[0].top &&
      mLayout.actionButtons.every((b) => b.height >= 44) &&
      (mLayout.actionButtons[0].top === mLayout.actionButtons[1].top ||
        mLayout.actionButtons[1].left === mLayout.actionButtons[0].left),
    { wrapper: mLayout.wrapper, section: mLayout.section, tablist: mLayout.tablist, tabs: mobileTabs, guidelines: mLayout.guidelines, actionNote: mLayout.actionNote, actionButtons: mLayout.actionButtons },
  );
  record(
    'mobile 390×844: every visible interactive control in the main column meets the 44×44px minimum touch target',
    mobileTouch.length >= 8 && mobileSmall.length === 0,
    { count: mobileTouch.length, smallTargets: mobileSmall, targets: mobileTouch },
  );
  await screenshot('new-investigation-mobile-390.png', { full: true });
  await screenshot('new-investigation-mobile-390-viewport.png', { full: false });

  // Mobile: phone mode controls + validation error screenshot
  await clickText('main [role="tab"]', 'Phone Number', true);
  const mobilePhoneTouch = await evalValue(TOUCH_EXPR);
  const mobilePhoneSmall = mobilePhoneTouch.filter((t) => t.h < 44 || t.w < 44);
  const mobilePhoneLayout = await evalValue(LAYOUT_EXPR);
  record(
    'mobile 390×844 (Phone Number mode): stacked select/number/context inputs all meet 44px touch targets and stay inside the section without overflow',
    mobilePhoneSmall.length === 0 &&
      mobilePhoneLayout.offenderCount === 0 &&
      mobilePhoneLayout.controlsOutsideSection.length === 0 &&
      mobilePhoneLayout.overlapPairs.length === 0 &&
      mobilePhoneTouch.some((t) => t.id === 'phone-country') &&
      mobilePhoneTouch.some((t) => t.id === 'phone-input') &&
      mobilePhoneTouch.some((t) => t.id === 'phone-context') &&
      mobilePhoneTouch.filter((t) => ['phone-country', 'phone-input', 'phone-context'].includes(t.id)).every((t) => t.h >= 44),
    { count: mobilePhoneTouch.length, smallTargets: mobilePhoneSmall, controls: mobilePhoneTouch.filter((t) => ['phone-country', 'phone-input', 'phone-context'].includes(t.id)), offenders: mobilePhoneLayout.offenders },
  );

  await clickSelector('#investigate-btn');
  await sleep(260);
  const mobileError = await evalValue(`(() => {
    const el = document.querySelector('#phone-input');
    const error = document.querySelector('#phone-input-error');
    const r = error?.getBoundingClientRect();
    const s = document.querySelector('section[aria-label="Investigation input workspace"]').getBoundingClientRect();
    return {
      invalid: el.getAttribute('aria-invalid'),
      describedby: el.getAttribute('aria-describedby'),
      errorText: error?.textContent.trim() ?? null,
      visibleInViewport: Boolean(r) && r.width > 0 && r.height > 0 && r.left >= 0 && r.right <= innerWidth,
      withinSection: Boolean(r) && r.left >= s.left - 1 && r.right <= s.right + 1,
      docScrollWidth: document.documentElement.scrollWidth,
    };
  })()`);
  await evalValue('window.scrollTo(0, 0)');
  await sleep(180);
  await screenshot('new-investigation-mobile-390-validation.png', { full: false });
  record(
    'mobile 390×844: validation error is visible, associated with the field, inside the card, and causes no horizontal overflow',
    mobileError.invalid === 'true' &&
      mobileError.describedby === 'phone-input-error' &&
      mobileError.errorText?.includes('Enter the phone number you want to investigate.') &&
      mobileError.visibleInViewport &&
      mobileError.withinSection &&
      mobileError.docScrollWidth <= 390,
    mobileError,
  );

  // Mobile drawer behavior is preserved
  await gotoFreshInvestigation();
  const mobileMenu = await evalValue(`(() => {
    const b = document.querySelector('button[aria-label="Open navigation"]');
    const r = b?.getBoundingClientRect();
    const aside = document.querySelector('#app-sidebar');
    const ar = aside?.getBoundingClientRect();
    return { display: b ? getComputedStyle(b).display : null, w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0, drawerClosed: aside ? aside.getAttribute('aria-hidden') === 'true' && aside.hasAttribute('inert') && ar.right <= 1 : true };
  })()`);
  await clickSelector('button[aria-label="Open navigation"]');
  await sleep(320);
  const mobileDrawer = await evalValue(`(() => {
    const aside = document.querySelector('#app-sidebar');
    const links = aside ? Array.from(aside.querySelectorAll('a')).map((a) => { const r = a.getBoundingClientRect(); return { label: a.getAttribute('aria-label'), h: Math.round(r.height), left: Math.round(r.left), right: Math.round(r.right), visible: r.width > 0 && r.height > 0 }; }) : [];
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
  const mobileDrawerAfter = await evalValue(`(() => {
    const aside = document.querySelector('#app-sidebar');
    const ar = aside.getBoundingClientRect();
    return { pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, drawerClosed: aside.getAttribute('aria-hidden') === 'true' && aside.hasAttribute('inert') && ar.right <= 1, bodyOverflow: document.body.style.overflow };
  })()`);
  record(
    'mobile 390×844: approved off-canvas navigation still opens from the top bar, marks New Investigation active, and closes when navigating to Overview',
    mobileMenu.display !== 'none' &&
      mobileMenu.w >= 44 &&
      mobileMenu.h >= 44 &&
      mobileMenu.drawerClosed &&
      mobileDrawer.open &&
      mobileDrawer.expanded === 'true' &&
      mobileDrawer.active === 'New Investigation' &&
      mobileDrawer.links.length === 10 &&
      mobileDrawer.links.every((l) => l.visible && l.h >= 44 && l.left >= 0 && l.right <= 390) &&
      mobileDrawerAfter.pathname === '/overview' &&
      mobileDrawerAfter.h1 === 'Overview' &&
      mobileDrawerAfter.drawerClosed &&
      mobileDrawerAfter.bodyOverflow === '',
    { mobileMenu, mobileDrawer, mobileDrawerAfter },
  );

  // ============================================================
  // 15. PRODUCTION BUILD CHECK (vite preview on :4173)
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
    await gotoPath('/investigations/new', PROD_URL);
    const prodGuard = await evalValue(`({ pathname: location.pathname, h2: document.querySelector('main h2')?.textContent.trim() ?? null })`);
    record(
      'production build: unauthenticated /investigations/new redirects to /login',
      prodGuard.pathname === '/login' && prodGuard.h2 === 'Welcome back',
      prodGuard,
    );

    await setInputValue('#email', DEMO_EMAIL);
    await setInputValue('#password', DEMO_PASSWORD);
    await clickSelector('main button[type="submit"]');
    // Login returns to the requested /investigations/new route inside the shell.
    await waitPath('/investigations/new');
    await waitFor(async () => Boolean(await evalValue(`Boolean(document.querySelector('#app-sidebar') && document.querySelector('#investigate-btn'))`)), 5000, 'prod investigation form');
    await sleep(300);

    const prodPage = await evalValue(SNAPSHOT_PAGE);
    const prodTabCount = await evalValue(`document.querySelectorAll('main [role="tab"]').length`);
    const prodHasDevState =
      prodPage.bodyText.includes('State:') ||
      Boolean(await evalValue(`document.querySelector('main [role="group"][aria-label*="preview" i]')`));
    record(
      'production build: demo login opens the built New Investigation screen with Stitch structure, 4 tabs, empty URL field, and demonstration labelling',
      prodPage.pathname === '/investigations/new' &&
        prodPage.title === `${PAGE_TITLE} — ScamSaathi` &&
        prodPage.h1s.length === 1 &&
        prodPage.h1s[0] === PAGE_TITLE &&
        prodTabCount === 4 &&
        prodPage.tablist?.selected.join('|') === 'URL' &&
        prodPage.url.value === '' &&
        prodPage.chips.length === 2 &&
        prodPage.chips[1].text === 'Demonstration Mode' &&
        prodPage.h2s.length === 5 &&
        !prodPage.attachments.listPresent &&
        !prodHasDevState,
      { pathname: prodPage.pathname, title: prodPage.title, h1: prodPage.h1s, tabs: prodTabCount, chips: prodPage.chips, h2s: prodPage.h2s, devState: prodHasDevState },
    );

    const prodLayout = await evalValue(LAYOUT_EXPR);
    record(
      'production build: no horizontal overflow, clipped controls, or overlapping interactive elements at 1440×900 (page width 1160px, 4 tabs in one row)',
      prodLayout.docScrollWidth <= prodLayout.vw &&
        prodLayout.offenderCount === 0 &&
        prodLayout.controlsOutsideSection.length === 0 &&
        prodLayout.overlapPairs.length === 0 &&
        prodLayout.clippedButtons.length === 0 &&
        prodLayout.wrapper.width === 1160 &&
        prodLayout.tabsRowLayout,
      { docScrollWidth: prodLayout.docScrollWidth, vw: prodLayout.vw, wrapper: prodLayout.wrapper, offenderCount: prodLayout.offenderCount, overlaps: prodLayout.overlapPairs, clipped: prodLayout.clippedButtons },
    );

    // Valid submission on the production bundle.
    await setInputValue('#url-input', 'https://pay-verify-billing.net/invoice');
    await screenshot('new-investigation-production-desktop-1440.png', { full: false });
    await installNetworkSpy();
    await clickSelector('#investigate-btn');
    const prodLoading = await evalValue(`({ label: (document.querySelector('#investigate-btn')?.innerText || '').trim(), disabled: document.querySelector('#investigate-btn')?.disabled ?? null })`);
    await waitPathStartsWith('/investigations/results/', 5000);
    const prodResult = await evalValue(`({ pathname: location.pathname, h1: document.querySelector('main h1')?.textContent.trim() ?? null, state: history.state?.usr ?? null, text: document.body.innerText })`);
    const prodSpy = await readNetworkSpy();
    const prodId = prodResult.pathname.split('/').pop();
    record(
      'production build: valid submit shows loading, navigates to synthetic results route with artifact+mode+context preserved, results labelled demonstration data, and zero network requests',
      prodLoading.label === 'Analyzing artifact...' &&
        prodLoading.disabled === true &&
        /^INV-DEMO-[A-Z0-9]+$/.test(prodId) &&
        prodResult.h1 === 'Investigation Results' &&
        prodResult.text.includes('synthetic demonstration data') &&
        prodResult.state?.investigationId === prodId &&
        prodResult.state?.artifact === 'https://pay-verify-billing.net/invoice' &&
        prodResult.state?.artifactMode === 'url' &&
        prodResult.state?.syntheticDemo === true &&
        prodSpy.fetch === 0 &&
        prodSpy.xhr === 0 &&
        prodSpy.beacon === 0 &&
        prodSpy.resourceAfter === prodSpy.resourceBefore,
      { prodLoading, prodResult: { pathname: prodResult.pathname, h1: prodResult.h1, state: prodResult.state }, prodSpy },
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
