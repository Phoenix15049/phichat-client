<template>
  <!-- Your own profile: the same sheet as anyone else's, with what you can do about yours. -->
  <InfoSheet
    :open="open"
    :name="name"
    :status="$t('chat.online')"
    online
    :avatar-url="me?.avatarUrl"
    :color-key="me?.displayName || me?.username || 'U'"
    @close="$emit('close')"
  >
    <template #avatar>
      <button type="button" class="photo-btn" :title="$t('profile.changePhoto')" :aria-label="$t('profile.changePhoto')" @click="$emit('edit')">
        <Camera class="w-4 h-4" />
      </button>
    </template>

    <div class="flex gap-2 rise" style="--i: 0">
      <button type="button" class="info-tile" @click="$emit('edit')">
        <Pencil class="w-5 h-5 tile-icon" /><span>{{ $t('profile.editShort') }}</span>
      </button>
      <button type="button" class="info-tile" @click="$emit('saved')">
        <Bookmark class="w-5 h-5 tile-icon" /><span>{{ $t('menu.savedMessages') }}</span>
      </button>
      <button type="button" class="info-tile" @click="$emit('settings', null)">
        <Settings class="w-5 h-5 tile-icon tile-spin" /><span>{{ $t('menu.settings') }}</span>
      </button>
    </div>

    <section class="info-card rise" style="--i: 1">
      <InfoCopyRow v-if="me?.phoneNumber" :value="me.phoneNumber" :label="$t('info.mobile')" :icon="Phone" />

      <div v-if="me?.bio" class="px-4 py-2.5">
        <div class="text-[14.5px] text-ink whitespace-pre-wrap break-words" dir="auto">{{ me.bio }}</div>
        <div class="text-[12.5px] text-muted">{{ $t('info.bio') }}</div>
      </div>
      <button v-else type="button" class="info-row" @click="$emit('edit')">
        <span class="flex-1 min-w-0">
          <span class="block text-[14.5px] text-accent">{{ $t('profile.addBio') }}</span>
          <span class="block text-[12.5px] text-muted">{{ $t('profile.addBioHint') }}</span>
        </span>
        <PenLine class="w-[18px] h-[18px] text-muted" />
      </button>

      <InfoCopyRow v-if="username" :value="'@' + username" :label="$t('info.username')" :icon="AtSign" accent />
      <button v-else type="button" class="info-row" @click="$emit('edit')">
        <span class="flex-1 text-[14.5px] text-accent">{{ $t('profile.noUsername') }}</span>
        <AtSign class="w-[18px] h-[18px] text-muted" />
      </button>
    </section>

    <section class="info-card rise" style="--i: 2">
      <button
        v-for="item in shortcuts"
        :key="item.key"
        type="button"
        class="info-row shortcut"
        @click="$emit('settings', item.key)"
      >
        <span class="info-chip text-white" :style="{ backgroundColor: item.color }"><component :is="item.icon" class="w-[18px] h-[18px]" /></span>
        <span class="flex-1 min-w-0">
          <span class="block text-[14.5px] text-ink truncate">{{ $t(`settings.sections.${item.key}`) }}</span>
          <span class="block text-[12.5px] text-muted truncate">{{ $t(`settings.sections.${item.key}Hint`) }}</span>
        </span>
        <ChevronRight class="chev w-4 h-4 text-muted rtl:rotate-180" />
      </button>
    </section>

    <p class="px-4 text-[12.5px] leading-5 text-muted rise" style="--i: 3">{{ $t('profile.hint') }}</p>
  </InfoSheet>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  AtSign, Bell, Bookmark, Camera, ChevronRight, MonitorSmartphone, Palette, PenLine, Pencil, Phone, Settings, ShieldCheck
} from 'lucide-vue-next'
import InfoSheet from '../features/info/InfoSheet.vue'
import InfoCopyRow from '../features/info/InfoCopyRow.vue'
import type { ChatUser } from '../types/chat'

export type SettingsShortcut = 'account' | 'appearance' | 'notifications' | 'privacy' | 'devices'

const props = defineProps<{
  open: boolean
  me?: Partial<ChatUser> | null
}>()

defineEmits<{
  (e: 'close' | 'edit' | 'saved'): void
  (e: 'settings', section: SettingsShortcut | null): void
}>()

const username = computed(() => (props.me?.username ?? '').replace(/^@/, ''))
const name = computed(() => props.me?.displayName || (username.value ? '@' + username.value : ''))

// The same colors as the settings list they open.
const shortcuts: Array<{ key: SettingsShortcut; icon: typeof Bell; color: string }> = [
  { key: 'appearance', icon: Palette, color: '#a855f7' },
  { key: 'notifications', icon: Bell, color: '#ef4444' },
  { key: 'privacy', icon: ShieldCheck, color: '#11bfae' },
  { key: 'devices', icon: MonitorSmartphone, color: '#6366f1' }
]
</script>

<style scoped>
@reference "../assets/tailwind.css";

.photo-btn {
  @apply absolute -bottom-1 -end-1 w-9 h-9 grid place-items-center rounded-full bg-accent text-white
         transition-transform duration-200 hover:scale-110 active:scale-95;
  box-shadow: 0 4px 12px rgb(0 0 0 / .25), 0 0 0 3px var(--color-surface);
}

/* Tile icons answer the pointer: a small lift, and the gear turns. */
.tile-icon {
  transition: transform .35s cubic-bezier(.34, 1.56, .64, 1);
}
.info-tile:hover .tile-icon {
  transform: translateY(-2px);
}
.info-tile:hover .tile-spin {
  transform: rotate(60deg);
}

.shortcut .info-chip {
  transition: transform .3s cubic-bezier(.34, 1.56, .64, 1);
}
.shortcut:hover .info-chip {
  transform: scale(1.08);
}
.chev {
  transition: transform .25s ease;
}
/* Tailwind's rotate (RTL) is its own property and comes first, so this nudge points the right way either way. */
.shortcut:hover .chev {
  transform: translateX(3px);
}

/* The parts rise in one after another as the sheet opens. */
.rise {
  animation: profile-rise .42s cubic-bezier(.2, .9, .3, 1) both;
  animation-delay: calc(var(--i) * 55ms + 60ms);
}
@keyframes profile-rise {
  from { opacity: 0; transform: translateY(12px); }
}

@media (prefers-reduced-motion: reduce) {
  .rise { animation: none; }
  .tile-icon, .shortcut .info-chip, .chev, .photo-btn { transition: none; }
}
</style>
