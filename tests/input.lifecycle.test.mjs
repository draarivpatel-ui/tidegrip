import test from 'node:test';
import assert from 'node:assert/strict';
import { createInputManager } from '../engine/input.js';
import { createButtonLatch } from '../src/sim/button.js';
import { actionForPointer, discardStalePauseUps, drainInputEdges, mapClientPointToLogical, resetInputForPause } from '../src/platform/controls.js';

function createTarget() {
  const listeners = new Map();
  return {
    ownerDocument: null,
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(handler);
    },
    removeEventListener(type, handler) {
      listeners.get(type)?.delete(handler);
    },
    dispatch(type, event = {}) {
      const wrapped = {
        cancelable: true,
        defaultPrevented: false,
        preventDefault() { this.defaultPrevented = true; },
        ...event,
      };
      for (const handler of [...(listeners.get(type) ?? [])]) handler(wrapped);
      return wrapped;
    },
    setPointerCapture() {},
    releasePointerCapture() {},
  };
}

function createHarness(options = {}) {
  const keyboardTarget = createTarget();
  const pointerTarget = createTarget();
  const input = createInputManager({
    keyboardTarget,
    pointerTarget,
    usePointerEvents: true,
    bindings: { Space: 'primary', Enter: 'primary', ArrowUp: 'primary', KeyM: 'mute' },
    mapPoint: options.mapPoint ?? ((x, y) => ({ x, y })),
    pointerAction: actionForPointer,
  });
  const latch = createButtonLatch();
  const mute = { count: 0 };
  const drain = () => drainInputEdges(input, latch, () => { mute.count += 1; });
  return { keyboardTarget, pointerTarget, input, latch, mute, drain };
}

function keyDown(target, code = 'Space', key = ' ') {
  target.dispatch('keydown', { code, key, repeat: false });
}

function keyUp(target, code = 'Space', key = ' ') {
  target.dispatch('keyup', { code, key });
}

function pointerDown(target, pointerId, x, y) {
  target.dispatch('pointerdown', { pointerId, clientX: x, clientY: y, pointerType: 'touch' });
}

function pointerMove(target, pointerId, x, y) {
  target.dispatch('pointermove', { pointerId, clientX: x, clientY: y, pointerType: 'touch' });
}

function pointerUp(target, pointerId, x, y) {
  target.dispatch('pointerup', { pointerId, clientX: x, clientY: y, pointerType: 'touch' });
}

test('pause reset with hands off accepts a fresh press and release cleanly', () => {
  const { pointerTarget, input, latch, drain } = createHarness();
  resetInputForPause(input, latch);
  pointerDown(pointerTarget, 1, 360, 640);
  pointerUp(pointerTarget, 1, 360, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
  assert.equal(latch.prevLevel, false);
});

test('blur clears a queued UP so the next press is not blocked', () => {
  const { keyboardTarget, input, latch, drain } = createHarness();
  keyDown(keyboardTarget);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  keyUp(keyboardTarget);
  drain();
  assert.equal(latch.peek(), 'UP');
  keyboardTarget.dispatch('blur');
  resetInputForPause(input, latch);
  assert.equal(latch.length, 0);
  keyDown(keyboardTarget);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), null);
});

test('speaker press dragged outside the box toggles mute and emits no climb input', () => {
  const { pointerTarget, latch, mute, drain } = createHarness();
  pointerDown(pointerTarget, 7, 700, 30);
  pointerMove(pointerTarget, 7, 120, 640);
  pointerUp(pointerTarget, 7, 120, 640);
  drain();
  assert.equal(mute.count, 1);
  assert.equal(latch.length, 0);
});

