import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { createGame } from '../src/sim/game.js';
import { createExpertBot, createMediocreBot, driveGameWithBot } from '../src/sim/bots.js';

function driveLevel(game, level, frames, state = { level: false }) {
  const events = [];
  for (let i = 0; i < frames; i += 1) {
    let edge = null;
    if (game.state.hitstop === 0 && level !== state.level) {
      edge = level ? 'DOWN' : 'UP';
      state.level = level;
    }
    events.push(...game.step(edge));
    if (game.state.mode === 'RESULTS') break;
  }
  return events;
}

function openingRun(releaseSteps, tap = false) {
  const game = createGame({ seed: 7 });
  const input = { level: false };
  const events = [];
  const drive = (level, frames) => events.push(...driveLevel(game, level, frames, input));
  drive(true, 2);
  let guard = 0;
  while (!(game.state.hero.mode === 'GRIP' && game.state.hero.holdId === 'h0') && guard < 80) {
    drive(true, 1);
    guard += 1;
  }
  while (game.state.hitstop > 0) drive(true, 1);
  drive(true, releaseSteps);
  drive(false, 2);
  if (tap) {
    drive(true, 4);
    drive(false, 1);
  } else {
    drive(true, 1);
  }
  for (let i = 0; i < 360; i += 1) {
    drive(true, 1);
    if (tap && events.some((event) => event.type === 'catch' && event.holdId && event.holdId !== 'h0')) {
      return { caught: true, holdId: events.find((event) => event.type === 'catch' && event.holdId !== 'h0')?.holdId, stand: false, tideMoved: game.state.tide.started };
    }
    if (!tap && game.state.hero.mode === 'GRIP' && game.state.hero.holdId !== 'h0') {
      return { caught: true, holdId: game.state.hero.holdId, stand: false, tideMoved: game.state.tide.started };
    }
    if (game.state.hero.mode === 'STAND') {
      return { caught: false, holdId: null, stand: true, tideMoved: game.state.tide.started };
    }
  }
  return { caught: false, holdId: null, stand: game.state.hero.mode === 'STAND', tideMoved: game.state.tide.started };
}


test('opening release sweep catches at least 80 percent and misses land safely', () => {
  let catches = 0;
  const counts = {};
  for (let releaseSteps = 1; releaseSteps <= 120; releaseSteps += 1) {
    const result = openingRun(releaseSteps, false);
    if (result.caught) {
      catches += 1;
      counts[result.holdId] = (counts[result.holdId] ?? 0) + 1;
    } else {
      assert.equal(result.stand, true, `release ${releaseSteps} did not land standing`);
      assert.equal(result.tideMoved, false, `release ${releaseSteps} moved the tide on a miss`);
    }
  }
  assert.ok(catches / 120 >= 0.8, `opening catch rate ${catches / 120}`);
  assert.ok(Object.keys(counts).length >= 2, 'opening catches spread across the ring');
});

test('opening tap input catches through the grab buffer', () => {
  const result = openingRun(24, true);
  assert.equal(result.caught, true);
});

test('press hold 0.8 seconds then release catches within three seconds', () => {
  const start = Date.now();
  const result = openingRun(48, false);
  assert.equal(result.caught, true);
  assert.ok(Date.now() - start < 3000);
});

test('holding forever never splashes', () => {
  const game = createGame({ seed: 7 });
  const input = { level: false };
  driveLevel(game, true, 60 * 12, input);
  assert.equal(game.state.stats.splashes, 0);
  assert.notEqual(game.state.mode, 'SPLASH');
});

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  if (sorted.length % 2) return sorted[Math.floor(middle)];
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

function runMediocreGate(botSeeds, gameSeedForBot) {
  const zone2Times = [];
  const zone3Times = [];
  let zone4Count = 0;
  for (const botSeed of botSeeds) {
    const game = createGame({ seed: gameSeedForBot(botSeed) });
    const events = driveGameWithBot(game, createMediocreBot(botSeed), 24000);
    zone2Times.push(events.find((event) => event.type === 'zone' && event.zone >= 2)?.step ?? Infinity);
    zone3Times.push(events.find((event) => event.type === 'zone' && event.zone >= 3)?.step ?? Infinity);
    if (game.state.highestZone >= 4 || events.some((event) => event.type === 'zone' && event.zone >= 4)) zone4Count += 1;
  }
  return {
    z2Median: median(zone2Times),
    z3Median: median(zone3Times),
    zone4Count,
    runs: botSeeds.length,
  };
}

function assertMediocreGates(metrics, label) {
  assert.ok(metrics.z2Median <= 45 * 60, `${label} median zone 2 time ${metrics.z2Median / 60}s`);
  assert.ok(metrics.z3Median <= 110 * 60, `${label} median zone 3 time ${metrics.z3Median / 60}s`);
  assert.ok(metrics.zone4Count >= Math.ceil(metrics.runs * 0.6), `${label} zone 4 count ${metrics.zone4Count}/${metrics.runs}`);
}

function seedRange(first, last) {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

test('mediocre bot meets the spec zone pacing gates on 100 seeds', () => {
  assertMediocreGates(runMediocreGate(seedRange(1, 100), (seed) => seed), 'training seeds');
});

test('mediocre bot meets the spec zone pacing gates on the shipped default world', () => {
  assertMediocreGates(runMediocreGate(seedRange(1, 80), () => 20261128), 'shipped default world');
});

test('expert planner reaches 500 metres without splashing on at least 90 percent of 50 seeds', () => {
  let successes = 0;
  const heights = [];
  for (let seed = 1; seed <= 50; seed += 1) {
    const game = createGame({ seed });
    const bot = createExpertBot();
    let level = false;
    for (let i = 0; i < 12000 && game.state.heightM < 500 && game.state.mode !== 'RESULTS'; i += 1) {
      const desired = Boolean(bot.decide(game));
      let edge = null;
      if (game.state.hitstop === 0 && desired !== level) {
        edge = desired ? 'DOWN' : 'UP';
        level = desired;
      }
      game.step(edge);
    }
    heights.push(Math.round(game.state.heightM));
    if (game.state.heightM >= 500 && game.state.stats.splashes === 0) successes += 1;
  }
  assert.ok(successes >= 45, `expert successes ${successes}/50 heights ${heights.join(',')}`);
});
