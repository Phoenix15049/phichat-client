<template>
  <div class="flex flex-col h-[100dvh] overflow-hidden bg-canvas">
  <!-- On phones the player stays visible over the chat list too. -->
  <AudioPlayerBar
    v-if="isNarrow"
    :human-file-size="humanFileSize"
    @go="goToTrack"
    @download="track => downloadFile(track.message)"
    @forward="onForwardTrack"
    @select="onSelectTrack"
    @delete="track => openDeleteConfirmSingle(track.message)"
  />
  <div class="flex flex-1 min-h-0">
    <ChatConversationList
      v-show="showListPane"
      :conversations="conversations"
      :selected-user-id="
        selectedUser?.id ?? null
      "
      :is-narrow="isNarrow"
      :online-ids="onlineIds"
      :muted-ids="mutes.ids"
      :my-id="myId"
      :me="meProfile"
      :avatar-by-id="avatarById"
      :display-by-id="displayById"
      @open-menu="menuOpen = true"
      @select="onConvDblClick"
    />

    <div class="chat-canvas relative flex-1 min-w-0 flex flex-col"
     v-show="showChatPane">

    <AudioPlayerBar
      v-if="!isNarrow"
      :human-file-size="humanFileSize"
      @go="goToTrack"
      @download="track => downloadFile(track.message)"
      @forward="onForwardTrack"
      @select="onSelectTrack"
      @delete="track => openDeleteConfirmSingle(track.message)"
    />

    <ChatConversationHeader
      :selection-mode="selectionMode"
      :selected-count="selectedCount"
      :selected-user="selectedUser"
      :selected-label="selectedLabel"
      :is-narrow="isNarrow"
      :show-back="
        (
          isNarrow &&
          !!selectedUser
        ) ||
        chatNavStack.length > 0
      "
      :avatar-url="
        selectedUser
          ? (
              avatarById[
                selectedUser.id
              ] ?? null
            )
          : null
      "
      :is-peer-typing="
        isPeerTyping
      "
      :typing-label="typingLabel"
      :is-peer-online="
        selectedUser && !selectedUser.isGroup
          ? onlineIds.has(
              selectedUser.id
            )
          : false
      "
      :peer-status="peerStatus"
      :is-muted="mutes.isMuted(selectedUser?.id)"
      :saved="isSavedChat"
      @toggle-mute="toggleMute"
      @open-profile="
        openPeerProfile
      "
      @back="onHeaderBack"
      @forward-selected="
        openForwardPickerMulti
      "
      @delete-selected="
        openDeleteConfirmMulti
      "
      @copy-selected="
        copySelectedText
      "
      @clear-selection="
        clearSelection
      "
      @search="search.show()"
    />

      <Transition name="search-reveal">
      <ChatSearchBar
        v-if="selectedUser && search.open.value"
        v-model:query="search.query.value"
        :index="search.index.value"
        :total="search.results.value.length"
        :has-more="hasMore"
        :loading-older="search.loadingOlder.value"
        @go="search.go"
        @search-older="search.searchOlder()"
        @close="search.close()"
      />
      </Transition>

      <ChatPinnedBar
        v-if="selectedUser && pins.current.value"
        :text="pins.current.value.text"
        :index="pins.index.value"
        :count="pins.pins.value.length"
        @open="pins.showCurrent()"
        @unpin="pins.unpinCurrent()"
      />

      <ChatSecurityBanner
        v-if="selectedUser"
        :peer-name="selectedUser.isGroup ? changedMemberNames : selectedLabel"
        :key-changed="selectedUser.isGroup ? changedMembers.length > 0 : !!e2ee.keyChanged[selectedUser.id]"
        :missing-key="!selectedUser.isGroup && !!e2ee.peerMissingKey[selectedUser.id]"
        @view-code="selectedUser.isGroup ? openUserProfile(changedMembers[0]?.username) : openPeerProfile()"
        @acknowledge="acknowledgeKeyChange"
      />

      <ChatMessageList
        :messages="messages"
        :chat-key="(selectedUser?.id ?? '') + ':' + windowKey"
        :my-id="myId"
        :loading-older="loadingOlder"
        :loading-newer="loadingNewer"
        :selection-mode="selectionMode"
        :chat-active="!!selectedUser"
        :context-menu="contextMenu"
        :quick-emojis="quickEmojis"
        :hover-react-for="hoverReactFor"
        :reaction-picker-for="reactionPickerFor"
        :downloaded="downloaded"
        :downloading="downloading"
        :file-size-map="fileSizeMap"
        :actions="messageListActions"
        :bind-message-element="bindMsgEl"
        :set-scroll-element="setMessageScrollElement"
        :set-menu-element="setMessageMenuElement"
        :group="groupRendering"
        :hide-read-state="isSavedChat"
      />

      <!-- Back to the newest messages; takes no room, it floats over the end of the list -->
      <div class="relative h-0 z-20">
        <Transition name="jump">
          <button
            v-if="selectedUser && showJump"
            type="button"
            class="glass-panel absolute bottom-3 end-4 sm:end-5 w-11 h-11 grid place-items-center rounded-full text-muted hover:text-ink active:scale-95 transition"
            :aria-label="$t('chat.scrollToBottom')"
            :title="$t('chat.scrollToBottom')"
            @click="jumpToBottom"
          >
            <ChevronDown class="w-6 h-6" />
            <span
              v-if="newBelow"
              class="absolute -top-2 left-1/2 -translate-x-1/2 min-w-[22px] h-[22px] px-1.5 grid place-items-center rounded-full bg-accent text-white text-[12px] font-semibold tabular-nums shadow"
            >{{ newBelow > 99 ? '99+' : newBelow }}</span>
          </button>
        </Transition>
      </div>

      <div v-if="!selectedUser" class="absolute inset-0 grid place-items-center pointer-events-none">
        <span class="rounded-full bg-surface/85 backdrop-blur px-4 py-1.5 text-sm text-muted shadow-sm">
          {{ $t('chat.selectChat') }}
        </span>
      </div>

      <!-- Blocked: no composer, offer to unblock -->
      <div v-if="selectedUser && peerBlocked" class="shrink-0 bg-surface border-t border-line p-3 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4">
        <span class="text-sm text-muted">{{ $t('chat.youBlockedUser') }}</span>
        <button type="button" class="btn-secondary px-4 py-1.5 text-sm" @click="blocks.unblock(selectedUser.id)">
          {{ $t('profile.unblock') }}
        </button>
      </div>

      <!-- A group that only admins can write in -->
      <div v-if="selectedUser && !canWriteHere" class="shrink-0 px-2 sm:px-4 pb-2 sm:pb-3">
        <div class="glass-soft rounded-[28px] h-[52px] grid place-items-center text-sm text-muted">{{ $t('groups.readOnly') }}</div>
      </div>

      <ChatComposer
        v-model="text"

        :visible="!!selectedUser && !peerBlocked && canWriteHere"
        :can-send="canSend && !slowBlocked"
        :can-record="!!selectedUser && !peerBlocked && !e2ee.peerMissingKey[selectedUser.id] && canAttachHere"
        :can-attach="canAttachHere"
        :slow-left="slowLeft"
        :link-preview="linkPreview.preview.value"
        :link-preview-loading="linkPreview.loading.value"
        @dismiss-preview="linkPreview.dismiss()"
        @send-voice="onSendVoice"
        @voice-error="onVoiceError"

        :replying="!!replyingTo"
        :reply-preview="
          replyingTo
            ? resolveReplyPreview(
                replyingTo.id
              )
            : ''
        "

        :editing="!!editingMessage"

        :set-message-input="
          setComposerMessageInput
        "

        :set-file-input="
          setComposerFileInput
        "

        :set-media-input="
          setComposerMediaInput
        "

        @send="onComposerSend"

        @composer-input="
          onComposerInput
        "

        @composer-blur="
          onBlurInput
        "

        @open-file="
          openFilePicker
        "

        @open-media="
          openMediaPicker
        "

        @files-chosen="
          onFilesChosen
        "

        @media-chosen="
          onMediaChosen
        "

        @cancel-reply="
          replyingTo = null
        "

        @cancel-edit="
          cancelEdit
        "
      />



      <ChatFileSendModal
        v-model:caption="pendingCaption"
        v-model:group-items="groupFiles"
        :open="showFileModal"
        :files="pendingFiles"
        :sending="sendingFile"
        :human-file-size="humanFileSize"
        @close="cancelFileSend"
        @remove-file="removePendingFile"
        @add-more="addAnotherFile"
        @send="confirmSendFile"
      />

    </div>

    <ChatForwardPicker
      :open="forwardPicker.visible"
      :sources="forwardSources"
      :conversations="conversations"
      :my-id="myId"
      :sender-label="forwardSenderLabel"
      @close="forwardPicker.visible=false"
      @send="doForward"
    />

    <ChatDeleteConfirmDialog
      v-model:for-all="confirmDel.forAll"
      :open="confirmDel.visible"
      :count="confirmDel.count"
      :can-all="confirmDel.canAll"
      @close="cancelDelete"
      @confirm="confirmDelete"
    />
          
    </div>
  </div>
  <!-- Toast -->
  <Transition name="toast">
    <div
      v-if="toast.show"
      role="status"
      class="fixed bottom-20 left-1/2 -translate-x-1/2 z-[80] flex items-center gap-2 bg-[#1f2a35]/95 text-white text-sm ps-3 pe-4 py-2 rounded-xl shadow-lg backdrop-blur-md"
    >
      <span v-if="toast.done" :key="toast.id" class="w-5 h-5 grid place-items-center rounded-full bg-accent">
        <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path class="draw-check" d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
        </svg>
      </span>
      <span>{{ toast.text }}</span>
    </div>
  </Transition>
  <!-- Side Menu -->
  <SideMenu :open="menuOpen" :me="meProfile"
            @close="menuOpen=false"
            @action="onMenuAction" />

  <!-- Profile Modal -->
  <ProfileModal :open="showProfile" :me="meProfile"
                @close="showProfile=false"
                @edit="openSettings('account')"
                @saved="showProfile=false; goSavedMessages()"
                @settings="openSettings" />

  <!-- Settings Modal: reuse SettingsView inside ModalSheet -->
  <ModalSheet wide :open="showSettings" @close="closeSettings">
    <SettingsView ref="settingsView" in-modal :section="settingsSection" @close="showSettings=false"/>
  </ModalSheet>

    <!-- Contacts Modal -->
  <ModalSheet :open="showContacts" @close="showContacts=false">
    <div class="p-5">
      <div class="flex items-center justify-between mb-4">
        <div class="text-lg font-bold text-ink">{{ $t('contacts.title') }}</div>
        <button type="button" class="icon-btn w-8 h-8" :aria-label="$t('common.close')" @click="showContacts=false"><X class="w-5 h-5" /></button>
      </div>
      <ContactsView :inModal="true" @open-chat="onOpenChatFromContacts" />
    </div>
  </ModalSheet>

  <ChatMediaSendModal
    v-model:caption="mediaCaption"
    v-model:group-items="mediaGroupItems"
    v-model:compress-images="compressImages"
    :open="showMediaModal"
    :files="pendingMedia"
    :sending="sendingMedia"
    :all-images-selected="allImagesSelected"
    :is-image-file="isImageFile"
    :preview-url="objUrl"
    @close="cancelMediaSend"
    @remove="removePendingMedia"
    @add-more="addAnotherMedia"
    @send="confirmSendMedia"
  />

  <MediaViewer
    v-if="viewer"
    :items="viewerItems"
    :start-key="viewer.key"
    :origin="viewer.origin"
    @close="viewer = null; viewerFloating = false"
    @floating="value => (viewerFloating = value)"
    @download="item => downloadFile(item.message)"
    @forward="onViewerForward"
    @goto="onViewerGoTo"
    @delete="onViewerDelete"
    @shown="onViewerShown"
  />

  <ChatEditModal
    :items="editor.target.value"
    :saving="editor.saving.value"
    :progress="editor.progress.value"
    :error="editor.error.value"
    :file-kind="fileKindOf"
    :media-src="secureFiles.mediaSrc"
    :human-file-size="humanFileSize"
    @close="editor.close()"
    @save="change => editor.save(change)"
  />

  <SavedInfoModal
    :open="showSavedInfo"
    :index="chatIndex"
    :actions="infoActions"
    :sender-label="resolveForwardLabel"
    :sender-avatar="id => avatarById[id] ?? null"
    @close="closeInfo"
    @search="searchFromInfo"
  />

  <GroupInviteModal
    :code="inviteCode"
    @close="closeInvite"
    @joined="onJoinedGroup"
    @open="openInvitedGroup"
  />


  <PeerProfileModal
  :open="showPeerProfile"
  :user="peerProfile"
  :isContact="isPeerInContacts"
  :is-blocked="blocks.isBlocked(peerProfile?.id)"
  :online="!!peerProfile && onlineIds.has(peerProfile.id)"
  :muted="mutes.isMuted(peerProfile?.id)"
  :can-search="selectedUser?.id === peerProfile?.id"
  :index="chatIndex"
  :actions="infoActions"
  @block="askBlock"
  @unblock="onUnblock"
  @close="closeInfo"
  @search="searchFromInfo"
  @toggle-mute="id => toggleMuteOf(id)"
  @open-group="openGroupFromProfile"
  @send-message="onPeerSendMessage"
  @add-contact="onPeerAddContact"
  @remove-contact="onPeerRemoveContact"
  @share-contact="onPeerShareContact"
/>

  <ConfirmDialog
    :open="!!blockTarget"
    :title="$t('profile.blockTitle')"
    :message="$t('profile.blockConfirm', { name: blockTargetName })"
    :confirm-label="$t('profile.block')"
    :busy="blocking"
    danger
    @cancel="blockTarget = null"
    @confirm="confirmBlock"
  />

  <NewGroupModal
    :open="showNewGroup"
    :people="groupCandidates"
    @close="showNewGroup = false"
    @created="onGroupCreated"
  />

  <GroupInfoModal
    :open="showGroupInfo"
    :group-id="selectedUser?.isGroup ? selectedUser.id : null"
    :my-id="myId"
    :online-ids="onlineIds"
    :people="groupCandidates"
    :muted="mutes.isMuted(selectedUser?.id)"
    :index="chatIndex"
    :actions="infoActions"
    @close="closeInfo"
    @toggle-mute="toggleMute"
    @search="searchFromInfo"
    @open-user="username => { showGroupInfo = false; void openUserProfile(username) }"
    @left="onLeftGroup"
  />

  <!-- Until this device has the account's encryption key nothing else is usable. -->
  <E2eeGate v-if="e2ee.status !== 'ready' && e2ee.status !== 'idle'" />

