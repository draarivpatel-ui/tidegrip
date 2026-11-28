import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { createHero, stepHero, placeHeroStanding } from '../src/sim/hero.js';
import { createWorld, getHold } from '../src/sim/world.js';

function isolatedWorld() {
  const hold = {
    id: 'target',
    type: 'rock',
    zone: 1,
    spine: true,
    spineIndex: 0,
    x: 360,
    y: 800,
    baseX: 360,
    baseY: 800,
    vx: 0,
    vy: 0,
    pad: 34,
    open: false,
    broken: false,
    chalkSteps: 0,
    charge: 0,
  };
  return { hold, world: { holds: [hold], rodHolds: [], cairns: [], spine: [hold] } };
}

function runBufferedAirborneTap(vy, gap) {
  const { hold, world } = isolatedWorld();
  const hero = createHero();
  hero.mode = 'AIR';
  hero.x = hold.x;
  hero.y = hold.y + CFG.ARM_R + hold.pad + gap;
  hero.vx = 0;
  hero.vy = vy;
  let catchEvents = null;
  let catchStep = null;
  for (let step = 1; step <= 8; step += 1) {
    const edge = step === 1 ? 'DOWN' : step === 2 ? 'UP' : null;
    const level = step === 1;
    const events = stepHero(hero, world, edge, level, step);
    if (events.some((event) => event.type === 'catch')) {
      catchEvents = events;
      catchStep = step;
      break;
    }
  }
  assert.ok(catchEvents, 'test setup did not catch the target hold');
  assert.ok(catchStep - 1 <= CFG.GRAB_BUFFER_STEPS, `catch outside press buffer at step ${catchStep}`);
  return { hero, events: catchEvents, catchStep };
}

test('buffered airborne tap released before reach ricochets at ricochet speed', () => {
  const { hero, events } = runBufferedAirborneTap(-800, 40);
  const types = events.map((event) => event.type);
  assert.ok(types.includes('catch'), `catch missing from ${types.join(',')}`);
  assert.ok(types.includes('ricochet'), `ricochet missing from ${types.join(',')}`);
  assert.equal(hero.mode, 'AIR');
  assert.equal(hero.holdId, null);
});

test('buffered airborne tap released before reach releases cleanly below ricochet speed', () => {
  const { hero, events } = runBufferedAirborneTap(-400, 20);
  const types = events.map((event) => event.type);
  assert.ok(types.includes('catch'), `catch missing from ${types.join(',')}`);
  assert.ok(types.includes('release'), `release missing from ${types.join(',')}`);
  assert.equal(types.includes('ricochet'), false);
  assert.equal(hero.mode, 'AIR');
  assert.equal(hero.holdId, null);
});

test('one released tap in the overlapping opening holds is consumed by its first catch', () => {
  const world = createWorld(20261128);
  const h0 = getHold(world, 'h0');
  const h1 = getHold(world, 'h1');
  assert.ok(Math.hypot(441 - h0.x, 1116 - h0.y) <= CFG.ARM_R + h0.pad);
  assert.ok(Math.hypot(441 - h1.x, 1116 - h1.y) <= CFG.ARM_R + h1.pad);
  const hero = createHero();
  hero.mode = 'AIR';
  hero.x = 441;
  hero.y = 1116;
  hero.vx = 0;
  hero.vy = 0;
  hero.lastDownStep = 0;

  const events = [];
  for (let step = 1; step <= 8; step += 1) {
    events.push(...stepHero(hero, world, null, false, step));
  }
  const catches = events.filter((event) => event.type === 'catch');
  const releases = events.filter((event) => event.type === 'release' || event.type === 'ricochet');
  assert.equal(catches.length, 1, `catches: ${catches.map((event) => event.holdId).join(',')}`);
  assert.equal(catches[0]?.holdId, 'h0');
  assert.equal(releases.length, 1, `releases: ${releases.map((event) => `${event.type}:${event.holdId}`).join(',')}`);
});

test('a hop catch consumes a late press so its UP cannot catch another hold on the next flight step', () => {
  const world = createWorld(1);
  world.holds.push({
    id: 'hop-buffer-probe',
    type: 'rock',
    zone: 1,
    spine: false,
    spineIndex: -1,
    x: 370,
    y: 1105,
    baseX: 370,
    baseY: 1105,
    vx: 0,
    vy: 0,
    pad: 34,
    open: false,
    broken: false,
    chalkSteps: 0,
    charge: 0,
  });
  const hero = createHero();
  placeHeroStanding(hero, world, world.cairns[0]);

  const events = [];
  for (let step = 1; step <= 16; step += 1) {
    const edge = step === 1 ? 'DOWN' : step === 2 ? 'UP' : step === 12 ? 'DOWN' : step === 13 ? 'UP' : null;
    const level = edge === 'DOWN';
    events.push(...stepHero(hero, world, edge, level, step).map((event) => ({ ...event, testStep: step })));
  }

  const catches = events.filter((event) => event.type === 'catch');
  assert.equal(catches.length, 1, `catches: ${catches.map((event) => `${event.holdId}@${event.testStep}`).join(',')}`);
  assert.equal(catches[0]?.holdId, 'h0');
  assert.equal(catches[0]?.testStep, 12);
  assert.equal(events.some((event) => event.type === 'catch' && event.holdId === 'hop-buffer-probe'), false);
});

test('a held opening catch consumes its press when released beside the overlapping next hold', () => {
  const world = createWorld(20261128);
  const h0 = getHold(world, 'h0');
  const h1 = getHold(world, 'h1');
  assert.ok(Math.hypot(441 - h0.x, 1116 - h0.y) <= CFG.ARM_R + h0.pad);
  assert.ok(Math.hypot(441 - h1.x, 1116 - h1.y) <= CFG.ARM_R + h1.pad);
  const hero = createHero();
  hero.mode = 'AIR';
  hero.x = 441;
  hero.y = 1116;
  hero.vx = 0;
  hero.vy = 0;

  const events = [];
  for (let step = 1; step <= 12; step += 1) {
    const edge = step === 1 ? 'DOWN' : step === 2 ? 'UP' : null;
    const level = step === 1;
    events.push(...stepHero(hero, world, edge, level, step).map((event) => ({ ...event, testStep: step })));
  }

  const catches = events.filter((event) => event.type === 'catch');
  const releases = events.filter((event) => event.type === 'release' || event.type === 'ricochet');
  assert.equal(catches.length, 1, `catches: ${catches.map((event) => `${event.holdId}@${event.testStep}`).join(',')}`);
  assert.equal(catches[0]?.holdId, 'h0');
  assert.equal(catches[0]?.testStep, 1);
  assert.equal(releases.length, 1, `releases: ${releases.map((event) => `${event.type}:${event.holdId}@${event.testStep}`).join(',')}`);
  assert.equal(releases[0]?.holdId, 'h0');
  assert.equal(releases[0]?.testStep, 2);
  assert.equal(events.some((event) => event.type === 'catch' && event.holdId === 'h1'), false);
});
