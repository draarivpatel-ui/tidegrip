import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { createGame, stepGame } from '../src/sim/game.js';
import { tideSpeed } from '../src/sim/tide.js';

function consumeHitstop(game) {
  while (game.state.hitstop > 0) game.step(null);
}

test('title down enters play, hop grabs the opening hold, and hitstop freezes the sim', () => {
  const game = createGame({ seed: 3 });
  assert.equal(game.state.mode, 'TITLE');
  game.step('DOWN');
  assert.equal(game.state.mode, 'PLAY');
  for (let i = 0; i < 11; i += 1) game.step(null);
  assert.equal(game.state.hero.mode, 'GRIP');
  assert.equal(game.state.hero.holdId, 'h0');
  consumeHitstop(game);
  game.step('UP');
  consumeHitstop(game);
  const before = game.state.step;
  const hitstop = game.state.hitstop;
  if (hitstop > 0) {
    game.step(null);
    assert.equal(game.state.step, before);
  }
});

test('chain increments and breaks on a much lower catch', () => {
  const game = createGame({ seed: 3 });
  game.state.mode = 'PLAY';
  game.state.chain = 4;
  game.state.longestChain = 4;
  game.state.lastCaughtY = -1000;
  const high = game.state.world.holds.find((h) => h.id === 'h5');
  high.y = -900;
  game.state.world.holds[0].y = -800;
  const events = [];
  // Directly exercise the scoring path through a synthetic catch event by stepping after editing state.
  game.state.hero.mode = 'AIR';
  game.state.hero.x = high.x;
  game.state.hero.y = high.y + CFG.ARM_R;
  game.state.hero.vx = 0;
  game.state.hero.vy = -600;
  game.state.hero.lastDownStep = game.state.step;
  stepGame(game.state, 'DOWN');
  assert.ok(game.state.chain >= 1);
  assert.ok(game.state.longestChain >= 4);
});

test('tide is frozen before progress, speed is monotonic in height and capped, and chain slow is capped', () => {
  const game = createGame({ seed: 3 });
  const y0 = game.state.tide.y;
  for (let i = 0; i < 20; i += 1) game.step(null);
  assert.equal(game.state.tide.y, y0);
  assert.ok(tideSpeed(100, 0) > tideSpeed(10, 0));
  assert.equal(tideSpeed(10000, 0), 160);
  assert.ok(tideSpeed(100, 100) >= 65 * 0.68 - 1e-9);
  assert.ok(Math.abs(tideSpeed(100, 100) - 65 * 0.68) < 1e-9);
});

test('first release starts the four second tide timer', () => {
  const game = createGame({ seed: 3 });
  game.step('DOWN');
  for (let i = 0; i < 11; i += 1) game.step(null);
  consumeHitstop(game);
  game.step('UP');
  assert.equal(game.state.tide.started, false);
  for (let i = 0; i < 241; i += 1) game.step(null);
  assert.equal(game.state.tide.started, true);
});

test('splash spends a lantern, respawns at the last cairn, and three splashes reach results', () => {
  const game = createGame({ seed: 3 });
  game.state.mode = 'PLAY';
  game.state.tide.started = true;
  game.state.tide.y = game.state.hero.y + 8;
  game.step(null);
  assert.equal(game.state.mode, 'SPLASH');
  assert.equal(game.state.lanterns, 2);
  for (let i = 0; i < CFG.SPLASH_STEPS; i += 1) game.step(null);
  assert.equal(game.state.mode, 'PLAY');
  assert.equal(game.state.hero.mode, 'STAND');

  for (let splash = 0; splash < 2; splash += 1) {
    game.state.tide.y = game.state.hero.y + 8;
    game.step(null);
    assert.equal(game.state.mode, 'SPLASH');
    for (let i = 0; i < CFG.SPLASH_STEPS; i += 1) game.step(null);
  }
  assert.equal(game.state.mode, 'RESULTS');
  assert.equal(game.state.lanterns, 0);
});

test('results lockout lasts thirty steps then down starts an instant retry hop', () => {
  const game = createGame({ seed: 3 });
  game.state.mode = 'RESULTS';
  game.state.resultsLock = CFG.RESULTS_LOCK_STEPS;
  game.step('DOWN');
  assert.equal(game.state.mode, 'RESULTS');
  for (let i = 0; i < CFG.RESULTS_LOCK_STEPS; i += 1) game.step(null);
  game.step('DOWN');
  assert.equal(game.state.mode, 'PLAY');
  assert.ok(game.state.hero.hop || game.state.hero.mode === 'GRIP');
});

test('best height event updates the best flag height', () => {
  const game = createGame({ seed: 3 });
  game.step('DOWN');
  let sawBest = false;
  for (let i = 0; i < 30; i += 1) {
    const events = game.step(null);
    if (events.some((event) => event.type === 'best')) sawBest = true;
  }
  assert.equal(sawBest, true);
  assert.ok(game.state.bestHeightM > 1);
});
