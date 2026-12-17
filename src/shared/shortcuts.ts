export type GlobalShortcutAction =
  | 'toggleVideo'
  | 'toggleMiniMode'
  | 'fullscreenVideo'
  | 'seekBackward'
  | 'seekForward'

export type GlobalShortcutMap = Record<GlobalShortcutAction, string>

export type GlobalShortcutRegistrationResult = {
  shortcuts: GlobalShortcutMap
  failed: Partial<Record<GlobalShortcutAction, string>>
}

export const GLOBAL_SHORTCUT_ACTIONS: readonly GlobalShortcutAction[] = [
  'toggleVideo',
  'toggleMiniMode',
  'fullscreenVideo',
  'seekBackward',
  'seekForward'
] as const

export const DEFAULT_GLOBAL_SHORTCUTS: GlobalShortcutMap = {
  toggleVideo: 'Alt+1',
  toggleMiniMode: 'Alt+2',
  fullscreenVideo: 'Alt+3',
  seekBackward: 'Alt+J',
  seekForward: 'Alt+K'
}

export function normalizeGlobalShortcuts(input: unknown): GlobalShortcutMap {
  const result: GlobalShortcutMap = { ...DEFAULT_GLOBAL_SHORTCUTS }
  if (!input || typeof input !== 'object') return result

  const record = input as Record<string, unknown>
  for (const action of GLOBAL_SHORTCUT_ACTIONS) {
    const value = record[action]
    if (typeof value === 'string') {
      result[action] = value.trim()
    }
  }
  return result
}
