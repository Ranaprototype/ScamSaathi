import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173/';
const PORT = 9334;
const profileDir = path.resolve('node_modules/.tmp/chrome-phase03');
const outDir = path.resolve('docs/verification/phase-03');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(check, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const value = await check();
      if (value) return value;
    } catch {
      // retry
    }
    await sleep(150);
  }
  throw new Error(`Timeout waiting for ${label}`);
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
  await sleep(100);
}

async function mouseMove(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
}

async function clickAt(x, y) {
  await send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x,
    y,
  });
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
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pos) throw new Error(`Element not clickable: ${selector}`);
  await clickAt(pos.x, pos.y);
}

async function clickText(text, scopeExpression = 'document') {
  const pos = await evalValue(`(() => {
    const root = ${scopeExpression};
    if (!root) return null;
    const els = Array.from(root.querySelectorAll('button, a[href], [role="menuitem"]'));
    const el = els.find((e) => {
      const r = e.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      const label = (e.getAttribute('aria-label') || '') + ' ' + (e.innerText || '');
      return label.includes(${JSON.stringify(text)});
    });
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pos) throw new Error(`Element not clickable: ${text}`);
  await clickAt(pos.x, pos.y);
}

async function setInputValue(selector, value) {
  await evalValue(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, ${JSON.stringify(value)});
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return el.value;
  })()`);
  await sleep(220);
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

async function gotoPath(pathname) {
  await evalValue(`(() => {
    window.history.pushState({}, '', ${JSON.stringify(pathname)});
    window.dispatchEvent(new PopStateEvent('popstate'));
    return true;
  })()`);
  await sleep(300);
}

async function reloadApp() {
  await send('Page.navigate', { url: APP_URL });
  await waitFor(
    async () =>
      await evalValue(
        `Boolean(document.querySelector('#app-sidebar') && document.querySelector('main h1'))`,
      ),
    20000,
    'shell render',
  );
  await evalValue(
    `Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]).then(() => true)`,
  );
  await sleep(250);
}

async function screenshot(name) {
  await evalValue('window.scrollTo(0, 0)');
  await sleep(200);
  const metrics = await send('Page.getLayoutMetrics');
  const width = Math.ceil(metrics.cssContentSize.width);
  const height = Math.ceil(metrics.cssContentSize.height);
  const shot = await send('Page.captureScreenshot', {
    format: 'png',
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width, height, scale: 1 },
  });
  const file = path.join(outDir, name);
  await writeFile(file, Buffer.from(shot.data, 'base64'));
  return { file, width, height };
}

async function overflowCheck() {
  return evalValue(`(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: doc.scrollWidth,
      innerWidth: window.innerWidth,
      bodyScrollWidth: document.body.scrollWidth,
    };
  })()`);
}

const results = { checks: {}, screenshots: [] };

