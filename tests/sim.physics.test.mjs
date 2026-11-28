import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { createWorld, getHold } from '../src/sim/world.js';
import { createHero, stepHero, snapQuality } from '../src/sim/hero.js';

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

test('reach envelope apex measurements stay near the design table', () => {
  function apexAfterPump(pumpSteps) {
    let theta = 0;
    let omega = 0;
    for (let i = 0; i < pumpSteps; i += 1) [theta, omega] = stepPendulum(theta, omega, true);
    let best = 0;
    for (let releaseDelay = 0; releaseDelay < 42; releaseDelay += 1) {
      let vx = CFG.ARM_R * omega * Math.cos(theta);
      let vy = -CFG.ARM_R * omega * Math.sin(theta);
      const s = Math.max(1e-6, Math.hypot(vx, vy));
      vx = vx / s * (CFG.LAUNCH_GAIN * s + CFG.LAUNCH_KICK);
      vy = vy / s * (CFG.LAUNCH_GAIN * s + CFG.LAUNCH_KICK) - CFG.UP_BIAS;
      const startY = CFG.ARM_R * Math.cos(theta);
      let y = startY;
      let flightVy = vy;
      let apex = y;
      for (let f = 0; f < 120; f += 1) {
        flightVy += CFG.G_FLIGHT * CFG.STEP;
        y += flightVy * CFG.STEP;
        apex = Math.min(apex, y);
      }
      best = Math.max(best, startY - apex);
      [theta, omega] = stepPendulum(theta, omega, true);
    }
    return best;
  }
  const table = [[24, 154, 0.15], [72, 350, 0.10], [144, 356, 0.10]];
  for (const [steps, expected, tolerance] of table) {
    const measured = apexAfterPump(steps);
    assert.ok(Math.abs(measured - expected) / expected <= tolerance, `${steps}: ${measured} vs ${expected}`);
  }
});
