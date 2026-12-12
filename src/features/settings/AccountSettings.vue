<template>
  <!--
    Your account: the photo (saved as soon as it is cropped), name and bio (saved with the bar that
    slides up once something changed), and the username and phone number to copy.
  -->
  <div class="space-y-4 pb-24">
    <!-- Photo -->
    <section class="hero rise" style="--i: 0">
      <div class="absolute inset-0 overflow-hidden rounded-2xl"><div class="hero-wash" :style="washStyle"></div></div>
      <div class="relative flex flex-col items-center pt-7 pb-5 px-5 text-center">
        <div class="relative">
          <button
            ref="avatarEl"
            type="button"
            class="avatar"
            :class="[photoOpen ? 'invisible' : '', busy ? 'is-busy' : '']"
            :style="!avatarUrl ? { backgroundColor: tint } : {}"
            :aria-label="avatarUrl ? $t('account.viewPhoto') : $t('account.uploadPhoto')"
            @click="avatarUrl ? (photoOpen = true) : pickPhoto()"
          >
            <Transition name="photo-swap" mode="out-in">
              <img v-if="avatarUrl" :key="avatarUrl" :src="avatarUrl" class="w-full h-full object-cover" alt="" />
              <span v-else key="initials" class="text-white text-4xl font-semibold"><span v-ink-center>{{ initials }}</span></span>
            </Transition>
            <!-- Upload progress -->
            <Transition name="fade">
              <span v-if="busy" class="absolute inset-0 grid place-items-center bg-black/45">
                <svg viewBox="0 0 48 48" class="w-14 h-14 -rotate-90" aria-hidden="true">
                  <circle cx="24" cy="24" r="20" fill="none" stroke="white" stroke-opacity=".25" stroke-width="3.5" />
                  <circle
                    cx="24" cy="24" r="20" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round"
                    pathLength="100" stroke-dasharray="100" :stroke-dashoffset="100 - Math.max(6, progress)"
                    class="progress-arc"
                  />
                </svg>
              </span>
            </Transition>
          </button>

          <button
            type="button"
            class="camera"
            :aria-label="$t('account.photoOptions')"
            :aria-expanded="menuOpen"
            :disabled="busy"
            @click.stop="menuOpen = !menuOpen"
          >
            <Camera class="w-[18px] h-[18px]" />
          </button>

          <Transition name="menu">
            <div v-if="menuOpen" ref="menuEl" class="photo-menu glass-panel" role="menu" @keydown.escape.stop="menuOpen = false">
              <button type="button" role="menuitem" class="menu-item" @click="pickPhoto">
                <ImageUp class="w-[18px] h-[18px]" /><span>{{ avatarUrl ? $t('account.changePhoto') : $t('account.uploadPhoto') }}</span>
              </button>
              <button v-if="avatarUrl" type="button" role="menuitem" class="menu-item" @click="menuOpen = false; photoOpen = true">
                <Expand class="w-[18px] h-[18px]" /><span>{{ $t('account.viewPhoto') }}</span>
              </button>
              <button v-if="avatarUrl" type="button" role="menuitem" class="menu-item text-danger" @click="menuOpen = false; confirmRemove = true">
                <Trash2 class="w-[18px] h-[18px]" /><span>{{ $t('account.removePhoto') }}</span>
              </button>
            </div>
          </Transition>
        </div>

        <div class="mt-3 max-w-full text-[20px] leading-7 font-bold text-ink truncate"><bdi>{{ previewName }}</bdi></div>
        <div class="text-[13.5px] text-muted truncate" dir="ltr">@{{ username }}</div>
        <Transition name="fade">
          <p v-if="photoNote" class="mt-2 text-[12.5px]" :class="photoNote.error ? 'text-danger' : 'text-accent'">{{ photoNote.text }}</p>
        </Transition>
      </div>
      <input ref="fileInput" type="file" accept="image/jpeg,image/png,image/webp,image/gif" class="hidden" @change="onFileChosen" />
    </section>

    <!-- Name and bio -->
    <section class="card space-y-4 rise" style="--i: 1">
      <label class="field">
        <span class="field-label">
          <span>{{ $t('settings.displayName') }}</span>
          <span class="count" :class="nameLeft < 10 ? 'count-low' : ''">{{ nameLeft }}</span>
        </span>
        <input
          v-model="displayName"
          class="input w-full"
          dir="auto"
          :maxlength="NAME_MAX"
          :placeholder="$t('settings.displayNamePlaceholder')"
          @keydown.enter.prevent="save"
        />
        <span class="field-hint">{{ $t('account.nameHint') }}</span>
      </label>

      <label class="field">
        <span class="field-label">
          <span>{{ $t('settings.bio') }}</span>
          <span class="count-ring" :class="bioLeft < 30 ? 'count-low' : ''" :title="String(bioLeft)">
            <svg viewBox="0 0 20 20" class="w-5 h-5 -rotate-90" aria-hidden="true">
              <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="2.2" />
              <circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"
                pathLength="100" stroke-dasharray="100" :stroke-dashoffset="100 - (bio.length / BIO_MAX) * 100" class="progress-arc" />
            </svg>
            <span v-if="bioLeft < 30" class="tabular-nums">{{ bioLeft }}</span>
          </span>
        </span>
        <textarea
          ref="bioInput"
          v-model="bio"
          class="input w-full resize-none leading-6"
          rows="3"
          dir="auto"
          :maxlength="BIO_MAX"
          :placeholder="$t('settings.bioPlaceholder')"
          @input="growBio"
        ></textarea>
        <span class="field-hint">{{ $t('account.bioHint') }}</span>
      </label>
    </section>

    <!-- Username and phone -->
    <section class="info-card bg-surface! ring-1 ring-line rise" style="--i: 2">
      <InfoCopyRow v-if="username" :value="'@' + username" :label="$t('info.username')" :icon="AtSign" accent />
      <InfoCopyRow v-if="phoneNumber" :value="phoneNumber" :label="$t('info.mobile')" :icon="Phone" />
    </section>

    <!-- Unsaved changes: slides up from the bottom and stays until saved or discarded. -->
    <Transition name="unsaved">
      <div v-if="dirty || saving" class="unsaved" :class="shake ? 'is-shaking' : ''" role="status">
        <span class="unsaved-dot"></span>
        <span class="flex-1 min-w-0 text-[13.5px] font-medium text-ink truncate">{{ $t('account.unsaved') }}</span>
        <button type="button" class="btn-ghost px-3 py-1.5 text-[13.5px]" :disabled="saving" @click="discard">{{ $t('account.discard') }}</button>
        <button type="button" class="btn-primary px-4 py-1.5 text-[13.5px] gap-1.5" :disabled="saving || !dirty" @click="save">
          <Loader2 v-if="saving" class="w-4 h-4 animate-spin" />
          <span>{{ saving ? $t('common.saving') : $t('common.save') }}</span>
        </button>
      </div>
    </Transition>

    <Transition name="unsaved">
      <div v-if="!dirty && !saving && savedNote" class="unsaved saved-note" role="status">
        <span class="w-6 h-6 grid place-items-center rounded-full bg-accent text-white">
          <svg viewBox="0 0 24 24" class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path class="draw-check" d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
          </svg>
        </span>
        <span class="flex-1 text-[13.5px] font-medium text-ink">{{ $t('account.saved') }}</span>
      </div>
    </Transition>

    <p v-if="saveError" class="text-sm text-danger text-center">{{ saveError }}</p>

    <AvatarCropper :file="cropFile" @cancel="cropFile = null" @done="uploadCropped" />
    <AvatarViewer :src="photoOpen ? avatarUrl || null : null" :origin="avatarEl" :name="previewName" @close="photoOpen = false" />
    <ConfirmDialog
      :open="confirmRemove"
      :title="$t('account.removePhoto')"
      :message="$t('account.removePhotoConfirm')"
      :confirm-label="$t('common.remove')"
      danger
      :busy="busy"
      @cancel="confirmRemove = false"
      @confirm="removePhoto"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { AtSign, Camera, Expand, ImageUp, Loader2, Phone, Trash2 } from 'lucide-vue-next'
