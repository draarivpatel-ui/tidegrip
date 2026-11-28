export const DEFAULT_LOGICAL_WIDTH = 1280;
export const DEFAULT_LOGICAL_HEIGHT = 720;
export const DEFAULT_STEP = 1 / 60;
export const DEFAULT_MAX_FRAME_TIME = 0.25;

function assertPositiveFinite(value, name) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number`);
  }
}

export function createAccumulator(options = {}) {
  const step = options.step ?? DEFAULT_STEP;
  const maxFrameTime = options.maxFrameTime ?? DEFAULT_MAX_FRAME_TIME;
  assertPositiveFinite(step, 'step');
  assertPositiveFinite(maxFrameTime, 'maxFrameTime');

  let accumulator = 0;
  let lastTime = null;

  return {
    step,
    maxFrameTime,
    get accumulator() {
      return accumulator;
    },
    get lastTime() {
      return lastTime;
    },
    reset(nowMs = null) {
      accumulator = 0;
      lastTime = nowMs;
    },
    advance(nowMs) {
      if (!Number.isFinite(nowMs)) {
        throw new TypeError('nowMs must be a finite number');
      }
      if (lastTime === null) {
        lastTime = nowMs;
        return { steps: 0, frameTime: 0, alpha: 0, remainder: accumulator };
      }

      let frameTime = Math.max(0, (nowMs - lastTime) / 1000);
      lastTime = nowMs;
      if (frameTime > maxFrameTime) {
        frameTime = maxFrameTime;
      }

      accumulator += frameTime;
      let steps = 0;
      const epsilon = 1e-12;
      while (accumulator + epsilon >= step) {
        accumulator = Math.max(0, accumulator - step);
        steps += 1;
      }

      return {
        steps,
        frameTime,
        alpha: accumulator / step,
        remainder: accumulator,
      };
    },
  };
}

export function createFixedTimestepLoop(options = {}) {
  const {
    update,
    render,
    step = DEFAULT_STEP,
    maxFrameTime = DEFAULT_MAX_FRAME_TIME,
  } = options;

  if (typeof update !== 'function') {
    throw new TypeError('update must be a function');
  }
  if (typeof render !== 'function') {
    throw new TypeError('render must be a function');
  }

  const nowFn = options.now ?? (() => globalThis.performance?.now() ?? Date.now());
  const rafFn = options.raf ?? (globalThis.requestAnimationFrame
    ? globalThis.requestAnimationFrame.bind(globalThis)
    : null);
  const cafFn = options.caf ?? (globalThis.cancelAnimationFrame
    ? globalThis.cancelAnimationFrame.bind(globalThis)
    : null);

  const accumulator = createAccumulator({ step, maxFrameTime });
  let running = false;
  let frameHandle = null;

  function frame(nowMs) {
    if (!running) {
      return;
    }
    const result = accumulator.advance(nowMs);
    for (let i = 0; i < result.steps; i += 1) {
      update(step, i, result);
    }
    render(result.alpha, result.frameTime, result);
    frameHandle = rafFn(frame);
  }

  return {
    step,
    accumulator,
    isRunning() {
      return running;
    },
    start(nowMs = null) {
      if (running) {
        return false;
      }
      if (typeof rafFn !== 'function') {
        throw new Error('requestAnimationFrame is not available; inject raf for non-browser use');
      }
      running = true;
      accumulator.reset(nowMs ?? nowFn());
      frameHandle = rafFn(frame);
      return true;
    },
    stop() {
      if (!running) {
        return false;
      }
      running = false;
      if (frameHandle !== null && typeof cafFn === 'function') {
        cafFn(frameHandle);
      }
      frameHandle = null;
      return true;
    },
  };
}

export function computeCanvasFit(options = {}) {
  const logicalWidth = options.logicalWidth ?? DEFAULT_LOGICAL_WIDTH;
  const logicalHeight = options.logicalHeight ?? DEFAULT_LOGICAL_HEIGHT;
  const availableWidth = options.availableWidth ?? logicalWidth;
  const availableHeight = options.availableHeight ?? logicalHeight;
  const devicePixelRatio = options.devicePixelRatio ?? 1;
  const maxDevicePixelRatio = options.maxDevicePixelRatio ?? 3;

  assertPositiveFinite(logicalWidth, 'logicalWidth');
  assertPositiveFinite(logicalHeight, 'logicalHeight');
  assertPositiveFinite(availableWidth, 'availableWidth');
  assertPositiveFinite(availableHeight, 'availableHeight');
  assertPositiveFinite(devicePixelRatio, 'devicePixelRatio');
  assertPositiveFinite(maxDevicePixelRatio, 'maxDevicePixelRatio');

  const scale = Math.min(availableWidth / logicalWidth, availableHeight / logicalHeight);
  const cssWidth = logicalWidth * scale;
  const cssHeight = logicalHeight * scale;
  const dpr = Math.min(devicePixelRatio, maxDevicePixelRatio);
  const backingWidth = Math.max(1, Math.round(cssWidth * dpr));
  const backingHeight = Math.max(1, Math.round(cssHeight * dpr));

  return {
    logicalWidth,
    logicalHeight,
    availableWidth,
    availableHeight,
    scale,
    cssWidth,
    cssHeight,
    dpr,
    backingWidth,
    backingHeight,
    transformScaleX: backingWidth / logicalWidth,
    transformScaleY: backingHeight / logicalHeight,
  };
}

export function applyLogicalTransform(context, viewport) {
  if (!context || typeof context.setTransform !== 'function') {
    throw new TypeError('context must support setTransform');
  }
  context.setTransform(
    viewport.transformScaleX,
    0,
    0,
    viewport.transformScaleY,
    0,
    0,
  );
}

export function createCanvasScaler(canvas, options = {}) {
  if (!canvas) {
    throw new TypeError('canvas is required');
  }

  const logicalWidth = options.width ?? options.logicalWidth ?? DEFAULT_LOGICAL_WIDTH;
  const logicalHeight = options.height ?? options.logicalHeight ?? DEFAULT_LOGICAL_HEIGHT;
  const win = options.window ?? globalThis.window ?? null;
  const maxDevicePixelRatio = options.maxDevicePixelRatio ?? 3;
  let viewport = null;

  function defaultAvailableSize() {
    const parent = canvas.parentElement;
    const width = parent?.clientWidth || win?.innerWidth || logicalWidth;
    const height = parent?.clientHeight || win?.innerHeight || logicalHeight;
    return { width, height };
  }

  function resize() {
    const size = options.getAvailableSize
      ? options.getAvailableSize()
      : defaultAvailableSize();
    viewport = computeCanvasFit({
      logicalWidth,
      logicalHeight,
      availableWidth: size.width,
      availableHeight: size.height,
      devicePixelRatio: options.devicePixelRatio ?? win?.devicePixelRatio ?? 1,
      maxDevicePixelRatio,
    });

    if (canvas.width !== viewport.backingWidth) {
      canvas.width = viewport.backingWidth;
    }
    if (canvas.height !== viewport.backingHeight) {
      canvas.height = viewport.backingHeight;
    }
    if (canvas.style) {
      canvas.style.width = `${viewport.cssWidth}px`;
      canvas.style.height = `${viewport.cssHeight}px`;
    }
    return viewport;
  }

  let resizeObserver = null;
  let removeResizeListener = null;
  if (options.observe !== false) {
    const ResizeObserverClass = options.ResizeObserver ?? globalThis.ResizeObserver;
    if (ResizeObserverClass && canvas.parentElement) {
      resizeObserver = new ResizeObserverClass(() => resize());
      resizeObserver.observe(canvas.parentElement);
    } else if (win && typeof win.addEventListener === 'function') {
      const listener = () => resize();
      win.addEventListener('resize', listener);
      removeResizeListener = () => win.removeEventListener('resize', listener);
    }
  }

  resize();

  return {
    logicalWidth,
    logicalHeight,
    resize,
    getViewport() {
      return viewport;
    },
    applyTransform(context) {
      applyLogicalTransform(context, viewport);
    },
    destroy() {
      if (resizeObserver) {
        resizeObserver.disconnect();
      }
      if (removeResizeListener) {
        removeResizeListener();
      }
    },
  };
}
