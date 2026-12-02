import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import type { Plugin } from 'vite'

/*
 * The Apple emoji set (as in Telegram), served from this app itself: never from a CDN, which would
 * learn which emoji people write. The images come from the emoji-datasource-apple package and are
 * served under /emoji/<set>/<key>.png, where the key is the emoji's code points in lower-case hex
 * without the U+FE0F variation selector, joined by "-" (the same key src/features/emoji/appleEmoji.ts
 * builds from text). The list of keys is the virtual module "virtual:apple-emoji".
 */

/** Bumped with the image set, so browsers fetch the new pictures instead of their cached ones. */
export const EMOJI_SET = 'apple-16'

const VIRTUAL_ID = 'virtual:apple-emoji'
const RESOLVED_ID = '\0' + VIRTUAL_ID

interface EmojiImage {
  unified: string
  image: string
  has_img_apple?: boolean
}

interface EmojiEntry extends EmojiImage {
  skin_variations?: Record<string, EmojiImage>
}

function keyOf(unified: string): string {
  return unified.toLowerCase().split('-').filter(part => part !== 'fe0f').join('-')
}

/** Key -> the PNG on disk. */
function loadImages(): Map<string, string> {
  const require = createRequire(import.meta.url)
  const root = path.dirname(require.resolve('emoji-datasource-apple/package.json'))
  const imageDir = path.join(root, 'img', 'apple', '64')
  const entries = JSON.parse(fs.readFileSync(path.join(root, 'emoji.json'), 'utf8')) as EmojiEntry[]
  const images = new Map<string, string>()

  const add = (emoji: EmojiImage) => {
    if (!emoji.has_img_apple || !emoji.image) return
    const file = path.join(imageDir, emoji.image)
    if (fs.existsSync(file)) images.set(keyOf(emoji.unified), file)
  }

  for (const entry of entries) {
    add(entry)
    for (const variation of Object.values(entry.skin_variations ?? {})) add(variation)
  }
  return images
}

export function appleEmoji(): Plugin {
  let images: Map<string, string> | null = null
  const table = () => (images ??= loadImages())
  const prefix = `/emoji/${EMOJI_SET}/`

  return {
    name: 'phichat-apple-emoji',

    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null
    },

    load(id) {
      if (id !== RESOLVED_ID) return null
      return `export const EMOJI_SET = ${JSON.stringify(EMOJI_SET)}\n`
        + `export const EMOJI_KEYS = ${JSON.stringify([...table().keys()].join(' '))}\n`
    },

    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const url = request.url?.split('?')[0] ?? ''
        if (!url.startsWith(prefix) || !url.endsWith('.png')) return next()
        const file = table().get(url.slice(prefix.length, -4))
        if (!file) {
          response.statusCode = 404
          response.end()
          return
        }
        response.setHeader('Content-Type', 'image/png')
        response.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
        fs.createReadStream(file).pipe(response)
      })
    },

    generateBundle() {
      for (const [key, file] of table()) {
        this.emitFile({ type: 'asset', fileName: `emoji/${EMOJI_SET}/${key}.png`, source: fs.readFileSync(file) })
      }
    }
  }
}
