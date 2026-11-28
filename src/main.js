import { createCanvasScaler, createFixedTimestepLoop } from '../engine/loop.js';
import { createInputManager } from '../engine/input.js';
import { CFG } from './config.js';
import { createGame } from './sim/game.js';
import { createButtonLatch } from './sim/button.js';
import { createExpertBot, createMediocreBot } from './sim/bots.js';
import { createRenderer } from './render/renderer.js';
import { createAudioEngine as createKitAudioEngine } from '../engine/audio.js';
import { createSynth } from './audio/synth.js';
import { createAudioRouter } from './audio/router.js';
import { readBest, writeBest } from './platform/storage.js';
import { installVisibilityPause } from './platform/visibility.js';
import { installHarnessStatus, installDebugHooks } from './platform/debug.js';
import { mixColor } from './render/palette.js';

const params = new URLSearchParams(window.location.search);
const debug = params.get('debug') === '1';
const seed = Number.parseInt(params.get('seed') ?? '20261128', 10) || 20261128;
const reducedQuery = params.get('reduced') === '1';
const reducedMotion = reducedQuery || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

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
let mutePointerActive = false;
let bot = null;
let botLevel = false;
let lastBodyPaletteKey = '';

function mapPoint(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const viewport = scaler.getViewport();
  return {
    x: (clientX - rect.left) / viewport.scale,
    y: (clientY - rect.top) / viewport.scale,
  };
}

const input = createInputManager({
  keyboardTarget: window,
  pointerTarget: stage,
  bindings: { Space: 'primary', Enter: 'primary', KeyM: 'mute' },
  mapPoint,
});

function inMuteHitBox(point) {
  return point.x >= CFG.W - 112 && point.y <= 112;
}

function toggleMute() {
  audio.toggleMute();
}

function latchInput() {
  let pointerDown = input.pointer.down;
  let pointerPressed = input.pointer.pressed;
  let pointerReleased = input.pointer.released;
  const muteScreen = game.state.mode === 'TITLE' || game.state.mode === 'RESULTS';
  if (pointerPressed && muteScreen && inMuteHitBox(input.pointer)) {
    mutePointerActive = true;
    toggleMute();
  }
  if (mutePointerActive) {
    pointerDown = false;
    pointerPressed = false;
    if (pointerReleased) mutePointerActive = false;
    pointerReleased = false;
  }
  if (input.wasPressed('mute')) toggleMute();
  latch.latch({
    level: pointerDown || input.isDown('primary'),
    anyPressed: pointerPressed || input.wasPressed('primary'),
    anyReleased: pointerReleased || input.wasReleased('primary'),
  });
  input.endFrame();
}

function pauseGame(reason) {
  if (paused) return;
  paused = true;
  pauseReason = reason;
  latch.swallowNextUp();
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

function selectBot(mode) {
  if (mode === 'expert') bot = createExpertBot();
  else if (mode === 'mediocre') bot = createMediocreBot(seed);
  else bot = null;
  botLevel = false;
  return bot ? mode : 'off';
}

if (params.get('bot') && debug) selectBot(params.get('bot'));
if (params.get('zone') && debug) {
  const zone = Math.max(1, Math.min(5, Number.parseInt(params.get('zone'), 10) || 1));
  game.startAtZone(zone);
}

function persistBest(events) {
  for (const event of events) {
    if (event.type === 'best') writeBest(event.heightM);
  }
}

function update() {
  if (paused) {
    if (latch.peek() !== 'DOWN') return;
    resumeGame();
  }

  let edge = null;
  if (bot) {
    const desired = Boolean(bot.decide(game));
    if (game.state.hitstop === 0 && desired !== botLevel) {
      edge = desired ? 'DOWN' : 'UP';
      botLevel = desired;
    }
  } else if (game.state.hitstop === 0) {
    edge = latch.consume();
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

installHarnessStatus(() => ({
  ready: renderFrames >= 2,
  frames: renderFrames,
  state: game.state.mode,
  zone: game.state.zone,
  heightM: game.state.heightM,
}));

installDebugHooks(debug, {
  seed,
  state: () => ({
    mode: game.state.mode,
    step: game.state.step,
    zone: game.state.zone,
    heightM: game.state.heightM,
    score: game.state.score,
    chain: game.state.chain,
    lanterns: game.state.lanterns,
    hitstop: game.state.hitstop,
    hero: {
      mode: game.state.hero.mode,
      x: game.state.hero.x,
      y: game.state.hero.y,
      vx: game.state.hero.vx,
      vy: game.state.hero.vy,
      holdId: game.state.hero.holdId,
      theta: game.state.hero.theta,
      omega: game.state.hero.omega,
    },
    tide: { ...game.state.tide },
    bestHeightM: game.state.bestHeightM,
  }),
  events: () => game.state.eventLog.slice(-260),
  startAt: (zone) => game.startAtZone(zone),
  bot: selectBot,
  pauseInfo: () => ({ paused, pauseReason, queueLength: latch.length }),
  forceHide: () => visibility.triggerHide(),
  audioState: () => audio.getState(),
  forceGameOver: () => {
    game.state.mode = 'RESULTS';
    game.state.resultsLock = 0;
    game.state.lanterns = 0;
  },
});

loop.start();
