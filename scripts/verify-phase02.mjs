import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173/preview.html';
const PORT = 9333;
const profileDir = path.resolve('node_modules/.tmp/chrome-phase02');
const outDir = path.resolve('docs/verification/phase-02');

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

async function pressKey(key, code, vk) {
  await send('Input.dispatchKeyEvent', {
    type: 'rawKeyDown',
    key,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
  });
  await send('Input.dispatchKeyEvent', {
    type: 'keyUp',
    key,
    code,
    windowsVirtualKeyCode: vk,
    nativeVirtualKeyCode: vk,
  });
  await sleep(80);
}

async function scrollToText(text, scopeExpression = 'document') {
  const found = await evalValue(`(() => {
    const root = ${scopeExpression};
    if (!root) return false;
    const els = Array.from(root.querySelectorAll('button, a[href], [role="tab"], [role="menuitem"]'));
    const el = els.find((e) => (e.innerText || e.getAttribute('aria-label') || '').trim().includes(${JSON.stringify(text)}));
    if (!el) return false;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    return true;
  })()`);
  if (!found) throw new Error(`Element not found: ${text}`);
  await sleep(150);
}

async function clickText(text, scopeExpression = 'document') {
  await scrollToText(text, scopeExpression);
  const pos = await evalValue(`(() => {
    const root = ${scopeExpression};
    const els = Array.from(root.querySelectorAll('button, a[href], [role="tab"], [role="menuitem"]'));
    const el = els.find((e) => (e.innerText || e.getAttribute('aria-label') || '').trim().includes(${JSON.stringify(text)}));
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  })()`);
  if (!pos) throw new Error(`Element not clickable: ${text}`);
  await send('Input.dispatchMouseEvent', {
    type: 'mousePressed',
    x: pos.x,
    y: pos.y,
    button: 'left',
    clickCount: 1,
  });
  await send('Input.dispatchMouseEvent', {
    type: 'mouseReleased',
    x: pos.x,
    y: pos.y,
    button: 'left',
    clickCount: 1,
  });
  await sleep(180);
}

async function setViewport(width, height, mobile = false) {
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
  });
  await sleep(300);
}

