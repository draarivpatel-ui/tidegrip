import { CFG } from '../config.js';

export const MUTE_POINTER_ACTION = 'mutePointer';

export function mapClientPointToLogical(clientX, clientY, rect, scale) {
  const lx = (clientX - rect.left) / scale;
  const ly = (clientY - rect.top) / scale;
  const insideCanvas = clientX >= rect.left && clientX < rect.right
    && clientY >= rect.top && clientY < rect.bottom
    && lx >= 0 && lx < CFG.W && ly >= 0 && ly < CFG.H;
  return { x: lx, y: ly, insideCanvas };
}

export function pointInsideCanvas(point) {
  return point.x >= 0 && point.x < CFG.W && point.y >= 0 && point.y < CFG.H;
}

export function inMuteHitBox(point) {
  return pointInsideCanvas(point) && point.x >= CFG.W - 112 && point.y <= 112;
}

export function actionForPointer(point) {
  if (point.insideCanvas === false || !pointInsideCanvas(point)) return null;
  return inMuteHitBox(point) ? MUTE_POINTER_ACTION : 'primary';
}

export function drainInputEdges(input, latch, onMute) {
  for (const edge of input.drainEdges(MUTE_POINTER_ACTION)) {
    if (edge === 'DOWN') onMute();
  }
  for (const edge of input.drainEdges('mute')) {
    if (edge === 'DOWN') onMute();
  }
  for (const edge of input.drainEdges('primary')) {
    latch.pushEdge(edge);
  }
  input.endFrame();
}

export function resetInputForPause(input, latch) {
  input.resetPhysical();
  latch.clear(false);
}

export function discardStalePauseUps(latch) {
  let discarded = 0;
  while (latch.peek() === 'UP') {
    latch.consume();
    discarded += 1;
  }
  return discarded;
}