import { getErrorMessage, getMeProfile, updateMyProfile, uploadAvatar } from '../../services/api'
import { useSessionStore } from '../../stores/session'
import { colorFromString, initialsOf } from '../../utils/avatar'
import { t } from '../../i18n'
import AvatarCropper from '../../components/AvatarCropper.vue'
import AvatarViewer from '../../components/AvatarViewer.vue'
import ConfirmDialog from '../../components/ConfirmDialog.vue'
import InfoCopyRow from '../info/InfoCopyRow.vue'

const NAME_MAX = 64
const BIO_MAX = 300

const session = useSessionStore()

const displayName = ref('')
const bio = ref('')
const username = ref('')
const phoneNumber = ref('')
const avatarUrl = ref('')
/** What the server has: the name and bio fields are compared with it. */
const savedValues = ref({ displayName: '', bio: '' })

const saving = ref(false)
const saveError = ref<string | null>(null)
const savedNote = ref(false)
const shake = ref(false)

const busy = ref(false)
const progress = ref(0)
const photoNote = ref<{ text: string; error?: boolean } | null>(null)
const menuOpen = ref(false)
const photoOpen = ref(false)
const confirmRemove = ref(false)
const cropFile = ref<File | null>(null)

const fileInput = ref<HTMLInputElement | null>(null)
const bioInput = ref<HTMLTextAreaElement | null>(null)
const avatarEl = ref<HTMLElement | null>(null)
const menuEl = ref<HTMLElement | null>(null)

