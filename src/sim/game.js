import { CFG, zoneForHeight } from '../config.js';
import { createWorld, ensureWorld, updateWorldMotion, activeCairnForHeight, cairnForZone, heightForY } from './world.js';
import { createHero, stepHero, placeHeroStanding } from './hero.js';
import { createTide, stepTide, noteFirstRelease, startTide, resetTideBelow } from './tide.js';
import { clonePlain } from './snapshot.js';

export function heightMForHero(hero) {
  return Math.max(0, (CFG.START_Y - hero.y) / CFG.PX_PER_M);
}

function initialState(seed, bestHeightM = 0) {
  const world = createWorld(seed);
  ensureWorld(world, -4500);
  const hero = createHero();
  placeHeroStanding(hero, world, world.cairns[0]);
  return {
    seed,
    mode: 'TITLE',
    step: 0,
    renderStep: 0,
    simLevel: false,
    world,
    hero,
    tide: createTide(),
    chain: 0,
    longestChain: 0,
    lanterns: 3,
    heightM: 0,
    bestHeightM,
    style: 0,
    score: 0,
    zone: 1,
    highestZone: 1,
    hitstop: 0,
    splashSteps: 0,
    resultsLock: 0,
    lastCaughtY: null,
    lastCaughtHoldId: null,
    lastCairnId: 'beach',
    stats: {
      catches: 0,
      snaps: 0,
      ricochets: 0,
      overcharges: 0,
      splashes: 0,
      releases: 0,
    },
    chainBreakArmed: true,
    eventLog: [],
  };
}

function multiplierFor(chain) {
  return 1 + 0.25 * Math.min(chain, 8);
}

function addStyle(state, base) {
  state.style += Math.round(base * multiplierFor(state.chain));
}

function setHitstop(state, steps) {
  state.hitstop = Math.max(state.hitstop, steps);
}

function logEvents(state, events) {
  if (!events.length) return;
  state.eventLog.push(...events.map((event) => ({ ...event, gameStep: state.step })));
  if (state.eventLog.length > 300) {
    state.eventLog.splice(0, state.eventLog.length - 300);
  }
}

function breakChain(state, events, reason) {
  if (state.chain > 0) {
    events.push({ type: 'chainBreak', reason, chain: state.chain, step: state.step });
  }
  state.chain = 0;
}

function processHeroEvents(state, events) {
  for (const event of events) {
    if (event.type === 'catch') {
      if (state.lastCaughtY !== null) {
        const hold = state.world.holds.find((candidate) => candidate.id === event.holdId);
        if (hold && hold.y - state.lastCaughtY > 64) {
          breakChain(state, events, 'lowerCatch');
        }
      }
      const hold = state.world.holds.find((candidate) => candidate.id === event.holdId);
      if (hold) {
        state.lastCaughtY = hold.y;
        state.lastCaughtHoldId = hold.id;
      }
      state.chain += 1;
      state.longestChain = Math.max(state.longestChain, state.chain);
      state.stats.catches += 1;
      addStyle(state, 10);
      setHitstop(state, 3);
      if (event.holdId !== 'h0') {
        startTide(state.tide);
      }
    } else if (event.type === 'release') {
      state.stats.releases += 1;
      noteFirstRelease(state.tide, state.step);
    } else if (event.type === 'snap') {
      state.chain += 1;
      state.longestChain = Math.max(state.longestChain, state.chain);
      state.stats.snaps += 1;
      addStyle(state, 25);
      setHitstop(state, 4);
    } else if (event.type === 'ricochet') {
      state.chain += 2;
      state.longestChain = Math.max(state.longestChain, state.chain);
      state.stats.ricochets += 1;
      addStyle(state, 20);
      setHitstop(state, 2);
    } else if (event.type === 'overcharge') {
      state.chain += 2;
      state.longestChain = Math.max(state.longestChain, state.chain);
      state.stats.overcharges += 1;
      addStyle(state, 50);
      setHitstop(state, 6);
    } else if (event.type === 'break') {
      breakChain(state, events, 'chalkBreak');
      setHitstop(state, 3);
    } else if (event.type === 'strike') {
      breakChain(state, events, 'strike');
      setHitstop(state, 5);
    }
  }
}

function updateScore(state) {
  state.heightM = Math.max(state.heightM, heightMForHero(state.hero));
  if (state.heightM > state.bestHeightM) {
    state.bestHeightM = state.heightM;
    return [{ type: 'best', heightM: state.heightM, step: state.step }];
  }
  state.score = Math.floor(state.heightM) * 10 + state.style;
  return [];
}

