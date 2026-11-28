export const CFG = Object.freeze({
  STEP: 1 / 60,
  W: 720,
  H: 1280,
  PX_PER_M: 64,
  ARM_R: 108,
  G_SWING: 2400,
  PUMP: 14,
  THETA_SOFT: 1.9,
  OVER_DAMP: 10,
  DAMP: 0.15,
  THETA_HARD: 2.6,
  OMEGA_MAX_CATCH: 9,
  START_KICK: 1.2,
  HOP_OMEGA: 3.2,
  HOP_STEPS: 11,
  G_FLIGHT: 2000,
  TERMINAL_VY: 1600,
  LAUNCH_GAIN: 1.2,
  LAUNCH_KICK: 60,
  UP_BIAS: 100,
  V_MAX: 1900,
  CATCH_PAD: 34,
  OPEN_PAD: 60,
  GRAB_BUFFER_STEPS: 6,
  COYOTE_STEPS: 5,
  REGRAB_LOCK_STEPS: 30,
  KICK_BASE: 450,
  KICK_FRAC: 0.5,
  CATCH_UP_W: 1.5,
  TAP_STEPS: 8,
  RICOCHET_MIN_SPEED: 500,
  RICOCHET_KEEP: 1,
  RICOCHET_UP: 150,
  SNAP_FRACTION: 0.88,
  SNAP_MULT: 1.15,
  WALL_RESTITUTION: 0.45,
  WALL_LEFT: 40,
  WALL_RIGHT: 680,
  START_Y: 1264,
  BEACH_TOP: 1300,
  BODY_RADIUS: 18,
  FOOT_DROP: 36,
  CHALK_CRACK_STEPS: 54,
  CHALK_BREAK_STEPS: 78,
  ROD_CHARGE_STEPS: 96,
  ROD_OVERCHARGE_MIN: 0.78,
  RESULTS_LOCK_STEPS: 30,
  SPLASH_STEPS: 54,
});

export const ZONE_BOUNDARIES_M = Object.freeze([40, 100, 170, 260]);

export const ZONES = Object.freeze([
  Object.freeze({
    id: 1,
    name: 'Sea Cliff',
    minM: 0,
    rock: 1,
    chalk: 0,
    kite: 0,
    rod: 0,
    spineDy: [150, 220],
    spineDx: [60, 240],
  }),
  Object.freeze({
    id: 2,
    name: 'Chalk Band',
    minM: 40,
    rock: 0.55,
    chalk: 0.45,
    kite: 0,
    rod: 0,
    spineDy: [170, 240],
    spineDx: [80, 280],
  }),
  Object.freeze({
    id: 3,
    name: 'Kite Line',
    minM: 100,
    rock: 0.45,
    chalk: 0.20,
    kite: 0.35,
    rod: 0,
    spineDy: [180, 270],
    spineDx: [80, 300],
  }),
  Object.freeze({
    id: 4,
    name: 'Storm Crown',
    minM: 170,
    rock: 0.40,
    chalk: 0.15,
    kite: 0.15,
    rod: 0.30,
    spineDy: [190, 300],
    spineDx: [80, 300],
  }),
  Object.freeze({
    id: 5,
    name: 'Night Ascent',
    minM: 260,
    rock: 0.35,
    chalk: 0.25,
    kite: 0.20,
    rod: 0.20,
    spineDy: [200, 300],
    spineDx: [80, 300],
  }),
]);

export function zoneForHeight(heightM) {
  if (heightM >= 260) return 5;
  if (heightM >= 170) return 4;
  if (heightM >= 100) return 3;
  if (heightM >= 40) return 2;
  return 1;
}

export function zoneDef(zone) {
  return ZONES[Math.max(1, Math.min(5, zone)) - 1];
}

export function boundaryYForZone(zone) {
  const boundaryM = ZONE_BOUNDARIES_M[zone - 2];
  return CFG.START_Y - boundaryM * CFG.PX_PER_M;
}
