import { motion } from 'framer-motion'
import type { TileThemeId } from '../types/domino'

interface DominoTileProps {
  top: number
  bottom: number
  theme?: TileThemeId
  orientation?: 'vertical' | 'horizontal'
  size?: 'sm' | 'md' | 'lg'
  selected?: boolean
  playable?: boolean
  dimmed?: boolean
  faceDown?: boolean
  onClick?: () => void
}

const THEME_STYLES: Record<
  TileThemeId,
  {
    face: string
    border: string
    divider: string
    pin: string
    pip: string
    sixPip: string
    back: string
  }
> = {
  'classic-white': {
    face: 'bg-gradient-to-br from-white via-slate-50 to-slate-200',
    border: 'border-slate-300',
    divider: 'bg-slate-400',
    pin: 'bg-amber-400 border-amber-600',
    pip: 'bg-slate-900',
    sixPip: 'bg-red-600',
    back: 'bg-gradient-to-br from-emerald-800 to-emerald-950 border-amber-400/50',
  },
  ivory: {
    face: 'bg-gradient-to-br from-[#fffdf5] via-[#f7f0d8] to-[#e6d8b5]',
    border: 'border-[#cbb88c]',
    divider: 'bg-[#9e895e]',
    pin: 'bg-amber-400 border-amber-700',
    pip: 'bg-[#1f1a12]',
    sixPip: 'bg-[#b91c1c]',
    back: 'bg-gradient-to-br from-[#0d4a38] to-[#05241b] border-amber-300/60',
  },
  'black-premium': {
    face: 'bg-gradient-to-br from-zinc-800 via-zinc-900 to-black',
    border: 'border-amber-500/60',
    divider: 'bg-amber-500/50',
    pin: 'bg-amber-300 border-amber-600',
    pip: 'bg-amber-300 shadow-[0_0_4px_rgba(252,211,77,0.7)]',
    sixPip: 'bg-rose-400',
    back: 'bg-gradient-to-br from-zinc-950 to-zinc-800 border-amber-400',
  },
  'royal-gold': {
    face: 'bg-gradient-to-br from-amber-200 via-amber-400 to-yellow-600',
    border: 'border-amber-100',
    divider: 'bg-amber-950/60',
    pin: 'bg-white border-amber-900',
    pip: 'bg-amber-950',
    sixPip: 'bg-red-800',
    back: 'bg-gradient-to-br from-amber-600 to-yellow-800 border-amber-200',
  },
  'walnut-wood': {
    face: 'bg-gradient-to-br from-[#8c5832] via-[#6e4020] to-[#4d2b12]',
    border: 'border-[#b37b4d]',
    divider: 'bg-[#d4a373]/60',
    pin: 'bg-amber-300 border-amber-800',
    pip: 'bg-[#fff8eb]',
    sixPip: 'bg-amber-300',
    back: 'bg-gradient-to-br from-[#4d2b12] to-[#2e1809] border-[#d4a373]',
  },
  'white-marble': {
    face: 'bg-gradient-to-tr from-slate-200 via-white to-sky-100',
    border: 'border-sky-300/80',
    divider: 'bg-slate-400',
    pin: 'bg-sky-400 border-sky-700',
    pip: 'bg-slate-800',
    sixPip: 'bg-indigo-600',
    back: 'bg-gradient-to-br from-slate-700 to-slate-900 border-sky-300',
  },
  'cyber-neon': {
    face: 'bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-950',
    border: 'border-cyan-400',
    divider: 'bg-cyan-400/70',
    pin: 'bg-fuchsia-400 border-fuchsia-700',
    pip: 'bg-cyan-300 shadow-[0_0_6px_rgba(34,211,238,0.9)]',
    sixPip: 'bg-fuchsia-400 shadow-[0_0_6px_rgba(232,121,249,0.9)]',
    back: 'bg-gradient-to-br from-indigo-950 to-fuchsia-950 border-cyan-400',
  },
  'ruby-crystal': {
    face: 'bg-gradient-to-br from-rose-700 via-red-800 to-rose-950',
    border: 'border-amber-300/85',
    divider: 'bg-amber-300/75',
    pin: 'bg-amber-300 shadow-[0_0_4px_rgba(252,211,77,0.9)]',
    pip: 'bg-amber-100 shadow-[0_0_4px_rgba(254,243,199,0.85)]',
    sixPip: 'bg-amber-300 shadow-[0_0_5px_rgba(252,211,77,0.95)]',
    back: 'bg-gradient-to-br from-rose-900 to-red-950 border-amber-300/60',
  },
  'emerald-diamond': {
    face: 'bg-gradient-to-br from-emerald-700 via-teal-800 to-emerald-950',
    border: 'border-emerald-300/85',
    divider: 'bg-amber-300/75',
    pin: 'bg-emerald-200 shadow-[0_0_4px_rgba(167,243,208,0.9)]',
    pip: 'bg-amber-200 shadow-[0_0_4px_rgba(253,230,138,0.85)]',
    sixPip: 'bg-white shadow-[0_0_5px_rgba(255,255,255,0.95)]',
    back: 'bg-gradient-to-br from-emerald-900 to-teal-950 border-emerald-300/60',
  },
  'platinum-diamond': {
    face: 'bg-gradient-to-br from-slate-100 via-zinc-200 to-slate-300',
    border: 'border-sky-400',
    divider: 'bg-sky-600/75',
    pin: 'bg-sky-500 shadow-[0_0_4px_rgba(14,165,233,0.85)]',
    pip: 'bg-sky-700 shadow-[0_0_3px_rgba(3,105,161,0.6)]',
    sixPip: 'bg-indigo-700 shadow-[0_0_4px_rgba(67,56,202,0.75)]',
    back: 'bg-gradient-to-br from-slate-700 to-slate-900 border-sky-400/70',
  },
}

