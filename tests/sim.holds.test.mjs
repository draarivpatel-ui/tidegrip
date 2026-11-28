import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { createWorld, getHold } from '../src/sim/world.js';
import { createHero, stepHero } from '../src/sim/hero.js';

function gripOn(hold) {
  const world = createWorld(5);
  if (!world.holds.includes(hold)) world.holds.push(hold);
  const hero = createHero();
  hero.mode = 'GRIP';
  hero.holdId = hold.id;
  hero.theta = 0.2;
  hero.omega = 1.5;
  hero.x = hold.x + CFG.ARM_R * Math.sin(hero.theta);
  hero.y = hold.y + CFG.ARM_R * Math.cos(hero.theta);
  return { world, hero };
}

function chalkHold() {
  return { id: 'test-chalk', type: 'chalk', zone: 2, spine: false, spineIndex: -1, x: 360, y: 0, baseX: 360, baseY: 0, vx: 0, vy: 0, pad: CFG.CATCH_PAD, open: false, broken: false, chalkSteps: 0, charge: 0, crackFlash: 0, kite: null, seedTag: 0 };
}

function rodHold() {
  return { id: 'test-rod', type: 'rod', zone: 4, spine: false, spineIndex: -1, x: 360, y: 0, baseX: 360, baseY: 0, vx: 0, vy: 0, pad: CFG.CATCH_PAD, open: false, broken: false, chalkSteps: 0, charge: 0, crackFlash: 0, kite: null, seedTag: 0 };
}

test('chalk cracks at 54 and breaks at exactly 78 gripped steps', () => {
  const hold = chalkHold();
  const { world, hero } = gripOn(hold);
  let crackStep = 0;
  let breakStep = 0;
  for (let step = 1; step <= 90; step += 1) {
    const events = stepHero(hero, world, null, true, step);
    if (events.some((e) => e.type === 'crack')) crackStep = step;
    if (events.some((e) => e.type === 'break')) {
      breakStep = step;
      break;
    }
  }
  assert.equal(crackStep, CFG.CHALK_CRACK_STEPS);
  assert.equal(breakStep, CFG.CHALK_BREAK_STEPS);
  assert.equal(hold.broken, true);
  assert.equal(hero.mode, 'SLIP');
});

test('ricochet does not spend the chalk timer', () => {
  const hold = chalkHold();
  const { world, hero } = gripOn(hold);
  hero.gripSteps = 0;
  hero.lastCatchFromAir = true;
  hero.incomingSpeed = 800;
  stepHero(hero, world, null, true, 1);
  assert.equal(hold.chalkSteps, 1);
  stepHero(hero, world, 'UP', false, 2);
  assert.equal(hold.chalkSteps, 0);
});

test('kite velocity is subtracted at catch and added at release', () => {
  const world = createWorld(5);
  const kite = { id: 'test-kite', type: 'kite', zone: 3, spine: false, spineIndex: -1, x: 360, y: 0, baseX: 360, baseY: 0, vx: 120, vy: 0, pad: CFG.CATCH_PAD, open: false, broken: false, chalkSteps: 0, charge: 0, crackFlash: 0, kite: { x0: 360, A: 100, P: 3, phi: 0 }, seedTag: 0 };
  world.holds.push(kite);
  const hero = createHero();
  hero.mode = 'GRIP';
  hero.holdId = kite.id;
  hero.theta = Math.PI / 2;
  hero.omega = 2;
  hero.x = kite.x + CFG.ARM_R;
  hero.y = kite.y;
  stepHero(hero, world, 'UP', false, 1);
  const release = hero.vx;
  kite.vx = 0;
  const swing = CFG.ARM_R * 2 * Math.cos(Math.PI / 2);
  assert.ok(Math.abs((release - swing) - 120) < 35, `release ${release}`);
});

test('rod overcharge window multiplies launch and strike happens at charge one', () => {
  const rod = rodHold();
  const { world, hero } = gripOn(rod);
  rod.charge = 0.8;
  hero.theta = 1;
  hero.omega = 5;
  const events = stepHero(hero, world, 'UP', false, 1);
  assert.ok(events.some((event) => event.type === 'overcharge'));

  const rod2 = rodHold();
  rod2.id = 'test-rod-2';
  rod2.charge = 0.995;
  const second = gripOn(rod2);
  const events2 = stepHero(second.hero, second.world, null, true, 2);
  assert.ok(events2.some((event) => event.type === 'strike'));
  assert.equal(second.hero.mode, 'SLIP');
  assert.equal(second.hero.vy, 400);
});
