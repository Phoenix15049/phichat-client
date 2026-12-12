<template>
  <!--
    Choosing the part of a picture that becomes the profile photo: drag to move it, wheel, pinch or
    the slider to zoom, and turn it a quarter at a time. The picture always covers the frame.
  -->
  <ModalSheet narrow :open="!!file" @close="emit('cancel')">
    <div class="p-5 select-none">
      <div class="flex items-center gap-1 mb-4">
        <h2 class="flex-1 text-lg font-semibold text-ink">{{ $t('crop.title') }}</h2>
        <button type="button" class="icon-btn" :aria-label="$t('common.close')" @click="emit('cancel')">
          <X class="w-5 h-5" />
        </button>
      </div>

      <div
        ref="frame"
        class="frame"
        :class="[dragging ? 'is-dragging' : '', ready ? 'is-ready' : '']"
        :style="{ width: size + 'px', height: size + 'px' }"
        tabindex="0"
        role="application"
        :aria-label="$t('crop.hint')"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
        @wheel.prevent="onWheel"
        @keydown="onKey"
      >
        <img
          v-if="url"
          :src="url"
          alt=""
          draggable="false"
          class="picture"
          :style="pictureStyle"
          @load="onLoaded"
          @error="failed = true"
        />
        <!-- Outside the photo is dimmed; the rounded square is what people will see. -->
        <svg class="shade" :viewBox="`0 0 ${size} ${size}`" aria-hidden="true">
          <defs>
            <mask :id="maskId">
              <rect :width="size" :height="size" fill="white" />
              <rect :x="inset" :y="inset" :width="size - inset * 2" :height="size - inset * 2" :rx="(size - inset * 2) * .35" fill="black" />
            </mask>
          </defs>
          <rect :width="size" :height="size" fill="rgb(0 0 0 / .55)" :mask="`url(#${maskId})`" />
          <rect :x="inset" :y="inset" :width="size - inset * 2" :height="size - inset * 2" :rx="(size - inset * 2) * .35" fill="none" stroke="white" stroke-opacity=".9" stroke-width="2" />
        </svg>
        <!-- Thirds, while the picture is being moved. -->
        <div class="grid-lines" aria-hidden="true">
          <i style="left: 33.333%"></i><i style="left: 66.666%"></i>
          <b style="top: 33.333%"></b><b style="top: 66.666%"></b>
        </div>
        <div v-if="!ready && !failed" class="absolute inset-0 grid place-items-center text-white/80">
          <Loader2 class="w-7 h-7 animate-spin" />
        </div>
        <div v-if="failed" class="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white/90">{{ $t('crop.unreadable') }}</div>
      </div>

      <div class="mt-4 flex items-center gap-3">
        <button type="button" class="icon-btn shrink-0" :aria-label="$t('crop.zoomOut')" :disabled="!ready" @click="zoomBy(1 / 1.25)">
          <ZoomOut class="w-5 h-5" />
        </button>
        <input
          v-model.number="zoom"
          type="range"
          min="1"
          :max="MAX_ZOOM"
          step="0.01"
          class="zoom-slider flex-1"
          :style="{ '--fill': ((zoom - 1) / (MAX_ZOOM - 1)) * 100 + '%' }"
          :aria-label="$t('crop.zoom')"
          :disabled="!ready"
          @input="clampOffset"
        />
        <button type="button" class="icon-btn shrink-0" :aria-label="$t('crop.zoomIn')" :disabled="!ready" @click="zoomBy(1.25)">
          <ZoomIn class="w-5 h-5" />
        </button>
      </div>

      <div class="mt-3 flex items-center gap-2">
        <button type="button" class="icon-btn" :title="$t('crop.rotate')" :aria-label="$t('crop.rotate')" :disabled="!ready" @click="rotate">
          <RotateCcw class="w-5 h-5 rotate-icon" :style="{ transform: `rotate(${-turns * 90}deg)` }" />
        </button>
        <button type="button" class="icon-btn" :title="$t('crop.reset')" :aria-label="$t('crop.reset')" :disabled="!ready" @click="reset">
          <Maximize class="w-5 h-5" />
        </button>
        <span class="flex-1"></span>
        <button type="button" class="btn-ghost px-4 py-2" @click="emit('cancel')">{{ $t('common.cancel') }}</button>
        <button type="button" class="btn-primary gap-1.5" :disabled="!ready || exporting" @click="done">
          <Loader2 v-if="exporting" class="w-4 h-4 animate-spin" />
          <Check v-else class="w-4 h-4" />
          <span>{{ $t('crop.done') }}</span>
        </button>
      </div>
    </div>
  </ModalSheet>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { Check, Loader2, Maximize, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-vue-next'
import ModalSheet from './ModalSheet.vue'

const props = defineProps<{ file: File | null }>()
const emit = defineEmits<{ (e: 'cancel'): void; (e: 'done', blob: Blob): void }>()

const MAX_ZOOM = 5
/** The saved photo is this many pixels square. */
const OUTPUT = 640

const maskId = `crop-${useId()}`
const size = ref(Math.min(320, window.innerWidth - 72))
/** Room around the frame, so the dimmed outside shows what is left out. */
const inset = 14

const frame = ref<HTMLElement | null>(null)
const url = ref<string | null>(null)
const ready = ref(false)
const failed = ref(false)
const exporting = ref(false)

const natural = ref({ w: 1, h: 1 })
const turns = ref(0)
const zoom = ref(1)
/** Where the picture's middle is, from the frame's middle, in screen pixels. */
const offset = ref({ x: 0, y: 0 })

const crop = computed(() => size.value - inset * 2)
const turned = computed(() => turns.value % 2 === 1)
const shown = computed(() => (turned.value ? { w: natural.value.h, h: natural.value.w } : natural.value))
/** At zoom 1 the picture fills the whole frame, so the dimmed edge shows what is left out. */
const baseScale = computed(() => size.value / Math.min(shown.value.w, shown.value.h))
const scale = computed(() => baseScale.value * zoom.value)

const pictureStyle = computed(() => ({
  width: natural.value.w + 'px',
  height: natural.value.h + 'px',
  transform: `translate(-50%, -50%) translate(${offset.value.x}px, ${offset.value.y}px) rotate(${turns.value * -90}deg) scale(${scale.value})`
}))

watch(() => props.file, file => {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = file ? URL.createObjectURL(file) : null
  ready.value = false
  failed.value = false
  exporting.value = false
  reset()
  size.value = Math.min(320, window.innerWidth - 72)
}, { immediate: true })

onBeforeUnmount(() => { if (url.value) URL.revokeObjectURL(url.value) })

let image: HTMLImageElement | null = null

function onLoaded(event: Event) {
  image = event.target as HTMLImageElement
  natural.value = { w: image.naturalWidth || 1, h: image.naturalHeight || 1 }
  ready.value = true
  frame.value?.focus()
}

function reset() {
  turns.value = 0
  zoom.value = 1
  offset.value = { x: 0, y: 0 }
}

/** Keeps the crop square covered: the picture may not be moved past its edges. */
function clampOffset() {
  const maxX = Math.max(0, (shown.value.w * scale.value - crop.value) / 2)
  const maxY = Math.max(0, (shown.value.h * scale.value - crop.value) / 2)
  offset.value = {
    x: Math.min(maxX, Math.max(-maxX, offset.value.x)),
    y: Math.min(maxY, Math.max(-maxY, offset.value.y))
  }
}

/** Zooms keeping the point at `focus` (from the frame's middle) where it is. */
function zoomTo(next: number, focus = { x: 0, y: 0 }) {
  const clamped = Math.min(MAX_ZOOM, Math.max(1, next))
  const ratio = clamped / zoom.value
  offset.value = {
    x: focus.x - (focus.x - offset.value.x) * ratio,
    y: focus.y - (focus.y - offset.value.y) * ratio
  }
  zoom.value = clamped
  clampOffset()
}

function zoomBy(factor: number) {
  zoomTo(zoom.value * factor)
}

function rotate() {
  turns.value = (turns.value + 1) % 4
  clampOffset()
}

function fromCenter(clientX: number, clientY: number) {
  const rect = frame.value!.getBoundingClientRect()
  return { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 }
}

function onWheel(event: WheelEvent) {
  if (!ready.value) return
  zoomTo(zoom.value * Math.exp(-event.deltaY * 0.0015), fromCenter(event.clientX, event.clientY))
}

// Pointers: one moves the picture, two pinch it.
const pointers = new Map<number, { x: number; y: number }>()
const dragging = ref(false)
let pinch: { distance: number; zoom: number } | null = null

function pinchDistance() {
  const [a, b] = [...pointers.values()]
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function onPointerDown(event: PointerEvent) {
  if (!ready.value) return
  frame.value?.setPointerCapture(event.pointerId)
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
  dragging.value = true
  pinch = pointers.size === 2 ? { distance: pinchDistance(), zoom: zoom.value } : null
}

function onPointerMove(event: PointerEvent) {
  const last = pointers.get(event.pointerId)
  if (!last) return
  const now = { x: event.clientX, y: event.clientY }
  pointers.set(event.pointerId, now)

  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    zoomTo(pinch.zoom * (pinchDistance() / pinch.distance), fromCenter((a.x + b.x) / 2, (a.y + b.y) / 2))
    return
  }

  offset.value = { x: offset.value.x + now.x - last.x, y: offset.value.y + now.y - last.y }
  clampOffset()
}

function onPointerUp(event: PointerEvent) {
  pointers.delete(event.pointerId)
  pinch = null
  dragging.value = pointers.size > 0
}

function onKey(event: KeyboardEvent) {
  const step = event.shiftKey ? 30 : 8
  const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
  if (moves[event.key]) {
    event.preventDefault()
    const [dx, dy] = moves[event.key]
    offset.value = { x: offset.value.x + dx, y: offset.value.y + dy }
    clampOffset()
  } else if (event.key === '+' || event.key === '=') {
    zoomBy(1.15)
  } else if (event.key === '-') {
    zoomBy(1 / 1.15)
  } else if (event.key === 'Enter') {
    void done()
  }
}

/** Draws what the crop square shows onto a square canvas, as the shown transform does. */
async function done() {
  if (!image || !ready.value || exporting.value) return
  exporting.value = true
  try {
    const canvas = document.createElement('canvas')
    canvas.width = OUTPUT
    canvas.height = OUTPUT
    const context = canvas.getContext('2d')!
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    context.fillStyle = '#fff'
    context.fillRect(0, 0, OUTPUT, OUTPUT)

    const k = OUTPUT / crop.value
    context.translate(OUTPUT / 2, OUTPUT / 2)
    context.translate(offset.value.x * k, offset.value.y * k)
    context.rotate((turns.value * -90 * Math.PI) / 180)
    context.scale(scale.value * k, scale.value * k)
    context.drawImage(image, -natural.value.w / 2, -natural.value.h / 2)

    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.92))
    if (blob) emit('done', blob)
  } finally {
    exporting.value = false
  }
}
</script>

