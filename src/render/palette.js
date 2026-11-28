export const ZONE_PALETTES = Object.freeze([
  Object.freeze({
    skyTop: '#F3B38A', skyHorizon: '#F6D9B8', sun: '#FFF1D6', farRock: '#5E6B73', midRock: '#3E4A52', wall: '#2B3339', strata: '#3A444B', sea: '#1F5560', foam: '#E9F1EC', hud: '#1B2126', hudInverse: '#FFF4E0',
  }),
  Object.freeze({
    skyTop: '#EE9B7C', skyHorizon: '#F4C7A1', sun: '#FFE2BC', farRock: '#6A6670', midRock: '#4A4650', wall: '#34323A', strata: '#46434C', sea: '#245560', foam: '#F3EEE6', hud: '#1B2126', hudInverse: '#FFF4E0',
  }),
  Object.freeze({
    skyTop: '#7FA3B5', skyHorizon: '#E8C9A0', sun: '#FFE9C7', farRock: '#4E6470', midRock: '#38505A', wall: '#283A42', strata: '#34484F', sea: '#1E4D5C', foam: '#E4EEEA', hud: '#1B2126', hudInverse: '#FFF4E0',
  }),
  Object.freeze({
    skyTop: '#2E3A4A', skyHorizon: '#56627A', sun: '#56627A', farRock: '#323C48', midRock: '#262E38', wall: '#1C232B', strata: '#28313A', sea: '#173A46', foam: '#C9D6D6', hud: '#FFF4E0', hudInverse: '#1B2126',
  }),
  Object.freeze({
    skyTop: '#16222E', skyHorizon: '#2F4A58', sun: '#E9F1EC', farRock: '#22303A', midRock: '#1A262E', wall: '#141D24', strata: '#1F2A32', sea: '#102C36', foam: '#B8CCCC', hud: '#FFF4E0', hudInverse: '#1B2126',
  }),
]);

export const COLORS = Object.freeze({
  heroInk: '#1B2126',
  cap: '#E2452F',
  capLight: '#FF7A5C',
  chalkHand: '#FFF4E0',
  rockHold: '#EDE3D1',
  rockShadow: '#B8A890',
  chalk: '#F7F4EE',
  crack: '#8C7F6B',
  kite: '#F2A93B',
  rod: '#C97B4A',
  charge: '#FFE7A3',
  lightning: '#FFF6D6',
  snap: '#F7C948',
  ricochet: '#CFEFFF',
});

export function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex(rgb) {
  return `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function mixColor(a, b, t) {
  const ar = hexToRgb(a);
  const br = hexToRgb(b);
  return rgbToHex(ar.map((v, i) => lerp(v, br[i], t)));
}

export function mixPalette(a, b, t) {
  const out = {};
  for (const key of Object.keys(a)) out[key] = mixColor(a[key], b[key], t);
  return out;
}

export function paletteForHeight(heightM, transitionT = 1) {
  const zone = heightM >= 260 ? 5 : heightM >= 170 ? 4 : heightM >= 100 ? 3 : heightM >= 40 ? 2 : 1;
  const current = ZONE_PALETTES[zone - 1];
  if (zone <= 1 || transitionT >= 1) return { ...current, zone };
  return { ...mixPalette(ZONE_PALETTES[zone - 2], current, transitionT), zone };
}
