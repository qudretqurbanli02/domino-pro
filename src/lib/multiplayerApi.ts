import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  tsToIso,
} from './firebase'
import {
  dealMultiplayerHands,
  getVariantConfig,
  normalizeDominoVariant,
  type RoomSettingsConfig,
} from '../engine/variantRules'
import type { DominoTileData, DominoVariantId, PlacedArmTile } from '../types/domino'

export type ReactionEmojiId = 'laugh' | 'cool' | 'think' | 'wow' | 'clap' | 'stressed'

export interface RoomSeatPlayer {
  userId: string
  username: string
  seatIndex: number // 0..3 (4 nəfərlikdə 0 & 2 = Komanda A, 1 & 3 = Komanda B)
  team: 'A' | 'B' | null
}

export interface OnlineReactionPayload {
  id: string
  sender: 'host' | 'guest'
  senderUserId?: string
  emojiId: ReactionEmojiId
  sentAt: number
}

export interface OnlineChatMessage {
  id: string
  sender: 'host' | 'guest'
  senderUserId?: string
  senderName: string
  text: string
  sentAt: number
}

export interface UndoSnapshot {
  hostHand: DominoTileData[]
  guestHand: DominoTileData[]
  handsByUserId?: Record<string, DominoTileData[]>
  hostScore: number
  guestScore: number
  scoresByUserId?: Record<string, number>
  teamScores?: { A: number; B: number }
  activeTurnUserId?: string
  turn: 'host' | 'guest'
  bazaar: DominoTileData[]
  rootTile: DominoTileData | null
  leftArm: PlacedArmTile[]
  rightArm: PlacedArmTile[]
  leftEnd: number | null
  rightEnd: number | null
  latestTileId: string | null
}

export interface OnlineUndoRequest {
  id: string
  requester: 'host' | 'guest'
  requesterUserId?: string
  status: 'pending'
}

export interface OnlineRoundSummary {
  winner: 'host' | 'guest' | 'draw'
  winnerUserId?: string | null
  winnerTeam?: 'A' | 'B' | null
  winnerLabel?: string
  reason: 'domino' | 'blocked' | 'timeout' | 'forfeit'
  pointsAwarded: number
  hostRemainingPips: number
  guestRemainingPips: number
  hostRemainingTiles?: DominoTileData[]
  guestRemainingTiles?: DominoTileData[]
  pipsByUserId?: Record<string, number>
  tilesByUserId?: Record<string, DominoTileData[]>
}

export interface OnlineGameState {
  variant?: DominoVariantId
  roomSettings?: RoomSettingsConfig
  seats?: RoomSeatPlayer[]
  scoresByUserId?: Record<string, number>
  teamScores?: { A: number; B: number }
  handsByUserId?: Record<string, DominoTileData[]>
  activeTurnUserId?: string
  timeoutsByUserId?: Record<string, number>

  roundNumber: number
  stateSeq?: number
  hostScore: number
  guestScore: number
  hostHand: DominoTileData[]
  guestHand: DominoTileData[]
  bazaar: DominoTileData[]
  rootTile: DominoTileData | null
  leftArm: PlacedArmTile[]
  rightArm: PlacedArmTile[]
  leftEnd: number | null
  rightEnd: number | null
  latestTileId: string | null
  turn: 'host' | 'guest'
  turnStartedAt?: number
  hostConsecutiveTimeouts?: number
  guestConsecutiveTimeouts?: number
  roundSummary: OnlineRoundSummary | null
  matchOver: boolean
  rematchRequest?: 'host' | 'guest' | null
  rematchVoterIds?: string[]
  disconnectedUserIds?: string[]
  closedByOpponent?: boolean
  abandonedBy?: 'host' | 'guest' | null
  reaction?: OnlineReactionPayload | null
  chatMessages?: OnlineChatMessage[]
  undoSnapshot?: UndoSnapshot | null
  undoRequest?: OnlineUndoRequest | null
}

export interface GameRoomRow {
  id: string
  room_code: string
  is_private: boolean
  status: 'waiting' | 'playing' | 'finished'
  host_id: string
  host_username: string
  guest_id: string | null
  guest_username: string | null
  participantIds?: string[]
  game_state: OnlineGameState | null
  created_at?: string
  updated_at: string
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T
  }
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v)
      }
    }
    return out as T
  }
  return value
}

