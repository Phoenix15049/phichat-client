import type { ObjectDirective } from 'vue'

/**
 * Centers the visible glyphs of a short text (avatar initials) instead of its line box.
 *
 * A font's line box is built from its ascent and descent, not from the letters drawn: in Vazirmatn
 * Latin capitals sit about 0.11em above the middle and Persian letters about 0.19em below it, so
 * "AS" looks high and "م" looks low in a round avatar. The ink box of the actual text is measured
 * and the text moved by the difference, so every script lands in the exact center.
 *
 * Registered globally as `v-ink-center` (see main.ts). The element is made inline-block, so the
 * transform applies; its parent does the centering (grid / flex), as before.
 */

const tracked = new Set<HTMLElement>()
const cache = new Map<string, number>()
let context: CanvasRenderingContext2D | null = null

/** Vertical offset in em that puts the ink center of `text` on the line box center. */
function offsetFor(element: HTMLElement, text: string): number | null {
  const style = getComputedStyle(element)
  const size = Number.parseFloat(style.fontSize)
  if (!size) return null

  const font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`
  const key = font + '\u0000' + text
  const cached = cache.get(key)
  if (cached !== undefined) return cached

  context ??= document.createElement('canvas').getContext('2d')
  if (!context) return null
  context.font = font
  const m = context.measureText(text)
  if (!m.fontBoundingBoxAscent || !(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent)) return null

  // Relative to the line box center the baseline is at (ascent - descent) / 2 and the ink center
  // at the baseline minus (inkAscent - inkDescent) / 2; the offset closes that gap.
  const offset = (m.fontBoundingBoxDescent - m.fontBoundingBoxAscent + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2 / size
  const rounded = Math.round(offset * 1000) / 1000

  // A font that has not loaded yet measures as the fallback; that value is not kept.
  if (document.fonts?.status !== 'loading') cache.set(key, rounded)
  return rounded
}

function apply(element: HTMLElement) {
  const text = element.textContent?.trim() ?? ''
  const offset = text ? offsetFor(element, text) : null
  element.style.transform = offset ? `translateY(${offset}em)` : ''
}

let fontsHooked = false

/** Web fonts load after the first paint: measure again once they are in. */
function hookFonts() {
  if (fontsHooked || !document.fonts) return
  fontsHooked = true
  const again = () => {
    cache.clear()
    tracked.forEach(apply)
  }
  void document.fonts.ready.then(again)
  document.fonts.addEventListener?.('loadingdone', again)
}

export const inkCenter: ObjectDirective<HTMLElement> = {
  mounted(element) {
    element.style.display = 'inline-block'
    element.style.lineHeight = '1'
    tracked.add(element)
    hookFonts()
    apply(element)
  },
  updated(element) {
    apply(element)
  },
  unmounted(element) {
    tracked.delete(element)
  }
}
