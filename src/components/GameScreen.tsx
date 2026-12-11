import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Bot,
  Crown,
  Layers,
  RotateCcw,
  SkipForward,
  Sparkles,
  Trophy,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { DominoTile } from './DominoTile'
import { GameBoard, type TileFlightOrigin } from './GameBoard'
import { AnimatedScoreValue } from './AnimatedScoreValue'
import { BazaarModal } from './BazaarModal'
import { PlayerAvatar } from './PlayerAvatar'
import { isAdminUser } from '../utils/adminAuth'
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
  getMandatoryOpeningTileId,
  isOpeningMoveLegal,
} from '../engine/dominoRules'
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
import {
  PLAYER_TONE_STYLES,
  getToneForSeatIndex,
  type PlayerToneId,
} from '../utils/playerTone'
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
  hands: DominoTileData[][]
  bazaar: DominoTileData[]
  rootTile: DominoTileData | null
  leftArm: PlacedArmTile[]
  rightArm: PlacedArmTile[]
  leftEnd: number | null
  rightEnd: number | null
  latestTileId: string | null
  scores: number[]
}

interface BotUndoFlight {
  playerTile: DominoTileData
  botTile: DominoTileData | null
}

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
  playerCount: 2 | 3 | 4
  isTeam2v2: boolean
  roundNumber: number
  scores: number[]
  hands: DominoTileData[][]
  bazaar: DominoTileData[]
  rootTile: DominoTileData | null
  leftArm: PlacedArmTile[]
  rightArm: PlacedArmTile[]
  leftEnd: number | null
  rightEnd: number | null
  latestTileId: string | null
  turnSeat: number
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