/** The photo menu closes on a click anywhere else. */
function onOutside(event: PointerEvent) {
  const target = event.target as Element
  // The camera button toggles the menu itself.
  if (menuOpen.value && !menuEl.value?.contains(target) && !target.closest?.('.camera')) menuOpen.value = false
}

const dirty = computed(() =>
  displayName.value.trim() !== savedValues.value.displayName || bio.value.trim() !== savedValues.value.bio)

const previewName = computed(() => displayName.value.trim() || '@' + username.value)
const initials = computed(() => initialsOf(displayName.value.trim() || username.value || 'U'))
// The same color the menu and chats use (it comes from the saved name).
const tint = computed(() => colorFromString(savedValues.value.displayName || username.value || 'U'))
const nameLeft = computed(() => NAME_MAX - displayName.value.length)
const bioLeft = computed(() => BIO_MAX - bio.value.length)

const washStyle = computed(() => avatarUrl.value
  ? { backgroundImage: `url("${avatarUrl.value}")` }
  : { background: `radial-gradient(90% 120% at 50% 0%, ${tint.value}, transparent)` })

function apply(me: { displayName?: string | null; bio?: string | null; username?: string; phoneNumber?: string | null; avatarUrl?: string | null }) {
  displayName.value = me.displayName ?? ''
  bio.value = me.bio ?? ''
  username.value = (me.username ?? '').replace(/^@/, '')
  phoneNumber.value = me.phoneNumber ?? ''
  avatarUrl.value = me.avatarUrl ?? ''
  savedValues.value = { displayName: displayName.value.trim(), bio: bio.value.trim() }
}

onMounted(async () => {
  if (session.me) apply(session.me)
  await nextTick()
  growBio()
  try {
    const me = await getMeProfile()
    // Typing may have started while this was loading: keep it.
    if (!dirty.value) apply(me)
    else {
      username.value = (me.username ?? '').replace(/^@/, '')
      phoneNumber.value = me.phoneNumber ?? ''
      avatarUrl.value = me.avatarUrl ?? ''
    }
    await nextTick()
    growBio()
  } catch {}
  window.addEventListener('keydown', onKey)
  window.addEventListener('pointerdown', onOutside, true)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('pointerdown', onOutside, true)
  if (noteTimer !== null) window.clearTimeout(noteTimer)
  if (savedTimer !== null) window.clearTimeout(savedTimer)
})

function onKey(event: KeyboardEvent) {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && dirty.value) {
    event.preventDefault()
    void save()
  }
}

function growBio() {
  const el = bioInput.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = Math.min(220, Math.max(84, el.scrollHeight + 2)) + 'px'
}

