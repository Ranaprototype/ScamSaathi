import { spawn } from 'node:child_process';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const APP_URL = 'http://localhost:5173';
const PROD_URL = process.env.PHASE04_PROD_URL ?? 'http://localhost:4173';
const PORT = 9335;
const SESSION_KEY = 'scamsaathi.demo-session.v1';
const profileDir = path.resolve('node_modules/.tmp/chrome-phase04');
const outDir = path.resolve('docs/verification/phase-04');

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
  await sleep(140);
}

async function mouseMove(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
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

async function clickText(selectorScope, text) {
  const pos = await evalValue(`(() => {
    const els = Array.from(document.querySelectorAll(${JSON.stringify(selectorScope)}));
    const el = els.find((e) => {
      const r = e.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      return (e.innerText || '').trim().includes(${JSON.stringify(text)});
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
  await sleep(250);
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
        `!window.__navPending && Boolean(document.querySelector('main') && (document.querySelector('#app-sidebar') || document.querySelector('main h2')))`,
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

async function pushPath(pathname) {
  await evalValue(`(() => {
    window.history.pushState({}, '', ${JSON.stringify(pathname)});
    window.dispatchEvent(new PopStateEvent('popstate'));
    return true;
  })()`);
  await sleep(350);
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

async function screenshot(name) {
  await evalValue('window.scrollTo(0, 0)');
  await sleep(160);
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
  results.screenshots.push({ file, name, width, height });
}

async function setPreview(label) {
  await clickText('main [role="group"] button', label);
  await sleep(260);
}

async function previewOptions() {
  return evalValue(`(() => {
    const group = document.querySelector('main [role="group"]');
    if (!group) return null;
    return {
      ariaLabel: group.getAttribute('aria-label'),
      options: Array.from(group.querySelectorAll('button')).map((b) => ({ text: b.innerText.trim(), pressed: b.getAttribute('aria-pressed') })),
    };
  })()`);
}

async function overflowSnapshot() {
  return evalValue(`(() => {
    const doc = document.documentElement;
    const vw = window.innerWidth;
    const offenders = [];
    document.querySelectorAll('aside *, main *').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (r.right > vw + 0.5 || r.left < -0.5) {
        offenders.push({
          tag: el.tagName.toLowerCase(),
          text: (el.innerText || '').trim().slice(0, 24),
          left: Math.round(r.left),
          right: Math.round(r.right),
        });
      }
    });
    return {
      scrollWidth: doc.scrollWidth,
      innerWidth: vw,
      bodyScrollWidth: document.body.scrollWidth,
      offenderCount: offenders.length,
      offenders: offenders.slice(0, 5),
    };
  })()`);
}

async function layoutSnapshot() {
  return evalValue(`(() => {
    const aside = document.querySelector('aside');
    const main = document.querySelector('main');
    const col = main.querySelector(':scope > div');
    const a = aside.getBoundingClientRect();
    const m = main.getBoundingClientRect();
    const c = col.getBoundingClientRect();
    const round = (n) => Math.round(n * 10) / 10;
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      aside: { l: round(a.left), r: round(a.right), w: round(a.width), h: round(a.height), t: round(a.top), b: round(a.bottom), bg: getComputedStyle(aside).backgroundColor },
      main: { l: round(m.left), r: round(m.right), w: round(m.width), h: round(m.height), t: round(m.top), b: round(m.bottom), bg: getComputedStyle(main).backgroundColor },
      col: { l: round(c.left), r: round(c.right), w: round(c.width) },
      h1: (document.querySelector('aside h1')?.textContent || '').trim(),
      h2: (document.querySelector('main h2')?.textContent || '').trim(),
    };
  })()`);
}

function record(name, pass, detail) {
  results.checks[name] = { pass: Boolean(pass), detail };
  console.log(
    `${pass ? 'PASS' : 'FAIL'}  ${name}${detail !== undefined ? ` — ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`,
  );
}

const results = {
  startedAt: new Date().toISOString(),
  checks: {},
  screenshots: [],
  consoleErrors,
};

const DASHBOARD_ROUTES = [
  ['/overview', 'Overview'],
  ['/investigations/new', 'New Investigation'],
  ['/investigations/results/INV-2026-0418', 'Investigation Results'],
  ['/investigations/INV-2026-0418', 'Investigation Detail'],
  ['/investigation-history', 'Investigation History'],
  ['/threat-intelligence', 'Threat Intelligence'],
  ['/community-reports', 'Community Reports'],
  ['/community-reports/demo-report-1', 'Community Report Detail'],
  ['/scam-alerts', 'Scam Alerts'],
  ['/notifications', 'Notifications'],
  ['/analytics', 'Analytics'],
  ['/settings', 'Settings'],
  ['/admin/moderation', 'Admin Moderation'],
];

const SCREENS = [
  {
    key: 'login',
    path: '/login',
    h2: 'Welcome back',
    h1: 'Cyber Defense Workspace',
    maxWidth: 420,
    switcher: ['Default', 'Validation', 'Invalid Login', 'Loading', 'Success'],
    switcherLabel: 'Login state preview',
  },
  {
    key: 'register',
    path: '/register',
    h2: 'Create your ScamSaathi account',
    h1: 'Cyber Defense Workspace',
    maxWidth: 440,
    switcher: ['Default', 'Validation', 'Loading', 'Success'],
    switcherLabel: 'Registration state preview',
  },
  {
    key: 'forgot-password',
    path: '/forgot-password',
    h2: 'Reset your password',
    h1: 'Account Recovery',
    maxWidth: 420,
    switcher: ['Default', 'Validation', 'Sending', 'Sent'],
    switcherLabel: 'Password recovery state preview',
  },
  {
    key: 'reset-password',
    path: '/reset-password',
    h2: 'Set New Password',
    h1: 'Account Recovery',
    maxWidth: 420,
    switcher: ['Default', 'Validation', 'Invalid / Expired Link', 'Loading', 'Success'],
    switcherLabel: 'Set new password state preview',
  },
  {
    key: 'verify-email',
    path: '/verify-email',
    h2: 'Verify your email address',
    h1: 'Verify Your Email',
    maxWidth: 440,
    switcher: ['Pending', 'Resend Cooldown', 'Change Email', 'Invalid Link', 'Loading', 'Verified'],
    switcherLabel: 'Email verification state preview',
  },
];

const DEMO_EMAIL = 'ananya.kulkarni@demo-workspace.scamsaathi';
const DEMO_PASSWORD = 'StrongPass#2026';

