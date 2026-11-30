<template>
  <AuthLayout>
    <div class="mb-6 auth-step-in">
      <h1 class="text-[26px] leading-tight font-extrabold text-ink tracking-tight">{{ $t('auth.welcomeBack') }}</h1>
      <p class="mt-1.5 text-[14px] text-muted">{{ $t('auth.signInSubtitle') }}</p>
    </div>

    <!-- Password / SMS: a segmented control whose thumb slides under the chosen side -->
    <div class="auth-seg mb-6" role="tablist" :style="{ '--k': mode === 'password' ? 0 : 1 }">
      <span class="auth-seg-thumb" aria-hidden="true"></span>
      <button
        type="button"
        role="tab"
        class="auth-seg-btn"
        :class="mode === 'password' ? 'auth-seg-on' : ''"
        :aria-selected="mode === 'password'"
        @click="setMode('password')"
      >
        <KeyRound class="w-4 h-4" /><span>{{ $t('auth.modePassword') }}</span>
      </button>
      <button
        type="button"
        role="tab"
        class="auth-seg-btn"
        :class="mode === 'sms' ? 'auth-seg-on' : ''"
        :aria-selected="mode === 'sms'"
        @click="setMode('sms')"
      >
        <MessageSquareText class="w-4 h-4" /><span>{{ $t('auth.modeSms') }}</span>
      </button>
    </div>

    <Transition :name="mode === 'sms' ? 'auth-next' : 'auth-prev'" mode="out-in" @after-enter="focusForm">
      <!-- Password -->
      <form v-if="mode === 'password'" key="password" class="space-y-4" novalidate @submit.prevent="handlePasswordLogin">
        <AuthField
          ref="userField"
          v-model.trim="usernameOrPhone"
          :label="$t('auth.usernameOrPhone')"
          dir="ltr"
          autocomplete="username"
          :error="fieldError"
          @update:model-value="clearError"
        >
          <template #icon><AtSign class="w-[18px] h-[18px]" /></template>
        </AuthField>

        <AuthField
          v-model="password"
          :label="$t('auth.password')"
          :type="showPassword ? 'text' : 'password'"
          dir="ltr"
          autocomplete="current-password"
          :invalid="!!fieldError"
          @update:model-value="clearError"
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
          <template v-if="capsLock" #note>
            <TriangleAlert class="w-3.5 h-3.5 text-amber-500" /><span class="text-amber-600 dark:text-amber-400">{{ $t('auth.capsLock') }}</span>
          </template>
        </AuthField>

        <button type="submit" class="auth-submit" :disabled="loading || success || !usernameOrPhone || !password" v-ripple>
          <Transition name="auth-swap" mode="out-in">
            <span v-if="success" key="ok" class="auth-submit-inner"><Check class="w-5 h-5" /><span>{{ $t('auth.signedIn') }}</span></span>
            <span v-else-if="loading" key="busy" class="auth-submit-inner"><Loader2 class="w-5 h-5 animate-spin" /><span>{{ $t('auth.signingIn') }}</span></span>
            <span v-else key="idle" class="auth-submit-inner"><span>{{ $t('auth.signIn') }}</span><ArrowRight class="w-[18px] h-[18px] rtl:rotate-180" /></span>
          </Transition>
        </button>
      </form>

      <!-- SMS: the phone first, then the code -->
      <div v-else key="sms">
        <Transition :name="codeSent ? 'auth-next' : 'auth-prev'" mode="out-in" @after-enter="focusForm">
          <form v-if="!codeSent" key="phone" class="space-y-4" novalidate @submit.prevent="sendCode">
            <PhoneInput v-model="phoneE164" :default-country="'IR'" />
            <button type="submit" class="auth-submit" :disabled="smsSending || cooldown > 0 || !phoneE164" v-ripple>
              <Transition name="auth-swap" mode="out-in">
                <span v-if="smsSending" key="busy" class="auth-submit-inner"><Loader2 class="w-5 h-5 animate-spin" /><span>{{ $t('common.sending') }}</span></span>
                <span v-else-if="cooldown > 0" key="wait" class="auth-submit-inner tabular-nums"><Clock class="w-[18px] h-[18px]" /><span>{{ $t('auth.resendIn', { seconds: cooldown }) }}</span></span>
                <span v-else key="idle" class="auth-submit-inner"><span>{{ $t('auth.sendCode') }}</span><ArrowRight class="w-[18px] h-[18px] rtl:rotate-180" /></span>
              </Transition>
            </button>
          </form>

          <form v-else key="code" class="space-y-5" novalidate @submit.prevent="handleSmsLogin">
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
              :disabled="loading || success"
              @update:model-value="clearError"
              @complete="handleSmsLogin"
            />

            <button type="submit" class="auth-submit" :disabled="loading || success || smsCode.length !== 6" v-ripple>
              <Transition name="auth-swap" mode="out-in">
                <span v-if="success" key="ok" class="auth-submit-inner"><Check class="w-5 h-5" /><span>{{ $t('auth.signedIn') }}</span></span>
                <span v-else-if="loading" key="busy" class="auth-submit-inner"><Loader2 class="w-5 h-5 animate-spin" /><span>{{ $t('auth.signingIn') }}</span></span>
                <span v-else key="idle" class="auth-submit-inner"><span>{{ $t('auth.signInWithSms') }}</span><ArrowRight class="w-[18px] h-[18px] rtl:rotate-180" /></span>
              </Transition>
            </button>

            <div class="text-center text-[13px]">
              <span v-if="cooldown > 0" class="text-muted tabular-nums">{{ $t('auth.resendIn', { seconds: cooldown }) }}</span>
              <button v-else type="button" class="auth-link" :disabled="smsSending" @click="sendCode">
                <Loader2 v-if="smsSending" class="inline w-3.5 h-3.5 animate-spin me-1" />{{ $t('auth.resend') }}
              </button>
            </div>
          </form>
        </Transition>
      </div>
    </Transition>

    <!-- Messages: a gentle notice, or an error that shakes once -->
    <Transition name="auth-alert">
      <div v-if="error" :key="errorKey" class="auth-alert auth-alert-error mt-5" role="alert">
        <AlertCircle class="w-[18px] h-[18px] shrink-0" /><span>{{ error }}</span>
      </div>
      <div v-else-if="notice" class="auth-alert auth-alert-info mt-5" role="status">
        <Info class="w-[18px] h-[18px] shrink-0" /><span>{{ notice }}</span>
      </div>
    </Transition>

    <div class="auth-divider mt-7 mb-5"><span>{{ $t('auth.noAccount') }}</span></div>
    <RouterLink to="/register" class="auth-secondary" v-ripple>
      <UserPlus class="w-[18px] h-[18px]" /><span>{{ $t('auth.createOne') }}</span>
    </RouterLink>
  </AuthLayout>
