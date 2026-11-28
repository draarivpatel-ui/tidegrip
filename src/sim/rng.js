export function normalizeSeed(seed) {
  const n = Number(seed);
  if (!Number.isFinite(n)) return 1;
  return (n >>> 0) || 1;
}

export function nextRandom(state) {
  let t = (state + 0x6D2B79F5) >>> 0;
  let r = t;
  r = Math.imul(r ^ (r >>> 15), r | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  const value = ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  return { state: t, value };
}

export function random01(rng) {
  const next = nextRandom(rng.state >>> 0);
  rng.state = next.state;
  return next.value;
}

export function randomRange(rng, min, max) {
  return min + (max - min) * random01(rng);
}

export function randomInt(rng, min, max) {
  return Math.floor(randomRange(rng, min, max + 1));
}

export function chooseWeighted(rng, entries) {
  const total = entries.reduce((sum, entry) => sum + entry[1], 0);
  let roll = random01(rng) * total;
  for (const entry of entries) {
    roll -= entry[1];
    if (roll <= 0) return entry[0];
  }
  return entries[entries.length - 1][0];
}

export function cloneRng(rng) {
  return { state: rng.state >>> 0 };
}