function mapRoomDoc(id: string, raw: Record<string, unknown>): GameRoomRow {
  return {
    id,
    room_code: String(raw.room_code ?? ''),
    is_private: Boolean(raw.is_private),
    status: (raw.status as GameRoomRow['status']) ?? 'waiting',
    host_id: String(raw.host_id ?? ''),
    host_username: String(raw.host_username ?? 'Host'),
    guest_id: raw.guest_id ? String(raw.guest_id) : null,
    guest_username: raw.guest_username ? String(raw.guest_username) : null,
    participantIds: Array.isArray(raw.participantIds)
      ? raw.participantIds.map(String)
      : undefined,
    game_state: (raw.game_state as OnlineGameState) ?? null,
    created_at: raw.created_at ? tsToIso(raw.created_at) : undefined,
    updated_at: tsToIso(raw.updated_at),
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code = ''
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)]
  }
  return code
}

export function buildInitialOnlineGameState(
  roundNumber = 1,
  hostScore = 0,
  guestScore = 0,
  variant: DominoVariantId = 'classic',
  customSeats?: RoomSeatPlayer[],
  customSettings?: RoomSettingsConfig,
  prevScoresByUserId?: Record<string, number>,
  prevTeamScores?: { A: number; B: number },
): OnlineGameState {
  const cleanVariant = normalizeDominoVariant(variant)
  const vCfg = getVariantConfig(cleanVariant)
  const maxPlayers =
    customSettings?.maxPlayers ??
    (customSeats?.length === 4 ? 4 : customSeats?.length === 3 ? 3 : 2)
  const normalizedMax: 2 | 3 | 4 = maxPlayers === 3 || maxPlayers === 4 ? maxPlayers : 2
  const isTeam2v2 = normalizedMax === 4 ? Boolean(customSettings?.isTeam2v2) : false
  const settings: RoomSettingsConfig = {
    variant: cleanVariant,
    maxPlayers: normalizedMax,
    targetScore: customSettings?.targetScore ?? vCfg.targetScore,
    turnDurationSec: customSettings?.turnDurationSec ?? 30,
    allowUndo: customSettings?.allowUndo ?? true,
    isTeam2v2,
    assistMode: customSettings?.assistMode ?? true,
  }

  const dealt = dealMultiplayerHands(cleanVariant, settings.maxPlayers)
  const seats = customSeats && customSeats.length >= 2 ? customSeats : []

  const handsByUserId: Record<string, DominoTileData[]> = {}
  const scoresByUserId: Record<string, number> = {}
  const timeoutsByUserId: Record<string, number> = {}

  seats.forEach((s, idx) => {
    handsByUserId[s.userId] = dealt.hands[idx] ?? []
    scoresByUserId[s.userId] =
      prevScoresByUserId?.[s.userId] ?? (idx === 0 ? hostScore : idx === 1 ? guestScore : 0)
    timeoutsByUserId[s.userId] = 0
  })

  const starterSeat = seats[dealt.starterIndex] ?? seats[0]
  const activeTurnUserId = starterSeat?.userId

  return {
    variant: cleanVariant,
    roomSettings: settings,
    seats,
    scoresByUserId,
    teamScores: prevTeamScores ?? { A: hostScore, B: guestScore },
    handsByUserId,
    activeTurnUserId,
    timeoutsByUserId,
    roundNumber,
    stateSeq: 1,
    hostScore,
    guestScore,
    hostHand: dealt.hands[0] ?? [],
    guestHand: dealt.hands[1] ?? [],
    bazaar: dealt.bazaar,
    rootTile: null,
    leftArm: [],
    rightArm: [],
    leftEnd: null,
    rightEnd: null,
    latestTileId: null,
    turn: dealt.starterIndex === 0 ? 'host' : 'guest',
    turnStartedAt: Date.now() + (normalizedMax >= 3 ? 5000 : 4300),
    hostConsecutiveTimeouts: 0,
    guestConsecutiveTimeouts: 0,
    roundSummary: null,
    matchOver: false,
    rematchRequest: null,
    rematchVoterIds: [],
    disconnectedUserIds: [],
    closedByOpponent: false,
    abandonedBy: null,
    reaction: null,
    undoSnapshot: null,
    undoRequest: null,
  }
}

