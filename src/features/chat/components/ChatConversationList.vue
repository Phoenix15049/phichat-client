<template>
  <aside
    class="flex flex-col bg-surface border-line"
    :class="props.isNarrow ? 'w-full' : 'w-80 lg:w-[380px] border-e'"
  >
    <!-- The avatar stands over the chat list's avatars; the line continues the chat header's. -->
    <div class="h-14 shrink-0 ps-[22px] pe-3 flex items-center gap-3.5 border-b border-line">
      <button type="button" class="relative shrink-0 w-10 h-10 rounded-[35%] overflow-hidden grid place-items-center ring-2 ring-accent/30 hover:ring-accent/70 transition active:scale-95" :aria-label="$t('menu.open')" @click="emit('open-menu')">
        <img v-if="props.me?.avatarUrl" :src="props.me.avatarUrl" class="w-full h-full object-cover" alt="" />
        <span
          v-else
          class="w-full h-full grid place-items-center text-white text-[13px] font-semibold"
          :style="{ backgroundColor: colorFromString(props.me?.displayName || props.me?.username || 'U') }"
        ><span v-ink-center>{{ initialsOf(props.me?.displayName || props.me?.username || 'U') }}</span></span>
      </button>

      <div class="relative flex-1">
        <Search class="absolute top-1/2 -translate-y-1/2 start-3 w-4 h-4 text-muted pointer-events-none" />
        <input
          v-model="query"
          type="search"
          class="w-full h-10 rounded-full bg-surface-2 ps-9 pe-3 text-sm text-ink placeholder:text-muted outline-none ring-accent/50 focus:ring-2 transition"
          :placeholder="$t('chat.searchChats')"
        />
      </div>
    </div>

    <div class="flex-1 overflow-y-auto px-2 pt-1.5 pb-2">
      <button
        v-for="conversation in filtered"
        :key="conversation.peerId"
        v-ripple
        type="button"
        class="chat-row relative overflow-hidden w-full px-2.5 py-2 rounded-2xl flex gap-3 items-center text-start transition-colors"
        :class="props.selectedUserId === conversation.peerId ? 'chat-row-on' : 'hover:bg-surface-2'"
        @click.stop="emit('select', conversation)"
      >
        <div class="relative shrink-0">
          <div v-if="isSaved(conversation)" class="w-12 h-12 rounded-[35%] grid place-items-center bg-accent text-white">
            <Bookmark class="w-5 h-5" />
          </div>
          <div
            v-else
            class="w-12 h-12 rounded-[35%] overflow-hidden grid place-items-center"
            :style="!props.avatarById[conversation.peerId] ? { backgroundColor: colorFromString(nameOf(conversation)) } : {}"
          >
            <img
              v-if="props.avatarById[conversation.peerId]"
              :src="props.avatarById[conversation.peerId] || ''"
              class="w-full h-full object-cover"
              alt=""
            />
            <span v-else class="text-white font-semibold"><span v-ink-center>{{ initialsOf(nameOf(conversation)) }}</span></span>
          </div>
          <span
            v-if="props.onlineIds.has(conversation.peerId) && !isSaved(conversation)"
            class="absolute -bottom-0.5 -end-0.5 w-3 h-3 rounded-full bg-accent ring-2 ring-surface"
          ></span>
        </div>

        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2">
            <div class="flex-1 min-w-0 font-semibold text-[15px] text-ink truncate">
              <Users v-if="conversation.isGroup" class="inline w-4 h-4 me-1 text-muted align-[-3px]" :aria-label="$t('groups.group')" />
              <bdi><EmojiText :text="nameOf(conversation)" /></bdi>
              <Transition name="icon-pop">
                <BellOff
                  v-if="props.mutedIds?.has(conversation.peerId)"
                  class="inline w-3.5 h-3.5 ms-1 text-muted align-[-2px]"
                  :aria-label="$t('chat.muted')"
                />
              </Transition>
            </div>
            <div class="shrink-0 text-[12px]" :class="conversation.unreadCount > 0 ? 'text-accent' : 'text-muted'">
              {{ formatListTime(conversation.lastSentAt || null) }}
            </div>
          </div>

          <div class="mt-0.5 flex items-center gap-2">
            <!-- The preview runs in its own direction (so an English one in the Persian list is cut
                 at its end, with the "…" there) but stays on the list's side. -->
            <div dir="auto" class="flex-1 min-w-0 text-[13.5px] text-muted truncate rtl:text-right ltr:text-left">
              <span v-if="conversation.lastFileUrl && !conversation.lastPreview" class="inline-flex items-center gap-1">
                <Paperclip class="w-3.5 h-3.5 shrink-0" />
                <span>{{ $t('common.media') }}</span>
              </span>
              <bdi v-else><EmojiText :text="conversation.lastPreview" /></bdi>
            </div>
            <span
              v-if="conversation.unreadCount > 0"
              class="shrink-0 inline-flex items-center justify-center rounded-lg text-white text-[12px] font-semibold min-w-[22px] h-[22px] px-1.5"
              :class="props.mutedIds?.has(conversation.peerId) ? 'bg-muted' : 'bg-accent'"
            >
              {{ conversation.unreadCount > 99 ? '99+' : conversation.unreadCount }}
            </span>
          </div>
        </div>
      </button>

      <div v-if="!filtered.length" class="h-full flex flex-col items-center justify-center gap-2 p-6 text-center text-muted">
        <MessagesSquare class="w-10 h-10 opacity-60" />
        <div class="text-sm">{{ query ? $t('chat.noSearchResults') : $t('chat.noChats') }}</div>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import EmojiText from '../../emoji/EmojiText'
