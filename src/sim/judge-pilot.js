import { snapQuality } from './hero.js';
import { getHold } from './world.js';

export const JUDGE_DEMO_STEPS = 30 * 60;

export function createJudgePilot() {
  return { level: false };
}

function desiredLevel(state) {
  if (state.mode === 'TITLE') return true;
  if (state.mode !== 'PLAY') return false;

  const hero = state.hero;
  if (hero.mode === 'STAND') return true;
  if (hero.mode === 'GRIP') {
    if (hero.gripSteps < 24) return true;
    const hold = getHold(state.world, hero.holdId);
    const maxGrip = hold?.type === 'chalk' ? 64 : hold?.type === 'rod' ? 90 : 116;
    if (hero.gripSteps >= maxGrip) return false;
    return !snapQuality(hero.theta, hero.omega).snap;
  }
  if (hero.mode === 'AIR' || hero.mode === 'SLIP') {
    return hero.airSteps >= 7;
  }
  return false;
}

export function edgeForJudgePilot(state, pilot) {
  if (state.hitstop !== 0) return null;
  const desired = desiredLevel(state);
  if (desired === pilot.level) return null;
  pilot.level = desired;
  return desired ? 'DOWN' : 'UP';
}
