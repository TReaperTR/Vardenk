/* Vardenk Capacitor & PWA Native Runtime (v8.0.0) */
(function () {
  'use strict';

  let lastBackPressAt = 0;
  let splashHidden = false;
  let widgetSyncTimer = null;
  let flushingNotifications = false;
  let checkingPendingLaunch = false;
  let biometricAutoPrompted = false;
  let listenersAttached = false;
  let appReadyRan = false;
  let keyboardListenersAttached = false;
  let desktopActionsBound = false;
  let pendingSharedContent = null;

  function getCap() {
    return typeof window !== 'undefined' ? window.Capacitor || null : null;
  }

  function getPlugins() {
    const cap = getCap();
    return cap && cap.Plugins ? cap.Plugins : {};
  }

  function getBridge() {
    return typeof window !== 'undefined' ? window.ButceProNativeBridge || null : null;
  }

  function getDesktopApi() {
    return typeof window !== 'undefined' ? window.ButceProDesktop || null : null;
  }

  function isDesktopExe() {
    const desktop = getDesktopApi();
    return Boolean(desktop && desktop.isDesktopExe);
  }

  function isNativePlatform() {
    const cap = getCap();
    return Boolean(
      (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) ||
      (typeof window !== 'undefined' && window.AndroidBridge)
    );
  }

  function showRuntimeToast(message, type) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    if (container.children.length >= 3 && container.firstElementChild) {
      container.firstElementChild.remove();
    }
    const el = document.createElement('div');
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    const colorClass = type === 'error'
      ? 'bg-rose-600 text-white'
      : type === 'success'
        ? 'bg-emerald-600 text-white'
        : 'border border-subtle';
    el.className = 'pointer-events-auto px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium shadow-xl ' + colorClass + ' fade-in flex items-center gap-3';
    if (type !== 'error' && type !== 'success') {
      el.style.background = 'var(--bg-surface-solid, #111827)';
      el.style.color = 'var(--text-main, #F3F5FA)';
    }
    const span = document.createElement('span');
    span.textContent = String(message || '');
    el.appendChild(span);
    el.addEventListener('click', function () {
      el.remove();
    });
    container.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(function () {
        el.remove();
      }, 260);
    }, 2200);
  }

  function hideSplashOnce() {
    if (splashHidden) return;
    splashHidden = true;
    const plugins = getPlugins();
    const splash = plugins.SplashScreen;
    if (splash && typeof splash.hide === 'function') {
      try {
        Promise.resolve(splash.hide({ fadeOutDuration: 180 })).catch(function () {});
      } catch (_) {}
    }
  }

  const PALETTE_STATUS_BAR_COLORS = {
    ivory: '#F6F8FA',
    obsidian: '#090B10',
    sapphire: '#0A101E',
    emerald: '#091310',
    amethyst: '#0E0B18',
    crimson: '#120B0D',
    indigo: '#0A0B10'
  };

  function syncStatusBarFromBridge() {
    const bridge = getBridge();
    if (!bridge || typeof bridge.getThemeInfo !== 'function') return;
    let info = null;
    try {
      info = bridge.getThemeInfo();
    } catch (_) {
      return;
    }
    if (!info) return;

    const paletteKey = typeof info.palette === 'string' ? info.palette.trim().toLowerCase() : '';
    const barColor = info.statusBarColor
      ? String(info.statusBarColor)
      : (PALETTE_STATUS_BAR_COLORS[paletteKey] || (info.isLight ? '#F6F8FA' : '#090B10'));

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme && barColor) {
      metaTheme.setAttribute('content', barColor);
    }

    if (isDesktopExe()) {
      const desktop = getDesktopApi();
      if (desktop && typeof desktop.syncWindowTheme === 'function') {
        try {
          Promise.resolve(
            desktop.syncWindowTheme({
              isLight: Boolean(info.isLight),
              color: barColor,
              palette: paletteKey
            })
          ).catch(function () {});
        } catch (_) {}
      }
    }

    if (!isNativePlatform()) return;
    const plugins = getPlugins();
    const statusBar = plugins.StatusBar;
    const native = plugins.ButceProNative;

    // @capacitor/status-bar Style enum:
    // Style.Light = "LIGHT" -> dark text for light backgrounds
    // Style.Dark  = "DARK"  -> light text for dark backgrounds
    const style = info.isLight ? 'LIGHT' : 'DARK';

    if (statusBar) {
      try {
        if (typeof statusBar.setStyle === 'function') {
          Promise.resolve(statusBar.setStyle({ style: style })).catch(function () {});
        }
        if (barColor && typeof statusBar.setBackgroundColor === 'function') {
          Promise.resolve(statusBar.setBackgroundColor({ color: barColor })).catch(function () {});
        }
      } catch (_) {}
    }

    if (native && typeof native.syncSystemBars === 'function') {
      try {
        Promise.resolve(
          native.syncSystemBars({
            color: barColor,
            isLight: Boolean(info.isLight)
          })
        ).catch(function () {});
      } catch (_) {}
    }
  }

  function pushWidgetSummaryNow() {
    if (widgetSyncTimer) {
      clearTimeout(widgetSyncTimer);
      widgetSyncTimer = null;
    }
    const native = getPlugins().ButceProNative;
    const bridge = getBridge();
    if (!native || typeof native.updateWidgetSummary !== 'function') return;
    if (!bridge || typeof bridge.getQuickSummary !== 'function') return;
    try {
      const summary = bridge.getQuickSummary();
      if (summary) {
        Promise.resolve(native.updateWidgetSummary(summary)).catch(function () {});
      }
    } catch (_) {}
  }

  function scheduleWidgetSummaryPush() {
    if (widgetSyncTimer) {
      clearTimeout(widgetSyncTimer);
    }
    widgetSyncTimer = setTimeout(function () {
      widgetSyncTimer = null;
      pushWidgetSummaryNow();
    }, 400);
  }

  async function flushNativeNotifications() {
    if (flushingNotifications) return;
    const native = getPlugins().ButceProNative;
    const bridge = getBridge();
    if (!native || typeof native.flushQueuedNotifications !== 'function') return;
    if (!bridge || typeof bridge.receiveNotification !== 'function') return;

    flushingNotifications = true;
    try {
      const res = await native.flushQueuedNotifications();
      const items = Array.isArray(res)
        ? res
        : (res && (res.items || res.notifications)) || [];
      if (!Array.isArray(items) || items.length === 0) return;

      const ackIds = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (!item || !item.payload) continue;
        try {
          bridge.receiveNotification(item.payload, item.epochMs, item.dedupHash);
          if (item.id !== undefined && item.id !== null) {
            ackIds.push(item.id);
          }
        } catch (_) {}
      }

      if (ackIds.length > 0 && typeof native.ackQueuedNotifications === 'function') {
        await native.ackQueuedNotifications({ ids: ackIds });
      }
    } catch (_) {
      // Ignore native bridge errors outside Android runtime
    } finally {
      flushingNotifications = false;
    }
  }

  function normalizeSharedContentPayload(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const text = typeof raw.text === 'string' ? raw.text : '';
    const subject = typeof raw.subject === 'string' ? raw.subject : '';
    const uri = typeof raw.uri === 'string' ? raw.uri : '';
    const mimeType = typeof raw.mimeType === 'string' ? raw.mimeType : '';
    const fileName = typeof raw.fileName === 'string' ? raw.fileName : '';
    const title = typeof raw.title === 'string' ? raw.title : '';
    const date = typeof raw.date === 'string' ? raw.date.trim() : '';
    const rawType = typeof raw.type === 'string' ? raw.type.trim().toLowerCase() : '';
    const type = (rawType === 'income' || rawType === 'expense') ? rawType : '';
    const rawAmount = (raw.amount !== undefined && raw.amount !== null && raw.amount !== '')
      ? Number(raw.amount)
      : NaN;
    const amount = Number.isFinite(rawAmount) && rawAmount > 0 ? rawAmount : null;
    const rawFileSize = (raw.fileSize !== undefined && raw.fileSize !== null && raw.fileSize !== '')
      ? Number(raw.fileSize)
      : NaN;
    const fileSize = Number.isFinite(rawFileSize) && rawFileSize >= 0 ? Math.round(rawFileSize) : null;
    const sharedImageDataUrl = (typeof raw.sharedImageDataUrl === 'string' && raw.sharedImageDataUrl.startsWith('data:image/'))
      ? raw.sharedImageDataUrl
      : '';
    if (!text && !subject && !uri && !fileName && !title && !sharedImageDataUrl && amount === null) return null;
    const out = {
      text: text,
      subject: subject,
      uri: uri,
      mimeType: mimeType,
      fileName: fileName,
      title: title,
      receivedAt: Number(raw.receivedAt) || Date.now()
    };
    if (date) out.date = date;
    if (type) out.type = type;
    if (amount !== null) out.amount = amount;
    if (fileSize !== null) out.fileSize = fileSize;
    if (sharedImageDataUrl) out.sharedImageDataUrl = sharedImageDataUrl;
    return out;
  }

  function dispatchSharedContent(rawPayload, replayed) {
    const normalized = normalizeSharedContentPayload(rawPayload);
    if (!normalized) return false;
    if (!appReadyRan) {
      pendingSharedContent = normalized;
      return false;
    }
    try {
      const detail = replayed ? Object.assign({}, normalized, { __bpReplayed: true }) : normalized;
      window.dispatchEvent(new CustomEvent('butcepro:shared-content', { detail: detail }));
      return true;
    } catch (_) {
      return false;
    }
  }

  function consumePendingSharedContent() {
    const item = pendingSharedContent;
    pendingSharedContent = null;
    return item;
  }

  const secureStore = {
    isSupported: function () {
      const desktop = getDesktopApi();
      if (isDesktopExe() && desktop && typeof desktop.secureStoreGet === 'function') {
        return true;
      }
      const native = getPlugins().ButceProNative;
      return Boolean(native && typeof native.secureStoreGet === 'function');
    },
    get: async function (key) {
      const cleanKey = String(key || '').trim();
      if (!cleanKey) return { ok: false, found: false, value: null, reason: 'invalid_key' };
      const desktop = getDesktopApi();
      if (isDesktopExe() && desktop && typeof desktop.secureStoreGet === 'function') {
        try {
          const res = await desktop.secureStoreGet({ key: cleanKey });
          const val = res && typeof res.value === 'string' ? res.value : null;
          return {
            ok: Boolean(res && res.ok !== false),
            found: Boolean(res && res.found && val !== null),
            value: val,
            backend: 'desktop-safestorage'
          };
        } catch (err) {
          return { ok: false, found: false, value: null, reason: (err && err.message) || 'desktop_secure_get_failed' };
        }
      }
      const native = getPlugins().ButceProNative;
      if (native && typeof native.secureStoreGet === 'function') {
        try {
          const res = await native.secureStoreGet({ key: cleanKey });
          const val = res && typeof res.value === 'string' ? res.value : null;
          return {
            ok: Boolean(res && res.ok !== false),
            found: Boolean(res && (res.found || val !== null)),
            value: val,
            backend: 'android-keystore'
          };
        } catch (err) {
          return { ok: false, found: false, value: null, reason: (err && err.message) || 'native_secure_get_failed' };
        }
      }
      return { ok: false, fallback: true, found: false, value: null, reason: 'secure_store_unavailable' };
    },
    set: async function (key, value) {
      const cleanKey = String(key || '').trim();
      if (!cleanKey) return { ok: false, reason: 'invalid_key' };
      const strVal = value === null || value === undefined ? '' : String(value);
      const desktop = getDesktopApi();
      if (isDesktopExe() && desktop && typeof desktop.secureStoreSet === 'function') {
        try {
          const res = await desktop.secureStoreSet({ key: cleanKey, value: strVal });
          return Object.assign({ ok: Boolean(res && res.ok !== false), backend: 'desktop-safestorage' }, res || {});
        } catch (err) {
          return { ok: false, reason: (err && err.message) || 'desktop_secure_set_failed' };
        }
      }
      const native = getPlugins().ButceProNative;
      if (native && typeof native.secureStoreSet === 'function') {
        try {
          const res = await native.secureStoreSet({ key: cleanKey, value: strVal });
          return Object.assign({ ok: Boolean(res && res.ok !== false), backend: 'android-keystore' }, res || {});
        } catch (err) {
          return { ok: false, reason: (err && err.message) || 'native_secure_set_failed' };
        }
      }
      return { ok: false, fallback: true, reason: 'secure_store_unavailable' };
    },
    delete: async function (key) {
      const cleanKey = String(key || '').trim();
      if (!cleanKey) return { ok: false, reason: 'invalid_key' };
      const desktop = getDesktopApi();
      if (isDesktopExe() && desktop && typeof desktop.secureStoreDelete === 'function') {
        try {
          const res = await desktop.secureStoreDelete({ key: cleanKey });
          return Object.assign({ ok: Boolean(res && res.ok !== false), backend: 'desktop-safestorage' }, res || {});
        } catch (err) {
          return { ok: false, reason: (err && err.message) || 'desktop_secure_delete_failed' };
        }
      }
      const native = getPlugins().ButceProNative;
      if (native && typeof native.secureStoreDelete === 'function') {
        try {
          const res = await native.secureStoreDelete({ key: cleanKey });
          return Object.assign({ ok: Boolean(res && res.ok !== false), backend: 'android-keystore' }, res || {});
        } catch (err) {
          return { ok: false, reason: (err && err.message) || 'native_secure_delete_failed' };
        }
      }
      return { ok: false, fallback: true, reason: 'secure_store_unavailable' };
    }
  };

  async function checkPendingLaunchAction() {
    if (checkingPendingLaunch) return;
    const native = getPlugins().ButceProNative;
    const bridge = getBridge();
    if (!native) return;
    checkingPendingLaunch = true;
    try {
      if (typeof native.consumePendingLaunchAction === 'function') {
        try {
          const res = await native.consumePendingLaunchAction();
          const action = typeof res === 'string' ? res : (res && res.action);
          if (action === 'quick15' && bridge && typeof bridge.openQuick15 === 'function') {
            bridge.openQuick15();
          }
          if (res && res.sharedContent) {
            dispatchSharedContent(res.sharedContent, false);
          }
        } catch (_) {}
      }
      if (typeof native.consumePendingSharedContent === 'function') {
        try {
          const shared = await native.consumePendingSharedContent();
          if (shared) {
            dispatchSharedContent(shared, false);
          }
        } catch (_) {}
      }
    } finally {
      checkingPendingLaunch = false;
    }
  }

  async function initBiometricPrompt() {
    const native = getPlugins().ButceProNative;
    const bridge = getBridge();
    if (!native || typeof native.checkBiometricAvailable !== 'function') return;
    try {
      const res = await native.checkBiometricAvailable();
      const available = Boolean(res && (res.available ?? res.isAvailable ?? res.biometricAvailable));
      if (!available) return;

      const btn = document.getElementById('pinBiometricBtn');
      if (btn) {
        btn.classList.remove('hidden');
        if (!btn.dataset.bpBiometricWired && !btn.dataset.nativeBiometricBound) {
          btn.dataset.nativeBiometricBound = '1';
          btn.addEventListener('click', function () {
            const b = getBridge();
            if (b && typeof b.requestBiometricAuth === 'function') {
              b.requestBiometricAuth();
            }
          });
        }
      }

      const pinScreen = document.getElementById('pinLockScreen');
      const isVisible = Boolean(pinScreen && !pinScreen.classList.contains('hidden'));
      if (isVisible && !biometricAutoPrompted && bridge && typeof bridge.requestBiometricAuth === 'function') {
        biometricAutoPrompted = true;
        setTimeout(function () {
          const ps = document.getElementById('pinLockScreen');
          if (ps && !ps.classList.contains('hidden')) {
            bridge.requestBiometricAuth();
          }
        }, 200);
      }
    } catch (_) {}
  }

  function handleBackButtonEvent() {
    const plugins = getPlugins();
    const appPlugin = plugins.App;
    const bridge = getBridge();
    let handled = false;
    try {
      if (bridge && typeof bridge.handleBackButton === 'function') {
        handled = bridge.handleBackButton();
      }
    } catch (_) {
      handled = false;
    }

    if (handled === 'locked') {
      if (appPlugin && typeof appPlugin.minimizeApp === 'function') {
        Promise.resolve(appPlugin.minimizeApp()).catch(function () {});
      }
      return;
    }

    if (handled) {
      return;
    }

    const now = Date.now();
    if (now - lastBackPressAt < 2000) {
      lastBackPressAt = 0;
      if (appPlugin && typeof appPlugin.exitApp === 'function') {
        Promise.resolve(appPlugin.exitApp()).catch(function () {});
      }
      return;
    }

    lastBackPressAt = now;
    showRuntimeToast('Çıkmak için tekrar geri basın', 'info');
  }

  function notifySyncOnlineSafely() {
    const bridge = getBridge();
    if (bridge && typeof bridge.notifySyncOnline === 'function') {
      try {
        bridge.notifySyncOnline();
      } catch (_) {}
    }
  }

  function flushSyncBeforeBackgroundSafely() {
    const bridge = getBridge();
    if (bridge && typeof bridge.flushSyncBeforeBackground === 'function') {
      try {
        bridge.flushSyncBeforeBackground();
      } catch (_) {}
    }
  }

  function attachCapacitorListeners() {
    if (listenersAttached) return;
    listenersAttached = true;

    const plugins = getPlugins();
    const appPlugin = plugins.App;
    const networkPlugin = plugins.Network;

    if (appPlugin && typeof appPlugin.addListener === 'function') {
      try {
        Promise.resolve(appPlugin.addListener('backButton', handleBackButtonEvent)).catch(function () {});
      } catch (_) {}

      try {
        Promise.resolve(
          appPlugin.addListener('appStateChange', function (state) {
            if (state && state.isActive) {
              flushNativeNotifications();
              checkPendingLaunchAction();
              notifySyncOnlineSafely();
            } else if (state && state.isActive === false) {
              flushSyncBeforeBackgroundSafely();
              pushWidgetSummaryNow();
            }
          })
        ).catch(function () {});
      } catch (_) {}

      try {
        Promise.resolve(
          appPlugin.addListener('resume', function () {
            checkPendingLaunchAction();
            notifySyncOnlineSafely();
          })
        ).catch(function () {});
      } catch (_) {}
    }

    if (networkPlugin && typeof networkPlugin.addListener === 'function') {
      try {
        Promise.resolve(
          networkPlugin.addListener('networkStatusChange', function (status) {
            if (status && status.connected) {
              notifySyncOnlineSafely();
            }
          })
        ).catch(function () {});
      } catch (_) {}
    }

    window.addEventListener('online', function () {
      notifySyncOnlineSafely();
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        flushSyncBeforeBackgroundSafely();
        pushWidgetSummaryNow();
      }
    });
  }

  function registerServiceWorker() {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    if (isDesktopExe()) {
      return;
    }

    if (isNativePlatform()) {
      if (typeof navigator.serviceWorker.getRegistrations === 'function') {
        navigator.serviceWorker.getRegistrations()
          .then(function (registrations) {
            registrations.forEach(function (registration) {
              registration.unregister().catch(function () {});
            });
          })
          .catch(function () {});
      }
      return;
    }

    const proto = window.location && window.location.protocol;
    if (proto !== 'http:' && proto !== 'https:') return;

    const doRegister = function () {
      navigator.serviceWorker.register('./sw.js')
        .then(function (registration) {
          if (!registration || typeof registration.addEventListener !== 'function') return;
          registration.addEventListener('updatefound', function () {
            const installing = registration.installing;
            if (!installing || typeof installing.addEventListener !== 'function') return;
            installing.addEventListener('statechange', function () {
              if (installing.state === 'installed' && navigator.serviceWorker && navigator.serviceWorker.controller) {
                try {
                  window.dispatchEvent(new CustomEvent('butcepro:sw-update-ready', { detail: { ready: true } }));
                } catch (_) {}
              }
            });
          });
        })
        .catch(function () {});
    };

    if (document.readyState === 'complete') {
      doRegister();
    } else {
      window.addEventListener('load', doRegister, { once: true });
    }
  }

  function isTextInputElement(el) {
    if (!el || !el.tagName) return false;
    const tag = String(el.tagName).toUpperCase();
    if (tag === 'TEXTAREA') return !el.readOnly && !el.disabled;
    if (tag === 'INPUT') {
      const type = String(el.type || 'text').toLowerCase();
      return (
        type !== 'checkbox' &&
        type !== 'radio' &&
        type !== 'button' &&
        type !== 'submit' &&
        type !== 'reset' &&
        type !== 'file' &&
        type !== 'color' &&
        type !== 'range' &&
        type !== 'hidden' &&
        !el.readOnly &&
        !el.disabled
      );
    }
    return Boolean(el.isContentEditable);
  }

  function scrollFocusedFieldIntoModalView(targetEl) {
    if (!targetEl || typeof targetEl.scrollIntoView !== 'function') return;
    const modalRoot = targetEl.closest && targetEl.closest('#txModal, #affordModal, #onboardingModal, #receiptModal, #qrPairModal, #dayEndCashModal, #stmtImportModal, #cmdModal, #confirmModal, #privacyPolicyModal, #pinLockScreen');
    if (!modalRoot || modalRoot.classList.contains('hidden')) return;
    setTimeout(function () {
      if (document.activeElement !== targetEl) return;
      try {
        targetEl.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'auto' });
      } catch (_) {
        try {
          targetEl.scrollIntoView(false);
        } catch (__) {}
      }
    }, 80);
  }

  function attachKeyboardDetection() {
    if (keyboardListenersAttached) return;
    if (typeof window === 'undefined' || typeof document === 'undefined' || !document.documentElement) return;
    keyboardListenersAttached = true;

    const vv = window.visualViewport;
    let baseHeight = vv && typeof vv.height === 'number' ? Math.round(vv.height) : Math.round(window.innerHeight || 0);
    let lastViewportWidth = vv && typeof vv.width === 'number' ? Math.round(vv.width) : Math.round(window.innerWidth || 0);
    let activeFormField = isTextInputElement(document.activeElement);
    let wasKeyboardOpen = false;
    let blurTimer = null;

    function readNativeImeHeightPx() {
      try {
        const raw = document.documentElement.style.getPropertyValue('--bp-ime-height')
          || (typeof window.getComputedStyle === 'function'
            ? window.getComputedStyle(document.documentElement).getPropertyValue('--bp-ime-height')
            : '');
        const parsed = parseFloat(String(raw || ''));
        return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
      } catch (_) {
        return 0;
      }
    }

    function resetViewportBaseline() {
      const curW = vv && typeof vv.width === 'number' ? Math.round(vv.width) : Math.round(window.innerWidth || 0);
      const curH = vv && typeof vv.height === 'number' ? Math.round(vv.height) : Math.round(window.innerHeight || 0);
      if (curW > 0) lastViewportWidth = curW;
      if (curH > 0) baseHeight = curH;
      wasKeyboardOpen = false;
      document.documentElement.classList.remove('bp-keyboard-open');
      document.documentElement.style.removeProperty('--bp-vv-height');
    }

    function updateKeyboardState() {
      const rawCurrentHeight = vv && typeof vv.height === 'number' ? vv.height : (window.innerHeight || 0);
      const rawCurrentWidth = vv && typeof vv.width === 'number' ? vv.width : (window.innerWidth || 0);
      const currentHeight = Math.round(rawCurrentHeight || 0);
      const currentWidth = Math.round(rawCurrentWidth || 0);

      if (currentWidth > 0 && lastViewportWidth > 0 && Math.abs(currentWidth - lastViewportWidth) > 40) {
        lastViewportWidth = currentWidth;
        if (currentHeight > 0) {
          baseHeight = currentHeight;
        }
        wasKeyboardOpen = false;
        document.documentElement.classList.remove('bp-keyboard-open');
        document.documentElement.style.removeProperty('--bp-vv-height');
        return;
      }
      if (currentWidth > 0) {
        lastViewportWidth = currentWidth;
      }

      const imeHeight = readNativeImeHeightPx();
      if (!activeFormField && imeHeight <= 80) {
        if (currentHeight > 0) {
          baseHeight = currentHeight;
        }
        wasKeyboardOpen = false;
        document.documentElement.classList.remove('bp-keyboard-open');
        document.documentElement.style.removeProperty('--bp-vv-height');
        return;
      }
      if (currentHeight > baseHeight) {
        baseHeight = currentHeight;
      }
      const isKeyboardOpen = Boolean(
        imeHeight > 80 ||
        (
          activeFormField &&
          baseHeight > 0 &&
          currentHeight > 0 &&
          (baseHeight - currentHeight) > 140
        )
      );
      document.documentElement.classList.toggle('bp-keyboard-open', isKeyboardOpen);
      if (isKeyboardOpen && currentHeight > 0) {
        document.documentElement.style.setProperty('--bp-vv-height', currentHeight + 'px');
      } else {
        document.documentElement.style.removeProperty('--bp-vv-height');
      }
      if (isKeyboardOpen && !wasKeyboardOpen && isTextInputElement(document.activeElement)) {
        scrollFocusedFieldIntoModalView(document.activeElement);
      }
      wasKeyboardOpen = isKeyboardOpen;
    }

    document.addEventListener('focusin', function (ev) {
      if (blurTimer) {
        clearTimeout(blurTimer);
        blurTimer = null;
      }
      const tgt = ev && ev.target;
      if (isTextInputElement(tgt)) {
        activeFormField = true;
        updateKeyboardState();
        scrollFocusedFieldIntoModalView(tgt);
      }
    });

    document.addEventListener('focusout', function () {
      if (blurTimer) {
        clearTimeout(blurTimer);
      }
      blurTimer = setTimeout(function () {
        blurTimer = null;
        activeFormField = isTextInputElement(document.activeElement);
        updateKeyboardState();
      }, 60);
    });

    if (vv && typeof vv.addEventListener === 'function') {
      vv.addEventListener('resize', updateKeyboardState);
    }
    window.addEventListener('resize', updateKeyboardState);
    window.addEventListener('orientationchange', function () {
      resetViewportBaseline();
      setTimeout(updateKeyboardState, 180);
    });
  }

  function bindDesktopActions() {
    if (desktopActionsBound || !isDesktopExe()) return;
    const desktop = getDesktopApi();
    if (!desktop || typeof desktop.onDesktopAction !== 'function') return;
    desktopActionsBound = true;

    desktop.onDesktopAction(function (action) {
      const bridge = getBridge();
      if (!bridge) return;
      if (action === 'quick15' && typeof bridge.openQuick15 === 'function') {
        bridge.openQuick15();
      } else if (action === 'sync-now' && typeof bridge.triggerManualSync === 'function') {
        bridge.triggerManualSync();
      } else if (action === 'open-qr' && typeof bridge.openQrPair === 'function') {
        bridge.openQrPair('generate');
      } else if (action === 'open-privacy' && typeof bridge.openPrivacyPolicy === 'function') {
        bridge.openPrivacyPolicy();
      } else if (action === 'check-updates' && typeof bridge.checkUpdates === 'function') {
        bridge.checkUpdates();
      } else if (action === 'window-focus-sync') {
        notifySyncOnlineSafely();
      }
    });

    if (typeof desktop.onDesktopSettingsChanged === 'function') {
      desktop.onDesktopSettingsChanged(function (detail) {
        try {
          window.dispatchEvent(new CustomEvent('butcepro:desktop-settings-changed', { detail: detail }));
        } catch (_) {}
      });
    }

    if (typeof desktop.onUpdateStatus === 'function') {
      desktop.onUpdateStatus(function (detail) {
        try {
          window.dispatchEvent(new CustomEvent('butcepro:update-status', { detail: detail }));
        } catch (_) {}
      });
    }
  }

  function attachSecureStoreToBridge() {
    const bridge = getBridge();
    if (!bridge || typeof bridge !== 'object') return;
    if (!bridge.secureStore) bridge.secureStore = secureStore;
    if (typeof bridge.secureStoreGet !== 'function') bridge.secureStoreGet = secureStore.get;
    if (typeof bridge.secureStoreSet !== 'function') bridge.secureStoreSet = secureStore.set;
    if (typeof bridge.secureStoreDelete !== 'function') bridge.secureStoreDelete = secureStore.delete;
  }

  function onAppReady() {
    if (appReadyRan) return;
    appReadyRan = true;

    attachSecureStoreToBridge();
    syncStatusBarFromBridge();
    pushWidgetSummaryNow();
    flushNativeNotifications();
    checkPendingLaunchAction();
    if (pendingSharedContent) {
      const buffered = pendingSharedContent;
      pendingSharedContent = null;
      setTimeout(function () {
        dispatchSharedContent(buffered, true);
      }, 60);
    }
    initBiometricPrompt();
    bindDesktopActions();
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(hideSplashOnce);
    } else {
      hideSplashOnce();
    }
  }

  // Failsafe splash timeout so app never hangs on splash screen
  setTimeout(hideSplashOnce, 2500);

  if (typeof window !== 'undefined') {
    window.ButceProSecureStore = secureStore;
    window.ButceProRuntime = Object.assign(window.ButceProRuntime || {}, {
      version: '8.0.0',
      secureStore: secureStore,
      consumePendingSharedContent: consumePendingSharedContent
    });

    window.addEventListener('butcepro:shared-content', function (ev) {
      const detail = ev && ev.detail;
      if (!detail || detail.__bpReplayed) return;
      if (!appReadyRan) {
        const normalized = normalizeSharedContentPayload(detail);
        if (normalized) pendingSharedContent = normalized;
      }
    });
  }

  window.addEventListener('butcepro:theme-changed', syncStatusBarFromBridge);
  window.addEventListener('butcepro:state-saved', scheduleWidgetSummaryPush);
  window.addEventListener('butcepro:ready', onAppReady);

  attachCapacitorListeners();
  attachKeyboardDetection();
  registerServiceWorker();

  // If the inline script already initialized ButceProNativeBridge before native-runtime.js ran
  if (getBridge()) {
    onAppReady();
  }
})();
