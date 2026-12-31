<script setup lang="ts">
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe2,
  Home,
  Loader2,
  Minus,
  Plus,
  PowerOff,
  RefreshCw,
  Settings,
  Square,
  Star,
  X
} from 'lucide-vue-next'
import GlobalShortcutSettings from './components/GlobalShortcutSettings.vue'
import HomePage from './components/HomePage.vue'
import {
  DEFAULT_GLOBAL_SHORTCUTS,
  normalizeGlobalShortcuts,
  type GlobalShortcutAction,
  type GlobalShortcutMap
} from '../../shared/shortcuts'
import { normalizeSiteUrl } from '../../shared/sites'
import type { UpdateState } from '../../shared/updater'
import { addNavSite, findNavSiteByUrl, loadNavSites, removeNavSite } from './lib/navSites'
import {
  darkTheme,
  NButton,
  NColorPicker,
  NConfigProvider,
  NInput,
  NModal,
  NRadioButton,
  NRadioGroup,
  NScrollbar,
  NSpace,
  NSwitch,
  NTabPane,
  NTabs,
  type GlobalThemeOverrides,
  type InputInst
} from 'naive-ui'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'

type BrowserTab = {
  id: string
  initialUrl: string
  url: string
  title: string
  favicon: string
  loading: boolean
  loaded: boolean
  canGoBack: boolean
  canGoForward: boolean
}

type PersistedState = {
  activeTabId: string
  tabs: Array<Pick<BrowserTab, 'id' | 'url' | 'title'> & { favicon?: string }>
}

type MiniModePosition = 'left' | 'right'
type WindowControlStyle = 'mac' | 'win'

type WebviewElement = HTMLElement & {
  src: string
  getURL: () => string
  getTitle: () => string
  canGoBack: () => boolean
  canGoForward: () => boolean
  goBack: () => void
  goForward: () => void
  reload: () => void
  executeJavaScript: <T = unknown>(code: string) => Promise<T>
  getWebContentsId: () => number
}

const HOME_URL = 'verina://home'
const HOME_TITLE = '导航页'
const ABOUT_LINKS = [
  {
    key: 'website',
    label: '官方网站',
    url: 'https://foliagesea.github.io/Verina/'
  },
  {
    key: 'repo',
    label: '开源仓库',
    url: 'https://github.com/foliageSea/Verina'
  }
] as const
const STORAGE_KEY = 'verina.tabs'
const THEME_COLOR_KEY = 'verina.themeColor'
const MINI_POSITION_KEY = 'verina.miniPosition'
const MINI_SIZE_KEY = 'verina.miniSize'
const MINI_CLICK_THROUGH_KEY = 'verina.miniClickThrough'
const WINDOW_CONTROL_STYLE_KEY = 'verina.windowControlStyle'
const GLOBAL_SHORTCUTS_KEY = 'verina.globalShortcuts'
const DEFAULT_THEME_COLOR = '#f4c44e'
const DEFAULT_MINI_SIZE = { width: 380, height: 300 }

const tabs = reactive<BrowserTab[]>([])
const loadedTabIds = reactive<string[]>([])
const activeTabId = ref('')
const addressValue = ref('')
const defaultHome = ref(HOME_URL)
const themeColor = ref(DEFAULT_THEME_COLOR)
const miniModePosition = ref<MiniModePosition>('left')
const miniModeSize = reactive({ ...DEFAULT_MINI_SIZE })
const miniModeClickThrough = ref(true)
const windowControlStyle = ref<WindowControlStyle>('win')
const globalShortcuts = ref<GlobalShortcutMap>({ ...DEFAULT_GLOBAL_SHORTCUTS })
const failedGlobalShortcuts = ref<Partial<Record<GlobalShortcutAction, string>>>({})
const isMaximized = ref(false)
const isMiniMode = ref(false)
const isSettingsOpen = ref(false)
const settingsTab = ref<'general' | 'shortcuts' | 'about'>('general')
const copiedAboutLinkKey = ref('')
const updateState = ref<UpdateState>({
  status: 'idle',
  currentVersion: '',
  latestVersion: null,
  progress: 0,
  bytesPerSecond: 0,
  transferred: 0,
  total: 0,
  message: '',
  releaseDate: null
})
const addressInput = ref<InputInst | null>(null)
const miniCloseButton = ref<HTMLButtonElement | null>(null)
const draggingTabId = ref('')
const dragInsertIndex = ref(-1)
const isCapturingPage = ref(false)
const screenshotCopied = ref(false)
const webviews = new Map<string, WebviewElement>()
const cleanupCallbacks: Array<() => void> = []
let miniControlsInteractive = false
let screenshotCopiedTimer: number | null = null
let aboutLinkCopiedTimer: number | null = null
let miniResizeStart: { x: number; y: number; width: number; height: number } | null = null

