export interface PlayerRankTier {
  id: string
  title: string
  minRating: number
  maxRating: number | null
  textClass: string
  badgeClass: string
  barClass: string
}

export const PLAYER_RANKS: PlayerRankTier[] = [
  {
    id: 'beginner',
    title: 'Yeni Başlayan',
    minRating: 800,
    maxRating: 1099,
    textClass: 'text-slate-200',
    badgeClass: 'bg-slate-500/20 border-slate-400/35 text-slate-200',
    barClass: 'from-slate-400 to-emerald-400',
  },
  {
    id: 'amateur',
    title: 'Həvəskar Oyunçu',
    minRating: 1100,
    maxRating: 1399,
    textClass: 'text-emerald-300',
    badgeClass: 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200',
    barClass: 'from-emerald-400 to-teal-300',
  },
  {
    id: 'experienced',
    title: 'Təcrübəli Oyunçu',
    minRating: 1400,
    maxRating: 1799,
    textClass: 'text-sky-300',
    badgeClass: 'bg-sky-500/20 border-sky-400/40 text-sky-200',
    barClass: 'from-sky-400 to-cyan-300',
  },
  {
    id: 'master',
    title: 'Domino Ustası',
    minRating: 1800,
    maxRating: 2299,
    textClass: 'text-amber-300',
    badgeClass: 'bg-amber-400/20 border-amber-400/45 text-amber-200',
    barClass: 'from-amber-400 to-yellow-300',
  },
  {
    id: 'grand_master',
    title: 'Böyük Usta',
    minRating: 2300,
    maxRating: 2899,
    textClass: 'text-orange-300',
    badgeClass: 'bg-orange-500/20 border-orange-400/45 text-orange-200',
    barClass: 'from-amber-500 to-orange-400',
  },
  {
    id: 'grandmaster',
    title: 'Qrossmeyster',
    minRating: 2900,
    maxRating: 3599,
    textClass: 'text-fuchsia-300',
    badgeClass: 'bg-fuchsia-500/20 border-fuchsia-400/45 text-fuchsia-200',
    barClass: 'from-purple-400 to-fuchsia-400',
  },
  {
    id: 'legend',
    title: 'Domino Əfsanəsi',
    minRating: 3600,
    maxRating: null,
    textClass: 'text-yellow-300',
    badgeClass: 'bg-gradient-to-r from-amber-400/30 to-yellow-400/30 border-yellow-300/60 text-yellow-200',
    barClass: 'from-amber-300 via-yellow-400 to-amber-500',
  },
]

export interface PlayerRankInfo extends PlayerRankTier {
  tierIndex: number
  nextTier: PlayerRankTier | null
  progressPercent: number
  pointsToNext: number
}

export function getPlayerRankInfo(rawRating?: number): PlayerRankInfo {
  const rating = Math.max(800, Number(rawRating ?? 1000))
  let tierIndex = 0
  for (let i = 0; i < PLAYER_RANKS.length; i++) {
    if (rating >= PLAYER_RANKS[i].minRating) {
      tierIndex = i
    }
  }

  const current = PLAYER_RANKS[tierIndex]
  const nextTier = PLAYER_RANKS[tierIndex + 1] ?? null

  if (!nextTier) {
    return {
      ...current,
      tierIndex,
      nextTier: null,
      progressPercent: 100,
      pointsToNext: 0,
    }
  }

  const span = Math.max(1, nextTier.minRating - current.minRating)
  const gained = Math.max(0, rating - current.minRating)
  const progressPercent = Math.min(100, Math.max(4, Math.round((gained / span) * 100)))
  const pointsToNext = Math.max(0, nextTier.minRating - rating)

  return {
    ...current,
    tierIndex,
    nextTier,
    progressPercent,
    pointsToNext,
  }
}

export interface ExtraPlayerStats {
  bestStreak: number
}

function getExtraStorageKey(userKey?: string): string {
  return `domino_extra_stats_${userKey || 'guest'}`
}

export function getExtraPlayerStats(
  userKey?: string,
  currentStreak = 0,
): ExtraPlayerStats {
  if (typeof window === 'undefined') {
    return { bestStreak: currentStreak }
  }
  try {
    const raw = window.localStorage.getItem(getExtraStorageKey(userKey))
    const parsed = raw ? (JSON.parse(raw) as Partial<ExtraPlayerStats>) : {}
    const storedBest = Number(parsed.bestStreak ?? 0)
    return {
      bestStreak: Math.max(storedBest, currentStreak),
    }
  } catch {
    return { bestStreak: currentStreak }
  }
}

export function updateExtraPlayerStats(
  userKey: string | undefined,
  won: boolean,
  nextStreak: number,
): ExtraPlayerStats {
  const prev = getExtraPlayerStats(userKey, nextStreak)
  const updated: ExtraPlayerStats = {
    bestStreak: won ? Math.max(prev.bestStreak, nextStreak) : prev.bestStreak,
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        getExtraStorageKey(userKey),
        JSON.stringify(updated),
      )
    } catch {
      // ignore storage errors
    }
  }
  return updated
}