</template>

<script setup lang="ts">
import {
  AlertCircle, ArrowRight, AtSign, Check, Clock, Eye, EyeOff, Info, KeyRound, Loader2, Lock,
  MessageSquareText, TriangleAlert, UserPlus
} from 'lucide-vue-next'
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PhoneInput from '../components/PhoneInput.vue'
import AuthLayout from '../features/auth/AuthLayout.vue'
import AuthField from '../features/auth/AuthField.vue'
import OtpInput from '../features/auth/OtpInput.vue'
import {
  getErrorCode,
  getErrorMessage,
  loginWithPassword,
  loginWithSms,
  requestSmsCode,
  storeTokenFromAuthResponse
} from '../services/api'
import { t } from '../i18n'
import { getToken, isJwtExpired } from '../services/auth'

const router = useRouter()
const route = useRoute()

const mode = ref<'password' | 'sms'>('password')
const loading = ref(false)
const success = ref(false)
const error = ref<string | null>(null)
/** Changes with every new error, so the same message shakes again. */
const errorKey = ref(0)
const notice = ref<string | null>(null)

// Password
const usernameOrPhone = ref('')
const password = ref('')
const showPassword = ref(false)
const capsLock = ref(false)
const fieldError = ref<string | null>(null)
const userField = ref<InstanceType<typeof AuthField> | null>(null)

