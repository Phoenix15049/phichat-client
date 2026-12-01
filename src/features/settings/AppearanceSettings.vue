<template>
  <div class="space-y-6">
    <!-- Live preview of the chat with the current choices -->
    <!-- Drawn with the chat's own bubble classes, so it is exactly what the chat will look like. -->
    <div class="rounded-2xl chat-canvas px-5 py-4 space-y-1 ring-1 ring-line">
      <div class="flex justify-start">
        <div class="preview-bubble bubble-pad bubble-shadow bubble-tail-in bg-bubble-in text-bubble-in-ink border-line">
          <span class="preview-text">{{ $t('settings.previewIncoming') }}<span class="preview-spacer" aria-hidden="true"><ChatMessageMeta time="10:41" /></span></span>
          <span class="preview-meta"><ChatMessageMeta time="10:41" /></span>
        </div>
      </div>
      <div class="flex justify-end">
        <div class="preview-bubble bubble-pad bubble-shadow bubble-tail-out bg-bubble-out text-bubble-out-ink border-accent/35">
          <span class="preview-text">{{ $t('settings.previewOutgoing') }}<span class="preview-spacer" aria-hidden="true"><ChatMessageMeta time="10:42" status="read" tint-read /></span></span>
          <span class="preview-meta"><ChatMessageMeta time="10:42" status="read" tint-read /></span>
        </div>
      </div>
    </div>

    <!-- Theme -->
    <section class="space-y-2">
      <h3 class="setting-title">{{ $t('settings.theme') }}</h3>
      <div class="grid grid-cols-3 gap-2" role="radiogroup">
        <button
          v-for="option in themes"
          :key="option.value"
          type="button"
          role="radio"
          :aria-checked="prefs.theme === option.value"
          class="choice flex-col gap-1.5 py-3"
          :class="prefs.theme === option.value ? 'choice-on' : ''"
          @click="prefs.theme = option.value"
        >
          <component :is="option.icon" class="w-5 h-5" />
          {{ $t(`settings.themes.${option.value}`) }}
        </button>
      </div>
    </section>

    <!-- Text size -->
    <section class="space-y-2">
      <div class="flex items-center justify-between">
        <h3 class="setting-title">{{ $t('settings.textSize') }}</h3>
        <span class="text-xs text-muted tabular-nums">{{ prefs.textSize }}px</span>
      </div>
      <div class="flex items-center gap-3" dir="ltr">
        <span class="text-[12px] text-muted select-none">A</span>
        <input
          v-model.number="prefs.textSize"
          type="range"
          :min="TEXT_SIZE_MIN"
          :max="TEXT_SIZE_MAX"
          step="1"
          class="flex-1 accent-[var(--color-accent)]"
          :aria-label="$t('settings.textSize')"
        />
        <span class="text-[20px] leading-none text-muted select-none">A</span>
      </div>
    </section>

    <!-- Bubble corners -->
    <section class="space-y-2">
      <div class="flex items-center justify-between">
        <h3 class="setting-title">{{ $t('settings.bubbleRadius') }}</h3>
        <span class="text-xs text-muted tabular-nums">{{ prefs.bubbleRadius }}px</span>
      </div>
      <input
        v-model.number="prefs.bubbleRadius"
        type="range"
        :min="BUBBLE_RADIUS_MIN"
        :max="BUBBLE_RADIUS_MAX"
        step="1"
        class="w-full accent-[var(--color-accent)]"
        :aria-label="$t('settings.bubbleRadius')"
      />
      <div class="flex justify-between text-[11px] text-muted">
        <span>{{ $t('settings.radiusSharp') }}</span>
        <span>{{ $t('settings.radiusRound') }}</span>
      </div>
    </section>

    <SettingToggle
      v-model="prefs.bubbleBorder"
      :label="$t('settings.bubbleBorder')"
      :description="$t('settings.bubbleBorderHint')"
    />
  </div>
</template>

<script setup lang="ts">
import { Monitor, Moon, Sun } from 'lucide-vue-next'
import ChatMessageMeta from '../chat/components/ChatMessageMeta.vue'
import {
  BUBBLE_RADIUS_MAX, BUBBLE_RADIUS_MIN, TEXT_SIZE_MAX, TEXT_SIZE_MIN, usePreferencesStore, type ThemePreference
} from '../../stores/preferences'
import SettingToggle from './SettingToggle.vue'

const { prefs } = usePreferencesStore()

const themes: Array<{ value: ThemePreference; icon: typeof Sun }> = [
  { value: 'system', icon: Monitor },
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon }
]
</script>

<style scoped>
@reference "../../assets/tailwind.css";

.setting-title {
  @apply text-sm font-medium text-ink;
}
.choice {
  @apply flex items-center justify-center rounded-xl text-sm ring-1 ring-line bg-surface text-muted hover:text-ink transition;
}
.choice-on {
  @apply ring-2 ring-accent bg-accent-soft text-ink;
}
.preview-bubble {
  @apply relative max-w-[80%] border-solid;
  border-radius: var(--bubble-radius);
  border-width: var(--bubble-border);
}
.preview-text {
  font-size: var(--chat-font-size);
  line-height: 1.38;
}
.preview-spacer {
  display: inline-block;
  visibility: hidden;
  line-height: 1;
  margin-inline-start: calc(var(--chat-font-size) * .6);
  vertical-align: calc(var(--chat-font-size) * -.55);
}
.preview-meta {
  @apply absolute text-meta;
  inset-inline-end: var(--bp-x);
  bottom: var(--bp-b);
}
</style>
