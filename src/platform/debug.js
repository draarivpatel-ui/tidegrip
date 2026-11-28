export function installHarnessStatus(getStatus) {
  window.__jamHarnessStatus = () => getStatus();
}

export function installDebugHooks(enabled, hooks) {
  if (!enabled) return;
  window.__TG__ = {
    state: hooks.state,
    events: hooks.events,
    seed: hooks.seed,
    startAt: hooks.startAt,
    bot: hooks.bot,
    pauseInfo: hooks.pauseInfo,
    forceHide: hooks.forceHide,
    audioState: hooks.audioState,
    forceGameOver: hooks.forceGameOver,
  };
}
