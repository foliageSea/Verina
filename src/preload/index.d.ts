import { ElectronAPI } from '@electron-toolkit/preload'
import type { GlobalShortcutMap, GlobalShortcutRegistrationResult } from '../shared/shortcuts'
import type { SiteMetadataResult } from '../shared/sites'
import type { UpdateState } from '../shared/updater'

export interface VerinaAPI {
  minimizeWindow: () => Promise<void>
  toggleMaximizeWindow: () => Promise<boolean>
  closeWindow: () => Promise<void>
  setMiniModeControlsInteractive: (interactive: boolean) => Promise<void>
  setMiniModePosition: (position: 'left' | 'right') => Promise<void>
  setMiniModeSize: (width: number, height: number) => Promise<void>
  setMiniModeClickThrough: (enabled: boolean) => Promise<void>
  showWindow: () => Promise<void>
  toggleMiniMode: () => Promise<void>
  getGlobalShortcuts: () => Promise<GlobalShortcutRegistrationResult>
  updateGlobalShortcuts: (shortcuts: GlobalShortcutMap) => Promise<GlobalShortcutRegistrationResult>
  setGlobalShortcutsPaused: (paused: boolean) => Promise<GlobalShortcutRegistrationResult>
  getDefaultHome: () => Promise<string>
  openExternal: (url: string) => Promise<boolean>
  fetchSiteMetadata: (url: string) => Promise<SiteMetadataResult>
  captureWebviewToClipboard: (webContentsId: number) => Promise<boolean>
  getUpdateState: () => Promise<UpdateState>
  checkForUpdates: () => Promise<UpdateState>
  downloadUpdate: () => Promise<UpdateState>
  quitAndInstallUpdate: () => Promise<boolean>
  onUpdateStateChange: (callback: (state: UpdateState) => void) => () => void
  onWindowMaximizedChange: (callback: (maximized: boolean) => void) => () => void
  onMiniModeChange: (callback: (enabled: boolean) => void) => () => void
  onMiniModeSizeChange: (callback: (width: number, height: number) => void) => () => void
  onToggleActiveVideo: (callback: () => void) => () => void
  onFullscreenActiveVideo: (callback: () => void) => () => void
  onSeekActiveVideo: (callback: (seconds: number) => void) => () => void
  onOpenUrlInNewTab: (callback: (url: string) => void) => () => void
  onCloseActiveTab: (callback: () => void) => () => void
  onNewTab: (callback: () => void) => () => void
  onFocusAddress: (callback: () => void) => () => void
  onReloadActiveTab: (callback: () => void) => () => void
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: VerinaAPI
  }
}