const activeTab = computed(() => tabs.find((tab) => tab.id === activeTabId.value) ?? tabs[0])
const isActiveTabHome = computed(() => isHomeUrl(activeTab.value?.url))
const activeNavSite = computed(() =>
  isActiveTabHome.value ? undefined : findNavSiteByUrl(activeTab.value?.url)
)
const canToggleActiveSiteQuickNav = computed(
  () => !isActiveTabHome.value && Boolean(activeTab.value?.url && normalizeSiteUrl(activeTab.value.url))
)
const loadedTabs = computed(() =>
  loadedTabIds
    .map((id) => tabs.find((tab) => tab.id === id))
    .filter((tab): tab is BrowserTab => Boolean(tab))
)
const hasLoadedBackgroundTabs = computed(() => loadedTabIds.some((id) => id !== activeTabId.value))
const hasPendingUpdate = computed(
  () => updateState.value.status === 'available' || updateState.value.status === 'downloaded'
)
const updateStatusText = computed(() => {
  if (updateState.value.message) return updateState.value.message
  if (updateState.value.status === 'idle') return '点击检查是否有可用的新版本'
  return ''
})

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${value >= 10 ? value.toFixed(1) : value.toFixed(2)} ${units[unitIndex]}`
}

async function handleCheckForUpdates(): Promise<void> {
  updateState.value = await window.api.checkForUpdates()
}

async function handleDownloadUpdate(): Promise<void> {
  updateState.value = await window.api.downloadUpdate()
}

async function handleInstallUpdate(): Promise<void> {
  await window.api.quitAndInstallUpdate()
}
const naiveThemeOverrides = computed<GlobalThemeOverrides>(() => ({
  common: {
    primaryColor: themeColor.value,
    primaryColorHover: themeColor.value,
    primaryColorPressed: themeColor.value,
    primaryColorSuppl: themeColor.value,
    borderRadius: '8px',
    bodyColor: '#050816',
    baseColor: '#0f172a',
    cardColor: '#0f172a',
    modalColor: '#0f172a',
    popoverColor: '#0f172a',
    textColorBase: '#e2e8f0',
    textColor1: '#f8fafc',
    textColor2: '#cbd5e1',
    textColor3: '#94a3b8',
    borderColor: 'rgba(148, 163, 184, 0.18)'
  },
  Button: {
    colorHover: 'rgba(148, 163, 184, 0.14)',
    colorPressed: 'rgba(148, 163, 184, 0.2)',
    textColorHover: '#f8fafc',
    textColorPressed: '#f8fafc',
    textColorFocus: '#f8fafc',
    borderHover: '1px solid rgba(148, 163, 184, 0.22)',
    borderPressed: '1px solid rgba(148, 163, 184, 0.26)',
    borderFocus: `1px solid ${themeColor.value}`,
    rippleColor: themeColor.value
  },
  Input: {
    color: 'rgba(15, 23, 42, 0.74)',
    colorFocus: 'rgba(15, 23, 42, 0.9)',
    border: '1px solid rgba(148, 163, 184, 0.24)',
    borderHover: `1px solid ${themeColor.value}`,
    borderFocus: `1px solid ${themeColor.value}`,
    boxShadowFocus: `0 0 0 2px ${hexToRgba(themeColor.value, 0.28)}`,
    placeholderColor: 'rgba(148, 163, 184, 0.8)',
    textColor: '#e2e8f0'
  },
  Scrollbar: {
    color: 'rgba(148, 163, 184, 0.38)',
    colorHover: 'rgba(148, 163, 184, 0.58)'
  }
}))

function createId(): string {
  return `tab-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function hexToHsl(value: string): string | null {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(value)
  if (!match) return null

  const red = parseInt(match[1], 16) / 255
  const green = parseInt(match[2], 16) / 255
  const blue = parseInt(match[3], 16) / 255
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const lightness = (max + min) / 2
  let hue = 0
  let saturation = 0

  if (max !== min) {
    const delta = max - min
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min)
    switch (max) {
      case red:
        hue = (green - blue) / delta + (green < blue ? 6 : 0)
        break
      case green:
        hue = (blue - red) / delta + 2
        break
      default:
        hue = (red - green) / delta + 4
    }
    hue /= 6
  }

  return `${Math.round(hue * 360)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%`
}

function hexToRgba(value: string, alpha: number): string {
  const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(value)
  if (!match) return `rgba(244, 196, 78, ${alpha})`

  return `rgba(${parseInt(match[1], 16)}, ${parseInt(match[2], 16)}, ${parseInt(match[3], 16)}, ${alpha})`
}

function applyThemeColor(value: string): void {
  const hsl = hexToHsl(value)
  if (!hsl) return

  themeColor.value = value.startsWith('#') ? value : `#${value}`
  document.documentElement.style.setProperty('--primary', hsl)
  document.documentElement.style.setProperty('--ring', hsl)
  document.documentElement.style.setProperty('--accent', hsl)
  localStorage.setItem(THEME_COLOR_KEY, themeColor.value)
}

function loadThemeColor(): void {
  applyThemeColor(localStorage.getItem(THEME_COLOR_KEY) || DEFAULT_THEME_COLOR)
}

function applyMiniModePosition(value: string | number): void {
  const position: MiniModePosition = value === 'right' ? 'right' : 'left'
  miniModePosition.value = position
  localStorage.setItem(MINI_POSITION_KEY, position)
  window.api.setMiniModePosition(position)
}

function loadMiniModePosition(): void {
  applyMiniModePosition(localStorage.getItem(MINI_POSITION_KEY) || 'left')
}

function applyMiniModeSize(width: number, height: number, persist = true): void {
  miniModeSize.width = Math.max(280, Math.round(width))
  miniModeSize.height = Math.max(180, Math.round(height))
  if (persist && isMiniMode.value) {
    localStorage.setItem(MINI_SIZE_KEY, JSON.stringify(miniModeSize))
  }
  window.api.setMiniModeSize(miniModeSize.width, miniModeSize.height)
}

function loadMiniModeSize(): void {
  try {
    const saved = JSON.parse(localStorage.getItem(MINI_SIZE_KEY) || '') as {
      width?: unknown
      height?: unknown
    }
    if (typeof saved.width === 'number' && typeof saved.height === 'number') {
      applyMiniModeSize(saved.width, saved.height, false)
      return
    }
  } catch {
    // Ignore invalid settings and use the default size.
  }
  applyMiniModeSize(DEFAULT_MINI_SIZE.width, DEFAULT_MINI_SIZE.height, false)
}

function syncMiniModeSize(width: number, height: number): void {
  miniModeSize.width = Math.max(280, Math.round(width))
  miniModeSize.height = Math.max(180, Math.round(height))
  localStorage.setItem(MINI_SIZE_KEY, JSON.stringify(miniModeSize))
}

function applyMiniModeClickThrough(value: boolean | string): void {
  miniModeClickThrough.value = value === true || value === 'true'
  localStorage.setItem(MINI_CLICK_THROUGH_KEY, String(miniModeClickThrough.value))
  window.api.setMiniModeClickThrough(miniModeClickThrough.value)
}

function loadMiniModeClickThrough(): void {
  applyMiniModeClickThrough(localStorage.getItem(MINI_CLICK_THROUGH_KEY) !== 'false')
}

function applyWindowControlStyle(value: string | number): void {
  const style: WindowControlStyle = value === 'mac' ? 'mac' : 'win'
  windowControlStyle.value = style
  localStorage.setItem(WINDOW_CONTROL_STYLE_KEY, style)
}

function loadWindowControlStyle(): void {
  applyWindowControlStyle(localStorage.getItem(WINDOW_CONTROL_STYLE_KEY) || 'win')
}

async function applyGlobalShortcuts(shortcuts: GlobalShortcutMap, persist = true): Promise<void> {
  const normalized = normalizeGlobalShortcuts(shortcuts)
  globalShortcuts.value = normalized
  if (persist) {
    localStorage.setItem(GLOBAL_SHORTCUTS_KEY, JSON.stringify(normalized))
  }
  const result = await window.api.updateGlobalShortcuts(normalized)
  globalShortcuts.value = result.shortcuts
  failedGlobalShortcuts.value = result.failed
}