import { colorFromString, initialsOf } from '../../../utils/avatar'
import { BellOff, Bookmark, MessagesSquare, Paperclip, Search, Users } from 'lucide-vue-next'
import { t } from '../../../i18n'
import { formatListTime } from '../../../utils/time'
import type { ChatUser, UiConversation } from '../../../types/chat'

const props = defineProps<{
  conversations: UiConversation[]
  selectedUserId: string | null
  isNarrow: boolean
  onlineIds: Set<string>
  /** The signed-in user: the chat with oneself is Saved Messages. */
  myId?: string
  me?: Partial<ChatUser> | null
  /** Muted chats: a bell-off icon and a grey unread badge. */
  mutedIds?: Set<string>
  avatarById: Record<string, string | null>
  displayById: Record<string, string | null>
}>()

const emit = defineEmits<{
  (event: 'select', conversation: UiConversation): void
  (event: 'open-menu'): void
}>()

const query = ref('')

const isSaved = (conversation: UiConversation) => !!props.myId && conversation.peerId === props.myId

function nameOf(conversation: UiConversation) {
  if (isSaved(conversation)) return t('menu.savedMessages')
  return props.displayById[conversation.peerId] || conversation.displayName || '@' + conversation.username
}

/** Filters by name or username (the previews are decrypted locally, so they are searchable too). */
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return props.conversations
  return props.conversations.filter(c =>
    nameOf(c).toLowerCase().includes(q) ||
    c.username.toLowerCase().includes(q) ||
    (c.lastPreview || '').toLowerCase().includes(q)
  )
})
</script>

<style scoped>
@reference "../../../assets/tailwind.css";

/* The open chat: a soft glow with a bar on its leading edge. */
.chat-row-on {
  background: linear-gradient(90deg, color-mix(in srgb, var(--color-accent) 22%, transparent), color-mix(in srgb, var(--color-accent) 7%, transparent));
}
[dir="rtl"] .chat-row-on {
  background: linear-gradient(270deg, color-mix(in srgb, var(--color-accent) 22%, transparent), color-mix(in srgb, var(--color-accent) 7%, transparent));
}
.chat-row-on::before {
  content: '';
  @apply absolute inset-y-3 start-0 w-1 rounded-e-full bg-accent;
}
</style>
