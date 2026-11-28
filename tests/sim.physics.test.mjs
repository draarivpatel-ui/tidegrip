import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { createWorld, getHold } from '../src/sim/world.js';
import { createHero, stepHero, snapQuality, releaseGrip } from '../src/sim/hero.js';

function attachRestingHero(holdId = 'h0') {
  const world = createWorld(11);
  const hero = createHero();
  const hold = getHold(world, holdId);
  hero.mode = 'GRIP';
  hero.holdId = hold.id;
  hero.theta = 0;
  hero.omega = 0;
  hero.x = hold.x;
  hero.y = hold.y + CFG.ARM_R;
  return { world, hero, hold };
}

function swingEnergySpeed(theta, omega) {
  const gR = CFG.G_SWING / CFG.ARM_R;
  return CFG.ARM_R * Math.sqrt(Math.max(0, omega * omega + 2 * gR * (1 - Math.cos(theta))));
}

function stepPendulum(theta, omega, level = true) {
  let alpha = -(CFG.G_SWING / CFG.ARM_R) * Math.sin(theta) - CFG.DAMP * omega;
  if (Math.abs(theta) > CFG.THETA_SOFT) alpha -= CFG.OVER_DAMP * omega;
  if (level) alpha += CFG.PUMP * (omega < 0 ? -1 : 1) * Math.max(0, 1 - Math.abs(theta) / CFG.THETA_SOFT);
  omega += alpha * CFG.STEP;
  theta += omega * CFG.STEP;
  if (Math.abs(theta) > CFG.THETA_HARD) {
    theta = Math.sign(theta) * CFG.THETA_HARD;
    omega *= -0.3;
  }
  return [theta, omega];
}

test('small amplitude pendulum period is within three percent of theory', () => {
  const { world, hero } = attachRestingHero();
  hero.theta = 0.1;
  hero.omega = 0;
  let firstZero = null;
  let secondZero = null;
  let previous = hero.theta;
  for (let step = 1; step < 240; step += 1) {
    stepHero(hero, world, null, false, step);
    if (previous > 0 && hero.theta <= 0 && hero.omega < 0) {
      if (firstZero === null) firstZero = step;
      else if (secondZero === null) {
        secondZero = step;
        break;
      }
    }
    previous = hero.theta;
  }
  assert.ok(firstZero !== null && secondZero !== null);
  const measured = (secondZero - firstZero) * CFG.STEP;
  const theory = 2 * Math.PI * Math.sqrt(CFG.ARM_R / CFG.G_SWING);
  assert.ok(Math.abs(measured - theory) / theory < 0.03, `period ${measured}, theory ${theory}`);
});

test('pumped amplitude matches measured tuning table and stays under hard cap', () => {
  for (const [steps, expected] of [[30, 60], [90, 114], [144, 132]]) {
    const { world, hero } = attachRestingHero();
    let max = 0;
    for (let step = 1; step <= steps; step += 1) {
      stepHero(hero, world, null, true, step);
      max = Math.max(max, Math.abs(hero.theta));
    }
    const degrees = max * 180 / Math.PI;
    assert.ok(Math.abs(degrees - expected) / expected <= 0.10, `${steps} steps: ${degrees} vs ${expected}`);
    assert.ok(max <= CFG.THETA_HARD + 1e-9);
  }
});

test('release velocity is clamped at V_MAX', () => {
  const { world, hero } = attachRestingHero();
  hero.theta = 1;
  hero.omega = 30;
  stepHero(hero, world, 'UP', false, 1);
  assert.equal(hero.mode, 'AIR');
  assert.ok(Math.hypot(hero.vx, hero.vy) <= CFG.V_MAX + 1e-6);
});

test('snap detection is true near the analytic best release and false at bottom', () => {
  assert.equal(snapQuality(1.0, 5).snap, true);
  assert.equal(snapQuality(1.2, 5).snap, true);
  assert.equal(snapQuality(0, 5).snap, false);
});

