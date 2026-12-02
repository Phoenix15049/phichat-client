<template>
  <AuthLayout>
    <!-- Title and the three steps, with a bar that fills as they are done -->
    <div class="mb-6 auth-step-in">
      <div class="flex items-center gap-2 min-h-9">
        <Transition name="auth-swap">
          <button
            v-if="step > 1 || smsSent"
            type="button"
            class="auth-eye -ms-2"
            :aria-label="$t('common.back')"
            @click="goBack"
          >
            <ArrowLeft class="w-5 h-5 rtl:rotate-180" />
          </button>
        </Transition>
        <span class="reg-step-count">
          <Transition :name="direction === 1 ? 'reg-roll-up' : 'reg-roll-down'">
            <span :key="step" class="tabular-nums">{{ $t('auth.stepOf', { current: step, total: 3 }) }}</span>
          </Transition>
        </span>
      </div>
      <h1 class="mt-1 text-[26px] leading-tight font-extrabold text-ink tracking-tight">{{ $t('auth.registerTitle') }}</h1>
      <p class="mt-1.5 text-[14px] text-muted">{{ $t('auth.registerSubtitle') }}</p>

      <!-- The three steps. The track fills toward the next dot (half-way once the code is sent);
           a finished step can be clicked to go back to it, and a step already reached to return. -->
      <ol class="reg-steps mt-5" :style="{ '--progress': progress }">
        <li
          v-for="(label, i) in stepLabels"
          :key="i"
          class="reg-step"
          :class="{ 'reg-step-done': isDone(i + 1), 'reg-step-now': step === i + 1 }"
        >
          <button
            type="button"
            class="reg-step-btn"
            :disabled="step === i + 1 || !canVisit(i + 1)"
            :aria-current="step === i + 1 ? 'step' : undefined"
            @click="visit(i + 1)"
          >
            <span class="reg-step-dot">
              <Transition name="reg-dot" mode="out-in">
                <svg v-if="isDone(i + 1)" key="done" class="reg-check" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5.5 12.5l4.2 4.2L18.5 8" />
                </svg>
                <span v-else key="n" class="tabular-nums">{{ i + 1 }}</span>
              </Transition>
            </span>
            <span class="reg-step-label">{{ label }}</span>
          </button>
        </li>
      </ol>
    </div>

    <Transition :name="direction === 1 ? 'auth-next' : 'auth-prev'" mode="out-in" @after-enter="focusStep">
      <!-- Step 1: the phone number, then the SMS code -->
      <div v-if="step === 1" key="step1">
        <p class="reg-hint">{{ $t('auth.stepPhoneHint') }}</p>
        <Transition :name="smsSent ? 'auth-next' : 'auth-prev'" mode="out-in" @after-enter="focusStep">
          <form v-if="!smsSent" key="phone" class="space-y-4" novalidate @submit.prevent="onPhoneSubmit">
            <PhoneInput v-model="phoneE164" :default-country="'IR'" />

            <Transition name="auth-alert" mode="out-in">
              <!-- This number is already verified: carry on without a new code. -->
              <div v-if="phoneVerified" key="verified" class="auth-alert auth-alert-info">
                <ShieldCheck class="w-[18px] h-[18px] shrink-0" />
                <i18n-t keypath="auth.phoneVerified" tag="span">
                  <template #phone><bdi dir="ltr" class="font-semibold whitespace-nowrap">{{ phoneE164 }}</bdi></template>
                </i18n-t>
              </div>
              <!-- A code went to this number and still works: go back to typing it. -->
              <div v-else-if="codeAlive" key="sent" class="auth-alert auth-alert-info">
                <MessageSquareText class="w-[18px] h-[18px] shrink-0" />
                <span>
                  <i18n-t keypath="auth.codeAlreadySent" tag="span">
                    <template #phone><bdi dir="ltr" class="font-semibold whitespace-nowrap">{{ phoneE164 }}</bdi></template>
                  </i18n-t>
                  <span class="block mt-0.5 text-muted text-[12.5px] tabular-nums">{{ $t('auth.codeValidFor', { time: codeTimeLeft }) }}</span>
                </span>
              </div>
            </Transition>

            <button type="submit" class="auth-submit" :disabled="!phoneE164 || sending || (!phoneVerified && !codeAlive && cooldown > 0)" v-ripple>
              <Transition name="auth-swap" mode="out-in">
                <span v-if="phoneVerified" key="continue" class="auth-submit-inner"><span>{{ $t('auth.continue') }}</span><ArrowRight class="w-[18px] h-[18px] rtl:rotate-180" /></span>
                <span v-else-if="codeAlive" key="enter" class="auth-submit-inner"><KeyRound class="w-[18px] h-[18px]" /><span>{{ $t('auth.enterCode') }}</span></span>
                <span v-else-if="sending" key="busy" class="auth-submit-inner"><Loader2 class="w-5 h-5 animate-spin" /><span>{{ $t('common.sending') }}</span></span>
                <span v-else-if="cooldown > 0" key="wait" class="auth-submit-inner tabular-nums"><Clock class="w-[18px] h-[18px]" /><span>{{ $t('auth.resendIn', { seconds: cooldown }) }}</span></span>
                <span v-else key="idle" class="auth-submit-inner"><span>{{ $t('auth.sendCode') }}</span><ArrowRight class="w-[18px] h-[18px] rtl:rotate-180" /></span>
              </Transition>
            </button>

            <!-- A new code is still possible, after the wait. -->
            <Transition name="auth-alert">
              <div v-if="codeAlive && !phoneVerified" class="text-center text-[13px]">
                <span v-if="cooldown > 0" class="text-muted tabular-nums">{{ $t('auth.newCodeIn', { seconds: cooldown }) }}</span>
                <button v-else type="button" class="auth-link" :disabled="sending" @click="sendCode">
                  <Loader2 v-if="sending" class="inline w-3.5 h-3.5 animate-spin me-1" />{{ $t('auth.sendNewCode') }}
                </button>
              </div>
            </Transition>
          </form>

          <form v-else key="code" class="space-y-5" novalidate @submit.prevent="verifyCode">
            <div class="flex items-start justify-between gap-3">
              <p class="text-[14px] text-muted leading-relaxed">
                <i18n-t keypath="auth.codeSentTo" tag="span">
                  <template #phone><bdi dir="ltr" class="font-semibold text-ink whitespace-nowrap">{{ phoneE164 }}</bdi></template>
                </i18n-t>
              </p>
              <button type="button" class="auth-link shrink-0 text-[13px]" @click="changeNumber">{{ $t('auth.changeNumber') }}</button>
            </div>

            <OtpInput
              ref="otp"
              v-model="smsCode"
              :label="$t('auth.codeLabel')"
              :error="codeError"
              :disabled="verifying"
              @update:model-value="clearError"
              @complete="verifyCode"
            />

            <button type="submit" class="auth-submit" :disabled="verifying || smsCode.length !== 6" v-ripple>
              <Transition name="auth-swap" mode="out-in">
                <span v-if="verifying" key="busy" class="auth-submit-inner"><Loader2 class="w-5 h-5 animate-spin" /><span>{{ $t('auth.verifying') }}</span></span>
                <span v-else key="idle" class="auth-submit-inner"><ShieldCheck class="w-[18px] h-[18px]" /><span>{{ $t('auth.verifyContinue') }}</span></span>
              </Transition>
            </button>

            <div class="text-center text-[13px]">
              <span v-if="cooldown > 0" class="text-muted tabular-nums">{{ $t('auth.resendIn', { seconds: cooldown }) }}</span>
              <button v-else type="button" class="auth-link" :disabled="sending" @click="sendCode">
                <Loader2 v-if="sending" class="inline w-3.5 h-3.5 animate-spin me-1" />{{ $t('auth.resend') }}
              </button>
            </div>
          </form>
        </Transition>
      </div>

      <!-- Step 2: username and password -->
      <form v-else-if="step === 2" key="step2" class="space-y-4" novalidate @submit.prevent="goStep3">
        <p class="reg-hint">{{ $t('auth.stepAccountHint') }}</p>

        <AuthField
          ref="usernameField"
          v-model.trim="username"
          :label="$t('auth.username')"
          dir="ltr"
          autocomplete="username"
          :maxlength="USERNAME_MAX"
          :error="uCheck.ok === false ? $t('auth.taken') : null"
        >
          <template #icon><AtSign class="w-[18px] h-[18px]" /></template>
          <template #action>
            <span class="w-9 h-9 grid place-items-center">
              <Transition name="auth-swap" mode="out-in">
                <Loader2 v-if="uCheck.loading" key="busy" class="w-[18px] h-[18px] animate-spin text-muted" />
                <CircleCheck v-else-if="uCheck.ok === true" key="ok" class="w-5 h-5 text-emerald-500" />
                <CircleX v-else-if="uCheck.ok === false" key="no" class="w-5 h-5 text-danger" />
              </Transition>
            </span>
          </template>
          <template v-if="uCheck.ok !== false" #note>
            <span :class="uCheck.ok === true ? 'text-emerald-600 dark:text-emerald-400' : uCheck.msg && !uCheck.loading ? 'text-danger' : ''">
              {{ uCheck.ok === true ? $t('auth.available') : uCheck.msg && !uCheck.loading ? uCheck.msg : $t('auth.usernameHint', { min: USERNAME_MIN, max: USERNAME_MAX }) }}
            </span>
          </template>
        </AuthField>

        <AuthField
          v-model="password"
          :label="$t('auth.password')"
          :type="showPassword ? 'text' : 'password'"
          dir="ltr"
          autocomplete="new-password"
          @keydown="detectCaps"
          @keyup="detectCaps"
        >
          <template #icon><Lock class="w-[18px] h-[18px]" /></template>
          <template #action>
            <button
              type="button"
              class="auth-eye"
              :aria-label="showPassword ? $t('auth.hidePassword') : $t('auth.showPassword')"
              :aria-pressed="showPassword"
              @click="showPassword = !showPassword"
            >
              <Transition name="auth-swap" mode="out-in">
                <EyeOff v-if="showPassword" key="off" class="w-[18px] h-[18px]" />
                <Eye v-else key="on" class="w-[18px] h-[18px]" />
              </Transition>
            </button>
          </template>
          <template #note>
            <span v-if="capsLock" class="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <TriangleAlert class="w-3.5 h-3.5" />{{ $t('auth.capsLock') }}
            </span>
            <span v-else-if="!password">{{ $t('auth.passwordPlaceholder', { min: PASSWORD_MIN }) }}</span>
            <span v-else class="reg-strength" :data-level="strength">
              <span class="reg-strength-bars"><i></i><i></i><i></i><i></i></span>
              <span class="reg-strength-text">{{ password.length < PASSWORD_MIN ? $t('auth.passwordPlaceholder', { min: PASSWORD_MIN }) : $t(`auth.strength.${strengthName}`) }}</span>
            </span>
          </template>
        </AuthField>

        <button type="submit" class="auth-submit" :disabled="!accountValid" v-ripple>
          <span class="auth-submit-inner"><span>{{ $t('auth.continue') }}</span><ArrowRight class="w-[18px] h-[18px] rtl:rotate-180" /></span>
        </button>
      </form>

      <!-- Step 3: the name people see, with a live preview of the profile -->
      <form v-else key="step3" class="space-y-4" novalidate @submit.prevent="completeRegister">
        <p class="reg-hint">{{ $t('auth.stepProfileHint') }}</p>

        <div class="reg-preview">
          <span class="reg-avatar" :style="{ backgroundColor: colorFromString(displayName || username) }">
            <Transition name="auth-swap" mode="out-in">
              <span :key="initials" v-ink-center>{{ initials }}</span>
            </Transition>
          </span>
          <div class="min-w-0">
            <div class="text-[16px] font-semibold text-ink truncate" dir="auto">{{ displayName || $t('auth.firstName') }}</div>
            <div class="text-[13px] text-muted truncate" dir="ltr">@{{ username }}</div>
          </div>
        </div>

        <AuthField ref="firstField" v-model="firstName" :label="$t('auth.firstName')" autocomplete="given-name">
          <template #icon><UserRound class="w-[18px] h-[18px]" /></template>
        </AuthField>
        <AuthField v-model="lastName" :label="$t('auth.lastName')" autocomplete="family-name">
          <template #icon><UserRound class="w-[18px] h-[18px]" /></template>
        </AuthField>

        <button type="submit" class="auth-submit" :disabled="!firstName.trim() || loading || done" v-ripple>
          <Transition name="auth-swap" mode="out-in">
            <span v-if="done" key="ok" class="auth-submit-inner"><Check class="w-5 h-5" /><span>{{ $t('auth.welcomeName', { name: firstName.trim() }) }}</span></span>
            <span v-else-if="loading" key="busy" class="auth-submit-inner"><Loader2 class="w-5 h-5 animate-spin" /><span>{{ $t('common.saving') }}</span></span>
            <span v-else key="idle" class="auth-submit-inner"><Sparkles class="w-[18px] h-[18px]" /><span>{{ $t('auth.finish') }}</span></span>
          </Transition>
        </button>
      </form>
    </Transition>

    <Transition name="auth-alert">
      <div v-if="error" :key="errorKey" class="auth-alert auth-alert-error mt-5" role="alert">
        <AlertCircle class="w-[18px] h-[18px] shrink-0" /><span>{{ error }}</span>
      </div>
    </Transition>

    <div class="auth-divider mt-7 mb-5"><span>{{ $t('auth.haveAccountShort') }}</span></div>
    <RouterLink to="/login" class="auth-secondary" v-ripple>
      <LogIn class="w-[18px] h-[18px] rtl:-scale-x-100" /><span>{{ $t('auth.signInLink') }}</span>
    </RouterLink>
  </AuthLayout>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  AlertCircle, ArrowLeft, ArrowRight, AtSign, Check, CircleCheck, CircleX, Clock, Eye, EyeOff, KeyRound, Loader2, Lock,
  LogIn, MessageSquareText, ShieldCheck, Sparkles, TriangleAlert, UserRound
} from 'lucide-vue-next'
import PhoneInput from '../components/PhoneInput.vue'
import AuthLayout from '../features/auth/AuthLayout.vue'
import AuthField from '../features/auth/AuthField.vue'
import OtpInput from '../features/auth/OtpInput.vue'
import { t } from '../i18n'
import { colorFromString, initialsOf } from '../utils/avatar'
import {
  registerWithPhone,
  requestSmsCode,
  verifyPhone,
  storeTokenFromAuthResponse,
  checkUsername,
  updateMyProfile,
  getErrorCode,
  getErrorMessage
} from '../services/api'

