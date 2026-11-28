import { CFG } from '../config.js';

function hash01(n) {
  const x = Math.sin(n * 91.17 + 17.31) * 10000;
  return x - Math.floor(x);
}

export function drawFarSeaStacks(ctx, palette, cameraY) {
  ctx.save();
  ctx.fillStyle = palette.farRock;
  ctx.globalAlpha = 0.72;
  const offset = -((cameraY * 0.12) % 900);
  for (let tile = -1; tile < 3; tile += 1) {
    const base = offset + tile * 900;
    for (let i = 0; i < 4; i += 1) {
      const x = 40 + i * 190 + hash01(i + tile * 8) * 80;
      const h = 180 + hash01(i * 3 + tile) * 210;
      const w = 55 + hash01(i * 5 + tile) * 65;
      const y = base + 720 + hash01(i + 4) * 80;
      ctx.beginPath();
      ctx.moveTo(x - w, y);
      ctx.lineTo(x - w * 0.45, y - h * 0.82);
      ctx.lineTo(x + w * 0.1, y - h);
      ctx.lineTo(x + w * 0.7, y - h * 0.35);
      ctx.lineTo(x + w, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function drawMidCliffs(ctx, palette, cameraY) {
  ctx.save();
  ctx.fillStyle = palette.midRock;
  ctx.globalAlpha = 0.9;
  const offset = -((cameraY * 0.35) % 1024);
  for (let tile = -1; tile < 3; tile += 1) {
    const y0 = offset + tile * 1024;
    ctx.beginPath();
    ctx.moveTo(-40, y0 + 1024);
    for (let i = 0; i <= 8; i += 1) {
      const x = -40 + i * 105;
      const y = y0 + 620 + hash01(tile * 31 + i) * 220;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(CFG.W + 40, y0 + 1024);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}
