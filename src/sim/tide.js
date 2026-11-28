import { CFG } from '../config.js';

export function createTide() {
  return {
    y: CFG.BEACH_TOP + 520,
    started: false,
    startTimerSteps: 0,
    firstReleaseStep: -1,
  };
}

export function tideSpeed(heightM, chain) {
  const chainSlow = Math.min(0.32, Math.max(0, chain) * 0.04);
  return Math.min(160, (30 + 0.35 * Math.max(0, heightM)) * (1 - chainSlow));
}

export function noteFirstRelease(tide, step) {
  if (tide.firstReleaseStep < 0) {
    tide.firstReleaseStep = step;
  }
}

export function startTide(tide) {
  tide.started = true;
}

export function resetTideBelow(tide, surfaceY, distance = 700) {
  tide.y = surfaceY + distance;
  tide.started = true;
  tide.startTimerSteps = 0;
  tide.firstReleaseStep = -1;
}

export function stepTide(tide, state) {
  if (!tide.started) {
    if (tide.firstReleaseStep >= 0 && state.step - tide.firstReleaseStep >= 240) {
      tide.started = true;
    } else {
      return 0;
    }
  }
  const heightM = Math.max(0, (CFG.START_Y - state.hero.y) / CFG.PX_PER_M);
  let speed = tideSpeed(heightM, state.chain);
  const gap = tide.y - state.hero.y;
  if (gap > 1400) {
    speed *= 3;
  } else if (gap > 900) {
    speed *= 1;
  }
  tide.y -= speed * CFG.STEP;
  return speed;
}
