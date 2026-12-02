<template>
  <div v-if="props.visible" class="composer shrink-0 px-2 sm:px-4 pb-2 sm:pb-3">
    <!-- The glass makes this its own layer; it stays above the messages so its popovers do too. -->
    <div class="glass-soft relative z-30 w-full rounded-[28px] px-1 sm:px-2">
      <!-- Reply / edit banner -->
      <Transition name="banner">
        <div v-if="props.replying || props.editing" class="flex items-center gap-3 pt-2 ps-2">
          <component :is="props.editing ? Pencil : Reply" class="w-5 h-5 shrink-0 text-accent rtl:-scale-x-100" />
          <div class="flex-1 min-w-0 border-s-2 border-accent ps-2">
            <div class="text-[13px] font-semibold text-accent">
              {{ props.editing ? $t('chat.editing') : $t('chat.reply') }}
            </div>
            <div v-if="props.replying && !props.editing" class="text-[13px] text-muted truncate">
              <bdi>{{ props.replyPreview }}</bdi>
            </div>
          </div>
          <button
            type="button"
            class="icon-btn w-8 h-8"
            :aria-label="$t('common.cancel')"
            @click="props.editing ? emit('cancel-edit') : emit('cancel-reply')"
          >
            <X class="w-4 h-4" />
          </button>
        </div>
      </Transition>

      <!-- Link preview for the first link in the text -->
      <Transition name="banner">
        <div v-if="(props.linkPreview || props.linkPreviewLoading) && !recorder.recording.value" class="flex items-center gap-3 pt-2 ps-2">
          <Link2 class="w-5 h-5 shrink-0 text-accent" />
          <div class="flex-1 min-w-0 border-s-2 border-accent ps-2">
            <template v-if="props.linkPreview">
              <div class="text-[13px] font-semibold text-accent truncate">{{ props.linkPreview.siteName || props.linkPreview.title }}</div>
              <div class="text-[13px] text-muted truncate" dir="auto">{{ props.linkPreview.title || props.linkPreview.description }}</div>
            </template>
            <div v-else class="text-[13px] text-muted py-1">{{ $t('chat.loadingPreview') }}</div>
          </div>
          <img v-if="props.linkPreview?.image" :src="props.linkPreview.image" alt="" class="w-10 h-10 rounded-md object-cover shrink-0" />
          <button type="button" class="icon-btn w-8 h-8" :aria-label="$t('chat.removePreview')" @click="emit('dismiss-preview')">
            <X class="w-4 h-4" />
          </button>
        </div>
      </Transition>

      <form class="flex items-end gap-1 py-1" @submit.prevent="submit">
        <!-- Attach -->
        <div ref="attachRoot" v-show="!recorder.recording.value && props.canAttach" class="relative shrink-0">
          <button
            type="button"
            class="composer-btn"
            :class="attachOpen ? 'text-accent' : ''"
            :title="$t('chat.attach')"
            :aria-label="$t('chat.attach')"
            :aria-expanded="attachOpen"
            @click="attachOpen = !attachOpen"
          >
            <Paperclip class="w-6 h-6" />
          </button>

          <Transition name="attach">
            <div v-if="attachOpen" class="attach-menu" role="menu">
              <button type="button" role="menuitem" class="attach-item" style="--i: 0" @click="pickAttachment('open-media')">
                <span class="attach-icon bg-accent/15 text-accent"><ImageIcon class="w-5 h-5" /></span>
                <span class="min-w-0">
                  <span class="block text-[14px] font-medium text-ink">{{ $t('chat.attachMedia') }}</span>
                  <span class="block text-[12px] text-muted truncate">{{ $t('chat.attachMediaHint') }}</span>
                </span>
              </button>
              <button type="button" role="menuitem" class="attach-item" style="--i: 1" @click="pickAttachment('open-file')">
                <span class="attach-icon bg-[#6366f1]/15 text-[#6366f1]"><FileIcon class="w-5 h-5" /></span>
                <span class="min-w-0">
                  <span class="block text-[14px] font-medium text-ink">{{ $t('chat.attachFile') }}</span>
                  <span class="block text-[12px] text-muted truncate">{{ $t('chat.attachFileHint') }}</span>
                </span>
              </button>
            </div>
          </Transition>
        </div>

        <!-- Recording a voice message -->
        <div v-if="recorder.recording.value" class="flex-1 min-w-0 h-11 flex items-center gap-3 rounded-[22px] bg-surface-2 px-4">
          <span class="w-2.5 h-2.5 rounded-full bg-danger animate-pulse"></span>
          <span class="text-sm tabular-nums text-ink" dir="ltr">{{ formatSeconds(recorder.elapsed.value) }}</span>
          <span class="flex-1 text-sm text-muted truncate">{{ $t('chat.recording') }}</span>
          <button type="button" class="text-sm font-medium text-danger hover:underline" @click="recorder.cancel()">
            {{ $t('common.cancel') }}
          </button>
        </div>

        <!-- Message -->
        <div v-show="!recorder.recording.value" class="flex-1 min-w-0 rounded-[22px]">
          <!-- An editable box rather than a textarea, so emoji show as Apple pictures (emojiEditor.ts). -->
          <div
            :ref="bindMessageInput"
            contenteditable="true"
            role="textbox"
            aria-multiline="true"
            :aria-label="placeholder"
            :data-placeholder="placeholder"
            :dir="props.modelValue ? 'auto' : undefined"
            class="composer-editor tg-text tg-fade block w-full px-4 py-2.5 leading-6 overflow-y-auto box-border will-change-[height] outline-none text-ink"
            style="transition: height .14s ease; font-size: var(--chat-font-size);"
            @keydown.enter="onEnter"
            @beforeinput="onBeforeInput"
            @input="handleInput"
            @compositionend="handleInput"
            @paste="onPaste"
            @cut="onCut"
            @drop="onDrop"
            @blur="emit('composer-blur')"
          ></div>
        </div>

        <!-- Emoji -->
        <div ref="emojiRoot" v-show="!recorder.recording.value" class="relative shrink-0">
          <button
            type="button"
            class="composer-btn"
            :class="emojiOpen ? 'text-accent' : ''"
            :title="$t('emoji.title')"
            :aria-label="$t('emoji.title')"
            @mousedown.prevent
            @click="emojiOpen = !emojiOpen"
          >
            <Smile class="w-6 h-6" />
          </button>

          <Transition name="pop">
            <div v-if="emojiOpen" class="absolute bottom-full end-0 mb-2 z-50">
              <EmojiPicker @select="insertEmoji" />
            </div>
          </Transition>
        </div>

        <!-- Voice: record when there is nothing to send, then send the recording -->
        <button
          v-if="recorder.recording.value"
          type="button"
          class="shrink-0 w-11 h-11 rounded-full grid place-items-center bg-accent text-white shadow-sm transition hover:bg-accent-strong active:scale-95"
          :aria-label="$t('chat.sendVoice')"
          @click="finishRecording"
        >
          <SendHorizontal class="w-5 h-5 rtl:-scale-x-100" />
        </button>
        <button
          v-else-if="showMic"
          type="button"
          class="composer-btn shrink-0 hover:text-accent active:scale-95"
          :title="$t('chat.recordVoice')"
          :aria-label="$t('chat.recordVoice')"
          @click="startRecording"
        >
          <Mic class="w-6 h-6" />
        </button>

        <!-- Send -->
        <button
          v-else
          type="submit"
          class="shrink-0 w-11 h-11 rounded-full grid place-items-center bg-accent text-white shadow-sm transition hover:bg-accent-strong active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
          :disabled="!props.canSend"
          :aria-label="$t('chat.send')"
          @mousedown.prevent
        >
          <Check v-if="props.editing" class="w-5 h-5" />
          <span v-else-if="props.slowLeft" key="slow" class="text-[13px] font-semibold tabular-nums">{{ props.slowLeft }}</span>
          <span v-else :key="sendPulse" class="grid place-items-center" :class="sendPulse ? 'send-fly' : ''">
            <SendHorizontal class="w-5 h-5 rtl:-scale-x-100" />
          </span>
        </button>

        <!-- Hidden inputs -->
        <input :ref="bindFileInput" type="file" class="hidden" multiple @change="emit('files-chosen', $event)" />
        <input
          :ref="bindMediaInput"
          type="file"
          class="hidden"
          multiple
          accept="image/*,video/*"
          @change="emit('media-chosen', $event)"
        />
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  Check, File as FileIcon, Image as ImageIcon, Link2, Mic, Paperclip, Pencil, Reply, SendHorizontal, Smile, X
} from 'lucide-vue-next'
import type { LinkPreviewMeta } from '../../../services/e2ee/messageCodec'
import { useVoiceRecorder, type RecordedVoice } from '../composables/useVoiceRecorder'
import EmojiPicker from '../../emoji/EmojiPicker.vue'
import { usePreferencesStore } from '../../../stores/preferences'
import {
  caretOffset, fixTail, insertText, needsNormalizing, readText, render, selectionIn, setCaretOffset
} from '../../emoji/emojiEditor'

