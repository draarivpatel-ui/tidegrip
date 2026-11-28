import { createGame } from '../src/sim/game.js';
import { createExpertBot, createMediocreBot, driveGameWithBot } from '../src/sim/bots.js';

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  if (sorted.length % 2) return sorted[Math.floor(middle)];
  return (sorted[middle - 1] + sorted[middle]) / 2;
}

function seedRange(first, last) {
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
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
    z2MedianSeconds: median(zone2Times) / 60,
    z3MedianSeconds: median(zone3Times) / 60,
    zone4Count,
    runs: botSeeds.length,
  };
}

function runExpertGate() {
  let successes = 0;
  const time100 = [];
  const time500 = [];
  const heights = [];
  for (let seed = 1; seed <= 50; seed += 1) {
    const game = createGame({ seed });
    const bot = createExpertBot();
    let level = false;
    let reached100 = Infinity;
    let reached500 = Infinity;
    for (let i = 0; i < 12000 && game.state.heightM < 500 && game.state.mode !== 'RESULTS'; i += 1) {
      const desired = Boolean(bot.decide(game));
      let edge = null;
      if (game.state.hitstop === 0 && desired !== level) {
        edge = desired ? 'DOWN' : 'UP';
        level = desired;
      }
      game.step(edge);
      if (reached100 === Infinity && game.state.heightM >= 100) reached100 = game.state.step;
      if (reached500 === Infinity && game.state.heightM >= 500) reached500 = game.state.step;
    }
    time100.push(reached100);
    time500.push(reached500);
    heights.push(Math.round(game.state.heightM));
    if (game.state.heightM >= 500 && game.state.stats.splashes === 0) successes += 1;
  }
  return {
    successes,
    runs: 50,
    median100Seconds: median(time100) / 60,
    median500Seconds: median(time500) / 60,
    heights,
  };
}

const mediocre100 = runMediocreGate(seedRange(1, 100), (seed) => seed);
const mediocreDefault = runMediocreGate(seedRange(1, 80), () => 20261128);
const expert50 = runExpertGate();
console.log(JSON.stringify({ mediocre100, mediocreDefault, expert50 }, null, 2));
