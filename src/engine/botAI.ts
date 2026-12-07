import type {
  BoardSide,
  BotDifficultyId,
  DominoTileData,
} from '../types/domino'
import { getPlayableSides } from './dominoEngine'

export type BotAction =
  | { type: 'play'; tile: DominoTileData; side: BoardSide }
  | { type: 'draw' }
  | { type: 'pass' }

interface CandidateMove {
  tile: DominoTileData
  side: BoardSide
  score: number
}

function getTilePipSum(tile: DominoTileData): number {
  return tile.a + tile.b
}

function scoreCandidateMove(
  difficulty: BotDifficultyId,
  tile: DominoTileData,
  side: BoardSide,
  leftEnd: number | null,
  rightEnd: number | null,
  opponentTileCount: number,
): number {
  const pips = getTilePipSum(tile)
  const isDouble = tile.a === tile.b

  if (difficulty === 'easy') {
    return Math.random() * 100
  }

  // Orta səviyyə: ağır daşlardan xilas olmağa üstünlük verir
  if (difficulty === 'medium') {
    return pips * 2 + (isDouble ? 4 : 0) + Math.random() * 8
  }

  // Çətin və Çox Çətin səviyyə: əldəki qoşaları atmaq və rəqibin əlinə uyğun uc saxlamaq
  let score = pips * 2.5

  if (isDouble) {
    score += 10
  }

  if (opponentTileCount <= 2) {
    score += pips * 1.5
  }

  if (leftEnd !== null && rightEnd !== null) {
    const nextLeft = side === 'left' ? (tile.a === leftEnd ? tile.b : tile.a) : leftEnd
    const nextRight = side === 'right' ? (tile.a === rightEnd ? tile.b : tile.a) : rightEnd
    if (nextLeft === nextRight) {
      score += difficulty === 'very-hard' ? 12 : 6
    }
  }

  if (difficulty === 'very-hard') {
    score += Math.random() * 2
  } else {
    score += Math.random() * 10
  }

  return score
}

export function chooseBotAction(
  difficulty: BotDifficultyId,
  hand: DominoTileData[],
  leftEnd: number | null,
  rightEnd: number | null,
  bazaarCount: number,
  opponentTileCount = 7,
): BotAction {
  const candidates: CandidateMove[] = []

  for (const tile of hand) {
    const sides = getPlayableSides(tile, leftEnd, rightEnd)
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