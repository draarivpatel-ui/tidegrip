import { createCanvasScaler, createFixedTimestepLoop } from '../engine/loop.js';
import { createInputManager } from '../engine/input.js';
import { CFG } from './config.js';
import { createGame } from './sim/game.js';
import { createButtonLatch } from './sim/button.js';
import { createRenderer } from './render/renderer.js';
import { createAudioEngine as createKitAudioEngine } from '../engine/audio.js';
import { createSynth } from './audio/synth.js';
import { createAudioRouter } from './audio/router.js';
import { readBest, writeBest } from './platform/storage.js';
import { installVisibilityPause } from './platform/visibility.js';
import { actionForPointer, discardStalePauseUps, drainInputEdges, mapClientPointToLogical, resetInputForPause } from './platform/controls.js';

export async function bootGame(options = {}) {
  const seed = Number.isFinite(options.seed) ? Math.trunc(options.seed) : 20261128;
  const reducedMotion = options.reducedMotion === true || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

  const stage = document.getElementById('stage');
  const canvas = document.getElementById('game');
  const scaler = createCanvasScaler(canvas, {
    width: CFG.W,
    height: CFG.H,
    maxDevicePixelRatio: 2,
  });

  let fontReady = false;
  try {
    const face = new FontFace('TidegripDisplay', 'url(assets/fonts/Tidegrip-Display.woff2)');
    await Promise.race([
      face.load().then((loaded) => {
        document.fonts.add(loaded);
        fontReady = true;
      }),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
    if (document.fonts.check('16px TidegripDisplay')) fontReady = true;
  } catch (_) {
    fontReady = false;
  }

  const game = createGame({ seed, bestHeightM: readBest() });
  const latch = createButtonLatch();
  const audio = createKitAudioEngine();
  try {
    if ('audioSession' in navigator) navigator.audioSession.type = 'playback';
  } catch (_) {
  }
  audio.armUnlock(window);
  const synth = createSynth(audio);
  const router = createAudioRouter(synth);
  const renderer = createRenderer({
    canvas,
    scaler,
    reduced: reducedMotion,
    fontReady: () => fontReady,
  });

  let renderFrames = 0;
  let paused = false;
  let pauseReason = null;
  let lastBodyPaletteKey = '';

  function mapPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const viewport = scaler.getViewport();
    return mapClientPointToLogical(clientX, clientY, rect, viewport.scale);
  }

  const input = createInputManager({
    keyboardTarget: window,
    pointerTarget: stage,
    bindings: { Space: 'primary', Enter: 'primary', ArrowUp: 'primary', KeyM: 'mute' },
    mapPoint,
    pointerAction: actionForPointer,
  });

  function toggleMute() {
    audio.toggleMute();
  }

  function latchInput() {
    drainInputEdges(input, latch, toggleMute);
  }

  function pauseGame(reason) {
    if (!paused) {
      paused = true;
      pauseReason = reason;
    }
    resetInputForPause(input, latch);
    router.stopSustained();
    const ctx = audio.getContext();
    if (ctx && typeof ctx.suspend === 'function') {
      ctx.suspend().catch(() => {});
    }
  }

  const visibility = installVisibilityPause({ onHide: pauseGame });

  function resumeGame() {
    if (!paused) return;
    paused = false;
    pauseReason = null;
    const ctx = audio.getContext();
    if (ctx && typeof ctx.resume === 'function') {
      ctx.resume().catch(() => {});
    }
  }

  const edgeProvider = typeof options.edgeProvider === 'function' ? options.edgeProvider : null;

  function persistBest(events) {
    for (const event of events) {
      if (event.type === 'best') writeBest(event.heightM);
    }
  }

  function update() {
    if (paused) {
      discardStalePauseUps(latch);
      if (latch.peek() !== 'DOWN') return;
      resumeGame();
    }

    let edge = null;
    const providedEdge = edgeProvider ? edgeProvider(game) : undefined;
    if (providedEdge === undefined) {
      if (game.state.hitstop === 0) edge = latch.consume();
    } else if (game.state.hitstop === 0) {
      edge = providedEdge;
    }

    const events = game.step(edge);
    renderer.handleEvents(events, game.state);
    router.handleEvents(events, game.state);
    persistBest(events);
  }

  function updateBodyBackground(palette) {
    const key = `${palette.skyTop}|${palette.sea}`;
    if (key === lastBodyPaletteKey) return;
    lastBodyPaletteKey = key;
    document.body.style.background = `linear-gradient(${palette.skyTop}, ${palette.sea})`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette.sea);
  }

  function render(alpha, frameTime) {
    renderFrames += 1;
    const result = renderer.render(game.state, alpha, frameTime, {
      paused,
      muted: audio.isMuted(),
    });
    updateBodyBackground(result.palette);
    router.update(game.state, paused);
    latchInput();
  }

  const loop = createFixedTimestepLoop({
    update,
    render,
    step: CFG.STEP,
    maxFrameTime: 0.25,
  });
  if (typeof options.onRuntime === 'function') {
    options.onRuntime({
      game,
      audio,
      visibility,
      frames: () => renderFrames,
      pauseState: () => ({ paused, pauseReason, queueLength: latch.length }),
    });
  }
  loop.start();
}
