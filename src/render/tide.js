import { CFG } from '../config.js';

export function drawTide(ctx, palette, tideY, cameraY, timeSeconds, heroY) {
  const y0 = tideY - cameraY;
  if (y0 < -180 || y0 > CFG.H + 240) return;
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
      const y = y0 + band.offset + Math.sin(x * 0.018 + timeSeconds * band.speed) * band.amp
        + Math.sin(x * 0.043 - timeSeconds * (band.speed * 0.7)) * band.amp * 0.32;
      ctx.lineTo(x, y);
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
        const y = y0 + band.offset + Math.sin(x * 0.018 + timeSeconds * band.speed) * band.amp
          + Math.sin(x * 0.043 - timeSeconds * (band.speed * 0.7)) * band.amp * 0.32;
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