const props = defineProps<{
  modelValue: string
  visible: boolean
  canSend: boolean
  replying: boolean
  replyPreview: string
  editing: boolean
  /** Whether a voice message could be sent now (the peer can receive messages). */
  canRecord: boolean
  /** Whether attachments are allowed in this chat (a group can keep them for admins). */
  canAttach: boolean
  /** Seconds until slow mode lets the user write again; 0 when it does not hold them back. */
  slowLeft: number
  linkPreview: LinkPreviewMeta | null
  linkPreviewLoading: boolean
  setMessageInput: (element: HTMLElement | null) => void
  setFileInput: (element: HTMLInputElement | null) => void
  setMediaInput: (element: HTMLInputElement | null) => void
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: string): void
  (event: 'send'): void
  (event: 'composer-blur'): void
  (event: 'open-file'): void
  (event: 'open-media'): void
  (event: 'cancel-reply'): void
  (event: 'cancel-edit'): void
  (event: 'composer-input', value: Event): void
  (event: 'files-chosen', value: Event): void
  (event: 'media-chosen', value: Event): void
  (event: 'dismiss-preview'): void
  (event: 'send-voice', value: RecordedVoice): void
  (event: 'voice-error', value: unknown): void
}>()

const recorder = useVoiceRecorder()

/** The mic replaces the send button while there is nothing to send (like Telegram). */
const showMic = computed(() => recorder.supported && props.canRecord && !props.editing && !props.modelValue.trim())

