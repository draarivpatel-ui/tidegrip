import { CFG } from '../config.js';
import { createExpertBot, createMediocreBot } from '../sim/bots.js';
import { placeHeroStanding } from '../sim/hero.js';
import { ensureWorld, cairnForZone, heightForY } from '../sim/world.js';

export function createBotEdgeProvider() {
  let bot = null;
  let botLevel = false;

  return {
    select(mode, seed = 1) {
      if (mode === 'expert') bot = createExpertBot();
      else if (mode === 'mediocre') bot = createMediocreBot(seed);
      else bot = null;
      botLevel = false;
      return bot ? mode : 'off';
    },
    edge(game) {
      if (!bot) return undefined;
      const desired = Boolean(bot.decide(game));
      if (game.state.hitstop === 0 && desired !== botLevel) {
        botLevel = desired;
        return desired ? 'DOWN' : 'UP';
      }
      return null;
    },
  };
}

export function jumpGameToZone(game, zone) {
  const state = game.state;
  const targetBoundaryM = zone <= 1 ? 0 : [0, 40, 100, 170, 260][zone - 1];
  const targetY = CFG.START_Y - targetBoundaryM * CFG.PX_PER_M - 500;
  ensureWorld(state.world, targetY);
  const cairn = cairnForZone(state.world, zone);
  placeHeroStanding(state.hero, state.world, cairn);
  state.mode = 'TITLE';
  state.zone = zone;
  state.highestZone = zone;
  state.lastCairnId = cairn.id;
  state.heightM = Math.max(0, heightForY(state.hero.y));
  state.tide.y = cairn.surfaceY + 700;
}

function snapshotState(state) {
  return {
    mode: state.mode,
    step: state.step,
    zone: state.zone,
    heightM: state.heightM,
    score: state.score,
    chain: state.chain,
    lanterns: state.lanterns,
    hitstop: state.hitstop,
    hero: {
      mode: state.hero.mode,
      x: state.hero.x,
      y: state.hero.y,
      vx: state.hero.vx,
      vy: state.hero.vy,
      holdId: state.hero.holdId,
      theta: state.hero.theta,
      omega: state.hero.omega,
    },
    tide: { ...state.tide },
    bestHeightM: state.bestHeightM,
  };
}

export function createDebugController(runtime, botControl) {
  const { game, audio, pauseGame } = runtime;
  return {
    seed: game.state.seed,
    ready: () => runtime.frames() >= 2,
    frames: () => runtime.frames(),
    state: () => snapshotState(game.state),
    events: () => game.state.eventLog.slice(-260),
    startAt: (zone) => jumpGameToZone(game, zone),
    bot: (mode) => botControl.select(mode, game.state.seed),
    pauseInfo: () => runtime.pauseState(),
    forceHide: () => pauseGame('manual'),
    audioState: () => audio.getState(),
    forceGameOver: () => {
      game.state.mode = 'RESULTS';
      game.state.resultsLock = 0;
      game.state.lanterns = 0;
    },
  };
}

export function installHarnessStatus(getStatus) {
  window.__jamHarnessStatus = () => getStatus();
}

export function installDebugHooks(enabled, hooks) {
  if (!enabled) return;
  window.__TG__ = {
    state: hooks.state,
    events: hooks.events,
    seed: hooks.seed,
    startAt: hooks.startAt,
    bot: hooks.bot,
    pauseInfo: hooks.pauseInfo,
    forceHide: hooks.forceHide,
    audioState: hooks.audioState,
    forceGameOver: hooks.forceGameOver,
  };
}
