import { spawn } from 'node:child_process';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9367;

const chrome = spawn(CHROME, [
  '--headless=new',
  '--remote-debugging-port=' + PORT,
  '--remote-allow-origins=*',
  '--user-data-dir=C:/tmp/chrome-test-simple2',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--hide-scrollbars',
  'about:blank',
], { stdio: 'ignore' });

setTimeout(async () => {
  try {
    const resp = await fetch('http://127.0.0.1:' + PORT + '/json/list');
    const tabs = await resp.json();
    const tab = tabs.find((t) => t.url === 'about:blank') || tabs[0];
    console.log('Tab:', tab.url);

    const ws = new WebSocket(tab.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve, { once: true });
      ws.addEventListener('error', reject, { once: true });
    });

    let nextId = 0;
    const pending = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        const { resolve } = pending.get(msg.id);
        pending.delete(msg.id);
        resolve(msg);
      }
    });

    function send(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = ++nextId;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await send('Page.enable');
    await send('Runtime.enable');

    // Navigate to login
    await send('Page.navigate', { url: 'http://localhost:5173/login' });
    await new Promise((r) => setTimeout(r, 2000));

    // Check localStorage before
    const before = await send('Runtime.evaluate', {
      expression: 'localStorage.getItem("test")',
      returnByValue: true,
    });
    console.log('Before set:', JSON.stringify(before));

    // Set localStorage
    await send('Runtime.evaluate', {
      expression: 'localStorage.setItem("test", "hello")',
      returnByValue: true,
    });

    // Get localStorage
    const after = await send('Runtime.evaluate', {
      expression: 'localStorage.getItem("test")',
      returnByValue: true,
    });
    console.log('After set:', JSON.stringify(after));

    chrome.kill();
    process.exit(0);
  } catch (e) {
    console.error('Error:', e.message);
    chrome.kill();
    process.exit(1);
  }
}, 3000);
