import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/sim/game.js';
import { createRenderer } from '../src/render/renderer.js';

function recordingContext(canvas, calls) {
  const gradient = { addColorStop(offset, color) { calls.push({ m: 'addColorStop', a: [offset, color] }); } };
  const ctx = {
    canvas,
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    createRadialGradient() { return gradient; },
    createLinearGradient() { return gradient; },
    measureText(text) { return { width: String(text).length * 20 }; },
  };
  for (const method of ['arc', 'beginPath', 'clearRect', 'closePath', 'drawImage', 'ellipse', 'fill', 'fillRect', 'fillText', 'lineTo', 'moveTo', 'putImageData', 'quadraticCurveTo', 'restore', 'rotate', 'roundRect', 'save', 'scale', 'setTransform', 'stroke', 'strokeRect', 'strokeText', 'translate']) {
    ctx[method] = (...args) => {
      calls.push({ m: method, a: args });
    };
  }
  return ctx;
}

function fakeCanvas(calls) {
  return {
    width: 720,
    height: 1280,
    getContext() { return recordingContext(this, calls); },
  };
}

test('renderer draws 600 finite frames per zone against a recording context', () => {
  const calls = [];
  const savedDocument = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas(calls) };
  try {
    for (let zone = 1; zone <= 5; zone += 1) {
      const game = createGame({ seed: zone * 17 });
      game.startAtZone(zone);
      game.step('DOWN');
      const canvas = fakeCanvas(calls);
      const scaler = { applyTransform(ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); } };
      const renderer = createRenderer({ canvas, scaler, reduced: false, fontReady: () => true });
      const before = calls.length;
      for (let i = 0; i < 600; i += 1) {
        game.step(i % 120 < 84 ? null : null);
        renderer.render(game.state, 0.5, 1 / 60, { paused: false, muted: false });
      }
      const zoneCalls = calls.slice(before);
      for (const call of zoneCalls) {
        if (['drawImage'].includes(call.m)) continue;
        for (const arg of call.a) {
          if (typeof arg === 'number') assert.ok(Number.isFinite(arg), `${call.m} received ${arg}`);
        }
      }
      assert.ok(zoneCalls.length / 600 < 1500, `zone ${zone} draw budget ${zoneCalls.length / 600}`);
    }
    assert.equal(calls.every((call) => call.m !== 'shadowBlur' && call.m !== 'filter'), true);
  } finally {
    globalThis.document = savedDocument;
  }
});
