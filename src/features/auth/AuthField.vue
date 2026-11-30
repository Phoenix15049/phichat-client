<template>
  <!--
    A text field with a floating label: the label rests inside the empty field and moves up when it
    is focused or filled. An optional icon sits at the start, an optional action (show password) at
    the end, and a hint or error line below.
  -->
  <div class="auth-field" :class="{ 'auth-field-error': !!error || invalid, 'auth-field-filled': !!modelValue }">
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
      <label :for="id" class="auth-field-label" :class="{ 'has-icon': !!$slots.icon }">{{ label }}</label>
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

.auth-field-box {
  @apply relative;
}
.auth-field-input {
  @apply w-full h-[54px] rounded-2xl px-4 pt-5 pb-1.5 text-[15px] text-ink outline-none transition;
  background: color-mix(in srgb, var(--color-surface-2) 80%, transparent);
  box-shadow: inset 0 0 0 1px var(--color-line);
}
.auth-field-input.has-icon {
  padding-inline-start: 2.75rem;
}
.auth-field-input.has-action {
  padding-inline-end: 2.9rem;
}
.auth-field-input:hover {
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-muted) 45%, transparent);
}
.auth-field-input:focus {
  background: var(--color-surface);
  box-shadow: inset 0 0 0 2px var(--color-accent), 0 0 0 4px color-mix(in srgb, var(--color-accent) 16%, transparent);
}
.auth-field-error .auth-field-input,
.auth-field-error .auth-field-input:focus {
  box-shadow: inset 0 0 0 2px var(--color-danger), 0 0 0 4px color-mix(in srgb, var(--color-danger) 14%, transparent);
}
.auth-field-input:disabled {
  @apply opacity-60;
}

/* The label sits in the middle of the empty field, and above the text once there is some. */
.auth-field-label {
  @apply absolute start-4 top-1/2 -translate-y-1/2 text-[15px] text-muted pointer-events-none transition-all duration-200;
}
.auth-field-label.has-icon {
  inset-inline-start: 2.75rem;
}
.auth-field-input:focus + .auth-field-label,
.auth-field-input:not(:placeholder-shown) + .auth-field-label {
  @apply top-[15px] text-[11.5px] font-medium;
}
.auth-field-input:focus + .auth-field-label {
  @apply text-accent-strong;
}
.auth-field-error .auth-field-label {
  @apply text-danger;
}

.auth-field-icon {
  @apply absolute start-4 top-1/2 -translate-y-1/2 text-muted pointer-events-none transition-colors;
}
.auth-field-box:focus-within .auth-field-icon {
  @apply text-accent;
}
.auth-field-action {
  @apply absolute end-2 top-1/2 -translate-y-1/2;
}
.auth-field-note {
  @apply mt-1.5 px-1 text-[12.5px] leading-snug flex items-center gap-1.5;
}

.auth-note-enter-active, .auth-note-leave-active { transition: opacity .18s ease, transform .18s ease; }
.auth-note-enter-from, .auth-note-leave-to { opacity: 0; transform: translateY(-4px); }
</style>
