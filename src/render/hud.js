import { CFG } from '../config.js';
import { COLORS } from './palette.js';
import { drawSpeaker, drawFlag, drawSnapStar, drawBolt, drawChainTicks } from './glyphs.js';

function fontFamily(ready) {
  return ready ? 'TidegripDisplay, system-ui, sans-serif' : 'system-ui, sans-serif';
}

export function drawHud(ctx, state, palette, fontReady, muted, timeSeconds, cameraY = 0) {
  const color = palette.hud;
  const inverse = palette.hudInverse;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  if (state.mode === 'PLAY' || state.mode === 'SPLASH') {
    const text = `${Math.floor(state.heightM)}m`;
    ctx.font = `86px ${fontFamily(fontReady)}`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = inverse;
    ctx.globalAlpha = 0.88;
    ctx.strokeText(text, CFG.W / 2, 74);
    ctx.fillStyle = color;
    ctx.fillText(text, CFG.W / 2, 74);
    ctx.globalAlpha = 1;
    if (state.chain > 0) {
      const hx = state.hero.x;
      const hy = state.hero.y - cameraY - 58;
      drawChainTicks(ctx, hx, hy, state.chain, state.chain >= 8 ? COLORS.snap : COLORS.rockHold, Math.max(0, Math.sin(timeSeconds * 8)) * (state.chain >= 8 ? 1 : 0));
    }
  }

  if (state.mode === 'TITLE' || state.mode === 'RESULTS') {
    drawSpeaker(ctx, CFG.W - 54, 58, 48, color, muted);
  }

  if (state.mode === 'RESULTS') {
    ctx.save();
    ctx.globalAlpha = 0.86;
    ctx.fillStyle = palette.wall;
    ctx.strokeStyle = palette.strata;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(92, 142, CFG.W - 184, 690, 24);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    const heightText = `${Math.floor(state.heightM)}m`;
    ctx.font = `112px ${fontFamily(fontReady)}`;
    ctx.lineWidth = 10;
    ctx.strokeStyle = inverse;
    ctx.strokeText(heightText, CFG.W / 2, 230);
    ctx.fillStyle = color;
    ctx.fillText(heightText, CFG.W / 2, 230);

    const rows = [
      { icon: 'score', value: state.score, y: 390 },
      { icon: 'best', value: Math.floor(state.bestHeightM), y: 480 },
      { icon: 'chain', value: state.longestChain, y: 570 },
      { icon: 'snap', value: state.stats.snaps, y: 660 },
      { icon: 'bolt', value: state.stats.overcharges, y: 750 },
    ];
    ctx.textAlign = 'left';
    for (const row of rows) {
      const x = 205;
      if (row.icon === 'best') drawFlag(ctx, x, row.y, 54, COLORS.cap);
      else if (row.icon === 'chain') drawChainTicks(ctx, x, row.y + 16, Math.min(8, row.value), COLORS.rockHold, 0);
      else if (row.icon === 'snap') drawSnapStar(ctx, x, row.y, 54, COLORS.snap);
      else if (row.icon === 'bolt') drawBolt(ctx, x, row.y, 58, COLORS.charge);
      else {
        ctx.fillStyle = COLORS.rockHold;
        ctx.beginPath();
        ctx.moveTo(x - 24, row.y + 22);
        ctx.lineTo(x, row.y - 26);
        ctx.lineTo(x + 24, row.y + 22);
        ctx.closePath();
        ctx.fill();
      }
      ctx.font = `58px ${fontFamily(fontReady)}`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = inverse;
      ctx.fillStyle = color;
      ctx.strokeText(String(row.value), 285, row.y);
      ctx.fillText(String(row.value), 285, row.y);
    }
  }
  ctx.restore();
}