// SMS
const phoneE164 = ref<string | null>(null)
const smsCode = ref('')
const smsSending = ref(false)
const codeSent = ref(false)
const codeError = ref(false)
const cooldown = ref(0)
const otp = ref<InstanceType<typeof OtpInput> | null>(null)
let timer: number | null = null

function showError(message: string) {
  error.value = message
  errorKey.value++
}

function clearError() {
  error.value = null
  fieldError.value = null
  codeError.value = false
}

function setMode(next: 'password' | 'sms') {
  if (mode.value === next) return
  mode.value = next
  clearError()
}

/** Once a form has slid in, its first field takes the focus. */
function focusForm() {
  if (mode.value === 'password') userField.value?.focus()
  else if (codeSent.value) otp.value?.focus()
  else document.querySelector<HTMLInputElement>('input[autocomplete="tel-national"]')?.focus()
}

function detectCaps(event: KeyboardEvent) {
  if (typeof event.getModifierState === 'function') capsLock.value = event.getModifierState('CapsLock')
}

function startCooldown(seconds = 60) {
  cooldown.value = seconds
  if (timer) window.clearInterval(timer)
  timer = window.setInterval(() => {
    cooldown.value -= 1
    if (cooldown.value <= 0 && timer) {
      window.clearInterval(timer)
      timer = null
    }
  }, 1000)
}

onBeforeUnmount(() => {
  if (timer) window.clearInterval(timer)
})

onMounted(() => {
  const token = getToken()
  if (token && !isJwtExpired(token)) {
    void router.replace('/chat')
    return
  }
  // Signed out because the session was ended from another device.
  if (route.query.ended) notice.value = t('chat.sessionEnded')
  void nextTick(() => userField.value?.focus())
})

/** A short "signed in" moment on the button, then into the app. */
async function finishSignIn(data: Parameters<typeof storeTokenFromAuthResponse>[0]) {
  storeTokenFromAuthResponse(data)
  success.value = true
  await new Promise(resolve => setTimeout(resolve, 350))
  await router.push('/chat')
}

async function handlePasswordLogin() {
  if (!usernameOrPhone.value || !password.value || loading.value) return
  clearError()
  loading.value = true
  try {
    // The backend accepts a username or a phone number here.
    await finishSignIn(await loginWithPassword(usernameOrPhone.value, password.value))
  } catch (e) {
    const message = getErrorMessage(e, t('auth.loginFailed'))
    if (getErrorCode(e) === 'invalid_credentials') fieldError.value = message
    else showError(message)
  } finally {
    loading.value = false
  }
}

function retryAfterSeconds(e: any): number | null {
  const value = Number(e?.response?.headers?.['retry-after'])
  return Number.isFinite(value) && value > 0 ? Math.ceil(value) : null
}

async function sendCode() {
  if (!phoneE164.value) {
    showError(t('auth.invalidPhone'))
    return
  }
  clearError()
  smsSending.value = true
  try {
    await requestSmsCode({ phoneNumber: phoneE164.value })
    startCooldown(60)
    codeSent.value = true
    smsCode.value = ''
  } catch (e) {
    showError(getErrorMessage(e, t('auth.sendCodeFailed')))
    const wait = retryAfterSeconds(e)
    if (wait && wait <= 3600) startCooldown(wait)
  } finally {
    smsSending.value = false
  }
}

function changeNumber() {
  codeSent.value = false
  smsCode.value = ''
  clearError()
}

async function handleSmsLogin() {
  if (!phoneE164.value || smsCode.value.length !== 6 || loading.value || success.value) return
  clearError()
  loading.value = true
  try {
    await finishSignIn(await loginWithSms({ phoneNumber: phoneE164.value, code: smsCode.value }))
  } catch (e) {
    if (getErrorCode(e) === 'no_account') {
      showError(t('auth.noAccountForPhone'))
    } else {
      codeError.value = getErrorCode(e) === 'sms_code_invalid'
      showError(getErrorMessage(e, t('auth.smsLoginFailed')))
    }
  } finally {
    loading.value = false
  }
}
</script>