<style scoped>
@reference "../assets/tailwind.css";

.frame {
  @apply relative mx-auto overflow-hidden rounded-2xl bg-black outline-none touch-none cursor-grab;
  box-shadow: 0 0 0 1px var(--color-line);
}
.frame:focus-visible {
  box-shadow: 0 0 0 2px var(--color-accent);
}
.frame.is-dragging {
  @apply cursor-grabbing;
}
.picture {
  @apply absolute left-1/2 top-1/2 max-w-none pointer-events-none opacity-0;
  transform-origin: center;
  transition: opacity .3s ease;
  will-change: transform;
}
.is-ready .picture {
  @apply opacity-100;
}
/* Turning is animated; moving and zooming follow the hand directly. */
.frame:not(.is-dragging) .picture {
  transition: opacity .3s ease, transform .28s cubic-bezier(.2, .9, .3, 1);
}
.frame.is-dragging .picture {
  transition: opacity .3s ease;
}
.shade {
  @apply absolute inset-0 w-full h-full pointer-events-none;
}
.grid-lines {
  @apply absolute pointer-events-none opacity-0;
  inset: 14px;
  transition: opacity .2s ease;
}
.is-dragging .grid-lines {
  @apply opacity-100;
}
.grid-lines i, .grid-lines b {
  @apply absolute bg-white/45;
}
.grid-lines i { top: 0; bottom: 0; width: 1px; }
.grid-lines b { left: 0; right: 0; height: 1px; }

.rotate-icon {
  transition: transform .3s cubic-bezier(.34, 1.56, .64, 1);
}

.zoom-slider {
  @apply h-1.5 appearance-none rounded-full cursor-pointer disabled:opacity-50;
  background: linear-gradient(to right, var(--color-accent) var(--fill), var(--color-line) var(--fill));
}
[dir="rtl"] .zoom-slider {
  background: linear-gradient(to left, var(--color-accent) var(--fill), var(--color-line) var(--fill));
}
.zoom-slider::-webkit-slider-thumb {
  @apply appearance-none w-4 h-4 rounded-full bg-white;
  box-shadow: 0 1px 4px rgb(0 0 0 / .35), 0 0 0 3px var(--color-accent);
  transition: transform .15s ease;
}
.zoom-slider:active::-webkit-slider-thumb {
  transform: scale(1.2);
}
.zoom-slider::-moz-range-thumb {
  @apply w-4 h-4 rounded-full bg-white border-0;
  box-shadow: 0 1px 4px rgb(0 0 0 / .35), 0 0 0 3px var(--color-accent);
}

@media (prefers-reduced-motion: reduce) {
  .picture, .frame:not(.is-dragging) .picture, .rotate-icon, .grid-lines { transition: none; }
}
</style>