export async function createRoom(
  hostId: string,
  hostUsername: string,
  isPrivate: boolean,
  variant: DominoVariantId = 'classic',
  customSettings?: Partial<RoomSettingsConfig>,
): Promise<{ room: GameRoomRow | null; error: string | null }> {
  if (!isFirebaseConfigured || !auth.currentUser) {
    return { room: null, error: 'Firebase bağlantısı yoxdur.' }
  }

  try {
    const staleQ = query(
      collection(db, 'game_rooms'),
      where('status', '==', 'waiting'),
      limit(30),
    )
    const staleSnap = await getDocs(staleQ)
    await Promise.all(
      staleSnap.docs
        .filter((d) => (d.data() as { host_id?: string }).host_id === hostId)
        .map((d) => deleteDoc(d.ref).catch(() => {})),
    )
  } catch {
    // ignore cleanup failure
  }

  const roomCode = generateRoomCode()
  const cleanVariant = normalizeDominoVariant(variant)
  const vCfg = getVariantConfig(cleanVariant)
  const maxPlayers =
    customSettings?.maxPlayers === 3 || customSettings?.maxPlayers === 4
      ? customSettings.maxPlayers
      : 2

  const isTeam2v2 = maxPlayers === 4 ? Boolean(customSettings?.isTeam2v2) : false
  const settings: RoomSettingsConfig = {
    variant: cleanVariant,
    maxPlayers,
    targetScore: customSettings?.targetScore ?? vCfg.targetScore,
    turnDurationSec: customSettings?.turnDurationSec ?? 30,
    allowUndo: customSettings?.allowUndo ?? true,
    isTeam2v2,
    assistMode: customSettings?.assistMode ?? true,
  }

  const safeHostUsername = hostUsername.trim().slice(0, 32) || 'Host'
  const hostSeat: RoomSeatPlayer = {
    userId: hostId,
    username: safeHostUsername,
    seatIndex: 0,
    team: isTeam2v2 ? 'A' : null,
  }

  const waitingState = stripUndefinedDeep({
    variant: cleanVariant,
    roomSettings: settings,
    seats: [hostSeat],
  }) as unknown as OnlineGameState

  const path = 'game_rooms'
  try {
    const ref = await addDoc(collection(db, path), {
      room_code: roomCode,
      is_private: isPrivate,
      status: 'waiting',
      host_id: hostId,
      host_username: safeHostUsername,
      guest_id: null,
      guest_username: null,
      participantIds: [hostId],
      game_state: waitingState,
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    })

    const nowIso = new Date().toISOString()
    return {
      room: {
        id: ref.id,
        room_code: roomCode,
        is_private: isPrivate,
        status: 'waiting',
        host_id: hostId,
        host_username: safeHostUsername,
        guest_id: null,
        guest_username: null,
        participantIds: [hostId],
        game_state: waitingState,
        created_at: nowIso,
        updated_at: nowIso,
      },
      error: null,
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path)
  }
}

