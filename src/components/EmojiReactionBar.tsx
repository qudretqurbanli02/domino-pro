import { AnimatePresence, motion } from 'framer-motion'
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
]

export function getEmojiChar(id: ReactionEmojiId): string {
  return GAME_EMOJIS.find((item) => item.id === id)?.emoji ?? '😂'
}

interface EmojiPickerBarProps {
  onSelectEmoji: (emojiId: ReactionEmojiId) => void
  disabled?: boolean
}

export function EmojiPickerBar({
  onSelectEmoji,
  disabled = false,
}: EmojiPickerBarProps) {
  return (
    <div className="flex items-center gap-1 px-1.5 py-1 rounded-2xl bg-black/45 border border-white/15 backdrop-blur-xs">
      {GAME_EMOJIS.map((item) => (
        <motion.button
          key={item.id}
          type="button"
          disabled={disabled}
          whileHover={disabled ? undefined : { scale: 1.22, y: -2 }}
          whileTap={disabled ? undefined : { scale: 0.88 }}
          onClick={() => onSelectEmoji(item.id)}
          title={item.label}
          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-xl flex items-center justify-center text-base sm:text-lg transition ${
            disabled
              ? 'opacity-45 cursor-not-allowed'
              : 'hover:bg-white/15 cursor-pointer'
          }`}
        >
          {item.emoji}
        </motion.button>
      ))}
    </div>
  )
}

interface OpponentReactionBubbleProps {
  emojiId: ReactionEmojiId | null
  reactionKey: string | null
  senderLabel?: string
}

export function OpponentReactionBubble({
  emojiId,
  reactionKey,
  senderLabel,
}: OpponentReactionBubbleProps) {
  return (
    <AnimatePresence mode="wait">
      {emojiId && reactionKey && (
        <motion.div
          key={reactionKey}
          initial={{ opacity: 0, scale: 0.4, y: 12 }}
          animate={{
            opacity: 1,
            scale: [1.2, 0.96, 1.05, 1],
            y: [12, -4, 0, -2],
          }}
          exit={{ opacity: 0, scale: 0.65, y: -14 }}
          transition={{ duration: 0.28, ease: 'easeOut' }}
          className="pointer-events-none z-40 flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-[#062a1f]/95 border-2 border-amber-400/70 shadow-[0_10px_28px_rgba(0,0,0,0.55)]"
        >
          <span className="text-2xl sm:text-3xl leading-none">
            {getEmojiChar(emojiId)}
          </span>
          {senderLabel && (
            <span className="text-[10px] font-extrabold text-amber-300 pr-0.5">
              {senderLabel}
            </span>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
