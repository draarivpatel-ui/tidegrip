import { CFG } from '../config.js';
import { COLORS } from './palette.js';

function makeParticle() {
  return { live: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff', gravity: 0, shape: 'dot' };
}

export function createFx() {
  const particles = Array.from({ length: 400 }, makeParticle);
  let cursor = 0;
  return {
    particles,
    trauma: 0,
    flash: 0,
    flashColor: '#FFFFFF',
    zoomPulse: 0,
    lightning: null,
    ricochetRings: [],
    ricochetGhosts: [],
    spawn(x, y, count, options = {}) {
      for (let i = 0; i < count; i += 1) {
        const p = particles[cursor];
        cursor = (cursor + 1) % particles.length;
        const angle = (options.angle ?? Math.PI * 2 * (i / Math.max(1, count))) + (options.spread ?? 0) * (Math.sin(i * 12.9898) * 0.5);
        const speed = (options.speed ?? 120) * (0.45 + 0.55 * ((i * 37 % 101) / 100));
        p.live = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * speed + (options.vx ?? 0);
        p.vy = Math.sin(angle) * speed + (options.vy ?? 0);
        p.maxLife = options.life ?? 0.55;
        p.life = p.maxLife;
        p.size = (options.size ?? 4) * (0.65 + 0.35 * ((i * 17 % 31) / 30));
        p.color = options.color ?? COLORS.rockHold;
        p.gravity = options.gravity ?? 500;
        p.shape = options.shape ?? 'dot';
      }
    },
    addTrauma(amount) {
      this.trauma = Math.min(1, this.trauma + amount);
    },
    update(dt, frozen = false) {
      this.trauma = Math.max(0, this.trauma - 1.6 * dt);
      this.flash = Math.max(0, this.flash - dt * 6);
      this.zoomPulse = Math.max(0, this.zoomPulse - dt * 6);
      if (this.lightning) {
        this.lightning.frames -= 1;
        if (this.lightning.frames <= 0) this.lightning = null;
      }
      if (frozen) return;
      for (const ring of this.ricochetRings) ring.age += dt;
      this.ricochetRings = this.ricochetRings.filter((ring) => ring.age <= 0.18);
      for (const ghost of this.ricochetGhosts) ghost.age += dt;
      this.ricochetGhosts = this.ricochetGhosts.filter((ghost) => ghost.age <= 0.18);
      for (const p of particles) {
        if (!p.live) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.live = false;
          continue;
        }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    },
    draw(ctx, cameraY) {
      for (const ring of this.ricochetRings) {
        const t = Math.max(0, Math.min(1, ring.age / 0.18));
        const sy = ring.y - cameraY;
        ctx.save();
        ctx.globalAlpha = 0.9 * (1 - t);
        ctx.strokeStyle = COLORS.ricochet;
        ctx.lineWidth = 5 - 2 * t;
        ctx.beginPath();
        ctx.arc(ring.x, sy, 26 + 44 * t, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      for (const ghost of this.ricochetGhosts) {
        const fade = Math.max(0, 1 - ghost.age / 0.18);
        const length = Math.max(1, Math.hypot(ghost.vx, ghost.vy));
        const ux = ghost.vx / length;
        const uy = ghost.vy / length;
        for (let i = 1; i <= 3; i += 1) {
          const sy = ghost.y - cameraY - uy * i * 18;
          const sx = ghost.x - ux * i * 18;
          ctx.save();
          ctx.globalAlpha = 0.24 * fade * (1 - i * 0.18);
          ctx.fillStyle = COLORS.ricochet;
          ctx.beginPath();
          ctx.ellipse(sx, sy, 14, 23, Math.atan2(uy, ux) - Math.PI / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(sx, sy - 28, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
      for (const p of particles) {
        if (!p.live) continue;
        const alpha = Math.max(0, p.life / p.maxLife);
        const sy = p.y - cameraY;
        if (sy < -80 || sy > CFG.H + 80) continue;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.shape === 'dash') {
          ctx.save();
          ctx.translate(p.x, sy);
          ctx.rotate(Math.atan2(p.vy, p.vx));
          ctx.fillRect(-p.size * 1.8, -p.size * 0.25, p.size * 3.6, p.size * 0.5);
          ctx.restore();
        } else if (p.shape === 'chunk') {
          ctx.save();
          ctx.translate(p.x, sy);
          ctx.rotate((p.x + p.y) * 0.02);
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.75);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, sy, p.size * alpha, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}

function eventPosition(event, state) {
  const hold = event.holdId ? state.world.holds.find((candidate) => candidate.id === event.holdId) : null;
  return {
    x: hold?.x ?? state.hero.x,
    y: hold?.y ?? state.hero.y,
  };
}

export function fxEvents(fx, events, state, reduced = false) {
  const traumaScale = reduced ? 0.5 : 1;
  for (const event of events) {
    const pos = eventPosition(event, state);
    if (event.type === 'catch') {
      fx.addTrauma(0.12 * traumaScale);
      fx.spawn(pos.x, pos.y, 10, { color: COLORS.rockHold, speed: 95, size: 3, life: 0.45, gravity: 260 });
    } else if (event.type === 'snap') {
      fx.addTrauma(0.18 * traumaScale);
      fx.zoomPulse = 1;
      fx.spawn(pos.x, pos.y, 16, { color: COLORS.snap, speed: 180, size: 3.5, life: 0.55, gravity: 80, shape: 'dash' });
    } else if (event.type === 'kick') {
      const side = state.hero.x >= pos.x ? 1 : -1;
      fx.spawn(state.hero.x, state.hero.y + CFG.FOOT_DROP, 8, {
        color: COLORS.chalk,
        speed: 140,
        size: 3,
        life: 0.35,
        gravity: 500,
        angle: Math.PI / 2 - side * 0.55,
        spread: 0.5,
      });
    } else if (event.type === 'ricochet') {
      fx.addTrauma(0.22 * traumaScale);
      fx.ricochetRings.push({ x: state.hero.x, y: state.hero.y, age: 0 });
      fx.ricochetGhosts.push({
        x: state.hero.x,
        y: state.hero.y,
        vx: event.vx ?? state.hero.vx,
        vy: event.vy ?? state.hero.vy,
        age: 0,
      });
      fx.spawn(pos.x, pos.y, 6, { color: COLORS.ricochet, speed: 210, size: 4, life: 0.35, gravity: 0, shape: 'dash' });
    } else if (event.type === 'crack') {
      fx.addTrauma(0.05 * traumaScale);
      fx.spawn(pos.x, pos.y, 4, { color: COLORS.chalk, speed: 75, size: 4, life: 0.4, gravity: 500, shape: 'chunk' });
    } else if (event.type === 'break') {
      fx.addTrauma(0.30 * traumaScale);
      fx.spawn(pos.x, pos.y, 24, { color: COLORS.chalk, speed: 170, size: 5, life: 0.8, gravity: 900, shape: 'chunk' });
    } else if (event.type === 'overcharge' || event.type === 'strike') {
      fx.addTrauma((event.type === 'strike' ? 0.60 : 0.45) * traumaScale);
      fx.flash = reduced ? 0.25 : event.type === 'strike' ? 0.5 : 0.35;
      fx.flashColor = COLORS.lightning;
      fx.lightning = { x: pos.x, y: pos.y, frames: 8, seed: (event.step ?? 0) % 97 };
      fx.spawn(pos.x, pos.y, event.type === 'strike' ? 20 : 30, { color: COLORS.charge, speed: 240, size: 4, life: 0.55, gravity: 40, shape: 'dash' });
    } else if (event.type === 'splash') {
      fx.addTrauma(0.80 * traumaScale);
      fx.spawn(state.hero.x, state.tide.y, 60, { color: '#E9F1EC', speed: 280, size: 5, life: 0.9, gravity: 700 });
      fx.spawn(state.hero.x, state.hero.y + 20, 8, { color: '#FFE7A3', speed: 120, size: 3.5, life: 0.45, gravity: 420 });
    } else if (event.type === 'bonk') {
      fx.addTrauma(0.08 * traumaScale);
      fx.spawn(state.hero.x, state.hero.y, 5, { color: '#9B927F', speed: 100, size: 3, life: 0.4, gravity: 600, shape: 'chunk' });
    }
  }
}
