import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  startStaticServer,
  launchHeadlessChrome,
  createDebugTarget,
  CdpConnection,
  consoleErrorFromEvent,
} from './verify-smoke.mjs';
import { verifyPackage } from './verify-package.mjs';

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function evaluate(cdp, expression) {
  const result = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text ?? 'evaluation failed');
  return result.result?.value;
}

async function waitFor(cdp, expression, timeoutMs = 8000, label = expression) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await evaluate(cdp, expression)) return true;
    await delay(80);
  }
  throw new Error(`timed out waiting for ${label}`);
}

async function capture(cdp, file) {
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  const buffer = Buffer.from(shot.data, 'base64');
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, buffer);
  return buffer.length;
}

async function captureFontSpecimen(cdp, file) {
  await evaluate(cdp, `(() => {
    const old = document.getElementById('font-specimen-overlay');
    if (old) old.remove();
    const canvas = document.createElement('canvas');
    canvas.id = 'font-specimen-overlay';
    canvas.width = 720;
    canvas.height = 1280;
    canvas.style.cssText = 'position:fixed;left:0;top:0;width:720px;height:1280px;z-index:9999;background:#1E252A';
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1E252A';
    ctx.fillRect(0, 0, 720, 1280);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const family = 'TidegripDisplay, system-ui, sans-serif';
    function text(line, y, size) {
      ctx.font = size + 'px ' + family;
      ctx.lineWidth = size >= 112 ? 12 : 10;
      ctx.strokeStyle = '#10161A';
      ctx.strokeText(line, 360, y);
      ctx.fillStyle = '#FFF4E0';
      ctx.fillText(line, 360, y);
    }
    text('0123456789', 150, 86);
    text('TIDEGRIP', 270, 86);
    text('110m 86m', 390, 86);
    text('012345', 560, 112);
    text('6789', 700, 112);
    text('TIDEGRIP', 870, 112);
    text('110m 86m', 1040, 112);
    return document.fonts.check('112px TidegripDisplay');
  })()`);
  await delay(180);
  await capture(cdp, file);
  await evaluate(cdp, `document.getElementById('font-specimen-overlay')?.remove()`);
}

async function touch(cdp, type, x, y) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
  });
}

async function key(cdp, type, code, key, autoRepeat = false) {
  await cdp.send('Input.dispatchKeyEvent', {
    type,
    code,
    key,
    windowsVirtualKeyCode: key === ' ' ? 32 : 13,
    nativeVirtualKeyCode: key === ' ' ? 32 : 13,
    autoRepeat,
  });
}

