import type {
  BoardSide,
  BotDifficultyId,
  DominoTileData,
  DominoVariantId,
  PlacedArmTile,
} from '../types/domino'
import { getPlayableSides } from './dominoEngine'
import { getMandatoryOpeningTileId } from './dominoRules'
import { calculateOpenEndsBonus } from './variantRules'

export type BotAction =
  | { type: 'play'; tile: DominoTileData; side: BoardSide }
  | { type: 'draw' }
  | { type: 'pass' }

export interface BotDecisionContext {
  variant?: DominoVariantId
  rootTile?: DominoTileData | null
  leftArm?: PlacedArmTile[]
  rightArm?: PlacedArmTile[]
}

interface CandidateMove {
  tile: DominoTileData
  side: BoardSide
  score: number
}

function getTilePipSum(tile: DominoTileData): number {
  return tile.a + tile.b
}

function countSeenPips(
  hand: DominoTileData[],
  rootTile: DominoTileData | null,
  leftArm: PlacedArmTile[],
  rightArm: PlacedArmTile[],
): number[] {
  const seen = [0, 0, 0, 0, 0, 0, 0]
  const addPair = (x: number, y: number) => {
    if (x >= 0 && x <= 6) seen[x] += 1
    if (y !== x && y >= 0 && y <= 6) seen[y] += 1
  }

  for (const t of hand) addPair(t.a, t.b)
  if (rootTile) addPair(rootTile.a, rootTile.b)
  for (const t of leftArm) addPair(t.inward, t.outward)
  for (const t of rightArm) addPair(t.inward, t.outward)

  return seen
}

function simulatePlacement(
  tile: DominoTileData,
  side: BoardSide,
  leftEnd: number | null,
  rightEnd: number | null,
  rootTile: DominoTileData | null,
  leftArm: PlacedArmTile[],
  rightArm: PlacedArmTile[],
): {
  nextRoot: DominoTileData
  nextLeftArm: PlacedArmTile[]
  nextRightArm: PlacedArmTile[]
  nextLeftEnd: number
  nextRightEnd: number
} {
  if (!rootTile || leftEnd === null || rightEnd === null) {
    return {
      nextRoot: tile,
      nextLeftArm: [],
      nextRightArm: [],
      nextLeftEnd: tile.a,
      nextRightEnd: tile.b,
    }
  }

  if (side === 'left') {
    const outward = tile.a === leftEnd ? tile.b : tile.a
    const placed: PlacedArmTile = {
      id: tile.id,
      inward: leftEnd,
      outward,
    }
    return {
      nextRoot: rootTile,
      nextLeftArm: [...leftArm, placed],
      nextRightArm: rightArm,
      nextLeftEnd: outward,
      nextRightEnd: rightEnd,
    }
  }

  const outward = tile.a === rightEnd ? tile.b : tile.a
  const placed: PlacedArmTile = {
    id: tile.id,
    inward: rightEnd,
    outward,
  }
  return {
    nextRoot: rootTile,
    nextLeftArm: leftArm,
    nextRightArm: [...rightArm, placed],
    nextLeftEnd: leftEnd,
    nextRightEnd: outward,
  }
}

