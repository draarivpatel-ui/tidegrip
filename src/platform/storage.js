export function readBest(key = 'tidegrip.best.v1') {
  try {
    const value = globalThis.localStorage?.getItem(key);
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (_) {
    return 0;
  }
}

export function writeBest(value, key = 'tidegrip.best.v1') {
  try {
    globalThis.localStorage?.setItem(key, String(Math.max(0, value)));
    return true;
  } catch (_) {
    return false;
  }
}