async function loadGlobalShortcuts(): Promise<void> {
  const raw = localStorage.getItem(GLOBAL_SHORTCUTS_KEY)
  if (!raw) {
    await applyGlobalShortcuts(DEFAULT_GLOBAL_SHORTCUTS, false)
    return
  }

  try {
    await applyGlobalShortcuts(normalizeGlobalShortcuts(JSON.parse(raw)), false)
  } catch {
    await applyGlobalShortcuts(DEFAULT_GLOBAL_SHORTCUTS, false)
  }
}

async function resetGlobalShortcuts(): Promise<void> {
  await applyGlobalShortcuts({ ...DEFAULT_GLOBAL_SHORTCUTS })
}

async function handleShortcutRecordingChange(recording: boolean): Promise<void> {
  const result = await window.api.setGlobalShortcutsPaused(recording)
  if (!recording) {
    failedGlobalShortcuts.value = result.failed
  }
}

function isHomeUrl(url?: string): boolean {
  return !url || url === HOME_URL
}

function normalizeUrl(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return defaultHome.value

  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed
  if (trimmed.includes('.') && !trimmed.includes(' ')) return `https://${trimmed}`
  return `https://www.bing.com/search?q=${encodeURIComponent(trimmed)}`
}

function getUrlOrigin(url?: string): string {
  if (!url) return ''
  try {
    return new URL(url).origin
  } catch {
    return ''
  }
}

function saveTabs(): void {
  const payload: PersistedState = {
    activeTabId: activeTabId.value,
    tabs: tabs.map(({ id, url, title, favicon }) => ({ id, url, title, favicon }))
  }

  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
}

function ensureTabLoaded(tab: BrowserTab): void {
  if (isHomeUrl(tab.url)) {
    tab.loaded = false
    forgetLoadedTab(tab.id)
    return
  }

  tab.loaded = true
  if (!loadedTabIds.includes(tab.id)) loadedTabIds.push(tab.id)
}

function forgetLoadedTab(id: string): void {
  const index = loadedTabIds.indexOf(id)
  if (index !== -1) loadedTabIds.splice(index, 1)
}

function destroyTabInstance(id: string): void {
  const tab = tabs.find((item) => item.id === id)
  if (!tab || id === activeTabId.value || !tab.loaded) return

  const webview = webviews.get(id)
  if (webview) {
    const url = webview.getURL()
    const title = webview.getTitle()
    if (url) tab.url = url
    if (title) tab.title = title
  }

  tab.initialUrl = tab.url
  tab.loading = false
  tab.loaded = false
  tab.canGoBack = false
  tab.canGoForward = false
  webviews.delete(id)
  forgetLoadedTab(id)
  saveTabs()
}

function destroyBackgroundTabInstances(): void {
  loadedTabIds.filter((id) => id !== activeTabId.value).forEach((id) => destroyTabInstance(id))
}

function loadPersistedTabs(): boolean {
  const raw = localStorage.getItem(STORAGE_KEY)
  if (!raw) return false

  try {
    const parsed = JSON.parse(raw) as PersistedState
    if (!Array.isArray(parsed.tabs) || parsed.tabs.length === 0) return false

    tabs.splice(
      0,
      tabs.length,
      ...parsed.tabs.map((tab) => {
        const url = tab.url || defaultHome.value
        return {
          id: tab.id || createId(),
          initialUrl: url,
          url,
          title: isHomeUrl(url) ? HOME_TITLE : tab.title || '新标签页',
          favicon: isHomeUrl(url) ? '' : tab.favicon || '',
          loading: false,
          loaded: false,
          canGoBack: false,
          canGoForward: false
        }
      })
    )
    activeTabId.value = tabs.some((tab) => tab.id === parsed.activeTabId)
      ? parsed.activeTabId
      : tabs[0].id
    const active = tabs.find((tab) => tab.id === activeTabId.value)
    if (active) ensureTabLoaded(active)
    return true
  } catch {
    return false
  }
}

function openTab(url = defaultHome.value, activate = true): BrowserTab {
  const tab: BrowserTab = {
    id: createId(),
    initialUrl: url,
    url,
    title: isHomeUrl(url) ? HOME_TITLE : '新标签页',
    favicon: '',
    loading: false,
    loaded: false,
    canGoBack: false,
    canGoForward: false
  }

  tabs.push(tab)
  if (activate) {
    activeTabId.value = tab.id
    ensureTabLoaded(tab)
  }
  saveTabs()
  return tab
}

function closeTab(id: string): void {
  if (tabs.length === 1) {
    navigateTab(tabs[0], defaultHome.value)
    return
  }

  const index = tabs.findIndex((tab) => tab.id === id)
  if (index === -1) return

  tabs.splice(index, 1)
  webviews.delete(id)
  forgetLoadedTab(id)

  if (activeTabId.value === id) {
    activeTabId.value = tabs[Math.max(0, index - 1)]?.id ?? tabs[0].id
    const active = tabs.find((tab) => tab.id === activeTabId.value)
    if (active) ensureTabLoaded(active)
  }
  saveTabs()
}

function setActiveTab(id: string): void {
  const tab = tabs.find((item) => item.id === id)
  if (!tab) return

  ensureTabLoaded(tab)
  activeTabId.value = id
  saveTabs()
}

