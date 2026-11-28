export function clonePlain(value) {
  return structuredClone(value);
}

export function assertFiniteNumbers(value, path = 'state') {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error(`non-finite number at ${path}`);
    }
    return true;
  }
  if (!value || typeof value !== 'object') return true;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertFiniteNumbers(value[i], `${path}[${i}]`);
    }
    return true;
  }
  for (const [key, child] of Object.entries(value)) {
    assertFiniteNumbers(child, `${path}.${key}`);
  }
  return true;
}

export function snapshotFinite(state) {
  assertFiniteNumbers(state);
  return clonePlain(state);
}
