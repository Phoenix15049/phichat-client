import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { i18n } from './i18n'
import { ripple } from './directives/ripple'
import { inkCenter } from './directives/inkCenter'
import { setupPwa } from './services/pwa'
import { installEmojiCopy } from './features/emoji/appleEmoji'

import '@fontsource-variable/vazirmatn'
import "./assets/tailwind.css"


createApp(App).use(createPinia()).use(i18n).directive('ripple', ripple).directive('ink-center', inkCenter).use(router).mount('#app')
setupPwa()
installEmojiCopy()