test('pointer tap while Space is held emits no false UP or DOWN pair', () => {
  const { keyboardTarget, pointerTarget, latch, drain } = createHarness();
  keyDown(keyboardTarget);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  pointerDown(pointerTarget, 3, 360, 640);
  pointerUp(pointerTarget, 3, 360, 640);
  drain();
  assert.equal(latch.length, 0);
  keyUp(keyboardTarget);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('a second gameplay pointer does not release the button while the first stays down', () => {
  const { pointerTarget, latch, drain } = createHarness();
  pointerDown(pointerTarget, 11, 300, 640);
  drain();
  assert.equal(latch.consume(), 'DOWN');
  pointerDown(pointerTarget, 12, 420, 640);
  pointerUp(pointerTarget, 12, 420, 640);
  drain();
  assert.equal(latch.length, 0);
  pointerUp(pointerTarget, 11, 300, 640);
  drain();
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('letterbox pointer presses emit neither mute nor climb input', () => {
  const { pointerTarget, latch, mute, drain } = createHarness();
  for (const [pointerId, x, y] of [[21, -24, 640], [22, 744, 640], [23, 360, -24], [24, 360, 1304]]) {
    pointerDown(pointerTarget, pointerId, x, y);
    pointerUp(pointerTarget, pointerId, x, y);
  }
  drain();
  assert.equal(mute.count, 0);
  assert.equal(latch.length, 0);
});

test('exact right and bottom canvas edges emit neither mute nor climb input', () => {
  const rect = { left: 320, right: 680, top: 0, bottom: 640 };
  const scale = 0.5;
  const rightEdge = mapClientPointToLogical(680, 30, rect, scale);
  const bottomEdge = mapClientPointToLogical(500, 640, rect, scale);
  assert.equal(rightEdge.x, 720);
  assert.equal(rightEdge.y, 60);
  assert.equal(rightEdge.insideCanvas, false);
  assert.equal(bottomEdge.x, 360);
  assert.equal(bottomEdge.y, 1280);
  assert.equal(bottomEdge.insideCanvas, false);

  const { pointerTarget, latch, mute, drain } = createHarness({
    mapPoint: (x, y) => mapClientPointToLogical(x, y, rect, scale),
  });
  for (const [pointerId, x, y] of [[31, 680, 30], [32, 500, 640]]) {
    pointerDown(pointerTarget, pointerId, x, y);
    pointerUp(pointerTarget, pointerId, x, y);
  }
  drain();
  assert.equal(mute.count, 0);
  assert.equal(latch.length, 0);
});

function assertPhysicalPressInert(rect, scale, pointerId, x, y) {
  const harness = createHarness({
    mapPoint: (clientX, clientY) => mapClientPointToLogical(clientX, clientY, rect, scale),
  });
  pointerDown(harness.pointerTarget, pointerId, x, y);
  pointerUp(harness.pointerTarget, pointerId, x, y);
  harness.drain();
  assert.equal(harness.mute.count, 0);
  assert.equal(harness.latch.length, 0);
}

test('float-rounded physical right edge emits neither mute nor climb input', () => {
  const rect = { left: 302, right: 698, top: 0, bottom: 704 };
  const scale = 0.55;
  const edge = mapClientPointToLogical(698, 30, rect, scale);
  assert.equal(edge.x, 719.9999999999999);
  assert.equal(edge.y, 54.54545454545454);
  assert.equal(edge.insideCanvas, false);
  assertPhysicalPressInert(rect, scale, 41, 698, 30);
});

test('float-rounded physical bottom edge emits neither mute nor climb input', () => {
  const rect = { left: 0, right: 375, top: 0, bottom: 666.65625 };
  const scale = 375 / 720;
  const edge = mapClientPointToLogical(187.5, 666.65625, rect, scale);
  assert.equal(edge.x, 360);
  assert.equal(edge.y, 1279.98);
  assert.equal(edge.insideCanvas, false);
  assertPhysicalPressInert(rect, scale, 42, 187.5, 666.65625);
});

test('33 rapid transitions while paused cannot trap a fresh resume press behind a stale UP', () => {
  const { keyboardTarget, input, latch, drain } = createHarness();
  resetInputForPause(input, latch);
  for (let i = 0; i < 16; i += 1) {
    keyDown(keyboardTarget);
    keyUp(keyboardTarget);
  }
  keyDown(keyboardTarget);
  assert.equal(input.snapshot().actions.primary.edges[0], 'DOWN');
  drain();
  keyUp(keyboardTarget);
  keyDown(keyboardTarget);
  drain();
  discardStalePauseUps(latch);
  assert.equal(latch.peek(), 'DOWN');
  assert.equal(latch.consume(), 'DOWN');
});

test('paused resume discards a leading stale UP before a fresh DOWN', () => {
  const latch = createButtonLatch();
  latch.pushEdge('UP');
  latch.pushEdge('DOWN');
  assert.equal(discardStalePauseUps(latch), 1);
  assert.equal(latch.peek(), 'DOWN');
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), null);
});