function startTabDrag(event: DragEvent, id: string): void {
  draggingTabId.value = id
  dragInsertIndex.value = -1
  event.dataTransfer?.setData('text/plain', id)
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function overTabDrag(event: DragEvent, id: string): void {
  if (!draggingTabId.value || draggingTabId.value === id) return
  const el = event.currentTarget as HTMLElement
  const rect = el.getBoundingClientRect()
  const isBelow = event.clientY > rect.top + rect.height / 2
  const targetIndex = tabs.findIndex((tab) => tab.id === id)
  dragInsertIndex.value = isBelow ? targetIndex + 1 : targetIndex
}

function dropTab(event: DragEvent): void {
  const fromId = event.dataTransfer?.getData('text/plain') || draggingTabId.value
  const insertIdx = dragInsertIndex.value
  if (fromId && insertIdx !== -1) {
    const fromIndex = tabs.findIndex((tab) => tab.id === fromId)
    if (fromIndex !== -1) {
      const [tab] = tabs.splice(fromIndex, 1)
      const adjustedIdx = insertIdx > fromIndex ? insertIdx - 1 : insertIdx
      tabs.splice(adjustedIdx, 0, tab)
      saveTabs()
    }
  }
  draggingTabId.value = ''
  dragInsertIndex.value = -1
}

function endTabDrag(): void {
  draggingTabId.value = ''
  dragInsertIndex.value = -1
}

function getActiveWebview(): WebviewElement | undefined {
  return activeTabId.value ? webviews.get(activeTabId.value) : undefined
}

function updateNavigationState(tab: BrowserTab, webview: WebviewElement): void {
  tab.canGoBack = webview.canGoBack()
  tab.canGoForward = webview.canGoForward()
  const url = webview.getURL()
  if (url) {
    if (getUrlOrigin(tab.url) !== getUrlOrigin(url)) tab.favicon = ''
    tab.url = url
  }
  const title = webview.getTitle()
  if (title) tab.title = title
  saveTabs()
}

function applyWebviewScrollbarTheme(webview: WebviewElement): void {
  void webview
    .executeJavaScript(
      `
      (() => {
        const styleId = 'verina-scrollbar-theme';
        const existing = document.getElementById(styleId);
        if (existing) return;

        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = \`
          :root {
            scrollbar-color: transparent transparent;
            scrollbar-width: thin;
          }

          :root.verina-scrolling,
          :root.verina-scrollbar-hover {
            scrollbar-color: rgba(148, 163, 184, 0.55) rgba(15, 23, 42, 0.18);
          }

          ::-webkit-scrollbar {
            width: 10px;
            height: 10px;
          }

          ::-webkit-scrollbar-track {
            background: transparent;
            transition: background 180ms ease;
          }

          :root.verina-scrolling ::-webkit-scrollbar-track,
          :root.verina-scrollbar-hover ::-webkit-scrollbar-track {
            background: rgba(15, 23, 42, 0.16);
          }

          ::-webkit-scrollbar-thumb {
            min-height: 44px;
            border: 2px solid transparent;
            border-radius: 999px;
            background: transparent;
            background-clip: padding-box, border-box;
            transition: background 180ms ease;
          }

          :root.verina-scrolling ::-webkit-scrollbar-thumb,
          :root.verina-scrollbar-hover ::-webkit-scrollbar-thumb {
            background: linear-gradient(180deg, rgba(56, 189, 248, 0.72), rgba(139, 92, 246, 0.72)) border-box;
            background-clip: padding-box, border-box;
          }

          ::-webkit-scrollbar-thumb:hover {
            background: linear-gradient(180deg, rgba(125, 211, 252, 0.92), rgba(167, 139, 250, 0.92)) border-box;
            background-clip: padding-box, border-box;
          }

          ::-webkit-scrollbar-corner {
            background: transparent;
          }
        \`;
        document.documentElement.appendChild(style);

        let scrollTimer;
        const root = document.documentElement;
        const showScrollbar = () => {
          root.classList.add('verina-scrolling');
          window.clearTimeout(scrollTimer);
          scrollTimer = window.setTimeout(() => {
            root.classList.remove('verina-scrolling');
          }, 900);
        };

        window.addEventListener('scroll', showScrollbar, { passive: true, capture: true });
        document.addEventListener('mouseover', (event) => {
          if (event.target === root || event.target === document.body) {
            root.classList.add('verina-scrollbar-hover');
          }
        });
        document.addEventListener('mouseout', (event) => {
          if (event.target === root || event.target === document.body) {
            root.classList.remove('verina-scrollbar-hover');
          }
        });
      })();
    `
    )
    .catch(() => {})
}

function bindWebview(el: Element | null, tab: BrowserTab): void {
  if (!el || webviews.has(tab.id)) return

  const webview = el as WebviewElement
  webviews.set(tab.id, webview)

  webview.addEventListener('did-start-loading', () => {
    tab.loading = true
  })
  webview.addEventListener('did-stop-loading', () => {
    tab.loading = false
    updateNavigationState(tab, webview)
    applyWebviewScrollbarTheme(webview)
  })
  webview.addEventListener('did-navigate', () => updateNavigationState(tab, webview))
  webview.addEventListener('did-navigate-in-page', () => updateNavigationState(tab, webview))
  webview.addEventListener('page-title-updated', (event) => {
    const title = (event as Event & { title?: string }).title
    if (title) tab.title = title
    saveTabs()
  })
  webview.addEventListener('page-favicon-updated', (event) => {
    const favicons = (event as Event & { favicons?: string[] }).favicons
    const nextFavicon = favicons?.find((item) => /^https?:|^data:/i.test(item)) ?? ''
    if (nextFavicon) {
      tab.favicon = nextFavicon
      saveTabs()
    }
  })
}

function clearTabFavicon(tab: BrowserTab): void {
  if (!tab.favicon) return
  tab.favicon = ''
  saveTabs()
}

function navigateTab(tab: BrowserTab, rawUrl: string): void {
  const url = normalizeUrl(rawUrl)

  if (isHomeUrl(url)) {
    tab.initialUrl = HOME_URL
    tab.url = HOME_URL
    tab.title = HOME_TITLE
    tab.favicon = ''
    tab.loading = false
    tab.loaded = false
    tab.canGoBack = false
    tab.canGoForward = false
    webviews.delete(tab.id)
    forgetLoadedTab(tab.id)
    saveTabs()
    return
  }

  if (getUrlOrigin(tab.url) !== getUrlOrigin(url)) tab.favicon = ''
  tab.url = url
  tab.loading = true
  const webview = webviews.get(tab.id)
  if (webview) {
    webview.src = url
  } else {
    tab.initialUrl = url
    ensureTabLoaded(tab)
  }
  saveTabs()
}

function goHome(): void {
  const tab = activeTab.value
  if (!tab) return
  navigateTab(tab, HOME_URL)
}

function submitAddress(): void {
  const tab = activeTab.value
  if (!tab) return

  const trimmed = addressValue.value.trim()
  if (!trimmed) {
    if (isHomeUrl(tab.url)) return
    navigateTab(tab, HOME_URL)
    return
  }

  navigateTab(tab, trimmed)
}

function goBack(): void {
  const webview = getActiveWebview()
  if (webview?.canGoBack()) webview.goBack()
}

function goForward(): void {
  const webview = getActiveWebview()
  if (webview?.canGoForward()) webview.goForward()
}

function reload(): void {
  getActiveWebview()?.reload()
}

function toggleActiveTabQuickNav(): void {
  const tab = activeTab.value
  if (!tab || isHomeUrl(tab.url)) return

  const existing = findNavSiteByUrl(tab.url)
  if (existing) {
    removeNavSite(existing.id)
    return
  }

  addNavSite({
    url: tab.url,
    name: tab.title && tab.title !== '新标签页' ? tab.title : '',
    favicon: tab.favicon,
    fetchMetadataIfMissing: true
  })
}

async function captureActivePageToClipboard(): Promise<void> {
  const webview = getActiveWebview()
  if (!webview || isCapturingPage.value) return

  isCapturingPage.value = true
  try {
    const copied = await window.api.captureWebviewToClipboard(webview.getWebContentsId())
    screenshotCopied.value = copied
    if (screenshotCopiedTimer) window.clearTimeout(screenshotCopiedTimer)
    screenshotCopiedTimer = window.setTimeout(() => {
      screenshotCopied.value = false
      screenshotCopiedTimer = null
    }, 1400)
  } finally {
    isCapturingPage.value = false
  }
}

function minimizeWindow(): void {
  window.api.minimizeWindow()
}

function toggleMaximizeWindow(): void {
  window.api.toggleMaximizeWindow()
}

function closeWindow(): void {
  window.api.closeWindow()
}

function setMiniControlsInteractive(interactive: boolean): void {
  if (miniControlsInteractive === interactive) return

  miniControlsInteractive = interactive
  window.api.setMiniModeControlsInteractive(interactive)
}

function updateMiniControlsInteractivity(event: MouseEvent): void {
  if (miniResizeStart) return

  if (!isMiniMode.value || !miniCloseButton.value) {
    setMiniControlsInteractive(false)
    return
  }

  const rect = miniCloseButton.value.getBoundingClientRect()
  const isInsideCloseButton =
    event.clientX >= rect.left &&
    event.clientX <= rect.right &&
    event.clientY >= rect.top &&
    event.clientY <= rect.bottom

  setMiniControlsInteractive(isInsideCloseButton)
}

function disableMiniControlsInteractivity(): void {
  setMiniControlsInteractive(false)
}

function startMiniResize(event: MouseEvent): void {
  if (!isMiniMode.value || miniModeClickThrough.value) return
  event.preventDefault()
  miniResizeStart = {
    x: event.clientX,
    y: event.clientY,
    width: miniModeSize.width,
    height: miniModeSize.height
  }
  window.addEventListener('mousemove', resizeMiniWindow)
  window.addEventListener('mouseup', stopMiniResize)
}

function resizeMiniWindow(event: MouseEvent): void {
  if (!miniResizeStart) return
  const widthDelta =
    miniModePosition.value === 'right'
      ? miniResizeStart.x - event.clientX
      : event.clientX - miniResizeStart.x
  applyMiniModeSize(
    miniResizeStart.width + widthDelta,
    miniResizeStart.height + event.clientY - miniResizeStart.y
  )
}

function stopMiniResize(): void {
  if (miniResizeStart && isMiniMode.value) {
    localStorage.setItem(MINI_SIZE_KEY, JSON.stringify(miniModeSize))
  }
  miniResizeStart = null
  window.removeEventListener('mousemove', resizeMiniWindow)
  window.removeEventListener('mouseup', stopMiniResize)
}

function toggleActiveVideo(): void {
  getActiveWebview()?.executeJavaScript(`
    (() => {
      const video = document.querySelector('video');
      if (!video) return false;
      if (video.paused) video.play();
      else video.pause();
      return true;
    })();
  `)
}

function fullscreenActiveVideo(): void {
  getActiveWebview()?.executeJavaScript(`
    (() => {
      const selectors = [
        '[aria-label*="网页全屏"]',
        '[title*="网页全屏"]',
        '[data-title*="网页全屏"]',
        '.bpx-player-ctrl-web',
        '.bilibili-player-video-web-fullscreen',
        '.squirtle-video-webfullscreen'
      ];
      const isVisible = (element) => {
        const rect = element.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };
      const control = selectors
        .flatMap((selector) => [...document.querySelectorAll(selector)])
        .find(isVisible);

      if (control) {
        control.click();
        return true;
      }

      const target = document.querySelector('.bpx-player-container, .bilibili-player, video') || document.body;
      target.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'w',
        code: 'KeyW',
        bubbles: true,
        cancelable: true
      }));
      target.dispatchEvent(new KeyboardEvent('keyup', {
        key: 'w',
        code: 'KeyW',
        bubbles: true,
        cancelable: true
      }));
      return true;
    })();
  `)
}

function seekActiveVideo(seconds: number): void {
  getActiveWebview()?.executeJavaScript(`
    (() => {
      const video = document.querySelector('video');
      if (!video) return false;

      const duration = Number.isFinite(video.duration) ? video.duration : Infinity;
      video.currentTime = Math.max(0, Math.min(duration, video.currentTime + ${seconds}));
      return true;
    })();
  `)
}

function handleNewTab(url?: string): void {
  openTab(url ? normalizeUrl(url) : defaultHome.value)
}

function openAboutLink(url: string): void {
  void window.api.openExternal(url)
}

async function copyAboutLink(key: string, url: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(url)
    copiedAboutLinkKey.value = key
    if (aboutLinkCopiedTimer) window.clearTimeout(aboutLinkCopiedTimer)
    aboutLinkCopiedTimer = window.setTimeout(() => {
      copiedAboutLinkKey.value = ''
      aboutLinkCopiedTimer = null
    }, 1400)
  } catch {
    // Ignore clipboard write errors.
  }
}