</template>



<script setup lang="ts">
import { ref, onMounted, nextTick, onBeforeUnmount, reactive, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ChevronDown, X } from 'lucide-vue-next'
import { storeToRefs } from 'pinia'

import ChatConversationList from '../features/chat/components/ChatConversationList.vue'
import ChatConversationHeader from '../features/chat/components/ChatConversationHeader.vue'
import ChatMessageList from '../features/chat/components/ChatMessageList.vue'
import ChatComposer from '../features/chat/components/ChatComposer.vue'
import ChatFileSendModal from '../features/chat/components/ChatFileSendModal.vue'
import ChatMediaSendModal from '../features/chat/components/ChatMediaSendModal.vue'
import ChatForwardPicker from '../features/chat/components/ChatForwardPicker.vue'
import ChatDeleteConfirmDialog from '../features/chat/components/ChatDeleteConfirmDialog.vue'
import ChatEditModal from '../features/chat/components/ChatEditModal.vue'
import SavedInfoModal from '../features/info/SavedInfoModal.vue'
import type { InfoActions } from '../features/info/types'
import SideMenu from '../components/SideMenu.vue'
import ModalSheet from '../components/ModalSheet.vue'
import ProfileModal, { type SettingsShortcut } from '../components/ProfileModal.vue'
import PeerProfileModal from '../components/PeerProfileModal.vue'
import MediaViewer from '../features/media/MediaViewer.vue'
import type { MediaItem } from '../features/media/types'
import ContactsView from './ContactsView.vue'
import SettingsView from './SettingsView.vue'

import {
  addContact,
  getConversationPaged,
  getConversations,
  getErrorMessage,
  getMessageBrief,
  getMyContacts,
  getUserByUsername,
  logout,
  removeContact
} from '../services/api'
import {
  connectToChatHub,
  createChatHubSubscriptionScope,
  disconnectFromChatHub,
  markChatRead,
  markGroupRead,
  startTyping,
  stopTyping,
  fetchOnlineUsers
} from '../services/signalr'
import { getToken } from '../services/auth'
import { toAbsoluteServerUrl } from '../config/server'
import { useSessionStore } from '../stores/session'
import { useE2eeStore } from '../stores/e2ee'
import E2eeGate from '../features/e2ee/E2eeGate.vue'
import ChatSecurityBanner from '../features/chat/components/ChatSecurityBanner.vue'
import ChatSearchBar from '../features/chat/components/ChatSearchBar.vue'
import ChatPinnedBar from '../features/chat/components/ChatPinnedBar.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import { useBlocksStore } from '../stores/blocks'
import { useMutesStore } from '../stores/mutes'
import { usePreferencesStore } from '../stores/preferences'
import { clearChatNotifications, playNotificationSound, showMessageNotification } from '../services/notifications'
import { syncPushSubscription } from '../services/push'
import { useGroupsStore } from '../stores/groups'
import { markGroupChat } from '../services/chatKinds'
import { describeSystemEvent } from '../utils/groupEvents'
import { colorFromString } from '../utils/avatar'
import NewGroupModal from '../features/groups/NewGroupModal.vue'
import GroupInfoModal from '../features/groups/GroupInfoModal.vue'
import GroupInviteModal from '../features/groups/GroupInviteModal.vue'
import type { PickablePerson } from '../features/groups/MemberPicker.vue'
import type { GroupDetails } from '../services/api'
import { previewText } from '../features/chat/composables/useConversations'
import { useLinkPreview } from '../features/chat/composables/useLinkPreview'
import { useMessageSearch } from '../features/chat/composables/useMessageSearch'
import { usePinnedMessages } from '../features/chat/composables/usePinnedMessages'
import type { RecordedVoice } from '../features/chat/composables/useVoiceRecorder'

import type {
  ChatUser,
  Contact,
  ServerMessage,
  UiConversation,
  UiMessage,
  UserApiItem
} from '../types/chat'
import { encryptedBodyOf, mapServerMessage } from '../utils/messageMapper'
import { EMPTY_MSG_MARKER } from '../utils/messageText'
import { formatRelative, toDateSafe } from '../utils/time'
import { useI18n } from 'vue-i18n'
import { isolate, normalizeUsername } from '../utils/username'

import { useSecureFiles, fileKindOf } from '../features/chat/composables/useSecureFiles'
import type { AlbumMeta, FileMeta } from '../services/e2ee/messageCodec'
import AudioPlayerBar from '../features/audio/AudioPlayerBar.vue'
import { useAudioPlayer, type AudioTrack } from '../features/audio/useAudioPlayer'
import { usePeerDirectory } from '../features/chat/composables/usePeerDirectory'
import { useConversations, type IncomingMessage } from '../features/chat/composables/useConversations'
import { useOutbox } from '../features/chat/composables/useOutbox'
import { useChatComposer } from '../features/chat/composables/useChatComposer'
import { useMessageSelection } from '../features/chat/composables/useMessageSelection'
import { useMessageContext } from '../features/chat/composables/useMessageContext'
import { useMessageDelete } from '../features/chat/composables/useMessageDelete'
import { useMessageReactions } from '../features/chat/composables/useMessageReactions'
import { useMessageForward } from '../features/chat/composables/useMessageForward'
import { useMessageFiles } from '../features/chat/composables/useMessageFiles'
import { useMessageMedia } from '../features/chat/composables/useMessageMedia'
import { useMessageEditor } from '../features/chat/composables/useMessageEditor'
import { useChatIndex } from '../features/chat/composables/useChatIndex'
import { useChatPositions } from '../features/chat/composables/useChatPositions'

const showContacts = ref(false)

function resolveReplyPreview(replyId?: string | null): string {
  if (!replyId) return ''

  const same = messages.value.find(m => m.id === replyId || m.clientId === replyId)
  if (same) return previewOf(same)

  const cached = replyPreviewCache[replyId]
  if (cached) return cached

  if (!pendingReplyFetch.has(replyId)) {
    pendingReplyFetch.add(replyId)
    fetchReplyPreview(replyId)
  }
  return t('chat.loadingPreview')
}

const route = useRoute()
const { t, locale } = useI18n()
const router = useRouter()

// The signed-in user lives in the session store, shared with the side menu, profile and settings.
const session = useSessionStore()
const { userId: myId, me: meProfile } = storeToRefs(session)
/** The open chat: a user (`id`, `username`), or a group (`isGroup`, `id` = group id, no username). */
const selectedUser = ref<ChatTarget | null>(null)
const messages = ref<UiMessage[]>([])
const text = ref('')
const outbox = useOutbox({ messages, onError: showSendError })

// End-to-end encryption: this account's identity key, peers' keys, encrypt / decrypt.
const e2ee = useE2eeStore()
const secureFiles = useSecureFiles()
const player = useAudioPlayer()
player.configure(secureFiles.audioUrlFor)

/** Decrypts a message of the conversation with `peerId`. */
function openMessage(raw: string, senderId: string, peerId: string) {
  return e2ee.open(raw, senderId, peerId)
}

/** Short text for a message in replies and previews. */
function previewOf(message: UiMessage): string {
  if (message.cipher && message.cipher !== 'ok' && !(message.cipher === 'legacy' && message.fileUrl)) {
    return t('e2ee.unreadablePreview')
  }
  return message.plainText || (message.fileUrl ? (message.file?.name || t('common.media')) : '—')
}

/** Toast for a send, edit or forward that failed (e.g. the peer has no key yet). */
function showSendError(error: unknown) {
  showToast(getErrorMessage(error))
}

const isPeerTyping = ref(false)
/** Who is typing in the open group. */
const typingName = ref('')
let typingTimer: number | null = null
const TYPING_IDLE_MS = 2000

function clearPeerTyping() {
  isPeerTyping.value = false

  if (typingTimer !== null) {
    window.clearTimeout(typingTimer)
    typingTimer = null
  }
}

const scrollBox = ref<HTMLElement | null>(null)
const loadingConversation = ref(false)
const loadingOlder = ref(false)
const hasMore = ref(true)
const oldestId = ref<string | null>(null)
/**
 * The loaded messages stop short of the newest ones: the chat was opened where it was left, or at
 * an older message. Newer pages load as the user scrolls down; new messages are not added below.
 */
const hasNewer = ref(false)
const newestId = ref<string | null>(null)
const loadingNewer = ref(false)
/** Changes when the shown messages are replaced by another part of the chat, so the old rows are not animated out. */
const windowKey = ref(0)
let chatSessionId = 0

const conversations = ref<UiConversation[]>([])

const {
  onlineIds,
  lastSeenMap,
  hiddenLastSeen,
  avatarById,
  displayById,
  cachePeerUser,
  ensurePeerCached,
  markOnline,
  markOffline,
  setOnlineSnapshot,
  setLastSeen,
  hidePresence,
  resetPeers
} = usePeerDirectory({ conversations })

const {
  setConversations,
  updateConversationAfterSend,
  upsertIncomingConversation,
  updateIncomingPreview,
  refreshConversationPreview
} = useConversations({
  conversations,
  selectedUser,
  peers: { displayById, avatarById, ensurePeerCached },
  openMessage,
  groupLabels: {
    sender: (groupId, senderId) => (!senderId || senderId === myId.value ? t('groups.you') : memberLabel(groupId, senderId)),
    systemText: (groupId, actorId, event) => describeSystemEvent(event, actorId, id => memberLabel(groupId, id, true))
  }
})



const toast = reactive({ show: false, text: '', done: false, id: 0 })

const menuOpen = ref(false)
const showProfile = ref(false)
const settingsSection = ref<SettingsShortcut | null>(null)
const showSettings = ref(false)
const showNewGroup = ref(false)
const showGroupInfo = ref(false)
const groups = useGroupsStore()

type ChatTarget = {
  id: string
  username: string
  isGroup?: boolean
}

type OpenChatOptions = {
  pushCurrent?: boolean
  resetStack?: boolean
  syncRoute?: boolean
  scrollToEnd?: boolean
}

const chatNavStack = ref<ChatTarget[]>([])

let routeSyncReady = false
let routeSyncRequestId = 0
let pageAlive = false

const messageEls: Map<string, HTMLElement> = new Map()

const bindMsgEl = (key: string) => (el: Element | any | null) => {
  const dom = el && (el as any).$el ? (el as any).$el as HTMLElement : (el as HTMLElement | null)
  if (dom) messageEls.set(key, dom)
  else messageEls.delete(key)
}

const replyPreviewCache = reactive<Record<string, string>>({})
const pendingReplyFetch = new Set<string>()

const showPeerProfile = ref(false)
const peerProfile = ref<UserApiItem | null>(null)
const myContacts = ref<Contact[]>([])

/** The chat with oneself works as Saved Messages: a private notebook, not a conversation. */
const isSavedChat = computed(() => !!selectedUser.value && !!myId.value && selectedUser.value.id === myId.value)

const selectedLabel = computed(() => {
  const su = selectedUser.value
  if (!su) return ''
  if (isSavedChat.value) return t('menu.savedMessages')
  const conv = conversations.value.find(c => c.peerId === su.id)
  if (su.isGroup) return groups.details[su.id]?.title || conv?.displayName || ''
  return (conv?.displayName && conv.displayName.trim())
    || ('@' + su.username.replace(/^@/, ''))
})

const msgInput = ref<HTMLElement|null>(null)

const {
  contextMenu,
  menuEl,
  replyingTo,
  editingMessage,

  openMenu,
  closeMenu,
  repositionMenu,

  startReplyFrom,
  doReply,

  doEdit,
  cancelEdit,
  completeEdit,

  isMine,
  canEdit,
  resetMessageContext
} = useMessageContext({
  myId,
  selectedUser,
  text,
  msgInput,
  scrollBox,
  startTyping,
  stopTyping
})





/** In a group, who is typing; the header shows the plain "typing" in a private chat. */
const typingLabel = computed(() =>
  selectedUser.value?.isGroup && typingName.value ? t('groups.typingName', { name: typingName.value }) : ''
)

const peerStatus = computed(() => {
  const su = selectedUser.value
  if (!su) return ''
  if (isSavedChat.value) return ''
  if (su.isGroup) {
    if (isPeerTyping.value && typingName.value) return t('groups.typing', { name: typingName.value })
    const members = groups.details[su.id]?.members ?? []
    const online = members.filter(m => m.userId !== myId.value && onlineIds.has(m.userId)).length
    if (!members.length) return ''
    return online
      ? t('groups.membersOnline', { n: members.length, online })
      : t('groups.membersCount', { n: members.length })
  }
  if (isPeerTyping.value) return t('chat.isTyping')
  if (onlineIds.has(su.id)) return t('chat.online')
  if (hiddenLastSeen.has(su.id)) return t('chat.lastSeenRecently')
  const ls = lastSeenMap[su.id]
  return ls ? t('chat.lastSeen', { when: formatRelative(ls) }) : t('chat.lastSeenUnknown')
})

/** The media viewer, open on a message; `origin` is where its thumbnail sits in the chat. */
/** `list` and `chat` are set when it opens from a profile, which knows more media than the loaded messages. */
const viewer = ref<{ key: string; origin: DOMRect | null; list?: UiMessage[]; chat?: ChatTarget } | null>(null)
/** Its video is in a picture-in-picture window, so the chat underneath is in use. */
const viewerFloating = ref(false)


const signalR = createChatHubSubscriptionScope()

const isNarrow = ref(false)
const showListPane = computed(() => !isNarrow.value || !selectedUser.value)
const showChatPane = computed(() => !isNarrow.value || !!selectedUser.value)
async function onHeaderBack() {
  if (chatNavStack.value.length) {
    await goBackChat()
    return
  }

  if (isNarrow.value && selectedUser.value) {
    await closeChat()
  }
}


