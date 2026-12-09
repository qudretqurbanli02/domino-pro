import { Crown, Eye, Sparkles, X, Check } from 'lucide-react'
import {
  getLuxuryTableMeta,
  getLuxuryTileMeta,
  type LuxuryTableVisualMeta,
  type LuxuryTileVisualMeta,
} from '../utils/luxuryThemes'

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  0: [],
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [26, 26],
    [74, 26],
    [50, 50],
    [26, 74],
    [74, 74],
  ],
  6: [
    [28, 22],
    [72, 22],
    [28, 50],
    [72, 50],
    [28, 78],
    [72, 78],
  ],
}

function MiniPipGrid({
  value,
  pipColor,
  pipGlow,
  large = false,
}: {
  value: number
  pipColor: string
  pipGlow: string
  large?: boolean
}) {
  const coords = PIP_POSITIONS[value] || []
  const sizeClass = large ? 'w-2.5 h-2.5' : 'w-1.5 h-1.5'
  return (
    <div className="relative w-full h-full">
      {coords.map(([x, y], idx) => (
        <span
          key={idx}
          style={{
            left: `${x}%`,
            top: `${y}%`,
            backgroundColor: pipColor,
            boxShadow: pipGlow,
          }}
          className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full ${sizeClass}`}
        />
      ))}
    </div>
  )
}

function SculptedDominoPair({
  tileMeta,
  large = false,
}: {
  tileMeta: LuxuryTileVisualMeta
  large?: boolean
}) {
  const tileW = large ? 'w-[60px]' : 'w-[38px]'
  const tileH = large ? 'h-[120px]' : 'h-[76px]'

  return (
    <div
      className={`relative z-10 flex items-center gap-3 mt-1.5 ${
        tileMeta.tier !== 'standard' ? 'promax-float-tile' : ''
      }`}
    >
      <div
        style={{
          background: tileMeta.tileFaceBg,
          borderColor: tileMeta.tileBorderColor,
          boxShadow: tileMeta.tileBevelShadow,
        }}
        className={`relative ${tileW} ${tileH} rounded-xl border-2 p-1 flex flex-col justify-between -rotate-6 overflow-hidden ${
          tileMeta.isMarble ? 'promax-marble-veins' : ''
        }`}
      >
        <div
          style={{
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 55%)',
          }}
          className="absolute inset-0 pointer-events-none"
        />
        <div className="flex-1 relative z-10">
          <MiniPipGrid
            value={6}
            pipColor={tileMeta.pipColor}
            pipGlow={tileMeta.pipGlow}
            large={large}
          />
        </div>
        <div className="relative z-10 h-[2.5px] w-full my-0.5 flex items-center justify-center">
          <div style={{ background: tileMeta.dividerColor }} className="w-full h-full rounded-full" />
          <span
            style={{ backgroundColor: tileMeta.spinnerColor }}
            className="absolute w-1.5 h-1.5 rounded-full border border-black/40 shadow-sm"
          />
        </div>
        <div className="flex-1 relative z-10">
          <MiniPipGrid
            value={6}
            pipColor={tileMeta.pipColor}
            pipGlow={tileMeta.pipGlow}
            large={large}
          />
        </div>
      </div>

      <div
        style={{
          background: tileMeta.tileFaceBg,
          borderColor: tileMeta.tileBorderColor,
          boxShadow: tileMeta.tileBevelShadow,
        }}
        className={`relative ${tileW} ${tileH} rounded-xl border-2 p-1 flex flex-col justify-between rotate-6 overflow-hidden ${
          tileMeta.isMarble ? 'promax-marble-veins' : ''
        }`}
      >
        <div
          style={{
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 55%)',
          }}
          className="absolute inset-0 pointer-events-none"
        />
        <div className="flex-1 relative z-10">
          <MiniPipGrid
            value={5}
            pipColor={tileMeta.pipColor}
            pipGlow={tileMeta.pipGlow}
            large={large}
          />
        </div>
        <div className="relative z-10 h-[2.5px] w-full my-0.5 flex items-center justify-center">
          <div style={{ background: tileMeta.dividerColor }} className="w-full h-full rounded-full" />
          <span
            style={{ backgroundColor: tileMeta.spinnerColor }}
            className="absolute w-1.5 h-1.5 rounded-full border border-black/40 shadow-sm"
          />
        </div>
        <div className="flex-1 relative z-10">
          <MiniPipGrid
            value={3}
            pipColor={tileMeta.pipColor}
            pipGlow={tileMeta.pipGlow}
            large={large}
          />
        </div>
      </div>
    </div>
  )
}

export function LuxuryTableStage({
  id,
  price = 0,
  large = false,
  onInspect,
}: {
  id: string
  price?: number
  large?: boolean
  onInspect?: () => void
}) {
  const meta: LuxuryTableVisualMeta = getLuxuryTableMeta(id, price)
  const boxHeight = large ? 'h-52' : 'h-32'
  const tableHeight = large ? 'h-40' : 'h-24'

  return (
    <div
      className={`relative w-full ${boxHeight} rounded-2xl bg-black/45 border border-white/15 px-2.5 pt-5 pb-2 flex items-center justify-center overflow-hidden select-none`}
    >
      <div
        style={{
          background: `radial-gradient(circle at 50% 50%, ${meta.spotlightColor}, transparent 72%)`,
        }}
        className="absolute inset-0 pointer-events-none"
      />

      <div
        style={{
          background: meta.outerTrimGradient,
          boxShadow: meta.tableBaseShadow,
        }}
        className={`relative w-full ${tableHeight} rounded-2xl p-[3px] ${
          meta.tier !== 'standard' ? 'promax-table-3d' : ''
        } ${meta.hasShimmer ? 'promax-shine-overlay' : ''}`}
      >
        <div
          style={{ background: meta.surfaceBg }}
          className="relative w-full h-full rounded-[13px] promax-felt-pattern flex items-center justify-center overflow-hidden"
        >
          <div
            style={{ borderColor: meta.innerBorderColor }}
            className="absolute inset-1.5 rounded-lg border pointer-events-none"
          />

          <span
            style={{ borderColor: meta.cornerAccentColor }}
            className="absolute top-1.5 left-1.5 w-3 h-3 border-t-2 border-l-2 rounded-tl pointer-events-none"
          />
          <span
            style={{ borderColor: meta.cornerAccentColor }}
            className="absolute top-1.5 right-1.5 w-3 h-3 border-t-2 border-r-2 rounded-tr pointer-events-none"
          />
          <span
            style={{ borderColor: meta.cornerAccentColor }}
            className="absolute bottom-1.5 left-1.5 w-3 h-3 border-b-2 border-l-2 rounded-bl pointer-events-none"
          />
          <span
            style={{ borderColor: meta.cornerAccentColor }}
            className="absolute bottom-1.5 right-1.5 w-3 h-3 border-b-2 border-r-2 rounded-br pointer-events-none"
          />

          <div className="relative z-10 flex flex-col items-center justify-center gap-1">
            <div
              style={{ color: meta.crestColor, borderColor: meta.innerBorderColor }}
              className="px-2.5 py-0.5 rounded-full border bg-black/30 backdrop-blur-[2px] flex items-center gap-1"
            >
              <Crown className="w-3 h-3 text-amber-300" />
              <span className="text-[8.5px] font-black tracking-[0.18em] uppercase text-white/90">
                DOMINO PRO
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <div className="w-8 h-4 rounded-[4px] bg-gradient-to-b from-amber-50 to-amber-200 border border-amber-400 shadow-[0_3px_0_#92400e,0_5px_8px_rgba(0,0,0,0.75)] flex items-center justify-around px-1">
                <span className="w-1 h-1 rounded-full bg-slate-900" />
                <span className="w-[1px] h-2.5 bg-amber-600/70" />
                <span className="w-1 h-1 rounded-full bg-slate-900" />
              </div>
              <div className="w-8 h-4 rounded-[4px] bg-gradient-to-b from-amber-50 to-amber-200 border border-amber-400 shadow-[0_3px_0_#92400e,0_5px_8px_rgba(0,0,0,0.75)] flex items-center justify-around px-1">
                <span className="w-1 h-1 rounded-full bg-rose-700" />
                <span className="w-[1px] h-2.5 bg-amber-600/70" />
                <span className="w-1 h-1 rounded-full bg-rose-700" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <span
        className={`absolute top-1.5 left-1.5 z-20 px-2 py-0.5 rounded-full text-[9px] font-black tracking-wide uppercase ${meta.badgeClass}`}
      >
        {meta.badgeLabel}
      </span>

      {meta.hasSparkles && (
        <>
          <Sparkles className="w-3.5 h-3.5 text-amber-200 absolute bottom-2 left-2.5 promax-sparkle pointer-events-none" />
          <Sparkles className="w-3 h-3 text-sky-200 absolute top-2 right-2.5 promax-sparkle pointer-events-none" />
        </>
      )}

      {onInspect && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onInspect()
          }}
          title="3D Detallı Baxış"
          className="absolute bottom-1.5 right-1.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 hover:bg-black border border-amber-300/45 text-[9px] font-black text-amber-200 backdrop-blur-sm cursor-pointer shadow"
        >
          <Eye className="w-2.5 h-2.5 text-amber-300" />
          <span>3D Bax</span>
        </button>
      )}
    </div>
  )
}

export function LuxuryTileShowcase({
  id,
  price = 0,
  large = false,
  onInspect,
}: {
  id: string
  price?: number
  large?: boolean
  onInspect?: () => void
}) {
  const meta: LuxuryTileVisualMeta = getLuxuryTileMeta(id, price)
  const heightClass = large ? 'h-52' : 'h-32'

  return (
    <div
      style={{ background: meta.stageBg }}
      className={`relative w-full ${heightClass} rounded-2xl border border-white/15 flex items-center justify-center overflow-hidden select-none ${
        meta.hasShimmer ? 'promax-shine-overlay' : ''
      }`}
    >
      <span
        className={`absolute top-1.5 left-1.5 z-20 px-2 py-0.5 rounded-full text-[9px] font-black tracking-wide uppercase ${meta.badgeClass}`}
      >
        {meta.badgeLabel}
      </span>

      {meta.hasSparkles && (
        <>
          <Sparkles className="w-3.5 h-3.5 text-amber-200 absolute top-2 right-2.5 promax-sparkle pointer-events-none" />
          <Sparkles className="w-3 h-3 text-cyan-200 absolute bottom-2 left-2.5 promax-sparkle pointer-events-none" />
        </>
      )}

      <SculptedDominoPair tileMeta={meta} large={large} />

      {onInspect && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onInspect()
          }}
          title="3D Detallı Baxış"
          className="absolute bottom-1.5 right-1.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 hover:bg-black border border-amber-300/45 text-[9px] font-black text-amber-200 backdrop-blur-sm cursor-pointer shadow"
        >
          <Eye className="w-2.5 h-2.5 text-amber-300" />
          <span>3D Bax</span>
        </button>
      )}
    </div>
  )
}

export function LuxuryLiveStagePreview({
  tableId,
  tileId,
}: {
  tableId: string
  tileId: string
}) {
  const tMeta = getLuxuryTableMeta(tableId, 0)
  const dMeta = getLuxuryTileMeta(tileId, 0)

  return (
    <div
      style={{
        background: tMeta.outerTrimGradient,
        boxShadow: tMeta.tableBaseShadow,
      }}
      className="relative w-full h-36 rounded-2xl p-[3px] overflow-hidden select-none promax-shine-overlay"
    >
      <div
        style={{ background: tMeta.surfaceBg }}
        className="relative w-full h-full rounded-[13px] promax-felt-pattern flex items-center justify-center overflow-hidden"
      >
        <div
          style={{
            background: `radial-gradient(circle at 50% 45%, ${tMeta.spotlightColor}, transparent 72%)`,
          }}
          className="absolute inset-0 pointer-events-none"
        />

        <div
          style={{ borderColor: tMeta.innerBorderColor }}
          className="absolute inset-2 rounded-xl border pointer-events-none"
        />

        <span
          style={{ borderColor: tMeta.cornerAccentColor }}
          className="absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 rounded-tl pointer-events-none"
        />
        <span
          style={{ borderColor: tMeta.cornerAccentColor }}
          className="absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 rounded-tr pointer-events-none"
        />
        <span
          style={{ borderColor: tMeta.cornerAccentColor }}
          className="absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 rounded-bl pointer-events-none"
        />
        <span
          style={{ borderColor: tMeta.cornerAccentColor }}
          className="absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 rounded-br pointer-events-none"
        />

        <div className="absolute top-2 left-2.5 z-20 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/55 border border-white/20 text-[9px] font-black text-amber-200">
          <Crown className="w-2.5 h-2.5 text-amber-300" />
          <span>{tMeta.badgeLabel}</span>
        </div>

        <div className="absolute bottom-2 left-2.5 z-20 px-2 py-0.5 rounded-full bg-black/55 border border-white/20 text-[9px] font-black text-cyan-200">
          {dMeta.badgeLabel}
        </div>

        {(tMeta.hasSparkles || dMeta.hasSparkles) && (
          <>
            <Sparkles className="w-3.5 h-3.5 text-amber-200 absolute bottom-2 right-3 promax-sparkle pointer-events-none" />
            <Sparkles className="w-3.5 h-3.5 text-sky-200 absolute top-2 right-3 promax-sparkle pointer-events-none" />
          </>
        )}

        <SculptedDominoPair tileMeta={dMeta} />
      </div>
    </div>
  )
}

export interface LuxuryPreviewItem {
  kind: 'table' | 'tile'
  id: string
  name: string
  price: number
}

export function LuxuryPreviewModal({
  item,
  onClose,
}: {
  item: LuxuryPreviewItem | null
  onClose: () => void
}) {
  if (!item) return null
  const meta =
    item.kind === 'table'
      ? getLuxuryTableMeta(item.id, item.price)
      : getLuxuryTileMeta(item.id, item.price)

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-3xl p-5 text-white space-y-4 ${meta.cardClass}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase mb-1.5 ${meta.badgeClass}`}
            >
              {meta.badgeLabel}
            </span>
            <h3 className="text-lg font-black text-white leading-tight">{item.name}</h3>
            <p className="text-xs text-amber-200/85 font-semibold mt-0.5">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {item.kind === 'table' ? (
          <LuxuryTableStage id={item.id} price={item.price} large />
        ) : (
          <LuxuryTileShowcase id={item.id} price={item.price} large />
        )}

        <div className="rounded-2xl bg-black/45 border border-white/10 p-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-white/70">Kolleksiya Dərəcəsi:</span>
            <span className="font-black text-amber-300">{meta.badgeLabel}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-white/70">Oyun Daxili Effekt:</span>
            <span className="font-bold text-emerald-300">3D Lüks Tekstura + Parıltı</span>
          </div>
          {item.price > 0 && (
            <div className="flex items-center justify-between">
              <span className="text-white/70">Qiymət:</span>
              <span className="font-black text-amber-300">{item.price.toLocaleString()} Qəpik</span>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-[#1a1002]"
        >
          <Check className="w-4 h-4" />
          <span>Bağla</span>
        </button>
      </div>
    </div>
  )
}
