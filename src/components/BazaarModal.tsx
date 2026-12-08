import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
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
  handContainerRef?: RefObject<HTMLDivElement | null>
  onPickTile: (index: number) => void
  onClose: () => void
}

interface FlightState {
  phase: 'flipping' | 'flying'
  idx: number
  tile: DominoTileData
  matched: boolean
  startX: number
  startY: number
  targetX: number
  targetY: number
}

function computeHandEmptySlotTarget(
  handEl: HTMLDivElement | null | undefined,
): { targetX: number; targetY: number } {
  const tileW = 44
  const tileH = 88
  const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640
  const gap = isDesktop ? 10 : 8

  if (!handEl) {
    return {
      targetX: Math.round(window.innerWidth / 2 - tileW / 2),
      targetY: Math.round(window.innerHeight - tileH - 8),
    }
  }

  if (handEl.scrollWidth > handEl.clientWidth) {
    handEl.scrollTo({ left: handEl.scrollWidth, behavior: 'smooth' })
  }

  const handRect = handEl.getBoundingClientRect()
  const targetY = Math.round(handRect.bottom - 4 - tileH)
  const children = Array.from(handEl.children) as HTMLElement[]

  if (children.length === 0) {
    return {
      targetX: Math.round(handRect.left + handRect.width / 2 - tileW / 2),
      targetY,
    }
  }

  const lastRect = children[children.length - 1].getBoundingClientRect()
  const rawNextLeft = isDesktop
    ? lastRect.right + gap - (tileW + gap) / 2
    : lastRect.right + gap

  const minLeft = Math.round(handRect.left + 8)
  const maxLeft = Math.round(handRect.right - tileW - 8)
  const targetX = Math.max(minLeft, Math.min(Math.round(rawNextLeft), maxLeft))

  return { targetX, targetY }
}

