import type {
  DominoTileData,
  DominoVariantId,
  PlacedArmTile,
} from '../types/domino'

export interface VariantRuleConfig {
  id: DominoVariantId
  shortLabel: string
  maxPip: number
  handSize: number
  allowBazaarDraw: boolean
  targetScore: number
  scoreDivisor: 5 | 3 | null
  ruleSummary: string
}

export const VARIANT_RULES: Record<DominoVariantId, VariantRuleConfig> = {
  'classic-draw': {
    id: 'classic-draw',
    shortLabel: 'Classic Draw',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: true,
    targetScore: 101,
    scoreDivisor: null,
    ruleSummary: 'Klassik 28 daşlıq domino. Gediş yoxdursa bazardan daş çəkilir.',
  },
  azerbaijani: {
    id: 'azerbaijani',
    shortLabel: 'Azərbaycan (101)',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: true,
    targetScore: 101,
    scoreDivisor: null,
    ruleSummary: '101 xala qədər milli domino. Bazardan çəkmə açıqdır.',
  },
  block: {
    id: 'block',
    shortLabel: 'Bağlı (Block)',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: false,
    targetScore: 101,
    scoreDivisor: null,
    ruleSummary: 'Bazardan daş çəkmək yoxdur! Gediş yoxdursa dərhal Pas edilir.',
  },
  'all-fives': {
    id: 'all-fives',
    shortLabel: 'All Fives (5-lik)',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: true,
    targetScore: 150,
    scoreDivisor: 5,
    ruleSummary: 'Masanın açıq uclarının cəmi 5-ə bölünəndə dərhal xal qazanılır!',
  },
  russian: {
    id: 'russian',
    shortLabel: 'Kozel (101)',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: true,
    targetScore: 101,
    scoreDivisor: null,
    ruleSummary: '101 xallıq Kozel qaydası. Əlindəki daşların cəmi az olan qazanır.',
  },
  'all-threes': {
    id: 'all-threes',
    shortLabel: 'All Threes (3-lük)',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: true,
    targetScore: 120,
    scoreDivisor: 3,
    ruleSummary: 'Masanın açıq uclarının cəmi 3-ə bölünəndə dərhal xal qazanılır!',
  },
  'mexican-train': {
    id: 'mexican-train',
    shortLabel: 'Double-12 Arena',
    maxPip: 12,
    handSize: 10,
    allowBazaarDraw: true,
    targetScore: 150,
    scoreDivisor: null,
    ruleSummary: '91 daşlıq (0–12) böyük dəst və hərəyə 10 daş paylanır.',
  },
  'chicken-foot': {
    id: 'chicken-foot',
    shortLabel: 'Double-9 Arena',
    maxPip: 9,
    handSize: 9,
    allowBazaarDraw: true,
    targetScore: 120,
    scoreDivisor: null,
    ruleSummary: '55 daşlıq (0–9) orta-böyük dəst və hərəyə 9 daş paylanır.',
  },
  'double-9': {
    id: 'double-9',
    shortLabel: 'Double-9 Standard',
    maxPip: 9,
    handSize: 9,
    allowBazaarDraw: true,
    targetScore: 120,
    scoreDivisor: null,
    ruleSummary: '55 daşlıq (0–9) genişləndirilmiş dəst.',
  },
  'double-12': {
    id: 'double-12',
    shortLabel: 'Double-12 Pro',
    maxPip: 12,
    handSize: 10,
    allowBazaarDraw: true,
    targetScore: 150,
    scoreDivisor: null,
    ruleSummary: '91 daşlıq (0–12) peşəkar dəst.',
  },
}

export function getVariantConfig(variant: DominoVariantId): VariantRuleConfig {
  return VARIANT_RULES[variant] ?? VARIANT_RULES['classic-draw']
}

export function createCustomDominoSet(maxPip: number): DominoTileData[] {
  const tiles: DominoTileData[] = []
  for (let a = 0; a <= maxPip; a++) {
    for (let b = a; b <= maxPip; b++) {
      tiles.push({ id: `${a}-${b}`, a, b })
    }
  }
  return tiles
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

export function dealVariantRound(variant: DominoVariantId) {
  const cfg = getVariantConfig(variant)
  const deck = shuffleArray(createCustomDominoSet(cfg.maxPip))

  const playerHand = deck.slice(0, cfg.handSize)
  const opponentHand = deck.slice(cfg.handSize, cfg.handSize * 2)
  const bazaar = cfg.allowBazaarDraw ? deck.slice(cfg.handSize * 2) : []

  let highestDouble = -1
  let starter: 'player' | 'opponent' = 'player'

  for (const t of playerHand) {
    if (t.a === t.b && t.a > highestDouble) {
      highestDouble = t.a
      starter = 'player'
    }
  }
  for (const t of opponentHand) {
    if (t.a === t.b && t.a > highestDouble) {
      highestDouble = t.a
      starter = 'opponent'
    }
  }

  return { playerHand, opponentHand, bazaar, starter }
}

/**
 * All Fives və All Threes üçün masanın açıq uclarının cəmindən ani xal hesablayır.
 */
export function calculateOpenEndsBonus(
  variant: DominoVariantId,
  rootTile: DominoTileData | null,
  leftArm: PlacedArmTile[],
  rightArm: PlacedArmTile[],
): number {
  const cfg = getVariantConfig(variant)
  if (!cfg.scoreDivisor || !rootTile) return 0

  let total = 0

  if (leftArm.length === 0 && rightArm.length === 0) {
    total = rootTile.a + rootTile.b
  } else {
    // Sol uc
    if (leftArm.length > 0) {
      const tip = leftArm[leftArm.length - 1]
      total += tip.inward === tip.outward ? tip.outward * 2 : tip.outward
    } else {
      total += rootTile.a === rootTile.b ? rootTile.a * 2 : rootTile.a
    }

    // Sağ uc
    if (rightArm.length > 0) {
      const tip = rightArm[rightArm.length - 1]
      total += tip.inward === tip.outward ? tip.outward * 2 : tip.outward
    } else {
      total += rootTile.a === rootTile.b ? rootTile.b * 2 : rootTile.b
    }
  }

  if (total > 0 && total % cfg.scoreDivisor === 0) {
    return total
  }
  return 0
}