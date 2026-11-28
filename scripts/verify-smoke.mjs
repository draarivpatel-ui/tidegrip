import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.svg', 'image/svg+xml'],
  ['.wasm', 'application/wasm'],
  ['.ico', 'image/x-icon'],
]);

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, timeoutMs, label) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs} ms`)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export function resolveStaticPath(root, requestPath) {
  const rootResolved = path.resolve(root);
  const cleanPath = requestPath === '/' ? '/index.html' : requestPath;
  let decoded;
  try {
    decoded = decodeURIComponent(cleanPath);
  } catch (_) {
    return null;
  }
  const resolved = path.resolve(rootResolved, `.${decoded}`);
  if (resolved !== rootResolved && !resolved.startsWith(`${rootResolved}${path.sep}`)) {
    return null;
  }
  return resolved;
}

export async function startStaticServer(root) {
  const rootResolved = path.resolve(root);
  const server = http.createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://127.0.0.1');
      const filePath = resolveStaticPath(rootResolved, url.pathname);
      if (!filePath) {
        response.writeHead(403).end('forbidden');
        return;
      }
      const stat = await fs.stat(filePath).catch(() => null);
      if (!stat || !stat.isFile()) {
        response.writeHead(404).end('not found');
        return;
      }
      const data = await fs.readFile(filePath);
      response.writeHead(200, {
        'content-type': MIME_TYPES.get(path.extname(filePath).toLowerCase()) ?? 'application/octet-stream',
        'cache-control': 'no-store',
      });
      response.end(data);
    } catch (error) {
      response.writeHead(500).end(String(error));
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  return {
    server,
    port: address.port,
    url: `http://127.0.0.1:${address.port}/`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

export async function findChromeExecutable(candidates = []) {
  const defaults = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  for (const candidate of [...candidates, ...defaults]) {
    if (!candidate) {
      continue;
    }
    try {
      await fs.access(candidate);
      return candidate;
    } catch (_) {
    }
  }
  throw new Error('Chrome or Chromium executable was not found');
}

export async function launchHeadlessChrome(options = {}) {
  const executable = await findChromeExecutable(options.chromePath ? [options.chromePath] : []);
  const profileDir = options.profileDir ?? '/private/tmp/agent-work/tidegrip-r3';
  await fs.rm(profileDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  await fs.mkdir(profileDir, { recursive: true });
  const args = [
    '--headless=new',
    '--mute-audio',
    '--autoplay-policy=no-user-gesture-required',
    '--disable-gpu',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-blink-features=AutomationControlled',
    `--user-data-dir=${profileDir}`,
    '--remote-debugging-port=0',
    `--window-size=${options.windowWidth ?? 1280},${options.windowHeight ?? 800}`,
    'about:blank',
  ];
  const child = spawn(executable, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.resume();

  const endpointPromise = new Promise((resolve, reject) => {
    let stderrText = '';
    const onStderr = (chunk) => {
      stderrText += chunk.toString();
      const match = stderrText.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) {
        resolve(match[1]);
      }
    };
    child.stderr.on('data', onStderr);
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      reject(new Error(`Chrome exited before DevTools was ready, code ${code}, signal ${signal}`));
    });
  });

  try {
    const browserWebSocketUrl = await withTimeout(endpointPromise, options.timeoutMs ?? 10000, 'Chrome DevTools startup');
    return { child, profileDir, browserWebSocketUrl };
  } catch (error) {
    child.kill('SIGKILL');
    await removeChromeProfile(profileDir);
    throw error;
  }
}

export async function createDebugTarget(browserWebSocketUrl, pageUrl) {
  const parsed = new URL(browserWebSocketUrl);
  const endpoint = `http://${parsed.host}/json/new?${encodeURIComponent(pageUrl)}`;
  let response = await fetch(endpoint, { method: 'PUT' });
  if (!response.ok) {
    response = await fetch(endpoint);
  }
  if (!response.ok) {
    throw new Error(`Could not create Chrome target: HTTP ${response.status}`);
  }
  return response.json();
}

