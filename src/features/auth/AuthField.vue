<template>
  <!--
    A text field with a floating label: the label rests in the middle of the empty field and, once
    it is focused or filled, moves up onto the border, which opens around it. The text is typed
    in the vertical middle of the box. An optional icon sits at the start, an optional action (show password) at
    the end, and a hint or error line below.
  -->
  <div class="auth-field" :class="{ 'auth-field-error': !!error || invalid, 'auth-field-filled': !!modelValue, 'auth-field-iconed': !!$slots.icon }">
    <div class="auth-field-box">
      <span v-if="$slots.icon" class="auth-field-icon"><slot name="icon" /></span>
      <input
        :id="id"
        ref="input"
        :value="modelValue"
        :type="type"
        :dir="dir"
        :inputmode="inputmode"
        :autocomplete="autocomplete"
        :maxlength="maxlength"
        :aria-invalid="!!error || invalid"
        :aria-describedby="error || hint ? `${id}-note` : undefined"
        :disabled="disabled"
        placeholder=" "
        class="auth-field-input"
        :class="{ 'has-icon': !!$slots.icon, 'has-action': !!$slots.action }"
        @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
        @keydown="emit('keydown', $event)"
        @keyup="emit('keyup', $event)"
        @blur="emit('blur')"
      />
      <label :for="id" class="auth-field-label">{{ label }}</label>
      <!-- The outline. Its legend holds a hidden copy of the label, so once the label moves up the
           border opens a gap exactly its width (a real gap: the card behind it is see-through). -->
      <fieldset class="auth-field-outline" aria-hidden="true">
        <legend><span>{{ label }}</span></legend>
      </fieldset>
      <span v-if="$slots.action" class="auth-field-action"><slot name="action" /></span>
    </div>
    <Transition name="auth-note">
      <p v-if="error || hint || $slots.note" :id="`${id}-note`" :key="error ? 'error' : 'hint'" class="auth-field-note" :class="error ? 'text-danger' : 'text-muted'">
        <slot name="note">{{ error || hint }}</slot>
      </p>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { ref, useId } from 'vue'

withDefaults(defineProps<{
  modelValue: string
  label: string
  type?: string
  dir?: 'ltr' | 'rtl' | 'auto'
  inputmode?: 'text' | 'numeric' | 'tel' | 'email'
  autocomplete?: string
  maxlength?: number
  hint?: string
  error?: string | null
  /** Marked as wrong without a message of its own (e.g. the password, when the username field says why). */
  invalid?: boolean
  disabled?: boolean
}>(), {
  type: 'text',
  dir: 'auto'
})

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void
  (e: 'keydown', event: KeyboardEvent): void
  (e: 'keyup', event: KeyboardEvent): void
  (e: 'blur'): void
}>()

const id = useId()
const input = ref<HTMLInputElement | null>(null)

defineExpose({ focus: () => input.value?.focus() })
</script>

<style scoped>
@reference "../../assets/tailwind.css";

/* The fill is on the box (inside the border); the outline only draws the border, since a fieldset
   would also paint its background behind the label's gap. */
.auth-field-box {
  @apply relative h-[54px] rounded-2xl;
  background: color-mix(in srgb, var(--color-surface-2) 80%, transparent);
  transition: background-color .18s ease;
  /* Where the label sits once it has moved up, and its size there. */
  --float-start: 15px;
  --float-scale: .8;
}
.auth-field-box:focus-within {
  background: var(--color-surface);
}

/* The text is centred in the box: no padding above or below, the line box fills the height. */
.auth-field-input {
  @apply relative z-[1] block w-full h-full rounded-2xl px-4 py-0 bg-transparent text-[15px] text-ink outline-none caret-accent;
}
.auth-field-input.has-icon {
  padding-inline-start: 2.75rem;
}
.auth-field-input.has-action {
  padding-inline-end: 2.9rem;
}
.auth-field-input:disabled {
  @apply opacity-60;
}
/* Chrome's autofill paints its own background; keep the field's. */
.auth-field-input:-webkit-autofill {
  -webkit-box-shadow: 0 0 0 40px transparent inset;
  transition: background-color 9999s ease 0s;
  -webkit-text-fill-color: var(--color-ink);
}

