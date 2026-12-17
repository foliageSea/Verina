<script setup lang="ts">
import { RotateCcw, X } from 'lucide-vue-next'
import { NButton } from 'naive-ui'
import { computed, onUnmounted, ref, watch } from 'vue'
import {
  DEFAULT_GLOBAL_SHORTCUTS,
  GLOBAL_SHORTCUT_ACTIONS,
  type GlobalShortcutAction,
  type GlobalShortcutMap
} from '../../../shared/shortcuts'

const props = defineProps<{
  shortcuts: GlobalShortcutMap
  failed: Partial<Record<GlobalShortcutAction, string>>
  active: boolean
}>()

const emit = defineEmits<{
  update: [shortcuts: GlobalShortcutMap]
  reset: []
  recordingChange: [recording: boolean]
}>()

type ShortcutMeta = {
  action: GlobalShortcutAction
  label: string
}

const SHORTCUT_ITEMS: ShortcutMeta[] = [
  { action: 'toggleVideo', label: '播放 / 暂停视频' },
  { action: 'toggleMiniMode', label: '切换迷你模式' },
  { action: 'fullscreenVideo', label: '视频网页全屏' },
  { action: 'seekBackward', label: '视频后退 2 秒' },
  { action: 'seekForward', label: '视频前进 2 秒' }
]

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'ShiftLeft',
  'ShiftRight',
  'AltLeft',
  'AltRight',
  'MetaLeft',
  'MetaRight'
])

const SPECIAL_CODE_MAP: Record<string, string> = {
  Space: 'Space',
  Tab: 'Tab',
  Enter: 'Return',
  NumpadEnter: 'Return',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
  NumpadAdd: 'numadd',
  NumpadSubtract: 'numsub',
  NumpadMultiply: 'nummult',
  NumpadDivide: 'numdiv',
  NumpadDecimal: 'numdec'
}

const recordingAction = ref<GlobalShortcutAction | null>(null)
const previewModifiers = ref<string[]>([])
const validationError = ref<{ action: GlobalShortcutAction; message: string } | null>(null)

const isModified = computed(() =>
  GLOBAL_SHORTCUT_ACTIONS.some(
    (action) => props.shortcuts[action] !== DEFAULT_GLOBAL_SHORTCUTS[action]
  )
)

function getActionLabel(action: GlobalShortcutAction): string {
  return SHORTCUT_ITEMS.find((item) => item.action === action)?.label ?? action
}

function formatAccelerator(accelerator: string): string {
  if (!accelerator) return '未设置'
  return accelerator.split('+').join(' + ')
}

function getModifiersFromEvent(event: KeyboardEvent): string[] {
  const modifiers: string[] = []
  if (event.ctrlKey) modifiers.push('Ctrl')
  if (event.altKey) modifiers.push('Alt')
  if (event.shiftKey) modifiers.push('Shift')
  if (event.metaKey) modifiers.push('Super')
  return modifiers
}

function mapCodeToAcceleratorKey(code: string): string | null {
  if (/^Key([A-Z])$/.test(code)) return code.slice(3)
  if (/^Digit([0-9])$/.test(code)) return code.slice(5)
  if (/^Numpad([0-9])$/.test(code)) return `num${code.slice(6)}`
  if (/^F([1-9]|1\d|2[0-4])$/.test(code)) return code
  return SPECIAL_CODE_MAP[code] ?? null
}

function stopRecording(): void {
  if (!recordingAction.value) return
  recordingAction.value = null
  previewModifiers.value = []
  validationError.value = null
  window.removeEventListener('keydown', handleKeyDown, true)
  window.removeEventListener('keyup', handleKeyUp, true)
  emit('recordingChange', false)
}

function startRecording(action: GlobalShortcutAction): void {
  if (recordingAction.value === action) {
    stopRecording()
    return
  }

  const wasRecording = recordingAction.value !== null
  recordingAction.value = action
  previewModifiers.value = []
  validationError.value = null

  if (!wasRecording) {
    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('keyup', handleKeyUp, true)
    emit('recordingChange', true)
  }
}

function handleKeyUp(event: KeyboardEvent): void {
  if (!recordingAction.value) return
  previewModifiers.value = getModifiersFromEvent(event)
}

function handleKeyDown(event: KeyboardEvent): void {
  const action = recordingAction.value
  if (!action) return

  event.preventDefault()
  event.stopPropagation()

  const modifiers = getModifiersFromEvent(event)

  if (event.code === 'Escape' && modifiers.length === 0) {
    stopRecording()
    return
  }

  if ((event.code === 'Backspace' || event.code === 'Delete') && modifiers.length === 0) {
    clearShortcut(action)
    stopRecording()
    return
  }

  if (MODIFIER_CODES.has(event.code)) {
    previewModifiers.value = modifiers
    return
  }

  const mainKey = mapCodeToAcceleratorKey(event.code)
  if (!mainKey) {
    validationError.value = { action, message: '暂不支持该按键' }
    return
  }

  const isFunctionKey = /^F([1-9]|1\d|2[0-4])$/.test(mainKey)
  if (modifiers.length === 0 && !isFunctionKey) {
    validationError.value = { action, message: '普通按键需搭配 Ctrl / Alt / Shift 使用' }
    return
  }

  const accelerator = [...modifiers, mainKey].join('+')
  const conflictAction = GLOBAL_SHORTCUT_ACTIONS.find(
    (item) =>
      item !== action && props.shortcuts[item].toLowerCase() === accelerator.toLowerCase()
  )

  if (conflictAction) {
    validationError.value = {
      action,
      message: `已被「${getActionLabel(conflictAction)}」占用`
    }
    return
  }

  const nextShortcuts: GlobalShortcutMap = {
    ...props.shortcuts,
    [action]: accelerator
  }
  stopRecording()
  emit('update', nextShortcuts)
}

