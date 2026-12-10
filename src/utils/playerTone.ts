export type PlayerToneId = 'emerald' | 'amber' | 'sky' | 'rose'

export interface PlayerToneStyle {
  id: PlayerToneId
  nameActiveClass: string
  nameIdleClass: string
  cardActiveClass: string
  avatarActiveClass: string
  badgeActiveClass: string
  tileRingClass: string
  svgStrokeHex: string
}

export const PLAYER_TONE_STYLES: Record<PlayerToneId, PlayerToneStyle> = {
  emerald: {
    id: 'emerald',
    nameActiveClass:
      'text-emerald-300 drop-shadow-[0_0_8px_rgba(52,211,153,0.75)]',
    nameIdleClass: 'text-emerald-200/80',
    cardActiveClass:
      'bg-emerald-400/18 border-emerald-400/75 shadow-[0_0_16px_rgba(52,211,153,0.28)]',
    avatarActiveClass:
      'bg-emerald-500/30 border-emerald-300 text-emerald-200',
    badgeActiveClass:
      'bg-emerald-400/25 border-emerald-300/55 text-emerald-200',
    tileRingClass:
      'ring-2 ring-emerald-400 rounded-xl shadow-[0_0_18px_rgba(52,211,153,0.75)]',
    svgStrokeHex: '#34d399',
  },
  amber: {
    id: 'amber',
    nameActiveClass:
      'text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]',
    nameIdleClass: 'text-amber-200/80',
    cardActiveClass:
      'bg-amber-400/20 border-amber-400/75 shadow-[0_0_16px_rgba(251,191,36,0.3)]',
    avatarActiveClass: 'bg-amber-500/30 border-amber-300 text-amber-200',
    badgeActiveClass: 'bg-amber-400/25 border-amber-300/55 text-amber-200',
    tileRingClass:
      'ring-2 ring-amber-400 rounded-xl shadow-[0_0_18px_rgba(251,191,36,0.75)]',
    svgStrokeHex: '#fbbf24',
  },
  sky: {
    id: 'sky',
    nameActiveClass:
      'text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.75)]',
    nameIdleClass: 'text-sky-200/80',
    cardActiveClass:
      'bg-sky-400/20 border-sky-400/75 shadow-[0_0_16px_rgba(56,189,248,0.3)]',
    avatarActiveClass: 'bg-sky-500/30 border-sky-300 text-sky-200',
    badgeActiveClass: 'bg-sky-400/25 border-sky-300/55 text-sky-200',
    tileRingClass:
      'ring-2 ring-sky-400 rounded-xl shadow-[0_0_18px_rgba(56,189,248,0.75)]',
    svgStrokeHex: '#38bdf8',
  },
  rose: {
    id: 'rose',
    nameActiveClass:
      'text-rose-300 drop-shadow-[0_0_8px_rgba(251,113,133,0.75)]',
    nameIdleClass: 'text-rose-200/80',
    cardActiveClass:
      'bg-rose-400/20 border-rose-400/75 shadow-[0_0_16px_rgba(251,113,133,0.3)]',
    avatarActiveClass: 'bg-rose-500/30 border-rose-300 text-rose-200',
    badgeActiveClass: 'bg-rose-400/25 border-rose-300/55 text-rose-200',
    tileRingClass:
      'ring-2 ring-rose-400 rounded-xl shadow-[0_0_18px_rgba(251,113,133,0.75)]',
    svgStrokeHex: '#fb7185',
  },
}

const SEAT_TONE_ORDER: PlayerToneId[] = ['emerald', 'amber', 'sky', 'rose']

export function getToneForSeatIndex(seatIndex: number): PlayerToneId {
  return SEAT_TONE_ORDER[seatIndex % SEAT_TONE_ORDER.length] ?? 'amber'
}
