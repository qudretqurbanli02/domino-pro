import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Check, Copy, Crown, DoorOpen, Eye, Layers, Link2, Loader2, MessageCircle, Mic, MicOff, RotateCcw, Send, Share2, SkipForward, Swords, Trophy, Undo2, User, Volume2, VolumeX, X, Zap } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { useFriendVoiceChat } from '../hooks/useFriendVoiceChat'
import { fetchSocialOverview, sendFriendMessage, sendUserNotification, type FriendItem } from '../lib/socialApi'
import {
  buildInitialOnlineGameState,
  buildLeaveRoomGameState,
  closeRoom,
  fetchRoomById,
  mutateRoomGameState,
  subscribeToRoom,
  forfeitRoomKeepalive,
  type GameRoomRow,
  type OnlineChatMessage,
  type OnlineGameState,
  type ReactionEmojiId,
  type RoomSeatPlayer,
  type UndoSnapshot,
} from '../lib/multiplayerApi'
import { isAdminUser } from '../utils/adminAuth'
import { DominoTile } from './DominoTile'
import { GameBoard, type TileFlightOrigin } from './GameBoard'
import { AnimatedScoreValue } from './AnimatedScoreValue'
import { BazaarModal } from './BazaarModal'
import { PlayerAvatar } from './PlayerAvatar'
import {
  EmojiPickerBar,
  OpponentReactionBubble,
} from './EmojiReactionBar'
import { calculateOpenEndsBonus, getVariantConfig, normalizeDominoVariant } from '../engine/variantRules'
import {
  calculateHandPips,
  canPlayTile,
  getPlayableSides,
  hasAnyLegalMove,
} from '../engine/dominoEngine'
import {
  computeRemainingTurnSeconds,
  evaluateBlockedRound,
  getMandatoryOpeningTileId,
  isOpeningMoveLegal,
} from '../engine/dominoRules'
import {
  playDrawSound,
  playShuffleSound,
  playInvalidSound,
  playTilePlaceSound,
  playWinSound,
} from '../utils/sound'
import { PLAYER_TONE_STYLES, type PlayerToneId } from '../utils/playerTone'
import type { BoardSide, DominoTileData } from '../types/domino'

interface OnlineGameScreenProps {
  roomId: string
  tableGradient: string
  tableBorder: string
}

interface OnlineUndoFlight {
  tile: DominoTileData
  direction: 'to-me' | 'to-opp'
}

const DEFAULT_TARGET_MATCH_SCORE = 101
const TURN_DURATION_SEC = 30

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

function getBoardTileCount(state: OnlineGameState | null | undefined): number {
  if (!state || !state.rootTile) return 0
  return 1 + state.leftArm.length + state.rightArm.length
}

