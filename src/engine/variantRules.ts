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
  classic: {
    id: 'classic',
    shortLabel: 'Klassik',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: true,
    targetScore: 101,
    scoreDivisor: null,
    ruleSummary: '28 daşlıq standart domino. Gediş olmadıqda bazardan daş çəkilir (101 xal).',
  },
  azerbaijani: {
    id: 'azerbaijani',
    shortLabel: 'Bizim 101',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: true,
    targetScore: 101,
    scoreDivisor: null,
    ruleSummary: 'Ənənəvi Azərbaycan 101 dominosu — rəqibin əlində qalan xalları toplayıb 101-ə çat.',
  },
  telefon: {
    id: 'telefon',
    shortLabel: 'Telefon',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: true,
    targetScore: 150,
    scoreDivisor: 5,
    ruleSummary: 'Masanın açıq uclarının cəmi 5-ə bölündükdə dərhal xal qazanılır (150 xala qədər)!',
  },
}

export function normalizeDominoVariant(raw?: string | null): DominoVariantId {
  if (raw === 'azerbaijani') return 'azerbaijani'
  if (raw === 'telefon' || raw === 'all-fives') return 'telefon'
  return 'classic'
}

export function getVariantConfig(variant?: DominoVariantId | string | null): VariantRuleConfig {
  return VARIANT_RULES[normalizeDominoVariant(variant)]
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

export function dealVariantRound(variant?: DominoVariantId | string | null) {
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

export function calculateOpenEndsBonus(
  variant: DominoVariantId | string | null | undefined,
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
    if (leftArm.length > 0) {
      const tip = leftArm[leftArm.length - 1]
      total += tip.inward === tip.outward ? tip.outward * 2 : tip.outward
    } else {
      total += rootTile.a === rootTile.b ? rootTile.a * 2 : rootTile.a
    }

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