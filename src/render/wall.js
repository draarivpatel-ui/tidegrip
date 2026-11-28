import { CFG } from '../config.js';
import { COLORS } from './palette.js';

function hash01(n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function createWallCache() {
  return { tiles: new Map(), order: [] };
}

function tileCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = CFG.W;
  canvas.height = 512;
  return canvas;
}

function renderTile(tileIndex, palette, zone) {
  const canvas = tileCanvas();
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, CFG.W, 512);
  ctx.fillStyle = palette.wall;
  ctx.beginPath();
  const left = [];
  const right = [];
  for (let i = 0; i <= 12; i += 1) {
    const y = (i / 12) * 512;
    left.push([24 + hash01(tileIndex * 71 + i) * 30, y]);
    right.push([CFG.W - 24 - hash01(tileIndex * 73 + i) * 30, y]);
  }
  ctx.moveTo(left[0][0], left[0][1]);
  for (const p of left.slice(1)) ctx.lineTo(p[0], p[1]);
  for (const p of right.slice().reverse()) ctx.lineTo(p[0], p[1]);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = palette.strata;
  ctx.lineWidth = 3;
  ctx.globalAlpha = 0.72;
  let y = 20 + hash01(tileIndex * 5) * 40;
  let row = 0;
  while (y < 512) {
    ctx.beginPath();
    for (let x = 34; x <= CFG.W - 34; x += 42) {
      const yy = y + Math.sin((x + tileIndex * 37) * 0.018) * 8 + hash01(tileIndex * 91 + row * 13 + x) * 5;
      if (x === 34) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
    y += 40 + hash01(tileIndex * 17 + row) * 50;
    row += 1;
  }
  ctx.globalAlpha = 1;

  ctx.strokeStyle = 'rgba(12,17,20,0.30)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 11; i += 1) {
    const x = 70 + hash01(tileIndex * 101 + i) * 570;
    const yy = hash01(tileIndex * 103 + i) * 512;
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.lineTo(x + (hash01(i + tileIndex) - 0.5) * 34, yy + 26 + hash01(i * 3) * 48);
    ctx.lineTo(x + (hash01(i + tileIndex + 9) - 0.5) * 52, yy + 70 + hash01(i * 5) * 70);
    ctx.stroke();
  }

  if (zone === 2) {
    ctx.globalAlpha = 0.15;
    ctx.fillStyle = COLORS.chalk;
    for (let i = 0; i < 80; i += 1) {
      const x = 50 + hash01(tileIndex * 201 + i) * 620;
      const yy = hash01(tileIndex * 203 + i) * 512;
      ctx.fillRect(x, yy, 2 + hash01(i) * 5, 1 + hash01(i + 4) * 3);
    }
    ctx.globalAlpha = 1;
  }

  if (zone === 1) {
    ctx.fillStyle = 'rgba(77,112,78,0.42)';
    for (let i = 0; i < 22; i += 1) {
      const x = 45 + hash01(tileIndex * 301 + i) * 620;
      const yy = hash01(tileIndex * 307 + i) * 512;
      ctx.beginPath();
      ctx.ellipse(x, yy, 5 + hash01(i) * 9, 2 + hash01(i + 3) * 4, hash01(i + 8), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return canvas;
}

export function drawWall(ctx, cache, palette, zone, cameraY) {
  const startTile = Math.floor(cameraY / 512) - 1;
  const endTile = Math.floor((cameraY + CFG.H) / 512) + 1;
  for (let tile = startTile; tile <= endTile; tile += 1) {
    const key = `${tile}|${zone}|${palette.wall}|${palette.strata}`;
    let canvas = cache.tiles.get(key);
    if (!canvas) {
      canvas = renderTile(tile, palette, zone);
      cache.tiles.set(key, canvas);
      cache.order.push(key);
      if (cache.order.length > 6) {
        const oldest = cache.order.shift();
        cache.tiles.delete(oldest);
      }
    }
    ctx.drawImage(canvas, 0, tile * 512 - cameraY);
  }
}

export function drawBeach(ctx, cameraY) {
  const top = CFG.BEACH_TOP - cameraY;
  if (top >= CFG.H + 80 || top < -220) return;
  ctx.save();
  ctx.fillStyle = '#B8A890';
  ctx.beginPath();
  ctx.moveTo(0, top + 12);
  for (let x = 0; x <= CFG.W; x += 60) {
    ctx.lineTo(x, top + Math.sin(x * 0.025) * 9 + Math.sin(x * 0.071) * 4);
  }
  ctx.lineTo(CFG.W, CFG.H + 80);
  ctx.lineTo(0, CFG.H + 80);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8F826F';
  ctx.globalAlpha = 0.24;
  for (let i = 0; i < 26; i += 1) {
    const x = 24 + hash01(900 + i) * (CFG.W - 48);
    const y = top + 20 + hash01(940 + i) * Math.max(40, CFG.H - top);
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + hash01(i) * 5, 1.5 + hash01(i + 8) * 3, hash01(i + 4), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawCarvedTitle(ctx, cameraY, fontReady, timeSeconds, mode = 'TITLE') {
  if (mode !== 'TITLE') return;
  const y = 585 - cameraY;
  if (y < -150 || y > CFG.H + 80) return;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `82px ${fontReady ? 'TidegripDisplay' : 'system-ui, sans-serif'}`;
  ctx.lineWidth = 8;
  ctx.strokeStyle = 'rgba(10,14,17,0.72)';
  ctx.strokeText('TIDEGRIP', CFG.W / 2 + 3, y + 5);
  ctx.fillStyle = '#EDE3D1';
  ctx.globalAlpha = 0.92;
  ctx.fillText('TIDEGRIP', CFG.W / 2, y);
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = '#FFF4E0';
  ctx.fillText('TIDEGRIP', CFG.W / 2 - 2, y - 3);
  ctx.restore();
}

export function drawCairns(ctx, state, cameraY) {
  for (const cairn of state.world.cairns) {
    if (cairn.id === 'beach') continue;
    const y = cairn.surfaceY - cameraY;
    if (y < -100 || y > CFG.H + 100) continue;
    ctx.save();
    ctx.translate(cairn.x, y);
    ctx.fillStyle = '#20282E';
    ctx.beginPath();
    ctx.moveTo(-88, 0);
    ctx.lineTo(88, 0);
    ctx.lineTo(64, 24);
    ctx.lineTo(-68, 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#B8A890';
    const stones = [[-24, -9, 28, 14], [10, -12, 32, 17], [-5, -28, 26, 15], [2, -43, 18, 13]];
    for (const [x, yy, w, h] of stones) {
      ctx.beginPath();
      ctx.ellipse(x, yy, w / 2, h / 2, 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    const lit = state.highestZone >= cairn.zone || state.lastCairnId === cairn.id;
    ctx.strokeStyle = '#1B2126';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(48, -4);
    ctx.lineTo(48, -58);
    ctx.lineTo(68, -58);
    ctx.stroke();
    ctx.fillStyle = lit ? '#FFE7A3' : '#4B4238';
    ctx.beginPath();
    ctx.moveTo(64, -55);
    ctx.lineTo(78, -55);
    ctx.lineTo(74, -32);
    ctx.lineTo(68, -32);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export function drawBestFlag(ctx, state, cameraY) {
  if (!state.bestHeightM || state.bestHeightM < 5) return;
  const y = CFG.START_Y - state.bestHeightM * CFG.PX_PER_M - cameraY;
  if (y < -80 || y > CFG.H + 80) return;
  const x = 625;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#1B2126';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 22);
  ctx.lineTo(0, -42);
  ctx.stroke();
  ctx.fillStyle = '#E2452F';
  ctx.beginPath();
  ctx.moveTo(0, -42);
  ctx.lineTo(42, -30);
  ctx.lineTo(0, -16);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
