// Vardenk Core Module: Reactive Signals & AbortController View Scope (zero dependencies)

const trackingStack = [];
let batchDepth = 0;
const pendingEffects = new Set();

function flushPendingEffects() {
  let guard = 0;
  while (pendingEffects.size > 0 && guard < 100) {
    guard += 1;
    const queue = Array.from(pendingEffects);
    pendingEffects.clear();
    for (let i = 0; i < queue.length; i += 1) {
      queue[i].run();
    }
  }
}

function scheduleRunner(runner) {
  if (!runner || runner.disposed) return;
  if (batchDepth > 0) {
    pendingEffects.add(runner);
    return;
  }
  runner.run();
}

function unlinkRunner(runner) {
  if (!runner || !runner.deps) return;
  for (const depSet of runner.deps) {
    depSet.delete(runner);
  }
  runner.deps.clear();
}

export function signal(initialValue) {
  let currentValue = initialValue;
  const subscribers = new Set();

  function track() {
    if (trackingStack.length > 0) {
      const active = trackingStack[trackingStack.length - 1];
      subscribers.add(active);
      active.deps.add(subscribers);
    }
  }

  function notify() {
    const snapshot = Array.from(subscribers);
    for (let i = 0; i < snapshot.length; i += 1) {
      snapshot[i].notify();
    }
  }

  const api = {
    get value() {
      track();
      return currentValue;
    },
    set value(nextValue) {
      if (Object.is(currentValue, nextValue)) return;
      currentValue = nextValue;
      notify();
    },
    get() {
      track();
      return currentValue;
    },
    set(nextValue) {
      api.value = nextValue;
    },
    peek() {
      return currentValue;
    },
    subscribe(listener) {
      if (typeof listener !== 'function') {
        return function noop() {};
      }
      return effect(() => {
        listener(api.value);
      });
    }
  };

  return api;
}

export function computed(getter) {
  if (typeof getter !== 'function') {
    throw new TypeError('computed(getter) requires a function');
  }

  let cachedValue;
  let dirty = true;
  let disposed = false;
  const downstream = new Set();

  const node = {
    deps: new Set(),
    get disposed() {
      return disposed;
    },
    notify() {
      if (disposed || dirty) return;
      dirty = true;
      const snapshot = Array.from(downstream);
      for (let i = 0; i < snapshot.length; i += 1) {
        snapshot[i].notify();
      }
    }
  };

  function recompute() {
    if (disposed) return cachedValue;
    unlinkRunner(node);
    trackingStack.push(node);
    try {
      cachedValue = getter();
      dirty = false;
    } finally {
      trackingStack.pop();
    }
    return cachedValue;
  }

  function trackDownstream() {
    if (trackingStack.length > 0) {
      const active = trackingStack[trackingStack.length - 1];
      downstream.add(active);
      active.deps.add(downstream);
    }
  }

  return {
    get value() {
      if (dirty) {
        recompute();
      }
      trackDownstream();
      return cachedValue;
    },
    get() {
      if (dirty) {
        recompute();
      }
      trackDownstream();
      return cachedValue;
    },
    peek() {
      if (dirty) {
        recompute();
      }
      return cachedValue;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      unlinkRunner(node);
      downstream.clear();
    }
  };
}

export function effect(fn) {
  if (typeof fn !== 'function') {
    throw new TypeError('effect(fn) requires a function');
  }

  let cleanupFn = null;
  let isRunning = false;

  const runner = {
    deps: new Set(),
    disposed: false,
    notify() {
      if (runner.disposed) return;
      scheduleRunner(runner);
    },
    run() {
      if (runner.disposed || isRunning) return;
      isRunning = true;
      if (typeof cleanupFn === 'function') {
        const prevCleanup = cleanupFn;
        cleanupFn = null;
        try {
          prevCleanup();
        } catch (_) {}
      }
      unlinkRunner(runner);
      trackingStack.push(runner);
      try {
        const ret = fn();
        if (typeof ret === 'function') {
          cleanupFn = ret;
        }
      } finally {
        trackingStack.pop();
        isRunning = false;
      }
    }
  };

  runner.run();

  return function dispose() {
    if (runner.disposed) return;
    runner.disposed = true;
    pendingEffects.delete(runner);
    unlinkRunner(runner);
    if (typeof cleanupFn === 'function') {
      const prevCleanup = cleanupFn;
      cleanupFn = null;
      try {
        prevCleanup();
      } catch (_) {}
    }
  };
}

export function batch(fn) {
  if (typeof fn !== 'function') return undefined;
  batchDepth += 1;
  try {
    return fn();
  } finally {
    batchDepth -= 1;
    if (batchDepth === 0) {
      flushPendingEffects();
    }
  }
}

export function createViewScope() {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const sig = controller ? controller.signal : null;
  const fallbackListeners = [];
  const customCleanups = [];
  let disposed = false;

  function on(el, type, handler, opts) {
    if (disposed || !el || typeof el.addEventListener !== 'function' || typeof handler !== 'function') {
      return function noop() {};
    }

    const baseOpts = typeof opts === 'boolean'
      ? { capture: opts }
      : (opts && typeof opts === 'object' ? { ...opts } : {});
    const capture = Boolean(baseOpts.capture);
    const listenerOpts = sig ? { ...baseOpts, signal: sig } : baseOpts;

    el.addEventListener(type, handler, listenerOpts);

    const record = { el, type, handler, capture, removed: false };
    fallbackListeners.push(record);

    return function off() {
      if (record.removed) return;
      record.removed = true;
      if (typeof record.el.removeEventListener === 'function') {
        try {
          record.el.removeEventListener(record.type, record.handler, record.capture);
        } catch (_) {}
      }
    };
  }

  function addCleanup(fn) {
    if (typeof fn !== 'function') return;
    if (disposed) {
      try { fn(); } catch (_) {}
      return;
    }
    customCleanups.push(fn);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;

    if (controller) {
      try {
        controller.abort();
      } catch (_) {}
    }

    for (let i = fallbackListeners.length - 1; i >= 0; i -= 1) {
      const rec = fallbackListeners[i];
      if (!rec.removed && rec.el && typeof rec.el.removeEventListener === 'function') {
        rec.removed = true;
        try {
          rec.el.removeEventListener(rec.type, rec.handler, rec.capture);
        } catch (_) {}
      }
    }
    fallbackListeners.length = 0;

    for (let i = customCleanups.length - 1; i >= 0; i -= 1) {
      try {
        customCleanups[i]();
      } catch (_) {}
    }
    customCleanups.length = 0;
  }

  return {
    controller,
    signal: sig,
    on,
    addCleanup,
    dispose,
    get disposed() {
      return disposed;
    }
  };
}
