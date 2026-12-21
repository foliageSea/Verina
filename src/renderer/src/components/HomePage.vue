<script setup lang="ts">
import {
  ArrowUpRight,
  ExternalLink,
  Globe2,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Trash2
} from 'lucide-vue-next'
import { NButton, NInput, NModal } from 'naive-ui'
import { computed, onMounted, reactive, ref } from 'vue'
import { extractSiteDomain, normalizeSiteUrl, type NavSite } from '../../../shared/sites'
import {
  addNavSite,
  hydrateMissingNavSiteFavicons,
  loadingNavSiteIds,
  loadNavSites,
  navSites,
  refreshNavSiteMetadataInBackground,
  removeNavSite,
  reorderNavSites,
  saveNavSites
} from '../lib/navSites'

const props = defineProps<{
  miniModeShortcut?: string
}>()

const emit = defineEmits<{
  navigate: [url: string]
  openInNewTab: [url: string]
}>()

const draggingSiteId = ref('')
const dragOverSiteId = ref('')

const isEditorOpen = ref(false)
const editingSiteId = ref<string | null>(null)
const isFetchingMeta = ref(false)
const fetchStatus = ref<'idle' | 'loading' | 'success' | 'partial' | 'error'>('idle')
const fetchMessage = ref('')
const formError = ref('')
const lastFetchedUrl = ref('')
const nameTouched = ref(false)
const descriptionTouched = ref(false)
let fetchRequestToken = 0

const form = reactive({
  url: '',
  name: '',
  description: '',
  favicon: ''
})

const isEditing = computed(() => editingSiteId.value !== null)
const normalizedFormUrl = computed(() => normalizeSiteUrl(form.url))
const formPreviewDomain = computed(() =>
  normalizedFormUrl.value ? extractSiteDomain(normalizedFormUrl.value) : '输入网址后自动获取图标'
)
const formPreviewName = computed(() => {
  const trimmed = form.name.trim()
  if (trimmed) return trimmed
  return normalizedFormUrl.value ? extractSiteDomain(normalizedFormUrl.value) : '新快捷站点'
})

function getSiteBadgeText(site: Pick<NavSite, 'name' | 'domain'>): string {
  const source = (site.name || site.domain || '?').trim()
  return Array.from(source)[0]?.toUpperCase() || '?'
}

function getCardStyle(site: NavSite): Record<string, string> {
  return {
    '--site-accent': site.accent || 'hsl(var(--primary))',
    '--site-glow': site.glow || 'hsl(var(--primary) / 0.22)'
  }
}

function startSiteDrag(event: DragEvent, id: string): void {
  draggingSiteId.value = id
  dragOverSiteId.value = ''
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', id)
  }
}

function overSiteDrag(event: DragEvent, id: string): void {
  if (!draggingSiteId.value || draggingSiteId.value === id) return
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dragOverSiteId.value = id
}

function leaveSiteDrag(event: DragEvent, id: string): void {
  const currentTarget = event.currentTarget as HTMLElement | null
  const relatedTarget = event.relatedTarget as Node | null
  if (currentTarget && relatedTarget && currentTarget.contains(relatedTarget)) return
  if (dragOverSiteId.value === id) {
    dragOverSiteId.value = ''
  }
}

function dropSite(event: DragEvent, targetId: string): void {
  const fromId = draggingSiteId.value || event.dataTransfer?.getData('text/plain') || ''
  reorderNavSites(fromId, targetId)
  draggingSiteId.value = ''
  dragOverSiteId.value = ''
}

function endSiteDrag(): void {
  draggingSiteId.value = ''
  dragOverSiteId.value = ''
}

function resetEditorState(): void {
  fetchRequestToken += 1
  editingSiteId.value = null
  isFetchingMeta.value = false
  fetchStatus.value = 'idle'
  fetchMessage.value = ''
  formError.value = ''
  lastFetchedUrl.value = ''
  nameTouched.value = false
  descriptionTouched.value = false
  form.url = ''
  form.name = ''
  form.description = ''
  form.favicon = ''
}

function openAddModal(): void {
  resetEditorState()
  isEditorOpen.value = true
}

function openEditModal(site: NavSite): void {
  resetEditorState()
  editingSiteId.value = site.id
  form.url = site.url
  form.name = site.name
  form.description = site.description
  form.favicon = site.favicon || ''
  lastFetchedUrl.value = site.url
  nameTouched.value = Boolean(site.name.trim())
  descriptionTouched.value = Boolean(site.description.trim())
  fetchStatus.value = site.favicon ? 'success' : 'idle'
  fetchMessage.value = site.favicon ? '已保存网站真实图标' : ''
  isEditorOpen.value = true
}

