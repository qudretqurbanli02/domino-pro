import type { TableThemeId, TileThemeId } from '../types/domino'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Bot,
  Check,
  Layers,
  Lock,
  Palette,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { DominoTile } from './DominoTile'
import { GameBoard } from './GameBoard'
import { BazaarModal } from './BazaarModal'
import {
  EmojiPickerBar,
  OpponentReactionBubble,
} from './EmojiReactionBar'
import {
  calculateHandPips,
  canPlayTile,
  getPlayableSides,
  hasAnyLegalMove,
} from '../engine/dominoEngine'
import {
  calculateOpenEndsBonus,
  dealVariantRound,
  getVariantConfig,
} from '../engine/variantRules'
import { chooseBotAction } from '../engine/botAI'
import {
  playDrawSound,
  playShuffleSound,
  playInvalidSound,
  playTilePlaceSound,
  playWinSound,
} from '../utils/sound'
import type { ReactionEmojiId } from '../lib/multiplayerApi'
import type {
  BoardSide,
  DominoTileData,
  PlacedArmTile,
  RoundEndSummary,
} from '../types/domino'

interface GameScreenProps {
  tableGradient: string
  tableBorder: string
}

interface BotMoveSnapshot {
  playerHand: DominoTileData[]
  opponentHand: DominoTileData[]
  bazaar: DominoTileData[]
  rootTile: DominoTileData | null
  leftArm: PlacedArmTile[]
  rightArm: PlacedArmTile[]
  leftEnd: number | null
  rightEnd: number | null
  latestTileId: string | null
  playerScore: number
  opponentScore: number
}

interface BotUndoFlight {
  playerTile: DominoTileData
  botTile: DominoTileData | null
}

// Videodakı kimi: 28 daşlıq qarışma sahəsi və 7 daşın bir-bir ələ paylanması
const SHUFFLE_OFFSETS: Array<{
  x1: number
  y1: number
  r1: number
  x2: number
  y2: number
  r2: number
  x3: number
  y3: number
  r3: number
  stopX: number
  stopY: number
  stopRot: number
}> = Array.from({ length: 28 }, (_, idx) => {
  const h = (seed: number) => {
    const v = Math.sin((idx + 1) * seed * 12.9898) * 43758.5453
    return v - Math.floor(v)
  }
  const x1 = Math.round((h(1.13) - 0.5) * 260)
  const y1 = Math.round((h(2.37) - 0.5) * 165)
  const r1 = Math.round((h(3.71) - 0.5) * 320)

  const x2 = Math.round((h(4.19) - 0.5) * 270)
  const y2 = Math.round((h(5.43) - 0.5) * 170)
  const r2 = Math.round((h(6.83) - 0.5) * 340)

  const x3 = Math.round((h(7.29) - 0.5) * 250)
  const y3 = Math.round((h(8.61) - 0.5) * 160)
  const r3 = Math.round((h(9.17) - 0.5) * 310)

  const stopX = Math.round((h(10.51) - 0.5) * 235)
  const stopY = Math.round((h(11.87) - 0.5) * 150)
  const stopRot = Math.round((h(13.23) - 0.5) * 300)

  return { x1, y1, r1, x2, y2, r2, x3, y3, r3, stopX, stopY, stopRot }
})

const BOT_MATCH_STORAGE_KEY = 'domino_bot_match_v1'
const MAX_BOT_IDLE_MS = 30 * 60 * 1000

interface StoredBotGameState {
  savedAt: number
  dominoVariant: string
  botDifficulty: string
  roundNumber: number
  playerScore: number
  opponentScore: number
  playerHand: DominoTileData[]
  opponentHand: DominoTileData[]
  bazaar: DominoTileData[]
  rootTile: DominoTileData | null
  leftArm: PlacedArmTile[]
  rightArm: PlacedArmTile[]
  leftEnd: number | null
  rightEnd: number | null
  latestTileId: string | null
  turn: 'player' | 'opponent'
  roundSummary: RoundEndSummary | null
  matchOver: boolean
  undoHistory: BotMoveSnapshot[]
}

function saveBotMatch(state: StoredBotGameState) {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(BOT_MATCH_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // ignore storage errors
  }
}

function readSavedBotMatch(): StoredBotGameState | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(BOT_MATCH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredBotGameState
    if (
      !parsed ||
      parsed.matchOver ||
      Date.now() - Number(parsed.savedAt || 0) > MAX_BOT_IDLE_MS ||
      !Array.isArray(parsed.playerHand) ||
      !Array.isArray(parsed.opponentHand)
    ) {
      window.sessionStorage.removeItem(BOT_MATCH_STORAGE_KEY)
      window.localStorage.removeItem(BOT_MATCH_STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    window.sessionStorage.removeItem(BOT_MATCH_STORAGE_KEY)
    window.localStorage.removeItem(BOT_MATCH_STORAGE_KEY)
    return null
  }
}

function clearSavedBotMatch() {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(BOT_MATCH_STORAGE_KEY)
    window.localStorage.removeItem(BOT_MATCH_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}


const GAME_TABLE_CATALOG: Array<{
  id: TableThemeId
  name: string
  price: number
  felt: string
  rail: string
  accent: string
}> = [
  {
    id: 'emerald',
    name: "Zümrüd Yaşıl",
    price: 0,
    felt: 'radial-gradient(circle at 50% 35%, #16805d 0%, #0a4d38 65%, #04291e 100%)',
    rail: '#d97706',
    accent: '#34d399',
  },
  {
    id: 'dark-green',
    name: "Tünd Kazino",
    price: 0,
    felt: 'radial-gradient(circle at 50% 35%, #16805d 0%, #0a4d38 65%, #04291e 100%)',
    rail: '#d97706',
    accent: '#34d399',
  },
  {
    id: 'royal-blue',
    name: "Kral Mavisi",
    price: 600,
    felt: 'radial-gradient(circle at 50% 35%, #1d4ed8 0%, #1e3a8a 68%, #0c1944 100%)',
    rail: '#fbbf24',
    accent: '#93c5fd',
  },
  {
    id: 'crimson',
    name: "Tünd Qırmızı",
    price: 1100,
    felt: 'radial-gradient(circle at 50% 35%, #b91c1c 0%, #7f1d1d 68%, #3b0707 100%)',
    rail: '#f59e0b',
    accent: '#fca5a5',
  },
  {
    id: 'wood-table',
    name: "Klassik Taxta",
    price: 1750,
    felt: 'radial-gradient(circle at 50% 35%, #92400e 0%, #5c2808 68%, #2e1203 100%)',
    rail: '#fcd34d',
    accent: '#fdba74',
  },
  {
    id: 'obsidian',
    name: "Qara Obsidian",
    price: 2600,
    felt: 'radial-gradient(circle at 50% 35%, #27272a 0%, #18181b 68%, #09090b 100%)',
    rail: '#fbbf24',
    accent: '#fde68a',
  },
  {
    id: 'gold-empire',
    name: "Qızıl İmperiya",
    price: 3800,
    felt: 'radial-gradient(circle at 50% 35%, #b45309 0%, #78350f 62%, #291003 100%)',
    rail: '#fde047',
    accent: '#fef08a',
  },
  {
    id: 'turquoise-palace',
    name: "Firuzə Saray",
    price: 5200,
    felt: 'radial-gradient(circle at 50% 35%, #0e7490 0%, #115e59 64%, #042f2e 100%)',
    rail: '#67e8f9',
    accent: '#a5f3fc',
  },
  {
    id: 'diamond-vip',
    name: "Almaz VIP",
    price: 7500,
    felt: 'radial-gradient(circle at 50% 35%, #312e81 0%, #1e1b4b 64%, #090a1a 100%)',
    rail: '#e0f2fe',
    accent: '#7dd3fc',
  },
]

const GAME_TILE_CATALOG: Array<{
  id: TileThemeId
  name: string
  price: number
}> = [
  { id: 'ivory', name: "Fil Sümüyü", price: 0 },
  { id: 'classic-white', name: "Klassik Ağ", price: 0 },
  { id: 'black-premium', name: "Qara Premium", price: 500 },
  { id: 'royal-gold', name: "Qızılı Kral", price: 950 },
  { id: 'walnut-wood', name: "Qoz Ağacı", price: 1500 },
  { id: 'white-marble', name: "Ağ Mərmər", price: 2200 },
  { id: 'cyber-neon', name: "Neon Kiber", price: 3200 },
  { id: 'ruby-crystal', name: "Yaqut Kristal", price: 4500 },
  { id: 'emerald-diamond', name: "Zümrüd Brilyant", price: 6000 },
  { id: 'platinum-diamond', name: "Platin Almaz", price: 8500 },
]

function triggerDominoClack() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(520, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.045)
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.055)
    window.setTimeout(() => ctx.close().catch(() => {}), 90)
  } catch {
    // ignore audio block
  }
}

