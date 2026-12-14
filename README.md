<div align="center">
  <img src="./resources/icon.png" alt="Verina Logo" width="96" height="96" />

  <h1>Verina</h1>

  <p>
    一款专为<strong>游戏攻略视频跟跑</strong>设计的轻量级桌面置顶小窗应用。<br />
    打游戏跑全收集、看 Boss 攻略时，全程无需切屏，小窗置顶且支持鼠标穿透，随时用全局快捷键暂停或回退 2 秒。
  </p>

  <p>
    <a href="https://github.com/foliageSea/Verina/releases">
      <img src="https://img.shields.io/github/v/release/foliageSea/Verina?style=flat-square&color=f4c44e&labelColor=0f172a" alt="Latest Release" />
    </a>
    <a href="https://github.com/foliageSea/Verina/actions/workflows/release.yml">
      <img src="https://img.shields.io/github/actions/workflow/status/foliageSea/Verina/release.yml?style=flat-square&label=Release&labelColor=0f172a" alt="Release Build" />
    </a>
    <img src="https://img.shields.io/badge/Platform-Windows-f4c44e?style=flat-square&labelColor=0f172a" alt="Platform" />
    <img src="https://img.shields.io/badge/Electron-Vue%203%20%2B%20TS-47848f?style=flat-square&labelColor=0f172a" alt="Electron + Vue 3 + TypeScript" />
  </p>
</div>

## 核心特性

- **本地导航页**：默认打开本地导航页，内置 **哔哩哔哩** 与 **抖音** 快捷入口，支持在地址栏直接输入网址或关键词搜索。
- **置顶迷你小窗（鼠标穿透）**：一键切换至左下角或右下角 `480 × 300` 置顶悬浮小窗，开启鼠标穿透不干扰游戏操作。
- **游戏内全局视频控制**：无需切出游戏窗口，直接通过全局快捷键控制播放/暂停、网页全屏以及快进/后退 2 秒。
- **隐形悬停标签栏与内存释放**：左侧边缘悬停即可呼出标签页列表，支持拖拽排序、中键关闭与会话持久化，并可一键释放后台标签页实例以降低游戏时的内存占用。
- **一键截图**：将当前标签页画面直接截图复制到系统剪贴板。
- **个性化配置与托盘驻留**：支持自定义主题色、小窗停靠位置（左下角 / 右下角）、标题栏按钮风格（Mac / Win），关闭窗口自动收起到系统托盘。

## 快捷键

### 全局快捷键（游戏内直接生效）

| 快捷键 | 功能 |
| --- | --- |
| `Alt + 1` | 播放 / 暂停当前视频 |
| `Alt + 2` | 切换 / 退出置顶迷你小窗模式 |
| `Alt + 3` | 切换当前视频网页全屏 |
| `Alt + J` | 当前视频后退 2 秒 |
| `Alt + K` | 当前视频前进 2 秒 |

### 窗口内快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl + T` | 新建标签页 |
| `Ctrl + W` | 关闭当前标签页 |
| `Ctrl + L` | 聚焦并全选地址栏 |
| `Ctrl + H` | 隐藏窗口到系统托盘 |
| `F5` | 刷新当前标签页 |

## 技术栈

- [Electron](https://www.electronjs.org/) + [electron-vite](https://electron-vite.org/)
- [Vue 3](https://vuejs.org/) + [TypeScript](https://www.typescriptlang.org/)
- [Naive UI](https://www.naiveui.com/) + [Tailwind CSS](https://tailwindcss.com/) + [Lucide Icons](https://lucide.dev/)

## 开发与构建

### 安装依赖

```bash
pnpm install
```

### 本地开发

```bash
pnpm dev
```

### 类型检查与代码规范

```bash
pnpm typecheck
pnpm lint
```

### 打包构建

```bash
# Windows
pnpm build:win
```

### 发布版本

```bash
# 同步更新 package.json 版本号、打标签并创建 GitHub Release（自动触发 Windows 构建上传）
pnpm release v1.0.0
```
