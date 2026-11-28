import { CFG } from '../config.js';
import { getHold, nearestHold, standTargetForCairn, cairnForZone } from './world.js';
import { stepRodDecay } from './holds.js';

const NO_BUFFERED_PRESS = -100000;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function signNonZero(value) {
  return value < 0 ? -1 : 1;
}

export function createHero() {
  return {
    mode: 'STAND',
    x: 360,
    y: CFG.START_Y,
    px: 360,
    py: CFG.START_Y,
    vx: 0,
    vy: 0,
    holdId: null,
    theta: 0,
    omega: 0,
    gripSteps: 0,
    kicked: false,
    airSteps: 0,
    slipSteps: 0,
    lastDownStep: NO_BUFFERED_PRESS,
    lastCatchFromAir: false,
    incomingSpeed: 0,
    regrabHoldId: null,
    regrabUntilStep: -1,
    rangeMemory: {},
    hop: null,
    standCairnId: 'beach',
    facing: 1,
    squashSteps: 0,
    lastFinite: null,
  };
}

export function gripBodyPosition(hold, theta) {
  return {
    x: hold.x + CFG.ARM_R * Math.sin(theta),
    y: hold.y + CFG.ARM_R * Math.cos(theta),
  };
}

export function swingVelocity(hold, theta, omega) {
  return {
    x: CFG.ARM_R * omega * Math.cos(theta) + (hold?.vx ?? 0),
    y: -CFG.ARM_R * omega * Math.sin(theta) + (hold?.vy ?? 0),
  };
}

function speedOf(v) {
  return Math.hypot(v.x, v.y);
}

function clampVelocity(v, max) {
  const s = speedOf(v);
  if (s > max && s > 1e-9) {
    const k = max / s;
    v.x *= k;
    v.y *= k;
  }
  return v;
}

function directionToNextSpine(world, hold) {
  if (!hold || !hold.spine) return 1;
  const next = world.spine.find((candidate) => candidate.spineIndex === hold.spineIndex + 1);
  if (!next) return 1;
  return next.baseX >= hold.baseX ? 1 : -1;
}

export function snapQuality(theta, omega) {
  const upward = CFG.ARM_R * omega * Math.sin(theta);
  if (upward <= 0) return { snap: false, upward, uMax: 0 };
  const gOverR = CFG.G_SWING / CFG.ARM_R;
  const energy = 0.5 * omega * omega + gOverR * (1 - Math.cos(theta));
  let uMax = 0;
  for (let i = 0; i < 32; i += 1) {
    const sampleTheta = (CFG.THETA_HARD * i) / 31;
    const remaining = energy - gOverR * (1 - Math.cos(sampleTheta));
    if (remaining <= 0) continue;
    const sampleOmega = Math.sqrt(2 * remaining);
    const sampleUp = CFG.ARM_R * Math.sin(sampleTheta) * sampleOmega;
    if (sampleUp > uMax) uMax = sampleUp;
  }
  return {
    snap: upward >= CFG.SNAP_FRACTION * uMax,
    upward,
    uMax,
  };
}

function startHop(hero, world, events, step) {
  const cairn = world.cairns.find((entry) => entry.id === hero.standCairnId) ?? world.cairns[0];
  const target = standTargetForCairn(world, cairn) ?? getHold(world, 'h0');
  if (!target) return false;
  hero.hop = {
    stepsRemaining: CFG.HOP_STEPS,
    totalSteps: CFG.HOP_STEPS,
    fromX: hero.x,
    fromY: hero.y,
    holdId: target.id,
    releaseQueued: false,
  };
  events.push({ type: 'hop', holdId: target.id, step });
  return true;
}