export async function findOrCreateQuickMatch(
  userId: string,
  username: string,
  variant: DominoVariantId = 'classic',
  customSettings?: Partial<RoomSettingsConfig>,
): Promise<{ room: GameRoomRow | null; error: string | null }> {
  if (!isFirebaseConfigured || !auth.currentUser) {
    return { room: null, error: 'Firebase bağlantısı yoxdur.' }
  }

  const cleanVariant = normalizeDominoVariant(variant)
  const vCfg = getVariantConfig(cleanVariant)
  const targetMaxPlayers: 2 | 3 | 4 =
    customSettings?.maxPlayers === 3 || customSettings?.maxPlayers === 4
      ? customSettings.maxPlayers
      : 2
  const targetIsTeam2v2 = targetMaxPlayers === 4 ? Boolean(customSettings?.isTeam2v2) : false
  const targetTurnDurationSec = customSettings?.turnDurationSec ?? 30
  const targetAssistMode = customSettings?.assistMode ?? true
  const targetScore = customSettings?.targetScore ?? vCfg.targetScore
  const safeUsername = username.trim().slice(0, 32) || 'Oyunçu'

  const fifteenMinAgoMs = Date.now() - 15 * 60 * 1000

  try {
    const q = query(
      collection(db, 'game_rooms'),
      where('status', '==', 'waiting'),
      limit(30),
    )
    const snap = await getDocs(q)
    const openRooms = snap.docs
      .map((d) => mapRoomDoc(d.id, d.data() as Record<string, unknown>))
      .filter((r) => {
        if (r.is_private || r.host_id === userId) return false
        const createdMs = r.created_at ? Date.parse(r.created_at) : Date.now()
        return Number.isNaN(createdMs) || createdMs >= fifteenMinAgoMs
      })
      .sort(
        (a, b) =>
          Date.parse(a.created_at ?? a.updated_at) -
          Date.parse(b.created_at ?? b.updated_at),
      )

    const candidateRooms = openRooms.filter((r) => {
      const rVariant = normalizeDominoVariant(r.game_state?.variant)
      const rSettings = r.game_state?.roomSettings
      const rMaxPlayers = rSettings?.maxPlayers ?? 2
      const rIsTeam2v2 = rMaxPlayers === 4 ? Boolean(rSettings?.isTeam2v2) : false
      const rTurnSec = rSettings?.turnDurationSec ?? 30
      const rAssist = rSettings?.assistMode ?? true

      if (
        rVariant !== cleanVariant ||
        rMaxPlayers !== targetMaxPlayers ||
        rIsTeam2v2 !== targetIsTeam2v2 ||
        rTurnSec !== targetTurnDurationSec ||
        rAssist !== targetAssistMode
      ) {
        return false
      }

      const seats: RoomSeatPlayer[] = r.game_state?.seats ?? [
        {
          userId: r.host_id,
          username: r.host_username,
          seatIndex: 0,
          team: targetIsTeam2v2 ? 'A' : null,
        },
      ]
      return seats.length < targetMaxPlayers && !seats.some((s) => s.userId === userId)
    })

    for (const candidate of candidateRooms) {
      const joined = await joinWaitingRoomTransaction(
        candidate.id,
        userId,
        safeUsername,
        {
          variant: cleanVariant,
          maxPlayers: targetMaxPlayers,
          targetScore,
          turnDurationSec: targetTurnDurationSec,
          isTeam2v2: targetIsTeam2v2,
          assistMode: targetAssistMode,
          allowUndo: customSettings?.allowUndo ?? true,
        },
      )
      if (joined.room) {
        return { room: joined.room, error: null }
      }
    }
  } catch (err) {
    console.warn('QuickMatch query fallback to createRoom:', err)
  }

  return createRoom(userId, safeUsername, false, cleanVariant, {
    maxPlayers: targetMaxPlayers,
    targetScore,
    turnDurationSec: targetTurnDurationSec,
    allowUndo: customSettings?.allowUndo ?? true,
    isTeam2v2: targetIsTeam2v2,
    assistMode: targetAssistMode,
  })
}