export function BazaarModal({
  isOpen,
  tiles,
  tileTheme,
  leftEnd,
  rightEnd,
  hintMessage,
  handContainerRef,
  onPickTile,
  onClose,
}: BazaarModalProps) {
  const [flight, setFlight] = useState<FlightState | null>(null)
  const flipTimerRef = useRef<number | null>(null)
  const landTimerRef = useRef<number | null>(null)

  const clearTimers = () => {
    if (flipTimerRef.current) {
      window.clearTimeout(flipTimerRef.current)
      flipTimerRef.current = null
    }
    if (landTimerRef.current) {
      window.clearTimeout(landTimerRef.current)
      landTimerRef.current = null
    }
  }

  useEffect(() => {
    if (!isOpen) {
      clearTimers()
      setFlight(null)
    }
  }, [isOpen])

  useEffect(() => {
    return () => clearTimers()
  }, [])

  const handleTileClick = (idx: number, e: MouseEvent<HTMLButtonElement>) => {
    if (flight || !tiles[idx]) return

    const picked = tiles[idx]
    const matched = canPlayTile(picked, leftEnd, rightEnd)
    const rect = e.currentTarget.getBoundingClientRect()
    const startX = Math.round(rect.left + rect.width / 2 - 22)
    const startY = Math.round(rect.top + rect.height / 2 - 44)
    const { targetX, targetY } = computeHandEmptySlotTarget(
      handContainerRef?.current,
    )

    setFlight({
      phase: 'flipping',
      idx,
      tile: picked,
      matched,
      startX,
      startY,
      targetX,
      targetY,
    })

    flipTimerRef.current = window.setTimeout(() => {
      flipTimerRef.current = null
      setFlight((prev) => (prev ? { ...prev, phase: 'flying' } : null))
    }, 520)

    landTimerRef.current = window.setTimeout(() => {
      landTimerRef.current = null
      setFlight(null)
      onPickTile(idx)
    }, 960)
  }

  const isFlyingMatched = flight?.phase === 'flying' && flight.matched

  return (
    <AnimatePresence>
      {isOpen && tiles.length > 0 && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: isFlyingMatched ? 0 : 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24 }}
            className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.88, opacity: 0, y: 18 }}
              animate={{
                scale: isFlyingMatched ? 0.94 : 1,
                opacity: isFlyingMatched ? 0 : 1,
                y: 0,
              }}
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
                    disabled={flight !== null}
                    onClick={onClose}
                    title="Masaya bax"
                    className="p-1.5 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-emerald-100 disabled:opacity-40 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Çevrilən daşın bildirişi */}
              {flight ? (
                <motion.div
                  key={flight.tile.id}
                  initial={{ opacity: 0, scale: 0.94 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className={`mb-3 px-3 py-1.5 rounded-xl border text-center text-xs font-extrabold ${
                    flight.matched
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                  }`}
                >
                  {flight.matched
                    ? `Açılan daş: [${flight.tile.a} | ${flight.tile.b}] — Masaya uyğundur!`
                    : `Açılan daş: [${flight.tile.a} | ${flight.tile.b}] — Uyğun gəlmədi`}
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

              {/* Bazardakı daşlar */}
              <div className="rounded-2xl bg-[#052219]/90 border border-emerald-500/20 p-3 max-h-[55dvh] overflow-y-auto">
                <div className="grid grid-cols-5 sm:grid-cols-7 gap-2 justify-items-center py-1">
                  {tiles.map((tile, idx) => {
                    const isSelectedTile = flight?.idx === idx
                    const isFlippingHere =
                      isSelectedTile && flight?.phase === 'flipping'
                    const isFlyingAway =
                      isSelectedTile && flight?.phase === 'flying'
                    const isOtherLocked = flight !== null && !isSelectedTile

                    return (
                      <motion.button
                        key={tile.id}
                        type="button"
                        disabled={flight !== null}
                        whileHover={
                          flight === null ? { y: -6, scale: 1.08 } : undefined
                        }
                        whileTap={flight === null ? { scale: 0.9 } : undefined}
                        animate={
                          isFlippingHere
                            ? {
                                rotateY: [90, 0],
                                scale: [1.05, 1.2, 1.15],
                                y: -4,
                              }
                            : {
                                rotateY: 0,
                                scale: 1,
                                y: 0,
                              }
                        }
                        transition={{ duration: 0.26, ease: 'easeOut' }}
                        onClick={(e) => handleTileClick(idx, e)}
                        className={`relative group focus:outline-none rounded-lg ${
                          isFlyingAway
                            ? 'opacity-0 pointer-events-none'
                            : isFlippingHere
                              ? flight?.matched
                                ? 'z-20 ring-2 ring-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.85)]'
                                : 'z-20 ring-2 ring-rose-400 shadow-[0_0_18px_rgba(251,113,133,0.75)]'
                              : isOtherLocked
                                ? 'opacity-55 cursor-default'
                                : 'cursor-pointer'
                        }`}
                      >
                        <DominoTile
                          top={tile.a}
                          bottom={tile.b}
                          theme={tileTheme}
                          size="sm"
                          faceDown={!isFlippingHere}
                        />
                        {!isFlippingHere && !isOtherLocked && (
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

          {/* Çevrilmiş daşın bazardan birbaşa əldəki boş yerə səliqəli uçuşu */}
          {flight?.phase === 'flying' && (
            <div className="fixed inset-0 z-50 pointer-events-none">
              <motion.div
                initial={{
                  x: flight.startX,
                  y: flight.startY,
                  scale: 0.94,
                  opacity: 1,
                }}
                animate={{
                  x: flight.targetX,
                  y: flight.targetY,
                  scale: 1,
                  opacity: flight.matched ? 1 : [1, 1, 0.25],
                }}
                transition={{
                  duration: 0.42,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className={`inline-block rounded-xl ${
                  flight.matched
                    ? 'ring-2 ring-emerald-400 shadow-[0_12px_28px_rgba(52,211,153,0.55)]'
                    : 'ring-2 ring-amber-400/80 shadow-[0_12px_28px_rgba(0,0,0,0.65)]'
                }`}
              >
                <DominoTile
                  top={flight.tile.a}
                  bottom={flight.tile.b}
                  theme={tileTheme}
                  size="md"
                />
              </motion.div>
            </div>
          )}
        </>
      )}
    </AnimatePresence>
  )
}