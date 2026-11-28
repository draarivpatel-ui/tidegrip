import { CFG } from '../config.js';
import { swingVelocity, snapQuality } from './hero.js';
import { getHold } from './world.js';
import { randomInt, randomRange } from './rng.js';

function chooseTarget(world, hero, exclude = null) {
  const current = hero.holdId ? getHold(world, hero.holdId) : null;
  let candidates = world.spine.filter((hold) => !hold.broken && hold.y < hero.y - 40 && !exclude?.has(hold.id));
  if (current?.spine) {
    const next = world.spine.find((hold) => hold.spineIndex === current.spineIndex + 1 && !hold.broken);
    if (next) return next;
  }
  candidates = candidates.filter((hold) => hold.y < (current?.y ?? hero.y) - 40 && !exclude?.has(hold.id));
  if (!candidates.length) return null;
  candidates.sort((a, b) => {
    const da = Math.hypot(a.x - hero.x, a.y - hero.y) + (a.spine ? -80 : 0);
    const db = Math.hypot(b.x - hero.x, b.y - hero.y) + (b.spine ? -80 : 0);
    return da - db;
  });
  return candidates[0];
}

export function createMediocreBot(seed = 1) {
  const rng = { state: (seed >>> 0) || 1 };
  const bot = {
    level: false,
    pumpSteps: randomInt(rng, 18, 84),
    gripStart: -1,
    releaseStep: -1,
    lastMode: 'STAND',
  };
  return {
    get level() { return bot.level; },
    decide(game) {
      const state = game.state;
      const hero = state.hero;
      if (state.mode === 'TITLE') {
        bot.level = true;
        return bot.level;
      }
      if (state.mode !== 'PLAY') {
        bot.level = false;
        return bot.level;
      }
      if (hero.mode === 'STAND') {
        bot.level = true;
        bot.gripStart = -1;
        return bot.level;
      }
      if (hero.mode === 'GRIP') {
        if (bot.lastMode !== 'GRIP' || bot.gripStart < 0) {
          bot.gripStart = state.step;
          bot.pumpSteps = randomInt(rng, 18, 84);
        }
        bot.level = state.step - bot.gripStart < bot.pumpSteps;
        if (!bot.level) bot.releaseStep = state.step;
      } else if (hero.mode === 'AIR' || hero.mode === 'SLIP') {
        if (bot.lastMode === 'GRIP') bot.releaseStep = state.step;
        bot.level = state.step - bot.releaseStep >= 9;
      }
      bot.lastMode = hero.mode;
      return bot.level;
    },
  };
}

function predictPendulumStep(theta, omega, level = true) {
  const dt = CFG.STEP;
  let alpha = -(CFG.G_SWING / CFG.ARM_R) * Math.sin(theta) - CFG.DAMP * omega;
  if (Math.abs(theta) > CFG.THETA_SOFT) alpha -= CFG.OVER_DAMP * omega;
  if (level) {
    alpha += CFG.PUMP * (omega < 0 ? -1 : 1) * Math.max(0, 1 - Math.abs(theta) / CFG.THETA_SOFT);
  }
  omega += alpha * dt;
  theta += omega * dt;
  if (Math.abs(theta) > CFG.THETA_HARD) {
    theta = (theta < 0 ? -1 : 1) * CFG.THETA_HARD;
    omega *= -0.3;
  }
  return [theta, omega];
}

function predictedRelease(hold, theta, omega) {
  let vx = CFG.ARM_R * omega * Math.cos(theta) + (hold.vx ?? 0);
  let vy = -CFG.ARM_R * omega * Math.sin(theta) + (hold.vy ?? 0);
  const relX = vx - (hold.vx ?? 0);
  const relY = vy - (hold.vy ?? 0);
  const s = Math.max(1e-6, Math.hypot(relX, relY));
  const scaled = CFG.LAUNCH_GAIN * s + CFG.LAUNCH_KICK;
  vx = (relX / s) * scaled + (hold.vx ?? 0);
  vy = (relY / s) * scaled - CFG.UP_BIAS + (hold.vy ?? 0);
  const info = snapQuality(theta, omega);
  if (info.snap) {
    vx *= CFG.SNAP_MULT;
    vy *= CFG.SNAP_MULT;
  }
  if (hold.type === 'rod' && hold.charge >= CFG.ROD_OVERCHARGE_MIN && hold.charge < 1) {
    vx *= 1.45;
    vy *= 1.45;
  }
  const speed = Math.hypot(vx, vy);
  if (speed > CFG.V_MAX) {
    vx *= CFG.V_MAX / speed;
    vy *= CFG.V_MAX / speed;
  }
  return [vx, vy];
}

