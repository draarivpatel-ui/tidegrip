import { CFG } from '../config.js';
import { COLORS } from './palette.js';
import { findCatchCandidate } from '../sim/hero.js';
import { drawRoundedRectPath } from './path.js';

function visible(y) {
  return y > -120 && y < CFG.H + 120;
}

export function drawRock(ctx, x, y) {
  ctx.save();
  const baseAlpha = ctx.globalAlpha;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 5, 27, 20, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.rockHold;
  ctx.strokeStyle = '#1B2126';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 26, y + 6);
  ctx.quadraticCurveTo(x - 24, y - 16, x - 4, y - 20);
  ctx.quadraticCurveTo(x + 22, y - 19, x + 26, y + 2);
  ctx.quadraticCurveTo(x + 20, y + 18, x - 2, y + 17);
  ctx.quadraticCurveTo(x - 20, y + 17, x - 26, y + 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLORS.rockShadow;
  ctx.globalAlpha = 0.45 * baseAlpha;
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 7, 13, 6, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.5 * baseAlpha;
  ctx.fillStyle = '#FFF8EC';
  ctx.beginPath();
  ctx.ellipse(x - 8, y - 10, 9, 4, -0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function chalkPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-24, -18);
  ctx.lineTo(14, -24);
  ctx.lineTo(26, -4);
  ctx.lineTo(18, 20);
  ctx.lineTo(-22, 16);
  ctx.closePath();
}

function drawChalk(ctx, x, y, hold) {
  ctx.save();
  const baseAlpha = ctx.globalAlpha;
  ctx.translate(x, y);
  ctx.rotate(0.08);
  ctx.save();
  ctx.translate(4, 5);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  chalkPath(ctx);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#F7F4EE';
  ctx.strokeStyle = '#1B2126';
  ctx.lineWidth = 3;
  chalkPath(ctx);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#D9D2C4';
  ctx.globalAlpha = 0.8 * baseAlpha;
  ctx.beginPath();
  ctx.moveTo(2, 2);
  ctx.lineTo(26, -4);
  ctx.lineTo(18, 20);
  ctx.lineTo(-6, 18);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = baseAlpha;

  if (hold.chalkSteps >= CFG.CHALK_CRACK_STEPS) {
    ctx.strokeStyle = COLORS.crack;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -18);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-12, 8);
    ctx.moveTo(5, -19);
    ctx.lineTo(1, -6);
    ctx.lineTo(13, 9);
    if (hold.chalkSteps > CFG.CHALK_CRACK_STEPS + 12) {
      ctx.moveTo(-20, 2);
      ctx.lineTo(17, -2);
    }
    ctx.stroke();
  }

  ctx.fillStyle = '#F7F4EE';
  ctx.globalAlpha = 0.55 * baseAlpha;
  ctx.beginPath();
  ctx.ellipse(-9, 26, 2.4, 1.5, 0.2, 0, Math.PI * 2);
  ctx.ellipse(13, 25, 2.1, 1.4, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawKite(ctx, x, y, timeSeconds) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,244,224,0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, y - 14);
  ctx.quadraticCurveTo(x + 70, y - 160, x + 130, -80);
  ctx.stroke();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.moveTo(5, -24);
  ctx.lineTo(32, 3);
  ctx.lineTo(5, 31);
  ctx.lineTo(-22, 3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.kite;
  ctx.strokeStyle = '#1B2126';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(27, 0);
  ctx.lineTo(0, 28);
  ctx.lineTo(-27, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#B75C2A';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -28);
  ctx.lineTo(0, 28);
  ctx.moveTo(-27, 0);
  ctx.lineTo(27, 0);
  ctx.stroke();
  ctx.strokeStyle = COLORS.kite;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 5; i += 1) {
    const yy = 31 + i * 9;
    const xx = Math.sin(timeSeconds * 5 + i) * (5 + i);
    if (i === 0) ctx.moveTo(0, 28);
    ctx.lineTo(xx, yy);
  }
  ctx.stroke();
  ctx.restore();
}

