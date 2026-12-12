import { t } from '../../../i18n'
import {
  computed,
  reactive,
  watch,
  type ComputedRef,
  type Ref
} from 'vue'

import { getUserById } from '../../../services/api'
import type { AlbumMeta, FileMeta } from '../../../services/e2ee/messageCodec'
import { sendMessage } from '../../../services/signalr'

import type {
  ChatUser,
  UiConversation,
  UiMessage
} from '../../../types/chat'
import type { Outbox } from './useOutbox'
import type { SealAndSend } from '../attachments'
import type { ForwardOptions } from '../components/ChatForwardPicker.vue'

type SelectedUser =
  Pick<ChatUser, 'id' | 'username'> | null

type ChatReference = {
  id: string
  username: string
}

type ForwardOutgoingInput = {
  clientId?: string
  plainText: string
  fileUrl: string | null
  file?: FileMeta | null
  forwardedFromMessageId?: string | null
  forwardedFromSenderId?: string | null
  album?: AlbumMeta | null
}

type UseMessageForwardOptions = {
  messages: Ref<UiMessage[]>
  conversations: Ref<UiConversation[]>
  selectedUser: Ref<SelectedUser>
  selectedMessages: ComputedRef<UiMessage[]>
  selectedCount: ComputedRef<number>
  myId: Ref<string>

  getContextMessage:
    () => UiMessage | null

  closeMenu: () => void
  clearSelection: () => void
  showToast: (text: string, done?: boolean) => void

  sealAndSend: SealAndSend

  onForwardError: (error: unknown) => void

  appendOutgoingMessage: (
    peerId: string,
    input: ForwardOutgoingInput
  ) => Promise<UiMessage>

  updateConversationAfterSend: (
    peerId: string,
    message: Pick<
      UiMessage,
      'plainText' | 'fileUrl' | 'sentAt'
    >
  ) => void

  openUserChat:
    (user: ChatReference) => Promise<void>

  outbox: Outbox
}

