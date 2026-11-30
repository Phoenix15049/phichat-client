<template>
  <div class="auth-page">
    <!-- Soft moving glows in the brand colors behind everything -->
    <div class="auth-glow auth-glow-a" aria-hidden="true"></div>
    <div class="auth-glow auth-glow-b" aria-hidden="true"></div>
    <div class="auth-grid" aria-hidden="true"></div>

    <header class="auth-topbar">
      <div class="flex items-center gap-2.5 lg:invisible">
        <img src="/icons/icon.svg" alt="" class="w-8 h-8 rounded-[30%] shadow-sm" />
        <span class="text-[15px] font-bold text-ink tracking-tight">PhiChat</span>
      </div>
      <div class="flex items-center gap-2">
        <LanguageSwitch />
        <button
          type="button"
          class="auth-theme-btn"
          :title="$t('menu.nightMode')"
          :aria-label="$t('menu.nightMode')"
          :aria-pressed="preferences.isDark"
          @click="preferences.toggleDark()"
        >
          <Transition name="auth-swap" mode="out-in">
            <Moon v-if="!preferences.isDark" key="moon" class="w-[18px] h-[18px]" />
            <Sun v-else key="sun" class="w-[18px] h-[18px]" />
          </Transition>
        </button>
      </div>
    </header>

    <main class="auth-main">
      <!-- Brand side (wide screens): what PhiChat is, with a small living chat -->
      <section class="auth-brand" aria-hidden="true">
        <div class="flex items-center gap-3 auth-rise" style="--d: 0ms">
          <img src="/icons/icon.svg" alt="" class="w-12 h-12 rounded-[30%] shadow-lg shadow-accent/20" />
          <div>
            <div class="text-2xl font-extrabold text-ink tracking-tight">PhiChat</div>
            <div class="text-[13px] text-muted">{{ $t('auth.tagline') }}</div>
          </div>
        </div>

        <div class="auth-demo auth-rise" style="--d: 80ms">
          <div class="auth-demo-row justify-start" style="--n: 0">
            <span class="auth-demo-bubble auth-demo-in">{{ $t('auth.demo.one') }}</span>
          </div>
          <div class="auth-demo-row justify-end" style="--n: 1">
            <span class="auth-demo-bubble auth-demo-out">{{ $t('auth.demo.two') }}</span>
          </div>
          <div class="auth-demo-row justify-start" style="--n: 2">
            <span class="auth-demo-bubble auth-demo-in auth-demo-typing"><i></i><i></i><i></i></span>
          </div>
          <div class="auth-demo-lock">
            <ShieldCheck class="w-4 h-4" />
            <span>{{ $t('auth.demo.encrypted') }}</span>
          </div>
        </div>

        <ul class="space-y-4">
          <li v-for="(feature, i) in features" :key="feature.key" class="flex items-start gap-3 auth-rise" :style="{ '--d': `${160 + i * 70}ms` }">
            <span class="auth-feature-icon"><component :is="feature.icon" class="w-[18px] h-[18px]" /></span>
            <div>
              <div class="text-[14px] font-semibold text-ink">{{ $t(`auth.features.${feature.key}.title`) }}</div>
              <div class="text-[13px] text-muted leading-relaxed">{{ $t(`auth.features.${feature.key}.text`) }}</div>
            </div>
          </li>
        </ul>
      </section>

      <!-- The form card -->
      <section class="auth-card-wrap">
        <div class="auth-card">
          <slot />
        </div>
        <p class="auth-footnote">
          <Lock class="w-3.5 h-3.5 shrink-0" />
          <span>{{ $t('auth.secureNote') }}</span>
        </p>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { Lock, Moon, ShieldCheck, Sun, Users, Zap } from 'lucide-vue-next'
import LanguageSwitch from '../../components/LanguageSwitch.vue'
import { usePreferencesStore } from '../../stores/preferences'

const preferences = usePreferencesStore()

const features = [
  { key: 'e2ee', icon: ShieldCheck },
  { key: 'realtime', icon: Zap },
  { key: 'groups', icon: Users }
]
</script>

<style scoped>
@reference "../../assets/tailwind.css";

.auth-page {
  @apply relative min-h-dvh overflow-hidden bg-canvas flex flex-col;
}

