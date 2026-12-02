import { EMOJI_KEYS, EMOJI_SET } from 'virtual:apple-emoji'

/*
 * Emoji drawn with the Apple set, as Telegram does, so they look the same on every system (Windows
 * would otherwise draw its own flat ones, and no flags at all). Text keeps the real characters; only
 * the display swaps each emoji for its picture. An emoji the set has no picture for stays text.
 */

const KNOWN = new Set(EMOJI_KEYS.split(' '))
const BASE = `${import.meta.env.BASE_URL}emoji/${EMOJI_SET}/`

/**
 * One emoji: a flag (two regional indicators), a keycap, or a pictograph in emoji style (one that
 * is emoji by default, or forced by U+FE0F or a skin tone), with its skin tone, tag sequence
 * (England's flag) and any ZWJ-joined parts (families, professions). A text-style character such as
 * a plain © or ♥ is left alone, as it should be.
 */
const EMOJI_SOURCE = String.raw`\p{RI}\p{RI}|[#*0-9]️?⃣|(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}(?=️|\p{EMod}))️?\p{EMod}?(?:[\u{E0020}-\u{E007E}]+\u{E007F})?(?:‍(?:\p{Emoji_Presentation}|\p{Extended_Pictographic})️?\p{EMod}?)*`

const EMOJI_GLOBAL = new RegExp(EMOJI_SOURCE, 'gu')
const EMOJI_TEST = new RegExp(EMOJI_SOURCE, 'u')

/** Code points in hex (at least four digits) without U+FE0F, joined by "-": the picture's name. */
export function emojiKey(emoji: string): string {
  const parts: string[] = []
  for (const char of emoji) {
    const code = char.codePointAt(0)!
    if (code !== 0xfe0f) parts.push(code.toString(16).padStart(4, '0'))
  }
  return parts.join('-')
}

/** The picture for one emoji, or null when the set has none. */
export function emojiSrc(emoji: string): string | null {
  const key = emojiKey(emoji)
  return KNOWN.has(key) ? `${BASE}${key}.png` : null
}

export type EmojiPart = { t: 'text'; s: string } | { t: 'emoji'; s: string; src: string }

const cache = new Map<string, EmojiPart[]>()
const CACHE_SIZE = 800

/** Text cut into plain runs and emoji that have a picture. Results are kept for repeated renders. */
export function splitEmoji(text: string): EmojiPart[] {
  const hit = cache.get(text)
  if (hit) return hit

  let parts: EmojiPart[]
  if (!EMOJI_TEST.test(text)) {
    parts = [{ t: 'text', s: text }]
  } else {
    parts = []
    let last = 0
    let buffer = ''
    EMOJI_GLOBAL.lastIndex = 0
    for (let match = EMOJI_GLOBAL.exec(text); match; match = EMOJI_GLOBAL.exec(text)) {
      const src = emojiSrc(match[0])
      if (!src) continue
      buffer += text.slice(last, match.index)
      if (buffer) parts.push({ t: 'text', s: buffer })
      buffer = ''
      parts.push({ t: 'emoji', s: match[0], src })
      last = match.index + match[0].length
    }
    buffer += text.slice(last)
    if (buffer) parts.push({ t: 'text', s: buffer })
  }

  if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value!)
  cache.set(text, parts)
  return parts
}

export function hasEmoji(text: string): boolean {
  return EMOJI_TEST.test(text)
}

/** Every emoji in the text (with or without a picture), in order. */
export function emojiMatches(text: string): RegExpMatchArray[] {
  return [...text.matchAll(new RegExp(EMOJI_SOURCE, 'gu'))]
}

/** An <img> for an emoji, as the composer and the copy handler build it. */
export function createEmojiImage(emoji: string, src: string): HTMLImageElement {
  const image = document.createElement('img')
  image.className = 'emoji'
  image.src = src
  image.alt = emoji
  image.draggable = false
  image.dataset.emoji = ''
  return image
}

/*
 * Copying text that shows emoji pictures: the browser would drop them (Chrome copies no alt text),
 * so the selection is copied with each picture turned back into its emoji.
 */
function onCopy(event: ClipboardEvent) {
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || !selection.rangeCount || !event.clipboardData) return

  const container = document.createElement('div')
  for (let i = 0; i < selection.rangeCount; i++) container.appendChild(selection.getRangeAt(i).cloneContents())
  const images = container.querySelectorAll('img[data-emoji]')
  if (!images.length) return

  images.forEach(image => image.replaceWith(document.createTextNode((image as HTMLImageElement).alt)))
  // innerText only lays out line breaks for an element on the page: show it off screen for a moment.
  container.style.cssText = 'position:fixed;left:-99999px;top:0;white-space:pre-wrap'
  document.body.appendChild(container)
  const text = container.innerText
  container.remove()

  event.clipboardData.setData('text/plain', text)
  event.preventDefault()
}

let installed = false

/** Installs the copy handler once for the whole app. */
export function installEmojiCopy() {
  if (installed) return
  installed = true
  document.addEventListener('copy', onCopy)
}
