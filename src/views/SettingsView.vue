<template>
  <div
    class="settings h-full flex bg-surface text-ink overflow-hidden"
    :class="inModal ? '' : 'h-[100dvh]'"
  >
    <!-- Section list (sidebar on wide screens, its own page on phones) -->
    <nav
      v-show="!narrow || !active"
      class="flex flex-col shrink-0 border-line bg-surface"
      :class="narrow ? 'w-full' : 'w-[260px] border-e'"
    >
      <div class="h-14 shrink-0 flex items-center gap-1 px-2">
        <button v-if="!inModal" type="button" class="icon-btn" :aria-label="$t('common.back')" @click="goBack">
          <ArrowLeft class="w-5 h-5 rtl:rotate-180" />
        </button>
        <h2 class="flex-1 px-2 text-lg font-semibold">{{ $t('settings.title') }}</h2>
        <button v-if="inModal && narrow" type="button" class="icon-btn" :aria-label="$t('common.close')" @click="requestClose">
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- Who is signed in -->
      <div class="mx-3 mb-2 flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
        <div class="w-11 h-11 rounded-[35%] overflow-hidden grid place-items-center shrink-0" :style="!me?.avatarUrl ? { backgroundColor: avatarColor } : {}">
          <img v-if="me?.avatarUrl" :src="me.avatarUrl" class="w-full h-full object-cover" alt="" />
          <span v-else class="text-white font-semibold"><span v-ink-center>{{ initials }}</span></span>
        </div>
        <div class="min-w-0">
          <div class="font-semibold truncate"><bdi>{{ me?.displayName || '@' + username }}</bdi></div>
          <div class="text-xs text-muted truncate" dir="ltr">@{{ username }}</div>
        </div>
      </div>

      <div class="flex-1 overflow-y-auto px-2 pb-2">
        <button
          v-for="section in sections"
          :key="section.key"
          type="button"
          class="nav-item"
          :class="!narrow && active === section.key ? 'nav-item-on' : ''"
          @click="go(section.key)"
        >
          <span class="nav-icon" :style="{ backgroundColor: section.color }">
            <component :is="section.icon" class="w-4 h-4" />
          </span>
          <span class="flex-1 min-w-0">
            <span class="block text-[14px] font-medium">{{ $t(`settings.sections.${section.key}`) }}</span>
            <span class="block text-xs text-muted truncate">{{ $t(`settings.sections.${section.key}Hint`) }}</span>
          </span>
          <ChevronRight v-if="narrow" class="w-4 h-4 text-muted rtl:rotate-180" />
        </button>
      </div>

      <div class="p-2 border-t border-line">
        <button type="button" class="nav-item text-danger" @click="openLogout = true">
          <span class="nav-icon bg-danger"><LogOut class="w-4 h-4 rtl:-scale-x-100" /></span>
          <span class="text-[14px] font-medium">{{ $t('settings.logout') }}</span>
        </button>
      </div>
    </nav>

    <!-- Section content -->
    <main v-if="active" class="flex-1 min-w-0 flex flex-col bg-canvas">
      <header class="h-14 shrink-0 flex items-center gap-1 px-2 bg-surface border-b border-line">
        <button v-if="narrow" type="button" class="icon-btn" :aria-label="$t('common.back')" @click="go(null)">
          <ArrowLeft class="w-5 h-5 rtl:rotate-180" />
        </button>
        <h2 class="section-title flex-1 px-2 text-[16px] font-semibold">
          <Transition name="roll"><span :key="active">{{ $t(`settings.sections.${active}`) }}</span></Transition>
        </h2>
        <button v-if="inModal" type="button" class="icon-btn" :aria-label="$t('common.close')" @click="requestClose">
          <X class="w-5 h-5" />
        </button>
      </header>

      <div class="flex-1 overflow-y-auto">
        <div class="max-w-xl mx-auto p-4 sm:p-6">
          <Transition name="section" mode="out-in">
          <div :key="active">
          <AccountSettings v-if="active === 'account'" ref="account" />

          <div v-else-if="active === 'appearance'" class="card">
            <AppearanceSettings />
          </div>

          <div v-else-if="active === 'general'" class="card">
            <GeneralSettings />
          </div>

          <div v-else-if="active === 'reactions'" class="card">
            <ReactionSettings />
          </div>

          <div v-else-if="active === 'notifications'" class="card">
            <NotificationSettings />
          </div>

          <div v-else-if="active === 'privacy'" class="space-y-4">
            <div class="card"><PrivacySettings /></div>
            <div class="card"><E2eeSettings /></div>
            <div class="card"><BlockedUsersSettings /></div>
          </div>

          <div v-else-if="active === 'devices'" class="card">
            <SessionsSettings />
          </div>
          </div>
          </Transition>
        </div>
      </div>
    </main>

    <!-- Leaving the account section with changes not saved -->
    <Teleport to="body">
      <Transition name="leave">
        <div v-if="pendingLeave" class="fixed inset-0 z-[95]" role="alertdialog" aria-modal="true">
          <div class="absolute inset-0 bg-overlay" @click="pendingLeave = null"></div>
          <div class="leave-box">
            <div class="flex items-start gap-3 mb-4">
              <span class="w-10 h-10 shrink-0 grid place-items-center rounded-[35%] bg-amber-400/15 text-amber-500"><TriangleAlert class="w-5 h-5" /></span>
              <div>
                <div class="text-lg font-semibold text-ink">{{ $t('account.leaveTitle') }}</div>
                <p class="text-sm text-muted leading-6 mt-1">{{ $t('account.leaveMessage') }}</p>
              </div>
            </div>
            <div class="flex items-center justify-end gap-2">
              <button type="button" class="btn-ghost px-4 py-2" @click="pendingLeave = null">{{ $t('common.cancel') }}</button>
              <button type="button" class="btn-ghost px-4 py-2 text-danger" @click="leave(false)">{{ $t('account.discard') }}</button>
              <button type="button" class="btn-primary px-4 py-2" @click="leave(true)">{{ $t('common.save') }}</button>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Confirm logout -->
    <Teleport to="body">
      <Transition name="leave">
      <div v-if="openLogout" class="fixed inset-0 z-[90]">
        <div class="absolute inset-0 bg-overlay" @click="openLogout = false"></div>
        <div class="leave-box">
          <div class="text-lg font-semibold text-ink mb-2">{{ $t('settings.logout') }}</div>
          <p class="text-sm text-muted mb-5">{{ $t('settings.logoutConfirm') }}</p>
          <div class="flex items-center justify-end gap-2">
            <button class="btn-ghost px-4 py-2" @click="openLogout = false">{{ $t('common.cancel') }}</button>
            <button class="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 bg-danger text-white font-medium hover:brightness-110" @click="doLogout">
              <LogOut class="w-4 h-4 rtl:-scale-x-100" /> <span>{{ $t('settings.logout') }}</span>
            </button>
          </div>
        </div>
      </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import {
  ArrowLeft, Bell, ChevronRight, LogOut, MonitorSmartphone, Palette, ShieldCheck, SlidersHorizontal,
  SmilePlus, TriangleAlert, UserRound, X
} from 'lucide-vue-next'
import { colorFromString, initialsOf } from '../utils/avatar'
import { logout } from '../services/api'
import { disconnectFromChatHub } from '../services/signalr'
import { useSessionStore } from '../stores/session'
import { useE2eeStore } from '../stores/e2ee'
import E2eeSettings from '../features/e2ee/E2eeSettings.vue'
import AppearanceSettings from '../features/settings/AppearanceSettings.vue'
import AccountSettings from '../features/settings/AccountSettings.vue'
import GeneralSettings from '../features/settings/GeneralSettings.vue'
import BlockedUsersSettings from '../features/settings/BlockedUsersSettings.vue'
import NotificationSettings from '../features/settings/NotificationSettings.vue'
import PrivacySettings from '../features/settings/PrivacySettings.vue'
import SessionsSettings from '../features/settings/SessionsSettings.vue'
import ReactionSettings from '../features/settings/ReactionSettings.vue'
import { t } from '../i18n'