async function joinWaitingRoomTransaction(
  roomId: string,
  userId: string,
  safeUsername: string,
  fallbackSettings?: Partial<RoomSettingsConfig>,
): Promise<{ room: GameRoomRow | null; error: string | null }> {
  const roomRef = doc(db, 'game_rooms', roomId)
  try {
    const joinedRoom = await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef)
      if (!snap.exists()) {
        throw new Error('ROOM_NOT_FOUND')
      }
      const room = mapRoomDoc(snap.id, snap.data() as Record<string, unknown>)
      const roomVariant = normalizeDominoVariant(
        room.game_state?.variant ?? fallbackSettings?.variant,
      )
      const vCfg = getVariantConfig(roomVariant)
      const maxPlayers =
        room.game_state?.roomSettings?.maxPlayers ??
        fallbackSettings?.maxPlayers ??
        2
      const normalizedMax: 2 | 3 | 4 =
        maxPlayers === 3 || maxPlayers === 4 ? maxPlayers : 2
      const isTeam2v2 =
        normalizedMax === 4
          ? Boolean(
              room.game_state?.roomSettings?.isTeam2v2 ??
                fallbackSettings?.isTeam2v2,
            )
          : false

      const existingSeats: RoomSeatPlayer[] = room.game_state?.seats ?? [
        {
          userId: room.host_id,
          username: room.host_username,
          seatIndex: 0,
          team: isTeam2v2 ? 'A' : null,
        },
      ]

      if (existingSeats.some((s) => s.userId === userId)) {
        return room
      }

      if (room.status !== 'waiting' || existingSeats.length >= normalizedMax) {
        throw new Error('ROOM_FULL')
      }

      const nextSeatIndex = existingSeats.length
      const nextSeat: RoomSeatPlayer = {
        userId,
        username: safeUsername,
        seatIndex: nextSeatIndex,
        team: isTeam2v2 ? (nextSeatIndex % 2 === 0 ? 'A' : 'B') : null,
      }
      const updatedSeats = [...existingSeats, nextSeat]
      const isNowFull = updatedSeats.length >= normalizedMax

      const normalizedSettings: RoomSettingsConfig = {
        variant: roomVariant,
        maxPlayers: normalizedMax,
        targetScore:
          room.game_state?.roomSettings?.targetScore ??
          fallbackSettings?.targetScore ??
          vCfg.targetScore,
        turnDurationSec:
          room.game_state?.roomSettings?.turnDurationSec ??
          fallbackSettings?.turnDurationSec ??
          30,
        allowUndo:
          room.game_state?.roomSettings?.allowUndo ??
          fallbackSettings?.allowUndo ??
          true,
        isTeam2v2,
        assistMode:
          room.game_state?.roomSettings?.assistMode ??
          fallbackSettings?.assistMode ??
          true,
      }

      const nextGameState: OnlineGameState = stripUndefinedDeep(
        isNowFull
          ? buildInitialOnlineGameState(
              1,
              0,
              0,
              roomVariant,
              updatedSeats,
              normalizedSettings,
            )
          : ({
              ...(room.game_state ?? {}),
              variant: roomVariant,
              roomSettings: normalizedSettings,
              seats: updatedSeats,
            } as OnlineGameState),
      )

      const nextParticipants = Array.from(
        new Set([...(room.participantIds ?? [room.host_id]), userId]),
      ).slice(0, 4)

      const nextStatus: 'waiting' | 'playing' = isNowFull ? 'playing' : 'waiting'
      const nextGuestId = room.guest_id ?? userId
      const nextGuestUsername = room.guest_username ?? safeUsername

      tx.update(roomRef, {
        guest_id: nextGuestId,
        guest_username: nextGuestUsername,
        participantIds: nextParticipants,
        status: nextStatus,
        game_state: nextGameState,
        updated_at: serverTimestamp(),
      })

      return {
        ...room,
        guest_id: nextGuestId,
        guest_username: nextGuestUsername,
        participantIds: nextParticipants,
        status: nextStatus,
        game_state: nextGameState,
        updated_at: new Date().toISOString(),
      }
    })

    return { room: joinedRoom, error: null }
  } catch (err) {
    const msg = err instanceof Error ? err.message : ''
    if (msg === 'ROOM_FULL' || msg === 'ROOM_NOT_FOUND') {
      return { room: null, error: 'Bu otaq artıq doludur və ya oyun bitib.' }
    }
    throw err
  }
}

