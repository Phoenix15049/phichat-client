<template>
  <ModalSheet :open="open" @close="emit('close')">
    <div class="flex flex-col h-[min(620px,88dvh)] p-4">
      <div class="flex items-center gap-1 mb-3">
        <Transition name="back-btn">
          <button v-if="step === 2" type="button" class="icon-btn" :aria-label="$t('common.back')" @click="step = 1">
            <ArrowLeft class="w-5 h-5 rtl:rotate-180" />
          </button>
        </Transition>
        <h2 class="title-roll flex-1 text-lg font-semibold text-ink">
          <Transition name="roll">
            <span :key="step">{{ step === 1 ? $t('groups.addMembersTitle') : $t('groups.newGroup') }}</span>
          </Transition>
        </h2>
        <button type="button" class="icon-btn" :aria-label="$t('common.close')" @click="emit('close')">
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- The two steps slide sideways, the way the user moves through them. -->
      <Transition :name="step === 2 ? 'step-next' : 'step-back'" mode="out-in">
      <div v-if="step === 1" class="flex-1 min-h-0 flex flex-col">
        <MemberPicker v-model="memberIds" :people="people" class="flex-1 min-h-0" />
        <div class="pt-3 flex items-center justify-between gap-3 border-t border-line mt-2">
          <span class="count-roll text-sm text-muted">
            <Transition name="roll">
              <span :key="memberIds.length">{{ $t('groups.selectedCount', { n: memberIds.length }) }}</span>
            </Transition>
          </span>
          <button type="button" class="btn-primary gap-1.5" @click="step = 2">
            <span>{{ $t('common.next') }}</span>
            <ArrowRight class="w-4 h-4 rtl:rotate-180" />
          </button>
        </div>
      </div>

      <form v-else class="flex-1 flex flex-col gap-4" @submit.prevent="create">
        <div class="flex items-center gap-3">
          <span class="w-16 h-16 shrink-0 rounded-full grid place-items-center text-white transition-colors duration-300" :style="{ backgroundColor: colorFromString(title || 'group') }">
            <Users class="w-7 h-7" />
          </span>
          <label class="flex-1 space-y-1.5">
            <span class="text-sm text-muted">{{ $t('groups.groupName') }}</span>
            <input
              ref="titleInput"
              v-model="title"
              class="input w-full"
              dir="auto"
              :maxlength="TITLE_MAX"
              :placeholder="$t('groups.groupNamePlaceholder')"
            />
          </label>
        </div>

        <p class="flex items-start gap-2 text-xs text-muted">
          <Lock class="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{{ $t('groups.e2eeNote') }}</span>
        </p>

        <p class="text-sm text-muted">{{ $t('groups.membersCount', { n: memberIds.length + 1 }) }}</p>

        <p v-if="error" class="text-sm text-danger">{{ error }}</p>

        <div class="mt-auto flex justify-end">
          <button type="submit" class="btn-primary gap-1.5" :disabled="!title.trim() || busy">
            <Loader2 v-if="busy" class="w-4 h-4 animate-spin" />
            <span>{{ $t('groups.create') }}</span>
          </button>
        </div>
      </form>
      </Transition>
    </div>
  </ModalSheet>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { ArrowLeft, ArrowRight, Loader2, Lock, Users, X } from 'lucide-vue-next'
import ModalSheet from '../../components/ModalSheet.vue'
import MemberPicker, { type PickablePerson } from './MemberPicker.vue'
import { createGroup, getErrorMessage, type GroupDetails } from '../../services/api'
import { colorFromString } from '../../utils/avatar'

const TITLE_MAX = 64

const props = defineProps<{ open: boolean; people: PickablePerson[] }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'created', group: GroupDetails): void }>()

const step = ref<1 | 2>(1)
const memberIds = ref<string[]>([])
const title = ref('')
const busy = ref(false)
const error = ref<string | null>(null)
const titleInput = ref<HTMLInputElement | null>(null)

watch(() => props.open, open => {
  if (!open) return
  step.value = 1
  memberIds.value = []
  title.value = ''
  error.value = null
})

watch(step, async value => {
  if (value === 2) {
    await nextTick()
    titleInput.value?.focus()
  }
})

async function create() {
  if (!title.value.trim() || busy.value) return
  busy.value = true
  error.value = null
  try {
    emit('created', await createGroup(title.value.trim(), memberIds.value))
  } catch (err) {
    error.value = getErrorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
@reference "../../assets/tailwind.css";

.title-roll, .count-roll {
  @apply relative block overflow-hidden;
}
.title-roll { height: 1.75rem; }
.count-roll { @apply flex-1 h-5; }
.title-roll > span, .count-roll > span {
  @apply absolute inset-x-0 top-0 truncate;
}
.count-roll > span { line-height: 1.25rem; }

.back-btn-enter-active { transition: opacity .2s ease, transform .3s cubic-bezier(.34, 1.56, .64, 1), width .25s ease; }
.back-btn-leave-active { transition: opacity .12s ease, transform .15s ease, width .2s ease; }
.back-btn-enter-from, .back-btn-leave-to { opacity: 0; transform: scale(.5); width: 0; }

.step-next-enter-active, .step-back-enter-active { transition: opacity .2s ease, transform .26s cubic-bezier(.2, .9, .3, 1); }
.step-next-leave-active, .step-back-leave-active { transition: opacity .12s ease, transform .14s ease; }
.step-next-enter-from, .step-back-leave-to { opacity: 0; transform: translateX(calc(24px * var(--dir))); }
.step-next-leave-to, .step-back-enter-from { opacity: 0; transform: translateX(calc(-24px * var(--dir))); }

@media (prefers-reduced-motion: reduce) {
  .back-btn-enter-active, .back-btn-leave-active,
  .step-next-enter-active, .step-back-enter-active, .step-next-leave-active, .step-back-leave-active { transition: opacity .12s ease; }
  .step-next-enter-from, .step-back-leave-to, .step-next-leave-to, .step-back-enter-from { transform: none; }
}
</style>