function onBubbleDblClick(ev: MouseEvent, m: UiMessage) {
  if (selectionMode.value) return
  if (isInTextSelectable(ev.target)) return  
  startReplyFrom(m)
}

function resetState() {
  chatSessionId++
  resetPeers()
  groups.reset()

  conversations.value = []
  messages.value = []
  selectedUser.value = null

  loadingConversation.value = false
  loadingOlder.value = false
  hasMore.value = true
  oldestId.value = null
  resetNewer()

  clearPeerTyping()

  text.value = ''
  resetMessageContext()
  cancelFileSend()
  cancelMediaSend()
  outbox.reset()
}

type OutgoingMessageInput = {
  clientId?: string
  plainText: string
  fileUrl: string | null
  file?: FileMeta | null
  sentAt?: string
  replyToMessageId?: string | null
  forwardedFromMessageId?: string | null
  forwardedFromSenderId?: string | null
  groupId?: string | null
  album?: AlbumMeta | null
}

async function appendOutgoingMessage(
  peerId: string,
  input: OutgoingMessageInput
): Promise<UiMessage> {
  const message: UiMessage = {
    clientId:
      input.clientId ?? crypto.randomUUID(),

    senderId: myId.value,
    plainText: input.plainText,
    fileUrl: input.fileUrl,
    file: input.file ?? null,
    cipher: 'ok',
    status: 'sending',

    sentAt:
      input.sentAt ??
      new Date().toISOString(),

    replyToMessageId:
      input.replyToMessageId ?? null,

    forwardedFromMessageId:
      input.forwardedFromMessageId ?? null,

    forwardedFromSenderId:
      input.forwardedFromSenderId ?? null,

    groupId:
      input.groupId ?? null,

    album:
      input.album ?? null
  }

  outbox.track(peerId, message)

  if (selectedUser.value?.id !== peerId) {
    return message
  }

  // Sent while reading older history: the chat goes down to the newest messages, where it belongs.
  if (hasNewer.value) {
    await showLatest()
    if (selectedUser.value?.id !== peerId) return message
  }

  messages.value.push(message)

  if (message.forwardedFromSenderId) {
    cacheForwardName(
      message.forwardedFromSenderId
    )
  }

  await nextTick()

  if (selectedUser.value?.id === peerId) {
    const el = scrollBox.value

    if (el) {
      followBottom = true
      const smooth = isNearBottom(el, 800) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
    }
  }

  return message
}

function onConvDblClick(conv: UiConversation) {
  if (selectedUser.value?.id === conv.peerId) {
    jumpToBottom()
    return
  }

  void selectConversation(conv)
}






/** Every photo and video of the open chat that is ready to show, oldest first. */
const viewerItems = computed<MediaItem[]>(() => {
  if (!viewer.value) return []

  const chat = viewer.value.chat ?? selectedUser.value
  const items: MediaItem[] = []

  for (const message of viewer.value.list ?? messages.value) {
    const kind = fileKindOf(message)
    const src = secureFiles.mediaSrc(message)
    const key = message.id || message.clientId
    if ((kind !== 'image' && kind !== 'video') || !src || !key || message.isDeleted) continue
    if (message.cipher === 'old-key' || message.cipher === 'failed') continue

    const mine = message.senderId === myId.value
    items.push({
      key,
      kind,
      src,
      name: message.file?.name ?? '',
      caption: message.plainText || albumCaption(message),
      message,
      chat: chat ?? { id: '', username: '' },
      senderName: mine
        ? meProfile.value?.displayName || '@' + (meProfile.value?.username ?? '')
        : chat?.isGroup ? memberLabel(chat.id, message.senderId) : peerLabel(chat),
      senderAvatar: (mine ? meProfile.value?.avatarUrl : avatarById[message.senderId]) ?? null,
      date: formatVoiceDate(message.sentAt)
    })
  }

  return items
})

/** A profile can show the media of a chat other than the open one. */
function peerLabel(chat?: ChatTarget | null) {
  if (!chat || chat.id === selectedUser.value?.id) return selectedLabel.value
  return displayById[chat.id] || '@' + chat.username.replace(/^@/, '')
}

/** The caption of an album is sent with one item and belongs to all of them. */
function albumCaption(message: UiMessage) {
  const id = message.album?.id
  return id ? messages.value.find(item => item.album?.id === id && item.plainText)?.plainText ?? '' : ''
}

function openViewer(message: UiMessage) {
  const key = message.id || message.clientId
  if (!key) return

  // A video and a song do not play over each other.
  if (player.state.playing) void player.toggle()

  // Another video may be floating; only one viewer is open at a time.
  viewerFloating.value = false
  viewer.value = null
  void nextTick(() => {
    viewer.value = { key, origin: messageEls.get(key)?.getBoundingClientRect() ?? null }
  })
}

function openImage(msg: UiMessage){
  openViewer(msg)
}
function openVideo(msg: UiMessage){
  openViewer(msg)
}

function onViewerForward(item: MediaItem) {
  viewer.value = null
  viewerFloating.value = false
  closeInfo()
  openForwardPickerFor([item.message])
}

function onViewerDelete(item: MediaItem) {
  viewer.value = null
  viewerFloating.value = false
  closeInfo()
  openDeleteConfirmSingle(item.message)
}

/** Opened from a profile, the pictures near the shown one are decrypted as the user moves. */
function onViewerShown(item: MediaItem) {
  const list = viewer.value?.list
  if (!list) return
  const at = list.findIndex(message => message.id === item.message.id)
  for (const message of list.slice(Math.max(0, at - VIEWER_REACH), at + VIEWER_REACH + 1)) secureFiles.ensureMedia(message)
}

async function onViewerGoTo(item: MediaItem) {
  viewer.value = null
  viewerFloating.value = false
  closeInfo()
  if (item.chat.id && selectedUser.value?.id !== item.chat.id) await openChat(item.chat, { resetStack: true })
  await nextTick()
  if (item.message.id) await jumpToReplied(item.message.id)
}


function isNearBottom(el: HTMLElement, threshold = 400) {
  return el.scrollHeight - el.scrollTop - el.clientHeight < threshold
}

/**
 * The list follows new content while the user stays at the bottom. Whether they do is decided by
 * how they scroll, not by the distance at the moment: a large album or several messages in a row
 * would otherwise outrun a scroll that is still animating.
 */
let followBottom = true
let lastScrollTop = 0
let contentObserver: ResizeObserver | null = null

/** From this far up the way back to the newest messages is offered. */
const JUMP_DISTANCE = 320
const farFromBottom = ref(false)
/** Messages that arrived below while the user was reading further up. */
const newBelow = ref(0)
const showJump = computed(() => farFromBottom.value || newBelow.value > 0)

/**
 * Until this time the user is scrolling up (wheel, touch, keys): nothing may pull the list back to
 * the bottom, even while it is still only a few pixels away from it.
 */
let userScrollUpUntil = 0
const USER_SCROLL_HOLD_MS = 450

function userScrollingUp() {
  return performance.now() < userScrollUpUntil
}

/** The user asked to go up: stop following the newest messages at once, before the list moves. */
function holdUserScrollUp() {
  userScrollUpUntil = performance.now() + USER_SCROLL_HOLD_MS
  followBottom = false
}

/*
 * Following is decided at the very bottom only. A wider margin (it used to be 80px) let the first
 * small steps of a smooth wheel scroll count as "still at the bottom"; then a message coming into
 * view at its real height (rows off screen are not laid out: content-visibility) grew the list and
 * the follow pulled the chat back down, like a spring.
 */
const FOLLOW_DISTANCE = 4

function trackScrollPosition(el: HTMLElement) {
  if (el.scrollTop < lastScrollTop - 1 && !isNearBottom(el, FOLLOW_DISTANCE)) followBottom = false
  lastScrollTop = el.scrollTop
  // With newer messages not loaded yet, the bottom of the list is not the end of the chat.
  farFromBottom.value = hasNewer.value || !isNearBottom(el, JUMP_DISTANCE)

  if (!hasNewer.value && !userScrollingUp() && isNearBottom(el, FOLLOW_DISTANCE)) followBottom = true
  // Close enough to have seen what arrived meanwhile.
  if (newBelow.value && !hasNewer.value && isNearBottom(el, 80)) readNewBelow()
}

function onUserWheel(event: WheelEvent) {
  if (event.deltaY < 0) holdUserScrollUp()
}

let touchY: number | null = null
function onUserTouchStart(event: TouchEvent) {
  touchY = event.touches[0]?.clientY ?? null
}
function onUserTouchMove(event: TouchEvent) {
  const y = event.touches[0]?.clientY
  // The finger moves down: the list goes up.
  if (touchY !== null && y !== undefined && y > touchY + 2) holdUserScrollUp()
  if (y !== undefined) touchY = y
}

function onUserKey(event: KeyboardEvent) {
  if (['PageUp', 'ArrowUp', 'Home'].includes(event.key)) holdUserScrollUp()
}

/** Wheel, touch and keys on the list say where the user is going before the list scrolls. */
function listenForUserScroll(el: HTMLElement | null, previous: HTMLElement | null) {
  if (previous) {
    previous.removeEventListener('wheel', onUserWheel)
    previous.removeEventListener('touchstart', onUserTouchStart)
    previous.removeEventListener('touchmove', onUserTouchMove)
    previous.removeEventListener('keydown', onUserKey)
  }
  if (!el) return
  el.addEventListener('wheel', onUserWheel, { passive: true })
  el.addEventListener('touchstart', onUserTouchStart, { passive: true })
  el.addEventListener('touchmove', onUserTouchMove, { passive: true })
  el.addEventListener('keydown', onUserKey)
}

/** The user reached what arrived meanwhile: only now does it count as read. */
function readNewBelow() {
  newBelow.value = 0

  const chat = selectedUser.value
  if (!chat) return

  const conversation = conversations.value.find(item => item.peerId === chat.id)
  if (conversation) conversation.unreadCount = 0

  const newest = [...messages.value].reverse().find(item => item.id && item.senderId !== myId.value && !item.systemEvent)
  if (!newest?.id) return

  if (chat.isGroup) markGroupReadWhenVisible(chat.id, newest.id)
  else markReadWhenVisible(chat.id, newest.id)
}

function jumpToBottom() {
  const el = scrollBox.value
  if (!el) return

  // The newest messages are not loaded: they replace the window, shown at once at the bottom.
  if (hasNewer.value) {
    void showLatest()
    return
  }

  followBottom = true
  const smooth = isNearBottom(el, 2500) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
}

function resetJump() {
  newBelow.value = 0
  farFromBottom.value = false
  followBottom = true
  lastScrollTop = 0
  userScrollUpUntil = 0
}

function observeContentSize(el: HTMLElement | null) {
  contentObserver?.disconnect()
  contentObserver = null

  const content = el?.firstElementChild
  if (!el || !content || typeof ResizeObserver === 'undefined') return

  contentObserver = new ResizeObserver(() => {
    if (!followBottom || userScrollingUp() || isNearBottom(el, 2)) return
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' })
  })
  contentObserver.observe(content)
}

// ---------------- Where the user left each chat ----------------

const positions = useChatPositions(() => myId.value)

function resetNewer() {
  hasNewer.value = false
  newestId.value = null
  loadingNewer.value = false
}

/** The message at the top edge of the list (the first one whose bottom is below it), and where it sits. */
function topVisibleMessage(el: HTMLElement): { messageId: string; offset: number } | null {
  const rows: Array<{ id: string; el: HTMLElement }> = []
  for (const message of messages.value) {
    const row = message.id ? messageEls.get(message.id) : undefined
    if (message.id && row?.isConnected) rows.push({ id: message.id, el: row })
  }
  if (!rows.length) return null

  const top = el.getBoundingClientRect().top
  let low = 0
  let high = rows.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (rows[middle].el.getBoundingClientRect().bottom <= top) low = middle + 1
    else high = middle
  }
  return { messageId: rows[low].id, offset: rows[low].el.getBoundingClientRect().top - top }
}

/**
 * Saves where the open chat is being read, or forgets it when the user is at the newest messages
 * (the chat then opens at the bottom again, like Telegram).
 */
function rememberPosition() {
  const chat = selectedUser.value
  const el = scrollBox.value
  if (!chat || !el || loadingConversation.value || !messages.value.length) return

  if (!hasNewer.value && isNearBottom(el, 40)) {
    positions.forget(chat.id)
    return
  }

  const top = topVisibleMessage(el)
  if (top) positions.set(chat.id, top)
}

let rememberTimer: number | null = null

/** While scrolling, saved a moment after it stops: a reload or a closed tab keeps the place too. */
function rememberPositionSoon() {
  if (rememberTimer !== null) window.clearTimeout(rememberTimer)
  rememberTimer = window.setTimeout(() => {
    rememberTimer = null
    rememberPosition()
  }, 350)
}

/** Puts `messageId` at `offset` pixels from the top of the list. Returns false when it is not loaded. */
function placeMessage(messageId: string, offset: number) {
  const el = scrollBox.value
  const row = messageEls.get(messageId)
  if (!el || !row) return false
  el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - offset
  lastScrollTop = el.scrollTop
  return true
}

/**
 * Once the newest messages are loaded below the window, the chat is whole again at the bottom:
 * what arrives is added there as usual.
 */
function applyNewerState(page: { hasNewer: boolean; newestId: string | null }) {
  hasNewer.value = page.hasNewer
  newestId.value = page.hasNewer ? page.newestId : null
}

async function openPeerProfile() {
  if (!selectedUser.value) return

  if (selectedUser.value.isGroup) {
    showGroupInfo.value = true
    void chatIndex.start(selectedUser.value.id)
    return
  }

  if (isSavedChat.value) {
    showSavedInfo.value = true
    void chatIndex.start(selectedUser.value.id)
    return
  }

  await openUserProfile(selectedUser.value.username)
}

// ---------------- Profiles and shared media ----------------

const VIEWER_REACH = 6

const showSavedInfo = ref(false)

const chatIndex = useChatIndex({
  myId: () => myId.value,
  open: (raw, senderId, chatId) => openMessage(raw, senderId, chatId)
})

