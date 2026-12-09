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
  const heightClass = large ? 'h-48' : 'h-28'

  return (
    <div
      style={{ background: meta.outerTrimGradient, boxShadow: meta.tableBaseShadow }}
      className={`relative w-full ${heightClass} rounded-2xl p-[3px] overflow-hidden select-none ${
        meta.hasShimmer ? 'promax-shine-overlay' : ''
      }`}
    >
      <div
        style={{ background: meta.surfaceBg }}
        className="relative w-full h-full rounded-[13px] promax-felt-pattern flex items-center justify-center overflow-hidden"
      >
        <div
          style={{
            background: `radial-gradient(circle at 50% 45%, ${meta.spotlightColor}, transparent 70%)`,
          }}
          className="absolute inset-0 pointer-events-none"
        />

        <div
          style={{ borderColor: meta.innerBorderColor }}
          className="absolute inset-2 rounded-xl border pointer-events-none promax-table-3d"
        />

        <span
          style={{ borderColor: meta.cornerAccentColor }}
          className="absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 rounded-tl-md pointer-events-none"
        />
        <span
          style={{ borderColor: meta.cornerAccentColor }}
          className="absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 rounded-tr-md pointer-events-none"
        />
        <span
          style={{ borderColor: meta.cornerAccentColor }}
          className="absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 rounded-bl-md pointer-events-none"
        />
        <span
          style={{ borderColor: meta.cornerAccentColor }}
          className="absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 rounded-br-md pointer-events-none"
        />

        <div className="relative z-10 flex flex-col items-center justify-center gap-1.5 mt-1">
          <div
            style={{ borderColor: meta.innerBorderColor }}
            className="px-2.5 py-0.5 rounded-full border bg-black/40 backdrop-blur-[2px] flex items-center gap-1 shadow"
          >
            <Crown className="w-3 h-3 text-amber-300" />
            <span className="text-[8.5px] font-black tracking-[0.15em] uppercase text-white/95">
              {meta.crestText}
            </span>
          </div>

          <div className="flex items-center gap-1.5 mt-0.5">
            <div
              style={{
                background: meta.miniTileBg,
                borderColor: meta.miniTileBorder,
              }}
              className="w-9 h-4 rounded-[5px] border shadow-[0_3px_0_rgba(0,0,0,0.45),0_5px_10px_rgba(0,0,0,0.5)] flex items-center justify-around px-1"
            >
              <span style={{ backgroundColor: meta.miniPipColor }} className="w-1.5 h-1.5 rounded-full" />
              <span className="w-[1px] h-2.5 bg-amber-600/60" />
              <span style={{ backgroundColor: meta.miniPipColor }} className="w-1.5 h-1.5 rounded-full" />
            </div>
            <div
              style={{
                background: meta.miniTileBg,
                borderColor: meta.miniTileBorder,
              }}
              className="w-9 h-4 rounded-[5px] border shadow-[0_3px_0_rgba(0,0,0,0.45),0_5px_10px_rgba(0,0,0,0.5)] flex items-center justify-around px-1"
            >
              <span style={{ backgroundColor: meta.miniPipColor }} className="w-1.5 h-1.5 rounded-full" />
              <span className="w-[1px] h-2.5 bg-amber-600/60" />
              <span style={{ backgroundColor: meta.miniPipColor }} className="w-1.5 h-1.5 rounded-full" />
            </div>
          </div>
        </div>

        <span
          className={`absolute top-1.5 left-1.5 z-20 px-2 py-0.5 rounded-full text-[8.5px] font-black tracking-wide uppercase ${meta.badgeClass}`}
        >
          {meta.badgeLabel}
        </span>

        {meta.hasSparkles && (
          <>
            <Sparkles className="w-3.5 h-3.5 text-amber-200 absolute bottom-2 left-2.5 promax-sparkle pointer-events-none" />
            <Sparkles className="w-3 h-3 text-sky-200 absolute top-2 right-2.5 promax-sparkle pointer-events-none" />
          </>
        )}

        {onInspect && meta.tier !== 'standard' && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onInspect()
            }}
            title="3D Detallı Baxış"
            className="absolute bottom-1.5 right-1.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 hover:bg-black/95 text-amber-200 border border-amber-300/55 text-[9px] font-bold backdrop-blur-sm"
          >
            <Eye className="w-2.5 h-2.5 text-amber-300" />
            <span>3D Bax</span>
          </button>
        )}
      </div>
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
  const heightClass = large ? 'h-48' : 'h-28'
  const tileW = large ? 'w-14' : 'w-9'
  const tileH = large ? 'h-28' : 'h-[72px]'

  return (
    <div
      style={{ background: meta.stageBg }}
      className={`relative w-full ${heightClass} rounded-2xl border border-white/15 flex items-center justify-center overflow-hidden select-none ${
        meta.hasShimmer ? 'promax-shine-overlay' : ''
      }`}
    >
      <span
        className={`absolute top-1.5 left-1.5 z-20 px-2 py-0.5 rounded-full text-[8.5px] font-black tracking-wide uppercase ${meta.badgeClass}`}
      >
        {meta.badgeLabel}
      </span>

      {meta.hasSparkles && (
        <>
          <Sparkles className="w-3.5 h-3.5 text-amber-200 absolute top-2 right-2.5 promax-sparkle pointer-events-none" />
          <Sparkles className="w-3 h-3 text-cyan-200 absolute bottom-2 left-2.5 promax-sparkle pointer-events-none" />
        </>
      )}

      <div className={`relative z-10 flex items-center gap-2.5 mt-2 ${meta.tier !== 'standard' ? 'promax-float-tile' : ''}`}>
        <div
          style={{
            background: meta.tileFaceBg,
            borderColor: meta.tileBorderColor,
            boxShadow: meta.tileBevelShadow,
          }}
          className={`relative ${tileW} ${tileH} rounded-xl border-2 p-1 flex flex-col justify-between -rotate-6 transition-transform ${
            meta.isMarble ? 'promax-marble-veins' : ''
          }`}
        >
          <div className="flex-1">
            <MiniPipGrid value={6} pipColor={meta.pipColor} pipGlow={meta.pipGlow} large={large} />
          </div>
          <div className="relative h-[2px] w-full my-0.5 flex items-center justify-center">
            <div style={{ background: meta.dividerColor }} className="w-full h-full rounded-full" />
            <span
              style={{ backgroundColor: meta.spinnerColor }}
              className="absolute w-1.5 h-1.5 rounded-full border border-black/30"
            />
          </div>
          <div className="flex-1">
            <MiniPipGrid value={6} pipColor={meta.pipColor} pipGlow={meta.pipGlow} large={large} />
          </div>
        </div>

        <div
          style={{
            background: meta.tileFaceBg,
            borderColor: meta.tileBorderColor,
            boxShadow: meta.tileBevelShadow,
          }}
          className={`relative ${tileW} ${tileH} rounded-xl border-2 p-1 flex flex-col justify-between rotate-6 transition-transform ${
            meta.isMarble ? 'promax-marble-veins' : ''
          }`}
        >
          <div className="flex-1">
            <MiniPipGrid value={5} pipColor={meta.pipColor} pipGlow={meta.pipGlow} large={large} />
          </div>
          <div className="relative h-[2px] w-full my-0.5 flex items-center justify-center">
            <div style={{ background: meta.dividerColor }} className="w-full h-full rounded-full" />
            <span
              style={{ backgroundColor: meta.spinnerColor }}
              className="absolute w-1.5 h-1.5 rounded-full border border-black/30"
            />
          </div>
          <div className="flex-1">
            <MiniPipGrid value={3} pipColor={meta.pipColor} pipGlow={meta.pipGlow} large={large} />
          </div>
        </div>
      </div>

      {onInspect && meta.tier !== 'standard' && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onInspect()
          }}
          title="3D Detallı Baxış"
          className="absolute bottom-1.5 right-1.5 z-20 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 hover:bg-black/95 text-amber-200 border border-amber-300/55 text-[9px] font-bold backdrop-blur-sm"
        >
          <Eye className="w-2.5 h-2.5 text-amber-300" />
          <span>3D Bax</span>
        </button>
      )}
    </div>
  )
}

