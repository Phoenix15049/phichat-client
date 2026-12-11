<template>
  <div class="flex flex-col min-h-0">
    <div class="relative mb-2">
      <Search class="w-4 h-4 text-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
      <input
        v-model="query"
        type="search"
        class="input w-full !ps-9"
        dir="auto"
        :placeholder="$t('groups.searchPeople')"
      />
    </div>

    <!-- Picked people gather here as chips; each one pops in and shrinks away. -->
    <TransitionGroup tag="div" name="chip" class="chips" :class="selected.length ? 'mb-2' : ''">
      <button
        v-for="person in selectedPeople"
        :key="person.id"
        type="button"
        class="chip"
        :title="$t('common.remove')"
        @click="toggle(person.id)"
      >
        <span class="chip-face">
          <Avatar :person="person" size="w-6 h-6 text-[10px]" />
          <span class="chip-x"><X class="w-3.5 h-3.5" :stroke-width="2.6" /></span>
        </span>
        <bdi class="max-w-[9rem] truncate">{{ label(person) }}</bdi>
      </button>
    </TransitionGroup>

    <ul class="flex-1 min-h-0 overflow-y-auto -mx-1" role="listbox" aria-multiselectable="true">
      <li v-for="person in filtered" :key="person.id">
        <button
          type="button"
          role="option"
          :aria-selected="selected.includes(person.id)"
          class="person w-full flex items-center gap-3 rounded-xl px-2 py-1.5 text-start hover:bg-surface-2 transition"
          :class="selected.includes(person.id) ? 'person-on' : ''"
          @click="toggle(person.id)"
        >
          <Avatar :person="person" size="w-10 h-10 text-sm" />
          <span class="flex-1 min-w-0">
            <span class="block text-sm font-medium text-ink truncate"><bdi>{{ label(person) }}</bdi></span>
            <span class="block text-xs text-muted truncate" dir="ltr">@{{ person.username }}</span>
          </span>
          <span class="tick" :class="selected.includes(person.id) ? 'tick-on' : ''">
            <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path class="tick-path" d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
            </svg>
          </span>
        </button>
      </li>
      <li v-if="!filtered.length" class="py-6 text-center text-sm text-muted">{{ $t('groups.noPeople') }}</li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, ref, type PropType, withDirectives } from 'vue'
import { Search, X } from 'lucide-vue-next'
import { colorFromString, initialsOf } from '../../utils/avatar'
import { inkCenter } from '../../directives/inkCenter'
import { normalizeForSearch } from '../chat/composables/useMessageSearch'

export type PickablePerson = {
  id: string
  username: string
  displayName?: string | null
  avatarUrl?: string | null
}

const props = defineProps<{ people: PickablePerson[]; modelValue: string[] }>()
const emit = defineEmits<{ (e: 'update:modelValue', value: string[]): void }>()

const query = ref('')
const selected = computed(() => props.modelValue)
const selectedPeople = computed(() => props.people.filter(p => props.modelValue.includes(p.id)))

const label = (person: PickablePerson) => person.displayName || '@' + person.username

const filtered = computed(() => {
  const q = normalizeForSearch(query.value.trim().replace(/^@/, ''))
  if (!q) return props.people
  return props.people.filter(p =>
    normalizeForSearch(p.displayName ?? '').includes(q) || p.username.toLowerCase().includes(q))
})

function toggle(id: string) {
  emit('update:modelValue', props.modelValue.includes(id)
    ? props.modelValue.filter(x => x !== id)
    : [...props.modelValue, id])
}

const Avatar = defineComponent({
  props: { person: { type: Object as PropType<PickablePerson>, required: true }, size: { type: String, required: true } },
  setup(p) {
    return () => {
      const name = p.person.displayName || p.person.username
      return h('span', {
        class: `${p.size} shrink-0 rounded-full overflow-hidden grid place-items-center text-white font-semibold`,
        style: p.person.avatarUrl ? undefined : { backgroundColor: colorFromString(name) }
      }, p.person.avatarUrl
        ? [h('img', { src: p.person.avatarUrl, alt: '', class: 'w-full h-full object-cover' })]
        : [withDirectives(h('span', initialsOf(name)), [[inkCenter]])])
    }
  }
})
</script>

<style scoped>
@reference "../../assets/tailwind.css";

.chips {
  @apply relative flex flex-wrap gap-1.5;
}
.chip {
  @apply inline-flex items-center gap-1.5 rounded-full bg-accent-soft text-ink text-[13px] ps-0.5 pe-2.5 py-0.5 transition-colors;
}
.chip:hover {
  background: color-mix(in srgb, var(--color-danger) 16%, transparent);
}
.chip-face {
  @apply relative w-6 h-6 shrink-0;
}
/* On hover the avatar turns into a remove button. */
.chip-x {
  @apply absolute inset-0 grid place-items-center rounded-full bg-danger text-white opacity-0 scale-50;
  transition: opacity .15s ease, transform .22s cubic-bezier(.34, 1.56, .64, 1);
}
.chip:hover .chip-x, .chip:focus-visible .chip-x {
  @apply opacity-100 scale-100;
}
.chip-enter-active { transition: opacity .2s ease, transform .32s cubic-bezier(.34, 1.56, .64, 1); }
.chip-leave-active { transition: opacity .15s ease, transform .18s ease; position: absolute; }
.chip-enter-from { opacity: 0; transform: scale(.5); }
.chip-leave-to { opacity: 0; transform: scale(.6); }
.chip-move { transition: transform .25s cubic-bezier(.2, .9, .3, 1); }

/* The round check: fills with a little bounce, then the mark draws itself. */
.tick {
  @apply w-[22px] h-[22px] shrink-0 grid place-items-center rounded-full border-2 border-line text-white;
  transition: background-color .2s ease, border-color .2s ease, transform .3s cubic-bezier(.34, 1.56, .64, 1);
}
.tick-on {
  @apply bg-accent border-accent;
  animation: tick-pop .34s cubic-bezier(.34, 1.56, .64, 1);
}
.tick-path {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset .15s ease;
}
.tick-on .tick-path {
  stroke-dashoffset: 0;
  transition: stroke-dashoffset .3s cubic-bezier(.65, 0, .35, 1) .08s;
}
@keyframes tick-pop {
  0% { transform: scale(.75); }
  60% { transform: scale(1.12); }
  100% { transform: scale(1); }
}
.person:active {
  transform: scale(.985);
}

@media (prefers-reduced-motion: reduce) {
  .tick-on { animation: none; }
  .tick-path, .tick-on .tick-path, .chip-x { transition: none; }
  .chip-enter-active, .chip-leave-active, .chip-move { transition: none; }
}
</style>
