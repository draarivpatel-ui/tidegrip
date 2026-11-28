import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/sim/game.js';
import { randomInt } from '../src/sim/rng.js';

const MODES = new Set(['TITLE', 'PLAY', 'SPLASH', 'RESULTS']);
const HERO_MODES = new Set(['STAND', 'GRIP', 'AIR', 'SLIP']);

function finiteHero(hero) {
  return [hero.x, hero.y, hero.px, hero.py, hero.vx, hero.vy, hero.theta, hero.omega].every(Number.isFinite);
}

test('50 seeded fuzz runs stay finite and valid for 30000 steps', () => {
  for (let seed = 1; seed <= 50; seed += 1) {
    const rng = { state: seed * 1013904223 + 1 };
    const game = createGame({ seed });
    let level = false;
    let remaining = 0;
    let previousTideY = game.state.tide.y;
    for (let i = 0; i < 30000 && game.state.mode !== 'RESULTS'; i += 1) {
      if (remaining <= 0) {
        level = randomInt(rng, 0, 100) < 68;
        remaining = level ? randomInt(rng, 1, 150) : randomInt(rng, 1, 42);
      }
      remaining -= 1;
      const wasPlaying = game.state.mode === 'PLAY' && game.state.hitstop === 0;
      const tideStarted = game.state.tide.started;
      const events = game.step(level ? (level !== game.state.simLevel ? 'DOWN' : null) : (level !== game.state.simLevel ? 'UP' : null));
      assert.ok(events.every((event) => event && typeof event.type === 'string'));
      assert.ok(MODES.has(game.state.mode), `bad mode ${game.state.mode}`);
      assert.ok(HERO_MODES.has(game.state.hero.mode), `bad hero mode ${game.state.hero.mode}`);
      assert.equal(finiteHero(game.state.hero), true, `nonfinite hero seed ${seed} step ${i}`);
      assert.ok(Number.isFinite(game.state.tide.y), `nonfinite tide seed ${seed}`);
      assert.ok(Number.isFinite(game.state.score) && Number.isFinite(game.state.heightM), `nonfinite score seed ${seed}`);
      if (wasPlaying && tideStarted && game.state.mode === 'PLAY') {
        assert.ok(game.state.tide.y < previousTideY + 1e-9, `tide did not rise seed ${seed} step ${i}`);
      }
      previousTideY = game.state.tide.y;
    }
    for (const hold of game.state.world.holds) {
      assert.ok(Number.isFinite(hold.x) && Number.isFinite(hold.y), `nonfinite hold ${hold.id}`);
    }
  }
});

test('releasing then giving no input reaches splash or results within forty seconds', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const game = createGame({ seed });
    game.step('DOWN');
    for (let i = 0; i < 30; i += 1) game.step(null);
    while (game.state.hitstop > 0) game.step(null);
    game.step('UP');
    let terminal = false;
    for (let i = 0; i < 2400; i += 1) {
      game.step(null);
      if (game.state.mode === 'SPLASH' || game.state.mode === 'RESULTS') {
        terminal = true;
        break;
      }
    }
    assert.equal(terminal, true, `seed ${seed} did not terminate`);
  }
});
