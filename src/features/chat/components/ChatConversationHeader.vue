<template>
  <div
    v-if="props.selectedUser || props.selectionMode"
    class="h-14 shrink-0 bg-surface/80 backdrop-blur-xl border-b border-line px-2 sm:px-3 flex items-center select-none"
  >
    <Transition name="slide-down" mode="out-in">
      <!-- Selection header -->
      <div v-if="props.selectionMode" key="selection" class="flex-1 flex items-center gap-1">
        <button type="button" class="icon-btn" :aria-label="$t('common.cancel')" @click.stop="emit('clear-selection')">
          <X class="w-5 h-5" />
        </button>

        <div class="px-1 font-semibold text-ink">
          {{ $t('chat.selectedCount', { count: props.selectedCount }) }}
        </div>

        <div class="flex-1"></div>

        <button
          type="button"
          class="icon-btn"
          :disabled="!props.selectedCount"
          :title="$t('chat.copyText')"
          :aria-label="$t('chat.copyText')"
          @click.stop="emit('copy-selected')"
        >
          <Copy class="w-5 h-5" />
        </button>

        <button
          type="button"
          class="icon-btn"
          :disabled="!props.selectedCount"
          :title="$t('chat.groupForward')"
          :aria-label="$t('chat.groupForward')"
          @click.stop="emit('forward-selected')"
        >
          <Forward class="w-5 h-5 rtl:-scale-x-100" />
        </button>

        <button
          type="button"
          class="icon-btn hover:!text-danger"
          :disabled="!props.selectedCount"
          :title="$t('common.delete')"
          :aria-label="$t('common.delete')"
          @click.stop="emit('delete-selected')"
        >
          <Trash2 class="w-5 h-5" />
        </button>
      </div>

      <!-- Normal header -->
      <div v-else key="normal" class="flex-1 min-w-0 flex items-center gap-2">
        <button
          v-if="props.showBack"
          type="button"
          class="icon-btn shrink-0"
          :title="$t('common.back')"
          :aria-label="$t('common.back')"
          @click.stop="emit('back')"
        >
          <ArrowLeft class="w-5 h-5 rtl:rotate-180" />
        </button>

        <button
          v-if="props.selectedUser"
          type="button"
          class="peer-card flex-1 min-w-0 flex items-center gap-3 px-1.5 py-1 text-start outline-none"
          :aria-label="$t('chat.viewProfile')"
          @click.stop="emit('open-profile')"
        >
          <div class="peer-avatar relative shrink-0">
            <div v-if="props.saved" class="w-10 h-10 rounded-[35%] grid place-items-center bg-accent text-white">
              <Bookmark class="w-5 h-5" />
            </div>
            <div v-else class="w-10 h-10 rounded-[35%] overflow-hidden grid place-items-center">
              <img v-if="props.avatarUrl" :src="props.avatarUrl" class="w-full h-full object-cover" alt="" />
              <div
                v-else
                class="w-full h-full grid place-items-center text-sm font-semibold text-white"
                :style="{ backgroundColor: colorFromString(props.selectedLabel || props.selectedUser.username) }"
              >
                <span v-ink-center>{{ initialsOf(props.selectedLabel) }}</span>
              </div>
            </div>
            <span
              v-if="props.isPeerOnline"
              class="absolute -bottom-0.5 -end-0.5 w-3 h-3 rounded-full bg-accent ring-2 ring-surface"
            ></span>
          </div>

          <div class="min-w-0">
            <div class="peer-name truncate text-[15px] leading-5 font-semibold text-ink">
              <bdi><EmojiText :text="props.selectedLabel" /></bdi>
            </div>

            <div class="status-stack h-4 text-[12.5px] leading-4">
              <Transition name="status-swap">
                <div v-if="props.isPeerTyping" key="typing" class="status-line text-accent">
                  <span class="truncate">{{ props.typingLabel || $t('chat.typing') }}</span>
                  <span class="typing-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                </div>
                <div v-else-if="props.isPeerOnline" key="online" class="status-line text-accent">{{ $t('chat.online') }}</div>
                <div v-else key="status" class="status-line text-muted"><span class="truncate">{{ props.peerStatus }}</span></div>
              </Transition>
            </div>
          </div>
        </button>

        <button
          v-if="props.selectedUser"
          type="button"
          class="icon-btn shrink-0"
          :title="$t('chat.searchInChat')"
          :aria-label="$t('chat.searchInChat')"
          @click.stop="emit('search')"
        >
          <Search class="w-5 h-5" />
        </button>

        <button
          v-if="props.selectedUser && !props.saved"
          type="button"
          class="icon-btn shrink-0"
          :title="props.isMuted ? $t('chat.unmute') : $t('chat.mute')"
          :aria-label="props.isMuted ? $t('chat.unmute') : $t('chat.mute')"
          :aria-pressed="props.isMuted"
          @click.stop="emit('toggle-mute')"
        >
          <MuteBell :muted="props.isMuted" class="w-5 h-5" />
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { colorFromString, initialsOf } from '../../../utils/avatar'
import EmojiText from '../../emoji/EmojiText'
import { ArrowLeft, Bookmark, Copy, Forward, Search, Trash2, X } from 'lucide-vue-next'
import MuteBell from '../../../components/MuteBell.vue'
import type { ChatUser } from '../../../types/chat'

