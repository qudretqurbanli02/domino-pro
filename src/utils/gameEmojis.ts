import type { ReactionEmojiId } from '../lib/multiplayerApi'

export const GAME_EMOJIS: {
  id: ReactionEmojiId
  emoji: string
  label: string
}[] = [
  { id: 'laugh', emoji: '😂', label: 'Gülmək' },
  { id: 'cool', emoji: '😎', label: 'Əla' },
  { id: 'think', emoji: '🤔', label: 'Düşüncə' },
  { id: 'wow', emoji: '😮', label: 'Təəccüb' },
  { id: 'clap', emoji: '👏', label: 'Alqış' },
  { id: 'stressed', emoji: '😖', label: 'Çətinlik' },
]

export function getEmojiChar(id: ReactionEmojiId): string {
  return GAME_EMOJIS.find((item) => item.id === id)?.emoji ?? '😂'
}
