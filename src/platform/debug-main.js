import { createCanvasScaler, createFixedTimestepLoop } from '../../engine/loop.js';
import { createInputManager } from '../../engine/input.js';
import { createAudioEngine as createKitAudioEngine } from '../../engine/audio.js';
import { CFG } from '../config.js';
import { createGame } from '../sim/game.js';
import { createButtonLatch } from '../sim/button.js';
import { createRenderer } from '../render/renderer.js';
import { createSynth } from '../audio/synth.js';
import { createAudioRouter } from '../audio/router.js';
import { readBest, writeBest } from './storage.js';
import { installVisibilityPause } from './visibility.js';
import { actionForPointer, discardStalePauseUps, drainInputEdges, mapClientPointToLogical, resetInputForPause } from './controls.js';
import {
  createBotEdgeProvider,
  createDebugController,
  installHarnessStatus,
  installDebugHooks,
} from './debug.js';

const params = new URLSearchParams(window.location.search);
const botControl = createBotEdgeProvider();

async function bootDebugHarness() {
  const seed = Number.parseInt(params.get('seed') ?? '', 10) || 20261128;
  const reducedMotion = params.get('reduced') === '1' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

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

  installVisibilityPause({ onHide: pauseGame });

  function resumeGame() {
    if (!paused) return;
    paused = false;
    pauseReason = null;
    const ctx = audio.getContext();
    if (ctx && typeof ctx.resume === 'function') {
      ctx.resume().catch(() => {});
    }
  }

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
    const botEdge = botControl.edge(game);
    if (botEdge === undefined) {
      if (game.state.hitstop === 0) edge = latch.consume();
    } else if (game.state.hitstop === 0) {
      edge = botEdge;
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
  loop.start();

  return {
    game,
    audio,
    pauseGame,
    frames: () => renderFrames,
    pauseState: () => ({ paused, pauseReason, queueLength: latch.length }),
  };
}

const runtime = await bootDebugHarness();
const controller = createDebugController(runtime, botControl);

if (params.get('zone')) {
  const zone = Math.max(1, Math.min(5, Number.parseInt(params.get('zone'), 10) || 1));
  controller.startAt(zone);
}
if (params.get('bot')) {
  controller.bot(params.get('bot'));
}

installHarnessStatus(() => ({
  ready: controller.ready(),
  frames: controller.frames(),
  state: controller.state().mode,
  zone: controller.state().zone,
  heightM: controller.state().heightM,
}));

installDebugHooks(params.get('debug') === '1', {
  seed: controller.seed,
  state: controller.state,
  events: controller.events,
  startAt: controller.startAt,
  bot: controller.bot,
  pauseInfo: controller.pauseInfo,
  forceHide: controller.forceHide,
  audioState: controller.audioState,
  forceGameOver: controller.forceGameOver,
});
