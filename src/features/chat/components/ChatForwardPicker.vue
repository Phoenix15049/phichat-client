<template>
  <!--
    Forwarding, as in Telegram: what is being forwarded on top, the chats to choose (one or
    several), whether the sender's name and the captions go along, and an optional comment.
  -->
  <ModalSheet narrow :open="open" @close="emit('close')">
    <div class="sheet">
      <header class="flex items-center gap-1 px-4 pt-4 pb-2">
        <div class="flex-1 min-w-0">
          <h2 class="text-lg font-semibold text-ink leading-6">{{ $t('forward.title') }}</h2>
          <p class="text-[12.5px] text-muted">{{ $t('forward.messages', { n: sources.length }, sources.length) }}</p>
        </div>
        <button type="button" class="icon-btn" :aria-label="$t('common.close')" @click="emit('close')">
          <X class="w-5 h-5" />
        </button>
      </header>

      <!-- What is being forwarded -->
      <div class="mx-4 preview">
        <div v-for="item in previewItems" :key="item.key" class="preview-row">
          <span class="preview-from" v-if="hideSender === false && item.from"><bdi>{{ item.from }}</bdi></span>
          <span class="preview-text" dir="auto"><EmojiText :text="item.text" /></span>
        </div>
        <div v-if="sources.length > previewItems.length" class="text-[12px] text-muted">
          {{ $t('forward.andMore', { n: sources.length - previewItems.length }) }}
        </div>
      </div>

      <div class="px-4 pt-3">
        <div class="relative">
          <Search class="w-4 h-4 text-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            ref="searchInput"
            v-model="query"
            type="search"
            class="input w-full !ps-9"
            dir="auto"
            :placeholder="$t('forward.search')"
            @keydown.enter.prevent="filtered[0] && toggle(filtered[0].peerId)"
          />
        </div>
      </div>

      <ul class="list" role="listbox" aria-multiselectable="true" :aria-label="$t('forward.title')">
        <TransitionGroup name="list">
          <li v-for="chat in filtered" :key="chat.peerId">
            <button
              type="button"
              role="option"
              class="row"
              :class="picked.includes(chat.peerId) ? 'row-on' : ''"
              :aria-selected="picked.includes(chat.peerId)"
              @click="toggle(chat.peerId)"
              @dblclick="sendTo(chat.peerId)"
            >
              <span class="relative shrink-0">
                <span
                  class="w-11 h-11 rounded-[35%] overflow-hidden grid place-items-center text-white text-sm font-semibold"
                  :style="isSaved(chat) ? { backgroundColor: 'var(--color-accent)' } : !chat.avatarUrl ? { backgroundColor: colorFromString(label(chat)) } : {}"
                >
                  <Bookmark v-if="isSaved(chat)" class="w-5 h-5" />
                  <img v-else-if="chat.avatarUrl" :src="chat.avatarUrl" class="w-full h-full object-cover" alt="" />
                  <Users v-else-if="chat.isGroup" class="w-5 h-5" />
                  <span v-else v-ink-center>{{ initialsOf(label(chat)) }}</span>
                </span>
                <span class="tick" :class="picked.includes(chat.peerId) ? 'tick-on' : ''" aria-hidden="true">
                  <svg viewBox="0 0 24 24" class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round">
                    <path class="tick-path" d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
                  </svg>
                </span>
              </span>
              <span class="flex-1 min-w-0 text-start">
                <span class="block text-[14.5px] font-medium text-ink truncate">
                  <bdi v-if="isSaved(chat)">{{ $t('menu.savedMessages') }}</bdi>
                  <bdi v-else><EmojiText :text="label(chat)" /></bdi>
                </span>
                <span class="block text-[12.5px] text-muted truncate">
                  <template v-if="isSaved(chat)">{{ $t('forward.savedHint') }}</template>
                  <template v-else-if="chat.isGroup">{{ $t('groups.membersCount', { n: chat.memberCount ?? 0 }) }}</template>
                  <span v-else dir="ltr">@{{ chat.username }}</span>
                </span>
              </span>
            </button>
          </li>
        </TransitionGroup>
        <li v-if="!filtered.length" class="py-8 text-center text-sm text-muted">{{ $t('forward.noChats') }}</li>
      </ul>

      <!-- Options and sending: they come up once a chat is chosen. -->
      <Transition name="footer">
        <footer v-if="picked.length" class="footer">
          <div class="flex flex-wrap gap-2 mb-2.5">
            <button type="button" class="option" :class="!hideSender ? 'option-on' : ''" :aria-pressed="!hideSender" @click="hideSender = !hideSender">
              <span class="option-box"><Check class="w-3 h-3" :stroke-width="3.4" /></span>
              <span>{{ $t('forward.showSender') }}</span>
            </button>
            <button
              v-if="hasCaptions"
              type="button"
              class="option"
              :class="!hideCaptions ? 'option-on' : ''"
              :aria-pressed="!hideCaptions"
              @click="hideCaptions = !hideCaptions"
            >
              <span class="option-box"><Check class="w-3 h-3" :stroke-width="3.4" /></span>
              <span>{{ $t('forward.showCaptions') }}</span>
            </button>
          </div>

          <div class="flex items-end gap-2">
            <textarea
              ref="commentInput"
              v-model="comment"
              rows="1"
              class="input flex-1 resize-none leading-6 max-h-28"
              dir="auto"
              maxlength="4000"
              :placeholder="$t('forward.comment')"
              @input="growComment"
              @keydown.enter.exact.prevent="send"
            ></textarea>
            <button type="button" class="send" :aria-label="$t('forward.send')" @click="send">
              <SendHorizontal class="w-5 h-5 rtl:-scale-x-100" />
              <Transition name="count">
                <span v-if="picked.length > 1" :key="picked.length" class="send-count">{{ picked.length }}</span>
              </Transition>
            </button>
          </div>
          <p class="mt-2 text-[12px] text-muted truncate">
            {{ $t('forward.to') }} <bdi class="text-ink">{{ pickedNames }}</bdi>
          </p>
        </footer>
      </Transition>
    </div>
  </ModalSheet>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Bookmark, Check, Search, SendHorizontal, Users, X } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import ModalSheet from '../../../components/ModalSheet.vue'
