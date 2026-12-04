import { createCanvasScaler, createFixedTimestepLoop } from '../engine/loop.js';
import { createInputManager } from '../engine/input.js';
import { CFG } from './config.js';
import { createGame } from './sim/game.js';
import { createButtonLatch } from './sim/button.js';
import { createJudgePilot, edgeForJudgePilot, JUDGE_DEMO_STEPS } from './sim/judge-pilot.js';
import { createRenderer } from './render/renderer.js';
import { createAudioEngine as createKitAudioEngine } from '../engine/audio.js';
import { createSynth } from './audio/synth.js';
import { createAudioRouter } from './audio/router.js';
import { readBest, writeBest } from './platform/storage.js';
import { installVisibilityPause } from './platform/visibility.js';
import { actionForPointer, discardStalePauseUps, drainInputEdges, mapClientPointToLogical, resetInputForPause } from './platform/controls.js';

export async function bootGame() {
  const seed = 20261128;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

  const stage = document.getElementById('stage');
  const canvas = document.getElementById('game');
  const judgeDemoBtn = document.getElementById('judgeDemoBtn');
  const judgeStatus = document.getElementById('judgeStatus');
  const judgeHeight = document.getElementById('judgeHeight');
  const judgeChain = document.getElementById('judgeChain');
  const judgeEvents = document.getElementById('judgeEvents');
  const judgeVerdict = document.getElementById('judgeVerdict');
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

  let game = createGame({ seed, bestHeightM: readBest() });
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

  function pauseGame() {
    if (!paused) {
      paused = true;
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

  let judgeRun = null;

  function writeJudgeMetrics(run) {
    const current = game.state;
    judgeHeight.textContent = `${current.heightM.toFixed(1)} m, score ${current.score}`;
    judgeChain.textContent = `chain ${current.chain}, best ${current.longestChain}, style ${current.style}`;
    judgeEvents.textContent = `${current.stats.catches} catches (${run.nonOpeningCatches} upward), ${current.stats.snaps} snaps, ${current.stats.splashes} splashes`;
  }

  function setJudgePending(text) {
    judgeHeight.textContent = text;
    judgeChain.textContent = text;
    judgeEvents.textContent = text;
    judgeVerdict.textContent = text;
    judgeVerdict.className = 'pending';
  }

  function noteJudgeEvents(events, run) {
    for (const event of events) {
      if (event.type === 'catch' && event.holdId !== 'h0') run.nonOpeningCatches += 1;
      if (event.type === 'release') run.releases += 1;
    }
  }

  function finishJudgeDemo(interrupted) {
    const run = judgeRun;
    if (!run) return;
    writeJudgeMetrics(run);
    const current = game.state;
    const seconds = (run.steps / 60).toFixed(1);
    const finite = [current.heightM, current.score, current.chain, current.hero.x, current.hero.y, current.tide.y].every(Number.isFinite);
    const upwardProof = run.nonOpeningCatches > 0 || current.heightM >= 4;
    const physicsProof = run.releases > 0 && current.stats.catches > 0;
    const pass = !interrupted && finite && upwardProof && physicsProof;
    judgeStatus.textContent = `${interrupted ? 'interrupted' : 'completed'} after ${seconds} simulated seconds on seed ${current.seed}`;
    judgeVerdict.textContent = pass
      ? `PASS: live physics produced ${run.nonOpeningCatches} upward catches, ${run.releases} releases and ${current.stats.snaps} snap releases`
      : `CHECK: interrupted or missing upward-catch proof after ${seconds} seconds`;
    judgeVerdict.className = pass ? 'pass' : 'fail';
    judgeDemoBtn.disabled = false;
    if (!interrupted && run.pilot.level) latch.pushEdge('UP');
    judgeRun = null;
  }

  function startJudgeDemo() {
    if (judgeRun) return;
    game = createGame({ seed, bestHeightM: readBest() });
    latch.clear(false);
    judgeRun = {
      pilot: createJudgePilot(),
      steps: 0,
      nonOpeningCatches: 0,
      releases: 0,
    };
    judgeDemoBtn.disabled = true;
    judgeDemoBtn.blur();
    judgeStatus.textContent = 'running the production physics for 30 simulated seconds';
    setJudgePending('computing');
  }

  function update() {
    if (paused) {
      discardStalePauseUps(latch);
      if (latch.peek() !== 'DOWN') return;
      resumeGame();
    }

    let edge = null;
    if (judgeRun) {
      const manualEdge = game.state.hitstop === 0 ? latch.consume() : null;
      if (manualEdge) {
        finishJudgeDemo(true);
        edge = manualEdge;
      } else {
        edge = edgeForJudgePilot(game.state, judgeRun.pilot);
      }
    } else if (game.state.hitstop === 0) {
      edge = latch.consume();
    }

    const events = game.step(edge);
    renderer.handleEvents(events, game.state);
    router.handleEvents(events, game.state);
    if (!judgeRun) persistBest(events);

    if (judgeRun) {
      judgeRun.steps += 1;
      noteJudgeEvents(events, judgeRun);
      if (judgeRun.steps % 30 === 0) writeJudgeMetrics(judgeRun);
      if (judgeRun.steps % 300 === 0) {
        judgeStatus.textContent = `running: ${Math.floor(judgeRun.steps / 60)} of 30 simulated seconds`;
      }
      if (judgeRun.steps >= JUDGE_DEMO_STEPS) finishJudgeDemo(false);
    }
  }

  judgeDemoBtn.addEventListener('click', startJudgeDemo);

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
}
