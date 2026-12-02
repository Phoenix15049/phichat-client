import { createEmojiImage, emojiMatches, emojiSrc, splitEmoji } from './appleEmoji'

/*
 * Plain-text editing in an editable <div> whose emoji show as Apple pictures (a textarea can only
 * show the system's glyphs). The element only ever holds text nodes, emoji <img>s and, when the
 * text ends with a line break, one trailing <br data-tail> that lets that empty last line show.
 * The text is what the user typed: each picture counts as its emoji (its alt), each "\n" as a break.
 */

/** The text an editor (or part of one, as a fragment) holds. */
export function readText(root: Node): string {
  let text = ''
  const walk = (node: Node, first: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      text += (node as Text).data
      return
    }
    if (!(node instanceof Element)) {
      node.childNodes.forEach((child, i) => walk(child, i === 0))
      return
    }
    if (node instanceof HTMLImageElement) {
      text += node.alt
      return
    }
    // Line breaks are "\n" in the text here; a <br> is only ever our tail or the placeholder the
    // browser puts into a line it has just emptied, never a line of its own.
    if (node instanceof HTMLBRElement) return
    // A block the browser made (a pasted or dropped line): it starts a new line.
    const block = /^(DIV|P|LI|H[1-6]|BLOCKQUOTE|PRE)$/.test(node.tagName)
    if (block && !first && text && !text.endsWith('\n')) text += '\n'
    node.childNodes.forEach((child, i) => walk(child, i === 0))
  }
  walk(root, true)
  return text.replace(/ /g, ' ')
}

/** Text as editor content: text nodes and emoji pictures. */
export function textToFragment(text: string): DocumentFragment {
  const fragment = document.createDocumentFragment()
  for (const part of splitEmoji(text)) {
    fragment.appendChild(part.t === 'text' ? document.createTextNode(part.s) : createEmojiImage(part.s, part.src))
  }
  return fragment
}

/** Keeps a single <br data-tail> at the end exactly when the text ends with a line break. */
export function fixTail(root: HTMLElement) {
  root.querySelectorAll('br[data-tail]').forEach(br => br.remove())
  if (readText(root).endsWith('\n')) {
    const br = document.createElement('br')
    br.setAttribute('data-tail', '')
    root.appendChild(br)
  }
}

/** Replaces the whole content with this text. */
export function render(root: HTMLElement, text: string) {
  root.replaceChildren(textToFragment(text))
  fixTail(root)
}

/**
 * Whether the content is not in its plain form: an emoji still typed as text (from the system's
 * emoji panel or keyboard), or an element the browser added.
 */
export function needsNormalizing(root: HTMLElement): boolean {
  for (const node of root.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (emojiMatches((node as Text).data).some(match => emojiSrc(match[0]))) return true
    } else if (!(node instanceof HTMLImageElement && node.hasAttribute('data-emoji')) && !(node instanceof HTMLBRElement && node.hasAttribute('data-tail'))) {
      return true
    }
  }
  return false
}

/** Where the caret is, counted in characters of the text; null when it is not in the editor. */
export function caretOffset(root: HTMLElement): number | null {
  const selection = window.getSelection()
  if (!selection?.rangeCount) return null
  const range = selection.getRangeAt(0)
  if (!root.contains(range.endContainer)) return null
  const before = document.createRange()
  before.selectNodeContents(root)
  before.setEnd(range.endContainer, range.endOffset)
  return readText(before.cloneContents()).length
}

/** Puts the caret after this many characters of the text (content in its plain form). */
export function setCaretOffset(root: HTMLElement, offset: number) {
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  let left = offset
  let placed = false

  for (const node of root.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const length = (node as Text).data.length
      if (left <= length) {
        range.setStart(node, left)
        placed = true
        break
      }
      left -= length
    } else if (node instanceof HTMLImageElement) {
      if (left <= 0) {
        range.setStartBefore(node)
        placed = true
        break
      }
      left -= node.alt.length
      if (left <= 0) {
        range.setStartAfter(node)
        placed = true
        break
      }
    } else if (node instanceof HTMLBRElement) {
      range.setStartBefore(node)
      placed = true
      break
    }
  }

  if (!placed) {
    range.selectNodeContents(root)
    range.collapse(false)
  }
  range.collapse(true)
  selection.removeAllRanges()
  selection.addRange(range)
}

/** The editor's selection, when it is inside the editor. */
export function selectionIn(root: HTMLElement): Range | null {
  const selection = window.getSelection()
  if (!selection?.rangeCount) return null
  const range = selection.getRangeAt(0)
  return root.contains(range.commonAncestorContainer) ? range : null
}

/**
 * Types text at the caret (or over the selection; at the end when the caret is elsewhere), drawing
 * its emoji as pictures, and leaves the caret after it.
 */
export function insertText(root: HTMLElement, text: string, at?: Range | null) {
  const before = (() => {
    const range = at && root.contains(at.commonAncestorContainer) ? at : selectionIn(root)
    if (!range) return readText(root).length
    const start = document.createRange()
    start.selectNodeContents(root)
    start.setEnd(range.startContainer, range.startOffset)
    return readText(start.cloneContents()).length
  })()
  const range = at && root.contains(at.commonAncestorContainer) ? at : selectionIn(root)
  const all = readText(root)
  let end = before
  if (range) {
    const upTo = document.createRange()
    upTo.selectNodeContents(root)
    upTo.setEnd(range.endContainer, range.endOffset)
    end = readText(upTo.cloneContents()).length
  }
  // Rebuilding from the text keeps the content in its plain form whatever the selection held.
  render(root, all.slice(0, before) + text + all.slice(end))
  setCaretOffset(root, before + text.length)
}
