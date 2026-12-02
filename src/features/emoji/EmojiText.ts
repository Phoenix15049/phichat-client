import { defineComponent, h, type PropType } from 'vue'
import { splitEmoji } from './appleEmoji'

/**
 * Text with its emoji drawn as Apple pictures (see appleEmoji.ts). Renders bare text nodes and
 * <img> elements, no wrapper, so it fits anywhere plain text did ({{ text }} -> <EmojiText :text />).
 */
export default defineComponent({
  name: 'EmojiText',
  props: {
    text: { type: String as PropType<string | null | undefined>, default: '' }
  },
  setup(props) {
    return () => {
      const text = props.text ?? ''
      if (!text) return null
      const parts = splitEmoji(text)
      if (parts.length === 1 && parts[0].t === 'text') return text
      return parts.map(part =>
        part.t === 'text'
          ? part.s
          : h('img', { class: 'emoji', src: part.src, alt: part.s, draggable: false, 'data-emoji': '' })
      )
    }
  }
})
