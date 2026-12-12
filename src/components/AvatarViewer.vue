<template>
  <!--
    A profile photo full screen: it grows out of the avatar that was tapped and shrinks back into
    it on close (click anywhere, Escape, or a swipe down on a phone).
  -->
  <Teleport to="body">
    <div v-if="shown" class="viewer" :class="phase" role="dialog" aria-modal="true" :aria-label="name" @click="close">
      <div class="backdrop" :style="{ opacity: backdropOpacity }"></div>

      <div class="bar" @click.stop>
        <div class="min-w-0 flex-1">
          <div class="text-[15px] font-semibold text-white truncate"><bdi>{{ name }}</bdi></div>
          <div v-if="caption" class="text-[12.5px] text-white/65 truncate">{{ caption }}</div>
        </div>
        <a :href="src!" :download="downloadName" class="bar-btn" :title="$t('viewer.save')" :aria-label="$t('viewer.save')" @click.stop>
          <Download class="w-5 h-5" />
        </a>
        <button type="button" class="bar-btn" :aria-label="$t('common.close')" @click.stop="close">
          <X class="w-5 h-5" />
        </button>
      </div>

      <img
        ref="picture"
        :src="src!"
        alt=""
        class="picture"
        :style="pictureStyle"
        draggable="false"
        @click.stop
        @load="onLoaded"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      />
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Download, X } from 'lucide-vue-next'

const props = defineProps<{
  /** The photo to show; null closes the viewer. */
  src: string | null
  /** The avatar it opens from (and closes back into). */
  origin?: HTMLElement | null
  name: string
  caption?: string
}>()
const emit = defineEmits<{ (e: 'close'): void }>()

const shown = ref(false)
const phase = ref<'opening' | 'open' | 'closing'>('opening')
const picture = ref<HTMLImageElement | null>(null)

/** Where the picture is drawn: the fitted rectangle, moved by a swipe. */
const box = ref({ left: 0, top: 0, width: 0, height: 0 })
/** Transform from the fitted rectangle to the avatar's, for the open and close motion. */
const fromOrigin = ref<string | null>(null)
const swipe = ref(0)
const radius = ref('35%')

const downloadName = computed(() => `${props.name || 'photo'}.jpg`)
const backdropOpacity = computed(() => (phase.value === 'open' ? Math.max(0.25, 1 - Math.abs(swipe.value) / 400) : phase.value === 'opening' ? 1 : 0))

const pictureStyle = computed(() => ({
  left: box.value.left + 'px',
  top: box.value.top + 'px',
  width: box.value.width + 'px',
  height: box.value.height + 'px',
  borderRadius: phase.value === 'open' && !fromOrigin.value ? '0px' : radius.value,
  transform: fromOrigin.value ?? `translateY(${swipe.value}px)`
}))

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function fit(naturalWidth: number, naturalHeight: number) {
  const maxW = window.innerWidth * 0.92
  const maxH = window.innerHeight - 140
  const ratio = Math.min(maxW / naturalWidth, maxH / naturalHeight, 640 / Math.min(naturalWidth, naturalHeight) * 1.6)
  const width = Math.round(naturalWidth * ratio)
  const height = Math.round(naturalHeight * ratio)
  box.value = { left: (window.innerWidth - width) / 2, top: (window.innerHeight - height) / 2 + 16, width, height }
}

/** The transform that lays the fitted picture over the avatar. */
function originTransform(): string | null {
  const rect = props.origin?.getBoundingClientRect()
  if (!rect || !rect.width || !box.value.width) return null
  const scale = Math.max(rect.width / box.value.width, rect.height / box.value.height)
  const dx = rect.left + rect.width / 2 - (box.value.left + box.value.width / 2)
  const dy = rect.top + rect.height / 2 - (box.value.top + box.value.height / 2)
  return `translate(${dx}px, ${dy}px) scale(${scale})`
}

watch(() => props.src, src => {
  if (src) {
    shown.value = true
    phase.value = 'opening'
    swipe.value = 0
    fromOrigin.value = null
    radius.value = props.origin ? getComputedStyle(props.origin).borderRadius || '35%' : '35%'
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onResize)
  } else if (shown.value) {
    void close()
  }
})

async function onLoaded() {
  const image = picture.value
  if (!image) return
  fit(image.naturalWidth || 1, image.naturalHeight || 1)
  if (reduceMotion()) {
    phase.value = 'open'
    return
  }
  // Placed on the avatar first (no transition while opening), then carried to the middle.
  fromOrigin.value = originTransform()
  await nextTick()
  void image.offsetWidth
  requestAnimationFrame(() => {
    phase.value = 'open'
    fromOrigin.value = null
  })
}

function onResize() {
  const image = picture.value
  if (image?.naturalWidth) fit(image.naturalWidth, image.naturalHeight)
}

async function close() {
  if (!shown.value || phase.value === 'closing') return
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('resize', onResize)
  phase.value = 'closing'
  fromOrigin.value = reduceMotion() ? null : originTransform()
  swipe.value = 0
  await new Promise(resolve => window.setTimeout(resolve, reduceMotion() ? 0 : 260))
  shown.value = false
  await nextTick()
  emit('close')
}

function onKey(event: KeyboardEvent) {
  // Caught first, so the sheet underneath does not close too.
  if (event.key === 'Escape') {
    event.stopImmediatePropagation()
    void close()
  }
}

// A swipe up or down closes it, as on phones.
let startY: number | null = null
function onPointerDown(event: PointerEvent) {
  startY = event.clientY
  picture.value?.setPointerCapture(event.pointerId)
}
function onPointerMove(event: PointerEvent) {
  if (startY === null) return
  swipe.value = event.clientY - startY
}
function onPointerUp() {
  if (startY === null) return
  startY = null
  if (Math.abs(swipe.value) > 110) void close()
  else swipe.value = 0
}

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('resize', onResize)
})
</script>

<style scoped>
@reference "../assets/tailwind.css";

.viewer {
  @apply fixed inset-0 z-[120];
}
.backdrop {
  @apply absolute inset-0 bg-black/90;
  transition: opacity .26s ease;
}
.opening .backdrop {
  animation: viewer-fade .26s ease;
}
@keyframes viewer-fade {
  from { opacity: 0; }
}
.bar {
  @apply absolute top-0 inset-x-0 z-10 flex items-center gap-1 px-4 py-3;
  background: linear-gradient(to bottom, rgb(0 0 0 / .55), transparent);
  transition: opacity .2s ease, transform .25s ease;
}
.opening .bar, .closing .bar {
  @apply opacity-0;
  transform: translateY(-8px);
}
.bar-btn {
  @apply w-10 h-10 grid place-items-center rounded-full text-white/85 hover:text-white hover:bg-white/10 transition;
}
.picture {
  @apply absolute object-cover max-w-none touch-none cursor-grab;
  box-shadow: 0 20px 60px rgb(0 0 0 / .5);
  transform-origin: center;
  transition: transform .3s cubic-bezier(.2, .9, .3, 1), border-radius .3s ease;
}
.opening .picture {
  transition: none;
}
.picture:active {
  @apply cursor-grabbing;
}
.closing .picture {
  transition: transform .26s cubic-bezier(.4, 0, .2, 1), border-radius .26s ease, opacity .26s ease;
}
</style>
