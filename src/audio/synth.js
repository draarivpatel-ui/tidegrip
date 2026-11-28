const SCALE = [293.66, 329.63, 369.99, 440.00, 493.88, 587.33, 659.26, 739.99, 880.00, 987.77, 1174.66];

function now(ctx) {
  return ctx.currentTime || 0;
}

function noiseBuffer(ctx, seconds = 1) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 123456789;
  for (let i = 0; i < length; i += 1) {
    seed = (1664525 * seed + 1013904223) >>> 0;
    data[i] = (seed / 4294967296) * 2 - 1;
  }
  return buffer;
}

export function createSynth(audio) {
  let bus = null;
  let noise = null;
  let grip = null;
  let rod = null;
  let sea = null;
  let nextPulseAt = 0;

  function context() {
    return audio.getContext();
  }

  function ensureBus() {
    const ctx = context();
    const master = audio.getMasterGain();
    if (!ctx || !master) return null;
    if (!bus) {
      const busGain = ctx.createGain();
      busGain.gain.value = 0.9;
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.12;
      busGain.connect(compressor);
      compressor.connect(master);
      bus = busGain;
    }
    if (!noise) noise = noiseBuffer(ctx, 2);
    return bus;
  }

  function canSound() {
    const ctx = context();
    return Boolean(ctx && ensureBus() && ctx.state === 'running' && !audio.isMuted());
  }

  function envelopeGain(ctx, destination, start, attack, peak, decay) {
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(peak, start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
    gain.connect(destination);
    return gain;
  }

  function osc(ctx, type, frequency, destination, start, stop) {
    const node = ctx.createOscillator();
    node.type = type;
    node.frequency.setValueAtTime(frequency, start);
    node.connect(destination);
    node.start(start);
    node.stop(stop);
    return node;
  }

  function noiseSource(ctx, destination, start, stop, filterType = null, frequency = 1000, q = 1) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    let out = source;
    if (filterType) {
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(frequency, start);
      filter.Q.value = q;
      source.connect(filter);
      out = filter;
    }
    out.connect(destination);
    source.start(start);
    source.stop(stop);
    return { source, filter: filterType ? out : null };
  }

  function pluck(chain) {
    if (!canSound()) return false;
    const ctx = context();
    const out = ensureBus();
    const t = now(ctx) + 0.005;
    const f = SCALE[Math.min(10, Math.max(0, chain))];
    const env = envelopeGain(ctx, out, t, 0.003, 0.22, 0.18);
    osc(ctx, 'triangle', f, env, t, t + 0.22);
    const low = envelopeGain(ctx, out, t, 0.003, 0.09, 0.16);
    osc(ctx, 'sine', f / 2, low, t, t + 0.2);
    const clickEnv = envelopeGain(ctx, out, t, 0.001, 0.08, 0.015);
    noiseSource(ctx, clickEnv, t, t + 0.018, 'bandpass', 2400, 2);
    return true;
  }

  function releaseSnap() {
    if (!canSound()) return false;
    const ctx = context();
    const out = ensureBus();
    const t = now(ctx) + 0.003;
    const burst = envelopeGain(ctx, out, t, 0.002, 0.18, 0.025);
    noiseSource(ctx, burst, t, t + 0.03, 'highpass', 3000, 0.8);
    const sweepEnv = envelopeGain(ctx, out, t, 0.002, 0.12, 0.06);
    const o = osc(ctx, 'sine', 900, sweepEnv, t, t + 0.07);
    o.frequency.exponentialRampToValueAtTime(300, t + 0.06);
    return true;
  }

  function bell() {
    if (!canSound()) return false;
    const ctx = context();
    const out = ensureBus();
    const t = now(ctx) + 0.002;
    for (const [frequency, gainValue] of [[1318.5, 0.12], [1975.5, 0.055]]) {
      const env = envelopeGain(ctx, out, t, 0.004, gainValue, 0.6);
      osc(ctx, 'sine', frequency, env, t, t + 0.68);
    }
    return true;
  }

  function chirp() {
    if (!canSound()) return false;
    const ctx = context();
    const out = ensureBus();
    const t = now(ctx) + 0.002;
    const env = envelopeGain(ctx, out, t, 0.002, 0.17, 0.075);
    const o = osc(ctx, 'sine', 1320, env, t, t + 0.1);
    o.frequency.exponentialRampToValueAtTime(2350, t + 0.07);
    const overtone = envelopeGain(ctx, out, t, 0.002, 0.06, 0.045);
    osc(ctx, 'triangle', 2640, overtone, t, t + 0.06);
    return true;
  }

  function kickScuff() {
    if (!canSound()) return false;
    const ctx = context();
    const out = ensureBus();
    const t = now(ctx) + 0.002;
    const env = envelopeGain(ctx, out, t, 0.004, 0.126, 0.065);
    noiseSource(ctx, env, t, t + 0.075, 'bandpass', 760, 0.9);
    return true;
  }

  function crackle(big = false) {
    if (!canSound()) return false;
    const ctx = context();
    const out = ensureBus();
    const t = now(ctx) + 0.002;
    if (big) {
      const env = envelopeGain(ctx, out, t, 0.004, 0.20, 0.22);
      noiseSource(ctx, env, t, t + 0.23, 'lowpass', 400, 0.7);
    } else {
      for (let i = 0; i < 3; i += 1) {
        const at = t + i * 0.024;
        const env = envelopeGain(ctx, out, at, 0.001, 0.09, 0.008);
        noiseSource(ctx, env, at, at + 0.012, 'bandpass', 1500 + i * 600, 2);
      }
    }
    return true;
  }

  function overcharge() {
    if (!canSound()) return false;
    const ctx = context();
    const out = ensureBus();
    const t = now(ctx) + 0.002;
    for (const f of [146.83, 220, 293.66, 369.99]) {
      const env = envelopeGain(ctx, out, t, 0.006, 0.08, 0.4);
      osc(ctx, 'sine', f, env, t, t + 0.48);
    }
    const swell = envelopeGain(ctx, out, t, 0.08, 0.10, 0.25);
    noiseSource(ctx, swell, t, t + 0.36, 'highpass', 1000, 0.8);
    return true;
  }

  function thunder() {
    if (!canSound()) return false;
    const ctx = context();
    const out = ensureBus();
    const t = now(ctx) + 0.002;
    const env = envelopeGain(ctx, out, t, 0.006, 0.28, 0.8);
    const n = noiseSource(ctx, env, t, t + 0.84, 'lowpass', 8000, 0.6);
    if (n.filter) n.filter.frequency.exponentialRampToValueAtTime(200, t + 0.8);
    const thump = envelopeGain(ctx, out, t, 0.004, 0.18, 0.3);
    osc(ctx, 'sine', 45, thump, t, t + 0.34);
    return true;
  }

  function splash() {
    if (!canSound()) return false;
    const ctx = context();
    const out = ensureBus();
    const t = now(ctx) + 0.002;
    const sineEnv = envelopeGain(ctx, out, t, 0.004, 0.2, 0.25);
    const o = osc(ctx, 'sine', 90, sineEnv, t, t + 0.28);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.25);
    const noiseEnv = envelopeGain(ctx, out, t, 0.008, 0.19, 0.4);
    noiseSource(ctx, noiseEnv, t, t + 0.42, 'lowpass', 600, 0.7);
    return true;
  }

  function gong() {
    if (!canSound()) return false;
    const ctx = context();
    const out = ensureBus();
    const t = now(ctx) + 0.002;
    for (const [frequency, peak] of [[146.8, 0.12], [220, 0.07]]) {
      const env = envelopeGain(ctx, out, t, 0.01, peak, 1.6);
      osc(ctx, 'sine', frequency, env, t, t + 1.75);
    }
    return true;
  }

  function startGrip() {
    const ctx = context();
    if (!ctx || !ensureBus() || grip) return;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 70;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 4;
    filter.frequency.value = 300;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    o.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    o.start();
    grip = { osc: o, filter, gain };
  }

  function startRod() {
    const ctx = context();
    if (!ctx || !ensureBus() || rod) return;
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 120;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 600;
    const tremolo = ctx.createGain();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 6;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.5;
    lfo.connect(lfoGain);
    lfoGain.connect(tremolo.gain);
    o.connect(filter);
    filter.connect(tremolo);
    tremolo.connect(gain);
    gain.connect(bus);
    o.start();
    lfo.start();
    rod = { osc: o, filter, gain, lfo, tremolo };
  }

  function startSea() {
    const ctx = context();
    if (!ctx || !ensureBus() || sea) return;
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 500;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    source.start();
    sea = { source, filter, gain, phase: 0 };
  }

  function stopVoice(voice) {
    if (!voice) return;
    const ctx = context();
    const t = ctx ? now(ctx) : 0;
    try {
      if (voice.gain) voice.gain.gain.linearRampToValueAtTime(0, t + 0.04);
      for (const key of ['osc', 'source', 'lfo']) {
        if (voice[key]) voice[key].stop(t + 0.06);
      }
    } catch (_) {
    }
  }

  function stopSustained() {
    stopVoice(grip);
    stopVoice(rod);
    stopVoice(sea);
    grip = null;
    rod = null;
    sea = null;
    nextPulseAt = 0;
  }

  function update(state, paused = false) {
    const ctx = context();
    if (!ctx || !ensureBus()) return;
    if (paused || state.mode === 'SPLASH' || state.mode === 'RESULTS' || ctx.state !== 'running') {
      stopSustained();
      return;
    }
    if (state.mode === 'PLAY' || state.mode === 'TITLE') startSea();
    if (state.mode === 'PLAY' && state.hero.mode === 'GRIP') {
      startGrip();
      const hold = state.world.holds.find((candidate) => candidate.id === state.hero.holdId);
      const energy = Math.min(1, Math.abs(state.hero.omega) / 8);
      const t = now(ctx);
      grip.osc.frequency.setTargetAtTime(70 + 40 * energy, t, 0.03);
      grip.filter.frequency.setTargetAtTime(300 + 1100 * energy, t, 0.04);
      grip.gain.gain.setTargetAtTime(0.03 + 0.04 * energy, t, 0.04);
      if (hold?.type === 'rod') {
        startRod();
        rod.osc.frequency.setTargetAtTime(120 + 360 * hold.charge, t, 0.03);
        rod.lfo.frequency.setTargetAtTime(6 + 18 * hold.charge, t, 0.03);
        rod.gain.gain.setTargetAtTime(0.04, t, 0.04);
      } else if (rod) {
        stopVoice(rod);
        rod = null;
      }
    } else {
      if (grip) {
        stopVoice(grip);
        grip = null;
      }
      if (rod) {
        stopVoice(rod);
        rod = null;
      }
    }
    if (sea) {
      const t = now(ctx);
      sea.phase += 0.016;
      const lfo = 0.5 + 0.5 * Math.sin(sea.phase * Math.PI * 2 * 0.08);
      sea.gain.gain.setTargetAtTime(0.02 + 0.04 * lfo, t, 0.08);
    }

    if (state.mode === 'PLAY' && state.tide.started) {
      const distance = Math.max(0, state.tide.y - state.hero.y);
      const closeness = Math.max(0, Math.min(1, (900 - distance) / 600));
      const interval = 0.9 - 0.52 * closeness;
      const t = now(ctx);
      if (nextPulseAt < t) nextPulseAt = t + 0.03;
      while (nextPulseAt < t + 0.1) {
        const env = envelopeGain(ctx, bus, nextPulseAt, 0.002, 0.05 + 0.07 * closeness, 0.12);
        osc(ctx, 'sine', 55, env, nextPulseAt, nextPulseAt + 0.15);
        nextPulseAt += interval;
      }
    }
  }

  return {
    update,
    stopSustained,
    catchPluck: pluck,
    releaseSnap,
    snapBell: bell,
    ricochetChirp: chirp,
    kickScuff,
    chalkCrack: () => crackle(false),
    chalkBreak: () => crackle(true),
    overcharge,
    thunder,
    splash,
    zoneGong: gong,
    get bus() { return bus; },
  };
}