function closeEditor(): void {
  isEditorOpen.value = false
  fetchRequestToken += 1
  isFetchingMeta.value = false
}

function handleUrlInput(): void {
  formError.value = ''
  const normalized = normalizeSiteUrl(form.url)
  if (normalized && normalized !== lastFetchedUrl.value) {
    fetchStatus.value = 'idle'
    fetchMessage.value = ''
  }
}

async function fetchMetadataForForm(force = false): Promise<void> {
  const normalized = normalizeSiteUrl(form.url)
  if (!normalized) {
    if (force) {
      formError.value = '请输入有效的网址，例如 https://github.com'
    }
    return
  }

  if (!force && normalized === lastFetchedUrl.value && (form.favicon || isFetchingMeta.value)) {
    return
  }

  const token = ++fetchRequestToken
  formError.value = ''
  isFetchingMeta.value = true
  fetchStatus.value = 'loading'
  fetchMessage.value = '正在获取网站图标与标题...'

  try {
    const result = await window.api.fetchSiteMetadata(normalized)
    if (token !== fetchRequestToken || !isEditorOpen.value) return

    lastFetchedUrl.value = normalized

    if (result.favicon) {
      form.favicon = result.favicon
    } else if (force) {
      form.favicon = ''
    }

    if (!nameTouched.value && !form.name.trim() && result.title) {
      form.name = result.title
    }
    if (!descriptionTouched.value && !form.description.trim() && result.description) {
      form.description = result.description
    }

    if (result.favicon) {
      fetchStatus.value = 'success'
      fetchMessage.value = '已获取真实网站图标'
    } else if (result.ok) {
      fetchStatus.value = 'partial'
      fetchMessage.value = '已连接网站，但未找到可用图标，将使用默认样式'
    } else {
      fetchStatus.value = 'error'
      fetchMessage.value = result.error || '未能获取网站图标，仍可直接添加'
    }
  } catch {
    if (token !== fetchRequestToken || !isEditorOpen.value) return
    fetchStatus.value = 'error'
    fetchMessage.value = '获取网站信息失败，仍可直接添加'
  } finally {
    if (token === fetchRequestToken) {
      isFetchingMeta.value = false
    }
  }
}

function submitEditor(): void {
  const normalized = normalizeSiteUrl(form.url)
  if (!normalized) {
    formError.value = '请输入有效的网址，例如 https://github.com'
    return
  }

  const domain = extractSiteDomain(normalized)
  const rawName = form.name.trim()
  const rawDescription = form.description.trim()
  const name = rawName || domain
  const shouldFetchInBackground = !form.favicon && lastFetchedUrl.value !== normalized

  if (editingSiteId.value) {
    const target = navSites.find((item) => item.id === editingSiteId.value)
    if (target) {
      const urlChanged = target.url !== normalized
      target.url = normalized
      target.domain = domain
      target.name = name
      target.description = rawDescription
      target.favicon = urlChanged && lastFetchedUrl.value !== normalized ? '' : form.favicon
      saveNavSites()

      if (shouldFetchInBackground || (urlChanged && !target.favicon)) {
        void refreshNavSiteMetadataInBackground(target.id, normalized, !rawName, !rawDescription)
      }
    }
  } else {
    addNavSite({
      url: normalized,
      name: rawName,
      description: rawDescription,
      favicon: form.favicon,
      fetchMetadataIfMissing: shouldFetchInBackground
    })
  }

  closeEditor()
}

function handleSiteFaviconError(site: NavSite): void {
  if (!site.favicon) return
  site.favicon = ''
  saveNavSites()
}

function handleFormFaviconError(): void {
  form.favicon = ''
}

onMounted(() => {
  loadNavSites()
  hydrateMissingNavSiteFavicons()
})
</script>

