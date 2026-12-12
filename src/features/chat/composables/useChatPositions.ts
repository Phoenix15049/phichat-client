/**
 * Where the user left each chat, as in Telegram: the message at the top of the screen and how far
 * it sat from the top. A chat left at its newest messages has no entry and opens at the bottom.
 *
 * Kept in localStorage per account, so it lasts across reloads. Only ids and pixel offsets are
 * stored, never message content.
 */
export type ChatPosition = {
  /** The message at the top edge of the list. */
  messageId: string
  /** Its top relative to the top of the list, in pixels (negative when partly scrolled past). */
  offset: number
  /** When this was saved, to forget the oldest entries first. */
  at: number
}

/** Chats remembered at most; the least recently left are dropped. */
const MAX_CHATS = 200

export function useChatPositions(accountId: () => string | null | undefined) {
  const keyOf = () => {
    const id = accountId()
    return id ? `phi.chatPos.${id}` : null
  }

  function readAll(): Record<string, ChatPosition> {
    const key = keyOf()
    if (!key) return {}
    try {
      const value = JSON.parse(localStorage.getItem(key) || '{}')
      return value && typeof value === 'object' ? value : {}
    } catch {
      return {}
    }
  }

  function writeAll(all: Record<string, ChatPosition>) {
    const key = keyOf()
    if (!key) return
    try {
      localStorage.setItem(key, JSON.stringify(all))
    } catch {}
  }

  function get(chatId: string): ChatPosition | null {
    const entry = readAll()[chatId]
    return entry && typeof entry.messageId === 'string' && Number.isFinite(entry.offset) ? entry : null
  }

  function set(chatId: string, position: Omit<ChatPosition, 'at'>) {
    const all = readAll()
    all[chatId] = { ...position, offset: Math.round(position.offset), at: Date.now() }

    const ids = Object.keys(all)
    if (ids.length > MAX_CHATS) {
      ids.sort((a, b) => all[a].at - all[b].at)
      for (const id of ids.slice(0, ids.length - MAX_CHATS)) delete all[id]
    }
    writeAll(all)
  }

  function forget(chatId: string) {
    const all = readAll()
    if (!(chatId in all)) return
    delete all[chatId]
    writeAll(all)
  }

  return { get, set, forget }
}
