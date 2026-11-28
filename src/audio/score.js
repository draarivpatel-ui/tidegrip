export function pulseIntervalForDistance(distance) {
  const closeness = Math.max(0, Math.min(1, (900 - distance) / 600));
  return {
    interval: 0.9 - 0.52 * closeness,
    gain: 0.05 + 0.07 * closeness,
  };
}
