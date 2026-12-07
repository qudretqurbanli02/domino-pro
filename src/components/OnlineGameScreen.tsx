import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Check,
  Copy,
  Layers,
  Loader2,
  SkipForward,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { supabase } from '../lib/supabase'
import {
  buildInitialOnlineGameState,
  closeRoom,
  fetchRoomById,
  pushGameState,
  type GameRoomRow,
  type OnlineGameState,
} from '../lib/multiplayerApi'
import { DominoTile } from './DominoTile'
import { GameBoard } from './GameBoard'
import {
  calculateHandPips,
  canPlayTile,
  getPlayableSides,
  hasAnyLegalMove,
} from '../engine/dominoEngine'
import {
  playDrawSound,
  playInvalidSound,
  playTilePlaceSound,
  playWinSound,
} from '../utils/sound'
import type { BoardSide, DominoTileData } from '../types/domino'

interface OnlineGameScreenProps {
  roomId: string
  tableGradient: string
  tableBorder: string
}

const TARGET_MATCH_SCORE = 101

const SHUFFLE_OFFSETS = [
  { x: [-58, 46, -24, 0], y: [-22, 18, -10, 0], r: [-18, 14, -8, 0] },
  { x: [54, -42, 20, 0], y: [20, -16, 12, 0], r: [16, -20, 9, 0] },
  { x: [-36, 62, -18, 0], y: [24, -20, 8, 0], r: [-12, 22, -6, 0] },
  { x: [42, -56, 26, 0], y: [-26, 14, -12, 0], r: [20, -15, 10, 0] },
  { x: [-64, 34, -28, 0], y: [12, -24, 14, 0], r: [-24, 12, -10, 0] },
  { x: [60, -38, 22, 0], y: [-14, 22, -8, 0], r: [14, -22, 7, 0] },
  { x: [-28, 52, -16, 0], y: [-28, 16, -14, 0], r: [-16, 18, -9, 0] },
  { x: [32, -48, 18, 0], y: [26, -18, 10, 0], r: [22, -14, 8, 0] },
  { x: [-48, 40, -20, 0], y: [16, -22, 12, 0], r: [-20, 16, -7, 0] },
  { x: [46, -44, 16, 0], y: [-18, 20, -10, 0], r: [18, -18, 6, 0] },
  { x: [-22, 36, -12, 0], y: [22, -12, 6, 0], r: [-10, 14, -5, 0] },
  { x: [26, -34, 14, 0], y: [-20, 12, -6, 0], r: [12, -16, 5, 0] },
]