import EmojiText from '../../emoji/EmojiText'
import type { UiConversation, UiMessage } from '../../../types/chat'
import { colorFromString, initialsOf } from '../../../utils/avatar'
import { normalizeForSearch } from '../composables/useMessageSearch'
import { previewText } from '../composables/useConversations'

export type ForwardOptions = {
  /** Sent as the user's own messages, without "Forwarded from". */
  hideSender: boolean
  /** Media goes without its caption. */
  hideCaptions: boolean
  /** Sent before the forwarded messages. */
  comment: string
}

const props = defineProps<{
  open: boolean
  sources: UiMessage[]
  conversations: UiConversation[]
  myId?: string
  /** Who wrote a message originally (for "Forwarded from"). */
  senderLabel: (message: UiMessage) => string
}>()

const emit = defineEmits<{
  (event: 'close'): void
  (event: 'send', targets: string[], options: ForwardOptions): void
}>()

const { t } = useI18n()

const query = ref('')
const picked = ref<string[]>([])
const hideSender = ref(false)
const hideCaptions = ref(false)
const comment = ref('')
const searchInput = ref<HTMLInputElement | null>(null)
const commentInput = ref<HTMLTextAreaElement | null>(null)

watch(() => props.open, async open => {
  if (!open) return
  query.value = ''
  picked.value = []
  hideSender.value = false
  hideCaptions.value = false
  comment.value = ''
  await nextTick()
  searchInput.value?.focus()
})

const isSaved = (chat: UiConversation) => !!props.myId && chat.peerId === props.myId
const label = (chat: UiConversation) => chat.displayName || '@' + chat.username

/** Saved Messages first, then the chats in their usual order. */
const chats = computed(() => {
  const saved = props.conversations.filter(isSaved)
  return [...saved, ...props.conversations.filter(chat => !isSaved(chat))]
})

const filtered = computed(() => {
  const q = normalizeForSearch(query.value.trim().replace(/^@/, ''))
  if (!q) return chats.value
  return chats.value.filter(chat =>
    normalizeForSearch(isSaved(chat) ? t('menu.savedMessages') : chat.displayName ?? '').includes(q) ||
    chat.username?.toLowerCase().includes(q))
})

const hasCaptions = computed(() => props.sources.some(message => !!message.fileUrl && !!message.plainText))

const previewItems = computed(() => props.sources.slice(0, 3).map((message, index) => {
  const shown = hideCaptions.value && message.fileUrl ? { ...message, plainText: '' } : message
  return {
    key: message.id || message.clientId || String(index),
    from: props.senderLabel(message),
    text: previewText(shown) || t('forward.attachment')
  }
}))

const pickedNames = computed(() => picked.value
  .map(id => props.conversations.find(chat => chat.peerId === id))
  .filter((chat): chat is UiConversation => !!chat)
  .map(chat => (isSaved(chat) ? t('menu.savedMessages') : label(chat)))
  .join('، '))

function toggle(id: string) {
  picked.value = picked.value.includes(id) ? picked.value.filter(x => x !== id) : [...picked.value, id]
  if (picked.value.length === 1 && picked.value[0] === id) void nextTick(() => commentInput.value?.focus({ preventScroll: true }))
}