export async function joinRoomByCode(
  codeInput: string,
  userId: string,
  username: string,
): Promise<{ room: GameRoomRow | null; error: string | null }> {
  if (!isFirebaseConfigured || !auth.currentUser) {
    return { room: null, error: 'Firebase bağlantısı yoxdur.' }
  }

  const cleanCode = codeInput.trim().toUpperCase()
  if (cleanCode.length < 4) {
    return { room: null, error: 'Otaq kodunu düzgün daxil edin.' }
  }

  const safeUsername = username.trim().slice(0, 32) || 'Oyunçu'

  const path = 'game_rooms'
  try {
    let foundDoc: Awaited<ReturnType<typeof getDocs>>['docs'][number] | null = null
    try {
      const exactQ = query(
        collection(db, path),
        where('status', '==', 'waiting'),
        where('room_code', '==', cleanCode),
        limit(5),
      )
      const snap = await getDocs(exactQ)
      foundDoc = snap.docs[0] ?? null
    } catch {
      const fallbackQ = query(
        collection(db, path),
        where('status', '==', 'waiting'),
        limit(100),
      )
      const snap = await getDocs(fallbackQ)
      foundDoc =
        snap.docs.find(
          (d) =>
            String((d.data() as { room_code?: string }).room_code ?? '').toUpperCase() ===
            cleanCode,
        ) ?? null
    }

    if (!foundDoc) {
      return { room: null, error: 'Bu kodla aktiv otaq tapılmadı.' }
    }

    return await joinWaitingRoomTransaction(foundDoc.id, userId, safeUsername)
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path)
  }
}

export async function fetchRoomById(roomId: string): Promise<GameRoomRow | null> {
  if (!isFirebaseConfigured || !auth.currentUser || !roomId) return null
  const path = `game_rooms/${roomId}`
  try {
    const snap = await getDoc(doc(db, 'game_rooms', roomId))
    if (!snap.exists()) return null
    return mapRoomDoc(snap.id, snap.data() as Record<string, unknown>)
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path)
  }
}

export function subscribeToRoom(
  roomId: string,
  onUpdate: (room: GameRoomRow) => void,
  onError?: (err: unknown) => void,
): () => void {
  if (!isFirebaseConfigured || !auth.currentUser || !roomId) {
    return () => {}
  }
  const path = `game_rooms/${roomId}`
  return onSnapshot(
    doc(db, 'game_rooms', roomId),
    (snap) => {
      if (snap.exists()) {
        onUpdate(mapRoomDoc(snap.id, snap.data() as Record<string, unknown>))
      }
    },
    (err) => {
      if (onError) onError(err)
      else handleFirestoreError(err, OperationType.GET, path)
    },
  )
}

export async function pushGameState(
  roomId: string,
  nextState: OnlineGameState,
  status: 'playing' | 'finished' = 'playing',
): Promise<void> {
  if (!isFirebaseConfigured || !auth.currentUser || !roomId) return
  const path = `game_rooms/${roomId}`
  try {
    await updateDoc(doc(db, 'game_rooms', roomId), {
      game_state: stripUndefinedDeep(nextState),
      status,
      updated_at: serverTimestamp(),
    })
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path)
  }
}

export async function mutateRoomGameState(
  roomId: string,
  mutator: (latestRoom: GameRoomRow) => {
    nextState: OnlineGameState
    nextStatus?: 'playing' | 'finished'
  } | null,
): Promise<GameRoomRow | null> {
  if (!isFirebaseConfigured || !auth.currentUser || !roomId) return null
  const path = `game_rooms/${roomId}`
  const roomRef = doc(db, 'game_rooms', roomId)
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef)
      if (!snap.exists()) return null
      const latestRoom = mapRoomDoc(snap.id, snap.data() as Record<string, unknown>)
      const result = mutator(latestRoom)
      if (!result) return latestRoom

      const latestSeq = latestRoom.game_state?.stateSeq ?? 0
      const isRoundBump =
        (result.nextState.roundNumber ?? 1) !== (latestRoom.game_state?.roundNumber ?? 1) ||
        (Boolean(latestRoom.game_state?.matchOver) && !result.nextState.matchOver)

      const finalState = stripUndefinedDeep({
        ...result.nextState,
        stateSeq: isRoundBump
          ? (result.nextState.stateSeq ?? 1)
          : Math.max(result.nextState.stateSeq ?? 1, latestSeq + 1),
      })
      const finalStatus = result.nextStatus ?? (latestRoom.status === 'finished' ? 'finished' : 'playing')

      tx.update(roomRef, {
        game_state: finalState,
        status: finalStatus,
        updated_at: serverTimestamp(),
      })

      return {
        ...latestRoom,
        status: finalStatus,
        game_state: finalState,
        updated_at: new Date().toISOString(),
      }
    })
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path)
  }
}

