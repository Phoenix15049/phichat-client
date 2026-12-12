<template>
  <!-- Everyone / My contacts / Nobody, as radio rows whose dot grows in. -->
  <div role="radiogroup" :aria-label="label" class="space-y-1">
    <button
      v-for="option in LEVELS"
      :key="option"
      type="button"
      role="radio"
      :aria-checked="modelValue === option"
      class="level"
      :class="modelValue === option ? 'level-on' : ''"
      @click="modelValue !== option && emit('update:modelValue', option)"
    >
      <span class="level-ring"><span class="level-dot"></span></span>
      <span class="text-sm text-ink">{{ $t(`settings.lastSeen.${option}`) }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { LastSeenVisibility } from '../../services/api'

const LEVELS: LastSeenVisibility[] = ['everyone', 'contacts', 'nobody']

defineProps<{ modelValue: LastSeenVisibility; label: string }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: LastSeenVisibility): void }>()
</script>

<style scoped>
@reference "../../assets/tailwind.css";

.level {
  @apply w-full flex items-center gap-3 rounded-xl px-2 py-2 text-start hover:bg-surface-2 transition active:scale-[.99];
}
.level-ring {
  @apply w-5 h-5 shrink-0 rounded-full border-2 border-line grid place-items-center;
  transition: border-color .2s ease;
}
.level-dot {
  @apply w-2.5 h-2.5 rounded-full bg-accent;
  transform: scale(0);
  transition: transform .28s cubic-bezier(.34, 1.56, .64, 1);
}
.level-on .level-ring { @apply border-accent; }
.level-on .level-dot { transform: scale(1); }

@media (prefers-reduced-motion: reduce) {
  .level-dot { transition: none; }
}
</style>