async function screenshot(name) {
  await evalValue('window.scrollTo(0, 0)');
  await sleep(150);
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

const results = { checks: {}, screenshots: [] };

function record(name, pass, detail) {
  results.checks[name] = { pass, detail };
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`);
}

try {
  await waitFor(
    async () => (await fetch(APP_URL)).ok,
    20000,
    'dev server',
  );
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
  await waitFor(
    async () =>
      await evalValue(
        `Boolean(document.querySelector('main h1') && document.querySelector('main h1').textContent.includes('component preview'))`,
      ),
    20000,
    'preview render',
  );
  await evalValue(`Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]).then(() => true)`);

  // Desktop screenshots and checks
  await setViewport(1440, 900, false);
  results.screenshots.push(await screenshot('preview-desktop-1440.png'));
  const desktopOverflow = await evalValue(
    `({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, bodyScrollWidth: document.body.scrollWidth })`,
  );
  record('desktop 1440 overflow', desktopOverflow.scrollWidth <= desktopOverflow.innerWidth, desktopOverflow);

  // Modal: focus, trap, Escape, restore
  await clickText('Open modal');
  const modalState = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    return {
      present: Boolean(dialog),
      ariaModal: dialog?.getAttribute('aria-modal'),
      labelled: Boolean(dialog?.getAttribute('aria-labelledby')),
      focusInside: Boolean(dialog?.contains(document.activeElement)),
      bodyOverflow: document.body.style.overflow,
      activeText: (document.activeElement?.getAttribute('aria-label') || document.activeElement?.innerText || '').trim().slice(0, 40),
    };
  })()`);
  record('modal opens with aria-modal and focus inside', modalState.present && modalState.ariaModal === 'true' && modalState.labelled && modalState.focusInside && modalState.bodyOverflow === 'hidden', modalState);

  let trapped = true;
  for (let i = 0; i < 15; i += 1) {
    await pressKey('Tab', 'Tab', 9);
    const inside = await evalValue(`Boolean(document.querySelector('[role="dialog"]')?.contains(document.activeElement))`);
    if (!inside) trapped = false;
  }
  record('modal focus trap (15 Tab presses)', trapped);

  await pressKey('Escape', 'Escape', 27);
  await sleep(150);
  const afterEscape = await evalValue(`({
    dialogGone: !document.querySelector('[role="dialog"]'),
    bodyOverflow: document.body.style.overflow,
    focusText: (document.activeElement?.innerText || '').trim(),
  })`);
  record('modal Escape closes and restores focus/scroll', afterEscape.dialogGone && afterEscape.bodyOverflow === '' && afterEscape.focusText.includes('Open modal'), afterEscape);

  // Dropdown
  await clickText('Workspace menu');
  const menuState = await evalValue(`(() => {
    const menu = document.querySelector('[role="menu"]');
    const trigger = Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').includes('Workspace menu'));
    const rect = menu?.getBoundingClientRect();
    return {
      present: Boolean(menu),
      expanded: trigger?.getAttribute('aria-expanded'),
      controls: trigger?.getAttribute('aria-controls') === menu?.id,
      focusedRole: document.activeElement?.getAttribute('role'),
      focusedText: (document.activeElement?.innerText || '').trim().slice(0, 30),
      inViewport: rect ? rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight : false,
    };
  })()`);
  record('dropdown opens, ARIA wired, first item focused, fits viewport', menuState.present && menuState.expanded === 'true' && menuState.controls && menuState.focusedRole === 'menuitem' && menuState.inViewport, menuState);

  const firstItemText = menuState.focusedText;
  await pressKey('ArrowDown', 'ArrowDown', 40);
  const afterArrow = await evalValue(`(document.activeElement?.innerText || '').trim().slice(0, 30)`);
  record('dropdown ArrowDown moves focus', afterArrow !== firstItemText, { firstItemText, afterArrow });

  await pressKey('Escape', 'Escape', 27);
  await sleep(120);
  const afterMenuEscape = await evalValue(`({
    menuGone: !document.querySelector('[role="menu"]'),
    expanded: Array.from(document.querySelectorAll('button')).find((b) => (b.innerText || '').includes('Workspace menu'))?.getAttribute('aria-expanded'),
    focusText: (document.activeElement?.innerText || '').trim(),
  })`);
  record('dropdown Escape closes and returns focus', afterMenuEscape.menuGone && afterMenuEscape.expanded === 'false' && afterMenuEscape.focusText.includes('Workspace menu'), afterMenuEscape);

  // Dropdown with a parent-supplied trigger ref
  const parentRefAttached = await evalValue(`document.querySelector('[data-ref-attached]')?.getAttribute('data-ref-attached')`);
  record('dropdown preserves parent trigger ref', parentRefAttached === 'true', { parentRefAttached });
  await clickText('Ref merge menu');
  const refMenuState = await evalValue(`(() => {
    const menu = document.querySelector('[role="menu"]');
    return { open: Boolean(menu), focusInMenu: Boolean(menu?.contains(document.activeElement)) };
  })()`);
  await pressKey('Escape', 'Escape', 27);
  await sleep(120);
  const refFocusBack = await evalValue(`document.activeElement?.getAttribute('data-ref-attached') === 'true'`);
  record('dropdown with parent ref opens and returns focus', refMenuState.open && refMenuState.focusInMenu && refFocusBack, { ...refMenuState, refFocusBack });

  // Destructive confirm dialog initial focus
  await clickText('Open destructive confirm');
  const confirmState = await evalValue(`({
    title: document.querySelector('[role="dialog"] h2')?.textContent,
    focusText: (document.activeElement?.innerText || '').trim(),
  })`);
  record('confirm dialog shows title and focuses Cancel', confirmState.title === 'Delete your ScamSaathi account?' && confirmState.focusText === 'Cancel', confirmState);
  await pressKey('Escape', 'Escape', 27);
  await sleep(150);

  // Toast auto-dismiss and default hidden close button
  await clickText('Show toast');
  const toastShown = await evalValue(`(() => {
    const toast = Array.from(document.querySelectorAll('[role="status"]')).find((el) => el.innerText.includes('community report submitted'));
    return { present: Boolean(toast), closeButtons: toast ? toast.querySelectorAll('button').length : -1 };
  })()`);
  record('toast appears with no close button by default', toastShown.present && toastShown.closeButtons === 0, toastShown);
  await sleep(3300);
  const toastGone = await evalValue(`!Array.from(document.querySelectorAll('[role="status"]')).some((el) => el.innerText.includes('community report submitted'))`);
  record('toast auto-dismisses', toastGone);

  // Optional toast close button
  await clickText('Show dismissible toast');
  const dismissibleToast = await evalValue(`(() => {
    const toast = Array.from(document.querySelectorAll('[role="status"]')).find((el) => el.innerText.includes('Dismissible toast'));
    const closeButton = toast?.querySelector('button[aria-label="Dismiss notification"]');
    return { present: Boolean(toast), closeButton: Boolean(closeButton) };
  })()`);
  record('optional toast close button renders when enabled', dismissibleToast.present && dismissibleToast.closeButton, dismissibleToast);
  await evalValue(`document.querySelector('[role="status"] button[aria-label="Dismiss notification"]')?.click()`);
  await sleep(150);
  const dismissibleGone = await evalValue(`!Array.from(document.querySelectorAll('[role="status"]')).some((el) => el.innerText.includes('Dismissible toast'))`);
  record('optional toast close button dismisses the toast', dismissibleGone);

  // Tabs keyboard interaction
  await clickText('Message', `document`);
  const tabMouse = await evalValue(`(() => {
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    const message = tabs.find((t) => t.innerText.trim() === 'Message');
    const panel = document.getElementById(message.getAttribute('aria-controls'));
    return { selected: message.getAttribute('aria-selected'), panelVisible: Boolean(panel && !panel.hidden) };
  })()`);
  await pressKey('ArrowRight', 'ArrowRight', 39);
  const tabKey = await evalValue(`(() => {
    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    const phone = tabs.find((t) => t.innerText.trim() === 'Phone');
    return { selected: phone.getAttribute('aria-selected'), focused: document.activeElement === phone };
  })()`);
  record('tabs click and arrow-key navigation', tabMouse.selected === 'true' && tabMouse.panelVisible && tabKey.selected === 'true' && tabKey.focused, { tabMouse, tabKey });

  // Pagination
  await clickText('Next');
  const pageAfter = await evalValue(`document.querySelector('nav[aria-label="Preview pagination"] [aria-current="page"]')?.innerText.trim()`);
  record('pagination Next changes current page', pageAfter === '3', { pageAfter });

  // StateSwitcher -> DataTable loading + empty
  const tableSwitcher = `document.querySelector('[aria-label="Table state preview"]')`;
  await clickText('Loading', tableSwitcher);
  const loadingShown = await evalValue(`Boolean(document.querySelector('tbody[aria-busy="true"]'))`);
  await clickText('Empty', tableSwitcher);
  const emptyShown = await evalValue(`document.body.innerText.includes('No matching investigations')`);
  await clickText('Default', tableSwitcher);
  record('state switcher toggles table loading and empty states', loadingShown && emptyShown, { loadingShown, emptyShown });

  // Mobile viewport
  await setViewport(390, 844, true);
  results.screenshots.push(await screenshot('preview-mobile-390.png'));
  const mobileOverflow = await evalValue(
    `({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, bodyScrollWidth: document.body.scrollWidth })`,
  );
  record('mobile 390 overflow', mobileOverflow.scrollWidth <= mobileOverflow.innerWidth && mobileOverflow.bodyScrollWidth <= mobileOverflow.innerWidth, mobileOverflow);

  const mobileTargets = await evalValue(`(() => {
    const main = document.querySelector('main');
    const els = Array.from(main.querySelectorAll('button, a[href], select, textarea, input:not([type=checkbox]):not([type=radio])'));
    const failures = [];
    for (const el of els) {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      if (el.closest('[hidden]')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.height < 44) {
        failures.push({ tag: el.tagName, text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().slice(0, 40), h: Math.round(rect.height), w: Math.round(rect.width) });
      }
    }
    const checkboxes = Array.from(main.querySelectorAll('input[type="checkbox"]')).map((input) => {
      const label = input.closest('label');
      return { text: (label?.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 40), labelHeight: Math.round(label?.getBoundingClientRect().height ?? 0) };
    });
    return { total: els.length, failures, checkboxes };
  })()`);
  const checkboxFailures = mobileTargets.checkboxes.filter((item) => item.labelHeight < 44);
  record('mobile touch targets >= 44px', mobileTargets.failures.length === 0 && checkboxFailures.length === 0, { total: mobileTargets.total, failures: mobileTargets.failures, checkboxFailures });

  // Mobile modal fits viewport
  await clickText('Open modal');
  const mobileModal = await evalValue(`(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const rect = dialog.getBoundingClientRect();
    return { left: Math.round(rect.left), top: Math.round(rect.top), right: Math.round(rect.right), bottom: Math.round(rect.bottom), vw: window.innerWidth, vh: window.innerHeight, fits: rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight };
  })()`);
  record('mobile modal fits viewport', mobileModal.fits, mobileModal);
  const mobileModalClose = await evalValue(`(() => {
    const btn = document.querySelector('[role="dialog"] button[aria-label="Close dialog"]');
    const r = btn.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height) };
  })()`);
  record('mobile modal close button >= 44px', mobileModalClose.w >= 44 && mobileModalClose.h >= 44, mobileModalClose);
  await pressKey('Escape', 'Escape', 27);
  await sleep(150);

  // Mobile dropdown fits viewport
  await clickText('Workspace menu');
  const mobileMenu = await evalValue(`(() => {
    const menu = document.querySelector('[role="menu"]');
    const rect = menu.getBoundingClientRect();
    const items = Array.from(menu.querySelectorAll('[role="menuitem"]')).filter((el) => !el.disabled).map((el) => Math.round(el.getBoundingClientRect().height));
    return { left: Math.round(rect.left), top: Math.round(rect.top), right: Math.round(rect.right), bottom: Math.round(rect.bottom), vw: window.innerWidth, vh: window.innerHeight, fits: rect.left >= 0 && rect.top >= 0 && rect.right <= window.innerWidth && rect.bottom <= window.innerHeight, itemHeights: items };
  })()`);
  record('mobile dropdown fits viewport and items >= 44px', mobileMenu.fits && mobileMenu.itemHeights.every((h) => h >= 44), mobileMenu);
  await pressKey('Escape', 'Escape', 27);
  await sleep(150);

  const mobileCardPresent = await evalValue(`Array.from(document.querySelectorAll('article')).some((el) => el.offsetParent !== null && el.innerText.includes('View report'))`);
  record('mobile record cards render below 640px', mobileCardPresent);

  // Tablet viewport
  await setViewport(768, 1024, false);
  results.screenshots.push(await screenshot('preview-tablet-768.png'));
  const tabletOverflow = await evalValue(
    `({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, bodyScrollWidth: document.body.scrollWidth })`,
  );
  record('tablet 768 overflow', tabletOverflow.scrollWidth <= tabletOverflow.innerWidth && tabletOverflow.bodyScrollWidth <= tabletOverflow.innerWidth, tabletOverflow);

} catch (error) {
  console.error('VERIFY ERROR:', error.message);
  results.error = error.message;
} finally {
  try {
    ws?.close();
  } catch {
    // ignore
  }
  chrome.kill();
  await writeFile(path.join(outDir, 'report.json'), JSON.stringify(results, null, 2));
  console.log('\nScreenshots:', results.screenshots.map((s) => `${s.file} (${s.width}x${s.height})`).join('\n'));
  if (results.error) process.exitCode = 1;
  const failed = Object.values(results.checks).filter((check) => !check.pass).length;
  if (failed > 0) process.exitCode = 1;
}