export async function closeRoom(roomId: string): Promise<void> {
  if (!isFirebaseConfigured || !auth.currentUser || !roomId) return
  const path = `game_rooms/${roomId}`
  try {
    await updateDoc(doc(db, 'game_rooms', roomId), {
      status: 'finished',
      updated_at: serverTimestamp(),
    })
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path)
  }
}

export function buildLeaveRoomGameState(
  currentState: OnlineGameState,
  roomHostId: string,
  leaverRole: 'host' | 'guest',
  leaverUserId?: string,
  isAdminLeaver = false,
): { nextState: OnlineGameState; nextStatus: 'playing' | 'finished' } {
  const seats = currentState.seats ?? []
  const isMultiPlayer = seats.length > 2
  const isTeam2v2 = seats.length === 4 && Boolean(currentState.roomSettings?.isTeam2v2)

  if (isMultiPlayer && leaverUserId && !isAdminLeaver) {
    const prevDisconnected = currentState.disconnectedUserIds ?? []
    const nextDisconnected = Array.from(new Set([...prevDisconnected, leaverUserId]))
    const activeSeats = seats.filter((s) => !nextDisconnected.includes(s.userId))

    let forceEndWinnerSeat: RoomSeatPlayer | null = null
    let forceEndTeam: 'A' | 'B' | null = null

    if (isTeam2v2) {
      const teamAActive = activeSeats.filter((s) => s.team === 'A')
      const teamBActive = activeSeats.filter((s) => s.team === 'B')
      if (teamAActive.length === 0 && teamBActive.length > 0) {
        forceEndTeam = 'B'
        forceEndWinnerSeat = teamBActive[0]
      } else if (teamBActive.length === 0 && teamAActive.length > 0) {
        forceEndTeam = 'A'
        forceEndWinnerSeat = teamAActive[0]
      }
    } else if (activeSeats.length === 1) {
      forceEndWinnerSeat = activeSeats[0]
    }

    if (forceEndWinnerSeat || activeSeats.length === 0) {
      const pipsByUserId: Record<string, number> = {}
      const tilesByUserId: Record<string, DominoTileData[]> = {}
      seats.forEach((s) => {
        const h =
          currentState.handsByUserId?.[s.userId] ??
          (s.seatIndex === 0
            ? currentState.hostHand
            : s.seatIndex === 1
              ? currentState.guestHand
              : [])
        tilesByUserId[s.userId] = h
        pipsByUserId[s.userId] = h.reduce((sum, t) => sum + t.a + t.b, 0)
      })
      const winnerUid = forceEndWinnerSeat?.userId ?? null
      const winnerRole: 'host' | 'guest' | 'draw' = !winnerUid
        ? 'draw'
        : winnerUid === roomHostId
          ? 'host'
          : 'guest'

      return {
        nextStatus: 'finished',
        nextState: stripUndefinedDeep({
          ...currentState,
          stateSeq: (currentState.stateSeq ?? 0) + 1,
          disconnectedUserIds: nextDisconnected,
          closedByOpponent: true,
          abandonedBy: leaverRole,
          matchOver: true,
          rematchRequest: null,
          rematchVoterIds: [],
          roundSummary: {
            winner: winnerRole,
            winnerUserId: winnerUid,
            winnerTeam: forceEndTeam,
            winnerLabel: forceEndTeam
              ? `Komanda ${forceEndTeam} qalib gəldi (rəqib tərk etdi)`
              : forceEndWinnerSeat
                ? `${forceEndWinnerSeat.username} son aktiv oyunçu kimi qalib gəldi`
                : 'Oyunçular masanı tərk etdi',
            reason: 'forfeit',
            pointsAwarded: 0,
            hostRemainingPips: currentState.hostHand.reduce((sum, t) => sum + t.a + t.b, 0),
            guestRemainingPips: currentState.guestHand.reduce((sum, t) => sum + t.a + t.b, 0),
            hostRemainingTiles: currentState.hostHand,
            guestRemainingTiles: currentState.guestHand,
            pipsByUserId,
            tilesByUserId,
          },
        }),
      }
    }

    // Match continues for remaining active players in 3-4 player room
    let nextTurnUserId = currentState.activeTurnUserId
    let nextTurnRole = currentState.turn
    if (nextTurnUserId === leaverUserId) {
      const leaverIdx = Math.max(
        0,
        seats.findIndex((s) => s.userId === leaverUserId),
      )
      for (let offset = 1; offset <= seats.length; offset++) {
        const candidate = seats[(leaverIdx + offset) % seats.length]
        if (candidate && !nextDisconnected.includes(candidate.userId)) {
          nextTurnUserId = candidate.userId
          nextTurnRole = candidate.userId === roomHostId ? 'host' : 'guest'
          break
        }
      }
    }

    return {
      nextStatus: 'playing',
      nextState: stripUndefinedDeep({
        ...currentState,
        stateSeq: (currentState.stateSeq ?? 0) + 1,
        disconnectedUserIds: nextDisconnected,
        activeTurnUserId: nextTurnUserId,
        turn: nextTurnRole,
        turnStartedAt:
          currentState.activeTurnUserId === leaverUserId
            ? Date.now()
            : currentState.turnStartedAt,
      }),
    }
  }

  const winnerRole: 'host' | 'guest' | 'draw' =
    isAdminLeaver || isMultiPlayer
      ? 'draw'
      : leaverRole === 'host'
        ? 'guest'
        : 'host'
  const winnerUserId =
    winnerRole === 'draw'
      ? null
      : (seats.find((s) =>
          winnerRole === 'host'
            ? s.userId === roomHostId
            : s.userId !== roomHostId,
        )?.userId ?? null)
  const hostPips = currentState.hostHand.reduce((sum, t) => sum + t.a + t.b, 0)
  const guestPips = currentState.guestHand.reduce((sum, t) => sum + t.a + t.b, 0)
  const pipsByUserId: Record<string, number> = {}
  const tilesByUserId: Record<string, DominoTileData[]> = {}
  seats.forEach((s) => {
    const h =
      currentState.handsByUserId?.[s.userId] ??
      (s.seatIndex === 0
        ? currentState.hostHand
        : s.seatIndex === 1
          ? currentState.guestHand
          : [])
    tilesByUserId[s.userId] = h
    pipsByUserId[s.userId] = h.reduce((sum, t) => sum + t.a + t.b, 0)
  })

  return {
    nextStatus: 'finished',
    nextState: stripUndefinedDeep({
      ...currentState,
      stateSeq: (currentState.stateSeq ?? 0) + 1,
      closedByOpponent: true,
      abandonedBy: isAdminLeaver ? null : leaverRole,
      matchOver: true,
      rematchRequest: null,
      rematchVoterIds: [],
      roundSummary: {
        winner: winnerRole,
        winnerUserId,
        winnerLabel:
          isMultiPlayer && leaverUserId
            ? `${seats.find((s) => s.userId === leaverUserId)?.username ?? 'Oyunçu'} oyunu tərk etdi`
            : undefined,
        reason: 'forfeit',
        pointsAwarded: 0,
        hostRemainingPips: hostPips,
        guestRemainingPips: guestPips,
        hostRemainingTiles: currentState.hostHand,
        guestRemainingTiles: currentState.guestHand,
        pipsByUserId,
        tilesByUserId,
      },
    }),
  }
}

export function forfeitRoomKeepalive(
  roomId: string,
  currentState: OnlineGameState,
  leaverRole: 'host' | 'guest',
  isAdminLeaver = false,
  leaverUserId?: string,
  roomHostId?: string,
): void {
  if (!isFirebaseConfigured || !auth.currentUser || !roomId) return

  const resolvedHostId = roomHostId || currentState.seats?.[0]?.userId || ''
  const { nextState, nextStatus } = buildLeaveRoomGameState(
    currentState,
    resolvedHostId,
    leaverRole,
    leaverUserId,
    isAdminLeaver,
  )

  void updateDoc(doc(db, 'game_rooms', roomId), {
    status: nextStatus,
    game_state: nextState,
    updated_at: serverTimestamp(),
  }).catch(() => {
    // ignore unload network errors
  })
}