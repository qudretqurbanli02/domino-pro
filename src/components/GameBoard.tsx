import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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

export interface TileFlightOrigin {
  tileId: string
  clientX: number
  clientY: number
}

interface GameBoardProps {
  rootTile: DominoTileData | null
  leftArm: PlacedArmTile[]
  rightArm: PlacedArmTile[]
  latestTileId: string | null
  latestTileOrigin?: TileFlightOrigin | null
  tileTheme: TileThemeId
  tableBorderClass: string
  validDropSides: BoardSide[]
  onSelectDropSide: (side: BoardSide) => void
  statusBanner: string
  isPlayerTurn: boolean
  winningTileId?: string | null
  winningFrom?: 'player' | 'opponent' | null
}

export function GameBoard({
  rootTile,
  leftArm,
  rightArm,
  latestTileId,
  latestTileOrigin = null,
  tileTheme,
  tableBorderClass,
  validDropSides,
  onSelectDropSide,
  statusBanner,
  isPlayerTurn,
  winningTileId = null,
  winningFrom = null,
}: GameBoardProps) {
  const { t } = useTranslation()
  const [zoom, setZoom] = useState(1)
  const arenaRef = useRef<HTMLDivElement | null>(null)
  const boardCanvasRef = useRef<HTMLDivElement | null>(null)
  const [arenaSize, setArenaSize] = useState({ width: 320, height: 320 })
  const [computedOrigin, setComputedOrigin] = useState<{
    tileId: string
    offsetX: number
    offsetY: number
  } | null>(null)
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

  useLayoutEffect(() => {
    if (!latestTileId || !latestTileOrigin || latestTileOrigin.tileId !== latestTileId) {
      setComputedOrigin(null)
      return
    }
    const boardEl = boardCanvasRef.current
    const targetTile = layout.tiles.find((t) => t.id === latestTileId)
    if (!boardEl || !targetTile) {
      setComputedOrigin(null)
      return
    }
    const boardRect = boardEl.getBoundingClientRect()
    const targetScreenX = boardRect.left + (centerX + targetTile.cx) * effectiveScale
    const targetScreenY = boardRect.top + (centerY + targetTile.cy) * effectiveScale
    setComputedOrigin({
      tileId: latestTileId,
      offsetX: (latestTileOrigin.clientX - targetScreenX) / effectiveScale,
      offsetY: (latestTileOrigin.clientY - targetScreenY) / effectiveScale,
    })
  }, [latestTileId, latestTileOrigin, layout.tiles, centerX, centerY, effectiveScale])

  const showLeftSlot =
    rootTile !== null && validDropSides.includes('left') && layout.leftDropTarget
  const showRightSlot =
    (rootTile === null && validDropSides.includes('right') && layout.leftDropTarget) ||
    (rootTile !== null && validDropSides.includes('right') && layout.rightDropTarget)

  return (
    <div
      className={`flex-1 min-h-0 max-w-4xl w-full mx-auto my-1.5 rounded-3xl border-2 ${tableBorderClass} bg-black/25 backdrop-blur-xs relative overflow-hidden flex flex-col`}
    >
      {/* Top Status & Zoom Controls — Sabit hündürlük (h-10 shrink-0) */}
      <div className="h-10 shrink-0 flex items-center justify-between px-3 pt-1.5 pb-1 z-10 gap-2">
        <div
          className={`min-w-0 truncate whitespace-nowrap px-3 py-1 rounded-full text-[11px] font-bold border transition-colors ${
            isPlayerTurn
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
              : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
          }`}
        >
          {statusBanner}
        </div>

        <div className="shrink-0 flex items-center gap-1 bg-black/40 border border-white/10 rounded-xl p-1">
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
              ref={boardCanvasRef}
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
                  const exactOrigin =
                    computedOrigin && computedOrigin.tileId === tile.id
                      ? computedOrigin
                      : null
                  const startOffsetX = exactOrigin ? exactOrigin.offsetX : 0
                  const startOffsetY = exactOrigin
                    ? exactOrigin.offsetY
                    : isFromPlayer
                      ? travelDistance - tile.cy
                      : -travelDistance - tile.cy

                  const isWinningTile = Boolean(
                    winningTileId && tile.id === winningTileId,
                  )
                  const centerOffsetX = canvasWidth / 2 - (centerX + tile.cx)
                  const centerOffsetY = canvasHeight / 2 - (centerY + tile.cy)
                  const winFromBottom = winningFrom !== 'opponent'
                  const winStartY =
                    centerOffsetY +
                    (winFromBottom ? travelDistance : -travelDistance)
                  const centerZoomScale = Math.min(
                    2.6,
                    Math.max(1.95, 1.85 / effectiveScale),
                  )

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
                        isWinningTile
                          ? {
                              x: centerOffsetX,
                              y: winStartY,
                              scale: 0.9,
                              rotate: winFromBottom ? -10 : 10,
                              opacity: 0.95,
                            }
                          : tile.isLatest
                            ? {
                                x: startOffsetX,
                                y: startOffsetY,
                                scale: 1.04,
                                rotate: isFromPlayer ? -10 : 10,
                                opacity: 0.95,
                              }
                            : { scale: 0.9, opacity: 0 }
                      }
                      animate={
                        isWinningTile
                          ? {
                              x: [
                                centerOffsetX,
                                centerOffsetX,
                                centerOffsetX,
                                0,
                              ],
                              y: [
                                winStartY,
                                centerOffsetY,
                                centerOffsetY,
                                0,
                              ],
                              scale: [
                                0.9,
                                centerZoomScale,
                                centerZoomScale,
                                1,
                              ],
                              rotate: [winFromBottom ? -10 : 10, 0, 0, 0],
                              opacity: [0.95, 1, 1, 1],
                            }
                          : isEndChoiceTile
                            ? {
                                x: 0,
                                y: 0,
                                scale: [1.1, 1.18, 1.1],
                                rotate: 0,
                                opacity: 1,
                              }
                            : tile.isLatest
                              ? {
                                  x: [startOffsetX, startOffsetX * 0.46, 0],
                                  y: [startOffsetY, startOffsetY * 0.46 - 18, 0],
                                  scale: [1.04, 1.24, 1],
                                  rotate: [isFromPlayer ? -10 : 10, isFromPlayer ? 4 : -4, 0],
                                  opacity: [0.95, 1, 1],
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
                        isWinningTile
                          ? {
                              duration: 2.1,
                              times: [0, 0.22, 0.7, 1],
                              ease: [0.22, 1, 0.36, 1],
                            }
                          : isEndChoiceTile
                            ? {
                                scale: {
                                  repeat: Infinity,
                                  duration: 1.1,
                                  ease: 'easeInOut',
                                },
                              }
                            : tile.isLatest
                              ? {
                                  duration: 0.78,
                                  times: [0, 0.52, 1],
                                  ease: [0.22, 1, 0.36, 1],
                                }
                              : { duration: 1.08 }
                      }
                      style={{
                        position: 'absolute',
                        left: centerX + tile.cx - halfW,
                        top: centerY + tile.cy - halfH,
                        zIndex: isWinningTile
                          ? 40
                          : isEndChoiceTile
                            ? 25
                            : tile.isLatest
                              ? 15
                              : 1,
                      }}
                      className={
                        isWinningTile
                          ? 'ring-[3px] ring-amber-400 rounded-xl shadow-[0_0_28px_rgba(251,191,36,0.95)]'
                          : isEndChoiceTile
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


    </div>
  )
}
