// src/services/api.ts
import axios, { AxiosError, type AxiosRequestConfig } from 'axios'
import { API_BASE_URL, toAbsoluteServerUrl } from '../config/server'
import { getToken, clearAuthLocal, clearDrafts, clearToken, isJwtExpired, setToken } from './auth'
import { i18n, t } from '../i18n'
import { deleteOtherIdentities } from './e2ee/keyStore'
import { isGroupChat } from './chatKinds'
import type { KeyBackup } from './e2ee/primitives'
import type {
  Contact,
  ConversationPage,
  ServerMessage,
  UserApiItem
} from '../types/chat'


export const API = axios.create({
  baseURL: API_BASE_URL,
  // Needed for the HttpOnly refresh-token cookie when the API is on another origin.
  withCredentials: true
})

// ---------------- Session / token refresh ----------------

export type AuthResponse = {
  token: string
  expiresAtUtc: string
  userId: string
  username: string
}

/** Refresh this long before the access token actually expires. */
const REFRESH_MARGIN_SECONDS = 30

let refreshInFlight: Promise<string | null> | null = null
let sessionExpiredHandler: (() => void) | null = null

/** Called once the session cannot be renewed (refresh token missing, expired or revoked). */
export function onSessionExpired(handler: () => void) {
  sessionExpiredHandler = handler
}

/**
 * Something other than the API (the hub) was refused with 401. A refused refresh means the session
 * was ended, e.g. from another device: the same sign-out as a 401 from the API.
 */
export async function verifySessionAfterRejection(): Promise<void> {
  try {
    if (!(await refreshAccessToken())) sessionExpiredHandler?.()
  } catch {
    // Offline or the server is down: the session may be fine.
  }
}

function isAuthEndpoint(url?: string) {
  return !!url && /(^|\/)auth\//.test(url)
}

/**
 * Exchanges the refresh-token cookie for a new access token.
 * Concurrent callers share one request; resolves to null when the session is over.
 */
