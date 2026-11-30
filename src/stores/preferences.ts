import { defineStore } from 'pinia'
import { computed, reactive, ref, watch } from 'vue'
import {
  DEFAULT_QUICK_REACTIONS,
  DEFAULT_REACTIONS,
  sanitizeQuickReactions,
  sanitizeReactions
} from '../features/emoji/reactions'

export type ThemePreference = 'system' | 'light' | 'dark'

type Preferences = {
  theme: ThemePreference
  /** Message text size in px. */
  textSize: number
  /** Enter sends (Shift+Enter for a new line); otherwise Ctrl/Cmd+Enter sends. */
  sendWithEnter: boolean
  /** Message bubble corner radius in px (like Telegram's "message corners"). */
  bubbleRadius: number
  /** A thin outline around message bubbles. */
  bubbleBorder: boolean
  /** Fetch a preview (via the server) for links in messages you write. */
  linkPreviews: boolean
  /** Notify about new messages on this device (needs the browser's permission). */
  notifications: boolean
  notificationSound: boolean
  /** Show the sender and message text in notifications; otherwise only "New message". */
  notificationPreview: boolean
  /** Reactions offered on messages (at most 32). */
  reactions: string[]
  /** The few shown in the quick bar; a subset of `reactions`. */
  quickReactions: string[]
}

/** Read by the inline script in index.html too, so the theme applies before the app loads. */
export const PREFERENCES_KEY = 'phi.prefs'

export const BUBBLE_RADIUS_MIN = 4
export const BUBBLE_RADIUS_MAX = 24

const DEFAULTS: Preferences = {
  theme: 'system',
  textSize: 15,
  sendWithEnter: true,
  bubbleRadius: 16,
  bubbleBorder: false,
  linkPreviews: true,
  notifications: true,
  notificationSound: true,
  notificationPreview: true,
  reactions: [...DEFAULT_REACTIONS],
  quickReactions: [...DEFAULT_QUICK_REACTIONS]
}

const BOOLEAN_KEYS = ['sendWithEnter', 'bubbleBorder', 'linkPreviews', 'notifications', 'notificationSound', 'notificationPreview'] as const

export const TEXT_SIZE_MIN = 12
export const TEXT_SIZE_MAX = 20

/** The setting used to be one of three names. */
const OLD_TEXT_SIZES: Record<string, number> = { small: 13, medium: 15, large: 17 }

function readTextSize(stored: unknown): number {
  const size = typeof stored === 'string' ? OLD_TEXT_SIZES[stored] : Number(stored)
  return Number.isFinite(size) ? Math.min(TEXT_SIZE_MAX, Math.max(TEXT_SIZE_MIN, Math.round(size))) : DEFAULTS.textSize
}

function load(): Preferences {
  try {
    const stored = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || '{}')
    const radius = Number(stored.bubbleRadius)
    const loaded: Preferences = {
      ...DEFAULTS,
      theme: ['system', 'light', 'dark'].includes(stored.theme) ? stored.theme : DEFAULTS.theme,
      textSize: readTextSize(stored.textSize),
      bubbleRadius: Number.isFinite(radius)
        ? Math.min(BUBBLE_RADIUS_MAX, Math.max(BUBBLE_RADIUS_MIN, Math.round(radius)))
        : DEFAULTS.bubbleRadius
    }
    for (const key of BOOLEAN_KEYS) {
      if (typeof stored[key] === 'boolean') loaded[key] = stored[key]
    }
    loaded.reactions = sanitizeReactions(stored.reactions)
    loaded.quickReactions = sanitizeQuickReactions(stored.quickReactions, loaded.reactions)
    return loaded
  } catch {
    return { ...DEFAULTS, reactions: [...DEFAULTS.reactions], quickReactions: [...DEFAULTS.quickReactions] }
  }
}

const media = typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null

/** Per-device appearance and behaviour settings (not synced to the account). */
export const usePreferencesStore = defineStore('preferences', () => {
  const prefs = reactive<Preferences>(load())
  const systemDark = ref(!!media?.matches)
  media?.addEventListener('change', event => { systemDark.value = event.matches })

  /** The theme actually shown (resolves "system"). */
  const isDark = computed(() => prefs.theme === 'dark' || (prefs.theme === 'system' && systemDark.value))

  function apply() {
    const root = document.documentElement
    root.classList.toggle('dark', isDark.value)
    root.style.setProperty('--chat-font-size', `${prefs.textSize}px`)
    root.style.setProperty('--bubble-radius', `${prefs.bubbleRadius}px`)
    // The "tail" corner stays small, proportional to the chosen radius.
    root.style.setProperty('--bubble-tail-radius', `${Math.max(3, Math.round(prefs.bubbleRadius / 3))}px`)
    root.style.setProperty('--bubble-border', prefs.bubbleBorder ? '1px' : '0px')
    // Outlined bubbles keep a small corner instead of the tail (the tail cannot carry the outline).
    root.classList.toggle('bubble-bordered', prefs.bubbleBorder)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark.value ? '#17212b' : '#ffffff')
  }

  watch(prefs, () => {
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs)) } catch {}
  }, { deep: true })

  // Synchronous so the class changes in the same tick as the setting.
  watch([() => ({ ...prefs }), isDark], apply, { flush: 'sync' })
  apply()

  /** Switches to the opposite of what is shown now (leaving "follow system"). */
  function toggleDark() {
    prefs.theme = isDark.value ? 'light' : 'dark'
  }

  return { prefs, isDark, toggleDark }
})
