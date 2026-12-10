export type LanguageCode = 'az' | 'en' | 'ru' | 'tr'

export type ScreenId =
  | 'splash'
  | 'auth'
  | 'home' | 'quests'
  | 'domino-types'
  | 'customize'
  | 'table-preview'
  | 'online-lobby'
  | 'online-game'
  | 'leaderboard'
  | 'friends'
  | 'profile'
  | 'settings'

export type TileThemeId =
  | 'ivory'
  | 'classic-white'
  | 'black-premium'
  | 'royal-gold'
  | 'walnut-wood'
  | 'white-marble'
  | 'cyber-neon' | 'ruby-crystal' | 'emerald-diamond' | 'platinum-diamond'


export type TableThemeId =
  | 'emerald'
  | 'dark-green'
  | 'royal-blue'
  | 'crimson'
  | 'wood-table'
  | 'obsidian' | 'gold-empire' | 'turquoise-palace' | 'diamond-vip'


export type BotDifficultyId = 'easy' | 'medium' | 'hard' | 'very-hard'

export type BotPlayerCount = 2 | 3 | 4

export type DominoVariantId = 'classic' | 'azerbaijani' | 'telefon'

export interface DominoTileData {
  id: string
  a: number
  b: number
}

export interface PlacedArmTile {
  id: string
  inward: number
  outward: number
}

export type BoardSide = 'left' | 'right'

export interface RenderedBoardTile {
  id: string
  a?: number
  b?: number
  displayTop: number
  displayBottom: number
  isDouble?: boolean
  isRoot?: boolean
  isLatest?: boolean
  side?: BoardSide
  cx: number
  cy: number
  x?: number
  y?: number
  orientation: 'horizontal' | 'vertical'
}

export interface DropTargetSlot {
  side: BoardSide
  cx: number
  cy: number
  x?: number
  y?: number
  expectedValue?: number
}

export interface RoundEndSummary {
  winner: 'player' | 'opponent' | 'draw'
  reason: 'domino' | 'blocked'
  pointsAwarded: number
  playerRemainingPips: number
  opponentRemainingPips: number
  playerRemainingTiles?: DominoTileData[]
  opponentRemainingTiles?: DominoTileData[]
  winnerSeat?: number
  winnerLabel?: string
  isTeam2v2?: boolean
  allHands?: {
    seat: number
    name: string
    isPartner?: boolean
    pips: number
    tiles: DominoTileData[]
  }[]
}