const USERNAME_MIN = 4
const USERNAME_MAX = 32
const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/
const PASSWORD_MIN = 8

const router = useRouter()

// Steps: 1 = phone and code, 2 = username and password, 3 = name.
const step = ref<1 | 2 | 3>(1)
/** 1 when moving forward, -1 when going back: the slide follows it. */
const direction = ref<1 | -1>(1)
const stepLabels = computed(() => [t('auth.stepPhone'), t('auth.stepAccount'), t('auth.stepProfile')])

const error = ref<string | null>(null)
const errorKey = ref(0)

function showError(message: string) {
  error.value = message
  errorKey.value++
}

function clearError() {
  error.value = null
  codeError.value = false
}

function goTo(next: 1 | 2 | 3) {
  direction.value = next > step.value ? 1 : -1
  step.value = next
  clearError()
}

/** Back one screen: from the code to the number, or to the previous step. */
function goBack() {
  if (step.value > 1) goTo((step.value - 1) as 1 | 2)
  else if (smsSent.value) showPhoneForm()
}

// ---------- Step 1: phone and code ----------

/** How long a code works on the server (SmsCodeOptions.CodeLifetimeMinutes). */
const CODE_LIFETIME_MS = 5 * 60_000
const RESEND_SECONDS = 60
const STATE_KEY = 'phi.register'

