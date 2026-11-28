import { CFG, ZONE_BOUNDARIES_M, zoneDef, zoneForHeight } from '../config.js';
import { makeHold, updateKiteHold } from './holds.js';
import { normalizeSeed, random01, randomRange, chooseWeighted } from './rng.js';

export function heightForY(y) {
  return (CFG.START_Y - y) / CFG.PX_PER_M;
}

export function zoneForY(y) {
  return zoneForHeight(heightForY(y));
}

function addHold(world, fields) {
  const hold = makeHold({ ...fields, id: fields.id ?? `h${world.nextHoldId}` });
  if (!fields.id) world.nextHoldId += 1;
  world.holds.push(hold);
  addSpatial(world, hold);
  if (hold.type === 'kite') world.kiteHolds.push(hold);
  if (hold.type === 'rod') world.rodHolds.push(hold);
  if (!hold.open) {
    const counts = world.typeCounts[hold.zone] ??= { rock: 0, chalk: 0, kite: 0, rod: 0, total: 0 };
    counts[hold.type] += 1;
    counts.total += 1;
  }
  return hold;
}

function openingHold(id, x, y, pad, spineIndex) {
  return {
    id,
    x,
    y,
    type: 'rock',
    zone: 1,
    spine: true,
    spineIndex,
    pad,
    open: spineIndex >= 1 && spineIndex <= 5,
  };
}

function distanceBase(a, b) {
  const ax = a.baseX ?? a.x;
  const ay = a.baseY ?? a.y;
  const bx = b.baseX ?? b.x;
  const by = b.baseY ?? b.y;
  return Math.hypot(ax - bx, ay - by);
}

function spatialKey(x, y) {
  return `${Math.floor(x / 120)},${Math.floor(y / 120)}`;
}

function addSpatial(world, hold) {
  const key = spatialKey(hold.baseX ?? hold.x, hold.baseY ?? hold.y);
  if (!world.spatial.has(key)) world.spatial.set(key, []);
  world.spatial.get(key).push(hold);
}

function removeSpatial(world, hold) {
  const key = spatialKey(hold.baseX ?? hold.x, hold.baseY ?? hold.y);
  const bucket = world.spatial.get(key);
  if (!bucket) return;
  const index = bucket.indexOf(hold);
  if (index >= 0) bucket.splice(index, 1);
  if (!bucket.length) world.spatial.delete(key);
}

function nearbyHolds(world, x, y) {
  const cx = Math.floor(x / 120);
  const cy = Math.floor(y / 120);
  const out = [];
  for (let ix = cx - 1; ix <= cx + 1; ix += 1) {
    for (let iy = cy - 1; iy <= cy + 1; iy += 1) {
      const bucket = world.spatial.get(`${ix},${iy}`);
      if (bucket) out.push(...bucket);
    }
  }
  return out;
}

function hasSpacing(world, x, y, gap = 120) {
  for (const hold of nearbyHolds(world, x, y)) {
    const hx = hold.baseX ?? hold.x;
    const hy = hold.baseY ?? hold.y;
    if (Math.hypot(hx - x, hy - y) < gap - 1e-9) {
      return false;
    }
  }
  return true;
}

function selectType(world, zone, preferRock = false) {
  const def = zoneDef(zone);
  if (preferRock) return 'rock';
  return chooseWeighted(world.rng, [
    ['rock', def.rock],
    ['chalk', def.chalk],
    ['kite', def.kite],
    ['rod', def.rod],
  ]);
}

function decorateHoldForType(world, hold, firstSpecial = false) {
  if (hold.type === 'kite') {
    let A = firstSpecial ? 120 : randomRange(world.rng, 120, 220);
    const P = firstSpecial ? 3.6 : randomRange(world.rng, 2.4, 3.6);
    const maxA = Math.max(40, Math.min(hold.baseX - 110, 610 - hold.baseX));
    A = Math.min(A, maxA);
    hold.kite = {
      x0: hold.baseX,
      A,
      P,
      phi: randomRange(world.rng, 0, Math.PI * 2),
    };
  }
}

function countTypes(world, zone) {
  return { ...(world.typeCounts[zone] ?? { rock: 0, chalk: 0, kite: 0, rod: 0, total: 0 }) };
}

function chooseBalancedType(world, zone) {
  const def = zoneDef(zone);
  const counts = countTypes(world, zone);
  if (counts.total < 8) return selectType(world, zone);
  let bestType = 'rock';
  let bestDeficit = -Infinity;
  for (const type of ['rock', 'chalk', 'kite', 'rod']) {
    const target = def[type];
    if (target <= 0) continue;
    const actual = counts[type] / counts.total;
    const deficit = target - actual + random01(world.rng) * 0.03;
    if (deficit > bestDeficit) {
      bestDeficit = deficit;
      bestType = type;
    }
  }
  return bestType;
}