function clearShortcut(action: GlobalShortcutAction): void {
  if (!props.shortcuts[action]) return
  emit('update', {
    ...props.shortcuts,
    [action]: ''
  })
}

function resetShortcuts(): void {
  stopRecording()
  emit('reset')
}

function getRowError(action: GlobalShortcutAction): string {
  if (validationError.value?.action === action) {
    return validationError.value.message
  }
  if (props.failed[action]) {
    return '注册失败，可能已被其他程序占用'
  }
  return ''
}

watch(
  () => props.active,
  (isActive) => {
    if (!isActive) stopRecording()
  }
)

onUnmounted(() => {
  stopRecording()
})
</script>

<template>
  <div class="shortcut-settings">
    <div class="shortcut-section-header">
      <div>
        <div class="settings-title">全局快捷键</div>
        <div class="shortcut-section-desc">点击快捷键后按下新组合键，按 Esc 取消，按 Backspace 清空</div>
      </div>
      <n-button
        size="tiny"
        quaternary
        :disabled="!isModified"
        title="恢复默认快捷键"
        @click="resetShortcuts"
      >
        <template #icon>
          <RotateCcw class="h-3.5 w-3.5" />
        </template>
        恢复默认
      </n-button>
    </div>

    <div class="shortcut-list">
      <div v-for="item in SHORTCUT_ITEMS" :key="item.action" class="shortcut-row">
        <div class="shortcut-info">
          <div class="shortcut-label">{{ item.label }}</div>
          <div v-if="getRowError(item.action)" class="shortcut-error">
            {{ getRowError(item.action) }}
          </div>
        </div>

        <div class="shortcut-controls">
          <button
            type="button"
            class="shortcut-recorder"
            :class="{
              'is-recording': recordingAction === item.action,
              'is-empty': !shortcuts[item.action] && recordingAction !== item.action,
              'is-error': Boolean(getRowError(item.action))
            }"
            @click="startRecording(item.action)"
          >
            <template v-if="recordingAction === item.action">
              {{
                previewModifiers.length > 0
                  ? `${previewModifiers.join(' + ')} + ...`
                  : '请按下快捷键...'
              }}
            </template>
            <template v-else>
              {{ formatAccelerator(shortcuts[item.action]) }}
            </template>
          </button>

          <button
            v-if="shortcuts[item.action] && recordingAction !== item.action"
            type="button"
            class="shortcut-clear"
            title="清空快捷键"
            @click="clearShortcut(item.action)"
          >
            <X class="h-3.5 w-3.5" />
          </button>
          <span v-else class="shortcut-clear-placeholder" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.shortcut-settings {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.shortcut-section-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.shortcut-section-desc {
  margin-top: 2px;
  font-size: 12px;
  color: #94a3b8;
}

.shortcut-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.shortcut-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.shortcut-info {
  min-width: 0;
  flex: 1;
}

.shortcut-label {
  font-size: 13px;
  color: #e2e8f0;
}

.shortcut-error {
  margin-top: 2px;
  font-size: 11px;
  color: #f87171;
}

.shortcut-controls {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.shortcut-recorder {
  min-width: 148px;
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid rgba(148, 163, 184, 0.24);
  background: rgba(15, 23, 42, 0.72);
  color: #f8fafc;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  text-align: center;
  cursor: pointer;
  transition:
    border-color 150ms ease,
    background 150ms ease,
    box-shadow 150ms ease,
    color 150ms ease;
}

.shortcut-recorder:hover {
  border-color: hsl(var(--primary) / 0.7);
  background: rgba(15, 23, 42, 0.92);
}

.shortcut-recorder.is-empty {
  color: #64748b;
  font-family: inherit;
}

.shortcut-recorder.is-recording {
  border-color: hsl(var(--primary));
  background: hsl(var(--primary) / 0.14);
  color: hsl(var(--primary));
  box-shadow: 0 0 0 2px hsl(var(--primary) / 0.24);
  font-family: inherit;
}

.shortcut-recorder.is-error:not(.is-recording) {
  border-color: rgba(248, 113, 113, 0.6);
}

.shortcut-clear {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #64748b;
  cursor: pointer;
  transition:
    background 150ms ease,
    color 150ms ease;
}

.shortcut-clear:hover {
  background: rgba(148, 163, 184, 0.14);
  color: #f8fafc;
}

.shortcut-clear-placeholder {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
}
</style>