function attachToHold(hero, world, hold, velocity, step, events, fromAir = true) {
  const dx = hero.x - hold.x;
  const dy = hero.y - hold.y;
  let len = Math.hypot(dx, dy);
  let ux = dx;
  let uy = dy;
  if (len < 0.5 * CFG.ARM_R || len < 1e-6) {
    if (len < 1e-6) {
      ux = 0;
      uy = 1;
      len = 1;
    }
    ux = (ux / len) * CFG.ARM_R;
    uy = (uy / len) * CFG.ARM_R;
  }
  hero.theta = Math.atan2(ux, uy);
  const tangentX = Math.cos(hero.theta);
  const tangentY = -Math.sin(hero.theta);
  const relVx = velocity.x - (hold.vx ?? 0);
  const relVy = velocity.y - (hold.vy ?? 0);
  hero.omega = clamp((relVx * tangentX + relVy * tangentY) / CFG.ARM_R, -CFG.OMEGA_MAX_CATCH, CFG.OMEGA_MAX_CATCH);
  const pos = gripBodyPosition(hold, hero.theta);
  hero.x = pos.x;
  hero.y = pos.y;
  hero.vx = velocity.x;
  hero.vy = velocity.y;
  hero.mode = 'GRIP';
  hero.holdId = hold.id;
  hero.gripSteps = 0;
  hero.kicked = false;
  hero.airSteps = 0;
  hero.slipSteps = 0;
  hero.lastCatchFromAir = fromAir;
  hero.incomingSpeed = speedOf(velocity);
  hero.squashSteps = 4;
  hero.hop = null;
  events.push({
    type: 'catch',
    holdId: hold.id,
    holdType: hold.type,
    zone: hold.zone,
    speed: hero.incomingSpeed,
    step,
  });
  if (hold.type === 'kite') {
    events.push({ type: 'kiteCatch', holdId: hold.id, step });
  }
}

function baseReleaseVelocity(hero, hold) {
  const v = swingVelocity(hold, hero.theta, hero.omega);
  const s = Math.max(1e-6, Math.hypot(v.x - (hold.vx ?? 0), v.y - (hold.vy ?? 0)));
  const relX = v.x - (hold.vx ?? 0);
  const relY = v.y - (hold.vy ?? 0);
  const scaled = CFG.LAUNCH_GAIN * s + CFG.LAUNCH_KICK;
  return {
    x: (relX / s) * scaled + (hold.vx ?? 0),
    y: (relY / s) * scaled - CFG.UP_BIAS + (hold.vy ?? 0),
    swingSpeed: s,
  };
}

export function releaseGrip(hero, world, events, step, forceRicochet = false) {
  const hold = getHold(world, hero.holdId);
  if (!hold) return;
  const base = baseReleaseVelocity(hero, hold);
  const normalSpeed = Math.hypot(base.x - (hold.vx ?? 0), base.y - (hold.vy ?? 0));
  const isRicochet = forceRicochet
    || (hero.gripSteps <= CFG.TAP_STEPS
      && hero.lastCatchFromAir
      && hero.incomingSpeed >= CFG.RICOCHET_MIN_SPEED);

  let vx;
  let vy;
  let snap = false;
  let overcharge = false;
  if (isRicochet) {
    const tangentX = Math.cos(hero.theta) * signNonZero(hero.omega);
    const tangentY = -Math.sin(hero.theta) * signNonZero(hero.omega);
    const speed = Math.max(CFG.RICOCHET_KEEP * hero.incomingSpeed, normalSpeed);
    vx = tangentX * speed + (hold.vx ?? 0);
    vy = tangentY * speed - CFG.RICOCHET_UP + (hold.vy ?? 0);
    if (hold.type === 'chalk') {
      hold.chalkSteps = Math.max(0, hold.chalkSteps - hero.gripSteps);
    }
    events.push({ type: 'ricochet', holdId: hold.id, speed, vx, vy, step });
  } else {
    vx = base.x;
    vy = base.y;
    const gR = CFG.G_SWING / CFG.ARM_R;
    const swingEnergySpeed = CFG.ARM_R * Math.sqrt(Math.max(0, hero.omega * hero.omega + 2 * gR * (1 - Math.cos(hero.theta))));
    const kick = CFG.KICK_BASE + CFG.KICK_FRAC * swingEnergySpeed;
    if (vy > -kick) {
      vy = -kick;
      events.push({ type: 'kick', holdId: hold.id, step });
    }
    const snapInfo = snapQuality(hero.theta, hero.omega);
    snap = snapInfo.snap;
    if (snap) {
      vx *= CFG.SNAP_MULT;
      vy *= CFG.SNAP_MULT;
    }
    if (hold.type === 'rod' && hold.charge >= CFG.ROD_OVERCHARGE_MIN && hold.charge < 1) {
      overcharge = true;
      vx *= 1.45;
      vy *= 1.45;
    }
    events.push({
      type: 'release',
      holdId: hold.id,
      speed: Math.hypot(vx, vy),
      theta: hero.theta,
      omega: hero.omega,
      snap,
      overcharge,
      step,
    });
    if (snap) events.push({ type: 'snap', holdId: hold.id, step });
    if (overcharge) events.push({ type: 'overcharge', holdId: hold.id, step });
  }

  const clamped = clampVelocity({ x: vx, y: vy }, CFG.V_MAX);
  hero.vx = clamped.x;
  hero.vy = clamped.y;
  hero.mode = 'AIR';
  hero.airSteps = 0;
  hero.regrabHoldId = hold.id;
  hero.regrabUntilStep = step + CFG.REGRAB_LOCK_STEPS;
  hero.holdId = null;
  hero.gripSteps = 0;
  hero.lastCatchFromAir = false;
  hero.incomingSpeed = 0;
}

