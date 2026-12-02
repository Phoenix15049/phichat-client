/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SERVER_ORIGIN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
/** The Apple emoji set served by the app (vite.emoji.ts). */
declare module 'virtual:apple-emoji' {
  /** The image set's folder name under /emoji/. */
  export const EMOJI_SET: string
  /** Every emoji that has an image, as keys (see emojiKey in src/features/emoji/appleEmoji.ts) separated by spaces. */
  export const EMOJI_KEYS: string
}