try {
  await waitFor(async () => (await fetch(APP_URL)).ok, 20000, 'dev server');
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
  const unauthDirect = await evalValue(
    `({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim(), switcher: Boolean(document.querySelector('main [role="group"]')) })`,
  );
  record(
    'unauthenticated /overview redirects to /login',
    unauthDirect.pathname === '/login' && unauthDirect.h2 === 'Welcome back',
    unauthDirect,
  );

  const unauthRoutes = [];
  for (const [route] of DASHBOARD_ROUTES) {
    await pushPath(route);
    const state = await evalValue(`({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim() })`);
    if (state.pathname !== '/login' || state.h2 !== 'Welcome back') {
      unauthRoutes.push({ route, state });
    }
  }
  record(
    'all 13 unauthenticated dashboard routes redirect to /login',
    unauthRoutes.length === 0,
    unauthRoutes.length ? unauthRoutes : { checked: DASHBOARD_ROUTES.length },
  );

  await seedSession();
  await gotoPath('/overview');
  const seededShell = await evalValue(`({
    pathname: location.pathname,
    heading: (document.querySelector('main h1')?.textContent || '').trim(),
    sidebar: Boolean(document.getElementById('app-sidebar')),
    profile: document.querySelector('button[aria-label="Open profile menu"]')?.innerText.includes('Ananya Kulkarni') || false,
  })`);
  record(
    'seeded demo session opens the protected AppShell at /overview',
    seededShell.pathname === '/overview' && seededShell.heading === 'Overview' && seededShell.sidebar && seededShell.profile,
    seededShell,
  );

  const dashboardResults = [];
  for (const [route, heading] of DASHBOARD_ROUTES) {
    await pushPath(route);
    const state = await evalValue(`({
      pathname: location.pathname,
      heading: (document.querySelector('main h1')?.textContent || '').trim(),
      sidebar: Boolean(document.getElementById('app-sidebar')),
    })`);
    if (state.pathname !== route || state.heading !== heading || !state.sidebar) {
      dashboardResults.push({ route, expectedHeading: heading, state });
    }
  }
  record(
    'all 13 Phase 03 dashboard routes still render inside the AppShell when signed in',
    dashboardResults.length === 0,
    dashboardResults.length ? dashboardResults : { checked: DASHBOARD_ROUTES.length },
  );

  await gotoPath('/login');
  const signedInLogin = await evalValue(`({ pathname: location.pathname, heading: (document.querySelector('main h1')?.textContent || '').trim() })`);
  await gotoPath('/register');
  const signedInRegister = await evalValue(`({ pathname: location.pathname, heading: (document.querySelector('main h1')?.textContent || '').trim() })`);
  record(
    'signed-in visitors are redirected from /login and /register to /overview',
    signedInLogin.pathname === '/overview' && signedInLogin.heading === 'Overview' && signedInRegister.pathname === '/overview' && signedInRegister.heading === 'Overview',
    { signedInLogin, signedInRegister },
  );

  await seedSession();
  await gotoPath('/forgot-password');
  const signedInRecovery = await evalValue(`({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim() })`);
  record(
    'recovery routes stay reachable while signed in',
    signedInRecovery.pathname === '/forgot-password' && signedInRecovery.h2 === 'Reset your password',
    signedInRecovery,
  );

  // Logout clears the demo session
  await seedSession();
  await gotoPath('/overview');
  await clickSelector('button[aria-label="Open profile menu"]');
  await sleep(250);
  await clickText('main, [role="menu"] button', 'Log out');
  await waitFor(async () => (await evalValue('location.pathname')) === '/login', 3000, 'logout redirect');
  await sleep(250);
  const logoutState = await evalValue(`({
    pathname: location.pathname,
    h2: (document.querySelector('main h2')?.textContent || '').trim(),
    storedSession: localStorage.getItem(${JSON.stringify(SESSION_KEY)}),
    menuGone: !document.querySelector('[role="menu"]'),
  })`);
  await pushPath('/overview');
  const afterLogoutProtected = await evalValue('location.pathname');
  record(
    'Log out clears the demo session, returns to /login, and re-protects dashboard routes',
    logoutState.pathname === '/login' && logoutState.h2 === 'Welcome back' && logoutState.storedSession === null && logoutState.menuGone && afterLogoutProtected === '/login',
    { ...logoutState, afterLogoutProtected },
  );

  // ============================================================
  // 2. LOGIN SCREEN (desktop 1440x900)
  // ============================================================
  await clearStorage();
  await gotoPath('/login');
  await screenshot('login-desktop-1440.png');

  const loginLayout = await layoutSnapshot();
  const loginOverflow = await overflowSnapshot();
  const loginDesign = await evalValue(`(() => {
    const aside = document.querySelector('aside');
    const main = document.querySelector('main');
    const text = (sel) => (document.querySelector(sel)?.innerText || '').trim();
    let styledOffenders = 0;
    const scan = [aside, main, ...aside.querySelectorAll('*'), ...main.querySelectorAll('*')];
    scan.forEach((el) => {
      const s = getComputedStyle(el);
      if ((s.backgroundImage && s.backgroundImage !== 'none') || (s.backdropFilter && s.backdropFilter !== 'none')) styledOffenders += 1;
    });
    return {
      eyebrow: text('aside span.uppercase'),
      bullets: Array.from(aside.querySelectorAll('ul li')).map((li) => li.innerText.trim()),
      brandFooter: (aside.querySelector(':scope > p')?.innerText || '').trim(),
      description: (aside.querySelector('h1 + p')?.innerText || '').trim(),
      h2: text('main h2'),
      subcopy: text('main h2 + p'),
      styledOffenders,
      mainAnimation: getComputedStyle(main).animationName,
      email: { type: document.getElementById('email')?.type, placeholder: document.getElementById('email')?.placeholder, autocomplete: document.getElementById('email')?.autocomplete },
      password: { type: document.getElementById('password')?.type, placeholder: document.getElementById('password')?.placeholder, autocomplete: document.getElementById('password')?.autocomplete },
      links: {
        forgot: document.querySelector('main a[href="/forgot-password"]')?.innerText.trim(),
        register: document.querySelector('main a[href="/register"]')?.innerText.trim(),
      },
      submitText: text('main button[type="submit"]'),
      rememberLabel: text('label[for="remember-me"]'),
    };
  })()`);
  const loginSwitcher = await previewOptions();
  record(
    'login desktop: 44/56 split, 420px column, centered, no overflow',
    Math.abs(loginLayout.aside.w - 633.6) <= 2.5 &&
      loginLayout.aside.l === 0 &&
      loginLayout.aside.h >= 899.5 &&
      Math.abs(loginLayout.main.l - loginLayout.aside.r) <= 0.5 &&
      loginLayout.col.w === 420 &&
      Math.abs((loginLayout.col.l + loginLayout.col.r) / 2 - (loginLayout.main.l + loginLayout.main.r) / 2) <= 1 &&
      loginOverflow.scrollWidth <= loginOverflow.innerWidth &&
      loginOverflow.offenderCount === 0,
    { layout: loginLayout, overflow: loginOverflow },
  );
  record(
    'login desktop: approved brand panel, headings, and monochrome surfaces',
    loginLayout.h1 === 'Cyber Defense Workspace' &&
      loginLayout.h2 === 'Welcome back' &&
      loginDesign.eyebrow === 'DETECT. INVESTIGATE. PROTECT.' &&
      loginDesign.description === 'Understand suspicious messages, identify potential threats, and make informed decisions.' &&
      loginDesign.bullets.join('|') === 'Evidence-first analysis for URLs, messages, and payment lures|Verified threat intelligence separated from community reports|Private workspace history with explicit sharing controls' &&
      loginDesign.brandFooter === 'ScamSaathi Cyber Defense Platform · Demonstration Auth Flow' &&
      loginLayout.aside.bg === 'rgb(250, 250, 250)' &&
      loginLayout.main.bg === 'rgb(255, 255, 255)' &&
      loginDesign.styledOffenders === 0,
    { h1: loginLayout.h1, h2: loginLayout.h2, eyebrow: loginDesign.eyebrow, bullets: loginDesign.bullets.length, brandFooter: loginDesign.brandFooter, asideBg: loginLayout.aside.bg, mainBg: loginLayout.main.bg, styledOffenders: loginDesign.styledOffenders },
  );
  record(
    'login desktop: reduced-motion disables page-enter animation',
    loginDesign.mainAnimation === 'none',
    { animationName: loginDesign.mainAnimation },
  );
  record(
    'login: development StateSwitcher exposes the five preview states',
    loginSwitcher &&
      loginSwitcher.ariaLabel === 'Login state preview' &&
      loginSwitcher.options.map((o) => o.text).join('|') === 'Default|Validation|Invalid Login|Loading|Success' &&
      loginSwitcher.options[0].pressed === 'true',
    loginSwitcher,
  );
  record(
    'login: approved copy, field attributes, and navigation links',
    loginDesign.h2 === 'Welcome back' &&
      loginDesign.subcopy === 'Sign in to access your ScamSaathi workspace.' &&
      loginDesign.email.type === 'email' &&
      loginDesign.email.placeholder === 'name@organization.com' &&
      loginDesign.email.autocomplete === 'email' &&
      loginDesign.password.type === 'password' &&
      loginDesign.password.placeholder === 'Enter your password' &&
      loginDesign.password.autocomplete === 'current-password' &&
      loginDesign.links.forgot === 'Forgot password?' &&
      loginDesign.links.register === 'Create one' &&
      loginDesign.submitText === 'Sign In' &&
      loginDesign.rememberLabel === 'Remember me',
    loginDesign,
  );

  // Password visibility toggle
  await clickSelector('main button[aria-label="Show password"]');
  const pwShown = await evalValue(`({
    type: document.getElementById('password').type,
    label: document.querySelector('main form button[aria-pressed]')?.getAttribute('aria-label'),
    pressed: document.querySelector('main form button[aria-pressed]')?.getAttribute('aria-pressed'),
  })`);
  await clickSelector('main button[aria-label="Hide password"]');
  const pwHidden = await evalValue(`({
    type: document.getElementById('password').type,
    label: document.querySelector('main form button[aria-pressed]')?.getAttribute('aria-label'),
    pressed: document.querySelector('main form button[aria-pressed]')?.getAttribute('aria-pressed'),
  })`);
  record(
    'login: password visibility toggle switches type and ARIA state',
    pwShown.type === 'text' && pwShown.label === 'Hide password' && pwShown.pressed === 'true' && pwHidden.type === 'password' && pwHidden.label === 'Show password' && pwHidden.pressed === 'false',
    { pwShown, pwHidden },
  );

  // Preview: Validation
  await setPreview('Validation');
  const loginValidation = await evalValue(`(() => {
    const read = (id) => {
      const el = document.getElementById(id);
      const desc = el?.getAttribute('aria-describedby');
      const err = desc ? document.getElementById(desc) : null;
      return { value: el?.value, invalid: el?.getAttribute('aria-invalid'), describedBy: desc, error: err?.innerText.trim() || '', errorTag: err?.tagName || null, visible: Boolean(err && err.getBoundingClientRect().height > 0) };
    };
    return { email: read('email'), password: read('password'), banner: Boolean(document.querySelector('main [role="alert"]')) };
  })()`);
  await screenshot('login-validation-desktop.png');
  record(
    'login preview Validation: invalid email + required password errors are wired with ARIA',
    loginValidation.email.value === 'invalid-email' &&
      loginValidation.email.invalid === 'true' &&
      loginValidation.email.describedBy === 'email-error' &&
      loginValidation.email.error === 'Enter a valid email address.' &&
      loginValidation.email.visible &&
      loginValidation.password.value === '' &&
      loginValidation.password.invalid === 'true' &&
      loginValidation.password.describedBy === 'password-error' &&
      loginValidation.password.error === 'Password is required.' &&
      loginValidation.password.visible === true &&
      loginValidation.banner === false,
    loginValidation,
  );

  await setPreview('Default');
  const loginReset = await evalValue(`({ email: document.getElementById('email').value, password: document.getElementById('password').value, errors: document.querySelectorAll('main [id$="-error"]').length })`);
  record('login preview Default clears preview values and errors', loginReset.email === '' && loginReset.password === '' && loginReset.errors === 0, loginReset);

  // Real submit with empty fields
  await clickSelector('main button[type="submit"]');
  await sleep(300);
  const loginRequired = await evalValue(`({
    emailError: document.getElementById('email-error')?.innerText.trim() || '',
    passwordError: document.getElementById('password-error')?.innerText.trim() || '',
    emailInvalid: document.getElementById('email')?.getAttribute('aria-invalid'),
    passwordInvalid: document.getElementById('password')?.getAttribute('aria-invalid'),
    focused: document.activeElement?.id,
  })`);
  record(
    'login: empty submit shows required-field errors and focuses the first invalid field',
    loginRequired.emailError === 'Email address is required.' && loginRequired.passwordError === 'Password is required.' && loginRequired.emailInvalid === 'true' && loginRequired.passwordInvalid === 'true' && loginRequired.focused === 'email',
    loginRequired,
  );

  // Real submit with invalid email
  await setInputValue('#email', 'not-an-email');
  await setInputValue('#password', 'whatever');
  await clickSelector('main button[type="submit"]');
  await sleep(300);
  const loginBadEmail = await evalValue(`({ emailError: document.getElementById('email-error')?.innerText.trim() || '', passwordError: Boolean(document.getElementById('password-error')), busy: document.querySelector('main button[type="submit"]')?.getAttribute('aria-busy') })`);
  record(
    'login: malformed email is rejected with the approved message',
    loginBadEmail.emailError === 'Enter a valid email address.' && loginBadEmail.passwordError === false && !loginBadEmail.busy,
    loginBadEmail,
  );

  // Real submit with the reserved demo reject password
  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', 'wrong-password');
  await clickSelector('main button[type="submit"]');
  await sleep(140);
  const loginLoading = await evalValue(`(() => {
    const btn = document.querySelector('main button[type="submit"]');
    return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim(), opacity: btn ? getComputedStyle(btn).opacity : null };
  })()`);
  await waitFor(async () => await evalValue(`Boolean(document.querySelector('main [role="alert"]'))`), 2500, 'invalid login banner');
  const loginInvalid = await evalValue(`({
    banner: document.querySelector('main [role="alert"]')?.innerText.trim() || '',
    pathname: location.pathname,
    stored: localStorage.getItem(${JSON.stringify(SESSION_KEY)}),
    buttonText: document.querySelector('main button[type="submit"]')?.innerText.trim(),
    buttonDisabled: document.querySelector('main button[type="submit"]')?.disabled,
  })`);
  await screenshot('login-invalid-desktop.png');
  record(
    'login: submitting shows a busy Signing in state',
    loginLoading.disabled === true && loginLoading.busy === 'true' && loginLoading.text === 'Signing in...',
    loginLoading,
  );
  record(
    'login: invalid credentials show the approved alert without signing in',
    loginInvalid.banner.includes('Incorrect email or password') &&
      loginInvalid.banner.includes('Check your credentials and try again, or reset your password.') &&
      loginInvalid.pathname === '/login' &&
      loginInvalid.stored === null &&
      loginInvalid.buttonText === 'Sign In' &&
      loginInvalid.buttonDisabled === false,
    loginInvalid,
  );

  // Preview: Invalid Login, Loading, Success
  await setPreview('Invalid Login');
  const previewInvalid = await evalValue(`({
    banner: document.querySelector('main [role="alert"]')?.innerText.trim() || '',
    email: document.getElementById('email').value,
    passwordLength: document.getElementById('password').value.length,
  })`);
  record(
    'login preview Invalid Login: shows alert with demo email and deterministic reject password',
    previewInvalid.banner.includes('Incorrect email or password') && previewInvalid.email === DEMO_EMAIL && previewInvalid.passwordLength === 'wrong-password'.length,
    previewInvalid,
  );

  await setPreview('Loading');
  const previewLoading = await evalValue(`(() => {
    const btn = document.querySelector('main button[type="submit"]');
    return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim(), email: document.getElementById('email').value, hasSpinner: Boolean(btn?.querySelector('svg')) };
  })()`);
  await screenshot('login-loading-desktop.png');
  record(
    'login preview Loading: button is busy, disabled, and labeled Signing in...',
    previewLoading.disabled === true && previewLoading.busy === 'true' && previewLoading.text === 'Signing in...' && previewLoading.email === DEMO_EMAIL && previewLoading.hasSpinner,
    previewLoading,
  );

  await setPreview('Success');
  await sleep(1100);
  const previewSuccess = await evalValue(`({
    banner: document.querySelector('main [role="status"]')?.innerText.trim() || '',
    pathname: location.pathname,
    cta: document.querySelector('main [role="status"] button')?.innerText.trim(),
    stored: localStorage.getItem(${JSON.stringify(SESSION_KEY)}),
  })`);
  await screenshot('login-success-desktop.png');
  record(
    'login preview Success: success banner stays visible (no auto-redirect)',
    previewSuccess.banner.includes('Authentication successful (Preview)') &&
      previewSuccess.banner.includes('Redirecting to your ScamSaathi Overview workspace...') &&
      previewSuccess.cta === 'Continue to Overview' &&
      previewSuccess.pathname === '/login',
    previewSuccess,
  );

  await clickText('main [role="status"] button', 'Continue to Overview');
  await waitFor(async () => (await evalValue('location.pathname')) === '/overview', 3000, 'preview success navigation');
  const previewContinue = await evalValue(`({
    pathname: location.pathname,
    heading: (document.querySelector('main h1')?.textContent || '').trim(),
    sidebar: Boolean(document.getElementById('app-sidebar')),
    stored: localStorage.getItem(${JSON.stringify(SESSION_KEY)}),
  })`);
  record(
    'login preview Success: Continue to Overview signs in and opens the workspace',
    previewContinue.pathname === '/overview' && previewContinue.heading === 'Overview' && previewContinue.sidebar,
    previewContinue,
  );

  // In-memory session is lost on reload when "Remember me" is not checked
  await gotoPath('/overview');
  const nonRememberedReload = await evalValue(`({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim() })`);
  record(
    'demo session without Remember me lives in memory only and does not survive reload',
    nonRememberedReload.pathname === '/login' && nonRememberedReload.h2 === 'Welcome back',
    { ...nonRememberedReload, stored: await readSession() },
  );

  // Real successful login flow
  await gotoPath('/login');
  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await sleep(140);
  const realLoading = await evalValue(`(() => { const btn = document.querySelector('main button[type="submit"]'); return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim() }; })()`);
  await waitFor(async () => await evalValue(`Boolean(document.querySelector('main [role="status"]'))`), 2500, 'login success banner');
  const realSuccessBanner = await evalValue(`document.querySelector('main [role="status"]')?.innerText.trim() || ''`);
  await waitFor(async () => (await evalValue('location.pathname')) === '/overview', 3500, 'login redirect to /overview');
  await sleep(250);
  const realLoginResult = await evalValue(`({
    pathname: location.pathname,
    heading: (document.querySelector('main h1')?.textContent || '').trim(),
    sidebar: Boolean(document.getElementById('app-sidebar')),
    stored: localStorage.getItem(${JSON.stringify(SESSION_KEY)}),
  })`);
  record(
    'login: real submit shows Loading -> Success -> navigates to /overview',
    realLoading.disabled === true && realLoading.busy === 'true' && realLoading.text === 'Signing in...' && realSuccessBanner.includes('Authentication successful (Preview)') && realLoginResult.pathname === '/overview' && realLoginResult.heading === 'Overview' && realLoginResult.sidebar,
    { realLoading, realSuccessBanner, realLoginResult },
  );

  // Deep-link preservation + Remember me + storage hygiene
  await gotoPath('/login');
  await clearStorage();
  await gotoPath('/scam-alerts');
  const deepLinkRedirect = await evalValue(`({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim() })`);
  await clickSelector('label[for="remember-me"]');
  const rememberChecked = await evalValue(`document.getElementById('remember-me').checked`);
  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await waitFor(async () => (await evalValue('location.pathname')) === '/scam-alerts', 4000, 'deep link login destination');
  await sleep(300);
  const deepLinkResult = await evalValue(`({
    pathname: location.pathname,
    heading: (document.querySelector('main h1')?.textContent || '').trim(),
    stored: localStorage.getItem(${JSON.stringify(SESSION_KEY)}),
  })`);
  const storedParsed = deepLinkResult.stored ? JSON.parse(deepLinkResult.stored) : null;
  record(
    'login: deep link to a protected route returns there after sign-in',
    deepLinkRedirect.pathname === '/login' && deepLinkResult.pathname === '/scam-alerts' && deepLinkResult.heading === 'Scam Alerts',
    { deepLinkRedirect, deepLinkResult: { ...deepLinkResult, stored: storedParsed } },
  );
  record(
    'Remember me stores only the synthetic demo session profile (no password or PII from the form)',
    rememberChecked === true &&
      storedParsed !== null &&
      JSON.stringify(Object.keys(storedParsed).sort()) === JSON.stringify(['demo', 'email', 'name', 'signedInAt']) &&
      storedParsed.demo === true &&
      storedParsed.name === 'Ananya Kulkarni' &&
      storedParsed.email === DEMO_EMAIL &&
      typeof storedParsed.signedInAt === 'string' &&
      !deepLinkResult.stored.includes(DEMO_PASSWORD) &&
      !deepLinkResult.stored.includes('password'),
    { rememberChecked, stored: deepLinkResult.stored },
  );

  await gotoPath('/scam-alerts');
  const rememberedReload = await evalValue(`({ pathname: location.pathname, heading: (document.querySelector('main h1')?.textContent || '').trim(), sidebar: Boolean(document.getElementById('app-sidebar')) })`);
  record(
    'Remember me keeps the demo session across a reload',
    rememberedReload.pathname === '/scam-alerts' && rememberedReload.heading === 'Scam Alerts' && rememberedReload.sidebar,
    rememberedReload,
  );

  // keyboard flow on /login (fresh signed-out state)
  await clearStorage();
  await gotoPath('/login');
  await clickSelector('#email');
  await pressKey('Tab', 'Tab', 9);
  const tab1 = await evalValue(`document.activeElement?.id`);
  const focusRing = await evalValue(`getComputedStyle(document.getElementById('password')).boxShadow`);
  await pressKey('Tab', 'Tab', 9);
  const tab2 = await evalValue(`document.activeElement?.getAttribute('aria-label')`);
  await pressKey(' ', 'Space', 32);
  const spaceToggle = await evalValue(`({ type: document.getElementById('password').type, pressed: document.querySelector('main form button[aria-pressed]')?.getAttribute('aria-pressed') })`);
  await pressKey('Tab', 'Tab', 9);
  const tab3 = await evalValue(`document.activeElement?.id`);
  await pressKey(' ', 'Space', 32);
  const spaceCheckbox = await evalValue(`document.getElementById('remember-me').checked`);
  await pressKey('Tab', 'Tab', 9);
  const tab4 = await evalValue(`(document.activeElement?.innerText || '').trim()`);
  await pressKey('Enter', 'Enter', 13);
  await waitFor(async () => (await evalValue('location.pathname')) === '/forgot-password', 3000, 'keyboard link navigation');
  const keyboardNav = await evalValue(`({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim() })`);
  record(
    'login: keyboard Tab order, Space activation, focus ring, and Enter navigation work',
    tab1 === 'password' &&
      typeof focusRing === 'string' &&
      focusRing !== 'none' &&
      focusRing.length > 0 &&
      tab2 === 'Show password' &&
      spaceToggle.type === 'text' &&
      spaceToggle.pressed === 'true' &&
      tab3 === 'remember-me' &&
      spaceCheckbox === true &&
      tab4 === 'Forgot password?' &&
      keyboardNav.pathname === '/forgot-password' &&
      keyboardNav.h2 === 'Reset your password',
    { tab1, focusRing, tab2, spaceToggle, tab3, spaceCheckbox, tab4, keyboardNav },
  );

  // ============================================================
  // 3. FORGOT PASSWORD (desktop 1440x900)
  // ============================================================
  await gotoPath('/forgot-password');
  await screenshot('forgot-password-desktop-1440.png');
  const forgotLayout = await layoutSnapshot();
  const forgotOverflow = await overflowSnapshot();
  const forgotCopy = await evalValue(`({
    brandTitle: document.querySelector('aside h1')?.textContent.trim(),
    brandDescription: document.querySelector('aside h1 + p')?.textContent.trim(),
    bullets: document.querySelectorAll('aside ul li').length,
    subcopy: document.querySelector('main h2 + p')?.textContent.trim(),
    footerText: document.querySelector('main a[href="/login"]')?.innerText.trim() || '',
    footerHasIcon: Boolean(document.querySelector('main a[href="/login"] svg')),
    placeholder: document.getElementById('email')?.placeholder,
  })`);
  const forgotSwitcher = await previewOptions();
  record(
    'forgot password desktop: 44/56 split, 420px column, no overflow, approved brand copy',
    Math.abs(forgotLayout.aside.w - 633.6) <= 2.5 &&
      forgotLayout.col.w === 420 &&
      forgotLayout.h1 === 'Account Recovery' &&
      forgotLayout.h2 === 'Reset your password' &&
      forgotOverflow.scrollWidth <= forgotOverflow.innerWidth &&
      forgotOverflow.offenderCount === 0 &&
      forgotCopy.brandDescription === 'Securely regain access to your investigation workspace.' &&
      forgotCopy.bullets === 0 &&
      forgotCopy.footerText === 'Back to Sign In' &&
      forgotCopy.footerHasIcon &&
      forgotCopy.placeholder === 'name@organization.com',
    { layout: forgotLayout, overflow: forgotOverflow, copy: forgotCopy },
  );
  record(
    'forgot password: development StateSwitcher exposes Default, Validation, Sending, Sent',
    forgotSwitcher &&
      forgotSwitcher.ariaLabel === 'Password recovery state preview' &&
      forgotSwitcher.options.map((o) => o.text).join('|') === 'Default|Validation|Sending|Sent',
    forgotSwitcher,
  );

  await clickSelector('main button[type="submit"]');
  await sleep(300);
  const forgotRequired = await evalValue(`({
    error: document.getElementById('email-error')?.innerText.trim() || '',
    invalid: document.getElementById('email')?.getAttribute('aria-invalid'),
    describedBy: document.getElementById('email')?.getAttribute('aria-describedby'),
  })`);
  record(
    'forgot password: empty submit shows required email error with ARIA wiring',
    forgotRequired.error === 'Email address is required.' && forgotRequired.invalid === 'true' && forgotRequired.describedBy === 'email-error',
    forgotRequired,
  );

  await setPreview('Validation');
  const forgotValidation = await evalValue(`({ value: document.getElementById('email').value, error: document.getElementById('email-error')?.innerText.trim() || '', invalid: document.getElementById('email')?.getAttribute('aria-invalid') })`);
  record(
    'forgot password preview Validation: invalid email message',
    forgotValidation.value === 'invalid-email' && forgotValidation.error === 'Enter a valid email address.' && forgotValidation.invalid === 'true',
    forgotValidation,
  );

  await setPreview('Sending');
  const forgotSending = await evalValue(`(() => { const btn = document.querySelector('main button[type="submit"]'); return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim(), email: document.getElementById('email').value }; })()`);
  await screenshot('forgot-password-sending-desktop.png');
  record(
    'forgot password preview Sending: busy loading button with approved label',
    forgotSending.disabled === true && forgotSending.busy === 'true' && forgotSending.text === 'Sending reset link...' && forgotSending.email === DEMO_EMAIL,
    forgotSending,
  );

  await setPreview('Sent');
  const forgotSentPreview = await evalValue(`({ banner: document.querySelector('main [role="status"]')?.innerText.trim() || '', email: document.getElementById('email').value, hasIcon: Boolean(document.querySelector('main [role="status"] svg')) })`);
  await screenshot('forgot-password-sent-desktop.png');
  record(
    'forgot password preview Sent: honest demonstration confirmation banner',
    forgotSentPreview.banner.includes('Reset request received') &&
      forgotSentPreview.banner.includes('No email is sent in this demonstration.') &&
      forgotSentPreview.banner.includes('would be delivered there') &&
      !forgotSentPreview.banner.toLowerCase().includes('check your inbox') &&
      !forgotSentPreview.banner.includes('have been sent') &&
      forgotSentPreview.email === DEMO_EMAIL &&
      forgotSentPreview.hasIcon,
    forgotSentPreview,
  );

  // Real submit -> loading -> sent
  await setPreview('Default');
  await setInputValue('#email', DEMO_EMAIL);
  await clickSelector('main button[type="submit"]');
  await sleep(140);
  const forgotRealLoading = await evalValue(`(() => { const btn = document.querySelector('main button[type="submit"]'); return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim() }; })()`);
  await waitFor(async () => await evalValue(`Boolean(document.querySelector('main [role="status"]'))`), 2500, 'forgot sent banner');
  const forgotRealSent = await evalValue(`({
    banner: document.querySelector('main [role="status"]')?.innerText.trim() || '',
    pathname: location.pathname,
    storedKeys: Object.keys(localStorage),
    buttonText: document.querySelector('main button[type="submit"]')?.innerText.trim(),
    emailValue: document.getElementById('email').value,
  })`);
  record(
    'forgot password: submit shows Sending -> Sent confirmation, stays local, stores nothing',
    forgotRealLoading.disabled === true && forgotRealLoading.text === 'Sending reset link...' && forgotRealSent.banner.includes('Reset request received') && forgotRealSent.banner.includes('No email is sent in this demonstration.') && forgotRealSent.pathname === '/forgot-password' && forgotRealSent.storedKeys.length === 0 && forgotRealSent.buttonText === 'Send Reset Link',
    { forgotRealLoading, forgotRealSent },
  );

  await clickSelector('main a[href="/login"]');
  await waitFor(async () => (await evalValue('location.pathname')) === '/login', 3000, 'back to sign in');
  record('forgot password: Back to Sign In returns to /login', (await evalValue('location.pathname')) === '/login');

  // ============================================================
  // 4. SET NEW PASSWORD (desktop 1440x900)
  // ============================================================
  await gotoPath('/reset-password');
  await screenshot('reset-password-desktop-1440.png');
  const resetLayout = await layoutSnapshot();
  const resetOverflow = await overflowSnapshot();
  const resetDefault = await evalValue(`(() => {
    const aside = document.querySelector('aside');
    const meter = Array.from(document.querySelectorAll('[data-password-meter] span')).map((s) => s.getAttribute('data-filled'));
    const reqs = Array.from(document.querySelectorAll('[data-requirement]')).map((li) => ({ key: li.getAttribute('data-requirement'), label: li.innerText.trim(), met: li.getAttribute('data-met') }));
    return {
      brandTitle: aside.querySelector('h1')?.textContent.trim(),
      bullets: Array.from(aside.querySelectorAll('ul li')).map((li) => li.innerText.trim()),
      description: aside.querySelector('h1 + p')?.textContent.trim(),
      strength: document.querySelector('main label[for="password"]')?.parentElement?.innerText.replace('New password', '').trim(),
      meter,
      reqs,
      reqListAria: document.querySelector('ul[aria-label="Password requirements"]')?.getAttribute('aria-label'),
      passwordPlaceholder: document.getElementById('password')?.placeholder,
      confirmPlaceholder: document.getElementById('confirmPassword')?.placeholder,
      submitText: document.querySelector('main button[type="submit"]')?.innerText.trim(),
    };
  })()`);
  const resetSwitcher = await previewOptions();
  record(
    'set new password desktop: 44/56 split, 420px column, no overflow, approved brand copy',
    Math.abs(resetLayout.aside.w - 633.6) <= 2.5 &&
      resetLayout.col.w === 420 &&
      resetLayout.h1 === 'Account Recovery' &&
      resetLayout.h2 === 'Set New Password' &&
      resetOverflow.scrollWidth <= resetOverflow.innerWidth &&
      resetOverflow.offenderCount === 0 &&
      resetDefault.brandTitle === 'Account Recovery' &&
      resetDefault.description === 'Create a strong, unique password to protect your private investigation workspace.' &&
      resetDefault.bullets.join('|') === 'Recovery links expire automatically after 15 minutes|Previous workspace sessions are revoked upon reset',
    { layout: resetLayout, overflow: resetOverflow, brandTitle: resetDefault.brandTitle, bullets: resetDefault.bullets },
  );
  record(
    'set new password: default field setup, strength meter, and checklist',
    resetDefault.strength === 'Strength: —' &&
      JSON.stringify(resetDefault.meter) === JSON.stringify(['false', 'false', 'false', 'false']) &&
      resetDefault.reqs.map((r) => r.label).join('|') === '12+ characters|Uppercase letter|Number (0-9)|Special character' &&
      resetDefault.reqs.every((r) => r.met === 'false') &&
      resetDefault.reqListAria === 'Password requirements' &&
      resetDefault.passwordPlaceholder === 'Enter a strong password' &&
      resetDefault.confirmPlaceholder === 'Re-enter your new password' &&
      resetDefault.submitText === 'Reset Password',
    resetDefault,
  );
  record(
    'set new password: development StateSwitcher exposes Default, Validation, Invalid / Expired Link, Loading, Success',
    resetSwitcher &&
      resetSwitcher.ariaLabel === 'Set new password state preview' &&
      resetSwitcher.options.map((o) => o.text).join('|') === 'Default|Validation|Invalid / Expired Link|Loading|Success',
    resetSwitcher,
  );

  // Empty submit
  await clickSelector('main button[type="submit"]');
  await sleep(300);
  const resetRequired = await evalValue(`({
    passwordError: document.getElementById('password-error')?.innerText.trim() || '',
    confirmError: document.getElementById('confirmPassword-error')?.innerText.trim() || '',
    passwordInvalid: document.getElementById('password')?.getAttribute('aria-invalid'),
    confirmInvalid: document.getElementById('confirmPassword')?.getAttribute('aria-invalid'),
    focused: document.activeElement?.id,
  })`);
  record(
    'set new password: empty submit shows required errors and focuses the new password field',
    resetRequired.passwordError === 'New password is required.' && resetRequired.confirmError === 'Confirm your new password.' && resetRequired.passwordInvalid === 'true' && resetRequired.confirmInvalid === 'true' && resetRequired.focused === 'password',
    resetRequired,
  );

  // Password toggles for both fields
  const toggleCount = await evalValue(`document.querySelectorAll('main button[aria-label="Show password"]').length`);
  await clickSelector('#password + div button[aria-label="Show password"], .relative button[aria-label="Show password"]');
  const firstToggle = await evalValue(`({ password: document.getElementById('password').type, confirm: document.getElementById('confirmPassword').type })`);
  await clickSelector('main button[aria-label="Show password"]');
  const secondToggle = await evalValue(`({ password: document.getElementById('password').type, confirm: document.getElementById('confirmPassword').type })`);
  await clickSelector('main button[aria-label="Hide password"]');
  await clickSelector('main button[aria-label="Hide password"]');
  const togglesBack = await evalValue(`({ password: document.getElementById('password').type, confirm: document.getElementById('confirmPassword').type })`);
  record(
    'set new password: both password fields have working independent visibility toggles',
    toggleCount === 2 && firstToggle.password === 'text' && firstToggle.confirm === 'password' && secondToggle.password === 'text' && secondToggle.confirm === 'text' && togglesBack.password === 'password' && togglesBack.confirm === 'password',
    { toggleCount, firstToggle, secondToggle, togglesBack },
  );

  // Strength + meter behaviour
  const strengthStates = [];
  for (const [value, expectedLabel, expectedFilled, expectedMet] of [
    ['weakpass', 'Strength: Weak', 0, 0],
    ['Shortpass1', 'Strength: Moderate', 2, 2],
    ['StrongPass#2026', 'Strength: Strong', 4, 4],
  ]) {
    await setInputValue('#password', value);
    const state = await evalValue(`({
      label: document.querySelector('main label[for="password"]')?.parentElement?.innerText.replace('New password', '').trim(),
      filled: Array.from(document.querySelectorAll('[data-password-meter] span')).filter((s) => s.getAttribute('data-filled') === 'true').length,
      met: Array.from(document.querySelectorAll('[data-requirement]')).filter((li) => li.getAttribute('data-met') === 'true').length,
    })`);
    strengthStates.push({ value, ...state });
    if (state.label !== expectedLabel || state.filled !== expectedFilled || state.met !== expectedMet) {
      record(`set new password strength: ${value}`, false, state);
    }
  }
  record(
    'set new password: strength label, four-bar meter, and checklist update together',
    strengthStates.length === 3 &&
      strengthStates[0].label === 'Strength: Weak' &&
      strengthStates[0].filled === 0 &&
      strengthStates[1].label === 'Strength: Moderate' &&
      strengthStates[1].filled === 2 &&
      strengthStates[1].met === 2 &&
      strengthStates[2].label === 'Strength: Strong' &&
      strengthStates[2].filled === 4 &&
      strengthStates[2].met === 4,
    strengthStates,
  );

  // Preview Validation
  await setPreview('Validation');
  const resetValidation = await evalValue(`({
    password: document.getElementById('password')?.value,
    confirm: document.getElementById('confirmPassword')?.value,
    passwordError: document.getElementById('password-error')?.innerText.trim() || '',
    confirmError: document.getElementById('confirmPassword-error')?.innerText.trim() || '',
    passwordInvalid: document.getElementById('password')?.getAttribute('aria-invalid'),
    confirmInvalid: document.getElementById('confirmPassword')?.getAttribute('aria-invalid'),
    strength: document.querySelector('main label[for="password"]')?.parentElement?.innerText.replace('New password', '').trim(),
    filled: Array.from(document.querySelectorAll('[data-password-meter] span')).filter((s) => s.getAttribute('data-filled') === 'true').length,
  })`);
  await screenshot('reset-password-validation-desktop.png');
  record(
    'set new password preview Validation: weak + mismatched passwords show approved errors',
    resetValidation.password === 'weakpass' &&
      resetValidation.confirm === 'different' &&
      resetValidation.passwordError === 'Password must satisfy all four security requirements.' &&
      resetValidation.confirmError === 'Passwords do not match.' &&
      resetValidation.passwordInvalid === 'true' &&
      resetValidation.confirmInvalid === 'true' &&
      resetValidation.strength === 'Strength: Weak' &&
      resetValidation.filled === 0,
    resetValidation,
  );

  // Preview Expired
  await setPreview('Invalid / Expired Link');
  const resetExpired = await evalValue(`({
    formPresent: Boolean(document.getElementById('password')),
    banner: document.querySelector('main [role="alert"]')?.innerText.trim() || '',
    bannerRole: document.querySelector('main [role="status"]') ? 'status' : 'none',
    cta: document.querySelector('main [role="alert"] a')?.innerText.trim() || '',
    ctaHref: document.querySelector('main [role="alert"] a')?.getAttribute('href') || '',
  })`);
  await screenshot('reset-password-expired-desktop.png');
  record(
    'set new password preview Invalid / Expired Link: hides form and offers a new reset link',
    resetExpired.formPresent === false &&
      resetExpired.banner.includes('Invalid or expired reset link') &&
      resetExpired.banner.includes('This password recovery token has expired or has already been used. Request a new recovery link to continue.') &&
      resetExpired.cta === 'Request New Reset Link' &&
      resetExpired.ctaHref === '/forgot-password',
    resetExpired,
  );

  // Preview Loading
  await setPreview('Loading');
  const resetLoading = await evalValue(`(() => { const btn = document.querySelector('main button[type="submit"]'); return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim(), filled: Array.from(document.querySelectorAll('[data-password-meter] span')).filter((s) => s.getAttribute('data-filled') === 'true').length }; })()`);
  await screenshot('reset-password-loading-desktop.png');
  record(
    'set new password preview Loading: form remains with busy Reset Password button',
    resetLoading.disabled === true && resetLoading.busy === 'true' && resetLoading.text === 'Resetting password...' && resetLoading.filled === 4,
    resetLoading,
  );

  // Preview Success
  await setPreview('Success');
  await sleep(1100);
  const resetSuccessPreview = await evalValue(`({
    formPresent: Boolean(document.getElementById('password')),
    banner: document.querySelector('main [role="status"]')?.innerText.trim() || '',
    cta: document.querySelector('main [role="status"] a')?.innerText.trim() || '',
    ctaHref: document.querySelector('main [role="status"] a')?.getAttribute('href') || '',
    pathname: location.pathname,
  })`);
  await screenshot('reset-password-success-desktop.png');
  record(
    'set new password preview Success: honest demonstration banner, form hidden, no auto-redirect',
    resetSuccessPreview.formPresent === false &&
      resetSuccessPreview.banner.includes('Password updated (Demonstration)') &&
      resetSuccessPreview.banner.includes('No real credential was changed.') &&
      resetSuccessPreview.cta === 'Return to Login' &&
      resetSuccessPreview.ctaHref === '/login' &&
      resetSuccessPreview.pathname === '/reset-password',
    resetSuccessPreview,
  );

  await clickSelector('main [role="status"] a[href="/login"]');
  await waitFor(async () => (await evalValue('location.pathname')) === '/login', 3000, 'reset success CTA');
  record('set new password: banner Return to Login returns to /login', (await evalValue('location.pathname')) === '/login');

  // Real reset flow
  await gotoPath('/reset-password');
  await setInputValue('#password', DEMO_PASSWORD);
  await setInputValue('#confirmPassword', DEMO_PASSWORD);
  await clickSelector('main button[type="submit"]');
  await sleep(140);
  const resetRealLoading = await evalValue(`(() => { const btn = document.querySelector('main button[type="submit"]'); return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim() }; })()`);
  await waitFor(async () => await evalValue(`Boolean(document.querySelector('main [role="status"]'))`), 2500, 'reset success banner');
  const resetRealSuccess = await evalValue(`({ banner: document.querySelector('main [role="status"]')?.innerText.trim() || '', formPresent: Boolean(document.getElementById('password')), stored: localStorage.getItem(${JSON.stringify(SESSION_KEY)}) })`);
  await waitFor(async () => (await evalValue('location.pathname')) === '/login', 3500, 'reset redirect to /login');
  await sleep(250);
  const resetAfterRedirect = await evalValue(`({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim(), hasBanner: Boolean(document.querySelector('main [role="status"]')), stored: localStorage.getItem(${JSON.stringify(SESSION_KEY)}) })`);
  record(
    'set new password: real submit shows Loading -> Success -> navigates to /login (no session created)',
    resetRealLoading.disabled === true && resetRealLoading.text === 'Resetting password...' && resetRealSuccess.banner.includes('Password updated (Demonstration)') && resetRealSuccess.formPresent === false && resetRealSuccess.stored === null && resetAfterRedirect.pathname === '/login' && resetAfterRedirect.h2 === 'Welcome back' && resetAfterRedirect.hasBanner === false && resetAfterRedirect.stored === null,
    { resetRealLoading, resetRealSuccess, resetAfterRedirect },
  );

  // ============================================================
  // 5. EMAIL VERIFICATION (desktop 1440x900)
  // ============================================================
  await gotoPath('/verify-email');
  await screenshot('verify-email-desktop-1440.png');
  const verifyLayout = await layoutSnapshot();
  const verifyOverflow = await overflowSnapshot();
  const verifyDefault = await evalValue(`(() => {
    const main = document.querySelector('main');
    const text = main.innerText;
    const buttons = Array.from(main.querySelectorAll('button')).map((b) => b.innerText.trim());
    return {
      brandTitle: document.querySelector('aside h1')?.textContent.trim(),
      brandDescription: document.querySelector('aside h1 + p')?.textContent.trim(),
      bullets: document.querySelectorAll('aside ul li').length,
      masked: document.querySelector('[data-masked-email]')?.textContent.trim(),
      maskedFont: getComputedStyle(document.querySelector('[data-masked-email]')).fontFamily,
      buttons: Array.from(main.querySelectorAll('button')).filter((b) => !b.closest('[role="group"]')).map((b) => b.innerText.trim()),
      backHref: main.querySelector('a[href="/login"]')?.getAttribute('href'),
      backText: main.querySelector('a[href="/login"]')?.innerText.trim(),
      pendingText: main.querySelector('h2 + p')?.innerText.trim(),
      inputCount: main.querySelectorAll('input').length,
      mentionsOtp: /6-digit|six-digit|verification code|otp/i.test(text),
      iconCircle: (() => { const icon = main.querySelector('h2')?.parentElement?.previousElementSibling; if (!icon) return null; const r = icon.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; })(),
    };
  })()`);
  const verifySwitcher = await previewOptions();
  record(
    'verify email desktop: 44/56 split, 440px column, no overflow, approved brand copy',
    Math.abs(verifyLayout.aside.w - 633.6) <= 2.5 &&
      verifyLayout.col.w === 440 &&
      verifyLayout.h1 === 'Verify Your Email' &&
      verifyLayout.h2 === 'Verify your email address' &&
      verifyOverflow.scrollWidth <= verifyOverflow.innerWidth &&
      verifyOverflow.offenderCount === 0 &&
      verifyDefault.brandDescription === 'Confirm your email to activate your private workspace.' &&
      verifyDefault.bullets === 0,
    { layout: verifyLayout, overflow: verifyOverflow, brandTitle: verifyDefault.brandTitle },
  );
  record(
    'verify email: pending view shows verification status, masked demo email, and approved actions',
    verifyDefault.masked === 'a••••a@demo-workspace.scamsaathi' &&
      verifyDefault.maskedFont.includes('JetBrains Mono') &&
      verifyDefault.buttons.join('|') === 'Change email|Resend Verification Email|Confirm Verification (Preview User Action)' &&
      verifyDefault.backText === 'Back to Sign In' &&
      verifyDefault.pendingText === 'Verification is pending. Open the verification link sent to your demonstration email address to activate your workspace.' &&
      verifyDefault.iconCircle.w === 44 &&
      verifyDefault.iconCircle.h === 44 &&
      verifyDefault.inputCount === 0 &&
      verifyDefault.mentionsOtp === false,
    verifyDefault,
  );
  record(
    'verify email: approved Stitch design has no six-digit code input, so none is rendered',
    verifyDefault.inputCount === 0 && verifyDefault.mentionsOtp === false,
    { inputCount: verifyDefault.inputCount, mentionsOtp: verifyDefault.mentionsOtp },
  );
  record(
    'verify email: development StateSwitcher exposes Pending, Resend Cooldown, Change Email, Invalid Link, Loading, Verified',
    verifySwitcher &&
      verifySwitcher.ariaLabel === 'Email verification state preview' &&
      verifySwitcher.options.map((o) => o.text).join('|') === 'Pending|Resend Cooldown|Change Email|Invalid Link|Loading|Verified',
    verifySwitcher,
  );

  // Change email form
  await clickSelector('main button[aria-controls="change-email-form"]');
  const changeOpen = await evalValue(`({ form: Boolean(document.getElementById('change-email-form')), expanded: document.querySelector('main button[aria-controls]')?.getAttribute('aria-expanded'), placeholder: document.getElementById('new-verify-email')?.placeholder, inputHeight: Math.round(document.getElementById('new-verify-email')?.getBoundingClientRect().height || 0) })`);
  await clickText('main button', 'Cancel');
  const changeCancelled = await evalValue(`Boolean(document.getElementById('change-email-form'))`);
  await clickSelector('main button[aria-controls="change-email-form"]');
  await clickText('main button', 'Update & Resend');
  await sleep(300);
  const changeEmpty = await evalValue(`({ error: document.getElementById('new-verify-email-error')?.innerText.trim() || '', invalid: document.getElementById('new-verify-email')?.getAttribute('aria-invalid') })`);
  await setInputValue('#new-verify-email', 'nope');
  await clickText('main button', 'Update & Resend');
  await sleep(300);
  const changeInvalid = await evalValue(`({ error: document.getElementById('new-verify-email-error')?.innerText.trim() || '', invalid: document.getElementById('new-verify-email')?.getAttribute('aria-invalid') })`);
  await setInputValue('#new-verify-email', 'new.user@example.org');
  await clickText('main button', 'Update & Resend');
  await sleep(450);
  const changeSuccess = await evalValue(`({
    formOpen: Boolean(document.getElementById('change-email-form')),
    masked: document.querySelector('[data-masked-email]')?.textContent.trim(),
    cooldownText: Array.from(document.querySelectorAll('main p')).map((p) => p.innerText.trim()).find((t) => t.includes('another verification email')) || '',
    resendDisabled: Array.from(document.querySelectorAll('main button')).find((b) => b.innerText.includes('Resend Verification Email'))?.disabled,
    bodyText: document.querySelector('main').innerText,
    stored: JSON.stringify(Object.keys(localStorage)),
  })`);
  record(
    'verify email: Change email form opens, cancels, and validates like other forms',
    changeOpen.form === true && changeOpen.expanded === 'true' && changeOpen.placeholder === 'new-email@organization.com' && changeCancelled === false && changeEmpty.error === 'Email address is required.' && changeEmpty.invalid === 'true' && changeInvalid.error === 'Enter a valid email address.' && changeInvalid.invalid === 'true',
    { changeOpen, changeCancelled, changeEmpty, changeInvalid },
  );
  record(
    'verify email: Update & Resend masks the new address, clears the raw input, and starts the cooldown',
    changeSuccess.formOpen === false &&
      changeSuccess.masked === 'n••••r@example.org' &&
      changeSuccess.cooldownText.includes('You can request another verification email in 45s.') &&
      changeSuccess.resendDisabled === true &&
      !changeSuccess.bodyText.includes('new.user@example.org') &&
      changeSuccess.stored === '[]',
    changeSuccess,
  );

  // Preview: Resend Cooldown
  await setPreview('Resend Cooldown');
  const cooldownPreview = await evalValue(`(() => {
    const btn = Array.from(document.querySelectorAll('main button')).find((b) => b.innerText.includes('Resend Verification Email'));
    const notice = Array.from(document.querySelectorAll('main p')).find((p) => p.innerText.includes('another verification email'));
    return { disabled: btn?.disabled, notice: notice?.innerText.trim() || '', seconds: notice?.querySelector('span')?.textContent || '' };
  })()`);
  await screenshot('verify-email-cooldown-desktop.png');
  await sleep(1150);
  const cooldownTick = await evalValue(`Array.from(document.querySelectorAll('main p')).find((p) => p.innerText.includes('another verification email'))?.querySelector('span')?.textContent || ''`);
  record(
    'verify email preview Resend Cooldown: 45s notice, disabled resend, and live countdown',
    cooldownPreview.disabled === true && cooldownPreview.notice === 'You can request another verification email in 45s.' && cooldownPreview.seconds === '45' && cooldownTick === '44',
    { cooldownPreview, cooldownTick },
  );

  // Real resend: loading -> cooldown
  await setPreview('Pending');
  await clickText('main button', 'Resend Verification Email');
  await sleep(140);
  const resendLoading = await evalValue(`(() => { const btn = Array.from(document.querySelectorAll('main button')).find((b) => b.innerText.includes('verification email')); return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim() }; })()`);
  await waitFor(async () => await evalValue(`Array.from(document.querySelectorAll('main p')).some((p) => p.innerText.includes('another verification email'))`), 2500, 'resend cooldown notice');
  const resendDone = await evalValue(`(() => {
    const btn = Array.from(document.querySelectorAll('main button')).find((b) => b.innerText.includes('Resend Verification Email'));
    const notice = Array.from(document.querySelectorAll('main p')).find((p) => p.innerText.includes('another verification email'));
    return { disabled: btn?.disabled, notice: notice?.innerText.trim() || '', busy: btn?.getAttribute('aria-busy') };
  })()`);
  record(
    'verify email: Resend shows a busy sending state, then enters cooldown and disables resend',
    resendLoading.disabled === true && resendLoading.busy === 'true' && resendLoading.text === 'Sending verification email...' && resendDone.disabled === true && /in (45|44)s\./.test(resendDone.notice) && !resendDone.busy,
    { resendLoading, resendDone },
  );

  // Preview: Change Email
  await setPreview('Change Email');
  const changePreview = await evalValue(`({ form: Boolean(document.getElementById('change-email-form')), focused: false })`);
  record('verify email preview Change Email: opens the inline form', changePreview.form === true, changePreview);

  // Preview: Invalid Link + recovery via Resend
  await setPreview('Invalid Link');
  const invalidPreview = await evalValue(`({
    banner: document.querySelector('main [role="alert"]')?.innerText.trim() || '',
    pendingVisible: Boolean(document.querySelector('[data-masked-email]')),
    resendVisible: Boolean(Array.from(document.querySelectorAll('main button')).find((b) => b.innerText.includes('Resend Verification Email'))),
  })`);
  await screenshot('verify-email-invalid-desktop.png');
  await clickText('main button', 'Resend Verification Email');
  await sleep(140);
  const invalidRecoverLoading = await evalValue(`(() => { const btn = Array.from(document.querySelectorAll('main button')).find((b) => b.innerText.includes('verification email')); return btn?.innerText.trim(); })()`);
  await waitFor(async () => await evalValue(`Array.from(document.querySelectorAll('main p')).some((p) => p.innerText.includes('another verification email'))`), 2500, 'invalid link resend cooldown');
  const invalidRecovered = await evalValue(`({ alert: Boolean(document.querySelector('main [role="alert"]')), cooldown: Array.from(document.querySelectorAll('main p')).some((p) => p.innerText.includes('another verification email')) })`);
  record(
    'verify email preview Invalid Link: alert state with pending actions, recoverable by resending',
    invalidPreview.banner.includes('Verification link invalid or expired') &&
      invalidPreview.banner.includes('This demonstration verification link is no longer valid.') &&
      invalidPreview.pendingVisible &&
      invalidPreview.resendVisible &&
      invalidRecoverLoading === 'Sending verification email...' &&
      invalidRecovered.alert === false &&
      invalidRecovered.cooldown === true,
    { invalidPreview, invalidRecoverLoading, invalidRecovered },
  );

  // Preview: Loading
  await setPreview('Loading');
  const verifyLoading = await evalValue(`(() => { const btn = Array.from(document.querySelectorAll('main button')).find((b) => b.innerText.includes('verification email')); const confirm = Array.from(document.querySelectorAll('main button')).find((b) => b.innerText.includes('Confirm Verification')); return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim(), confirmDisabled: confirm?.disabled, spinner: Boolean(btn?.querySelector('svg')) }; })()`);
  await screenshot('verify-email-loading-desktop.png');
  record(
    'verify email preview Loading: resend button shows busy sending state and confirm is disabled',
    verifyLoading.disabled === true && verifyLoading.busy === 'true' && verifyLoading.text === 'Sending verification email...' && verifyLoading.confirmDisabled === true && verifyLoading.spinner === true,
    verifyLoading,
  );

  // Preview: Verified
  await setPreview('Verified');
  await sleep(150);
  const verifiedPreview = await evalValue(`(() => {
    const main = document.querySelector('main');
    const link = main.querySelector('a[href="/login"]');
    const icon = main.querySelector('h2')?.parentElement?.previousElementSibling;
    const r = icon?.getBoundingClientRect();
    return {
      h2: main.querySelector('h2')?.textContent.trim(),
      text: main.querySelector('h2 + p')?.textContent.trim(),
      ctaText: Array.from(main.querySelectorAll('a[href="/login"]')).map((a) => a.innerText.trim()),
      ctaHref: link?.getAttribute('href'),
      icon: r ? { w: Math.round(r.width), h: Math.round(r.height), bg: getComputedStyle(icon).backgroundColor } : null,
      resendPresent: Array.from(main.querySelectorAll('button')).filter((b) => !b.closest('[role="group"]')).some((b) => b.innerText.includes('Resend')),
      backVisible: Array.from(main.querySelectorAll('a[href="/login"]')).some((a) => a.innerText.includes('Back to Sign In')),
    };
  })()`);
  await screenshot('verify-email-verified-desktop.png');
  record(
    'verify email preview Verified: success view with Continue to Sign In and Back to Sign In',
    verifiedPreview.h2 === 'Email verified' &&
      verifiedPreview.text === 'Your demonstration email address has been verified. You can now sign in to your ScamSaathi workspace.' &&
      verifiedPreview.ctaText.includes('Continue to Sign In') &&
      verifiedPreview.ctaHref === '/login' &&
      verifiedPreview.icon && verifiedPreview.icon.w === 44 && verifiedPreview.icon.h === 44 && verifiedPreview.icon.bg === 'rgb(17, 17, 17)' &&
      verifiedPreview.resendPresent === false &&
      verifiedPreview.backVisible === true,
    verifiedPreview,
  );

  await clickText('main a', 'Continue to Sign In');
  await waitFor(async () => (await evalValue('location.pathname')) === '/login', 3000, 'verify continue to sign in');
  record('verify email: Continue to Sign In returns to /login', (await evalValue('location.pathname')) === '/login');

  // Real confirm flow: pending -> Verifying... -> verified -> Back to Sign In
  await gotoPath('/verify-email');
  await clickText('main button', 'Confirm Verification (Preview User Action)');
  await sleep(140);
  const confirmLoading = await evalValue(`(() => { const btn = Array.from(document.querySelectorAll('main button')).find((b) => b.innerText.includes('Verifying')); const resend = Array.from(document.querySelectorAll('main button')).find((b) => b.innerText.includes('Resend Verification Email')); return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim(), resendDisabled: resend?.disabled }; })()`);
  await screenshot('verify-email-verifying-desktop.png');
  await waitFor(async () => await evalValue(`(document.querySelector('main h2')?.textContent || '').trim() === 'Email verified'`), 2500, 'verified view');
  const confirmDone = await evalValue(`({ h2: document.querySelector('main h2')?.textContent.trim(), stored: localStorage.getItem(${JSON.stringify(SESSION_KEY)}) })`);
  await clickText('main a', 'Back to Sign In');
  await waitFor(async () => (await evalValue('location.pathname')) === '/login', 3000, 'verify back to sign in');
  record(
    'verify email: Confirm Verification shows Verifying..., then the verified view; Back to Sign In returns to /login',
    confirmLoading.disabled === true && confirmLoading.busy === 'true' && confirmLoading.text === 'Verifying...' && confirmLoading.resendDisabled === true && confirmDone.h2 === 'Email verified' && confirmDone.stored === null && (await evalValue('location.pathname')) === '/login',
    { confirmLoading, confirmDone },
  );

  // ============================================================
  // 6. REGISTRATION (desktop 1440x900) - after verify so redirects are checkable
  // ============================================================
  await gotoPath('/register');
  await screenshot('register-desktop-1440.png');
  const registerLayout = await layoutSnapshot();
  const registerOverflow = await overflowSnapshot();
  const registerDefault = await evalValue(`(() => {
    const aside = document.querySelector('aside');
    const main = document.querySelector('main');
    return {
      brandTitle: aside.querySelector('h1')?.textContent.trim(),
      bullets: Array.from(aside.querySelectorAll('ul li')).map((li) => li.innerText.trim()),
      h2: main.querySelector('h2')?.textContent.trim(),
      subcopy: main.querySelector('h2 + p')?.textContent.trim(),
      strength: main.querySelector('label[for="password"]')?.parentElement?.innerText.replace('Password', '').trim(),
      checklist: Array.from(document.querySelectorAll('[data-requirement]')).map((li) => li.innerText.trim()),
      meterPresent: Boolean(main.querySelector('[data-password-meter]')),
      termsText: main.querySelector('label[for="terms"]')?.innerText.replace(/\\s+/g, ' ').trim(),
      termsLinks: Array.from(main.querySelectorAll('label[for="terms"] a')).map((a) => ({ text: a.innerText.trim(), href: a.getAttribute('href') })),
      placeholders: ['fullName', 'email', 'password', 'confirmPassword'].map((id) => document.getElementById(id)?.placeholder),
      submitText: main.querySelector('button[type="submit"]')?.innerText.trim(),
      footerLink: main.querySelector('a[href="/login"]')?.innerText.trim(),
    };
  })()`);
  const registerSwitcher = await previewOptions();
  record(
    'register desktop: 44/56 split, 440px column, no overflow, approved brand copy',
    Math.abs(registerLayout.aside.w - 633.6) <= 2.5 &&
      registerLayout.col.w === 440 &&
      registerLayout.h1 === 'Cyber Defense Workspace' &&
      registerLayout.h2 === 'Create your ScamSaathi account' &&
      registerOverflow.scrollWidth <= registerOverflow.innerWidth &&
      registerOverflow.offenderCount === 0 &&
      registerDefault.bullets.join('|') === 'Dedicated investigation workspace with structured evidence trails|Separate Scam Alerts and Threat Intelligence advisories|Personal data is never shared without your explicit consent',
    { layout: registerLayout, overflow: registerOverflow, bullets: registerDefault.bullets },
  );
  record(
    'register: approved fields, placeholders, checklist, terms copy, and footer link',
    registerDefault.subcopy === 'Set up your private investigation workspace.' &&
      registerDefault.placeholders.join('|') === 'Ananya Kulkarni|name@organization.com|Create a strong password|Re-enter your password' &&
      registerDefault.strength === 'Strength: —' &&
      registerDefault.checklist.join('|') === '12+ characters|Uppercase letter|Number (0-9)|Special character' &&
      registerDefault.meterPresent === false &&
      registerDefault.termsText === 'I agree to the Terms of Service and Privacy Policy (Placeholder).' &&
      registerDefault.termsLinks.length === 2 &&
      registerDefault.termsLinks[0].href === '#terms' &&
      registerDefault.termsLinks[1].href === '#privacy-policy' &&
      registerDefault.submitText === 'Create Account' &&
      registerDefault.footerLink === 'Sign In',
    registerDefault,
  );
  record(
    'register: development StateSwitcher exposes Default, Validation, Loading, Success',
    registerSwitcher &&
      registerSwitcher.ariaLabel === 'Registration state preview' &&
      registerSwitcher.options.map((o) => o.text).join('|') === 'Default|Validation|Loading|Success',
    registerSwitcher,
  );

  // Empty submit
  await clickSelector('main button[type="submit"]');
  await sleep(350);
  const registerRequired = await evalValue(`(() => {
    const read = (id) => { const el = document.getElementById(id); const err = document.getElementById(id + '-error'); return { invalid: el?.getAttribute('aria-invalid'), describedBy: el?.getAttribute('aria-describedby'), error: err?.innerText.trim() || '' }; };
    return { fullName: read('fullName'), email: read('email'), password: read('password'), confirmPassword: read('confirmPassword'), terms: read('terms'), focused: document.activeElement?.id };
  })()`);
  record(
    'register: empty submit shows all five required errors with ARIA wiring and focuses the name field',
    registerRequired.fullName.error === 'Full name is required.' &&
      registerRequired.email.error === 'Email address is required.' &&
      registerRequired.password.error === 'Password is required.' &&
      registerRequired.confirmPassword.error === 'Confirm your password.' &&
      registerRequired.terms.error === 'You must accept the Terms of Service to create an account.' &&
      registerRequired.fullName.invalid === 'true' &&
      registerRequired.email.invalid === 'true' &&
      registerRequired.password.invalid === 'true' &&
      registerRequired.confirmPassword.invalid === 'true' &&
      registerRequired.terms.invalid === 'true' &&
      registerRequired.fullName.describedBy === 'fullName-error' &&
      registerRequired.terms.describedBy === 'terms-error' &&
      registerRequired.focused === 'fullName',
    registerRequired,
  );

  // Preview: Validation
  await setPreview('Validation');
  const registerValidation = await evalValue(`(() => {
    const read = (id) => ({ value: document.getElementById(id)?.value, invalid: document.getElementById(id)?.getAttribute('aria-invalid'), error: document.getElementById(id + '-error')?.innerText.trim() || '' });
    return {
      fullName: read('fullName'),
      email: read('email'),
      password: read('password'),
      confirmPassword: read('confirmPassword'),
      terms: { checked: document.getElementById('terms')?.checked, invalid: document.getElementById('terms')?.getAttribute('aria-invalid'), error: document.getElementById('terms-error')?.innerText.trim() || '' },
      strength: document.querySelector('main label[for="password"]')?.parentElement?.innerText.replace('Password', '').trim(),
      met: Array.from(document.querySelectorAll('[data-requirement]')).filter((li) => li.getAttribute('data-met') === 'true').length,
    };
  })()`);
  await screenshot('register-validation-desktop.png');
  record(
    'register preview Validation: preview values and all five approved errors render',
    registerValidation.fullName.value === '' &&
      registerValidation.email.value === 'not-an-email' &&
      registerValidation.email.error === 'Enter a valid email address.' &&
      registerValidation.password.value === 'weak' &&
      registerValidation.password.error === 'Password does not meet all security requirements.' &&
      registerValidation.confirmPassword.value === 'mismatch' &&
      registerValidation.confirmPassword.error === 'Passwords do not match.' &&
      registerValidation.terms.checked === false &&
      registerValidation.terms.error === 'You must accept the Terms of Service to create an account.' &&
      registerValidation.fullName.error === 'Full name is required.' &&
      registerValidation.strength === 'Strength: Weak' &&
      registerValidation.met === 0,
    registerValidation,
  );

  // Strength indicator (live typing)
  await setPreview('Default');
  const registerStrength = [];
  for (const [value, expectedLabel, expectedMet] of [
    ['short', 'Strength: Weak', 0],
    ['Shortpass1', 'Strength: Moderate', 2],
    ['StrongPass#2026', 'Strength: Strong', 4],
  ]) {
    await setInputValue('#password', value);
    const state = await evalValue(`({
      label: document.querySelector('main label[for="password"]')?.parentElement?.innerText.replace('Password', '').trim(),
      met: Array.from(document.querySelectorAll('[data-requirement]')).filter((li) => li.getAttribute('data-met') === 'true').length,
    })`);
    registerStrength.push({ value, ...state });
    if (state.label !== expectedLabel || state.met !== expectedMet) {
      record(`register strength: ${value}`, false, state);
    }
  }
  record(
    'register: password strength indicator and checklist update as the password is typed',
    registerStrength.length === 3 &&
      registerStrength[0].label === 'Strength: Weak' &&
      registerStrength[1].label === 'Strength: Moderate' &&
      registerStrength[1].met === 2 &&
      registerStrength[2].label === 'Strength: Strong' &&
      registerStrength[2].met === 4,
    registerStrength,
  );

  // Password toggles (both fields)
  await clickSelector('main button[aria-label="Show password"]');
  await clickSelector('main button[aria-label="Show password"]');
  const registerToggles = await evalValue(`({ password: document.getElementById('password').type, confirm: document.getElementById('confirmPassword').type, hideCount: document.querySelectorAll('main button[aria-label="Hide password"]').length })`);
  await clickSelector('main button[aria-label="Hide password"]');
  await clickSelector('main button[aria-label="Hide password"]');
  const registerTogglesBack = await evalValue(`({ password: document.getElementById('password').type, confirm: document.getElementById('confirmPassword').type })`);
  record(
    'register: both password fields have working visibility toggles',
    registerToggles.password === 'text' && registerToggles.confirm === 'text' && registerToggles.hideCount === 2 && registerTogglesBack.password === 'password' && registerTogglesBack.confirm === 'password',
    { registerToggles, registerTogglesBack },
  );

  // Mismatch only
  await setInputValue('#fullName', 'Ananya Kulkarni');
  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await setInputValue('#confirmPassword', 'DifferentPass#2026');
  await clickSelector('#terms');
  await clickSelector('main button[type="submit"]');
  await sleep(350);
  const registerMismatch = await evalValue(`({
    confirmError: document.getElementById('confirmPassword-error')?.innerText.trim() || '',
    otherErrors: Array.from(document.querySelectorAll('main [id$="-error"]')).map((e) => e.id).filter((id) => id !== 'confirmPassword-error'),
    busy: Boolean(document.querySelector('main button[type="submit"]')?.getAttribute('aria-busy')),
    pathname: location.pathname,
    termsChecked: document.getElementById('terms')?.checked,
  })`);
  record(
    'register: mismatched confirmation is rejected while other fields pass',
    registerMismatch.confirmError === 'Passwords do not match.' && registerMismatch.otherErrors.length === 0 && registerMismatch.busy === false && registerMismatch.pathname === '/register' && registerMismatch.termsChecked === true,
    registerMismatch,
  );

  // Preview Loading
  await setPreview('Loading');
  const registerLoading = await evalValue(`(() => { const btn = document.querySelector('main button[type="submit"]'); return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim(), name: document.getElementById('fullName').value, email: document.getElementById('email').value, terms: document.getElementById('terms').checked, strength: document.querySelector('main label[for="password"]')?.parentElement?.innerText.replace('Password', '').trim() }; })()`);
  await screenshot('register-loading-desktop.png');
  record(
    'register preview Loading: filled demo values, strong indicator, busy Creating account button',
    registerLoading.disabled === true && registerLoading.busy === 'true' && registerLoading.text === 'Creating account...' && registerLoading.name === 'Ananya Kulkarni' && registerLoading.email === DEMO_EMAIL && registerLoading.terms === true && registerLoading.strength === 'Strength: Strong',
    registerLoading,
  );

  // Preview Success
  await setPreview('Success');
  await sleep(1200);
  const registerSuccessPreview = await evalValue(`({
    banner: document.querySelector('main [role="status"]')?.innerText.trim() || '',
    cta: document.querySelector('main [role="status"] a')?.innerText.trim() || '',
    ctaHref: document.querySelector('main [role="status"] a')?.getAttribute('href') || '',
    pathname: location.pathname,
  })`);
  await screenshot('register-success-desktop.png');
  record(
    'register preview Success: demonstration confirmation banner with Proceed to Email Verification (no auto-redirect)',
    registerSuccessPreview.banner.includes('Account created (Demonstration Confirmation)') &&
      registerSuccessPreview.banner.includes('Next step: verify your email address to activate your workspace.') &&
      registerSuccessPreview.cta === 'Proceed to Email Verification' &&
      registerSuccessPreview.ctaHref === '/verify-email' &&
      registerSuccessPreview.pathname === '/register',
    registerSuccessPreview,
  );

  await clickSelector('main [role="status"] a[href="/verify-email"]');
  await waitFor(async () => (await evalValue('location.pathname')) === '/verify-email', 3000, 'register success CTA');
  record('register: Proceed to Email Verification opens /verify-email', (await evalValue('location.pathname')) === '/verify-email' && (await evalValue(`(document.querySelector('main h2')?.textContent || '').trim()`)) === 'Verify your email address');

  // Real registration flow
  await gotoPath('/register');
  await setInputValue('#fullName', 'Ananya Kulkarni');
  await setInputValue('#email', DEMO_EMAIL);
  await setInputValue('#password', DEMO_PASSWORD);
  await setInputValue('#confirmPassword', DEMO_PASSWORD);
  await clickSelector('#terms');
  await clickSelector('main button[type="submit"]');
  await sleep(140);
  const registerRealLoading = await evalValue(`(() => { const btn = document.querySelector('main button[type="submit"]'); return { disabled: btn?.disabled, busy: btn?.getAttribute('aria-busy'), text: btn?.innerText.trim() }; })()`);
  await waitFor(async () => await evalValue(`Boolean(document.querySelector('main [role="status"]'))`), 2500, 'register success banner');
  const registerRealSuccess = await evalValue(`({ banner: document.querySelector('main [role="status"]')?.innerText.trim() || '', pathname: location.pathname })`);
  await waitFor(async () => (await evalValue('location.pathname')) === '/verify-email', 3500, 'register redirect to verify-email');
  await sleep(300);
  const registerDone = await evalValue(`({
    pathname: location.pathname,
    h2: (document.querySelector('main h2')?.textContent || '').trim(),
    masked: document.querySelector('[data-masked-email]')?.textContent.trim(),
    storedKeys: Object.keys(localStorage),
  })`);
  record(
    'register: real submit shows Loading -> Success -> navigates to /verify-email without creating an account or storing data',
    registerRealLoading.disabled === true && registerRealLoading.text === 'Creating account...' && registerRealSuccess.banner.includes('Account created (Demonstration Confirmation)') && registerDone.pathname === '/verify-email' && registerDone.h2 === 'Verify your email address' && registerDone.masked === 'a••••a@demo-workspace.scamsaathi' && registerDone.storedKeys.length === 0,
    { registerRealLoading, registerRealSuccess, registerDone },
  );

  // ============================================================
  // 7. ACCESSIBILITY SWEEP (labels + headings + trust copy)
  // ============================================================
  const labelSweep = [];
  let headingsOk = true;
  for (const screen of SCREENS) {
    await gotoPath(screen.path);
    const sweep = await evalValue(`(() => {
      const inputs = Array.from(document.querySelectorAll('main input')).map((input) => {
        const label = input.id ? document.querySelector('label[for="' + input.id + '"]') : null;
        return { id: input.id, type: input.type, name: (label?.innerText || input.getAttribute('aria-label') || '').trim() };
      });
      const h1 = document.querySelectorAll('aside h1').length;
      const h2 = document.querySelectorAll('main h2').length;
      const text = document.body.innerText;
      const trustClaims = ['bank-grade', 'military-grade', '100% secure', 'certified', 'guaranteed secure'].filter((phrase) => text.toLowerCase().includes(phrase));
      return { inputs, h1, h2, trustClaims };
    })()`);
    labelSweep.push({ screen: screen.key, inputs: sweep.inputs, h1: sweep.h1, h2: sweep.h2, trustClaims: sweep.trustClaims });
    if (sweep.h1 !== 1 || sweep.h2 !== 1) headingsOk = false;
  }
  record(
    'accessibility: every auth input has an associated label or accessible name',
    labelSweep.every((entry) => entry.inputs.every((input) => input.name.length > 0)),
    labelSweep.map((entry) => ({ screen: entry.screen, inputs: entry.inputs.map((i) => `${i.id}:${i.name}`) })),
  );
  record(
    'accessibility: each auth screen has one brand h1 and one screen h2',
    headingsOk,
    labelSweep.map((entry) => ({ screen: entry.screen, h1: entry.h1, h2: entry.h2 })),
  );
  record(
    'copy: no invented security certifications or trust claims appear on any auth screen',
    labelSweep.every((entry) => entry.trustClaims.length === 0),
    labelSweep.map((entry) => ({ screen: entry.screen, trustClaims: entry.trustClaims })),
  );
  const HONESTY_PHRASES = [
    'check your inbox',
    'has been sent',
    'was sent to',
    'we sent',
    'email sent',
    'password has been changed',
    'password was changed',
    'successfully reset your password',
    'password updated successfully',
  ];
  const honestyStates = [
    ['/login?state=success', 'login success'],
    ['/register?state=success', 'register success'],
    ['/forgot-password?state=sent', 'forgot sent'],
    ['/reset-password?state=success', 'reset success'],
    ['/verify-email?state=verified', 'verify verified'],
  ];
  const honestyResults = [];
  for (const [path, label] of honestyStates) {
    await gotoPath(path);
    const text = (await evalValue('document.body.innerText')).toLowerCase();
    const claims = HONESTY_PHRASES.filter((phrase) => text.includes(phrase));
    honestyResults.push({ label, claims });
  }
  record(
    'copy: success and confirmation states never claim a real email was sent or a real password changed',
    honestyResults.every((entry) => entry.claims.length === 0),
    honestyResults,
  );

  // ============================================================
  // 8. RESPONSIVE VERIFICATION (1440x900, 768x1024, 390x844)
  // ============================================================
  const VIEWPORTS = [
    { key: 'desktop-1440', width: 1440, height: 900, kind: 'desktop' },
    { key: 'tablet-768', width: 768, height: 1024, kind: 'tablet' },
    { key: 'mobile-390', width: 390, height: 844, kind: 'mobile' },
  ];

  for (const vp of VIEWPORTS) {
    await setViewport(vp.width, vp.height);
    await clearStorage();

    for (const screen of SCREENS) {
      await gotoPath(screen.path);
      const layout = await layoutSnapshot();
      const overflow = await overflowSnapshot();

      let layoutOk = false;
      if (vp.kind === 'desktop') {
        layoutOk =
          Math.abs(layout.aside.w - vp.width * 0.44) <= 2.5 &&
          layout.aside.l === 0 &&
          layout.aside.t === 0 &&
          layout.aside.h >= vp.height - 0.5 &&
          Math.abs(layout.main.l - layout.aside.r) <= 0.5 &&
          Math.abs(layout.col.w - screen.maxWidth) <= 0.5 &&
          Math.abs((layout.col.l + layout.col.r) / 2 - (layout.main.l + layout.main.r) / 2) <= 1;
      } else if (vp.kind === 'tablet') {
        layoutOk =
          layout.aside.l === 0 &&
          layout.aside.t === 0 &&
          layout.aside.w === vp.width &&
          layout.aside.h > 60 &&
          Math.abs(layout.main.t - layout.aside.b) <= 0.5 &&
          layout.main.l === 0 &&
          layout.main.w === vp.width &&
          Math.abs(layout.col.w - screen.maxWidth) <= 0.5 &&
          Math.abs((layout.col.l + layout.col.r) / 2 - (layout.main.l + layout.main.r) / 2) <= 1;
      } else {
        layoutOk =
          layout.aside.l === 0 &&
          layout.aside.w === vp.width &&
          Math.abs(layout.main.t - layout.aside.b) <= 0.5 &&
          layout.main.l === 0 &&
          layout.main.w === vp.width &&
          Math.abs(layout.col.w - (vp.width - 48)) <= 0.5 &&
          Math.abs(layout.col.l - 24) <= 0.5;
      }

      record(
        `responsive ${screen.key} @ ${vp.width}x${vp.height}: layout, headings, no horizontal overflow`,
        layoutOk &&
          overflow.scrollWidth <= overflow.innerWidth &&
          overflow.bodyScrollWidth <= overflow.innerWidth &&
          overflow.offenderCount === 0 &&
          layout.h1 === screen.h1 &&
          layout.h2 === screen.h2,
        { layout, overflow },
      );

      if (vp.kind === 'mobile') {
        const targets = await evalValue(`(() => {
          const main = document.querySelector('main');
          const items = [];
          const add = (name, r) => items.push({ name, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 });
          main.querySelectorAll('button, a[href], input').forEach((el) => {
            if (el.closest('[role="group"]')) return;
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;
            if (el.tagName === 'INPUT' && el.type === 'checkbox') {
              const label = main.querySelector('label[for="' + el.id + '"]');
              add('checkbox:' + (label ? label.innerText.trim().slice(0, 22) : el.id), label ? label.getBoundingClientRect() : r);
              return;
            }
            if (el.closest('label')) return;
            add((el.getAttribute('aria-label') || el.innerText || el.id || el.tagName).trim().replace(/\\s+/g, ' ').slice(0, 34), r);
          });
          return items;
        })()`);
        const undersized = targets.filter((t) => t.w < 43.5 || t.h < 43.5);
        record(
          `responsive ${screen.key} @ 390x844: touch targets are at least 44px`,
          targets.length > 0 && undersized.length === 0,
          { count: targets.length, targets, undersized },
        );
      }

      await screenshot(`${screen.key}-${vp.key}.png`);
    }
  }

  // Mobile interaction spot-checks (390x844)
  await setViewport(390, 844);
  await clearStorage();
  await gotoPath('/login');
  await clickSelector('main button[type="submit"]');
  await sleep(350);
  const mobileErrors = await evalValue(`(() => {
    const ids = ['email-error', 'password-error'];
    return ids.map((id) => {
      const el = document.getElementById(id);
      const r = el.getBoundingClientRect();
      return { id, text: el.innerText.trim(), left: Math.round(r.left), right: Math.round(r.right), visible: r.height > 0 };
    });
  })()`);
  await screenshot('login-mobile-390-validation.png');
  await clickSelector('main button[aria-label="Show password"]');
  const mobileToggle = await evalValue(`({ type: document.getElementById('password').type, label: document.querySelector('main form button[aria-pressed]')?.getAttribute('aria-label') })`);
  await clickSelector('main a[href="/register"]');
  await waitFor(async () => (await evalValue('location.pathname')) === '/register', 3000, 'mobile footer navigation');
  const mobileNav = await evalValue(`({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim() })`);
  record(
    'mobile 390: validation messages stay in viewport, password toggle works, and footer navigation is usable',
    mobileErrors.every((e) => e.visible && e.left >= 0 && e.right <= 390.5) &&
      mobileErrors[0].text === 'Email address is required.' &&
      mobileErrors[1].text === 'Password is required.' &&
      mobileToggle.type === 'text' &&
      mobileToggle.label === 'Hide password' &&
      mobileNav.pathname === '/register' &&
      mobileNav.h2 === 'Create your ScamSaathi account',
    { mobileErrors, mobileToggle, mobileNav },
  );

  await gotoPath('/verify-email');
  await clickSelector('main button[aria-controls="change-email-form"]');
  const mobileChangeEmail = await evalValue(`(() => {
    const form = document.getElementById('change-email-form');
    const input = document.getElementById('new-verify-email');
    const buttons = Array.from(form.querySelectorAll('button')).map((b) => { const r = b.getBoundingClientRect(); return { text: b.innerText.trim(), w: Math.round(r.width), h: Math.round(r.height) }; });
    const r = form.getBoundingClientRect();
    const ir = input.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), inputHeight: Math.round(ir.height), inputRight: Math.round(ir.right), buttons };
  })()`);
  await screenshot('verify-email-mobile-390-change-email.png');
  record(
    'mobile 390: verify email change-email form fits and keeps 44px inputs and buttons',
    mobileChangeEmail.left >= 0 &&
      mobileChangeEmail.right <= 390.5 &&
      mobileChangeEmail.inputRight <= 390.5 &&
      mobileChangeEmail.inputHeight >= 44 &&
      mobileChangeEmail.buttons.every((b) => b.h >= 44 && b.w >= 44),
    mobileChangeEmail,
  );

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
    await gotoPath('/login?state=validation', PROD_URL);
    await clearStorage();
    await gotoPath('/login?state=validation', PROD_URL);

    const prodStates = [];
    for (const screen of SCREENS) {
      const suffix = screen.key === 'login' ? '?state=validation' : screen.key === 'register' ? '?state=validation' : screen.key === 'verify-email' ? '?state=verified' : '';
      await gotoPath(screen.path + suffix, PROD_URL);
      const state = await evalValue(`({
        pathname: location.pathname,
        h2: (document.querySelector('main h2')?.textContent || '').trim(),
        switcherGroups: document.querySelectorAll('main [role="group"]').length,
        switcherButtons: Array.from(document.querySelectorAll('main [role="group"] button')).length,
        stateWordVisible: Array.from(document.querySelectorAll('main span')).some((s) => s.textContent.trim() === 'State:'),
        statusBanners: document.querySelectorAll('main [role="status"]').length,
        alertBanners: document.querySelectorAll('main [role="alert"]').length,
        errorMessages: Array.from(document.querySelectorAll('main [id$="-error"]')).filter((e) => e.getBoundingClientRect().height > 0).length,
        emailValue: document.getElementById('email')?.value ?? null,
        query: location.search,
      })`);
      prodStates.push({ key: screen.key, ...state });
    }
    const prodOk = prodStates.every((entry) => {
      const screen = SCREENS.find((s) => s.key === entry.key);
      return (
        entry.pathname === screen.path &&
        entry.h2 === screen.h2 &&
        entry.switcherGroups === 0 &&
        entry.switcherButtons === 0 &&
        entry.stateWordVisible === false &&
        entry.errorMessages === 0 &&
        entry.statusBanners === 0 &&
        entry.alertBanners === 0 &&
        (entry.emailValue === null || entry.emailValue === '')
      );
    });
    record(
      'production build: StateSwitcher is absent and ?state= preview values are ignored on all five auth screens',
      prodOk,
      prodStates,
    );

    await gotoPath('/overview', PROD_URL);
    const prodGuard = await evalValue(`({ pathname: location.pathname, h2: (document.querySelector('main h2')?.textContent || '').trim() })`);
    record(
      'production build: unauthenticated /overview redirects to /login',
      prodGuard.pathname === '/login' && prodGuard.h2 === 'Welcome back',
      prodGuard,
    );

    await setInputValue('#email', DEMO_EMAIL);
    await setInputValue('#password', DEMO_PASSWORD);
    await clickSelector('main button[type="submit"]');
    await waitFor(async () => (await evalValue('location.pathname')) === '/overview', 4000, 'production login redirect');
    await sleep(300);
    const prodLogin = await evalValue(`({ pathname: location.pathname, heading: (document.querySelector('main h1')?.textContent || '').trim(), sidebar: Boolean(document.getElementById('app-sidebar')) })`);
    record(
      'production build: demo login flow signs in and opens /overview',
      prodLogin.pathname === '/overview' && prodLogin.heading === 'Overview' && prodLogin.sidebar,
      prodLogin,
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
