'use strict';

const { contextBridge, ipcRenderer } = require('electron');

function syncWindowTheme(themeInfo) {
  const payload = themeInfo && typeof themeInfo === 'object'
    ? {
        isLight: Boolean(themeInfo.isLight),
        color: typeof themeInfo.color === 'string' ? themeInfo.color : '',
        palette: typeof themeInfo.palette === 'string' ? themeInfo.palette : ''
      }
    : { isLight: false, color: '#090B10', palette: 'obsidian' };
  return ipcRenderer.invoke('butcepro:sync-theme', payload);
}

function savePdfReport(options) {
  return ipcRenderer.invoke('butcepro:save-pdf', options && typeof options === 'object' ? options : {});
}

function openExternal(url) {
  return ipcRenderer.invoke('butcepro:open-external', typeof url === 'string' ? url : '');
}

function getDesktopSettings() {
  return ipcRenderer.invoke('butcepro:get-desktop-settings');
}

function setDesktopSettings(patch) {
  return ipcRenderer.invoke('butcepro:set-desktop-settings', patch && typeof patch === 'object' ? patch : {});
}

function getAppSigningInfo() {
  return ipcRenderer.invoke('butcepro:get-signing-info');
}

function checkForUpdates(options) {
  return ipcRenderer.invoke('butcepro:check-updates', options && typeof options === 'object' ? options : {});
}

function downloadUpdateAsset(options) {
  return ipcRenderer.invoke('butcepro:download-update', options && typeof options === 'object' ? options : {});
}

function openDownloadedUpdate(options) {
  return ipcRenderer.invoke('butcepro:open-downloaded-update', options && typeof options === 'object' ? options : {});
}

function autoInstallUpdate(options) {
  return ipcRenderer.invoke('butcepro:auto-install-update', options && typeof options === 'object' ? options : {});
}

function subscribeChannel(channel, callback) {
  if (typeof callback !== 'function') {
    return function noop() {};
  }
  const listener = function (_event, payload) {
    try {
      callback(payload);
    } catch (_) {}
  };
  ipcRenderer.on(channel, listener);
  return function unsubscribe() {
    ipcRenderer.removeListener(channel, listener);
  };
}

function onDesktopAction(callback) {
  return subscribeChannel('butcepro:desktop-action', callback);
}

function onDesktopSettingsChanged(callback) {
  return subscribeChannel('butcepro:desktop-settings-changed', callback);
}

function onUpdateDownloadProgress(callback) {
  return subscribeChannel('butcepro:update-download-progress', callback);
}

function onUpdateStatus(callback) {
  return subscribeChannel('butcepro:update-status', callback);
}

function saveLocalVaultBackup(payload) {
  return ipcRenderer.invoke('butcepro:vault-save', payload && typeof payload === 'object' ? payload : {});
}

function readLatestLocalVaultBackup() {
  return ipcRenderer.invoke('butcepro:vault-read-latest');
}

function listLocalVaultBackups() {
  return ipcRenderer.invoke('butcepro:vault-list');
}

function readLocalVaultBackupFile(fileName) {
  return ipcRenderer.invoke('butcepro:vault-read-file', {
    fileName: typeof fileName === 'string' ? fileName : ''
  });
}

function openLocalVaultFolder() {
  return ipcRenderer.invoke('butcepro:vault-open-folder');
}

function sqlSyncState(payload) {
  const normalized = payload && typeof payload === 'object' && ('stateJson' in payload || 'state' in payload)
    ? payload
    : { stateJson: payload };
  return ipcRenderer.invoke('butcepro:sql-sync', normalized);
}

function sqlLoadState() {
  return ipcRenderer.invoke('butcepro:sql-load-state');
}

function sqlSearchTransactions(filters) {
  return ipcRenderer.invoke('butcepro:sql-search', filters && typeof filters === 'object' ? filters : {});
}

function sqlGetAnalytics(options) {
  return ipcRenderer.invoke('butcepro:sql-analytics', options && typeof options === 'object' ? options : {});
}

function sqlGetStats() {
  return ipcRenderer.invoke('butcepro:sql-stats');
}

function secureStoreGet(keyOrOptions) {
  const payload = keyOrOptions && typeof keyOrOptions === 'object'
    ? keyOrOptions
    : { key: typeof keyOrOptions === 'string' ? keyOrOptions : '' };
  return ipcRenderer.invoke('butcepro:secure-store-get', payload);
}

function secureStoreSet(keyOrOptions, value) {
  const payload = keyOrOptions && typeof keyOrOptions === 'object'
    ? keyOrOptions
    : { key: typeof keyOrOptions === 'string' ? keyOrOptions : '', value };
  return ipcRenderer.invoke('butcepro:secure-store-set', payload);
}

function secureStoreDelete(keyOrOptions) {
  const payload = keyOrOptions && typeof keyOrOptions === 'object'
    ? keyOrOptions
    : { key: typeof keyOrOptions === 'string' ? keyOrOptions : '' };
  return ipcRenderer.invoke('butcepro:secure-store-delete', payload);
}

contextBridge.exposeInMainWorld('ButceProDesktop', {
  isDesktopExe: true,
  platform: process.platform,
  version: '8.0.0',
  syncWindowTheme,
  savePdfReport,
  openExternal,
  getDesktopSettings,
  setDesktopSettings,
  getAppSigningInfo,
  checkForUpdates,
  downloadUpdateAsset,
  openDownloadedUpdate,
  autoInstallUpdate,
  saveLocalVaultBackup,
  readLatestLocalVaultBackup,
  listLocalVaultBackups,
  readLocalVaultBackupFile,
  openLocalVaultFolder,
  sqlSyncState,
  sqlLoadState,
  sqlSearchTransactions,
  sqlGetAnalytics,
  sqlGetStats,
  secureStoreGet,
  secureStoreSet,
  secureStoreDelete,
  onDesktopAction,
  onDesktopSettingsChanged,
  onUpdateDownloadProgress,
  onUpdateStatus
});