let savedTimer: number | null = null

async function save() {
  if (!dirty.value || saving.value) return
  saving.value = true
  saveError.value = null
  try {
    const profile = { displayName: displayName.value.trim(), bio: bio.value.trim(), avatarUrl: avatarUrl.value }
    await updateMyProfile(profile)
    savedValues.value = { displayName: profile.displayName, bio: profile.bio }
    displayName.value = profile.displayName
    bio.value = profile.bio
    session.updateMe({ displayName: profile.displayName || undefined, bio: profile.bio || undefined })

    savedNote.value = true
    if (savedTimer !== null) window.clearTimeout(savedTimer)
    savedTimer = window.setTimeout(() => { savedNote.value = false }, 1800)
  } catch (error) {
    saveError.value = getErrorMessage(error, t('settings.saveFailed'))
    attention()
  } finally {
    saving.value = false
  }
}

function discard() {
  displayName.value = savedValues.value.displayName
  bio.value = savedValues.value.bio
  saveError.value = null
  void nextTick(growBio)
}

/** Shakes the bar: the user tried to leave with changes not saved. */
function attention() {
  shake.value = false
  requestAnimationFrame(() => {
    shake.value = true
    window.setTimeout(() => { shake.value = false }, 500)
  })
}

// ---------- photo ----------

let noteTimer: number | null = null

function note(text: string, error = false) {
  photoNote.value = { text, error }
  if (noteTimer !== null) window.clearTimeout(noteTimer)
  noteTimer = window.setTimeout(() => { photoNote.value = null }, 2600)
}

function pickPhoto() {
  menuOpen.value = false
  fileInput.value?.click()
}

function onFileChosen(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  input.value = ''
  if (file) cropFile.value = file
}

/** The photo is saved on its own, with the name and bio the server already has (unsaved edits stay unsaved). */
async function savePhoto(url: string) {
  await updateMyProfile({ displayName: savedValues.value.displayName, bio: savedValues.value.bio, avatarUrl: url })
  avatarUrl.value = url
  session.updateMe({ avatarUrl: url || undefined })
}

async function uploadCropped(blob: Blob) {
  cropFile.value = null
  busy.value = true
  progress.value = 0
  try {
    const form = new FormData()
    form.append('file', new File([blob], 'avatar.jpg', { type: 'image/jpeg' }))
    const url = await uploadAvatar(form, value => { progress.value = value })
    progress.value = 100
    await savePhoto(url)
    note(t('account.photoSaved'))
  } catch (error) {
    note(getErrorMessage(error, t('account.photoFailed')), true)
  } finally {
    busy.value = false
  }
}

async function removePhoto() {
  busy.value = true
  progress.value = 100
  try {
    await savePhoto('')
    confirmRemove.value = false
    note(t('account.photoRemoved'))
  } catch (error) {
    note(getErrorMessage(error, t('account.photoFailed')), true)
  } finally {
    busy.value = false
  }
}

defineExpose({ dirty, save, discard, attention })
</script>

<style scoped>
@reference "../../assets/tailwind.css";

