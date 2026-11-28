import { CFG } from '../config.js';

export function makeHold(fields) {
  return {
    id: fields.id,
    type: fields.type ?? 'rock',
    zone: fields.zone ?? 1,
    spine: Boolean(fields.spine),
    spineIndex: fields.spineIndex ?? -1,
    x: fields.x,
    y: fields.y,
    baseX: fields.x,
    baseY: fields.y,
    vx: 0,
    vy: 0,
    pad: fields.pad ?? CFG.CATCH_PAD,
    open: Boolean(fields.open),
    broken: false,
    chalkSteps: 0,
    charge: 0,
    crackFlash: 0,
    kite: fields.kite ?? null,
    seedTag: fields.seedTag ?? 0,
  };
}

export function kitePosition(kite, timeSeconds) {
  const omega = (Math.PI * 2) / kite.P;
  const phase = omega * timeSeconds + kite.phi;
  return {
    x: kite.x0 + kite.A * Math.sin(phase),
    vx: kite.A * omega * Math.cos(phase),
  };
}

export function updateKiteHold(hold, timeSeconds) {
  if (!hold.kite) return;
  const pos = kitePosition(hold.kite, timeSeconds);
  hold.x = pos.x;
  hold.vx = pos.vx;
  hold.vy = 0;
}

export function chalkState(hold) {
  if (hold.type !== 'chalk' || hold.broken) return 'intact';
  if (hold.chalkSteps >= CFG.CHALK_BREAK_STEPS) return 'breaking';
  if (hold.chalkSteps >= CFG.CHALK_CRACK_STEPS) return 'cracked';
  return 'intact';
}

export function stepRodDecay(hold, dt, gripped) {
  if (hold.type !== 'rod') return;
  if (!gripped && hold.charge > 0) {
    hold.charge = Math.max(0, hold.charge - 2 * dt);
  }
}