<template>
  <div
    class="relative flex h-full w-full select-none flex-col overflow-y-auto bg-[#050816] px-6 py-10 text-foreground"
  >
    <!-- 背景氛围光晕 -->
    <div
      class="pointer-events-none fixed -top-28 left-1/2 h-80 w-[34rem] -translate-x-1/2 rounded-full blur-3xl"
      style="background: radial-gradient(circle, hsl(var(--primary) / 0.16), transparent 70%)"
    />
    <div
      class="pointer-events-none fixed inset-0 opacity-[0.04]"
      style="
        background-image: radial-gradient(rgba(226, 232, 240, 0.9) 1px, transparent 1px);
        background-size: 28px 28px;
      "
    />

    <div class="relative z-10 mx-auto my-auto flex w-full max-w-2xl flex-col items-center">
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
        <p class="mt-2 text-sm text-slate-400">
          选择一个站点开始浏览，支持拖拽卡片排序或在上方地址栏直接输入网址
        </p>
      </div>

      <!-- 站点卡片 -->
      <div class="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
        <div
          v-for="site in navSites"
          :key="site.id"
          role="button"
          tabindex="0"
          draggable="true"
          class="home-site-card group relative flex cursor-pointer items-center gap-4 overflow-hidden rounded-2xl border border-white/10 bg-slate-900/65 p-5 text-left backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-white/20 hover:bg-slate-900/90 active:translate-y-0"
          :class="{
            'is-dragging': draggingSiteId === site.id,
            'is-drag-over': dragOverSiteId === site.id && draggingSiteId !== site.id
          }"
          :style="getCardStyle(site)"
          @click="emit('navigate', site.url)"
          @keydown.enter.prevent="emit('navigate', site.url)"
          @mousedown.middle.prevent="emit('openInNewTab', site.url)"
          @dragstart="startSiteDrag($event, site.id)"
          @dragover.prevent="overSiteDrag($event, site.id)"
          @dragleave="leaveSiteDrag($event, site.id)"
          @drop.prevent="dropSite($event, site.id)"
          @dragend="endSiteDrag"
        >
          <!-- 悬停径向高亮 -->
          <div
            class="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full opacity-0 blur-2xl transition duration-300 group-hover:opacity-100"
            :style="{ background: site.glow || 'hsl(var(--primary) / 0.2)' }"
          />

          <!-- 站点图标 -->
          <div
            class="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-slate-950/80 shadow-inner transition duration-200 group-hover:scale-105"
          >
            <Loader2 v-if="loadingNavSiteIds[site.id]" class="h-6 w-6 animate-spin text-primary" />

            <img
              v-else-if="site.favicon"
              :src="site.favicon"
              :alt="site.name"
              draggable="false"
              referrerpolicy="no-referrer"
              class="h-8 w-8 rounded-md object-contain"
              @error="handleSiteFaviconError(site)"
            />

            <!-- 默认首字母徽章 -->
            <span v-else class="text-lg font-semibold tracking-tight text-primary">
              {{ getSiteBadgeText(site) }}
            </span>
          </div>

          <!-- 站点文字信息 -->
          <div class="relative min-w-0 flex-1 pr-1">
            <div class="flex items-center gap-1.5">
              <span class="truncate text-base font-semibold text-slate-100">{{ site.name }}</span>
              <ArrowUpRight
                class="h-4 w-4 shrink-0 text-slate-500 transition duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-200"
              />
            </div>
            <p class="mt-0.5 truncate text-xs text-slate-400">
              {{ site.description || site.url }}
            </p>
            <p class="mt-1.5 truncate font-mono text-[11px] text-slate-500">{{ site.domain }}</p>
          </div>

          <!-- 悬停操作按钮组 -->
          <div
            draggable="false"
            class="absolute right-2.5 top-2.5 z-10 flex items-center gap-0.5 rounded-lg border border-white/10 bg-slate-950/85 p-0.5 opacity-0 backdrop-blur-md transition duration-150 group-hover:opacity-100"
            @dragstart.stop.prevent
          >
            <span
              role="button"
              tabindex="0"
              title="在新标签页中打开"
              class="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
              @click.stop="emit('openInNewTab', site.url)"
              @keydown.enter.stop.prevent="emit('openInNewTab', site.url)"
            >
              <ExternalLink class="h-3.5 w-3.5" />
            </span>
            <span
              role="button"
              tabindex="0"
              title="编辑站点"
              class="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-white/10 hover:text-slate-100"
              @click.stop="openEditModal(site)"
              @keydown.enter.stop.prevent="openEditModal(site)"
            >
              <Pencil class="h-3.5 w-3.5" />
            </span>
            <span
              role="button"
              tabindex="0"
              title="删除站点"
              class="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 transition hover:bg-red-500/20 hover:text-red-300"
              @click.stop="removeNavSite(site.id)"
              @keydown.enter.stop.prevent="removeNavSite(site.id)"
            >
              <Trash2 class="h-3.5 w-3.5" />
            </span>
          </div>
        </div>

        <!-- 添加自定义网址卡片 -->
        <button
          type="button"
          class="group relative flex min-h-[98px] items-center gap-4 overflow-hidden rounded-2xl border border-dashed border-white/15 bg-slate-900/30 p-5 text-left backdrop-blur-md transition duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:bg-slate-900/70 active:translate-y-0"
          @click="openAddModal"
        >
          <div
            class="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-dashed border-white/15 bg-slate-950/60 text-slate-400 transition duration-200 group-hover:scale-105 group-hover:border-primary/50 group-hover:text-primary"
          >
            <Plus class="h-6 w-6" />
          </div>
          <div class="min-w-0 flex-1">
            <div
              class="text-base font-semibold text-slate-200 transition group-hover:text-slate-50"
            >
              添加网址
            </div>
            <p class="mt-0.5 truncate text-xs text-slate-400">自定义常用站点，自动获取网站图标</p>
          </div>
        </button>
      </div>

      <!-- 底部快捷键提示 -->
      <div
        class="mt-10 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500"
      >
        <span><kbd class="home-kbd">Ctrl+T</kbd> 新建标签</span>
        <span><kbd class="home-kbd">Ctrl+L</kbd> 聚焦地址栏</span>
        <span v-if="props.miniModeShortcut"
          ><kbd class="home-kbd">{{ props.miniModeShortcut }}</kbd> 迷你模式</span
        >
      </div>
    </div>

    <!-- 添加 / 编辑网址弹窗 -->
    <n-modal
      v-model:show="isEditorOpen"
      preset="card"
      :title="isEditing ? '编辑网址' : '添加网址'"
      class="site-editor-modal"
      :bordered="false"
      size="small"
      @after-leave="resetEditorState"
    >
      <form class="flex flex-col gap-4" @submit.prevent="submitEditor">
        <!-- 图标预览与抓取状态 -->
        <div
          class="flex items-center gap-3.5 rounded-xl border border-white/10 bg-slate-950/65 p-3"
        >
          <div
            class="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-slate-900"
          >
            <Loader2 v-if="isFetchingMeta" class="h-5 w-5 animate-spin text-primary" />
            <img
              v-else-if="form.favicon"
              :src="form.favicon"
              alt="站点图标预览"
              referrerpolicy="no-referrer"
              class="h-7 w-7 rounded object-contain"
              @error="handleFormFaviconError"
            />
            <Globe2 v-else class="h-5 w-5 text-slate-400" />
          </div>

          <div class="min-w-0 flex-1">
            <div class="truncate text-sm font-medium text-slate-100">{{ formPreviewName }}</div>
            <div
              class="mt-0.5 truncate text-xs"
              :class="{
                'text-slate-400': fetchStatus === 'idle' || fetchStatus === 'loading',
                'text-emerald-400': fetchStatus === 'success',
                'text-amber-300': fetchStatus === 'partial',
                'text-rose-400': fetchStatus === 'error'
              }"
            >
              {{ fetchMessage || formPreviewDomain }}
            </div>
          </div>

          <n-button
            size="small"
            quaternary
            :disabled="!normalizedFormUrl || isFetchingMeta"
            title="获取真实网站图标与标题"
            @click="fetchMetadataForForm(true)"
          >
            <template #icon>
              <RefreshCw class="h-3.5 w-3.5" :class="isFetchingMeta ? 'animate-spin' : ''" />
            </template>
            获取图标
          </n-button>
        </div>

        <!-- 网址 -->
        <div class="flex flex-col gap-1.5">
          <label class="text-xs font-medium text-slate-300">
            网址 <span class="text-rose-400">*</span>
          </label>
          <n-input
            v-model:value="form.url"
            placeholder="请输入网址"
            spellcheck="false"
            @update:value="handleUrlInput"
            @blur="fetchMetadataForForm(false)"
          />
          <p v-if="formError" class="text-xs text-rose-400">{{ formError }}</p>
        </div>

        <!-- 名称 -->
        <div class="flex flex-col gap-1.5">
          <label class="text-xs font-medium text-slate-300">站点名称</label>
          <n-input
            v-model:value="form.name"
            placeholder="请输入站点名称"
            @update:value="nameTouched = Boolean($event.trim())"
          />
        </div>

        <!-- 简介 -->
        <div class="flex flex-col gap-1.5">
          <label class="text-xs font-medium text-slate-300">简介（选填）</label>
          <n-input
            v-model:value="form.description"
            placeholder="请输入简介"
            @update:value="descriptionTouched = Boolean($event.trim())"
          />
        </div>

        <!-- 底部操作 -->
        <div class="mt-1 flex items-center justify-end gap-2">
          <n-button quaternary @click="closeEditor">取消</n-button>
          <n-button type="primary" attr-type="submit">
            {{ isEditing ? '保存修改' : '添加站点' }}
          </n-button>
        </div>
      </form>
    </n-modal>
  </div>
</template>

<style scoped>
.home-site-card:hover {
  box-shadow: 0 12px 32px -12px var(--site-glow);
}

.home-site-card.is-dragging {
  opacity: 0.45;
  transform: scale(0.98);
}

.home-site-card.is-drag-over {
  border-color: hsl(var(--primary) / 0.8);
  box-shadow:
    0 0 0 2px hsl(var(--primary) / 0.35),
    0 12px 32px -12px hsl(var(--primary) / 0.3);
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

<style>
.site-editor-modal {
  width: min(460px, calc(100vw - 32px));
}
</style>
