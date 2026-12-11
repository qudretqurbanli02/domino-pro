import assert from 'node:assert/strict'
import test from 'node:test'
import {
  computeRemainingTurnSeconds,
  evaluateBlockedRound,
  getMandatoryOpeningTileId,
  isOpeningMoveLegal,
} from './dominoRules'
import type { DominoTileData } from '../types/domino'

function tile(a: number, b: number): DominoTileData {
  return { id: `${a}-${b}`, a, b }
}

test('getMandatoryOpeningTileId chooses highest double when doubles exist', () => {
  const hand = [tile(2, 2), tile(6, 5), tile(5, 5), tile(1, 1)]
  assert.equal(getMandatoryOpeningTileId(hand), '5-5')
})

test('getMandatoryOpeningTileId prefers [0|0] double over non-double [6|5]', () => {
  const hand = [tile(6, 5), tile(0, 0), tile(4, 3)]
  assert.equal(getMandatoryOpeningTileId(hand), '0-0')
})

test('getMandatoryOpeningTileId falls back to highest pip tile when no double exists', () => {
  const hand = [tile(3, 2), tile(6, 5), tile(4, 4 + 1)]
  assert.equal(getMandatoryOpeningTileId(hand), '6-5')
  assert.equal(getMandatoryOpeningTileId([]), null)
})

test('isOpeningMoveLegal enforces opening tile only while board is empty', () => {
  const hand = [tile(4, 4), tile(6, 1)]
  assert.equal(isOpeningMoveLegal('6-1', hand, null), false)
  assert.equal(isOpeningMoveLegal('4-4', hand, null), true)
  assert.equal(isOpeningMoveLegal('6-1', hand, tile(4, 4)), true)
})

test('evaluateBlockedRound finds lowest-pip winner in solo multi-player and detects ties', () => {
  const seats = [{ userId: 'u1' }, { userId: 'u2' }, { userId: 'u3' }]
  const eval1 = evaluateBlockedRound(
    seats,
    {
      u1: [tile(4, 3)], // 7
      u2: [tile(1, 2)], // 3
      u3: [tile(6, 6)], // 12
    },
    false,
  )
  assert.equal(eval1.isTie, false)
  assert.equal(eval1.winnerUserId, 'u2')
  assert.deepEqual(eval1.pipsByUserId, { u1: 7, u2: 3, u3: 12 })

  const evalTie = evaluateBlockedRound(
    seats,
    {
      u1: [tile(3, 2)], // 5
      u2: [tile(4, 1)], // 5
      u3: [tile(6, 6)], // 12
    },
    false,
  )
  assert.equal(evalTie.isTie, true)
  assert.equal(evalTie.winnerUserId, null)
})

test('evaluateBlockedRound sums team pips correctly in 2v2', () => {
  const seats = [
    { userId: 'a1', team: 'A' as const },
    { userId: 'b1', team: 'B' as const },
    { userId: 'a2', team: 'A' as const },
    { userId: 'b2', team: 'B' as const },
  ]
  const eval2v2 = evaluateBlockedRound(
    seats,
    {
      a1: [tile(1, 1)], // 2
      a2: [tile(2, 1)], // 3 => Team A = 5
      b1: [tile(3, 3)], // 6
      b2: [tile(0, 1)], // 1 => Team B = 7
    },
    true,
  )
  assert.equal(eval2v2.isTie, false)
  assert.equal(eval2v2.winnerTeam, 'A')
})

test('computeRemainingTurnSeconds handles future dealing offset and elapsed seconds', () => {
  const now = 1_000_000
  const future = computeRemainingTurnSeconds(now + 4500, 30, now)
  assert.equal(future.remainingSec, 30)
  assert.ok(future.elapsedMs < 0)

  const mid = computeRemainingTurnSeconds(now - 10_200, 30, now)
  assert.equal(mid.remainingSec, 20)

  const expired = computeRemainingTurnSeconds(now - 35_000, 30, now)
  assert.equal(expired.remainingSec, 0)
})