type HeaderUser = Pick<ChatUser, 'id' | 'username'>

const props = defineProps<{
  selectionMode: boolean
  selectedCount: number
  selectedUser: HeaderUser | null
  selectedLabel: string
  isNarrow: boolean
  showBack: boolean
  avatarUrl: string | null
  isPeerTyping: boolean
  /** Who is typing, in a group ("Sara is typing"); the plain "typing" otherwise. */
  typingLabel?: string
  isPeerOnline: boolean
  peerStatus: string
  isMuted?: boolean
  /** The chat with oneself (Saved Messages). */
  saved?: boolean
}>()

const emit = defineEmits<{
  (event: 'open-profile'): void
  (event: 'back'): void
  (event: 'forward-selected'): void
  (event: 'delete-selected'): void
  (event: 'copy-selected'): void
  (event: 'clear-selection'): void
  (event: 'search'): void
  (event: 'toggle-mute'): void
}>()
</script>

<style scoped>
@reference "../../../assets/tailwind.css";

/*
 * The name and photo open the profile. Pointing at them does not draw a box around the whole
 * (its shape would fight the round icon buttons beside it): the photo lifts with a soft accent ring,
 * and the name takes the accent. Search and mute keep their
 * round hover, like every icon button.
 */
.peer-avatar {
  @apply rounded-[35%];
  transition: transform .22s cubic-bezier(.2, 1.3, .4, 1), box-shadow .2s ease;
}
.peer-card:hover .peer-avatar,
.peer-card:focus-visible .peer-avatar {
  transform: scale(1.06);
  box-shadow: 0 0 0 2px var(--color-surface), 0 0 0 4px color-mix(in srgb, var(--color-accent) 55%, transparent);
}
.peer-card:active .peer-avatar {
  transform: scale(.97);
}
.peer-name {
  transition: color .16s ease;
}
.peer-card:hover .peer-name,
.peer-card:focus-visible .peer-name {
  color: var(--color-accent-strong);
}

/* The status line under the name: online, typing or last seen, cross-fading into each other. */
/* Both lines share one grid cell while they swap, so the width follows the wider one. */
.status-stack {
  @apply grid min-w-0;
}
.status-line {
  @apply col-start-1 row-start-1 flex items-center min-w-0 whitespace-nowrap;
}
.status-swap-enter-active,
.status-swap-leave-active {
  transition: opacity .18s ease, transform .18s ease;
}
.status-swap-enter-from {
  opacity: 0;
  transform: translateY(3px);
}
.status-swap-leave-to {
  opacity: 0;
  transform: translateY(-3px);
}

/* "typing" followed by three small dots on the baseline that light up in turn, sized from the
   text so they never look heavier than it. */
.typing-dots {
  @apply inline-flex items-end shrink-0;
  gap: .17em;
  height: 1em;
  /* The dots stand on the text's baseline, like the dots of "…". */
  padding-bottom: .26em;
  margin-inline-start: .22em;
}
.typing-dots i {
  @apply block rounded-full bg-current;
  width: .24em;
  height: .24em;
  animation: typing-wave 1.25s ease-in-out infinite;
}
.typing-dots i:nth-child(2) { animation-delay: .16s; }
.typing-dots i:nth-child(3) { animation-delay: .32s; }
@keyframes typing-wave {
  0%, 60%, 100% { opacity: .3; transform: translateY(0); }
  30% { opacity: 1; transform: translateY(-.16em); }
}
@media (prefers-reduced-motion: reduce) {
  .typing-dots i { animation: none; opacity: .7; }
}

/* header (selection/non-selection) slide */
.slide-down-enter-from { transform: translateY(-6px); opacity: 0; }
.slide-down-enter-active { transition: transform .1s ease, opacity .1s ease; }
.slide-down-leave-active { transition: transform .08s ease, opacity .08s ease; }
.slide-down-leave-to { transform: translateY(-4px); opacity: 0; }
</style>
