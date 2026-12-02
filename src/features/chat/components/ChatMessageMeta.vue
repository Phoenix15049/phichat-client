<template>
  <!--
    Time, "edited" and the delivery ticks of a message. Everything is sized in em from the message
    text size (--chat-font-size), so it grows and shrinks with it.
  -->
  <span class="msg-meta">
    <ShieldAlert v-if="unknownKey" class="msg-meta-icon text-danger" :aria-label="$t('chat.unknownKeyWarning')"><title>{{ $t('chat.unknownKeyWarning') }}</title></ShieldAlert>
    <span v-if="edited" class="msg-meta-edited">{{ $t('chat.edited') }}</span>
    <span class="tabular-nums">{{ time }}</span>
    <span v-if="status" class="msg-meta-status">
      <CheckCheck v-if="status === 'read'" class="msg-meta-tick" :class="tintRead ? 'text-accent' : ''" :stroke-width="2.4" />
      <Check v-else-if="status === 'delivered'" class="msg-meta-tick" :stroke-width="2.4" />
      <AlertCircle v-else-if="status === 'failed'" class="msg-meta-icon text-danger" :aria-label="$t('chat.notSent')" />
      <Clock3 v-else class="msg-meta-icon" />
    </span>
  </span>
</template>

<script setup lang="ts">
import { AlertCircle, Check, CheckCheck, Clock3, ShieldAlert } from 'lucide-vue-next'

defineProps<{
  time: string
  edited?: boolean
  /** Shown for my own messages only; null for the other side's. */
  status?: 'read' | 'delivered' | 'failed' | 'sending' | null
  unknownKey?: boolean
  /** Read ticks take the accent (not on photos, where the meta sits on a dark chip). */
  tintRead?: boolean
}>()
</script>

<style scoped>
.msg-meta {
  display: inline-flex;
  align-items: center;
  gap: .28em;
  font-size: max(10px, calc(var(--chat-font-size) * .69));
  letter-spacing: .01em;
  line-height: 1;
  white-space: nowrap;
  user-select: none;
}
.msg-meta-edited {
  font-style: italic;
}
.msg-meta-status {
  display: inline-flex;
  margin-inline-start: .05em;
}
/* Ticks a little larger than the digits, like Telegram's; icons the size of the digits. */
.msg-meta-tick {
  width: 1.3em;
  height: 1.3em;
  margin-block: -.15em;
  /* Latin digits stand on the baseline, higher than the box's middle: the tick rises to sit on the
     same line as they do (measured: its ink was .11em low). Persian digits already match it. */
  transform: translateY(-.11em);
}
[lang="fa"] .msg-meta-tick {
  transform: none;
}
.msg-meta-icon {
  width: 1.1em;
  height: 1.1em;
}
</style>
