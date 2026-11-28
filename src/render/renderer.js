import { CFG } from '../config.js';
import { paletteForHeight, COLORS } from './palette.js';
import { createCamera, updateCamera, shakeOffset } from './camera.js';
import { createSkyCache, drawSky, drawRain, drawLighthouse, drawGulls } from './sky.js';
import { drawFarSeaStacks, drawMidCliffs } from './parallax.js';
import { createWallCache, drawWall, drawBeach, drawCarvedTitle, drawCairns, drawBestFlag } from './wall.js';
import { drawHolds } from './holds.js';
import { createHeroRenderState, drawHero } from './hero.js';
import { drawTide } from './tide.js';
import { createFx, fxEvents } from './fx.js';
import { drawHud } from './hud.js';

function makeNoiseCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(256, 256);
  for (let i = 0; i < image.data.length; i += 4) {
    const v = 110 + ((i * 37 + i / 4 * 17) % 90);
    image.data[i] = v;
    image.data[i + 1] = v;
    image.data[i + 2] = v;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function makeVignette() {
  const canvas = document.createElement('canvas');
  canvas.width = CFG.W;
  canvas.height = CFG.H;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(CFG.W / 2, CFG.H * 0.46, CFG.H * 0.20, CFG.W / 2, CFG.H / 2, CFG.H * 0.72);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CFG.W, CFG.H);
  return canvas;
}

function zoneTransitionT(state) {
  const lastZoneEvent = [...state.eventLog].reverse().find((event) => event.type === 'zone');
  if (!lastZoneEvent) return 1;
  return Math.min(1, (state.step - lastZoneEvent.gameStep) / 36);
}

export function createRenderer({ canvas, scaler, reduced = false, fontReady = () => false }) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const camera = createCamera();
  const skyCache = createSkyCache();
  const wallCache = createWallCache();
  const heroRender = createHeroRenderState();
  const fx = createFx();
  const noise = makeNoiseCanvas();
  const vignette = makeVignette();
  let timeSeconds = 0;
  let frames = 0;
  let lastPalette = paletteForHeight(0);

  return {
    camera,
    fx,
    get frames() { return frames; },
    get palette() { return lastPalette; },
    handleEvents(events, state) {
      fxEvents(fx, events, state, reduced);
    },
    render(state, alpha = 0, frameTime = CFG.STEP, extras = {}) {
      frames += 1;
      timeSeconds += Math.max(0, Math.min(0.1, frameTime || CFG.STEP));
      const dt = Math.max(0.001, Math.min(0.1, frameTime || CFG.STEP));
      updateCamera(camera, state, dt);
      fx.update(dt, state.hitstop > 0 || extras.paused);
      const palette = paletteForHeight(state.heightM, zoneTransitionT(state));
      lastPalette = palette;
      const zone = palette.zone;

      scaler.applyTransform(ctx);
      ctx.clearRect(0, 0, CFG.W, CFG.H);
      const shake = shakeOffset(fx, timeSeconds * 1000, reduced);
      const cameraY = camera.y;

      ctx.save();
      ctx.translate(CFG.W / 2 + shake.x, CFG.H / 2 + shake.y);
      ctx.rotate(shake.rotation);
      ctx.scale(shake.zoom, shake.zoom);
      ctx.translate(-CFG.W / 2, -CFG.H / 2);

      drawSky(ctx, skyCache, palette, timeSeconds, zone, cameraY);
      drawFarSeaStacks(ctx, palette, cameraY);
      drawLighthouse(ctx, palette, timeSeconds, zone, cameraY);
      drawMidCliffs(ctx, palette, cameraY);
      drawGulls(ctx, timeSeconds, zone, cameraY);
      drawWall(ctx, wallCache, palette, zone, cameraY);
      drawBeach(ctx, cameraY, state, palette, timeSeconds);
      drawCarvedTitle(ctx, cameraY, fontReady(), timeSeconds, state.mode);
      drawCairns(ctx, state, cameraY);
      drawBestFlag(ctx, state, cameraY);
      drawHolds(ctx, state, cameraY, timeSeconds);
      drawHero(ctx, state, cameraY, alpha, dt, heroRender, reduced);
      fx.draw(ctx, cameraY);
      if (fx.lightning) {
        ctx.save();
        ctx.strokeStyle = COLORS.lightning;
        ctx.lineWidth = 7;
        ctx.globalAlpha = Math.min(1, fx.lightning.frames / 5);
        ctx.beginPath();
        let x = fx.lightning.x;
        let y = fx.lightning.y - cameraY - 260;
        ctx.moveTo(x, y);
        for (let i = 1; i <= 6; i += 1) {
          x += Math.sin(fx.lightning.seed * 3 + i * 7) * 34;
          y += 43;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
      drawTide(ctx, palette, state.tide.y, cameraY, timeSeconds, state.hero.y);
      drawRain(ctx, timeSeconds, zone);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.04;
      const ox = -((frames * 17) % 256);
      const oy = -((frames * 29) % 256);
      for (let x = ox; x < CFG.W; x += 256) {
        for (let y = oy; y < CFG.H; y += 256) {
          ctx.drawImage(noise, x, y);
        }
      }
      ctx.restore();
      ctx.drawImage(vignette, 0, 0);

      if (fx.flash > 0 && !reduced) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.5, fx.flash);
        ctx.fillStyle = fx.flashColor;
        ctx.fillRect(0, 0, CFG.W, CFG.H);
        ctx.restore();
      } else if (fx.flash > 0 && reduced) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.4, fx.flash);
        ctx.strokeStyle = fx.flashColor;
        ctx.lineWidth = 18;
        ctx.strokeRect(8, 8, CFG.W - 16, CFG.H - 16);
        ctx.restore();
      }

      drawHud(ctx, state, palette, fontReady(), extras.muted === true, timeSeconds, cameraY);

      if (extras.paused) {
        ctx.save();
        ctx.fillStyle = 'rgba(4,8,10,0.30)';
        ctx.fillRect(0, 0, CFG.W, CFG.H);
        const x = state.hero.x;
        const y = state.hero.y - cameraY - 30;
        const pulse = 1 + 0.12 * Math.sin(timeSeconds * 5.7);
        ctx.strokeStyle = COLORS.rockHold;
        ctx.globalAlpha = 0.65;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(x, y, 34 * pulse, 27 * pulse, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      return { frames, palette, cameraY };
    },
  };
}
