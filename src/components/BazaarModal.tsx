import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Layers, X } from 'lucide-react'
import { DominoTile } from './DominoTile'
import { canPlayTile } from '../engine/dominoEngine'
import type { DominoTileData, TileThemeId } from '../types/domino'

interface BazaarModalProps {
  isOpen: boolean
  tiles: DominoTileData[]
  tileTheme: TileThemeId
  leftEnd: number | null
  rightEnd: number | null
  hintMessage?: string | null
  onPickTile: (index: number) => void
  onClose: () => void
}

export function BazaarModal({
  isOpen,
  tiles,
  tileTheme,
  leftEnd,
  rightEnd,
  hintMessage,
  onPickTile,
  onClose,
}: BazaarModalProps) {
  const [revealedIndex, setRevealedIndex] = useState<number | null>(null)
  const revealTimerRef = useRef<number | null>(null)

  useEffect(() => {
    if (!isOpen) {
      if (revealTimerRef.current) {
        window.clearTimeout(revealTimerRef.current)
        revealTimerRef.current = null
      }
      setRevealedIndex(null)
    }
  }, [isOpen])

  useEffect(() => {
    return () => {
      if (revealTimerRef.current) {
        window.clearTimeout(revealTimerRef.current)
      }
    }
  }, [])

  const revealedTile =
    revealedIndex !== null && tiles[revealedIndex] ? tiles[revealedIndex] : null
  const isRevealedMatch = revealedTile
    ? canPlayTile(revealedTile, leftEnd, rightEnd)
    : false

  const handleTileClick = (idx: number) => {
    if (revealedIndex !== null || !tiles[idx]) return

    const picked = tiles[idx]
    const matched = canPlayTile(picked, leftEnd, rightEnd)
    setRevealedIndex(idx)

    revealTimerRef.current = window.setTimeout(
      () => {
        revealTimerRef.current = null
        setRevealedIndex(null)
        onPickTile(idx)
      },
      matched ? 850 : 720,
    )
  }

  return (
    <AnimatePresence>
      {isOpen && tiles.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.88, opacity: 0, y: 18 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            className="w-full max-w-md rounded-3xl bg-[#0b3f30]/95 border-2 border-amber-400/50 p-4 sm:p-5 shadow-2xl"
          >
            {/* Başlıq və Bağla düyməsi */}
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-amber-300">
                    Bazardan daş seçin
                  </h3>
                  {leftEnd !== null && rightEnd !== null && (
                    <p className="text-[11px] text-emerald-100/80">
                      Masadakı açıq uclar:{' '}
                      <strong className="text-amber-300">{leftEnd}</strong> və{' '}
                      <strong className="text-amber-300">{rightEnd}</strong>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl bg-black/40 border border-white/10 text-xs font-extrabold text-amber-300">
                  {tiles.length} daş
                </span>
                <button
                  type="button"
                  disabled={revealedIndex !== null}
                  onClick={onClose}
                  title="Masaya bax"
                  className="p-1.5 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-emerald-100 disabled:opacity-40 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Açılan daşın nəticəsi və ya əvvəlki bildiriş */}
            {revealedTile ? (
              <motion.div
                key={revealedTile.id}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                className={`mb-3 px-3 py-1.5 rounded-xl border text-center text-xs font-extrabold ${
                  isRevealedMatch
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                }`}
              >
                {isRevealedMatch
                  ? `Açılan daş: [${revealedTile.a} | ${revealedTile.b}] — Masaya uyğundur!`
                  : `Açılan daş: [${revealedTile.a} | ${revealedTile.b}] — Uyğun gəlmədi`}
              </motion.div>
            ) : (
              hintMessage && (
                <motion.div
                  key={hintMessage}
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-3 px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/35 text-center text-[11px] font-bold text-amber-200"
                >
                  {hintMessage}
                </motion.div>
              )
            )}

            {/* Bazardakı daşlar — toxunulan daş çevrilib üzüaçıq göstərilir */}
            <div className="rounded-2xl bg-[#052219]/90 border border-emerald-500/20 p-3 max-h-[55dvh] overflow-y-auto">
              <div className="grid grid-cols-5 sm:grid-cols-7 gap-2 justify-items-center py-1">
                {tiles.map((tile, idx) => {
                  const isFlipped = revealedIndex === idx
                  const isLocked = revealedIndex !== null && !isFlipped

                  return (
                    <motion.button
                      key={tile.id}
                      type="button"
                      disabled={revealedIndex !== null}
                      whileHover={revealedIndex === null ? { y: -6, scale: 1.08 } : undefined}
                      whileTap={revealedIndex === null ? { scale: 0.9 } : undefined}
                      animate={
                        isFlipped
                          ? {
                              rotateY: [90, 0],
                              scale: [1.05, 1.24, 1.18],
                              y: -4,
                            }
                          : {
                              rotateY: 0,
                              scale: 1,
                              y: 0,
                            }
                      }
                      transition={{ duration: 0.28, ease: 'easeOut' }}
                      onClick={() => handleTileClick(idx)}
                      className={`relative group focus:outline-none rounded-lg ${
                        isFlipped
                          ? isRevealedMatch
                            ? 'z-20 ring-2 ring-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.85)]'
                            : 'z-20 ring-2 ring-rose-400 shadow-[0_0_18px_rgba(251,113,133,0.75)]'
                          : isLocked
                            ? 'opacity-55 cursor-default'
                            : 'cursor-pointer'
                      }`}
                    >
                      <DominoTile
                        top={tile.a}
                        bottom={tile.b}
                        theme={tileTheme}
                        size="sm"
                        faceDown={!isFlipped}
                      />
                      {!isFlipped && !isLocked && (
                        <span className="absolute inset-0 rounded-lg ring-0 group-hover:ring-2 ring-amber-400/80 transition pointer-events-none" />
                      )}
                    </motion.button>
                  )
                })}
              </div>
            </div>

            <p className="text-center text-[11px] text-emerald-200/75 mt-2.5">
              İstədiyiniz daşa toxunaraq çevirin
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
