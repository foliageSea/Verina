import {
  app,
  BrowserWindow,
  clipboard,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  Tray,
  WebContents,
  webContents
} from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import {
  DEFAULT_GLOBAL_SHORTCUTS,
  GLOBAL_SHORTCUT_ACTIONS,
  GlobalShortcutAction,
  GlobalShortcutMap,
  GlobalShortcutRegistrationResult,
  normalizeGlobalShortcuts
} from '../shared/shortcuts'
import { fetchSiteMetadata } from './siteMetadata'
import {
  checkForUpdates,
  downloadUpdate,
  getUpdateState,
  initAutoUpdater,
  quitAndInstallUpdate
} from './updater'

const DEFAULT_HOME = 'verina://home'
const MINI_WIDTH = 380
const MINI_HEIGHT = 300
const MINI_MIN_WIDTH = 280
const MINI_MIN_HEIGHT = 180
const MAIN_MIN_WIDTH = 780
const MAIN_MIN_HEIGHT = 460

type MiniModePosition = 'left' | 'right'

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let isQuitting = false
let isMiniMode = false
let miniModePosition: MiniModePosition = 'left'
let miniModeClickThrough = true
let miniModeSize = { width: MINI_WIDTH, height: MINI_HEIGHT }
let previousWindowState: {
  bounds: Electron.Rectangle
  maximized: boolean
} | null = null
let currentGlobalShortcuts: GlobalShortcutMap = { ...DEFAULT_GLOBAL_SHORTCUTS }
let failedGlobalShortcuts: Partial<Record<GlobalShortcutAction, string>> = {}
let globalShortcutsPaused = false

function sendToRenderer(channel: string, ...args: unknown[]): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  mainWindow.webContents.send(channel, ...args)
}

function isWebUrl(url: string): boolean {
  return /^https?:\/\//i.test(url)
}

function isCloseTabShortcut(input: Electron.Input): boolean {
  return (
    input.type === 'keyDown' &&
    input.control &&
    !input.alt &&
    !input.meta &&
    !input.shift &&
    input.key.toLowerCase() === 'w'
  )
}

function isNewTabShortcut(input: Electron.Input): boolean {
  return (
    input.type === 'keyDown' &&
    input.control &&
    !input.alt &&
    !input.meta &&
    !input.shift &&
    input.key.toLowerCase() === 't'
  )
}

function isFocusAddressShortcut(input: Electron.Input): boolean {
  return (
    input.type === 'keyDown' &&
    input.control &&
    !input.alt &&
    !input.meta &&
    !input.shift &&
    input.key.toLowerCase() === 'l'
  )
}

function isReloadShortcut(input: Electron.Input): boolean {
  return (
    input.type === 'keyDown' &&
    !input.control &&
    !input.alt &&
    !input.meta &&
    !input.shift &&
    input.key === 'F5'
  )
}

function isCloseWindowShortcut(input: Electron.Input): boolean {
  return (
    input.type === 'keyDown' &&
    input.control &&
    !input.alt &&
    !input.meta &&
    !input.shift &&
    input.key.toLowerCase() === 'h'
  )
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  if (isMiniMode) toggleMiniMode()
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function createTray(): void {
  if (tray) return

  const trayIcon = nativeImage.createFromPath(icon)
  tray = new Tray(trayIcon)
  tray.setToolTip('Verina')

  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '显示窗口', click: showMainWindow },
      {
        label: '恢复普通模式',
        click: () => {
          showMainWindow()
        }
      },
      { type: 'separator' },
      {
        label: '退出',
        click: () => {
          isQuitting = true
          app.quit()
        }
      }
    ])
  )
  tray.on('double-click', showMainWindow)
}

function getMiniModeBounds(): Electron.Rectangle | null {
  if (!mainWindow || mainWindow.isDestroyed()) return null

  const display = screen.getDisplayMatching(mainWindow.getBounds())
  const { x, y, width, height } = display.workArea

  return {
    x: miniModePosition === 'right' ? x + width - miniModeSize.width : x,
    y: y + height - miniModeSize.height,
    width: miniModeSize.width,
    height: miniModeSize.height
  }
}