function readSavedBotMatch(
  expectedVariant: string,
  expectedCount: number,
  expectedTeam: boolean,
): StoredBotGameState | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(BOT_MATCH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredBotGameState
    if (
      !parsed ||
      parsed.matchOver ||
      Date.now() - Number(parsed.savedAt || 0) > MAX_BOT_IDLE_MS ||
      parsed.dominoVariant !== expectedVariant ||
      parsed.playerCount !== expectedCount ||
      Boolean(parsed.isTeam2v2) !== expectedTeam ||
      !Array.isArray(parsed.hands) ||
      parsed.hands.length !== expectedCount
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

export function GameScreen({ tableGradient, tableBorder }: GameScreenProps) {
  const _adminGodStore = useAppStore()
  const _isAdminMatchUser = Boolean(
    isAdminUser(_adminGodStore.user) && _adminGodStore.isAdmin,
  )
  const _adminPrivs = _adminGodStore.adminPrivileges
  const [_adminGodOpen, _setAdminGodOpen] = useState(false)
  const [_customPlayerPtsInput, _setCustomPlayerPtsInput] = useState('25')
  const [_customBotPtsInput, _setCustomBotPtsInput] = useState('0')

  const { t } = useTranslation()
  const {
    user,
    tileTheme,
    botDifficulty,
    botPlayerCount,
    botTeam2v2,
    botFastTurn,
    botHintMode,
    dominoVariant,
    soundEnabled,
    setScreen,
    toggleSound,
    recordMatchResult,
  } = useAppStore()

  const playerCount = botPlayerCount
  const isTeam2v2 = playerCount === 4 && botTeam2v2
  const turnDurationSec = botFastTurn ? 15 : 30

  const variantCfg = useMemo(
    () => getVariantConfig(dominoVariant),
    [dominoVariant],
  )

  const seatLabels = useMemo(() => {
    if (playerCount === 2) {
      return [
        { seat: 0, name: user?.username || 'Siz', short: 'SİZ', isPartner: false },
        { seat: 1, name: `Bot (${t(`diff_${botDifficulty}`)})`, short: 'RƏQİB', isPartner: false },
      ]
    }
    if (playerCount === 3) {
      return [
        { seat: 0, name: user?.username || 'Siz', short: 'SİZ', isPartner: false },
        { seat: 1, name: 'Bot 1 (Sol)', short: 'BOT 1', isPartner: false },
        { seat: 2, name: 'Bot 2 (Sağ)', short: 'BOT 2', isPartner: false },
      ]
    }
    if (isTeam2v2) {
      return [
        { seat: 0, name: user?.username || 'Siz', short: 'BİZ', isPartner: true },
        { seat: 1, name: 'Bot 1 (Sol)', short: 'RƏQİB 1', isPartner: false },
        { seat: 2, name: 'Ortaq (Bot)', short: 'ORTAQ', isPartner: true },
        { seat: 3, name: 'Bot 2 (Sağ)', short: 'RƏQİB 2', isPartner: false },
      ]
    }
    return [
      { seat: 0, name: user?.username || 'Siz', short: 'SİZ', isPartner: false },
      { seat: 1, name: 'Bot 1 (Sol)', short: 'BOT 1', isPartner: false },
      { seat: 2, name: 'Bot 2 (Üst)', short: 'BOT 2', isPartner: false },
      { seat: 3, name: 'Bot 3 (Sağ)', short: 'BOT 3', isPartner: false },
    ]
  }, [playerCount, isTeam2v2, user?.username, botDifficulty, t])

  const initialScoresCount = isTeam2v2 ? 2 : playerCount

  const [roundNumber, setRoundNumber] = useState(1)
  const [scores, setScores] = useState<number[]>(() => Array(initialScoresCount).fill(0))
  const [hands, setHands] = useState<DominoTileData[][]>(() =>
    Array.from({ length: playerCount }, () => []),
  )
  const [bazaar, setBazaar] = useState<DominoTileData[]>([])
  const [bazaarSlots, setBazaarSlots] = useState<(DominoTileData | null)[]>([])

  const [rootTile, setRootTile] = useState<DominoTileData | null>(null)
  const [leftArm, setLeftArm] = useState<PlacedArmTile[]>([])
  const [rightArm, setRightArm] = useState<PlacedArmTile[]>([])
  const [leftEnd, setLeftEnd] = useState<number | null>(null)
  const [rightEnd, setRightEnd] = useState<number | null>(null)
  const [latestTileId, setLatestTileId] = useState<string | null>(null)
  const [latestTileOrigin, setLatestTileOrigin] = useState<TileFlightOrigin | null>(null)
  const [playingFlight, setPlayingFlight] = useState<{
    tileId: string
    seat: number
  } | null>(null)
  const [latestTileTone, setLatestTileTone] = useState<PlayerToneId>('amber')

  const [turnSeat, setTurnSeat] = useState<number>(0)
  const isCenteredClockLayout = playerCount === 2 || isTeam2v2
  const getSeatTone = useCallback(
    (seat: number): PlayerToneId => {
      if (playerCount <= 2) return seat === 0 ? 'emerald' : 'amber'
      if (isTeam2v2) return seat % 2 === 0 ? 'emerald' : 'rose'
      return getToneForSeatIndex(seat)
    },
    [playerCount, isTeam2v2],
  )
  const visualTurnSeat = playingFlight ? playingFlight.seat : turnSeat
  const visualTurnTone = getSeatTone(visualTurnSeat)

  const handleTileFlightComplete = useCallback(
    (doneId: string) => {
      setPlayingFlight((cur) => {
        if (!cur || cur.tileId !== doneId) return cur
        playTilePlaceSound(soundEnabled)
        return null
      })
    },
    [soundEnabled],
  )

  useEffect(() => {
    if (!playingFlight) return
    const flightId = playingFlight.tileId
    const fallbackTimer = window.setTimeout(() => {
      handleTileFlightComplete(flightId)
    }, 950)
    return () => window.clearTimeout(fallbackTimer)
  }, [playingFlight, handleTileFlightComplete])
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [bonusBanner, setBonusBanner] = useState<string | null>(null)
  const [roundSummary, setRoundSummary] = useState<RoundEndSummary | null>(null)
  const [showSummaryModal, setShowSummaryModal] = useState(false)
  const [matchOver, setMatchOver] = useState(false)
  const [showExitConfirm, setShowExitConfirm] = useState(false)
  const botMatchOverRef = useRef(false)
  useEffect(() => {
    botMatchOverRef.current = matchOver
  }, [matchOver])
  const hasPushedBotHistoryRef = useRef(false)
  const [botTurnSecondsLeft, setBotTurnSecondsLeft] = useState(turnDurationSec)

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
    sender: string
  } | null>(null)
  const reactionTimerRef = useRef<number | null>(null)

  const [dealPhase, setDealPhase] = useState<'shuffling' | 'dealing' | 'ready'>('shuffling')
  const [flyingTarget, setFlyingTarget] = useState<{
    id: number
    to: 'player' | 'opponent' | 'bazaar'
    seat?: number
  } | null>(null)
  const [undealtCount, setUndealtCount] = useState(28)
  const [visibleBazaarCount, setVisibleBazaarCount] = useState(0)

  const botTimerRef = useRef<number | null>(null)
  const shuffleTimerRef = useRef<number | null>(null)
  const readyFallbackTimerRef = useRef<number | null>(null)
  const shuffleSoundStopRef = useRef<(() => void) | null>(null)
  const dealIntervalRef = useRef<number | null>(null)
  const undoAnimTimerRef = useRef<number | null>(null)
  const returnHighlightTimerRef = useRef<number | null>(null)

  const playerHand = useMemo(() => hands[0] ?? [], [hands])
  const opponentHand = useMemo(() => hands[1] ?? [], [hands])
  const playerScore = scores[0] ?? 0
  const opponentScore = scores[1] ?? 0

  const setPlayerScore = useCallback(
    (updater: number | ((prev: number) => number)) => {
      setScores((prev) => {
        const next = [...prev]
        const cur = next[0] ?? 0
        next[0] = typeof updater === 'function' ? updater(cur) : updater
        return next
      })
    },
    [],
  )

  const setOpponentScore = useCallback(
    (updater: number | ((prev: number) => number)) => {
      setScores((prev) => {
        const next = [...prev]
        const cur = next[1] ?? 0
        next[1] = typeof updater === 'function' ? updater(cur) : updater
        return next
      })
    },
    [],
  )

  const clearIntroTimers = useCallback(() => {
    if (shuffleSoundStopRef.current) {
      shuffleSoundStopRef.current()
      shuffleSoundStopRef.current = null
    }
    if (shuffleTimerRef.current) {
      window.clearTimeout(shuffleTimerRef.current)
      shuffleTimerRef.current = null
    }
    if (readyFallbackTimerRef.current) {
      window.clearTimeout(readyFallbackTimerRef.current)
      readyFallbackTimerRef.current = null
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
      const timer = window.setTimeout(() => {
        setShowSummaryModal(false)
      }, 0)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => {
      setShowSummaryModal(true)
    }, 2250)
    return () => window.clearTimeout(timer)
  }, [roundSummary])

  const showOppReaction = useCallback(
    (emojiId: ReactionEmojiId, sender = 'BOT') => {
      if (reactionTimerRef.current) {
        window.clearTimeout(reactionTimerRef.current)
      }
      const key = `${emojiId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      setBotReaction({ id: emojiId, key, sender })
      reactionTimerRef.current = window.setTimeout(() => {
        setBotReaction((prev) => (prev?.key === key ? null : prev))
      }, 2000)
    },
    [],
  )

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
      const responder = isTeam2v2 ? 'Ortaq' : 'BOT'
      window.setTimeout(() => {
        showOppReaction(replyMap[emojiId], responder)
      }, 450)
    },
    [showOppReaction, isTeam2v2],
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

      let dealtHands: DominoTileData[][]
      let dealtBazaar: DominoTileData[]
      let starterSeat = 0

      if (playerCount === 2) {
        const dealt = dealVariantRound(dominoVariant)
        dealtHands = [dealt.playerHand, dealt.opponentHand]
        dealtBazaar = dealt.bazaar
        starterSeat = dealt.starter === 'opponent' ? 1 : 0
      } else {
        const fullDeck: DominoTileData[] = []
        for (let a = 0; a <= 6; a++) {
          for (let b = a; b <= 6; b++) {
            fullDeck.push({ id: `${a}-${b}`, a, b })
          }
        }
        for (let i = fullDeck.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1))
          ;[fullDeck[i], fullDeck[j]] = [fullDeck[j], fullDeck[i]]
        }
        const handSize = dominoVariant === 'telefon' ? 5 : 7
        dealtHands = Array.from({ length: playerCount }, (_, seatIdx) =>
          fullDeck.slice(seatIdx * handSize, (seatIdx + 1) * handSize),
        )
        dealtBazaar = fullDeck.slice(playerCount * handSize)

        let bestPriority = -1
        dealtHands.forEach((h, sIdx) => {
          for (const t of h) {
            const isDouble = t.a === t.b
            const prio = isDouble ? 100 + t.a : t.a + t.b
            if (prio > bestPriority) {
              bestPriority = prio
              starterSeat = sIdx
            }
          }
        })
      }

      setRoundNumber(nextRoundNum)
      if (resetMatch) {
        setScores(Array(initialScoresCount).fill(0))
        setMatchOver(false)
      }

      setHands(Array.from({ length: playerCount }, () => []))
      setBazaar([])
      setBazaarSlots([])
      setRootTile(null)
      setLeftArm([])
      setRightArm([])
      setLeftEnd(null)
      setRightEnd(null)
      setLatestTileId(null)
      setLatestTileOrigin(null)
      setPlayingFlight(null)
      setLatestTileTone(getSeatTone(starterSeat))
      setSelectedTileId(null)
      setRoundSummary(null)
      setShowSummaryModal(false)
      setUndoHistory([])
      setUndoFlight(null)
      setReturningTileId(null)
      setIsBazaarOpen(false)
      setLastDrawnHint(null)
      setTurnSeat(starterSeat)

      const totalToDeal = dealtHands.reduce((sum, h) => sum + h.length, 0)
      const bazaarTotal = dealtBazaar.length
      setVisibleBazaarCount(0)
      setUndealtCount(28)
      setFlyingTarget(null)
      setDealPhase('shuffling')
      shuffleSoundStopRef.current = playShuffleSound(
        useAppStore.getState().soundEnabled,
      )

      shuffleTimerRef.current = window.setTimeout(() => {
        shuffleTimerRef.current = null
        setDealPhase('dealing')
        readyFallbackTimerRef.current = window.setTimeout(() => {
          readyFallbackTimerRef.current = null
          setDealPhase((p) => (p === 'dealing' ? 'ready' : p))
        }, 4800)
        let step = 0

        dealIntervalRef.current = window.setInterval(() => {
          if (step >= totalToDeal) {
            if (dealIntervalRef.current) {
              window.clearInterval(dealIntervalRef.current)
              dealIntervalRef.current = null
            }
            if (readyFallbackTimerRef.current) {
              window.clearTimeout(readyFallbackTimerRef.current)
              readyFallbackTimerRef.current = null
            }
            setHands(dealtHands)
            setUndealtCount(0)
            setFlyingTarget(null)
            setBazaar(dealtBazaar)
            setBazaarSlots(dealtBazaar)
            setVisibleBazaarCount(bazaarTotal)
            setDealPhase('ready')
            return
          }

          const targetSeat = step % playerCount
          const cardIdx = Math.floor(step / playerCount)
          const tileToGive = dealtHands[targetSeat]?.[cardIdx]

          playDrawSound(useAppStore.getState().soundEnabled)
          setUndealtCount(Math.max(0, 28 - step - 1))

          if (tileToGive) {
            setFlyingTarget({
              id: step,
              to: targetSeat === 0 ? 'player' : 'opponent',
              seat: targetSeat,
            })
            setHands((prev) =>
              prev.map((h, idx) => (idx === targetSeat ? [...h, tileToGive] : h)),
            )
          }

          step += 1
        }, 120)
      }, 1550)
    },
    [
      dominoVariant,
      playerCount,
      initialScoresCount,
      clearIntroTimers,
      clearUndoTimers,
      getSeatTone,
    ],
  )

  const didMountInitRef = useRef(false)

  useEffect(() => {
    let initTimer: number | null = null
    if (!didMountInitRef.current) {
      didMountInitRef.current = true
      initTimer = window.setTimeout(() => {
        const saved = readSavedBotMatch(dominoVariant, playerCount, isTeam2v2)
        if (saved) {
          clearIntroTimers()
          clearUndoTimers()
          setRoundNumber(saved.roundNumber)
          setScores(saved.scores)
          setHands(saved.hands)
          setBazaar(saved.bazaar)
          setBazaarSlots(saved.bazaar)
          setRootTile(saved.rootTile)
          setLeftArm(saved.leftArm)
          setRightArm(saved.rightArm)
          setLeftEnd(saved.leftEnd)
          setRightEnd(saved.rightEnd)
          setLatestTileId(saved.latestTileId)
          setTurnSeat(saved.turnSeat)
          setRoundSummary(saved.roundSummary)
          setMatchOver(saved.matchOver)
          setUndoHistory(saved.undoHistory ?? [])
          setDealPhase('ready')
          showToast('Oyun qaldığı yerdən bərpa olundu ✓')
        } else {
          startRound(1, true)
        }
      }, 0)
    }
    return () => {
      if (initTimer) window.clearTimeout(initTimer)
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current)
      if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current)
      clearIntroTimers()
      clearUndoTimers()
      didMountInitRef.current = false
    }
  }, [
    dominoVariant,
    playerCount,
    isTeam2v2,
    startRound,
    clearIntroTimers,
    clearUndoTimers,
    showToast,
  ])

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
      playerCount,
      isTeam2v2,
      roundNumber,
      scores,
      hands,
      bazaar,
      rootTile,
      leftArm,
      rightArm,
      leftEnd,
      rightEnd,
      latestTileId,
      turnSeat,
      roundSummary,
      matchOver,
      undoHistory,
    })
  }, [
    dealPhase,
    matchOver,
    dominoVariant,
    botDifficulty,
    playerCount,
    isTeam2v2,
    roundNumber,
    scores,
    hands,
    bazaar,
    rootTile,
    leftArm,
    rightArm,
    leftEnd,
    rightEnd,
    latestTileId,
    turnSeat,
    roundSummary,
    undoHistory,
  ])

  const finishRound = useCallback(
    (
      winnerSeat: number | 'draw',
      reason: 'domino' | 'blocked',
      finalHands: DominoTileData[][],
      currentScores: number[],
      bonusOnly = false,
    ) => {
      const pipsPerSeat = finalHands.map((h) => calculateHandPips(h))
      const updatedScores = [...currentScores]
      let awarded = 0
      let summaryWinner: 'player' | 'opponent' | 'draw' = 'draw'
      let winnerLabel = 'Heç-heçə'

      if (isTeam2v2) {
        const teamAPips = (pipsPerSeat[0] ?? 0) + (pipsPerSeat[2] ?? 0)
        const teamBPips = (pipsPerSeat[1] ?? 0) + (pipsPerSeat[3] ?? 0)
        if (winnerSeat === 0 || winnerSeat === 2) {
          awarded = bonusOnly ? 0 : teamBPips
          updatedScores[0] = (updatedScores[0] ?? 0) + awarded
          summaryWinner = 'player'
          winnerLabel = bonusOnly
            ? 'Komandanız hədəf xala çatdı!'
            : winnerSeat === 0
              ? 'Siz domino etdiniz — Komanda qazandı!'
              : 'Ortağınız domino etdi — Komanda qazandı!'
        } else if (winnerSeat === 1 || winnerSeat === 3) {
          awarded = bonusOnly ? 0 : teamAPips
          updatedScores[1] = (updatedScores[1] ?? 0) + awarded
          summaryWinner = 'opponent'
          winnerLabel = bonusOnly
            ? 'Rəqib komanda hədəf xala çatdı!'
            : 'Rəqib komanda raundu qazandı!'
        }
      } else {
        if (typeof winnerSeat === 'number' && winnerSeat >= 0 && winnerSeat < playerCount) {
          awarded = bonusOnly
            ? 0
            : pipsPerSeat.reduce(
                (sum, p, idx) => (idx === winnerSeat ? sum : sum + p),
                0,
              )
          updatedScores[winnerSeat] = (updatedScores[winnerSeat] ?? 0) + awarded
          summaryWinner = winnerSeat === 0 ? 'player' : 'opponent'
          winnerLabel = bonusOnly
            ? winnerSeat === 0
              ? 'Hədəf xala çatdınız — Qalibsiniz!'
              : `${seatLabels[winnerSeat]?.name ?? 'Bot'} hədəf xala çatdı!`
            : winnerSeat === 0
              ? t('you_won_round')
              : `${seatLabels[winnerSeat]?.name ?? 'Bot'} raundu qazandı!`
        }
      }

      setScores(updatedScores)

      const isMatchFinished = updatedScores.some((s) => s >= variantCfg.targetScore)
      const didPlayerWinMatch = isTeam2v2
        ? (updatedScores[0] ?? 0) >= variantCfg.targetScore
        : (updatedScores[0] ?? 0) >= variantCfg.targetScore &&
          updatedScores[0] === Math.max(...updatedScores)

      const allHandsInfo = finalHands.map((h, idx) => ({
        seat: idx,
        name: seatLabels[idx]?.name ?? `Oyunçu ${idx + 1}`,
        isPartner: seatLabels[idx]?.isPartner ?? false,
        pips: pipsPerSeat[idx] ?? 0,
        tiles: [...h],
      }))

      const otherTilesCombined = finalHands
        .slice(1)
        .reduce<DominoTileData[]>((acc, h) => acc.concat(h), [])
      const otherPipsCombined = pipsPerSeat.slice(1).reduce((a, b) => a + b, 0)

      setUndoHistory([])
      setPlayingFlight(null)
      setMatchOver(isMatchFinished)
      setRoundSummary({
        winner: summaryWinner,
        reason,
        pointsAwarded: awarded,
        playerRemainingPips: isTeam2v2
          ? (pipsPerSeat[0] ?? 0) + (pipsPerSeat[2] ?? 0)
          : (pipsPerSeat[0] ?? 0),
        opponentRemainingPips: isTeam2v2
          ? (pipsPerSeat[1] ?? 0) + (pipsPerSeat[3] ?? 0)
          : otherPipsCombined,
        playerRemainingTiles: [...(finalHands[0] ?? [])],
        opponentRemainingTiles: otherTilesCombined,
        winnerSeat: typeof winnerSeat === 'number' ? winnerSeat : undefined,
        winnerLabel,
        isTeam2v2,
        allHands: allHandsInfo,
      })

      if (summaryWinner === 'player') {
        playWinSound(soundEnabled)
      }
      if (isMatchFinished) {
        void recordMatchResult(didPlayerWinMatch)
      }
    },
    [
      isTeam2v2,
      playerCount,
      seatLabels,
      variantCfg.targetScore,
      soundEnabled,
      recordMatchResult,
      t,
    ],
  )

  const evaluateBlockedWinnerSeat = useCallback(
    (checkHands: DominoTileData[][]): number | 'draw' => {
      const pips = checkHands.map((h) => calculateHandPips(h))
      if (isTeam2v2) {
        const teamA = (pips[0] ?? 0) + (pips[2] ?? 0)
        const teamB = (pips[1] ?? 0) + (pips[3] ?? 0)
        if (teamA < teamB) return 0
        if (teamB < teamA) return 1
        return 'draw'
      }
      let minPips = Infinity
      let bestSeat = 0
      let tie = false
      pips.forEach((p, idx) => {
        if (p < minPips) {
          minPips = p
          bestSeat = idx
          tie = false
        } else if (p === minPips) {
          tie = true
        }
      })
      return tie ? 'draw' : bestSeat
    },
    [isTeam2v2],
  )

  const executeMove = useCallback(
    (whoSeat: number, tile: DominoTileData, side: BoardSide) => {
      if (whoSeat === 0) {
        const snapshot: BotMoveSnapshot = {
          hands: hands.map((h) => [...h]),
          bazaar: [...bazaar],
          rootTile,
          leftArm: [...leftArm],
          rightArm: [...rightArm],
          leftEnd,
          rightEnd,
          latestTileId,
          scores: [...scores],
        }
        setUndoHistory((prev) => [...prev, snapshot])
      }

      setSelectedTileId(null)
      setReturningTileId(null)
      setLatestTileTone(getSeatTone(whoSeat))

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

      const bonusPts = calculateOpenEndsBonus(
        dominoVariant,
        nextRoot,
        nextLeftArm,
        nextRightArm,
      )

      const nextScores = [...scores]
      if (bonusPts > 0) {
        const scoreSlot = isTeam2v2 ? (whoSeat % 2 === 0 ? 0 : 1) : whoSeat
        nextScores[scoreSlot] = (nextScores[scoreSlot] ?? 0) + bonusPts
      }

      const nextHands = hands.map((h, idx) =>
        idx === whoSeat ? h.filter((t) => t.id !== tile.id) : h,
      )

      const targetReachedIdx = nextScores.findIndex(
        (s) => s >= variantCfg.targetScore,
      )
      const isDominoFinish = nextHands[whoSeat].length === 0
      const anyoneCanMove = nextHands.some((h) =>
        hasAnyLegalMove(h, nextLeftEnd, nextRightEnd),
      )
      const isBlockedFinish = bazaar.length === 0 && !anyoneCanMove
      const willFinishRound =
        targetReachedIdx >= 0 || isDominoFinish || isBlockedFinish

      if (willFinishRound) {
        playTilePlaceSound(soundEnabled)
        setPlayingFlight(null)
      } else {
        setPlayingFlight({ tileId: tile.id, seat: whoSeat })
      }

      if (typeof document !== 'undefined') {
        const selector =
          whoSeat === 0
            ? `[data-player-hand="true"] [data-tile-id="${tile.id}"]`
            : `[data-opp-seat="${whoSeat}"] [data-tile-id="${tile.id}"]`
        const sourceEl =
          (document.querySelector(selector) as HTMLElement | null) ??
          (whoSeat !== 0
            ? (document.querySelector(`[data-opp-seat="${whoSeat}"]`) as HTMLElement | null)
            : null)
        if (sourceEl) {
          const rect = sourceEl.getBoundingClientRect()
          if (rect.width > 0 && rect.height > 0) {
            setLatestTileOrigin({
              tileId: tile.id,
              clientX: rect.left + rect.width / 2,
              clientY: rect.top + rect.height / 2,
            })
          }
        }
      }

      setRootTile(nextRoot)
      setLeftArm(nextLeftArm)
      setRightArm(nextRightArm)
      setLeftEnd(nextLeftEnd)
      setRightEnd(nextRightEnd)
      setLatestTileId(tile.id)

      if (bonusPts > 0) {
        setScores(nextScores)
        const scorerLabel =
          whoSeat === 0
            ? 'Siz'
            : seatLabels[whoSeat]?.name ?? `Bot ${whoSeat}`
        showBonus(`${scorerLabel} +${bonusPts} xal (${variantCfg.shortLabel})!`)
      }

      setHands(nextHands)

      // Hədəf xala bonusla çatıbsa
      if (targetReachedIdx >= 0) {
        const finishedByEmptyHand = isDominoFinish
        finishRound(
          finishedByEmptyHand ? whoSeat : targetReachedIdx,
          'domino',
          nextHands,
          nextScores,
          !finishedByEmptyHand,
        )
        return
      }

      // Əli bitirən varsa (Domino!)
      if (isDominoFinish) {
        finishRound(whoSeat, 'domino', nextHands, nextScores)
        return
      }

      // Heç kimdə gediş qalmayıbsa və bazar boşdursa (Bağlı oyun)
      if (isBlockedFinish) {
        const blockedWinner = evaluateBlockedWinnerSeat(nextHands)
        finishRound(blockedWinner, 'blocked', nextHands, nextScores)
        return
      }

      setTurnSeat((whoSeat + 1) % playerCount)
    },
    [
      hands,
      bazaar,
      rootTile,
      leftArm,
      rightArm,
      leftEnd,
      rightEnd,
      latestTileId,
      scores,
      soundEnabled,
      dominoVariant,
      isTeam2v2,
      seatLabels,
      variantCfg.shortLabel,
      variantCfg.targetScore,
      playerCount,
      getSeatTone,
      finishRound,
      evaluateBlockedWinnerSeat,
      showBonus,
    ],
  )

  // Botların növbəsi
  useEffect(() => {
    if (
      dealPhase !== 'ready' ||
      turnSeat === 0 ||
      roundSummary ||
      undoFlight !== null ||
      playingFlight !== null
    ) {
      return
    }

    const activeBotHand = hands[turnSeat] ?? []
    const otherHands = hands.filter((_, idx) => idx !== turnSeat)
    const minOtherCount = Math.min(...otherHands.map((h) => h.length))

    botTimerRef.current = window.setTimeout(() => {
      const action = chooseBotAction(
        botDifficulty,
        activeBotHand,
        leftEnd,
        rightEnd,
        bazaar.length,
        minOtherCount,
        {
          variant: dominoVariant,
          rootTile,
          leftArm,
          rightArm,
        },
      )

      if (action.type === 'play') {
        if (action.tile.a === action.tile.b && action.tile.a >= 5) {
          showOppReaction('cool', seatLabels[turnSeat]?.name ?? 'BOT')
        }
        executeMove(turnSeat, action.tile, action.side)
      } else if (action.type === 'draw' && bazaar.length > 0) {
        playDrawSound(soundEnabled)
        const [drawn, ...rest] = bazaar
        setBazaar(rest)
        setBazaarSlots((prev) =>
          prev.map((s) => (s && s.id === drawn.id ? null : s)),
        )
        setHands((prev) =>
          prev.map((h, idx) => (idx === turnSeat ? [...h, drawn] : h)),
        )
      } else {
        const anyoneCanMove = hands.some((h) =>
          hasAnyLegalMove(h, leftEnd, rightEnd),
        )
        if (bazaar.length === 0 && !anyoneCanMove) {
          const blockedWinner = evaluateBlockedWinnerSeat(hands)
          finishRound(blockedWinner, 'blocked', hands, scores)
        } else {
          showToast(`${seatLabels[turnSeat]?.name ?? 'Bot'} pas keçdi`)
          setTurnSeat((turnSeat + 1) % playerCount)
        }
      }
    }, 640)

    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current)
    }
  }, [
    dealPhase,
    turnSeat,
    roundSummary,
    undoFlight,
    playingFlight,
    botDifficulty,
    dominoVariant,
    rootTile,
    leftArm,
    rightArm,
    hands,
    leftEnd,
    rightEnd,
    bazaar,
    scores,
    playerCount,
    seatLabels,
    soundEnabled,
    executeMove,
    evaluateBlockedWinnerSeat,
    finishRound,
    showOppReaction,
    showToast,
  ])

  const playerCanMove = hasAnyLegalMove(playerHand, leftEnd, rightEnd)
  const mustDrawFromBazaar =
    dealPhase === 'ready' &&
    turnSeat === 0 &&
    !roundSummary &&
    undoFlight === null &&
    playingFlight === null &&
    !playerCanMove &&
    bazaar.length > 0

  useEffect(() => {
    if (!mustDrawFromBazaar) {
      const timer = window.setTimeout(() => {
        setIsBazaarOpen(false)
        setLastDrawnHint(null)
      }, 0)
      return () => window.clearTimeout(timer)
    }
    const timer = window.setTimeout(() => {
      setIsBazaarOpen(true)
    }, 210)
    return () => window.clearTimeout(timer)
  }, [mustDrawFromBazaar])

  const handleSelectPlayerTile = (tile: DominoTileData) => {
    if (
      dealPhase !== 'ready' ||
      turnSeat !== 0 ||
      roundSummary ||
      undoFlight !== null ||
      playingFlight !== null
    ) {
      return
    }
    const sides = getPlayableSides(tile, leftEnd, rightEnd)
    if (sides.length === 0) {
      playInvalidSound(soundEnabled)
      showToast(t('invalid_tile_msg'))
      return
    }

    if (!isOpeningMoveLegal(tile.id, playerHand, rootTile)) {
      playInvalidSound(soundEnabled)
      showToast(t('must_open_highest_double'))
      return
    }

    if (rootTile === null) {
      executeMove(0, tile, 'right')
      return
    }

    if (
      sides.length === 1 ||
      (leftEnd === rightEnd &&
        (dominoVariant !== 'telefon' ||
          (leftArm.length === 0 && rightArm.length === 0)))
    ) {
      setSelectedTileId(null)
      executeMove(0, tile, sides[0] ?? 'right')
      return
    }

    setSelectedTileId((prev) => (prev === tile.id ? null : tile.id))
  }

  const handlePickBazaarTile = (index: number) => {
    if (
      dealPhase !== 'ready' ||
      turnSeat !== 0 ||
      roundSummary ||
      undoFlight !== null ||
      playingFlight !== null ||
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
    setBazaarSlots((prev) =>
      prev.map((s) => (s && s.id === drawn.id ? null : s)),
    )
    setHands((prev) =>
      prev.map((h, idx) => (idx === 0 ? [...h, drawn] : h)),
    )
    setJustDrawnTileId(drawn.id)
    window.setTimeout(
      () => setJustDrawnTileId((cur) => (cur === drawn.id ? null : cur)),
      650,
    )
    window.requestAnimationFrame(() => {
      if (handRowRef.current) {
        handRowRef.current.scrollTo({
          left: handRowRef.current.scrollWidth,
          behavior: 'smooth',
        })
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
      turnSeat !== 0 ||
      roundSummary ||
      undoFlight !== null ||
      bazaar.length > 0
    ) {
      return
    }
    const anyoneCanMove = hands.some((h) =>
      hasAnyLegalMove(h, leftEnd, rightEnd),
    )
    if (!anyoneCanMove) {
      const blockedWinner = evaluateBlockedWinnerSeat(hands)
      finishRound(blockedWinner, 'blocked', hands, scores)
    } else {
      setTurnSeat((turnSeat + 1) % playerCount)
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
      (last.hands[0] ?? []).find((t) => !currentPlayerIds.has(t.id)) ?? null

    const currentOppIds = new Set((hands[1] ?? []).map((t) => t.id))
    const botTile =
      playerCount === 2
        ? (last.hands[1] ?? []).find((t) => !currentOppIds.has(t.id)) ?? null
        : null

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
    setPlayingFlight(null)
    setScores(last.scores)
    setTurnSeat(0)

    if (!playerTile || playerCount > 2) {
      setHands(last.hands)
      showToast('Son gediş geri qaytarıldı')
      return
    }

    setHands([
      (last.hands[0] ?? []).filter((t) => t.id !== playerTile.id),
      botTile
        ? (last.hands[1] ?? []).filter((t) => t.id !== botTile.id)
        : (last.hands[1] ?? []),
    ])
    setUndoFlight({ playerTile, botTile })

    undoAnimTimerRef.current = window.setTimeout(() => {
      undoAnimTimerRef.current = null
      setUndoFlight(null)
      setHands(last.hands)
      setReturningTileId(playerTile.id)
      showToast('Son gediş geri qaytarıldı')

      returnHighlightTimerRef.current = window.setTimeout(() => {
        returnHighlightTimerRef.current = null
        setReturningTileId(null)
      }, 1400)
    }, 1120)
  }

  const turnTimeoutCtxRef = useRef({
    playerHand,
    hands,
    scores,
    playerCount,
    rootTile,
    leftEnd,
    rightEnd,
    bazaar,
    soundEnabled,
    executeMove,
    evaluateBlockedWinnerSeat,
    finishRound,
    showToast,
  })
  useEffect(() => {
    turnTimeoutCtxRef.current = {
      playerHand,
      hands,
      scores,
      playerCount,
      rootTile,
      leftEnd,
      rightEnd,
      bazaar,
      soundEnabled,
      executeMove,
      evaluateBlockedWinnerSeat,
      finishRound,
      showToast,
    }
  }, [
    playerHand,
    hands,
    scores,
    playerCount,
    rootTile,
    leftEnd,
    rightEnd,
    bazaar,
    soundEnabled,
    executeMove,
    evaluateBlockedWinnerSeat,
    finishRound,
    showToast,
  ])

  // Oyunçu növbəsində geri sayım və avtomatik gediş
  useEffect(() => {
    if (
      dealPhase !== 'ready' ||
      turnSeat !== 0 ||
      roundSummary ||
      undoFlight !== null ||
      playingFlight !== null
    ) {
      return
    }

    let remaining = turnDurationSec
    const syncTimer = window.setTimeout(() => {
      setBotTurnSecondsLeft(remaining)
    }, 0)

    const interval = window.setInterval(() => {
      remaining -= 1
      if (remaining <= 0) {
        window.clearInterval(interval)
        setBotTurnSecondsLeft(turnDurationSec)
        const ctx = turnTimeoutCtxRef.current
        const mandatoryId =
          ctx.rootTile === null ? getMandatoryOpeningTileId(ctx.playerHand) : null
        const playable =
          (mandatoryId
            ? ctx.playerHand.find((t) => t.id === mandatoryId)
            : undefined) ??
          ctx.playerHand.find((t) => canPlayTile(t, ctx.leftEnd, ctx.rightEnd))
        if (playable) {
          const sides = getPlayableSides(playable, ctx.leftEnd, ctx.rightEnd)
          ctx.executeMove(0, playable, sides[0] ?? 'right')
          ctx.showToast(t('timeout_auto_move'))
        } else if (ctx.bazaar.length > 0) {
          const [drawn, ...rest] = ctx.bazaar
          playDrawSound(ctx.soundEnabled)
          setBazaar(rest)
          setBazaarSlots((prevSlots) =>
            prevSlots.map((s) => (s && s.id === drawn.id ? null : s)),
          )
          setHands((prevHands) =>
            prevHands.map((h, idx) => (idx === 0 ? [...h, drawn] : h)),
          )
          ctx.showToast('Vaxt bitdi — bazardan daş çəkildi')
        } else {
          const anyoneCanMove = ctx.hands.some((h) =>
            hasAnyLegalMove(h, ctx.leftEnd, ctx.rightEnd),
          )
          if (!anyoneCanMove) {
            const blockedWinner = ctx.evaluateBlockedWinnerSeat(ctx.hands)
            ctx.finishRound(blockedWinner, 'blocked', ctx.hands, ctx.scores)
          } else {
            ctx.showToast('Vaxt bitdi — növbə keçdi')
            setTurnSeat((prev) => (prev + 1) % ctx.playerCount)
          }
        }
        return
      }
      setBotTurnSecondsLeft(remaining)
    }, 1000)

    return () => {
      window.clearTimeout(syncTimer)
      window.clearInterval(interval)
    }
  }, [dealPhase, turnSeat, roundSummary, undoFlight, playingFlight, turnDurationSec])

  const selectedTile = playerHand.find((t) => t.id === selectedTileId) ?? null
  const validDropSides = useMemo(
    () =>
      dealPhase === 'ready' &&
      selectedTile &&
      turnSeat === 0 &&
      !roundSummary &&
      undoFlight === null &&
      playingFlight === null
        ? getPlayableSides(selectedTile, leftEnd, rightEnd)
        : [],
    [
      dealPhase,
      selectedTile,
      turnSeat,
      roundSummary,
      undoFlight,
      playingFlight,
      leftEnd,
      rightEnd,
    ],
  )

  const suggestedHintTileId = useMemo(() => {
    if (!botHintMode || dealPhase !== 'ready' || turnSeat !== 0 || roundSummary) {
      return null
    }
    const action = chooseBotAction(
      'very-hard',
      playerHand,
      leftEnd,
      rightEnd,
      bazaar.length,
      opponentHand.length,
      {
        variant: dominoVariant,
        rootTile,
        leftArm,
        rightArm,
      },
    )
    return action.type === 'play' ? action.tile.id : null
  }, [
    botHintMode,
    dealPhase,
    turnSeat,
    roundSummary,
    playerHand,
    opponentHand.length,
    leftEnd,
    rightEnd,
    bazaar.length,
    dominoVariant,
    rootTile,
    leftArm,
    rightArm,
  ])

  const statusBanner =
    dealPhase === 'shuffling'
      ? t('shuffling_tiles')
      : dealPhase === 'dealing'
        ? t('dealing_tiles')
        : undoFlight
          ? t('undoing_tile')
          : roundSummary
            ? t('round_over')
            : visualTurnSeat !== 0
              ? `${seatLabels[visualTurnSeat]?.name ?? 'Bot'} ${t('thinking_suffix')}`
              : playingFlight
                ? `${seatLabels[0]?.name ?? 'Siz'}...`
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
    const win = window as { __dominoMatchGuardActive?: boolean }
    win.__dominoMatchGuardActive = true

    if (!hasPushedBotHistoryRef.current) {
      window.history.pushState({ dominoBotGuard: true }, '')
      hasPushedBotHistoryRef.current = true
    }

    const handlePopState = () => {
      if (botMatchOverRef.current) {
        win.__dominoMatchGuardActive = false
        hasPushedBotHistoryRef.current = false
        clearSavedBotMatch()
        setScreen('home')
        return
      }
      window.history.pushState({ dominoBotGuard: true }, '')
      setShowExitConfirm((prev) => !prev)
    }

    window.addEventListener('popstate', handlePopState)
    return () => {
      win.__dominoMatchGuardActive = false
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

  const botSeats = useMemo(
    () => seatLabels.filter((s) => s.seat > 0),
    [seatLabels],
  )

  return (
    <div
      className={`fixed inset-0 h-full overflow-hidden bg-gradient-to-b ${tableGradient} flex flex-col justify-between px-2.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-3.5 select-none`}
    >
      {/* Yuxarı Panel */}
      <div
        className={
          isCenteredClockLayout
            ? 'relative flex items-center justify-center max-w-4xl w-full mx-auto h-13 shrink-0'
            : 'grid grid-cols-[1fr_auto_1fr] items-center gap-2 max-w-4xl w-full mx-auto h-13 shrink-0'
        }
      >
        <button
          type="button"
          onClick={requestLeaveBotMatch}
          aria-label={t('back_home')}
          className={
            isCenteredClockLayout
              ? 'absolute left-0 z-10 flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-[11px] sm:text-xs font-bold cursor-pointer'
              : 'justify-self-start flex items-center gap-1 px-3 py-2 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-xs font-bold cursor-pointer'
          }
        >
          <ArrowLeft className="w-4 h-4 text-amber-300" />
          <span>Çıx</span>
        </button>

        <div
          className={
            isCenteredClockLayout
              ? 'grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:gap-3 px-2.5 sm:px-3.5 py-1 rounded-full bg-black/45 border border-amber-400/30 shadow-[0_4px_16px_rgba(0,0,0,0.3)] max-w-[calc(100%-7.25rem)] sm:max-w-none'
              : 'justify-self-center flex items-center gap-2 sm:gap-2.5 px-3 sm:px-3.5 py-1 rounded-full bg-black/45 border border-amber-400/30 shadow-[0_4px_16px_rgba(0,0,0,0.3)]'
          }
        >
          <div
            className={`text-center min-w-[34px] ${
              isCenteredClockLayout ? 'sm:min-w-[48px] justify-self-center max-w-full' : ''
            }`}
          >
            <div
              className={`text-[9.5px] sm:text-[10px] font-bold leading-tight truncate ${
                dealPhase === 'ready' && visualTurnSeat === 0 && !roundSummary
                  ? PLAYER_TONE_STYLES.emerald.nameActiveClass
                  : PLAYER_TONE_STYLES.emerald.nameIdleClass
              }`}
            >
              {isTeam2v2 ? 'BİZ (2×2)' : 'SİZ'}
            </div>
            <div className="text-sm font-black text-white leading-tight">
              <AnimatedScoreValue
                value={
                  roundSummary && showSummaryModal
                    ? roundSummary.winner === 'player'
                      ? Math.max(0, playerScore - roundSummary.pointsAwarded)
                      : playerScore
                    : playerScore
                }
                showBadge={false}
                highlightColor="#34d399"
              />
            </div>
          </div>

          <div
            className={`relative w-11 h-11 sm:w-12 sm:h-12 shrink-0 flex items-center justify-center ${
              isCenteredClockLayout ? 'justify-self-center' : ''
            }`}
          >
            <svg className="w-11 h-11 sm:w-12 sm:h-12 -rotate-90" viewBox="0 0 48 48" aria-hidden="true">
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
                  dealPhase === 'ready' && !roundSummary && botTurnSecondsLeft <= 7
                    ? '#f43f5e'
                    : PLAYER_TONE_STYLES[visualTurnTone].svgStrokeHex
                }
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={125.66}
                strokeDashoffset={
                  125.66 *
                  (1 -
                    (dealPhase === 'ready' && !roundSummary
                      ? Math.max(0, Math.min(1, botTurnSecondsLeft / turnDurationSec))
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

          {isCenteredClockLayout ? (
            <div className="text-center min-w-[34px] sm:min-w-[48px] justify-self-center max-w-full">
              {(() => {
                const oppLabelTone = isTeam2v2
                  ? PLAYER_TONE_STYLES.rose
                  : PLAYER_TONE_STYLES.amber
                const isOppLabelActive =
                  dealPhase === 'ready' && visualTurnSeat !== 0 && !roundSummary
                return (
                  <div
                    className={`text-[9.5px] sm:text-[10px] font-bold leading-tight truncate transition-colors ${
                      isOppLabelActive
                        ? oppLabelTone.nameActiveClass
                        : oppLabelTone.nameIdleClass
                    }`}
                  >
                    {isTeam2v2 ? 'RƏQİB KOM.' : 'RƏQİB'}
                  </div>
                )
              })()}
              <div className="text-sm font-black text-white leading-tight">
                <AnimatedScoreValue
                  value={
                    roundSummary && showSummaryModal
                      ? roundSummary.winner === 'opponent'
                        ? Math.max(0, opponentScore - roundSummary.pointsAwarded)
                        : opponentScore
                      : opponentScore
                  }
                  showBadge={false}
                  highlightColor="#fb7185"
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {botSeats.map((b) => {
                const bTone = PLAYER_TONE_STYLES[getSeatTone(b.seat)]
                const isBotScoreActive =
                  dealPhase === 'ready' && visualTurnSeat === b.seat && !roundSummary
                return (
                  <div key={b.seat} className="text-center min-w-[26px]">
                    <div
                      className={`text-[9px] font-bold leading-tight transition-colors ${
                        isBotScoreActive ? bTone.nameActiveClass : bTone.nameIdleClass
                      }`}
                    >
                      {b.short}
                    </div>
                    <div className="text-xs font-black text-white leading-tight tabular-nums">
                      {scores[b.seat] ?? 0}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div
          className={
            isCenteredClockLayout
              ? 'absolute right-0 z-10 flex items-center gap-1.5 shrink-0'
              : 'justify-self-end flex items-center gap-1.5 shrink-0'
          }
        >
          <button
            type="button"
            aria-label={t('sound_fx')}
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

      {/* RƏQİB / ORTAQ PANELİ (2 nəfər vs 3 / 4 nəfər / Para 2×2) */}
      {playerCount === 2 ? (
        <div className="max-w-4xl w-full mx-auto mt-1.5 flex flex-col items-center relative shrink-0">
          <div className="absolute -bottom-9 z-40 pointer-events-none">
            <OpponentReactionBubble
              emojiId={botReaction?.id ?? null}
              reactionKey={botReaction?.key ?? null}
              senderLabel={botReaction?.sender ?? 'BOT'}
            />
          </div>

          <div
            data-opp-seat="1"
            className={`w-full flex items-center justify-between gap-2 h-10 shrink-0 mb-1.5 px-2 rounded-2xl border transition-colors ${
              dealPhase === 'ready' && turnSeat === 1 && !roundSummary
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
                  dealPhase === 'ready' && turnSeat === 1 && !roundSummary
                    ? 'bg-amber-400/20 border-amber-400/50 text-amber-200 animate-pulse'
                    : 'bg-black/35 border-white/10 text-emerald-100/80'
                }`}
              >
                {dealPhase === 'ready' && turnSeat === 1 && !roundSummary
                  ? 'Düşünür...'
                  : `${variantCfg.shortLabel} • ${variantCfg.targetScore}`}
              </span>
            </div>
          </div>

          <div
            data-opp-hand="true"
            className="flex justify-start sm:justify-center items-center gap-1.5 max-w-full min-h-[76px] py-1 px-2 shrink-0 overflow-x-auto no-scrollbar"
          >
            {opponentHand.map((tile) => (
              <motion.div
                key={tile.id}
                data-tile-id={tile.id}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{
                  opacity: 1,
                  scale: roundSummary ? 1.04 : 1,
                }}
                transition={{ duration: 0.18 }}
                className={`shrink-0 ${
                  roundSummary ? 'ring-2 ring-rose-400/80 rounded-lg shadow-lg' : ''
                }`}
              >
                <DominoTile
                  top={tile.a}
                  bottom={tile.b}
                  theme={tileTheme}
                  size="sm"
                  faceDown={
                    !roundSummary &&
                    !(_isAdminMatchUser && _adminPrivs.xrayOpponentTiles)
                  }
                />
              </motion.div>
            ))}
          </div>
        </div>
      ) : (
        <div className="max-w-4xl w-full mx-auto mt-1.5 relative shrink-0">
          <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 z-40 pointer-events-none">
            <OpponentReactionBubble
              emojiId={botReaction?.id ?? null}
              reactionKey={botReaction?.key ?? null}
              senderLabel={botReaction?.sender ?? 'BOT'}
            />
          </div>

          <div
            className={`grid ${
              playerCount === 3 ? 'grid-cols-2' : 'grid-cols-3'
            } gap-2`}
          >
            {botSeats.map((b) => {
              const bHand = hands[b.seat] ?? []
              const bTone = PLAYER_TONE_STYLES[getSeatTone(b.seat)]
              const isThinking =
                dealPhase === 'ready' && visualTurnSeat === b.seat && !roundSummary
              const isFlyingNow = playingFlight?.seat === b.seat
              return (
                <div
                  key={b.seat}
                  data-opp-seat={b.seat}
                  className={`rounded-2xl px-2.5 py-2 border transition-all duration-200 ${
                    isThinking
                      ? bTone.cardActiveClass
                      : b.isPartner
                        ? 'bg-emerald-950/55 border-emerald-400/35'
                        : 'bg-black/30 border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                          isThinking
                            ? bTone.avatarActiveClass
                            : b.isPartner
                              ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-300'
                              : 'bg-black/35 border-white/15 text-white/70'
                        }`}
                      >
                        {b.isPartner ? (
                          <Users className="w-3.5 h-3.5" />
                        ) : (
                          <Bot className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div
                          className={`text-[11px] font-black truncate transition-colors ${
                            isThinking ? bTone.nameActiveClass : bTone.nameIdleClass
                          }`}
                        >
                          {b.name}
                        </div>
                        <div className="text-[10px] font-bold text-amber-300/90">
                          {bHand.length} daş
                          {roundSummary && bHand.length > 0
                            ? ` • ${calculateHandPips(bHand)} xal`
                            : ''}
                        </div>
                      </div>
                    </div>

                    {isThinking ? (
                      <span
                        className={`px-1.5 py-0.5 rounded-md border text-[9px] font-black animate-pulse shrink-0 ${bTone.badgeActiveClass}`}
                      >
                        {isFlyingNow ? 'Oynayır...' : 'Gediş...'}
                      </span>
                    ) : b.isPartner ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-black text-emerald-300 shrink-0">
                        Ortaq
                      </span>
                    ) : null}
                  </div>

                  {/* Mini daşlar zolağı */}
                  <div
                    data-opp-hand="true"
                    className="mt-1.5 flex items-center justify-center gap-0.5 min-h-[22px] overflow-x-auto no-scrollbar"
                  >
                    {bHand.map((tile) =>
                      roundSummary ||
                      (_isAdminMatchUser && _adminPrivs.xrayOpponentTiles) ? (
                        <span
                          key={tile.id}
                          data-tile-id={tile.id}
                          className="shrink-0 px-1 py-0.5 rounded bg-white/95 text-[#052219] text-[9px] font-black leading-none border border-amber-400/60"
                        >
                          {tile.a}|{tile.b}
                        </span>
                      ) : (
                        <span
                          key={tile.id}
                          data-tile-id={tile.id}
                          className="shrink-0 w-2.5 h-4 rounded-[3px] bg-gradient-to-b from-amber-100 to-amber-300/90 border border-amber-500/50 shadow-xs"
                        />
                      ),
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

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
          latestTileOrigin={latestTileOrigin}
          latestTileTone={latestTileTone}
          onTileFlightComplete={handleTileFlightComplete}
          winningTileId={
            roundSummary?.reason === 'domino' && roundSummary.winner !== 'draw'
              ? latestTileId
              : null
          }
          winningFrom={
            roundSummary?.reason === 'domino' && roundSummary.winner !== 'draw'
              ? roundSummary.winner
              : null
          }
          tileTheme={tileTheme}
          tableBorderClass={tableBorder}
          validDropSides={validDropSides}
          onSelectDropSide={(side) => executeMove(0, selectedTile!, side)}
          statusBanner={statusBanner}
          isPlayerTurn={
            dealPhase === 'ready' &&
            turnSeat === 0 &&
            !roundSummary &&
            undoFlight === null &&
            playingFlight === null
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
                          theme={tileTheme}
                          size="sm"
                          faceDown
                        />
                      </motion.div>
                    )
                  })}

                {dealPhase === 'dealing' && flyingTarget && flyingTarget.to !== 'bazaar' && (
                  <motion.div
                    key={flyingTarget.id}
                    initial={{ x: 0, y: 0, scale: 1, opacity: 1, rotate: 0 }}
                    animate={(() => {
                      if (flyingTarget.to === 'player' || flyingTarget.seat === 0) {
                        return { x: -14, y: 165, scale: 0.78, opacity: 0.15, rotate: -12 }
                      }
                      const seat = flyingTarget.seat ?? 1
                      if (playerCount === 3) {
                        return seat === 1
                          ? { x: -105, y: -155, scale: 0.72, opacity: 0.15, rotate: -14 }
                          : { x: 105, y: -155, scale: 0.72, opacity: 0.15, rotate: 14 }
                      }
                      if (playerCount === 4) {
                        if (seat === 1) {
                          return { x: -120, y: -155, scale: 0.7, opacity: 0.15, rotate: -16 }
                        }
                        if (seat === 2) {
                          return { x: 0, y: -165, scale: 0.72, opacity: 0.15, rotate: 4 }
                        }
                        return { x: 120, y: -155, scale: 0.7, opacity: 0.15, rotate: 16 }
                      }
                      return { x: 14, y: -165, scale: 0.78, opacity: 0.15, rotate: 12 }
                    })()}
                    transition={{ duration: 0.13, ease: 'easeOut' }}
                    className="absolute z-20"
                  >
                    <DominoTile
                      top={0}
                      bottom={0}
                      theme={tileTheme}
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
                theme={tileTheme}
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
              theme={tileTheme}
              size="md"
            />
          </motion.div>
        </div>
      )}

      {/* Oyunçunun Əli + Geri Al + Emoji + Bazar Paneli */}
      <div className="max-w-4xl w-full mx-auto shrink-0">
        <div
          className={`flex items-center justify-between gap-2 h-10 shrink-0 mb-1.5 px-2 rounded-2xl border transition-colors ${
            dealPhase === 'ready' && visualTurnSeat === 0 && !roundSummary
              ? 'bg-emerald-500/12 border-emerald-400/55 shadow-[0_0_12px_rgba(52,211,153,0.2)]'
              : 'bg-black/25 border-white/10'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <PlayerAvatar
              size="xs"
              username={user?.username ?? 'DP'}
              avatarId={user?.avatarId}
              avatarUrl={user?.avatarUrl}
              frameId={user?.frameId}
            />
            <div className="min-w-0">
              <div
                className={`text-xs font-bold truncate transition-colors ${
                  dealPhase === 'ready' && visualTurnSeat === 0 && !roundSummary
                    ? PLAYER_TONE_STYLES.emerald.nameActiveClass
                    : PLAYER_TONE_STYLES.emerald.nameIdleClass
                }`}
              >
                {user?.username}
                {isTeam2v2 ? ' • Komanda A' : ''}
              </div>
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
              turnSeat === 0 &&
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
                    <strong className="text-amber-300">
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
          className={`flex items-end ${
            playerHand.length <= 7 ? 'justify-start sm:justify-center' : 'justify-start'
          } gap-2 sm:gap-2.5 px-3 pb-1 pt-4 overflow-x-auto h-[112px] shrink-0 w-full`}
        >
          {playerHand.map((tile) => {
            const mandatoryOpeningId =
              rootTile === null ? getMandatoryOpeningTileId(playerHand) : null
            const isOpeningTurn =
              dealPhase === 'ready' &&
              turnSeat === 0 &&
              !roundSummary &&
              undoFlight === null &&
              rootTile === null &&
              mandatoryOpeningId !== null
            const playable =
              dealPhase === 'ready' &&
              turnSeat === 0 &&
              !roundSummary &&
              undoFlight === null &&
              canPlayTile(tile, leftEnd, rightEnd) &&
              (!isOpeningTurn || tile.id === mandatoryOpeningId)
            const dimmed = isOpeningTurn && tile.id !== mandatoryOpeningId
            const isReturning = returningTileId === tile.id
            const isJustDrawn = justDrawnTileId === tile.id
            const isSuggested = suggestedHintTileId === tile.id

            return (
              <motion.div
                key={tile.id}
                data-hand-tile="true"
                data-tile-id={tile.id}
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
                    : isSuggested
                      ? 'shrink-0 rounded-xl ring-2 ring-emerald-300/90 shadow-[0_0_14px_rgba(52,211,153,0.5)]'
                      : 'shrink-0'
                }
              >
                <DominoTile
                  top={tile.a}
                  bottom={tile.b}
                  theme={tileTheme}
                  size="md"
                  playable={playable}
                  dimmed={dimmed}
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

      {/* Oyun Bağlananda Bütün Oyunçuların Daşları */}
      {roundSummary?.reason === 'blocked' && !showSummaryModal && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-3">
          <motion.div
            initial={{ scale: 0.85, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className="w-full max-w-md rounded-3xl bg-[#072e23]/95 border-2 border-amber-400/70 p-4 text-center shadow-[0_0_45px_rgba(0,0,0,0.75)] backdrop-blur-md space-y-2.5 max-h-[85dvh] overflow-y-auto"
          >
            <div className="inline-block px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/50 text-xs font-black text-amber-300 tracking-wide">
              OYUN BAĞLANDI — DAŞLAR AÇILIR
            </div>

            {(roundSummary.allHands ?? []).map((entry) => {
              const eTone = PLAYER_TONE_STYLES[getSeatTone(entry.seat)]
              return (
              <div
                key={`blk-seat-${entry.seat}`}
                className={`rounded-2xl bg-[#041c15] border p-2.5 ${
                  entry.seat === 0 || entry.isPartner
                    ? 'border-emerald-400/35'
                    : 'border-white/15'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-extrabold mb-1.5 px-1">
                  <span className={eTone.nameActiveClass}>
                    {entry.name}
                  </span>
                  <span className="px-2 py-0.5 rounded-lg bg-white/10 text-amber-200">
                    Cəmi: {entry.pips} xal
                  </span>
                </div>
                <div className="flex flex-wrap justify-center gap-1.5">
                  {entry.tiles.length > 0 ? (
                    entry.tiles.map((tile, idx) => (
                      <div
                        key={`blk-${entry.seat}-${tile.id}-${idx}`}
                        className="flex flex-col items-center gap-0.5"
                      >
                        <DominoTile
                          top={tile.a}
                          bottom={tile.b}
                          theme={tileTheme}
                          size="sm"
                        />
                        <span className="text-[10px] font-bold text-white/80">
                          {tile.a + tile.b}
                        </span>
                      </div>
                    ))
                  ) : (
                    <span className="text-xs text-emerald-200/60">
                      Daş qalmayıb (0 xal)
                    </span>
                  )}
                </div>
              </div>
              )
            })}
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
              {roundSummary.winnerLabel
                ? roundSummary.winnerLabel
                : roundSummary.winner === 'player'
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

            {playerCount === 2 &&
              roundSummary.reason === 'domino' &&
              roundSummary.winner !== 'draw' &&
              loserRemainingTiles.length > 0 && (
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
                          theme={tileTheme}
                          size="sm"
                        />
                        <span className="text-[10px] font-bold text-emerald-200/80">
                          {tile.a + tile.b}
                        </span>
                      </motion.div>
                    ))}
                  </div>
                </div>
              )}

            {playerCount > 2 && roundSummary.allHands && (
              <div className="mt-3.5 rounded-2xl bg-[#052219] border border-amber-400/25 p-3 space-y-2 text-left">
                {roundSummary.allHands.map((entry) => {
                  const eTone = PLAYER_TONE_STYLES[getSeatTone(entry.seat)]
                  return (
                  <div
                    key={`sum-seat-${entry.seat}`}
                    className="flex items-center justify-between text-xs border-b border-white/10 pb-1.5 last:border-b-0 last:pb-0"
                  >
                    <span className={`font-extrabold ${eTone.nameActiveClass}`}>
                      {entry.name}
                    </span>
                    <span className="font-bold text-amber-200">
                      {entry.tiles.length} {t('tiles_unit')} ({entry.pips} {t('pts')})
                    </span>
                  </div>
                  )
                })}
              </div>
            )}

            {playerCount === 2 && roundSummary.reason === 'blocked' && (
              <div className="mt-3.5 rounded-2xl bg-[#052219] border border-amber-400/25 p-3 space-y-3">
                <div>
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-rose-300 mb-1.5">
                    <span>Rəqibin daşları:</span>
                    <span>Cəmi: {roundSummary.opponentRemainingPips} xal</span>
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {oppLeftTiles.map((tile, idx) => (
                      <div key={`opp-${tile.id}-${idx}`} className="flex flex-col items-center gap-0.5">
                        <DominoTile top={tile.a} bottom={tile.b} theme={tileTheme} size="sm" />
                        <span className="text-[10px] font-bold text-rose-200/80">{tile.a + tile.b}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-white/10">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-emerald-300 mb-1.5">
                    <span>Sizin daşlarınız:</span>
                    <span>Cəmi: {roundSummary.playerRemainingPips} xal</span>
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {playerLeftTiles.map((tile, idx) => (
                      <div key={`plr-${tile.id}-${idx}`} className="flex flex-col items-center gap-0.5">
                        <DominoTile top={tile.a} bottom={tile.b} theme={tileTheme} size="sm" />
                        <span className="text-[10px] font-bold text-emerald-200/80">{tile.a + tile.b}</span>
                      </div>
                    ))}
                  </div>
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
              {playerCount === 2 || isTeam2v2 ? (
                <div className="pt-1.5 border-t border-emerald-500/20 flex justify-between text-sm font-black">
                  <span className="text-emerald-300 inline-flex items-center gap-1">
                    {isTeam2v2 ? 'BİZ:' : 'SİZ:'} {playerScore}
                  </span>
                  <span className="text-rose-300 inline-flex items-center gap-1">
                    {isTeam2v2 ? 'RƏQİB:' : 'BOT:'} {opponentScore}
                  </span>
                </div>
              ) : (
                <div className="pt-1.5 border-t border-emerald-500/20 grid grid-cols-2 gap-1.5 text-xs font-black">
                  {seatLabels.map((s) => {
                    const sTone = PLAYER_TONE_STYLES[getSeatTone(s.seat)]
                    return (
                    <div
                      key={`sc-${s.seat}`}
                      className={`flex justify-between px-2 py-1 rounded-lg bg-black/30 ${sTone.nameActiveClass}`}
                    >
                      <span>{s.short}:</span>
                      <span>{scores[s.seat] ?? 0}</span>
                    </div>
                    )
                  })}
                </div>
              )}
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
                  if (typeof window !== 'undefined') {
                    ;(window as { __dominoMatchGuardActive?: boolean }).__dominoMatchGuardActive = false
                    hasPushedBotHistoryRef.current = false
                    window.history.replaceState({ dominoScreen: 'home' }, '')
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

      {/* Admin Live Match God-Mode Trigger */}
      {_isAdminMatchUser && _adminPrivs.godModeOverlay && (
        <button
          type="button"
          onClick={() => _setAdminGodOpen(true)}
          title="Admin Canlı Oyun Müdaxiləsi"
          className="fixed bottom-24 right-3 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 text-[#041d15] text-[11px] font-black shadow-[0_8px_22px_rgba(251,191,36,0.45)] border border-white/40 active:scale-95 cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span>Admin</span>
        </button>
      )}

      {/* Admin Live Match Intervention Modal */}
      {_isAdminMatchUser && _adminGodOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={() => _setAdminGodOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl bg-gradient-to-b from-[#132a24] to-[#061310] border border-amber-400/60 p-4 text-white shadow-[0_24px_60px_rgba(0,0,0,0.9)] space-y-3"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-400/20 border border-amber-400/50 text-amber-300 flex items-center justify-center">
                  <Crown className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-amber-300">Admin Canlı Müdaxilə</h3>
                  <p className="text-[11px] text-white/70">
                    Xal, daşlar və gedişə birbaşa nəzarət
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => _setAdminGodOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="rounded-2xl bg-black/40 border border-amber-400/25 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-amber-300 uppercase">Sənin Xalın</span>
                  <span className="text-sm font-black text-white">{playerScore}</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[-25, -10, 10, 25, 50].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setPlayerScore((prev) => Math.max(0, prev + d))}
                      className="py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/30 border border-amber-400/35 text-[11px] font-black text-amber-200 cursor-pointer"
                    >
                      {d > 0 ? `+${d}` : d}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    value={_customPlayerPtsInput}
                    onChange={(e) => _setCustomPlayerPtsInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs font-bold text-white"
                    placeholder="Dəqiq xal"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = Number(_customPlayerPtsInput)
                      if (!Number.isNaN(val)) setPlayerScore(Math.max(0, Math.round(val)))
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#041d15] text-[11px] font-black shrink-0 cursor-pointer"
                  >
                    Təyin et
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-black/40 border border-rose-400/25 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-rose-300 uppercase">Rəqibin Xalı</span>
                  <span className="text-sm font-black text-white">{opponentScore}</span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[-25, -10, 10, 25].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setOpponentScore((prev) => Math.max(0, prev + d))}
                      className="py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/35 text-[11px] font-black text-rose-200 cursor-pointer"
                    >
                      {d > 0 ? `+${d}` : d}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setOpponentScore(0)}
                    className="py-1.5 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/45 text-[11px] font-black text-white cursor-pointer"
                  >
                    0 et
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="number"
                    value={_customBotPtsInput}
                    onChange={(e) => _setCustomBotPtsInput(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs font-bold text-white"
                    placeholder="Rəqib xalı"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = Number(_customBotPtsInput)
                      if (!Number.isNaN(val)) setOpponentScore(Math.max(0, Math.round(val)))
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-400 text-[#190408] text-[11px] font-black shrink-0 cursor-pointer"
                  >
                    Təyin et
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-black/40 border border-emerald-400/25 p-3 space-y-2">
                <span className="text-[11px] font-black text-emerald-300 uppercase block">
                  Gediş və Matç Müdaxiləsi
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTurnSeat(0)
                      _setAdminGodOpen(false)
                    }}
                    className="py-2 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-[11px] font-black text-emerald-100 cursor-pointer"
                  >
                    Gedişi Mənə Keçir
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHands((prev) => prev.map((h, i) => (i === 0 ? h : [])))
                      _setAdminGodOpen(false)
                    }}
                    className="py-2 px-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[11px] font-black text-sky-100 cursor-pointer"
                  >
                    Rəqib Daşlarını Sıfırla
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      finishRound(0, 'domino', hands.map((h, i) => (i === 0 ? [] : h)), scores)
                      _setAdminGodOpen(false)
                    }}
                    className="col-span-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-[#041d15] text-xs font-black shadow cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Trophy className="w-4 h-4" />
                    <span>Əli Bitir və Raundu Qazan</span>
                  </button>
                </div>
              </div>

              {_adminPrivs.xrayOpponentTiles && (
                <div className="rounded-2xl bg-black/40 border border-sky-400/30 p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-sky-300 uppercase">
                      Bazardakı Daşlar ({bazaar.length}) — Götürmək üçün toxun
                    </span>
                  </div>
                  {bazaar.length === 0 ? (
                    <div className="text-[11px] text-white/60">Bazar boşdur.</div>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {bazaar.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setBazaar((prev) => prev.filter((x) => x.id !== t.id))
                            setBazaarSlots((prev) =>
                              prev.map((x) => (x?.id === t.id ? null : x)),
                            )
                            setHands((prev) =>
                              prev.map((h, i) => (i === 0 ? [...h, t] : h)),
                            )
                          }}
                          className="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/40 border border-sky-400/45 text-xs font-black text-sky-100 cursor-pointer"
                        >
                          +[{t.a}|{t.b}]
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="rounded-2xl bg-black/40 border border-amber-400/20 p-3 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold text-white/60 uppercase">Qəpik Balansı</div>
                  <div className="text-sm font-black text-amber-300">
                    {_adminGodStore.economy.coins.toLocaleString()} Qəpik
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => _adminGodStore.adminAdjustCoins(-500)}
                    className="px-2.5 py-1.5 rounded-xl bg-white/10 text-xs font-black text-white cursor-pointer"
                  >
                    -500
                  </button>
                  <button
                    type="button"
                    onClick={() => _adminGodStore.adminAdjustCoins(1000)}
                    className="px-2.5 py-1.5 rounded-xl bg-amber-400 text-[#041d15] text-xs font-black cursor-pointer"
                  >
                    +1,000
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}