export type AvatarPresetId =
  | 'classic-domino'
  | 'emerald-strategist'
  | 'golden-lion'
  | 'royal-crown'
  | 'shadow-samurai'
  | 'crimson-dragon'
  | 'grandmaster-phoenix'
  | 'domino-legend'

export type ProfileFrameId =
  | 'frame-starter'
  | 'frame-silver'
  | 'frame-sapphire'
  | 'frame-emerald-gem'
  | 'frame-gold-master'
  | 'frame-cyber-neon'
  | 'frame-grand-flame'
  | 'frame-royal-empire'
  | 'frame-legend-aura'

export type UnlockRule =
  | { type: 'free' }
  | { type: 'coins'; price: number }
  | { type: 'rating'; minRating: number; rankLabel: string }

export interface AvatarPresetItem {
  id: AvatarPresetId
  name: string
  emoji: string
  bgClass: string
  accentClass: string
  unlock: UnlockRule
}

export interface ProfileFrameItem {
  id: ProfileFrameId
  name: string
  subtitle: string
  ringClass: string
  glowClass: string
  badgeIcon?: 'crown' | 'flame' | 'gem' | 'star' | 'shield'
  badgeBgClass?: string
  animated?: boolean
  unlock: UnlockRule
}

export const AVATAR_PRESETS: AvatarPresetItem[] = [
  {
    id: 'classic-domino',
    name: 'Klassik Oyunçu',
    emoji: '🎲',
    bgClass: 'from-emerald-600 via-emerald-800 to-[#06291f]',
    accentClass: 'text-emerald-100',
    unlock: { type: 'free' },
  },
  {
    id: 'emerald-strategist',
    name: 'Taktik Usta',
    emoji: '🧠',
    bgClass: 'from-teal-500 via-emerald-700 to-slate-900',
    accentClass: 'text-teal-100',
    unlock: { type: 'free' },
  },
  {
    id: 'golden-lion',
    name: 'Qızıl Şir',
    emoji: '🦁',
    bgClass: 'from-amber-400 via-orange-600 to-amber-950',
    accentClass: 'text-amber-100',
    unlock: { type: 'coins', price: 90 },
  },
  {
    id: 'shadow-samurai',
    name: 'Kölgə Samurayı',
    emoji: '🥷',
    bgClass: 'from-slate-700 via-indigo-950 to-black',
    accentClass: 'text-sky-200',
    unlock: { type: 'coins', price: 140 },
  },
  {
    id: 'royal-crown',
    name: 'Kral Tacı',
    emoji: '👑',
    bgClass: 'from-yellow-300 via-amber-500 to-yellow-900',
    accentClass: 'text-[#052219]',
    unlock: { type: 'coins', price: 220 },
  },
  {
    id: 'crimson-dragon',
    name: 'Al Əjdaha',
    emoji: '🐉',
    bgClass: 'from-rose-500 via-red-800 to-stone-950',
    accentClass: 'text-rose-100',
    unlock: { type: 'rating', minRating: 1400, rankLabel: 'Təcrübəli (1400 ELO)' },
  },
  {
    id: 'grandmaster-phoenix',
    name: 'Simurq Quşu',
    emoji: '🔥',
    bgClass: 'from-orange-400 via-amber-600 to-red-950',
    accentClass: 'text-yellow-100',
    unlock: { type: 'rating', minRating: 2300, rankLabel: 'Böyük Usta (2300 ELO)' },
  },
  {
    id: 'domino-legend',
    name: 'Domino Əfsanəsi',
    emoji: '🏆',
    bgClass: 'from-fuchsia-500 via-purple-800 to-amber-600',
    accentClass: 'text-amber-100',
    unlock: { type: 'rating', minRating: 2900, rankLabel: 'Qrossmeyster (2900 ELO)' },
  },
]