async function startRecording() {
  try {
    await recorder.start()
  } catch (error) {
    emit('voice-error', error)
  }
}

async function finishRecording() {
  const recorded = await recorder.stop()
  if (recorded) emit('send-voice', recorded)
}

function formatSeconds(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

const preferences = usePreferencesStore()
const emojiOpen = ref(false)
const attachOpen = ref(false)
const emojiRoot = ref<HTMLElement | null>(null)
const attachRoot = ref<HTMLElement | null>(null)

/** A press anywhere outside closes a popover, without covering the page or the popover itself. */
function onPressOutside(event: PointerEvent) {
  const target = event.target as Node
  if (!emojiRoot.value?.contains(target)) emojiOpen.value = false
  if (!attachRoot.value?.contains(target)) attachOpen.value = false
}

function onEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  emojiOpen.value = false
  attachOpen.value = false
}

onMounted(() => {
  document.addEventListener('pointerdown', onPressOutside, true)
  document.addEventListener('keydown', onEscape)
  document.addEventListener('selectionchange', rememberCaret)
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onPressOutside, true)
  document.removeEventListener('keydown', onEscape)
  document.removeEventListener('selectionchange', rememberCaret)
})

const { t } = useI18n()
const placeholder = computed(() => props.slowLeft ? t('groups.slowModeWait', { n: props.slowLeft }) : t('chat.writeMessage'))

let editor: HTMLElement | null = null
/** Where the caret was last in the box, so an emoji from the picker goes there. */
let savedCaret: number | null = null

function rememberCaret() {
  if (!editor) return
  const offset = caretOffset(editor)
  if (offset !== null) savedCaret = offset
}