const phoneE164 = ref<string | null>(null)
/** The code form is showing (otherwise the number form). */
const smsSent = ref(false)
const smsCode = ref('')
const sending = ref(false)
const verifying = ref(false)
const codeError = ref(false)
const otp = ref<InstanceType<typeof OtpInput> | null>(null)

/** The number the last code went to, and when: that code keeps working after the user steps back. */
const sentTo = ref<string | null>(null)
const sentAt = ref(0)
/** No new code before this time (ms), whatever the number. */
const cooldownUntil = ref(0)

/** Issued by the server once the phone is verified; required to create the account. */
const registrationToken = ref<string | null>(null)
const verifiedPhone = ref<string | null>(null)

// One clock drives the countdowns.
const now = ref(Date.now())
const clock = window.setInterval(() => { now.value = Date.now() }, 1000)

const cooldown = computed(() => Math.max(0, Math.ceil((cooldownUntil.value - now.value) / 1000)))
const codeAlive = computed(() => !!sentTo.value && sentTo.value === phoneE164.value && now.value < sentAt.value + CODE_LIFETIME_MS)
const codeTimeLeft = computed(() => {
  const seconds = Math.max(0, Math.ceil((sentAt.value + CODE_LIFETIME_MS - now.value) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
})
const phoneVerified = computed(() => !!registrationToken.value && verifiedPhone.value === phoneE164.value)

// Where and when the last code went (never the code) survives a reload or a trip to another
// page, so a code that already arrived can still be typed in.
try {
  const saved = JSON.parse(sessionStorage.getItem(STATE_KEY) ?? 'null')
  if (saved && typeof saved === 'object') {
    cooldownUntil.value = Number(saved.cooldownUntil) || 0
    if (typeof saved.sentTo === 'string' && Date.now() < Number(saved.sentAt) + CODE_LIFETIME_MS) {
      sentTo.value = saved.sentTo
      sentAt.value = Number(saved.sentAt)
      phoneE164.value = saved.sentTo
      smsSent.value = true
    }
  }
} catch {
  // Storage blocked: start fresh.
}

watch([sentTo, sentAt, cooldownUntil], () => {
  try {
    sessionStorage.setItem(STATE_KEY, JSON.stringify({ sentTo: sentTo.value, sentAt: sentAt.value, cooldownUntil: cooldownUntil.value }))
  } catch {
    // Storage blocked: the state just does not outlive the page.
  }
})

// The code expires while the code form is open: back to the number, where a new one can be sent.
watch(codeAlive, alive => {
  if (!alive && smsSent.value && step.value === 1 && !verifying.value) showPhoneForm()
})

onBeforeUnmount(() => {
  window.clearInterval(clock)
  if (uTimer) window.clearTimeout(uTimer)
})

function retryAfterSeconds(e: any): number | null {
  const value = Number(e?.response?.headers?.['retry-after'])
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : null
}

/** The number form's button: carry on, go back to the code, or send one. */
function onPhoneSubmit() {
  if (phoneVerified.value) goTo(2)
  else if (codeAlive.value) showCodeForm()
  else void sendCode()
}

function showCodeForm() {
  clearError()
  smsSent.value = true
}

function showPhoneForm() {
  clearError()
  smsSent.value = false
}

async function sendCode() {
  if (!phoneE164.value) {
    showError(t('auth.invalidPhone'))
    return
  }
  if (cooldown.value > 0 || sending.value) return
  clearError()
  sending.value = true
  const phone = phoneE164.value
  try {
    await requestSmsCode({ phoneNumber: phone })
    sentTo.value = phone
    sentAt.value = Date.now()
    now.value = sentAt.value
    cooldownUntil.value = sentAt.value + RESEND_SECONDS * 1000
    smsCode.value = ''
    smsSent.value = true
  } catch (e) {
    showError(getErrorMessage(e, t('auth.sendCodeFailed')))
    const wait = retryAfterSeconds(e)
    if (wait && wait <= 3600) cooldownUntil.value = Date.now() + wait * 1000
  } finally {
    sending.value = false
  }
}

function changeNumber() {
  showPhoneForm()
}

async function verifyCode() {
  if (!phoneE164.value || smsCode.value.length !== 6 || verifying.value) return
  clearError()
  verifying.value = true
  try {
    const result = await verifyPhone({ phoneNumber: phoneE164.value, code: smsCode.value })

    if (!result.isNewUser && result.auth) {
      // The phone already has an account: this is just a sign-in.
      storeTokenFromAuthResponse(result.auth)
      try { sessionStorage.removeItem(STATE_KEY) } catch { /* nothing to clean */ }
      await router.push('/chat')
      return
    }

    registrationToken.value = result.registrationToken ?? null
    verifiedPhone.value = phoneE164.value
    // The code is used up: going back shows the number as verified instead.
    sentTo.value = null
    smsCode.value = ''
    smsSent.value = false
    goTo(2)
  } catch (e) {
    codeError.value = getErrorCode(e) === 'sms_code_invalid'
    showError(getErrorMessage(e, t('auth.codeVerifyFailed')))
  } finally {
    verifying.value = false
  }
}

// ---------- Step 2: username and password ----------

const username = ref('')
const password = ref('')
const showPassword = ref(false)
const capsLock = ref(false)
const usernameField = ref<InstanceType<typeof AuthField> | null>(null)

const uCheck = ref<{ loading: boolean; ok: boolean | null; msg: string }>({ loading: false, ok: null, msg: '' })

function detectCaps(event: KeyboardEvent) {
  if (typeof event.getModifierState === 'function') capsLock.value = event.getModifierState('CapsLock')
}

let uTimer: number | null = null
watch(username, value => {
  if (uTimer) window.clearTimeout(uTimer)
  if (!value) {
    uCheck.value = { loading: false, ok: null, msg: '' }
    return
  }
  uCheck.value = { loading: true, ok: null, msg: '' }
  uTimer = window.setTimeout(async () => {
    if (value.length < USERNAME_MIN || value.length > USERNAME_MAX) {
      uCheck.value = { loading: false, ok: null, msg: t('auth.usernameLength', { min: USERNAME_MIN, max: USERNAME_MAX }) }
      return
    }
    if (!USERNAME_PATTERN.test(value)) {
      uCheck.value = { loading: false, ok: null, msg: t('auth.usernameChars') }
      return
    }
    try {
      const { available } = await checkUsername(value)
      // Only the answer for what is in the field now counts.
      if (value !== username.value) return
      uCheck.value = { loading: false, ok: available, msg: '' }
    } catch {
      if (value === username.value) uCheck.value = { loading: false, ok: null, msg: t('auth.checkFailed') }
    }
  }, 350)
})

/** 0-4, from the length and the kinds of characters used. */
const strength = computed(() => {
  const value = password.value
  if (value.length < PASSWORD_MIN) return 0
  let score = 1
  if (value.length >= 12) score++
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++
  if (/\d/.test(value) && /[^A-Za-z0-9]/.test(value)) score++
  return Math.min(4, score)
})
const strengthName = computed(() => (['weak', 'weak', 'fair', 'good', 'strong'] as const)[strength.value])

const accountValid = computed(() => !!username.value && uCheck.value.ok === true && password.value.length >= PASSWORD_MIN)

const firstField = ref<InstanceType<typeof AuthField> | null>(null)

function goStep3() {
  if (!accountValid.value) return
  goTo(3)
}

// ---------- Stepper ----------

/** How far the track is filled: half-way to the next dot once the code is on its way. */
const progress = computed(() => (step.value - 1) / 2 + (step.value === 1 && smsSent.value ? .25 : 0))

function isDone(n: number) {
  if (n === 1) return step.value > 1 || phoneVerified.value
  if (n === 2) return step.value > 2
  return done.value
}

/** A step opens once what it needs is in place: a verified number, then a valid account. */
function canVisit(n: number) {
  if (n === 1) return true
  if (n === 2) return phoneVerified.value
  return phoneVerified.value && accountValid.value
}

function visit(n: number) {
  if (n !== step.value && canVisit(n)) goTo(n as 1 | 2 | 3)
}

/** Once a step (or the code form) has slid in, its first field takes the focus. */
function focusStep() {
  if (step.value === 1) {
    if (smsSent.value) otp.value?.focus()
  }
  else if (step.value === 2) usernameField.value?.focus()
  else firstField.value?.focus()
}

// ---------- Step 3: name ----------

const firstName = ref('')
const lastName = ref('')

const displayName = computed(() => [firstName.value.trim(), lastName.value.trim()].filter(Boolean).join(' '))
const initials = computed(() => initialsOf(displayName.value || username.value, '?'))

const loading = ref(false)
const done = ref(false)

async function completeRegister() {
  if (!registrationToken.value) {
    goTo(1)
    showError(t('auth.verifyPhoneFirst'))
    return
  }
  if (!accountValid.value || !firstName.value.trim() || loading.value) return

  loading.value = true
  clearError()

  try {
    const auth = await registerWithPhone({
      username: username.value,
      password: password.value,
      registrationToken: registrationToken.value
    })

    storeTokenFromAuthResponse(auth)
    try { sessionStorage.removeItem(STATE_KEY) } catch { /* nothing to clean */ }

    if (displayName.value) {
      try {
        await updateMyProfile({ displayName: displayName.value })
      } catch {
        // The account exists; the name can still be set later in Settings.
      }
    }

    done.value = true
    await new Promise(resolve => setTimeout(resolve, 450))
    await router.push('/chat')
  } catch (e) {
    if (getErrorCode(e) === 'phone_verification_invalid') {
      registrationToken.value = null
      verifiedPhone.value = null
      smsSent.value = false
      smsCode.value = ''
      goTo(1)
    } else if (getErrorCode(e) === 'username_taken') {
      uCheck.value = { loading: false, ok: false, msg: '' }
      goTo(2)
    }
    showError(getErrorMessage(e, t('auth.registrationFailed')))
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
@reference "../assets/tailwind.css";

.reg-hint {
  @apply -mt-1 mb-4 text-[13.5px] text-muted leading-relaxed;
}

/* ---------- Step count ("Step 1 of 3"): the new one rolls in ---------- */
.reg-step-count {
  @apply relative inline-grid overflow-hidden text-[12.5px] font-semibold text-accent-strong;
}
.reg-step-count > * {
  @apply col-start-1 row-start-1;
}
.reg-roll-up-enter-active, .reg-roll-up-leave-active,
.reg-roll-down-enter-active, .reg-roll-down-leave-active {
  transition: transform .32s cubic-bezier(.3, 1.1, .4, 1), opacity .22s ease;
}
.reg-roll-up-enter-from, .reg-roll-down-leave-to { transform: translateY(100%); opacity: 0; }
.reg-roll-up-leave-to, .reg-roll-down-enter-from { transform: translateY(-100%); opacity: 0; }

/* ---------- Stepper ---------- */
.reg-steps {
  @apply relative grid grid-cols-3;
  --dot: 30px;
  --ease: cubic-bezier(.3, 1, .4, 1);
}
/* The track between the first and last dot, and its filled part with a soft glow at its head. */
.reg-steps::before,
.reg-steps::after {
  content: '';
  @apply absolute h-[3px] rounded-full;
  top: calc(var(--dot) / 2 - 1.5px);
  inset-inline-start: calc(100% / 6);
}
.reg-steps::before {
  inset-inline-end: calc(100% / 6);
  background: var(--color-line);
}
.reg-steps::after {
  width: calc((100% - 100% / 3) * var(--progress));
  background: linear-gradient(90deg, var(--color-accent), var(--color-accent-strong));
  box-shadow: 0 0 10px color-mix(in srgb, var(--color-accent) 55%, transparent);
  transition: width .6s var(--ease);
}
[dir="rtl"] .reg-steps::after {
  background: linear-gradient(-90deg, var(--color-accent), var(--color-accent-strong));
}

.reg-step {
  @apply relative z-10 flex justify-center;
}
.reg-step-btn {
  @apply flex flex-col items-center gap-1.5 rounded-xl px-2 outline-none;
}
.reg-step-btn:not(:disabled) {
  @apply cursor-pointer;
}
.reg-step-btn:focus-visible .reg-step-dot {
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-accent) 45%, transparent);
}

.reg-step-dot {
  @apply relative grid place-items-center rounded-full text-[12.5px] font-bold bg-surface text-muted;
  width: var(--dot);
  height: var(--dot);
  box-shadow: inset 0 0 0 2px var(--color-line);
  transition: background-color .3s ease, color .3s ease, box-shadow .3s ease, transform .3s var(--ease);
}
/* A soft halo breathes around the current step. */
.reg-step-dot::before {
  content: '';
  @apply absolute inset-0 rounded-full pointer-events-none opacity-0;
  background: color-mix(in srgb, var(--color-accent) 35%, transparent);
}
.reg-step-now .reg-step-dot {
  @apply text-accent-strong;
  box-shadow: inset 0 0 0 2px var(--color-accent);
  /* Wait for the track to reach the dot, then pop. */
  animation: reg-dot-pop .5s cubic-bezier(.2, 1.6, .4, 1) .28s both;
}
.reg-step-now .reg-step-dot::before {
  animation: reg-halo 2.4s ease-out .6s infinite;
}
.reg-step-done .reg-step-dot {
  @apply text-white;
  background: linear-gradient(135deg, var(--color-accent), var(--color-accent-strong));
  box-shadow: 0 4px 12px -4px color-mix(in srgb, var(--color-accent) 70%, transparent);
}
.reg-step-done .reg-step-btn:not(:disabled):hover .reg-step-dot {
  transform: scale(1.1);
}
.reg-step-done .reg-step-btn:not(:disabled):active .reg-step-dot {
  transform: scale(.94);
}

/* The tick draws itself in. */
.reg-check {
  @apply w-4 h-4;
  fill: none;
  stroke: currentColor;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.reg-check path {
  stroke-dasharray: 20;
  stroke-dashoffset: 20;
  animation: reg-draw .38s ease-out .12s forwards;
}
.reg-dot-enter-active { transition: transform .3s cubic-bezier(.2, 1.5, .4, 1), opacity .2s ease; }
.reg-dot-leave-active { transition: transform .14s ease, opacity .14s ease; }
.reg-dot-enter-from, .reg-dot-leave-to { transform: scale(.4); opacity: 0; }

.reg-step-label {
  @apply text-[12px] font-medium text-muted transition-colors duration-300;
}
.reg-step-now .reg-step-label {
  @apply text-ink font-semibold;
}
.reg-step-done .reg-step-label {
  @apply text-accent-strong;
}

@keyframes reg-dot-pop {
  0% { transform: scale(1); }
  45% { transform: scale(1.18); }
  100% { transform: scale(1.08); }
}
@keyframes reg-halo {
  0% { transform: scale(1); opacity: .55; }
  70%, 100% { transform: scale(1.75); opacity: 0; }
}
@keyframes reg-draw {
  to { stroke-dashoffset: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .reg-steps::after, .reg-step-dot { transition: none; }
  .reg-step-now .reg-step-dot, .reg-step-now .reg-step-dot::before, .reg-check path { animation: none; }
  .reg-step-now .reg-step-dot { transform: scale(1.08); }
  .reg-check path { stroke-dashoffset: 0; }
}

/* ---------- Password strength ---------- */
.reg-strength {
  @apply inline-flex items-center gap-2.5;
}
.reg-strength-bars {
  @apply inline-flex gap-1;
}
.reg-strength-bars i {
  @apply block w-7 h-1.5 rounded-full bg-line transition-colors duration-300;
}
.reg-strength[data-level="1"] .reg-strength-bars i:nth-child(-n + 1) { background: var(--color-danger); }
.reg-strength[data-level="2"] .reg-strength-bars i:nth-child(-n + 2) { background: #f59e0b; }
.reg-strength[data-level="3"] .reg-strength-bars i:nth-child(-n + 3) { background: #84cc16; }
.reg-strength[data-level="4"] .reg-strength-bars i:nth-child(-n + 4) { background: #10b981; }
.reg-strength-text {
  @apply text-muted;
}

/* ---------- Profile preview ---------- */
.reg-preview {
  @apply flex items-center gap-3.5 rounded-2xl p-3.5;
  background: color-mix(in srgb, var(--color-ink) 4.5%, transparent);
}
.reg-avatar {
  @apply w-14 h-14 shrink-0 rounded-[35%] grid place-items-center text-white text-xl font-semibold transition-colors duration-300;
}
</style>
