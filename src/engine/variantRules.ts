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

export interface RoomSettingsConfig {
  isTeam2v2?: boolean
  assistMode?: boolean
  variant: DominoVariantId
  maxPlayers: 2 | 3 | 4
  targetScore: number
  turnDurationSec: number
  allowUndo: boolean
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
    ruleSummary: '28 daşlıq standart domino. Gediş olmadıqda bazardan daş çəkilir.',
  },
  azerbaijani: {
    id: 'azerbaijani',
    shortLabel: 'Bizim 101',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: true,
    targetScore: 101,
    scoreDivisor: null,
    ruleSummary: 'Milli 101 dominosu — 2, 3 nəfər (tək-tək) və ya 4 nəfər (2×2 komanda).',
  },
  telefon: {
    id: 'telefon',
    shortLabel: 'Telefon',
    maxPip: 6,
    handSize: 7,
    allowBazaarDraw: true,
    targetScore: 150,
    scoreDivisor: 5,
    ruleSummary: 'Masanın açıq uclarının cəmi 5-ə bölündükdə dərhal xal qazanılır!',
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

  if (highestDouble === -1) {
    let bestPips = -1
    for (const t of playerHand) {
      if (t.a + t.b > bestPips) {
        bestPips = t.a + t.b
        starter = 'player'
      }
    }
    for (const t of opponentHand) {
      if (t.a + t.b > bestPips) {
        bestPips = t.a + t.b
        starter = 'opponent'
      }
    }
  }

  return { playerHand, opponentHand, bazaar, starter }
}

export function dealMultiplayerHands(
  variant: DominoVariantId | string | null | undefined,
  playerCount: number,
) {
  const cleanVariant = normalizeDominoVariant(variant)
  const cfg = getVariantConfig(cleanVariant)
  const count = Math.min(4, Math.max(2, playerCount))
  const handSize = cleanVariant === 'telefon' && count >= 3 ? 5 : cfg.handSize
  const deck = shuffleArray(createCustomDominoSet(cfg.maxPip))
  const hands: DominoTileData[][] = []

  for (let i = 0; i < count; i++) {
    hands.push(deck.slice(i * handSize, (i + 1) * handSize))
  }
  const bazaar = cfg.allowBazaarDraw ? deck.slice(count * handSize) : []

  let highestDouble = -1
  let starterIndex = 0
  for (let p = 0; p < count; p++) {
    for (const t of hands[p]) {
      if (t.a === t.b && t.a > highestDouble) {
        highestDouble = t.a
        starterIndex = p
      }
    }
  }

  if (highestDouble === -1) {
    let bestPips = -1
    for (let p = 0; p < count; p++) {
      for (const t of hands[p]) {
        if (t.a + t.b > bestPips) {
          bestPips = t.a + t.b
          starterIndex = p
        }
      }
    }
  }

  return { hands, bazaar, starterIndex }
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