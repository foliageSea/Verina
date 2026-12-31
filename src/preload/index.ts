import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'
import type { GlobalShortcutMap, GlobalShortcutRegistrationResult } from '../shared/shortcuts'
import type { SiteMetadataResult } from '../shared/sites'
import type { UpdateState } from '../shared/updater'

const api = {
  minimizeWindow: (): Promise<void> => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: (): Promise<boolean> => ipcRenderer.invoke('window:toggle-maximize'),
  closeWindow: (): Promise<void> => ipcRenderer.invoke('window:close'),
  setMiniModeControlsInteractive: (interactive: boolean): Promise<void> =>
    ipcRenderer.invoke('window:set-mini-controls-interactive', interactive),
  setMiniModePosition: (position: 'left' | 'right'): Promise<void> =>
    ipcRenderer.invoke('window:set-mini-position', position),
  setMiniModeSize: (width: number, height: number): Promise<void> =>
    ipcRenderer.invoke('window:set-mini-size', width, height),
  setMiniModeClickThrough: (enabled: boolean): Promise<void> =>
    ipcRenderer.invoke('window:set-mini-click-through', enabled),
  showWindow: (): Promise<void> => ipcRenderer.invoke('window:show'),
  toggleMiniMode: (): Promise<void> => ipcRenderer.invoke('window:toggle-mini-mode'),
  getGlobalShortcuts: (): Promise<GlobalShortcutRegistrationResult> =>
    ipcRenderer.invoke('shortcuts:get'),
  updateGlobalShortcuts: (
    shortcuts: GlobalShortcutMap
  ): Promise<GlobalShortcutRegistrationResult> =>
    ipcRenderer.invoke('shortcuts:update', shortcuts),
  setGlobalShortcutsPaused: (paused: boolean): Promise<GlobalShortcutRegistrationResult> =>
    ipcRenderer.invoke('shortcuts:set-paused', paused),
  getDefaultHome: (): Promise<string> => ipcRenderer.invoke('app:get-default-home'),
  openExternal: (url: string): Promise<boolean> => ipcRenderer.invoke('app:open-external', url),
  fetchSiteMetadata: (url: string): Promise<SiteMetadataResult> =>
    ipcRenderer.invoke('site:fetch-metadata', url),
  captureWebviewToClipboard: (webContentsId: number): Promise<boolean> =>
    ipcRenderer.invoke('webview:capture-to-clipboard', webContentsId),
  getUpdateState: (): Promise<UpdateState> => ipcRenderer.invoke('updater:get-state'),
  checkForUpdates: (): Promise<UpdateState> => ipcRenderer.invoke('updater:check'),
  downloadUpdate: (): Promise<UpdateState> => ipcRenderer.invoke('updater:download'),
  quitAndInstallUpdate: (): Promise<boolean> => ipcRenderer.invoke('updater:install'),
  onUpdateStateChange: (callback: (state: UpdateState) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, state: UpdateState): void =>
      callback(state)
    ipcRenderer.on('updater:state-changed', listener)
    return () => ipcRenderer.removeListener('updater:state-changed', listener)
  },
  onWindowMaximizedChange: (callback: (maximized: boolean) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, maximized: boolean): void =>
      callback(maximized)
    ipcRenderer.on('window:maximized-changed', listener)
    return () => ipcRenderer.removeListener('window:maximized-changed', listener)
  },
  onMiniModeChange: (callback: (enabled: boolean) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, enabled: boolean): void =>
      callback(enabled)
    ipcRenderer.on('window:mini-mode-changed', listener)
    return () => ipcRenderer.removeListener('window:mini-mode-changed', listener)
  },
  onMiniModeSizeChange: (callback: (width: number, height: number) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, width: number, height: number): void =>
      callback(width, height)
    ipcRenderer.on('window:mini-size-changed', listener)
    return () => ipcRenderer.removeListener('window:mini-size-changed', listener)
  },
  onToggleActiveVideo: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('media:toggle-active-video', listener)
    return () => ipcRenderer.removeListener('media:toggle-active-video', listener)
  },
  onFullscreenActiveVideo: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('media:fullscreen-active-video', listener)
    return () => ipcRenderer.removeListener('media:fullscreen-active-video', listener)
  },
  onSeekActiveVideo: (callback: (seconds: number) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, seconds: number): void => callback(seconds)
    ipcRenderer.on('media:seek-active-video', listener)
    return () => ipcRenderer.removeListener('media:seek-active-video', listener)
  },
  onOpenUrlInNewTab: (callback: (url: string) => void): (() => void) => {
    const listener = (_event: Electron.IpcRendererEvent, url: string): void => callback(url)
    ipcRenderer.on('tabs:open-url', listener)
    return () => ipcRenderer.removeListener('tabs:open-url', listener)
  },
  onCloseActiveTab: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('tabs:close-active', listener)
    return () => ipcRenderer.removeListener('tabs:close-active', listener)
  },
  onNewTab: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('tabs:new', listener)
    return () => ipcRenderer.removeListener('tabs:new', listener)
  },
  onFocusAddress: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('address:focus', listener)
    return () => ipcRenderer.removeListener('address:focus', listener)
  },
  onReloadActiveTab: (callback: () => void): (() => void) => {
    const listener = (): void => callback()
    ipcRenderer.on('tabs:reload-active', listener)
    return () => ipcRenderer.removeListener('tabs:reload-active', listener)
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
