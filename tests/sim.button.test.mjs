import test from 'node:test';
import assert from 'node:assert/strict';
import { createButtonLatch } from '../src/sim/button.js';

test('press and release edges are queued in order', () => {
  const latch = createButtonLatch();
  latch.pushEdge('DOWN');
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), null);
  latch.pushEdge('UP');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('same frame tap spans two sim steps in order', () => {
  const latch = createButtonLatch();
  latch.pushEdge('DOWN');
  latch.pushEdge('UP');
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('release then repress inside one frame is UP then DOWN', () => {
  const latch = createButtonLatch();
  latch.pushEdge('DOWN');
  assert.equal(latch.consume(), 'DOWN');
  latch.pushEdge('UP');
  latch.pushEdge('DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), 'DOWN');
});

test('queue is capped without dropping the newest input pair', () => {
  const latch = createButtonLatch();
  for (let i = 0; i < 10; i += 1) {
    latch.pushEdge(i % 2 === 0 ? 'DOWN' : 'UP');
  }
  assert.ok(latch.length <= 8);
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
});

test('clear drops stale edges and resets the tracked level', () => {
  const latch = createButtonLatch();
  latch.pushEdge('DOWN');
  assert.equal(latch.consume(), 'DOWN');
  latch.pushEdge('UP');
  latch.clear(false);
  assert.equal(latch.length, 0);
  assert.equal(latch.prevLevel, false);
  latch.pushEdge('DOWN');
  assert.equal(latch.consume(), 'DOWN');
});