export class CdpConnection {
  constructor(webSocket) {
    this.webSocket = webSocket;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.eventLog = [];
    webSocket.addEventListener('message', (event) => this.handleMessage(event));
    webSocket.addEventListener('close', () => {
      for (const pending of this.pending.values()) {
        pending.reject(new Error('CDP websocket closed'));
      }
      this.pending.clear();
    });
  }

  static connect(webSocketUrl, timeoutMs = 10000) {
    const webSocket = new WebSocket(webSocketUrl);
    return withTimeout(new Promise((resolve, reject) => {
      webSocket.addEventListener('open', () => resolve(new CdpConnection(webSocket)), { once: true });
      webSocket.addEventListener('error', () => reject(new Error('CDP websocket connection failed')), { once: true });
    }), timeoutMs, 'CDP websocket connection');
  }

  handleMessage(event) {
    const message = JSON.parse(event.data);
    if (message.id) {
      const pending = this.pending.get(message.id);
      if (!pending) {
        return;
      }
      this.pending.delete(message.id);
      if (message.error) {
        pending.reject(new Error(`${pending.method}: ${message.error.message}`));
      } else {
        pending.resolve(message.result ?? {});
      }
      return;
    }
    if (message.method) {
      this.eventLog.push(message);
      if (this.eventLog.length > 200) {
        this.eventLog.shift();
      }
      const listeners = this.listeners.get(message.method) ?? [];
      for (const listener of listeners) {
        listener(message.params ?? {}, message);
      }
    }
  }

  send(method, params = {}) {
    const id = this.nextId;
    this.nextId += 1;
    const payload = JSON.stringify({ id, method, params });
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject, method });
      this.webSocket.send(payload);
    });
  }

  on(method, listener) {
    if (!this.listeners.has(method)) {
      this.listeners.set(method, []);
    }
    this.listeners.get(method).push(listener);
  }

  waitForEvent(method, timeoutMs = 10000, sinceIndex = null) {
    const startIndex = sinceIndex ?? this.eventLog.length;
    return withTimeout(new Promise((resolve, reject) => {
      const alreadySeen = this.eventLog.slice(startIndex).find((message) => message.method === method);
      if (alreadySeen) {
        resolve(alreadySeen.params ?? {});
        return;
      }
      const listener = (params) => {
        resolve(params);
      };
      this.on(method, listener);
    }), timeoutMs, method);
  }

  close() {
    this.webSocket.close();
  }
}

export function consoleErrorFromEvent(method, params) {
  if (method === 'Runtime.exceptionThrown') {
    const details = params.exceptionDetails ?? {};
    return details.text ?? details.exception?.description ?? 'uncaught exception';
  }
  if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(params.type)) {
    return (params.args ?? []).map((arg) => arg.value ?? arg.description ?? '').join(' ') || `console.${params.type}`;
  }
  if (method === 'Log.entryAdded' && params.entry?.level === 'error') {
    return params.entry.text ?? 'browser log error';
  }
  return null;
}

async function removeChromeProfile(profileDir) {
  try {
    await fs.rm(profileDir, {
      recursive: true,
      force: true,
      maxRetries: 20,
      retryDelay: 100,
    });
  } catch (_) {
  }
}

async function stopChrome(child) {
  if (!child || child.exitCode !== null) {
    return;
  }
  child.kill('SIGTERM');
  const exited = await Promise.race([
    new Promise((resolve) => child.once('exit', () => resolve(true))),
    delay(1500).then(() => false),
  ]);
  if (!exited && child.exitCode === null) {
    child.kill('SIGKILL');
  }
}