function drawRod(ctx, x, y, hold) {
  ctx.save();
  const baseAlpha = ctx.globalAlpha;
  ctx.translate(x, y);
  const glow = hold.charge;
  if (glow > 0.02) {
    ctx.globalAlpha = (0.22 + glow * 0.45) * baseAlpha;
    ctx.fillStyle = COLORS.charge;
    ctx.beginPath();
    ctx.ellipse(0, 0, 34 + glow * 12, 48 + glow * 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = baseAlpha;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  drawRoundedRectPath(ctx, -15, -42, 34, 88, 17);
  ctx.fill();
  ctx.fillStyle = COLORS.rod;
  ctx.strokeStyle = '#1B2126';
  ctx.lineWidth = 3;
  ctx.beginPath();
  drawRoundedRectPath(ctx, -19, -46, 34, 88, 17);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = glow > 0.05 ? COLORS.charge : '#6F3F2B';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(2, -34);
  ctx.lineTo(-8, -12);
  ctx.lineTo(5, -8);
  ctx.lineTo(-5, 17);
  ctx.stroke();
  if (glow > 0.05) {
    ctx.fillStyle = COLORS.charge;
    ctx.globalAlpha = glow * baseAlpha;
    ctx.fillRect(-15, 38 - 80 * glow, 26, 80 * glow);
    ctx.globalAlpha = baseAlpha;
  }
  ctx.restore();
}

const titleFadeStates = new WeakMap();

function titleFade(state, timeSeconds) {
  let entry = titleFadeStates.get(state);
  if (!entry) {
    entry = { playStartedAt: null };
    titleFadeStates.set(state, entry);
  }
  if (state.mode === 'TITLE') {
    entry.playStartedAt = null;
    return 0;
  }
  if (entry.playStartedAt === null) entry.playStartedAt = timeSeconds;
  return Math.max(0, Math.min(1, (timeSeconds - entry.playStartedAt) / 0.35));
}

export function drawHolds(ctx, state, cameraY, timeSeconds, fontPulse = 0) {
  const hero = state.hero;
  const catchCandidate = hero.mode === 'AIR' ? findCatchCandidate(hero, state.world, state.step) : null;
  const catchTargetId = catchCandidate?.hold.id ?? null;
  const fade = titleFade(state, timeSeconds);
  for (const hold of state.world.holds) {
    if (hold.broken) continue;
    if (state.mode === 'TITLE' && hold.y < 660) continue;
    const y = hold.y - cameraY;
    if (!visible(y)) continue;
    const x = hold.x;
    const dx = hero.x - hold.x;
    const dy = hero.y - hold.y;
    const inReach = hero.mode === 'AIR' && Math.hypot(dx, dy) <= CFG.ARM_R + hold.pad;
    if (inReach || hold.id === catchTargetId) {
      const target = hold.id === catchTargetId;
      const pulse = 1 + 0.08 * Math.sin(timeSeconds * 8);
      ctx.save();
      ctx.globalAlpha = target ? 0.9 : 0.25;
      ctx.strokeStyle = COLORS.rockHold;
      ctx.lineWidth = target ? 4 : 3;
      ctx.beginPath();
      ctx.arc(x, y, (CFG.ARM_R + hold.pad) * 0.28 * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    if (hold.y < 660) ctx.globalAlpha = fade;
    if (hold.type === 'chalk') drawChalk(ctx, x, y, hold);
    else if (hold.type === 'kite') drawKite(ctx, x, y, timeSeconds);
    else if (hold.type === 'rod') drawRod(ctx, x, y, hold);
    else drawRock(ctx, x, y);
    ctx.restore();
  }

  if (state.mode === 'TITLE') {
    const hold0 = state.world.holds.find((hold) => hold.id === 'h0');
    if (hold0) {
      const y = hold0.y - cameraY;
      const pulse = 1 + 0.12 * Math.sin(timeSeconds * (Math.PI * 2 / 1.1));
      ctx.save();
      ctx.globalAlpha = 0.42 + 0.22 * Math.sin(timeSeconds * 5.7);
      ctx.strokeStyle = COLORS.chalk;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(hold0.x, y, 38 * pulse, 30 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(hold0.x, y, 19 * pulse, 15 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}