function handleInput(event: Event) {
  const element = editor
  if (!element || (event as InputEvent).isComposing) return

  // An emoji typed as text (the system's emoji panel), or something the browser added: redraw.
  if (needsNormalizing(element)) {
    const offset = caretOffset(element)
    render(element, readText(element))
    if (offset !== null) setCaretOffset(element, offset)
  } else {
    const text = readText(element)
    const tail = element.lastChild instanceof HTMLBRElement && element.lastChild.hasAttribute('data-tail')
    if (text.endsWith('\n') !== tail) {
      const offset = caretOffset(element)
      fixTail(element)
      if (offset !== null) setCaretOffset(element, offset)
    }
  }

  const text = readText(element)
  // Empty for real, so the placeholder shows.
  if (!text && element.childNodes.length) element.replaceChildren()
  emit('update:modelValue', text)
  emit('composer-input', event)
}

/** After a change made here (not by typing): the same path as typing. */
function changed() {
  editor?.dispatchEvent(new Event('input', { bubbles: true }))
}

// Text set from outside (a draft, an edit, the box emptied after sending).
watch(() => props.modelValue, value => {
  const element = editor
  if (!element || value === readText(element)) return
  const focused = document.activeElement === element
  render(element, value)
  if (focused) setCaretOffset(element, value.length)
})

function insertNewline() {
  if (!editor) return
  insertText(editor, '\n')
  changed()
}

/** Enter sends (Shift+Enter: new line), or Ctrl/Cmd+Enter when "send with Enter" is off. */
function onEnter(event: KeyboardEvent) {
  if (event.isComposing) return
  // The browser's own Enter would add a block element; a line break is just "\n" here.
  event.preventDefault()
  const modifier = event.ctrlKey || event.metaKey
  const send = preferences.prefs.sendWithEnter ? !event.shiftKey && !modifier : modifier
  if (send) submit()
  else insertNewline()
}

function onBeforeInput(payload: Event) {
  const event = payload as InputEvent
  // Plain text only: no bold or italic from the keyboard.
  if (event.inputType.startsWith('format')) {
    event.preventDefault()
  } else if (event.inputType === 'insertParagraph' || event.inputType === 'insertLineBreak') {
    // Phone keyboards send these without an Enter key event.
    event.preventDefault()
    insertNewline()
  }
}

function onPaste(event: ClipboardEvent) {
  event.preventDefault()
  const text = event.clipboardData?.getData('text/plain').replace(/\r\n?/g, '\n')
  if (!text || !editor) return
  insertText(editor, text)
  changed()
}

function onCut(event: ClipboardEvent) {
  const range = editor && selectionIn(editor)
  if (!editor || !range || range.collapsed || !event.clipboardData) return
  event.preventDefault()
  event.clipboardData.setData('text/plain', readText(range.cloneContents()))
  insertText(editor, '')
  changed()
}

function onDrop(event: DragEvent) {
  // Never let a dropped page or picture into the box; dropped text goes where it was dropped.
  event.preventDefault()
  const text = event.dataTransfer?.getData('text/plain')
  if (!text || !editor || event.dataTransfer?.files.length) return
  const at = document.caretRangeFromPoint?.(event.clientX, event.clientY)
  if (at) {
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(at)
  }
  insertText(editor, text.replace(/\r\n?/g, '\n'))
  changed()
}

/** Bumped on every send: restarts the send icon's little flight. */
const sendPulse = ref(0)

function submit() {
  if (props.canSend && !props.editing) sendPulse.value++
  emit('send')
  // Keep typing in place (a click on the send button must not take the focus away).
  editor?.focus({ preventScroll: true })
}

/** Inserts at the caret (where it last was in the box) and keeps typing after the emoji. */
function insertEmoji(emoji: string) {
  const element = editor
  if (!element) return
  const inside = !!selectionIn(element)
  element.focus({ preventScroll: true })
  if (!inside) setCaretOffset(element, savedCaret ?? readText(element).length)
  insertText(element, emoji)
  changed()
}

function pickAttachment(kind: 'open-file' | 'open-media') {
  attachOpen.value = false
  if (kind === 'open-file') emit('open-file')
  else emit('open-media')
}

