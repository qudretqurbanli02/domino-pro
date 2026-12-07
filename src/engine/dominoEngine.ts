import type {
  BoardSide,
  DominoTileData,
  DropTargetSlot,
  PlacedArmTile,
  RenderedBoardTile,
} from '../types/domino'

// 1. Create standard Double-6 set (28 unique tiles)
export function createDoubleSixDeck(): DominoTileData[] {
  const deck: DominoTileData[] = []
  for (let a = 0; a <= 6; a++) {
    for (let b = a; b <= 6; b++) {
      deck.push({
        id: `tile-${a}-${b}`,
        a,
        b,
      })
    }
  }
  return deck
}

// 2. Unbiased Fisher-Yates shuffle
export function shuffleTiles(tiles: DominoTileData[]): DominoTileData[] {
  const copy = [...tiles]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

// 3. Determine who starts first (highest double, or highest total pips)
export function determineStartingTurn(
  playerHand: DominoTileData[],
  opponentHand: DominoTileData[],
): { starter: 'player' | 'opponent'; recommendedTileId: string } {
  for (let d = 6; d >= 0; d--) {
    const pDouble = playerHand.find((t) => t.a === d && t.b === d)
    if (pDouble) return { starter: 'player', recommendedTileId: pDouble.id }

    const oDouble = opponentHand.find((t) => t.a === d && t.b === d)
    if (oDouble) return { starter: 'opponent', recommendedTileId: oDouble.id }
  }

  let bestPlayer = playerHand[0]
  for (const t of playerHand) {
    if (t.a + t.b > bestPlayer.a + bestPlayer.b) bestPlayer = t
  }

  let bestOpponent = opponentHand[0]
  for (const t of opponentHand) {
    if (t.a + t.b > bestOpponent.a + bestOpponent.b) bestOpponent = t
  }

  if (bestPlayer.a + bestPlayer.b >= bestOpponent.a + bestOpponent.b) {
    return { starter: 'player', recommendedTileId: bestPlayer.id }
  }
  return { starter: 'opponent', recommendedTileId: bestOpponent.id }
}

// 4. Deal a fresh round
export function dealRound() {
  const deck = shuffleTiles(createDoubleSixDeck())
  const playerHand = deck.slice(0, 7)
  const opponentHand = deck.slice(7, 14)
  const bazaar = deck.slice(14)
  const { starter } = determineStartingTurn(playerHand, opponentHand)

  return {
    playerHand,
    opponentHand,
    bazaar,
    starter,
  }
}

// 5. Check which board ends a tile can legally connect to
export function getPlayableSides(
  tile: DominoTileData,
  leftEnd: number | null,
  rightEnd: number | null,
): BoardSide[] {
  if (leftEnd === null || rightEnd === null) {
    return ['right']
  }

  const sides: BoardSide[] = []
  if (tile.a === leftEnd || tile.b === leftEnd) {
    sides.push('left')
  }
  if (tile.a === rightEnd || tile.b === rightEnd) {
    sides.push('right')
  }
  return sides
}

export function canPlayTile(
  tile: DominoTileData,
  leftEnd: number | null,
  rightEnd: number | null,
): boolean {
  return getPlayableSides(tile, leftEnd, rightEnd).length > 0
}

export function hasAnyLegalMove(
  hand: DominoTileData[],
  leftEnd: number | null,
  rightEnd: number | null,
): boolean {
  return hand.some((tile) => canPlayTile(tile, leftEnd, rightEnd))
}

// 6. Sum pips in a hand
export function calculateHandPips(hand: DominoTileData[]): number {
  return hand.reduce((sum, tile) => sum + tile.a + tile.b, 0)
}

// 7. Compute non-overlapping snake board layout + exact Left/Right drop target positions
export function computeSnakeBoardLayout(
  rootTile: DominoTileData | null,
  leftArm: PlacedArmTile[],
  rightArm: PlacedArmTile[],
  latestTileId: string | null,
  isMobile: boolean,
): {
  tiles: RenderedBoardTile[]
  leftDropTarget: DropTargetSlot | null
  rightDropTarget: DropTargetSlot | null
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
} {
  if (!rootTile) {
    return {
      tiles: [],
      leftDropTarget: { side: 'right', cx: 0, cy: 0, expectedValue: -1 },
      rightDropTarget: null,
      bounds: { minX: -120, maxX: 120, minY: -80, maxY: 80 },
    }
  }

  // Tile dimensions in pixels (matches DominoTile size="sm": 36x72 vertical, 72x36 horizontal)
  const LONG = 72
  const SHORT = 36
  const GAP = 3
  const HALF_SPAN = isMobile ? 140 : 265
  const ROW_STEP_Y = 78

  const rendered: RenderedBoardTile[] = []

  // Root tile anchored at (0, 0)
  const rootIsDouble = rootTile.a === rootTile.b
  const rootW = rootIsDouble ? SHORT : LONG
  const rootH = rootIsDouble ? LONG : SHORT

  rendered.push({
    id: rootTile.id,
    displayTop: rootTile.a,
    displayBottom: rootTile.b,
    orientation: rootIsDouble ? 'vertical' : 'horizontal',
    cx: 0,
    cy: 0,
    isLatest: latestTileId === rootTile.id,
  })

  // RIGHT ARM (grows right, bends downward, snakes left, etc.)
  let rCursorX = rootW / 2
  let rCursorY = 0
  let rDir: 1 | -1 = 1
  let rightEndVal = rootTile.b

  for (const item of rightArm) {
    const isDouble = item.inward === item.outward
    const w = isDouble ? SHORT : LONG

    if (rDir === 1 && rCursorX + GAP + w > HALF_SPAN) {
      rCursorY += ROW_STEP_Y
      rDir = -1
    } else if (rDir === -1 && rCursorX - GAP - w < -HALF_SPAN) {
      rCursorY += ROW_STEP_Y
      rDir = 1
    }

    let cx: number
    let displayTop: number
    let displayBottom: number

    if (rDir === 1) {
      cx = rCursorX + GAP + w / 2
      rCursorX = cx + w / 2
      displayTop = item.inward
      displayBottom = item.outward
    } else {
      cx = rCursorX - GAP - w / 2
      rCursorX = cx - w / 2
      displayTop = item.outward
      displayBottom = item.inward
    }

    rendered.push({
      id: item.id,
      displayTop,
      displayBottom,
      orientation: isDouble ? 'vertical' : 'horizontal',
      cx,
      cy: rCursorY,
      isLatest: latestTileId === item.id,
    })

    rightEndVal = item.outward
  }

  // Compute Right Drop Target Slot
  let rDropX = rCursorX
  let rDropY = rCursorY
  let rDropDir = rDir
  if (rDropDir === 1 && rDropX + GAP + LONG > HALF_SPAN) {
    rDropY += ROW_STEP_Y
    rDropDir = -1
  } else if (rDropDir === -1 && rDropX - GAP - LONG < -HALF_SPAN) {
    rDropY += ROW_STEP_Y
    rDropDir = 1
  }
  const rightDropTarget: DropTargetSlot = {
    side: 'right',
    cx: rDropDir === 1 ? rDropX + GAP + 26 : rDropX - GAP - 26,
    cy: rDropY,
    expectedValue: rightEndVal,
  }

  // LEFT ARM (grows left, bends upward, snakes right, etc.)
  let lCursorX = -rootW / 2
  let lCursorY = 0
  let lDir: 1 | -1 = -1
  let leftEndVal = rootTile.a

  for (const item of leftArm) {
    const isDouble = item.inward === item.outward
    const w = isDouble ? SHORT : LONG

    if (lDir === -1 && lCursorX - GAP - w < -HALF_SPAN) {
      lCursorY -= ROW_STEP_Y
      lDir = 1
    } else if (lDir === 1 && lCursorX + GAP + w > HALF_SPAN) {
      lCursorY -= ROW_STEP_Y
      lDir = -1
    }

    let cx: number
    let displayTop: number
    let displayBottom: number

    if (lDir === -1) {
      cx = lCursorX - GAP - w / 2
      lCursorX = cx - w / 2
      displayTop = item.outward
      displayBottom = item.inward
    } else {
      cx = lCursorX + GAP + w / 2
      lCursorX = cx + w / 2
      displayTop = item.inward
      displayBottom = item.outward
    }

    rendered.push({
      id: item.id,
      displayTop,
      displayBottom,
      orientation: isDouble ? 'vertical' : 'horizontal',
      cx,
      cy: lCursorY,
      isLatest: latestTileId === item.id,
    })

    leftEndVal = item.outward
  }

  // Compute Left Drop Target Slot
  let lDropX = lCursorX
  let lDropY = lCursorY
  let lDropDir = lDir
  if (lDropDir === -1 && lDropX - GAP - LONG < -HALF_SPAN) {
    lDropY -= ROW_STEP_Y
    lDropDir = 1
  } else if (lDropDir === 1 && lDropX + GAP + LONG > HALF_SPAN) {
    lDropY -= ROW_STEP_Y
    lDropDir = -1
  }
  const leftDropTarget: DropTargetSlot = {
    side: 'left',
    cx: lDropDir === -1 ? lDropX - GAP - 26 : lDropX + GAP + 26,
    cy: lDropY,
    expectedValue: leftEndVal,
  }

  // Compute bounding box including drop targets
  let minX = Math.min(-rootW / 2, leftDropTarget.cx - 32, rightDropTarget.cx - 32)
  let maxX = Math.max(rootW / 2, leftDropTarget.cx + 32, rightDropTarget.cx + 32)
  let minY = Math.min(-rootH / 2, leftDropTarget.cy - 28, rightDropTarget.cy - 28)
  let maxY = Math.max(rootH / 2, leftDropTarget.cy + 28, rightDropTarget.cy + 28)

  for (const t of rendered) {
    const hw = t.orientation === 'horizontal' ? LONG / 2 : SHORT / 2
    const hh = t.orientation === 'horizontal' ? SHORT / 2 : LONG / 2
    if (t.cx - hw < minX) minX = t.cx - hw
    if (t.cx + hw > maxX) maxX = t.cx + hw
    if (t.cy - hh < minY) minY = t.cy - hh
    if (t.cy + hh > maxY) maxY = t.cy + hh
  }

  return {
    tiles: rendered,
    leftDropTarget,
    rightDropTarget,
    bounds: { minX, maxX, minY, maxY },
  }
}