function setMiniModeSize(width: unknown, height: unknown): void {
  if (typeof width !== 'number' || typeof height !== 'number') return

  miniModeSize = {
    width: Math.max(MINI_MIN_WIDTH, Math.round(width)),
    height: Math.max(MINI_MIN_HEIGHT, Math.round(height))
  }

  if (!isMiniMode || !mainWindow || mainWindow.isDestroyed()) return

  const bounds = getMiniModeBounds()
  if (bounds) mainWindow.setBounds(bounds)
}

function setMiniModePosition(position: unknown): void {
  miniModePosition = position === 'right' ? 'right' : 'left'

  if (!isMiniMode || !mainWindow || mainWindow.isDestroyed()) return

  const bounds = getMiniModeBounds()
  if (bounds) mainWindow.setBounds(bounds)
}

function toggleMiniMode(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return

  if (!isMiniMode) {
    previousWindowState = {
      bounds: mainWindow.getBounds(),
      maximized: mainWindow.isMaximized()
    }

    if (previousWindowState.maximized) mainWindow.unmaximize()

    mainWindow.setMinimumSize(MINI_MIN_WIDTH, MINI_MIN_HEIGHT)
    mainWindow.setResizable(true)
    mainWindow.setAlwaysOnTop(true, 'screen-saver')
    isMiniMode = true
    const bounds = getMiniModeBounds()
    if (bounds) mainWindow.setBounds(bounds)
    if (miniModeClickThrough) mainWindow.setIgnoreMouseEvents(true, { forward: true })
    else mainWindow.setIgnoreMouseEvents(false)
    mainWindow.show()
  } else {
    isMiniMode = false
    mainWindow.setIgnoreMouseEvents(false)
    mainWindow.setAlwaysOnTop(false)
    mainWindow.setMinimumSize(MAIN_MIN_WIDTH, MAIN_MIN_HEIGHT)
    mainWindow.setResizable(true)

    if (previousWindowState) {
      mainWindow.setBounds(previousWindowState.bounds)
      if (previousWindowState.maximized) mainWindow.maximize()
    }

    mainWindow.show()
    mainWindow.focus()
  }

  sendToRenderer('window:mini-mode-changed', isMiniMode)
}

function setMiniModeControlsInteractive(interactive: boolean): void {
  if (!mainWindow || mainWindow.isDestroyed() || !isMiniMode) return
  if (!miniModeClickThrough) return

  if (interactive) mainWindow.setIgnoreMouseEvents(false)
  else mainWindow.setIgnoreMouseEvents(true, { forward: true })
}

function setMiniModeClickThrough(enabled: boolean): void {
  miniModeClickThrough = enabled
  if (!isMiniMode || !mainWindow || mainWindow.isDestroyed()) return

  if (enabled) mainWindow.setIgnoreMouseEvents(true, { forward: true })
  else mainWindow.setIgnoreMouseEvents(false)
}

function updateMaximizedState(): void {
  sendToRenderer('window:maximized-changed', mainWindow?.isMaximized() ?? false)
}

function triggerGlobalShortcutAction(action: GlobalShortcutAction): void {
  switch (action) {
    case 'toggleVideo':
      sendToRenderer('media:toggle-active-video')
      break
    case 'toggleMiniMode':
      toggleMiniMode()
      break
    case 'fullscreenVideo':
      sendToRenderer('media:fullscreen-active-video')
      break
    case 'seekBackward':
      sendToRenderer('media:seek-active-video', -2)
      break
    case 'seekForward':
      sendToRenderer('media:seek-active-video', 2)
      break
  }
}

function applyGlobalShortcuts(shortcuts: GlobalShortcutMap): GlobalShortcutRegistrationResult {
  currentGlobalShortcuts = { ...shortcuts }
  globalShortcut.unregisterAll()
  failedGlobalShortcuts = {}

  if (!globalShortcutsPaused) {
    const registeredAccelerators = new Set<string>()
    for (const action of GLOBAL_SHORTCUT_ACTIONS) {
      const accelerator = currentGlobalShortcuts[action]
      if (!accelerator) continue

      const normalizedKey = accelerator.toLowerCase()
      if (registeredAccelerators.has(normalizedKey)) {
        failedGlobalShortcuts[action] = accelerator
        continue
      }

      registeredAccelerators.add(normalizedKey)
      try {
        const registered = globalShortcut.register(accelerator, () => {
          triggerGlobalShortcutAction(action)
        })
        if (!registered) {
          failedGlobalShortcuts[action] = accelerator
        }
      } catch {
        failedGlobalShortcuts[action] = accelerator
      }
    }
  }

  return {
    shortcuts: { ...currentGlobalShortcuts },
    failed: { ...failedGlobalShortcuts }
  }
}

