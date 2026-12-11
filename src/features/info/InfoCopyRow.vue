<template>
  <!-- A profile row that copies its value: the caption rolls to "Copied" and the icon turns into a drawn check. -->
  <button type="button" class="info-row copy-row" :class="copied ? 'is-copied' : ''" @click="copy">
    <span class="flex-1 min-w-0">
      <span class="block text-[14.5px] truncate" :class="accent ? 'text-accent' : 'text-ink'"><bdi dir="ltr">{{ value }}</bdi></span>
      <span class="copy-caption">
        <Transition name="roll">
          <span v-if="copied" key="done" class="text-accent">{{ $t('chat.copied') }}</span>
          <span v-else key="label">{{ label }}</span>
        </Transition>
      </span>
    </span>
    <span class="copy-icon">
      <Transition name="icon-pop">
        <svg v-if="copied" key="done" viewBox="0 0 24 24" class="w-[18px] h-[18px] text-accent" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path class="draw-check" d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
        </svg>
        <component :is="icon" v-else key="icon" class="w-[18px] h-[18px] text-muted" />
      </Transition>
    </span>
  </button>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, type Component } from 'vue'

const props = defineProps<{
  /** What is shown and copied. */
  value: string
  label: string
  icon: Component
  /** Copied instead of `value` (an @ added, say). */
  copyText?: string
  accent?: boolean
}>()

const emit = defineEmits<{ (e: 'copied'): void }>()

const copied = ref(false)
let timer: number | null = null

async function copy() {
  try {
    await navigator.clipboard.writeText(props.copyText ?? props.value)
  } catch {
    return
  }
  copied.value = true
  emit('copied')
  if (timer !== null) window.clearTimeout(timer)
  timer = window.setTimeout(() => { copied.value = false }, 1600)
}

onBeforeUnmount(() => { if (timer !== null) window.clearTimeout(timer) })
</script>

<style scoped>
@reference "../../assets/tailwind.css";

.copy-caption {
  @apply relative block h-[18px] overflow-hidden text-[12.5px] leading-[18px] text-muted;
}
.copy-caption > span {
  @apply absolute inset-x-0 top-0 truncate;
}
.copy-icon {
  @apply relative w-[18px] h-[18px] shrink-0;
}
.copy-icon > * {
  @apply absolute inset-0;
}
/* A soft accent wash runs over the row the moment it is copied. */
.copy-row {
  @apply relative;
}
.copy-row::after {
  content: '';
  @apply absolute inset-0 pointer-events-none opacity-0;
  background: color-mix(in srgb, var(--color-accent) 12%, transparent);
}
.copy-row.is-copied::after {
  animation: copy-wash .9s ease-out;
}
@keyframes copy-wash {
  0% { opacity: 1; }
  100% { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .copy-row.is-copied::after { animation: none; }
}
</style>