// 3x3 grid coordinates (0 to 8) for vertical tiles
const PIP_PATTERNS: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
  7: [0, 2, 3, 4, 5, 6, 8],
  8: [0, 1, 2, 3, 5, 6, 7, 8],
  9: [0, 1, 2, 3, 4, 5, 6, 7, 8],
}

// 90-degree rotated 3x3 grid coordinates for horizontal tiles
const HORIZONTAL_PIP_PATTERNS: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 1, 2, 6, 7, 8],
  7: [0, 1, 2, 4, 6, 7, 8],
  8: [0, 1, 2, 3, 5, 6, 7, 8],
  9: [0, 1, 2, 3, 4, 5, 6, 7, 8],
}

function PipHalf({
  value,
  pipClass,
  sixPipClass,
  pipSize,
  isHorizontal,
}: {
  value: number
  pipClass: string
  sixPipClass: string
  pipSize: string
  isHorizontal: boolean
}) {
  const patternMap = isHorizontal ? HORIZONTAL_PIP_PATTERNS : PIP_PATTERNS
  const activeIndices = patternMap[value] ?? []
  const color = value === 6 ? sixPipClass : pipClass

  return (
    <div className="grid grid-cols-3 grid-rows-3 place-items-center w-full h-full p-1">
      {Array.from({ length: 9 }).map((_, idx) => (
        <span
          key={idx}
          className={`rounded-full transition-transform ${pipSize} ${
            activeIndices.includes(idx) ? `${color} scale-100` : 'opacity-0 scale-0'
          }`}
        />
      ))}
    </div>
  )
}

export function DominoTile({
  top,
  bottom,
  theme = 'ivory',
  orientation = 'vertical',
  size = 'md',
  selected = false,
  playable = false,
  dimmed = false,
  faceDown = false,
  onClick,
}: DominoTileProps) {
  const style = THEME_STYLES[theme]
  const isVertical = orientation === 'vertical'

  const dimensions =
    size === 'sm'
      ? isVertical
        ? 'w-9 h-18'
        : 'w-18 h-9'
      : size === 'lg'
        ? isVertical
          ? 'w-14 h-28'
          : 'w-28 h-14'
        : isVertical
          ? 'w-11 h-22'
          : 'w-22 h-11'

  const pipSize =
    size === 'sm' ? 'w-1.5 h-1.5' : size === 'lg' ? 'w-2.5 h-2.5' : 'w-2 h-2'

  if (faceDown) {
    return (
      <div
        className={`${dimensions} rounded-lg border-2 ${style.back} shadow-md flex items-center justify-center select-none`}
      >
        <div className="w-3/5 h-3/5 rounded border border-amber-300/30 opacity-60" />
      </div>
    )
  }

  const tileContent = (
    <>
      <div className="flex-1 w-full h-full flex items-center justify-center">
        <PipHalf
          value={top}
          pipClass={style.pip}
          sixPipClass={style.sixPip}
          pipSize={pipSize}
          isHorizontal={!isVertical}
        />
      </div>

      {/* Center Divider Line + Metallic Pin */}
      <div
        className={`relative flex items-center justify-center ${
          isVertical ? 'w-4/5 h-[2px]' : 'h-4/5 w-[2px]'
        } ${style.divider}`}
      >
        <span
          className={`absolute w-1.5 h-1.5 rounded-full border ${style.pin}`}
        />
      </div>

      <div className="flex-1 w-full h-full flex items-center justify-center">
        <PipHalf
          value={bottom}
          pipClass={style.pip}
          sixPipClass={style.sixPip}
          pipSize={pipSize}
          isHorizontal={!isVertical}
        />
      </div>
    </>
  )

  const sharedClassName = `relative ${dimensions} rounded-xl border-2 ${style.face} ${style.border} ${
    selected
      ? 'ring-2 ring-amber-400 shadow-[0_12px_24px_rgba(251,191,36,0.45)]'
      : playable
        ? 'ring-2 ring-emerald-400/80 shadow-lg'
        : dimmed
          ? 'opacity-45 shadow-[0_2px_6px_rgba(0,0,0,0.35)]'
          : 'shadow-[0_4px_10px_rgba(0,0,0,0.45)]'
  } flex ${isVertical ? 'flex-col' : 'flex-row'} items-center justify-between overflow-hidden select-none ${
    onClick ? 'cursor-pointer' : ''
  }`

  if (!onClick) {
    return (
      <motion.div
        animate={{
          y: selected ? -14 : 0,
          scale: selected ? 1.07 : 1,
        }}
        transition={{ type: 'spring', stiffness: 360, damping: 24 }}
        className={sharedClassName}
      >
        {tileContent}
      </motion.div>
    )
  }

  return (
    <motion.button
      type="button"
      aria-label={`Domino ${top}-${bottom}`}
      onClick={onClick}
      whileHover={{ y: -6, scale: 1.04 }}
      whileTap={{ scale: 0.96 }}
      animate={{
        y: selected ? -14 : 0,
        scale: selected ? 1.07 : 1,
      }}
      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
      className={sharedClassName}
    >
      {tileContent}
    </motion.button>
  )
}
