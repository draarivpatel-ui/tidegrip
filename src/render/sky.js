import { CFG } from '../config.js';

function hash01(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createSkyCache() {
  const canvas = document.createElement('canvas');
  canvas.width = CFG.W;
  canvas.height = CFG.H;
  return { canvas, key: '' };
}

export function drawSky(ctx, cache, palette, timeSeconds, zone, cameraY) {
  const key = `${palette.skyTop}|${palette.skyHorizon}|${zone}`;
  if (cache.key !== key) {
    const c = cache.canvas.getContext('2d');
    const gradient = c.createLinearGradient(0, 0, 0, CFG.H);
    gradient.addColorStop(0, palette.skyTop);
    gradient.addColorStop(0.62, palette.skyHorizon);
    gradient.addColorStop(1, palette.sea);
    c.fillStyle = gradient;
    c.fillRect(0, 0, CFG.W, CFG.H);
    cache.key = key;
  }
  ctx.drawImage(cache.canvas, 0, 0);

  if (zone <= 3) {
    const sunX = zone === 3 ? 574 : 540;
    const sunY = zone === 1 ? 238 : zone === 2 ? 270 : 310;
    ctx.fillStyle = palette.sun;
    for (let i = 3; i >= 1; i -= 1) {
      ctx.globalAlpha = 0.08 + i * 0.025;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 42 + i * 34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (zone === 5) {
    ctx.fillStyle = palette.sun;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(566, 160, 35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#DCE9E4';
    for (let i = 0; i < 140; i += 1) {
      const x = hash01(i) * CFG.W;
      const y = hash01(i + 200) * 610;
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(timeSeconds * (0.5 + hash01(i + 9)) + i));
      ctx.globalAlpha = 0.18 + 0.52 * twinkle;
      ctx.fillRect(x, y, hash01(i + 4) > 0.88 ? 2.5 : 1.4, 1.4);
    }
    ctx.globalAlpha = 1;
  }

  if (zone >= 4) {
    for (let band = 0; band < 3; band += 1) {
      const speed = [6, 10, 16][band];
      const y = 70 + band * 82 - ((cameraY * 0.025) % 60);
      const offset = (timeSeconds * speed) % 760;
      ctx.fillStyle = band === 0 ? 'rgba(18,25,34,0.42)' : 'rgba(24,32,42,0.34)';
      for (let x = -760; x < CFG.W + 760; x += 760) {
        ctx.beginPath();
        ctx.ellipse(x + offset, y + hash01(band * 9 + x) * 18, 240, 34 + band * 7, 0, 0, Math.PI * 2);
        ctx.ellipse(x + offset + 150, y + 10, 210, 30, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

export function drawRain(ctx, timeSeconds, zone) {
  if (zone !== 4) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(201,214,214,0.32)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 0; i < 120; i += 1) {
    const baseX = hash01(i * 3) * (CFG.W + 80) - 40;
    const speed = 360 + hash01(i) * 180;
    const y = (hash01(i + 40) * CFG.H + timeSeconds * speed) % (CFG.H + 80) - 40;
    const x = baseX + y * 0.14;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 3.5, y + 14);
  }
  ctx.stroke();
  ctx.restore();
}

export function drawLighthouse(ctx, palette, timeSeconds, zone, cameraY) {
  if (zone < 3) return;
  const baseY = 930 - cameraY * 0.12;
  const x = 92;
  ctx.save();
  ctx.globalAlpha = zone === 3 ? 0.62 : 0.5;
  ctx.fillStyle = palette.farRock;
  ctx.beginPath();
  ctx.moveTo(x - 74, baseY + 58);
  ctx.lineTo(x + 82, baseY + 58);
  ctx.lineTo(x + 48, baseY + 12);
  ctx.lineTo(x - 44, baseY + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#E8D9BD';
  ctx.fillRect(x - 9, baseY - 84, 18, 94);
  ctx.fillStyle = '#A94532';
  ctx.fillRect(x - 12, baseY - 60, 24, 12);
  ctx.fillRect(x - 12, baseY - 28, 24, 12);
  ctx.fillStyle = '#1B2126';
  ctx.fillRect(x - 15, baseY - 96, 30, 14);
  const beamAngle = timeSeconds * (Math.PI * 2 / 9);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = palette.sun;
  ctx.beginPath();
  ctx.moveTo(x, baseY - 88);
  ctx.lineTo(x + Math.cos(beamAngle) * 330 - Math.sin(beamAngle) * 46, baseY - 88 + Math.sin(beamAngle) * 330 + Math.cos(beamAngle) * 46);
  ctx.lineTo(x + Math.cos(beamAngle) * 330 + Math.sin(beamAngle) * 46, baseY - 88 + Math.sin(beamAngle) * 330 - Math.cos(beamAngle) * 46);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function drawGulls(ctx, timeSeconds, zone, cameraY) {
  if (zone > 3) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(27,33,38,0.58)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i += 1) {
    const speed = 12 + i * 4;
    const x = ((hash01(i + 70) * CFG.W + timeSeconds * speed) % (CFG.W + 120)) - 60;
    const y = 170 + hash01(i + 90) * 260 - cameraY * 0.04 + Math.sin(timeSeconds + i) * 8;
    if (y < -20 || y > CFG.H * 0.6) continue;
    const flap = Math.sin(timeSeconds * (4 + i * 0.4) + i) * 7;
    ctx.beginPath();
    ctx.moveTo(x - 11, y + flap * 0.3);
    ctx.quadraticCurveTo(x - 4, y - 5 - flap, x, y);
    ctx.quadraticCurveTo(x + 4, y - 5 - flap, x + 11, y + flap * 0.3);
    ctx.stroke();
  }
  ctx.restore();
}
