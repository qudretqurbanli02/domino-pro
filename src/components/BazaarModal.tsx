import { useEffect, useRef, useState, type MouseEvent, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import { Layers, X } from 'lucide-react'
import { DominoTile } from './DominoTile'
import { canPlayTile } from '../engine/dominoEngine'
import type { DominoTileData, TileThemeId } from '../types/domino'

interface BazaarModalProps {
  isOpen: boolean
  tiles: DominoTileData[]
  slots?: (DominoTileData | null)[]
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
  slotIdx: number
  realIdx: number
  tile: DominoTileData
  matched: boolean
  startX: number
  startY: number
  targetX: number
  targetY: number
  fadeOnLand: boolean
}

function getHandContainer(
  handContainerRef?: RefObject<HTMLDivElement | null>,
): HTMLDivElement | null {
  if (handContainerRef?.current) return handContainerRef.current
  if (typeof document !== 'undefined') {
    return document.querySelector('[data-player-hand="true"]')
  }
  return null
}

function computeExactNextSlot(
  handEl: HTMLDivElement | null,
): { targetX: number; targetY: number; fadeOnLand: boolean } {
  const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 640
  const gap = isDesktop ? 10 : 8

  if (!handEl) {
    return {
      targetX: Math.round(window.innerWidth - 64),
      targetY: Math.round(window.innerHeight - 96),
      fadeOnLand: true,
    }
  }

  const handRect = handEl.getBoundingClientRect()
  const tileNodes = Array.from(
    handEl.querySelectorAll('[data-hand-tile="true"]'),
  ) as HTMLElement[]

  if (tileNodes.length === 0) {
    const defaultW = 44
    const defaultH = 88
    return {
      targetX: Math.round(handRect.left + handRect.width / 2 - defaultW / 2),
      targetY: Math.round(handRect.bottom - 4 - defaultH),
      fadeOnLand: false,
    }
  }

  const lastTileEl = tileNodes[tileNodes.length - 1]
  const lastRect = lastTileEl.getBoundingClientRect()
  const tileW = Math.round(lastRect.width) || 44
  const tileH = Math.round(lastRect.height) || 88

  const isOverflowing = handEl.scrollWidth > handEl.clientWidth + 2
  const isCenteredDesktop = isDesktop && !isOverflowing && tileNodes.length <= 7
  const rawNextLeft = isCenteredDesktop
    ? lastRect.right + gap - (tileW + gap) / 2
    : lastRect.right + gap

  const maxVisibleLeft = Math.round(handRect.right - tileW - 6)
  const wouldOverflowRight = rawNextLeft > maxVisibleLeft + 2

  return {
    targetX: wouldOverflowRight ? maxVisibleLeft : Math.round(rawNextLeft),
    targetY: Math.round(lastRect.bottom - tileH),
    fadeOnLand: wouldOverflowRight,
  }
}

export function BazaarModal({
  isOpen,
  tiles,
  slots,
  tileTheme,
  leftEnd,
  rightEnd,
  hintMessage,
  handContainerRef,
  onPickTile,
  onClose,
}: BazaarModalProps) {
  const { t } = useTranslation()
  const [flight, setFlight] = useState<FlightState | null>(null)
  const flipTimerRef = useRef<number | null>(null)
  const landTimerRef = useRef<number | null>(null)
  const latestTilesRef = useRef(tiles)

  useEffect(() => {
    latestTilesRef.current = tiles
  }, [tiles])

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
      const timer = window.setTimeout(() => {
        setFlight(null)
      }, 0)
      return () => window.clearTimeout(timer)
    }
  }, [isOpen])

  useEffect(() => {
    return () => clearTimers()
  }, [])

  const normalizedSlots: (DominoTileData | null)[] = (() => {
    const base: (DominoTileData | null)[] =
      slots && slots.length > 0 ? [...slots] : [...tiles]
    const targetLen = Math.max(14, base.length)
    while (base.length < targetLen) {
      base.push(null)
    }
    return base
  })()

  const handleSlotClick = (
    slotIdx: number,
    slotTile: DominoTileData | null,
    e: MouseEvent<HTMLButtonElement>,
  ) => {
    if (flight || !slotTile) return

    const realIdx = tiles.findIndex((t) => t.id === slotTile.id)
    if (realIdx < 0) return

    const handEl = getHandContainer(handContainerRef)
    if (handEl && handEl.scrollWidth > handEl.clientWidth + 2) {
      handEl.scrollLeft = handEl.scrollWidth
    }

    const matched = canPlayTile(slotTile, leftEnd, rightEnd)
    const rect = e.currentTarget.getBoundingClientRect()
    const startX = Math.round(rect.left + rect.width / 2 - 22)
    const startY = Math.round(rect.top + rect.height / 2 - 44)
    const initialTarget = computeExactNextSlot(handEl)

    setFlight({
      phase: 'flipping',
      slotIdx,
      realIdx,
      tile: slotTile,
      matched,
      startX,
      startY,
      targetX: initialTarget.targetX,
      targetY: initialTarget.targetY,
      fadeOnLand: initialTarget.fadeOnLand,
    })

    flipTimerRef.current = window.setTimeout(() => {
      flipTimerRef.current = null
      const liveHand = getHandContainer(handContainerRef)
      if (liveHand && liveHand.scrollWidth > liveHand.clientWidth + 2) {
        liveHand.scrollLeft = liveHand.scrollWidth
      }
      const exactTarget = computeExactNextSlot(liveHand)
      setFlight((prev) =>
        prev
          ? {
              ...prev,
              phase: 'flying',
              targetX: exactTarget.targetX,
              targetY: exactTarget.targetY,
              fadeOnLand: exactTarget.fadeOnLand,
            }
          : null,
      )
    }, 500)

    landTimerRef.current = window.setTimeout(() => {
      landTimerRef.current = null
      const liveIdx = latestTilesRef.current.findIndex((t) => t.id === slotTile.id)
      setFlight(null)
      if (liveIdx >= 0) {
        onPickTile(liveIdx)
      }
    }, 920)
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
            transition={{ duration: 0.22 }}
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
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-amber-300">
                      {t('bazaar_pick_title')}
                    </h3>
                    {leftEnd !== null && rightEnd !== null && (
                      <p className="text-[11px] text-emerald-100/80">
                        {t('bazaar_open_ends')}:{' '}
                        <strong className="text-amber-300">{leftEnd}</strong> /{' '}
                        <strong className="text-amber-300">{rightEnd}</strong>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-xl bg-black/40 border border-white/10 text-xs font-extrabold text-amber-300">
                    {tiles.length} {t('tiles_unit')}
                  </span>
                  <button
                    type="button"
                    disabled={flight !== null}
                    onClick={onClose}
                    title={t('bazaar_look_board')}
                    className="p-1.5 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-emerald-100 disabled:opacity-40 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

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
                    ? `${t('bazaar_drawn_tile')}: [${flight.tile.a} | ${flight.tile.b}] — ${t('bazaar_tile_matches')}`
                    : `${t('bazaar_drawn_tile')}: [${flight.tile.a} | ${flight.tile.b}] — ${t('bazaar_tile_mismatch')}`}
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

              <div className="rounded-2xl bg-[#052219]/90 border border-emerald-500/25 p-3 max-h-[45vh] overflow-y-auto">
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2 justify-items-center py-1">
                  {normalizedSlots.map((slotTile, slotIdx) => {
                    const isSelectedSlot = flight?.slotIdx === slotIdx
                    const isFlippingHere =
                      isSelectedSlot && flight?.phase === 'flipping'
                    const isFlyingAway =
                      isSelectedSlot && flight?.phase === 'flying'
                    const isEmptySlot = !slotTile || isFlyingAway
                    const isOtherLocked = flight !== null && !isSelectedSlot

                    if (isEmptySlot) {
                      return (
                        <div
                          key={`empty-slot-${slotIdx}`}
                          className="w-9 h-18 rounded-lg border border-dashed border-emerald-300/35 bg-black/20 transition-opacity duration-200"
                        />
                      )
                    }

                    return (
                      <motion.button
                        key={slotTile.id}
                        type="button"
                        aria-label={`${t('bazaar')} #${slotIdx + 1}`}
                        disabled={flight !== null}
                        whileHover={
                          flight === null ? { y: -4, scale: 1.06 } : undefined
                        }
                        whileTap={flight === null ? { scale: 0.92 } : undefined}
                        animate={
                          isFlippingHere
                            ? {
                                rotateY: [90, 0],
                                scale: [1.05, 1.18, 1.12],
                                y: -3,
                              }
                            : {
                                rotateY: 0,
                                scale: 1,
                                y: 0,
                              }
                        }
                        transition={{ duration: 0.25, ease: 'easeOut' }}
                        onClick={(e) => handleSlotClick(slotIdx, slotTile, e)}
                        className={`relative group focus:outline-none rounded-lg ${
                          isFlippingHere
                            ? flight?.matched
                              ? 'z-20 ring-2 ring-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.85)]'
                              : 'z-20 ring-2 ring-rose-400 shadow-[0_0_18px_rgba(251,113,133,0.75)]'
                            : isOtherLocked
                              ? 'opacity-60 cursor-default'
                              : 'cursor-pointer'
                        }`}
                      >
                        <DominoTile
                          top={slotTile.a}
                          bottom={slotTile.b}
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
                {t('bazaar_tap_flip')}
              </p>
            </motion.div>
          </motion.div>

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
                  opacity: flight.matched && !flight.fadeOnLand ? 1 : [1, 0.95, 0],
                }}
                transition={{
                  duration: 0.4,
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