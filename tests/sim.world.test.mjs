import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG, zoneDef } from '../src/config.js';
import { createWorld, ensureWorld, validateWorldSpacing, heightForY } from '../src/sim/world.js';

const TARGET_Y = CFG.START_Y - 2000 * CFG.PX_PER_M;

function spacingFast(world) {
  const grid = new Map();
  for (const hold of world.holds) {
    const x = hold.baseX ?? hold.x;
    const y = hold.baseY ?? hold.y;
    const cx = Math.floor(x / 120);
    const cy = Math.floor(y / 120);
    for (let ix = cx - 1; ix <= cx + 1; ix += 1) {
      for (let iy = cy - 1; iy <= cy + 1; iy += 1) {
        for (const other of grid.get(`${ix},${iy}`) ?? []) {
          if (Math.hypot((other.baseX ?? other.x) - x, (other.baseY ?? other.y) - y) < 120 - 1e-9) return false;
        }
      }
    }
    const key = `${cx},${cy}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(hold);
  }
  return true;
}

test('same seed gives identical hold lists', () => {
  const a = createWorld(42);
  const b = createWorld(42);
  ensureWorld(a, -6000);
  ensureWorld(b, -6000);
  const sig = (world) => world.holds.map((h) => [h.id, h.type, h.zone, h.spineIndex, h.baseX, h.baseY, h.kite?.A, h.kite?.P, h.kite?.phi]);
  assert.deepEqual(sig(a), sig(b));
});

test('opening holds are exactly placed and use the opening pad', () => {
  const world = createWorld(1);
  const expected = [
    ['h0', 360, 1000, CFG.CATCH_PAD],
    ['h1', 570, 1010, CFG.OPEN_PAD],
    ['h2', 150, 1010, CFG.OPEN_PAD],
    ['h3', 500, 840, CFG.OPEN_PAD],
    ['h4', 220, 840, CFG.OPEN_PAD],
    ['h5', 360, 720, CFG.OPEN_PAD],
  ];
  assert.deepEqual(world.holds.slice(0, 6).map((h) => [h.id, h.x, h.y, h.pad]), expected);
});

test('200 seeds satisfy spine reach, bounds, spacing, zone mix, and teaching placement', () => {
  const aggregate = Object.fromEntries([1, 2, 3, 4, 5].map((z) => [z, { rock: 0, chalk: 0, kite: 0, rod: 0, total: 0 }]));
  for (let seed = 1; seed <= 200; seed += 1) {
    const world = createWorld(seed);
    ensureWorld(world, TARGET_Y);
    assert.equal(spacingFast(world), true, `spacing seed ${seed}`);
    for (let i = 1; i < world.spine.length; i += 1) {
      const a = world.spine[i - 1];
      const b = world.spine[i];
      if (a.spineIndex < 5) continue;
      const dy = a.baseY - b.baseY;
      const dx = Math.abs(a.baseX - b.baseX);
      assert.ok(dy <= 300 + 1e-9, `dy seed ${seed} ${a.id}->${b.id}`);
      assert.ok(dx <= 300 + 1e-9, `dx seed ${seed} ${a.id}->${b.id}`);
      if (b.zone <= 2) assert.ok(dy <= 240 + 1e-9, `quick dy seed ${seed}`);
      assert.ok(b.baseX >= 110 - 1e-9 && b.baseX <= 610 + 1e-9, `x bounds seed ${seed}`);
    }
    for (const hold of world.holds) {
      if (hold.open) continue;
      const counts = aggregate[hold.zone];
      counts[hold.type] += 1;
      counts.total += 1;
    }
    for (const [zone, type] of [[2, 'chalk'], [3, 'kite'], [4, 'rod']]) {
      const cairn = world.cairns.find((entry) => entry.zone === zone);
      const first = world.holds.filter((hold) => hold.zone === zone && hold.type === type)[0];
      assert.ok(first, `first ${type} seed ${seed}`);
      assert.ok(first.baseY < cairn.surfaceY, `${type} above cairn seed ${seed}`);
      assert.ok(Math.abs(first.baseX - cairn.x) < 160, `${type} near cairn seed ${seed}`);
    }
  }
  for (let zone = 1; zone <= 5; zone += 1) {
    const counts = aggregate[zone];
    const def = zoneDef(zone);
    for (const type of ['rock', 'chalk', 'kite', 'rod']) {
      const share = counts[type] / counts.total;
      assert.ok(Math.abs(share - def[type]) <= 0.08, `zone ${zone} ${type} share ${share}`);
    }
  }
});
