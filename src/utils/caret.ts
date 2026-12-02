/** Focuses a text field (a textarea or an editable element) with the caret after its last character. */
export function focusAtEnd(element: HTMLElement | null | undefined) {
  if (!element) return
  element.focus({ preventScroll: true })
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) {
    const end = element.value.length
    try { element.setSelectionRange(end, end) } catch { /* some input types have no caret */ }
    return
  }
  const selection = window.getSelection()
  if (!selection) return
  const range = document.createRange()
  range.selectNodeContents(element)
  // A trailing <br> only shows an empty last line: the caret goes before it.
  const last = element.lastChild
  if (last instanceof HTMLBRElement) range.setEndBefore(last)
  range.collapse(false)
  selection.removeAllRanges()
  selection.addRange(range)
}