function insertBoundaryCairn(world, zone, x, boundaryY) {
  if (world.cairns.some((cairn) => cairn.zone === zone)) return null;
  const cairn = {
    id: `cairn-${zone}`,
    zone,
    x,
    y: boundaryY,
    surfaceY: boundaryY,
    width: 150,
  };
  world.cairns.push(cairn);
  return cairn;
}

// This helper is kept small and explicit because upward world coordinates are negative.
function boundaryCrossedByStep(prevY, newY) {
  for (let i = 0; i < ZONE_BOUNDARIES_M.length; i += 1) {
    const boundaryM = ZONE_BOUNDARIES_M[i];
    const y = CFG.START_Y - boundaryM * CFG.PX_PER_M;
    if (prevY > y && newY <= y) {
      return { zone: i + 2, y };
    }
  }
  return null;
}

function generateSpineStep(world) {
  const prev = world.lastSpine;
  const proposedZone = zoneForY(prev.y - 190);
  const def = zoneDef(proposedZone);
  let dy = randomRange(world.rng, def.spineDy[0], def.spineDy[1]);
  let dx = randomRange(world.rng, def.spineDx[0], def.spineDx[1]);
  world.sidePreference = world.sidePreference ?? (random01(world.rng) < 0.5 ? -1 : 1);
  if (random01(world.rng) < 0.3) world.sidePreference *= -1;
  let side = world.sidePreference;
  let x = prev.baseX + side * dx;
  if (x < 110 || x > 610) {
    side *= -1;
    x = prev.baseX + side * dx;
  }
  x = Math.max(110, Math.min(610, x));
  dx = Math.abs(x - prev.baseX);
  let y = prev.baseY - dy;

  const crossing = boundaryCrossedByStep(prev.baseY, y);
  let forcedType = null;
  if (crossing) {
    insertBoundaryCairn(world, crossing.zone, x, crossing.y);
    const maxBoundaryDy = crossing.zone <= 2 ? 240 : 300;
    y = Math.max(crossing.y - 160, prev.baseY - maxBoundaryDy);
    if (crossing.zone === 2 && !world.flags.firstChalk) {
      forcedType = 'chalk';
      world.flags.firstChalk = true;
    } else if (crossing.zone === 3 && !world.flags.firstKite) {
      forcedType = 'kite';
      world.flags.firstKite = true;
    } else if (crossing.zone === 4 && !world.flags.firstRod) {
      forcedType = 'rod';
      world.flags.firstRod = true;
    }
  }

  const zone = zoneForY(y);
  let type = forcedType ?? chooseBalancedType(world, zone);
  if (zone === 1) type = 'rock';
  if (type === 'rod' && zone < 4) type = 'rock';
  if (type === 'kite' && zone < 3) type = 'rock';

  const conflicts = nearbyHolds(world, x, y).filter((existing) => (
    !existing.spine && Math.hypot((existing.baseX ?? existing.x) - x, (existing.baseY ?? existing.y) - y) < 120
  ));
  for (const existing of conflicts) {
    const index = world.holds.indexOf(existing);
    if (index >= 0) world.holds.splice(index, 1);
    removeSpatial(world, existing);
    const counts = world.typeCounts[existing.zone];
    if (counts && !existing.open) {
      counts[existing.type] -= 1;
      counts.total -= 1;
    }
  }

  const index = world.nextSpineIndex;
  const hold = addHold(world, {
    x,
    y,
    type,
    zone,
    spine: true,
    spineIndex: index,
    pad: CFG.CATCH_PAD,
  });
  decorateHoldForType(world, hold, Boolean(forcedType));
  world.spine.push(hold);
  world.nextSpineIndex += 1;
  world.lastSpine = hold;

  if (type === 'kite') {
    const safetyY = prev.baseY - Math.min(260, Math.max(170, dy - 20));
    const safetyX = Math.max(110, Math.min(610, prev.baseX - side * Math.max(130, dx * 0.75)));
    if (safetyY < y + 300 && hasSpacing(world, safetyX, safetyY)) {
      addHold(world, {
        x: safetyX,
        y: safetyY,
        type: 'rock',
        zone,
        spine: false,
        spineIndex: -1,
      });
    }
  }

  generateBranches(world, prev, hold, zone);

  if (type === 'rod' && forcedType) {
    for (const offset of [-150, 150]) {
      const rx = Math.max(110, Math.min(610, x + offset));
      if (hasSpacing(world, rx, y + 8)) {
        addHold(world, { x: rx, y: y + 8, type: 'rock', zone, spine: false });
      }
    }
  }
  return hold;
}