function record(name, pass, detail) {
  results.checks[name] = { pass, detail };
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`,
  );
}

try {
  await waitFor(async () => (await fetch(APP_URL)).ok, 20000, 'dev server');
  const version = await waitFor(
    async () => (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json(),
    15000,
    'Chrome debugging endpoint',
  );
  console.log('Chrome:', version.Browser);

  const target = await (
    await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(APP_URL)}`, {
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
    }
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  });

  // ---------------- DESKTOP 1440 x 900 ----------------
  await setViewport(1440, 900);
  await reloadApp();

  results.screenshots.push(await screenshot('shell-desktop-1440.png'));

  const rootRedirect = await evalValue(
    `({ pathname: location.pathname, heading: document.querySelector('main h1')?.textContent })`,
  );
  record(
    '/ redirects to /overview and renders shell outlet',
    rootRedirect.pathname === '/overview' && rootRedirect.heading === 'Overview',
    rootRedirect,
  );

  const desktopOverflow = await overflowCheck();
  record(
    'desktop 1440 has no horizontal overflow',
    desktopOverflow.scrollWidth <= desktopOverflow.innerWidth,
    desktopOverflow,
  );

  const desktopShell = await evalValue(`(() => {
    const aside = document.getElementById('app-sidebar');
    const header = document.querySelector('header');
    const main = document.querySelector('main');
    const navLinks = Array.from(aside.querySelectorAll('nav a[href]'));
    const active = aside.querySelector('nav a[aria-current="page"]');
    const activeStyle = active ? getComputedStyle(active) : null;
    const labelSpan = navLinks[0]?.querySelector('span.truncate');
    const rect = aside.getBoundingClientRect();
    return {
      asideLeft: Math.round(rect.left),
      asideRight: Math.round(rect.right),
      asideWidth: Math.round(rect.width),
      asideVisible: rect.left >= -1 && rect.right >= 67 && rect.width > 0,
      headerHeight: Math.round(header.getBoundingClientRect().height),
      headerPosition: getComputedStyle(header).position,
      mainMaxWidth: getComputedStyle(main).maxWidth,
      mainWidth: Math.round(main.getBoundingClientRect().width),
      labels: navLinks.map((a) => a.getAttribute('aria-label')),
      activeLabel: active?.getAttribute('aria-label'),
      activeBg: activeStyle?.backgroundColor,
      activeBorder: activeStyle?.borderColor,
      labelDisplay: labelSpan ? getComputedStyle(labelSpan).display : null,
      hasAdmin: navLinks.some((a) => /admin/i.test(a.getAttribute('aria-label') || '')),
      inert: aside.hasAttribute('inert'),
      ariaHidden: aside.getAttribute('aria-hidden'),
      searchVisible: (() => { const s = document.getElementById('global-search'); return Boolean(s && s.getBoundingClientRect().width > 0); })(),
    };
  })()`);

  const expectedLabels = [
    'Overview',
    'New Investigation',
    'Threat Intelligence',
    'Community Reports',
    'Scam Alerts',
    'Investigation History',
    'Analytics',
    'Notifications',
    'Settings',
  ];
  record(
    'desktop sidebar is 68px, icon-only, with the approved navigation order',
    desktopShell.asideWidth === 68 &&
      desktopShell.asideVisible &&
      !desktopShell.inert &&
      desktopShell.ariaHidden === null &&
      desktopShell.labelDisplay === 'none' &&
      JSON.stringify(desktopShell.labels) === JSON.stringify(expectedLabels),
    desktopShell,
  );
  record(
    'desktop sidebar excludes Admin navigation',
    desktopShell.hasAdmin === false,
  );
  record(
    'desktop active item uses approved active surface and border',
    desktopShell.activeLabel === 'Overview' &&
      desktopShell.activeBg === 'rgb(245, 245, 245)' &&
      desktopShell.activeBorder === 'rgb(234, 234, 234)',
    {
      activeLabel: desktopShell.activeLabel,
      activeBg: desktopShell.activeBg,
      activeBorder: desktopShell.activeBorder,
    },
  );
  record(
    'desktop top bar is 56px sticky and content stays within 1360px',
    desktopShell.headerHeight === 56 &&
      desktopShell.headerPosition === 'sticky' &&
      desktopShell.mainMaxWidth === '1360px' &&
      desktopShell.mainWidth <= 1360,
    {
      headerHeight: desktopShell.headerHeight,
      headerPosition: desktopShell.headerPosition,
      mainMaxWidth: desktopShell.mainMaxWidth,
      mainWidth: desktopShell.mainWidth,
    },
  );
  record('desktop search is visible with shortcut indicator', desktopShell.searchVisible);
  const shortcutIndicator = await evalValue(
    `Array.from(document.querySelectorAll('span')).some((s) => s.textContent.trim() === '⌘K' && s.getBoundingClientRect().width > 0)`,
  );
  record('search shows the ⌘K shortcut indicator', shortcutIndicator);

  // Sidebar tooltip on hover
  const threatPos = await evalValue(`(() => {
    const el = document.querySelector('#app-sidebar nav a[aria-label="Threat Intelligence"]');
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  await mouseMove(threatPos.x, threatPos.y);
  await sleep(280);
  const hoverTip = await evalValue(`(() => {
    const link = document.querySelector('#app-sidebar nav a[aria-label="Threat Intelligence"]');
    const tip = link.querySelector('[role="tooltip"]');
    const s = getComputedStyle(tip);
    return { text: tip.textContent, visibility: s.visibility, opacity: s.opacity };
  })()`);
  await mouseMove(1000, 500);
  record(
    'sidebar tooltip appears on hover',
    hoverTip.text === 'Threat Intelligence' && hoverTip.visibility === 'visible' && Number(hoverTip.opacity) > 0.9,
    hoverTip,
  );

  // Tooltip on keyboard focus (Tab from the brand link to Overview)
  await evalValue(`(document.activeElement instanceof HTMLElement && document.activeElement.blur(), true)`);
  await pressKey('Tab', 'Tab', 9);
  await pressKey('Tab', 'Tab', 9);
  await sleep(280);
  const focusTip = await evalValue(`(() => {
    const link = document.querySelector('#app-sidebar nav a[aria-label="Overview"]');
    const tip = link.querySelector('[role="tooltip"]');
    const s = tip ? getComputedStyle(tip) : null;
    return {
      activeLabel: document.activeElement?.getAttribute('aria-label'),
      text: tip?.textContent,
      visibility: s?.visibility,
      opacity: s?.opacity,
    };
  })()`);
  await evalValue(`(document.activeElement instanceof HTMLElement && document.activeElement.blur(), true)`);
  record(
    'sidebar tooltip appears on keyboard focus',
    focusTip.activeLabel === 'Overview' && focusTip.visibility === 'visible' && Number(focusTip.opacity) > 0.9,
    focusTip,
  );

  // ---------------- GLOBAL SEARCH ----------------
  await clickSelector('#global-search');
  await sleep(250);
  const searchOpen = await evalValue(`(() => {
    const input = document.getElementById('global-search');
    const panel = document.querySelector('[role="dialog"][aria-label*="Search results"]');
    if (!panel) return { open: false };
    const r = panel.getBoundingClientRect();
    const headers = Array.from(panel.querySelectorAll('[role="group"]')).map((g) => g.getAttribute('aria-label'));
    return {
      open: true,
      focused: document.activeElement === input,
      controls: input.getAttribute('aria-controls') === panel.id,
      inViewport: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
      headers,
      text: panel.innerText,
    };
  })()`);
  record(
    'search opens grouped synthetic demo results and fits the viewport',
    searchOpen.open &&
      searchOpen.focused &&
      searchOpen.controls &&
      searchOpen.inViewport &&
      ['Investigations', 'Threat intelligence', 'Community reports'].every((h) => searchOpen.headers.includes(h)) &&
      searchOpen.text.includes('Synthetic demo data') &&
      searchOpen.text.includes('Local synthetic demo records only'),
    { ...searchOpen, text: undefined },
  );

  // Typing filters results and shows the clear button
  await send('Input.insertText', { text: 'courier' });
  await sleep(300);
  const searchFiltered = await evalValue(`(() => {
    const panel = document.querySelector('[role="dialog"][aria-label*="Search results"]');
    const clear = document.querySelector('button[aria-label="Clear search"]');
    return {
      value: document.getElementById('global-search').value,
      clearVisible: Boolean(clear && clear.getBoundingClientRect().width > 0),
      headers: panel ? Array.from(panel.querySelectorAll('[role="group"]')).map((g) => g.getAttribute('aria-label')) : [],
      results: panel ? Array.from(panel.querySelectorAll('[data-search-result]')).map((el) => el.innerText) : [],
    };
  })()`);
  record(
    'search typing filters grouped results and shows clear button',
    searchFiltered.value === 'courier' &&
      searchFiltered.clearVisible &&
      searchFiltered.headers.includes('Investigations') &&
      searchFiltered.headers.includes('Threat intelligence') &&
      searchFiltered.headers.includes('Community reports') &&
      searchFiltered.results.length === 3 &&
      searchFiltered.results.every((t) => /courier/i.test(t)),
    { ...searchFiltered, results: searchFiltered.results.length },
  );

  // Empty state
  await setInputValue('#global-search', 'zzzz-no-match');
  const searchEmpty = await evalValue(`(() => {
    const panel = document.querySelector('[role="dialog"][aria-label*="Search results"]');
    return {
      text: panel?.innerText || '',
      resultCount: panel ? panel.querySelectorAll('[data-search-result]').length : -1,
    };
  })()`);
  record(
    'search shows an empty state for no demo matches',
    searchEmpty.resultCount === 0 && searchEmpty.text.includes('No demo matches') && searchEmpty.text.includes('Live search is not connected'),
    { resultCount: searchEmpty.resultCount },
  );

  // Clear button
  await clickSelector('button[aria-label="Clear search"]');
  await sleep(200);
  const searchCleared = await evalValue(`(() => {
    const input = document.getElementById('global-search');
    const panel = document.querySelector('[role="dialog"][aria-label*="Search results"]');
    return {
      value: input.value,
      focused: document.activeElement === input,
      groups: panel ? panel.querySelectorAll('[role="group"]').length : 0,
      clearGone: !document.querySelector('button[aria-label="Clear search"]'),
    };
  })()`);
  record(
    'search clear button clears the query and keeps demo groups',
    searchCleared.value === '' && searchCleared.focused && searchCleared.groups === 3 && searchCleared.clearGone,
    searchCleared,
  );

  // ArrowDown enters results, Escape closes and returns focus to input
  await pressKey('ArrowDown', 'ArrowDown', 40);
  await sleep(200);
  const searchArrow = await evalValue(`({
    onResult: document.activeElement?.hasAttribute('data-search-result') || false,
    text: (document.activeElement?.innerText || '').trim().slice(0, 40),
  })`);
  await pressKey('Escape', 'Escape', 27);
  await sleep(200);
  const searchEscaped = await evalValue(`({
    panelGone: !document.querySelector('[role="dialog"][aria-label*="Search results"]'),
    focusedSearch: document.activeElement?.id === 'global-search',
  })`);
  record(
    'search ArrowDown focuses a result and Escape closes results',
    searchArrow.onResult && searchEscaped.panelGone && searchEscaped.focusedSearch,
    { searchArrow, searchEscaped },
  );

  // Ctrl+K shortcut
  await evalValue(`(document.getElementById('global-search').blur(), true)`);
  await pressKey('k', 'KeyK', 75, 2);
  await sleep(250);
  const searchShortcut = await evalValue(`({
    focusedSearch: document.activeElement?.id === 'global-search',
    panelOpen: Boolean(document.querySelector('[role="dialog"][aria-label*="Search results"]')),
  })`);
  record('Ctrl+K focuses global search and opens results', searchShortcut.focusedSearch && searchShortcut.panelOpen, searchShortcut);

  // Result navigation
  await setInputValue('#global-search', 'KYC');
  await clickSelector('[data-search-result]');
  await sleep(350);
  const searchNav = await evalValue(`({
    pathname: location.pathname,
    heading: document.querySelector('main h1')?.textContent,
    panelGone: !document.querySelector('[role="dialog"][aria-label*="Search results"]'),
  })`);
  record(
    'search result navigates to the demo route and closes the panel',
    searchNav.pathname === '/investigations/INV-2026-0418' && searchNav.heading === 'Investigation Detail' && searchNav.panelGone,
    searchNav,
  );
  await gotoPath('/overview');

  // ---------------- NOTIFICATIONS POPOVER ----------------
  const bellInitial = await evalValue(`(() => {
    const bell = document.querySelector('button[aria-haspopup="dialog"]');
    const scamLink = document.querySelector('#app-sidebar nav a[href="/scam-alerts"]');
    return {
      label: bell?.getAttribute('aria-label'),
      hasDot: Boolean(bell?.querySelector('span.bg-primary')),
      sidebarHasDot: Boolean(scamLink?.querySelector('span.bg-primary')),
    };
  })()`);
  record(
    'notifications trigger and sidebar show unread state',
    bellInitial.label === 'Notifications (3 unread, synthetic demo)' && bellInitial.hasDot && bellInitial.sidebarHasDot,
    bellInitial,
  );

  await clickSelector('button[aria-haspopup="dialog"]');
  await sleep(300);
  const notifOpen = await evalValue(`(() => {
    const bell = document.querySelector('button[aria-haspopup="dialog"]');
    const panel = document.querySelector('[role="dialog"][aria-labelledby]');
    if (!panel) return { open: false };
    const r = panel.getBoundingClientRect();
    const items = Array.from(panel.querySelectorAll('li'));
    return {
      open: true,
      expanded: bell.getAttribute('aria-expanded'),
      controls: bell.getAttribute('aria-controls') === panel.id,
      count: items.length,
      unreadDots: items.filter((li) => li.querySelector('span.bg-primary')).length,
      text: panel.innerText,
      inViewport: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
      hasViewAll: Boolean(Array.from(panel.querySelectorAll('a[href]')).find((a) => a.getAttribute('href') === '/notifications')),
      focusInPanel: panel.contains(document.activeElement),
    };
  })()`);
  record(
    'notifications popover opens with synthetic demo list, unread dots, and view-all action',
    notifOpen.open &&
      notifOpen.expanded === 'true' &&
      notifOpen.controls &&
      notifOpen.count === 3 &&
      notifOpen.unreadDots === 3 &&
      notifOpen.text.includes('Synthetic demo · 3 unread') &&
      notifOpen.text.includes('Synthetic demo feed. No live alerts.') &&
      notifOpen.inViewport &&
      notifOpen.hasViewAll &&
      notifOpen.focusInPanel,
    { ...notifOpen, text: undefined },
  );

  await clickText('Mark as read');
  await sleep(250);
  const notifRead = await evalValue(`(() => {
    const bell = document.querySelector('button[aria-haspopup="dialog"]');
    const panel = document.querySelector('[role="dialog"][aria-labelledby]');
    const items = panel ? Array.from(panel.querySelectorAll('li')) : [];
    return {
      label: bell.getAttribute('aria-label'),
      unreadDots: items.filter((li) => li.querySelector('span.bg-primary')).length,
      header: panel?.querySelector('h2')?.parentElement?.innerText,
      text: panel?.innerText || '',
      sidebarHasDot: Boolean(document.querySelector('#app-sidebar nav a[href="/scam-alerts"] span.bg-primary')),
      focusInPanel: Boolean(panel && panel.contains(document.activeElement)),
      markButtons: panel ? panel.querySelectorAll('button').length : 0,
    };
  })()`);
  record(
    'notifications mark as read updates unread state and keeps sidebar in sync',
    notifRead.label === 'Notifications (2 unread, synthetic demo)' &&
      notifRead.unreadDots === 2 &&
      notifRead.header.includes('2 unread') &&
      notifRead.sidebarHasDot &&
      notifRead.focusInPanel &&
      notifRead.markButtons === 2,
    { ...notifRead, text: undefined },
  );

  await pressKey('Escape', 'Escape', 27);
  await sleep(200);
  const notifEscaped = await evalValue(`({
    panelGone: !document.querySelector('[role="dialog"][aria-labelledby]'),
    focusOnBell: document.activeElement?.getAttribute('aria-haspopup') === 'dialog',
    expanded: document.querySelector('button[aria-haspopup="dialog"]')?.getAttribute('aria-expanded'),
  })`);
  record(
    'notifications Escape closes and returns focus to trigger',
    notifEscaped.panelGone && notifEscaped.focusOnBell && notifEscaped.expanded === 'false',
    notifEscaped,
  );

  await clickSelector('button[aria-haspopup="dialog"]');
  await sleep(250);
  await clickText('View all notifications');
  await sleep(350);
  const notifNav = await evalValue(`({
    pathname: location.pathname,
    heading: document.querySelector('main h1')?.textContent,
    panelGone: !document.querySelector('[role="dialog"][aria-labelledby]'),
  })`);
  record(
    'notifications View all navigates to /notifications',
    notifNav.pathname === '/notifications' && notifNav.heading === 'Notifications' && notifNav.panelGone,
    notifNav,
  );
  await gotoPath('/overview');

  // ---------------- PROFILE MENU ----------------
  await clickSelector('button[aria-label="Open profile menu"]');
  await sleep(300);
  const profileOpen = await evalValue(`(() => {
    const menu = document.querySelector('[role="menu"]');
    const trigger = document.querySelector('button[aria-label="Open profile menu"]');
    if (!menu) return { open: false };
    const r = menu.getBoundingClientRect();
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]')).map((el) => el.innerText.trim());
    return {
      open: true,
      expanded: trigger.getAttribute('aria-expanded'),
      focusedText: (document.activeElement?.innerText || '').trim(),
      items,
      text: menu.innerText,
      inViewport: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
    };
  })()`);
  record(
    'profile menu opens with synthetic demo profile and actions',
    profileOpen.open &&
      profileOpen.expanded === 'true' &&
      profileOpen.focusedText === 'Workspace Settings' &&
      JSON.stringify(profileOpen.items) === JSON.stringify(['Workspace Settings', 'Privacy Controls', 'Log out']) &&
      profileOpen.text.includes('Ananya Kulkarni') &&
      profileOpen.text.includes('Synthetic demo profile') &&
      profileOpen.inViewport,
    { ...profileOpen, text: undefined },
  );

  await pressKey('ArrowDown', 'ArrowDown', 40);
  const profileArrow = await evalValue(`(document.activeElement?.innerText || '').trim()`);
  await pressKey('Escape', 'Escape', 27);
  await sleep(200);
  const profileEscape = await evalValue(`({
    menuGone: !document.querySelector('[role="menu"]'),
    focusTrigger: document.activeElement?.getAttribute('aria-label') === 'Open profile menu',
  })`);
  record(
    'profile menu keyboard navigation and Escape focus return work',
    profileArrow === 'Privacy Controls' && profileEscape.menuGone && profileEscape.focusTrigger,
    { profileArrow, ...profileEscape },
  );

  await clickSelector('button[aria-label="Open profile menu"]');
  await sleep(250);
  await clickText('Workspace Settings');
  await sleep(350);
  const profileSettings = await evalValue(`({
    pathname: location.pathname,
    heading: document.querySelector('main h1')?.textContent,
    menuGone: !document.querySelector('[role="menu"]'),
  })`);
  record(
    'profile menu Settings navigates to /settings',
    profileSettings.pathname === '/settings' && profileSettings.heading === 'Settings' && profileSettings.menuGone,
    profileSettings,
  );

  await clickSelector('button[aria-label="Open profile menu"]');
  await sleep(250);
  await clickText('Log out');
  await sleep(300);
  const logoutState = await evalValue(`(() => {
    const toast = Array.from(document.querySelectorAll('[role="status"]')).find((el) => el.innerText.includes('logout'));
    return {
      menuGone: !document.querySelector('[role="menu"]'),
      pathname: location.pathname,
      toastText: toast?.innerText || '',
    };
  })()`);
  record(
    'profile Log out shows demo-only feedback without changing the session',
    logoutState.menuGone &&
      logoutState.pathname === '/settings' &&
      logoutState.toastText.includes('Synthetic demo: logout is not connected to an authentication session.'),
    logoutState,
  );

  // ---------------- SIDEBAR NAVIGATION (DESKTOP) ----------------
  const navChecks = [
    ['Overview', '/overview', 'Overview'],
    ['New Investigation', '/investigations/new', 'New Investigation'],
    ['Threat Intelligence', '/threat-intelligence', 'Threat Intelligence'],
    ['Community Reports', '/community-reports', 'Community Reports'],
    ['Scam Alerts', '/scam-alerts', 'Scam Alerts'],
    ['Investigation History', '/investigation-history', 'Investigation History'],
    ['Analytics', '/analytics', 'Analytics'],
    ['Notifications', '/notifications', 'Notifications'],
    ['Settings', '/settings', 'Settings'],
  ];
  const navFailures = [];
  for (const [label, pathname, heading] of navChecks) {
    await clickSelector(`#app-sidebar nav a[aria-label="${label}"]`);
    await sleep(250);
    const state = await evalValue(`({
      pathname: location.pathname,
      heading: document.querySelector('main h1')?.textContent,
      current: document.querySelector('#app-sidebar nav a[aria-current="page"]')?.getAttribute('aria-label') || null,
    })`);
    if (state.pathname !== pathname || state.heading !== heading || state.current !== label) {
      navFailures.push({ label, expected: pathname, state });
    }
  }
  record(
    'all nine sidebar links navigate and update aria-current',
    navFailures.length === 0,
    navFailures.length ? navFailures : { checked: navChecks.length },
  );

  // New Investigation topbar action
  await clickText('New Investigation', `document.querySelector('header')`);
  await sleep(250);
  const topNew = await evalValue(`({ pathname: location.pathname, heading: document.querySelector('main h1')?.textContent })`);
  record(
    'top bar New Investigation action navigates to /investigations/new',
    topNew.pathname === '/investigations/new' && topNew.heading === 'New Investigation',
    topNew,
  );

  // Direct admin route without sidebar entry
  await gotoPath('/admin/moderation');
  const adminRoute = await evalValue(`({
    pathname: location.pathname,
    heading: document.querySelector('main h1')?.textContent,
    sidebarAdmin: Boolean(document.querySelector('#app-sidebar a[href="/admin/moderation"]')),
    activeCount: document.querySelectorAll('#app-sidebar nav a[aria-current="page"]').length,
  })`);
  record(
    '/admin/moderation is a direct route with no sidebar item',
    adminRoute.pathname === '/admin/moderation' &&
      adminRoute.heading === 'Admin Moderation' &&
      !adminRoute.sidebarAdmin &&
      adminRoute.activeCount === 0,
    adminRoute,
  );

  // ---------------- TABLET 768 x 1024 ----------------
  await setViewport(768, 1024);
  await reloadApp();
  results.screenshots.push(await screenshot('shell-tablet-768.png'));

  const tabletOverflow = await overflowCheck();
  record(
    'tablet 768 has no horizontal overflow',
    tabletOverflow.scrollWidth <= tabletOverflow.innerWidth,
    tabletOverflow,
  );

  const tabletState = await evalValue(`(() => {
    const aside = document.getElementById('app-sidebar');
    const menuBtn = document.querySelector('button[aria-label="Open navigation"]');
    const search = document.getElementById('global-search');
    const newBtn = Array.from(document.querySelectorAll('header button')).find((b) => b.innerText.includes('New Investigation'));
    const bell = document.querySelector('button[aria-haspopup="dialog"]');
    const profile = document.querySelector('button[aria-label="Open profile menu"]');
    const a = aside.getBoundingClientRect();
    const mb = menuBtn.getBoundingClientRect();
    const sb = search.getBoundingClientRect();
    const nb = newBtn.getBoundingClientRect();
    return {
      asideRight: Math.round(a.right),
      asideInert: aside.hasAttribute('inert'),
      asideAriaHidden: aside.getAttribute('aria-hidden'),
      menuVisible: mb.width > 0 && mb.height > 0,
      menuSize: { w: Math.round(mb.width), h: Math.round(mb.height) },
      searchVisible: sb.width > 0 && sb.height > 0,
      newVisible: nb.width > 0 && nb.height > 0,
      newHeight: Math.round(nb.height),
      bellSize: (() => { const r = bell.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
      profileHeight: Math.round(profile.getBoundingClientRect().height),
    };
  })()`);
  record(
    'tablet sidebar is off-canvas and topbar shows menu, search, and actions',
    tabletState.asideRight <= 0 &&
      tabletState.asideInert &&
      tabletState.asideAriaHidden === 'true' &&
      tabletState.menuVisible &&
      tabletState.menuSize.w >= 44 &&
      tabletState.menuSize.h >= 44 &&
      tabletState.searchVisible &&
      tabletState.newVisible &&
      tabletState.newHeight >= 44 &&
      tabletState.bellSize.w >= 44 &&
      tabletState.bellSize.h >= 44 &&
      tabletState.profileHeight >= 44,
    tabletState,
  );

  await clickSelector('button[aria-label="Open navigation"]');
  await sleep(350);
  const tabletDrawer = await evalValue(`(() => {
    const aside = document.getElementById('app-sidebar');
    const r = aside.getBoundingClientRect();
    const backdrop = Array.from(document.querySelectorAll('div')).find((el) => typeof el.className === 'string' && el.className.includes('bg-primary/20'));
    const items = Array.from(aside.querySelectorAll('nav a[href]'));
    const closeBtn = aside.querySelector('button[aria-label="Close navigation"]');
    const label = aside.querySelector('nav a[href] span.truncate');
    return {
      open: r.left === 0 && r.right > 0,
      left: Math.round(r.left),
      width: Math.round(r.width),
      inert: aside.hasAttribute('inert'),
      backdrop: Boolean(backdrop),
      bodyOverflow: document.body.style.overflow,
      minItemHeight: Math.min(...items.map((a) => a.getBoundingClientRect().height)),
      closeSize: closeBtn ? { w: Math.round(closeBtn.getBoundingClientRect().width), h: Math.round(closeBtn.getBoundingClientRect().height) } : null,
      labelVisible: label ? getComputedStyle(label).display !== 'none' : false,
      focusInDrawer: aside.contains(document.activeElement),
      focusLabel: document.activeElement?.getAttribute('aria-label'),
    };
  })()`);
  record(
    'tablet drawer opens with backdrop, 44px targets, labels, and initial focus',
    tabletDrawer.open &&
      tabletDrawer.width === 264 &&
      !tabletDrawer.inert &&
      tabletDrawer.backdrop &&
      tabletDrawer.bodyOverflow === 'hidden' &&
      tabletDrawer.minItemHeight >= 44 &&
      tabletDrawer.closeSize.w >= 44 &&
      tabletDrawer.closeSize.h >= 44 &&
      tabletDrawer.labelVisible &&
      tabletDrawer.focusInDrawer,
    tabletDrawer,
  );

  let tabletTrapped = true;
  for (let i = 0; i < 16; i += 1) {
    await pressKey('Tab', 'Tab', 9);
    const inside = await evalValue(`document.getElementById('app-sidebar').contains(document.activeElement)`);
    if (!inside) tabletTrapped = false;
  }
  record('tablet drawer traps Tab focus inside', tabletTrapped);

  await pressKey('Escape', 'Escape', 27);
  await sleep(300);
  const tabletEscape = await evalValue(`(() => {
    const aside = document.getElementById('app-sidebar');
    return {
      closed: aside.hasAttribute('inert') && Math.round(aside.getBoundingClientRect().right) <= 0,
      backdropGone: !Array.from(document.querySelectorAll('div')).some((el) => typeof el.className === 'string' && el.className.includes('bg-primary/20')),
      bodyOverflow: document.body.style.overflow,
      focusLabel: document.activeElement?.getAttribute('aria-label'),
      expanded: document.querySelector('button[aria-label="Open navigation"]')?.getAttribute('aria-expanded'),
    };
  })()`);
  record(
    'tablet drawer Escape closes and returns focus to menu button',
    tabletEscape.closed &&
      tabletEscape.backdropGone &&
      tabletEscape.bodyOverflow === '' &&
      tabletEscape.focusLabel === 'Open navigation' &&
      tabletEscape.expanded === 'false',
    tabletEscape,
  );

  // Navigation closes drawer after selection
  await clickSelector('button[aria-label="Open navigation"]');
  await sleep(300);
  await clickSelector('#app-sidebar a[href="/analytics"]');
  await sleep(450);
  const tabletNavClose = await evalValue(`(() => {
    const aside = document.getElementById('app-sidebar');
    return {
      pathname: location.pathname,
      heading: document.querySelector('main h1')?.textContent,
      closed: aside.hasAttribute('inert') && Math.round(aside.getBoundingClientRect().right) <= 0,
      focusLabel: document.activeElement?.getAttribute('aria-label'),
      bodyOverflow: document.body.style.overflow,
    };
  })()`);
  record(
    'tablet drawer closes after navigation selection and returns focus',
    tabletNavClose.pathname === '/analytics' &&
      tabletNavClose.heading === 'Analytics' &&
      tabletNavClose.closed &&
      tabletNavClose.focusLabel === 'Open navigation' &&
      tabletNavClose.bodyOverflow === '',
    tabletNavClose,
  );

  // Backdrop closes drawer
  await clickSelector('button[aria-label="Open navigation"]');
  await sleep(300);
  await clickAt(700, 500);
  await sleep(300);
  const tabletBackdropClose = await evalValue(`(() => {
    const aside = document.getElementById('app-sidebar');
    return { closed: aside.hasAttribute('inert'), focusLabel: document.activeElement?.getAttribute('aria-label') };
  })()`);
  record(
    'tablet backdrop click closes the drawer',
    tabletBackdropClose.closed && tabletBackdropClose.focusLabel === 'Open navigation',
    tabletBackdropClose,
  );

  // ---------------- MOBILE 390 x 844 ----------------
  await setViewport(390, 844);
  await reloadApp();
  results.screenshots.push(await screenshot('shell-mobile-390.png'));

  const mobileOverflow = await overflowCheck();
  record(
    'mobile 390 has no horizontal overflow',
    mobileOverflow.scrollWidth <= mobileOverflow.innerWidth,
    mobileOverflow,
  );

  const mobileState = await evalValue(`(() => {
    const aside = document.getElementById('app-sidebar');
    const menuBtn = document.querySelector('button[aria-label="Open navigation"]');
    const search = document.getElementById('global-search');
    const newBtn = Array.from(document.querySelectorAll('header button')).find((b) => b.innerText.includes('New Investigation'));
    const bell = document.querySelector('button[aria-haspopup="dialog"]');
    const profile = document.querySelector('button[aria-label="Open profile menu"]');
    const within = (el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 0.5; };
    const size = (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
    const controls = [menuBtn, newBtn, bell, profile];
    return {
      asideRight: Math.round(aside.getBoundingClientRect().right),
      asideInert: aside.hasAttribute('inert'),
      searchHidden: !search || search.getBoundingClientRect().width === 0,
      menu: size(menuBtn),
      newBtn: size(newBtn),
      newVisible: Boolean(newBtn && newBtn.getBoundingClientRect().width > 0) && newBtn.innerText.includes('New Investigation'),
      bell: size(bell),
      profile: size(profile),
      allTouchTargets44: controls.every((el) => { const r = el.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }),
      allWithinViewport: controls.every(within),
      profileTextHidden: (() => { const span = profile.querySelector('span.hidden'); return !span || getComputedStyle(span).display === 'none'; })(),
    };
  })()`);
  record(
    'mobile 390 hides search, preserves New Investigation, and uses 44px topbar targets',
    mobileState.asideRight <= 0 &&
      mobileState.asideInert &&
      mobileState.searchHidden &&
      mobileState.newVisible &&
      mobileState.profileTextHidden &&
      mobileState.allTouchTargets44 &&
      mobileState.allWithinViewport,
    mobileState,
  );

  await clickSelector('button[aria-label="Open navigation"]');
  await sleep(350);
  const mobileDrawer = await evalValue(`(() => {
    const aside = document.getElementById('app-sidebar');
    const r = aside.getBoundingClientRect();
    const items = Array.from(aside.querySelectorAll('nav a[href], aside button[aria-label="Close navigation"], aside button[aria-label="Anonymized sharing active"]'));
    return {
      left: Math.round(r.left),
      width: Math.round(r.width),
      right: Math.round(r.right),
      fitsViewport: r.left >= 0 && r.right <= window.innerWidth + 0.5,
      minTarget: Math.min(...items.map((a) => Math.min(a.getBoundingClientRect().width, a.getBoundingClientRect().height))),
      focusLabel: document.activeElement?.getAttribute('aria-label'),
      backdrop: Array.from(document.querySelectorAll('div')).some((el) => typeof el.className === 'string' && el.className.includes('bg-primary/20')),
    };
  })()`);
  record(
    'mobile drawer opens with backdrop, fits viewport, and meets 44px targets',
    mobileDrawer.left === 0 &&
      mobileDrawer.width === 264 &&
      mobileDrawer.fitsViewport &&
      mobileDrawer.backdrop &&
      mobileDrawer.minTarget >= 44 &&
      mobileDrawer.focusLabel === 'Close navigation',
    mobileDrawer,
  );

  results.screenshots.push(await screenshot('shell-mobile-390-drawer.png'));

  // Mobile drawer: navigate closes it
  await clickSelector('#app-sidebar a[href="/scam-alerts"]');
  await sleep(450);
  const mobileNavClose = await evalValue(`(() => {
    const aside = document.getElementById('app-sidebar');
    return {
      pathname: location.pathname,
      heading: document.querySelector('main h1')?.textContent,
      closed: aside.hasAttribute('inert') && Math.round(aside.getBoundingClientRect().right) <= 0,
      focusLabel: document.activeElement?.getAttribute('aria-label'),
    };
  })()`);
  record(
    'mobile drawer closes after navigation and returns focus',
    mobileNavClose.pathname === '/scam-alerts' &&
      mobileNavClose.heading === 'Scam Alerts' &&
      mobileNavClose.closed &&
      mobileNavClose.focusLabel === 'Open navigation',
    mobileNavClose,
  );

  // Mobile: notifications popover fits and has 44px actions
  await clickSelector('button[aria-haspopup="dialog"]');
  await sleep(300);
  const mobileNotif = await evalValue(`(() => {
    const panel = document.querySelector('[role="dialog"][aria-labelledby]');
    if (!panel) return { open: false };
    const r = panel.getBoundingClientRect();
    const mark = Array.from(panel.querySelectorAll('button')).find((b) => b.innerText.includes('Mark as read'));
    const viewAll = panel.querySelector('a[href="/notifications"]');
    return {
      open: true,
      fits: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
      markHeight: mark ? Math.round(mark.getBoundingClientRect().height) : 0,
      viewAllHeight: viewAll ? Math.round(viewAll.getBoundingClientRect().height) : 0,
    };
  })()`);
  record(
    'mobile notifications popover fits viewport with 44px actions',
    mobileNotif.open && mobileNotif.fits && mobileNotif.markHeight >= 44 && mobileNotif.viewAllHeight >= 44,
    mobileNotif,
  );
  await pressKey('Escape', 'Escape', 27);
  await sleep(200);

  // Mobile: profile menu fits viewport and items are 44px
  await clickSelector('button[aria-label="Open profile menu"]');
  await sleep(300);
  const mobileProfile = await evalValue(`(() => {
    const menu = document.querySelector('[role="menu"]');
    if (!menu) return { open: false };
    const r = menu.getBoundingClientRect();
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]'));
    return {
      open: true,
      fits: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth + 0.5 && r.bottom <= window.innerHeight + 0.5,
      minItemHeight: Math.min(...items.map((el) => el.getBoundingClientRect().height)),
      focusInside: menu.contains(document.activeElement),
    };
  })()`);
  record(
    'mobile profile menu fits viewport with 44px items',
    mobileProfile.open && mobileProfile.fits && mobileProfile.minItemHeight >= 44 && mobileProfile.focusInside,
    mobileProfile,
  );
  await pressKey('Escape', 'Escape', 27);

  // Mobile: Ctrl+K does not focus the hidden search field
  await pressKey('k', 'KeyK', 75, 2);
  await sleep(200);
  const mobileShortcut = await evalValue(`({
    focusedSearch: document.activeElement?.id === 'global-search',
    panel: Boolean(document.querySelector('[role="dialog"][aria-label*="Search results"]')),
  })`);
  record(
    'hidden mobile search is not opened by the keyboard shortcut',
    !mobileShortcut.focusedSearch && !mobileShortcut.panel,
    mobileShortcut,
  );

  const failed = Object.entries(results.checks).filter(([, check]) => !check.pass);
  results.summary = {
    total: Object.keys(results.checks).length,
    passed: Object.keys(results.checks).length - failed.length,
    failed: failed.length,
  };
  await writeFile(path.join(outDir, 'report.json'), JSON.stringify(results, null, 2));

  console.log('\nScreenshots:');
  for (const shot of results.screenshots) {
    console.log(`${shot.file} (${shot.width}x${shot.height})`);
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
