<template>
  <!--
    How complete the shared media lists are. Messages are end-to-end encrypted, so the lists are
    built here by reading the chat back from the newest message; this says how far that got.
  -->
  <div class="status" :class="'status-' + index.status.value" role="status" aria-live="polite">
    <Transition name="status" mode="out-in">
      <!-- Still reading -->
      <div v-if="index.status.value === 'scanning'" key="scanning" class="w-full">
        <div class="line">
          <Loader2 class="w-4 h-4 shrink-0 animate-spin text-accent" />
          <span class="flex-1 min-w-0 truncate">{{ $t('info.status.scanning', { n: formatted(index.scanned.value) }) }}</span>
        </div>
        <div class="bar" aria-hidden="true"><i></i></div>
      </div>

      <!-- Reached the first message -->
      <div v-else-if="index.status.value === 'complete'" key="complete" class="line">
        <span class="done-icon">
          <svg viewBox="0 0 24 24" class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path class="draw-check" d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
          </svg>
        </span>
        <span class="flex-1 min-w-0">
          {{ since ? $t('info.status.complete', { date: since }) : $t('info.status.completeNoDate') }}
        </span>
      </div>

      <!-- Stopped part way -->
      <div v-else-if="index.status.value === 'partial' || index.status.value === 'failed'" key="partial" class="line">
        <History v-if="index.status.value === 'partial'" class="w-4 h-4 shrink-0 text-amber-500" />
        <TriangleAlert v-else class="w-4 h-4 shrink-0 text-danger" />
        <span class="flex-1 min-w-0">
          {{ index.status.value === 'partial'
            ? $t('info.status.partial', { n: formatted(index.scanned.value), date: since })
            : $t('info.status.failed') }}
        </span>
        <button type="button" class="more" @click="index.resume()">
          {{ index.status.value === 'partial' ? $t('info.status.more') : $t('info.status.retry') }}
        </button>
      </div>
    </Transition>

    <!-- Some messages this device cannot read -->
    <div v-if="index.unreadable.value && index.status.value !== 'scanning'" class="line mt-1.5 text-muted/90">
      <KeyRound class="w-4 h-4 shrink-0" />
      <span class="flex-1 min-w-0">{{ $t('info.status.unreadable', { n: formatted(index.unreadable.value) }, index.unreadable.value) }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { History, KeyRound, Loader2, TriangleAlert } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import type { ChatIndex } from '../chat/composables/useChatIndex'
import { toDateSafe } from '../../utils/time'

const props = defineProps<{ index: ChatIndex }>()

const { locale } = useI18n()
const intlLocale = computed(() => (locale.value === 'en' ? 'en' : 'fa'))

const formatted = (n: number) => new Intl.NumberFormat(intlLocale.value).format(n)

/** When the oldest message read was sent. */
const since = computed(() => {
  const date = toDateSafe(props.index.oldestAt.value)
  return date ? new Intl.DateTimeFormat(intlLocale.value, { day: 'numeric', month: 'long', year: 'numeric' }).format(date) : ''
})
</script>

<style scoped>
@reference "../../assets/tailwind.css";

.status {
  @apply px-4 py-2.5 text-[12.5px] leading-5 text-muted;
}
.line {
  @apply flex items-center gap-2.5;
}
.done-icon {
  @apply w-4 h-4 shrink-0 grid place-items-center rounded-full bg-accent text-white;
}
.more {
  @apply shrink-0 rounded-full px-3 py-1 text-[12.5px] font-medium text-accent transition hover:bg-accent/10 active:scale-95;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-accent) 35%, transparent);
}
/* A thin bar that keeps moving while the chat is read. */
.bar {
  @apply relative mt-2 h-[3px] rounded-full overflow-hidden;
  background: color-mix(in srgb, var(--color-accent) 15%, transparent);
}
.bar i {
  @apply absolute inset-y-0 w-1/3 rounded-full bg-accent;
  animation: status-slide 1.2s cubic-bezier(.65, 0, .35, 1) infinite;
}
@keyframes status-slide {
  from { inset-inline-start: -33%; }
  to { inset-inline-start: 100%; }
}
.status-enter-active { transition: opacity .2s ease, transform .25s cubic-bezier(.2, .9, .3, 1); }
.status-leave-active { transition: opacity .12s ease; }
.status-enter-from { opacity: 0; transform: translateY(4px); }
.status-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .bar i { animation: none; inset-inline-start: 0; width: 100%; opacity: .5; }
  .status-enter-active { transition: opacity .12s ease; }
  .status-enter-from { transform: none; }
}
</style>