function holdPositionAt(hold, timeStep) {
  if (!hold.kite) return [hold.x, hold.y];
  const seconds = timeStep / 60;
  const omega = (Math.PI * 2) / hold.kite.P;
  const phase = omega * seconds + hold.kite.phi;
  return [hold.kite.x0 + hold.kite.A * Math.sin(phase), hold.baseY];
}

function simulateTargetCatchAfterRelease(game, hold, theta, omega, startStep, target, maxFlightSteps = 110) {
  let [vx, vy] = predictedRelease(hold, theta, omega);
  let x = hold.x + CFG.ARM_R * Math.sin(theta);
  let y = hold.y + CFG.ARM_R * Math.cos(theta);
  for (let f = 1; f <= maxFlightSteps; f += 1) {
    vy += CFG.G_FLIGHT * CFG.STEP;
    if (vy > CFG.TERMINAL_VY) vy = CFG.TERMINAL_VY;
    x += vx * CFG.STEP;
    y += vy * CFG.STEP;
    if (x < CFG.WALL_LEFT) {
      x = CFG.WALL_LEFT;
      vx = Math.abs(vx) * CFG.WALL_RESTITUTION;
    } else if (x > CFG.WALL_RIGHT) {
      x = CFG.WALL_RIGHT;
      vx = -Math.abs(vx) * CFG.WALL_RESTITUTION;
    }
    if (f >= 3 && !target.broken) {
      const [cx, cy] = holdPositionAt(target, startStep + f);
      const d = Math.hypot(x - cx, y - cy);
      if (d <= CFG.ARM_R + target.pad - 2) {
        return { hold: target, flightSteps: f, x, y, speed: Math.hypot(vx, vy), miss: d };
      }
    }
    if (y > CFG.BEACH_TOP + 160) break;
  }
  return null;
}

function targetCandidates(world, hero, hold, exclude = null) {
  const originY = hold?.y ?? hero.y;
  const originX = hold?.x ?? hero.x;
  const list = [];
  if (hold?.spine) {
    for (let skip = 1; skip <= 3; skip += 1) {
      const target = world.spine.find((candidate) => candidate.spineIndex === hold.spineIndex + skip && !candidate.broken);
      if (target) list.push(target);
    }
  }
  const nearby = world.holds
    .filter((candidate) => {
      if (candidate.broken || candidate.id === hold?.id || exclude?.has(candidate.id)) return false;
      const dy = originY - candidate.y;
      const dx = Math.abs(candidate.x - originX);
      return dy > 55 && dy < 450 && dx < 390;
    })
    .sort((a, b) => {
      const spineDelta = (b.spine ? 1 : 0) - (a.spine ? 1 : 0);
      if (spineDelta) return spineDelta;
      return a.y - b.y;
    });
  list.push(...nearby.slice(0, 5));
  return [...new Map(list.map((target) => [target.id, target])).values()].slice(0, 7);
}

function spatialCandidatesNear(world, x, y) {
  const out = [];
  const cx = Math.floor(x / 120);
  const cy = Math.floor(y / 120);
  const seen = new Set();
  if (world.spatial) {
    for (let ix = cx - 2; ix <= cx + 2; ix += 1) {
      for (let iy = cy - 2; iy <= cy + 2; iy += 1) {
        for (const hold of world.spatial.get(`${ix},${iy}`) ?? []) {
          if (!seen.has(hold.id)) {
            seen.add(hold.id);
            out.push(hold);
          }
        }
      }
    }
  } else {
    for (const hold of world.holds) {
      if (!seen.has(hold.id)) {
        seen.add(hold.id);
        out.push(hold);
      }
    }
  }
  for (const kite of world.kiteHolds ?? []) {
    if (!seen.has(kite.id)) out.push(kite);
  }
  return out;
}

function movingHoldPositionAt(hold, timeStep) {
  if (!hold.kite) return [hold.baseX ?? hold.x, hold.baseY ?? hold.y];
  return holdPositionAt(hold, timeStep);
}