/** The chat the panel shows, which may not be the open one (a group member's profile). */
function infoChat(): ChatTarget | null {
  if (showPeerProfile.value && peerProfile.value) return { id: peerProfile.value.id, username: peerProfile.value.username }
  return selectedUser.value
}

function closeInfo() {
  // Escape reaches the sheet under the viewer too; only the viewer closes then.
  if (viewer.value && !viewerFloating.value) return
  showPeerProfile.value = false
  showGroupInfo.value = false
  showSavedInfo.value = false
  chatIndex.stop()
}

function searchFromInfo() {
  closeInfo()
  search.show()
}

async function goToMessageFromInfo(message: UiMessage) {
  const chat = infoChat()
  viewer.value = null
  closeInfo()
  if (!chat) return
  if (selectedUser.value?.id !== chat.id) await openChat(chat, { resetStack: true })
  await nextTick()
  if (message.id) await jumpToReplied(message.id)
}

async function toggleMuteOf(id: string) {
  try {
    await mutes.toggle(id)
  } catch (error) {
    showSendError(error)
  }
}

async function openGroupFromProfile(groupId: string) {
  closeInfo()
  const group = await groups.load(groupId)
  if (!group) return
  ensureGroupConversation(group)
  await openChat({ id: group.id, username: '', isGroup: true }, { resetStack: true })
}

/** The profile of any user (a peer, or a group member). */
async function openUserProfile(username?: string | null) {
  if (!username) return

  const user = await getUserByUsername(
    username.replace(/^@/, '')
  )

  cachePeerUser(user)
  peerProfile.value = user

  try {
    myContacts.value = await getMyContacts()
  } catch {}

  showPeerProfile.value = true
  void chatIndex.start(user.id)
}

const isPeerInContacts = computed(() => {
  const username = peerProfile.value?.username
  return !!username &&
    myContacts.value.some(c => c.username === username)
})

function profileName() {
  const user = peerProfile.value
  return user?.displayName || '@' + (user?.username ?? '')
}

async function onPeerAddContact(id: string) {
  try {
    await addContact(id)
    myContacts.value = await getMyContacts()
    showToast(t('contacts.addedTo', { name: profileName() }), true)
  } catch (error) {
    showSendError(error)
  }
}

async function onPeerRemoveContact(id: string) {
  try {
    await removeContact(id)
    myContacts.value = await getMyContacts()
    showToast(t('contacts.removedFrom', { name: profileName() }), true)
  } catch (error) {
    showSendError(error)
  }
}

async function onPeerSendMessage(id: string) {
  const profile = peerProfile.value
  if (!profile) return

  await openChat(
    {
      id,
      username: profile.username
    },
    {
      resetStack: true
    }
  )

  showPeerProfile.value = false
}

async function onPeerShareContact(u: ChatUser) {
  const text = u.displayName ? `${u.displayName} (@${u.username})` : `@${u.username}`
  await navigator.clipboard.writeText(text)
  showToast(t('chat.contactCopied'))
}








async function fetchReplyPreview(id: string) {
  try {
    const dto = await getMessageBrief(id)
    replyPreviewCache[id] = await briefPreview(dto)
  } catch {
    replyPreviewCache[id] = t('common.unknown')
  } finally {
    pendingReplyFetch.delete(id)
  }
}


async function briefPreview(dto: Awaited<ReturnType<typeof getMessageBrief>>): Promise<string> {
  const peerId = selectedUser.value?.id
  if (!peerId) return ''

  const opened = await openMessage(dto.encryptedContent || '', dto.senderId, peerId)
  if (opened.state !== 'ok') return dto.fileUrl && opened.state === 'legacy' ? t('common.media') : t('e2ee.unreadablePreview')

  const text = opened.envelope.text
  if (text && text !== EMPTY_MSG_MARKER) return text
  return opened.envelope.file?.name || (dto.fileUrl ? t('common.media') : '—')
}

function currentChatRef(): ChatTarget | null {
  const user = selectedUser.value
  if (!user) return null

  return {
    id: user.id,
    username: normalizeUsername(user.username),
    isGroup: user.isGroup
  }
}

function routeUsername(value: unknown) {
  return typeof value === 'string'
    ? normalizeUsername(value)
    : ''
}

async function replaceChatRoute(chat?: ChatTarget | null) {
  const target = chat?.isGroup
    ? `/g/${chat.id}`
    : chat?.username
      ? `/u/${encodeURIComponent(normalizeUsername(chat.username))}`
      : '/chat'

  if (route.path !== target) {
    await router.replace(target)
  }
}

async function openChat(user: ChatTarget, options: OpenChatOptions = {}) {
  const target: ChatTarget = {
    id: String(user.id),
    username: normalizeUsername(user.username),
    isGroup: !!user.isGroup
  }

  if (!target.id || (!target.username && !target.isGroup)) return

  const current = currentChatRef()

  if (options.resetStack) {
    chatNavStack.value = []
  }

  if (options.pushCurrent && current && current.id !== target.id) {
    const last = chatNavStack.value[chatNavStack.value.length - 1]

    if (last?.id !== current.id) {
      chatNavStack.value.push(current)
    }
  }

  const alreadyOpen = selectedUser.value?.id === target.id

  if (!alreadyOpen) {
    await handleUserSelect(target)
  } else if (selectedUser.value!.username !== target.username) {
    selectedUser.value = target
  }

  if (options.syncRoute !== false) {
    await replaceChatRoute(target)
  }

  // Choosing the open chat again goes down to its newest messages; another chat opens where it was left.
  if (options.scrollToEnd && alreadyOpen) {
    await nextTick()
    jumpToBottom()
  }
}

async function closeChat(syncRoute = true) {
  rememberPosition()
  chatSessionId++
  resetJump()
  if (!viewerFloating.value) viewer.value = null
  chatNavStack.value = []
  selectedUser.value = null
  messages.value = []

  loadingConversation.value = false
  loadingOlder.value = false
  hasMore.value = true
  oldestId.value = null
  resetNewer()

  text.value = ''
  clearPeerTyping()
  resetMessageContext()

  if (syncRoute) {
    await replaceChatRoute(null)
  }
}

async function syncChatFromRoute(value: unknown) {
  const requestId = ++routeSyncRequestId
  const username = routeUsername(value)

  if (!username) {
    if (route.path === '/chat' && selectedUser.value) {
      await closeChat(false)
    }
    return
  }

  const selectedUsername = normalizeUsername(
    selectedUser.value?.username ?? ''
  )

  if (
    selectedUsername &&
    selectedUsername.toLowerCase() === username.toLowerCase()
  ) {
    return
  }

  try {
    const user = await getUserByUsername(username)

    if (requestId !== routeSyncRequestId) return

    cachePeerUser(user)

    await openChat(
      {
        id: user.id,
        username: user.username
      },
      {
        resetStack: true,
        syncRoute: false
      }
    )
  } catch {
    if (requestId !== routeSyncRequestId) return

    showToast(t('chat.usernameNotFound'))
    await replaceChatRoute(null)
  }
}
/** Opens the group in the route (/g/:groupId). */
async function syncGroupFromRoute(value: unknown) {
  const requestId = ++routeSyncRequestId
  const groupId = typeof value === 'string' ? value : ''
  if (!groupId || selectedUser.value?.id === groupId) return

  const group = await groups.load(groupId)
  if (requestId !== routeSyncRequestId) return

  if (!group) {
    showToast(t('groups.notFound'))
    await replaceChatRoute(null)
    return
  }

  ensureGroupConversation(group)
  await openChat({ id: group.id, username: '', isGroup: true }, { resetStack: true, syncRoute: false })
}

async function goBackChat() {
  const previous = chatNavStack.value.pop()
  if (!previous) return

  await openChat(previous)
}

async function openMention(usernameOrAt: string) {
  const username = normalizeUsername(usernameOrAt)

  try {
    const user = await getUserByUsername(username)

    if (!user?.id || !user.username) {
      showToast(t('chat.usernameNotFound'))
      return
    }

    await openChat(
      {
        id: user.id,
        username: user.username
      },
      {
        pushCurrent: true
      }
    )
  } catch {
    showToast(t('chat.usernameNotFound'))
  }
}

async function onOpenChatFromContacts(user: ChatTarget) {
  showContacts.value = false

  await openChat(user, {
    resetStack: true
  })
}

function onMenuAction(a: 'profile'|'contacts'|'saved'|'settings'|'newGroup') {
  menuOpen.value = false
  if (a === 'newGroup') {
    void openNewGroup()
  } else if (a === 'profile') {
    showProfile.value = true
  } else if (a === 'settings') {
    openSettings()
  } else if (a === 'contacts') {
    showContacts.value = true
  } else if (a === 'saved') {
    goSavedMessages()
  }
}

const settingsView = ref<InstanceType<typeof SettingsView> | null>(null)

/** Escape or a click outside: the settings may first ask about unsaved account changes. */
function closeSettings() {
  if (settingsView.value && !settingsView.value.requestClose()) return
  showSettings.value = false
}

function openSettings(section: SettingsShortcut | null = null) {
  showProfile.value = false
  settingsSection.value = section
  showSettings.value = true
}

async function goSavedMessages() {
  const username = normalizeUsername(meProfile.value?.username ?? '')
  if (!myId.value || !username) return

  await openChat(
    {
      id: myId.value,
      username
    },
    {
      resetStack: true
    }
  )
}


let toastTimer: number | null = null

/** `done` adds a check that draws itself ("Copied", "Forwarded to …"); a new toast restarts it. */
function showToast(message: string, done = message === t('chat.copied')) {
  toast.text = message
  toast.done = done
  toast.id++
  toast.show = true
  if (toastTimer !== null) window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => { toast.show = false }, 1600)
}

const {
  selectionMode,
  selectedMessages,
  selectedCount,
  allSelectedAreMine,
  getMsgKey,
  isSelected,
  toggleSelect,
  clearSelection,
  isInTextSelectable,
  onRowMouseDown,
  onRowMouseEnter,
  onRowClick,
  startSelectionFrom,
  onKeydownSelection,
  copySelectedText,
  disposeSelection
} = useMessageSelection({
  messages,
  myId,
  scrollBox,

  canSelect: () =>
    !!selectedUser.value,

  closeMenu,
  showToast
})

const {
  confirmDel,
  openDeleteConfirmSingle,
  openDeleteConfirmMulti,
  openDeleteConfirmList,
  cancelDelete,
  confirmDelete
} = useMessageDelete({
  messages,
  selectedMessages,
  selectedCount,
  allSelectedAreMine,
  isMine,
  clearSelection,
  showToast
})

const {
  quickEmojis,
  reactionPickerFor,
  hoverReactFor,

  applyReaction,
  keepHoverBar,
  hideHoverBarSoon,
  onBubbleHoverStart,
  onBubbleHoverEnd,

  handleReactionUpdated,
  resetReactionUi,
  disposeReactions
} = useMessageReactions({
  messages,
  myId,
  getMsgKey,
  closeMenu
})

const {
  forwardPicker,
  forwardSources,
  openForwardPicker,
  openForwardPickerMulti,
  openForwardPickerFor,
  doForward,
  cacheForwardName,
  resolveForwardLabel,
  openForwardUser
} = useMessageForward({
  messages,
  conversations,
  selectedUser,
  selectedMessages,
  selectedCount,
  myId,

  getContextMessage: () =>
    contextMenu.value.msg,

  closeMenu,
  clearSelection,
  showToast,
  sealAndSend: e2ee.sealAndSend,
  onForwardError: showSendError,
  appendOutgoingMessage,
  updateConversationAfterSend,

  openUserChat: user =>
    openChat(user, {
      pushCurrent: true
    }),

  outbox
})

/** Who wrote a message being forwarded: "You" for your own, the original author for a forward. */
function forwardSenderLabel(message: UiMessage) {
  const author = message.forwardedFromSenderId || message.senderId
  if (author === myId.value) return t('groups.you')
  return resolveForwardLabel(author)
}

const {
  fileInput,
  pendingFiles,
  pendingCaption,
  groupFiles,
  showFileModal,
  sendingFile,

  downloaded,
  downloading,
  fileSizeMap,

  openFilePicker,
  onFilesChosen,
  removePendingFile,
  cancelFileSend,
  addAnotherFile,
  confirmSendFile,

  fileKey,
  fileNameFromUrl,
  humanFileSize,
  ensureFileSize,
  downloadFile,
  sendVoice
} = useMessageFiles({
  selectedUser,
  replyingTo,
  sealAndSend: e2ee.sealAndSend,
  secureFiles,
  onFileError: showSendError,
  appendOutgoingMessage,
  updateConversationAfterSend,
  outbox
})

const {
  mediaInput,
  pendingMedia,
  showMediaModal,
  sendingMedia,
  mediaCaption,
  mediaGroupItems,
  compressImages,
  allImagesSelected,

  openMediaPicker,
  onMediaChosen,
  addAnotherMedia,
  removePendingMedia,
  cancelMediaSend,
  confirmSendMedia,

  isImageFile,
  objUrl,
  compressImageFile,
  disposeMedia
} = useMessageMedia({
  selectedUser,
  replyingTo,
  sealAndSend: e2ee.sealAndSend,
  secureFiles,
  onMediaError: showSendError,
  appendOutgoingMessage,
  updateConversationAfterSend,
  outbox
})

// Blocking, link previews, search and pins.
const blocks = useBlocksStore()
const mutes = useMutesStore()
const preferences = usePreferencesStore()
const peerBlocked = computed(() => blocks.isBlocked(selectedUser.value?.id))

const linkPreview = useLinkPreview(
  text,
  computed(() => !!selectedUser.value && !editingMessage.value)
)

const search = useMessageSearch({
  messages,
  hasMore,
  loadOlderMessages,
  jumpTo: id => jumpToReplied(id)
})

const pins = usePinnedMessages({
  selectedUser,
  myId,
  openMessage,
  jumpTo: id => jumpToReplied(id),
  onError: showSendError
})

const blockTarget = ref<string | null>(null)
const blocking = ref(false)
const blockTargetName = computed(() =>
  peerProfile.value?.id === blockTarget.value
    ? (peerProfile.value?.displayName || '@' + (peerProfile.value?.username || ''))
    : ''
)