function focusAddress(): void {
  nextTick(() => {
    addressInput.value?.focus()
    addressInput.value?.select()
  })
}

function closeActiveTab(): void {
  if (activeTabId.value) closeTab(activeTabId.value)
}

watch(
  () => activeTab.value?.url,
  (url) => {
    addressValue.value = isHomeUrl(url) ? '' : (url ?? '')
  },
  { immediate: true }
)

watch(activeTabId, () => {
  const url = activeTab.value?.url
  addressValue.value = isHomeUrl(url) ? '' : (url ?? '')
})

onMounted(async () => {
  loadNavSites()
  loadThemeColor()
  loadMiniModePosition()
  loadMiniModeSize()
  loadMiniModeClickThrough()
  loadWindowControlStyle()
  void loadGlobalShortcuts()
  updateState.value = await window.api.getUpdateState()
  defaultHome.value = await window.api.getDefaultHome()
  if (!loadPersistedTabs()) openTab(defaultHome.value)
  await nextTick()

  cleanupCallbacks.push(
    window.api.onUpdateStateChange((state) => {
      updateState.value = state
    }),
    window.api.onWindowMaximizedChange((value) => {
      isMaximized.value = value
    }),
    window.api.onMiniModeChange((value) => {
      isMiniMode.value = value
      if (value) miniControlsInteractive = false
      else disableMiniControlsInteractivity()
    }),
    window.api.onMiniModeSizeChange(syncMiniModeSize),
    window.api.onToggleActiveVideo(toggleActiveVideo),
    window.api.onFullscreenActiveVideo(fullscreenActiveVideo),
    window.api.onSeekActiveVideo(seekActiveVideo),
    window.api.onOpenUrlInNewTab((url) => handleNewTab(url)),
    window.api.onCloseActiveTab(closeActiveTab),
    window.api.onNewTab(() => handleNewTab()),
    window.api.onFocusAddress(focusAddress),
    window.api.onReloadActiveTab(reload)
  )

  window.addEventListener('mousemove', updateMiniControlsInteractivity)
  window.addEventListener('mouseleave', disableMiniControlsInteractivity)
  cleanupCallbacks.push(() => {
    window.removeEventListener('mousemove', updateMiniControlsInteractivity)
    window.removeEventListener('mouseleave', disableMiniControlsInteractivity)
    stopMiniResize()
    if (screenshotCopiedTimer) window.clearTimeout(screenshotCopiedTimer)
    if (aboutLinkCopiedTimer) window.clearTimeout(aboutLinkCopiedTimer)
    disableMiniControlsInteractivity()
  })
})