export const PROFILE_FRAMES: ProfileFrameItem[] = [
  {
    id: 'frame-starter',
    name: 'Klassik Zümrüd',
    subtitle: 'Standart oyunçu çərçivəsi',
    ringClass: 'bg-gradient-to-br from-emerald-400/70 via-emerald-600 to-teal-900',
    glowClass: 'shadow-md shadow-emerald-950/60',
    unlock: { type: 'free' },
  },
  {
    id: 'frame-silver',
    name: 'Polad Gümüş',
    subtitle: '1100+ ELO səviyyəsi',
    ringClass: 'bg-gradient-to-tr from-slate-400 via-white to-slate-500',
    glowClass: 'shadow-md shadow-slate-300/20',
    badgeIcon: 'shield',
    badgeBgClass: 'bg-slate-200 text-slate-900',
    unlock: { type: 'rating', minRating: 1100, rankLabel: 'Həvəskar (1100 ELO)' },
  },
  {
    id: 'frame-sapphire',
    name: 'Safir Zəka',
    subtitle: '1400+ ELO səviyyəsi',
    ringClass: 'bg-gradient-to-tr from-sky-500 via-cyan-300 to-blue-700',
    glowClass: 'shadow-lg shadow-sky-400/30',
    badgeIcon: 'star',
    badgeBgClass: 'bg-sky-300 text-slate-950',
    unlock: { type: 'rating', minRating: 1400, rankLabel: 'Təcrübəli (1400 ELO)' },
  },
  {
    id: 'frame-emerald-gem',
    name: 'Zümrüd Brilyant',
    subtitle: 'Mağaza eksklüzivi',
    ringClass: 'bg-gradient-to-tr from-emerald-300 via-lime-300 to-teal-600',
    glowClass: 'shadow-lg shadow-emerald-400/35',
    badgeIcon: 'gem',
    badgeBgClass: 'bg-emerald-300 text-emerald-950',
    unlock: { type: 'coins', price: 120 },
  },
  {
    id: 'frame-gold-master',
    name: 'Qızıl Usta',
    subtitle: '1800+ ELO ustalıq nişanı',
    ringClass: 'bg-gradient-to-tr from-amber-500 via-yellow-200 to-amber-600',
    glowClass: 'shadow-lg shadow-amber-400/40',
    badgeIcon: 'crown',
    badgeBgClass: 'bg-amber-300 text-[#052219]',
    unlock: { type: 'rating', minRating: 1800, rankLabel: 'Domino Ustası (1800 ELO)' },
  },
  {
    id: 'frame-cyber-neon',
    name: 'Kiber Neon',
    subtitle: 'Parlaq neon enerjisi',
    ringClass: 'bg-gradient-to-tr from-fuchsia-500 via-cyan-300 to-violet-600',
    glowClass: 'shadow-lg shadow-fuchsia-500/40',
    badgeIcon: 'gem',
    badgeBgClass: 'bg-cyan-300 text-slate-950',
    animated: true,
    unlock: { type: 'coins', price: 200 },
  },
  {
    id: 'frame-grand-flame',
    name: 'Böyük Usta Alovu',
    subtitle: '2300+ ELO güc aurası',
    ringClass: 'bg-gradient-to-tr from-red-600 via-amber-300 to-orange-600',
    glowClass: 'shadow-xl shadow-orange-500/45',
    badgeIcon: 'flame',
    badgeBgClass: 'bg-orange-400 text-slate-950',
    animated: true,
    unlock: { type: 'rating', minRating: 2300, rankLabel: 'Böyük Usta (2300 ELO)' },
  },
  {
    id: 'frame-royal-empire',
    name: 'Kral İmperiyası',
    subtitle: 'VIP şahzadə çərçivəsi',
    ringClass: 'bg-gradient-to-tr from-yellow-300 via-amber-500 to-rose-500',
    glowClass: 'shadow-xl shadow-amber-400/50',
    badgeIcon: 'crown',
    badgeBgClass: 'bg-gradient-to-r from-yellow-200 to-amber-400 text-[#052219]',
    animated: true,
    unlock: { type: 'coins', price: 350 },
  },
  {
    id: 'frame-legend-aura',
    name: 'Əfsanə Aurası',
    subtitle: '2900+ ELO mütləq zirvə',
    ringClass: 'bg-gradient-to-tr from-amber-200 via-fuchsia-400 to-yellow-400',
    glowClass: 'shadow-xl shadow-yellow-300/55',
    badgeIcon: 'crown',
    badgeBgClass: 'bg-yellow-300 text-black',
    animated: true,
    unlock: { type: 'rating', minRating: 2900, rankLabel: 'Qrossmeyster (2900 ELO)' },
  },
]

export function getAvatarPreset(id?: string): AvatarPresetItem {
  return AVATAR_PRESETS.find((a) => a.id === id) ?? AVATAR_PRESETS[0]
}

export function getProfileFrame(id?: string): ProfileFrameItem {
  return PROFILE_FRAMES.find((f) => f.id === id) ?? PROFILE_FRAMES[0]
}

export function isUnlockRuleSatisfied(
  rule: UnlockRule,
  itemId: string,
  unlockedIds: string[],
  rating: number,
): boolean {
  if (rule.type === 'free') return true
  if (rule.type === 'coins') return unlockedIds.includes(itemId)
  return rating >= rule.minRating
}