function throwFromHold(hero, world, events, step, kind) {
  const hold = getHold(world, hero.holdId);
  const v = hold ? swingVelocity(hold, hero.theta, hero.omega) : { x: hero.vx, y: hero.vy };
  if (kind === 'strike') {
    hero.vx = 0;
    hero.vy = 400;
    events.push({ type: 'strike', holdId: hold?.id ?? null, step });
  } else {
    hero.vx = v.x * 0.4;
    hero.vy = v.y * 0.4;
    events.push({ type: 'break', holdId: hold?.id ?? null, step });
  }
  hero.mode = 'SLIP';
  hero.slipSteps = 0;
  hero.holdId = null;
  hero.gripSteps = 0;
  hero.lastCatchFromAir = false;
}

function updateGrip(hero, world, hold, level, events, step) {
  const dt = CFG.STEP;
  hero.gripSteps += 1;

  let alpha = -(CFG.G_SWING / CFG.ARM_R) * Math.sin(hero.theta) - CFG.DAMP * hero.omega;
  if (Math.abs(hero.theta) > CFG.THETA_SOFT) {
    alpha -= CFG.OVER_DAMP * hero.omega;
  }
  if (level) {
    if (!hero.kicked && Math.abs(hero.omega) < 0.3 && Math.abs(hero.theta) < 0.05) {
      hero.omega = CFG.START_KICK * directionToNextSpine(world, hold);
      hero.kicked = true;
    }
    alpha += CFG.PUMP * signNonZero(hero.omega) * Math.max(0, 1 - Math.abs(hero.theta) / CFG.THETA_SOFT);
  }
  hero.omega += alpha * dt;
  hero.theta += hero.omega * dt;
  if (Math.abs(hero.theta) > CFG.THETA_HARD) {
    hero.theta = signNonZero(hero.theta) * CFG.THETA_HARD;
    hero.omega *= -0.3;
    events.push({ type: 'bonk', holdId: hold.id, hard: true, step });
  }
  const pos = gripBodyPosition(hold, hero.theta);
  hero.x = pos.x;
  hero.y = pos.y;
  const v = swingVelocity(hold, hero.theta, hero.omega);
  hero.vx = v.x;
  hero.vy = v.y;

  if (hold.type === 'chalk') {
    hold.chalkSteps += 1;
    if (hold.chalkSteps === CFG.CHALK_CRACK_STEPS) {
      events.push({ type: 'crack', holdId: hold.id, step });
    }
    if (hold.chalkSteps >= CFG.CHALK_BREAK_STEPS) {
      hold.broken = true;
      throwFromHold(hero, world, events, step, 'break');
      return;
    }
  }

  if (hold.type === 'rod') {
    const before = hold.charge;
    hold.charge = Math.min(1, hold.charge + dt / (CFG.ROD_CHARGE_STEPS * CFG.STEP));
    if (Math.floor(before * 4) !== Math.floor(hold.charge * 4)) {
      events.push({ type: 'charge', holdId: hold.id, charge: hold.charge, step });
    }
    if (hold.charge >= 1) {
      throwFromHold(hero, world, events, step, 'strike');
    }
  }
}