function setGlobalShortcutsPaused(paused: boolean): GlobalShortcutRegistrationResult {
  globalShortcutsPaused = paused
  if (paused) {
    globalShortcut.unregisterAll()
    return {
      shortcuts: { ...currentGlobalShortcuts },
      failed: { ...failedGlobalShortcuts }
    }
  }
  return applyGlobalShortcuts(currentGlobalShortcuts)
}

function attachWebContentsHandlers(webContents: WebContents): void {
  webContents.on('before-input-event', (event, input) => {
    if (isCloseWindowShortcut(input)) {
      event.preventDefault()
      mainWindow?.close()
      return
    }

    if (isNewTabShortcut(input)) {
      event.preventDefault()
      sendToRenderer('tabs:new')
      return
    }

    if (isFocusAddressShortcut(input)) {
      event.preventDefault()
      sendToRenderer('address:focus')
      return
    }

    if (isReloadShortcut(input)) {
      event.preventDefault()
      sendToRenderer('tabs:reload-active')
      return
    }

    if (!isCloseTabShortcut(input)) return

    event.preventDefault()
    sendToRenderer('tabs:close-active')
  })

  webContents.on('context-menu', (_event, params) => {
    const menuItems: Electron.MenuItemConstructorOptions[] = []

    if (params.linkURL) {
      menuItems.push(
        {
          label: '在新标签页中打开链接',
          click: () => sendToRenderer('tabs:open-url', params.linkURL)
        },
        {
          label: '复制链接地址',
          click: () => clipboard.writeText(params.linkURL)
        },
        { type: 'separator' }
      )
    }

    if (params.hasImageContents && params.srcURL) {
      menuItems.push(
        {
          label: '在新标签页中打开图片',
          click: () => sendToRenderer('tabs:open-url', params.srcURL)
        },
        {
          label: '复制图片地址',
          click: () => clipboard.writeText(params.srcURL)
        },
        { type: 'separator' }
      )
    }

    if (params.selectionText) {
      menuItems.push({ label: '复制', role: 'copy' }, { type: 'separator' })
    }

    if (params.isEditable) {
      menuItems.push(
        { label: '撤销', role: 'undo' },
        { label: '重做', role: 'redo' },
        { type: 'separator' },
        { label: '剪切', role: 'cut' },
        { label: '复制', role: 'copy' },
        { label: '粘贴', role: 'paste' },
        { label: '全选', role: 'selectAll' },
        { type: 'separator' }
      )
    }

    menuItems.push(
      { label: '后退', click: () => webContents.goBack(), enabled: webContents.canGoBack() },
      { label: '前进', click: () => webContents.goForward(), enabled: webContents.canGoForward() },
      { label: '刷新', click: () => webContents.reload() },
      { type: 'separator' },
      {
        label: '在浏览器中打开',
        click: () => {
          const url = params.pageURL
          if (url) shell.openExternal(url)
        }
      }
    )

    // 去除首尾和连续的分隔符
    const cleaned: Electron.MenuItemConstructorOptions[] = []
    for (const item of menuItems) {
      if (item.type === 'separator') {
        if (cleaned.length > 0 && cleaned[cleaned.length - 1].type !== 'separator') {
          cleaned.push(item)
        }
      } else {
        cleaned.push(item)
      }
    }
    while (cleaned.length > 0 && cleaned[cleaned.length - 1].type === 'separator') {
      cleaned.pop()
    }

    if (cleaned.length > 0) {
      Menu.buildFromTemplate(cleaned).popup()
    }
  })

  webContents.setWindowOpenHandler((details) => {
    if (isWebUrl(details.url)) {
      sendToRenderer('tabs:open-url', details.url)
    } else {
      shell.openExternal(details.url)
    }

    return { action: 'deny' }
  })
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: MAIN_MIN_WIDTH,
    minHeight: MAIN_MIN_HEIGHT,
    show: false,
    frame: false,
    title: 'Verina',
    autoHideMenuBar: true,
    backgroundColor: '#080b12',
    ...(process.platform !== 'darwin' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webviewTag: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.on('maximize', updateMaximizedState)
  mainWindow.on('unmaximize', updateMaximizedState)
  mainWindow.on('resize', () => {
    if (!isMiniMode || !mainWindow || mainWindow.isDestroyed()) return
    const { width, height } = mainWindow.getBounds()
    miniModeSize = { width, height }
    sendToRenderer('window:mini-size-changed', width, height)
  })
  mainWindow.on('close', (event) => {
    if (isQuitting) return
    event.preventDefault()
    mainWindow?.hide()
  })

  attachWebContentsHandlers(mainWindow.webContents)

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()

if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    showMainWindow()
  })

  app.whenReady().then(() => {
    electronApp.setAppUserModelId('com.foliage.verina')

    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
    })

    app.on('web-contents-created', (_, contents) => {
      attachWebContentsHandlers(contents)
    })

    ipcMain.handle('window:minimize', () => mainWindow?.minimize())
    ipcMain.handle('window:toggle-maximize', () => {
      if (!mainWindow) return false
      if (mainWindow.isMaximized()) mainWindow.unmaximize()
      else mainWindow.maximize()
      return mainWindow.isMaximized()
    })
    ipcMain.handle('window:close', () => mainWindow?.close())
    ipcMain.handle('window:set-mini-controls-interactive', (_event, interactive: boolean) => {
      setMiniModeControlsInteractive(interactive)
    })
    ipcMain.handle('window:set-mini-position', (_event, position: unknown) => {
      setMiniModePosition(position)
    })
    ipcMain.handle('window:set-mini-size', (_event, width: unknown, height: unknown) => {
      setMiniModeSize(width, height)
    })
    ipcMain.handle('window:set-mini-click-through', (_event, enabled: unknown) => {
      setMiniModeClickThrough(enabled === true)
    })
    ipcMain.handle('window:show', () => showMainWindow())
    ipcMain.handle('window:toggle-mini-mode', () => toggleMiniMode())
    ipcMain.handle('shortcuts:get', () => ({
      shortcuts: { ...currentGlobalShortcuts },
      failed: { ...failedGlobalShortcuts }
    }))
    ipcMain.handle('shortcuts:update', (_event, shortcuts: unknown) =>
      applyGlobalShortcuts(normalizeGlobalShortcuts(shortcuts))
    )
    ipcMain.handle('shortcuts:set-paused', (_event, paused: unknown) =>
      setGlobalShortcutsPaused(paused === true)
    )
    ipcMain.handle('app:get-default-home', () => DEFAULT_HOME)
    ipcMain.handle('app:open-external', async (_event, rawUrl: unknown) => {
      if (typeof rawUrl !== 'string' || !isWebUrl(rawUrl)) return false
      await shell.openExternal(rawUrl)
      return true
    })
    ipcMain.handle('site:fetch-metadata', async (_event, rawUrl: unknown) => {
      if (typeof rawUrl !== 'string') {
        return {
          ok: false,
          url: '',
          domain: '',
          title: '',
          description: '',
          favicon: '',
          error: '请输入有效的网址'
        }
      }
      return fetchSiteMetadata(rawUrl)
    })
    ipcMain.handle('webview:capture-to-clipboard', async (_event, webContentsId: unknown) => {
      if (typeof webContentsId !== 'number') return false

      const target = webContents.fromId(webContentsId)
      if (!target || target.isDestroyed()) return false

      const image = await target.capturePage()
      if (image.isEmpty()) return false

      clipboard.writeImage(image)
      return true
    })
    ipcMain.handle('updater:get-state', () => getUpdateState())
    ipcMain.handle('updater:check', () => checkForUpdates())
    ipcMain.handle('updater:download', () => downloadUpdate())
    ipcMain.handle('updater:install', () => quitAndInstallUpdate())

    createTray()
    createWindow()

    initAutoUpdater({
      onStateChange: (state) => sendToRenderer('updater:state-changed', state),
      onBeforeQuitAndInstall: () => {
        isQuitting = true
      }
    })

    applyGlobalShortcuts(currentGlobalShortcuts)

    app.on('activate', function () {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
      else showMainWindow()
    })
  })
}

app.on('before-quit', () => {
  isQuitting = true
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})

app.on('window-all-closed', () => {
  if (process.platform === 'darwin') return
  if (isQuitting) app.quit()
})