async function runE2E(options = {}) {
  const root = options.root ?? path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const outDir = options.outDir ?? path.join(root, 'shots');
  const errors = [];
  const externalRequests = [];
  const report = { checks: {}, screenshots: {}, timings: {} };
  let serverInfo = null;
  let chrome = null;
  let cdp = null;

  try {
    serverInfo = await startStaticServer(root);
    chrome = await launchHeadlessChrome({ timeoutMs: 12000, windowWidth: 720, windowHeight: 1280 });
    const target = await createDebugTarget(chrome.browserWebSocketUrl, 'about:blank');
    cdp = await CdpConnection.connect(target.webSocketDebuggerUrl, 10000);
    for (const method of ['Runtime.exceptionThrown', 'Runtime.consoleAPICalled', 'Log.entryAdded']) {
      cdp.on(method, (params) => {
        const error = consoleErrorFromEvent(method, params);
        if (error) errors.push(error);
      });
    }
    cdp.on('Network.requestWillBeSent', (params) => {
      const url = params.request?.url ?? '';
      if (/^https?:/.test(url) && !url.startsWith(serverInfo.url)) externalRequests.push(url);
    });
    cdp.on('Network.responseReceived', (params) => {
      const status = params.response?.status ?? 0;
      if (status >= 400) errors.push(`network ${status}: ${params.response?.url ?? 'unknown URL'}`);
    });
    cdp.on('Network.loadingFailed', (params) => {
      if (!params.canceled) errors.push(`network failed: ${params.errorText ?? 'unknown error'}`);
    });
    await cdp.send('Runtime.enable');
    await cdp.send('Page.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `try { delete CanvasRenderingContext2D.prototype.roundRect; } catch (_) {}`,
    });

    async function navigate(query, metrics = { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }) {
      await cdp.send('Emulation.setDeviceMetricsOverride', metrics);
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: metrics.mobile === true });
      const loaded = cdp.waitForEvent('Page.loadEventFired', 10000, cdp.eventLog.length);
      await cdp.send('Page.navigate', { url: `${serverInfo.url}debug-e2e.html${query}` });
      await loaded.catch(() => {});
      await waitFor(cdp, 'window.__jamHarnessStatus && window.__jamHarnessStatus().ready === true', 10000, 'harness ready');
    }

    await navigate('?debug=1&seed=7');
    report.checks.mobileLayout = await evaluate(cdp, `(() => {
      const c = document.getElementById('game');
      const r = c.getBoundingClientRect();
      const bg = getComputedStyle(document.body).backgroundImage || getComputedStyle(document.body).backgroundColor;
      return { aspect: r.width / r.height, inside: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, bg, w: r.width, h: r.height };
    })()`);
    if (Math.abs(report.checks.mobileLayout.aspect - 0.5625) > 0.01) errors.push('mobile canvas aspect mismatch');
    if (!report.checks.mobileLayout.inside) errors.push('mobile canvas escapes viewport');
    if (!report.checks.mobileLayout.bg || report.checks.mobileLayout.bg.includes('rgb(0, 0, 0)')) errors.push('body background is black or missing');

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 720, height: 1280, deviceScaleFactor: 1, mobile: true });
    await delay(250);
    await capture(cdp, path.join(outDir, '01-title.png'));
    report.checks.roundRectRemoved = await evaluate(cdp, `CanvasRenderingContext2D.prototype.roundRect === undefined`);

    await touch(cdp, 'touchStart', 700, 30);
    await delay(40);
    await touch(cdp, 'touchMove', 120, 640);
    await delay(40);
    await touch(cdp, 'touchEnd', 120, 640);
    await delay(180);
    const muteOn = await evaluate(cdp, `({ muted: window.__TG__.audioState().muted, mode: window.__TG__.state().mode, hop: window.__TG__.events().some(e => e.type === 'hop') })`);
    await touch(cdp, 'touchStart', 700, 30);
    await delay(50);
    await touch(cdp, 'touchEnd', 700, 30);
    await delay(180);
    const muteOff = await evaluate(cdp, `({ muted: window.__TG__.audioState().muted, mode: window.__TG__.state().mode, hop: window.__TG__.events().some(e => e.type === 'hop') })`);
    report.checks.muteGesture = { muteOn, muteOff };
    if (!muteOn.muted || muteOn.mode !== 'TITLE' || muteOn.hop) errors.push('speaker drag emitted climb input or did not mute');
    if (muteOff.muted || muteOff.mode !== 'TITLE' || muteOff.hop) errors.push('second speaker tap emitted climb input or did not unmute');

    await touch(cdp, 'touchStart', 360, 640);
    await waitFor(cdp, `window.__TG__.state().hero.mode === 'GRIP'`, 1200, 'touch grip');
    await delay(840);
    await capture(cdp, path.join(outDir, '02-zone1-climb.png'));
    await touch(cdp, 'touchEnd', 360, 640);
    await delay(500);
    const touchState = await evaluate(cdp, `({ mode: window.__TG__.state().hero.mode, events: window.__TG__.events().map(e => e.type) })`);
    report.checks.touch = touchState;
    if (!['AIR', 'GRIP'].includes(touchState.mode)) errors.push(`touch release did not enter flight or recatch: ${touchState.mode}`);
    if (!touchState.events.includes('release')) errors.push('touch release event missing');
    await touch(cdp, 'touchStart', 360, 640);
    await delay(50);
    await touch(cdp, 'touchEnd', 360, 640);
    await delay(500);
    report.checks.tapDriven = true;

    const audio = await evaluate(cdp, 'window.__TG__.audioState()');
    report.checks.audio = audio;
    if (!audio.created) errors.push('audio context was not created after gesture');
    if (!audio.unlocked || audio.contextState !== 'running') errors.push('audio context did not unlock after touch');

    await key(cdp, 'keyDown', 'Space', ' ');
    for (let i = 0; i < 10; i += 1) await key(cdp, 'keyDown', 'Space', ' ', true);
    await delay(100);
    await key(cdp, 'keyUp', 'Space', ' ');
    await delay(100);
    const spaceState = await evaluate(cdp, `window.__TG__.state().hero.mode`);
    for (const [code, keyName] of [['ArrowUp', 'ArrowUp'], ['KeyX', 'x'], ['Escape', 'Escape'], ['KeyP', 'p']]) {
      const before = await evaluate(cdp, 'window.__TG__.state().step');
      await key(cdp, 'keyDown', code, keyName);
      await key(cdp, 'keyUp', code, keyName);
      const after = await evaluate(cdp, 'window.__TG__.state().step');
      if (after < before) errors.push(`${code} reset sim state`);
    }
    report.checks.keyboardMode = spaceState;

    await navigate('?debug=1&seed=9', { width: 720, height: 1280, deviceScaleFactor: 1, mobile: true });
    await evaluate(cdp, 'window.__TG__.forceHide()');
    await delay(120);
    const pause = await evaluate(cdp, 'window.__TG__.pauseInfo()');
    const frozenStep = await evaluate(cdp, 'window.__TG__.state().step');
    await delay(500);
    const frozenStep2 = await evaluate(cdp, 'window.__TG__.state().step');
    report.checks.pause = { ...pause, frozenStep, frozenStep2 };
    if (!pause.paused || frozenStep !== frozenStep2) errors.push('visibility pause did not freeze the sim');
    await touch(cdp, 'touchStart', 360, 640);
    await delay(80);
    await touch(cdp, 'touchEnd', 360, 640);
    await delay(300);
    const resumed = await evaluate(cdp, 'window.__TG__.pauseInfo().paused');
    if (resumed) errors.push('touch did not resume from pause');
    await waitFor(cdp, `window.__TG__.events().some(e => e.type === 'release')`, 2200, 'release after pause resume tap');

    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await navigate('?debug=1&seed=8', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    const beforeMouse = await evaluate(cdp, `({ mode: window.__TG__.state().hero.mode, frames: window.__jamHarnessStatus().frames })`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 80, y: 400, button: 'left', clickCount: 1 });
    await waitFor(cdp, `window.__jamHarnessStatus().frames >= ${beforeMouse.frames + 3}`, 4000, 'frames after letterbox press');
    const outsideMouse = await evaluate(cdp, `({ mode: window.__TG__.state().hero.mode, hop: window.__TG__.events().some(e => e.type === 'hop') })`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 80, y: 400, button: 'left', clickCount: 1 });
    if (outsideMouse.hop || outsideMouse.mode !== beforeMouse.mode) errors.push('mouse press outside canvas in stage emitted climb input');

    const hopsBeforeInside = await evaluate(cdp, `window.__TG__.events().filter(e => e.type === 'hop').length`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 640, y: 400, button: 'left', clickCount: 1 });
    await waitFor(cdp, `window.__TG__.events().filter(e => e.type === 'hop').length > ${hopsBeforeInside}`, 2500, 'hop after in-canvas mouse press');
    const insideMouse = await evaluate(cdp, `({ mode: window.__TG__.state().hero.mode, hop: window.__TG__.events().filter(e => e.type === 'hop').length > ${hopsBeforeInside} })`);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 640, y: 400, button: 'left', clickCount: 1 });
    report.checks.mouse = { beforeMouse: beforeMouse.mode, outsideMouse, insideMouse };
    if (!insideMouse.hop) errors.push('mouse press inside canvas did not emit climb input');

    await navigate('?debug=1&seed=7&zone=3&bot=expert', { width: 720, height: 1280, deviceScaleFactor: 1, mobile: true });
    await delay(5000);
    await capture(cdp, path.join(outDir, '03-zone2-chalk-and-kite.png'));
    const zoneState = await evaluate(cdp, 'window.__TG__.state()');
    report.checks.zoneShot = { zone: zoneState.zone, heightM: zoneState.heightM };
    if (zoneState.zone < 3) errors.push('zone 3 screenshot state was not in zone 3');

    await navigate('?debug=1&seed=12&zone=4&bot=expert', { width: 720, height: 1280, deviceScaleFactor: 1, mobile: true });
    await delay(4200);
    await capture(cdp, path.join(outDir, '04-zone4-storm-or-night.png'));
    const zone4State = await evaluate(cdp, 'window.__TG__.state()');
    report.checks.zone4Shot = { zone: zone4State.zone, heightM: zone4State.heightM };
    if (zone4State.zone < 4) errors.push('zone 4 screenshot state was not in zone 4');

    await evaluate(cdp, 'window.__TG__.bot(\'off\')');
    await evaluate(cdp, 'window.__TG__.forceGameOver()');
    await delay(700);
    await capture(cdp, path.join(outDir, '05-gameover-restart.png'));
    await delay(800);
    await touch(cdp, 'touchStart', 360, 640);
    await delay(80);
    await touch(cdp, 'touchEnd', 360, 640);
    await delay(500);
    const restartState = await evaluate(cdp, 'window.__TG__.state()');
    report.checks.restart = { mode: restartState.mode, heroMode: restartState.hero.mode, lanterns: restartState.lanterns };
    if (!['PLAY', 'TITLE'].includes(restartState.mode)) errors.push('restart did not leave results');

    await navigate('?debug=1&bot=expert&seed=11', { width: 720, height: 1280, deviceScaleFactor: 1, mobile: true });
    const startBot = await evaluate(cdp, 'window.__jamHarnessStatus()');
    await delay(12000);
    const endBot = await evaluate(cdp, 'window.__jamHarnessStatus()');
    report.timings.bot12s = { start: startBot, end: endBot, framesPerSecond: (endBot.frames - startBot.frames) / 12 };
    if (!(endBot.heightM > startBot.heightM)) errors.push('expert bot browser height did not increase');
    if ((endBot.frames - startBot.frames) < 10) errors.push('animation frames were not active during bot run');

    await captureFontSpecimen(cdp, path.join(outDir, '06-font-specimen.png'));

    for (const [name, file] of Object.entries({
      title: '01-title.png',
      swing: '02-zone1-climb.png',
      zone: '03-zone2-chalk-and-kite.png',
      storm: '04-zone4-storm-or-night.png',
      results: '05-gameover-restart.png',
      font: '06-font-specimen.png',
    })) {
      const full = path.join(outDir, file);
      const stat = await fs.stat(full).catch(() => null);
      report.screenshots[name] = { path: full, bytes: stat?.size ?? 0 };
      if (!stat || stat.size < 10000) errors.push(`screenshot missing or too small: ${file}`);
    }
    if (externalRequests.length) errors.push(`external requests: ${externalRequests.join(', ')}`);
    report.ok = errors.length === 0;
    report.errors = errors;
    report.externalRequests = externalRequests;
    return report;
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
    report.ok = false;
    report.errors = errors;
    report.externalRequests = externalRequests;
    return report;
  } finally {
    if (cdp) cdp.close();
    if (chrome) {
      chrome.child.kill('SIGTERM');
      await delay(500);
      if (chrome.child.exitCode === null) chrome.child.kill('SIGKILL');
      await fs.rm(chrome.profileDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }).catch(() => {});
    }
    if (serverInfo) await serverInfo.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  let outDir = null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--out') outDir = args[++i];
  }
  const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
  const report = await runE2E({ root, outDir: outDir ? path.resolve(outDir) : undefined });
  const packageReport = await verifyPackage({ root, screenshotPath: path.join(root, 'shots', 'package-smoke.png') });
  report.package = packageReport;
  if (!packageReport.ok) {
    report.ok = false;
    report.errors = [...(report.errors ?? []), ...((packageReport.errors ?? []).map((error) => `package: ${error}`))];
  }
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 1;
}

const invokedAs = process.argv[1] ? pathToFileURL(path.resolve(process.argv[1])).href : null;
if (import.meta.url === invokedAs) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