onUnmounted(() => {
  cleanupCallbacks.forEach((cleanup) => cleanup())
})
</script>

<template>
  <n-config-provider
    :theme="darkTheme"
    :theme-overrides="naiveThemeOverrides"
    class="h-full w-full"
  >
    <main class="flex h-full w-full flex-col bg-background text-foreground">
      <header
        v-if="!isMiniMode"
        class="drag-region titlebar-glass relative flex h-11 shrink-0 items-center justify-center border-b border-border/70 shadow-[0_1px_0_rgba(255,255,255,0.04)] backdrop-blur-xl"
      >
        <div class="pointer-events-none text-sm font-semibold tracking-wide">
          <span>Verina</span>
        </div>

        <div
          class="no-drag absolute flex shrink-0 items-center"
          :class="windowControlStyle === 'mac' ? 'left-0 gap-2 px-3' : 'right-0'"
        >
          <template v-if="windowControlStyle === 'mac'">
            <button
              class="window-traffic-button window-traffic-close"
              title="最小化到托盘"
              @click="closeWindow"
            />
            <button
              class="window-traffic-button window-traffic-minimize"
              title="最小化"
              @click="minimizeWindow"
            />
            <button
              class="window-traffic-button window-traffic-maximize"
              :title="isMaximized ? '还原' : '最大化'"
              @click="toggleMaximizeWindow"
            />
          </template>

          <template v-else>
            <button class="window-win-button" title="最小化" @click="minimizeWindow">
              <Minus class="h-4 w-4" />
            </button>
            <button
              class="window-win-button"
              :title="isMaximized ? '还原' : '最大化'"
              @click="toggleMaximizeWindow"
            >
              <Copy v-if="isMaximized" class="h-3.5 w-3.5" />
              <Square v-else class="h-3.5 w-3.5" />
            </button>
            <button
              class="window-win-button window-win-close"
              title="最小化到托盘"
              @click="closeWindow"
            >
              <X class="h-4 w-4" />
            </button>
          </template>
        </div>
      </header>

      <section
        v-if="!isMiniMode"
        class="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background/90 px-3"
      >
        <n-button quaternary circle :disabled="!activeTab?.canGoBack" title="后退" @click="goBack">
          <template #icon>
            <ArrowLeft class="h-4 w-4" />
          </template>
        </n-button>
        <n-button
          quaternary
          circle
          :disabled="!activeTab?.canGoForward"
          title="前进"
          @click="goForward"
        >
          <template #icon>
            <ArrowRight class="h-4 w-4" />
          </template>
        </n-button>
        <n-button quaternary circle :disabled="isActiveTabHome" title="刷新" @click="reload">
          <template #icon>
            <RefreshCw
              class="h-4 w-4"
              :class="activeTab?.loading ? 'animate-spin text-primary' : ''"
            />
          </template>
        </n-button>
        <n-button
          quaternary
          circle
          :class="isActiveTabHome ? 'text-primary' : ''"
          title="导航页"
          @click="goHome"
        >
          <template #icon>
            <Home class="h-4 w-4" />
          </template>
        </n-button>
        <n-button
          quaternary
          circle
          :disabled="!activeTab || isActiveTabHome || isCapturingPage"
          :title="screenshotCopied ? '已复制到剪贴板' : '截图到剪贴板'"
          @click="captureActivePageToClipboard"
        >
          <template #icon>
            <Camera class="h-4 w-4" :class="screenshotCopied ? 'text-primary' : ''" />
          </template>
        </n-button>

        <form class="flex min-w-0 flex-1" @submit.prevent="submitAddress">
          <n-input
            ref="addressInput"
            v-model:value="addressValue"
            class="address-input"
            size="medium"
            spellcheck="false"
            placeholder="输入网址或搜索内容"
          />
        </form>

        <n-button
          quaternary
          circle
          :disabled="!canToggleActiveSiteQuickNav"
          :title="activeNavSite ? '已在快速导航中（点击移除）' : '添加到快速导航'"
          @click="toggleActiveTabQuickNav"
        >
          <template #icon>
            <Star
              class="h-4 w-4 transition-colors"
              :class="activeNavSite ? 'fill-current text-primary' : ''"
            />
          </template>
        </n-button>

        <n-button
          quaternary
          circle
          class="relative"
          :title="hasPendingUpdate ? '设置（有新版本可用）' : '设置'"
          @click="isSettingsOpen = true"
        >
          <template #icon>
            <Settings class="h-4 w-4" />
          </template>
          <span
            v-if="hasPendingUpdate"
            class="pointer-events-none absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary ring-2 ring-slate-950"
          />
        </n-button>
      </section>

      <n-modal
        v-model:show="isSettingsOpen"
        preset="card"
        title="设置"
        class="settings-modal"
        :bordered="false"
        size="small"
      >
        <n-tabs v-model:value="settingsTab" type="line" animated>
          <n-tab-pane name="general" tab="常规">
            <n-space vertical size="large" class="pt-2">
              <div class="settings-row">
                <div class="settings-title">主题色</div>
                <div class="theme-color-picker">
                  <n-color-picker
                    :value="themeColor"
                    :show-alpha="false"
                    :modes="['hex']"
                    @update:value="applyThemeColor"
                  />
                </div>
              </div>

              <div class="settings-row">
                <div class="settings-title">小窗位置</div>
                <n-radio-group
                  v-model:value="miniModePosition"
                  class="mini-position-group"
                  button-style="solid"
                  @update:value="applyMiniModePosition"
                >
                  <n-radio-button value="left">左下角</n-radio-button>
                  <n-radio-button value="right">右下角</n-radio-button>
                </n-radio-group>
              </div>

              <div class="settings-row">
                <div class="settings-title">小窗穿透</div>
                <n-switch :value="miniModeClickThrough" @update:value="applyMiniModeClickThrough" />
              </div>

              <div class="settings-row">
                <div class="settings-title">标题栏按钮</div>
                <n-radio-group
                  v-model:value="windowControlStyle"
                  class="window-control-style-group"
                  button-style="solid"
                  @update:value="applyWindowControlStyle"
                >
                  <n-radio-button value="mac">Mac</n-radio-button>
                  <n-radio-button value="win">Win</n-radio-button>
                </n-radio-group>
              </div>
            </n-space>
          </n-tab-pane>

          <n-tab-pane name="shortcuts" tab="快捷键">
            <div class="pt-2">
              <GlobalShortcutSettings
                :shortcuts="globalShortcuts"
                :failed="failedGlobalShortcuts"
                :active="isSettingsOpen && settingsTab === 'shortcuts'"
                @update="applyGlobalShortcuts"
                @reset="resetGlobalShortcuts"
                @recording-change="handleShortcutRecordingChange"
              />
            </div>
          </n-tab-pane>

          <n-tab-pane name="about" tab="关于">
            <div class="flex flex-col gap-3.5 pt-2">
              <!-- 品牌信息卡 -->
              <div
                class="relative flex items-center gap-3.5 overflow-hidden rounded-xl border border-white/10 bg-slate-950/65 p-3.5"
              >
                <div
                  class="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full blur-2xl"
                  style="background: radial-gradient(circle, hsl(var(--primary) / 0.22), transparent 70%)"
                />
                <div
                  class="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white shadow-sm"
                >
                  <svg viewBox="0 0 512 512" class="h-9 w-9" fill="none" aria-hidden="true">
                    <path d="M104 128 L188 128 L284 384 L208 384 Z" fill="#0A0A0C" />
                    <path d="M324 128 L408 128 L316 368 L276 260 Z" fill="#0A0A0C" />
                  </svg>
                </div>
                <div class="relative min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <span class="text-base font-semibold tracking-tight text-slate-100">Verina</span>
                    <span
                      v-if="updateState.currentVersion"
                      class="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 font-mono text-[10px] font-medium text-slate-300"
                    >
                      v{{ updateState.currentVersion }}
                    </span>
                    <span
                      class="rounded-full border border-primary/30 bg-primary/15 px-2 py-0.5 font-mono text-[10px] font-medium text-primary"
                    >
                      开源项目
                    </span>
                  </div>
                  <p class="mt-1 text-xs leading-relaxed text-slate-400">
                    专为游戏攻略视频跟跑设计的桌面置顶穿透小窗应用
                  </p>
                </div>
              </div>

              <!-- 版本更新卡 -->
              <div
                class="flex flex-col gap-2.5 rounded-xl border border-white/10 bg-slate-950/55 p-3.5"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2">
                      <span class="text-sm font-medium text-slate-100">应用更新</span>
                      <span
                        v-if="
                          updateState.latestVersion &&
                          (updateState.status === 'available' ||
                            updateState.status === 'downloading' ||
                            updateState.status === 'downloaded')
                        "
                        class="rounded-full border border-primary/30 bg-primary/15 px-2 py-0.5 font-mono text-[10px] font-medium text-primary"
                      >
                        v{{ updateState.latestVersion }}
                      </span>
                    </div>
                    <p
                      class="mt-1 text-xs leading-relaxed"
                      :class="
                        updateState.status === 'error'
                          ? 'text-rose-400'
                          : updateState.status === 'downloaded'
                            ? 'text-emerald-400'
                            : 'text-slate-400'
                      "
                    >
                      {{ updateStatusText }}
                    </p>
                  </div>

                  <div class="flex shrink-0 items-center gap-1.5">
                    <n-button
                      v-if="updateState.status === 'available'"
                      size="small"
                      type="primary"
                      @click="handleDownloadUpdate"
                    >
                      <template #icon>
                        <Download class="h-3.5 w-3.5" />
                      </template>
                      下载更新
                    </n-button>
                    <n-button
                      v-else-if="updateState.status === 'downloaded'"
                      size="small"
                      type="primary"
                      @click="handleInstallUpdate"
                    >
                      重启安装
                    </n-button>
                    <n-button
                      v-else
                      size="small"
                      secondary
                      :loading="
                        updateState.status === 'checking' || updateState.status === 'downloading'
                      "
                      :disabled="
                        updateState.status === 'checking' || updateState.status === 'downloading'
                      "
                      @click="handleCheckForUpdates"
                    >
                      <template #icon>
                        <RefreshCw class="h-3.5 w-3.5" />
                      </template>
                      {{ updateState.status === 'downloading' ? '下载中' : '检查更新' }}
                    </n-button>
                  </div>
                </div>

                <div v-if="updateState.status === 'downloading'" class="space-y-1">
                  <div class="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      class="h-full rounded-full bg-primary transition-all duration-200"
                      :style="{ width: `${updateState.progress}%` }"
                    />
                  </div>
                  <div class="flex items-center justify-between font-mono text-[11px] text-slate-400">
                    <span>
                      {{ formatBytes(updateState.transferred) }} /
                      {{ formatBytes(updateState.total) }}
                    </span>
                    <span>
                      {{ formatBytes(updateState.bytesPerSecond) }}/s ·
                      {{ Math.round(updateState.progress) }}%
                    </span>
                  </div>
                </div>
              </div>

              <!-- 链接列表 -->
              <div
                class="overflow-hidden rounded-xl border border-white/10 bg-slate-950/55 divide-y divide-white/[0.06]"
              >
                <div
                  v-for="link in ABOUT_LINKS"
                  :key="link.key"
                  role="button"
                  tabindex="0"
                  class="group flex cursor-pointer items-center gap-3 px-3.5 py-3 transition hover:bg-white/[0.04]"
                  @click="openAboutLink(link.url)"
                  @keydown.enter.prevent="openAboutLink(link.url)"
                >
                  <div
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-slate-900/90 text-slate-300 transition group-hover:border-primary/35 group-hover:text-primary"
                  >
                    <Globe2 v-if="link.key === 'website'" class="h-4 w-4" />
                    <svg
                      v-else
                      viewBox="0 0 24 24"
                      class="h-4 w-4 fill-current"
                      aria-hidden="true"
                    >
                      <path
                        d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                      />
                    </svg>
                  </div>

                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <span
                        class="text-sm font-medium text-slate-100 transition group-hover:text-primary"
                      >
                        {{ link.label }}
                      </span>
                    </div>
                    <div class="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                      {{ link.url }}
                    </div>
                  </div>

                  <div class="flex shrink-0 items-center gap-1" @click.stop>
                    <n-button
                      size="tiny"
                      quaternary
                      circle
                      :title="copiedAboutLinkKey === link.key ? '已复制' : `复制${link.label}`"
                      @click="copyAboutLink(link.key, link.url)"
                    >
                      <template #icon>
                        <Check
                          v-if="copiedAboutLinkKey === link.key"
                          class="h-3.5 w-3.5 text-emerald-400"
                        />
                        <Copy v-else class="h-3.5 w-3.5" />
                      </template>
                    </n-button>
                    <n-button
                      size="tiny"
                      quaternary
                      circle
                      title="在浏览器中打开"
                      @click="openAboutLink(link.url)"
                    >
                      <template #icon>
                        <ExternalLink class="h-3.5 w-3.5" />
                      </template>
                    </n-button>
                  </div>
                </div>
              </div>
            </div>
          </n-tab-pane>
        </n-tabs>
      </n-modal>

      <section class="relative min-h-0 flex-1 overflow-hidden bg-[#050816]">
        <button
          v-if="isMiniMode"
          ref="miniCloseButton"
          class="mini-mode-close no-drag"
          title="最小化到托盘"
          @click="closeWindow"
        >
          <X class="h-3.5 w-3.5" />
        </button>

        <div
          v-if="isMiniMode && !miniModeClickThrough"
          class="mini-mode-resize-handle no-drag"
          title="调整小窗大小"
          @mousedown="startMiniResize"
        />

        <aside
          v-if="!isMiniMode"
          class="no-drag group absolute inset-y-0 left-0 z-30 flex w-64 -translate-x-[calc(100%-0.75rem)] transition-transform duration-200 ease-out hover:translate-x-0"
        >
          <div
            class="flex w-full flex-col border-r border-border bg-black shadow-2xl"
          >
            <div
              class="flex h-11 shrink-0 items-center justify-between border-b border-border px-3"
            >
              <span class="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                标签页
              </span>
              <div class="flex items-center gap-1">
                <n-button
                  quaternary
                  circle
                  title="释放其他页面实例"
                  :disabled="!hasLoadedBackgroundTabs"
                  @click="destroyBackgroundTabInstances"
                >
                  <template #icon>
                    <PowerOff class="h-4 w-4" />
                  </template>
                </n-button>
                <n-button quaternary circle title="新建标签" @click="handleNewTab()">
                  <template #icon>
                    <Plus class="h-4 w-4" />
                  </template>
                </n-button>
              </div>
            </div>

            <n-scrollbar class="min-h-0 flex-1">
              <div
                class="flex flex-col gap-1 p-2 pr-3"
                @dragover.prevent
                @drop.prevent="dropTab($event)"
              >
                <template v-for="(tab, index) in tabs" :key="tab.id">
                  <div v-if="dragInsertIndex === index" class="tab-drag-placeholder" />
                  <n-button
                    class="tab-button"
                    :class="{
                      'is-active': tab.id === activeTabId,
                      'is-dragging': tab.id === draggingTabId
                    }"
                    draggable="true"
                    text-color="inherit"
                    @click="setActiveTab(tab.id)"
                    @dragstart="startTabDrag($event, tab.id)"
                    @dragover.prevent="overTabDrag($event, tab.id)"
                    @drop.prevent="dropTab($event)"
                    @dragend="endTabDrag"
                    @mousedown.middle.prevent="closeTab(tab.id)"
                  >
                    <template #icon>
                      <Loader2 v-if="tab.loading" class="h-3.5 w-3.5 animate-spin text-primary" />
                      <Home v-else-if="isHomeUrl(tab.url)" class="h-3.5 w-3.5" />
                      <img
                        v-else-if="tab.favicon"
                        :src="tab.favicon"
                        alt=""
                        referrerpolicy="no-referrer"
                        class="h-3.5 w-3.5 shrink-0 rounded-[3px] object-contain"
                        @error="clearTabFavicon(tab)"
                      />
                      <Globe2 v-else class="h-3.5 w-3.5" />
                    </template>
                    <span class="min-w-0 flex-1 truncate text-left">{{
                      tab.title || '新标签页'
                    }}</span>
                    <span class="ml-2 flex shrink-0 items-center gap-1" draggable="false">
                      <span
                        v-if="tab.loaded && tab.id !== activeTabId"
                        class="tab-release flex h-5 w-5 items-center justify-center rounded opacity-60 hover:opacity-100"
                        title="释放页面实例"
                        @click.stop="destroyTabInstance(tab.id)"
                      >
                        <PowerOff class="h-3.5 w-3.5" />
                      </span>
                      <span
                        class="tab-close flex h-5 w-5 items-center justify-center rounded opacity-60 hover:opacity-100"
                        title="关闭标签页"
                        @click.stop="closeTab(tab.id)"
                      >
                        <X class="h-3.5 w-3.5" />
                      </span>
                    </span>
                  </n-button>
                </template>
                <div v-if="dragInsertIndex === tabs.length" class="tab-drag-placeholder" />
              </div>
            </n-scrollbar>
          </div>
          <div class="flex w-3 items-center justify-center bg-transparent">
            <div
              class="h-12 w-1 rounded-full bg-primary/45 transition-opacity duration-200 group-hover:opacity-0"
            />
          </div>
        </aside>

        <HomePage
          v-if="activeTab && isActiveTabHome"
          class="absolute inset-0 z-10"
          :mini-mode-shortcut="globalShortcuts.toggleMiniMode"
          @navigate="(url) => activeTab && navigateTab(activeTab, url)"
          @open-in-new-tab="(url) => handleNewTab(url)"
        />

        <webview
          v-for="tab in loadedTabs"
          :key="tab.id"
          :ref="(el) => bindWebview(el as Element | null, tab)"
          class="absolute inset-0"
          :class="tab.id === activeTabId ? 'z-10 flex' : 'z-0 hidden'"
          :src="tab.initialUrl"
          allowpopups
        />
      </section>
    </main>
  </n-config-provider>
</template>
