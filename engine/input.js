export const DEFAULT_BINDINGS = Object.freeze({
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  Space: 'primary',
  Enter: 'primary',
  KeyZ: 'primary',
  KeyX: 'secondary',
  Escape: 'pause',
  KeyP: 'pause',
  KeyM: 'mute',
});

function listen(target, type, handler, options) {
  if (!target || typeof target.addEventListener !== 'function') {
    return null;
  }
  target.addEventListener(type, handler, options);
  return () => target.removeEventListener(type, handler, options);
}

function isEditableTarget(target) {
  if (!target) {
    return false;
  }
  const tagName = String(target.tagName || '').toLowerCase();
  return tagName === 'input'
    || tagName === 'textarea'
    || tagName === 'select'
    || target.isContentEditable === true;
}

function makeActionState() {
  return {
    down: false,
    pressed: false,
    released: false,
    source: null,
  };
}

export function createInputManager(options = {}) {
  const keyboardTarget = options.keyboardTarget ?? options.target ?? null;
  const pointerTarget = options.pointerTarget ?? null;
  const preventDefault = options.preventDefault !== false;
  const bindings = { ...DEFAULT_BINDINGS, ...(options.bindings || {}) };
  const mapPoint = options.mapPoint ?? null;
  const actions = new Map();
  const pointer = {
    x: 0,
    y: 0,
    down: false,
    pressed: false,
    released: false,
    type: 'none',
  };
  const listeners = [];
  const keyboardKeyActions = new Map();
  const keyboardActionKeys = new Map();
  const injectedActionOwners = new Map();
  const usePointerEvents = options.usePointerEvents ?? typeof globalThis.PointerEvent !== 'undefined';
  const fallbackRemovers = [];
  let activePointerId = null;
  let capturedPointerId = null;
  let captureTarget = null;
  let enabled = true;
  let destroyed = false;
  let resetVersion = 0;

  function stateFor(action) {
    if (!actions.has(action)) {
      actions.set(action, makeActionState());
    }
    return actions.get(action);
  }

  function actionIsHeld(action) {
    const keys = keyboardActionKeys.get(action);
    const injectedOwners = injectedActionOwners.get(action);
    return Boolean((keys && keys.size > 0) || (injectedOwners && injectedOwners.size > 0));
  }

  function syncActionState(action, source) {
    const state = stateFor(action);
    const down = actionIsHeld(action);
    if (state.down === down) {
      return false;
    }
    state.down = down;
    if (down) {
      state.pressed = true;
    } else {
      state.released = true;
    }
    state.source = source;
    return true;
  }

  function press(action, source = 'injected', owner = null) {
    if (!enabled || destroyed || !action) {
      return false;
    }
    let owners = injectedActionOwners.get(action);
    if (!owners) {
      owners = new Set();
      injectedActionOwners.set(action, owners);
    }
    if (owners.has(owner)) {
      return false;
    }
    owners.add(owner);
    return syncActionState(action, source);
  }

  function release(action, source = 'injected', owner = null) {
    if (destroyed || !action) {
      return false;
    }
    const owners = injectedActionOwners.get(action);
    if (!owners || !owners.has(owner)) {
      return false;
    }
    owners.delete(owner);
    if (owners.size === 0) {
      injectedActionOwners.delete(action);
    }
    return syncActionState(action, source);
  }

  function stableKeyValue(key) {
    return key.length === 1 ? key.toLowerCase() : key;
  }

  function actionForKeyEvent(event) {
    if (typeof event.key !== 'string' || !event.key) {
      return bindings[event.code] ?? null;
    }
    const stableKey = stableKeyValue(event.key);
    return bindings[event.code] ?? bindings[event.key] ?? bindings[stableKey] ?? null;
  }

  function keyIdForEvent(event) {
    if (typeof event.code === 'string' && event.code) {
      return `code:${event.code}`;
    }
    if (typeof event.key === 'string' && event.key) {
      return `key:${stableKeyValue(event.key)}`;
    }
    return null;
  }

  function untrackKey(keyId) {
    if (!keyboardKeyActions.has(keyId)) {
      return null;
    }
    const action = keyboardKeyActions.get(keyId);
    keyboardKeyActions.delete(keyId);
    const keys = keyboardActionKeys.get(action);
    if (keys) {
      keys.delete(keyId);
      if (keys.size === 0) {
        keyboardActionKeys.delete(action);
      }
    }
    return action;
  }

  function trackKey(keyId, action) {
    const previousAction = keyboardKeyActions.get(keyId) ?? null;
    if (previousAction === action) {
      return null;
    }
    untrackKey(keyId);
    keyboardKeyActions.set(keyId, action);
    if (!keyboardActionKeys.has(action)) {
      keyboardActionKeys.set(action, new Set());
    }
    keyboardActionKeys.get(action).add(keyId);
    return previousAction;
  }

  function onKeyDown(event) {
    if (!enabled || isEditableTarget(event.target)) {
      return;
    }
    // Leave browser and OS shortcuts (Cmd+W, Ctrl+R, Cmd+Z) alone. macOS also
    // drops the keyup of a letter pressed under Cmd, which would leave the
    // action stuck down.
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    const action = actionForKeyEvent(event);
    const keyId = keyIdForEvent(event);
    if (!action || !keyId) {
      return;
    }
    if (preventDefault && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    if (event.repeat && !keyboardKeyActions.has(keyId)) {
      return;
    }
    const previousAction = trackKey(keyId, action);
    if (previousAction) {
      syncActionState(previousAction, 'keyboard');
    }
    syncActionState(action, 'keyboard');
  }

  function onKeyUp(event) {
    const keyId = keyIdForEvent(event);
    if (!keyId || !keyboardKeyActions.has(keyId)) {
      return;
    }
    if (preventDefault && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    const action = untrackKey(keyId);
    syncActionState(action, 'keyboard');
  }

  function changedTouchesFor(event) {
    const touches = event.changedTouches;
    const result = [];
    if (!touches) {
      return result;
    }
    for (let index = 0; index < touches.length; index += 1) {
      const touch = touches[index] ?? (typeof touches.item === 'function' ? touches.item(index) : null);
      if (touch) {
        result.push({ touch, id: `touch:${touch.identifier ?? index}` });
      }
    }
    return result;
  }

  function pointerIdsForEvent(event) {
    if (event.pointerId !== undefined) {
      return [`pointer:${event.pointerId}`];
    }
    const touches = changedTouchesFor(event);
    if (touches.length) {
      return touches.map(({ id }) => id);
    }
    return ['mouse'];
  }

  function eventHasActivePointer(event) {
    return activePointerId !== null && pointerIdsForEvent(event).includes(activePointerId);
  }

  function isTouchLikeEvent(event) {
    return event.pointerType === 'touch' || event.changedTouches != null;
  }

  function pointerSourceForEvent(event) {
    const touches = changedTouchesFor(event);
    if (!touches.length) {
      return event;
    }
    if (activePointerId !== null) {
      const owned = touches.find(({ id }) => id === activePointerId);
      if (owned) {
        return owned.touch;
      }
    }
    return touches[0].touch;
  }

  function pointFromEvent(event) {
    const source = pointerSourceForEvent(event);
    const clientX = source.clientX ?? 0;
    const clientY = source.clientY ?? 0;
    if (mapPoint) {
      return mapPoint(clientX, clientY, event);
    }
    return { x: clientX, y: clientY };
  }

  function pointerInteractionIsCurrent(pointerId, version) {
    return enabled && !destroyed && activePointerId === pointerId && resetVersion === version;
  }

  function updatePointerPosition(event, pointerId, version) {
    const point = pointFromEvent(event);
    if (!pointerInteractionIsCurrent(pointerId, version)) {
      return false;
    }
    pointer.x = point.x;
    pointer.y = point.y;
    pointer.type = event.pointerType ?? (event.changedTouches ? 'touch' : 'mouse');
    return true;
  }

  function releaseFallbackTarget() {
    const ownerDocument = pointerTarget && pointerTarget.ownerDocument ? pointerTarget.ownerDocument : null;
    if (ownerDocument && ownerDocument.defaultView) {
      return ownerDocument.defaultView;
    }
    if (ownerDocument && typeof ownerDocument.addEventListener === 'function') {
      return ownerDocument;
    }
    if (keyboardTarget && keyboardTarget !== pointerTarget) {
      return keyboardTarget;
    }
    return typeof globalThis.addEventListener === 'function' ? globalThis : null;
  }

  function detachReleaseFallback() {
    while (fallbackRemovers.length) {
      const remove = fallbackRemovers.pop();
      if (typeof remove === 'function') {
        remove();
      }
    }
  }

  function attachReleaseFallback(pointerId, version) {
    if (fallbackRemovers.length) {
      return;
    }
    const target = releaseFallbackTarget();
    if (!target || target === pointerTarget) {
      return;
    }
    const types = usePointerEvents
      ? ['pointerup', 'pointercancel']
      : ['mouseup', 'touchend', 'touchcancel'];
    for (const type of types) {
      if (!pointerInteractionIsCurrent(pointerId, version)) {
        return;
      }
      const remove = listen(target, type, pointerUp, { passive: false });
      if (!remove) {
        continue;
      }
      if (pointerInteractionIsCurrent(pointerId, version)) {
        fallbackRemovers.push(remove);
      } else {
        remove();
      }
    }
  }

  function clearCaptureForEvent(event) {
    if (event.pointerId !== undefined && capturedPointerId === event.pointerId) {
      capturedPointerId = null;
      captureTarget = null;
    }
  }

  function releaseOwnedCapture() {
    if (capturedPointerId === null) {
      return;
    }
    const target = captureTarget;
    const pointerId = capturedPointerId;
    capturedPointerId = null;
    captureTarget = null;
    if (target && typeof target.releasePointerCapture === 'function') {
      try {
        target.releasePointerCapture(pointerId);
      } catch (_) {
      }
    }
  }

  function pointerDown(event) {
    if (!enabled) {
      return;
    }
    if (preventDefault && event.cancelable !== false && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    const pointerIds = pointerIdsForEvent(event);
    if (activePointerId !== null && !pointerIds.includes(activePointerId)) {
      return;
    }
    const isNewPointer = activePointerId === null;
    if (isNewPointer) {
      activePointerId = pointerIds[0];
    }
    const trackedPointerId = activePointerId;
    const interactionVersion = resetVersion;
    if (!updatePointerPosition(event, trackedPointerId, interactionVersion)) {
      return;
    }
    // Capture so a release outside the canvas still arrives as pointerup.
    let captureSucceeded = false;
    if (isNewPointer && event.pointerId !== undefined && typeof pointerTarget.setPointerCapture === 'function') {
      let captureCallSucceeded = false;
      try {
        pointerTarget.setPointerCapture(event.pointerId);
        captureCallSucceeded = true;
      } catch (_) {
      }
      if (captureCallSucceeded) {
        if (pointerInteractionIsCurrent(trackedPointerId, interactionVersion)) {
          capturedPointerId = event.pointerId;
          captureTarget = pointerTarget;
          captureSucceeded = true;
        } else if (typeof pointerTarget.releasePointerCapture === 'function') {
          try {
            pointerTarget.releasePointerCapture(event.pointerId);
          } catch (_) {
          }
        }
      }
    }
    if (isNewPointer && !captureSucceeded && pointerInteractionIsCurrent(trackedPointerId, interactionVersion)) {
      attachReleaseFallback(trackedPointerId, interactionVersion);
    }
    if (!pointerInteractionIsCurrent(trackedPointerId, interactionVersion)) {
      return;
    }
    if (!pointer.down) {
      pointer.down = true;
      pointer.pressed = true;
    }
  }

  function pointerMove(event) {
    if (!enabled) {
      return;
    }
    if (activePointerId !== null) {
      if (!eventHasActivePointer(event)) {
        return;
      }
    } else if (isTouchLikeEvent(event)) {
      return;
    }
    updatePointerPosition(event, activePointerId, resetVersion);
  }

  function pointerUp(event) {
    if (!enabled || activePointerId === null || !eventHasActivePointer(event)) {
      return;
    }
    const trackedPointerId = activePointerId;
    const interactionVersion = resetVersion;
    if (preventDefault && event.cancelable !== false && typeof event.preventDefault === 'function') {
      event.preventDefault();
    }
    if (!updatePointerPosition(event, trackedPointerId, interactionVersion)) {
      return;
    }
    if (pointer.down) {
      pointer.down = false;
      pointer.released = true;
    }
    activePointerId = null;
    clearCaptureForEvent(event);
    detachReleaseFallback();
  }

  function blur() {
    resetVersion += 1;
    keyboardKeyActions.clear();
    keyboardActionKeys.clear();
    injectedActionOwners.clear();
    for (const [action, state] of actions) {
      if (state.down) {
        state.down = false;
        state.released = true;
        state.source = 'blur';
      }
    }
    if (pointer.down) {
      pointer.down = false;
      pointer.released = true;
    }
    activePointerId = null;
    releaseOwnedCapture();
    detachReleaseFallback();
  }

  if (keyboardTarget) {
    listeners.push(listen(keyboardTarget, 'keydown', onKeyDown, { passive: false }));
    listeners.push(listen(keyboardTarget, 'keyup', onKeyUp, { passive: false }));
    listeners.push(listen(keyboardTarget, 'blur', blur));
  }

  if (pointerTarget) {
    if (usePointerEvents) {
      listeners.push(listen(pointerTarget, 'pointerdown', pointerDown, { passive: false }));
      listeners.push(listen(pointerTarget, 'pointermove', pointerMove, { passive: true }));
      listeners.push(listen(pointerTarget, 'pointerup', pointerUp, { passive: false }));
      listeners.push(listen(pointerTarget, 'pointercancel', pointerUp, { passive: false }));
      listeners.push(listen(pointerTarget, 'lostpointercapture', pointerUp, { passive: false }));
    } else {
      listeners.push(listen(pointerTarget, 'mousedown', pointerDown, { passive: false }));
      listeners.push(listen(pointerTarget, 'mousemove', pointerMove, { passive: true }));
      listeners.push(listen(pointerTarget, 'mouseup', pointerUp, { passive: false }));
      listeners.push(listen(pointerTarget, 'touchstart', pointerDown, { passive: false }));
      listeners.push(listen(pointerTarget, 'touchmove', pointerMove, { passive: false }));
      listeners.push(listen(pointerTarget, 'touchend', pointerUp, { passive: false }));
      listeners.push(listen(pointerTarget, 'touchcancel', pointerUp, { passive: false }));
    }
  }

  return {
    bindings,
    pointer,
    press,
    release,
    injectPress: press,
    injectRelease: release,
    isDown(action) {
      return stateFor(action).down;
    },
    wasPressed(action) {
      return stateFor(action).pressed;
    },
    wasReleased(action) {
      return stateFor(action).released;
    },
    consumePress(action) {
      const state = stateFor(action);
      const value = state.pressed;
      state.pressed = false;
      return value;
    },
    consumeRelease(action) {
      const state = stateFor(action);
      const value = state.released;
      state.released = false;
      return value;
    },
    snapshot() {
      const result = {};
      for (const [action, state] of actions) {
        result[action] = { ...state };
      }
      return {
        actions: result,
        pointer: { ...pointer },
        enabled,
      };
    },
    endFrame() {
      for (const state of actions.values()) {
        state.pressed = false;
        state.released = false;
      }
      pointer.pressed = false;
      pointer.released = false;
    },
    setEnabled(value) {
      if (destroyed) {
        return;
      }
      enabled = Boolean(value);
      if (!enabled) {
        blur();
      }
    },
    isEnabled() {
      return enabled;
    },
    destroy() {
      if (destroyed) {
        return;
      }
      destroyed = true;
      enabled = false;
      blur();
      for (const remove of listeners) {
        if (typeof remove === 'function') {
          remove();
        }
      }
      listeners.length = 0;
    },
  };
}

const DEFAULT_VIRTUAL_ACTIONS = Object.freeze([
  { action: 'up', label: 'up' },
  { action: 'left', label: 'left' },
  { action: 'down', label: 'down' },
  { action: 'right', label: 'right' },
  { action: 'primary', label: 'A' },
  { action: 'secondary', label: 'B' },
]);

export function createVirtualControls(options = {}) {
  const { container, input } = options;
  if (!container || typeof container.appendChild !== 'function') {
    throw new TypeError('container with appendChild is required');
  }
  if (!input || typeof input.injectPress !== 'function' || typeof input.injectRelease !== 'function') {
    throw new TypeError('input must expose injectPress and injectRelease');
  }

  const doc = container.ownerDocument ?? globalThis.document;
  if (!doc || typeof doc.createElement !== 'function') {
    throw new TypeError('a DOM document is required');
  }

  const entries = options.actions ?? DEFAULT_VIRTUAL_ACTIONS;
  const classPrefix = options.classPrefix ?? 'jam-vc';
  const root = doc.createElement('div');
  root.className = `${classPrefix} ${classPrefix}-touch-controls`;
  root.setAttribute('aria-label', 'Touch controls');

  const cleanups = [];
  const buttons = new Map();
  const buttonStates = [];

  for (const entry of entries) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = `${classPrefix}-button ${classPrefix}-${entry.action}`;
    button.dataset.action = entry.action;
    button.textContent = entry.label ?? entry.action;
    button.setAttribute('aria-label', entry.label ?? entry.action);

    const activePointers = new Map();
    const pointerIdForEvent = (event) => (
      event.pointerId !== undefined ? `pointer:${event.pointerId}` : 'mouse'
    );
    const press = (event) => {
      if (typeof event.preventDefault === 'function') {
        event.preventDefault();
      }
      const pointerId = pointerIdForEvent(event);
      if (activePointers.has(pointerId)) {
        return;
      }
      if (event.pointerId !== undefined && typeof button.setPointerCapture === 'function') {
        try {
          button.setPointerCapture(event.pointerId);
        } catch (_) {
        }
      }
      const owner = {};
      activePointers.set(pointerId, owner);
      input.injectPress(entry.action, 'virtual', owner);
    };
    const release = (event) => {
      if (typeof event.preventDefault === 'function') {
        event.preventDefault();
      }
      const pointerId = pointerIdForEvent(event);
      if (!activePointers.has(pointerId)) {
        return;
      }
      const owner = activePointers.get(pointerId);
      activePointers.delete(pointerId);
      input.injectRelease(entry.action, 'virtual', owner);
    };

    button.addEventListener('pointerdown', press, { passive: false });
    button.addEventListener('pointerup', release, { passive: false });
    button.addEventListener('pointercancel', release, { passive: false });
    button.addEventListener('lostpointercapture', release, { passive: false });
    cleanups.push(() => {
      button.removeEventListener('pointerdown', press);
      button.removeEventListener('pointerup', release);
      button.removeEventListener('pointercancel', release);
      button.removeEventListener('lostpointercapture', release);
    });
    buttons.set(entry.action, button);
    buttonStates.push({ action: entry.action, button, activePointers });
    root.appendChild(button);
  }

  container.appendChild(root);

  return {
    root,
    buttons,
    destroy() {
      for (const state of buttonStates) {
        for (const owner of state.activePointers.values()) {
          input.injectRelease(state.action, 'virtual', owner);
        }
        state.activePointers.clear();
      }
      for (const cleanup of cleanups) {
        cleanup();
      }
      if (typeof root.remove === 'function') {
        root.remove();
      } else if (root.parentNode) {
        root.parentNode.removeChild(root);
      }
    },
  };
}