function rememberRanges(hero, world, step) {
  const memory = hero.rangeMemory;
  for (const hold of world.holds) {
    if (hold.broken) continue;
    if (hold.id === hero.regrabHoldId && step <= hero.regrabUntilStep) continue;
    const range = CFG.ARM_R + hold.pad;
    const d = Math.hypot(hero.x - hold.x, hero.y - hold.y);
    if (d <= range) memory[hold.id] = step;
  }
  const keys = Object.keys(memory);
  if (keys.length > 80) {
    for (const key of keys) {
      if (step - memory[key] > 30) delete memory[key];
    }
  }
}

export function findCatchCandidate(hero, world, step) {
  let best = null;
  let bestD = Infinity;
  let coyote = false;
  for (const hold of world.holds) {
    if (hold.broken) continue;
    if (hold.id === hero.regrabHoldId && step <= hero.regrabUntilStep) continue;
    const range = CFG.ARM_R + hold.pad;
    const d = Math.hypot(hero.x - hold.x, hero.y - hold.y);
    const inRange = d <= range;
    const remembered = hero.rangeMemory[hold.id];
    const canCoyote = remembered !== undefined && step - remembered <= CFG.COYOTE_STEPS;
    const score = d + CFG.CATCH_UP_W * (hold.y - hero.y);
    if ((inRange || canCoyote) && score < bestD) {
      best = hold;
      bestD = score;
      coyote = !inRange;
    }
  }
  return best ? { hold: best, score: bestD, coyote } : null;
}

function landOnSurface(hero, world, events, step, previousY) {
  if (hero.vy <= 0) return false;
  const prevFeet = previousY + CFG.FOOT_DROP;
  const feet = hero.y + CFG.FOOT_DROP;
  for (const cairn of world.cairns) {
    const withinX = cairn.id === 'beach' || Math.abs(hero.x - cairn.x) <= cairn.width / 2 + 18;
    if (!withinX) continue;
    if (prevFeet <= cairn.surfaceY + 2 && feet >= cairn.surfaceY) {
      hero.y = cairn.surfaceY - CFG.FOOT_DROP;
      hero.vx = 0;
      hero.vy = 0;
      hero.mode = 'STAND';
      hero.holdId = null;
      hero.standCairnId = cairn.id;
      hero.airSteps = 0;
      hero.slipSteps = 0;
      hero.hop = null;
      events.push({ type: 'land', cairnId: cairn.id, zone: cairn.zone, step });
      return true;
    }
  }
  return false;
}

function integrateFlight(hero, world, events, step, allowCatch, level) {
  const dt = CFG.STEP;
  const previousY = hero.y;
  hero.vy += CFG.G_FLIGHT * dt;
  if (hero.vy > CFG.TERMINAL_VY) hero.vy = CFG.TERMINAL_VY;
  hero.x += hero.vx * dt;
  hero.y += hero.vy * dt;

  if (hero.x < CFG.WALL_LEFT) {
    hero.x = CFG.WALL_LEFT;
    hero.vx = Math.abs(hero.vx) * CFG.WALL_RESTITUTION;
    events.push({ type: 'bonk', wall: 'left', step });
  } else if (hero.x > CFG.WALL_RIGHT) {
    hero.x = CFG.WALL_RIGHT;
    hero.vx = -Math.abs(hero.vx) * CFG.WALL_RESTITUTION;
    events.push({ type: 'bonk', wall: 'right', step });
  }

  hero.airSteps += 1;
  rememberRanges(hero, world, step);

  const grabIntent = allowCatch && (level || step - hero.lastDownStep <= CFG.GRAB_BUFFER_STEPS);
  if (grabIntent) {
    const candidate = findCatchCandidate(hero, world, step);
    if (candidate) {
      const bufferedRelease = !level && step - hero.lastDownStep <= CFG.GRAB_BUFFER_STEPS;
      if (bufferedRelease) hero.lastDownStep = NO_BUFFERED_PRESS;
      attachToHold(hero, world, candidate.hold, { x: hero.vx, y: hero.vy }, step, events, true);
      if (bufferedRelease) {
        releaseGrip(hero, world, events, step, false);
      }
      return;
    }
  }

  landOnSurface(hero, world, events, step, previousY);
}