test('ricochet keeps incoming momentum and adds upward speed', () => {
  const { world, hero } = attachRestingHero();
  hero.theta = 0.8;
  hero.omega = 4;
  hero.gripSteps = 2;
  hero.lastCatchFromAir = true;
  hero.incomingSpeed = 820;
  stepHero(hero, world, 'UP', false, 1);
  assert.equal(hero.mode, 'AIR');
  const speed = Math.hypot(hero.vx, hero.vy);
  assert.ok(speed >= 780, `speed ${speed}`);
  assert.ok(hero.vy < -100, `vy ${hero.vy}`);
});

test('non-ricochet release at a swing extreme emits the pump-scaled wall kick', () => {
  const { world, hero } = attachRestingHero();
  hero.theta = 1.15;
  hero.omega = 0;
  const events = [];
  releaseGrip(hero, world, events, 1, false);
  assert.ok(events.some((event) => event.type === 'release'), 'release event missing');
  const kick = events.find((event) => event.type === 'kick');
  assert.ok(kick, 'kick event missing');
  const floor = CFG.KICK_BASE + CFG.KICK_FRAC * swingEnergySpeed(hero.theta, 0);
  assert.ok(hero.vy <= -floor + 1e-9, `vy ${hero.vy}, floor ${-floor}`);
});

test('snap release multiplies the energy-scaled wall kick', () => {
  const { world, hero } = attachRestingHero();
  hero.theta = 1;
  hero.omega = 5;
  const events = [];
  releaseGrip(hero, world, events, 1, false);
  assert.ok(events.some((event) => event.type === 'kick'), 'kick event missing');
  assert.ok(events.some((event) => event.type === 'snap'), 'snap event missing');
  const floor = CFG.KICK_BASE + CFG.KICK_FRAC * swingEnergySpeed(1, 5);
  assert.ok(hero.vy <= -CFG.SNAP_MULT * floor + 1e-9, `vy ${hero.vy}, snapped floor ${-CFG.SNAP_MULT * floor}`);
});

test('ricochet release emits no wall kick', () => {
  const { world, hero } = attachRestingHero();
  hero.theta = 0.8;
  hero.omega = 4;
  hero.gripSteps = 2;
  hero.lastCatchFromAir = true;
  hero.incomingSpeed = 820;
  const events = [];
  releaseGrip(hero, world, events, 1, false);
  assert.ok(events.some((event) => event.type === 'ricochet'), 'ricochet event missing');
  assert.equal(events.some((event) => event.type === 'kick'), false);
});

test('reach envelope apex measurements use the real release path', () => {
  function releaseApex(theta, omega) {
    const { world, hero } = attachRestingHero();
    hero.theta = theta;
    hero.omega = omega;
    releaseGrip(hero, world, [], 1, false);
    const startY = CFG.ARM_R * Math.cos(theta);
    let y = startY;
    let flightVy = hero.vy;
    let apex = y;
    for (let f = 0; f < 180; f += 1) {
      flightVy += CFG.G_FLIGHT * CFG.STEP;
      if (flightVy > CFG.TERMINAL_VY) flightVy = CFG.TERMINAL_VY;
      y += flightVy * CFG.STEP;
      apex = Math.min(apex, y);
    }
    return startY - apex;
  }

  function apexAfterPump(pumpSteps) {
    let theta = 0;
    let omega = 0;
    for (let i = 0; i < pumpSteps; i += 1) [theta, omega] = stepPendulum(theta, omega, true);
    let best = 0;
    for (let releaseDelay = 0; releaseDelay < 42; releaseDelay += 1) {
      best = Math.max(best, releaseApex(theta, omega));
      [theta, omega] = stepPendulum(theta, omega, true);
    }
    return best;
  }
  const table = [[24, 243, 0.15], [72, 476, 0.10], [144, 498, 0.10]];
  for (const [steps, expected, tolerance] of table) {
    const measured = apexAfterPump(steps);
    assert.ok(Math.abs(measured - expected) / expected <= tolerance, `${steps}: ${measured} vs ${expected}`);
  }
});