function growComment() {
  const el = commentInput.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = Math.min(112, el.scrollHeight + 2) + 'px'
}

function options(): ForwardOptions {
  return { hideSender: hideSender.value, hideCaptions: hideCaptions.value && hasCaptions.value, comment: comment.value.trim() }
}

/** A double click sends straight to that chat (with the options as they are). */
function sendTo(id: string) {
  emit('send', [id], options())
}

function send() {
  if (!picked.value.length) return
  emit('send', [...picked.value], options())
}
</script>

<style scoped>
@reference "../../../assets/tailwind.css";

.sheet {
  /* The footer slides up from below its place: nothing may scroll meanwhile. */
  @apply flex flex-col overflow-hidden;
  height: min(640px, 88dvh);
}
.preview {
  @apply rounded-xl px-3 py-2 space-y-1 border-s-[3px] border-accent;
  background: color-mix(in srgb, var(--color-accent) 9%, transparent);
}
.preview-row {
  @apply min-w-0 text-[13px] leading-5;
}
.preview-from {
  @apply block text-[12px] font-semibold text-accent truncate;
}
.preview-text {
  @apply block text-ink truncate;
}
.list {
  @apply relative flex-1 min-h-0 overflow-y-auto px-2 py-2;
}
.row {
  @apply w-full flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-surface-2 active:scale-[.99];
}
.row-on {
  background: color-mix(in srgb, var(--color-accent) 10%, transparent);
}
.tick {
  @apply absolute -bottom-0.5 -end-0.5 w-5 h-5 rounded-full grid place-items-center bg-accent text-white opacity-0;
  box-shadow: 0 0 0 2px var(--color-surface);
  transform: scale(.3);
  transition: opacity .15s ease, transform .3s cubic-bezier(.34, 1.56, .64, 1);
}
.tick-on {
  @apply opacity-100;
  transform: scale(1);
}
.tick-path {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset .12s ease;
}
.tick-on .tick-path {
  stroke-dashoffset: 0;
  transition: stroke-dashoffset .28s cubic-bezier(.65, 0, .35, 1) .1s;
}
.list-move { transition: transform .25s cubic-bezier(.2, .9, .3, 1); }
.list-enter-active { transition: opacity .2s ease, transform .25s ease; }
.list-leave-active { transition: opacity .12s ease; position: absolute; inset-inline: .5rem; }
.list-enter-from { opacity: 0; transform: translateY(6px); }
.list-leave-to { opacity: 0; }

.footer {
  @apply border-t border-line px-4 pt-3 pb-4;
}
.footer-enter-active { transition: opacity .2s ease, transform .3s cubic-bezier(.2, .9, .3, 1); }
.footer-leave-active { transition: opacity .15s ease, transform .2s ease; }
.footer-enter-from, .footer-leave-to { opacity: 0; transform: translateY(24px); }

.option {
  @apply inline-flex items-center gap-1.5 rounded-full ps-1.5 pe-3 py-1 text-[12.5px] text-muted ring-1 ring-line transition hover:text-ink active:scale-95;
}
.option-on {
  @apply text-ink ring-accent/40;
  background: color-mix(in srgb, var(--color-accent) 10%, transparent);
}
.option-box {
  @apply w-4 h-4 rounded-full grid place-items-center border-[1.5px] border-line text-transparent transition;
}
.option-on .option-box {
  @apply bg-accent border-accent text-white;
  animation: option-pop .3s cubic-bezier(.34, 1.56, .64, 1);
}
@keyframes option-pop {
  50% { transform: scale(1.2); }
}

.send {
  @apply relative w-11 h-11 shrink-0 grid place-items-center rounded-full bg-accent text-white transition hover:bg-accent-strong active:scale-90;
  box-shadow: 0 6px 16px color-mix(in srgb, var(--color-accent) 40%, transparent);
}
.send-count {
  @apply absolute -top-1.5 -end-1.5 min-w-5 h-5 px-1 grid place-items-center rounded-full bg-surface text-accent text-[11px] font-bold tabular-nums;
  box-shadow: 0 0 0 2px var(--color-accent);
}
.count-enter-active { transition: transform .3s cubic-bezier(.34, 1.56, .64, 1), opacity .15s ease; }
.count-leave-active { transition: opacity .1s ease; position: absolute; }
.count-enter-from { transform: scale(.4); opacity: 0; }
.count-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .tick, .tick-path, .tick-on .tick-path, .list-move, .list-enter-active { transition: none; }
  .footer-enter-active, .footer-leave-active { transition: opacity .12s ease; }
  .footer-enter-from, .footer-leave-to { transform: none; }
  .option-on .option-box { animation: none; }
}
</style>