export function stepHero(hero, world, edge, level, step) {
  const events = [];
  hero.px = hero.x;
  hero.py = hero.y;
  if (hero.squashSteps > 0) hero.squashSteps -= 1;
  if (edge === 'DOWN') hero.lastDownStep = step;

  for (const hold of world.rodHolds ?? []) {
    stepRodDecay(hold, CFG.STEP, hold.id === hero.holdId);
  }

  if (hero.hop) {
    if (edge === 'UP') hero.hop.releaseQueued = true;
    const hop = hero.hop;
    hop.stepsRemaining -= 1;
    const done = Math.max(0, hop.totalSteps - hop.stepsRemaining);
    const t = clamp(done / hop.totalSteps, 0, 1);
    const target = getHold(world, hop.holdId);
    if (!target || target.broken) {
      hero.hop = null;
    } else {
      const endX = target.x;
      const endY = target.y + CFG.ARM_R;
      hero.x = hop.fromX + (endX - hop.fromX) * t;
      hero.y = hop.fromY + (endY - hop.fromY) * t - Math.sin(Math.PI * t) * 52;
      if (hop.stepsRemaining <= 0) {
        hero.x = endX;
        hero.y = endY;
        attachToHold(hero, world, target, { x: 0, y: 0 }, step, events, false);
        hero.omega = CFG.HOP_OMEGA * directionToNextSpine(world, target);
        if (hop.releaseQueued) {
          releaseGrip(hero, world, events, step, false);
        }
      }
    }
    return events;
  }

  if (hero.mode === 'STAND') {
    hero.vx = 0;
    hero.vy = 0;
    if (edge === 'DOWN') {
      startHop(hero, world, events, step);
    }
    return events;
  }

  if (hero.mode === 'GRIP') {
    const hold = getHold(world, hero.holdId);
    if (!hold || hold.broken) {
      throwFromHold(hero, world, events, step, 'break');
      return events;
    }
    if (edge === 'UP') {
      releaseGrip(hero, world, events, step, false);
      integrateFlight(hero, world, events, step, false, level);
      return events;
    }
    updateGrip(hero, world, hold, level, events, step);
    return events;
  }

  if (hero.mode === 'SLIP') {
    hero.slipSteps += 1;
    integrateFlight(hero, world, events, step, false, level);
    if (hero.mode === 'SLIP' && hero.slipSteps >= 15) {
      hero.mode = 'AIR';
    }
    return events;
  }

  if (hero.mode === 'AIR') {
    integrateFlight(hero, world, events, step, true, level);
  }

  return events;
}

export function placeHeroStanding(hero, world, cairn) {
  const chosen = cairn ?? world.cairns[0];
  hero.mode = 'STAND';
  hero.x = chosen.x;
  hero.y = chosen.surfaceY - CFG.FOOT_DROP;
  hero.px = hero.x;
  hero.py = hero.y;
  hero.vx = 0;
  hero.vy = 0;
  hero.holdId = null;
  hero.theta = 0;
  hero.omega = 0;
  hero.gripSteps = 0;
  hero.airSteps = 0;
  hero.slipSteps = 0;
  hero.hop = null;
  hero.standCairnId = chosen.id;
  hero.rangeMemory = {};
  hero.regrabHoldId = null;
  hero.regrabUntilStep = -1;
}

export function placeHeroAtZone(hero, world, zone) {
  ensureCairnZone(world, zone);
  placeHeroStanding(hero, world, cairnForZone(world, zone));
}

