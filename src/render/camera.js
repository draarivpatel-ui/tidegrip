import { CFG } from '../config.js';

export function createCamera() {
  return {
    y: CFG.START_Y - CFG.H * 0.58,
    previousY: CFG.START_Y - CFG.H * 0.58,
    zoomPulse: 0,
  };
}

export function updateCamera(camera, state, dt) {
  camera.previousY = camera.y;
  const target = state.hero.y - CFG.H * 0.58;
  const follow = 1 - Math.exp(-6 * Math.max(0.001, dt));
  camera.y += (target - camera.y) * follow;
  if (state.mode === 'TITLE') {
    const titleTarget = CFG.START_Y - CFG.H * 0.58;
    camera.y += (titleTarget - camera.y) * Math.min(1, follow * 1.5);
  }
  if (camera.zoomPulse > 0) camera.zoomPulse = Math.max(0, camera.zoomPulse - dt * 6);
}

export function shakeOffset(fx, timeMs, reduced = false) {
  const scale = reduced ? 0.5 : 1;
  const trauma = Math.min(1, fx.trauma) * scale;
  const amount = 18 * trauma * trauma;
  const t = timeMs * 0.035;
  return {
    x: amount * (Math.sin(t * 1.37) * 0.6 + Math.sin(t * 2.11) * 0.4),
    y: amount * (Math.cos(t * 1.71) * 0.6 + Math.sin(t * 2.53) * 0.4),
    rotation: (Math.PI / 180) * 0.6 * trauma * trauma * Math.sin(t * 1.19),
    zoom: 1 + (reduced ? 0 : cameraZoomPulse(fx)),
  };
}

function cameraZoomPulse(fx) {
  return 0.08 * (fx.zoomPulse ?? 0);
}
