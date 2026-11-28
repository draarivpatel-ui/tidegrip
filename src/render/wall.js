import { CFG } from '../config.js';
import { drawRoundedRectPath } from './path.js';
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
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#E8E2D6';
    const seamCount = 3 + Math.floor(hash01(tileIndex * 211) * 3);
    for (let i = 0; i < seamCount; i += 1) {
      const x = 62 + hash01(tileIndex * 213 + i) * 596;
      const yy = 24 + hash01(tileIndex * 217 + i) * 460;
      const h = 6 + hash01(tileIndex * 219 + i) * 8;
      const w = 2 + hash01(tileIndex * 223 + i) * 3;
      ctx.save();
      ctx.translate(x, yy);
      ctx.rotate((hash01(tileIndex * 227 + i) - 0.5) * 0.7);
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  if (zone === 3) {
    ctx.globalAlpha = 0.15;
    ctx.strokeStyle = COLORS.kite;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i += 1) {
      const x = 80 + hash01(tileIndex * 229 + i) * 560;
      const yy = 30 + hash01(tileIndex * 233 + i) * 440;
      ctx.beginPath();
      ctx.moveTo(x, yy);
      ctx.lineTo(x + 28 + hash01(tileIndex * 239 + i) * 60, yy - 42 - hash01(tileIndex * 241 + i) * 70);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (zone === 4) {
    ctx.globalAlpha = 0.4;
    ctx.strokeStyle = '#8FA6C8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(left[0][0] - 2, left[0][1]);
    for (const point of left.slice(1)) ctx.lineTo(point[0] - 2, point[1]);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (zone === 5) {
    ctx.fillStyle = '#E9F1EC';
    for (let i = 0; i < 20; i += 1) {
      const right = i % 2 === 0;
      const x = right ? CFG.W - 21 + hash01(tileIndex * 251 + i) * 15 : 6 + hash01(tileIndex * 251 + i) * 15;
      const yy = hash01(tileIndex * 253 + i) * 512;
      ctx.globalAlpha = 0.18 + hash01(tileIndex * 257 + i) * 0.34;
      ctx.fillRect(x, yy, 1.5, 1.5);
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

function shorelineWave(x, y0, timeSeconds, amp, speed) {
  return y0 + Math.sin(x * 0.018 + timeSeconds * speed) * amp
    + Math.sin(x * 0.043 - timeSeconds * (speed * 0.7)) * amp * 0.32;
}

export function drawBeach(ctx, cameraY, state = null, palette = null, timeSeconds = 0) {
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
  ctx.globalAlpha = 1;

  if (state && palette && state.tide.y > CFG.BEACH_TOP + 330) {
    const shoreY = CFG.BEACH_TOP + 330 - cameraY;
    ctx.fillStyle = '#9C8F7B';
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, shoreY - 40, CFG.W, 40);
    ctx.globalAlpha = 1;

    ctx.fillStyle = palette.sea;
    ctx.beginPath();
    ctx.moveTo(0, CFG.H + 80);
    for (let x = 0; x <= CFG.W + 16; x += 16) {
      ctx.lineTo(x, shorelineWave(x, shoreY, timeSeconds, 6, 1.1));
    }
    ctx.lineTo(CFG.W, CFG.H + 80);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = palette.foam;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.86;
    ctx.beginPath();
    for (let x = 0; x <= CFG.W + 12; x += 12) {
      const y = shorelineWave(x, shoreY, timeSeconds, 6, 1.1);
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.32;
    ctx.fillStyle = palette.foam;
    for (let i = 0; i < 10; i += 1) {
      const x = (i * 83 + timeSeconds * 30) % (CFG.W + 80) - 40;
      const y = shorelineWave(x, shoreY, timeSeconds, 6, 1.1) + 12 + Math.sin(i * 1.7 + timeSeconds * 2) * 5;
      ctx.fillRect(x, y, 18 + (i % 4) * 7, 2);
    }
    ctx.globalAlpha = 1;
  }

  const rocks = [
    [104, top + 112, 62, 22, -0.08],
    [286, top + 206, 68, 24, 0.06],
    [558, top + 152, 58, 21, -0.12],
  ];
  for (const [x, y, w, h, rotation] of rocks) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(x + 4, y + 5, w / 2, h / 2, rotation, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3E4A52';
    ctx.beginPath();
    ctx.ellipse(x, y, w / 2, h / 2, rotation, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#59666E';
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.ellipse(x - w * 0.13, y - h * 0.18, w * 0.22, h * 0.18, rotation, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#756B5D';
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 7; i += 1) {
    const x = 56 + hash01(980 + i) * (CFG.W - 112);
    const y = top + 52 + hash01(990 + i) * 240;
    ctx.beginPath();
    ctx.ellipse(x, y, 3 + hash01(i) * 5, 2 + hash01(i + 5) * 3, hash01(i + 9), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawCarvedTitle(ctx, cameraY, fontReady, timeSeconds, mode = 'TITLE') {
  if (mode !== 'TITLE') return;
  const y = 585 - cameraY;
  if (y < -150 || y > CFG.H + 80) return;
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,17,0.38)';
  ctx.beginPath();
  drawRoundedRectPath(ctx, 104, y - 66, 512, 126, 14);
  ctx.fill();
  ctx.strokeStyle = '#4A555C';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(118, y - 64);
  ctx.lineTo(602, y - 64);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(119, y + 58);
  ctx.lineTo(601, y + 58);
  ctx.stroke();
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