type SectionKey = 'account' | 'appearance' | 'general' | 'reactions' | 'notifications' | 'privacy' | 'devices'

const props = withDefaults(defineProps<{
  inModal?: boolean
  /** Opens straight at this section (from the profile's shortcuts). */
  section?: SectionKey | null
}>(), { inModal: false, section: null })
const emit = defineEmits<{ (e: 'close'): void }>()

const sections: Array<{ key: SectionKey; icon: typeof Palette; color: string }> = [
  { key: 'account', icon: UserRound, color: '#3b82f6' },
  { key: 'appearance', icon: Palette, color: '#a855f7' },
  { key: 'general', icon: SlidersHorizontal, color: '#f59e0b' },
  { key: 'reactions', icon: SmilePlus, color: '#ec4899' },
  { key: 'notifications', icon: Bell, color: '#ef4444' },
  { key: 'privacy', icon: ShieldCheck, color: '#11bfae' },
  { key: 'devices', icon: MonitorSmartphone, color: '#6366f1' }
]

const router = useRouter()
const e2ee = useE2eeStore()
const session = useSessionStore()

// Phones show the section list first; wider screens open the first section next to it.
const narrowQuery = window.matchMedia('(max-width: 640px)')
const narrow = ref(narrowQuery.matches)
const onNarrowChange = (event: MediaQueryListEvent) => { narrow.value = event.matches }
narrowQuery.addEventListener('change', onNarrowChange)
onBeforeUnmount(() => narrowQuery.removeEventListener('change', onNarrowChange))

