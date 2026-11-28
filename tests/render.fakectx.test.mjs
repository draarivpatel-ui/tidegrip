import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { createGame } from '../src/sim/game.js';
import { createRenderer } from '../src/render/renderer.js';
import { jumpGameToZone } from '../src/platform/debug.js';

function recordingContext(canvas, calls) {
  const gradient = { addColorStop(offset, color) { calls.push({ m: 'addColorStop', a: [offset, color] }); } };
  const ctx = {
    canvas,
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
    createRadialGradient() { return gradient; },
    createLinearGradient() { return gradient; },
    measureText(text) { return { width: String(text).length * 20 }; },
  };
  for (const method of ['arc', 'arcTo', 'beginPath', 'clearRect', 'closePath', 'drawImage', 'ellipse', 'fill', 'fillRect', 'fillText', 'lineTo', 'moveTo', 'putImageData', 'quadraticCurveTo', 'restore', 'rotate', 'save', 'scale', 'setTransform', 'stroke', 'strokeRect', 'strokeText', 'translate']) {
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
    context: null,
    getContext() {
      if (!this.context) this.context = recordingContext(this, calls);
      return this.context;
    },
  };
}

function withFakeDocument(fn) {
  const calls = [];
  const savedDocument = globalThis.document;
  globalThis.document = { createElement: () => fakeCanvas(calls) };
  try {
    return fn(calls);
  } finally {
    globalThis.document = savedDocument;
  }
}

function rendererFor(canvas) {
  const scaler = { applyTransform(ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); } };
  return createRenderer({ canvas, scaler, reduced: false, fontReady: () => true });
}

test('renderer draws 600 finite frames per zone against a recording context', () => {
  withFakeDocument((calls) => {
    for (let zone = 1; zone <= 5; zone += 1) {
      const game = createGame({ seed: zone * 17 });
      jumpGameToZone(game, zone);
      game.step('DOWN');
      const canvas = fakeCanvas(calls);
      const renderer = rendererFor(canvas);
      const before = calls.length;
      for (let i = 0; i < 600; i += 1) {
        game.step(null);
        renderer.render(game.state, 0.5, 1 / 60, { paused: false, muted: false });
      }
      const zoneCalls = calls.slice(before);
      for (const call of zoneCalls) {
        if (['drawImage'].includes(call.m)) continue;
        for (const arg of call.a) {
          if (typeof arg === 'number') assert.ok(Number.isFinite(arg), `${call.m} received ${arg}`);
        }
      }
      assert.ok(zoneCalls.length / 600 < 1600, `zone ${zone} draw budget ${zoneCalls.length / 600}`);
    }
    assert.equal(calls.every((call) => call.m !== 'shadowBlur' && call.m !== 'filter'), true);
  });
});

test('title, zone 4 rods, and results card render without Canvas roundRect', () => {
  withFakeDocument(() => {
    const game = createGame({ seed: 68 });
    const canvas = fakeCanvas([]);
    const ctx = canvas.getContext();
    assert.equal(ctx.roundRect, undefined);
    const renderer = rendererFor(canvas);

    renderer.render(game.state, 0.5, 1 / 60, { paused: false, muted: false });

    jumpGameToZone(game, 4);
    game.state.mode = 'PLAY';
    const rods = game.state.world.holds.filter((hold) => hold.type === 'rod');
    assert.ok(rods.length > 0, 'zone 4 fixture has no rods');
    let rodInView = false;
    for (let i = 0; i < 90; i += 1) {
      const rendered = renderer.render(game.state, 0.5, 1 / 60, { paused: false, muted: false });
      rodInView ||= rods.some((hold) => hold.y - rendered.cameraY > -80 && hold.y - rendered.cameraY < CFG.H + 80);
    }
    assert.equal(rodInView, true, 'no zone 4 rod entered the rendered viewport');

    game.state.mode = 'RESULTS';
    game.state.resultsLock = 0;
    game.state.lanterns = 0;
    renderer.render(game.state, 0.5, 1 / 60, { paused: false, muted: false });
  });
});