export async function runBrowserSmoke(options = {}) {
  const timeoutMs = options.timeoutMs ?? 15000;
  const root = options.root ?? path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  let serverInfo = null;
  let chrome = null;
  let cdp = null;
  const errors = [];

  try {
    let pageUrl = options.url ?? null;
    if (!pageUrl) {
      serverInfo = await startStaticServer(root);
      pageUrl = new URL('index.html', serverInfo.url).toString();
    }
    chrome = await launchHeadlessChrome({ timeoutMs, chromePath: options.chromePath });
    const target = await createDebugTarget(chrome.browserWebSocketUrl, 'about:blank');
    cdp = await CdpConnection.connect(target.webSocketDebuggerUrl, timeoutMs);

    for (const method of ['Runtime.exceptionThrown', 'Runtime.consoleAPICalled', 'Log.entryAdded']) {
      cdp.on(method, (params) => {
        const error = consoleErrorFromEvent(method, params);
        if (error) {
          errors.push(error);
        }
      });
    }

    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Log.enable');
    const loadEvent = cdp.waitForEvent('Page.loadEventFired', timeoutMs);
    await cdp.send('Page.navigate', { url: pageUrl });
    await loadEvent;

    const deadline = Date.now() + timeoutMs;
    let status = null;
    while (Date.now() < deadline) {
      const evaluation = await cdp.send('Runtime.evaluate', {
        expression: 'window.__jamHarnessStatus ? window.__jamHarnessStatus() : null',
        returnByValue: true,
      });
      status = evaluation.result?.value ?? null;
      if (status?.ready === true && status.frames >= 2) {
        break;
      }
      await delay(100);
    }

    if (!status || status.ready !== true || status.frames < 2) {
      errors.push('harness did not report ready after at least two rendered frames');
    }

    let screenshotBytes = 0;
    if (options.screenshotPath) {
      const screenshot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      const buffer = Buffer.from(screenshot.data, 'base64');
      await fs.mkdir(path.dirname(options.screenshotPath), { recursive: true });
      await fs.writeFile(options.screenshotPath, buffer);
      screenshotBytes = buffer.length;
    }

    return {
      ok: errors.length === 0,
      url: pageUrl,
      errors,
      status,
      screenshotPath: options.screenshotPath ?? null,
      screenshotBytes,
    };
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
    return {
      ok: false,
      url: options.url ?? null,
      errors,
      status: null,
      screenshotPath: options.screenshotPath ?? null,
      screenshotBytes: 0,
    };
  } finally {
    if (cdp) {
      cdp.close();
    }
    if (chrome) {
      await stopChrome(chrome.child);
      await removeChromeProfile(chrome.profileDir);
    }
    if (serverInfo) {
      await serverInfo.close();
    }
  }
}

export function parseSmokeArgs(argv) {
  const options = {
    url: null,
    screenshotPath: null,
    timeoutMs: 15000,
    chromePath: null,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else if (arg === '--url') {
      options.url = argv[++i] ?? null;
    } else if (arg === '--screenshot') {
      options.screenshotPath = argv[++i] ?? null;
    } else if (arg === '--timeout-ms') {
      options.timeoutMs = Number.parseInt(argv[++i] ?? '', 10);
    } else if (arg === '--chrome') {
      options.chromePath = argv[++i] ?? null;
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  if (!Number.isInteger(options.timeoutMs) || options.timeoutMs <= 0) {
    throw new Error('--timeout-ms must be a positive integer');
  }
  return options;
}

async function main() {
  const options = parseSmokeArgs(process.argv.slice(2));
  if (options.help) {
    console.log('usage: node scripts/verify-smoke.mjs [--url URL] [--screenshot PATH] [--timeout-ms N] [--chrome PATH]');
    return;
  }
  const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const report = await runBrowserSmoke({ ...options, root });
  console.log(JSON.stringify({
    ok: report.ok,
    url: report.url,
    errors: report.errors,
    ready: report.status?.ready === true,
    frames: report.status?.frames ?? 0,
    screenshotPath: report.screenshotPath,
    screenshotBytes: report.screenshotBytes,
  }, null, 2));
  if (!report.ok) {
    process.exitCode = 1;
  }
}

const invokedAs = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : null;
if (import.meta.url === invokedAs) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
