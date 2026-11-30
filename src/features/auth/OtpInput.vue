<template>
  <!--
    The SMS code as six boxes. Typing moves to the next box, Backspace to the previous one, a pasted
    code (or one the phone offers from the SMS) fills them all, and Persian digits are accepted.
    Codes always read left to right, also in Persian.
  -->
  <div class="otp" :class="{ 'otp-error': error, 'otp-shake': shaking }" dir="ltr" role="group" :aria-label="label">
    <input
      v-for="(_, i) in length"
      :key="i"
      :ref="el => (boxes[i] = el as HTMLInputElement | null)"
      :value="digits[i] ?? ''"
      class="otp-box"
      :class="{ 'otp-box-filled': !!digits[i] }"
      type="text"
      inputmode="numeric"
      :autocomplete="i === 0 ? 'one-time-code' : 'off'"
      :maxlength="i === 0 ? length : 1"
      :disabled="disabled"
      :aria-label="`${label} ${i + 1}`"
      @input="onInput(i, $event)"
      @keydown="onKeydown(i, $event)"
      @paste.prevent="onPaste(i, $event)"
      @focus="($event.target as HTMLInputElement).select()"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { toLatinDigits } from './digits'

const props = withDefaults(defineProps<{
  modelValue: string
  label: string
  length?: number
  error?: boolean
  disabled?: boolean
}>(), { length: 6 })

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  /** All boxes are filled. */
  (e: 'complete', value: string): void
}>()

const boxes = ref<Array<HTMLInputElement | null>>([])
const digits = computed(() => props.modelValue.split(''))

function only(value: string) {
  return toLatinDigits(value).replace(/\D/g, '')
}

function set(value: string, focusAt?: number) {
  const next = only(value).slice(0, props.length)
  emit('update:modelValue', next)
  if (next.length === props.length) emit('complete', next)
  if (focusAt !== undefined) boxes.value[Math.min(focusAt, props.length - 1)]?.focus()
}

function onInput(index: number, event: Event) {
  const target = event.target as HTMLInputElement
  const typed = only(target.value)
  if (!typed) {
    target.value = digits.value[index] ?? ''
    return
  }
  // The phone's autofill (or a fast typist) may put several digits into one box.
  const before = props.modelValue.slice(0, index)
  const after = props.modelValue.slice(index + typed.length)
  set(before + typed + after, index + typed.length)
}

function onKeydown(index: number, event: KeyboardEvent) {
  if (event.key === 'Backspace') {
    event.preventDefault()
    const value = props.modelValue
    if (value[index]) set(value.slice(0, index) + value.slice(index + 1), index)
    else if (index > 0) set(value.slice(0, index - 1) + value.slice(index), index - 1)
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    boxes.value[Math.max(0, index - 1)]?.focus()
  } else if (event.key === 'ArrowRight') {
    event.preventDefault()
    boxes.value[Math.min(props.length - 1, index + 1)]?.focus()
  }
}

function onPaste(index: number, event: ClipboardEvent) {
  const pasted = only(event.clipboardData?.getData('text') ?? '')
  if (!pasted) return
  set(props.modelValue.slice(0, index) + pasted, index + pasted.length)
}

// A wrong code shakes the boxes once.
const shaking = ref(false)
watch(() => props.error, error => {
  if (!error) return
  shaking.value = false
  requestAnimationFrame(() => { shaking.value = true })
})

defineExpose({ focus: () => boxes.value[Math.min(props.modelValue.length, props.length - 1)]?.focus() })
</script>

<style scoped>
@reference "../../assets/tailwind.css";

.otp {
  @apply grid grid-cols-6 gap-2 sm:gap-2.5;
}
.otp-box {
  @apply w-full h-14 rounded-2xl text-center text-[22px] font-semibold text-ink outline-none tabular-nums transition caret-accent;
  background: color-mix(in srgb, var(--color-surface-2) 80%, transparent);
  box-shadow: inset 0 0 0 1px var(--color-line);
}
.otp-box:focus {
  background: var(--color-surface);
  box-shadow: inset 0 0 0 2px var(--color-accent), 0 0 0 4px color-mix(in srgb, var(--color-accent) 16%, transparent);
}
.otp-box-filled {
  animation: otp-pop .2s cubic-bezier(.2, 1.6, .4, 1);
  box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--color-accent) 50%, transparent);
}
.otp-error .otp-box {
  box-shadow: inset 0 0 0 2px var(--color-danger);
}
.otp-shake {
  animation: otp-shake .42s cubic-bezier(.36, .07, .19, .97);
}
@keyframes otp-pop {
  from { transform: scale(.88); }
}
@keyframes otp-shake {
  15%, 85% { transform: translateX(-2px); }
  30%, 70% { transform: translateX(4px); }
  45%, 55% { transform: translateX(-6px); }
}
@media (prefers-reduced-motion: reduce) {
  .otp-box-filled, .otp-shake { animation: none; }
}
</style>