/* ---------- Outline ---------- */
.auth-field-outline {
  @apply absolute inset-x-0 bottom-0 top-[-6px] m-0 px-[9px] py-0 rounded-2xl pointer-events-none text-start;
  border: 1px solid var(--color-line);
  transition: border-color .18s ease, box-shadow .18s ease;
}
.auth-field-outline legend {
  @apply block w-auto h-[12px] p-0 invisible overflow-hidden whitespace-nowrap text-[15px] font-medium;
  float: unset;
  max-width: .01px;
  font-size: calc(15px * var(--float-scale));
  transition: max-width .08s ease;
}
.auth-field-outline legend span {
  @apply inline-block px-[5px] opacity-0 visible;
}
.auth-field-input:hover ~ .auth-field-outline {
  border-color: color-mix(in srgb, var(--color-muted) 55%, transparent);
}
.auth-field-input:focus ~ .auth-field-outline {
  border-width: 2px;
  padding-inline: 8px;
  border-color: var(--color-accent);
  box-shadow: 0 6px 18px -10px color-mix(in srgb, var(--color-accent) 55%, transparent);
}
.auth-field-error .auth-field-outline,
.auth-field-error .auth-field-input:focus ~ .auth-field-outline {
  border-width: 2px;
  padding-inline: 8px;
  border-color: var(--color-danger);
}
/* The gap opens a moment after the label starts to rise, so the line never cuts through it. */
.auth-field-input:focus ~ .auth-field-outline legend,
.auth-field-input:not(:placeholder-shown) ~ .auth-field-outline legend {
  max-width: 100%;
  transition: max-width .16s ease .05s;
}

/* ---------- Label ---------- */
/* At rest it sits in the middle of the empty field; it rises with a transform only (smooth on any
   device) and shrinks onto the border. */
.auth-field-label {
  @apply absolute z-[2] top-1/2 start-4 max-w-[calc(100%-2rem)] truncate text-[15px] leading-none text-muted pointer-events-none;
  transform: translateY(-50%);
  transform-origin: left center;
  transition: transform .24s cubic-bezier(.3, .9, .3, 1), color .18s ease;
}
[dir="rtl"] .auth-field-label {
  transform-origin: right center;
}
.auth-field-iconed .auth-field-label {
  inset-inline-start: 2.75rem;
}
.auth-field-input:focus ~ .auth-field-label,
.auth-field-input:not(:placeholder-shown) ~ .auth-field-label {
  @apply font-medium;
  transform: translate(calc((var(--float-start) - 1rem) * var(--dir)), calc(-50% - 27px)) scale(var(--float-scale));
}
.auth-field-iconed .auth-field-input:focus ~ .auth-field-label,
.auth-field-iconed .auth-field-input:not(:placeholder-shown) ~ .auth-field-label {
  transform: translate(calc((var(--float-start) - 2.75rem) * var(--dir)), calc(-50% - 27px)) scale(var(--float-scale));
}
.auth-field-input:focus ~ .auth-field-label {
  @apply text-accent-strong;
}
.auth-field-error .auth-field-label {
  @apply text-danger;
}

.auth-field-icon {
  @apply absolute z-[2] start-4 top-1/2 -translate-y-1/2 flex text-muted pointer-events-none transition-colors;
}
.auth-field-box:focus-within .auth-field-icon {
  @apply text-accent;
}
.auth-field-action {
  @apply absolute z-[2] end-2 top-1/2 -translate-y-1/2;
}
.auth-field-note {
  @apply mt-1.5 px-1 text-[12.5px] leading-snug flex items-center gap-1.5;
}

.auth-note-enter-active, .auth-note-leave-active { transition: opacity .18s ease, transform .18s ease; }
.auth-note-enter-from, .auth-note-leave-to { opacity: 0; transform: translateY(-4px); }

@media (prefers-reduced-motion: reduce) {
  .auth-field-label, .auth-field-outline legend { transition: none; }
}
</style>
