import type { AlbumMeta, FileMeta, LinkPreviewMeta } from '../services/e2ee/messageCodec'

export type MessageStatus = 'sending' | 'failed' | 'delivered' | 'read'

/**
 * Why a message's content is unavailable: sent before end-to-end encryption ('legacy'),
 * encrypted for a key this account no longer has ('old-key'), or corrupt ('failed').
 */
export type CipherState = 'ok' | 'legacy' | 'old-key' | 'failed'

export type UiReaction = {
  emoji: string
  count: number
  mine?: boolean
}

export type UiMessage = {
  id?: string
  clientId?: string
  senderId: string
  plainText: string
  /** Server URL of the attachment (ciphertext for end-to-end encrypted files). */
  fileUrl: string | null
  /** Key and metadata of an encrypted attachment, from the decrypted message. */
  file?: FileMeta | null
  /** Link preview made by the sender (inside the encrypted message). */
  preview?: LinkPreviewMeta | null
  /** Set on the items of an album, which are shown together as one message. */
  album?: AlbumMeta | null
  cipher?: CipherState
  /** The sender used an encryption key the user never accepted for them. */
  unknownKey?: boolean
  status?: MessageStatus
  sentAt?: string
  deliveredAtUtc?: string | null
  readAtUtc?: string | null
  replyToMessageId?: string | null
  isDeleted?: boolean
  updatedAtUtc?: string | null
  reactions?: UiReaction[]
  forwardedFromMessageId?: string | null
  forwardedFromSenderId?: string | null
  groupId?: string | null
  /** Group service message ("X added Y"), JSON written by the server; such messages have no content. */
  systemEvent?: string | null
}

export type UiConversation = {
  /** The other user, or the group id when `isGroup`. */
  peerId: string
  isGroup?: boolean
  memberCount?: number
  username: string
  displayName?: string | null
  avatarUrl?: string | null
  unreadCount: number
  lastSentAt?: string | null
  lastFileUrl?: string | null
  lastPreview?: string | null
  /** The last message as stored, to tell whether `lastPreview` is still right. */
  lastCipher?: string | null
}

export type ChatUser = {
  id: string
  username: string
  displayName?: string
  avatarUrl?: string
  bio?: string
  lastSeenUtc?: string | null
  /** The user hides their last seen from us (shown as "recently"). */
  lastSeenHidden?: boolean
  phoneNumber?: string
}

export type UserApiItem = ChatUser & {
  Id?: string
  Username?: string
  DisplayName?: string
  AvatarUrl?: string
  Bio?: string
  LastSeenUtc?: string | null
  PhoneNumber?: string
  firstName?: string
  FirstName?: string
  lastName?: string
  LastName?: string
  name?: string
  Name?: string
}

export type Contact = {
  contactId: string
  username: string
  displayName?: string
  avatarUrl?: string
  userId?: string
  id?: string
  contactUserId?: string
  peerId?: string
}

export type ServerReaction = {
  emoji?: string
  Emoji?: string
  count?: number
  Count?: number
  mine?: boolean
  Mine?: boolean
}

export type ServerMessage = {
  id?: string
  messageId?: string
  MessageId?: string

  senderId?: string
  SenderId?: string
  receiverId?: string | null
  ReceiverId?: string | null
  clientId?: string | null
  ClientId?: string | null

  encryptedText?: string
  EncryptedText?: string
  encryptedContent?: string
  EncryptedContent?: string

  fileUrl?: string | null
  FileUrl?: string | null

  sentAt?: string
  SentAt?: string
  deliveredAtUtc?: string | null
  DeliveredAtUtc?: string | null
  readAtUtc?: string | null
  ReadAtUtc?: string | null

  replyToMessageId?: string | null
  ReplyToMessageId?: string | null

  isDeleted?: boolean
  IsDeleted?: boolean
  isRead?: boolean
  IsRead?: boolean

  updatedAtUtc?: string | null
  UpdatedAtUtc?: string | null

  reactions?: ServerReaction[]
  Reactions?: ServerReaction[]

  forwardedFromMessageId?: string | null
  ForwardedFromMessageId?: string | null
  forwardedFromSenderId?: string | null
  ForwardedFromSenderId?: string | null

  groupId?: string | null
  GroupId?: string | null
  systemEvent?: string | null
  SystemEvent?: string | null
}

export type ConversationPage = {
  items: ServerMessage[]
  /** Older messages exist before the first item. */
  hasMore: boolean
  oldestId: string | null
  /** Newer messages exist after the last item (a page loaded after or around a message). */
  hasNewer: boolean
  newestId: string | null
  /** The message asked about is not in the chat (any more): this is the newest page instead. */
  anchorMissing: boolean
}