const active = ref<SectionKey | null>(props.section ?? (narrow.value ? null : 'account'))

const me = computed(() => session.me)
const username = computed(() => (session.me?.username ?? '').replace(/^@/, ''))
const openLogout = ref(false)

const initials = computed(() => initialsOf(session.me?.displayName || username.value || 'U'))
const avatarColor = computed(() => colorFromString(session.me?.displayName || username.value || 'U'))

onMounted(() => { if (!session.me) void session.loadMe().catch(() => {}) })

// ---------- unsaved account changes ----------

const account = ref<InstanceType<typeof AccountSettings> | null>(null)
/** What the user was doing when asked about unsaved changes; done once they answer. */
const pendingLeave = ref<(() => void) | null>(null)

const hasUnsaved = () => active.value === 'account' && !!account.value?.dirty

/** Runs `action` now, or after the user decides about the account changes not saved yet. */
function guard(action: () => void): boolean {
  if (!hasUnsaved()) {
    action()
    return true
  }
  account.value?.attention()
  pendingLeave.value = action
  return false
}

function go(section: SectionKey | null) {
  if (section === active.value) return
  guard(() => { active.value = section })
}

/** Closing the settings (the close button here, or the sheet's own: Escape, a click outside). */
function requestClose(): boolean {
  if (pendingLeave.value) return false
  return guard(() => emit('close'))
}

async function leave(saveFirst: boolean) {
  const action = pendingLeave.value
  if (!action) return
  if (saveFirst) {
    await account.value?.save()
    if (account.value?.dirty) {
      pendingLeave.value = null
      return
    }
  } else {
    account.value?.discard()
  }
  pendingLeave.value = null
  action()
}

function onBeforeUnload(event: BeforeUnloadEvent) {
  if (!hasUnsaved()) return
  event.preventDefault()
  event.returnValue = ''
}
window.addEventListener('beforeunload', onBeforeUnload)
onBeforeUnmount(() => window.removeEventListener('beforeunload', onBeforeUnload))

onBeforeRouteLeave(() => {
  if (!hasUnsaved()) return true
  account.value?.attention()
  return window.confirm(t('account.leaveMessage'))
})

defineExpose({ requestClose })

function goBack() {
  if (window.history.length > 1) router.back()
  else void router.push('/chat')
}

async function doLogout() {
  openLogout.value = false
  try { await disconnectFromChatHub() } catch {}
  // Revokes the refresh token on the server, then clears local auth data.
  await logout()
  session.reset()
  e2ee.resetState()
  await router.replace('/login')
}
</script>

<style scoped>
@reference "../assets/tailwind.css";

.card {
  @apply rounded-2xl bg-surface ring-1 ring-line p-4 sm:p-5;
}
.nav-item {
  @apply w-full flex items-center gap-3 rounded-xl px-2.5 py-2 text-start hover:bg-surface-2 transition;
}
.nav-item-on {
  @apply bg-accent-soft hover:bg-accent-soft;
}
.nav-icon {
  @apply w-8 h-8 shrink-0 rounded-lg grid place-items-center text-white;
}

.section-title {
  @apply relative h-6 overflow-hidden;
}
.section-title > span {
  @apply absolute inset-x-2 top-0 truncate leading-6;
}
/* Sections slide in from the side the list is on. */
.section-enter-active { transition: opacity .18s ease, transform .24s cubic-bezier(.2, .9, .3, 1); }
.section-leave-active { transition: opacity .1s ease; }
.section-enter-from { opacity: 0; transform: translateX(calc(14px * var(--dir))); }
.section-leave-to { opacity: 0; }

.leave-box {
  @apply absolute left-1/2 top-1/2 w-[420px] max-w-[92vw] rounded-2xl bg-surface shadow-2xl ring-1 ring-line p-5;
  translate: -50% -50%;
}
.leave-enter-active { transition: opacity .16s ease; }
.leave-leave-active { transition: opacity .12s ease; }
.leave-enter-from, .leave-leave-to { opacity: 0; }
.leave-enter-active .leave-box { transition: transform .26s cubic-bezier(.34, 1.4, .64, 1); }
.leave-enter-from .leave-box { transform: scale(.94); }

@media (prefers-reduced-motion: reduce) {
  .section-enter-active, .leave-enter-active .leave-box { transition: opacity .12s ease; }
  .section-enter-from, .leave-enter-from .leave-box { transform: none; }
}
</style>
