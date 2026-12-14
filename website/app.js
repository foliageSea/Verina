(() => {
  'use strict'

  const TOTAL_SECONDS = 12 * 60 + 40 // 12:40 演示攻略总时长

  const state = {
    mode: 'mini', // 'mini' | 'full'
    dock: 'left', // 'left' | 'right'
    playing: true,
    webfull: false,
    currentTime: 4 * 60 + 18, // 04:18
    winStyle: 'win', // 'win' | 'mac'
    activeTab: 'guide', // 'home' | 'guide' | 'boss' | 'map'
    bgReleased: false,
    themeColor: '#f4c44e'
  }

  // DOM 引用
  const gameStage = document.getElementById('gameStage')
  const verinaMini = document.getElementById('verinaMini')
  const verinaFull = document.getElementById('verinaFull')
  const miniCloseBtn = document.getElementById('miniCloseBtn')
  const miniProgressFill = document.getElementById('miniProgressFill')
  const miniPlayState = document.getElementById('miniPlayState')
  const miniTimecode = document.getElementById('miniTimecode')
  const demoStatusText = document.getElementById('demoStatusText')
  const dockControlGroup = document.getElementById('dockControlGroup')
  const hudMemStat = document.getElementById('hudMemStat')

  const passthroughCursor = document.getElementById('passthroughCursor')
  const rippleLayer = document.getElementById('rippleLayer')
  const osdToast = document.getElementById('osdToast')
  const osdKbd = document.getElementById('osdKbd')
  const osdMsg = document.getElementById('osdMsg')

  const windowControls = document.getElementById('windowControls')
  const btnAppHome = document.getElementById('btnAppHome')
  const btnAppScreenshot = document.getElementById('btnAppScreenshot')
  const btnToggleWinMac = document.getElementById('btnToggleWinMac')
  const btnQuickMini = document.getElementById('btnQuickMini')
  const fullToMiniBtn = document.getElementById('fullToMiniBtn')
  const fullToMiniBtnMac = document.getElementById('fullToMiniBtnMac')
  const addrText = document.getElementById('addrText')
  const viewGuide = document.getElementById('viewGuide')
  const viewHome = document.getElementById('viewHome')
  const btnReleaseMemory = document.getElementById('btnReleaseMemory')
  const releaseBtnLabel = document.getElementById('releaseBtnLabel')
  const sidebarFoot = document.getElementById('sidebarFoot')
  const sidebarTabs = document.getElementById('sidebarTabs')

  const activeHexCode = document.getElementById('activeHexCode')
  const swatchRow = document.getElementById('swatchRow')
  const customColorInput = document.getElementById('customColorInput')

  let osdTimer = null
  let screenshotTimer = null

  // 工具函数
  function formatTime(totalSec) {
    const clamped = Math.max(0, Math.min(TOTAL_SECONDS, Math.floor(totalSec)))
    const mins = String(Math.floor(clamped / 60)).padStart(2, '0')
    const secs = String(clamped % 60).padStart(2, '0')
    return `${mins}:${secs}`
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '').trim()
    if (!/^[a-f\d]{6}$/i.test(clean)) return null
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16)
    }
  }

  function showOsd(kbd, message) {
    if (!osdToast || !osdKbd || !osdMsg) return
    osdKbd.textContent = kbd
    osdMsg.textContent = message
    osdToast.classList.add('is-show')
    if (osdTimer) window.clearTimeout(osdTimer)
    osdTimer = window.setTimeout(() => {
      osdToast.classList.remove('is-show')
    }, 1850)
  }

  function flashHotkeyButton(action) {
    const btn = document.querySelector(`.hotkey-btn[data-action="${action}"]`)
    if (!btn) return
    btn.classList.remove('is-flash')
    void btn.offsetWidth
    btn.classList.add('is-flash')
    window.setTimeout(() => btn.classList.remove('is-flash'), 260)
  }

  // 渲染迷你播放器进度
  function renderPlayer() {
    const ratio = (state.currentTime / TOTAL_SECONDS) * 100
    if (miniProgressFill) miniProgressFill.style.width = `${ratio.toFixed(2)}%`
    if (miniTimecode) {
      miniTimecode.textContent = `${formatTime(state.currentTime)} / ${formatTime(TOTAL_SECONDS)}`
    }
    if (miniPlayState) {
      miniPlayState.textContent = state.playing ? '播放中' : '已暂停'
    }
    if (verinaMini) {
      verinaMini.classList.toggle('is-paused', !state.playing)
      verinaMini.classList.toggle('is-webfull', state.webfull)
    }
  }

  // 渲染窗口模式（迷你穿透小窗 vs 完整应用窗口）
  function renderMode() {
    const isMini = state.mode === 'mini'
    if (verinaMini) verinaMini.classList.toggle('is-hidden', !isMini)
    if (verinaFull) verinaFull.classList.toggle('is-hidden', isMini)
    if (gameStage) gameStage.classList.toggle('is-mini-active', isMini)
    if (!isMini && passthroughCursor) {
      passthroughCursor.classList.remove('is-visible', 'is-over-mini')
    }

    if (demoStatusText) {
      demoStatusText.textContent = isMini
        ? `置顶迷你小窗（${state.dock === 'left' ? '左下角' : '右下角'}）· 鼠标穿透已激活`
        : '完整应用窗口 · 悬停左缘呼出标签栏'
    }

    if (dockControlGroup) {
      dockControlGroup.style.opacity = isMini ? '1' : '0.45'
    }

    document.querySelectorAll('[data-demo-mode]').forEach((el) => {
      el.classList.toggle('is-active', el.getAttribute('data-demo-mode') === state.mode)
    })
  }

  // 渲染小窗停靠位置
  function renderDock() {
    if (!verinaMini) return
    verinaMini.classList.toggle('is-left', state.dock === 'left')
    verinaMini.classList.toggle('is-right', state.dock === 'right')
    document.querySelectorAll('[data-dock]').forEach((el) => {
      el.classList.toggle('is-active', el.getAttribute('data-dock') === state.dock)
    })
    renderMode()
  }

  // 渲染完整窗口内标签页与内存状态
  function renderAppTabs() {
    const isHome = state.activeTab === 'home'
    if (viewHome) viewHome.classList.toggle('is-hidden', !isHome)
    if (viewGuide) viewGuide.classList.toggle('is-hidden', isHome)
    if (btnAppHome) btnAppHome.classList.toggle('is-active', isHome)

    const urlMap = {
      home: 'verina://home',
      guide: 'https://www.bilibili.com/video/BV1VerinaGuide?p=14',
      boss: 'https://www.bilibili.com/video/BV1BossNoHitGuide',
      map: 'https://www.douyin.com/search/全区域宝箱互动地图'
    }
    if (addrText) addrText.textContent = urlMap[state.activeTab] || urlMap.guide

    if (sidebarTabs) {
      sidebarTabs.querySelectorAll('.sidebar-tab').forEach((tabEl) => {
        const key = tabEl.getAttribute('data-tab')
        const isActive = key === state.activeTab
        tabEl.classList.toggle('is-active', isActive)

        const isBg = tabEl.hasAttribute('data-bg-loaded')
        const badge = tabEl.querySelector('.tab-mem-badge')
        if (isBg && badge) {
          if (state.bgReleased && !isActive) {
            tabEl.classList.add('is-released')
            badge.textContent = '已释放'
          } else {
            tabEl.classList.remove('is-released')
            badge.textContent = isActive ? '活跃' : '后台'
          }
        }
      })
    }

    if (releaseBtnLabel) {
      releaseBtnLabel.textContent = state.bgReleased ? '已释放' : '释放内存'
    }
    if (sidebarFoot) {
      sidebarFoot.textContent = state.bgReleased
        ? '已释放 2 个后台实例 · 保留链接记录'
        : '悬停左缘呼出 · 当前已加载 3 个页面'
    }
    if (hudMemStat) {
      hudMemStat.textContent = state.bgReleased ? 'Verina 内存 142 MB' : 'Verina 内存 386 MB'
    }
  }

  // 渲染 Win / Mac 标题栏按钮风格
  function renderWinStyle() {
    if (windowControls) {
      windowControls.classList.toggle('style-win', state.winStyle === 'win')
      windowControls.classList.toggle('style-mac', state.winStyle === 'mac')
    }
    document.querySelectorAll('[data-win-style]').forEach((el) => {
      el.classList.toggle('is-active', el.getAttribute('data-win-style') === state.winStyle)
    })
  }

  // 应用全局主题色（还原 Verina 自定义主题色机制）
  function applyThemeColor(hex) {
    const rgb = hexToRgb(hex)
    if (!rgb) return
    state.themeColor = hex.toLowerCase()

    // 计算相对亮度确保主按钮文字对比度
    const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255
    const ink = luminance > 0.58 ? '#090d1a' : '#f8fafc'

    const root = document.documentElement
    root.style.setProperty('--primary', state.themeColor)
    root.style.setProperty('--primary-rgb', `${rgb.r}, ${rgb.g}, ${rgb.b}`)
    root.style.setProperty('--primary-ink', ink)

    if (activeHexCode) activeHexCode.textContent = state.themeColor.toUpperCase()
    if (customColorInput) customColorInput.value = state.themeColor

    if (swatchRow) {
      swatchRow.querySelectorAll('.swatch[data-color]').forEach((btn) => {
        btn.classList.toggle(
          'is-active',
          btn.getAttribute('data-color')?.toLowerCase() === state.themeColor
        )
      })
    }
  }

  // 统一执行全局热键动作
  function executeAction(action) {
    flashHotkeyButton(action)
    switch (action) {
      case 'toggle-play':
        state.playing = !state.playing
        renderPlayer()
        showOsd('Alt + 1', state.playing ? '继续播放攻略视频' : '已暂停当前攻略视频')
        break
      case 'toggle-mini':
        state.mode = state.mode === 'mini' ? 'full' : 'mini'
        renderMode()
        showOsd(
          'Alt + 2',
          state.mode === 'mini' ? '已切换至置顶穿透迷你小窗' : '已还原完整桌面窗口'
        )
        break
      case 'toggle-webfull':
        state.webfull = !state.webfull
        if (state.mode !== 'mini') {
          state.mode = 'mini'
          renderMode()
        }
        renderPlayer()
        showOsd(
          'Alt + 3',
          state.webfull ? '已开启网页全屏（纯净视频画面）' : '已退出网页全屏'
        )
        break
      case 'seek-back':
        state.currentTime = Math.max(0, state.currentTime - 2)
        renderPlayer()
        showOsd('Alt + J', `已后退 2 秒 → ${formatTime(state.currentTime)}`)
        break
      case 'seek-forward':
        state.currentTime = Math.min(TOTAL_SECONDS, state.currentTime + 2)
        renderPlayer()
        showOsd('Alt + K', `已前进 2 秒 → ${formatTime(state.currentTime)}`)
        break
      default:
        break
    }
  }

  // ========== 鼠标穿透追踪与波纹反馈 ==========
  function bindPassthroughDemo() {
    if (!gameStage || !passthroughCursor || !rippleLayer) return

    gameStage.addEventListener('mousemove', (event) => {
      if (state.mode !== 'mini') return
      const stageRect = gameStage.getBoundingClientRect()
      const x = event.clientX - stageRect.left
      const y = event.clientY - stageRect.top

      // 检查是否悬停在右上角独立关闭按钮上
      const closeRect = miniCloseBtn ? miniCloseBtn.getBoundingClientRect() : null
      const overClose =
        closeRect &&
        event.clientX >= closeRect.left &&
        event.clientX <= closeRect.right &&
        event.clientY >= closeRect.top &&
        event.clientY <= closeRect.bottom

      if (overClose) {
        passthroughCursor.classList.remove('is-visible', 'is-over-mini')
        return
      }

      passthroughCursor.style.left = `${x}px`
      passthroughCursor.style.top = `${y}px`
      passthroughCursor.classList.add('is-visible')

      const miniRect = verinaMini ? verinaMini.getBoundingClientRect() : null
      const overMini =
        miniRect &&
        event.clientX >= miniRect.left &&
        event.clientX <= miniRect.right &&
        event.clientY >= miniRect.top &&
        event.clientY <= miniRect.bottom

      passthroughCursor.classList.toggle('is-over-mini', Boolean(overMini))
    })

    gameStage.addEventListener('mouseleave', () => {
      passthroughCursor.classList.remove('is-visible', 'is-over-mini')
    })

    gameStage.addEventListener('click', (event) => {
      if (state.mode !== 'mini') return
      if (event.target === miniCloseBtn || miniCloseBtn?.contains(event.target)) return

      const stageRect = gameStage.getBoundingClientRect()
      const x = event.clientX - stageRect.left
      const y = event.clientY - stageRect.top

      const ripple = document.createElement('span')
      ripple.className = 'click-ripple'
      ripple.style.left = `${x}px`
      ripple.style.top = `${y}px`
      rippleLayer.appendChild(ripple)
      window.setTimeout(() => ripple.remove(), 680)

      const miniRect = verinaMini ? verinaMini.getBoundingClientRect() : null
      const clickedOverMini =
        miniRect &&
        event.clientX >= miniRect.left &&
        event.clientX <= miniRect.right &&
        event.clientY >= miniRect.top &&
        event.clientY <= miniRect.bottom

      if (clickedOverMini) {
        showOsd('鼠标穿透', '点击已直接穿透小窗，命中底层游戏画面')
      }
    })
  }

  // ========== 事件绑定 ==========
  function bindEvents() {
    // 模式切换
    document.querySelectorAll('[data-demo-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.getAttribute('data-demo-mode')
        if (nextMode === 'mini' || nextMode === 'full') {
          state.mode = nextMode
          renderMode()
          showOsd(
            'Alt + 2',
            nextMode === 'mini' ? '已切换至置顶穿透迷你小窗' : '已展开完整应用窗口'
          )
        }
      })
    })

    // 停靠角切换
    document.querySelectorAll('[data-dock]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextDock = btn.getAttribute('data-dock')
        if (nextDock === 'left' || nextDock === 'right') {
          state.dock = nextDock
          if (state.mode !== 'mini') state.mode = 'mini'
          renderDock()
          showOsd('小窗位置', `迷你小窗已停靠至屏幕${nextDock === 'left' ? '左下角' : '右下角'}`)
        }
      })
    })

    // 迷你小窗右上角独立关闭按钮
    miniCloseBtn?.addEventListener('click', (event) => {
      event.stopPropagation()
      state.mode = 'full'
      renderMode()
      showOsd('悬停恢复交互', '已通过右上角按钮退出迷你模式')
    })

    // 完整窗口内切换迷你模式
    ;[btnQuickMini, fullToMiniBtn, fullToMiniBtnMac].forEach((btn) => {
      btn?.addEventListener('click', () => {
        state.mode = 'mini'
        renderMode()
        showOsd('Alt + 2', '已切换至置顶穿透迷你小窗')
      })
    })

    // 工具栏按钮：导航页 / 截图 / Win-Mac 风格
    btnAppHome?.addEventListener('click', () => {
      state.activeTab = state.activeTab === 'home' ? 'guide' : 'home'
      renderAppTabs()
    })

    btnAppScreenshot?.addEventListener('click', () => {
      btnAppScreenshot.classList.add('is-active')
      showOsd('一键截图', '当前攻略画面已复制到系统剪贴板')
      if (screenshotTimer) window.clearTimeout(screenshotTimer)
      screenshotTimer = window.setTimeout(() => {
        btnAppScreenshot.classList.remove('is-active')
      }, 1600)
    })

    btnToggleWinMac?.addEventListener('click', () => {
      state.winStyle = state.winStyle === 'win' ? 'mac' : 'win'
      renderWinStyle()
      showOsd('标题栏风格', `已切换为 ${state.winStyle === 'mac' ? 'Mac 交通灯' : 'Windows'} 风格`)
    })

    // 导航页卡片点击进入攻略
    document.querySelectorAll('[data-open-guide]').forEach((card) => {
      card.addEventListener('click', () => {
        const site = card.getAttribute('data-open-guide')
        state.activeTab = site === 'douyin' ? 'map' : 'guide'
        renderAppTabs()
        showOsd(site === 'douyin' ? '抖音' : '哔哩哔哩', '已打开攻略视频，按 Alt + 2 即可贴边穿透')
      })
    })

    // 左侧隐形标签栏切换
    sidebarTabs?.querySelectorAll('.sidebar-tab').forEach((tabEl) => {
      tabEl.addEventListener('click', () => {
        const tabKey = tabEl.getAttribute('data-tab')
        if (!tabKey) return
        state.activeTab = tabKey
        if (tabEl.classList.contains('is-released')) {
          state.bgReleased = false
          showOsd('恢复加载', '已自动按原地址重载该标签页')
        }
        renderAppTabs()
      })
    })

    // 一键释放后台标签内存
    btnReleaseMemory?.addEventListener('click', () => {
      state.bgReleased = !state.bgReleased
      renderAppTabs()
      showOsd(
        '内存释放',
        state.bgReleased
          ? '已释放 2 个后台页面实例（内存 386 MB → 142 MB）'
          : '已恢复后台标签页运行态'
      )
    })

    // 热键控制台按钮
    document.querySelectorAll('.hotkey-btn[data-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        executeAction(btn.getAttribute('data-action'))
      })
    })

    // 快捷键全景列表点击也可直接演示
    document.querySelectorAll('.shortcut-item[data-trigger-demo]').forEach((item) => {
      item.addEventListener('click', () => {
        const action = item.getAttribute('data-trigger-demo')
        executeAction(action)
        document.getElementById('playground')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
    })

    // 监听真实键盘 Alt 组合键体验
    window.addEventListener('keydown', (event) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return
      const key = event.key.toLowerCase()
      const map = {
        '1': 'toggle-play',
        '2': 'toggle-mini',
        '3': 'toggle-webfull',
        j: 'seek-back',
        k: 'seek-forward'
      }
      if (map[key]) {
        event.preventDefault()
        executeAction(map[key])
      }
    })

    // 主题色色板切换
    swatchRow?.querySelectorAll('.swatch[data-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hex = btn.getAttribute('data-color')
        if (hex) applyThemeColor(hex)
      })
    })

    customColorInput?.addEventListener('input', (event) => {
      const val = event.target?.value
      if (val) applyThemeColor(val)
    })

    // 底部 Bento 卡里的 Win / Mac 切换
    document.querySelectorAll('[data-win-style]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextStyle = btn.getAttribute('data-win-style')
        if (nextStyle === 'win' || nextStyle === 'mac') {
          state.winStyle = nextStyle
          renderWinStyle()
        }
      })
    })
  }

  // 滚动渐显动画
  function initReveal() {
    const items = document.querySelectorAll('.reveal')
    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('is-in'))
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    )
    items.forEach((el) => observer.observe(el))
  }

  // 模拟视频进度条推进
  function startTicker() {
    window.setInterval(() => {
      if (!state.playing) return
      state.currentTime += 1
      if (state.currentTime > TOTAL_SECONDS) state.currentTime = 0
      renderPlayer()
    }, 1000)
  }

  // 初始化
  applyThemeColor(state.themeColor)
  renderMode()
  renderDock()
  renderAppTabs()
  renderWinStyle()
  renderPlayer()
  bindPassthroughDemo()
  bindEvents()
  initReveal()
  startTicker()
})()
