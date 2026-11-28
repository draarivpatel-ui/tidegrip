import test from 'node:test';
import assert from 'node:assert/strict';
import { createButtonLatch } from '../src/sim/button.js';

test('press and release produce one net edge each', () => {
  const latch = createButtonLatch();
  latch.latch({ level: true, anyPressed: true, anyReleased: false });
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), null);
  latch.latch({ level: true });
  assert.equal(latch.consume(), null);
  latch.latch({ level: false, anyPressed: false, anyReleased: true });
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('same frame tap spans two sim steps in order', () => {
  const latch = createButtonLatch();
  latch.latch({ level: false, anyPressed: true, anyReleased: true });
  assert.equal(latch.consume(), 'DOWN');
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), null);
});

test('release then repress inside one frame is UP then DOWN', () => {
  const latch = createButtonLatch();
  latch.latch({ level: true, anyPressed: true, anyReleased: false });
  assert.equal(latch.consume(), 'DOWN');
  latch.latch({ level: true, anyPressed: true, anyReleased: true });
  assert.equal(latch.consume(), 'UP');
  assert.equal(latch.consume(), 'DOWN');
});

test('edges survive render frames with zero sim steps and queue is capped', () => {
  const latch = createButtonLatch();
  latch.latch({ level: true, anyPressed: true });
  for (let i = 0; i < 3; i += 1) latch.latch({ level: true });
  assert.equal(latch.length, 1);
  for (let i = 0; i < 10; i += 1) {
    latch.latch({ level: i % 2 === 0, anyPressed: true, anyReleased: true });
  }
  assert.ok(latch.length <= 8);
});

test('blur UP is swallowed while paused', () => {
  const latch = createButtonLatch();
  latch.latch({ level: true, anyPressed: true });
  assert.equal(latch.consume(), 'DOWN');
  latch.swallowNextUp();
  latch.latch({ level: false, anyReleased: true });
  assert.equal(latch.consume(), null);
  latch.latch({ level: false });
  assert.equal(latch.consume(), null);
});