export function GameScreen({ tableGradient, tableBorder }: GameScreenProps) {
  const _customStore = useAppStore()
  const _activeTableTheme = _customStore.tableTheme
  const _activeTileTheme = _customStore.tileTheme
  const _setActiveTableTheme = _customStore.setTableTheme
  const _setActiveTileTheme = _customStore.setTileTheme
  const _gamePrefs = _customStore.gamePrefs
  const _updateGamePrefs = _customStore.updateGamePrefs
  const _economy = _customStore.economy
  const [_customDrawerOpen, _setCustomDrawerOpen] = useState(false)
  const _activeTableObj =
    GAME_TABLE_CATALOG.find((tItem) => tItem.id === _activeTableTheme) ??
    GAME_TABLE_CATALOG[0]

  const { t } = useTranslation()
  const {
    user,
    tileTheme,
    botDifficulty,
    dominoVariant,
    soundEnabled,
    setScreen,
    toggleSound,
    recordMatchResult,
  } = useAppStore()

  const variantCfg = useMemo(
    () => getVariantConfig(dominoVariant),
    [dominoVariant],
  )

  const [roundNumber, setRoundNumber] = useState(1)
  const [playerScore, setPlayerScore] = useState(0)
  const [opponentScore, setOpponentScore] = useState(0)

  const [playerHand, setPlayerHand] = useState<DominoTileData[]>([])
  const [opponentHand, setOpponentHand] = useState<DominoTileData[]>([])
  const [bazaar, setBazaar] = useState<DominoTileData[]>([])
  const [bazaarSlots, setBazaarSlots] = useState<(DominoTileData | null)[]>([])

  const [rootTile, setRootTile] = useState<DominoTileData | null>(null)
  const [leftArm, setLeftArm] = useState<PlacedArmTile[]>([])
  const [rightArm, setRightArm] = useState<PlacedArmTile[]>([])
  const [leftEnd, setLeftEnd] = useState<number | null>(null)
  const [rightEnd, setRightEnd] = useState<number | null>(null)
  const [latestTileId, setLatestTileId] = useState<string | null>(null)

  const [turn, setTurn] = useState<'player' | 'opponent'>('player')
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [bonusBanner, setBonusBanner] = useState<string | null>(null)
  const [roundSummary, setRoundSummary] = useState<RoundEndSummary | null>(null)
  const [showSummaryModal, setShowSummaryModal] = useState(false)
  const [matchOver, setMatchOver] = useState(false)
  const [showExitConfirm, setShowExitConfirm] = useState(false)
  const botMatchOverRef = useRef(false)
  botMatchOverRef.current = matchOver
  const hasPushedBotHistoryRef = useRef(false)
  const [botTurnSecondsLeft, setBotTurnSecondsLeft] = useState(30)

  const [undoHistory, setUndoHistory] = useState<BotMoveSnapshot[]>([])
  const [undoFlight, setUndoFlight] = useState<BotUndoFlight | null>(null)
  const [returningTileId, setReturningTileId] = useState<string | null>(null)

  const [isBazaarOpen, setIsBazaarOpen] = useState(false)
  const [lastDrawnHint, setLastDrawnHint] = useState<string | null>(null)
  const [justDrawnTileId, setJustDrawnTileId] = useState<string | null>(null)
  const handRowRef = useRef<HTMLDivElement | null>(null)

  const [botReaction, setBotReaction] = useState<{
    id: ReactionEmojiId
    key: string
  } | null>(null)
  const reactionTimerRef = useRef<number | null>(null)

  const [dealPhase, setDealPhase] = useState<'shuffling' | 'dealing' | 'ready'>('shuffling')
  const [flyingTarget, setFlyingTarget] = useState<{
    id: number
    to: 'player' | 'opponent' | 'bazaar'
  } | null>(null)
  const [undealtCount, setUndealtCount] = useState(28)
  const [visibleBazaarCount, setVisibleBazaarCount] = useState(0)

  const botTimerRef = useRef<number | null>(null)
  const shuffleTimerRef = useRef<number | null>(null)
  const shuffleSoundStopRef = useRef<(() => void) | null>(null)
  const dealIntervalRef = useRef<number | null>(null)
  const undoAnimTimerRef = useRef<number | null>(null)
  const returnHighlightTimerRef = useRef<number | null>(null)

  const clearIntroTimers = useCallback(() => {
    if (shuffleSoundStopRef.current) {
      shuffleSoundStopRef.current()
      shuffleSoundStopRef.current = null
    }
    if (shuffleTimerRef.current) {
      window.clearTimeout(shuffleTimerRef.current)
      shuffleTimerRef.current = null
    }
    if (dealIntervalRef.current) {
      window.clearInterval(dealIntervalRef.current)
      dealIntervalRef.current = null
    }
  }, [])

  const clearUndoTimers = useCallback(() => {
    if (undoAnimTimerRef.current) {
      window.clearTimeout(undoAnimTimerRef.current)
      undoAnimTimerRef.current = null
    }
    if (returnHighlightTimerRef.current) {
      window.clearTimeout(returnHighlightTimerRef.current)
      returnHighlightTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    if (!roundSummary) {
      setShowSummaryModal(false)
      return
    }
    const timer = window.setTimeout(() => {
      setShowSummaryModal(true)
    }, 2250)
    return () => window.clearTimeout(timer)
  }, [roundSummary])

  const showOppReaction = useCallback((emojiId: ReactionEmojiId) => {
    if (reactionTimerRef.current) {
      window.clearTimeout(reactionTimerRef.current)
    }
    const key = `${emojiId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    setBotReaction({ id: emojiId, key })
    reactionTimerRef.current = window.setTimeout(() => {
      setBotReaction((prev) => (prev?.key === key ? null : prev))
    }, 2000)
  }, [])

  const handlePlayerSendEmoji = useCallback(
    (emojiId: ReactionEmojiId) => {
      const replyMap: Record<ReactionEmojiId, ReactionEmojiId> = {
        laugh: 'laugh',
        cool: 'clap',
        think: 'cool',
        wow: 'wow',
        clap: 'cool',
        stressed: 'laugh',
      }
      window.setTimeout(() => {
        showOppReaction(replyMap[emojiId])
      }, 450)
    },
    [showOppReaction],
  )

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev))
    }, 2200)
  }, [])

  const showBonus = useCallback((msg: string) => {
    setBonusBanner(msg)
    setTimeout(() => {
      setBonusBanner((prev) => (prev === msg ? null : prev))
    }, 2200)
  }, [])

  const startRound = useCallback(
    (nextRoundNum: number, resetMatch = false) => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current)
      }
      clearIntroTimers()
      clearUndoTimers()

      const dealt = dealVariantRound(dominoVariant)
      setRoundNumber(nextRoundNum)
      if (resetMatch) {
        setPlayerScore(0)
        setOpponentScore(0)
        setMatchOver(false)
      }

      setPlayerHand([])
      setOpponentHand([])
      setBazaar([])
      setBazaarSlots([])
      setRootTile(null)
      setLeftArm([])
      setRightArm([])
      setLeftEnd(null)
      setRightEnd(null)
      setLatestTileId(null)
      setSelectedTileId(null)
      setRoundSummary(null)
      setShowSummaryModal(false)
      setUndoHistory([])
      setUndoFlight(null)
      setReturningTileId(null)
      setIsBazaarOpen(false)
      setLastDrawnHint(null)
      setTurn(dealt.starter)

      const totalToDeal = dealt.playerHand.length + dealt.opponentHand.length
      const bazaarTotal = dealt.bazaar.length
      setVisibleBazaarCount(0)
      setUndealtCount(28)
      setFlyingTarget(null)
      setDealPhase('shuffling')
      shuffleSoundStopRef.current = playShuffleSound(soundEnabled)

      shuffleTimerRef.current = window.setTimeout(() => {
        setDealPhase('dealing')
        // safe-ready-fallback
        window.setTimeout(() => { setDealPhase((p) => (p === 'dealing' ? 'ready' : p)) }, 4200)
        let step = 0

        dealIntervalRef.current = window.setInterval(() => {
          if (step >= totalToDeal) {
            if (dealIntervalRef.current) {
              window.clearInterval(dealIntervalRef.current)
              dealIntervalRef.current = null
            }
            setPlayerHand(dealt.playerHand)
            setOpponentHand(dealt.opponentHand)
            setUndealtCount(0)
            setFlyingTarget(null)
            setBazaar(dealt.bazaar)
            setBazaarSlots(dealt.bazaar)
            setVisibleBazaarCount(bazaarTotal)
            setDealPhase('ready')
            return
          }

          const isPlayerTurnToReceive = step % 2 === 0
          const cardIdx = Math.floor(step / 2)

          playDrawSound(soundEnabled)
          setUndealtCount(Math.max(0, 28 - step - 1))

          if (isPlayerTurnToReceive && dealt.playerHand[cardIdx]) {
            setFlyingTarget({ id: step, to: 'player' })
            setPlayerHand((prev) => [...prev, dealt.playerHand[cardIdx]])
          } else if (!isPlayerTurnToReceive && dealt.opponentHand[cardIdx]) {
            setFlyingTarget({ id: step, to: 'opponent' })
            setOpponentHand((prev) => [...prev, dealt.opponentHand[cardIdx]])
          }

          step += 1
        }, 160)
      }, 1550)
    },
    [dominoVariant, clearIntroTimers, clearUndoTimers, soundEnabled],
  )

  const didMountInitRef = useRef(false)

  useEffect(() => {
    if (!didMountInitRef.current) {
      didMountInitRef.current = true
      const saved = readSavedBotMatch()
      if (saved) {
        clearIntroTimers()
        clearUndoTimers()
        setRoundNumber(saved.roundNumber)
        setPlayerScore(saved.playerScore)
        setOpponentScore(saved.opponentScore)
        setPlayerHand(saved.playerHand)
        setOpponentHand(saved.opponentHand)
        setBazaar(saved.bazaar)
        setBazaarSlots(saved.bazaar)
        setRootTile(saved.rootTile)
        setLeftArm(saved.leftArm)
        setRightArm(saved.rightArm)
        setLeftEnd(saved.leftEnd)
        setRightEnd(saved.rightEnd)
        setLatestTileId(saved.latestTileId)
        setTurn(saved.turn)
        setRoundSummary(saved.roundSummary)
        setMatchOver(saved.matchOver)
        setUndoHistory(saved.undoHistory ?? [])
        setDealPhase('ready')
        showToast('Oyun qaldığı yerdən bərpa olundu ✓')
      } else {
        startRound(1, true)
      }
    }
    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current)
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current)
      clearIntroTimers()
      clearUndoTimers()
    }
  }, [startRound, clearIntroTimers, clearUndoTimers, showToast])

  useEffect(() => {
    if (dealPhase !== 'ready') return
    if (matchOver) {
      clearSavedBotMatch()
      return
    }
    saveBotMatch({
      savedAt: Date.now(),
      dominoVariant,
      botDifficulty,
      roundNumber,
      playerScore,
      opponentScore,
      playerHand,
      opponentHand,
      bazaar,
      rootTile,
      leftArm,
      rightArm,
      leftEnd,
      rightEnd,
      latestTileId,
      turn,
      roundSummary,
      matchOver,
      undoHistory,
    })
  }, [
    dealPhase,
    matchOver,
    dominoVariant,
    botDifficulty,
    roundNumber,
    playerScore,
    opponentScore,
    playerHand,
    opponentHand,
    bazaar,
    rootTile,
    leftArm,
    rightArm,
    leftEnd,
    rightEnd,
    latestTileId,
    turn,
    roundSummary,
    undoHistory,
  ])

  const finishRound = useCallback(
    (
      winner: 'player' | 'opponent' | 'draw',
      reason: 'domino' | 'blocked',
      finalPlayerHand: DominoTileData[],
      finalOpponentHand: DominoTileData[],
      currentPlayerScore: number,
      currentOpponentScore: number,
    ) => {
      const pPips = calculateHandPips(finalPlayerHand)
      const oPips = calculateHandPips(finalOpponentHand)
      const awarded =
        winner === 'player' ? oPips : winner === 'opponent' ? pPips : 0

      const updatedPlayerScore =
        winner === 'player' ? currentPlayerScore + awarded : currentPlayerScore
      const updatedOpponentScore =
        winner === 'opponent'
          ? currentOpponentScore + awarded
          : currentOpponentScore

      setPlayerScore(updatedPlayerScore)
      setOpponentScore(updatedOpponentScore)

      const isMatchFinished =
        updatedPlayerScore >= variantCfg.targetScore ||
        updatedOpponentScore >= variantCfg.targetScore

      setUndoHistory([])
      setMatchOver(isMatchFinished)
      setRoundSummary({
        winner,
        reason,
        pointsAwarded: awarded,
        playerRemainingPips: pPips,
        opponentRemainingPips: oPips,
        playerRemainingTiles: [...finalPlayerHand],
        opponentRemainingTiles: [...finalOpponentHand],
      })

      if (winner === 'player') {
        playWinSound(soundEnabled)
      }
      if (isMatchFinished) {
        void recordMatchResult(updatedPlayerScore >= variantCfg.targetScore)
      }
    },
    [soundEnabled, recordMatchResult, variantCfg.targetScore],
  )

  const executeMove = useCallback(
    (who: 'player' | 'opponent', tile: DominoTileData, side: BoardSide) => {
      if (who === 'player') {
        const snapshot: BotMoveSnapshot = {
          playerHand: [...playerHand],
          opponentHand: [...opponentHand],
          bazaar: [...bazaar],
          rootTile,
          leftArm: [...leftArm],
          rightArm: [...rightArm],
          leftEnd,
          rightEnd,
          latestTileId,
          playerScore,
          opponentScore,
        }
        setUndoHistory((prev) => [...prev, snapshot])
      }

      playTilePlaceSound(soundEnabled)
      setSelectedTileId(null)
      setReturningTileId(null)

      let nextRoot = rootTile
      let nextLeftArm = [...leftArm]
      let nextRightArm = [...rightArm]
      let nextLeftEnd = leftEnd
      let nextRightEnd = rightEnd

      if (nextRoot === null) {
        nextRoot = tile
        nextLeftEnd = tile.a
        nextRightEnd = tile.b
      } else if (side === 'left' && leftEnd !== null) {
        const inward = tile.a === leftEnd ? tile.a : tile.b
        const outward = tile.a === leftEnd ? tile.b : tile.a
        nextLeftArm.push({ id: tile.id, inward, outward })
        nextLeftEnd = outward
      } else if (side === 'right' && rightEnd !== null) {
        const inward = tile.a === rightEnd ? tile.a : tile.b
        const outward = tile.a === rightEnd ? tile.b : tile.a
        nextRightArm.push({ id: tile.id, inward, outward })
        nextRightEnd = outward
      }

      setRootTile(nextRoot)
      setLeftArm(nextLeftArm)
      setRightArm(nextRightArm)
      setLeftEnd(nextLeftEnd)
      setRightEnd(nextRightEnd)
      setLatestTileId(tile.id)

      const bonusPts = calculateOpenEndsBonus(
        dominoVariant,
        nextRoot,
        nextLeftArm,
        nextRightArm,
      )

      let nextPlayerScore = playerScore
      let nextOpponentScore = opponentScore

      if (bonusPts > 0) {
        if (who === 'player') {
          nextPlayerScore += bonusPts
          setPlayerScore(nextPlayerScore)
          showBonus(`+${bonusPts} xal (${variantCfg.shortLabel})!`)
        } else {
          nextOpponentScore += bonusPts
          setOpponentScore(nextOpponentScore)
          showBonus(`Rəqib +${bonusPts} xal qazandı!`)
        }
      }

      const nextPlayerHand =
        who === 'player'
          ? playerHand.filter((t) => t.id !== tile.id)
          : playerHand
      const nextOpponentHand =
        who === 'opponent'
          ? opponentHand.filter((t) => t.id !== tile.id)
          : opponentHand

      if (who === 'player') {
        setPlayerHand(nextPlayerHand)
      } else {
        setOpponentHand(nextOpponentHand)
      }

      if (
        nextPlayerScore >= variantCfg.targetScore ||
        nextOpponentScore >= variantCfg.targetScore
      ) {
        const bonusWinner =
          nextPlayerScore >= variantCfg.targetScore ? 'player' : 'opponent'
        finishRound(
          bonusWinner,
          'domino',
          nextPlayerHand,
          nextOpponentHand,
          nextPlayerScore,
          nextOpponentScore,
        )
        return
      }

      if (nextPlayerHand.length === 0) {
        finishRound(
          'player',
          'domino',
          nextPlayerHand,
          nextOpponentHand,
          nextPlayerScore,
          nextOpponentScore,
        )
        return
      }
      if (nextOpponentHand.length === 0) {
        finishRound(
          'opponent',
          'domino',
          nextPlayerHand,
          nextOpponentHand,
          nextPlayerScore,
          nextOpponentScore,
        )
        return
      }

      const pCan = hasAnyLegalMove(nextPlayerHand, nextLeftEnd, nextRightEnd)
      const oCan = hasAnyLegalMove(nextOpponentHand, nextLeftEnd, nextRightEnd)

      if (bazaar.length === 0 && !pCan && !oCan) {
        const pPips = calculateHandPips(nextPlayerHand)
        const oPips = calculateHandPips(nextOpponentHand)
        const blockedWinner =
          pPips < oPips ? 'player' : oPips < pPips ? 'opponent' : 'draw'
        finishRound(
          blockedWinner,
          'blocked',
          nextPlayerHand,
          nextOpponentHand,
          nextPlayerScore,
          nextOpponentScore,
        )
        return
      }

      setTurn(who === 'player' ? 'opponent' : 'player')
    },
    [
      soundEnabled,
      rootTile,
      leftArm,
      rightArm,
      leftEnd,
      rightEnd,
      latestTileId,
      dominoVariant,
      playerScore,
      opponentScore,
      variantCfg.shortLabel,
      variantCfg.targetScore,
      playerHand,
      opponentHand,
      bazaar,
      finishRound,
      showBonus,
    ],
  )

  useEffect(() => {
    if (
      dealPhase !== 'ready' ||
      turn !== 'opponent' ||
      roundSummary ||
      undoFlight !== null
    ) {
      return
    }

    botTimerRef.current = window.setTimeout(() => {
      const action = chooseBotAction(
        botDifficulty,
        opponentHand,
        leftEnd,
        rightEnd,
        bazaar.length,
        playerHand.length,
      )

      if (action.type === 'play') {
        if (action.tile.a === action.tile.b && action.tile.a >= 5) {
          showOppReaction('cool')
        }
        executeMove('opponent', action.tile, action.side)
      } else if (action.type === 'draw' && bazaar.length > 0) {
        playDrawSound(soundEnabled)
        const [drawn, ...rest] = bazaar
        setBazaar(rest)
        setBazaarSlots((prev) => prev.map((s) => (s && s.id === drawn.id ? null : s)))
        setOpponentHand((prev) => [...prev, drawn])
      } else {
        showOppReaction('think')
        if (!hasAnyLegalMove(playerHand, leftEnd, rightEnd)) {
          const pPips = calculateHandPips(playerHand)
          const oPips = calculateHandPips(opponentHand)
          const blockedWinner =
            pPips < oPips ? 'player' : oPips < pPips ? 'opponent' : 'draw'
          finishRound(
            blockedWinner,
            'blocked',
            playerHand,
            opponentHand,
            playerScore,
            opponentScore,
          )
        } else {
          setTurn('player')
        }
      }
    }, 680)

    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current)
    }
  }, [
    dealPhase,
    turn,
    roundSummary,
    undoFlight,
    botDifficulty,
    opponentHand,
    leftEnd,
    rightEnd,
    bazaar,
    playerHand,
    playerScore,
    opponentScore,
    soundEnabled,
    executeMove,
    finishRound,
    showOppReaction,
  ])

  const playerCanMove = hasAnyLegalMove(playerHand, leftEnd, rightEnd)
  const mustDrawFromBazaar =
    dealPhase === 'ready' &&
    turn === 'player' &&
    !roundSummary &&
    undoFlight === null &&
    !playerCanMove &&
    bazaar.length > 0

  useEffect(() => {
    if (!mustDrawFromBazaar) {
      setIsBazaarOpen(false)
      setLastDrawnHint(null)
      return
    }
    const timer = window.setTimeout(() => {
      setIsBazaarOpen(true)
    }, 210)
    return () => window.clearTimeout(timer)
  }, [mustDrawFromBazaar])

  const handleSelectPlayerTile = (tile: DominoTileData) => {
    if (
      dealPhase !== 'ready' ||
      turn !== 'player' ||
      roundSummary ||
      undoFlight !== null
    ) {
      return
    }
    const sides = getPlayableSides(tile, leftEnd, rightEnd)
    if (sides.length === 0) {
      playInvalidSound(soundEnabled)
      showToast(t('invalid_tile_msg'))
      return
    }

    if (rootTile === null) {
      executeMove('player', tile, 'right')
      return
    }

    if (sides.length === 1 || leftEnd === rightEnd) {
      setSelectedTileId(null)
      executeMove('player', tile, sides[0] ?? 'right')
      return
    }

    setSelectedTileId((prev) => (prev === tile.id ? null : tile.id))
  }

  const handlePickBazaarTile = (index: number) => {
    if (
      dealPhase !== 'ready' ||
      turn !== 'player' ||
      roundSummary ||
      undoFlight !== null ||
      index < 0 ||
      index >= bazaar.length
    ) {
      return
    }
    playDrawSound(soundEnabled)
    setUndoHistory([])
    const drawn = bazaar[index]
    const rest = bazaar.filter((_, idx) => idx !== index)
    setBazaar(rest)
    setBazaarSlots((prev) => prev.map((s) => (s && s.id === drawn.id ? null : s)))
    setPlayerHand((prev) => [...prev, drawn])
    setJustDrawnTileId(drawn.id)
    window.setTimeout(() => setJustDrawnTileId((cur) => (cur === drawn.id ? null : cur)), 650)
    window.requestAnimationFrame(() => {
      if (handRowRef.current) {
        handRowRef.current.scrollTo({ left: handRowRef.current.scrollWidth, behavior: 'smooth' })
      }
    })

    if (canPlayTile(drawn, leftEnd, rightEnd)) {
      setLastDrawnHint(null)
      setIsBazaarOpen(false)
      window.setTimeout(() => {
        setSelectedTileId(drawn.id)
      }, 240)
    } else if (rest.length > 0) {
      setLastDrawnHint(
        `Seçilən daş (${drawn.a}|${drawn.b}) uyğun gəlmədi — başqa daş seçin`,
      )
    } else {
      setLastDrawnHint(null)
      setIsBazaarOpen(false)
    }
  }

  const handlePlayerPass = () => {
    if (
      dealPhase !== 'ready' ||
      turn !== 'player' ||
      roundSummary ||
      undoFlight !== null ||
      bazaar.length > 0
    ) {
      return
    }
    if (!hasAnyLegalMove(opponentHand, leftEnd, rightEnd)) {
      const pPips = calculateHandPips(playerHand)
      const oPips = calculateHandPips(opponentHand)
      const blockedWinner =
        pPips < oPips ? 'player' : oPips < pPips ? 'opponent' : 'draw'
      finishRound(
        blockedWinner,
        'blocked',
        playerHand,
        opponentHand,
        playerScore,
        opponentScore,
      )
    } else {
      setTurn('opponent')
    }
  }

  const handleUndoBotMove = () => {
    if (
      dealPhase !== 'ready' ||
      roundSummary ||
      undoHistory.length === 0 ||
      undoFlight !== null
    ) {
      return
    }
    if (botTimerRef.current) {
      window.clearTimeout(botTimerRef.current)
      botTimerRef.current = null
    }
    clearUndoTimers()

    const last = undoHistory[undoHistory.length - 1]
    setUndoHistory((prev) => prev.slice(0, -1))

    const currentPlayerIds = new Set(playerHand.map((t) => t.id))
    const playerTile =
      last.playerHand.find((t) => !currentPlayerIds.has(t.id)) ?? null

    const currentOppIds = new Set(opponentHand.map((t) => t.id))
    const botTile =
      last.opponentHand.find((t) => !currentOppIds.has(t.id)) ?? null

    playDrawSound(soundEnabled)
    setSelectedTileId(null)
    setIsBazaarOpen(false)
    setLastDrawnHint(null)

    setBazaar(last.bazaar)
    setBazaarSlots((prev) => {
      if (prev.length === 0) return last.bazaar
      const restored = [...prev]
      for (const t of last.bazaar) {
        if (!restored.some((x) => x?.id === t.id)) {
          const emptyIdx = restored.findIndex((x) => x === null)
          if (emptyIdx >= 0) restored[emptyIdx] = t
          else restored.push(t)
        }
      }
      return restored
    })
    setRootTile(last.rootTile)
    setLeftArm(last.leftArm)
    setRightArm(last.rightArm)
    setLeftEnd(last.leftEnd)
    setRightEnd(last.rightEnd)
    setLatestTileId(last.latestTileId)
    setPlayerScore(last.playerScore)
    setOpponentScore(last.opponentScore)
    setTurn('player')

    if (!playerTile) {
      setPlayerHand(last.playerHand)
      setOpponentHand(last.opponentHand)
      showToast('Son gediş geri qaytarıldı')
      return
    }

    setPlayerHand(last.playerHand.filter((t) => t.id !== playerTile.id))
    setOpponentHand(
      botTile
        ? last.opponentHand.filter((t) => t.id !== botTile.id)
        : last.opponentHand,
    )
    setUndoFlight({ playerTile, botTile })

    undoAnimTimerRef.current = window.setTimeout(() => {
      undoAnimTimerRef.current = null
      setUndoFlight(null)
      setPlayerHand(last.playerHand)
      setOpponentHand(last.opponentHand)
      setReturningTileId(playerTile.id)
      showToast('Son gediş geri qaytarıldı')

      returnHighlightTimerRef.current = window.setTimeout(() => {
        returnHighlightTimerRef.current = null
        setReturningTileId(null)
      }, 1400)
    }, 1120)
  }

  // Oyunçu növbəsində 30 saniyəlik geri sayım və avtomatik gediş
  useEffect(() => {
    if (
      dealPhase !== 'ready' ||
      turn !== 'player' ||
      roundSummary ||
      undoFlight !== null
    ) {
      setBotTurnSecondsLeft(30)
      return
    }

    setBotTurnSecondsLeft(30)
    const interval = window.setInterval(() => {
      setBotTurnSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval)
          const playable = playerHand.find((t) =>
            canPlayTile(t, leftEnd, rightEnd),
          )
          if (playable) {
            const sides = getPlayableSides(playable, leftEnd, rightEnd)
            executeMove('player', playable, sides[0] ?? 'right')
            showToast('Vaxt bitdi — sistem avtomatik gediş etdi')
          } else if (bazaar.length > 0) {
            const [drawn, ...rest] = bazaar
            playDrawSound(soundEnabled)
            setBazaar(rest)
            setBazaarSlots((prev) => prev.map((s) => (s && s.id === drawn.id ? null : s)))
            setPlayerHand((h) => [...h, drawn])
            showToast('Vaxt bitdi — bazardan daş çəkildi')
          } else {
            showToast('Vaxt bitdi — növbə bota keçdi')
            setTurn('opponent')
          }
          return 30
        }
        return prev - 1
      })
    }, 1000)

    return () => window.clearInterval(interval)
  }, [
    dealPhase,
    turn,
    roundSummary,
    undoFlight,
    playerHand,
    leftEnd,
    rightEnd,
    bazaar,
    soundEnabled,
    executeMove,
    showToast,
  ])

  const selectedTile = playerHand.find((t) => t.id === selectedTileId) ?? null
  const validDropSides = useMemo(
    () =>
      dealPhase === 'ready' &&
      selectedTile &&
      turn === 'player' &&
      !roundSummary &&
      undoFlight === null
        ? getPlayableSides(selectedTile, leftEnd, rightEnd)
        : [],
    [dealPhase, selectedTile, turn, roundSummary, undoFlight, leftEnd, rightEnd],
  )

  const statusBanner =
    dealPhase === 'shuffling'
      ? 'Daşlar qarışdırılır...'
      : dealPhase === 'dealing'
        ? 'Daşlar paylanır...'
        : undoFlight
          ? 'Daş geri qaytarılır...'
          : roundSummary
            ? t('round_over')
            : turn === 'opponent'
              ? t('bot_thinking', 'Rəqib düşünür...')
              : validDropSides.length > 0
                ? t('choose_side_hint')
                : playerCanMove
                  ? t('tap_playable_hint')
                  : bazaar.length > 0
                    ? t('draw_tile')
                    : t('pass_turn')

  const loserRemainingTiles: DominoTileData[] = useMemo(() => {
    if (!roundSummary) return []
    if (roundSummary.winner === 'player') {
      return roundSummary.opponentRemainingTiles ?? opponentHand
    }
    if (roundSummary.winner === 'opponent') {
      return roundSummary.playerRemainingTiles ?? playerHand
    }
    return []
  }, [roundSummary, opponentHand, playerHand])

  const playerLeftTiles = roundSummary?.playerRemainingTiles ?? playerHand
  const oppLeftTiles = roundSummary?.opponentRemainingTiles ?? opponentHand

  useEffect(() => {
    if (typeof window === 'undefined') return

    if (!hasPushedBotHistoryRef.current) {
      window.history.pushState({ dominoBotGuard: true }, '')
      hasPushedBotHistoryRef.current = true
    }

    const handlePopState = () => {
      if (botMatchOverRef.current) {
        hasPushedBotHistoryRef.current = false
        clearSavedBotMatch()
        setScreen('home')
        return
      }
      window.history.pushState({ dominoBotGuard: true }, '')
      setShowExitConfirm(true)
    }

    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener('popstate', handlePopState)
    }
  }, [setScreen])

  const requestLeaveBotMatch = () => {
    if (matchOver) {
      clearSavedBotMatch()
      setScreen('home')
      return
    }
    setShowExitConfirm(true)
  }

  return (
    <div
      className={`fixed inset-0 h-full overflow-hidden bg-gradient-to-b ${tableGradient} flex flex-col justify-between px-2.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-3.5 select-none`}
    >
      {/* Yuxarı Panel — Onlayn Ekranla Tam Eyni Quruluş */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 max-w-4xl w-full mx-auto h-13 shrink-0">
        <button
          type="button"
          onClick={requestLeaveBotMatch}
          aria-label={t('back_home')}
          className="justify-self-start flex items-center gap-1 px-3 py-2 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-amber-300" />
          <span>Çıx</span>
        </button>

        <div className="justify-self-center flex items-center gap-3 px-3.5 py-1 rounded-full bg-black/45 border border-amber-400/30 shadow-[0_4px_16px_rgba(0,0,0,0.3)]">
          <div className="text-center min-w-[34px]">
            <div className="text-[10px] text-emerald-300 font-bold leading-tight">SİZ</div>
            <div className="text-sm font-black text-white tabular-nums leading-tight">{playerScore}</div>
          </div>

          <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
            <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="rgba(0, 0, 0, 0.35)"
                stroke="rgba(255, 255, 255, 0.14)"
                strokeWidth="3"
              />
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke={
                  dealPhase === 'ready' && !roundSummary && botTurnSecondsLeft <= 10
                    ? '#f43f5e'
                    : turn === 'player'
                      ? '#34d399'
                      : '#fbbf24'
                }
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={125.66}
                strokeDashoffset={
                  125.66 *
                  (1 -
                    (dealPhase === 'ready' && !roundSummary
                      ? Math.max(0, Math.min(1, botTurnSecondsLeft / 30))
                      : 1))
                }
                className="transition-[stroke-dashoffset,stroke] duration-500 ease-linear"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center leading-none pointer-events-none">
              <span className="text-[8.5px] font-extrabold text-amber-200/90 tracking-tight">
                {t('round_num')}
              </span>
              <span className="text-xs font-black text-white tabular-nums mt-0.5">
                {roundNumber}
              </span>
            </div>
          </div>

          <div className="text-center min-w-[34px]">
            <div className="text-[10px] text-rose-300 font-bold leading-tight">RƏQİB</div>
            <div className="text-sm font-black text-white tabular-nums leading-tight">{opponentScore}</div>
          </div>
        </div>

        <div className="justify-self-end flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleSound}
            className="p-2 rounded-xl bg-black/40 border border-white/15 text-amber-300 cursor-pointer shrink-0"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Rəqib (Bot) Paneli — Oyunçu zolağı ilə eyni üslub + kəsilməyən daşlar */}
      <div className="max-w-4xl w-full mx-auto mt-1.5 flex flex-col items-center relative shrink-0">
        <div className="absolute -bottom-9 z-40 pointer-events-none">
          <OpponentReactionBubble
            emojiId={botReaction?.id ?? null}
            reactionKey={botReaction?.key ?? null}
            senderLabel="BOT"
          />
        </div>

        <div
          className={`w-full flex items-center justify-between gap-2 h-10 shrink-0 mb-1.5 px-2 rounded-2xl border transition-colors ${
            dealPhase === 'ready' && turn === 'opponent' && !roundSummary
              ? 'bg-amber-400/15 border-amber-400/55 shadow-md'
              : 'bg-black/25 border-white/10'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 rounded-full bg-rose-500/25 border border-rose-400/45 text-amber-300 flex items-center justify-center">
              <Bot className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                Bot ({t(`diff_${botDifficulty}`)})
              </div>
              <div className="text-[10px] text-amber-300 whitespace-nowrap">
                {opponentHand.length} {t('tiles_left')}
                {roundSummary && opponentHand.length > 0
                  ? ` • ${calculateHandPips(opponentHand)} ${t('pts')}`
                  : ''}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold whitespace-nowrap ${
                dealPhase === 'ready' && turn === 'opponent' && !roundSummary
                  ? 'bg-amber-400/20 border-amber-400/50 text-amber-200 animate-pulse'
                  : 'bg-black/35 border-white/10 text-emerald-100/80'
              }`}
            >
              {dealPhase === 'ready' && turn === 'opponent' && !roundSummary
                ? 'Düşünür...'
                : `${variantCfg.shortLabel} • ${variantCfg.targetScore}`}
            </span>
          </div>
        </div>

        <div className="flex justify-center items-center gap-1.5 max-w-full min-h-[76px] py-1 px-2 shrink-0 overflow-visible">
          {opponentHand.map((tile) => (
            <motion.div
              key={tile.id}
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{
                opacity: 1,
                scale: roundSummary ? 1.04 : 1,
              }}
              transition={{ duration: 0.18 }}
              className={
                roundSummary
                  ? 'ring-2 ring-rose-400/80 rounded-lg shadow-lg'
                  : ''
              }
            >
              <DominoTile
                top={tile.a}
                bottom={tile.b}
                theme={_activeTileTheme}
                size="sm"
                faceDown={!roundSummary}
              />
            </motion.div>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold shadow-xl"
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {bonusBanner && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="fixed top-28 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl bg-amber-400 text-[#052219] text-xs font-black shadow-xl flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            {bonusBanner}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Oyun Lövhəsi */}
      <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden my-1">
        <GameBoard
          rootTile={rootTile}
          leftArm={leftArm}
          rightArm={rightArm}
          latestTileId={latestTileId}
          winningTileId={roundSummary?.reason === 'domino' && roundSummary.winner !== 'draw' ? latestTileId : null}
          winningFrom={roundSummary?.reason === 'domino' && roundSummary.winner !== 'draw' ? roundSummary.winner : null}
          tileTheme={tileTheme}
          tableBorderClass={tableBorder}
          validDropSides={validDropSides}
          onSelectDropSide={(side) => executeMove('player', selectedTile!, side)}
          statusBanner={statusBanner}
          isPlayerTurn={
            dealPhase === 'ready' &&
            turn === 'player' &&
            !roundSummary &&
            undoFlight === null
          }
        />

        <AnimatePresence>
          {dealPhase !== 'ready' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="absolute inset-0 z-30 pointer-events-none flex items-center justify-center"
            >
              <div className="relative w-64 h-48 flex items-center justify-center">
                {(dealPhase === 'shuffling' || dealPhase === 'dealing') &&
                  SHUFFLE_OFFSETS.map((cfg, idx) => {
                    const isRemainingOnTable = idx < undealtCount
                    return (
                      <motion.div
                        key={idx}
                        initial={{
                          x: cfg.x1 * 0.65,
                          y: cfg.y1 * 0.65,
                          rotate: cfg.r1 * 0.6,
                          scale: 0.94,
                        }}
                        animate={
                          dealPhase === 'shuffling'
                            ? {
                                x: [cfg.x1 * 0.65, cfg.x1, cfg.x2, cfg.x3, cfg.stopX],
                                y: [cfg.y1 * 0.65, cfg.y1, cfg.y2, cfg.y3, cfg.stopY],
                                rotate: [cfg.r1 * 0.6, cfg.r1, cfg.r2, cfg.r3, cfg.stopRot],
                                scale: [0.95, 1.04, 0.97, 1.02, 1],
                                opacity: 1,
                              }
                            : {
                                x: cfg.stopX,
                                y: cfg.stopY,
                                rotate: cfg.stopRot,
                                scale: isRemainingOnTable ? 1 : 0.85,
                                opacity: isRemainingOnTable ? 1 : 0,
                              }
                        }
                        transition={
                          dealPhase === 'shuffling'
                            ? {
                                duration: 1.5,
                                ease: [0.36, 0.08, 0.54, 0.96],
                                times: [0, 0.24, 0.52, 0.78, 1],
                              }
                            : { duration: 0.18 }
                        }
                        className="absolute"
                      >
                        <DominoTile
                          top={0}
                          bottom={0}
                          theme={_activeTileTheme}
                          size="sm"
                          faceDown
                        />
                      </motion.div>
                    )
                  })}

                {dealPhase === 'dealing' && undealtCount === 0 && visibleBazaarCount < 14 && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    {Array.from({ length: 14 }).map((_, i) => {
                      const progress = i / 13
                      const angleRad = (-Math.PI * 0.42) + progress * (Math.PI * 0.84)
                      const arcX = Math.cos(angleRad) * 62 - 22
                      const arcY = Math.sin(angleRad) * 56
                      const isCollected = i < visibleBazaarCount
                      return (
                        <motion.div
                          key={`arc-bazaar-${i}`}
                          initial={{ x: 0, y: 0, scale: 0.7, opacity: 0, rotate: 0 }}
                          animate={
                            isCollected
                              ? {
                                  x: 118,
                                  y: 165,
                                  scale: 0.45,
                                  opacity: 0,
                                  rotate: 28,
                                }
                              : {
                                  x: arcX,
                                  y: arcY,
                                  scale: 0.88,
                                  opacity: 0.95,
                                  rotate: (angleRad * 180) / Math.PI * 0.45,
                                }
                          }
                          transition={{
                            duration: isCollected ? 0.24 : 0.32,
                            delay: isCollected ? 0 : i * 0.02,
                            ease: 'easeOut',
                          }}
                          className="absolute"
                        >
                          <DominoTile
                            top={0}
                            bottom={0}
                            theme={_activeTileTheme}
                            size="sm"
                            faceDown
                          />
                        </motion.div>
                      )
                    })}
                  </div>
                )}

                {dealPhase === 'dealing' && flyingTarget && flyingTarget.to !== 'bazaar' && (
                  <motion.div
                    key={flyingTarget.id}
                    initial={{ x: 0, y: 0, scale: 1, opacity: 1, rotate: 0 }}
                    animate={
                      flyingTarget.to === 'player'
                        ? { x: -14, y: 165, scale: 0.78, opacity: 0.15, rotate: -12 }
                        : { x: 14, y: -165, scale: 0.78, opacity: 0.15, rotate: 12 }
                    }
                    transition={{ duration: 0.13, ease: 'easeOut' }}
                    className="absolute z-20"
                  >
                    <DominoTile
                      top={0}
                      bottom={0}
                      theme={_activeTileTheme}
                      size="sm"
                      faceDown
                    />
                  </motion.div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Geri Alınan Daşın Masadan Ələ Yavaş Uçuş Animasiyası */}
      {undoFlight && (
        <div className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center">
          {undoFlight.botTile && (
            <motion.div
              key={`undo-bot-${undoFlight.botTile.id}`}
              initial={{ x: 0, y: -24, scale: 1, rotate: 0, opacity: 1 }}
              animate={{
                x: [0, 18, 8, 0],
                y: [-24, -64, -155, -225],
                scale: [1, 1.14, 0.95, 0.82],
                rotate: [0, 8, -4, 0],
                opacity: [1, 1, 0.9, 0.3],
              }}
              transition={{
                duration: 1.05,
                times: [0, 0.26, 0.75, 1],
                ease: 'easeInOut',
              }}
              className="absolute rounded-lg shadow-xl"
            >
              <DominoTile
                top={undoFlight.botTile.a}
                bottom={undoFlight.botTile.b}
                theme={_activeTileTheme}
                size="sm"
                faceDown
              />
            </motion.div>
          )}

          <motion.div
            key={`undo-plr-${undoFlight.playerTile.id}`}
            initial={{ x: 0, y: -12, scale: 1.08, rotate: 0, opacity: 1 }}
            animate={{
              x: [0, -22, 10, 0],
              y: [-12, -62, 115, 250],
              scale: [1.08, 1.32, 1.16, 1],
              rotate: [0, -8, 4, 0],
              opacity: [1, 1, 1, 0.98],
            }}
            transition={{
              duration: 1.12,
              times: [0, 0.28, 0.74, 1],
              ease: 'easeInOut',
            }}
            className="absolute rounded-xl ring-4 ring-amber-400/90 shadow-[0_18px_40px_rgba(251,191,36,0.75)]"
          >
            <DominoTile
              top={undoFlight.playerTile.a}
              bottom={undoFlight.playerTile.b}
              theme={_activeTileTheme}
              size="md"
            />
          </motion.div>
        </div>
      )}

      {/* Oyunçunun Əli + Geri Al + Emoji Göndərmə Paneli — Tək sətirdə kilidli (h-10 shrink-0) */}
      <div className="max-w-4xl w-full mx-auto shrink-0">
        <div className="flex items-center justify-between gap-2 h-10 shrink-0 mb-1.5 px-2 rounded-2xl bg-black/25 border border-white/10">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 rounded-full bg-amber-400 text-[#06281e] font-black text-xs flex items-center justify-center">
              {user?.username.slice(0, 2).toUpperCase() ?? 'DP'}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{user?.username}</div>
              <div className="text-[10px] text-amber-300 whitespace-nowrap">
                {calculateHandPips(playerHand)} {t('pts')} • {variantCfg.targetScore}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {dealPhase === 'ready' && !roundSummary && undoHistory.length > 0 && (
              <button
                type="button"
                disabled={undoFlight !== null}
                onClick={handleUndoBotMove}
                className="px-2 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 text-xs font-extrabold flex items-center gap-1 disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                title="Son gedişi geri al"
              >
                <Undo2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Geri al</span>
              </button>
            )}

            <div className="shrink-0">
              <EmojiPickerBar onSelectEmoji={handlePlayerSendEmoji} />
            </div>

            {mustDrawFromBazaar && (
              <button
                type="button"
                onClick={() => setIsBazaarOpen(true)}
                className="px-2.5 py-1.5 rounded-xl bg-amber-400 text-[#052219] text-xs font-black flex items-center gap-1 shadow-lg cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>{t('draw_tile')}</span>
              </button>
            )}

            {dealPhase === 'ready' &&
              turn === 'player' &&
              !roundSummary &&
              undoFlight === null &&
              !playerCanMove &&
              bazaar.length === 0 && (
                <button
                  type="button"
                  onClick={handlePlayerPass}
                  className="px-2.5 py-1.5 rounded-xl bg-rose-500 text-white text-xs font-black flex items-center gap-1 shadow-lg cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <SkipForward className="w-3.5 h-3.5 shrink-0" />
                  <span>{t('pass_turn')}</span>
                </button>
              )}

            <button
              type="button"
              disabled={!mustDrawFromBazaar}
              onClick={() => {
                if (mustDrawFromBazaar) setIsBazaarOpen(true)
              }}
              className={`px-2 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs text-emerald-100 shrink-0 whitespace-nowrap ${
                mustDrawFromBazaar ? 'hover:border-amber-400/60 cursor-pointer' : ''
              }`}
            >
              {variantCfg.allowBazaarDraw ? (
                <span className="relative inline-flex items-center gap-1.5">
                  <span className="relative inline-flex items-center justify-center w-4 h-4">
                    {Array.from({
                      length: Math.min(
                        4,
                        dealPhase === 'dealing' ? visibleBazaarCount : bazaar.length,
                      ),
                    }).map((_, i) => (
                      <span
                        key={i}
                        style={{
                          transform: `translate(${(i - 1.5) * 1.6}px, ${(i - 1.5) * -1.4}px) rotate(${(i - 1.5) * 6}deg)`,
                        }}
                        className="absolute w-3 h-4 rounded-[3px] bg-gradient-to-br from-amber-200/90 to-amber-500/80 border border-amber-100/70 shadow-sm transition-transform duration-150"
                      />
                    ))}
                  </span>
                  <span>
                    {t('bazaar')}:{' '}
                    <strong
                      className={`text-amber-300 transition-all duration-150 inline-block ${
                        dealPhase === 'dealing' && flyingTarget?.to === 'bazaar'
                          ? 'scale-125 text-emerald-300'
                          : ''
                      }`}
                    >
                      {dealPhase === 'dealing' ? visibleBazaarCount : bazaar.length}
                    </strong>
                  </span>
                </span>
              ) : (
                <strong className="text-amber-300">Bağlı Rejim</strong>
              )}
            </button>
          </div>
        </div>

        <div
          ref={handRowRef}
          data-player-hand="true"
          className={`flex items-end ${playerHand.length <= 7 ? 'justify-start sm:justify-center' : 'justify-start'} gap-2 sm:gap-2.5 px-3 pb-1 pt-4 overflow-x-auto h-[112px] shrink-0 w-full`}
        >
          {playerHand.map((tile) => {
            const playable =
              dealPhase === 'ready' &&
              turn === 'player' &&
              !roundSummary &&
              undoFlight === null &&
              canPlayTile(tile, leftEnd, rightEnd)
            const isReturning = returningTileId === tile.id
            const isJustDrawn = justDrawnTileId === tile.id

            return (
              <motion.div
                key={tile.id}
                data-hand-tile="true"
                initial={
                  isJustDrawn
                    ? { opacity: 1, x: 0, y: 0, scale: 1 }
                    : isReturning
                      ? { opacity: 1, y: -14, scale: 1.08 }
                      : dealPhase === 'ready'
                        ? { opacity: 1, scale: 1.04 }
                        : { opacity: 0, y: -32, scale: 0.78 }
                }
                animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 26 }}
                className={
                  isReturning
                    ? 'shrink-0 rounded-xl ring-2 ring-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.6)]'
                    : 'shrink-0'
                }
               style={{ background: _activeTableObj.felt }} data-hand-scale={_gamePrefs.handScale} data-show-hints={_gamePrefs.showHints ? '1' : '0'} onClickCapture={() => { if (_gamePrefs.soundEnabled) triggerDominoClack(); if (_gamePrefs.hapticsEnabled && typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(12); }}>
                <DominoTile
                  top={tile.a}
                  bottom={tile.b}
                  theme={_activeTileTheme}
                  size="md"
                  playable={playable}
                  selected={selectedTileId === tile.id}
                  onClick={() => handleSelectPlayerTile(tile)}
                />
              </motion.div>
            )
          })}
        </div>
      </div>

      {/* Bazardan Daş Seçim Modalı */}
      <BazaarModal
        isOpen={isBazaarOpen && mustDrawFromBazaar}
        tiles={bazaar}
        slots={bazaarSlots}
        tileTheme={tileTheme}
        leftEnd={leftEnd}
        rightEnd={rightEnd}
        hintMessage={lastDrawnHint}
        handContainerRef={handRowRef}
        onPickTile={handlePickBazaarTile}
        onClose={() => setIsBazaarOpen(false)}
      />

      {/* Oyun Bağlananda Hər İki Oyunçunun Daşları və Cəmi */}
      {roundSummary?.reason === 'blocked' && !showSummaryModal && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-3">
          <motion.div
            initial={{ scale: 0.85, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className="w-full max-w-md rounded-3xl bg-[#072e23]/95 border-2 border-amber-400/70 p-4 text-center shadow-[0_0_45px_rgba(0,0,0,0.75)] backdrop-blur-md space-y-3"
          >
            <div className="inline-block px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/50 text-xs font-black text-amber-300 tracking-wide">
              OYUN BAĞLANDI — DAŞLAR AÇILIR
            </div>

            <div className="rounded-2xl bg-[#041c15] border border-rose-400/30 p-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold mb-2 px-1">
                <span className="text-rose-300">Rəqib (Bot)</span>
                <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-200">
                  Cəmi: {roundSummary.opponentRemainingPips} xal
                </span>
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {oppLeftTiles.length > 0 ? (
                  oppLeftTiles.map((tile, idx) => (
                    <div key={`blk-scr-opp-${tile.id}-${idx}`} className="flex flex-col items-center gap-0.5">
                      <DominoTile top={tile.a} bottom={tile.b} theme={_activeTileTheme} size="sm" />
                      <span className="text-[10px] font-bold text-rose-200/85">{tile.a + tile.b}</span>
                    </div>
                  ))
                ) : (
                  <span className="text-xs text-emerald-200/60">Daş qalmayıb (0 xal)</span>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-[#041c15] border border-emerald-400/30 p-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold mb-2 px-1">
                <span className="text-emerald-300">Siz</span>
                <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-200">
                  Cəmi: {roundSummary.playerRemainingPips} xal
                </span>
              </div>
              <div className="flex flex-wrap justify-center gap-1.5">
                {playerLeftTiles.length > 0 ? (
                  playerLeftTiles.map((tile, idx) => (
                    <div key={`blk-scr-plr-${tile.id}-${idx}`} className="flex flex-col items-center gap-0.5">
                      <DominoTile top={tile.a} bottom={tile.b} theme={_activeTileTheme} size="sm" />
                      <span className="text-[10px] font-bold text-emerald-200/85">{tile.a + tile.b}</span>
                    </div>
                  ))
                ) : (
                  <span className="text-xs text-emerald-200/60">Daş qalmayıb (0 xal)</span>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Raund Nəticəsi Pəncərəsi */}
      {roundSummary && showSummaryModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-sm rounded-3xl bg-[#0b3f30] border-2 border-amber-400/50 p-5 text-center shadow-2xl max-h-[90dvh] overflow-y-auto"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-300 to-amber-600 text-[#052219] flex items-center justify-center shadow-lg mb-2.5">
              <Trophy className="w-8 h-8" />
            </div>

            <h3 className="text-xl font-black text-amber-300">
              {matchOver ? t('match_over') : t('round_over')}
            </h3>

            <p className="text-sm font-bold text-white mt-1">
              {roundSummary.winner === 'player'
                ? t('you_won_round')
                : roundSummary.winner === 'opponent'
                  ? t('opponent_won_round')
                  : t('draw_round')}
            </p>
            <p className="text-xs text-emerald-200/80 mt-0.5">
              {roundSummary.reason === 'domino'
                ? t('reason_domino')
                : t('reason_blocked')}
            </p>

            {roundSummary.reason === 'domino' && roundSummary.winner !== 'draw' && loserRemainingTiles.length > 0 && (
              <div className="mt-3.5 rounded-2xl bg-[#052219] border border-amber-400/25 p-3">
                <div className="text-[11px] font-extrabold text-amber-300 mb-2">
                  {roundSummary.winner === 'player'
                    ? 'Rəqibin əlində qalan daşlar:'
                    : 'Sizin əlinizdə qalan daşlar:'}
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {loserRemainingTiles.map((tile, idx) => (
                    <motion.div
                      key={`${tile.id}-${idx}`}
                      initial={{ opacity: 0, scale: 0.75, y: 8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      transition={{ delay: idx * 0.06 }}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <DominoTile
                        top={tile.a}
                        bottom={tile.b}
                        theme={_activeTileTheme}
                        size="sm"
                      />
                      <span className="text-[10px] font-bold text-emerald-200/80">
                        {tile.a + tile.b}
                      </span>
                    </motion.div>
                  ))}
                </div>
                <div className="mt-2 pt-2 border-t border-white/10 text-[11px] font-bold text-emerald-100">
                  Cəmi:{' '}
                  <span className="text-amber-300 font-black">
                    {loserRemainingTiles.map((t) => t.a + t.b).join(' + ')} = +
                    {roundSummary.pointsAwarded} {t('pts')}
                  </span>
                </div>
              </div>
            )}

            {roundSummary.reason === 'blocked' && (
              <div className="mt-3.5 rounded-2xl bg-[#052219] border border-amber-400/25 p-3 space-y-3">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-rose-300 mb-1.5">
                    <span>Rəqibin daşları:</span>
                    <span>Cəmi: {roundSummary.opponentRemainingPips} xal</span>
                  </div>
                  {oppLeftTiles.length > 0 ? (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {oppLeftTiles.map((tile, idx) => (
                        <div key={`opp-${tile.id}-${idx}`} className="flex flex-col items-center gap-0.5">
                          <DominoTile
                            top={tile.a}
                            bottom={tile.b}
                            theme={_activeTileTheme}
                            size="sm"
                          />
                          <span className="text-[10px] font-bold text-rose-200/80">
                            {tile.a + tile.b}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[11px] text-emerald-200/60">0 xal</div>
                  )}
                </div>

                <div className="pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-emerald-300 mb-1.5">
                    <span>Sizin daşlarınız:</span>
                    <span>Cəmi: {roundSummary.playerRemainingPips} xal</span>
                  </div>
                  {playerLeftTiles.length > 0 ? (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {playerLeftTiles.map((tile, idx) => (
                        <div key={`plr-${tile.id}-${idx}`} className="flex flex-col items-center gap-0.5">
                          <DominoTile
                            top={tile.a}
                            bottom={tile.b}
                            theme={_activeTileTheme}
                            size="sm"
                          />
                          <span className="text-[10px] font-bold text-emerald-200/80">
                            {tile.a + tile.b}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[11px] text-emerald-200/60">0 xal</div>
                  )}
                </div>
              </div>
            )}

            <div className="mt-3 rounded-2xl bg-[#052219] border border-emerald-500/20 p-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-emerald-200/75">{t('points_earned')}:</span>
                <strong className="text-amber-300">
                  +{roundSummary.pointsAwarded} {t('pts')}
                </strong>
              </div>
              <div className="pt-1.5 border-t border-emerald-500/20 flex justify-between text-sm font-black">
                <span className="text-emerald-300">SİZ: {playerScore}</span>
                <span className="text-rose-300">BOT: {opponentScore}</span>
              </div>
            </div>

            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={requestLeaveBotMatch}
                className="flex-1 py-3 rounded-xl bg-black/40 border border-white/15 text-xs font-bold text-white cursor-pointer"
              >
                {t('main_menu')}
              </button>

              {matchOver ? (
                <button
                  type="button"
                  onClick={() => startRound(1, true)}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] text-xs font-black flex items-center justify-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t('play_again')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => startRound(roundNumber + 1, false)}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] text-xs font-black cursor-pointer"
                >
                  {t('next_round')} →
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}

      {showExitConfirm && !matchOver && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-xs rounded-3xl bg-[#0b3f30] border-2 border-amber-400/50 p-5 text-center shadow-2xl space-y-4"
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-black text-amber-300">
                Oyundan çıxmaq istəyirsiniz?
              </h3>
              <p className="text-xs text-emerald-100/80 leading-relaxed">
                Davam edən oyundan çıxsanız, cari oyun sıfırlanacaq.
              </p>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600/35 hover:bg-emerald-600/50 border border-emerald-400/40 text-xs font-extrabold text-emerald-100 cursor-pointer"
              >
                Oyuna davam et
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false)
                  if (hasPushedBotHistoryRef.current && typeof window !== 'undefined') {
                    hasPushedBotHistoryRef.current = false
                    window.history.replaceState(null, '')
                  }
                  clearSavedBotMatch()
                  setScreen('home')
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-500/85 hover:bg-rose-500 text-xs font-black text-white shadow-lg cursor-pointer"
              >
                Bəli, çıx
              </button>
            </div>
          </motion.div>
        </div>
      )}
    
      {/* Dynamic Hand Scale & Hint Preferences Style */}
      <style>{`
        [data-hand-scale="large"] button:has([data-domino-tile]),
        [data-hand-scale="large"] [data-player-hand] {
          transform: scale(1.08);
        }
        [data-hand-scale="compact"] button:has([data-domino-tile]),
        [data-hand-scale="compact"] [data-player-hand] {
          transform: scale(0.92);
        }
        [data-show-hints="0"] .ring-amber-400,
        [data-show-hints="0"] .ring-emerald-400 {
          box-shadow: none !important;
        }
      `}</style>

      {/* Luxury Table Felt Stitching Overlay */}
      {_gamePrefs.boardFeltTexture === 'luxury-stitch' && (
        <div
          className="pointer-events-none fixed inset-2 rounded-3xl z-0 opacity-30"
          style={{ border: `1.5px dashed ${_activeTableObj.accent}` }}
        />
      )}

      {/* Floating In-Game Customize Button */}
      <button
        type="button"
        onClick={() => _setCustomDrawerOpen(true)}
        title="Oyunu Fərdiləşdir"
        className="fixed top-3 right-3 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black/65 hover:bg-black/80 backdrop-blur-md border border-amber-400/55 text-amber-300 text-[11px] font-black shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition active:scale-95 cursor-pointer"
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span>Fərdiləşdir</span>
      </button>

      {/* Live In-Game Personalization Modal */}
      {_customDrawerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={() => _setCustomDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[86vh] overflow-y-auto rounded-3xl bg-gradient-to-b from-[#0c4232] to-[#041b14] border border-amber-400/50 p-4 text-white shadow-[0_24px_60px_rgba(0,0,0,0.85)] space-y-4"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/45 text-amber-300 flex items-center justify-center">
                  <Palette className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">Oyunu Fərdiləşdir</h3>
                  <p className="text-[11px] text-emerald-200/75">
                    Dəyişikliklər dərhal oyuna tətbiq olunur
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => _setCustomDrawerOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. Canlı Masa Seçimi */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                  Oyun Masası
                </span>
                <span className="text-[11px] text-emerald-200/75 font-bold">
                  {_activeTableObj.name}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {GAME_TABLE_CATALOG.map((tbl) => {
                  const unlocked =
                    tbl.price === 0 || _economy.unlockedTables.includes(tbl.id)
                  const active = _activeTableTheme === tbl.id
                  return (
                    <button
                      key={tbl.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => unlocked && _setActiveTableTheme(tbl.id)}
                      className={`p-2 rounded-2xl border text-left transition relative overflow-hidden ${
                        active
                          ? 'border-amber-400 bg-amber-400/15 shadow'
                          : unlocked
                            ? 'border-white/15 bg-black/30 hover:border-white/35 cursor-pointer'
                            : 'border-white/10 bg-black/45 opacity-55 cursor-not-allowed'
                      }`}
                    >
                      <div
                        className="h-8 w-full rounded-xl mb-1.5 flex items-center justify-center"
                        style={{
                          background: tbl.felt,
                          border: `1.5px solid ${tbl.rail}`,
                        }}
                      >
                        {active && (
                          <span className="w-4 h-4 rounded-full bg-amber-400 text-[#041d15] flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                        {!unlocked && <Lock className="w-3 h-3 text-amber-300" />}
                      </div>
                      <div className="text-[10px] font-black text-white truncate">
                        {tbl.name}
                      </div>
                      <div className="text-[9px] font-bold text-emerald-200/70">
                        {unlocked ? 'Açıqdır' : `${tbl.price.toLocaleString()} Qəpik`}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 2. Canlı Domino Daşı Seçimi */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-300">
                  Domino Daşları
                </span>
                <span className="text-[11px] text-emerald-200/75 font-bold">
                  {GAME_TILE_CATALOG.find((x) => x.id === _activeTileTheme)?.name}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {GAME_TILE_CATALOG.map((tl) => {
                  const unlocked =
                    tl.price === 0 || _economy.unlockedTiles.includes(tl.id)
                  const active = _activeTileTheme === tl.id
                  return (
                    <button
                      key={tl.id}
                      type="button"
                      disabled={!unlocked}
                      onClick={() => unlocked && _setActiveTileTheme(tl.id)}
                      className={`p-2 rounded-2xl border flex items-center gap-2 text-left transition ${
                        active
                          ? 'border-amber-400 bg-amber-400/15'
                          : unlocked
                            ? 'border-white/15 bg-black/30 hover:border-white/35 cursor-pointer'
                            : 'border-white/10 bg-black/45 opacity-55 cursor-not-allowed'
                      }`}
                    >
                      <div className="shrink-0 scale-75 origin-left -mr-2 pointer-events-none">
                        <DominoTile top={6} bottom={6} theme={tl.id} size="sm" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-black text-white truncate">
                          {tl.name}
                        </div>
                        <div className="text-[9px] font-bold text-amber-300">
                          {active
                            ? 'Seçilib ✓'
                            : unlocked
                              ? 'İstifadə et'
                              : `${tl.price.toLocaleString()} Qəpik`}
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 3. Oyun Mexanikası və Rahatlıq Seçimləri */}
            <div className="space-y-2.5 pt-1 border-t border-white/10">
              <span className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Oyun Rejimi və Rahatlıq</span>
              </span>

              <div className="space-y-1">
                <div className="text-[11px] font-bold text-emerald-100/85">
                  Masa Çərçivə Üslubu
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'luxury-stitch' as const, label: 'Lüks Tikiş' },
                    { id: 'classic' as const, label: 'Klassik' },
                    { id: 'clean' as const, label: 'Minimal' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => _updateGamePrefs({ boardFeltTexture: opt.id })}
                      className={`py-1.5 rounded-xl text-[11px] font-black border cursor-pointer ${
                        _gamePrefs.boardFeltTexture === opt.id
                          ? 'bg-amber-400 text-[#041d15] border-amber-300'
                          : 'bg-black/35 text-emerald-100 border-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-bold text-emerald-100/85">
                  Əldəki Daşların Ölçüsü
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'compact' as const, label: 'Kompakt' },
                    { id: 'normal' as const, label: 'Normal' },
                    { id: 'large' as const, label: 'Böyük' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => _updateGamePrefs({ handScale: opt.id })}
                      className={`py-1.5 rounded-xl text-[11px] font-black border cursor-pointer ${
                        _gamePrefs.handScale === opt.id
                          ? 'bg-amber-400 text-[#041d15] border-amber-300'
                          : 'bg-black/35 text-emerald-100 border-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <div className="text-[11px] font-bold text-emerald-100/85">
                  Oyun Tempi
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'relaxed' as const, label: 'Sakit' },
                    { id: 'normal' as const, label: 'Normal' },
                    { id: 'turbo' as const, label: 'Turbo' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => _updateGamePrefs({ gameSpeed: opt.id })}
                      className={`py-1.5 rounded-xl text-[11px] font-black border cursor-pointer ${
                        _gamePrefs.gameSpeed === opt.id
                          ? 'bg-amber-400 text-[#041d15] border-amber-300'
                          : 'bg-black/35 text-emerald-100 border-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    _updateGamePrefs({ soundEnabled: !_gamePrefs.soundEnabled })
                  }
                  className={`p-2.5 rounded-2xl border flex items-center justify-between text-xs font-black cursor-pointer ${
                    _gamePrefs.soundEnabled
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-black/35 border-white/10 text-white/60'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    {_gamePrefs.soundEnabled ? (
                      <Volume2 className="w-4 h-4" />
                    ) : (
                      <VolumeX className="w-4 h-4" />
                    )}
                    <span>Daş Səsi</span>
                  </span>
                  <span>{_gamePrefs.soundEnabled ? 'Açıq' : 'Bağlı'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    _updateGamePrefs({ hapticsEnabled: !_gamePrefs.hapticsEnabled })
                  }
                  className={`p-2.5 rounded-2xl border flex items-center justify-between text-xs font-black cursor-pointer ${
                    _gamePrefs.hapticsEnabled
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-black/35 border-white/10 text-white/60'
                  }`}
                >
                  <span>Vibrasiya</span>
                  <span>{_gamePrefs.hapticsEnabled ? 'Açıq' : 'Bağlı'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    _updateGamePrefs({ showHints: !_gamePrefs.showHints })
                  }
                  className={`p-2.5 rounded-2xl border flex items-center justify-between text-xs font-black cursor-pointer ${
                    _gamePrefs.showHints
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-black/35 border-white/10 text-white/60'
                  }`}
                >
                  <span>Gediş İpucu</span>
                  <span>{_gamePrefs.showHints ? 'Açıq' : 'Bağlı'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    _updateGamePrefs({ autoDrawPass: !_gamePrefs.autoDrawPass })
                  }
                  className={`p-2.5 rounded-2xl border flex items-center justify-between text-xs font-black cursor-pointer ${
                    _gamePrefs.autoDrawPass
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-black/35 border-white/10 text-white/60'
                  }`}
                >
                  <span>Avto Bazar</span>
                  <span>{_gamePrefs.autoDrawPass ? 'Açıq' : 'Bağlı'}</span>
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => _setCustomDrawerOpen(false)}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-[#041d15] font-black text-xs shadow-lg cursor-pointer"
            >
              Yadda Saxla və Oyuna Qayıt
            </button>
          </div>
        </div>
      )}
</div>
  )
}