export function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async () => {
    try {
      const { data } = await API.post<AuthResponse>('/auth/refresh')
      if (!data?.token) return null
      setToken(data.token)
      return data.token
    } catch (err) {
      const status = (err as AxiosError)?.response?.status
      if (status === 401) {
        clearToken()
        return null
      }
      // Network / server error: keep the current token, the caller may retry later.
      throw err
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}

/** A usable access token, refreshing it first when it is expired or about to expire. */
export async function getValidAccessToken(): Promise<string | null> {
  const token = getToken()
  if (token && !isJwtExpired(token, REFRESH_MARGIN_SECONDS)) return token
  if (!token) return null

  try {
    return await refreshAccessToken()
  } catch {
    return token
  }
}

API.interceptors.request.use(async config => {
  if (isAuthEndpoint(config.url)) return config

  const token = await getValidAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

API.interceptors.response.use(
  response => response,
  async (error: AxiosError) => {
    const original = error.config as (AxiosRequestConfig & { _retried?: boolean }) | undefined

    if (
      error.response?.status !== 401 ||
      !original ||
      original._retried ||
      isAuthEndpoint(original.url)
    ) {
      throw error
    }

    original._retried = true

    let token: string | null = null
    try {
      token = await refreshAccessToken()
    } catch {
      throw error
    }

    if (!token) {
      sessionExpiredHandler?.()
      throw error
    }

    original.headers = { ...(original.headers ?? {}), Authorization: `Bearer ${token}` }
    return API(original)
  }
)

/**
 * Human-readable message from an API error, in the UI language when the server's error
 * code is known; otherwise ProblemDetails `detail`, the first validation error, or `fallback`.
 */
export function getErrorMessage(err: unknown, fallback?: string): string {
  const e = err as AxiosError<any>
  const data = e?.response?.data
  const defaultMessage = fallback ?? t('errors.generic')

  if (!e?.response) {
    // Hub and encryption errors carry a code without an HTTP response.
    const code = getErrorCode(err)
    if (code && i18n.global.te(`errors.${code}`)) return t(`errors.${code}`)
    return e?.message === 'Network Error' ? t('errors.network') : defaultMessage
  }

  const code = getErrorCode(err) ?? (e.response.status === 429 ? 'rate_limited' : null)
  if (code && i18n.global.te(`errors.${code}`)) return t(`errors.${code}`)

  if (typeof data === 'string' && data.trim()) return data

  if (data && typeof data === 'object') {
    if (data.errors && typeof data.errors === 'object') {
      const first = Object.values(data.errors as Record<string, string[]>).flat()[0]
      if (first) return first
    }
    if (typeof data.detail === 'string' && data.detail) return data.detail
    if (typeof data.title === 'string' && data.title) return data.title
  }

  return defaultMessage
}

/**
 * Machine-readable error code (e.g. "no_account") from a ProblemDetails response, an
 * E2eeError, or a hub error ("HubException: code: message").
 */
export function getErrorCode(err: unknown): string | null {
  const data = (err as AxiosError<any>)?.response?.data
  if (data && typeof data === 'object' && typeof data.code === 'string') return data.code

  const code = (err as { code?: unknown })?.code
  if ((err as Error)?.name === 'E2eeError' && typeof code === 'string') return code

  const hub = /HubException: ([a-z_]+):/.exec(String((err as Error)?.message ?? ''))
  return hub ? hub[1] : null
}

// ---------------- Auth ----------------

/** Stores a fresh sign-in. Clears per-user local data left by a previous account. */
export function storeTokenFromAuthResponse(data: Partial<AuthResponse> | null | undefined) {
  const token = data?.token ?? ''
  if (!token) return
  clearAuthLocal()
  setToken(token)
}

export async function loginWithPassword(username: string, password: string): Promise<AuthResponse> {
  const { data } = await API.post<AuthResponse>('/auth/login', { username, password })
  return data
}

export interface RequestSmsCodeRequest {
  phoneNumber: string;
}
export interface LoginWithSmsRequest {
  phoneNumber: string;
  code: string;
}
export interface RegisterWithPhoneRequest {
  username: string;
  password: string;
  /** From verifyPhone(); proves the phone number was verified by SMS. */
  registrationToken: string;
}
export type VerifyPhoneResponse = {
  isNewUser: boolean
  registrationToken?: string | null
  auth?: AuthResponse | null
}

export async function requestSmsCode(payload: RequestSmsCodeRequest) {
  await API.post("/auth/request-sms-code", payload);
}

/** Verifies an SMS code: signs in an existing account, or returns a registration token. */
export async function verifyPhone(payload: LoginWithSmsRequest): Promise<VerifyPhoneResponse> {
  const { data } = await API.post<VerifyPhoneResponse>("/auth/verify-phone", payload);
  return data;
}

export async function loginWithSms(payload: LoginWithSmsRequest): Promise<AuthResponse> {
  const { data } = await API.post<AuthResponse>("/auth/login-sms", payload);
  return data;
}

export async function registerWithPhone(payload: RegisterWithPhoneRequest): Promise<AuthResponse> {
  const { data } = await API.post<AuthResponse>("/auth/register-phone", payload);
  return data;
}

/**
 * Revokes the session on the server (best effort) and forgets local auth data, including
 * this device's encryption key: signing in again needs the recovery passphrase.
 */
export async function logout() {
  try {
    await API.post('/auth/logout')
  } catch {}
  // The server drops the session's push subscription; drop the browser side too.
  try {
    const registration = await navigator.serviceWorker?.getRegistration()
    await (await registration?.pushManager.getSubscription())?.unsubscribe()
  } catch {}
  clearAuthLocal()
  clearDrafts()
  await deleteOtherIdentities(null)
}

// ---------------- Users / contacts ----------------

/** Avatars are stored as server-relative paths; make them loadable from the app origin. */
function withAbsoluteAvatar<T extends { avatarUrl?: string | null; AvatarUrl?: string | null }>(user: T): T {
  if (!user) return user
  const raw = user.avatarUrl ?? user.AvatarUrl
  return raw ? { ...user, avatarUrl: toAbsoluteServerUrl(raw) } : user
}

// ---------------- End-to-end encryption keys ----------------

export type PublicIdentityKey = {
  userId: string
  keyId: string
  publicKey: string
  createdAtUtc: string
  revokedAtUtc?: string | null
}

export type MyIdentityKey = {
  keyId: string
  publicKey: string
  createdAtUtc: string
  backup: KeyBackup
}

export type PublishIdentityKeyPayload = { publicKey: string; backup: KeyBackup }

/** The signed-in user's key and its encrypted backup, or null before the first setup. */
export async function getMyIdentityKey(): Promise<MyIdentityKey | null> {
  const res = await API.get<MyIdentityKey | ''>('/keys/me')
  return res.status === 204 || !res.data ? null : res.data
}

export async function createIdentityKey(payload: PublishIdentityKeyPayload): Promise<MyIdentityKey> {
  return (await API.post<MyIdentityKey>('/keys/me', payload)).data
}

/** Replaces the key (lost passphrase): earlier messages become unreadable on every device. */
export async function replaceIdentityKey(payload: PublishIdentityKeyPayload): Promise<MyIdentityKey> {
  return (await API.put<MyIdentityKey>('/keys/me', payload)).data
}

export async function updateKeyBackup(keyId: string, backup: KeyBackup): Promise<void> {
  await API.put('/keys/me/backup', { keyId, backup })
}

/** A user's current public key, or null if they have not set up encryption yet. */
export async function getActiveIdentityKey(userId: string): Promise<PublicIdentityKey | null> {
  try {
    return (await API.get<PublicIdentityKey>(`/keys/${userId}`)).data
  } catch (err) {
    if (getErrorCode(err) === 'no_identity_key') return null
    throw err
  }
}

/** A specific (possibly replaced) public key, to read older messages. */
export async function getIdentityKeyById(userId: string, keyId: string): Promise<PublicIdentityKey> {
  return (await API.get<PublicIdentityKey>(`/keys/${userId}/${encodeURIComponent(keyId)}`)).data
}


export async function getUserById(
  userId: string
): Promise<UserApiItem> {
  const res = await API.get(`/users/${userId}`)
  return withAbsoluteAvatar(res.data)
}

export async function getUserByUsername(
  username: string
): Promise<UserApiItem> {
  const { data } = await API.get(`/users/by-username/${encodeURIComponent(username)}`)
  return withAbsoluteAvatar(data)
}

export async function getMeProfile(): Promise<UserApiItem> {
  const { data } = await API.get('/users/me')
  return withAbsoluteAvatar(data)
}

export async function updateMyProfile(payload: { displayName?: string; avatarUrl?: string; bio?: string }) {
  await API.put('/users/profile', payload)
}


export async function getMyContacts(): Promise<Contact[]> {
  const { data } = await API.get('/contacts')
  return (data as Contact[]).map(withAbsoluteAvatar)
}

export async function addContact(contactId: string) {
  await API.post(`/contacts/${contactId}`)
}

export async function removeContact(contactId: string) {
  await API.delete(`/contacts/${contactId}`)
}


export async function getConversations() {
  const { data } = await API.get('/messages/conversations')

  return (data as Array<{
    /** The other user, or the group id when `isGroup`. */
    peerId: string
    isGroup?: boolean
    memberCount?: number
    lastSystemEvent?: string | null
    peerUsername: string
    peerDisplayName?: string
    peerAvatarUrl?: string
    lastSenderId?: string
    lastEncryptedContent?: string
    lastFileUrl?: string
    lastSentAt: string
    unreadCount: number
  }>).map(c => (c.peerAvatarUrl ? { ...c, peerAvatarUrl: toAbsoluteServerUrl(c.peerAvatarUrl) } : c))
}


/**
 * A page of a chat: the newest messages, those before `beforeId`, those after `afterId`, or a
 * window around `aroundId` (to reopen a chat where it was left).
 */
export async function getConversationPaged(
  userId: string,
  beforeId?: string,
  pageSize = 50,
  anchor: { afterId?: string; aroundId?: string } = {}
): Promise<ConversationPage> {
  const params: { pageSize: number; beforeId?: string; afterId?: string; aroundId?: string } = { pageSize }
  if (beforeId) params.beforeId = beforeId
  if (anchor.afterId) params.afterId = anchor.afterId
  if (anchor.aroundId) params.aroundId = anchor.aroundId

  // `userId` is the chat id: the other user, or a group.
  const path = isGroupChat(userId) ? `/messages/group/${userId}/paged` : `/messages/with-paged/${userId}`
  const { data } = await API.get(path, { params })
  const items = (data?.items ?? data?.Items ?? []) as ServerMessage[]
  const first = items[0]

  return {
    items,
    hasMore: Boolean(data?.hasMore ?? data?.HasMore),
    oldestId:
      data?.oldestId ??
      data?.OldestId ??
      first?.messageId ??
      first?.MessageId ??
      first?.id ??
      null,
    hasNewer: Boolean(data?.hasNewer ?? data?.HasNewer),
    newestId: data?.newestId ?? data?.NewestId ?? null,
    anchorMissing: Boolean(data?.anchorMissing ?? data?.AnchorMissing)
  }
}

export async function editMessage(id: string, encryptedText: string) {
  const { data } = await API.put(`/messages/${id}`, { encryptedText });
  return data;
}

/** Replaces a message's attachment; `encryptedText` holds the new file's key and the caption. */
export async function replaceMessageFile(id: string, encryptedText: string, file: Blob): Promise<{ fileUrl: string; updatedAtUtc: string }> {
  const form = new FormData()
  form.append('encryptedText', encryptedText)
  // A neutral name: the real one is only inside the encrypted message.
  form.append('file', file, 'attachment.bin')
  const { data } = await API.put(`/messages/${id}/file`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
  return data
}

export async function deleteMessage(id: string, scope: 'me'|'all'='me') {
  await API.delete(`/messages/${id}`, { params: { scope } });
}


/** All reactions of a message after a change; `version` grows with time (newest wins). */
export type ReactionSnapshot = {
  messageId?: string
  reactions: Array<{ emoji: string; count: number; userIds: string[] }>
  version: number
}

/** Sets my reaction (one per person: it replaces my previous one). */
export async function addReaction(messageId: string, emoji: string): Promise<ReactionSnapshot> {
  return (await API.post<ReactionSnapshot>(`/messages/${messageId}/reactions`, { emoji })).data
}
export async function removeReaction(messageId: string, emoji: string): Promise<ReactionSnapshot> {
  return (await API.delete<ReactionSnapshot>(`/messages/${messageId}/reactions`, { params: { emoji } })).data
}


export async function checkUsername(u: string) {
  const { data } = await API.get('/users/check-username', { params: { u } })
  return data as { available: boolean }
}


export async function getMessageBrief(id: string) {
  const { data } = await API.get(`/messages/${id}/brief`)
  return data as {
    messageId: string
    senderId: string
    receiverId: string
    encryptedContent: string | null
    fileUrl: string | null
    sentAt: string
  }
}

// ---------------- Pins, blocking, link previews ----------------

export type PinnedMessageItem = {
  messageId: string
  senderId: string
  encryptedContent: string
  fileUrl: string | null
  sentAt: string
  pinnedById: string
  pinnedAtUtc: string
}

/** Pinned messages of the conversation with `peerId`, newest pin first. */
export async function getPinnedMessages(peerId: string): Promise<PinnedMessageItem[]> {
  const path = isGroupChat(peerId) ? `/messages/group/${peerId}/pinned` : `/messages/pinned/${peerId}`
  return (await API.get<PinnedMessageItem[]>(path)).data
}

export async function pinMessage(messageId: string) {
  await API.post(`/messages/${messageId}/pin`)
}

export async function unpinMessage(messageId: string) {
  await API.delete(`/messages/${messageId}/pin`)
}

export type BlockedUser = {
  userId: string
  username: string
  displayName?: string | null
  avatarUrl?: string | null
  blockedAtUtc: string
}

export async function getBlockedUsers(): Promise<BlockedUser[]> {
  const { data } = await API.get<BlockedUser[]>('/users/blocked')
  return data.map(user => (user.avatarUrl ? { ...user, avatarUrl: toAbsoluteServerUrl(user.avatarUrl) } : user))
}

export async function blockUser(userId: string) {
  await API.post(`/users/${userId}/block`)
}

export async function unblockUser(userId: string) {
  await API.delete(`/users/${userId}/block`)
}

export type LinkPreviewResponse = {
  url: string
  siteName?: string | null
  title?: string | null
  description?: string | null
  imageBase64?: string | null
  imageType?: string | null
}

/** Page metadata fetched by the server (with SSRF protection); null when there is nothing to show. */
export async function fetchLinkPreview(url: string, signal?: AbortSignal): Promise<LinkPreviewResponse | null> {
  // POST keeps the link out of request logs (they record query strings).
  const res = await API.post<LinkPreviewResponse | ''>('/link-preview', { url }, { signal })
  return res.status === 204 || !res.data ? null : res.data
}

export async function uploadAvatar(formData: FormData, onProgress?: (percent: number) => void): Promise<string> {
  const res = await API.post('/users/avatar', formData, {
    onUploadProgress: event => {
      if (onProgress && event.total) onProgress(Math.round((event.loaded / event.total) * 100))
    }
  })
  const url: string = res.data.url
  return toAbsoluteServerUrl(url)
}

export async function sendMessageWithFileFD(fd: FormData) {
  // Attachments are addressed by chat id; a group goes in the groupId field.
  const chatId = fd.get('receiverId')
  if (typeof chatId === 'string' && isGroupChat(chatId)) {
    fd.delete('receiverId')
    fd.append('groupId', chatId)
  }
  return API.post('/messages/with-file', fd, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

// ---------------- Privacy, sessions, muted chats, push ----------------

export type LastSeenVisibility = 'everyone' | 'contacts' | 'nobody'

export type PrivacySettings = {
  lastSeen: LastSeenVisibility
  readReceipts: boolean
  /** Who sees the profile photo; others get none (the initials show instead). */
  profilePhoto?: LastSeenVisibility
}

export async function getPrivacySettings(): Promise<PrivacySettings> {
  return (await API.get<PrivacySettings>('/settings/privacy')).data
}

export async function updatePrivacySettings(settings: PrivacySettings) {
  await API.put('/settings/privacy', settings)
}

export type ActiveSession = {
  id: string
  deviceName?: string | null
  ipAddress?: string | null
  startedAtUtc: string
  lastActiveAtUtc: string
  isCurrent: boolean
}

export async function getSessions(): Promise<ActiveSession[]> {
  return (await API.get<ActiveSession[]>('/sessions')).data
}

export async function endSession(id: string) {
  await API.delete(`/sessions/${id}`)
}

export async function endOtherSessions() {
  await API.delete('/sessions/others')
}

/** Ids of muted chats (the other user's id for private chats). */
export async function getMutedChats(): Promise<string[]> {
  return (await API.get<string[]>('/settings/mutes')).data.map(String)
}

export async function muteChat(chatId: string) {
  await API.put(`/settings/mutes/${chatId}`)
}

export async function unmuteChat(chatId: string) {
  await API.delete(`/settings/mutes/${chatId}`)
}

export async function getPushPublicKey(): Promise<string> {
  return (await API.get<{ publicKey: string }>('/push/key')).data.publicKey
}

export type PushSubscriptionPayload = {
  endpoint: string
  p256dh: string
  auth: string
  lang: 'fa' | 'en'
  showSender: boolean
}

export async function savePushSubscription(payload: PushSubscriptionPayload) {
  await API.post('/push/subscriptions', payload)
}

export async function deletePushSubscription(endpoint: string) {
  await API.delete('/push/subscriptions', { data: { endpoint } })
}

// ---------------- Groups ----------------

export type GroupRole = 'owner' | 'admin' | 'member'

export type GroupMemberItem = {
  userId: string
  username: string
  displayName?: string | null
  avatarUrl?: string | null
  role: GroupRole
  joinedAtUtc: string
}

/** What ordinary members may do; admins may always do all of it. */
export type GroupPermissions = {
  sendMessages: boolean
  sendMedia: boolean
  pinMessages: boolean
  addMembers: boolean
  changeInfo: boolean
}

export type GroupDetails = {
  permissions: GroupPermissions
  slowModeSeconds: number
  /** Only for those who may invite people; absent when the group has no link. */
  inviteCode?: string | null
  bannedCount: number
  id: string
  title: string
  description?: string | null
  avatarUrl?: string | null
  createdAtUtc: string
  myRole: GroupRole
  members: GroupMemberItem[]
}

function withAbsoluteGroup(group: GroupDetails): GroupDetails {
  return {
    ...group,
    permissions: group.permissions ?? { sendMessages: true, sendMedia: true, pinMessages: true, addMembers: false, changeInfo: false },
    slowModeSeconds: group.slowModeSeconds ?? 0,
    bannedCount: group.bannedCount ?? 0,
    avatarUrl: group.avatarUrl ? toAbsoluteServerUrl(group.avatarUrl) : null,
    members: group.members.map(m => (m.avatarUrl ? { ...m, avatarUrl: toAbsoluteServerUrl(m.avatarUrl) } : m))
  }
}

export async function createGroup(title: string, memberIds: string[]): Promise<GroupDetails> {
  return withAbsoluteGroup((await API.post<GroupDetails>('/groups', { title, memberIds })).data)
}

export async function getGroup(groupId: string): Promise<GroupDetails> {
  return withAbsoluteGroup((await API.get<GroupDetails>(`/groups/${groupId}`)).data)
}

export async function updateGroup(groupId: string, payload: { title: string; description?: string | null }) {
  await API.put(`/groups/${groupId}`, payload)
}

export async function uploadGroupAvatar(groupId: string, file: File): Promise<string> {
  const form = new FormData()
  form.append('file', file)
  const { data } = await API.post<{ url: string }>(`/groups/${groupId}/avatar`, form)
  return toAbsoluteServerUrl(data.url)
}

export async function removeGroupAvatar(groupId: string) {
  await API.delete(`/groups/${groupId}/avatar`)
}

export async function addGroupMembers(groupId: string, userIds: string[]) {
  await API.post(`/groups/${groupId}/members`, { userIds })
}

export async function removeGroupMember(groupId: string, userId: string) {
  await API.delete(`/groups/${groupId}/members/${userId}`)
}

export async function setGroupRole(groupId: string, userId: string, role: 'admin' | 'member') {
  await API.put(`/groups/${groupId}/members/${userId}/role`, { role })
}

export async function leaveGroup(groupId: string) {
  await API.post(`/groups/${groupId}/leave`)
}

export async function deleteGroup(groupId: string) {
  await API.delete(`/groups/${groupId}`)
}

export async function updateGroupSettings(groupId: string, payload: { permissions: GroupPermissions; slowModeSeconds: number }) {
  await API.put(`/groups/${groupId}/settings`, payload)
}

export async function transferGroup(groupId: string, userId: string) {
  await API.post(`/groups/${groupId}/transfer`, { userId })
}

export async function resetGroupInvite(groupId: string) {
  await API.post(`/groups/${groupId}/invite`)
}

export async function revokeGroupInvite(groupId: string) {
  await API.delete(`/groups/${groupId}/invite`)
}

export type GroupInvitePreview = {
  groupId: string
  title: string
  description?: string | null
  avatarUrl?: string | null
  memberCount: number
  isMember: boolean
}

export async function getGroupInvite(code: string): Promise<GroupInvitePreview> {
  const { data } = await API.get<GroupInvitePreview>(`/groups/invite/${encodeURIComponent(code)}`)
  return { ...data, avatarUrl: data.avatarUrl ? toAbsoluteServerUrl(data.avatarUrl) : null }
}

export async function joinGroupInvite(code: string): Promise<GroupDetails> {
  return withAbsoluteGroup((await API.post<GroupDetails>(`/groups/invite/${encodeURIComponent(code)}/join`)).data)
}

export type GroupBanItem = {
  userId: string
  username: string
  displayName?: string | null
  avatarUrl?: string | null
  bannedAtUtc: string
}

export async function getGroupBans(groupId: string): Promise<GroupBanItem[]> {
  const { data } = await API.get<GroupBanItem[]>(`/groups/${groupId}/bans`)
  return data.map(ban => (ban.avatarUrl ? { ...ban, avatarUrl: toAbsoluteServerUrl(ban.avatarUrl) } : ban))
}

export async function unbanGroupMember(groupId: string, userId: string) {
  await API.delete(`/groups/${groupId}/bans/${userId}`)
}

export type CommonGroup = { id: string; title: string; avatarUrl?: string | null; memberCount: number }

export async function getCommonGroups(userId: string): Promise<CommonGroup[]> {
  const { data } = await API.get<CommonGroup[]>(`/groups/common/${userId}`)
  return data.map(group => (group.avatarUrl ? { ...group, avatarUrl: toAbsoluteServerUrl(group.avatarUrl) } : group))
}

export type GroupMemberKey = { userId: string; keyId: string; publicKey: string }

/** The members' current identity keys, to encrypt a group message. */
export async function getGroupMemberKeys(groupId: string): Promise<GroupMemberKey[]> {
  return (await API.get<GroupMemberKey[]>(`/groups/${groupId}/keys`)).data
}
