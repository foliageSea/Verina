import { app } from 'electron'
import { autoUpdater, type ProgressInfo, type UpdateInfo } from 'electron-updater'
import type { UpdateState } from '../shared/updater'

interface InitAutoUpdaterOptions {
  onStateChange: (state: UpdateState) => void
  onBeforeQuitAndInstall: () => void
}

let initialized = false
let isBusy = false
let onStateChangeCallback: ((state: UpdateState) => void) | null = null
let onBeforeQuitAndInstallCallback: (() => void) | null = null

let currentState: UpdateState = {
  status: 'idle',
  currentVersion: app.getVersion(),
  latestVersion: null,
  progress: 0,
  bytesPerSecond: 0,
  transferred: 0,
  total: 0,
  message: '',
  releaseDate: null
}

function emitState(patch: Partial<UpdateState>): UpdateState {
  currentState = {
    ...currentState,
    ...patch
  }
  onStateChangeCallback?.({ ...currentState })
  return { ...currentState }
}

function formatUpdateError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '未知错误')
  const firstLine = raw.split('\n')[0]?.trim() || '未知错误'

  if (/404|Cannot find latest\.yml|Unable to find latest version/i.test(raw)) {
    return '暂未找到可用的更新清单（latest.yml）'
  }
  if (/ERR_INTERNET_DISCONNECTED|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|net::/i.test(raw)) {
    return `网络连接失败：${firstLine}`
  }
  if (/sha512|checksum/i.test(raw)) {
    return '安装包校验失败，请重试下载'
  }
  return firstLine
}

function isCustomFeedEnabled(): boolean {
  return Boolean(process.env['VERINA_UPDATE_URL']?.trim())
}

export function getUpdateState(): UpdateState {
  return { ...currentState }
}

export function initAutoUpdater(options: InitAutoUpdaterOptions): void {
  onStateChangeCallback = options.onStateChange
  onBeforeQuitAndInstallCallback = options.onBeforeQuitAndInstall

  if (initialized) return
  initialized = true

  currentState.currentVersion = app.getVersion()

  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true

  const customUrl = process.env['VERINA_UPDATE_URL']?.trim()
  if (customUrl) {
    autoUpdater.forceDevUpdateConfig = true
    autoUpdater.setFeedURL({
      provider: 'generic',
      url: customUrl
    })
  } else if (!app.isPackaged) {
    autoUpdater.forceDevUpdateConfig = true
  }

  autoUpdater.on('checking-for-update', () => {
    isBusy = true
    emitState({
      status: 'checking',
      message: '正在检查更新...'
    })
  })

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    isBusy = false
    emitState({
      status: 'available',
      latestVersion: info.version,
      releaseDate: info.releaseDate ?? null,
      progress: 0,
      bytesPerSecond: 0,
      transferred: 0,
      total: 0,
      message: `发现新版本 v${info.version}`
    })
  })

  autoUpdater.on('update-not-available', (info: UpdateInfo) => {
    isBusy = false
    emitState({
      status: 'not-available',
      latestVersion: info?.version ?? currentState.currentVersion,
      releaseDate: info?.releaseDate ?? null,
      progress: 0,
      bytesPerSecond: 0,
      transferred: 0,
      total: 0,
      message: '当前已是最新版本'
    })
  })

  autoUpdater.on('download-progress', (progress: ProgressInfo) => {
    isBusy = true
    emitState({
      status: 'downloading',
      progress: Math.min(100, Math.max(0, Number(progress.percent.toFixed(1)))),
      bytesPerSecond: progress.bytesPerSecond,
      transferred: progress.transferred,
      total: progress.total,
      message: `正在下载更新（${Math.round(progress.percent)}%）`
    })
  })

  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    isBusy = false
    emitState({
      status: 'downloaded',
      latestVersion: info.version,
      releaseDate: info.releaseDate ?? null,
      progress: 100,
      message: `新版本 v${info.version} 已下载完成，重启即可安装`
    })
  })

  autoUpdater.on('error', (error: Error) => {
    isBusy = false
    emitState({
      status: 'error',
      message: formatUpdateError(error)
    })
  })

  if (app.isPackaged || isCustomFeedEnabled()) {
    setTimeout(() => {
      void checkForUpdates()
    }, 5000)
  }
}

export async function checkForUpdates(): Promise<UpdateState> {
  if (isBusy) return getUpdateState()

  try {
    await autoUpdater.checkForUpdates()
  } catch (error) {
    isBusy = false
    return emitState({
      status: 'error',
      message: formatUpdateError(error)
    })
  }

  return getUpdateState()
}

export async function downloadUpdate(): Promise<UpdateState> {
  if (currentState.status === 'downloading') return getUpdateState()
  if (currentState.status === 'downloaded') return getUpdateState()
  if (currentState.status !== 'available') return getUpdateState()

  isBusy = true
  emitState({
    status: 'downloading',
    progress: 0,
    bytesPerSecond: 0,
    transferred: 0,
    total: 0,
    message: '正在准备下载更新...'
  })

  try {
    await autoUpdater.downloadUpdate()
  } catch (error) {
    isBusy = false
    return emitState({
      status: 'error',
      message: formatUpdateError(error)
    })
  }

  return getUpdateState()
}

export function quitAndInstallUpdate(): boolean {
  if (currentState.status !== 'downloaded') return false
  if (!app.isPackaged) {
    emitState({
      message: '开发模式下无法执行安装包覆盖，请在打包后的应用中安装更新'
    })
    return false
  }

  onBeforeQuitAndInstallCallback?.()
  autoUpdater.quitAndInstall(false, true)
  return true
}
