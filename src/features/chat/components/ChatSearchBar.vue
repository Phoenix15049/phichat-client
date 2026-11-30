<template>
  <!--
    The outer grid animates its one row from 0 to the bar's height when it opens and closes (see
    .search-reveal in ChatView), so the chat below slides instead of jumping.
  -->
  <div class="search-shell shrink-0 grid">
    <div class="min-h-0 overflow-hidden">
      <div class="search-bar bg-surface border-b border-line px-2 sm:px-3 py-2 flex items-center gap-1.5">
        <div class="relative flex-1 min-w-0">
          <Search class="search-icon absolute top-1/2 -translate-y-1/2 start-3 w-4 h-4 pointer-events-none" />
          <input
            ref="input"
            :value="query"
            type="text"
            enterkeyhint="search"
            class="search-input w-full h-9 rounded-full bg-surface-2 ps-9 text-sm text-ink placeholder:text-muted outline-none"
            :class="query ? 'pe-9' : 'pe-3'"
            :placeholder="$t('chat.searchInChat')"
            @input="emit('update:query', ($event.target as HTMLInputElement).value)"
            @keydown.enter.prevent="emit('go', $event.shiftKey ? -1 : 1)"
            @keydown.esc.prevent="emit('close')"
          />
          <Transition name="search-pop">
            <button
              v-if="query"
              type="button"
              class="absolute top-1/2 -translate-y-1/2 end-1.5 w-6 h-6 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-ink/10 transition-colors"
              :aria-label="$t('common.clear')"
              @click="clear"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </Transition>
        </div>

        <!-- "3 of 12" / "No results": slides in when there is a query, and rolls when it changes. -->
        <Transition name="search-pop">
          <div v-if="query.trim()" class="search-count shrink-0 text-xs tabular-nums overflow-hidden" aria-live="polite">
            <Transition name="search-roll" mode="out-in">
              <span :key="countText" class="block" :class="total ? 'text-muted' : 'text-danger/80'">{{ countText }}</span>
            </Transition>
          </div>
        </Transition>

        <Transition name="search-pop">
          <button
            v-if="hasMore && query.trim()"
            type="button"
            class="shrink-0 text-xs font-medium text-accent hover:underline disabled:opacity-60 inline-flex items-center gap-1"
            :disabled="loadingOlder"
            @click="emit('search-older')"
          >
            <Loader2 v-if="loadingOlder" class="w-3.5 h-3.5 animate-spin" />
            {{ $t('chat.searchOlder') }}
          </button>
        </Transition>

        <button type="button" class="icon-btn w-8 h-8" :disabled="!total" :aria-label="$t('chat.olderResult')" @click="emit('go', 1)">
          <ChevronUp class="w-4 h-4" />
        </button>
        <button type="button" class="icon-btn w-8 h-8" :disabled="!total" :aria-label="$t('chat.newerResult')" @click="emit('go', -1)">
          <ChevronDown class="w-4 h-4" />
        </button>
        <button type="button" class="icon-btn w-8 h-8" :aria-label="$t('common.close')" @click="emit('close')">
          <X class="w-4 h-4" />
        </button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronUp, Loader2, Search, X } from 'lucide-vue-next'

const props = defineProps<{
  query: string
  index: number
  total: number
  hasMore: boolean
  loadingOlder: boolean
}>()

const emit = defineEmits<{
  (e: 'update:query', value: string): void
  (e: 'go', step: 1 | -1): void
  (e: 'search-older'): void
  (e: 'close'): void
}>()

const { t } = useI18n()

const countText = computed(() =>
  props.total ? t('chat.searchPosition', { current: props.index + 1, total: props.total }) : t('chat.noSearchResults'))

const input = ref<HTMLInputElement | null>(null)

function clear() {
  emit('update:query', '')
  input.value?.focus()
}

// Focus once the bar has started to open (focusing at once would scroll the page to it).
onMounted(() => requestAnimationFrame(() => input.value?.focus({ preventScroll: true })))
</script>

<style scoped>
.search-shell {
  grid-template-rows: 1fr;
}

.search-input {
  transition: box-shadow .2s ease, background-color .2s ease;
}
.search-input:focus {
  background-color: var(--color-surface);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-accent) 55%, transparent);
}
.search-icon {
  color: var(--color-muted);
  transition: color .2s ease;
}
.search-bar:focus-within .search-icon {
  color: var(--color-accent);
}

/* Bits that come and go: they fade and grow from nothing. */
.search-pop-enter-active,
.search-pop-leave-active {
  transition: opacity .18s ease, transform .22s cubic-bezier(.2, 1.2, .4, 1);
}
.search-pop-enter-from,
.search-pop-leave-to {
  opacity: 0;
  transform: scale(.8);
}
.search-count.search-pop-enter-from,
.search-count.search-pop-leave-to {
  transform: translateX(6px);
}

/* The count rolls up when it changes, like a ticker. */
.search-roll-enter-active,
.search-roll-leave-active {
  transition: opacity .14s ease, transform .16s ease;
}
.search-roll-enter-from {
  opacity: 0;
  transform: translateY(70%);
}
.search-roll-leave-to {
  opacity: 0;
  transform: translateY(-70%);
}

@media (prefers-reduced-motion: reduce) {
  .search-pop-enter-active,
  .search-pop-leave-active,
  .search-roll-enter-active,
  .search-roll-leave-active {
    transition: none;
  }
}
</style>
