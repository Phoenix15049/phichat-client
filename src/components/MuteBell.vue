<template>
  <!--
    A bell that a slash draws across when muted, and that rings when the sound comes back.
    The slash also cuts a gap through the bell (the mask), like a real "off" icon.
  -->
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    class="mute-bell"
    :class="[muted ? 'is-muted' : 'is-on', ringing ? 'is-ringing' : '']"
    aria-hidden="true"
  >
    <defs>
      <mask :id="maskId" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
        <rect x="0" y="0" width="24" height="24" fill="white" />
        <path class="mute-bell-slash" d="m2 2 20 20" stroke="black" stroke-width="5.5" pathLength="1" />
      </mask>
    </defs>
    <g :mask="`url(#${maskId})`">
      <g class="mute-bell-body">
        <path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326" />
        <path class="mute-bell-clapper" d="M10.268 21a2 2 0 0 0 3.464 0" />
      </g>
    </g>
    <path class="mute-bell-slash" d="m2 2 20 20" pathLength="1" />
  </svg>
</template>

<script setup lang="ts">
import { ref, useId, watch } from 'vue'

const props = defineProps<{ muted?: boolean }>()

const maskId = `mute-bell-${useId()}`

// Rings only when the user turns the sound back on, not when the icon first shows.
const ringing = ref(false)
let timer: number | null = null

watch(() => props.muted, (muted, was) => {
  if (muted || !was) return
  ringing.value = false
  if (timer !== null) window.clearTimeout(timer)
  requestAnimationFrame(() => {
    ringing.value = true
    timer = window.setTimeout(() => { ringing.value = false }, 700)
  })
})
</script>

<style scoped>
.mute-bell {
  overflow: visible;
}
.mute-bell-slash {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  /* Hidden once drawn back, so a round cap never leaves a dot behind. */
  opacity: 0;
  transition: stroke-dashoffset .32s cubic-bezier(.65, 0, .35, 1), opacity 0s .32s;
}
.is-muted .mute-bell-slash {
  stroke-dashoffset: 0;
  opacity: 1;
  transition: stroke-dashoffset .32s cubic-bezier(.65, 0, .35, 1), opacity 0s;
}
.mute-bell-body {
  transform-box: view-box;
  transform-origin: 12px 2.5px;
  transition: transform .32s cubic-bezier(.34, 1.56, .64, 1);
}
/* Muting nudges the bell down a touch, as if pressed. */
.is-muted .mute-bell-body {
  transform: scale(.94);
}
.is-ringing .mute-bell-body {
  animation: mute-bell-ring .7s cubic-bezier(.36, .07, .19, .97);
}
.is-ringing .mute-bell-clapper {
  transform-box: view-box;
  transform-origin: 12px 17px;
  animation: mute-bell-clap .7s cubic-bezier(.36, .07, .19, .97);
}
@keyframes mute-bell-ring {
  0% { transform: rotate(0); }
  15% { transform: rotate(16deg); }
  32% { transform: rotate(-13deg); }
  48% { transform: rotate(9deg); }
  64% { transform: rotate(-5deg); }
  80% { transform: rotate(2deg); }
  100% { transform: rotate(0); }
}
@keyframes mute-bell-clap {
  0% { transform: translateX(0); }
  15% { transform: translateX(-1.6px); }
  32% { transform: translateX(1.4px); }
  48% { transform: translateX(-.9px); }
  64% { transform: translateX(.5px); }
  100% { transform: translateX(0); }
}
@media (prefers-reduced-motion: reduce) {
  .mute-bell-slash, .mute-bell-body { transition: none; }
  .is-ringing .mute-bell-body, .is-ringing .mute-bell-clapper { animation: none; }
}
</style>