export function useMessageForward({
  messages,
  conversations,
  selectedUser,
  selectedMessages,
  selectedCount,
  getContextMessage,
  closeMenu,
  clearSelection,
  showToast,
  sealAndSend,
  onForwardError,
  appendOutgoingMessage,
  updateConversationAfterSend,
  openUserChat,
  outbox,
  myId
}: UseMessageForwardOptions) {
  const forwardNames =
    reactive<Record<string, string>>({})

  const forwardHandles =
    reactive<Record<string, string>>({})

  const forwardPicker = reactive<{
    visible: boolean
    mode: 'single' | 'multi'
    src: UiMessage | null
    srcList: UiMessage[]
  }>({
    visible: false,
    mode: 'single',
    src: null,
    srcList: []
  })

  function openForwardPickerMulti() {
    if (!selectedCount.value) return

    forwardPicker.visible = true
    forwardPicker.mode = 'multi'
    forwardPicker.src = null

    forwardPicker.srcList = [
      ...selectedMessages.value
    ]
  }

  /** Forwards exactly these messages (an album, or a song from the player). */
  function openForwardPickerFor(list: UiMessage[]) {
    closeMenu()
    forwardPicker.mode = 'multi'
    forwardPicker.src = null
    forwardPicker.srcList = [...list]
    forwardPicker.visible = true
  }

  function openForwardPicker() {
    const message = getContextMessage()

    if (!message) return

    forwardPicker.visible = true
    forwardPicker.mode = 'single'
    forwardPicker.src = message
    forwardPicker.srcList = []

    closeMenu()
  }

  async function cacheForwardName(
    userId: string
  ) {
    if (
      forwardNames[userId] &&
      forwardHandles[userId]
    ) {
      return
    }

    const conversation =
      conversations.value.find(
        item => item.peerId === userId
      )

    if (conversation) {
      const handle =
        (conversation.username || '')
          .replace(/^@/, '')

      const label =
        conversation.displayName ||
        (handle ? `@${handle}` : '')

      if (label) {
        forwardNames[userId] = label
      }

      if (handle) {
        forwardHandles[userId] = handle
      }
    }

    try {
      const user =
        await getUserById(userId)

      const handleRaw =
        user.username ??
        user.Username ??
        ''

      const handle =
        handleRaw.replace(/^@/, '')

      const displayName =
        user.displayName?.trim() ||
        user.DisplayName?.trim() ||
        [
            user.firstName ??
            user.FirstName,

            user.lastName ??
            user.LastName
        ]
            .filter(Boolean)
            .join(' ')
            .trim() ||
        user.name?.trim() ||
        user.Name?.trim() ||
        ''

      const label =
        displayName.trim() ||
        (handle ? `@${handle}` : '')

      if (label) {
        forwardNames[userId] = label
      }

      if (handle) {
        forwardHandles[userId] = handle
      }
    } catch {}
  }

  function resolveForwardLabel(
    userId: string
  ) {
    return (
      forwardNames[userId] ||
      (
        forwardHandles[userId]
          ? `@${forwardHandles[userId]}`
          : t('common.user')
      )
    )
  }

  async function openForwardUser(
    userId: string
  ) {
    try {
      const user =
        await getUserById(userId)

      const id =
        user.id ??
        user.Id

      const username =
        user.username ??
        user.Username

      if (!id || !username) {
        showToast(t('chat.usernameNotFound'))
        return
      }

      await openUserChat({
        id,
        username:
          username.replace(/^@/, '')
      })
    } catch {
      showToast(t('chat.usernameNotFound'))
    }
  }

  /**
   * Readable messages can be forwarded (the text and the attachment key are re-encrypted
   * for the new chat; the server copies the stored ciphertext). An unreadable one cannot,
   * except an old unencrypted attachment, which is forwarded as it is.
   */
  function canForward(message: UiMessage) {
    if (!message.cipher || message.cipher === 'ok') return true
    return message.cipher === 'legacy' && !!message.fileUrl
  }

  /** What the picker forwards, oldest first. */
  const forwardSources = computed(() =>
    (forwardPicker.mode === 'single'
      ? (forwardPicker.src ? [forwardPicker.src] : [])
      : [...forwardPicker.srcList]
    ).sort((a, b) => (a.sentAt || '').localeCompare(b.sentAt || '')))

  /** The message a forward points back to (a forward of a forward keeps the original). */
  const originOf = (source: UiMessage) => source.forwardedFromMessageId || source.id || null

  function forwardOf(source: UiMessage, options: ForwardOptions): ForwardOutgoingInput {
    const text = options.hideCaptions && source.fileUrl ? '' : source.plainText
    return {
      plainText: text,
      fileUrl: source.fileUrl || null,
      file: source.file ?? null,
      forwardedFromMessageId: options.hideSender ? null : originOf(source),
      forwardedFromSenderId: options.hideSender ? null : source.forwardedFromSenderId || source.senderId || null
    }
  }

  function sendForward(
    toPeerId: string,
    source: UiMessage,
    options: ForwardOptions,
    clientId: string | null,
    album: AlbumMeta | null
  ) {
    const input = forwardOf(source, options)
    // Without the sender's name a text goes as a plain message; an attachment is still copied
    // from the original on the server, which then does not point back to it.
    const origin = !options.hideSender ? originOf(source) : source.fileUrl ? originOf(source) : null

    return outbox.send(clientId, () =>
      sealAndSend(
        toPeerId,
        {
          text: input.plainText || '',
          ...(source.file ? { file: source.file } : {}),
          ...(album ? { album } : {})
        },
        body => sendMessage(toPeerId, body, null, clientId, null, origin, options.hideSender && !!origin)
      )
    )
  }

  /** The comment typed in the picker goes first, as an ordinary message. */
  async function sendComment(toPeerId: string, text: string, inOpenChat: boolean) {
    const clientId = inOpenChat ? crypto.randomUUID() : null
    if (clientId) await appendOutgoingMessage(toPeerId, { clientId, plainText: text, fileUrl: null })
    await outbox.send(clientId, () => sealAndSend(toPeerId, { text }, body => sendMessage(toPeerId, body, null, clientId)))
    return { plainText: text, fileUrl: null, sentAt: new Date().toISOString() }
  }

  async function forwardTo(toPeerId: string, sources: UiMessage[], options: ForwardOptions) {
    const sameChat = selectedUser.value?.id === toPeerId

    let lastOutgoing: Pick<UiMessage, 'plainText' | 'fileUrl' | 'sentAt'> | null = null
    if (options.comment) lastOutgoing = await sendComment(toPeerId, options.comment, sameChat)

    // Items of one album stay together in the new chat, under a new album id.
    const albumSizes = new Map<string, number>()
    for (const source of sources) {
      if (source.album) albumSizes.set(source.album.id, (albumSizes.get(source.album.id) ?? 0) + 1)
    }
    const newAlbums = new Map<string, { id: string; next: number }>()

    function albumFor(source: UiMessage): AlbumMeta | null {
      const count = source.album ? albumSizes.get(source.album.id) ?? 0 : 0
      if (!source.album || count < 2) return null

      let entry = newAlbums.get(source.album.id)
      if (!entry) {
        entry = { id: crypto.randomUUID(), next: 0 }
        newAlbums.set(source.album.id, entry)
      }
      return { id: entry.id, index: entry.next++, count }
    }

    for (const source of sources) {
      const album = albumFor(source)
      const input = forwardOf(source, options)

      // In the open chat the forward appears at once (with a retry button if it fails).
      const clientId = sameChat ? crypto.randomUUID() : null

      lastOutgoing = clientId
        ? await appendOutgoingMessage(toPeerId, { clientId, ...input, album })
        : { plainText: input.plainText, fileUrl: input.fileUrl, sentAt: new Date().toISOString() }

      await sendForward(toPeerId, source, options, clientId, album)
    }

    if (lastOutgoing) updateConversationAfterSend(toPeerId, lastOutgoing)
  }

  async function doForward(targets: string[], options: ForwardOptions) {
    const mode = forwardPicker.mode
    const sources = forwardSources.value.filter(canForward)

    forwardPicker.visible = false

    if (!sources.length) {
      showToast(t('e2ee.cannotForward'))
      return
    }

    // The open chat last: the others are sent while its new messages are shown.
    const ordered = [...targets].sort((a, b) => Number(a === selectedUser.value?.id) - Number(b === selectedUser.value?.id))
    let failed = false

    for (const target of ordered) {
      try {
        await forwardTo(target, sources, options)
      } catch (error) {
        console.warn('forward failed', error)
        failed = true
        onForwardError(error)
      }
    }

    if (mode === 'multi') clearSelection()
    if (failed) return

    const only = targets.length === 1 ? conversations.value.find(item => item.peerId === targets[0]) : null
    showToast(only
      ? t('forward.sentTo', { name: only.peerId === myId.value ? t('menu.savedMessages') : only.displayName || '@' + only.username })
      : t('forward.sentToMany', { n: targets.length }), true)
  }

  watch(
    () =>
      messages.value
        .map(
          message =>
            message.forwardedFromSenderId
        )
        .filter(
          (id): id is string => !!id
        ),

    ids => {
      for (const id of new Set(ids)) {
        if (!forwardNames[id]) {
          cacheForwardName(id)
        }
      }
    },

    {
      immediate: true
    }
  )

  return {
    forwardPicker,
    forwardSources,
    openForwardPicker,
    openForwardPickerMulti,
    openForwardPickerFor,
    doForward,
    cacheForwardName,
    resolveForwardLabel,
    openForwardUser
  }
}