function updateZone(state, events) {
  const zone = zoneForHeight(state.heightM);
  if (zone > state.zone) {
    state.zone = zone;
    state.highestZone = Math.max(state.highestZone, zone);
    addStyle(state, 100);
    events.push({ type: 'zone', zone, step: state.step });
  }
  const cairn = activeCairnForHeight(state.world, state.heightM);
  if (cairn && cairn.id !== state.lastCairnId) {
    state.lastCairnId = cairn.id;
  }
}

function enterSplash(state, events) {
  if (state.mode !== 'PLAY') return;
  state.mode = 'SPLASH';
  state.splashSteps = CFG.SPLASH_STEPS;
  state.lanterns = Math.max(0, state.lanterns - 1);
  state.stats.splashes += 1;
  breakChain(state, events, 'splash');
  events.push({ type: 'splash', lanterns: state.lanterns, step: state.step });
}

function respawnOrResults(state, events) {
  if (state.lanterns > 0) {
    const cairn = state.world.cairns.find((entry) => entry.id === state.lastCairnId) ?? state.world.cairns[0];
    placeHeroStanding(state.hero, state.world, cairn);
    resetTideBelow(state.tide, cairn.surfaceY, 700);
    state.mode = 'PLAY';
    events.push({ type: 'respawn', cairnId: cairn.id, step: state.step });
  } else {
    state.mode = 'RESULTS';
    state.resultsLock = CFG.RESULTS_LOCK_STEPS;
    events.push({ type: 'gameover', step: state.step });
  }
}

function resetRun(state) {
  const best = state.bestHeightM;
  const seed = state.seed;
  const fresh = initialState(seed, best);
  for (const key of Object.keys(state)) delete state[key];
  Object.assign(state, fresh);
}

export function stepGame(state, edge = null) {
  const events = [];
  state.renderStep += 1;

  if (state.hitstop > 0) {
    state.hitstop -= 1;
    return events;
  }

  if (edge === 'DOWN') state.simLevel = true;
  if (edge === 'UP') state.simLevel = false;

  if (state.mode === 'TITLE') {
    state.step += 1;
    updateWorldMotion(state.world, state.step);
    if (edge === 'DOWN') {
      state.mode = 'PLAY';
      const heroEvents = stepHero(state.hero, state.world, edge, state.simLevel, state.step);
      events.push(...heroEvents);
      processHeroEvents(state, events);
    }
    logEvents(state, events);
    return events;
  }

  if (state.mode === 'RESULTS') {
    if (state.resultsLock > 0) {
      state.resultsLock -= 1;
    } else if (edge === 'DOWN') {
      resetRun(state);
      state.mode = 'PLAY';
      state.simLevel = true;
      const heroEvents = stepHero(state.hero, state.world, 'DOWN', true, state.step);
      events.push(...heroEvents, { type: 'restart', step: state.step });
      processHeroEvents(state, events);
    }
    logEvents(state, events);
    return events;
  }

  if (state.mode === 'SPLASH') {
    state.step += 1;
    state.splashSteps -= 1;
    if (state.splashSteps <= 0) {
      respawnOrResults(state, events);
    }
    logEvents(state, events);
    return events;
  }

  state.step += 1;
  const targetY = state.hero.y - 2200;
  ensureWorld(state.world, targetY);
  updateWorldMotion(state.world, state.step);

  const heroEvents = stepHero(state.hero, state.world, edge, state.simLevel, state.step);
  events.push(...heroEvents);
  processHeroEvents(state, events);
  events.push(...updateScore(state));
  updateZone(state, events);
  state.score = Math.floor(state.heightM) * 10 + state.style;

  if (state.hero.mode === 'GRIP' && state.hero.gripSteps > 132 && state.chain > 0) {
    breakChain(state, events, 'longGrip');
  }

  stepTide(state.tide, state);
  if (state.mode === 'PLAY' && state.tide.started && state.hero.y >= state.tide.y - 8) {
    enterSplash(state, events);
  }

  logEvents(state, events);
  return events;
}

export function attachGame(state) {
  return {
    state,
    step(edge = null) {
      return stepGame(state, edge);
    },
    clone() {
      return attachGame(clonePlain(state));
    },
    startAtZone(zone) {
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
    },
  };
}

export function createGame(options = {}) {
  const seed = Number.isFinite(Number(options.seed)) ? Number(options.seed) : 1;
  const bestHeightM = Number.isFinite(Number(options.bestHeightM)) ? Number(options.bestHeightM) : 0;
  return attachGame(initialState(seed, bestHeightM));
}