export function LuxuryLiveStagePreview(props: {
  id?: string
  tableId?: string
  tileId?: string
  kind?: 'table' | 'tile' | string
  type?: 'table' | 'tile' | string
  price?: number
  large?: boolean
  onInspect?: () => void
  [key: string]: unknown
}) {
  if (props.tableId !== undefined || props.tileId !== undefined) {
    const tMeta = getLuxuryTableMeta(String(props.tableId ?? 'classic'), Number(props.price ?? 0))
    const dMeta = getLuxuryTileMeta(String(props.tileId ?? 'classic-white'), Number(props.price ?? 0))

    return (
      <div
        style={{ background: tMeta.outerTrimGradient, boxShadow: tMeta.tableBaseShadow }}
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
            className="absolute inset-2 rounded-xl border pointer-events-none promax-table-3d"
          />

          <span
            className={`absolute top-2 left-2 z-20 px-2 py-0.5 rounded-full text-[8.5px] font-black tracking-wide uppercase ${tMeta.badgeClass}`}
          >
            {tMeta.badgeLabel}
          </span>

          <span
            className={`absolute top-2 right-2 z-20 px-2 py-0.5 rounded-full text-[8.5px] font-black tracking-wide uppercase ${dMeta.badgeClass}`}
          >
            {dMeta.badgeLabel}
          </span>

          <div className="relative z-10 flex items-center gap-3 mt-3 promax-float-tile">
            <div
              style={{
                background: dMeta.tileFaceBg,
                borderColor: dMeta.tileBorderColor,
                boxShadow: dMeta.tileBevelShadow,
              }}
              className={`relative w-9 h-[72px] rounded-xl border-2 p-1 flex flex-col justify-between -rotate-6 ${
                dMeta.isMarble ? 'promax-marble-veins' : ''
              }`}
            >
              <div className="flex-1">
                <MiniPipGrid value={6} pipColor={dMeta.pipColor} pipGlow={dMeta.pipGlow} />
              </div>
              <div className="relative h-[2px] w-full my-0.5 flex items-center justify-center">
                <div style={{ background: dMeta.dividerColor }} className="w-full h-full rounded-full" />
                <span
                  style={{ backgroundColor: dMeta.spinnerColor }}
                  className="absolute w-1.5 h-1.5 rounded-full border border-black/30"
                />
              </div>
              <div className="flex-1">
                <MiniPipGrid value={6} pipColor={dMeta.pipColor} pipGlow={dMeta.pipGlow} />
              </div>
            </div>

            <div
              style={{
                background: dMeta.tileFaceBg,
                borderColor: dMeta.tileBorderColor,
                boxShadow: dMeta.tileBevelShadow,
              }}
              className={`relative w-9 h-[72px] rounded-xl border-2 p-1 flex flex-col justify-between rotate-6 ${
                dMeta.isMarble ? 'promax-marble-veins' : ''
              }`}
            >
              <div className="flex-1">
                <MiniPipGrid value={5} pipColor={dMeta.pipColor} pipGlow={dMeta.pipGlow} />
              </div>
              <div className="relative h-[2px] w-full my-0.5 flex items-center justify-center">
                <div style={{ background: dMeta.dividerColor }} className="w-full h-full rounded-full" />
                <span
                  style={{ backgroundColor: dMeta.spinnerColor }}
                  className="absolute w-1.5 h-1.5 rounded-full border border-black/30"
                />
              </div>
              <div className="flex-1">
                <MiniPipGrid value={3} pipColor={dMeta.pipColor} pipGlow={dMeta.pipGlow} />
              </div>
            </div>
          </div>

          <Sparkles className="w-3.5 h-3.5 text-amber-200 absolute bottom-2 left-2.5 promax-sparkle pointer-events-none" />
          <Sparkles className="w-3.5 h-3.5 text-sky-200 absolute bottom-2 right-2.5 promax-sparkle pointer-events-none" />
        </div>
      </div>
    )
  }

  const resolvedId = String(props.id ?? 'classic')
  const mode = String(props.kind ?? props.type ?? 'table').toLowerCase()
  if (mode === 'tile') {
    return (
      <LuxuryTileShowcase
        id={resolvedId}
        price={Number(props.price ?? 0)}
        large={Boolean(props.large)}
        onInspect={props.onInspect}
      />
    )
  }
  return (
    <LuxuryTableStage
      id={resolvedId}
      price={Number(props.price ?? 0)}
      large={Boolean(props.large)}
      onInspect={props.onInspect}
    />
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
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase mb-1.5 ${meta.badgeClass}`}>
              {meta.badgeLabel}
            </span>
            <h3 className="text-lg font-black text-white leading-tight">{item.name}</h3>
            <p className="text-xs text-amber-200/85 font-semibold mt-0.5">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {item.kind === 'table' ? (
          <LuxuryTableStage id={item.id} price={item.price} large />
        ) : (
          <LuxuryTileShowcase id={item.id} price={item.price} large />
        )}

        <div className="rounded-2xl bg-black/40 border border-white/10 p-3 space-y-1.5 text-xs">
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