function scoreCandidateMove(
  difficulty: BotDifficultyId,
  tile: DominoTileData,
  side: BoardSide,
  leftEnd: number | null,
  rightEnd: number | null,
  opponentTileCount: number,
  remainingHand: DominoTileData[],
  seenCounts: number[],
  ctx?: BotDecisionContext,
): number {
  const pips = getTilePipSum(tile)
  const isDouble = tile.a === tile.b
  const variant = ctx?.variant ?? 'classic'
  const sim = simulatePlacement(
    tile,
    side,
    leftEnd,
    rightEnd,
    ctx?.rootTile ?? null,
    ctx?.leftArm ?? [],
    ctx?.rightArm ?? [],
  )
  const telefonBonus =
    variant === 'telefon'
      ? calculateOpenEndsBonus(
          variant,
          sim.nextRoot,
          sim.nextLeftArm,
          sim.nextRightArm,
        )
      : 0

  if (difficulty === 'easy') {
    return Math.random() * 100
  }

  // Orta səviyyə: ağır daşlardan xilas olur və Telefon xallarını görür
  if (difficulty === 'medium') {
    return (
      pips * 2 +
      (isDouble ? 4 : 0) +
      telefonBonus * 2.5 +
      Math.random() * 8
    )
  }

  // Çətin və Çox Çətin: Telefon xalı + kart sayma + öz əlində uyğunluq + bloklama
  let score = pips * 2.4

  if (isDouble) {
    score += opponentTileCount <= 3 ? 16 : 9
  }

  if (opponentTileCount <= 2) {
    score += pips * 1.8
  }

  if (variant === 'telefon') {
    score += telefonBonus * (difficulty === 'very-hard' ? 6.5 : 4.5)
  }

  // Öz qalan daşlarımız arasında yeni uclara uyğunluq
  const ownMatchesLeft = remainingHand.filter(
    (t) => t.a === sim.nextLeftEnd || t.b === sim.nextLeftEnd,
  ).length
  const ownMatchesRight = remainingHand.filter(
    (t) => t.a === sim.nextRightEnd || t.b === sim.nextRightEnd,
  ).length

  if (ownMatchesLeft > 0) score += 4 + ownMatchesLeft * 1.5
  else score -= difficulty === 'very-hard' ? 5 : 2

  if (ownMatchesRight > 0) score += 4 + ownMatchesRight * 1.5
  else score -= difficulty === 'very-hard' ? 5 : 2

  // Eyni rəqəmi hər iki uca çıxarmaq: əlimizdə dəstək varsa güclüdür
  if (sim.nextLeftEnd === sim.nextRightEnd) {
    const holdCount = ownMatchesLeft
    if (holdCount >= 1) {
      score += difficulty === 'very-hard' ? 14 : 8
    } else {
      score -= difficulty === 'very-hard' ? 6 : 2
    }
  }

  // Kart sayma: masada + əlimizdə bu rəqəmdən nə qədər çox görünməyən qalıbsa, rəqibdə olma ehtimalı o qədər azdır
  if (difficulty === 'very-hard' || difficulty === 'hard') {
    const leftSeen = seenCounts[sim.nextLeftEnd] ?? 0
    const rightSeen = seenCounts[sim.nextRightEnd] ?? 0
    // Hər rəqəm 7 daşda iştirak edir
    const leftScarcity = Math.max(0, leftSeen - 3)
    const rightScarcity = Math.max(0, rightSeen - 3)
    const weight = difficulty === 'very-hard' ? 4.5 : 2.2
    score += (leftScarcity + rightScarcity) * weight
  }

  score += difficulty === 'very-hard' ? Math.random() * 1.5 : Math.random() * 8
  return score
}

export function chooseBotAction(
  difficulty: BotDifficultyId,
  hand: DominoTileData[],
  leftEnd: number | null,
  rightEnd: number | null,
  bazaarCount: number,
  opponentTileCount = 7,
  context?: BotDecisionContext,
): BotAction {
  const candidates: CandidateMove[] = []
  const seenCounts = countSeenPips(
    hand,
    context?.rootTile ?? null,
    context?.leftArm ?? [],
    context?.rightArm ?? [],
  )

  const isOpeningBoard = leftEnd === null && rightEnd === null
  const mandatoryOpeningId = isOpeningBoard ? getMandatoryOpeningTileId(hand) : null
  const candidateHand =
    isOpeningBoard && mandatoryOpeningId
      ? hand.filter((t) => t.id === mandatoryOpeningId)
      : hand

  for (const tile of candidateHand) {
    const sides = getPlayableSides(tile, leftEnd, rightEnd)
    const remainingHand = hand.filter((t) => t.id !== tile.id)
    for (const side of sides) {
      candidates.push({
        tile,
        side,
        score: scoreCandidateMove(
          difficulty,
          tile,
          side,
          leftEnd,
          rightEnd,
          opponentTileCount,
          remainingHand,
          seenCounts,
          context,
        ),
      })
    }
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score)
    const best = candidates[0]
    return { type: 'play', tile: best.tile, side: best.side }
  }

  if (bazaarCount > 0) {
    return { type: 'draw' }
  }

  return { type: 'pass' }
}