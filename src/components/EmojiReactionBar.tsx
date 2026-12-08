import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Smile } from 'lucide-react'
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

interface EmojiPickerBarProps {
  onSelectEmoji: (emojiId: ReactionEmojiId) => void
  disabled?: boolean
}

export function EmojiPickerBar({
  onSelectEmoji,
  disabled = false,
}: EmojiPickerBarProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('touchstart', handleOutside)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative shrink-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        title="Reaksiya göndər"
        className={`h-8 w-8 sm:w-auto sm:px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer ${
          open
            ? 'bg-amber-400/25 border-amber-400 text-amber-300'
            : 'bg-black/45 hover:bg-black/65 border-white/15 text-amber-300'
        } ${disabled ? 'opacity-45 cursor-not-allowed' : ''}`}
      >
        <Smile className="w-4 h-4 shrink-0" />
      </button>

      <AnimatePresence>
        {open && !disabled && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.92 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="absolute bottom-full right-0 mb-2 z-50 flex items-center gap-1 p-1.5 rounded-2xl bg-[#072e23]/95 border border-amber-400/45 shadow-2xl backdrop-blur-md"
          >
            {GAME_EMOJIS.map((item) => (
              <motion.button
                key={item.id}
                type="button"
                whileHover={{ scale: 1.2, y: -2 }}
                whileTap={{ scale: 0.88 }}
                onClick={() => {
                  onSelectEmoji(item.id)
                  setOpen(false)
                }}
                title={item.label}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-lg hover:bg-white/15 cursor-pointer"
              >
                {item.emoji}
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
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