export function drawSpeaker(ctx, x, y, size, color, muted = false) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size * 0.09;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-size * 0.42, -size * 0.12);
  ctx.lineTo(-size * 0.20, -size * 0.12);
  ctx.lineTo(size * 0.04, -size * 0.34);
  ctx.lineTo(size * 0.04, size * 0.34);
  ctx.lineTo(-size * 0.20, size * 0.12);
  ctx.lineTo(-size * 0.42, size * 0.12);
  ctx.closePath();
  ctx.fill();
  if (muted) {
    ctx.beginPath();
    ctx.moveTo(size * 0.18, -size * 0.24);
    ctx.lineTo(size * 0.48, size * 0.24);
    ctx.moveTo(size * 0.48, -size * 0.24);
    ctx.lineTo(size * 0.18, size * 0.24);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(size * 0.10, 0, size * 0.30, -0.8, 0.8);
    ctx.arc(size * 0.10, 0, size * 0.48, -0.7, 0.7);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFlag(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = size * 0.09;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.45);
  ctx.lineTo(0, -size * 0.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.45);
  ctx.lineTo(size * 0.48, -size * 0.28);
  ctx.lineTo(0, -size * 0.10);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawSnapStar(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? size * 0.5 : size * 0.16;
    const a = -Math.PI / 2 + (i * Math.PI) / 4;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawBolt(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(size * 0.08, -size * 0.52);
  ctx.lineTo(-size * 0.30, size * 0.06);
  ctx.lineTo(-size * 0.02, size * 0.06);
  ctx.lineTo(-size * 0.10, size * 0.52);
  ctx.lineTo(size * 0.32, -size * 0.08);
  ctx.lineTo(size * 0.04, -size * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function drawChainTicks(ctx, x, y, count, color, flash = 0) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < Math.min(8, count); i += 1) {
    const a = -Math.PI * 0.82 + i * (Math.PI * 0.64 / 7);
    const r = 34 + flash * 4;
    const cx = x + Math.cos(a) * r;
    const cy = y + Math.sin(a) * r;
    ctx.lineWidth = 3 + flash * 2;
    ctx.beginPath();
    ctx.moveTo(cx - Math.sin(a) * 5, cy + Math.cos(a) * 5);
    ctx.lineTo(cx + Math.sin(a) * 5, cy - Math.cos(a) * 5);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawCairnIcon(ctx, x, y, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  const stones = [
    [0, size * 0.19, size * 0.62, size * 0.22],
    [-size * 0.02, -size * 0.03, size * 0.42, size * 0.22],
    [size * 0.02, -size * 0.25, size * 0.25, size * 0.18],
  ];
  for (const [sx, sy, w, h] of stones) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, w / 2, h / 2, 0.08, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
