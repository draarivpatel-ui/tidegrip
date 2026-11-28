import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const data = JSON.parse(fs.readFileSync(path.join(root, 'tools/font/glyphs.json'), 'utf8'));
const FLIP_V = new Set(['6', '9', 'G']);

function area(contour) {
  let sum = 0;
  for (let i = 0; i < contour.length; i += 1) {
    const a = contour[i];
    const b = contour[(i + 1) % contour.length];
    sum += a[0] * b[1] - b[0] * a[1];
  }
  return sum / 2;
}

function normalize(name, contours) {
  let cs = contours.filter((contour) => contour.length).map((contour) => contour.map((point) => [...point]));
  if (FLIP_V.has(name)) {
    cs = cs.map((contour) => contour.map(([x, y]) => [x, 700 - y]));
  }
  let outer = 0;
  for (let i = 1; i < cs.length; i += 1) {
    if (Math.abs(area(cs[i])) > Math.abs(area(cs[outer]))) outer = i;
  }
  return {
    outer,
    contours: cs.map((contour, i) => {
      const wantNegative = i === outer;
      return (area(contour) < 0) !== wantNegative ? [...contour].reverse() : contour;
    }),
  };
}

function centroid(contour) {
  const a = area(contour);
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < contour.length; i += 1) {
    const p = contour[i];
    const q = contour[(i + 1) % contour.length];
    const cross = p[0] * q[1] - q[0] * p[1];
    cx += (p[0] + q[0]) * cross;
    cy += (p[1] + q[1]) * cross;
  }
  return [cx / (6 * a), cy / (6 * a)];
}

test('every normalized glyph contour has outer-clockwise and counter-clockwise winding', () => {
  for (const [name, glyph] of Object.entries(data.glyphs)) {
    const normalized = normalize(name, glyph.contours);
    const areas = normalized.contours.map(area);
    assert.ok(areas[normalized.outer] < 0, `${name} outer area ${areas[normalized.outer]}`);
    for (let i = 0; i < areas.length; i += 1) {
      if (i !== normalized.outer) assert.ok(areas[i] > 0, `${name} counter ${i} area ${areas[i]}`);
    }
  }
});

test('flipped numeral counters sit on the correct vertical side', () => {
  for (const [name, expectation] of [['9', 'above'], ['6', 'below']]) {
    const normalized = normalize(name, data.glyphs[name].contours);
    const counters = normalized.contours.filter((_, i) => i !== normalized.outer);
    assert.equal(counters.length, 1, `${name} counter count`);
    const [, cy] = centroid(counters[0]);
    if (expectation === 'above') assert.ok(cy > 350, `${name} counter y ${cy}`);
    else assert.ok(cy < 350, `${name} counter y ${cy}`);
  }
});

test('flipped G mouth terminal is above the midline', () => {
  const normalized = normalize('G', data.glyphs.G.contours);
  const terminals = normalized.contours.flat().filter(([x]) => x === 650);
  assert.ok(terminals.length > 0, 'G x 650 terminal missing');
  assert.ok(terminals.some(([, y]) => y > 500), `G mouth terminals ${JSON.stringify(terminals)}`);
});

test('m uses the clean two-arch contour', () => {
  const contour = data.glyphs.m.contours[0];
  assert.equal(data.glyphs.m.advance, 760);
  assert.equal(contour.length, 24);
  assert.ok(Math.abs(area(contour) - (-221021)) < 1, `m area ${area(contour)}`);
});