export function OnlineGameScreen({
  roomId,
  tableGradient,
  tableBorder,
}: OnlineGameScreenProps) {
  const { t } = useTranslation()
  const {
    user,
    tileTheme,
    soundEnabled,
    setScreen,
    setActiveRoomId,
    toggleSound,
    recordMatchResult,
  } = useAppStore()

  const [room, setRoom] = useState<GameRoomRow | null>(null)
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)
  const recordedMatchRef = useRef(false)

  // Intro Shuffle & Alternating Deal Animation State
  const [dealPhase, setDealPhase] = useState<'shuffling' | 'dealing' | 'ready'>('ready')
  const [visibleMyCount, setVisibleMyCount] = useState(7)
  const [visibleOppCount, setVisibleOppCount] = useState(7)
  const [flyingTarget, setFlyingTarget] = useState<{
    id: number
    to: 'player' | 'opponent'
  } | null>(null)
  const [undealtCount, setUndealtCount] = useState(14)

  const animatedRoundRef = useRef<number | null>(null)
  const shuffleTimerRef = useRef<number | null>(null)
  const dealIntervalRef = useRef<number | null>(null)

  const clearIntroTimers = useCallback(() => {
    if (shuffleTimerRef.current) {
      window.clearTimeout(shuffleTimerRef.current)
      shuffleTimerRef.current = null
    }
    if (dealIntervalRef.current) {
      window.clearInterval(dealIntervalRef.current)
      dealIntervalRef.current = null
    }
  }, [])

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev))
    }, 2200)
  }, [])

  const applyRoomUpdate = useCallback(
    (incoming: GameRoomRow) => {
      setRoom((prev) => {
        if (
          prev?.game_state?.latestTileId !==
            incoming.game_state?.latestTileId &&
          incoming.game_state?.latestTileId
        ) {
          playTilePlaceSound(soundEnabled)
        }
        return incoming
      })
    },
    [soundEnabled],
  )

  useEffect(() => {
    let active = true

    const initLoad = async () => {
      const initial = await fetchRoomById(roomId)
      if (active && initial) setRoom(initial)
    }
    void initLoad()

    const channel = supabase
      ? supabase
          .channel(`room-${roomId}`)
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'game_rooms',
              filter: `id=eq.${roomId}`,
            },
            (payload) => {
              if (active && payload.new) {
                applyRoomUpdate(payload.new as GameRoomRow)
              }
            },
          )
          .subscribe()
      : null

    // Mobil şəbəkə kəsintilərinə qarşı 2.5 saniyəlik ehtiyat sinxronizasiya
    const poll = setInterval(async () => {
      const latest = await fetchRoomById(roomId)
      if (active && latest) applyRoomUpdate(latest)
    }, 2500)

    return () => {
      active = false
      clearInterval(poll)
      clearIntroTimers()
      if (channel && supabase) {
        void supabase.removeChannel(channel)
      }
    }
  }, [roomId, applyRoomUpdate, clearIntroTimers])

  const isHost = room?.host_id === user?.id
  const myRole: 'host' | 'guest' = isHost ? 'host' : 'guest'
  const oppRole: 'host' | 'guest' = isHost ? 'guest' : 'host'
  const gs = room?.game_state ?? null

  // Yeni raund başlayanda daşların qarışma və növbə ilə paylanma animasiyası
  useEffect(() => {
    if (!room || room.status !== 'playing' || !gs) return
    if (animatedRoundRef.current === gs.roundNumber) return

    animatedRoundRef.current = gs.roundNumber
    clearIntroTimers()

    if (gs.rootTile !== null) {
      setDealPhase('ready')
      return
    }

    const myTotal = isHost ? gs.hostHand.length : gs.guestHand.length
    const oppTotal = isHost ? gs.guestHand.length : gs.hostHand.length
    const totalToDeal = myTotal + oppTotal

    setVisibleMyCount(0)
    setVisibleOppCount(0)
    setUndealtCount(totalToDeal)
    setFlyingTarget(null)
    setDealPhase('shuffling')

    shuffleTimerRef.current = window.setTimeout(() => {
      setDealPhase('dealing')
      let step = 0
      let curMy = 0
      let curOpp = 0

      dealIntervalRef.current = window.setInterval(() => {
        if (step >= totalToDeal) {
          if (dealIntervalRef.current) {
            window.clearInterval(dealIntervalRef.current)
            dealIntervalRef.current = null
          }
          setFlyingTarget(null)
          setDealPhase('ready')
          return
        }

        playDrawSound(soundEnabled)
        setUndealtCount(totalToDeal - step - 1)

        if ((step % 2 === 0 && curMy < myTotal) || curOpp >= oppTotal) {
          curMy += 1
          setVisibleMyCount(curMy)
          setFlyingTarget({ id: step, to: 'player' })
        } else {
          curOpp += 1
          setVisibleOppCount(curOpp)
          setFlyingTarget({ id: step, to: 'opponent' })
        }

        step += 1
      }, 95)
    }, 1250)
  }, [room, gs, isHost, soundEnabled, clearIntroTimers])

  // Rəqib ilk gedişi animasiya bitməzdən əvvəl edərsə dərhal masanı aç
  useEffect(() => {
    if (gs && gs.rootTile !== null && dealPhase !== 'ready') {
      clearIntroTimers()
      setFlyingTarget(null)
      setDealPhase('ready')
    }
  }, [gs, dealPhase, clearIntroTimers])

  // Matç bitdikdə ELO xalını 1 dəfə yenilə
  useEffect(() => {
    if (!gs?.matchOver || recordedMatchRef.current) return
    recordedMatchRef.current = true

    const myFinalScore = isHost ? gs.hostScore : gs.guestScore
    const didIWin = myFinalScore >= TARGET_MATCH_SCORE
    if (didIWin) playWinSound(soundEnabled)
    void recordMatchResult(didIWin)
  }, [gs, isHost, soundEnabled, recordMatchResult])

  const handleLeaveRoom = async () => {
    if (room && room.status !== 'finished') {
      await closeRoom(room.id)
    }
    setActiveRoomId(null)
    setScreen('home')
  }

  const handleCopyCode = async () => {
    if (!room?.room_code) return
    await navigator.clipboard.writeText(room.room_code)
    setCopiedCode(true)
    setTimeout(() => setCopiedCode(false), 2000)
  }

  const myHand: DominoTileData[] = useMemo(() => {
    if (!gs) return []
    return isHost ? gs.hostHand : gs.guestHand
  }, [gs, isHost])

  const oppHandCount = useMemo(() => {
    if (!gs) return 0
    return isHost ? gs.guestHand.length : gs.hostHand.length
  }, [gs, isHost])

  const displayedMyHand = useMemo(
    () => (dealPhase === 'ready' ? myHand : myHand.slice(0, visibleMyCount)),
    [dealPhase, myHand, visibleMyCount],
  )
  const displayedOppCount =
    dealPhase === 'ready' ? oppHandCount : visibleOppCount
  const displayedBazaarCount =
    dealPhase === 'ready' && gs ? gs.bazaar.length : 0

  const isMyTurn =
    dealPhase === 'ready' &&
    gs?.turn === myRole &&
    !gs?.roundSummary &&
    !gs?.matchOver

  const finalizeRoundState = (
    baseState: OnlineGameState,
    winner: 'host' | 'guest' | 'draw',
    reason: 'domino' | 'blocked',
  ): OnlineGameState => {
    const hPips = calculateHandPips(baseState.hostHand)
    const gPips = calculateHandPips(baseState.guestHand)
    const points =
      winner === 'host' ? gPips : winner === 'guest' ? hPips : 0

    const nextHostScore =
      winner === 'host' ? baseState.hostScore + points : baseState.hostScore
    const nextGuestScore =
      winner === 'guest' ? baseState.guestScore + points : baseState.guestScore

    const isMatchDone =
      nextHostScore >= TARGET_MATCH_SCORE ||
      nextGuestScore >= TARGET_MATCH_SCORE

    return {
      ...baseState,
      hostScore: nextHostScore,
      guestScore: nextGuestScore,
      matchOver: isMatchDone,
      roundSummary: {
        winner,
        reason,
        pointsAwarded: points,
        hostRemainingPips: hPips,
        guestRemainingPips: gPips,
      },
    }
  }

  const executeOnlineMove = async (tile: DominoTileData, side: BoardSide) => {
    if (!room || !gs || !isMyTurn) return

    playTilePlaceSound(soundEnabled)
    setSelectedTileId(null)

    let nextRoot = gs.rootTile
    let nextLeftArm = [...gs.leftArm]
    let nextRightArm = [...gs.rightArm]
    let nextLeftEnd = gs.leftEnd
    let nextRightEnd = gs.rightEnd

    if (nextRoot === null) {
      nextRoot = tile
      nextLeftEnd = tile.a
      nextRightEnd = tile.b
    } else if (side === 'left' && gs.leftEnd !== null) {
      const inward = tile.a === gs.leftEnd ? tile.a : tile.b
      const outward = tile.a === gs.leftEnd ? tile.b : tile.a
      nextLeftArm.push({ id: tile.id, inward, outward })
      nextLeftEnd = outward
    } else if (side === 'right' && gs.rightEnd !== null) {
      const inward = tile.a === gs.rightEnd ? tile.a : tile.b
      const outward = tile.a === gs.rightEnd ? tile.b : tile.a
      nextRightArm.push({ id: tile.id, inward, outward })
      nextRightEnd = outward
    }

    const updatedMyHand = myHand.filter((t) => t.id !== tile.id)
    const nextHostHand = isHost ? updatedMyHand : gs.hostHand
    const nextGuestHand = !isHost ? updatedMyHand : gs.guestHand

    let nextState: OnlineGameState = {
      ...gs,
      hostHand: nextHostHand,
      guestHand: nextGuestHand,
      rootTile: nextRoot,
      leftArm: nextLeftArm,
      rightArm: nextRightArm,
      leftEnd: nextLeftEnd,
      rightEnd: nextRightEnd,
      latestTileId: tile.id,
      turn: oppRole,
    }

    // Domino qələbəsi
    if (updatedMyHand.length === 0) {
      nextState = finalizeRoundState(
@'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Check,
  Copy,
  Layers,
  Loader2,
  SkipForward,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { supabase } from '../lib/supabase'
import {
  buildInitialOnlineGameState,
  closeRoom,
  fetchRoomById,
  pushGameState,
  type GameRoomRow,
  type OnlineGameState,
} from '../lib/multiplayerApi'
import { DominoTile } from './DominoTile'
import { GameBoard } from './GameBoard'
import {
  calculateHandPips,
  canPlayTile,
  getPlayableSides,
  hasAnyLegalMove,
} from '../engine/dominoEngine'
import {
  playDrawSound,
  playInvalidSound,
  playTilePlaceSound,
  playWinSound,
} from '../utils/sound'
import type { BoardSide, DominoTileData } from '../types/domino'

interface OnlineGameScreenProps {
  roomId: string
  tableGradient: string
  tableBorder: string
}

const TARGET_MATCH_SCORE = 101

const SHUFFLE_OFFSETS = [
  { x: [-58, 46, -24, 0], y: [-22, 18, -10, 0], r: [-18, 14, -8, 0] },
  { x: [54, -42, 20, 0], y: [20, -16, 12, 0], r: [16, -20, 9, 0] },
  { x: [-36, 62, -18, 0], y: [24, -20, 8, 0], r: [-12, 22, -6, 0] },
  { x: [42, -56, 26, 0], y: [-26, 14, -12, 0], r: [20, -15, 10, 0] },
  { x: [-64, 34, -28, 0], y: [12, -24, 14, 0], r: [-24, 12, -10, 0] },
  { x: [60, -38, 22, 0], y: [-14, 22, -8, 0], r: [14, -22, 7, 0] },
  { x: [-28, 52, -16, 0], y: [-28, 16, -14, 0], r: [-16, 18, -9, 0] },
  { x: [32, -48, 18, 0], y: [26, -18, 10, 0], r: [22, -14, 8, 0] },
  { x: [-48, 40, -20, 0], y: [16, -22, 12, 0], r: [-20, 16, -7, 0] },
  { x: [46, -44, 16, 0], y: [-18, 20, -10, 0], r: [18, -18, 6, 0] },
  { x: [-22, 36, -12, 0], y: [22, -12, 6, 0], r: [-10, 14, -5, 0] },
  { x: [26, -34, 14, 0], y: [-20, 12, -6, 0], r: [12, -16, 5, 0] },
]

export function OnlineGameScreen({
  roomId,
  tableGradient,
  tableBorder,
}: OnlineGameScreenProps) {
  const { t } = useTranslation()
  const {
    user,
    tileTheme,
    soundEnabled,
    setScreen,
    setActiveRoomId,
    toggleSound,
    recordMatchResult,
  } = useAppStore()

  const [room, setRoom] = useState<GameRoomRow | null>(null)
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)
  const recordedMatchRef = useRef(false)

  // Intro Shuffle & Alternating Deal Animation State
  const [dealPhase, setDealPhase] = useState<'shuffling' | 'dealing' | 'ready'>('ready')
  const [visibleMyCount, setVisibleMyCount] = useState(7)
  const [visibleOppCount, setVisibleOppCount] = useState(7)
  const [flyingTarget, setFlyingTarget] = useState<{
    id: number
    to: 'player' | 'opponent'
  } | null>(null)
  const [undealtCount, setUndealtCount] = useState(14)

  const animatedRoundRef = useRef<number | null>(null)
  const shuffleTimerRef = useRef<number | null>(null)
  const dealIntervalRef = useRef<number | null>(null)

  const clearIntroTimers = useCallback(() => {
    if (shuffleTimerRef.current) {
      window.clearTimeout(shuffleTimerRef.current)
      shuffleTimerRef.current = null
    }
    if (dealIntervalRef.current) {
      window.clearInterval(dealIntervalRef.current)
      dealIntervalRef.current = null
    }
  }, [])

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev))
    }, 2200)
  }, [])

  const applyRoomUpdate = useCallback(
    (incoming: GameRoomRow) => {
      setRoom((prev) => {
        if (
          prev?.game_state?.latestTileId !==
            incoming.game_state?.latestTileId &&
          incoming.game_state?.latestTileId
        ) {
          playTilePlaceSound(soundEnabled)
        }
        return incoming
      })
    },
    [soundEnabled],
  )

  useEffect(() => {
    let active = true

    const initLoad = async () => {
      const initial = await fetchRoomById(roomId)
      if (active && initial) setRoom(initial)
    }
    void initLoad()

    const channel = supabase
      ? supabase
          .channel(`room-${roomId}`)
          .on(
            'postgres_changes',
            {
              event: 'UPDATE',
              schema: 'public',
              table: 'game_rooms',
              filter: `id=eq.${roomId}`,
            },
            (payload) => {
              if (active && payload.new) {
                applyRoomUpdate(payload.new as GameRoomRow)
              }
            },
          )
          .subscribe()
      : null

    // Mobil şəbəkə kəsintilərinə qarşı 2.5 saniyəlik ehtiyat sinxronizasiya
    const poll = setInterval(async () => {
      const latest = await fetchRoomById(roomId)
      if (active && latest) applyRoomUpdate(latest)
    }, 2500)

    return () => {
      active = false
      clearInterval(poll)
      clearIntroTimers()
      if (channel && supabase) {
        void supabase.removeChannel(channel)
      }
    }
  }, [roomId, applyRoomUpdate, clearIntroTimers])

  const isHost = room?.host_id === user?.id
  const myRole: 'host' | 'guest' = isHost ? 'host' : 'guest'
  const oppRole: 'host' | 'guest' = isHost ? 'guest' : 'host'
  const gs = room?.game_state ?? null

  // Yeni raund başlayanda daşların qarışma və növbə ilə paylanma animasiyası
  useEffect(() => {
    if (!room || room.status !== 'playing' || !gs) return
    if (animatedRoundRef.current === gs.roundNumber) return

    animatedRoundRef.current = gs.roundNumber
    clearIntroTimers()

    if (gs.rootTile !== null) {
      setDealPhase('ready')
      return
    }

    const myTotal = isHost ? gs.hostHand.length : gs.guestHand.length
    const oppTotal = isHost ? gs.guestHand.length : gs.hostHand.length
    const totalToDeal = myTotal + oppTotal

    setVisibleMyCount(0)
    setVisibleOppCount(0)
    setUndealtCount(totalToDeal)
    setFlyingTarget(null)
    setDealPhase('shuffling')

    shuffleTimerRef.current = window.setTimeout(() => {
      setDealPhase('dealing')
      let step = 0
      let curMy = 0
      let curOpp = 0

      dealIntervalRef.current = window.setInterval(() => {
        if (step >= totalToDeal) {
          if (dealIntervalRef.current) {
            window.clearInterval(dealIntervalRef.current)
            dealIntervalRef.current = null
          }
          setFlyingTarget(null)
          setDealPhase('ready')
          return
        }

        playDrawSound(soundEnabled)
        setUndealtCount(totalToDeal - step - 1)

        if ((step % 2 === 0 && curMy < myTotal) || curOpp >= oppTotal) {
          curMy += 1
          setVisibleMyCount(curMy)
          setFlyingTarget({ id: step, to: 'player' })
        } else {
          curOpp += 1
          setVisibleOppCount(curOpp)
          setFlyingTarget({ id: step, to: 'opponent' })
        }

        step += 1
      }, 95)
    }, 1250)
  }, [room, gs, isHost, soundEnabled, clearIntroTimers])

  // Rəqib ilk gedişi animasiya bitməzdən əvvəl edərsə dərhal masanı aç
  useEffect(() => {
    if (gs && gs.rootTile !== null && dealPhase !== 'ready') {
      clearIntroTimers()
      setFlyingTarget(null)
      setDealPhase('ready')
    }
  }, [gs, dealPhase, clearIntroTimers])

  // Matç bitdikdə ELO xalını 1 dəfə yenilə
  useEffect(() => {
    if (!gs?.matchOver || recordedMatchRef.current) return
    recordedMatchRef.current = true

    const myFinalScore = isHost ? gs.hostScore : gs.guestScore
    const didIWin = myFinalScore >= TARGET_MATCH_SCORE
    if (didIWin) playWinSound(soundEnabled)
    void recordMatchResult(didIWin)
  }, [gs, isHost, soundEnabled, recordMatchResult])

  const handleLeaveRoom = async () => {
    if (room && room.status !== 'finished') {
      await closeRoom(room.id)
    }
    setActiveRoomId(null)
    setScreen('home')
  }

  const handleCopyCode = async () => {
    if (!room?.room_code) return
    await navigator.clipboard.writeText(room.room_code)
    setCopiedCode(true)
    setTimeout(() => setCopiedCode(false), 2000)
  }

  const myHand: DominoTileData[] = useMemo(() => {
    if (!gs) return []
    return isHost ? gs.hostHand : gs.guestHand
  }, [gs, isHost])

  const oppHandCount = useMemo(() => {
    if (!gs) return 0
    return isHost ? gs.guestHand.length : gs.hostHand.length
  }, [gs, isHost])

  const displayedMyHand = useMemo(
    () => (dealPhase === 'ready' ? myHand : myHand.slice(0, visibleMyCount)),
    [dealPhase, myHand, visibleMyCount],
  )
  const displayedOppCount =
    dealPhase === 'ready' ? oppHandCount : visibleOppCount
  const displayedBazaarCount =
    dealPhase === 'ready' && gs ? gs.bazaar.length : 0

  const isMyTurn =
    dealPhase === 'ready' &&
    gs?.turn === myRole &&
    !gs?.roundSummary &&
    !gs?.matchOver

  const finalizeRoundState = (
    baseState: OnlineGameState,
    winner: 'host' | 'guest' | 'draw',
    reason: 'domino' | 'blocked',
  ): OnlineGameState => {
    const hPips = calculateHandPips(baseState.hostHand)
    const gPips = calculateHandPips(baseState.guestHand)
    const points =
      winner === 'host' ? gPips : winner === 'guest' ? hPips : 0

    const nextHostScore =
      winner === 'host' ? baseState.hostScore + points : baseState.hostScore
    const nextGuestScore =
      winner === 'guest' ? baseState.guestScore + points : baseState.guestScore

    const isMatchDone =
      nextHostScore >= TARGET_MATCH_SCORE ||
      nextGuestScore >= TARGET_MATCH_SCORE

    return {
      ...baseState,
      hostScore: nextHostScore,
      guestScore: nextGuestScore,
      matchOver: isMatchDone,
      roundSummary: {
        winner,
        reason,
        pointsAwarded: points,
        hostRemainingPips: hPips,
        guestRemainingPips: gPips,
      },
    }
  }

  const executeOnlineMove = async (tile: DominoTileData, side: BoardSide) => {
    if (!room || !gs || !isMyTurn) return

    playTilePlaceSound(soundEnabled)
    setSelectedTileId(null)

    let nextRoot = gs.rootTile
    let nextLeftArm = [...gs.leftArm]
    let nextRightArm = [...gs.rightArm]
    let nextLeftEnd = gs.leftEnd
    let nextRightEnd = gs.rightEnd

    if (nextRoot === null) {
      nextRoot = tile
      nextLeftEnd = tile.a
      nextRightEnd = tile.b
    } else if (side === 'left' && gs.leftEnd !== null) {
      const inward = tile.a === gs.leftEnd ? tile.a : tile.b
      const outward = tile.a === gs.leftEnd ? tile.b : tile.a
      nextLeftArm.push({ id: tile.id, inward, outward })
      nextLeftEnd = outward
    } else if (side === 'right' && gs.rightEnd !== null) {
      const inward = tile.a === gs.rightEnd ? tile.a : tile.b
      const outward = tile.a === gs.rightEnd ? tile.b : tile.a
      nextRightArm.push({ id: tile.id, inward, outward })
      nextRightEnd = outward
    }

    const updatedMyHand = myHand.filter((t) => t.id !== tile.id)
    const nextHostHand = isHost ? updatedMyHand : gs.hostHand
    const nextGuestHand = !isHost ? updatedMyHand : gs.guestHand

    let nextState: OnlineGameState = {
      ...gs,
      hostHand: nextHostHand,
      guestHand: nextGuestHand,
      rootTile: nextRoot,
      leftArm: nextLeftArm,
      rightArm: nextRightArm,
      leftEnd: nextLeftEnd,
      rightEnd: nextRightEnd,
      latestTileId: tile.id,
      turn: oppRole,
    }

    // Domino qələbəsi
    if (updatedMyHand.length === 0) {
      nextState = finalizeRoundState(nextState, myRole, 'domino')
    } else if (
      gs.bazaar.length === 0 &&
      !hasAnyLegalMove(nextHostHand, nextLeftEnd, nextRightEnd) &&
      !hasAnyLegalMove(nextGuestHand, nextLeftEnd, nextRightEnd)
    ) {
      // Balıq (bağlı oyun)
      const hPips = calculateHandPips(nextHostHand)
      const gPips = calculateHandPips(nextGuestHand)
      const blockedWinner =
        hPips < gPips ? 'host' : gPips < hPips ? 'guest' : 'draw'
      nextState = finalizeRoundState(nextState, blockedWinner, 'blocked')
    }

    setRoom({
      ...room,
      status: nextState.matchOver ? 'finished' : 'playing',
      game_state: nextState,
    })

    await pushGameState(
      room.id,
      nextState,
      nextState.matchOver ? 'finished' : 'playing',
    )
  }

  const handleSelectTile = (tile: DominoTileData) => {
    if (!isMyTurn || !gs) return
    const sides = getPlayableSides(tile, gs.leftEnd, gs.rightEnd)
    if (sides.length === 0) {
      playInvalidSound(soundEnabled)
      showToast(t('invalid_tile_msg'))
      return
    }

    if (gs.rootTile === null) {
      void executeOnlineMove(tile, 'right')
      return
    }

    if (selectedTileId === tile.id && sides.length === 1) {
      void executeOnlineMove(tile, sides[0])
      return
    }

    setSelectedTileId(tile.id)
  }

  const handleDrawBazaar = async () => {
    if (!room || !gs || !isMyTurn || gs.bazaar.length === 0) return
    playDrawSound(soundEnabled)

    const [drawn, ...restBazaar] = gs.bazaar
    const nextMyHand = [...myHand, drawn]

    const nextState: OnlineGameState = {
      ...gs,
      hostHand: isHost ? nextMyHand : gs.hostHand,
      guestHand: !isHost ? nextMyHand : gs.guestHand,
      bazaar: restBazaar,
    }

    setRoom({ ...room, game_state: nextState })
    if (canPlayTile(drawn, gs.leftEnd, gs.rightEnd)) {
      setSelectedTileId(drawn.id)
    }
    await pushGameState(room.id, nextState, 'playing')
  }

  const handlePassTurn = async () => {
    if (!room || !gs || !isMyTurn || gs.bazaar.length > 0) return

    const oppHand = isHost ? gs.guestHand : gs.hostHand
    let nextState: OnlineGameState = {
      ...gs,
      turn: oppRole,
    }

    if (!hasAnyLegalMove(oppHand, gs.leftEnd, gs.rightEnd)) {
      const hPips = calculateHandPips(gs.hostHand)
      const gPips = calculateHandPips(gs.guestHand)
      const blockedWinner =
        hPips < gPips ? 'host' : gPips < hPips ? 'guest' : 'draw'
      nextState = finalizeRoundState(nextState, blockedWinner, 'blocked')
    }

    setRoom({
      ...room,
      status: nextState.matchOver ? 'finished' : 'playing',
      game_state: nextState,
    })
    await pushGameState(
      room.id,
      nextState,
      nextState.matchOver ? 'finished' : 'playing',
    )
  }

  const handleNextOnlineRound = async () => {
    if (!room || !gs) return
    const fresh = buildInitialOnlineGameState(
      gs.roundNumber + 1,
      gs.hostScore,
      gs.guestScore,
    )
    setRoom({ ...room, game_state: fresh })
    await pushGameState(room.id, fresh, 'playing')
  }

  const selectedTile = myHand.find((t) => t.id === selectedTileId) ?? null
  const validDropSides = useMemo(
    () =>
      selectedTile && isMyTurn && gs
        ? getPlayableSides(selectedTile, gs.leftEnd, gs.rightEnd)
        : [],
    [selectedTile, isMyTurn, gs],
  )

  const playerCanMove = gs
    ? hasAnyLegalMove(myHand, gs.leftEnd, gs.rightEnd)
    : false

  // Gözləmə Otağı (Rəqib qoşulana qədər)
  if (!room || room.status === 'waiting' || !gs) {
    return (
      <div
        className={`h-dvh overflow-hidden bg-gradient-to-b ${tableGradient} flex flex-col items-center justify-center p-4 text-center`}
      >
        <div className="w-full max-w-sm rounded-3xl bg-[#0b3f30]/95 border-2 border-amber-400/40 p-6 shadow-2xl space-y-5">
          <Loader2 className="w-12 h-12 text-amber-400 animate-spin mx-auto" />

          <div>
            <h2 className="text-xl font-black text-amber-300">
              Rəqib gözlənilir...
            </h2>
            <p className="text-xs text-emerald-100/80 mt-1">
              Dostunuz və ya onlayn oyunçu qoşulan kimi oyun avtomatik
              başlayacaq.
            </p>
          </div>

          {room?.room_code && (
            <div className="p-4 rounded-2xl bg-[#052219] border border-amber-400/30 space-y-2">
              <div className="text-[11px] text-emerald-200/75 uppercase font-bold">
                Otaq Kodu
              </div>
              <div className="text-3xl font-black tracking-[0.25em] text-amber-300">
                {room.room_code}
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 text-amber-300 text-xs font-bold cursor-pointer"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Kopyalandı
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Kodu kopyala
                  </>
                )}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void handleLeaveRoom()}
            className="w-full py-3 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-extrabold cursor-pointer"
          >
            Otaqdan çıx
          </button>
        </div>
      </div>
    )
  }

  const myScore = isHost ? gs.hostScore : gs.guestScore
  const oppScore = isHost ? gs.guestScore : gs.hostScore
  const oppName = isHost
    ? room.guest_username ?? 'Rəqib'
    : room.host_username

  const statusBanner =
    dealPhase === 'shuffling'
      ? 'Daşlar qarışdırılır...'
      : dealPhase === 'dealing'
        ? 'Daşlar paylanır...'
        : !isMyTurn
          ? `${oppName} gediş edir...`
          : validDropSides.length > 0
            ? t('choose_side_hint')
            : playerCanMove
              ? t('tap_playable_hint')
              : gs.bazaar.length > 0
                ? t('draw_tile')
                : t('pass_turn')

  return (
    <div
      className={`h-dvh overflow-hidden bg-gradient-to-b ${tableGradient} flex flex-col justify-between p-2.5 sm:p-4 select-none relative`}
    >
      {/* Üst Panel */}
      <div className="flex items-center justify-between gap-2 max-w-4xl w-full mx-auto">
        <button
          type="button"
          onClick={() => void handleLeaveRoom()}
          className="flex items-center gap-1 px-3 py-2 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-xs font-bold cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-amber-300" />
          <span>Çıx</span>
        </button>

        <div className="flex items-center gap-3 px-3.5 py-1.5 rounded-2xl bg-black/45 border border-amber-400/30">
          <div className="text-center">
            <div className="text-[10px] text-emerald-300 font-bold">SİZ</div>
            <div className="text-sm font-black text-white">{myScore}</div>
          </div>

          <div className="px-2.5 py-0.5 rounded-lg bg-amber-400/15 border border-amber-400/30 text-center">
            <div className="text-[10px] font-extrabold text-amber-300">
              {t('round_num')} {gs.roundNumber}
            </div>
            <div className="text-[9px] text-emerald-100/75">
              #{room.room_code}
            </div>
          </div>

          <div className="text-center">
            <div className="text-[10px] text-rose-300 font-bold">
              {oppName.slice(0, 8)}
            </div>
            <div className="text-sm font-black text-white">{oppScore}</div>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleSound}
          className="p-2 rounded-xl bg-black/40 border border-white/15 text-amber-300 cursor-pointer"
        >
          {soundEnabled ? (
            <Volume2 className="w-4 h-4" />
          ) : (
            <VolumeX className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Canlı Rəqib Paneli */}
      <div className="max-w-4xl w-full mx-auto mt-1.5 flex flex-col items-center">
        <div
          className={`flex items-center gap-2 px-3.5 py-1 rounded-full border mb-1.5 transition ${
            dealPhase === 'ready' && !isMyTurn
              ? 'bg-amber-400/20 border-amber-400/60 shadow-md'
              : 'bg-black/35 border-white/10'
          }`}
        >
          <User className="w-3.5 h-3.5 text-amber-300" />
          <span className="text-xs font-bold text-white">{oppName}</span>
          <span className="text-[11px] text-amber-300 font-semibold">
            • {displayedOppCount} {t('tiles_left')}
          </span>
        </div>

        <div className="flex justify-center gap-1 overflow-x-auto max-w-full py-0.5 min-h-[76px] items-center">
          {Array.from({ length: displayedOppCount }).map((_, idx) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, y: 28, scale: 0.75 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            >
              <DominoTile
                top={0}
                bottom={0}
                theme={tileTheme}
                size="sm"
                faceDown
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

      {/* Oyun Masası + Qarışma və Paylanma Animasiyası */}
      <div className="relative flex-1 min-h-0 flex flex-col">
        <GameBoard
          rootTile={gs.rootTile}
          leftArm={gs.leftArm}
          rightArm={gs.rightArm}
          latestTileId={gs.latestTileId}
          tileTheme={tileTheme}
          tableBorderClass={tableBorder}
          validDropSides={validDropSides}
          onSelectDropSide={(side) => void executeOnlineMove(selectedTile!, side)}
          statusBanner={statusBanner}
          isPlayerTurn={isMyTurn}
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
                {dealPhase === 'shuffling' &&
                  SHUFFLE_OFFSETS.map((cfg, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ x: 0, y: 0, rotate: 0, scale: 0.9 }}
                      animate={{
                        x: cfg.x,
                        y: cfg.y,
                        rotate: cfg.r,
                        scale: [0.95, 1.03, 0.98, 1],
                      }}
                      transition={{
                        duration: 1.15,
                        ease: 'easeInOut',
                        times: [0, 0.35, 0.72, 1],
                      }}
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
                  ))}

                {dealPhase === 'dealing' && (
                  <>
                    {Array.from({ length: Math.min(6, undealtCount) }).map((_, idx) => (
                      <div
                        key={idx}
                        style={{
                          transform: `translate(${(idx - 2.5) * 3}px, ${(idx - 2.5) * -2}px) rotate(${(idx - 2.5) * 4}deg)`,
                        }}
                        className="absolute"
                      >
                        <DominoTile
                          top={0}
                          bottom={0}
                          theme={tileTheme}
                          size="sm"
                          faceDown
                        />
                      </div>
                    ))}

                    {flyingTarget && (
                      <motion.div
                        key={flyingTarget.id}
                        initial={{ x: 0, y: 0, scale: 1, opacity: 1, rotate: 0 }}
                        animate={{
                          x: flyingTarget.to === 'player' ? -14 : 14,
                          y: flyingTarget.to === 'player' ? 165 : -165,
                          scale: 0.78,
                          opacity: 0.15,
                          rotate: flyingTarget.to === 'player' ? -12 : 12,
                        }}
                        transition={{ duration: 0.14, ease: 'easeOut' }}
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
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Oyunçunun Əli */}
      <div className="max-w-4xl w-full mx-auto">
        <div className="flex items-center justify-between gap-2 mb-1.5 px-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-amber-400 text-[#06281e] font-black text-xs flex items-center justify-center">
              {user?.username.slice(0, 2).toUpperCase() ?? 'DP'}
            </div>
            <div>
              <div className="text-xs font-bold text-white">{user?.username}</div>
              <div className="text-[10px] text-amber-300">
                {calculateHandPips(displayedMyHand)} {t('pts')} • {t('target_score')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isMyTurn && !playerCanMove && gs.bazaar.length > 0 && (
              <button
                type="button"
                onClick={() => void handleDrawBazaar()}
                className="px-3.5 py-2 rounded-xl bg-amber-400 text-[#052219] text-xs font-black flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                {t('draw_tile')} ({gs.bazaar.length})
              </button>
            )}

            {isMyTurn && !playerCanMove && gs.bazaar.length === 0 && (
              <button
                type="button"
                onClick={() => void handlePassTurn()}
                className="px-3.5 py-2 rounded-xl bg-rose-500 text-white text-xs font-black flex items-center gap-1.5 shadow-lg cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                {t('pass_turn')}
              </button>
            )}

            <div className="px-2.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs text-emerald-100">
              {t('bazaar')}:{' '}
              <strong className="text-amber-300">{displayedBazaarCount}</strong>
            </div>
          </div>
        </div>

        <div className="flex items-end justify-center gap-1.5 sm:gap-2 pb-1 pt-3 overflow-x-auto min-h-[104px]">
          {displayedMyHand.map((tile) => {
            const playable =
              isMyTurn && canPlayTile(tile, gs.leftEnd, gs.rightEnd)
            return (
              <motion.div
                key={tile.id}
                initial={{ opacity: 0, y: -32, scale: 0.78 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              >
                <DominoTile
                  top={tile.a}
                  bottom={tile.b}
                  theme={tileTheme}
                  size="md"
                  playable={playable}
                  selected={selectedTileId === tile.id}
                  onClick={() => handleSelectTile(tile)}
                />
              </motion.div>
            )
          })}
        </div>
      </div>

      {/* Raund / Matç Sonu */}
      {gs.roundSummary && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.div
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="w-full max-w-sm rounded-3xl bg-[#0b3f30] border-2 border-amber-400/50 p-6 text-center shadow-2xl"
          >
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-300 to-amber-600 text-[#052219] flex items-center justify-center shadow-lg mb-3">
              <Trophy className="w-9 h-9" />
            </div>

            <h3 className="text-xl font-black text-amber-300">
              {gs.matchOver ? t('match_over') : t('round_over')}
            </h3>

            <p className="text-sm font-bold text-white mt-1">
              {gs.roundSummary.winner === myRole
                ? t('you_won_round')
                : gs.roundSummary.winner === oppRole
                  ? t('opponent_won_round')
                  : t('draw_round')}
            </p>

            <div className="mt-4 rounded-2xl bg-[#052219] border border-emerald-500/20 p-3.5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-emerald-200/75">{t('points_earned')}:</span>
                <strong className="text-amber-300">
                  +{gs.roundSummary.pointsAwarded} {t('pts')}
                </strong>
              </div>
              <div className="pt-2 border-t border-emerald-500/20 flex justify-between text-sm font-black">
                <span className="text-emerald-300">SİZ: {myScore}</span>
                <span className="text-rose-300">
                  {oppName}: {oppScore}
                </span>
              </div>
            </div>

            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => void handleLeaveRoom()}
                className="flex-1 py-3 rounded-xl bg-black/40 border border-white/15 text-xs font-bold text-white cursor-pointer"
              >
                {t('main_menu')}
              </button>

              {!gs.matchOver && (
                <button
                  type="button"
                  onClick={() => void handleNextOnlineRound()}
                  className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] text-xs font-black cursor-pointer"
                >
                  {t('next_round')} →
                </button>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </div>
  )
}