.card {
  @apply rounded-2xl bg-surface ring-1 ring-line p-4 sm:p-5;
}
.hero {
  /* Above the cards below it, so the photo menu can open over them. */
  @apply relative z-10 rounded-2xl bg-surface ring-1 ring-line;
}
.hero-wash {
  @apply absolute inset-0 bg-cover bg-center opacity-40;
  filter: blur(34px) saturate(150%);
  transform: scale(1.4);
  transition: background-image .4s ease;
}
.hero-wash::after {
  content: '';
  @apply absolute inset-0;
  background: linear-gradient(to bottom, transparent 20%, var(--color-surface));
}
.avatar {
  @apply relative w-[112px] h-[112px] rounded-[35%] overflow-hidden grid place-items-center cursor-pointer;
  box-shadow: 0 10px 28px rgb(0 0 0 / .22), 0 0 0 3px color-mix(in srgb, var(--color-surface) 70%, transparent);
  transition: transform .25s cubic-bezier(.34, 1.56, .64, 1);
}
.avatar:hover:not(.is-busy) {
  transform: scale(1.04);
}
.avatar:active:not(.is-busy) {
  transform: scale(.97);
}
.camera {
  @apply absolute z-10 -bottom-1 -end-1 w-10 h-10 grid place-items-center rounded-full bg-accent text-white
         transition-transform duration-200 hover:scale-110 active:scale-95 disabled:opacity-60;
  box-shadow: 0 4px 12px rgb(0 0 0 / .25), 0 0 0 3px var(--color-surface);
}
.photo-menu {
  @apply absolute z-10 top-full mt-2 start-1/2 w-56 rounded-2xl p-1.5 shadow-xl ring-1 ring-line;
  translate: calc(-50% * var(--dir)) 0;
  transform-origin: top center;
}
.menu-item {
  @apply w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] text-ink text-start hover:bg-ink/5 transition;
}
.menu-item.text-danger {
  @apply text-danger hover:bg-danger/10;
}
.menu-enter-active { transition: opacity .16s ease, transform .22s cubic-bezier(.34, 1.4, .64, 1); }
.menu-leave-active { transition: opacity .12s ease, transform .12s ease; }
.menu-enter-from, .menu-leave-to { opacity: 0; transform: scale(.9) translateY(-6px); }

.photo-swap-enter-active { transition: opacity .3s ease, transform .35s cubic-bezier(.2, .9, .3, 1); }
.photo-swap-leave-active { transition: opacity .15s ease; }
.photo-swap-enter-from { opacity: 0; transform: scale(1.12); }
.photo-swap-leave-to { opacity: 0; }

.fade-enter-active, .fade-leave-active { transition: opacity .2s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.progress-arc {
  transition: stroke-dashoffset .3s ease;
}

.field {
  @apply block space-y-1.5;
}
.field-label {
  @apply flex items-center justify-between text-sm text-muted;
}
.field-hint {
  @apply block text-xs text-muted/80;
}
.count {
  @apply text-xs tabular-nums transition-colors;
}
.count-ring {
  @apply inline-flex items-center gap-1 text-xs text-accent transition-colors;
}
.count-low {
  @apply text-danger;
}

.unsaved {
  @apply sticky bottom-4 z-20 mx-auto flex items-center gap-2 rounded-2xl ps-4 pe-2 py-2 shadow-xl ring-1 ring-line;
  background: color-mix(in srgb, var(--color-surface) 94%, transparent);
  -webkit-backdrop-filter: blur(14px);
  backdrop-filter: blur(14px);
}
.saved-note {
  @apply pe-4;
}
.unsaved-dot {
  @apply w-2 h-2 shrink-0 rounded-full bg-amber-400;
  animation: unsaved-pulse 1.6s ease-in-out infinite;
}
@keyframes unsaved-pulse {
  50% { box-shadow: 0 0 0 5px rgb(251 191 36 / .2); }
}
.is-shaking {
  animation: unsaved-shake .45s cubic-bezier(.36, .07, .19, .97);
  @apply ring-2 ring-amber-400/70;
}
@keyframes unsaved-shake {
  10%, 90% { transform: translateX(-2px); }
  20%, 80% { transform: translateX(4px); }
  30%, 50%, 70% { transform: translateX(-7px); }
  40%, 60% { transform: translateX(7px); }
}
.unsaved-enter-active { transition: opacity .2s ease, transform .35s cubic-bezier(.34, 1.4, .64, 1); }
.unsaved-leave-active { transition: opacity .15s ease, transform .2s ease; position: absolute; inset-inline: 0; }
.unsaved-enter-from, .unsaved-leave-to { opacity: 0; transform: translateY(24px) scale(.96); }

.rise {
  animation: account-rise .42s cubic-bezier(.2, .9, .3, 1) both;
  animation-delay: calc(var(--i) * 55ms);
}
@keyframes account-rise {
  from { opacity: 0; transform: translateY(10px); }
}

@media (prefers-reduced-motion: reduce) {
  .rise, .unsaved-dot, .is-shaking { animation: none; }
  .avatar, .hero-wash, .progress-arc { transition: none; }
}
</style>