function askBlock(userId: string) {
  blockTarget.value = userId
}

async function confirmBlock() {
  const userId = blockTarget.value
  if (!userId) return
  blocking.value = true
  try {
    await blocks.block(userId)
    markOffline(userId, new Date().toISOString())
    showPeerProfile.value = false
  } catch (error) {
    showSendError(error)
  } finally {
    blocking.value = false
    blockTarget.value = null
  }
}

function onUnblock(userId: string) {
  void blocks.unblock(userId).catch(showSendError)
}

function onSendVoice(recorded: RecordedVoice) {
  void sendVoice(recorded.blob, recorded.mime, recorded.voice)
}

function onVoiceError(error: unknown) {
  console.warn('voice recording failed', error)
  showToast(t('chat.micError'))
}

const {
  canSend,
  loadDraft,
  autoGrow,
  onComposerInput,
  onBlurInput,
  send
} = useChatComposer({
  myId,
  selectedUser,
  text,
  msgInput,
  editingMessage,
  replyingTo,
  sealAndSend: e2ee.sealAndSend,
  peerMissingKey: e2ee.peerMissingKey,
  onSendError: showSendError,
  takeLinkPreview: () => linkPreview.take(),
  appendOutgoingMessage,
  updateConversationAfterSend,
  completeEdit,
  outbox
})

const infoActions: InfoActions = {
  fileKind: fileKindOf,
  mediaSrc: secureFiles.mediaSrc,
  mediaState: secureFiles.mediaState,
  ensureMedia: secureFiles.ensureMedia,
  openMedia(message) {
    if (!secureFiles.mediaSrc(message) || !message.id) return
    // Oldest first, as in the chat.
    const list = [...chatIndex.media.value].reverse()
    const chat = infoChat() ?? undefined
    if (player.state.playing) void player.toggle()
    viewerFloating.value = false
    viewer.value = { key: message.id, origin: null, list, chat }
  },
  playAudio(message, list) {
    const chat = infoChat()
    if (!chat || !message.file) return
    const track = trackOf(message, chat)
    void player.play(track, list.filter(item => item.file).map(item => trackOf(item, chat)).filter(item => item.kind === track.kind))
  },
  download: message => downloadFile(message),
  goTo: message => void goToMessageFromInfo(message),
  humanFileSize,
  fileKey,
  downloading,
  downloaded
}

const editor = useMessageEditor({
  selectedChatId: () => selectedUser.value?.id ?? null,
  messages,
  sealAndSend: e2ee.sealAndSend,
  secureFiles,
  compressImage: file => compressImageFile(file),
  toAbsoluteUrl: url => toAbsoluteFileUrl(url),
  describeError: error => getErrorMessage(error),
  onSaved: () => scheduleSync({ messages: false })
})

/** Attachment messages are edited in their own sheet, text ones in the composer. */
function editFromMenu() {
  const message = contextMenu.value.msg
  if (!message?.fileUrl) {
    doEdit()
    return
  }
  closeMenu()
  editor.open(message)
}

const messageListActions={
  onScroll:onScrollLoadMore,
  onRowClick,
  onRowMouseDown,
  onRowMouseEnter,
  onBubbleDblClick,
  onBubbleHoverStart,
  onBubbleHoverEnd,
  openMenu,
  jumpToReply:jumpToReplied,
  resolveReplyPreview,
  cacheForwardName,
  resolveForwardLabel,
  openForwardUser,
  openMention,
  openImage,
  openVideo,
  fileKey,
  fileNameFromUrl,
  humanFileSize,
  downloadFile,
  fileKind:fileKindOf,
  playAudio,
  forwardMany:(list:UiMessage[])=>openForwardPickerFor(list),
  deleteMany:(list:UiMessage[])=>{
    closeMenu()
    openDeleteConfirmList(list)
  },
  mediaSrc:secureFiles.mediaSrc,
  mediaState:secureFiles.mediaState,
  applyReaction,
  keepHoverBar,
  hideHoverBarSoon,
  closeReactionPicker:()=>{ reactionPickerFor.value=null },
  isSelected,
  toggleSelect,
  closeMenu,
  startSelection:startSelectionFrom,
  openForwardPicker,
  reply:doReply,
  edit:editFromMenu,
  canEdit,
  canPin:()=>!selectedGroupId.value||groups.can(selectedGroupId.value,'pinMessages'),
  deleteMessage:(message:UiMessage)=>{
    closeMenu()
    openDeleteConfirmSingle(message)
  },
  retrySend:(message:UiMessage)=>{ void outbox.retry(message) },
  discardFailed:(message:UiMessage)=>outbox.discard(message),
  canRetry:(message:UiMessage)=>outbox.canRetry(message),
  copied:()=>showToast(t('chat.copied')),
  togglePin:(message:UiMessage)=>{ closeMenu(); return pins.toggle(message) },
  isPinned:(message:UiMessage|null)=>pins.isPinned(message)
}

// Encrypted images and videos are downloaded and decrypted as they appear in the chat.
watch(
  () => messages.value.map(message => (message.file ? message.fileUrl : null)),
  () => {
    for (const message of messages.value) secureFiles.ensureMedia(message)
  }
)

// ---------------- Audio ----------------

