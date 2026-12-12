import { computed, ref, shallowRef } from 'vue'
import { getConversationPaged } from '../../../services/api'
import type { OpenedMessage } from '../../../stores/e2ee'
import type { ServerMessage, UiMessage } from '../../../types/chat'
import { mapServerMessage } from '../../../utils/messageMapper'
import { fileKindOf } from './useSecureFiles'

export type SharedKind = 'photos' | 'videos' | 'files' | 'music' | 'voice' | 'links'

export type SharedLink = { url: string; host: string; title: string; message: UiMessage }

/** Where messages of Saved Messages came from; a null sender is what the user wrote there. */
export type SavedSource = { senderId: string | null; messages: UiMessage[] }

/** The most messages looked through; a page holds 100. */
const MAX_PAGES = 300
const PAGE_SIZE = 100
const LINK = /https?:\/\/[^\s<>"'`]+/g

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function linksOf(message: UiMessage): SharedLink[] {
  const urls = new Set<string>()
  if (message.preview?.url) urls.add(message.preview.url)
  for (const match of message.plainText.match(LINK) ?? []) urls.add(match.replace(/[.,;:!?)\]}»"']+$/, ''))

  return [...urls].map(url => ({
    url,
    host: hostOf(url),
    title: (message.preview?.url === url && message.preview.title) || hostOf(url),
    message
  }))
}

/**
 * How far the look through the history got: all of it, a part (it stops after MAX_PAGES pages
 * and can go on), or it failed part way. Until it ends, the lists may still grow.
 */
export type IndexStatus = 'idle' | 'scanning' | 'complete' | 'partial' | 'failed'

/** Where a look ended, per chat, to go on from there. */
type Progress = { status: IndexStatus; before?: string; scanned: number; unreadable: number; oldestAt: string | null }

type UseChatIndexOptions = {
  myId: () => string
  open: (raw: string, senderId: string, chatId: string) => Promise<OpenedMessage>
}

/**
 * What a chat has shared. Only the sender and the recipients can read a message, so the server
 * cannot tell a photo from a link: the chat's history is read and sorted here, a page at a time,
 * and the counts grow as it goes. Kept per chat until the page is left, and refreshed on each look.
 */
export function useChatIndex({ myId, open }: UseChatIndexOptions) {
  const known = new Map<string, UiMessage[]>()
  const progressOf = new Map<string, Progress>()

  /** Newest first. */
  const items = shallowRef<UiMessage[]>([])
  const scanning = ref(false)
  const chatId = ref<string | null>(null)
  const status = ref<IndexStatus>('idle')
  /** Messages looked through so far. */
  const scanned = ref(0)
  /** Of those, how many this device cannot read (sealed for a key it no longer has): what they shared is not listed. */
  const unreadable = ref(0)
  /** When the oldest message looked at was sent. */
  const oldestAt = ref<string | null>(null)
  let run = 0

  async function mapPage(source: ServerMessage[], id: string) {
    const visible = source.filter(message => !(message.isDeleted ?? message.IsDeleted) && !(message.systemEvent ?? message.SystemEvent))
    const mapped = await Promise.all(visible.map(message => mapServerMessage(message, {
      myId: myId(),
      open: (raw, senderId) => open(raw, senderId, id)
    })))
    const readable = mapped.filter(message => message.cipher !== 'old-key' && message.cipher !== 'failed')
    return { readable: readable.reverse(), unreadable: mapped.length - readable.length, count: mapped.length, oldest: mapped[0]?.sentAt ?? null }
  }

  function save(id: string, progress: Progress) {
    progressOf.set(id, progress)
    status.value = progress.status
    scanned.value = progress.scanned
    unreadable.value = progress.unreadable
    oldestAt.value = progress.oldestAt
  }

  /**
   * Reads the chat from the newest message back (or, with `resume`, on from where the last look
   * stopped), at most MAX_PAGES pages at a time.
   */
  async function scan(id: string, resume: boolean) {
    const mine = ++run
    const cached = known.get(id)
    const last = progressOf.get(id)
    const going = resume && last && (last.status === 'partial' || last.status === 'failed') && last.before

    chatId.value = id
    scanning.value = true

    const found: UiMessage[] = going ? [...(cached ?? [])] : []
    const progress: Progress = going
      ? { ...last, status: 'scanning' }
      : { status: 'scanning', scanned: 0, unreadable: 0, oldestAt: null }
    let before = going ? last!.before : undefined

    if (!going) items.value = cached ?? []
    status.value = 'scanning'
    // A fresh look at a known chat shows where the last one ended until it gets further.
    if (!going && last) {
      scanned.value = last.scanned
      unreadable.value = last.unreadable
      oldestAt.value = last.oldestAt
    }

    try {
      for (let page = 0; page < MAX_PAGES; page++) {
        const result = await getConversationPaged(id, before, PAGE_SIZE)
        const mapped = await mapPage(result.items, id)
        if (mine !== run) return

        found.push(...mapped.readable)
        progress.scanned += mapped.count
        progress.unreadable += mapped.unreadable
        progress.oldestAt = mapped.oldest ?? progress.oldestAt
        if (!last || going || progress.scanned > last.scanned) {
          scanned.value = progress.scanned
          unreadable.value = progress.unreadable
          oldestAt.value = progress.oldestAt
        }
        // A look at a known chat keeps what it had until it has seen more than that.
        if (going || !cached || found.length > cached.length) items.value = [...found]

        if (!result.hasMore || !result.oldestId) {
          before = undefined
          break
        }
        before = result.oldestId
      }

      items.value = found
      known.set(id, found)
      save(id, { ...progress, status: before ? 'partial' : 'complete', before })
    } catch (error) {
      console.warn('reading the chat history failed', error)
      if (mine !== run) return
      if (found.length > (cached?.length ?? 0) || going) {
        items.value = found
        known.set(id, found)
      }
      save(id, { ...progress, status: 'failed', before: before ?? last?.before })
    } finally {
      if (mine === run) scanning.value = false
    }
  }

  function start(id: string) {
    return scan(id, false)
  }

  /** Goes on reading older history after a look that stopped part way (a long chat, or an error). */
  function resume() {
    if (chatId.value && !scanning.value) return scan(chatId.value, true)
  }

  function stop() {
    run++
    scanning.value = false
    if (status.value === 'scanning') status.value = progressOf.get(chatId.value ?? '')?.status ?? 'idle'
  }

  /** A message was deleted while the panel is open. */
  function forget(messageId: string) {
    items.value = items.value.filter(item => item.id !== messageId)
    for (const [id, list] of known) known.set(id, list.filter(item => item.id !== messageId))
  }

  /** Saved copies of decrypted history go with the page. */
  function reset() {
    stop()
    known.clear()
    progressOf.clear()
    items.value = []
    chatId.value = null
    status.value = 'idle'
    scanned.value = 0
    unreadable.value = 0
    oldestAt.value = null
  }

  const shared = computed(() => {
    const result = { photos: [] as UiMessage[], videos: [] as UiMessage[], files: [] as UiMessage[], music: [] as UiMessage[], voice: [] as UiMessage[], links: [] as SharedLink[] }

    for (const message of items.value) {
      if (message.fileUrl) {
        const kind = fileKindOf(message)
        if (kind === 'image') result.photos.push(message)
        else if (kind === 'video') result.videos.push(message)
        else if (kind === 'voice') result.voice.push(message)
        else if (kind === 'audio') result.music.push(message)
        else result.files.push(message)
      }
      if (message.plainText) result.links.push(...linksOf(message))
    }

    return result
  })

  /** Photos and videos together, newest first. */
  const media = computed(() => items.value.filter(message => {
    if (!message.fileUrl) return false
    const kind = fileKindOf(message)
    return kind === 'image' || kind === 'video'
  }))

  /** Saved Messages: the people things were saved from, the most used first. */
  const sources = computed<SavedSource[]>(() => {
    const groups = new Map<string | null, UiMessage[]>()
    for (const message of items.value) {
      const key = message.forwardedFromSenderId ?? null
      const list = groups.get(key)
      if (list) list.push(message)
      else groups.set(key, [message])
    }
    return [...groups].map(([senderId, messages]) => ({ senderId, messages })).sort((a, b) => b.messages.length - a.messages.length)
  })

  const total = computed(() => items.value.length)

  return {
    chatId, items, scanning, status, scanned, unreadable, oldestAt,
    shared, media, sources, total, start, resume, stop, forget, reset
  }
}

export type ChatIndex = ReturnType<typeof useChatIndex>
