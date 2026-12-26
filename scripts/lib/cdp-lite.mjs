// Minimal zero-dependency Chrome DevTools Protocol client using Node 22 native WebSocket.
// Allows running real browser UI audits (e.g. fault-injection meta-evals in `npm test`)
// against a local Chrome/Chromium binary without requiring Playwright node_modules.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const CANDIDATE_BINARIES = [
  process.env.CHROME_BIN,
  process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export function findChromeBinary() {
  return CANDIDATE_BINARIES.find(bin => existsSync(bin)) || null;
}

export async function launchCdpBrowser(chromeBin = findChromeBinary()) {
  if (!chromeBin) throw new Error('No Chrome/Chromium binary found');
  const profileDir = mkdtempSync(path.join(tmpdir(), 'cdp-ui-eval-'));
  const proc = spawn(
    chromeBin,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-dbus',
      '--disable-crash-reporter',
      '--disable-breakpad',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      `--user-data-dir=${profileDir}`,
      'about:blank',
    ],
    {
      stdio: ['ignore', 'ignore', 'pipe'],
      env: { ...process.env, DBUS_SESSION_BUS_ADDRESS: '/dev/null' },
    },
  );

  const forceKillProc = () => {
    try { proc.stderr?.destroy(); } catch {}
    try { proc.kill('SIGKILL'); } catch {}
    try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
  };

  let wsUrl;
  try {
    wsUrl = await new Promise((resolve, reject) => {
      let stderr = '';
      const timer = setTimeout(() => reject(new Error(`Timed out launching Chrome:\n${stderr}`)), 25000);
      proc.stderr.on('data', chunk => {
        stderr += chunk.toString();
        const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) {
          clearTimeout(timer);
          resolve(m[1]);
        }
      });
      proc.once('exit', code => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited prematurely (${code}):\n${stderr}`));
      });
    });
  } catch (err) {
    forceKillProc();
    throw err;
  }

  const httpBase = wsUrl.replace(/^ws:/, 'http:').replace(/\/devtools\/browser\/.*$/, '');
  const targets = await (await fetch(`${httpBase}/json/list`)).json();
  const pageTarget = targets.find(t => t.type === 'page');
  if (!pageTarget?.webSocketDebuggerUrl) throw new Error('No CDP page target available');

  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = new Map();

  ws.addEventListener('message', event => {
    const msg = JSON.parse(typeof event.data === 'string' ? event.data : event.data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else if (msg.method && listeners.has(msg.method)) {
      for (const fn of [...listeners.get(msg.method)]) fn(msg.params);
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });

  const waitEvent = (method, timeoutMs = 10000) =>
    new Promise((resolve, reject) => {
      const set = listeners.get(method) || new Set();
      listeners.set(method, set);
      const timer = setTimeout(() => {
        set.delete(onEvt);
        reject(new Error(`Timed out waiting for CDP event ${method}`));
      }, timeoutMs);
      function onEvt(params) {
        clearTimeout(timer);
        set.delete(onEvt);
        resolve(params);
      }
      set.add(onEvt);
    });

  await send('Page.enable');
  await send('Network.enable');
  await send('Runtime.enable');
  await send('DOM.enable');
  await send('CSS.enable');

  let currentViewport = { width: 1280, height: 800 };
  let runtimeWatch = { origin: '', allowedDocPath: '', allowedStatuses: [200] };
  const runtimeProblems = [];

  const addListener = (method, fn) => {
    const set = listeners.get(method) || new Set();
    listeners.set(method, set);
    set.add(fn);
  };

  addListener('Runtime.exceptionThrown', params => {
    const desc = params?.exceptionDetails?.exception?.description || params?.exceptionDetails?.text || 'uncaught error';
    runtimeProblems.push({ category: 'runtime', message: `pageerror: ${desc}` });
  });

  addListener('Runtime.consoleAPICalled', params => {
    if (params?.type === 'error') {
      const text = (params.args || []).map(a => a.value ?? a.description ?? '').join(' ').trim();
      // Chrome emits a generic console error on 404 navigations; Network.responseReceived tracks unexpected HTTP >= 400 explicitly.
      if (/Failed to load resource: the server responded with a status of 404/i.test(text) && runtimeWatch.allowedStatuses.includes(404)) {
        return;
      }
      runtimeProblems.push({ category: 'runtime', message: `console.error: ${text}` });
    }
  });

  let lastDocStatus = 200;
  addListener('Network.responseReceived', params => {
    const resp = params?.response;
    if (!resp?.url) return;
    if (params.type === 'Document') {
      lastDocStatus = resp.status;
    }
    if (!runtimeWatch.origin) return;
    try {
      const u = new URL(resp.url);
      if (u.origin === runtimeWatch.origin && resp.status >= 400) {
        if (params.type === 'Document' && u.pathname === runtimeWatch.allowedDocPath && runtimeWatch.allowedStatuses.includes(resp.status)) {
          return;
        }
        runtimeProblems.push({ category: 'runtime', message: `HTTP ${resp.status} ${resp.url}` });
      }
    } catch {}
  });

  return {
    send,
    viewportSize() {
      return currentViewport;
    },
    resetRuntime(watch = {}) {
      runtimeProblems.length = 0;
      runtimeWatch = {
        origin: watch.origin || '',
        allowedDocPath: watch.allowedDocPath || '',
        allowedStatuses: watch.allowedStatuses || [200],
      };
    },
    getRuntimeProblems() {
      return [...runtimeProblems];
    },
    async setViewport({ width, height }) {
      currentViewport = { width, height };
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
    },
    async goto(url) {
      lastDocStatus = 200;
      const loaded = waitEvent('Page.loadEventFired', 30000);
      await send('Page.navigate', { url });
      await loaded;
      return { status: () => lastDocStatus };
    },
    async evaluate(fn, arg) {
      const expr = `(${fn.toString()})(${arg === undefined ? '' : JSON.stringify(arg)})`;
      const res = await send('Runtime.evaluate', {
        expression: expr,
        awaitPromise: true,
        returnByValue: true,
      });
      if (res.exceptionDetails) {
        throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
      }
      return res.result?.value;
    },
    async hoverSelector(selector) {
      const box = await this.evaluate(sel => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return null;
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }, selector);
      if (!box) return false;
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x, y: box.y });
      return true;
    },
    async resetMouse() {
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 }).catch(() => {});
    },
    async clickSelector(selector) {
      return Boolean(await this.evaluate(sel => {
        const el = document.querySelector(sel);
        if (!el) return false;
        el.click();
        return true;
      }, selector));
    },
    async clickAllSelectors(selector) {
      return Number(await this.evaluate(sel => {
        const els = [...document.querySelectorAll(sel)];
        for (const el of els) el.click();
        return els.length;
      }, selector));
    },
    async screenshot(outFilePath) {
      const { writeFileSync } = await import('node:fs');
      const res = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      if (res?.data) writeFileSync(outFilePath, Buffer.from(res.data, 'base64'));
    },
    async close() {
      try { ws.close(); } catch {}
      try { proc.stderr?.destroy(); } catch {}
      if (proc.exitCode === null) {
        try { proc.kill('SIGKILL'); } catch {}
        await Promise.race([
          new Promise(resolve => proc.once('exit', resolve)),
          new Promise(resolve => setTimeout(resolve, 1500)),
        ]);
      }
      try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
    },
  };
}