/* ---------- Background ---------- */
.auth-glow {
  @apply absolute rounded-full pointer-events-none;
  filter: blur(80px);
  opacity: .55;
}
.auth-glow-a {
  width: 520px;
  height: 520px;
  top: -160px;
  inset-inline-end: -120px;
  background: color-mix(in srgb, var(--color-accent) 38%, transparent);
  animation: auth-drift-a 18s ease-in-out infinite alternate;
}
.auth-glow-b {
  width: 460px;
  height: 460px;
  bottom: -180px;
  inset-inline-start: -140px;
  background: color-mix(in srgb, #6366f1 30%, transparent);
  animation: auth-drift-b 22s ease-in-out infinite alternate;
}
:global(.dark .auth-glow) { opacity: .35; }
@keyframes auth-drift-a {
  to { transform: translate(-60px, 70px) scale(1.12); }
}
@keyframes auth-drift-b {
  to { transform: translate(70px, -50px) scale(1.08); }
}
/* A faint dot grid that fades out toward the edges. */
.auth-grid {
  @apply absolute inset-0 pointer-events-none;
  background-image: radial-gradient(color-mix(in srgb, var(--color-ink) 9%, transparent) 1px, transparent 1px);
  background-size: 22px 22px;
  mask-image: radial-gradient(70% 60% at 50% 45%, #000 30%, transparent 100%);
}

/* ---------- Top bar ---------- */
.auth-topbar {
  @apply relative z-10 flex items-center justify-between px-5 sm:px-8 pt-5;
}
.auth-theme-btn {
  @apply w-9 h-9 grid place-items-center rounded-full text-muted transition;
  background: color-mix(in srgb, var(--color-surface) 70%, transparent);
  box-shadow: inset 0 0 0 1px var(--color-line);
}
.auth-theme-btn:hover {
  @apply text-ink;
  background: var(--color-surface);
}
.auth-swap-enter-active, .auth-swap-leave-active { transition: transform .22s cubic-bezier(.2, 1.3, .4, 1), opacity .15s ease; }
.auth-swap-enter-from { transform: rotate(-90deg) scale(.5); opacity: 0; }
.auth-swap-leave-to { transform: rotate(90deg) scale(.5); opacity: 0; }

/* ---------- Layout ---------- */
.auth-main {
  @apply relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6
         grid items-center gap-12 lg:grid-cols-[1fr_440px];
}
.auth-brand {
  @apply hidden lg:flex flex-col gap-9 max-w-md;
}
.auth-card-wrap {
  @apply w-full max-w-[440px] mx-auto;
  animation: auth-card-in .55s cubic-bezier(.2, .9, .3, 1) both;
}
@keyframes auth-card-in {
  from { opacity: 0; transform: translateY(18px) scale(.98); }
}
.auth-card {
  @apply relative rounded-[28px] p-6 sm:p-8;
  background: color-mix(in srgb, var(--color-surface) 82%, transparent);
  -webkit-backdrop-filter: blur(24px) saturate(160%);
  backdrop-filter: blur(24px) saturate(160%);
  box-shadow:
    0 24px 60px -20px rgb(0 0 0 / .28),
    inset 0 0 0 1px color-mix(in srgb, var(--color-ink) 8%, transparent);
}
.auth-footnote {
  @apply mt-4 flex items-center justify-center gap-1.5 text-[12px] text-muted text-center px-4;
}

.auth-rise {
  animation: auth-rise .6s cubic-bezier(.2, .9, .3, 1) both;
  animation-delay: var(--d, 0ms);
}
@keyframes auth-rise {
  from { opacity: 0; transform: translateY(14px); }
}

.auth-feature-icon {
  @apply w-9 h-9 shrink-0 grid place-items-center rounded-xl text-accent-strong;
  background: color-mix(in srgb, var(--color-accent) 14%, transparent);
}

/* ---------- The small living chat ---------- */
.auth-demo {
  @apply relative rounded-3xl p-5 space-y-2;
  background: color-mix(in srgb, var(--color-surface) 55%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-ink) 7%, transparent);
}
.auth-demo-row {
  @apply flex;
  animation: auth-demo-pop 9s cubic-bezier(.2, 1.2, .4, 1) infinite both;
  animation-delay: calc(var(--n) * 900ms);
}
/* Each bubble pops in in turn, the conversation holds, then fades and starts over. */
@keyframes auth-demo-pop {
  0% { opacity: 0; transform: translateY(10px) scale(.9); }
  6%, 82% { opacity: 1; transform: none; }
  92%, 100% { opacity: 0; transform: translateY(-4px); }
}
.auth-demo-bubble {
  @apply max-w-[80%] px-3.5 py-2 text-[14px] leading-snug;
  border-radius: 18px;
}
.auth-demo-in {
  @apply bg-bubble-in text-bubble-in-ink shadow-sm;
  border-end-start-radius: 6px;
}
.auth-demo-out {
  @apply bg-bubble-out text-bubble-out-ink shadow-sm;
  border-end-end-radius: 6px;
}
.auth-demo-typing {
  @apply inline-flex items-center gap-1 py-3;
}
.auth-demo-typing i {
  @apply block w-1.5 h-1.5 rounded-full bg-muted;
  animation: auth-typing 1.2s ease-in-out infinite;
}
.auth-demo-typing i:nth-child(2) { animation-delay: .15s; }
.auth-demo-typing i:nth-child(3) { animation-delay: .3s; }
@keyframes auth-typing {
  0%, 60%, 100% { transform: translateY(0); opacity: .45; }
  30% { transform: translateY(-3px); opacity: 1; }
}
.auth-demo-lock {
  @apply absolute -top-3 end-5 inline-flex items-center gap-1.5 rounded-full bg-accent text-white
         text-[12px] font-semibold px-3 py-1 shadow-lg shadow-accent/30;
}

@media (prefers-reduced-motion: reduce) {
  .auth-glow, .auth-demo-row, .auth-demo-typing i, .auth-rise, .auth-card-wrap { animation: none; }
}
</style>
