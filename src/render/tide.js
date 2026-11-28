import { CFG } from '../config.js';
import { hexToRgb } from './palette.js';

function rgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

function waveY(x, y0, timeSeconds, amp, speed, offset = 0) {
  return y0 + offset + Math.sin(x * 0.018 + timeSeconds * speed) * amp
    + Math.sin(x * 0.043 - timeSeconds * (speed * 0.7)) * amp * 0.32;
}

function drawProximityBand(ctx, palette, tideY, cameraY, timeSeconds) {
  const y0 = tideY - cameraY;
  if (y0 <= CFG.H) return;
  const gap = y0 - CFG.H;
  if (gap >= 900) return;
  const height = (1 - gap / 900) * 110;
  const top = CFG.H - height;
  ctx.save();
  const gradient = ctx.createLinearGradient(0, top, 0, CFG.H);
  gradient.addColorStop(0, rgba(palette.sea, 0));
  gradient.addColorStop(1, rgba(palette.sea, 0.8));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, top, CFG.W, height);

  const pulse = 0.65 + 0.12 * Math.sin(timeSeconds * Math.PI * 2 * 1.1);
  ctx.strokeStyle = palette.foam;
  ctx.globalAlpha = Math.max(0, Math.min(1, pulse));
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= CFG.W + 12; x += 12) {
    const y = waveY(x, top, timeSeconds, 5, 1.3);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  if (gap < 300) {
    ctx.fillStyle = palette.foam;
    ctx.globalAlpha = 0.28 + (300 - gap) / 300 * 0.24;
    for (let i = 0; i < 10; i += 1) {
      const x = (i * 91 + timeSeconds * 38) % (CFG.W + 80) - 40;
      const y = waveY(x, top, timeSeconds, 5, 1.3) + 7 + Math.sin(i * 1.9 + timeSeconds * 2.4) * 4;
      ctx.fillRect(x, y, 17 + (i % 4) * 7, 2);
    }
  }
  ctx.restore();
}

export function drawTide(ctx, palette, tideY, cameraY, timeSeconds, heroY) {
  const y0 = tideY - cameraY;
  if (y0 >= -180 && y0 <= CFG.H + 240) {
    ctx.save();
    const bands = [
      { amp: 10, speed: 1.3, alpha: 0.72, offset: 0, color: palette.sea },
      { amp: 16, speed: 1.8, alpha: 0.88, offset: 22, color: palette.sea },
      { amp: 24, speed: 2.25, alpha: 1, offset: 48, color: palette.sea },
    ];
    bands.forEach((band, index) => {
      ctx.globalAlpha = band.alpha;
      ctx.fillStyle = band.color;
      ctx.beginPath();
      ctx.moveTo(0, CFG.H + 80);
      for (let x = 0; x <= CFG.W + 16; x += 16) {
        ctx.lineTo(x, waveY(x, y0, timeSeconds, band.amp, band.speed, band.offset));
      }
      ctx.lineTo(CFG.W, CFG.H + 80);
      ctx.closePath();
      ctx.fill();
      if (index === 2) {
        ctx.strokeStyle = palette.foam;
        ctx.lineWidth = 4;
        ctx.globalAlpha = 0.88;
        ctx.beginPath();
        for (let x = 0; x <= CFG.W + 12; x += 12) {
          const y = waveY(x, y0, timeSeconds, band.amp, band.speed, band.offset);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = palette.foam;
        for (let i = 0; i < 22; i += 1) {
          const x = (i * 97 + timeSeconds * 42) % (CFG.W + 80) - 40;
          const y = y0 + band.offset + 28 + Math.sin(i + timeSeconds * 2) * 8;
          ctx.fillRect(x, y, 22 + (i % 4) * 8, 2);
        }
      }
    });
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  drawProximityBand(ctx, palette, tideY, cameraY, timeSeconds);
}
