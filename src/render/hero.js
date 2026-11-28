import { CFG } from '../config.js';
import { COLORS } from './palette.js';
import { snapQuality } from '../sim/hero.js';

function limb(ctx, x0, y0, x1, y1, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function ensureTail(renderState, x, y) {
  if (!renderState.tail) {
    renderState.tail = Array.from({ length: 10 }, (_, i) => ({ x, y: y + i * 5, px: x, py: y + i * 5 }));
  }
}

function updateTail(renderState, x, y, dt, vx, vy) {
  ensureTail(renderState, x, y);
  const nodes = renderState.tail;
  if (Math.hypot(nodes[1].x - x, nodes[1].y - y) > 180) {
    renderState.tail = null;
    ensureTail(renderState, x, y);
  }
  const freshNodes = renderState.tail;
  freshNodes[0].x = x;
  freshNodes[0].y = y;
  freshNodes[0].px = x;
  freshNodes[0].py = y;
  const step = Math.min(0.033, Math.max(0.001, dt));
  for (let i = 1; i < freshNodes.length; i += 1) {
    const n = freshNodes[i];
    const ox = n.x;
    const oy = n.y;
    n.x += (n.x - n.px) * 0.82 - vx * step * 0.08;
    n.y += (n.y - n.py) * 0.82 + 130 * step * step - vy * step * 0.04;
    n.px = ox;
    n.py = oy;
    const prev = freshNodes[i - 1];
    const dx = n.x - prev.x;
    const dy = n.y - prev.y;
    const d = Math.max(0.001, Math.hypot(dx, dy));
    const target = 6.5;
    n.x = prev.x + (dx / d) * target;
    n.y = prev.y + (dy / d) * target;
  }
}

function drawTail(ctx, renderState) {
  const nodes = renderState.tail;
  if (!nodes) return;
  ctx.strokeStyle = COLORS.cap;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(nodes[0].x, nodes[0].y);
  for (let i = 1; i < nodes.length; i += 1) ctx.lineTo(nodes[i].x, nodes[i].y);
  ctx.stroke();
  ctx.strokeStyle = COLORS.capLight;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(nodes[3].x, nodes[3].y);
  for (let i = 4; i < nodes.length; i += 1) ctx.lineTo(nodes[i].x, nodes[i].y);
  ctx.stroke();
}

function latestRelease(state) {
  for (let i = state.eventLog.length - 1; i >= 0; i -= 1) {
    if (state.eventLog[i].type === 'release') return state.eventLog[i];
  }
  return null;
}

function updateTrail(renderState, state, x, worldY, dt) {
  for (const point of renderState.trail) point.age += dt;
  renderState.trail = renderState.trail.filter((point) => point.age <= 0.25);
  renderState.trailTimer = (renderState.trailTimer ?? 0) + dt;
  if (heroIsAirborne(state.hero) && renderState.trailTimer >= 0.031) {
    const release = latestRelease(state);
    renderState.trail.unshift({ x, y: worldY, age: 0, snap: release?.snap === true });
    if (renderState.trail.length > 8) renderState.trail.pop();
    renderState.trailTimer = 0;
  }
}

function drawTrail(ctx, renderState, cameraY) {
  for (let i = renderState.trail.length - 1; i >= 0; i -= 1) {
    const point = renderState.trail[i];
    const fade = Math.max(0, 1 - point.age / 0.25);
    ctx.globalAlpha = 0.34 * fade;
    ctx.fillStyle = point.snap ? COLORS.snap : '#FFF4E0';
    ctx.beginPath();
    ctx.ellipse(point.x, point.y - cameraY, 12 * fade + 4, 18 * fade + 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function heroIsAirborne(hero) {
  return hero.mode === 'AIR' || hero.mode === 'SLIP';
}

function drawPumpArc(ctx, state, cameraY) {
  const hero = state.hero;
  if (hero.mode !== 'GRIP' || !hero.holdId) return;
  const hold = state.world.holds.find((candidate) => candidate.id === hero.holdId);
  if (!hold) return;
  const gR = CFG.G_SWING / CFG.ARM_R;
  const energy = 0.5 * hero.omega * hero.omega + gR * (1 - Math.cos(hero.theta));
  const cosine = Math.max(-1, Math.min(1, 1 - energy / gR));
  const amplitude = Math.min(CFG.THETA_HARD, Math.acos(cosine));
  const energyT = Math.max(0, Math.min(1, amplitude / CFG.THETA_HARD));
  const snapping = snapQuality(hero.theta, hero.omega).snap;
  ctx.save();
  ctx.strokeStyle = snapping ? COLORS.snap : '#EDE3D1';
  ctx.globalAlpha = 0.25 + 0.45 * energyT;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(hold.x, hold.y - cameraY, CFG.ARM_R + 14, Math.PI / 2 - amplitude, Math.PI / 2 + amplitude);
  ctx.stroke();
  ctx.restore();
}

function drawNightLanternGlow(ctx, state, x, y) {
  if (state.heightM < 260) return;
  const gradient = ctx.createRadialGradient(x, y + 18, 8, x, y + 18, 120);
  gradient.addColorStop(0, 'rgba(255,231,163,0.08)');
  gradient.addColorStop(1, 'rgba(255,231,163,0)');
  ctx.save();
  ctx.fillStyle = gradient;
  ctx.fillRect(x - 120, y - 102, 240, 240);
  ctx.restore();
}

function splashDim(state) {
  for (let i = state.eventLog.length - 1; i >= 0; i -= 1) {
    const event = state.eventLog[i];
    if (event.type !== 'splash') continue;
    return (state.step - event.gameStep) * CFG.STEP <= 0.2 ? 0.35 : 1;
  }
  return 1;
}

export function createHeroRenderState() {
  return { tail: null, trail: [], trailTimer: 0 };
}

export function drawHero(ctx, state, cameraY, alpha, dt, renderState, reduced = false) {
  const hero = state.hero;
  const x = hero.px + (hero.x - hero.px) * alpha;
  const y = hero.py + (hero.y - hero.py) * alpha - cameraY;
  const worldY = hero.py + (hero.y - hero.py) * alpha;

  if (!reduced) {
    updateTrail(renderState, state, x, worldY, dt);
    drawTrail(ctx, renderState, cameraY);
  } else if (renderState.trail.length) {
    renderState.trail.length = 0;
  }

  drawNightLanternGlow(ctx, state, x, y);
  drawPumpArc(ctx, state, cameraY);

  const capX = x;
  const capY = y - 38;
  updateTail(renderState, capX, capY, dt, hero.vx, hero.vy);
  drawTail(ctx, renderState);

  ctx.save();
  ctx.translate(x, y);
  const squash = hero.squashSteps > 0 ? 0.9 + hero.squashSteps * 0.025 : 1;
  ctx.scale(2 - squash, squash);

  const ink = COLORS.heroInk;
  const reaching = hero.mode === 'AIR' && (state.simLevel || state.step - hero.lastDownStep <= CFG.GRAB_BUFFER_STEPS);
  const falling = hero.vy > 220;
  const tucked = hero.vy < -160;

  limb(ctx, -8, 12, tucked ? -14 : -20, tucked ? 30 : falling ? 43 : 34, 8, ink);
  limb(ctx, 8, 12, tucked ? 12 : 20, tucked ? 31 : falling ? 42 : 34, 8, ink);
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.ellipse(0, 2, 17, 25, hero.mode === 'AIR' ? Math.max(-0.4, Math.min(0.4, hero.vx / 1600)) : 0, 0, Math.PI * 2);
  ctx.fill();

  const shoulderX = 0;
  const shoulderY = -16;
  if (hero.mode === 'GRIP' && hero.holdId) {
    const hold = state.world.holds.find((candidate) => candidate.id === hero.holdId);
    if (hold) {
      const hx = hold.x - x;
      const hy = hold.y - cameraY - y;
      limb(ctx, shoulderX, shoulderY, hx, hy, 7, ink);
      ctx.fillStyle = COLORS.chalkHand;
      ctx.beginPath();
      ctx.arc(hx, hy, 8, 0, Math.PI * 2);
      ctx.fill();
    }
    limb(ctx, shoulderX - 7, shoulderY + 3, -25, 12, 7, ink);
  } else if (reaching) {
    limb(ctx, shoulderX - 6, shoulderY, -21, -43, 7, ink);
    limb(ctx, shoulderX + 6, shoulderY, 20, -44, 7, ink);
    ctx.fillStyle = COLORS.chalkHand;
    ctx.beginPath();
    ctx.arc(-21, -43, 6, 0, Math.PI * 2);
    ctx.arc(20, -44, 6, 0, Math.PI * 2);
    ctx.fill();
  } else {
    limb(ctx, shoulderX - 7, shoulderY + 2, -24, 12, 7, ink);
    limb(ctx, shoulderX + 7, shoulderY + 2, 24, 10, 7, ink);
  }

  ctx.fillStyle = '#C98B67';
  ctx.beginPath();
  ctx.arc(0, -34, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.cap;
  ctx.beginPath();
  ctx.moveTo(-16, -39);
  ctx.quadraticCurveTo(-11, -57, 4, -55);
  ctx.quadraticCurveTo(18, -51, 16, -36);
  ctx.lineTo(-16, -36);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = COLORS.capLight;
  ctx.fillRect(-12, -41, 27, 4);

  ctx.fillStyle = '#2B1D18';
  ctx.fillRect(-13, 15, 26, 5);
  const lanternAlpha = splashDim(state);
  for (let i = 0; i < state.lanterns; i += 1) {
    const lx = -12 + i * 10;
    ctx.save();
    ctx.globalAlpha = lanternAlpha;
    ctx.fillStyle = '#FFE7A3';
    ctx.fillRect(lx, 19, 7, 9);
    ctx.strokeStyle = '#1B2126';
    ctx.lineWidth = 2;
    ctx.strokeRect(lx, 19, 7, 9);
    ctx.restore();
  }
  ctx.restore();
}