function simulateFirstCatchAfterRelease(game, hold, theta, omega, startStep, maxFlightSteps = 86) {
  let [vx, vy] = predictedRelease(hold, theta, omega);
  let x = hold.x + CFG.ARM_R * Math.sin(theta);
  let y = hold.y + CFG.ARM_R * Math.cos(theta);
  for (let f = 1; f <= maxFlightSteps; f += 1) {
    vy += CFG.G_FLIGHT * CFG.STEP;
    if (vy > CFG.TERMINAL_VY) vy = CFG.TERMINAL_VY;
    x += vx * CFG.STEP;
    y += vy * CFG.STEP;
    if (x < CFG.WALL_LEFT) {
      x = CFG.WALL_LEFT;
      vx = Math.abs(vx) * CFG.WALL_RESTITUTION;
    } else if (x > CFG.WALL_RIGHT) {
      x = CFG.WALL_RIGHT;
      vx = -Math.abs(vx) * CFG.WALL_RESTITUTION;
    }
    if (f >= 8) {
      let best = null;
      let bestD = Infinity;
      for (const candidate of candidates ?? spatialCandidatesNear(game.state.world, x, y)) {
        if (candidate.broken) continue;
        if (candidate.id === hold.id && f <= CFG.REGRAB_LOCK_STEPS) continue;
        const [cx, cy] = movingHoldPositionAt(candidate, startStep + f);
        const d = Math.hypot(x - cx, y - cy);
        if (d <= CFG.ARM_R + candidate.pad && d < bestD) {
          best = candidate;
          bestD = d;
        }
      }
      if (best) {
        return { hold: best, flightSteps: f, x, y, speed: Math.hypot(vx, vy), miss: bestD };
      }
    }
    if (y > CFG.BEACH_TOP + 160) break;
  }
  return null;
}

function simulateCatchEntriesAfterRelease(game, hold, theta, omega, startStep, maxFlightSteps = 76, candidates = null) {
  let [vx, vy] = predictedRelease(hold, theta, omega);
  let x = hold.x + CFG.ARM_R * Math.sin(theta);
  let y = hold.y + CFG.ARM_R * Math.cos(theta);
  const entries = new Map();
  for (let f = 1; f <= maxFlightSteps; f += 1) {
    vy += CFG.G_FLIGHT * CFG.STEP;
    if (vy > CFG.TERMINAL_VY) vy = CFG.TERMINAL_VY;
    x += vx * CFG.STEP;
    y += vy * CFG.STEP;
    if (x < CFG.WALL_LEFT) {
      x = CFG.WALL_LEFT;
      vx = Math.abs(vx) * CFG.WALL_RESTITUTION;
    } else if (x > CFG.WALL_RIGHT) {
      x = CFG.WALL_RIGHT;
      vx = -Math.abs(vx) * CFG.WALL_RESTITUTION;
    }
    for (const candidate of candidates ?? spatialCandidatesNear(game.state.world, x, y)) {
      if (candidate.broken || entries.has(candidate.id)) continue;
      if (candidate.id === hold.id && f <= CFG.REGRAB_LOCK_STEPS + 2) continue;
      const [cx, cy] = movingHoldPositionAt(candidate, startStep + f);
      const d = Math.hypot(x - cx, y - cy);
      if (d <= CFG.ARM_R + candidate.pad + 4) {
        entries.set(candidate.id, { hold: candidate, flightSteps: f, x, y, speed: Math.hypot(vx, vy), miss: d });
      }
    }
    if (y > CFG.BEACH_TOP + 160) break;
  }
  return [...entries.values()];
}

function planGripRelease(game, exclude = null) {
  const state = game.state;
  const hero = state.hero;
  const hold = getHold(state.world, hero.holdId);
  if (!hold) return null;
  let best = null;
  let theta = hero.theta;
  let omega = hero.omega;
  const maxDelay = hold.type === 'chalk' ? 68 : hold.type === 'rod' ? 90 : 132;
  const candidates = state.world.holds.filter((candidate) => (
    !candidate.broken
    && candidate.id !== hold.id
    && candidate.baseY < hold.baseY + 90
    && candidate.baseY > hold.baseY - 700
  ));
  for (let delay = 0; delay <= maxDelay; delay += 2) {
    const absoluteStart = state.step + delay;
    const entries = simulateCatchEntriesAfterRelease(game, hold, theta, omega, absoluteStart + 1, 58, candidates);
    for (const entry of entries) {
      const caught = entry.hold;
      if (exclude?.has(caught.id)) continue;
      const climb = hold.baseY - caught.baseY;
      if (climb < -30) continue;
      const heightScore = -caught.baseY;
      const spineScore = caught.spine ? 130 + Math.max(0, caught.spineIndex - hold.spineIndex) * 35 : 0;
      const typePenalty = caught.type === 'chalk' ? 90 : caught.type === 'rod' ? 5 : 0;
      const branchPenalty = caught.spine ? 0 : 110;
      const wallPenalty = Math.min(caught.baseX - CFG.WALL_LEFT, CFG.WALL_RIGHT - caught.baseX) < 145 ? 100 : 0;
      const backwardPenalty = climb < 20 ? 520 : climb < 60 ? 130 : 0;
      const score = heightScore + spineScore - typePenalty - branchPenalty - wallPenalty - backwardPenalty - delay * 0.65 - entry.flightSteps * 0.2;
      if (!best || score > best.score) {
        best = {
          delay,
          score,
          catchResult: entry,
          targetId: caught.id,
          pressAfter: Math.max(1, entry.flightSteps - 2),
          theta,
          omega,
        };
      }
    }
    [theta, omega] = predictPendulumStep(theta, omega, true);
    [theta, omega] = predictPendulumStep(theta, omega, true);
  }
  if (!best) {
    return { delay: Math.min(88, maxDelay), score: -Infinity, catchResult: null, targetId: null, pressAfter: 8 };
  }
  return best;
}

