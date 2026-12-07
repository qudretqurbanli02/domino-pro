import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { motion } from 'framer-motion'
import { Plus, ZoomIn, ZoomOut } from 'lucide-react'
import { DominoTile } from './DominoTile'
import { computeSnakeBoardLayout } from '../engine/dominoEngine'
import type {
  BoardSide,
  DominoTileData,
  PlacedArmTile,
  TileThemeId,
} from '../types/domino'

interface GameBoardProps {
  rootTile: DominoTileData | null
  leftArm: PlacedArmTile[]
  rightArm: PlacedArmTile[]
  latestTileId: string | null
  tileTheme: TileThemeId
  tableBorderClass: string
  validDropSides: BoardSide[]
  onSelectDropSide: (side: BoardSide) => void
  statusBanner: string
  isPlayerTurn: boolean
}

export function GameBoard({
  rootTile,
  leftArm,
  rightArm,
  latestTileId,
  tileTheme,
  tableBorderClass,
  validDropSides,
  onSelectDropSide,
  statusBanner,
  isPlayerTurn,
}: GameBoardProps) {
  const { t } = useTranslation()
  const [zoom, setZoom] = useState(1)
  const arenaRef = useRef<HTMLDivElement | null>(null)
  const [arenaSize, setArenaSize] = useState({ width: 320, height: 320 })
  const [isMobile, setIsMobile] = useState(
    typeof window !== 'undefined' ? window.innerWidth < 640 : true,
  )

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640)
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    const el = arenaRef.current
    if (!el) return
    const updateSize = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setArenaSize({ width: rect.width, height: rect.height })
      }
    }
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const layout = useMemo(
    () =>
      computeSnakeBoardLayout(
        rootTile,
        leftArm,
        rightArm,
        latestTileId,
        isMobile,
      ),
    [rootTile, leftArm, rightArm, latestTileId, isMobile],
  )

  const canvasWidth = Math.max(300, layout.bounds.maxX - layout.bounds.minX + 48)
  const canvasHeight = Math.max(200, layout.bounds.maxY - layout.bounds.minY + 48)
  const centerX = canvasWidth / 2 - (layout.bounds.minX + layout.bounds.maxX) / 2
  const centerY = canvasHeight / 2 - (layout.bounds.minY + layout.bounds.maxY) / 2

  const availW = Math.max(180, arenaSize.width - 16)
  const availH = Math.max(160, arenaSize.height - 16)
  const autoScale = Math.min(1, availW / canvasWidth, availH / canvasHeight)
  const effectiveScale = Math.max(0.35, +(autoScale * zoom).toFixed(3))

  const showLeftSlot =
    rootTile !== null && validDropSides.includes('left') && layout.leftDropTarget
  const showRightSlot =
    (rootTile === null && validDropSides.includes('right') && layout.leftDropTarget) ||
    (rootTile !== null && validDropSides.includes('right') && layout.rightDropTarget)

  return (
    <div
      className={`flex-1 min-h-0 max-w-4xl w-full mx-auto my-1.5 rounded-3xl border-2 ${tableBorderClass} bg-black/25 backdrop-blur-xs relative overflow-hidden flex flex-col`}
    >
      {/* Top Status & Zoom Controls */}
      <div className="shrink-0 flex items-center justify-between px-3 pt-2 pb-1 z-10 gap-2">
        <div
          className={`px-3 py-1 rounded-full text-[11px] font-bold border transition ${
            isPlayerTurn
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
          }`}
        >
          {statusBanner}
        </div>

        <div className="flex items-center gap-1 bg-black/40 border border-white/10 rounded-xl p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}
            className="p-1 text-emerald-100 hover:text-amber-300 cursor-pointer"
            title="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[10px] font-bold text-amber-300 px-1">
            {Math.round(effectiveScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
            className="p-1 text-emerald-100 hover:text-amber-300 cursor-pointer"
            title="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Fixed-Bound Auto-Scaling Arena */}
      <div ref={arenaRef} className="flex-1 min-h-0 w-full overflow-auto p-2">
        <div className="min-w-full min-h-full flex items-center justify-center">
          <div
            style={{
              width: canvasWidth * effectiveScale,
              height: canvasHeight * effectiveScale,
            }}
            className="relative flex items-center justify-center shrink-0 transition-all duration-1000"
          >
            <div
              style={{
                width: canvasWidth,
                height: canvasHeight,
                transform: `scale(${effectiveScale})`,
                transformOrigin: 'center center',
              }}
              className="relative shrink-0"
            >
              {/* Empty Table Initial Drop Target */}
              {rootTile === null && showRightSlot && layout.leftDropTarget && (
                <motion.button
                  type="button"
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: [1, 1.05, 1], opacity: 1 }}
                  transition={{ repeat: Infinity, duration: 9.6 }}
                  onClick={() => onSelectDropSide('right')}
                  style={{
                    left: centerX + layout.leftDropTarget.cx - 48,
                    top: centerY + layout.leftDropTarget.cy - 24,
                  }}
                  className="absolute w-24 h-12 rounded-xl border-2 border-dashed border-amber-400 bg-amber-400/15 text-amber-200 text-xs font-extrabold flex items-center justify-center gap-1 shadow-lg cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  {t('your_turn')}
                </motion.button>
              )}

              {/* Placed Domino Chain with Realistic Throw-to-Board Animation */}
              {(() => {
                const isBothEndsChoice =
                  rootTile !== null && validDropSides.length === 2
                const leftEndTileId =
                  leftArm.length > 0
                    ? leftArm[leftArm.length - 1].id
                    : rootTile?.id ?? null
                const rightEndTileId =
                  rightArm.length > 0
                    ? rightArm[rightArm.length - 1].id
                    : rootTile?.id ?? null

                return layout.tiles.map((tile) => {
                  const halfW = tile.orientation === 'horizontal' ? 36 : 18
                  const halfH = tile.orientation === 'horizontal' ? 18 : 36
                  const isFromPlayer = !isPlayerTurn
                  const travelDistance = Math.max(
                    195,
                    (arenaSize.height * 0.62) / effectiveScale,
                  )
                  const startOffsetX = -tile.cx * 0.55
                  const startOffsetY = isFromPlayer
                    ? travelDistance - tile.cy
                    : -travelDistance - tile.cy

                  const isLeftChoiceTile =
                    isBothEndsChoice && tile.id === leftEndTileId
                  const isRightChoiceTile =
                    isBothEndsChoice && tile.id === rightEndTileId
                  const isEndChoiceTile = isLeftChoiceTile || isRightChoiceTile

                  return (
                    <motion.div
                      key={tile.id}
                      onClick={() => {
                        if (!isEndChoiceTile) return
                        if (isLeftChoiceTile && !isRightChoiceTile) {
                          onSelectDropSide('left')
                        } else if (isRightChoiceTile && !isLeftChoiceTile) {
                          onSelectDropSide('right')
                        }
                      }}
                      initial={
                        tile.isLatest
                          ? {
                              x: startOffsetX,
                              y: startOffsetY,
                              scale: 1.32,
                              rotate: isFromPlayer ? -14 : 14,
                              opacity: 0.85,
                            }
                          : { scale: 0.9, opacity: 0 }
                      }
                      animate={
                        isEndChoiceTile
                          ? {
                              x: 0,
                              y: 0,
                              scale: [1.1, 1.18, 1.1],
                              rotate: 0,
                              opacity: 1,
                            }
                          : {
                              x: 0,
                              y: 0,
                              scale: 1,
                              rotate: 0,
                              opacity: 1,
                            }
                      }
                      transition={
                        isEndChoiceTile
                          ? {
                              scale: {
                                repeat: Infinity,
                                duration: 1.1,
                                ease: 'easeInOut',
                              },
                            }
                          : tile.isLatest
                            ? {
                                type: 'spring',
                                stiffness: 286,
                                damping: 30,
                                mass: 0.75,
                              }
                            : { duration: 1.08 }
                      }
                      style={{
                        position: 'absolute',
                        left: centerX + tile.cx - halfW,
                        top: centerY + tile.cy - halfH,
                        zIndex: isEndChoiceTile ? 25 : tile.isLatest ? 15 : 1,
                      }}
                      className={
                        isEndChoiceTile
                          ? 'ring-[3px] ring-amber-400 rounded-xl shadow-[0_0_24px_rgba(251,191,36,0.95)] cursor-pointer'
                          : tile.isLatest
                            ? 'ring-2 ring-amber-400 rounded-xl shadow-[0_0_18px_rgba(251,191,36,0.65)]'
                            : ''
                      }
                    >
                      <DominoTile
                        top={tile.displayTop}
                        bottom={tile.displayBottom}
                        theme={tileTheme}
                        orientation={tile.orientation}
                        size="sm"
                      />
                    </motion.div>
                  )
                })
              })()}

              {/* Left Open End Drop Slot */}
              {showLeftSlot && layout.leftDropTarget && (
                <motion.button
                  type="button"
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: [1, 1.08, 1], opacity: 1 }}
                  transition={{ repeat: Infinity, duration: 31.2 }}
                  onClick={() => onSelectDropSide('left')}
                  style={{
                    left: centerX + layout.leftDropTarget.cx - 24,
                    top: centerY + layout.leftDropTarget.cy - 18,
                  }}
                  className="absolute w-12 h-9 rounded-lg border-2 border-dashed border-amber-300 bg-amber-400/25 hover:bg-amber-400/40 text-amber-100 text-[10px] font-black flex items-center justify-center shadow-lg cursor-pointer z-20"
                >
                  +{layout.leftDropTarget.expectedValue}
                </motion.button>
              )}

              {/* Right Open End Drop Slot */}
              {rootTile !== null && showRightSlot && layout.rightDropTarget && (
                <motion.button
                  type="button"
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: [1, 1.08, 1], opacity: 1 }}
                  transition={{ repeat: Infinity, duration: 31.2 }}
                  onClick={() => onSelectDropSide('right')}
                  style={{
                    left: centerX + layout.rightDropTarget.cx - 24,
                    top: centerY + layout.rightDropTarget.cy - 18,
                  }}
                  className="absolute w-12 h-9 rounded-lg border-2 border-dashed border-amber-300 bg-amber-400/25 hover:bg-amber-400/40 text-amber-100 text-[10px] font-black flex items-center justify-center shadow-lg cursor-pointer z-20"
                >
                  +{layout.rightDropTarget.expectedValue}
                </motion.button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Explicit Left / Right Quick Action Bar when a tile fits BOTH ends */}
      {validDropSides.length === 2 && (
        <div className="shrink-0 pb-2 px-3 flex items-center justify-center gap-3 z-20">
          <button
            type="button"
            onClick={() => onSelectDropSide('left')}
            className="px-4 py-1.5 rounded-xl bg-amber-400 text-[#052219] text-xs font-black shadow-lg cursor-pointer"
          >
            {'\u2190'} {t('left_end')}
          </button>
          <button
            type="button"
            onClick={() => onSelectDropSide('right')}
            className="px-4 py-1.5 rounded-xl bg-amber-400 text-[#052219] text-xs font-black shadow-lg cursor-pointer"
          >
            {t('right_end')} {'\u2192'}
          </button>
        </div>
      )}
    </div>
  )
}
