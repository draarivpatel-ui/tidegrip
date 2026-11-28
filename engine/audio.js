function positiveFinite(value, name) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number`);
  }
}

export function createAudioEngine(options = {}) {
  const AudioContextClass = options.AudioContextClass
    ?? globalThis.AudioContext
    ?? globalThis.webkitAudioContext
    ?? null;
  let context = options.context ?? null;
  let masterGain = null;
  let muted = options.muted === true;
  const armSessions = new Set();
  let observedContext = null;
  let detachContextStateListener = null;
  let lifecycleVersion = 0;
  let invalidationVersion = 0;
  let closeInProgress = false;
  let pendingClose = null;
  let syncingGestureListeners = false;
  let gestureSyncQueued = false;
  let queuedGestureSyncForce = false;
  const maxGestureSyncPasses = 128;

  function isRunning(ctx) {
    return Boolean(ctx) && ctx.state === 'running';
  }

  function shouldArmGestures() {
    if (closeInProgress) {
      return false;
    }
    if (!context) {
      return true;
    }
    return context.state !== 'running' && context.state !== 'closed';
  }

  function invalidateSession(session) {
    session.version += 1;
    session.armed = false;
  }

  function removeSessionListeners(session) {
    let failure = null;
    let failed = false;
    while (session.removers.length) {
      try {
        session.removers.pop()();
      } catch (error) {
        if (!failed) {
          failure = error;
          failed = true;
        }
      }
    }
    if (failed) {
      throw failure;
    }
  }

  function disarmSession(session) {
    invalidateSession(session);
    removeSessionListeners(session);
  }

  function armSession(session) {
    if (session.armed) {
      return;
    }
    const armVersion = session.version;
    try {
      for (const eventName of session.events) {
        session.target.addEventListener(eventName, session.handler, { passive: true });
        if (session.version !== armVersion || !armSessions.has(session)) {
          session.target.removeEventListener(eventName, session.handler);
          return;
        }
        session.removers.push(() => session.target.removeEventListener(eventName, session.handler));
      }
      session.armed = true;
    } catch (error) {
      disarmSession(session);
      throw error;
    }
  }

  function syncGestureListeners(forceArm = false) {
    if (closeInProgress && !forceArm) {
      return;
    }
    if (syncingGestureListeners) {
      gestureSyncQueued = true;
      queuedGestureSyncForce = queuedGestureSyncForce || forceArm;
      return;
    }
    syncingGestureListeners = true;
    try {
      let force = forceArm;
      let passes = 0;
      for (;;) {
        gestureSyncQueued = false;
        if (queuedGestureSyncForce) {
          force = true;
          queuedGestureSyncForce = false;
        }
        const shouldArm = force || shouldArmGestures();
        for (const session of [...armSessions]) {
          if (!armSessions.has(session)) {
            continue;
          }
          if (shouldArm) {
            armSession(session);
          } else {
            disarmSession(session);
          }
        }
        passes += 1;
        const hasPendingWork = [...armSessions].some((session) => (
          shouldArm ? !session.armed : session.armed
        ));
        if (!gestureSyncQueued && !hasPendingWork) {
          break;
        }
        if (passes >= maxGestureSyncPasses) {
          throw new Error('gesture listener synchronization did not settle');
        }
      }
    } finally {
      syncingGestureListeners = false;
      gestureSyncQueued = false;
      queuedGestureSyncForce = false;
    }
  }

  function detachStateListener() {
    const detach = detachContextStateListener;
    detachContextStateListener = null;
    observedContext = null;
    if (detach) {
      detach();
    }
  }

  function observeContext(ctx) {
    if (!ctx || observedContext === ctx) {
      return;
    }
    detachStateListener();
    observedContext = ctx;
    if (typeof ctx.addEventListener !== 'function' || typeof ctx.removeEventListener !== 'function') {
      return;
    }
    const stateChangeHandler = () => syncGestureListeners();
    ctx.addEventListener('statechange', stateChangeHandler);
    detachContextStateListener = () => {
      ctx.removeEventListener('statechange', stateChangeHandler);
    };
  }

  function ensureGraph() {
    if (!context) {
      if (!AudioContextClass) {
        throw new Error('WebAudio AudioContext is not available');
      }
      context = new AudioContextClass();
    }
    observeContext(context);
    if (!masterGain) {
      masterGain = context.createGain();
      masterGain.gain.value = muted ? 0 : 1;
      masterGain.connect(context.destination);
    }
    return context;
  }

  // resume() is called synchronously inside the gesture handler on every
  // call. A first resume() made outside user activation (for example a touch
  // pointerdown, which is not activation-triggering) can stay pending, so no
  // in-flight promise is reused: a later pointerup, touchend or click must
  // get its own resume() call.
  async function unlock() {
    const invalidationAtStart = invalidationVersion;
    while (closeInProgress) {
      await pendingClose;
      if (invalidationAtStart !== invalidationVersion) {
        return null;
      }
    }
    const ctx = ensureGraph();
    if (invalidationAtStart !== invalidationVersion) {
      return null;
    }
    const version = lifecycleVersion;
    try {
      if (!isRunning(ctx) && ctx.state !== 'closed' && typeof ctx.resume === 'function') {
        await ctx.resume();
      }
    } finally {
      if (version === lifecycleVersion && context === ctx) {
        syncGestureListeners();
      }
    }
    return ctx;
  }

  // Touch activation arrives on pointerup and touchend, not pointerdown or
  // touchstart, so all of them are listened to. The listeners stay armed
  // until the context is actually running.
  function armUnlock(
    target,
    events = ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'click', 'keydown'],
  ) {
    if (!target || typeof target.addEventListener !== 'function') {
      throw new TypeError('target with addEventListener is required');
    }
    const session = {
      target,
      events: [...events],
      removers: [],
      armed: false,
      version: 0,
      handler: null,
    };
    // unlock() always builds the graph first (so an injected, already running
    // context still gets its master gain) and only calls resume() when needed.
    session.handler = () => {
      if (!armSessions.has(session) || !session.armed) {
        return;
      }
      unlock().catch(() => {});
    };
    const disarm = () => {
      if (!armSessions.has(session)) {
        return;
      }
      disarmSession(session);
      armSessions.delete(session);
    };
    armSessions.add(session);
    try {
      if (!closeInProgress && context) {
        if (context.state !== 'closed') {
          ensureGraph();
        } else {
          observeContext(context);
        }
      }
      if (!closeInProgress) {
        syncGestureListeners();
      }
    } catch (error) {
      disarm();
      throw error;
    }
    return disarm;
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (masterGain) {
      masterGain.gain.value = muted ? 0 : 1;
    }
    return muted;
  }

  function playTone(options = {}) {
    if (!context || !masterGain) {
      return false;
    }
    const frequency = options.frequency ?? 440;
    const duration = options.duration ?? 0.1;
    const gainValue = options.gain ?? 0.15;
    const attack = options.attack ?? 0.005;
    const release = options.release ?? 0.03;
    const type = options.type ?? 'sine';
    positiveFinite(frequency, 'frequency');
    positiveFinite(duration, 'duration');
    positiveFinite(gainValue, 'gain');
    if (!Number.isFinite(attack) || attack < 0) {
      throw new RangeError('attack must be a nonnegative finite number');
    }
    if (!Number.isFinite(release) || release < 0) {
      throw new RangeError('release must be a nonnegative finite number');
    }

    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const start = Math.max(context.currentTime ?? 0, options.when ?? context.currentTime ?? 0);
    const end = start + duration;
    const sustainStart = Math.min(end, start + attack);
    const releaseStart = Math.max(sustainStart, end - release);

    oscillator.type = type;
    if ('value' in oscillator.frequency) {
      oscillator.frequency.value = frequency;
    } else if (typeof oscillator.frequency.setValueAtTime === 'function') {
      oscillator.frequency.setValueAtTime(frequency, start);
    }

    envelope.gain.value = 0;
    envelope.gain.setValueAtTime(0, start);
    if (attack > 0) {
      envelope.gain.linearRampToValueAtTime(gainValue, sustainStart);
    } else {
      envelope.gain.setValueAtTime(gainValue, start);
    }
    envelope.gain.setValueAtTime(gainValue, releaseStart);
    if (release > 0) {
      envelope.gain.linearRampToValueAtTime(0, end);
    } else {
      envelope.gain.setValueAtTime(0, end);
    }

    oscillator.connect(envelope);
    envelope.connect(masterGain);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
    return { oscillator, envelope, start, end };
  }

  function destroy() {
    lifecycleVersion += 1;
    invalidationVersion += 1;
    const retiredSessions = [...armSessions];
    for (const session of retiredSessions) {
      armSessions.delete(session);
      invalidateSession(session);
    }
    let failure = null;
    let failed = false;
    for (const session of retiredSessions) {
      try {
        removeSessionListeners(session);
      } catch (error) {
        if (!failed) {
          failure = error;
          failed = true;
        }
      }
    }
    try {
      detachStateListener();
    } catch (error) {
      if (!failed) {
        failure = error;
        failed = true;
      }
    }
    if (failed) {
      throw failure;
    }
  }

  return {
    unlock,
    armUnlock,
    playTone,
    setMuted,
    destroy,
    toggleMute() {
      return setMuted(!muted);
    },
    isMuted() {
      return muted;
    },
    getContext() {
      return context;
    },
    getMasterGain() {
      return masterGain;
    },
    getState() {
      return {
        muted,
        created: Boolean(context),
        unlocked: isRunning(context),
        contextState: context ? context.state : 'uncreated',
      };
    },
    close() {
      if (closeInProgress) {
        return pendingClose;
      }
      closeInProgress = true;
      const closingContext = context;
      let resolveClose;
      let rejectClose;
      const closeTask = new Promise((resolve, reject) => {
        resolveClose = resolve;
        rejectClose = reject;
      });
      pendingClose = closeTask;
      const settleClose = (error, closeFailed) => {
        let failure = error;
        let failed = closeFailed;
        try {
          syncGestureListeners(true);
        } catch (syncError) {
          if (!failed) {
            failure = syncError;
            failed = true;
          }
        }
        if (failed) {
          rejectClose(failure);
        } else {
          resolveClose();
        }
        closeInProgress = false;
      };
      (async () => {
        let teardownFailure = null;
        let teardownFailed = false;
        try {
          destroy();
        } catch (error) {
          teardownFailure = error;
          teardownFailed = true;
        }
        try {
          if (closingContext && typeof closingContext.close === 'function') {
            await closingContext.close();
          }
        } catch (error) {
          if (!teardownFailed) {
            teardownFailure = error;
            teardownFailed = true;
          }
        } finally {
          context = null;
          masterGain = null;
          detachStateListener();
          lifecycleVersion += 1;
        }
        if (teardownFailed) {
          throw teardownFailure;
        }
      })().then(
        () => settleClose(null, false),
        (error) => settleClose(error, true),
      );
      return closeTask;
    },
  };
}