function generateBranches(world, prev, current, zone) {
  const count = 1 + Math.floor(random01(world.rng) * 3);
  for (let i = 0; i < count; i += 1) {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const highReward = random01(world.rng) < 0.22;
      const side = random01(world.rng) < 0.5 ? -1 : 1;
      const x = Math.max(110, Math.min(610, current.baseX + side * randomRange(world.rng, 125, 260)));
      let y;
      if (highReward) {
        y = prev.baseY - randomRange(world.rng, 300, 430);
      } else {
        y = current.baseY + randomRange(world.rng, -80, 150);
      }
      if (!hasSpacing(world, x, y)) continue;
      let type = chooseBalancedType(world, zoneForY(y));
      if (zoneForY(y) === 1) type = 'rock';
      if ((type === 'kite' && zoneForY(y) < 3) || (type === 'rod' && zoneForY(y) < 4)) type = 'rock';
      if ((type === 'chalk' && !world.flags.firstChalk) || (type === 'kite' && !world.flags.firstKite) || (type === 'rod' && !world.flags.firstRod)) type = 'rock';
      const branch = addHold(world, {
        x,
        y,
        type,
        zone: zoneForY(y),
        spine: false,
      });
      decorateHoldForType(world, branch, false);
      break;
    }
  }
}

export function createWorld(seed = 1) {
  const normalized = normalizeSeed(seed);
  const world = {
    seed: normalized,
    rng: { state: normalized },
    timeStep: 0,
    nextHoldId: 6,
    nextSpineIndex: 6,
    sidePreference: null,
    holds: [],
    spatial: new Map(),
    typeCounts: {},
    kiteHolds: [],
    rodHolds: [],
    spine: [],
    cairns: [{
      id: 'beach',
      zone: 1,
      x: 360,
      y: CFG.BEACH_TOP,
      surfaceY: CFG.BEACH_TOP,
      width: 720,
    }],
    flags: {
      firstChalk: false,
      firstKite: false,
      firstRod: false,
    },
    lastSpine: null,
  };

  const opening = [
    openingHold('h0', 360, 1000, CFG.CATCH_PAD, 0),
    openingHold('h1', 570, 1010, CFG.OPEN_PAD, 1),
    openingHold('h2', 150, 1010, CFG.OPEN_PAD, 2),
    openingHold('h3', 500, 840, CFG.OPEN_PAD, 3),
    openingHold('h4', 220, 840, CFG.OPEN_PAD, 4),
    openingHold('h5', 360, 720, CFG.OPEN_PAD, 5),
  ];
  for (const fields of opening) {
    const hold = addHold(world, fields);
    world.spine.push(hold);
  }
  world.nextHoldId = 6;
  world.lastSpine = world.spine[world.spine.length - 1];
  return world;
}

export function ensureWorld(world, targetY) {
  let guard = 0;
  while (world.lastSpine.baseY > targetY && guard < 10000) {
    generateSpineStep(world);
    guard += 1;
  }
  if (guard >= 10000) {
    throw new Error('world generation did not converge');
  }
  return world;
}

export function updateWorldMotion(world, timeStep) {
  world.timeStep = timeStep;
  const seconds = timeStep / 60;
  for (const hold of world.kiteHolds) {
    if (hold.kite && !hold.broken) updateKiteHold(hold, seconds);
  }
}

export function getHold(world, id) {
  return world.holds.find((hold) => hold.id === id) ?? null;
}

export function holds(world) {
  return world.holds;
}

export function nearestHold(world, x, y, predicate = null) {
  let best = null;
  let bestD = Infinity;
  for (const hold of world.holds) {
    if (hold.broken) continue;
    if (predicate && !predicate(hold)) continue;
    const d = Math.hypot(hold.x - x, hold.y - y);
    if (d < bestD) {
      bestD = d;
      best = hold;
    }
  }
  return { hold: best, distance: bestD };
}

export function standTargetForCairn(world, cairn) {
  if (!cairn || cairn.id === 'beach') return getHold(world, 'h0');
  let best = null;
  let bestScore = Infinity;
  for (const hold of world.holds) {
    if (hold.broken) continue;
    const dy = cairn.surfaceY - hold.y;
    if (dy < 80 || dy > 320) continue;
    const dx = Math.abs(hold.x - cairn.x);
    if (dx > 240) continue;
    const score = dy + dx * 0.7 + (hold.spine ? -30 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = hold;
    }
  }
  return best ?? nearestHold(world, cairn.x, cairn.surfaceY - 180, (hold) => hold.y < cairn.surfaceY).hold;
}

export function activeCairnForHeight(world, heightM) {
  let current = world.cairns[0];
  for (const cairn of world.cairns) {
    if (cairn.id !== 'beach' && heightM + 1e-9 >= (CFG.START_Y - cairn.surfaceY) / CFG.PX_PER_M) {
      current = cairn;
    }
  }
  return current;
}

export function cairnForZone(world, zone) {
  return world.cairns.find((cairn) => cairn.zone === zone) ?? world.cairns[0];
}

export function validateWorldSpacing(world) {
  const violations = [];
  for (let i = 0; i < world.holds.length; i += 1) {
    for (let j = i + 1; j < world.holds.length; j += 1) {
      const d = distanceBase(world.holds[i], world.holds[j]);
      if (d < 120 - 1e-9) violations.push([world.holds[i].id, world.holds[j].id, d]);
    }
  }
  return violations;
}