export function createExpertBot() {
  const bot = {
    level: false,
    releaseStep: -1,
    lastMode: 'STAND',
    gripStart: -1,
    plan: null,
    replans: 0,
    touchedChalk: new Set(),
    failedTargets: new Set(),
    lastHoldId: null,
    lastRicochets: 0,
    lastRicochetStep: -999,
    ricochetAnchorHeight: 0,
    ricochetBurst: 0,
    recoveryUntil: -1,
  };

  function gripDecision(game) {
    const state = game.state;
    const hero = state.hero;
    const hold = getHold(state.world, hero.holdId);
    if (!hold) return false;
    if (bot.lastMode !== 'GRIP' || bot.gripStart < 0) {
      bot.gripStart = state.step;
      bot.plan = planGripRelease(game, new Set([...bot.touchedChalk, ...bot.failedTargets]));
      bot.replans = 0;
    }
    const elapsed = state.step - bot.gripStart;
    if (!bot.plan || (bot.plan.delay + 24 < elapsed && bot.replans < 2)) {
      bot.plan = planGripRelease(game, new Set([...bot.touchedChalk, ...bot.failedTargets]));
      bot.replans += 1;
    }
    const fragileLimit = hold.type === 'chalk' ? 70 : hold.type === 'rod' ? 91 : 150;
    const minimumHold = state.step <= bot.recoveryUntil ? 8 : 0;
    const plannedDelay = Math.max(minimumHold, bot.plan?.delay ?? 88);
    if (elapsed >= Math.min(plannedDelay, fragileLimit)) return false;
    return true;
  }

  return {
    get level() { return bot.level; },
    get debug() { return bot; },
    decide(game) {
      const state = game.state;
      const hero = state.hero;
      if (state.stats.ricochets > bot.lastRicochets) {
        const newRicochets = state.stats.ricochets - bot.lastRicochets;
        if (state.step - bot.lastRicochetStep <= 12 && Math.abs(state.heightM - bot.ricochetAnchorHeight) < 4) {
          bot.ricochetBurst += newRicochets;
        } else {
          bot.ricochetBurst = newRicochets;
          bot.ricochetAnchorHeight = state.heightM;
        }
        bot.lastRicochetStep = state.step;
        bot.lastRicochets = state.stats.ricochets;
        if (bot.ricochetBurst >= 5) {
          bot.recoveryUntil = state.step + 180;
          bot.ricochetBurst = 0;
        }
      }
      if (state.heightM > bot.ricochetAnchorHeight + 2) bot.ricochetBurst = 0;
      if (hero.mode === 'GRIP' && hero.holdId && hero.holdId !== bot.lastHoldId) {
        const held = getHold(state.world, hero.holdId);
        if (held?.type === 'chalk') bot.touchedChalk.add(held.id);
      }
      bot.lastHoldId = hero.mode === 'GRIP' ? hero.holdId : null;
      if (state.mode === 'TITLE') {
        bot.level = true;
        return bot.level;
      }
      if (state.mode !== 'PLAY') {
        bot.level = false;
        return bot.level;
      }
      if (hero.mode === 'STAND') {
        bot.level = true;
        bot.gripStart = -1;
        bot.plan = null;
      } else if (hero.mode === 'GRIP') {
        bot.level = gripDecision(game);
        if (!bot.level) bot.releaseStep = state.step;
      } else if (hero.mode === 'AIR' || hero.mode === 'SLIP') {
        if (bot.lastMode === 'GRIP') bot.releaseStep = state.step;
        const target = bot.plan?.targetId ? getHold(state.world, bot.plan.targetId) : chooseTarget(state.world, hero, bot.touchedChalk);
        if (!target || target.broken) {
          bot.level = state.step - bot.releaseStep >= 8;
        } else {
          bot.level = state.step - bot.releaseStep >= (bot.plan?.pressAfter ?? 8);
        }
      }
      bot.lastMode = hero.mode;
      return bot.level;
    },
  };
}

export function driveGameWithBot(game, bot, maxSteps = 30000) {
  let level = false;
  const transcript = [];
  for (let i = 0; i < maxSteps; i += 1) {
    const desired = Boolean(bot.decide(game));
    let edge = null;
    if (game.state.hitstop === 0) {
      if (desired !== level) edge = desired ? 'DOWN' : 'UP';
    }
    if (edge) level = desired;
    const events = game.step(edge);
    transcript.push(...events);
    if (game.state.mode === 'RESULTS') break;
  }
  return transcript;
}
