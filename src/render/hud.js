import { CFG } from '../config.js';
import { COLORS } from './palette.js';
import { drawSpeaker, drawFlag, drawSnapStar, drawBolt, drawChainTicks, drawCairnIcon } from './glyphs.js';
import { drawRock } from './holds.js';
import { drawRoundedRectPath } from './path.js';

function fontFamily(ready) {
  return ready ? 'TidegripDisplay, system-ui, sans-serif' : 'system-ui, sans-serif';
}

function lineWidthFor(size) {
  if (size >= 112) return 12;
  if (size >= 86) return 10;
  return Math.max(5, Math.round(size * 0.1));
}

function drawOutlinedText(ctx, text, x, y, size, fontReady, align = 'center') {
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.font = `${size}px ${fontFamily(fontReady)}`;
  ctx.lineWidth = lineWidthFor(size);
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.strokeText(text, x + 3, y + 4);
  ctx.strokeStyle = '#10161A';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = '#FFF4E0';
  ctx.globalAlpha = 1;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function drawTopScrim(ctx) {
  const gradient = ctx.createLinearGradient(0, 0, 0, 150);
  gradient.addColorStop(0, 'rgba(10,14,17,0.55)');
  gradient.addColorStop(1, 'rgba(10,14,17,0)');
  ctx.save();
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, CFG.W, 150);
  ctx.restore();
}

function drawSpeakerButton(ctx, muted) {
  const x = CFG.W - 54;
  const y = 58;
  ctx.save();
  ctx.fillStyle = 'rgba(10,14,17,0.5)';
  ctx.beginPath();
  ctx.arc(x, y, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.9;
  drawSpeaker(ctx, x, y, 48, '#FFF4E0', muted);
  ctx.restore();
}

function drawRestartCue(ctx, timeSeconds) {
  const x = 360;
  const y = 1010;
  drawRock(ctx, x, y);
  const pulse = 1 + 0.12 * Math.sin(timeSeconds * (Math.PI * 2 / 1.1));
  ctx.save();
  ctx.globalAlpha = 0.48 + 0.24 * Math.sin(timeSeconds * 5.7);
  ctx.strokeStyle = COLORS.chalk;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(x, y, 38 * pulse, 30 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.38;
  ctx.beginPath();
  ctx.ellipse(x, y, 19 * pulse, 15 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

export function drawHud(ctx, state, palette, fontReady, muted, timeSeconds, cameraY = 0) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  if (state.mode === 'PLAY' || state.mode === 'SPLASH') {
    drawTopScrim(ctx);
    drawOutlinedText(ctx, `${Math.floor(state.heightM)}m`, CFG.W / 2, 74, 86, fontReady);
    if (state.chain > 0) {
      const hx = state.hero.x;
      const hy = state.hero.y - cameraY - 58;
      drawChainTicks(ctx, hx, hy, state.chain, state.chain >= 8 ? COLORS.snap : COLORS.rockHold, Math.max(0, Math.sin(timeSeconds * 8)) * (state.chain >= 8 ? 1 : 0));
    }
  }

  drawSpeakerButton(ctx, muted);

  if (state.mode === 'RESULTS') {
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,17,0.6)';
    ctx.fillRect(0, 0, CFG.W, CFG.H);
    ctx.fillStyle = '#1E252A';
    ctx.strokeStyle = palette.strata;
    ctx.lineWidth = 4;
    ctx.beginPath();
    drawRoundedRectPath(ctx, 72, 132, 576, 760, 24);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    drawOutlinedText(ctx, `${Math.floor(state.heightM)}m`, CFG.W / 2, 230, 112, fontReady);

    const rows = [
      { icon: 'score', value: state.score, y: 390 },
      { icon: 'best', value: Math.floor(state.bestHeightM), y: 480 },
      { icon: 'chain', value: state.longestChain, y: 570 },
      { icon: 'snap', value: state.stats.snaps, y: 660 },
      { icon: 'bolt', value: state.stats.overcharges, y: 750 },
    ];
    for (const row of rows) {
      const x = 205;
      if (row.icon === 'best') drawFlag(ctx, x, row.y, 54, COLORS.cap);
      else if (row.icon === 'chain') drawChainTicks(ctx, x, row.y + 16, Math.min(8, row.value), COLORS.rockHold, 0);
      else if (row.icon === 'snap') drawSnapStar(ctx, x, row.y, 54, COLORS.snap);
      else if (row.icon === 'bolt') drawBolt(ctx, x, row.y, 58, COLORS.charge);
      else drawCairnIcon(ctx, x, row.y, 62, '#B8A890');
      drawOutlinedText(ctx, String(row.value), 285, row.y, 58, fontReady, 'left');
    }

    if (state.resultsLock === 0) drawRestartCue(ctx, timeSeconds);
  }
  ctx.restore();
}