function bindMessageInput(element: Element | ComponentPublicInstance | null) {
  editor = element instanceof HTMLElement ? element : null
  if (editor && readText(editor) !== props.modelValue) render(editor, props.modelValue)
  props.setMessageInput(editor)
}

function bindFileInput(element: Element | ComponentPublicInstance | null) {
  props.setFileInput(element instanceof HTMLInputElement ? element : null)
}

function bindMediaInput(element: Element | ComponentPublicInstance | null) {
  props.setMediaInput(element instanceof HTMLInputElement ? element : null)
}
</script>

<style scoped>
@reference "../../../assets/tailwind.css";

.composer-editor {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  cursor: text;
  text-align: start;
}
/* The placeholder, while the box is empty. */
.composer-editor:empty::before {
  content: attr(data-placeholder);
  @apply text-muted pointer-events-none;
}

.tg-text {
  scrollbar-width: none;
}
.tg-text::-webkit-scrollbar { width: 0; height: 0; }

.tg-fade {
  -webkit-mask-image: linear-gradient(to bottom, rgba(0,0,0,0) 0, rgba(0,0,0,1) 8px);
          mask-image: linear-gradient(to bottom, rgba(0,0,0,0) 0, rgba(0,0,0,1) 8px);
}

/* Every control of the bar shares one size, so they line up with each other and the text box. */
.composer-btn {
  @apply inline-grid place-items-center w-11 h-11 rounded-full text-muted hover:text-ink hover:bg-ink/5 transition;
}

.attach-menu {
  @apply absolute bottom-full start-0 mb-2 w-64 p-1.5 rounded-2xl bg-surface shadow-xl ring-1 ring-line z-50;
  transform-origin: bottom left;
}
[dir="rtl"] .attach-menu { transform-origin: bottom right; }
.attach-item {
  @apply w-full flex items-center gap-3 rounded-xl p-2 text-start hover:bg-surface-2 transition-colors;
}
.attach-icon {
  @apply w-10 h-10 shrink-0 grid place-items-center rounded-[35%];
}

/* The menu grows from the button and its rows follow one after the other. */
.attach-enter-from { opacity: 0; transform: translateY(10px) scale(.86); }
.attach-enter-active { transition: opacity .14s ease, transform .28s cubic-bezier(.2, 1.3, .35, 1); }
.attach-leave-to { opacity: 0; transform: translateY(6px) scale(.94); }
.attach-leave-active { transition: opacity .1s ease, transform .1s ease; }
.attach-enter-active .attach-item {
  animation: attach-row .3s cubic-bezier(.2, 1.1, .35, 1) both;
  animation-delay: calc(var(--i) * 45ms + 40ms);
}
@keyframes attach-row {
  from { opacity: 0; transform: translateY(8px); }
}
@media (prefers-reduced-motion: reduce) {
  .attach-enter-active, .attach-leave-active { transition: none; }
  .attach-enter-active .attach-item { animation: none; }
}

.pop-enter-from, .pop-leave-to { opacity: 0; transform: translateY(6px) scale(.98); }
/* The send icon flies off and comes back; transform-only, so typing never waits for it. */
.send-fly { animation: send-fly .32s cubic-bezier(.3, .7, .3, 1); }
@keyframes send-fly {
  0% { transform: translateX(0) scale(1); opacity: 1; }
  45% { transform: translateX(10px) scale(.8); opacity: 0; }
  46% { transform: translateX(-8px) scale(.8); opacity: 0; }
  100% { transform: translateX(0) scale(1); opacity: 1; }
}
[dir="rtl"] .send-fly { animation-name: send-fly-rtl; }
@keyframes send-fly-rtl {
  0% { transform: translateX(0) scale(1); opacity: 1; }
  45% { transform: translateX(-10px) scale(.8); opacity: 0; }
  46% { transform: translateX(8px) scale(.8); opacity: 0; }
  100% { transform: translateX(0) scale(1); opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .send-fly { animation: none; }
}

.pop-enter-active, .pop-leave-active { transition: opacity .12s ease, transform .12s ease; }

.banner-enter-from, .banner-leave-to { opacity: 0; transform: translateY(4px); }
.banner-enter-active, .banner-leave-active { transition: opacity .12s ease, transform .12s ease; }
</style>
