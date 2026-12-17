<script setup lang="ts">
import { ArrowUpRight, ExternalLink } from 'lucide-vue-next'

type NavSite = {
  id: 'bilibili' | 'douyin'
  name: string
  domain: string
  description: string
  url: string
  accent: string
  glow: string
}

const props = defineProps<{
  miniModeShortcut?: string
}>()

const emit = defineEmits<{
  navigate: [url: string]
  openInNewTab: [url: string]
}>()

const sites: NavSite[] = [
  {
    id: 'bilibili',
    name: '哔哩哔哩',
    domain: 'bilibili.com',
    description: '干杯 (゜-゜)つロ 弹幕视频网',
    url: 'https://www.bilibili.com',
    accent: '#fb7299',
    glow: 'rgba(251, 114, 153, 0.22)'
  },
  {
    id: 'douyin',
    name: '抖音',
    domain: 'douyin.com',
    description: '记录美好生活 · 短视频与直播',
    url: 'https://www.douyin.com',
    accent: '#fe2c55',
    glow: 'rgba(254, 44, 85, 0.22)'
  }
]
</script>

<template>
  <div
    class="relative flex h-full w-full select-none flex-col items-center justify-center overflow-hidden bg-[#050816] px-6 py-10 text-foreground"
  >
    <!-- 背景氛围光晕 -->
    <div
      class="pointer-events-none absolute -top-28 left-1/2 h-80 w-[34rem] -translate-x-1/2 rounded-full blur-3xl"
      style="background: radial-gradient(circle, hsl(var(--primary) / 0.16), transparent 70%)"
    />
    <div
      class="pointer-events-none absolute inset-0 opacity-[0.04]"
      style="
        background-image: radial-gradient(rgba(226, 232, 240, 0.9) 1px, transparent 1px);
        background-size: 28px 28px;
      "
    />

    <div class="relative z-10 flex w-full max-w-2xl flex-col items-center">
      <!-- 标题区 -->
      <div class="mb-10 flex flex-col items-center text-center">
        <div
          class="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1 text-xs font-medium tracking-wider text-slate-300"
        >
          <span class="h-1.5 w-1.5 rounded-full bg-primary" />
          <span>快速导航</span>
        </div>
        <h1
          class="bg-gradient-to-b from-slate-50 to-slate-400 bg-clip-text text-3xl font-semibold tracking-tight text-transparent sm:text-4xl"
        >
          Verina
        </h1>
        <p class="mt-2 text-sm text-slate-400">选择一个站点开始浏览，或在上方地址栏直接输入网址</p>
      </div>

      <!-- 站点卡片 -->
      <div class="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
        <button
          v-for="site in sites"
          :key="site.id"
          type="button"
          class="home-site-card group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-white/10 bg-slate-900/65 p-5 text-left backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-slate-900/90 active:translate-y-0"
          :style="{ '--site-accent': site.accent, '--site-glow': site.glow }"
          @click="emit('navigate', site.url)"
          @mousedown.middle.prevent="emit('openInNewTab', site.url)"
        >
          <!-- 悬停径向高亮 -->
          <div
            class="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-0 blur-2xl transition duration-300 group-hover:opacity-100"
            :style="{ background: site.glow }"
          />

          <!-- 站点图标 -->
          <div
            class="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-950/80 shadow-inner transition duration-200 group-hover:scale-105"
          >
            <!-- Bilibili 小电视图标 -->
            <svg
              v-if="site.id === 'bilibili'"
              viewBox="0 0 24 24"
              class="h-8 w-8"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M7.5 4.5L10 7M16.5 4.5L14 7"
                stroke="#FB7299"
                stroke-width="1.8"
                stroke-linecap="round"
              />
              <rect
                x="3.5"
                y="7"
                width="17"
                height="12.5"
                rx="3.5"
                stroke="#FB7299"
                stroke-width="1.8"
              />
              <path
                d="M8.5 12.2V14.2M15.5 12.2V14.2"
                stroke="#FB7299"
                stroke-width="2"
                stroke-linecap="round"
              />
              <path
                d="M10.2 15.8C10.9 16.5 13.1 16.5 13.8 15.8"
                stroke="#FB7299"
                stroke-width="1.5"
                stroke-linecap="round"
              />
            </svg>

            <!-- 抖音音符图标 -->
            <svg
              v-else
              viewBox="0 0 24 24"
              class="h-8 w-8"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M15.6 4.2C16.2 5.9 17.6 7.1 19.4 7.4V10.1C18.1 10 16.8 9.6 15.7 8.9V14.4C15.7 17.5 13.2 20 10.1 20C7.5 20 5.3 18.2 4.7 15.8C4.1 13.1 5.8 10.4 8.5 9.8C9.1 9.7 9.7 9.7 10.3 9.8V12.6C9.3 12.3 8.1 12.8 7.7 13.8C7.2 14.9 7.8 16.3 9 16.8C10.3 17.3 11.8 16.5 12 15.1V4.2H15.6Z"
                fill="#25F4EE"
                transform="translate(-0.7, -0.5)"
                opacity="0.85"
              />
              <path
                d="M15.6 4.2C16.2 5.9 17.6 7.1 19.4 7.4V10.1C18.1 10 16.8 9.6 15.7 8.9V14.4C15.7 17.5 13.2 20 10.1 20C7.5 20 5.3 18.2 4.7 15.8C4.1 13.1 5.8 10.4 8.5 9.8C9.1 9.7 9.7 9.7 10.3 9.8V12.6C9.3 12.3 8.1 12.8 7.7 13.8C7.2 14.9 7.8 16.3 9 16.8C10.3 17.3 11.8 16.5 12 15.1V4.2H15.6Z"
                fill="#FE2C55"
                transform="translate(0.7, 0.5)"
                opacity="0.9"
              />
              <path
                d="M15.6 4.2C16.2 5.9 17.6 7.1 19.4 7.4V10.1C18.1 10 16.8 9.6 15.7 8.9V14.4C15.7 17.5 13.2 20 10.1 20C7.5 20 5.3 18.2 4.7 15.8C4.1 13.1 5.8 10.4 8.5 9.8C9.1 9.7 9.7 9.7 10.3 9.8V12.6C9.3 12.3 8.1 12.8 7.7 13.8C7.2 14.9 7.8 16.3 9 16.8C10.3 17.3 11.8 16.5 12 15.1V4.2H15.6Z"
                fill="#F8FAFC"
              />
            </svg>
          </div>

          <!-- 站点文字信息 -->
          <div class="relative min-w-0 flex-1">
            <div class="flex items-center gap-1.5">
              <span class="truncate text-base font-semibold text-slate-100">{{ site.name }}</span>
              <ArrowUpRight
                class="h-4 w-4 shrink-0 text-slate-500 transition duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-200"
              />
            </div>
            <p class="mt-0.5 truncate text-xs text-slate-400">{{ site.description }}</p>
            <p class="mt-1.5 truncate font-mono text-[11px] text-slate-500">{{ site.domain }}</p>
          </div>

          <!-- 在新标签页打开快捷按钮 -->
          <span
            role="button"
            tabindex="0"
            title="在新标签页中打开"
            class="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-500 opacity-0 transition hover:border-white/15 hover:bg-white/10 hover:text-slate-100 group-hover:opacity-100"
            @click.stop="emit('openInNewTab', site.url)"
            @keydown.enter.stop.prevent="emit('openInNewTab', site.url)"
          >
            <ExternalLink class="h-3.5 w-3.5" />
          </span>
        </button>
      </div>

      <!-- 底部快捷键提示 -->
      <div class="mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500">
        <span><kbd class="home-kbd">Ctrl+T</kbd> 新建标签</span>
        <span><kbd class="home-kbd">Ctrl+L</kbd> 聚焦地址栏</span>
        <span v-if="props.miniModeShortcut"
          ><kbd class="home-kbd">{{ props.miniModeShortcut }}</kbd> 迷你模式</span
        >
      </div>
    </div>
  </div>
</template>

<style scoped>
.home-site-card:hover {
  box-shadow: 0 12px 32px -12px var(--site-glow);
}

.home-kbd {
  margin-right: 4px;
  border-radius: 5px;
  border: 1px solid rgba(148, 163, 184, 0.22);
  background: rgba(15, 23, 42, 0.72);
  padding: 1px 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11px;
  color: #cbd5e1;
}
</style>
