import { calculateHandPips } from './dominoEngine'
import type { DominoTileData } from '../types/domino'

/**
 * On an empty board (round opening), the starting player must open with their
 * highest double ([6|6] down to [0|0]), or if holding no doubles, their
 * highest-pip tile.
 */
export function getMandatoryOpeningTileId(hand: DominoTileData[]): string | null {
  if (hand.length === 0) return null

  let bestTile: DominoTileData | null = null
  let bestPriority = -1

  for (const tile of hand) {
    const isDouble = tile.a === tile.b
    const priority = isDouble
      ? 1000 + tile.a * 10
      : (tile.a + tile.b) * 10 + Math.max(tile.a, tile.b)
    if (priority > bestPriority) {
      bestPriority = priority
      bestTile = tile
    }
  }

  return bestTile?.id ?? null
}

export function isOpeningMoveLegal(
  tileId: string,
  hand: DominoTileData[],
  rootTile: DominoTileData | null,
): boolean {
  if (rootTile !== null) return true
  const requiredId = getMandatoryOpeningTileId(hand)
  return requiredId === null || requiredId === tileId
}

export interface BlockedSeatCandidate {
  userId: string
  team?: 'A' | 'B' | null
}

export interface BlockedRoundEvaluation {
  winnerTeam: 'A' | 'B' | null
  winnerUserId: string | null
  isTie: boolean
  pipsByUserId: Record<string, number>
}

export function evaluateBlockedRound(
  seats: BlockedSeatCandidate[],
  handsByUserId: Record<string, DominoTileData[]>,
  isTeam2v2: boolean,
): BlockedRoundEvaluation {
  const pipsByUserId: Record<string, number> = {}
  for (const seat of seats) {
    pipsByUserId[seat.userId] = calculateHandPips(handsByUserId[seat.userId] ?? [])
  }

  if (isTeam2v2) {
    let teamAPips = 0
    let teamBPips = 0
    for (const seat of seats) {
      const pips = pipsByUserId[seat.userId] ?? 0
      if (seat.team === 'A') teamAPips += pips
      else if (seat.team === 'B') teamBPips += pips
    }
    if (teamAPips < teamBPips) {
      return { winnerTeam: 'A', winnerUserId: null, isTie: false, pipsByUserId }
    }
    if (teamBPips < teamAPips) {
      return { winnerTeam: 'B', winnerUserId: null, isTie: false, pipsByUserId }
    }
    return { winnerTeam: null, winnerUserId: null, isTie: true, pipsByUserId }
  }

  let minPips = Infinity
  let bestUserId: string | null = null
  let isTie = false

  for (const seat of seats) {
    const pips = pipsByUserId[seat.userId] ?? 0
    if (pips < minPips) {
      minPips = pips
      bestUserId = seat.userId
      isTie = false
    } else if (pips === minPips) {
      isTie = true
    }
  }

  return {
    winnerTeam: null,
    winnerUserId: isTie ? null : bestUserId,
    isTie,
    pipsByUserId,
  }
}

export function computeRemainingTurnSeconds(
  turnStartedAt: number | undefined,
  turnDurationSec: number,
  nowMs: number,
): { remainingSec: number; elapsedMs: number } {
  const safeDuration = Math.max(1, turnDurationSec)
  const startedAt = typeof turnStartedAt === 'number' ? turnStartedAt : nowMs
  const elapsedMs = nowMs - startedAt
  if (elapsedMs <= 0) {
    return { remainingSec: safeDuration, elapsedMs }
  }
  const remainingSec = Math.min(
    safeDuration,
    Math.max(0, Math.ceil((safeDuration * 1000 - elapsedMs) / 1000)),
  )
  return { remainingSec, elapsedMs }
}