export function OnlineGameScreen({
  roomId,
  tableGradient,
  tableBorder,
}: OnlineGameScreenProps) {
  const { t } = useTranslation()
  const {
    user,
    tileTheme,
    dominoVariant,
    soundEnabled,
    setScreen,
    setActiveRoomId,
    toggleSound,
    recordMatchResult,
    isAdmin,
    adminPrivileges,
  } = useAppStore()

  const isAdminOnline = Boolean(isAdminUser(user) && isAdmin)
  const [onlineAdminOpen, setOnlineAdminOpen] = useState(false)
  const [onlineMyScoreInput, setOnlineMyScoreInput] = useState('')
  const [onlineOppScoreInput, setOnlineOppScoreInput] = useState('')

  const [room, setRoom] = useState<GameRoomRow | null>(null)
  const [selectedTileId, setSelectedTileId] = useState<string | null>(null)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)
  const [inviteModalOpen, setInviteModalOpen] = useState(false)
  const [inviteFriends, setInviteFriends] = useState<FriendItem[]>([])
  const [inviteFriendsLoading, setInviteFriendsLoading] = useState(false)
  const [invitedFriendIds, setInvitedFriendIds] = useState<Record<string, boolean>>({})
  const [revealedSummaryKey, setRevealedSummaryKey] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(TURN_DURATION_SEC)
  const recordedMatchRef = useRef(false)

  const [isBazaarOpen, setIsBazaarOpen] = useState(false)
  const [bazaarSlots, setBazaarSlots] = useState<(DominoTileData | null)[]>([])
  const [lastDrawnHint, setLastDrawnHint] = useState<string | null>(null)
  const [justDrawnTileId, setJustDrawnTileId] = useState<string | null>(null)
  const [latestTileOrigin, setLatestTileOrigin] = useState<TileFlightOrigin | null>(null)
  const [playingFlight, setPlayingFlight] = useState<{
    tileId: string
    userId: string
  } | null>(null)
  const [latestTileTone, setLatestTileTone] = useState<PlayerToneId>('amber')
  const latestTileOriginRef = useRef<TileFlightOrigin | null>(null)
  const latestRoomRef = useRef<GameRoomRow | null>(null)
  useEffect(() => {
    latestRoomRef.current = room
  }, [room])
  const getOnlineSeatToneRef = useRef<(userId?: string | null) => PlayerToneId>(() => 'amber')
  const handRowRef = useRef<HTMLDivElement | null>(null)
  const [isOffline, setIsOffline] = useState(typeof navigator !== 'undefined' ? !navigator.onLine : false)
  const [reconnectedNotice, setReconnectedNotice] = useState(false)
  const [showExitConfirm, setShowExitConfirm] = useState(false)
  const onlineMatchEndedRef = useRef(false)
  const hasPushedHistoryGuardRef = useRef(false)

  const [onlineUndoFlight, setOnlineUndoFlight] =
    useState<OnlineUndoFlight | null>(null)
  const [returningTileId, setReturningTileId] = useState<string | null>(null)
  const undoFlightTimerRef = useRef<number | null>(null)
  const returnHighlightTimerRef = useRef<number | null>(null)

  const isPushingRef = useRef(false)
  const snapshotHealthyRef = useRef(true)
  const moveLockRef = useRef(false)
  const lastLocalSeqRef = useRef(0)
  const pendingSyncUntilRef = useRef<number>(0)
  const lastOwnTileIdRef = useRef<string | null>(null)
  const timeoutHandledTurnKeyRef = useRef<string | null>(null)
  const timeoutCallbackRef = useRef<((forUserId: string, isDisconnectedSkip?: boolean) => void) | null>(null)
  const prevUndoReqRef = useRef<{
    id: string
    requester: 'host' | 'guest'
  } | null>(null)

  const [activeOppEmoji, setActiveOppEmoji] = useState<{
    id: ReactionEmojiId
    key: string
    sender?: string
  } | null>(null)
  const lastSeenReactionIdRef = useRef<string | null>(null)
  const emojiHideTimerRef = useRef<number | null>(null)
  const emojiCooldownRef = useRef<number>(0)

  const [isChatOpen, setIsChatOpen] = useState(false)
  const isChatOpenRef = useRef(false)
  useEffect(() => {
    isChatOpenRef.current = isChatOpen
  }, [isChatOpen])

  const voiceParticipantIds = useMemo(() => {
    const seatIds = room?.game_state?.seats?.map((s) => s.userId) ?? []
    const partIds = room?.participantIds ?? []
    const base = [room?.host_id ?? '', room?.guest_id ?? '']
    return Array.from(new Set([...seatIds, ...partIds, ...base].filter(Boolean)))
  }, [room])

  const {
    remoteAudioRef,
    isMicOn,
    isSpeaking: isLocalSpeaking,
    isOppMicOn,
    isOppSpeaking,
    micOnPeerIds,
    speakingPeerIds,
    voiceError,
    toggleMic,
  } = useFriendVoiceChat({
    roomId,
    myRole: room && user ? (room.host_id === user.id ? 'host' : 'guest') : null,
    myUserId: user?.id,
    participantIds: voiceParticipantIds,
    enabled: Boolean(room?.is_private),
  })
  const [chatInput, setChatInput] = useState('')
  const [seenChatCount, setSeenChatCount] = useState(0)
  const [incomingChatToast, setIncomingChatToast] =
    useState<OnlineChatMessage | null>(null)
  const lastSeenChatIdRef = useRef<string | null>(null)
  const chatToastTimerRef = useRef<number | null>(null)
  const chatBottomRef = useRef<HTMLDivElement | null>(null)

  const [dealPhase, setDealPhase] = useState<'shuffling' | 'dealing' | 'ready'>('ready')
  const [visibleMyCount, setVisibleMyCount] = useState(7)
  const [visibleOppCount, setVisibleOppCount] = useState(7)
  const [visibleSeatCounts, setVisibleSeatCounts] = useState<Record<string, number>>({})
  const [flyingTarget, setFlyingTarget] = useState<{
    id: number
    to: 'player' | 'opponent' | 'bazaar'
    seat?: number
  } | null>(null)
  const [undealtCount, setUndealtCount] = useState(28)
  const [visibleBazaarCount, setVisibleBazaarCount] = useState(0)

  const animatedRoundRef = useRef<number | null>(null)
  const shuffleTimerRef = useRef<number | null>(null)
  const readyFallbackTimerRef = useRef<number | null>(null)
  const shuffleSoundStopRef = useRef<(() => void) | null>(null)
  const dealIntervalRef = useRef<number | null>(null)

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

  const triggerOnlineUndoFlight = useCallback(
    (tile: DominoTileData, direction: 'to-me' | 'to-opp') => {
      if (undoFlightTimerRef.current) {
        window.clearTimeout(undoFlightTimerRef.current)
      }
      if (returnHighlightTimerRef.current) {
        window.clearTimeout(returnHighlightTimerRef.current)
      }
      playDrawSound(soundEnabled)
      setOnlineUndoFlight({ tile, direction })

      undoFlightTimerRef.current = window.setTimeout(() => {
        undoFlightTimerRef.current = null
        setOnlineUndoFlight(null)
        if (direction === 'to-me') {
          setReturningTileId(tile.id)
          returnHighlightTimerRef.current = window.setTimeout(() => {
            returnHighlightTimerRef.current = null
            setReturningTileId(null)
          }, 1400)
        }
      }, 1120)
    },
    [soundEnabled],
  )

  const triggerOpponentEmojiDisplay = useCallback(
    (emojiId: ReactionEmojiId, uniqueKey: string, sender?: string) => {
      if (emojiHideTimerRef.current) {
        window.clearTimeout(emojiHideTimerRef.current)
      }
      setActiveOppEmoji({ id: emojiId, key: uniqueKey, sender })
      emojiHideTimerRef.current = window.setTimeout(() => {
        setActiveOppEmoji((prev) => (prev?.key === uniqueKey ? null : prev))
      }, 2000)
    },
    [],
  )

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg)
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev))
    }, 2600)
  }, [])

  useEffect(() => {
    if (!voiceError) return
    const timer = window.setTimeout(() => showToast(voiceError), 0)
    return () => window.clearTimeout(timer)
  }, [voiceError, showToast])

  const syncBazaarSlotsFromServer = useCallback((serverBazaar: DominoTileData[] | undefined) => {
    if (!serverBazaar) return
    setBazaarSlots((prev) => {
      if (prev.length === 0 || serverBazaar.length >= 14) {
        return [...serverBazaar]
      }
      const activeIds = new Set(serverBazaar.map((t) => t.id))
      const updated = prev.map((s) => (s && activeIds.has(s.id) ? s : null))
      for (const t of serverBazaar) {
        if (!updated.some((s) => s?.id === t.id)) {
          const emptyIdx = updated.findIndex((s) => s === null)
          if (emptyIdx >= 0) updated[emptyIdx] = t
          else updated.push(t)
        }
      }
      return updated
    })
  }, [])

  const applyRoomUpdate = useCallback(
    (incoming: GameRoomRow) => {
      const currentUserId = useAppStore.getState().user?.id ?? ''
      const myRoleSnap: 'host' | 'guest' = incoming.host_id === currentUserId ? 'host' : 'guest'
      const incomingMessages = incoming.game_state?.chatMessages ?? []
      if (incomingMessages.length > 0) {
        const latestMsg = incomingMessages[incomingMessages.length - 1]
        if (latestMsg && latestMsg.id !== lastSeenChatIdRef.current) {
          lastSeenChatIdRef.current = latestMsg.id
          const isMine = latestMsg.senderUserId
            ? latestMsg.senderUserId === currentUserId
            : latestMsg.sender === myRoleSnap
          if (!isMine && !isChatOpenRef.current) {
            setIncomingChatToast(latestMsg)
            playDrawSound(soundEnabled)
            if (chatToastTimerRef.current) {
              window.clearTimeout(chatToastTimerRef.current)
            }
            chatToastTimerRef.current = window.setTimeout(() => {
              setIncomingChatToast((prev) => (prev?.id === latestMsg.id ? null : prev))
            }, 4200)
          }
        }
      }

      if (incoming.game_state?.bazaar) {
        syncBazaarSlotsFromServer(incoming.game_state.bazaar)
      }

      const prev = latestRoomRef.current
      if (prev && prev.game_state && incoming.game_state) {
        const prevGs = prev.game_state
        const nextGs = incoming.game_state
        const prevBoardCount = getBoardTileCount(prevGs)
        const nextBoardCount = getBoardTileCount(nextGs)

        const isRematchReset =
          prevGs.matchOver && !nextGs.matchOver && nextGs.roundNumber === 1

        const isUndoApprovedTransition =
          nextGs.roundNumber === prevGs.roundNumber &&
          !nextGs.undoRequest &&
          !nextGs.undoSnapshot &&
          nextBoardCount < prevBoardCount &&
          (prevGs.undoRequest?.status === 'pending' ||
            (nextGs.stateSeq ?? 0) > (prevGs.stateSeq ?? 0))

        if (nextGs.roundNumber === prevGs.roundNumber && !isRematchReset) {
          if (nextBoardCount < prevBoardCount && !isUndoApprovedTransition) {
            return
          }

          const prevSeq = Math.max(prevGs.stateSeq ?? 0, lastLocalSeqRef.current)
          const nextSeq = nextGs.stateSeq ?? 0
          if (
            nextSeq > 0 &&
            prevSeq > 0 &&
            nextSeq < prevSeq &&
            !isUndoApprovedTransition &&
            nextBoardCount <= prevBoardCount
          ) {
            return
          }

          if (
            Date.now() < pendingSyncUntilRef.current &&
            !isUndoApprovedTransition &&
            !nextGs.closedByOpponent &&
            !nextGs.matchOver &&
            nextBoardCount === prevBoardCount &&
            nextGs.latestTileId === prevGs.latestTileId &&
            (nextGs.turn !== prevGs.turn ||
              nextGs.bazaar.length !== prevGs.bazaar.length)
          ) {
            return
          }
        }

        if (isUndoApprovedTransition) {
          const amIHost = incoming.host_id === currentUserId
          const prevMyHand =
            (currentUserId ? prevGs.handsByUserId?.[currentUserId] : undefined) ??
            (amIHost ? prevGs.hostHand : prevGs.guestHand)
          const nextMyHand =
            (currentUserId ? nextGs.handsByUserId?.[currentUserId] : undefined) ??
            (amIHost ? nextGs.hostHand : nextGs.guestHand)
          const returnedTile =
            nextMyHand.find((t) => !prevMyHand.some((c) => c.id === t.id)) ??
            null

          if (returnedTile) {
            triggerOnlineUndoFlight(returnedTile, 'to-me')
          }
        } else if (
          nextGs.latestTileId &&
          prevGs.latestTileId !== nextGs.latestTileId &&
          lastOwnTileIdRef.current !== nextGs.latestTileId
        ) {
          const moverId =
            prevGs.activeTurnUserId ??
            (prevGs.turn === 'host' ? incoming.host_id : incoming.guest_id) ??
            ''
          const moverTone = getOnlineSeatToneRef.current(moverId)
          if (typeof document !== 'undefined') {
            const oppEl =
              (moverId
                ? (document.querySelector(
                    `[data-opp-seat="${moverId}"] [data-tile-id="${nextGs.latestTileId}"]`,
                  ) as HTMLElement | null)
                : null) ??
              (document.querySelector(
                '[data-opp-hand="true"] [data-tile-id="' + nextGs.latestTileId + '"]',
              ) as HTMLElement | null) ??
              (moverId
                ? (document.querySelector(`[data-opp-seat="${moverId}"]`) as HTMLElement | null)
                : null)
            if (oppEl) {
              const rect = oppEl.getBoundingClientRect()
              if (rect.width > 0 && rect.height > 0) {
                latestTileOriginRef.current = {
                  tileId: nextGs.latestTileId,
                  clientX: rect.left + rect.width / 2,
                  clientY: rect.top + rect.height / 2,
                }
                setLatestTileOrigin(latestTileOriginRef.current)
              }
            }
          }
          setLatestTileTone(moverTone)
          if (nextGs.roundSummary) {
            playTilePlaceSound(soundEnabled)
            setPlayingFlight(null)
          } else {
            setPlayingFlight({ tileId: nextGs.latestTileId, userId: moverId })
          }
        }

        if (!prevGs.closedByOpponent && nextGs.closedByOpponent) {
          const amIHost = incoming.host_id === currentUserId
          const leaverName =
            nextGs.roundSummary?.winnerLabel ??
            (amIHost
              ? (incoming.guest_username || 'Rəqib')
              : (incoming.host_username || 'Rəqib'))
          showToast(
            nextGs.roundSummary?.winnerLabel
              ? `${leaverName} — otaq bağlandı.`
              : `${leaverName} oyunu tərk etdi. Texniki qələbə qazandınız.`,
          )
        }
      }

      latestRoomRef.current = incoming
      setRoom(incoming)
    },
    [soundEnabled, syncBazaarSlotsFromServer, triggerOnlineUndoFlight, showToast],
  )

  useEffect(() => {
    let active = true
    let reconnectBannerTimer: number | null = null

    const syncNow = async () => {
      if (!active || isPushingRef.current) return
      const latest = await fetchRoomById(roomId)
      if (active && latest && !isPushingRef.current) {
        applyRoomUpdate(latest)
      }
    }

    const initLoad = async () => {
      const initial = await fetchRoomById(roomId)
      if (!active) return
      const updatedMs = initial?.updated_at
        ? new Date(initial.updated_at).getTime()
        : 0
      const isStale = updatedMs > 0 && Date.now() - updatedMs > 5 * 60 * 1000

      if (
        !initial ||
        initial.status === 'finished' ||
        initial.game_state?.closedByOpponent ||
        initial.game_state?.matchOver ||
        isStale
      ) {
        try {
          window.sessionStorage.removeItem('domino_live_match_v2'); window.localStorage.removeItem('domino_live_match_v2')
          window.sessionStorage.removeItem('domino_live_match_v2'); window.localStorage.removeItem('domino_live_match_v2'); window.localStorage.removeItem('domino_active_room_id')
        } catch {
          // ignore storage errors
        }
        if (initial && initial.status !== 'finished') {
          void closeRoom(initial.id)
        }
        setActiveRoomId(null)
        setScreen('home')
        return
      }

      const currentUid = useAppStore.getState().user?.id
      if (currentUid) {
        try {
          window.sessionStorage.setItem(
            'domino_live_match_v2',
            JSON.stringify({
              roomId,
              userId: currentUid,
              timestamp: Date.now(),
            }),
          )
        } catch {
          // ignore storage errors
        }
      }
      applyRoomUpdate(initial)
    }
    void initLoad()

    const handleOffline = () => {
      if (!active) return
      setIsOffline(true)
      setReconnectedNotice(false)
    }

    const handleOnline = () => {
      if (!active) return
      setIsOffline(false)
      setReconnectedNotice(true)
      void syncNow()
      if (reconnectBannerTimer) window.clearTimeout(reconnectBannerTimer)
      reconnectBannerTimer = window.setTimeout(() => {
        if (active) setReconnectedNotice(false)
      }, 2400)
    }

    const handleVisibility = () => {
      if (active && document.visibilityState === 'visible') {
        void syncNow()
      }
    }

    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    document.addEventListener('visibilitychange', handleVisibility)

    const unsubscribeRoom = subscribeToRoom(
      roomId,
      (updatedRoom) => {
        if (active) {
          snapshotHealthyRef.current = true
          setIsOffline(false)
          applyRoomUpdate(updatedRoom)
        }
      },
      () => {
        snapshotHealthyRef.current = false
      },
    )

    // Yalnız WebSocket / onSnapshot müvəqqəti kəsildikdə fallback sync işləsin (kvota qənaəti)
    const poll = setInterval(() => {
      if (!snapshotHealthyRef.current) {
        void syncNow()
      }
    }, 4500)

    return () => {
      active = false
      clearInterval(poll)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
      document.removeEventListener('visibilitychange', handleVisibility)
      if (reconnectBannerTimer) {
        window.clearTimeout(reconnectBannerTimer)
      }
      clearIntroTimers()
      animatedRoundRef.current = null
      if (emojiHideTimerRef.current) {
        window.clearTimeout(emojiHideTimerRef.current)
      }
      if (undoFlightTimerRef.current) {
        window.clearTimeout(undoFlightTimerRef.current)
      }
      if (returnHighlightTimerRef.current) {
        window.clearTimeout(returnHighlightTimerRef.current)
      }
      unsubscribeRoom()
    }
  }, [roomId, applyRoomUpdate, clearIntroTimers, setActiveRoomId, setScreen])

  const isHost = room?.host_id === user?.id
  const myRole: 'host' | 'guest' = isHost ? 'host' : 'guest'
  const oppRole: 'host' | 'guest' = isHost ? 'guest' : 'host'
  const gs = room?.status === 'waiting' ? null : (room?.game_state ?? null)
  const activeVariant = normalizeDominoVariant(gs?.variant ?? room?.game_state?.variant ?? dominoVariant)
  const onlineVariantCfg = useMemo(() => getVariantConfig(activeVariant), [activeVariant])
  const targetMatchScore =
    room?.game_state?.roomSettings?.targetScore ??
    onlineVariantCfg.targetScore ??
    DEFAULT_TARGET_MATCH_SCORE
  const roomSettings = room?.game_state?.roomSettings
  const configuredMaxPlayers =
    roomSettings?.maxPlayers ??
    ((room?.game_state?.seats?.length ?? 0) >= 3 ? room!.game_state!.seats!.length : 2)
  const isTeam2v2 = configuredMaxPlayers === 4 && Boolean(roomSettings?.isTeam2v2)
  const turnDurationSec = roomSettings?.turnDurationSec ?? TURN_DURATION_SEC
  const assistMode = roomSettings?.assistMode ?? true
  const rawSeats = room?.game_state?.seats
  const roomHostId = room?.host_id
  const roomHostUsername = room?.host_username
  const roomGuestId = room?.guest_id
  const roomGuestUsername = room?.guest_username
  const onlineSeats = useMemo(() => {
    if (rawSeats && rawSeats.length > 0) return rawSeats
    const list: RoomSeatPlayer[] = []
    if (roomHostId) {
      list.push({
        userId: roomHostId,
        username: roomHostUsername ?? 'Host',
        seatIndex: 0,
        team: isTeam2v2 ? 'A' : null,
      })
    }
    if (roomGuestId) {
      list.push({
        userId: roomGuestId,
        username: roomGuestUsername ?? 'Rəqib',
        seatIndex: 1,
        team: isTeam2v2 ? 'B' : null,
      })
    }
    return list
  }, [
    rawSeats,
    roomHostId,
    roomHostUsername,
    roomGuestId,
    roomGuestUsername,
    isTeam2v2,
  ])

  const myUserId = user?.id ?? ''
  const mySeatIndex = useMemo(() => {
    const idx = onlineSeats.findIndex((s) => s.userId === myUserId)
    if (idx >= 0) return idx
    return isHost ? 0 : Math.min(1, Math.max(0, onlineSeats.length - 1))
  }, [onlineSeats, myUserId, isHost])

  const mySeat = onlineSeats[mySeatIndex] ?? null
  const otherSeats = useMemo(() => {
    if (onlineSeats.length <= 1) return []
    const rotated: RoomSeatPlayer[] = []
    for (let i = 1; i < onlineSeats.length; i++) {
      rotated.push(onlineSeats[(mySeatIndex + i) % onlineSeats.length])
    }
    return rotated
  }, [onlineSeats, mySeatIndex])

  const getSeatHand = useCallback(
    (state: OnlineGameState, seat: RoomSeatPlayer): DominoTileData[] => {
      if (state.handsByUserId && state.handsByUserId[seat.userId]) {
        return state.handsByUserId[seat.userId]
      }
      if (seat.seatIndex === 0 || seat.userId === roomHostId) return state.hostHand
      if (seat.seatIndex === 1) return state.guestHand
      return []
    },
    [roomHostId],
  )

  const getSeatScore = useCallback(
    (state: OnlineGameState, seat: RoomSeatPlayer): number => {
      if (isTeam2v2 && seat.team) {
        return state.teamScores?.[seat.team] ?? (seat.team === 'A' ? state.hostScore : state.guestScore)
      }
      if (state.scoresByUserId && typeof state.scoresByUserId[seat.userId] === 'number') {
        return state.scoresByUserId[seat.userId]
      }
      return seat.seatIndex === 0 || seat.userId === roomHostId ? state.hostScore : state.guestScore
    },
    [isTeam2v2, roomHostId],
  )

  const activeTurnUserId = gs
    ? (gs.activeTurnUserId ??
      (gs.turn === 'host'
        ? (roomHostId ?? onlineSeats[0]?.userId)
        : (roomGuestId ?? onlineSeats[1]?.userId ?? roomHostId)))
    : undefined

  const activeTurnSeat = useMemo(() => {
    if (!gs) return null
    return (
      onlineSeats.find((s) => s.userId === activeTurnUserId) ??
      (gs.turn === 'host' ? onlineSeats[0] : onlineSeats[1]) ??
      null
    )
  }, [gs, onlineSeats, activeTurnUserId])

  const isCenteredClockLayout = onlineSeats.length <= 2 || isTeam2v2
  const getOnlineSeatTone = useCallback(
    (userId?: string | null): PlayerToneId => {
      if (!userId || userId === myUserId) return 'emerald'
      if (isTeam2v2) {
        const seat = onlineSeats.find((s) => s.userId === userId)
        if (seat?.team && mySeat?.team && seat.team === mySeat.team) {
          return 'emerald'
        }
        return 'rose'
      }
      if (onlineSeats.length <= 2) return 'amber'
      const oppIdx = otherSeats.findIndex((s) => s.userId === userId)
      if (oppIdx === 0) return 'amber'
      if (oppIdx === 1) return 'sky'
      if (oppIdx === 2) return 'rose'
      return 'amber'
    },
    [myUserId, isTeam2v2, onlineSeats, mySeat, otherSeats],
  )

  useEffect(() => {
    getOnlineSeatToneRef.current = getOnlineSeatTone
  }, [getOnlineSeatTone])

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

  const visualActiveUserId = playingFlight?.userId ?? activeTurnUserId
  const visualActiveSeat = useMemo(() => {
    if (!gs) return null
    return (
      onlineSeats.find((s) => s.userId === visualActiveUserId) ??
      activeTurnSeat
    )
  }, [gs, onlineSeats, visualActiveUserId, activeTurnSeat])
  const visualTurnTone = getOnlineSeatTone(visualActiveUserId)

  useEffect(() => {
    const currentReq = gs?.undoRequest ?? null
    const previousReq = prevUndoReqRef.current
    let msgToShow: string | null = null

    if (
      previousReq &&
      previousReq.requester === myRole &&
      !currentReq &&
      gs &&
      !gs.roundSummary
    ) {
      if (gs.turn === myRole && !gs.undoSnapshot) {
        msgToShow = 'Dostunuz gedişi geri almağa icazə verdi!'
      } else if (gs.turn === oppRole) {
        msgToShow = 'Dostunuz geri alma sorğusunu rədd etdi'
      }
    }

    prevUndoReqRef.current = currentReq
      ? { id: currentReq.id, requester: currentReq.requester }
      : null

    if (!msgToShow) return
    const timer = window.setTimeout(() => showToast(msgToShow!), 0)
    return () => window.clearTimeout(timer)
  }, [gs, myRole, oppRole, showToast])

  const isClosedByOpponent = Boolean(gs?.closedByOpponent)
  const roundSummaryKey = gs?.roundSummary
    ? `${gs.roundNumber}-${gs.roundSummary.reason}-${Boolean(gs.matchOver)}-${Boolean(gs.closedByOpponent)}`
    : null

  useEffect(() => {
    if (!roundSummaryKey || isClosedByOpponent) return
    const timer = window.setTimeout(() => {
      setRevealedSummaryKey(roundSummaryKey)
    }, 2250)
    return () => window.clearTimeout(timer)
  }, [roundSummaryKey, isClosedByOpponent])

  const showSummaryModal = Boolean(
    roundSummaryKey && (isClosedByOpponent || revealedSummaryKey === roundSummaryKey),
  )

  const mutateStateOnServer = useCallback(
    async (
      targetRoomId: string,
      mutator: (latestRoom: GameRoomRow) => {
        nextState: OnlineGameState
        nextStatus?: 'playing' | 'finished'
      } | null,
    ) => {
      pendingSyncUntilRef.current = Date.now() + 1800
      isPushingRef.current = true
      try {
        const updated = await mutateRoomGameState(targetRoomId, mutator)
        if (updated) {
          lastLocalSeqRef.current = Math.max(
            lastLocalSeqRef.current,
            updated.game_state?.stateSeq ?? 0,
          )
          latestRoomRef.current = updated
          setRoom(updated)
        }
        return updated
      } finally {
        isPushingRef.current = false
      }
    },
    [],
  )

  const getNextActiveSeat = useCallback(
    (fromIdx: number, disconnectedIds: string[] = []): RoomSeatPlayer | undefined => {
      const len = onlineSeats.length
      if (len === 0) return undefined
      for (let offset = 1; offset <= len; offset++) {
        const candidate = onlineSeats[(fromIdx + offset) % len]
        if (candidate && !disconnectedIds.includes(candidate.userId)) {
          return candidate
        }
      }
      return onlineSeats[(fromIdx + 1) % len]
    },
    [onlineSeats],
  )

  useEffect(() => {
    const incomingReaction = gs?.reaction
    if (!incomingReaction) return
    const isFromMe = incomingReaction.senderUserId
      ? incomingReaction.senderUserId === myUserId
      : incomingReaction.sender === myRole
    if (isFromMe) return
    if (lastSeenReactionIdRef.current === incomingReaction.id) return

    lastSeenReactionIdRef.current = incomingReaction.id
    const senderSeatName = incomingReaction.senderUserId
      ? onlineSeats.find((s) => s.userId === incomingReaction.senderUserId)?.username
      : undefined
    triggerOpponentEmojiDisplay(
      incomingReaction.emojiId,
      incomingReaction.id,
      senderSeatName,
    )
  }, [gs?.reaction, myRole, myUserId, onlineSeats, triggerOpponentEmojiDisplay])

  const handleSendEmoji = async (emojiId: ReactionEmojiId) => {
    if (!room || !gs) return
    const now = Date.now()
    if (now - emojiCooldownRef.current < 650) return
    emojiCooldownRef.current = now

    const payload = {
      id: `${myRole}-${now}-${Math.random().toString(36).slice(2, 6)}`,
      sender: myRole,
      senderUserId: myUserId,
      emojiId,
      sentAt: now,
    }

    await mutateStateOnServer(room.id, (latestRoom) => {
      if (!latestRoom.game_state) return null
      return {
        nextState: {
          ...latestRoom.game_state,
          reaction: payload,
        },
        nextStatus: latestRoom.status === 'finished' ? 'finished' : 'playing',
      }
    })
  }

  const totalRemoteMessages = useMemo(() => {
    const messages = gs?.chatMessages ?? []
    return messages.filter((m) =>
      m.senderUserId ? m.senderUserId !== myUserId : m.sender !== myRole,
    ).length
  }, [gs?.chatMessages, myUserId, myRole])

  const unreadChatCount = isChatOpen
    ? 0
    : Math.max(0, totalRemoteMessages - seenChatCount)

  useEffect(() => {
    if (!isChatOpen) return
    const timer = window.setTimeout(() => {
      setSeenChatCount(totalRemoteMessages)
      setIncomingChatToast(null)
      chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }, 60)
    return () => window.clearTimeout(timer)
  }, [isChatOpen, totalRemoteMessages, gs?.chatMessages?.length])

  const handleSendChatMessage = async (rawText: string) => {
    if (!room || !gs) return
    const cleaned = rawText.trim().slice(0, 140)
    if (!cleaned) return

    const now = Date.now()
    const senderName =
      user?.username ??
      mySeat?.username ??
      (isHost ? room.host_username : room.guest_username) ??
      'Oyunçu'

    const newMsg: OnlineChatMessage = {
      id: `${myRole}-chat-${now}-${Math.random().toString(36).slice(2, 6)}`,
      sender: myRole,
      senderUserId: myUserId,
      senderName,
      text: cleaned,
      sentAt: now,
    }

    lastSeenChatIdRef.current = newMsg.id
    setChatInput('')

    await mutateStateOnServer(room.id, (latestRoom) => {
      if (!latestRoom.game_state) return null
      return {
        nextState: {
          ...latestRoom.game_state,
          chatMessages: [...(latestRoom.game_state.chatMessages ?? []).slice(-39), newMsg],
        },
        nextStatus: latestRoom.status === 'finished' ? 'finished' : 'playing',
      }
    })
  }

  useEffect(() => {
    if (!room || room.status !== 'playing' || !gs) return
    const roundAnimKey = gs.roundNumber * 100000 + (gs.turnStartedAt ? 1 : 0)
    if (
      animatedRoundRef.current === gs.roundNumber &&
      gs.rootTile !== null
    ) {
      return
    }
    if (animatedRoundRef.current === roundAnimKey && gs.rootTile === null) {
      return
    }

    animatedRoundRef.current = gs.rootTile === null ? roundAnimKey : gs.roundNumber
    clearIntroTimers()

    if (gs.rootTile !== null || (typeof gs.turnStartedAt === 'number' && Date.now() > gs.turnStartedAt + 1500)) {
      return
    }

    const seatsForDeal = onlineSeats.length >= 2
      ? onlineSeats
      : [
          { userId: room.host_id, username: room.host_username, seatIndex: 0, team: null },
          { userId: room.guest_id ?? 'guest', username: room.guest_username ?? 'Rəqib', seatIndex: 1, team: null },
        ]
    const seatTotals = seatsForDeal.map((s) => getSeatHand(gs, s).length)
    const totalToDeal = seatTotals.reduce((a, b) => a + b, 0)
    const bazaarTotal = Math.max(0, gs.bazaar.length)
    const initialBazaar = gs?.bazaar ? [...gs.bazaar] : []

    const bootTimer = window.setTimeout(() => {
      setVisibleMyCount(0)
      setVisibleOppCount(0)
      setVisibleSeatCounts({})
      setVisibleBazaarCount(0)
      setUndealtCount(28)
      setFlyingTarget(null)
      setIsBazaarOpen(false)
      setLastDrawnHint(null)
      setBazaarSlots(initialBazaar)
      setDealPhase('shuffling')
      shuffleSoundStopRef.current = playShuffleSound(
        useAppStore.getState().soundEnabled,
      )
    }, 0)

    shuffleTimerRef.current = window.setTimeout(() => {
      shuffleTimerRef.current = null
      setDealPhase('dealing')
      readyFallbackTimerRef.current = window.setTimeout(() => {
        readyFallbackTimerRef.current = null
        setDealPhase((p) => (p === 'dealing' ? 'ready' : p))
      }, 4800)
      let step = 0
      const seatCursor = new Array(seatsForDeal.length).fill(0) as number[]

      dealIntervalRef.current = window.setInterval(() => {
        if (step >= totalToDeal) {
          if (dealIntervalRef.current) {
            window.clearInterval(dealIntervalRef.current)
            dealIntervalRef.current = null
          }
          setUndealtCount(0)
          setFlyingTarget(null)

          let bStep = 0
          setVisibleBazaarCount(0)
          dealIntervalRef.current = window.setInterval(() => {
            if (bStep >= bazaarTotal) {
              if (dealIntervalRef.current) {
                window.clearInterval(dealIntervalRef.current)
                dealIntervalRef.current = null
              }
              if (readyFallbackTimerRef.current) {
                window.clearTimeout(readyFallbackTimerRef.current)
                readyFallbackTimerRef.current = null
              }
              setVisibleBazaarCount(bazaarTotal)
              setFlyingTarget(null)
              setDealPhase('ready')
              return
            }
            playDrawSound(useAppStore.getState().soundEnabled)
            bStep += 1
            setVisibleBazaarCount(bStep)
            setFlyingTarget({ id: 500 + bStep, to: 'bazaar' })
          }, 85)
          return
        }

        playDrawSound(useAppStore.getState().soundEnabled)
        setUndealtCount(Math.max(0, 28 - step - 1))

        const seatIdx = step % seatsForDeal.length
        const targetSeat = seatsForDeal[seatIdx]
        seatCursor[seatIdx] += 1
        const newCount = seatCursor[seatIdx]

        if (targetSeat) {
          setVisibleSeatCounts((prev) => ({
            ...prev,
            [targetSeat.userId]: newCount,
          }))
          const relPos =
            (seatIdx - mySeatIndex + seatsForDeal.length) % seatsForDeal.length
          if (relPos === 0) {
            setVisibleMyCount(newCount)
            setFlyingTarget({ id: step, to: 'player', seat: 0 })
          } else {
            if (seatsForDeal.length <= 2) {
              setVisibleOppCount(newCount)
            }
            setFlyingTarget({ id: step, to: 'opponent', seat: relPos })
          }
        }

        step += 1
      }, 135)
    }, 1550)

    return () => {
      window.clearTimeout(bootTimer)
    }
  }, [room, gs, onlineSeats, mySeatIndex, getSeatHand, clearIntroTimers])

  const effectiveDealPhase: 'shuffling' | 'dealing' | 'ready' =
    gs && (gs.rootTile !== null || gs.roundSummary || gs.matchOver)
      ? 'ready'
      : dealPhase

  useEffect(() => {
    if (!gs?.matchOver) {
      recordedMatchRef.current = false
      return
    }
    if (recordedMatchRef.current) return
    recordedMatchRef.current = true

    if (myUserId && typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(`domino_pending_forfeit_${myUserId}`)
      } catch {
        // ignore storage errors
      }
    }

    if (gs.closedByOpponent && (isAdminOnline || gs.roundSummary?.winner === 'draw')) {
      return
    }

    let didIWin = false
    if (gs.closedByOpponent || gs.roundSummary?.reason === 'forfeit') {
      didIWin = Boolean(
        (isTeam2v2 && mySeat?.team && gs.roundSummary?.winnerTeam === mySeat.team) ||
          (gs.roundSummary?.winnerUserId && gs.roundSummary.winnerUserId === myUserId) ||
          (!isTeam2v2 &&
            onlineSeats.length <= 2 &&
            (gs.abandonedBy === oppRole ||
              (!gs.abandonedBy && gs.roundSummary?.winner === myRole))),
      )
    } else if (isTeam2v2 && mySeat?.team) {
      const myTeamScore = gs.teamScores?.[mySeat.team] ?? (mySeat.team === 'A' ? gs.hostScore : gs.guestScore)
      didIWin = myTeamScore >= targetMatchScore
    } else if (onlineSeats.length > 2) {
      const scoresMap = gs.scoresByUserId ?? {}
      const myFinal = scoresMap[myUserId] ?? (isHost ? gs.hostScore : gs.guestScore)
      const maxFinal = Math.max(...Object.values(scoresMap), myFinal)
      didIWin =
        gs.roundSummary?.reason === 'timeout'
          ? gs.roundSummary.winnerUserId === myUserId
          : myFinal >= targetMatchScore && myFinal === maxFinal
    } else {
      const myFinalScore = isHost ? gs.hostScore : gs.guestScore
      didIWin =
        gs.roundSummary?.reason === 'timeout'
          ? gs.roundSummary.winner === myRole
          : myFinalScore >= targetMatchScore
    }

    if (didIWin) playWinSound(soundEnabled)
    void recordMatchResult(didIWin)
  }, [
    gs,
    isHost,
    isAdminOnline,
    isTeam2v2,
    mySeat,
    myUserId,
    onlineSeats.length,
    myRole,
    oppRole,
    targetMatchScore,
    soundEnabled,
    recordMatchResult,
  ])

  useEffect(() => {
    if (!roomId || typeof window === 'undefined') return
    try {
      if (room?.status === 'finished' || gs?.matchOver || gs?.closedByOpponent) {
        window.sessionStorage.removeItem('domino_live_match_v2'); window.localStorage.removeItem('domino_live_match_v2'); window.localStorage.removeItem('domino_active_room_id')
      } else {
        window.localStorage.setItem('domino_active_room_id', roomId)
      }
    } catch {
      // ignore storage errors
    }
  }, [roomId, room?.status, gs?.matchOver, gs?.closedByOpponent])

  useEffect(() => {
    onlineMatchEndedRef.current = Boolean(gs?.matchOver || gs?.closedByOpponent)
  }, [gs?.matchOver, gs?.closedByOpponent])

  const latestAbandonCtxRef = useRef<{
    active: boolean
    roomId: string
    roomHostId: string
    gs: OnlineGameState | null
    myRole: 'host' | 'guest'
    myUserId: string
    isAdmin: boolean
  }>({ active: false, roomId: '', roomHostId: '', gs: null, myRole: 'host', myUserId: '', isAdmin: false })

  useEffect(() => {
    latestAbandonCtxRef.current = {
      active: Boolean(
        room &&
          gs &&
          room.status === 'playing' &&
          !gs.matchOver &&
          !gs.closedByOpponent,
      ),
      roomId: room?.id ?? '',
      roomHostId: room?.host_id ?? '',
      gs,
      myRole,
      myUserId,
      isAdmin: isAdminOnline,
    }
  }, [room, gs, myRole, myUserId, isAdminOnline])

  useEffect(() => {
    if (typeof window === 'undefined') return
    let sent = false
    const handlePageHide = () => {
      if (sent) return
      const ctx = latestAbandonCtxRef.current
      if (!ctx.active || !ctx.roomId || !ctx.gs) return
      sent = true
      try {
        window.sessionStorage.removeItem('domino_live_match_v2')
        window.localStorage.removeItem('domino_live_match_v2')
        window.localStorage.removeItem('domino_active_room_id')
        if (!ctx.isAdmin && ctx.myUserId) {
          window.localStorage.setItem(`domino_pending_forfeit_${ctx.myUserId}`, ctx.roomId)
        }
      } catch {
        // ignore storage errors
      }
      forfeitRoomKeepalive(
        ctx.roomId,
        ctx.gs,
        ctx.myRole,
        ctx.isAdmin,
        ctx.myUserId,
        ctx.roomHostId,
      )
    }
    window.addEventListener('pagehide', handlePageHide)
    return () => window.removeEventListener('pagehide', handlePageHide)
  }, [])

  const handleLeaveRoomRef = useRef<() => Promise<void>>(async () => {})

  useEffect(() => {
    if (typeof window === 'undefined') return
    const win = window as { __dominoMatchGuardActive?: boolean }
    win.__dominoMatchGuardActive = true

    if (!hasPushedHistoryGuardRef.current) {
      window.history.pushState({ dominoOnlineGuard: true }, '')
      hasPushedHistoryGuardRef.current = true
    }

    const handlePopState = () => {
      if (onlineMatchEndedRef.current) {
        win.__dominoMatchGuardActive = false
        hasPushedHistoryGuardRef.current = false
        void handleLeaveRoomRef.current()
        return
      }
      window.history.pushState({ dominoOnlineGuard: true }, '')
      setShowExitConfirm((prev) => !prev)
    }

    window.addEventListener('popstate', handlePopState)
    return () => {
      win.__dominoMatchGuardActive = false
      window.removeEventListener('popstate', handlePopState)
    }
  }, [])

  const requestLeaveMatch = () => {
    if (!gs || gs.matchOver || gs.closedByOpponent) {
      void handleLeaveRoom()
      return
    }
    setShowExitConfirm(true)
  }

  const handleLeaveRoom = async () => {
    try {
      window.sessionStorage.removeItem('domino_live_match_v2')
      window.localStorage.removeItem('domino_live_match_v2')
      window.localStorage.removeItem('domino_active_room_id')
      if (myUserId) {
        window.localStorage.removeItem(`domino_pending_forfeit_${myUserId}`)
      }
    } catch {
      // ignore storage errors
    }
    if (room && gs && !gs.matchOver && !gs.closedByOpponent) {
      recordedMatchRef.current = true
      if (!isAdminOnline) {
        void recordMatchResult(false)
      }
      await mutateStateOnServer(room.id, (latestRoom) => {
        const latestGs = latestRoom.game_state
        if (!latestGs || latestGs.matchOver || latestGs.closedByOpponent) return null
        return buildLeaveRoomGameState(
          latestGs,
          latestRoom.host_id,
          myRole,
          myUserId,
          isAdminOnline,
        )
      })
    } else if (room && gs) {
      await mutateStateOnServer(room.id, (latestRoom) => {
        const latestGs = latestRoom.game_state
        if (!latestGs) return null
        return {
          nextStatus: 'finished',
          nextState: {
            ...latestGs,
            closedByOpponent: true,
            rematchRequest: null,
            rematchVoterIds: [],
          },
        }
      })
    } else if (room && room.status !== 'finished') {
      await closeRoom(room.id)
    }
    try {
      window.sessionStorage.removeItem('domino_live_match_v2')
      window.localStorage.removeItem('domino_live_match_v2')
      window.localStorage.removeItem('domino_active_room_id')
    } catch {
      // ignore storage errors
    }
    if (typeof window !== 'undefined') {
      ;(window as { __dominoMatchGuardActive?: boolean }).__dominoMatchGuardActive = false
      hasPushedHistoryGuardRef.current = false
      window.history.replaceState({ dominoScreen: 'home' }, '')
    }
    setActiveRoomId(null)
    setScreen('home')
  }

  useEffect(() => {
    handleLeaveRoomRef.current = handleLeaveRoom
  })

  const inviteUrl = useMemo(() => {
    if (typeof window === 'undefined' || !room?.room_code) return ''
    return `${window.location.origin}${window.location.pathname}?room=${room.room_code}`
  }, [room?.room_code])

  const handleCopyCode = async () => {
    if (!room?.room_code) return
    await navigator.clipboard.writeText(room.room_code)
    setCopiedCode(true)
    setTimeout(() => setCopiedCode(false), 2000)
  }

  const handleCopyInviteLink = async () => {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
    } catch {
      const input = document.createElement('input')
      input.value = inviteUrl
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
    setCopiedLink(true)
    showToast('Dəvət linki kopyalandı!')
    setTimeout(() => setCopiedLink(false), 2200)
  }

    const handleOpenInGameInvite = async () => {
    setInviteModalOpen(true)
    if (!user?.id || user.isGuest) return
    setInviteFriendsLoading(true)
    const data = await fetchSocialOverview(user.id)
    setInviteFriendsLoading(false)
    setInviteFriends(data.friends)
  }

  const handleSendInGameInviteToFriend = async (friend: FriendItem) => {
    if (!user?.id || user.isGuest || !room?.room_code) return
    const variantTitle = onlineVariantCfg.shortLabel
    const playerCount = onlineSeats.length > 0 ? onlineSeats.length : (gs?.roomSettings?.maxPlayers ?? 2)
    await sendFriendMessage(
      user.id,
      friend.profile.id,
      `🎲 ${variantTitle} (${playerCount} nəfər) masasına dəvət! Otaq kodu: ${room.room_code}`,
    )
    await sendUserNotification(
      friend.profile.id,
      user.id,
      user.username,
      'game_invite',
      'Oyuna dəvət!',
      `${user.username} sizi ${variantTitle} (${playerCount} nəfər) masasına dəvət edir.`,
      { room_code: room.room_code },
    )
    setInvitedFriendIds((prev) => ({ ...prev, [friend.profile.id]: true }))
    showToast(`${friend.profile.username} adlı dosta oyundaxili dəvət göndərildi!`)
  }

  const handleShareInvite = async () => {
    if (!room?.room_code || !inviteUrl) return
    const shareText = `Domino Pro masasına qoşul! Otaq kodu: ${room.room_code}`
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: 'Domino Pro Dəvət',
          text: shareText,
          url: inviteUrl,
        })
        return
      } catch {
        // İstifadəçi paylaşımı bağladıqda və ya dəstəklənmədikdə WhatsApp keçidinə düşür
      }
    }
    const waUrl = `https://wa.me/?text=${encodeURIComponent(`${shareText}\n${inviteUrl}`)}`
    window.open(waUrl, '_blank', 'noopener,noreferrer')
  }

  const myHand: DominoTileData[] = useMemo(() => {
    if (!gs) return []
    if (gs.handsByUserId && gs.handsByUserId[myUserId]) {
      return gs.handsByUserId[myUserId]
    }
    return isHost ? gs.hostHand : gs.guestHand
  }, [gs, myUserId, isHost])

  const oppHand: DominoTileData[] = useMemo(() => {
    if (!gs) return []
    const firstOpp = otherSeats[0]
    if (firstOpp) return getSeatHand(gs, firstOpp)
    return isHost ? gs.guestHand : gs.hostHand
  }, [gs, otherSeats, getSeatHand, isHost])

  const displayedMyHand = useMemo(() => {
    const base = effectiveDealPhase === 'ready' ? myHand : myHand.slice(0, visibleMyCount)
    if (onlineUndoFlight?.direction === 'to-me') {
      return base.filter((t) => t.id !== onlineUndoFlight.tile.id)
    }
    return base
  }, [effectiveDealPhase, myHand, visibleMyCount, onlineUndoFlight])

  const displayedOppTiles = useMemo(
    () => (effectiveDealPhase === 'ready' ? oppHand : oppHand.slice(0, visibleOppCount)),
    [effectiveDealPhase, oppHand, visibleOppCount],
  )
  const displayedBazaarCount =
    effectiveDealPhase === 'ready' && gs ? gs.bazaar.length : 0

  const isMyTurn = Boolean(
    effectiveDealPhase === 'ready' &&
      gs &&
      !gs.roundSummary &&
      !gs.matchOver &&
      onlineUndoFlight === null &&
      playingFlight === null &&
      (activeTurnUserId ? activeTurnUserId === myUserId : gs.turn === myRole),
  )

  const isVisuallyMyTurn = Boolean(
    effectiveDealPhase === 'ready' &&
      gs &&
      !gs.roundSummary &&
      !gs.matchOver &&
      onlineUndoFlight === null &&
      (visualActiveUserId ? visualActiveUserId === myUserId : isMyTurn),
  )

  const playerCanMove = gs
    ? hasAnyLegalMove(myHand, gs.leftEnd, gs.rightEnd)
    : false

  const mustDrawFromBazaar = Boolean(
    isMyTurn && !playerCanMove && gs && gs.bazaar.length > 0,
  )

  useEffect(() => {
    if (!mustDrawFromBazaar) return
    const timer = window.setTimeout(() => {
      setIsBazaarOpen(true)
    }, 210)
    return () => window.clearTimeout(timer)
  }, [mustDrawFromBazaar])

  const finalizeRoundState = useCallback(
    (
      baseState: OnlineGameState,
      winnerInfo:
        | 'host'
        | 'guest'
        | 'draw'
        | {
            winnerRole?: 'host' | 'guest' | 'draw'
            winnerUserId?: string | null
            winnerTeam?: 'A' | 'B' | null
            winnerLabel?: string
          },
      reason: 'domino' | 'blocked' | 'timeout',
      bonusOnly = false,
    ): OnlineGameState => {
      const winnerRole =
        typeof winnerInfo === 'string'
          ? winnerInfo
          : (winnerInfo.winnerRole ?? 'draw')
      const winnerUserId =
        typeof winnerInfo === 'string'
          ? winnerInfo === 'host'
            ? (onlineSeats[0]?.userId ?? roomHostId ?? null)
            : winnerInfo === 'guest'
              ? (onlineSeats[1]?.userId ?? roomGuestId ?? null)
              : null
          : (winnerInfo.winnerUserId ?? null)
      const winnerTeam =
        typeof winnerInfo === 'string' ? null : (winnerInfo.winnerTeam ?? null)

      const pipsByUserId: Record<string, number> = {}
      const tilesByUserId: Record<string, DominoTileData[]> = {}
      onlineSeats.forEach((s) => {
        const hand = getSeatHand(baseState, s)
        tilesByUserId[s.userId] = [...hand]
        pipsByUserId[s.userId] = calculateHandPips(hand)
      })

      const hPips = calculateHandPips(baseState.hostHand)
      const gPips = calculateHandPips(baseState.guestHand)

      const nextScoresByUserId: Record<string, number> = {
        ...(baseState.scoresByUserId ?? {}),
      }
      onlineSeats.forEach((s) => {
        if (typeof nextScoresByUserId[s.userId] !== 'number') {
          nextScoresByUserId[s.userId] =
            s.seatIndex === 0 ? baseState.hostScore : baseState.guestScore
        }
      })

      const nextTeamScores = {
        A: baseState.teamScores?.A ?? baseState.hostScore,
        B: baseState.teamScores?.B ?? baseState.guestScore,
      }

      let points = 0
      let computedWinnerLabel =
        typeof winnerInfo === 'string' ? undefined : winnerInfo.winnerLabel

      if (isTeam2v2) {
        const resolvedTeam: 'A' | 'B' | null =
          winnerTeam ??
          (winnerUserId
            ? (onlineSeats.find((s) => s.userId === winnerUserId)?.team ?? null)
            : winnerRole === 'host'
              ? 'A'
              : winnerRole === 'guest'
                ? 'B'
                : null)
        const teamAPips = onlineSeats
          .filter((s) => s.team === 'A')
          .reduce((sum, s) => sum + (pipsByUserId[s.userId] ?? 0), 0)
        const teamBPips = onlineSeats
          .filter((s) => s.team === 'B')
          .reduce((sum, s) => sum + (pipsByUserId[s.userId] ?? 0), 0)

        if (resolvedTeam === 'A') {
          points = bonusOnly || reason === 'timeout' ? 0 : teamBPips
          nextTeamScores.A =
            reason === 'timeout'
              ? Math.max(nextTeamScores.A, targetMatchScore)
              : nextTeamScores.A + points
          onlineSeats
            .filter((s) => s.team === 'A')
            .forEach((s) => {
              nextScoresByUserId[s.userId] = nextTeamScores.A
            })
          computedWinnerLabel =
            computedWinnerLabel ??
            (bonusOnly ? 'Komanda A hədəf xala çatdı!' : 'Komanda A raundu qazandı!')
        } else if (resolvedTeam === 'B') {
          points = bonusOnly || reason === 'timeout' ? 0 : teamAPips
          nextTeamScores.B =
            reason === 'timeout'
              ? Math.max(nextTeamScores.B, targetMatchScore)
              : nextTeamScores.B + points
          onlineSeats
            .filter((s) => s.team === 'B')
            .forEach((s) => {
              nextScoresByUserId[s.userId] = nextTeamScores.B
            })
          computedWinnerLabel =
            computedWinnerLabel ??
            (bonusOnly ? 'Komanda B hədəf xala çatdı!' : 'Komanda B raundu qazandı!')
        }
      } else if (winnerUserId) {
        points =
          bonusOnly || reason === 'timeout'
            ? 0
            : onlineSeats.reduce(
                (sum, s) =>
                  s.userId === winnerUserId ? sum : sum + (pipsByUserId[s.userId] ?? 0),
                0,
              )
        nextScoresByUserId[winnerUserId] =
          reason === 'timeout'
            ? Math.max(nextScoresByUserId[winnerUserId] ?? 0, targetMatchScore)
            : (nextScoresByUserId[winnerUserId] ?? 0) + points
        const winnerSeatName =
          onlineSeats.find((s) => s.userId === winnerUserId)?.username ?? 'Oyunçu'
        if (!computedWinnerLabel && onlineSeats.length > 2) {
          computedWinnerLabel = bonusOnly
            ? `${winnerSeatName} hədəf xala çatdı!`
            : `${winnerSeatName} raundu qazandı!`
        }
      } else {
        points =
          bonusOnly || reason === 'timeout'
            ? 0
            : winnerRole === 'host'
              ? gPips
              : winnerRole === 'guest'
                ? hPips
                : 0
      }

      const hostUid = onlineSeats[0]?.userId ?? roomHostId ?? ''
      const guestUid = onlineSeats[1]?.userId ?? roomGuestId ?? ''
      const nextHostScore = isTeam2v2
        ? nextTeamScores.A
        : (nextScoresByUserId[hostUid] ??
          (reason === 'timeout' && winnerRole === 'host'
            ? Math.max(baseState.hostScore, targetMatchScore)
            : winnerRole === 'host'
              ? baseState.hostScore + points
              : baseState.hostScore))
      const nextGuestScore = isTeam2v2
        ? nextTeamScores.B
        : (nextScoresByUserId[guestUid] ??
          (reason === 'timeout' && winnerRole === 'guest'
            ? Math.max(baseState.guestScore, targetMatchScore)
            : winnerRole === 'guest'
              ? baseState.guestScore + points
              : baseState.guestScore))

      const isMatchDone =
        reason === 'timeout' ||
        (isTeam2v2
          ? nextTeamScores.A >= targetMatchScore || nextTeamScores.B >= targetMatchScore
          : Object.values(nextScoresByUserId).some((sc) => sc >= targetMatchScore) ||
            nextHostScore >= targetMatchScore ||
            nextGuestScore >= targetMatchScore)

      return {
        ...baseState,
        scoresByUserId: nextScoresByUserId,
        teamScores: nextTeamScores,
        hostScore: nextHostScore,
        guestScore: nextGuestScore,
        matchOver: isMatchDone,
        rematchRequest: null,
        undoSnapshot: null,
        undoRequest: null,
        roundSummary: {
          winner: winnerRole,
          winnerUserId,
          winnerTeam: isTeam2v2
            ? (winnerTeam ??
              (winnerUserId
                ? (onlineSeats.find((s) => s.userId === winnerUserId)?.team ?? null)
                : winnerRole === 'host'
                  ? 'A'
                  : winnerRole === 'guest'
                    ? 'B'
                    : null))
            : null,
          winnerLabel: computedWinnerLabel,
          reason,
          pointsAwarded: points,
          hostRemainingPips: hPips,
          guestRemainingPips: gPips,
          hostRemainingTiles: [...baseState.hostHand],
          guestRemainingTiles: [...baseState.guestHand],
          pipsByUserId,
          tilesByUserId,
        },
      }
    },
    [onlineSeats, roomHostId, roomGuestId, getSeatHand, isTeam2v2, targetMatchScore],
  )

  const executeOnlineMove = async (tile: DominoTileData, side: BoardSide) => {
    if (!room || !gs || !isMyTurn || moveLockRef.current) return
    if (!isOpeningMoveLegal(tile.id, myHand, gs.rootTile)) {
      playInvalidSound(soundEnabled)
      showToast(t('must_open_highest_double'))
      return
    }
    moveLockRef.current = true
    window.setTimeout(() => {
      moveLockRef.current = false
    }, 650)

    const targetRound = gs.roundNumber
    const snapshotBase = {
      hostScore: gs.hostScore,
      guestScore: gs.guestScore,
      scoresByUserId: gs.scoresByUserId ? { ...gs.scoresByUserId } : undefined,
      teamScores: gs.teamScores ? { ...gs.teamScores } : undefined,
      activeTurnUserId: gs.activeTurnUserId,
      turn: gs.turn,
    }

    if (typeof document !== 'undefined') {
      const sourceEl = document.querySelector(
        '[data-player-hand="true"] [data-tile-id="' + tile.id + '"]',
      ) as HTMLElement | null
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
    lastOwnTileIdRef.current = tile.id
    setLatestTileTone('emerald')
    setSelectedTileId(null)
    setReturningTileId(null)

    const updated = await mutateStateOnServer(room.id, (latestRoom) => {
      const latestGs = latestRoom.game_state
      if (
        !latestGs ||
        latestGs.roundNumber !== targetRound ||
        latestGs.roundSummary ||
        latestGs.matchOver
      ) {
        return null
      }
      if (latestGs.activeTurnUserId && latestGs.activeTurnUserId !== myUserId) {
        return null
      }
      const latestMyHand =
        (myUserId ? latestGs.handsByUserId?.[myUserId] : undefined) ??
        (isHost ? latestGs.hostHand : latestGs.guestHand)
      if (!latestMyHand.some((t) => t.id === tile.id)) {
        return null
      }
      if (!isOpeningMoveLegal(tile.id, latestMyHand, latestGs.rootTile)) {
        return null
      }

      const snapshot: UndoSnapshot = {
        ...snapshotBase,
        hostHand: [...latestGs.hostHand],
        guestHand: [...latestGs.guestHand],
        handsByUserId: latestGs.handsByUserId ? { ...latestGs.handsByUserId } : undefined,
        bazaar: [...latestGs.bazaar],
        rootTile: latestGs.rootTile,
        leftArm: [...latestGs.leftArm],
        rightArm: [...latestGs.rightArm],
        leftEnd: latestGs.leftEnd,
        rightEnd: latestGs.rightEnd,
        latestTileId: latestGs.latestTileId,
        hostScore: latestGs.hostScore,
        guestScore: latestGs.guestScore,
        scoresByUserId: latestGs.scoresByUserId ? { ...latestGs.scoresByUserId } : undefined,
        teamScores: latestGs.teamScores ? { ...latestGs.teamScores } : undefined,
        activeTurnUserId: latestGs.activeTurnUserId,
        turn: latestGs.turn,
      }

      let nextRoot = latestGs.rootTile
      const nextLeftArm = [...latestGs.leftArm]
      const nextRightArm = [...latestGs.rightArm]
      let nextLeftEnd = latestGs.leftEnd
      let nextRightEnd = latestGs.rightEnd

      if (nextRoot === null) {
        nextRoot = tile
        nextLeftEnd = tile.a
        nextRightEnd = tile.b
      } else if (side === 'left' && latestGs.leftEnd !== null) {
        const inward = tile.a === latestGs.leftEnd ? tile.a : tile.b
        const outward = tile.a === latestGs.leftEnd ? tile.b : tile.a
        nextLeftArm.push({ id: tile.id, inward, outward })
        nextLeftEnd = outward
      } else if (side === 'right' && latestGs.rightEnd !== null) {
        const inward = tile.a === latestGs.rightEnd ? tile.a : tile.b
        const outward = tile.a === latestGs.rightEnd ? tile.b : tile.a
        nextRightArm.push({ id: tile.id, inward, outward })
        nextRightEnd = outward
      }

      const updatedMyHand = latestMyHand.filter((t) => t.id !== tile.id)
      const nextHandsByUserId: Record<string, DominoTileData[]> = {
        ...(latestGs.handsByUserId ?? {}),
      }
      onlineSeats.forEach((s) => {
        if (!nextHandsByUserId[s.userId]) {
          nextHandsByUserId[s.userId] = getSeatHand(latestGs, s)
        }
      })
      if (myUserId) nextHandsByUserId[myUserId] = updatedMyHand

      const nextHostHand = isHost ? updatedMyHand : latestGs.hostHand
      const nextGuestHand = !isHost && mySeatIndex === 1 ? updatedMyHand : latestGs.guestHand

      const nextSeq = Math.max(latestGs.stateSeq ?? 0, lastLocalSeqRef.current) + 1
      lastLocalSeqRef.current = nextSeq

      const bonusPts = calculateOpenEndsBonus(
        activeVariant,
        nextRoot,
        nextLeftArm,
        nextRightArm,
      )
      const nextScoresByUserId: Record<string, number> = {
        ...(latestGs.scoresByUserId ?? {}),
      }
      onlineSeats.forEach((s) => {
        if (typeof nextScoresByUserId[s.userId] !== 'number') {
          nextScoresByUserId[s.userId] = getSeatScore(latestGs, s)
        }
      })
      const nextTeamScores = {
        A: latestGs.teamScores?.A ?? latestGs.hostScore,
        B: latestGs.teamScores?.B ?? latestGs.guestScore,
      }
      if (bonusPts > 0) {
        if (isTeam2v2 && mySeat?.team) {
          nextTeamScores[mySeat.team] += bonusPts
          onlineSeats
            .filter((s) => s.team === mySeat.team)
            .forEach((s) => {
              nextScoresByUserId[s.userId] = nextTeamScores[mySeat.team!]
            })
        } else if (myUserId) {
          nextScoresByUserId[myUserId] = (nextScoresByUserId[myUserId] ?? 0) + bonusPts
        }
        showToast(`+${bonusPts} xal (${onlineVariantCfg.shortLabel})!`)
      }

      const nextHostScoreWithBonus = isTeam2v2
        ? nextTeamScores.A
        : (nextScoresByUserId[onlineSeats[0]?.userId ?? latestRoom.host_id] ??
          latestGs.hostScore + (isHost ? bonusPts : 0))
      const nextGuestScoreWithBonus = isTeam2v2
        ? nextTeamScores.B
        : (nextScoresByUserId[onlineSeats[1]?.userId ?? latestRoom.guest_id ?? ''] ??
          latestGs.guestScore + (!isHost ? bonusPts : 0))

      const disconnectedIds = latestGs.disconnectedUserIds ?? []
      const nextSeat = getNextActiveSeat(mySeatIndex, disconnectedIds)
      const nextTurnUserId = nextSeat?.userId
      const nextTurnRole: 'host' | 'guest' =
        nextTurnUserId === latestRoom.host_id ? 'host' : 'guest'
      const nextTimeoutsByUserId = {
        ...(latestGs.timeoutsByUserId ?? {}),
        ...(myUserId ? { [myUserId]: 0 } : {}),
      }

      let nextState: OnlineGameState = {
        ...latestGs,
        chatMessages: latestGs.chatMessages ?? [],
        reaction: latestGs.reaction ?? null,
        variant: activeVariant,
        stateSeq: nextSeq,
        scoresByUserId: nextScoresByUserId,
        teamScores: nextTeamScores,
        handsByUserId: nextHandsByUserId,
        activeTurnUserId: nextTurnUserId,
        timeoutsByUserId: nextTimeoutsByUserId,
        hostScore: nextHostScoreWithBonus,
        guestScore: nextGuestScoreWithBonus,
        hostHand: nextHostHand,
        guestHand: nextGuestHand,
        rootTile: nextRoot,
        leftArm: nextLeftArm,
        rightArm: nextRightArm,
        leftEnd: nextLeftEnd,
        rightEnd: nextRightEnd,
        latestTileId: tile.id,
        turn: nextTurnRole,
        turnStartedAt: Date.now(),
        hostConsecutiveTimeouts: isHost ? 0 : (latestGs.hostConsecutiveTimeouts ?? 0),
        guestConsecutiveTimeouts: !isHost ? 0 : (latestGs.guestConsecutiveTimeouts ?? 0),
        undoSnapshot: latestRoom.is_private && onlineSeats.length === 2 ? snapshot : null,
        undoRequest: null,
      }

      const myTotalScore = isTeam2v2 && mySeat?.team
        ? nextTeamScores[mySeat.team]
        : (nextScoresByUserId[myUserId] ?? (isHost ? nextHostScoreWithBonus : nextGuestScoreWithBonus))

      const activeSeats = onlineSeats.filter((s) => !disconnectedIds.includes(s.userId))
      const seatsToCheckBlocked = activeSeats.length >= 2 ? activeSeats : onlineSeats

      if (myTotalScore >= targetMatchScore) {
        const finishedEmpty = updatedMyHand.length === 0
        nextState = finalizeRoundState(
          nextState,
          {
            winnerRole: myRole,
            winnerUserId: myUserId || (isHost ? latestRoom.host_id : latestRoom.guest_id),
            winnerTeam: mySeat?.team ?? null,
            winnerLabel: !finishedEmpty
              ? isTeam2v2
                ? `Komanda ${mySeat?.team ?? 'A'} hədəf xala çatdı!`
                : `${user?.username ?? mySeat?.username ?? 'Oyunçu'} hədəf xala çatdı!`
              : undefined,
          },
          'domino',
          !finishedEmpty,
        )
      } else if (updatedMyHand.length === 0) {
        nextState = finalizeRoundState(
          nextState,
          {
            winnerRole: myRole,
            winnerUserId: myUserId || (isHost ? latestRoom.host_id : latestRoom.guest_id),
            winnerTeam: mySeat?.team ?? null,
          },
          'domino',
        )
      } else if (
        latestGs.bazaar.length === 0 &&
        seatsToCheckBlocked.every((s) =>
          !hasAnyLegalMove(nextHandsByUserId[s.userId] ?? getSeatHand(nextState, s), nextLeftEnd, nextRightEnd),
        )
      ) {
        const blocked = evaluateBlockedRound(seatsToCheckBlocked, nextHandsByUserId, isTeam2v2)
        if (isTeam2v2) {
          nextState = finalizeRoundState(
            nextState,
            {
              winnerRole:
                blocked.winnerTeam === 'A'
                  ? 'host'
                  : blocked.winnerTeam === 'B'
                    ? 'guest'
                    : 'draw',
              winnerTeam: blocked.winnerTeam,
            },
            'blocked',
          )
        } else {
          const blockedWinnerRole = blocked.isTie
            ? 'draw'
            : blocked.winnerUserId === latestRoom.host_id
              ? 'host'
              : 'guest'
          nextState = finalizeRoundState(
            nextState,
            {
              winnerRole: blockedWinnerRole,
              winnerUserId: blocked.winnerUserId,
            },
            'blocked',
          )
        }
      }

      return {
        nextStatus: nextState.matchOver ? 'finished' : 'playing',
        nextState,
      }
    })

    if (updated?.game_state) {
      if (updated.game_state.roundSummary) {
        playTilePlaceSound(soundEnabled)
        setPlayingFlight(null)
      } else {
        setPlayingFlight({ tileId: tile.id, userId: myUserId })
      }
    }
  }

  const handleTurnTimeout = useCallback(
    async (timedOutUserId: string, isDisconnectedSkip = false) => {
      if (!room || !gs || gs.roundSummary || gs.matchOver) return

      const targetRound = gs.roundNumber
      const timedOutSeat =
        onlineSeats.find((s) => s.userId === timedOutUserId) ??
        (timedOutUserId === room.host_id ? onlineSeats[0] : onlineSeats[1])
      const timedOutSeatIdx = Math.max(
        0,
        onlineSeats.findIndex((s) => s.userId === timedOutSeat?.userId),
      )
      const timedOutRole: 'host' | 'guest' =
        timedOutSeat?.userId === room.host_id ? 'host' : 'guest'
      const nextSeat = getNextActiveSeat(timedOutSeatIdx, gs.disconnectedUserIds ?? [])
      const otherRole: 'host' | 'guest' =
        nextSeat?.userId === room.host_id ? 'host' : 'guest'

      setIsBazaarOpen(false)
      setLastDrawnHint(null)
      setSelectedTileId(null)

      if (isDisconnectedSkip) {
        await mutateStateOnServer(room.id, (latestRoom) => {
          const latestGs = latestRoom.game_state
          if (
            !latestGs ||
            latestGs.roundNumber !== targetRound ||
            latestGs.roundSummary ||
            latestGs.matchOver
          ) {
            return null
          }
          const nextSeq = Math.max(latestGs.stateSeq ?? 0, lastLocalSeqRef.current) + 1
          lastLocalSeqRef.current = nextSeq
          return {
            nextStatus: 'playing',
            nextState: {
              ...latestGs,
              chatMessages: latestGs.chatMessages ?? [],
              reaction: latestGs.reaction ?? null,
              stateSeq: nextSeq,
              activeTurnUserId: nextSeat?.userId,
              turn: otherRole,
              turnStartedAt: Date.now(),
            },
          }
        })
        return
      }

      let toastToShow: string | null = null
      let chosenTileForUi: DominoTileData | null = null
      let drawnTileForUi: DominoTileData | null = null
      let roundEnded = false

      const updated = await mutateStateOnServer(room.id, (latestRoom) => {
        const latestGs = latestRoom.game_state
        if (
          !latestGs ||
          latestGs.roundNumber !== targetRound ||
          latestGs.roundSummary ||
          latestGs.matchOver
        ) {
          return null
        }

        const disconnectedIds = latestGs.disconnectedUserIds ?? []
        const latestNextSeat = getNextActiveSeat(timedOutSeatIdx, disconnectedIds)
        const latestOtherRole: 'host' | 'guest' =
          latestNextSeat?.userId === latestRoom.host_id ? 'host' : 'guest'

        const prevTimeouts =
          latestGs.timeoutsByUserId?.[timedOutUserId] ??
          (timedOutRole === 'host'
            ? (latestGs.hostConsecutiveTimeouts ?? 0)
            : (latestGs.guestConsecutiveTimeouts ?? 0))
        const nextTimeouts = prevTimeouts + 1
        const nextTimeoutsByUserId = {
          ...(latestGs.timeoutsByUserId ?? {}),
          [timedOutUserId]: nextTimeouts,
        }

        const nextHostTimeouts =
          timedOutRole === 'host'
            ? nextTimeouts
            : (latestGs.hostConsecutiveTimeouts ?? 0)
        const nextGuestTimeouts =
          timedOutRole === 'guest'
            ? nextTimeouts
            : (latestGs.guestConsecutiveTimeouts ?? 0)

        const nextSeq = Math.max(latestGs.stateSeq ?? 0, lastLocalSeqRef.current) + 1
        lastLocalSeqRef.current = nextSeq

        if (nextTimeouts >= 2) {
          if (onlineSeats.length > 2) {
            const updatedBase: OnlineGameState = {
              ...latestGs,
              chatMessages: latestGs.chatMessages ?? [],
              reaction: latestGs.reaction ?? null,
              stateSeq: nextSeq,
              timeoutsByUserId: nextTimeoutsByUserId,
              hostConsecutiveTimeouts: nextHostTimeouts,
              guestConsecutiveTimeouts: nextGuestTimeouts,
            }
            const { nextState, nextStatus } = buildLeaveRoomGameState(
              updatedBase,
              latestRoom.host_id,
              timedOutRole,
              timedOutUserId,
              false,
            )
            toastToShow = `${timedOutSeat?.username ?? 'Oyunçu'} ardıcıl 2 dəfə vaxt itirdiyi üçün masadan çıxarıldı.`
            return { nextStatus, nextState }
          }

          const winState = finalizeRoundState(
            {
              ...latestGs,
              chatMessages: latestGs.chatMessages ?? [],
              reaction: latestGs.reaction ?? null,
              stateSeq: nextSeq,
              timeoutsByUserId: nextTimeoutsByUserId,
              hostConsecutiveTimeouts: nextHostTimeouts,
              guestConsecutiveTimeouts: nextGuestTimeouts,
            },
            {
              winnerRole: latestOtherRole,
              winnerUserId: latestNextSeat?.userId ?? null,
              winnerTeam: latestNextSeat?.team ?? null,
            },
            'timeout',
          )
          toastToShow =
            timedOutUserId === myUserId
              ? 'Ardıcıl 2 dəfə vaxt bitdi — texniki məğlubiyyət'
              : `${timedOutSeat?.username ?? 'Rəqib'} ardıcıl 2 dəfə vaxt itirdi!`
          return { nextStatus: 'finished', nextState: winState }
        }

        let activeHand = [
          ...(timedOutSeat
            ? getSeatHand(latestGs, timedOutSeat)
            : timedOutRole === 'host'
              ? latestGs.hostHand
              : latestGs.guestHand),
        ]
        let activeBazaar = [...latestGs.bazaar]

        let chosenTile: DominoTileData | null = null
        if (latestGs.rootTile === null) {
          const reqId = getMandatoryOpeningTileId(activeHand)
          chosenTile =
            activeHand.find((t) => t.id === reqId) ?? activeHand[0] ?? null
        } else {
          chosenTile =
            activeHand
              .filter((t) => canPlayTile(t, latestGs.leftEnd, latestGs.rightEnd))
              .sort((a, b) => b.a + b.b - (a.a + a.b))[0] ?? null
        }

        while (!chosenTile && activeBazaar.length > 0) {
          const [drawn, ...rest] = activeBazaar
          activeBazaar = rest
          activeHand.push(drawn)
          drawnTileForUi = drawn
          if (canPlayTile(drawn, latestGs.leftEnd, latestGs.rightEnd)) {
            chosenTile = drawn
          }
        }

        chosenTileForUi = chosenTile

        let nextRoot = latestGs.rootTile
        const nextLeftArm = [...latestGs.leftArm]
        const nextRightArm = [...latestGs.rightArm]
        let nextLeftEnd = latestGs.leftEnd
        let nextRightEnd = latestGs.rightEnd
        let nextLatestId = latestGs.latestTileId

        if (chosenTile) {
          const sides = getPlayableSides(chosenTile, latestGs.leftEnd, latestGs.rightEnd)
          const chosenSide = sides[0] ?? 'right'

          if (nextRoot === null) {
            nextRoot = chosenTile
            nextLeftEnd = chosenTile.a
            nextRightEnd = chosenTile.b
          } else if (chosenSide === 'left' && latestGs.leftEnd !== null) {
            const inward =
              chosenTile.a === latestGs.leftEnd ? chosenTile.a : chosenTile.b
            const outward =
              chosenTile.a === latestGs.leftEnd ? chosenTile.b : chosenTile.a
            nextLeftArm.push({ id: chosenTile.id, inward, outward })
            nextLeftEnd = outward
          } else if (chosenSide === 'right' && latestGs.rightEnd !== null) {
            const inward =
              chosenTile.a === latestGs.rightEnd ? chosenTile.a : chosenTile.b
            const outward =
              chosenTile.a === latestGs.rightEnd ? chosenTile.b : chosenTile.a
            nextRightArm.push({ id: chosenTile.id, inward, outward })
            nextRightEnd = outward
          }

          activeHand = activeHand.filter((t) => t.id !== chosenTile!.id)
          nextLatestId = chosenTile.id
        }

        const nextHandsByUserId: Record<string, DominoTileData[]> = {
          ...(latestGs.handsByUserId ?? {}),
        }
        onlineSeats.forEach((s) => {
          if (!nextHandsByUserId[s.userId]) {
            nextHandsByUserId[s.userId] = getSeatHand(latestGs, s)
          }
        })
        nextHandsByUserId[timedOutUserId] = activeHand

        const nextHostHand =
          timedOutRole === 'host' ? activeHand : latestGs.hostHand
        const nextGuestHand =
          timedOutRole === 'guest' && timedOutSeatIdx === 1
            ? activeHand
            : latestGs.guestHand

        const timeoutBonusPts = chosenTile
          ? calculateOpenEndsBonus(activeVariant, nextRoot, nextLeftArm, nextRightArm)
          : 0

        const nextScoresByUserId: Record<string, number> = {
          ...(latestGs.scoresByUserId ?? {}),
        }
        onlineSeats.forEach((s) => {
          if (typeof nextScoresByUserId[s.userId] !== 'number') {
            nextScoresByUserId[s.userId] = getSeatScore(latestGs, s)
          }
        })
        const nextTeamScores = {
          A: latestGs.teamScores?.A ?? latestGs.hostScore,
          B: latestGs.teamScores?.B ?? latestGs.guestScore,
        }
        if (timeoutBonusPts > 0) {
          if (isTeam2v2 && timedOutSeat?.team) {
            nextTeamScores[timedOutSeat.team] += timeoutBonusPts
            onlineSeats
              .filter((s) => s.team === timedOutSeat.team)
              .forEach((s) => {
                nextScoresByUserId[s.userId] = nextTeamScores[timedOutSeat.team!]
              })
          } else {
            nextScoresByUserId[timedOutUserId] =
              (nextScoresByUserId[timedOutUserId] ?? 0) + timeoutBonusPts
          }
        }

        const nextHostScoreTimeout = isTeam2v2
          ? nextTeamScores.A
          : (nextScoresByUserId[onlineSeats[0]?.userId ?? latestRoom.host_id] ??
            latestGs.hostScore + (timedOutRole === 'host' ? timeoutBonusPts : 0))
        const nextGuestScoreTimeout = isTeam2v2
          ? nextTeamScores.B
          : (nextScoresByUserId[onlineSeats[1]?.userId ?? latestRoom.guest_id ?? ''] ??
            latestGs.guestScore + (timedOutRole === 'guest' ? timeoutBonusPts : 0))

        let nextState: OnlineGameState = {
          ...latestGs,
          chatMessages: latestGs.chatMessages ?? [],
          reaction: latestGs.reaction ?? null,
          variant: activeVariant,
          stateSeq: nextSeq,
          scoresByUserId: nextScoresByUserId,
          teamScores: nextTeamScores,
          handsByUserId: nextHandsByUserId,
          activeTurnUserId: latestNextSeat?.userId,
          timeoutsByUserId: nextTimeoutsByUserId,
          hostScore: nextHostScoreTimeout,
          guestScore: nextGuestScoreTimeout,
          hostHand: nextHostHand,
          guestHand: nextGuestHand,
          bazaar: activeBazaar,
          rootTile: nextRoot,
          leftArm: nextLeftArm,
          rightArm: nextRightArm,
          leftEnd: nextLeftEnd,
          rightEnd: nextRightEnd,
          latestTileId: nextLatestId,
          turn: latestOtherRole,
          turnStartedAt: Date.now(),
          hostConsecutiveTimeouts: nextHostTimeouts,
          guestConsecutiveTimeouts: nextGuestTimeouts,
          undoSnapshot: null,
          undoRequest: null,
        }

        const timedOutScoreVal = isTeam2v2 && timedOutSeat?.team
          ? nextTeamScores[timedOutSeat.team]
          : (nextScoresByUserId[timedOutUserId] ??
            (timedOutRole === 'host' ? nextHostScoreTimeout : nextGuestScoreTimeout))

        const activeSeats = onlineSeats.filter((s) => !disconnectedIds.includes(s.userId))
        const seatsToCheckBlocked = activeSeats.length >= 2 ? activeSeats : onlineSeats

        if (timedOutScoreVal >= targetMatchScore) {
          const finishedEmpty = activeHand.length === 0
          nextState = finalizeRoundState(
            nextState,
            {
              winnerRole: timedOutRole,
              winnerUserId: timedOutUserId,
              winnerTeam: timedOutSeat?.team ?? null,
            },
            'domino',
            !finishedEmpty,
          )
        } else if (activeHand.length === 0) {
          nextState = finalizeRoundState(
            nextState,
            {
              winnerRole: timedOutRole,
              winnerUserId: timedOutUserId,
              winnerTeam: timedOutSeat?.team ?? null,
            },
            'domino',
          )
        } else if (
          activeBazaar.length === 0 &&
          seatsToCheckBlocked.every((s) =>
            !hasAnyLegalMove(nextHandsByUserId[s.userId] ?? getSeatHand(nextState, s), nextLeftEnd, nextRightEnd),
          )
        ) {
          const blocked = evaluateBlockedRound(seatsToCheckBlocked, nextHandsByUserId, isTeam2v2)
          if (isTeam2v2) {
            nextState = finalizeRoundState(
              nextState,
              {
                winnerRole:
                  blocked.winnerTeam === 'A'
                    ? 'host'
                    : blocked.winnerTeam === 'B'
                      ? 'guest'
                      : 'draw',
                winnerTeam: blocked.winnerTeam,
              },
              'blocked',
            )
          } else {
            nextState = finalizeRoundState(
              nextState,
              {
                winnerRole: blocked.isTie
                  ? 'draw'
                  : blocked.winnerUserId === latestRoom.host_id
                    ? 'host'
                    : 'guest',
                winnerUserId: blocked.winnerUserId,
              },
              'blocked',
            )
          }
        }

        roundEnded = Boolean(nextState.roundSummary)
        toastToShow =
          timedOutUserId === myUserId
            ? t('timeout_auto_move')
            : `${timedOutSeat?.username ?? 'Rəqib'} vaxtı bitirdi — növbə keçdi.`

        return {
          nextStatus: nextState.matchOver ? 'finished' : 'playing',
          nextState,
        }
      })

      if (drawnTileForUi) {
        const drawnId = (drawnTileForUi as DominoTileData).id
        setJustDrawnTileId(drawnId)
        window.setTimeout(() => setJustDrawnTileId((cur) => (cur === drawnId ? null : cur)), 650)
      }

      if (updated && chosenTileForUi) {
        const chosen = chosenTileForUi as DominoTileData
        if (typeof document !== 'undefined') {
          const selector =
            timedOutUserId === myUserId
              ? '[data-player-hand="true"] [data-tile-id="' + chosen.id + '"]'
              : `[data-opp-seat="${timedOutUserId}"] [data-tile-id="${chosen.id}"]`
          const sourceEl =
            (document.querySelector(selector) as HTMLElement | null) ??
            (document.querySelector(`[data-opp-seat="${timedOutUserId}"]`) as HTMLElement | null)
          if (sourceEl) {
            const rect = sourceEl.getBoundingClientRect()
            if (rect.width > 0 && rect.height > 0) {
              setLatestTileOrigin({
                tileId: chosen.id,
                clientX: rect.left + rect.width / 2,
                clientY: rect.top + rect.height / 2,
              })
            }
          }
        }
        lastOwnTileIdRef.current = chosen.id
        setLatestTileTone(getOnlineSeatTone(timedOutUserId))
        if (roundEnded) {
          playTilePlaceSound(soundEnabled)
          setPlayingFlight(null)
        } else {
          setPlayingFlight({ tileId: chosen.id, userId: timedOutUserId })
        }
      }

      if (toastToShow) {
        showToast(toastToShow)
      }
    },
    [
      room,
      gs,
      onlineSeats,
      myUserId,
      isTeam2v2,
      activeVariant,
      targetMatchScore,
      getNextActiveSeat,
      getSeatHand,
      getSeatScore,
      getOnlineSeatTone,
      finalizeRoundState,
      soundEnabled,
      showToast,
      mutateStateOnServer,
      t,
    ],
  )

  useEffect(() => {
    timeoutCallbackRef.current = (uid, isDisconnectedSkip) => {
      void handleTurnTimeout(uid, isDisconnectedSkip)
    }
  }, [handleTurnTimeout])

  const isTimerPaused =
    effectiveDealPhase !== 'ready' ||
    !gs ||
    Boolean(gs.roundSummary) ||
    Boolean(gs.matchOver) ||
    onlineUndoFlight !== null

  // Geri sayım taymeri (otaq ayarına uyğun)
  useEffect(() => {
    if (isTimerPaused || !gs) return

    const startedAt = gs.turnStartedAt ?? Date.now()
    const currentTurnUid =
      activeTurnUserId ?? (gs.turn === 'host' ? roomHostId : roomGuestId) ?? ''
    const currentTurnIdx = Math.max(
      0,
      onlineSeats.findIndex((s) => s.userId === currentTurnUid),
    )
    const disconnectedIds = gs.disconnectedUserIds ?? []
    const isCurrentTurnDisconnected = disconnectedIds.includes(currentTurnUid)
    const fallbackSeatUid =
      getNextActiveSeat(currentTurnIdx, disconnectedIds)?.userId ?? ''
    const turnKey = `${gs.roundNumber}-${currentTurnUid}-${startedAt}`

    const tick = () => {
      const { remainingSec, elapsedMs } = computeRemainingTurnSeconds(
        startedAt,
        turnDurationSec,
        Date.now(),
      )
      setSecondsLeft(remainingSec)

      if (
        isCurrentTurnDisconnected &&
        currentTurnUid &&
        myUserId === fallbackSeatUid &&
        elapsedMs >= 600 &&
        timeoutHandledTurnKeyRef.current !== turnKey
      ) {
        timeoutHandledTurnKeyRef.current = turnKey
        timeoutCallbackRef.current?.(currentTurnUid, true)
      } else if (
        currentTurnUid &&
        currentTurnUid === myUserId &&
        elapsedMs >= turnDurationSec * 1000 &&
        timeoutHandledTurnKeyRef.current !== turnKey
      ) {
        timeoutHandledTurnKeyRef.current = turnKey
        timeoutCallbackRef.current?.(currentTurnUid, false)
      } else if (
        currentTurnUid &&
        currentTurnUid !== myUserId &&
        myUserId === fallbackSeatUid &&
        elapsedMs >= (turnDurationSec + 4) * 1000 &&
        timeoutHandledTurnKeyRef.current !== turnKey
      ) {
        timeoutHandledTurnKeyRef.current = turnKey
        timeoutCallbackRef.current?.(currentTurnUid, false)
      }
    }

    const initTickTimer = window.setTimeout(tick, 0)
    const timer = window.setInterval(tick, 250)
    return () => {
      window.clearTimeout(initTickTimer)
      window.clearInterval(timer)
    }
  }, [
    isTimerPaused,
    gs,
    turnDurationSec,
    activeTurnUserId,
    roomHostId,
    roomGuestId,
    onlineSeats,
    getNextActiveSeat,
    myUserId,
  ])

  const displaySecondsLeft = isTimerPaused ? turnDurationSec : secondsLeft

  const handleSelectTile = (tile: DominoTileData) => {
    if (!isMyTurn || !gs) return
    if (!isOpeningMoveLegal(tile.id, myHand, gs.rootTile)) {
      playInvalidSound(soundEnabled)
      showToast(t('must_open_highest_double'))
      return
    }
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

    if (
      sides.length === 1 ||
      (gs.leftEnd === gs.rightEnd &&
        (activeVariant !== 'telefon' ||
          (gs.leftArm.length === 0 && gs.rightArm.length === 0)))
    ) {
      setSelectedTileId(null)
      void executeOnlineMove(tile, sides[0] ?? 'right')
      return
    }

    setSelectedTileId((prev) => (prev === tile.id ? null : tile.id))
  }

  const handlePickOnlineBazaarTile = async (index: number) => {
    if (
      !room ||
      !gs ||
      !isMyTurn ||
      index < 0 ||
      index >= gs.bazaar.length
    ) {
      return
    }
    playDrawSound(soundEnabled)

    const targetTileId = gs.bazaar[index]?.id
    let drawnResult: DominoTileData | null = null
    let remainingBazaarCount = 0
    let matchesEnds = false

    const updated = await mutateStateOnServer(room.id, (latestRoom) => {
      const latestGs = latestRoom.game_state
      if (
        !latestGs ||
        latestGs.roundSummary ||
        latestGs.matchOver ||
        (latestGs.activeTurnUserId && latestGs.activeTurnUserId !== myUserId)
      ) {
        return null
      }
      const liveIdx = targetTileId
        ? latestGs.bazaar.findIndex((t) => t.id === targetTileId)
        : index
      const resolvedIdx =
        liveIdx >= 0 ? liveIdx : index < latestGs.bazaar.length ? index : -1
      if (resolvedIdx < 0) return null

      const drawn = latestGs.bazaar[resolvedIdx]
      const restBazaar = latestGs.bazaar.filter((_, idx) => idx !== resolvedIdx)
      const latestMyHand =
        (myUserId ? latestGs.handsByUserId?.[myUserId] : undefined) ??
        (isHost ? latestGs.hostHand : latestGs.guestHand)
      const nextMyHand = [...latestMyHand, drawn]

      const nextSeq = Math.max(latestGs.stateSeq ?? 0, lastLocalSeqRef.current) + 1
      lastLocalSeqRef.current = nextSeq

      const nextHandsByUserId: Record<string, DominoTileData[]> = {
        ...(latestGs.handsByUserId ?? {}),
      }
      if (myUserId) nextHandsByUserId[myUserId] = nextMyHand

      drawnResult = drawn
      remainingBazaarCount = restBazaar.length
      matchesEnds = canPlayTile(drawn, latestGs.leftEnd, latestGs.rightEnd)

      return {
        nextStatus: 'playing',
        nextState: {
          ...latestGs,
          chatMessages: latestGs.chatMessages ?? [],
          reaction: latestGs.reaction ?? null,
          stateSeq: nextSeq,
          handsByUserId: nextHandsByUserId,
          hostHand: isHost ? nextMyHand : latestGs.hostHand,
          guestHand: !isHost && mySeatIndex === 1 ? nextMyHand : latestGs.guestHand,
          bazaar: restBazaar,
          turnStartedAt: Date.now(),
          undoSnapshot: null,
          undoRequest: null,
        },
      }
    })

    if (!updated || !drawnResult) return
    const resolvedDrawn = drawnResult as DominoTileData
    setJustDrawnTileId(resolvedDrawn.id)
    window.setTimeout(
      () => setJustDrawnTileId((cur) => (cur === resolvedDrawn.id ? null : cur)),
      650,
    )

    if (matchesEnds) {
      setLastDrawnHint(null)
      setIsBazaarOpen(false)
    } else if (remainingBazaarCount > 0) {
      setLastDrawnHint(
        `Seçilən daş (${resolvedDrawn.a}|${resolvedDrawn.b}) uyğun gəlmədi — başqa daş seçin`,
      )
    } else {
      setLastDrawnHint(null)
      setIsBazaarOpen(false)
    }
  }

  const handlePassTurn = async () => {
    if (!room || !gs || !isMyTurn || gs.bazaar.length > 0) return
    const targetRound = gs.roundNumber

    await mutateStateOnServer(room.id, (latestRoom) => {
      const latestGs = latestRoom.game_state
      if (
        !latestGs ||
        latestGs.roundNumber !== targetRound ||
        latestGs.roundSummary ||
        latestGs.matchOver ||
        latestGs.bazaar.length > 0 ||
        (latestGs.activeTurnUserId && latestGs.activeTurnUserId !== myUserId)
      ) {
        return null
      }

      const nextSeq = Math.max(latestGs.stateSeq ?? 0, lastLocalSeqRef.current) + 1
      lastLocalSeqRef.current = nextSeq

      const disconnectedIds = latestGs.disconnectedUserIds ?? []
      const nextSeat = getNextActiveSeat(mySeatIndex, disconnectedIds)
      const nextTurnUserId = nextSeat?.userId
      const nextTurnRole: 'host' | 'guest' =
        nextTurnUserId === latestRoom.host_id ? 'host' : 'guest'

      let nextState: OnlineGameState = {
        ...latestGs,
        chatMessages: latestGs.chatMessages ?? [],
        reaction: latestGs.reaction ?? null,
        stateSeq: nextSeq,
        activeTurnUserId: nextTurnUserId,
        timeoutsByUserId: {
          ...(latestGs.timeoutsByUserId ?? {}),
          ...(myUserId ? { [myUserId]: 0 } : {}),
        },
        turn: nextTurnRole,
        turnStartedAt: Date.now(),
        hostConsecutiveTimeouts: isHost ? 0 : (latestGs.hostConsecutiveTimeouts ?? 0),
        guestConsecutiveTimeouts: !isHost ? 0 : (latestGs.guestConsecutiveTimeouts ?? 0),
        undoSnapshot: null,
        undoRequest: null,
      }

      const activeSeats = onlineSeats.filter((s) => !disconnectedIds.includes(s.userId))
      const seatsToCheck = activeSeats.length >= 2 ? activeSeats : onlineSeats

      const anyoneCanMove = seatsToCheck.some((s) =>
        hasAnyLegalMove(getSeatHand(latestGs, s), latestGs.leftEnd, latestGs.rightEnd),
      )

      if (!anyoneCanMove) {
        const handsMap: Record<string, DominoTileData[]> = {}
        seatsToCheck.forEach((s) => {
          handsMap[s.userId] = getSeatHand(latestGs, s)
        })
        const blocked = evaluateBlockedRound(seatsToCheck, handsMap, isTeam2v2)
        if (isTeam2v2) {
          nextState = finalizeRoundState(
            nextState,
            {
              winnerRole:
                blocked.winnerTeam === 'A'
                  ? 'host'
                  : blocked.winnerTeam === 'B'
                    ? 'guest'
                    : 'draw',
              winnerTeam: blocked.winnerTeam,
            },
            'blocked',
          )
        } else {
          nextState = finalizeRoundState(
            nextState,
            {
              winnerRole: blocked.isTie
                ? 'draw'
                : blocked.winnerUserId === latestRoom.host_id
                  ? 'host'
                  : 'guest',
              winnerUserId: blocked.winnerUserId,
            },
            'blocked',
          )
        }
      }

      return {
        nextStatus: nextState.matchOver ? 'finished' : 'playing',
        nextState,
      }
    })
  }

  const handleRequestUndo = async () => {
    if (
      !room ||
      !gs ||
      !room.is_private ||
      onlineSeats.length > 2 ||
      gs.roundSummary ||
      gs.turn !== oppRole ||
      !gs.undoSnapshot ||
      gs.undoRequest
    ) {
      return
    }

    await mutateStateOnServer(room.id, (latestRoom) => {
      const latestGs = latestRoom.game_state
      if (
        !latestGs ||
        latestGs.roundSummary ||
        latestGs.turn !== oppRole ||
        !latestGs.undoSnapshot ||
        latestGs.undoRequest
      ) {
        return null
      }
      const nextSeq = Math.max(latestGs.stateSeq ?? 0, lastLocalSeqRef.current) + 1
      lastLocalSeqRef.current = nextSeq

      return {
        nextStatus: 'playing',
        nextState: {
          ...latestGs,
          chatMessages: latestGs.chatMessages ?? [],
          reaction: latestGs.reaction ?? null,
          stateSeq: nextSeq,
          undoRequest: {
            id: `undo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            requester: myRole,
            requesterUserId: myUserId,
            status: 'pending',
          },
        },
      }
    })
  }

  const handleRespondUndo = async (approve: boolean) => {
    if (
      !room ||
      !gs ||
      !gs.undoRequest ||
      gs.undoRequest.requester !== oppRole
    ) {
      return
    }

    let returnedTileForUi: DominoTileData | null = null
    await mutateStateOnServer(room.id, (latestRoom) => {
      const latestGs = latestRoom.game_state
      if (
        !latestGs ||
        !latestGs.undoRequest ||
        latestGs.undoRequest.requester !== oppRole
      ) {
        return null
      }

      const nextSeq = Math.max(latestGs.stateSeq ?? 0, lastLocalSeqRef.current) + 1
      lastLocalSeqRef.current = nextSeq

      if (approve && latestGs.undoSnapshot) {
        const snap = latestGs.undoSnapshot
        const oppSnapHand = oppRole === 'host' ? snap.hostHand : snap.guestHand
        const oppCurHand = oppRole === 'host' ? latestGs.hostHand : latestGs.guestHand
        returnedTileForUi =
          oppSnapHand.find((t) => !oppCurHand.some((c) => c.id === t.id)) ?? null

        const oppUid =
          snap.activeTurnUserId ??
          (oppRole === 'host'
            ? latestRoom.host_id
            : (latestRoom.guest_id ?? otherSeats[0]?.userId))
        const restoredHandsByUserId = snap.handsByUserId ?? {
          ...(latestGs.handsByUserId ?? {}),
          ...(latestRoom.host_id ? { [latestRoom.host_id]: snap.hostHand } : {}),
          ...(latestRoom.guest_id ? { [latestRoom.guest_id]: snap.guestHand } : {}),
        }

        return {
          nextStatus: 'playing',
          nextState: {
            ...latestGs,
            chatMessages: latestGs.chatMessages ?? [],
            reaction: latestGs.reaction ?? null,
            stateSeq: nextSeq,
            handsByUserId: restoredHandsByUserId,
            activeTurnUserId: oppUid,
            hostHand: snap.hostHand,
            guestHand: snap.guestHand,
            bazaar: snap.bazaar,
            rootTile: snap.rootTile,
            leftArm: snap.leftArm,
            rightArm: snap.rightArm,
            leftEnd: snap.leftEnd,
            rightEnd: snap.rightEnd,
            latestTileId: snap.latestTileId,
            hostScore: snap.hostScore ?? latestGs.hostScore,
            guestScore: snap.guestScore ?? latestGs.guestScore,
            scoresByUserId: snap.scoresByUserId ?? latestGs.scoresByUserId,
            teamScores: snap.teamScores ?? latestGs.teamScores,
            turn: snap.turn ?? oppRole,
            turnStartedAt: Date.now(),
            undoSnapshot: null,
            undoRequest: null,
          },
        }
      }

      return {
        nextStatus: 'playing',
        nextState: {
          ...latestGs,
          chatMessages: latestGs.chatMessages ?? [],
          reaction: latestGs.reaction ?? null,
          stateSeq: nextSeq,
          undoSnapshot: null,
          undoRequest: null,
        },
      }
    })

    if (returnedTileForUi) {
      triggerOnlineUndoFlight(returnedTileForUi, 'to-opp')
    }
  }

  const handleNextOnlineRound = async () => {
    if (!room || !gs) return
    const targetRound = gs.roundNumber
    await mutateStateOnServer(room.id, (latestRoom) => {
      const latestGs = latestRoom.game_state
      if (
        !latestGs ||
        latestGs.roundNumber !== targetRound ||
        !latestGs.roundSummary ||
        latestGs.matchOver
      ) {
        return null
      }
      const seats = latestGs.seats && latestGs.seats.length > 0 ? latestGs.seats : onlineSeats
      const freshBase = buildInitialOnlineGameState(
        latestGs.roundNumber + 1,
        latestGs.hostScore,
        latestGs.guestScore,
        normalizeDominoVariant(latestGs.variant ?? activeVariant),
        seats,
        latestGs.roomSettings,
        latestGs.scoresByUserId,
        latestGs.teamScores,
      )
      const disconnectedIds = latestGs.disconnectedUserIds ?? []
      return {
        nextStatus: 'playing',
        nextState: {
          ...freshBase,
          disconnectedUserIds: disconnectedIds,
          chatMessages: latestGs.chatMessages ?? [],
        },
      }
    })
  }

  const handleRematchAction = async () => {
    if (!room || !gs || !gs.matchOver || gs.closedByOpponent) return

    const updated = await mutateStateOnServer(room.id, (latestRoom) => {
      const latestGs = latestRoom.game_state
      if (!latestGs || !latestGs.matchOver || latestGs.closedByOpponent) return null

      const seats = latestGs.seats && latestGs.seats.length > 0 ? latestGs.seats : onlineSeats
      const disconnectedIds = latestGs.disconnectedUserIds ?? []
      const activeSeats = seats.filter((s) => !disconnectedIds.includes(s.userId))
      const rematchSeats = activeSeats.length >= 2 ? activeSeats : seats
      const existingVoters = new Set<string>(latestGs.rematchVoterIds ?? [])

      // Legacy 2P compatibility: if opponent had rematchRequest set
      if (latestGs.rematchRequest === oppRole) {
        const oppUid = seats.find((s) =>
          oppRole === 'host' ? s.userId === latestRoom.host_id : s.userId !== latestRoom.host_id,
        )?.userId
        if (oppUid) existingVoters.add(oppUid)
      }
      if (myUserId) existingVoters.add(myUserId)

      const voterList = Array.from(existingVoters)
      const everyoneAgreed = rematchSeats.every((s) => existingVoters.has(s.userId))

      if (everyoneAgreed && rematchSeats.length >= 2) {
        const freshMatch = buildInitialOnlineGameState(
          1,
          0,
          0,
          normalizeDominoVariant(latestGs.variant ?? activeVariant),
          rematchSeats.map((s, idx) => ({
            ...s,
            seatIndex: idx,
            team:
              rematchSeats.length === 4 && latestGs.roomSettings?.isTeam2v2
                ? idx % 2 === 0
                  ? 'A'
                  : 'B'
                : null,
          })),
          latestGs.roomSettings
            ? {
                ...latestGs.roomSettings,
                maxPlayers:
                  rematchSeats.length === 3 || rematchSeats.length === 4
                    ? rematchSeats.length
                    : 2,
                isTeam2v2:
                  rematchSeats.length === 4
                    ? Boolean(latestGs.roomSettings.isTeam2v2)
                    : false,
              }
            : undefined,
        )
        return {
          nextStatus: 'playing',
          nextState: {
            ...freshMatch,
            chatMessages: latestGs.chatMessages ?? [],
          },
        }
      }

      return {
        nextStatus: 'finished',
        nextState: {
          ...latestGs,
          rematchRequest: latestGs.rematchRequest ?? myRole,
          rematchVoterIds: voterList,
        },
      }
    })

    if (updated?.status === 'playing' && !updated.game_state?.matchOver) {
      animatedRoundRef.current = null
      setRevealedSummaryKey(null)
    }
  }

  const selectedTile = myHand.find((t) => t.id === selectedTileId) ?? null
  const validDropSides = useMemo(
    () =>
      selectedTile && isMyTurn && gs
        ? getPlayableSides(selectedTile, gs.leftEnd, gs.rightEnd)
        : [],
    [selectedTile, isMyTurn, gs],
  )

  const loserRemainingTiles: DominoTileData[] = useMemo(() => {
    if (!gs?.roundSummary) return []
    if (onlineSeats.length > 2 && gs.roundSummary.tilesByUserId) {
      const winnerUid = gs.roundSummary.winnerUserId
      return Object.entries(gs.roundSummary.tilesByUserId)
        .filter(([uid]) => uid !== winnerUid)
        .flatMap(([, tiles]) => tiles)
    }
    const hostTiles = gs.roundSummary.hostRemainingTiles ?? gs.hostHand
    const guestTiles = gs.roundSummary.guestRemainingTiles ?? gs.guestHand
    if (gs.roundSummary.winner === 'host') return guestTiles
    if (gs.roundSummary.winner === 'guest') return hostTiles
    return []
  }, [gs, onlineSeats.length])

  if (!room) {
    return (
      <div
        className={`h-dvh overflow-hidden bg-gradient-to-b ${tableGradient} flex flex-col items-center justify-center p-4 text-center`}
      >
        <div className="w-full max-w-sm rounded-3xl bg-[#0b3f30]/95 border-2 border-amber-400/40 p-6 shadow-2xl space-y-4">
          <Loader2 className="w-10 h-10 text-amber-400 animate-spin mx-auto" />
          <div className="text-sm font-extrabold text-amber-300">
            Oyun masası hazırlanır...
          </div>
          <button
            type="button"
            onClick={() => void handleLeaveRoom()}
            className="w-full py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-extrabold cursor-pointer"
          >
            Otaqdan çıx
          </button>
        </div>
      </div>
    )
  }

  if (room.status === 'waiting') {
    const standbyOffsets = SHUFFLE_OFFSETS.slice(0, 14)
    return (
      <div
        className={`fixed inset-0 h-full overflow-hidden bg-gradient-to-b ${tableGradient} flex flex-col justify-between px-2.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-3.5 select-none`}
      >
        {/* Arxa fonda hazır oyun masası və daşlar */}
        <div className="flex items-center justify-between max-w-4xl w-full mx-auto h-13 shrink-0 opacity-75 pointer-events-none">
          <div className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs font-bold text-emerald-100">
            Çıx
          </div>
          <div className="px-4 py-1.5 rounded-full bg-black/45 border border-amber-400/30 text-xs font-black text-amber-300">
            SİZ 0 - 0 RƏQİB
          </div>
          <div className="px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-xs font-bold text-emerald-200">
            Masa Hazırdır
          </div>
        </div>

        <div className="relative flex-1 min-h-0 my-1 flex flex-col overflow-hidden pointer-events-none">
          <GameBoard
            rootTile={null}
            leftArm={[]}
            rightArm={[]}
            latestTileId={null}
            tileTheme={tileTheme}
            tableBorderClass={tableBorder}
            validDropSides={[]}
            onSelectDropSide={() => {}}
            statusBanner="Rəqib qoşulduqda daşlar qarışdırılıb paylanacaq"
            isPlayerTurn={false}
          />

          <div className="absolute inset-0 z-10 flex items-center justify-center">
            <div className="relative w-64 h-48 flex items-center justify-center">
              {standbyOffsets.map((cfg, idx) => {
                const spreadX = Math.round(cfg.stopX * 0.42)
                const spreadY = Math.round(cfg.stopY * 0.42)
                const tilt = Math.round(cfg.stopRot * 0.25)
                return (
                  <div
                    key={`standby-tile-${idx}`}
                    style={{
                      transform: `translate(${spreadX}px, ${spreadY}px) rotate(${tilt}deg)`,
                      zIndex: idx + 1,
                    }}
                    className="absolute"
                  >
                    <DominoTile
                      top={0}
                      bottom={0}
                      faceDown
                      theme={tileTheme}
                      size="sm"
                    />
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        <div className="max-w-4xl w-full mx-auto h-14 shrink-0 flex items-center justify-center opacity-70 pointer-events-none">
          <div className="px-4 py-2 rounded-2xl bg-black/35 border border-white/10 text-xs font-bold text-emerald-100/75">
            Daşlar masada gözləyir...
          </div>
        </div>

        {/* Ön planda rəqib gözləmə və dəvət kartı */}
        <div className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[3px] flex items-center justify-center p-4 text-center">
          <div className="w-full max-w-sm max-h-[92dvh] overflow-y-auto rounded-3xl bg-[#0b3f30]/95 border-2 border-amber-400/45 p-5 sm:p-6 shadow-2xl space-y-4">
            <Loader2 className="w-12 h-12 text-amber-400 animate-spin mx-auto" />

            <div>
              <h2 className="text-xl font-black text-amber-300">
                Rəqib gözlənilir...
              </h2>
              <p className="text-xs text-emerald-100/80 mt-1">
                Dostunuz dəvət linkinə toxunan kimi kod yazmadan birbaşa masaya
                qoşulacaq.
              </p>
            </div>

            {room?.room_code && (
              <div className="p-4 rounded-2xl bg-[#052219] border border-amber-400/30 space-y-3">
                <div>
                  <div className="text-[11px] text-emerald-200/75 uppercase font-bold">
                    Otaq Kodu
                  </div>
                  <div className="text-3xl font-black tracking-[0.25em] text-amber-300 mt-0.5">
                    {room.room_code}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-extrabold text-emerald-200/85">
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300">
                    {onlineVariantCfg.shortLabel}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-400/15 border border-sky-400/30 text-sky-200">
                    {onlineSeats.length}/{configuredMaxPlayers} oyunçu
                  </span>
                  {configuredMaxPlayers >= 3 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-400/15 border border-purple-400/30 text-purple-200">
                      {isTeam2v2 ? '2×2 Komanda' : `${configuredMaxPlayers} Nəfər Təkli`}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-left">
                  {Array.from({ length: configuredMaxPlayers }).map((_, seatIdx) => {
                    const occupant = onlineSeats[seatIdx]
                    const teamTag = isTeam2v2 ? (seatIdx % 2 === 0 ? 'Komanda A' : 'Komanda B') : null
                    return (
                      <div
                        key={seatIdx}
                        className="px-2.5 py-1.5 rounded-xl bg-[#093226] border border-emerald-500/20 flex items-center justify-between gap-1.5"
                      >
                        <span className="text-[11px] font-bold text-white truncate">
                          {occupant ? occupant.username : `Yer #${seatIdx + 1} (Gözlənilir)`}
                        </span>
                        {teamTag && (
                          <span className={`text-[9px] font-black px-1.5 py-0.5 rounded ${
                            teamTag === 'Komanda A' ? 'bg-emerald-400/20 text-emerald-300' : 'bg-sky-400/20 text-sky-300'
                          }`}>
                            {teamTag}
                          </span>
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="py-2 px-2.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/30 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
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

                  <button
                    type="button"
                    onClick={() => void handleCopyInviteLink()}
                    className="py-2 px-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5" /> Link kopyalandı
                      </>
                    ) : (
                      <>
                        <Link2 className="w-3.5 h-3.5" /> Linki kopyala
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handleOpenInGameInvite()}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] text-xs font-black flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Dosta göndər (Oyundaxili)
                </button>

                <button
                  type="button"
                  onClick={() => void handleShareInvite()}
                  className="w-full py-2 px-4 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  WhatsApp / Telegram ilə Paylaş
                </button>
              </div>
            )}

            {inviteModalOpen && (
              <div className="p-3.5 rounded-2xl bg-[#041b14] border border-amber-400/35 space-y-2.5 text-left">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-amber-300">Dost Seç və Oyundaxili Göndər</span>
                  <button
                    type="button"
                    onClick={() => setInviteModalOpen(false)}
                    className="p-1 rounded-lg bg-white/10 text-emerald-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                {inviteFriendsLoading ? (
                  <div className="py-3 flex justify-center">
                    <Loader2 className="w-4 h-4 text-amber-300 animate-spin" />
                  </div>
                ) : inviteFriends.length === 0 ? (
                  <div className="text-[11px] text-emerald-200/75 py-2 text-center">
                    Dost siyahınız boşdur. Kodu veya linki kopyalayıb paylaşa bilərsiniz.
                  </div>
                ) : (
                  <div className="max-h-36 overflow-y-auto space-y-1.5">
                    {inviteFriends.map((fr) => {
                      const sent = Boolean(invitedFriendIds[fr.profile.id])
                      return (
                        <div
                          key={fr.friendshipId}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#093226] border border-emerald-500/20"
                        >
                          <span className="text-xs font-bold text-white truncate">{fr.profile.username}</span>
                          <button
                            type="button"
                            disabled={sent}
                            onClick={() => void handleSendInGameInviteToFriend(fr)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 cursor-pointer ${
                              sent
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : 'bg-amber-400 text-[#052219]'
                            }`}
                          >
                            {sent ? 'Göndərildi ✓' : 'Göndər'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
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
      </div>
    )
  }

  if (!gs) {
    return (
      <div
        className={`h-dvh overflow-hidden bg-gradient-to-b ${tableGradient} flex flex-col items-center justify-center p-4 text-center`}
      >
        <div className="w-full max-w-sm rounded-3xl bg-[#0b3f30]/95 border-2 border-amber-400/40 p-6 shadow-2xl space-y-5">
          <Loader2 className="w-10 h-10 text-amber-400 animate-spin mx-auto" />
          <div className="text-sm font-extrabold text-amber-300">
            Oyun masası hazırlanır...
          </div>
          <button
            type="button"
            onClick={() => void handleLeaveRoom()}
            className="w-full py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-extrabold cursor-pointer"
          >
            Otaqdan çıx
          </button>
        </div>
      </div>
    )
  }

  const myScore = isTeam2v2 && mySeat?.team
    ? (gs.teamScores?.[mySeat.team] ?? (mySeat.team === 'A' ? gs.hostScore : gs.guestScore))
    : mySeat
      ? getSeatScore(gs, mySeat)
      : (isHost ? gs.hostScore : gs.guestScore)

  const oppTeamKey: 'A' | 'B' | null = isTeam2v2 && mySeat?.team
    ? (mySeat.team === 'A' ? 'B' : 'A')
    : null

  const oppScore = isTeam2v2 && oppTeamKey
    ? (gs.teamScores?.[oppTeamKey] ?? (oppTeamKey === 'A' ? gs.hostScore : gs.guestScore))
    : otherSeats[0]
      ? getSeatScore(gs, otherSeats[0])
      : (isHost ? gs.guestScore : gs.hostScore)

  const oppName = otherSeats[0]?.username ?? (isHost ? room.guest_username ?? 'Rəqib' : room.host_username)
  const activeTurnPlayerName = visualActiveSeat?.username ?? oppName

  const statusBanner =
    effectiveDealPhase === 'shuffling'
      ? t('shuffling_tiles')
      : effectiveDealPhase === 'dealing'
        ? t('dealing_tiles')
        : onlineUndoFlight
          ? t('undoing_tile')
          : gs.roundSummary
            ? t('round_over')
            : !isVisuallyMyTurn
              ? `${activeTurnPlayerName} ${t('thinking_suffix')} (${displaySecondsLeft}s)`
              : playingFlight
                ? `${user?.username ?? 'Siz'}...`
                : validDropSides.length > 0
                  ? t('choose_side_hint')
                  : playerCanMove
                    ? t('tap_playable_hint')
                    : gs.bazaar.length > 0
                      ? t('draw_tile')
                      : t('pass_turn')

  const myLeftTiles =
    gs.roundSummary?.tilesByUserId?.[myUserId] ??
    (isHost
      ? (gs.roundSummary?.hostRemainingTiles ?? myHand)
      : (gs.roundSummary?.guestRemainingTiles ?? myHand))
  const oppLeftTiles =
    (otherSeats[0] ? gs.roundSummary?.tilesByUserId?.[otherSeats[0].userId] : undefined) ??
    (isHost
      ? (gs.roundSummary?.guestRemainingTiles ?? oppHand)
      : (gs.roundSummary?.hostRemainingTiles ?? oppHand))

  const canRequestFriendUndo = Boolean(
    room.is_private &&
      onlineSeats.length === 2 &&
      (roomSettings?.allowUndo ?? true) &&
      effectiveDealPhase === 'ready' &&
      !gs.roundSummary &&
      gs.turn === oppRole &&
      gs.undoSnapshot,
  )

  const isLowTime =
    effectiveDealPhase === 'ready' && !gs.roundSummary && displaySecondsLeft <= 10

  const didMySideWinRound = Boolean(
    gs.roundSummary &&
      ((isTeam2v2 && mySeat?.team && gs.roundSummary.winnerTeam === mySeat.team) ||
        (gs.roundSummary.winnerUserId && gs.roundSummary.winnerUserId === myUserId) ||
        (!isTeam2v2 && onlineSeats.length <= 2 && gs.roundSummary.winner === myRole)),
  )
  const didOppSideWinRound = Boolean(
    gs.roundSummary &&
      ((isTeam2v2 && oppTeamKey && gs.roundSummary.winnerTeam === oppTeamKey) ||
        (!isTeam2v2 && onlineSeats.length <= 2 && gs.roundSummary.winner === oppRole)),
  )

  return (
    <div
      className={`fixed inset-0 h-full overflow-hidden bg-gradient-to-b ${tableGradient} flex flex-col justify-between px-2.5 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-3.5 select-none`}
    >
      <div
        className={
          isCenteredClockLayout
            ? 'relative flex items-center justify-center max-w-4xl w-full mx-auto h-13 shrink-0'
            : 'grid grid-cols-[1fr_auto_1fr] items-center gap-2 max-w-4xl w-full mx-auto h-13 shrink-0'
        }
      >
        <button
          type="button"
          onClick={requestLeaveMatch}
          className={
            isCenteredClockLayout
              ? 'absolute left-0 z-10 flex items-center gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-[11px] sm:text-xs font-bold cursor-pointer'
              : 'justify-self-start flex items-center gap-1 px-3 py-2 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-xs font-bold cursor-pointer'
          }
        >
          <ArrowLeft className="w-4 h-4 text-amber-300" />
          <span>{t('exit_btn')}</span>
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
                isVisuallyMyTurn
                  ? PLAYER_TONE_STYLES.emerald.nameActiveClass
                  : PLAYER_TONE_STYLES.emerald.nameIdleClass
              }`}
            >
              {isTeam2v2 ? 'BİZ' : 'SİZ'}
            </div>
            <div className="text-sm font-black text-white leading-tight">
              <AnimatedScoreValue
                value={
                  gs.roundSummary && showSummaryModal && didMySideWinRound
                    ? Math.max(0, myScore - gs.roundSummary.pointsAwarded)
                    : myScore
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
                  isLowTime
                    ? '#f43f5e'
                    : PLAYER_TONE_STYLES[visualTurnTone].svgStrokeHex
                }
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={125.66}
                strokeDashoffset={
                  125.66 *
                  (1 -
                    (effectiveDealPhase === 'ready' && !gs.roundSummary
                      ? Math.max(0, Math.min(1, displaySecondsLeft / Math.max(1, turnDurationSec)))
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
                {gs.roundNumber}
              </span>
            </div>
          </div>

          {!isCenteredClockLayout ? (
            <div className="flex items-center gap-2">
              {otherSeats.map((s) => {
                const sTone = PLAYER_TONE_STYLES[getOnlineSeatTone(s.userId)]
                const isSeatScoreActive =
                  effectiveDealPhase === 'ready' &&
                  !gs.roundSummary &&
                  visualActiveUserId === s.userId
                return (
                  <div key={s.userId} className="text-center min-w-[26px]">
                    <div
                      className={`text-[9px] font-bold leading-tight truncate max-w-[44px] transition-colors ${
                        isSeatScoreActive ? sTone.nameActiveClass : sTone.nameIdleClass
                      }`}
                    >
                      {s.username.slice(0, 5)}
                    </div>
                    <div className="text-xs font-black text-white leading-tight tabular-nums">
                      {getSeatScore(gs, s)}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="text-center min-w-[34px] sm:min-w-[48px] justify-self-center max-w-full">
              <div
                className={`text-[9.5px] sm:text-[10px] font-bold leading-tight truncate max-w-[54px] sm:max-w-[72px] transition-colors ${
                  effectiveDealPhase === 'ready' && !isVisuallyMyTurn && !gs.roundSummary
                    ? PLAYER_TONE_STYLES[isTeam2v2 ? 'rose' : 'amber'].nameActiveClass
                    : PLAYER_TONE_STYLES[isTeam2v2 ? 'rose' : 'amber'].nameIdleClass
                }`}
              >
                {isTeam2v2 ? 'RƏQİB KOM.' : oppName.slice(0, 8)}
              </div>
              <div className="text-sm font-black text-white leading-tight">
                <AnimatedScoreValue
                  value={
                    gs.roundSummary && showSummaryModal && didOppSideWinRound
                      ? Math.max(0, oppScore - gs.roundSummary.pointsAwarded)
                      : oppScore
                  }
                  showBadge={false}
                  highlightColor="#fb7185"
                />
              </div>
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

      {/* Canlı Rəqib Paneli */}
      <div className="max-w-4xl w-full mx-auto mt-1 flex flex-col items-center relative shrink-0">
        <div className="absolute -bottom-9 z-40">
          <OpponentReactionBubble
            emojiId={activeOppEmoji?.id ?? null}
            reactionKey={activeOppEmoji?.key ?? null}
            senderLabel={activeOppEmoji?.sender ?? oppName}
          />
        </div>

        {onlineSeats.length >= 3 ? (
          <div className={`w-full grid ${onlineSeats.length === 4 ? 'grid-cols-3' : 'grid-cols-2'} gap-1.5 mb-1`}>
            {otherSeats.map((s) => {
              const sHand = getSeatHand(gs, s)
              const visCount = effectiveDealPhase === 'ready' ? sHand.length : (visibleSeatCounts[s.userId] ?? 0)
              const visTiles = sHand.slice(0, visCount)
              const isSeatDisconnected = Boolean(gs.disconnectedUserIds?.includes(s.userId))
              const sTone = PLAYER_TONE_STYLES[getOnlineSeatTone(s.userId)]
              const isSeatTurn =
                !isSeatDisconnected &&
                effectiveDealPhase === 'ready' &&
                !gs.roundSummary &&
                visualActiveUserId === s.userId
              const isSeatFlying = playingFlight?.userId === s.userId
              const isPartner = Boolean(isTeam2v2 && mySeat?.team && s.team === mySeat.team)

              return (
                <div
                  key={s.userId}
                  data-opp-seat={s.userId}
                  className={`rounded-2xl border p-1.5 sm:p-2 transition-all duration-200 flex flex-col gap-1 ${
                    isSeatDisconnected
                      ? 'bg-black/40 border-rose-500/35 opacity-60'
                      : isSeatTurn
                        ? sTone.cardActiveClass
                        : isPartner
                          ? 'bg-emerald-500/12 border-emerald-400/35'
                          : 'bg-black/25 border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <div
                        className={`relative w-6 h-6 shrink-0 rounded-full border flex items-center justify-center transition-colors ${
                          isSeatTurn
                            ? sTone.avatarActiveClass
                            : isPartner
                              ? 'bg-emerald-500/25 border-emerald-400/45 text-emerald-300'
                              : 'bg-black/35 border-white/15 text-white/70'
                        }`}
                      >
                        <User className="w-3.5 h-3.5" />
                        {room.is_private && micOnPeerIds[s.userId] && (
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-[#031b13] ${
                              speakingPeerIds[s.userId]
                                ? 'bg-emerald-400 animate-ping'
                                : 'bg-emerald-400'
                            }`}
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold truncate flex items-center gap-1">
                          <span
                            className={`truncate transition-colors ${
                              isSeatTurn ? sTone.nameActiveClass : sTone.nameIdleClass
                            }`}
                          >
                            {s.username}
                          </span>
                          {isPartner && (
                            <span className="shrink-0 px-1 py-0.5 rounded bg-emerald-400/20 text-emerald-300 text-[8px] font-black">
                              ORTAQ
                            </span>
                          )}
                          {isSeatDisconnected && (
                            <span className="shrink-0 px-1 py-0.5 rounded bg-rose-500/25 text-rose-200 text-[8px] font-black">
                              ÇIXDI
                            </span>
                          )}
                        </div>
                        <div className="text-[9px] text-amber-300 truncate">
                          {visTiles.length} {t('tiles_left')}
                        </div>
                      </div>
                    </div>

                    {isSeatTurn && (
                      <span
                        className={`px-1.5 py-0.5 rounded-lg border text-[9px] font-black animate-pulse shrink-0 ${sTone.badgeActiveClass}`}
                      >
                        {isSeatFlying ? 'Oynayır' : '...'}
                      </span>
                    )}
                  </div>

                  <div
                    data-opp-hand="true"
                    className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-h-[42px] px-0.5"
                  >
                    {visTiles.map((tile, idx) => (
                      <div key={tile.id ?? idx} data-tile-id={tile.id} className="shrink-0">
                        <DominoTile
                          top={tile.a}
                          bottom={tile.b}
                          theme={tileTheme}
                          size="sm"
                          faceDown={!gs.roundSummary && !(isAdminOnline && adminPrivileges.xrayOpponentTiles)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <>
            <div
              data-opp-seat={otherSeats[0]?.userId ?? (isHost ? room.guest_id ?? 'guest' : room.host_id)}
              className={`w-full flex items-center justify-between gap-2 h-10 shrink-0 mb-1.5 px-2 rounded-2xl border transition-colors ${
                effectiveDealPhase === 'ready' && !isMyTurn && !gs.roundSummary
                  ? 'bg-amber-400/15 border-amber-400/55 shadow-md'
                  : 'bg-black/25 border-white/10'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 rounded-full bg-rose-500/25 border border-rose-400/45 text-amber-300 flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{oppName}</div>
                  <div className="text-[10px] text-amber-300 whitespace-nowrap">
                    {displayedOppTiles.length} {t('tiles_left')}
                    {gs.roundSummary && displayedOppTiles.length > 0
                      ? ` • ${calculateHandPips(displayedOppTiles)} ${t('pts')}`
                      : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span
                  className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold whitespace-nowrap ${
                    effectiveDealPhase === 'ready' && !isMyTurn && !gs.roundSummary
                      ? 'bg-amber-400/20 border-amber-400/50 text-amber-200 animate-pulse'
                      : 'bg-black/35 border-white/10 text-emerald-100/80'
                  }`}
                >
                  {effectiveDealPhase === 'ready' && !isMyTurn && !gs.roundSummary
                    ? 'Düşünür...'
                    : 'Onlayn'}
                </span>
              </div>
            </div>

            <div
              data-opp-hand="true"
              className="flex justify-start sm:justify-center items-center gap-1.5 max-w-full min-h-[76px] py-1 px-2 shrink-0 overflow-x-auto overflow-y-hidden no-scrollbar"
            >
              {displayedOppTiles.map((tile, idx) => (
                <motion.div
                  key={tile.id ?? idx}
                  data-tile-id={tile.id}
                  layout
                  initial={{ opacity: 0, y: 28, scale: 0.75 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: gs.roundSummary ? 1.04 : 1,
                  }}
                  transition={{ type: 'spring', stiffness: 420, damping: 24 }}
                  className={
                    gs.roundSummary
                      ? 'shrink-0 ring-2 ring-rose-400/80 rounded-lg shadow-lg'
                      : 'shrink-0'
                  }
                >
                  <DominoTile
                    top={tile.a}
                    bottom={tile.b}
                    theme={tileTheme}
                    size="sm"
                    faceDown={!gs.roundSummary && !(isAdminOnline && adminPrivileges.xrayOpponentTiles)}
                  />
                </motion.div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Dostun Geri Alma Sorğusu Bildirişi */}
      <AnimatePresence>
        {gs.undoRequest?.status === 'pending' &&
          gs.undoRequest.requester === oppRole && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="max-w-4xl w-full mx-auto mt-1.5 rounded-2xl bg-[#0b3f30]/95 border-2 border-amber-400 px-3.5 py-2.5 shadow-xl flex items-center justify-between gap-2 z-30"
            >
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-200">
                <Undo2 className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{oppName} son gedişi geri almaq istəyir</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleRespondUndo(true)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#052219] text-xs font-black cursor-pointer"
                >
                  İcazə ver
                </button>
                <button
                  type="button"
                  onClick={() => void handleRespondUndo(false)}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/50 text-rose-200 text-xs font-extrabold cursor-pointer"
                >
                  Rədd et
                </button>
              </div>
            </motion.div>
          )}
      </AnimatePresence>

      <AnimatePresence>
        {(isOffline || reconnectedNotice) && (
        <div
          className={`fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-1.5 rounded-full text-xs font-bold shadow-lg border backdrop-blur-md transition-all ${
            isOffline
              ? 'bg-red-950/90 border-red-400/60 text-red-100 animate-pulse'
              : 'bg-emerald-950/90 border-emerald-400/60 text-emerald-200'
          }`}
        >
          {isOffline
            ? 'İnternet bağlantısı kəsildi, yenidən qoşulur...'
            : 'Bağlantı bərpa olundu ✓'}
        </div>
      )}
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

      <div className="relative flex-1 min-h-0 my-1 flex flex-col overflow-hidden">
        <GameBoard
          rootTile={gs.rootTile}
          leftArm={gs.leftArm}
          rightArm={gs.rightArm}
          latestTileId={gs.latestTileId}
          latestTileOrigin={latestTileOrigin}
          latestTileTone={latestTileTone}
          onTileFlightComplete={handleTileFlightComplete}
          winningTileId={gs.roundSummary?.reason === 'domino' && gs.roundSummary.winner !== 'draw' ? gs.latestTileId : null}
          winningFrom={gs.roundSummary?.reason === 'domino' && gs.roundSummary.winner !== 'draw' ? (didMySideWinRound ? 'player' : 'opponent') : null}
          tileTheme={tileTheme}
          tableBorderClass={tableBorder}
          validDropSides={validDropSides}
          onSelectDropSide={(side) => void executeOnlineMove(selectedTile!, side)}
          statusBanner={statusBanner}
          isPlayerTurn={isMyTurn}
        />

        <AnimatePresence>
          {effectiveDealPhase !== 'ready' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="absolute inset-0 z-30 pointer-events-none flex items-center justify-center"
            >
              <div className="relative w-64 h-48 flex items-center justify-center">
                {(effectiveDealPhase === 'shuffling' || effectiveDealPhase === 'dealing') &&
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
                          effectiveDealPhase === 'shuffling'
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
                          effectiveDealPhase === 'shuffling'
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

                {effectiveDealPhase === 'dealing' && undealtCount === 0 && gs.bazaar.length > 0 && visibleBazaarCount < Math.min(14, gs.bazaar.length) && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    {Array.from({ length: Math.min(14, gs.bazaar.length) }).map((_, i, arr) => {
                      const denom = Math.max(1, arr.length - 1)
                      const progress = i / denom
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
                            theme={tileTheme}
                            size="sm"
                            faceDown
                          />
                        </motion.div>
                      )
                    })}
                  </div>
                )}

                {effectiveDealPhase === 'dealing' && flyingTarget && flyingTarget.to !== 'bazaar' && (() => {
                  const sIdx = flyingTarget.seat ?? (flyingTarget.to === 'player' ? 0 : 1)
                  const totalPlayers = Math.max(2, onlineSeats.length)
                  const coords =
                    sIdx === 0
                      ? { x: -14, y: 165, rotate: -12 }
                      : totalPlayers === 4
                        ? sIdx === 1
                          ? { x: -115, y: -155, rotate: -18 }
                          : sIdx === 2
                            ? { x: 0, y: -165, rotate: 0 }
                            : { x: 115, y: -155, rotate: 18 }
                        : totalPlayers === 3
                          ? sIdx === 1
                            ? { x: -95, y: -160, rotate: -14 }
                            : { x: 95, y: -160, rotate: 14 }
                          : { x: 14, y: -165, rotate: 12 }

                  return (
                    <motion.div
                      key={flyingTarget.id}
                      initial={{ x: 0, y: 0, scale: 1, opacity: 1, rotate: 0 }}
                      animate={{ ...coords, scale: 0.78, opacity: 0.15 }}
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
                  )
                })()}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Dostla Oyunda Geri Alınan Daşın Yavaş Uçuş Animasiyası */}
      {onlineUndoFlight && (
        <div className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center">
          <motion.div
            key={`online-undo-${onlineUndoFlight.tile.id}-${onlineUndoFlight.direction}`}
            initial={{ x: 0, y: -14, scale: 1.08, rotate: 0, opacity: 1 }}
            animate={
              onlineUndoFlight.direction === 'to-me'
                ? {
                    x: [0, -22, 10, 0],
                    y: [-14, -62, 115, 250],
                    scale: [1.08, 1.32, 1.16, 1],
                    rotate: [0, -8, 4, 0],
                    opacity: [1, 1, 1, 0.98],
                  }
                : {
                    x: [0, 18, 8, 0],
                    y: [-14, -64, -155, -225],
                    scale: [1.08, 1.22, 0.96, 0.82],
                    rotate: [0, 8, -4, 0],
                    opacity: [1, 1, 0.9, 0.3],
                  }
            }
            transition={{
              duration: 1.12,
              times: [0, 0.28, 0.74, 1],
              ease: 'easeInOut',
            }}
            className="absolute rounded-xl ring-4 ring-amber-400/90 shadow-[0_18px_40px_rgba(251,191,36,0.75)]"
          >
            <DominoTile
              top={onlineUndoFlight.tile.a}
              bottom={onlineUndoFlight.tile.b}
              theme={tileTheme}
              size="md"
              faceDown={onlineUndoFlight.direction === 'to-opp'}
            />
          </motion.div>
        </div>
      )}

      {/* Oyunçunun Əli + Geri Al + Emoji Göndərmə Paneli */}
      <div className="max-w-4xl w-full mx-auto shrink-0">
        <div
          className={`flex items-center justify-between gap-2 h-10 shrink-0 mb-1.5 px-1.5 rounded-2xl border transition-colors ${
            isVisuallyMyTurn
              ? 'bg-emerald-500/12 border-emerald-400/55 shadow-[0_0_12px_rgba(52,211,153,0.2)]'
              : 'bg-black/25 border-white/10'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <PlayerAvatar
              username={user?.username ?? 'DP'}
              avatarId={user?.avatarId}
              avatarUrl={user?.avatarUrl}
              frameId={user?.frameId}
              size="xs"
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold flex items-center gap-1">
                <span
                  className={`truncate transition-colors ${
                    isVisuallyMyTurn
                      ? PLAYER_TONE_STYLES.emerald.nameActiveClass
                      : PLAYER_TONE_STYLES.emerald.nameIdleClass
                  }`}
                >
                  {user?.username}
                </span>
                {isMyTurn && (
                  <span
                    className={`shrink-0 px-1.5 py-0.5 rounded text-[10px] font-black ${
                      isLowTime
                        ? 'bg-rose-500 text-white animate-pulse'
                        : 'bg-emerald-500/25 text-emerald-300'
                    }`}
                  >
                    {displaySecondsLeft}s
                  </span>
                )}
              </div>
              <div className="text-[10px] text-amber-300 whitespace-nowrap">
                {calculateHandPips(displayedMyHand)} {t('pts')}
                <span className="hidden sm:inline"> • {targetMatchScore} {t('pts')}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {canRequestFriendUndo && (
              <button
                type="button"
                disabled={gs.undoRequest?.status === 'pending'}
                onClick={() => void handleRequestUndo()}
                className="px-2 py-1.5 sm:px-2.5 sm:py-2 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 text-[11px] sm:text-xs font-extrabold flex items-center gap-1 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                title="Dostdan gedişi geri almaq üçün icazə istə"
              >
                <Undo2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {gs.undoRequest?.status === 'pending'
                    ? 'Gözlə...'
                    : 'Geri al'}
                </span>
              </button>
            )}

            <EmojiPickerBar
              onSelectEmoji={(emojiId) => void handleSendEmoji(emojiId)}
            />

            {room.is_private && (
              <button
                type="button"
                onClick={() => void toggleMic()}
                className={`relative p-1.5 sm:p-2 rounded-xl border text-xs font-extrabold flex items-center justify-center cursor-pointer transition ${
                  isMicOn
                    ? isLocalSpeaking
                      ? 'bg-emerald-400 border-emerald-200 text-[#052219] shadow-[0_0_14px_rgba(52,211,153,0.75)]'
                      : 'bg-emerald-500/25 hover:bg-emerald-500/35 border-emerald-400/60 text-emerald-200'
                    : 'bg-black/45 hover:bg-black/65 border-white/15 text-rose-300/90'
                }`}
                title={isMicOn ? 'Mikrofon açıqdır — bağlamaq üçün toxunun' : 'Mikrofonu aç'}
              >
                {isMicOn ? (
                  <Mic className="w-4 h-4" />
                ) : (
                  <MicOff className="w-4 h-4" />
                )}
                {isOppMicOn && (
                  <span
                    className={`absolute -top-1 -right-1 w-2 h-2 rounded-full ring-2 ring-[#052219] ${
                      isOppSpeaking ? 'bg-emerald-400 animate-ping' : 'bg-emerald-400'
                    }`}
                  />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setIsChatOpen(true)
                setSeenChatCount(totalRemoteMessages)
                setIncomingChatToast(null)
              }}
              className="relative p-1.5 sm:px-2.5 sm:py-2 rounded-xl bg-black/45 hover:bg-black/65 border border-white/15 text-emerald-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              title="Rəqibə mesaj yaz"
            >
              <MessageCircle className="w-4 h-4 text-amber-300" />
              <span className="hidden sm:inline">Çat</span>
              {unreadChatCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center shadow-md animate-bounce">
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </button>

            {isMyTurn && !playerCanMove && gs.bazaar.length === 0 ? (
              <button
                type="button"
                onClick={() => void handlePassTurn()}
                className="px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl bg-rose-500 text-white text-[11px] sm:text-xs font-black flex items-center gap-1 shadow-lg cursor-pointer whitespace-nowrap"
              >
                <SkipForward className="w-3.5 h-3.5" />
                {t('pass_turn')}
              </button>
            ) : (
              <button
                type="button"
                disabled={!mustDrawFromBazaar}
                onClick={() => {
                  if (mustDrawFromBazaar) setIsBazaarOpen(true)
                }}
                className={`px-2 py-1.5 sm:px-2.5 sm:py-1.5 rounded-xl text-[11px] sm:text-xs flex items-center gap-1 whitespace-nowrap transition ${
                  mustDrawFromBazaar
                    ? 'bg-amber-400 text-[#052219] font-black shadow-lg animate-bounce cursor-pointer'
                    : 'bg-black/40 border border-white/10 text-emerald-100'
                }`}
              >
                {mustDrawFromBazaar ? (
                  <>
                    <Layers className="w-3.5 h-3.5" />
                    <span>{t('draw_tile')} ({gs.bazaar.length})</span>
                  </>
                ) : (
                  <>
                    <span>{t('bazaar')}:</span>
                    <strong className="text-amber-300">
                      {effectiveDealPhase === 'dealing' ? visibleBazaarCount : displayedBazaarCount}
                    </strong>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <div ref={handRowRef} data-player-hand="true" className={`flex items-end ${displayedMyHand.length <= 7 ? 'justify-start sm:justify-center' : 'justify-start'} gap-2 sm:gap-2.5 px-3 pb-1.5 pt-4 overflow-x-auto overflow-y-hidden h-[112px] shrink-0 w-full`}>
          {(() => {
            const isOpeningTurn = Boolean(isMyTurn && gs.rootTile === null)
            const mandatoryOpeningId = isOpeningTurn
              ? getMandatoryOpeningTileId(myHand)
              : null
            return displayedMyHand.map((tile) => {
              const playable =
                isMyTurn &&
                canPlayTile(tile, gs.leftEnd, gs.rightEnd) &&
                (!isOpeningTurn || tile.id === mandatoryOpeningId)
              const dimmed =
                isOpeningTurn &&
                mandatoryOpeningId !== null &&
                tile.id !== mandatoryOpeningId
              const isReturning = returningTileId === tile.id
              const isJustDrawn = justDrawnTileId === tile.id

              return (
                <motion.div
                  key={tile.id}
                  data-hand-tile="true"
                  data-tile-id={tile.id}
                  layout
                  initial={
                    isJustDrawn
                      ? { opacity: 1, x: 0, y: 0, scale: 1 }
                      : isReturning
                        ? { opacity: 1, y: -14, scale: 1.08 }
                      : effectiveDealPhase === 'ready'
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
                >
                  <DominoTile
                    top={tile.a}
                    bottom={tile.b}
                    theme={tileTheme}
                    size="md"
                    playable={playable && assistMode}
                    dimmed={dimmed}
                    selected={selectedTileId === tile.id}
                    onClick={() => handleSelectTile(tile)}
                  />
                </motion.div>
              )
            })
          })()}
        </div>
      </div>

      {/* Bazardan Daş Seçim Modalı */}
      <BazaarModal
        isOpen={isBazaarOpen && mustDrawFromBazaar}
        tiles={gs.bazaar}
        slots={bazaarSlots}
        tileTheme={tileTheme}
        leftEnd={gs.leftEnd}
        rightEnd={gs.rightEnd}
        hintMessage={mustDrawFromBazaar ? lastDrawnHint : null}
        handContainerRef={handRowRef}
        onPickTile={(idx) => void handlePickOnlineBazaarTile(idx)}
        onClose={() => setIsBazaarOpen(false)}
      />

      {/* Oyun Bağlananda Bütün Oyunçuların Daşları və Cəmi */}
      {gs.roundSummary?.reason === 'blocked' && !showSummaryModal && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-3">
          <motion.div
            initial={{ scale: 0.85, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className="w-full max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl bg-[#072e23]/95 border-2 border-amber-400/70 p-4 text-center shadow-[0_0_45px_rgba(0,0,0,0.75)] backdrop-blur-md space-y-2.5"
          >
            <div className="inline-block px-3 py-1 rounded-full bg-amber-400/20 border border-amber-400/50 text-xs font-black text-amber-300 tracking-wide">
              OYUN BAĞLANDI — DAŞLAR AÇILIR
            </div>

            {onlineSeats.length >= 3 ? (
              onlineSeats.map((s) => {
                const isMe = s.userId === myUserId
                const sTone = PLAYER_TONE_STYLES[getOnlineSeatTone(s.userId)]
                const sTiles = gs.roundSummary?.tilesByUserId?.[s.userId] ?? getSeatHand(gs, s)
                return (
                  <div
                    key={s.userId}
                    className={`rounded-2xl bg-[#041c15] border p-2.5 ${sTone.cardActiveClass}`}
                  >
                    <div className="flex items-center justify-between text-xs font-extrabold mb-1.5 px-1">
                      <span className={sTone.nameActiveClass}>
                        {isMe ? `${s.username} (Siz)` : s.username}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-lg border ${sTone.badgeActiveClass}`}
                      >
                        Cəmi: {calculateHandPips(sTiles)} xal
                      </span>
                    </div>
                    <div className="flex flex-wrap justify-center gap-1">
                      {sTiles.length > 0 ? (
                        sTiles.map((tile, idx) => (
                          <div key={`oblk-${s.userId}-${tile.id}-${idx}`} className="flex flex-col items-center gap-0.5">
                            <DominoTile top={tile.a} bottom={tile.b} theme={tileTheme} size="sm" />
                            <span className="text-[9px] font-bold text-emerald-100/80">{tile.a + tile.b}</span>
                          </div>
                        ))
                      ) : (
                        <span className="text-xs text-emerald-200/60">Daş qalmayıb (0 xal)</span>
                      )}
                    </div>
                  </div>
                )
              })
            ) : (
              <>
                <div className="rounded-2xl bg-[#041c15] border border-rose-400/30 p-2.5">
                  <div className="flex items-center justify-between text-xs font-extrabold mb-2 px-1">
                    <span className="text-rose-300">{oppName}</span>
                    <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-200">
                      Cəmi: {calculateHandPips(oppLeftTiles)} xal
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {oppLeftTiles.length > 0 ? (
                      oppLeftTiles.map((tile, idx) => (
                        <div key={`oblk-scr-opp-${tile.id}-${idx}`} className="flex flex-col items-center gap-0.5">
                          <DominoTile top={tile.a} bottom={tile.b} theme={tileTheme} size="sm" />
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
                      Cəmi: {calculateHandPips(myLeftTiles)} xal
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-center gap-1.5">
                    {myLeftTiles.length > 0 ? (
                      myLeftTiles.map((tile, idx) => (
                        <div key={`oblk-scr-my-${tile.id}-${idx}`} className="flex flex-col items-center gap-0.5">
                          <DominoTile top={tile.a} bottom={tile.b} theme={tileTheme} size="sm" />
                          <span className="text-[10px] font-bold text-emerald-200/85">{tile.a + tile.b}</span>
                        </div>
                      ))
                    ) : (
                      <span className="text-xs text-emerald-200/60">Daş qalmayıb (0 xal)</span>
                    )}
                  </div>
                </div>
              </>
            )}
          </motion.div>
        </div>
      )}

      {/* Raund və Matç Nəticəsi Pəncərəsi */}
      {gs.roundSummary && showSummaryModal && (() => {
        const isRoomClosedNeutral =
          gs.roundSummary.reason === 'forfeit' && gs.roundSummary.winner === 'draw'
        const isVictory = !isRoomClosedNeutral && didMySideWinRound
        const isDefeat =
          !isRoomClosedNeutral &&
          !isVictory &&
          gs.roundSummary.winner !== 'draw'
        const hasRightAction = !gs.matchOver || !gs.closedByOpponent

        const cardBorderClass = isRoomClosedNeutral
          ? 'border-amber-400/40'
          : isVictory
            ? 'border-amber-400/65'
            : isDefeat
              ? 'border-rose-400/45'
              : 'border-emerald-400/40'

        const spotlightClass = isRoomClosedNeutral
          ? 'bg-amber-400/15'
          : isVictory
            ? 'bg-amber-400/25'
            : isDefeat
              ? 'bg-rose-500/20'
              : 'bg-emerald-400/15'

        const eyebrowText = isRoomClosedNeutral
          ? 'OTAQ BAĞLANDI'
          : isVictory
            ? gs.matchOver
              ? 'MATÇ QALİBİ'
              : 'RAUND QALİBİ'
            : isDefeat
              ? gs.matchOver
                ? 'MATÇ NƏTİCƏSİ'
                : 'RAUND NƏTİCƏSİ'
              : 'HEÇ-HEÇƏ'

        const mainTitleText = isRoomClosedNeutral
          ? 'Oyun Dayandırıldı'
          : gs.matchOver
            ? isVictory
              ? 'Təbriklər, Qalib Gəldiniz!'
              : isDefeat
                ? gs.roundSummary.winnerLabel || 'Matç Başa Çatdı'
                : t('match_over')
            : isVictory
              ? t('you_won_round')
              : isDefeat
                ? (gs.roundSummary.winnerLabel || t('opponent_won_round'))
                : t('draw_round')

        const reasonSubtitleText =
          gs.roundSummary.reason === 'forfeit'
            ? gs.roundSummary.winner === 'draw'
              ? gs.roundSummary.winnerLabel
                ? `${gs.roundSummary.winnerLabel} — oyun statistika təsiri olmadan bağlandı.`
                : `${oppName} masanı tərk etdiyi üçün oyun statistika təsiri olmadan bağlandı.`
              : isVictory
                ? `${oppName} oyunu tərk etdi. Texniki qələbə qazandınız.`
                : 'Oyunu tərk etdiyiniz üçün texniki məğlubiyyət qeydə alındı.'
            : gs.roundSummary.reason === 'timeout'
              ? 'Ardıcıl 2 dəfə gediş vaxtı bitdiyi üçün texniki qələbə qeydə alındı.'
              : gs.roundSummary.reason === 'domino'
                ? t('reason_domino')
                : t('reason_blocked')

        const showPointsPill =
          gs.roundSummary.pointsAwarded > 0 &&
          gs.roundSummary.reason !== 'timeout' &&
          gs.roundSummary.reason !== 'forfeit'

        return (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              transition={{ type: 'spring', damping: 26, stiffness: 320 }}
              className={`relative w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#0e4d3b] via-[#083024] to-[#041b14] border-2 ${cardBorderClass} p-5 text-center shadow-[0_24px_60px_rgba(0,0,0,0.65)] max-h-[90dvh] overflow-y-auto overflow-x-hidden`}
            >
              {/* Yuxarı işıq haləsi */}
              <div
                className={`pointer-events-none absolute -top-14 left-1/2 -translate-x-1/2 w-64 h-28 rounded-full blur-2xl ${spotlightClass}`}
              />

              {/* Status İkonası */}
              <div className="relative flex flex-col items-center">
                {isRoomClosedNeutral ? (
                  <div className="w-14 h-14 rounded-2xl bg-amber-400/15 border border-amber-400/40 text-amber-300 flex items-center justify-center shadow-lg mb-2.5">
                    <DoorOpen className="w-7 h-7" />
                  </div>
                ) : isVictory ? (
                  <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-600 text-[#052219] flex items-center justify-center shadow-[0_8px_24px_rgba(251,191,36,0.4)] mb-2.5">
                    {gs.matchOver ? (
                      <Crown className="w-8 h-8" />
                    ) : (
                      <Trophy className="w-7 h-7" />
                    )}
                  </div>
                ) : isDefeat ? (
                  <div className="w-14 h-14 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-rose-300 flex items-center justify-center shadow-lg mb-2.5">
                    <Swords className="w-7 h-7" />
                  </div>
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-emerald-400/15 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shadow-lg mb-2.5">
                    <Swords className="w-7 h-7" />
                  </div>
                )}

                <span
                  className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest border mb-1.5 ${
                    isRoomClosedNeutral
                      ? 'bg-amber-400/15 border-amber-400/35 text-amber-300'
                      : isVictory
                        ? 'bg-amber-400/20 border-amber-400/45 text-amber-300'
                        : isDefeat
                          ? 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                          : 'bg-emerald-400/15 border-emerald-400/35 text-emerald-300'
                  }`}
                >
                  {eyebrowText}
                </span>

                <h3
                  className={`text-xl font-black tracking-tight ${
                    isDefeat ? 'text-white' : 'text-amber-300'
                  }`}
                >
                  {mainTitleText}
                </h3>

                <p className="text-xs text-emerald-100/80 leading-relaxed mt-1 max-w-[280px]">
                  {reasonSubtitleText}
                </p>
              </div>

              {/* Domino Bitdikdə Qalan Daşlar */}
              {gs.roundSummary.reason === 'domino' &&
                gs.roundSummary.winner !== 'draw' &&
                loserRemainingTiles.length > 0 && (
                  <div className="mt-3.5 rounded-2xl bg-[#041913]/90 border border-amber-400/25 p-3">
                    <div className="text-[11px] font-extrabold text-amber-300 mb-2">
                      {isVictory
                        ? onlineSeats.length > 2
                          ? 'Digər oyunçuların əlində qalan daşlar:'
                          : `${oppName} əlində qalan daşlar:`
                        : 'Sizin və digər rəqiblərin qalan daşları:'}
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
                    <div className="mt-2 pt-2 border-t border-white/10 text-[11px] font-bold text-emerald-100">
                      Cəmi:{' '}
                      <span className="text-amber-300 font-black">
                        {loserRemainingTiles.map((t) => t.a + t.b).join(' + ')} = +
                        {gs.roundSummary.pointsAwarded} {t('pts')}
                      </span>
                    </div>
                  </div>
                )}

              {/* Bağlı Oyun (Blocked) Daş Müqayisəsi */}
              {gs.roundSummary.reason === 'blocked' && (
                <div className="mt-3.5 rounded-2xl bg-[#041913]/90 border border-amber-400/25 p-3 space-y-2.5">
                  {onlineSeats.length >= 3 ? (
                    onlineSeats.map((s) => {
                      const isMe = s.userId === myUserId
                      const sTone = PLAYER_TONE_STYLES[getOnlineSeatTone(s.userId)]
                      const sTiles = gs.roundSummary?.tilesByUserId?.[s.userId] ?? getSeatHand(gs, s)
                      return (
                        <div key={`sum-blk-${s.userId}`} className="pt-2 first:pt-0 border-t first:border-t-0 border-white/10">
                          <div className={`flex items-center justify-between text-[11px] font-extrabold mb-1.5 ${sTone.nameActiveClass}`}>
                            <span>{isMe ? 'Sizin daşlarınız:' : `${s.username}:`}</span>
                            <span>Cəmi: {calculateHandPips(sTiles)} {t('pts')}</span>
                          </div>
                          {sTiles.length > 0 ? (
                            <div className="flex flex-wrap justify-center gap-1">
                              {sTiles.map((tile, idx) => (
                                <div key={`sum-${s.userId}-${tile.id}-${idx}`} className="flex flex-col items-center gap-0.5">
                                  <DominoTile top={tile.a} bottom={tile.b} theme={tileTheme} size="sm" />
                                  <span className="text-[9px] font-bold text-emerald-100/80">{tile.a + tile.b}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="text-[11px] text-emerald-200/60">0 {t('pts')}</div>
                          )}
                        </div>
                      )
                    })
                  ) : (
                    <>
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-extrabold text-rose-300 mb-1.5">
                          <span>{oppName} daşları:</span>
                          <span>Cəmi: {calculateHandPips(oppLeftTiles)} xal</span>
                        </div>
                        {oppLeftTiles.length > 0 ? (
                          <div className="flex flex-wrap justify-center gap-1.5">
                            {oppLeftTiles.map((tile, idx) => (
                              <div
                                key={`opp-${tile.id}-${idx}`}
                                className="flex flex-col items-center gap-0.5"
                              >
                                <DominoTile
                                  top={tile.a}
                                  bottom={tile.b}
                                  theme={tileTheme}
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
                          <span>Cəmi: {calculateHandPips(myLeftTiles)} xal</span>
                        </div>
                        {myLeftTiles.length > 0 ? (
                          <div className="flex flex-wrap justify-center gap-1.5">
                            {myLeftTiles.map((tile, idx) => (
                              <div
                                key={`my-${tile.id}-${idx}`}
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
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-emerald-200/60">0 xal</div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Peşəkar VS / Masa Hesab Kartı */}
              <div className="mt-4 rounded-2xl bg-[#041913]/90 border border-white/10 p-3.5 shadow-inner">
                {showPointsPill && (
                  <div className="mb-2.5 flex justify-center">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-[11px] font-black text-amber-300">
                      {t('points_earned')}: +{gs.roundSummary.pointsAwarded} {t('pts')}
                    </span>
                  </div>
                )}

                {onlineSeats.length >= 3 && !isTeam2v2 ? (
                  <div className="space-y-1.5">
                    {onlineSeats.map((s) => {
                      const sc = getSeatScore(gs, s)
                      const sTone = PLAYER_TONE_STYLES[getOnlineSeatTone(s.userId)]
                      const isWinnerSeat = gs.roundSummary?.winnerUserId === s.userId
                      const isMe = s.userId === myUserId
                      return (
                        <div
                          key={`score-row-${s.userId}`}
                          className={`flex items-center justify-between px-3 py-2 rounded-xl border ${
                            isWinnerSeat
                              ? sTone.cardActiveClass
                              : 'bg-white/[0.03] border-white/[0.06]'
                          }`}
                        >
                          <span className={`text-xs font-extrabold ${sTone.nameActiveClass}`}>
                            {isMe ? `${s.username} (SİZ)` : s.username}
                          </span>
                          <span className="text-base font-black text-amber-300 tabular-nums">
                            {sc} / {targetMatchScore}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                    {/* SİZ */}
                    <div
                      className={`rounded-xl p-2.5 border transition ${
                        isVictory
                          ? 'bg-emerald-400/10 border-emerald-400/35'
                          : 'bg-white/[0.03] border-white/[0.06]'
                      }`}
                    >
                      <div className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                        {isTeam2v2 ? 'BİZİM KOM.' : 'SİZ'}
                      </div>
                      <div className="mt-0.5 text-xl font-black text-white tabular-nums flex items-center justify-center">
                        <AnimatedScoreValue
                          value={myScore}
                          initialFrom={
                            didMySideWinRound
                              ? Math.max(0, myScore - gs.roundSummary.pointsAwarded)
                              : myScore
                          }
                          delayMs={
                            gs.roundSummary.reason === 'domino' &&
                            gs.roundSummary.winner !== 'draw' &&
                            loserRemainingTiles.length > 0
                              ? loserRemainingTiles.length * 90 + 480
                              : 300
                          }
                          durationMs={850}
                          badgeSide="right"
                          highlightColor="#34d399"
                        />
                      </div>
                    </div>

                    {/* VS Ayırıcısı */}
                    <div className="flex flex-col items-center justify-center px-1">
                      <span className="w-8 h-8 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-[10px] font-black text-emerald-200/70">
                        VS
                      </span>
                      <span className="mt-1 text-[9px] font-bold text-emerald-200/45 tabular-nums">
                        {targetMatchScore} {t('pts')}
                      </span>
                    </div>

                    {/* Rəqib */}
                    <div
                      className={`rounded-xl p-2.5 border transition min-w-0 ${
                        isDefeat
                          ? 'bg-rose-500/10 border-rose-400/35'
                          : 'bg-white/[0.03] border-white/[0.06]'
                      }`}
                    >
                      <div className="text-[10px] font-black text-rose-300 truncate">
                        {isTeam2v2 ? 'RƏQİB KOM.' : oppName}
                      </div>
                      <div className="mt-0.5 text-xl font-black text-white tabular-nums flex items-center justify-center">
                        <AnimatedScoreValue
                          value={oppScore}
                          initialFrom={
                            didOppSideWinRound
                              ? Math.max(0, oppScore - gs.roundSummary.pointsAwarded)
                              : oppScore
                          }
                          delayMs={
                            gs.roundSummary.reason === 'domino' &&
                            gs.roundSummary.winner !== 'draw' &&
                            loserRemainingTiles.length > 0
                              ? loserRemainingTiles.length * 90 + 480
                              : 300
                          }
                          durationMs={850}
                          badgeSide="left"
                          highlightColor="#fb7185"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Təkrar Oyun Dəvəti (yalnız otaq açıqdırsa) */}
              {(() => {
                const activeRematchSeats = onlineSeats.filter(
                  (s) => !(gs.disconnectedUserIds ?? []).includes(s.userId),
                )
                const requiredCount = Math.max(2, activeRematchSeats.length || onlineSeats.length)
                const legacyVoterUid =
                  gs.rematchRequest === myRole
                    ? myUserId
                    : gs.rematchRequest === oppRole
                      ? otherSeats[0]?.userId
                      : undefined
                const rematchVoters = Array.from(
                  new Set([...(gs.rematchVoterIds ?? []), ...(legacyVoterUid ? [legacyVoterUid] : [])].filter(Boolean)),
                )
                const hasVotedRematch = rematchVoters.includes(myUserId)
                const otherVotedCount = rematchVoters.filter((id) => id !== myUserId).length

                return (
                  <>
                    {gs.matchOver && otherVotedCount > 0 && !hasVotedRematch && !gs.closedByOpponent && (
                      <div className="mt-3 rounded-xl bg-amber-400/20 border border-amber-400/50 px-3 py-2 text-xs font-extrabold text-amber-200 animate-pulse">
                        {onlineSeats.length > 2
                          ? `${otherVotedCount} oyunçu təkrar oyun təklif edir (${rematchVoters.length}/${requiredCount})`
                          : `${oppName} təkrar oyun təklif edir!`}
                      </div>
                    )}

                    {/* Əməliyyat Düymələri */}
                    <div className="mt-4 flex gap-2.5">
                      <button
                        type="button"
                        onClick={requestLeaveMatch}
                        className={
                          hasRightAction
                            ? 'flex-1 py-3 rounded-2xl bg-white/[0.07] hover:bg-white/[0.12] border border-white/15 text-xs font-extrabold text-emerald-100 active:scale-[0.98] transition cursor-pointer'
                            : 'w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-[#052219] text-xs font-black tracking-wide shadow-lg shadow-amber-500/20 active:scale-[0.98] transition cursor-pointer'
                        }
                      >
                        {t('main_menu')}
                      </button>

                      {gs.matchOver ? (
                        !gs.closedByOpponent && (
                          <button
                            type="button"
                            disabled={hasVotedRematch}
                            onClick={() => void handleRematchAction()}
                            className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-[#052219] text-xs font-black flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20 disabled:opacity-65 active:scale-[0.98] transition cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>
                              {hasVotedRematch
                                ? onlineSeats.length > 2
                                  ? `Gözlənilir (${rematchVoters.length}/${requiredCount})`
                                  : 'Rəqib gözlənilir...'
                                : otherVotedCount > 0
                                  ? onlineSeats.length > 2
                                    ? `Qəbul et (${rematchVoters.length}/${requiredCount})`
                                    : 'Qəbul et'
                                  : 'Təkrar Oyna'}
                            </span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleNextOnlineRound()}
                          className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-[#052219] text-xs font-black shadow-lg shadow-amber-500/20 active:scale-[0.98] transition cursor-pointer"
                        >
                          {t('next_round')} →
                        </button>
                      )}
                    </div>
                  </>
                )
              })()}
            </motion.div>
          </div>
        )
      })()}
      {showExitConfirm && !gs.matchOver && !gs.closedByOpponent && (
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
                {isAdminOnline ? 'Oyundan çıxsanız, otaq bağlanacaq və statistikaya təsir etməyəcək.' : 'Oyunu tərk etsəniz, matç başa çatacaq və texniki məğlubiyyət qeydə alınacaq.'}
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
                  void handleLeaveRoom()
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-500/85 hover:bg-rose-500 text-xs font-black text-white shadow-lg cursor-pointer"
              >
                Bəli, çıx
              </button>
            </div>
          </motion.div>
        </div>
      )}
      <AnimatePresence>
        {incomingChatToast && !isChatOpen && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: -14, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.94 }}
            onClick={() => {
              setIsChatOpen(true)
              setSeenChatCount(totalRemoteMessages)
              setIncomingChatToast(null)
            }}
            className="fixed top-16 left-1/2 -translate-x-1/2 z-40 max-w-[88vw] sm:max-w-sm px-3.5 py-2 rounded-2xl bg-[#0b3f30]/95 border border-amber-400/60 shadow-2xl flex items-center gap-2 text-left cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold text-amber-300 truncate">
                {incomingChatToast.senderName}
              </div>
              <div className="text-xs font-semibold text-white truncate">
                {incomingChatToast.text}
              </div>
            </div>
          </motion.button>
        )}
      </AnimatePresence>

      {isChatOpen && (
        <div
          onClick={() => setIsChatOpen(false)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#0b3f30] border-2 border-amber-400/45 shadow-2xl overflow-hidden flex flex-col max-h-[78dvh]"
          >
            <div className="flex items-center justify-between px-4 py-3 bg-black/30 border-b border-white/10">
              <div className="flex items-center gap-2 min-w-0">
                <MessageCircle className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-sm font-black text-amber-300 truncate">
                  {onlineSeats.length > 2 ? 'Masa Çatı' : `${oppName} ilə çat`}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsChatOpen(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-emerald-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-[180px] max-h-64 overflow-y-auto p-3.5 space-y-2.5">
              {(gs.chatMessages ?? []).length === 0 ? (
                <div className="h-36 flex items-center justify-center text-center text-xs text-emerald-100/60 px-4">
                  Rəqibə salam göndərin və ya aşağıdan mesaj yazın...
                </div>
              ) : (
                (gs.chatMessages ?? []).map((msg) => {
                  const isMine = msg.senderUserId
                    ? msg.senderUserId === myUserId
                    : msg.sender === myRole
                  const timeStr = new Date(msg.sentAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${
                        isMine ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[82%] px-3 py-2 rounded-2xl text-xs leading-relaxed break-words shadow ${
                          isMine
                            ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] font-bold rounded-br-sm'
                            : 'bg-black/45 border border-white/10 text-white rounded-bl-sm'
                        }`}
                      >
                        {!isMine && (
                          <div className="text-[10px] font-extrabold text-amber-300 mb-0.5">
                            {msg.senderName}
                          </div>
                        )}
                        <div>{msg.text}</div>
                        <div
                          className={`text-[9px] mt-0.5 text-right ${
                            isMine ? 'text-[#052219]/70' : 'text-emerald-100/50'
                          }`}
                        >
                          {timeStr}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
              <div ref={chatBottomRef} />
            </div>

            <div className="px-3 pt-2 pb-1.5 border-t border-white/10 bg-black/20 flex items-center gap-1.5 overflow-x-auto">
              {[
                'Salam! 👋',
                'Uğurlar! 🍀',
                'Əla gediş! 👏',
                'Tələs bir az ⏳',
                'Təbriklər! 🏆',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => void handleSendChatMessage(preset)}
                  className="shrink-0 px-2.5 py-1 rounded-full bg-white/10 hover:bg-amber-400/25 border border-white/15 text-[11px] font-bold text-emerald-100 cursor-pointer transition"
                >
                  {preset}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleSendChatMessage(chatInput)
              }}
              className="p-3 bg-black/35 border-t border-white/10 flex items-center gap-2"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Mesaj yazın..."
                maxLength={140}
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/45 border border-white/15 focus:border-amber-400/70 focus:outline-none text-xs text-white placeholder:text-emerald-100/45"
              />
              <button
                type="submit"
                disabled={!chatInput.trim()}
                className="p-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] font-black disabled:opacity-45 cursor-pointer shadow-md"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </motion.div>
        </div>
      )}
    
      {/* Admin Live Online Match God-Mode Trigger */}
      {isAdminOnline && adminPrivileges.godModeOverlay && gs && (
        <button
          type="button"
          onClick={() => setOnlineAdminOpen(true)}
          title="Admin Onlayn Müdaxilə"
          className="fixed bottom-24 right-3 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-400 to-yellow-500 text-[#041d15] text-[11px] font-black shadow-[0_8px_22px_rgba(251,191,36,0.45)] border border-white/40 active:scale-95 cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5 fill-current" />
          <span>Admin</span>
        </button>
      )}

      {/* Admin Live Online Match Intervention Modal */}
      {isAdminOnline && onlineAdminOpen && gs && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
          onClick={() => setOnlineAdminOpen(false)}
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
                  <h3 className="text-sm font-black text-amber-300">
                    Admin Onlayn Oyun Müdaxiləsi
                  </h3>
                  <p className="text-[11px] text-white/70">
                    Canlı otaq hesabı, rəqib daşları və gediş nəzarəti
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOnlineAdminOpen(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {(() => {
              const myCurrentScore = myScore
              const oppCurrentScore = oppScore
              const firstOppSeat = otherSeats[0]

              const applyOnlinePatch = async (patch: Partial<OnlineGameState>) => {
                await mutateStateOnServer(roomId, (latestRoom) => {
                  const latestGs = latestRoom.game_state
                  if (!latestGs) return null
                  const nextSeq =
                    Math.max(latestGs.stateSeq ?? 0, lastLocalSeqRef.current) + 1
                  lastLocalSeqRef.current = nextSeq
                  const nextState: OnlineGameState = {
                    ...latestGs,
                    ...patch,
                    stateSeq: nextSeq,
                  }
                  return {
                    nextStatus: nextState.matchOver ? 'finished' : latestRoom.status === 'finished' ? 'finished' : 'playing',
                    nextState,
                  }
                })
              }

              const buildMyScorePatch = (nextVal: number): Partial<OnlineGameState> => {
                const nextScores = { ...(gs.scoresByUserId ?? {}), [myUserId]: nextVal }
                if (isTeam2v2 && mySeat?.team) {
                  const nextTeams = {
                    A: gs.teamScores?.A ?? gs.hostScore,
                    B: gs.teamScores?.B ?? gs.guestScore,
                    [mySeat.team]: nextVal,
                  }
                  for (const s of onlineSeats) {
                    if (s.team === mySeat.team) nextScores[s.userId] = nextVal
                  }
                  return {
                    ...(mySeat.team === 'A' ? { hostScore: nextVal } : { guestScore: nextVal }),
                    teamScores: nextTeams,
                    scoresByUserId: nextScores,
                  }
                }
                return {
                  ...(isHost ? { hostScore: nextVal } : { guestScore: nextVal }),
                  scoresByUserId: nextScores,
                }
              }

              const buildOppScorePatch = (nextVal: number): Partial<OnlineGameState> => {
                const nextScores = { ...(gs.scoresByUserId ?? {}) }
                if (isTeam2v2 && oppTeamKey) {
                  const nextTeams = {
                    A: gs.teamScores?.A ?? gs.hostScore,
                    B: gs.teamScores?.B ?? gs.guestScore,
                    [oppTeamKey]: nextVal,
                  }
                  for (const s of onlineSeats) {
                    if (s.team === oppTeamKey) nextScores[s.userId] = nextVal
                  }
                  return {
                    ...(oppTeamKey === 'A' ? { hostScore: nextVal } : { guestScore: nextVal }),
                    teamScores: nextTeams,
                    scoresByUserId: nextScores,
                  }
                }
                if (firstOppSeat) nextScores[firstOppSeat.userId] = nextVal
                return {
                  ...(isHost ? { guestScore: nextVal } : { hostScore: nextVal }),
                  scoresByUserId: nextScores,
                }
              }

              return (
                <div className="space-y-3">
                  {/* Sənin Xalın */}
                  <div className="rounded-2xl bg-black/40 border border-amber-400/25 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-amber-300 uppercase">
                        Sənin Xalın
                      </span>
                      <span className="text-sm font-black text-white">
                        {myCurrentScore}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[-25, -10, 10, 25, 50].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            const nextVal = Math.max(0, myCurrentScore + d)
                            void applyOnlinePatch(buildMyScorePatch(nextVal))
                          }}
                          className="py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/30 border border-amber-400/35 text-[11px] font-black text-amber-200 cursor-pointer"
                        >
                          {d > 0 ? `+${d}` : d}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        value={onlineMyScoreInput}
                        onChange={(e) => setOnlineMyScoreInput(e.target.value)}
                        placeholder="Dəqiq xal"
                        className="w-full px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs font-bold text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const v = Number(onlineMyScoreInput)
                          if (!Number.isNaN(v)) {
                            const nextVal = Math.max(0, Math.round(v))
                            void applyOnlinePatch(buildMyScorePatch(nextVal))
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#041d15] text-[11px] font-black shrink-0 cursor-pointer"
                      >
                        Təyin et
                      </button>
                    </div>
                  </div>

                  {/* Rəqibin Xalı */}
                  <div className="rounded-2xl bg-black/40 border border-rose-400/25 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black text-rose-300 uppercase">
                        Rəqibin Xalı
                      </span>
                      <span className="text-sm font-black text-white">
                        {oppCurrentScore}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {[-25, -10, 10, 25].map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => {
                            const nextVal = Math.max(0, oppCurrentScore + d)
                            void applyOnlinePatch(buildOppScorePatch(nextVal))
                          }}
                          className="py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/35 text-[11px] font-black text-rose-200 cursor-pointer"
                        >
                          {d > 0 ? `+${d}` : d}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => void applyOnlinePatch(buildOppScorePatch(0))}
                        className="py-1.5 rounded-xl bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/45 text-[11px] font-black text-white cursor-pointer"
                      >
                        0 et
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="number"
                        value={onlineOppScoreInput}
                        onChange={(e) => setOnlineOppScoreInput(e.target.value)}
                        placeholder="Rəqib xalı"
                        className="w-full px-2.5 py-1.5 rounded-xl bg-black/50 border border-white/15 text-xs font-bold text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const v = Number(onlineOppScoreInput)
                          if (!Number.isNaN(v)) {
                            const nextVal = Math.max(0, Math.round(v))
                            void applyOnlinePatch(buildOppScorePatch(nextVal))
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-rose-400 text-[#190408] text-[11px] font-black shrink-0 cursor-pointer"
                      >
                        Təyin et
                      </button>
                    </div>
                  </div>

                  {/* Gediş və Matç Müdaxiləsi */}
                  <div className="rounded-2xl bg-black/40 border border-emerald-400/25 p-3 space-y-2">
                    <span className="text-[11px] font-black text-emerald-300 uppercase block">
                      Onlayn Gediş Nəzarəti
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void applyOnlinePatch({
                            turn: myRole,
                            activeTurnUserId: myUserId,
                            turnStartedAt: Date.now(),
                          })
                          setOnlineAdminOpen(false)
                        }}
                        className="py-2 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-[11px] font-black text-emerald-100 cursor-pointer"
                      >
                        Gedişi Mənə Keçir
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const nextHands = { ...(gs.handsByUserId ?? {}) }
                          if (firstOppSeat) nextHands[firstOppSeat.userId] = []
                          void applyOnlinePatch({
                            ...(isHost ? { guestHand: [] } : { hostHand: [] }),
                            handsByUserId: nextHands,
                          })
                          setOnlineAdminOpen(false)
                        }}
                        className="py-2 px-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[11px] font-black text-sky-100 cursor-pointer"
                      >
                        Rəqib Əlini Sıfırla
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void applyOnlinePatch({
                            ...buildMyScorePatch(targetMatchScore),
                            matchOver: true,
                            roundSummary: {
                              winner: myRole,
                              winnerUserId: myUserId,
                              winnerTeam: isTeam2v2 ? mySeat?.team ?? null : null,
                              winnerLabel: user?.username ?? 'Qalib',
                              reason: 'domino',
                              pointsAwarded: 0,
                              hostRemainingPips: 0,
                              guestRemainingPips: 0,
                            },
                          })
                          setOnlineAdminOpen(false)
                        }}
                        className="col-span-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-[#041d15] text-xs font-black shadow cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        <Trophy className="w-4 h-4" />
                        <span>Onlayn Matçı Dərhal Qazan</span>
                      </button>
                    </div>
                  </div>

                  {/* Rəqib Daşları (X-Ray) */}
                  {adminPrivileges.xrayOpponentTiles && (
                    <div className="rounded-2xl bg-black/40 border border-purple-400/30 p-3 space-y-2">
                      <span className="text-[11px] font-black text-purple-300 uppercase flex items-center gap-1">
                        <Eye className="w-3.5 h-3.5" />
                        <span>Rəqibin Daşları (X-Ray: {oppHand.length})</span>
                      </span>
                      {oppHand.length === 0 ? (
                        <div className="text-[11px] text-white/60">Rəqibin əlində daş yoxdur.</div>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {oppHand.map((t) => (
                            <span
                              key={t.id}
                              className="px-2 py-1 rounded-lg bg-purple-500/20 border border-purple-400/40 text-xs font-black text-purple-100"
                            >
                              [{t.a}|{t.b}]
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Bazar Daşları (Götürmək üçün) */}
                  {adminPrivileges.xrayOpponentTiles && gs.bazaar.length > 0 && (
                    <div className="rounded-2xl bg-black/40 border border-sky-400/30 p-3 space-y-2">
                      <span className="text-[11px] font-black text-sky-300 uppercase block">
                        Bazardakı Daşlar ({gs.bazaar.length}) — Ələ əlavə et
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {gs.bazaar.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => {
                              const nextBazaar = gs.bazaar.filter((x) => x.id !== t.id)
                              const nextMyHand = [...myHand, t]
                              const nextHands = { ...(gs.handsByUserId ?? {}), [myUserId]: nextMyHand }
                              void applyOnlinePatch({
                                bazaar: nextBazaar,
                                handsByUserId: nextHands,
                                ...(isHost ? { hostHand: nextMyHand } : { guestHand: nextMyHand }),
                              })
                            }}
                            className="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/40 border border-sky-400/45 text-xs font-black text-sky-100 cursor-pointer"
                          >
                            +[{t.a}|{t.b}]
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )
            })()}
          </div>
        </div>
      )}

      {/* Dostun səsini oxudan gizli audio elementi */}
      {room.is_private && (
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      )}

          </div>
  )
}