function formatVoiceDate(iso?: string | null) {
  const date = toDateSafe(iso)
  if (!date) return ''
  return new Intl.DateTimeFormat(locale.value === 'en' ? 'en' : 'fa', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

/** How a voice or music message appears in the player. */
function trackOf(message: UiMessage, chat: ChatTarget): AudioTrack {
  const file = message.file!
  const key = (message.id || message.clientId)!

  if (file.voice) {
    const sender = message.senderId === myId.value
      ? meProfile.value?.displayName || '@' + (meProfile.value?.username ?? '')
      : chat.isGroup ? memberLabel(chat.id, message.senderId) : peerLabel(chat)
    return {
      key,
      message,
      chat,
      kind: 'voice',
      title: sender,
      subtitle: formatVoiceDate(message.sentAt),
      cover: null,
      duration: file.voice.duration,
      size: file.size
    }
  }

  const name = file.audio?.title || file.name.replace(/\.[^.]+$/, '')
  return {
    key,
    message,
    chat,
    kind: 'music',
    title: file.audio?.performer || name,
    subtitle: file.audio?.performer ? name : '',
    cover: file.audio?.cover ?? null,
    duration: file.audio?.duration ?? 0,
    size: file.size
  }
}

/**
 * The open chat's audio of a kind, in playing order: voice messages follow the conversation,
 * music goes from the newest down the list.
 */
function audioTracks(kind: AudioTrack['kind']): AudioTrack[] {
  const chat = selectedUser.value
  if (!chat) return []

  const tracks = messages.value
    .filter(message => message.file && (message.id || message.clientId) && (fileKindOf(message) === 'voice' || fileKindOf(message) === 'audio'))
    .map(message => trackOf(message, chat))
    .filter(track => track.kind === kind)

  return kind === 'music' ? tracks.reverse() : tracks
}

function playAudio(message: UiMessage) {
  const chat = selectedUser.value
  if (!chat || !message.file) return
  const track = trackOf(message, chat)
  void player.play(track, audioTracks(track.kind))
}

// Older messages loading or new ones arriving extend what the player can move to.
watch(
  () => messages.value.filter(message => message.file?.voice || message.file?.mime.startsWith('audio/')).map(message => message.id || message.clientId).join(),
  () => {
    const current = player.state.current
    if (current && selectedUser.value?.id === current.chat.id) player.syncQueue(current.chat.id, audioTracks(current.kind))
  }
)

/** Opens the chat of a track and shows its message. */
async function goToTrack(track: AudioTrack) {
  if (selectedUser.value?.id !== track.chat.id) await openChat(track.chat, { resetStack: true })
  await nextTick()
  if (track.message.id) await jumpToReplied(track.message.id)
}

async function onSelectTrack(track: AudioTrack) {
  await goToTrack(track)
  startSelectionFrom(track.message)
}

function onForwardTrack(track: AudioTrack) {
  openForwardPickerFor([track.message])
}

// This account's key was replaced on another device and has just been restored here:
// everything on screen was decrypted with the old key, so load it again.
watch(
  () => e2ee.identity?.keyId,
  (current, previous) => {
    if (previous && current && current !== previous && pageAlive) void initializeChatPage()
  }
)

watch(selectedUser, async (current, previous) => {
  // Learn early whether the peer can receive encrypted messages and whether their key changed
  // (for a group: whether any member's key changed).
  if (current?.isGroup) {
    void groups.load(current.id)
    void e2ee.getGroupKeys(current.id).catch(() => {})
  } else if (current) {
    void e2ee.getActivePeerKey(current.id).catch(() => {})
  }

  if (current?.id !== previous?.id) {
    // The previous chat's decrypted media is let go, except the song playing and anything the
    // media viewer (perhaps floating in picture-in-picture) still shows.
    if (previous && !viewer.value) {
      const playing = player.state.current?.message
      secureFiles.releaseExcept([playing?.fileUrl, playing?.clientId && `local:${playing.clientId}`].filter((key): key is string => !!key))
    }

    linkPreview.reset()
    search.close()
    pins.reset()
    if (current) void pins.load()
  }

  clearSelection()
  resetReactionUi()
  clearPeerTyping()

  if (previous?.id && previous.id !== current?.id) {
    void stopTyping(previous.id).catch(() => {})
  }

  await nextTick()
  autoGrow(undefined, { animate: false })

  if (!current || current.isGroup) return

  await ensurePeerCached(current.id)

  if (
    onlineIds.has(current.id) ||
    lastSeenMap[current.id]
  ) {
    return
  }

  try {
    const user = await getUserByUsername(
      normalizeUsername(current.username)
    )

    if (selectedUser.value?.id !== current.id) return

    cachePeerUser(user)
  } catch {}
}, { immediate: true })


watch(
  () => route.params.username,
  username => {
    if (!routeSyncReady) return
    void syncChatFromRoute(username)
  }
)

watch(
  () => route.params.groupId,
  groupId => {
    if (!routeSyncReady || !groupId) return
    void syncGroupFromRoute(groupId)
  }
)



watch(selectedCount, count => {
  if (
    count === 0 &&
    selectionMode.value
  ) {
    selectionMode.value = false
  }
})



function setMessageScrollElement(element:HTMLElement|null){
  listenForUserScroll(element, scrollBox.value)
  scrollBox.value=element
  observeContentSize(element)
}

function setMessageMenuElement(element:HTMLElement|null){
  menuEl.value=element
}

function setComposerMessageInput(
  element:
    HTMLElement | null
) {
  msgInput.value = element
}

function setComposerFileInput(
  element:
    HTMLInputElement | null
) {
  fileInput.value = element
}

function setComposerMediaInput(
  element:
    HTMLInputElement | null
) {
  mediaInput.value = element
}


function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') closeMenu()
}
function onWindowScroll() {
  closeMenu()
}
function onWindowResize() {
  repositionMenu()
  isNarrow.value =
    window.innerWidth < 768
}

function registerPageListeners() {
  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pagehide', rememberPosition)
  window.addEventListener('online', onBackOnline)
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('keydown', onKeydownSelection)
  window.addEventListener('scroll', onWindowScroll, true)
  window.addEventListener('resize', onWindowResize)
}

function unregisterPageListeners() {
  document.removeEventListener('visibilitychange', onVisibilityChange)
  window.removeEventListener('pagehide', rememberPosition)
  window.removeEventListener('online', onBackOnline)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('keydown', onKeydownSelection)
  window.removeEventListener('scroll', onWindowScroll, true)
  window.removeEventListener('resize', onWindowResize)
}

function scrollToMessageEl(el: HTMLElement) {
  const sc = scrollBox.value as HTMLElement | null
  if (!sc) return
  const scRect = sc.getBoundingClientRect()
  const elRect = el.getBoundingClientRect()
  const offset = elRect.top - scRect.top
  const target = sc.scrollTop + offset - (sc.clientHeight / 2) + (el.clientHeight / 2)
  sc.scrollTo({ top: Math.max(0, target), behavior: 'smooth' })
}

/** Tints the whole line of a message for a moment, to show where a jump landed. */
function flashMessage(el: HTMLElement) {
  const line = el.closest<HTMLElement>('.msg-line') ?? el
  line.classList.remove('msg-flash')
  void line.offsetWidth
  line.classList.add('msg-flash')
  line.addEventListener('animationend', () => line.classList.remove('msg-flash'), { once: true })
}

/**
 * Goes to a message: scrolled to when it is loaded, otherwise the messages around it are loaded in
 * place of what is shown (however far back it is), as Telegram does for replies and pins.
 */
async function jumpToReplied(replyId: string) {
  let el = messageEls.get(replyId)

  if (!el && await showAround(replyId)) {
    await nextTick()
    el = messageEls.get(replyId)
  }

  if (el) {
    scrollToMessageEl(el)
    flashMessage(el)
  } else {
    showToast(t('chat.messageUnavailable'))
  }
}

/** Replaces the shown messages with those around `messageId`. False when it is not in the chat. */
async function showAround(messageId: string): Promise<boolean> {
  const user = selectedUser.value
  if (!user || loadingConversation.value) return false

  const sessionId = chatSessionId
  loadingNewer.value = true

  try {
    const page = await prepareMessagePage(user.id, { aroundId: messageId }, sessionId)
    if (!page || page.anchorMissing || !page.messages.some(item => item.id === messageId)) return false

    followBottom = false
    holdUserScrollUp()
    hasMore.value = page.hasMore
    oldestId.value = page.oldestId
    applyNewerState(page)
    windowKey.value++
    messages.value = page.hasNewer ? page.messages : [...page.messages, ...outbox.failedFor(user.id)]

    await nextTick()
    if (!isActiveChat(sessionId, user.id)) return false

    // Straight there: a smooth scroll across a list that was just replaced means nothing.
    const el = scrollBox.value
    const row = messageEls.get(messageId)
    if (el && row) placeMessage(messageId, Math.max(0, (el.clientHeight - row.offsetHeight) / 2))
    if (el) trackScrollPosition(el)
    return true
  } catch (error) {
    console.warn('loading the messages around a message failed', error)
    return false
  } finally {
    if (sessionId === chatSessionId) loadingNewer.value = false
  }
}

/** Shows the newest messages (instead of an older window), at the bottom. */
async function showLatest() {
  const user = selectedUser.value
  if (!user) return

  const sessionId = chatSessionId
  loadingNewer.value = true

  try {
    const page = await prepareMessagePage(user.id, {}, sessionId)
    if (!page) return

    hasMore.value = page.hasMore
    oldestId.value = page.oldestId
    resetNewer()
    windowKey.value++
    messages.value = [...page.messages, ...outbox.failedFor(user.id)]

    await nextTick()
    if (!isActiveChat(sessionId, user.id)) return

    const el = scrollBox.value
    if (el) {
      el.scrollTop = el.scrollHeight
      lastScrollTop = el.scrollTop
    }
    followBottom = true
    farFromBottom.value = false
    positions.forget(user.id)
    readNewBelow()
  } catch (error) {
    if (isActiveChat(sessionId, user.id)) showToast(t('chat.loadFailed'))
  } finally {
    if (sessionId === chatSessionId) loadingNewer.value = false
  }
}

/** Messages held at most; past this, the far end of the window is let go (and loads again when needed). */
const MAX_WINDOW = 500
const KEEP_WINDOW = 350

/**
 * Keeps a long session light: after loading older messages the newest are dropped, after loading
 * newer ones the oldest are, keeping the place on screen. Not while searching, which reads all
 * that is loaded.
 */
async function trimWindow(drop: 'newest' | 'oldest') {
  const list = messages.value
  if (list.length <= MAX_WINDOW || search.open.value) return

  if (drop === 'newest') {
    let end = KEEP_WINDOW
    while (end > 0 && !list[end - 1].id) end--
    const last = list[end - 1]
    if (!last?.id) return
    windowKey.value++
    messages.value = list.slice(0, end)
    hasNewer.value = true
    newestId.value = last.id
    followBottom = false
    return
  }

  const el = scrollBox.value
  const anchor = el ? topVisibleMessage(el) : null
  let start = list.length - KEEP_WINDOW
  while (start < list.length && !list[start].id) start++
  const first = list[start]
  if (!first?.id) return

  windowKey.value++
  messages.value = list.slice(start)
  hasMore.value = true
  oldestId.value = first.id

  await nextTick()
  if (anchor) placeMessage(anchor.messageId, anchor.offset)
}

/** The next page below the window, as the user scrolls down to it. */
async function loadNewerMessages(): Promise<boolean> {
  const user = selectedUser.value
  const after = newestId.value
  if (!user || !hasNewer.value || !after || loadingConversation.value || loadingNewer.value) return false

  const sessionId = chatSessionId
  loadingNewer.value = true

  try {
    const page = await prepareMessagePage(user.id, { afterId: after }, sessionId)
    if (!page) return false

    // The last loaded message was deleted meanwhile: start again from the newest.
    if (page.anchorMissing) {
      loadingNewer.value = false
      await showLatest()
      return true
    }

    const known = new Set(messages.value.map(item => item.id).filter(Boolean))
    const fresh = page.messages.filter(item => !known.has(item.id))
    applyNewerState(page)
    messages.value = page.hasNewer
      ? [...messages.value, ...fresh]
      : [...messages.value, ...fresh, ...outbox.failedFor(user.id)]

    await nextTick()
    if (!isActiveChat(sessionId, user.id)) return false
    await trimWindow('oldest')

    const el = scrollBox.value
    if (el) trackScrollPosition(el)
    return true
  } catch (error) {
    if (isActiveChat(sessionId, user.id)) console.warn('load newer messages failed', error)
    return false
  } finally {
    if (sessionId === chatSessionId) loadingNewer.value = false
  }
}

function isActiveChat(
  sessionId: number,
  userId: string
) {
  return (
    sessionId === chatSessionId &&
    selectedUser.value?.id === userId
  )
}

type PreparedMessagePage = {
  messages: UiMessage[]
  source: ServerMessage[]
  hasMore: boolean
  oldestId: string | null
  hasNewer: boolean
  newestId: string | null
  anchorMissing: boolean
}

function serverMessageId(message: ServerMessage) {
  return message.messageId ?? message.MessageId ?? message.id ?? ''
}

function serverSenderId(message: ServerMessage) {
  return String(message.senderId ?? message.SenderId ?? '')
}

function serverMessageIsDeleted(message: ServerMessage) {
  return Boolean(message.isDeleted ?? message.IsDeleted)
}

function serverMessageIsUnread(message: ServerMessage) {
  return (message.isRead ?? message.IsRead) !== true
}

type PageAnchor = { beforeId?: string; afterId?: string; aroundId?: string }

async function prepareMessagePage(
  userId: string,
  anchor: PageAnchor,
  sessionId: number
): Promise<PreparedMessagePage | null> {
  const page = await getConversationPaged(userId, anchor.beforeId, 50, { afterId: anchor.afterId, aroundId: anchor.aroundId })

  if (!isActiveChat(sessionId, userId)) return null

  const visibleItems = page.items.filter(message => !serverMessageIsDeleted(message))

  if (!visibleItems.length) {
    return {
      messages: [],
      source: page.items,
      hasMore: page.hasMore,
      oldestId: page.oldestId,
      hasNewer: page.hasNewer,
      newestId: page.newestId,
      anchorMissing: page.anchorMissing
    }
  }

  const prepared = await Promise.all(
    visibleItems.map(async message => {
      const ui = await mapServerMessage(message, {
        myId: myId.value,
        open: (raw, senderId) => openMessage(raw, senderId, userId)
      })

      if (ui.forwardedFromSenderId) {
        void cacheForwardName(ui.forwardedFromSenderId)
      }

      return ui
    })
  )

  if (!isActiveChat(sessionId, userId)) return null

  for (const message of prepared) {
    // Sizes of encrypted attachments are in the message; only old plain files need a HEAD.
    if (!message.fileUrl || message.file) continue

    const key = fileKey(message)
    if (!fileSizeMap[key]) {
      void ensureFileSize(message.fileUrl, key)
    }
  }

  return {
    messages: prepared,
    source: page.items,
    hasMore: page.hasMore,
    oldestId: page.oldestId,
    hasNewer: page.hasNewer,
    newestId: page.newestId,
    anchorMissing: page.anchorMissing
  }
}

async function loadOlderMessages(): Promise<boolean> {
  const user = selectedUser.value

  if (
    !user ||
    !hasMore.value ||
    loadingConversation.value ||
    loadingOlder.value
  ) {
    return false
  }

  const sessionId = chatSessionId
  const element = scrollBox.value
  const previousHeight = element?.scrollHeight ?? 0
  const previousTop = element?.scrollTop ?? 0

  loadingOlder.value = true

  try {
    let cursor = oldestId.value || undefined

    // اگر یک صفحه فقط پیام حذف‌شده داشت،
    // حداکثر پنج صفحه جلوتر بررسی می‌شود.
    for (let attempt = 0; attempt < 5; attempt++) {
      const page = await prepareMessagePage(user.id, { beforeId: cursor }, sessionId)
      if (!page) return false

      hasMore.value = page.hasMore
      oldestId.value = page.oldestId

      if (page.messages.length) {
        messages.value = [...page.messages, ...messages.value]

        await nextTick()

        if (isActiveChat(sessionId, user.id) && element) {
          element.scrollTop =
            previousTop + element.scrollHeight - previousHeight
        }

        // Below the screen: dropping the newest end does not move what is shown.
        await trimWindow('newest')

        return true
      }

      if (
        !page.hasMore ||
        !page.oldestId ||
        page.oldestId === cursor
      ) {
        return false
      }

      cursor = page.oldestId
    }

    return false
  } catch (error) {
    if (isActiveChat(sessionId, user.id)) {
      console.warn('load older messages failed', error)
    }

    return false
  } finally {
    if (sessionId === chatSessionId) {
      loadingOlder.value = false
    }
  }
}


async function selectConversation(conv: UiConversation) {
  await openChat(
    {
      id: conv.peerId,
      username: conv.username,
      isGroup: conv.isGroup
    },
    {
      resetStack: true,
      scrollToEnd: true
    }
  )
}





async function onScrollLoadMore() {
  const el = scrollBox.value
  if (!el) return

  trackScrollPosition(el)
  rememberPositionSoon()

  // A screen and a half ahead, so the next page is usually there before the user is.
  const ahead = el.clientHeight * 1.5
  if (hasNewer.value && el.scrollHeight - el.scrollTop - el.clientHeight < ahead) void loadNewerMessages()
  if (el.scrollTop < Math.max(80, ahead)) await loadOlderMessages()
}



watch(
  () => route.params.code,
  code => { if (routeSyncReady && typeof code === 'string') inviteCode.value = code }
)

async function initializeChatPage() {
  routeSyncReady = false
  routeSyncRequestId++
  resetState()

  // An expired token is fine here: it is renewed when the server can be reached.
  const token = getToken()
  if (!token) {
    router.replace('/login')
    return
  }

  try { await disconnectFromChatHub() } catch {}

  if (!pageAlive) return

  if (token) {
    session.syncFromToken()

    // Nothing can be read or sent before this device has the account's key.
    await e2ee.init(myId.value)
    if (!pageAlive) return
    await e2ee.whenReady()
    if (!pageAlive) return

    void blocks.load()
    void mutes.load()
    wireSignalR()

    try {
      await connectToChatHub(token)
      if (!pageAlive) return

      const ids = await fetchOnlineUsers()
      if (!pageAlive) return

      setOnlineSnapshot(ids)
      syncPush()
    } catch (error) {
      if (pageAlive) {
        console.warn(
          'initial SignalR connection failed',
          error
        )
      }
    }
  }
  

  try {
    const data = await getConversations()
    if (!pageAlive) return

    await session.loadMe()
    if (!pageAlive) return

    // Member names are needed for the group previews ("Ali: ...").
    await Promise.all((data || []).filter(c => c.isGroup).map(c => groups.load(c.peerId)))
    if (!pageAlive) return

    setConversations(data || [])
    } catch (error) {
      if (pageAlive) {
        console.warn(
          'load conversations failed',
          error
        )
      }
    }
  if (!pageAlive) return
  routeSyncReady = true
  if (typeof route.params.code === 'string') inviteCode.value = route.params.code
  else if (route.params.groupId) await syncGroupFromRoute(route.params.groupId)
  else await syncChatFromRoute(route.params.username)

}

onMounted(async () => {
  pageAlive = true

  onWindowResize()
  registerPageListeners()

  await nextTick()
  if (!pageAlive) return

  autoGrow(undefined, { animate: false })

  try {
    await initializeChatPage()
  } catch (error) {
    if (pageAlive) {
      console.error(
        'chat initialization failed',
        error
      )
    }
  }
})

onBeforeUnmount(() => {
  rememberPosition()
  if (rememberTimer !== null) window.clearTimeout(rememberTimer)
  pageAlive = false
  routeSyncReady = false
  routeSyncRequestId++
  chatSessionId++

  resetPeers()
  // The decrypted audio goes with the page.
  player.close()
  secureFiles.releaseAll()
  chatIndex.reset()
  if (slowTimer !== null) window.clearInterval(slowTimer)
  contentObserver?.disconnect()

  unregisterPageListeners()
  disposeSelection()
  disposeReactions()
  disposeMedia()
  signalR.dispose()
  clearPeerTyping()

  void disconnectFromChatHub().catch(() => {})
})

function wireSignalR() {
  signalR.dispose()

  signalR.onUserOnline(markOnline)
  signalR.onUserOffline(markOffline)
  signalR.onOnlineSnapshot(setOnlineSnapshot)
  signalR.onUserLastSeen(setLastSeen)
  signalR.onPresenceHidden(hidePresence)
  signalR.onReconnected(() => {
    sendPendingReads()
    scheduleSync({ messages: true }, 0)
  })
  signalR.onMessageSent(onMessageSentElsewhere)
  signalR.onChatRead(payload => {
    if (payload.readerId === myId.value) {
      // Read on another of my devices.
      const conversation = conversations.value.find(item => item.peerId === payload.chatId)
      if (conversation) conversation.unreadCount = 0
      void clearChatNotifications(chatTag(payload.chatId))
      return
    }
    if (selectedUser.value?.id === payload.chatId) markMineReadUpTo(payload.readUpToUtc)
  })
  signalR.onMessageReceived(async rawMessage => {
    const message = rawMessage as IncomingMessage
    const senderId = String(message.senderId ?? message.SenderId ?? '')
    const groupId = String(message.groupId ?? message.GroupId ?? '') || null
    const systemEvent = message.systemEvent ?? message.SystemEvent ?? null

    // My own messages come back only as group service messages ("you added ...").
    if (!senderId || (senderId === myId.value && !systemEvent)) return

    // Messages are filed under their chat: the group, or the sender of a private message.
    const chatId = groupId ?? senderId
    if (groupId) {
      markGroupChat(groupId)
      const group = await groups.load(groupId)
      if (group) ensureGroupConversation(group)
    }

    const active = selectedUser.value?.id === chatId
    const sessionId = chatSessionId

    // Read further up in the open chat, a new message is not seen yet: it counts as unread.
    upsertIncomingConversation(chatId, message, (!active || !followBottom) && !systemEvent)
    if (!groupId) void ensurePeerCached(senderId)
    if (!systemEvent) void notifyIncoming(chatId, senderId, message, active)

    if (!active) {
      const cipher = encryptedBodyOf(message)
      const conversation = conversations.value.find(item => item.peerId === chatId)
      if (systemEvent && conversation) {
        conversation.lastPreview = describeSystemEvent(systemEvent, senderId, id => memberLabel(chatId, id, true))
      } else if (cipher) {
        void refreshConversationPreview(chatId, cipher, senderId)
      }
      return
    }

    // Reading older history: it is counted on the way-down button and loaded when the user gets there.
    if (hasNewer.value) {
      if (!systemEvent) newBelow.value++
      const cipher = encryptedBodyOf(message)
      if (cipher) void refreshConversationPreview(chatId, cipher, senderId)
      return
    }

    try {
      const ui = await mapServerMessage(message, {
        myId: myId.value,
        open: (raw, from) => openMessage(raw, from, chatId),
        fallbackSentAt: new Date().toISOString()
      })

      if (!isActiveChat(sessionId, chatId)) return

      if (ui.forwardedFromSenderId) {
        void cacheForwardName(ui.forwardedFromSenderId)
      }

      messages.value.push(ui)
      updateIncomingPreview(chatId, ui)

      if (ui.fileUrl && !ui.file) {
        const key = fileKey(ui)
        if (!fileSizeMap[key]) void ensureFileSize(ui.fileUrl, key)
      }

      await nextTick()

      if (!isActiveChat(sessionId, chatId)) return

      if (!followBottom) {
        if (!systemEvent) newBelow.value++
        return
      }

      const messageId = message.messageId ?? message.MessageId ?? message.id
      if (messageId && groupId) markGroupReadWhenVisible(groupId, String(messageId))
      else if (messageId) markReadWhenVisible(chatId, String(messageId))
    } catch (error) {
      if (isActiveChat(sessionId, chatId)) {
        console.warn('incoming message failed', error)
      }
    }
  })

  


  signalR.onDelivered(async (info: any) => {
    const cid = info.clientId ?? info.ClientId
    const m = cid ? messages.value.find(x => x.clientId === cid) : undefined

    // Only a list that follows the newest messages stays at the bottom; one scrolled up stays put.
    const stick = followBottom && !userScrollingUp()

    if (!m) return

    if (info.messageId) m.id = info.messageId
    if (info.sentAt)    m.sentAt = info.sentAt

    m.status = 'delivered'

    // The content is already shown from what was encrypted locally; only the stored URL is new.
    const fileUrl = info.fileUrl ?? info.FileUrl ?? null
    if (fileUrl) {
      m.fileUrl = toAbsoluteFileUrl(fileUrl)
      if (m.clientId && m.fileUrl) secureFiles.adoptServerUrl(m.clientId, m.fileUrl)
      if (!m.file) {
        const k = fileKey(m)
        if (!fileSizeMap[k]) ensureFileSize(m.fileUrl!, k)
      }
    }

    await nextTick()
    const el = scrollBox.value as HTMLElement | null
    if (el && stick) el.scrollTop = el.scrollHeight
    await nextTick()
  })




  signalR.onMessageRead((info: any) => {
    const m = messages.value.find(x => x.id === info.messageId)
    if (m) {
      m.status = 'read'
      if (info.readAtUtc) m.readAtUtc = info.readAtUtc
    }
  })


  signalR.onTyping(payload => {
    const senderId = String(payload.SenderId || '')
    const chatId = payload.GroupId || senderId

    // My own typing (another of my devices in Saved Messages) is not shown.
    if (!senderId || senderId === myId.value || chatId !== selectedUser.value?.id) return

    typingName.value = payload.GroupId ? memberLabel(payload.GroupId, senderId) : ''
    isPeerTyping.value = true

    if (typingTimer !== null) {
      window.clearTimeout(typingTimer)
    }

    typingTimer = window.setTimeout(() => {
      isPeerTyping.value = false
      typingTimer = null
    }, TYPING_IDLE_MS)
  })

  signalR.onTypingStopped(payload => {
    const senderId = String(payload.SenderId || '')
    const chatId = payload.GroupId || senderId

    if (!senderId || chatId !== selectedUser.value?.id) return

    clearPeerTyping()
  })

  signalR.onMessageEdited(async (p) => {
    const m = messages.value.find(x => x.id === p.messageId)
    if (!m) return
    try {
      const partnerId = selectedUser.value?.id
      if (!partnerId) return
      const opened = await openMessage(p.encryptedContent, m.senderId, partnerId)
      if (opened.state === 'ok') {
        const edited = opened.envelope.text
        m.plainText = edited && edited !== EMPTY_MSG_MARKER ? edited : ''
        m.cipher = 'ok'
        if (opened.envelope.file) m.file = opened.envelope.file
        applyEditedFile(m, p.fileUrl)
      } else {
        m.plainText = ''
        m.cipher = opened.state
      }
      m.updatedAtUtc = p.updatedAtUtc || new Date().toISOString()
    } catch (e) {
      console.warn('decrypt edited failed', e)
    }
    scheduleSync({ messages: false })
  })

  signalR.onMessageDeleted((p) => {
    pins.forget(p.messageId)
    player.forget(p.messageId)
    chatIndex.forget(p.messageId)
    // The chat list may be showing it, or counting it as unread.
    scheduleSync({ messages: false })
    const i = messages.value.findIndex(x => x.id === p.messageId)
    if (i >= 0) messages.value.splice(i, 1)
  })

  signalR.onPinsChanged(payload => pins.onPinsChanged(payload))
  signalR.onMutesChanged(payload => mutes.apply(String(payload.chatId), payload.muted))
  signalR.onGroupUpdated(payload => { void onGroupUpdated(payload.groupId) })
  signalR.onGroupRemoved(payload => { void onGroupGone(payload.groupId) })
  signalR.onGroupRead(payload => {
    if (payload.readerId === myId.value) {
      // Read on another of my devices.
      const conversation = conversations.value.find(item => item.peerId === payload.groupId)
      if (conversation) conversation.unreadCount = 0
      void clearChatNotifications(chatTag(payload.groupId))
      return
    }
    if (selectedUser.value?.id === payload.groupId) markMineReadUpTo(payload.readUpToUtc)
  })
  signalR.onSessionTerminated(() => { void onSessionTerminated() })
  signalR.onBlockListChanged(() => { void blocks.load() })

  signalR.onIdentityKeyChanged(payload => {
    void e2ee.onIdentityKeyChanged(String(payload.userId), String(payload.keyId))
  })

  signalR.onReactionUpdated(
    handleReactionUpdated
  )
  }

/** The message got another attachment (edited here, on another device, or by its sender). */
function applyEditedFile(message: UiMessage, fileUrl?: string | null) {
  const url = toAbsoluteFileUrl(fileUrl ?? null)
  if (!url || url === message.fileUrl) return
  if (message.clientId) secureFiles.forgetLocal(message.clientId)
  message.fileUrl = url
  player.forget(message.id ?? '')
}

/** My messages in the open chat up to this time were read by the other side. */
function markMineReadUpTo(readUpToUtc: string) {
  // Server times may come without a zone; toDateSafe reads them as UTC.
  const upTo = toDateSafe(readUpToUtc)?.getTime() ?? 0
  for (const message of messages.value) {
    if (message.senderId === myId.value && message.status === 'delivered' && (toDateSafe(message.sentAt)?.getTime() ?? Infinity) <= upTo) {
      message.status = 'read'
    }
  }
}

/** Something I sent from another device: it joins the chat like a message sent here. */
async function onMessageSentElsewhere(raw: ServerMessage) {
  const clientId = raw.clientId ?? raw.ClientId
  // This device sent it (the upload path announces to every connection).
  if (clientId && (outbox.owns(clientId) || messages.value.some(item => item.clientId === clientId))) return

  const groupId = String(raw.groupId ?? raw.GroupId ?? '') || null
  const chatId = groupId ?? String(raw.receiverId ?? raw.ReceiverId ?? '')
  const id = raw.messageId ?? raw.MessageId ?? raw.id
  if (!chatId || !id || messages.value.some(item => item.id === id)) return

  const sessionId = chatSessionId
  const active = selectedUser.value?.id === chatId

  upsertIncomingConversation(chatId, raw, false)

  if (!active || hasNewer.value) {
    const cipher = encryptedBodyOf(raw)
    if (cipher) void refreshConversationPreview(chatId, cipher, myId.value)
    return
  }

  const ui = await mapServerMessage(raw, {
    myId: myId.value,
    open: (body, from) => openMessage(body, from, chatId),
    fallbackSentAt: new Date().toISOString()
  })
  if (!isActiveChat(sessionId, chatId) || messages.value.some(item => item.id === id)) return

  messages.value.push(ui)
  updateIncomingPreview(chatId, ui)
}

// ---------------- Catching up with the server ----------------

let syncTimer: number | null = null
let syncMessagesToo = false

/** Fetches the chat list (and the open chat) again; bursts of events are folded into one request. */
function scheduleSync(options: { messages: boolean }, delay = 500) {
  syncMessagesToo ||= options.messages
  if (syncTimer !== null) window.clearTimeout(syncTimer)
  syncTimer = window.setTimeout(() => {
    syncTimer = null
    const withMessages = syncMessagesToo
    syncMessagesToo = false
    void syncWithServer(withMessages).catch(error => console.warn('sync failed', error))
  }, delay)
}

async function syncWithServer(withMessages: boolean) {
  if (!pageAlive || e2ee.status !== 'ready') return

  const sessionId = chatSessionId
  const chat = selectedUser.value

  const data = await getConversations()
  if (!pageAlive) return

  await Promise.all((data || []).filter(c => c.isGroup).map(c => groups.load(c.peerId)))
  if (!pageAlive) return

  setConversations(data || [])

  // A chat that is open and being looked at has nothing unread.
  if (chat && followBottom && document.visibilityState === 'visible') {
    const conversation = conversations.value.find(item => item.peerId === chat.id)
    if (conversation) conversation.unreadCount = 0
  }

  if (withMessages && chat && isActiveChat(sessionId, chat.id)) await mergeNewestPage(chat, sessionId)
}

/** Brings the open chat up to date with what happened while this device was not listening. */
async function mergeNewestPage(chat: ChatTarget, sessionId: number) {
  // Reading older history: what is new is counted and loaded once the user comes down to it.
  if (hasNewer.value) return

  const page = await prepareMessagePage(chat.id, {}, sessionId)
  if (!page) return

  const byId = new Map(messages.value.filter(item => item.id).map(item => [item.id!, item]))
  const unsent = messages.value.filter(item => !item.id)
  const overlaps = page.messages.some(item => byId.has(item.id!))

  // More was missed than one page holds: start again from the newest messages.
  if (!overlaps && page.hasMore) {
    messages.value = [...page.messages, ...unsent]
    hasMore.value = page.hasMore
    oldestId.value = page.oldestId
  } else {
    const onServer = new Set(page.messages.map(item => item.id))
    const oldest = page.hasMore ? toDateSafe(page.messages[0]?.sentAt)?.getTime() ?? 0 : -Infinity

    // A message that is gone from the range this page covers was deleted meanwhile.
    const kept = messages.value.filter(item =>
      !item.id || onServer.has(item.id) || (toDateSafe(item.sentAt)?.getTime() ?? 0) < oldest)

    for (const fresh of page.messages) {
      const known = byId.get(fresh.id!)
      if (known) {
        known.plainText = fresh.plainText
        known.updatedAtUtc = fresh.updatedAtUtc
        if (fresh.file) known.file = fresh.file
        if (fresh.fileUrl) applyEditedFile(known, fresh.fileUrl)
        known.reactions = fresh.reactions
        if (fresh.status) known.status = fresh.status
        continue
      }

      // Sent just before the connection dropped: the server has it, the confirmation never came.
      const pending = fresh.senderId === myId.value
        ? kept.find(item => !item.id && item.status !== 'failed' && item.plainText === fresh.plainText && item.file?.name === fresh.file?.name)
        : undefined
      if (pending) {
        pending.id = fresh.id
        pending.status = fresh.status
        pending.sentAt = fresh.sentAt
        pending.fileUrl = fresh.fileUrl
      } else {
        kept.push(fresh)
        if (!followBottom && fresh.senderId !== myId.value && !fresh.systemEvent) newBelow.value++
      }
    }

    const time = (item: UiMessage) => (item.id ? toDateSafe(item.sentAt)?.getTime() ?? 0 : Infinity)
    messages.value = kept.sort((a, b) => time(a) - time(b))
  }

  if (followBottom) markChatSeen(chat, page.source)
}

/** Reports the newest incoming unread message of an open chat as read (everything older goes with it). */
function markChatSeen(chat: ChatTarget, source: ServerMessage[]) {
  const newest = [...source].reverse().find(message =>
    !serverMessageIsDeleted(message) &&
    serverSenderId(message) !== myId.value &&
    serverMessageIsUnread(message))

  const id = newest ? serverMessageId(newest) : ''
  if (!id) return

  if (chat.isGroup) markGroupReadWhenVisible(chat.id, id)
  else markReadWhenVisible(chat.id, id)
}

let hiddenSince = 0

function onVisibilityChange() {
  flushPendingReads()

  if (document.visibilityState === 'hidden') {
    rememberPosition()
    hiddenSince = Date.now()
    return
  }

  // A phone may have silently dropped the connection while the app was in the background.
  if (hiddenSince && Date.now() - hiddenSince > 60_000) scheduleSync({ messages: true }, 0)
  hiddenSince = 0
}

function onBackOnline() {
  if (e2ee.status === 'error') void e2ee.init(myId.value)
  else scheduleSync({ messages: true }, 0)
}

// ---------------- Notifications, muted chats, read receipts ----------------

/** Same tag as push notifications from the server, so one chat never shows two notifications. */
function chatTag(chatId: string) {
  return 'chat-' + chatId.replace(/-/g, '')
}

async function toggleMute() {
  const id = selectedUser.value?.id
  if (!id) return
  try {
    await mutes.toggle(id)
  } catch (error) {
    showSendError(error)
  }
}

/** Keeps this browser's push subscription in line with the notification settings. */
function syncPush() {
  void syncPushSubscription({
    enabled: preferences.prefs.notifications,
    showSender: preferences.prefs.notificationPreview,
    lang: locale.value === 'en' ? 'en' : 'fa'
  }).catch(error => console.warn('push subscription failed', error))
}

watch([() => preferences.prefs.notifications, () => preferences.prefs.notificationPreview, locale], () => {
  if (pageAlive) syncPush()
})

/**
 * Sound for a message outside the open chat; a system notification as well while the page is
 * hidden. Muted chats stay silent.
 */
async function notifyIncoming(chatId: string, senderId: string, message: IncomingMessage, active: boolean) {
  const prefs = preferences.prefs
  if (!prefs.notifications || mutes.isMuted(chatId)) return
  const isGroup = chatId !== senderId

  const visible = document.visibilityState === 'visible'
  if (visible && active) return
  if (prefs.notificationSound) playNotificationSound()
  if (visible) return

  const meta = isGroup ? null : await ensurePeerCached(senderId)
  const username = meta?.username || ''
  let title = 'PhiChat'
  let body = t('chat.newMessage')

  if (prefs.notificationPreview) {
    title = isGroup
      ? groups.details[chatId]?.title || title
      : displayById[senderId] || meta?.displayName || (username ? '@' + username : title)
    const cipher = encryptedBodyOf(message)
    if (cipher) {
      try {
        const opened = await openMessage(cipher, senderId, chatId)
        if (opened.state === 'ok') {
          const text = opened.envelope.text && opened.envelope.text !== EMPTY_MSG_MARKER ? opened.envelope.text : ''
          body = previewText({ plainText: text, fileUrl: message.fileUrl ?? null, file: opened.envelope.file ?? null }) || body
        }
      } catch {}
    }
    if (isGroup) body = `${isolate(memberLabel(chatId, senderId))}: ${body}`
  }

  await showMessageNotification({
    title,
    body,
    tag: chatTag(chatId),
    url: isGroup ? `/g/${chatId}` : username ? `/u/${username}` : '/chat'
  })
}

/** Read receipts go out only while the chat is actually visible; otherwise they wait for the user to come back. */
/**
 * Newest message to mark as read per chat. An entry stays until the server has confirmed it, so a
 * read that fails (the connection dropped, the server restarted) is sent again, not lost.
 */
const pendingReads = new Map<string, string>()
const pendingGroupReads = new Map<string, string>()

function sendPendingReads() {
  if (document.visibilityState !== 'visible') return

  const confirm = (pending: Map<string, string>, chatId: string, messageId: string) => {
    if (pending.get(chatId) === messageId) pending.delete(chatId)
  }

  for (const [chatId, messageId] of pendingReads) {
    markChatRead(chatId, messageId).then(() => confirm(pendingReads, chatId, messageId), () => {})
  }
  for (const [groupId, messageId] of pendingGroupReads) {
    markGroupRead(groupId, messageId).then(() => confirm(pendingGroupReads, groupId, messageId), () => {})
  }
}

function markReadWhenVisible(chatId: string, messageId: string) {
  pendingReads.set(chatId, messageId)
  sendPendingReads()
}

function markGroupReadWhenVisible(groupId: string, messageId: string) {
  pendingGroupReads.set(groupId, messageId)
  sendPendingReads()
}

function flushPendingReads() {
  if (document.visibilityState !== 'visible') return
  sendPendingReads()
  if (selectedUser.value) void clearChatNotifications(chatTag(selectedUser.value.id))
}

/** This session was ended from another device: sign out here and forget the encryption key. */
async function onSessionTerminated() {
  pageAlive = false
  try { await disconnectFromChatHub() } catch {}
  await logout()
  session.reset()
  e2ee.resetState()
  mutes.reset()
  groups.reset()
  await router.replace({ path: '/login', query: { ended: '1' } })
}

// ---------------- Groups ----------------

/** A member's name in a group ("you" for me when `youForMe`); also works for people who left. */
function memberLabel(groupId: string, userId: string, youForMe = false): string {
  if (youForMe && userId === myId.value) return t('groups.you')
  // Current members, then people seen in the group before (e.g. removed), then the peer directory.
  const member = groups.member(groupId, userId) ?? groups.known(userId)
  if (member) return member.displayName || '@' + member.username
  if (!displayById[userId]) void ensurePeerCached(userId)
  return displayById[userId] || conversations.value.find(c => c.peerId === userId)?.displayName || t('common.unknown')
}

/** Sender names on incoming messages and service message texts in the open group. */
const groupRendering = computed(() => {
  const chat = selectedUser.value
  if (!chat?.isGroup) return null
  const groupId = chat.id
  return {
    senderName: (userId: string) => memberLabel(groupId, userId),
    senderColor: (userId: string) => colorFromString(userId),
    systemText: (message: UiMessage) => describeSystemEvent(message.systemEvent, message.senderId, id => memberLabel(groupId, id, true))
  }
})

/** Members of the open group whose encryption key changed since we last saw it. */
const changedMembers = computed(() => {
  const chat = selectedUser.value
  if (!chat?.isGroup) return []
  return (groups.details[chat.id]?.members ?? []).filter(m => m.userId !== myId.value && e2ee.keyChanged[m.userId])
})

const changedMemberNames = computed(() => changedMembers.value.map(m => m.displayName || '@' + m.username).join(', '))

async function acknowledgeKeyChange() {
  const chat = selectedUser.value
  if (!chat) return
  if (!chat.isGroup) {
    await e2ee.trustPeerKey(chat.id, false)
    return
  }
  await Promise.all(changedMembers.value.map(m => e2ee.trustPeerKey(m.userId, false)))
}

/** Adds the group to the chat list if it is not there yet (e.g. we were just added). */
function ensureGroupConversation(group: GroupDetails) {
  markGroupChat(group.id)
  displayById[group.id] = group.title
  avatarById[group.id] = group.avatarUrl ?? null

  const existing = conversations.value.find(item => item.peerId === group.id)
  if (existing) {
    existing.displayName = group.title
    existing.avatarUrl = group.avatarUrl ?? null
    existing.memberCount = group.members.length
    return
  }

  conversations.value.unshift({
    peerId: group.id,
    isGroup: true,
    memberCount: group.members.length,
    username: '',
    displayName: group.title,
    avatarUrl: group.avatarUrl ?? null,
    unreadCount: 0,
    lastSentAt: new Date().toISOString(),
    lastFileUrl: null,
    lastPreview: null
  })
}

async function onGroupUpdated(groupId: string) {
  // Members may have changed: the next message must be encrypted for the new list.
  e2ee.invalidateGroupKeys(groupId)
  const group = await groups.load(groupId, true)
  if (group) ensureGroupConversation(group)
  else await onGroupGone(groupId)
}

/** We left, were removed, or the group was deleted. */
async function onGroupGone(groupId: string) {
  groups.forget(groupId)
  e2ee.invalidateGroupKeys(groupId)
  conversations.value = conversations.value.filter(item => item.peerId !== groupId)
  if (selectedUser.value?.id === groupId) {
    showGroupInfo.value = false
    await closeChat()
  }
}

// ---------------- Group rules and invite links ----------------

const selectedGroupId = computed(() => (selectedUser.value?.isGroup ? selectedUser.value.id : null))
const canWriteHere = computed(() => !selectedGroupId.value || !groups.details[selectedGroupId.value] || groups.can(selectedGroupId.value, 'sendMessages'))
const canAttachHere = computed(() => !selectedGroupId.value || !groups.details[selectedGroupId.value] || groups.can(selectedGroupId.value, 'sendMedia'))

const slowNow = ref(Date.now())
let slowTimer: number | null = null

/** How long the user has to wait before writing in a group with slow mode. */
const slowLeft = computed(() => {
  const id = selectedGroupId.value
  const seconds = id ? groups.details[id]?.slowModeSeconds ?? 0 : 0
  if (!id || !seconds || groups.canManage(id)) return 0

  const list = messages.value
  for (let i = list.length - 1; i >= 0; i--) {
    const message = list[i]
    if (message.senderId !== myId.value || message.systemEvent) continue
    const sent = toDateSafe(message.sentAt)?.getTime() ?? 0
    return Math.max(0, Math.ceil((sent + seconds * 1000 - slowNow.value) / 1000))
  }
  return 0
})

const slowBlocked = computed(() => slowLeft.value > 0 && !editingMessage.value)

watch(slowLeft, left => {
  if (left > 0 && slowTimer === null) {
    slowTimer = window.setInterval(() => { slowNow.value = Date.now() }, 1000)
  } else if (left <= 0 && slowTimer !== null) {
    window.clearInterval(slowTimer)
    slowTimer = null
  }
})

// A message just sent starts the wait; the clock has to be current to see it.
watch(() => messages.value.length, () => { slowNow.value = Date.now() })

/** Enter does not go through the send button: the wait counts here too, and the text stays in the box. */
function onComposerSend() {
  if (!slowBlocked.value) void send()
}

const inviteCode = ref<string | null>(null)

async function closeInvite() {
  inviteCode.value = null
  if (route.params.code) await router.replace('/chat')
}

async function onJoinedGroup(group: GroupDetails) {
  inviteCode.value = null
  groups.set(group)
  ensureGroupConversation(group)
  await openChat({ id: group.id, username: '', isGroup: true }, { resetStack: true })
}

async function openInvitedGroup(groupId: string) {
  inviteCode.value = null
  const group = await groups.load(groupId)
  if (!group) return
  ensureGroupConversation(group)
  await openChat({ id: group.id, username: '', isGroup: true }, { resetStack: true })
}

async function onLeftGroup(groupId: string) {
  showGroupInfo.value = false
  await onGroupGone(groupId)
}

/** People to put in a group: contacts and private-chat partners. */
const groupCandidates = computed<PickablePerson[]>(() => {
  const people = new Map<string, PickablePerson>()
  for (const contact of myContacts.value) {
    const id = String(contact.contactId ?? contact.userId ?? contact.id ?? '')
    if (id && id !== myId.value) people.set(id, { id, username: contact.username, displayName: contact.displayName, avatarUrl: contact.avatarUrl })
  }
  for (const conversation of conversations.value) {
    if (conversation.isGroup || conversation.peerId === myId.value || people.has(conversation.peerId) || !conversation.username) continue
    people.set(conversation.peerId, {
      id: conversation.peerId,
      username: conversation.username,
      displayName: displayById[conversation.peerId] ?? conversation.displayName,
      avatarUrl: avatarById[conversation.peerId] ?? conversation.avatarUrl
    })
  }
  return [...people.values()]
})

async function openNewGroup() {
  try {
    myContacts.value = await getMyContacts()
  } catch {}
  showNewGroup.value = true
}

async function onGroupCreated(group: GroupDetails) {
  showNewGroup.value = false
  groups.set(group)
  ensureGroupConversation(group)
  await openChat({ id: group.id, username: '', isGroup: true }, { resetStack: true })
}

async function handleUserSelect(user: ChatTarget) {
  // The chat being left keeps its place for next time.
  rememberPosition()

  const sessionId = ++chatSessionId
  resetJump()

  selectedUser.value = user
  messages.value = []
  text.value = loadDraft(user.id)

  hasMore.value = true
  oldestId.value = null
  resetNewer()
  loadingOlder.value = false
  loadingConversation.value = true

  const conversation = conversations.value.find(item => item.peerId === user.id)
  const unread = conversation?.unreadCount ?? 0
  const saved = positions.get(user.id)

  try {
    // Left part way up: only the messages around that place are loaded (not everything after it).
    const page = await prepareMessagePage(user.id, saved ? { aroundId: saved.messageId } : {}, sessionId)
    if (!page) return

    hasMore.value = page.hasMore
    oldestId.value = page.oldestId
    applyNewerState(page)
    // Messages that could not be sent are still waiting for a retry (they belong after the newest).
    messages.value = page.hasNewer ? page.messages : [...page.messages, ...outbox.failedFor(user.id)]

    await nextTick()

    if (!isActiveChat(sessionId, user.id)) return

    const element = scrollBox.value
    let restored = false
    if (saved && !page.anchorMissing && element) {
      // The saved message itself may have been deleted since: the one that took its place stands in.
      const standIn = page.messages[Math.min(page.hasMore ? 25 : 0, page.messages.length - 1)]?.id
      restored = placeMessage(saved.messageId, saved.offset) || (!!standIn && placeMessage(standIn, saved.offset))
    }

    if (element && !restored) element.scrollTop = element.scrollHeight
    if (element) lastScrollTop = element.scrollTop

    const atNewest = !restored || (!hasNewer.value && !!element && isNearBottom(element, 80))
    followBottom = atNewest && (!element || isNearBottom(element, FOLLOW_DISTANCE) || !restored)
    if (element) farFromBottom.value = hasNewer.value || !isNearBottom(element, JUMP_DISTANCE)

    if (atNewest) {
      if (conversation) conversation.unreadCount = 0
      markChatSeen(user, page.source)
    } else {
      // Unread messages wait below: counted on the way-down button and read when reached.
      newBelow.value = unread
    }
    if (!saved || page.anchorMissing) positions.forget(user.id)
    void clearChatNotifications(chatTag(user.id))
  } catch (error) {
    if (isActiveChat(sessionId, user.id)) {
      console.warn('load conversation failed', error)
      showToast(t('chat.loadFailed'))
    }
  } finally {
    if (isActiveChat(sessionId, user.id)) {
      loadingConversation.value = false
    }
  }
}


function toAbsoluteFileUrl(url: string | null): string | null {
  return url ? toAbsoluteServerUrl(url) : null
}
</script>

<style scoped>
.jump-enter-from, .jump-leave-to { opacity: 0; transform: translateY(10px) scale(.8); }
.jump-enter-active { transition: opacity .14s ease, transform .24s cubic-bezier(.2, 1.3, .4, 1); }
.jump-leave-active { transition: opacity .12s ease, transform .12s ease; }

/* The in-chat search bar unfolds from under the header and folds back into it. */
.search-reveal-enter-active { transition: grid-template-rows .3s cubic-bezier(.2, .9, .3, 1), opacity .2s ease; }
.search-reveal-leave-active { transition: grid-template-rows .22s cubic-bezier(.4, 0, .6, 1), opacity .16s ease; }
.search-reveal-enter-from, .search-reveal-leave-to { grid-template-rows: 0fr; opacity: 0; }
.search-reveal-enter-active :deep(.search-bar) { transition: transform .3s cubic-bezier(.2, .9, .3, 1); }
.search-reveal-leave-active :deep(.search-bar) { transition: transform .22s ease; }
.search-reveal-enter-from :deep(.search-bar), .search-reveal-leave-to :deep(.search-bar) { transform: translateY(-10px); }
@media (prefers-reduced-motion: reduce) {
  .search-reveal-enter-active, .search-reveal-leave-active,
  .search-reveal-enter-active :deep(.search-bar), .search-reveal-leave-active :deep(.search-bar) { transition: none; }
}
</style>
