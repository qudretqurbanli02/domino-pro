import { supabase } from './supabase'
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
  game_state: OnlineGameState | null
  updated_at: string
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
  const maxPlayers = customSettings?.maxPlayers ?? (customSeats?.length === 4 ? 4 : customSeats?.length === 3 ? 3 : 2)
  const settings: RoomSettingsConfig = {
    variant: cleanVariant,
    maxPlayers: (maxPlayers === 3 || maxPlayers === 4 ? maxPlayers : 2),
    targetScore: customSettings?.targetScore ?? vCfg.targetScore,
    turnDurationSec: customSettings?.turnDurationSec ?? 30,
    allowUndo: customSettings?.allowUndo ?? true,
  }

  const dealt = dealMultiplayerHands(cleanVariant, settings.maxPlayers)
  const seats = customSeats && customSeats.length >= 2 ? customSeats : []

  const handsByUserId: Record<string, DominoTileData[]> = {}
  const scoresByUserId: Record<string, number> = {}
  const timeoutsByUserId: Record<string, number> = {}

  seats.forEach((s, idx) => {
    handsByUserId[s.userId] = dealt.hands[idx] ?? []
    scoresByUserId[s.userId] = prevScoresByUserId?.[s.userId] ?? (idx === 0 ? hostScore : guestScore)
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
    turnStartedAt: Date.now() + 2600,
    hostConsecutiveTimeouts: 0,
    guestConsecutiveTimeouts: 0,
    roundSummary: null,
    matchOver: false,
    rematchRequest: null,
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
  if (!supabase) return { room: null, error: 'Supabase bağlantısı yoxdur.' }

  await supabase
    .from('game_rooms')
    .delete()
    .eq('host_id', hostId)
    .eq('status', 'waiting')

  const roomCode = generateRoomCode()
  const cleanVariant = normalizeDominoVariant(variant)
  const vCfg = getVariantConfig(cleanVariant)
  const maxPlayers = (customSettings?.maxPlayers === 3 || customSettings?.maxPlayers === 4)
    ? customSettings.maxPlayers
    : 2

  const settings: RoomSettingsConfig = {
    variant: cleanVariant,
    maxPlayers,
    targetScore: customSettings?.targetScore ?? vCfg.targetScore,
    turnDurationSec: customSettings?.turnDurationSec ?? 30,
    allowUndo: customSettings?.allowUndo ?? true,
  }

  const hostSeat: RoomSeatPlayer = {
    userId: hostId,
    username: hostUsername,
    seatIndex: 0,
    team: maxPlayers === 4 ? 'A' : null,
  }

  const waitingState = {
    variant: cleanVariant,
    roomSettings: settings,
    seats: [hostSeat],
  } as unknown as OnlineGameState

  const { data, error } = await supabase
    .from('game_rooms')
    .insert({
      room_code: roomCode,
      is_private: isPrivate,
      status: 'waiting',
      host_id: hostId,
      host_username: hostUsername,
      game_state: waitingState,
    })
    .select('*')
    .single()

  if (error || !data) {
    return { room: null, error: 'Otaq yaradıla bilmədi.' }
  }
  return { room: data as GameRoomRow, error: null }
}

export async function findOrCreateQuickMatch(
  userId: string,
  username: string,
  variant: DominoVariantId = 'classic',
  customSettings?: Partial<RoomSettingsConfig>,
): Promise<{ room: GameRoomRow | null; error: string | null }> {
  if (!supabase) return { room: null, error: 'Supabase bağlantısı yoxdur.' }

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

  const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString()

  const { data: openRooms } = await supabase
    .from('game_rooms')
    .select('*')
    .eq('status', 'waiting')
    .eq('is_private', false)
    .neq('host_id', userId)
    .gte('created_at', fifteenMinAgo)
    .order('created_at', { ascending: true })
    .limit(25)

  if (openRooms && openRooms.length > 0) {
    const typedRooms = openRooms as GameRoomRow[]
    const matchingRoom = typedRooms.find((r) => {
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

    if (matchingRoom) {
      const existingSeats: RoomSeatPlayer[] = matchingRoom.game_state?.seats ?? [
        {
          userId: matchingRoom.host_id,
          username: matchingRoom.host_username,
          seatIndex: 0,
          team: targetIsTeam2v2 ? 'A' : null,
        },
      ]
      const nextSeatIndex = existingSeats.length
      const nextSeat: RoomSeatPlayer = {
        userId,
        username,
        seatIndex: nextSeatIndex,
        team: targetIsTeam2v2 ? (nextSeatIndex % 2 === 0 ? 'A' : 'B') : null,
      }
      const updatedSeats = [...existingSeats, nextSeat]
      const isNowFull = updatedSeats.length >= targetMaxPlayers

      const normalizedSettings: RoomSettingsConfig = {
        variant: cleanVariant,
        maxPlayers: targetMaxPlayers,
        targetScore: matchingRoom.game_state?.roomSettings?.targetScore ?? targetScore,
        turnDurationSec: targetTurnDurationSec,
        allowUndo: matchingRoom.game_state?.roomSettings?.allowUndo ?? true,
        isTeam2v2: targetIsTeam2v2,
        assistMode: targetAssistMode,
      }

      const nextGameState: OnlineGameState = isNowFull
        ? buildInitialOnlineGameState(
            1,
            0,
            0,
            cleanVariant,
            updatedSeats,
            normalizedSettings,
          )
        : ({
            ...(matchingRoom.game_state ?? {}),
            variant: cleanVariant,
            roomSettings: normalizedSettings,
            seats: updatedSeats,
          } as OnlineGameState)

      const { data: joined, error } = await supabase
        .from('game_rooms')
        .update({
          guest_id: matchingRoom.guest_id ?? userId,
          guest_username: matchingRoom.guest_username ?? username,
          status: isNowFull ? 'playing' : 'waiting',
          game_state: nextGameState,
          updated_at: new Date().toISOString(),
        })
        .eq('id', matchingRoom.id)
        .eq('status', 'waiting')
        .select('*')
        .maybeSingle()

      if (!error && joined) {
        return { room: joined as GameRoomRow, error: null }
      }
    }
  }

  return createRoom(userId, username, false, cleanVariant, {
    maxPlayers: targetMaxPlayers,
    targetScore,
    turnDurationSec: targetTurnDurationSec,
    allowUndo: customSettings?.allowUndo ?? true,
    isTeam2v2: targetIsTeam2v2,
    assistMode: targetAssistMode,
  })
}

export async function joinRoomByCode(
  codeInput: string,
  userId: string,
  username: string,
): Promise<{ room: GameRoomRow | null; error: string | null }> {
  if (!supabase) return { room: null, error: 'Supabase bağlantısı yoxdur.' }

  const cleanCode = codeInput.trim().toUpperCase()
  if (cleanCode.length < 4) {
    return { room: null, error: 'Otaq kodunu düzgün daxil edin.' }
  }

  const { data: found } = await supabase
    .from('game_rooms')
    .select('*')
    .eq('room_code', cleanCode)
    .maybeSingle()

  if (!found) {
    return { room: null, error: 'Bu kodla aktiv otaq tapılmadı.' }
  }

  const room = found as GameRoomRow
  const existingSeats: RoomSeatPlayer[] = room.game_state?.seats ?? [
    {
      userId: room.host_id,
      username: room.host_username,
      seatIndex: 0,
      team: (room.game_state?.roomSettings?.maxPlayers ?? 2) === 4 ? 'A' : null,
    },
  ]

  if (existingSeats.some((s) => s.userId === userId)) {
    return { room, error: null }
  }

  const maxPlayers = room.game_state?.roomSettings?.maxPlayers ?? 2
  if (room.status !== 'waiting' || existingSeats.length >= maxPlayers) {
    return { room: null, error: 'Bu otaq artıq doludur və ya oyun bitib.' }
  }

  const nextSeatIndex = existingSeats.length
  const nextSeat: RoomSeatPlayer = {
    userId,
    username,
    seatIndex: nextSeatIndex,
    team: maxPlayers === 4 ? (nextSeatIndex % 2 === 0 ? 'A' : 'B') : null,
  }
  const updatedSeats = [...existingSeats, nextSeat]
  const roomVariant = normalizeDominoVariant(room.game_state?.variant)
  const isNowFull = updatedSeats.length >= maxPlayers

  const nextGameState: OnlineGameState = isNowFull
    ? buildInitialOnlineGameState(
        1,
        0,
        0,
        roomVariant,
        updatedSeats,
        room.game_state?.roomSettings,
      )
    : ({
        ...(room.game_state ?? {}),
        variant: roomVariant,
        roomSettings: room.game_state?.roomSettings ?? {
          variant: roomVariant,
          maxPlayers,
          targetScore: getVariantConfig(roomVariant).targetScore,
          turnDurationSec: 30,
          allowUndo: true,
        },
        seats: updatedSeats,
      } as OnlineGameState)

  const { data: updated, error } = await supabase
    .from('game_rooms')
    .update({
      guest_id: room.guest_id ?? userId,
      guest_username: room.guest_username ?? username,
      status: isNowFull ? 'playing' : 'waiting',
      game_state: nextGameState,
      updated_at: new Date().toISOString(),
    })
    .eq('id', room.id)
    .select('*')
    .single()

  if (error || !updated) {
    return { room: null, error: 'Otağa qoşulmaq mümkün olmadı.' }
  }

  return { room: updated as GameRoomRow, error: null }
}

export async function fetchRoomById(
  roomId: string,
): Promise<GameRoomRow | null> {
  if (!supabase) return null
  const { data } = await supabase
    .from('game_rooms')
    .select('*')
    .eq('id', roomId)
    .maybeSingle()
  return (data as GameRoomRow) ?? null
}

export async function pushGameState(
  roomId: string,
  nextState: OnlineGameState,
  status: 'playing' | 'finished' = 'playing',
): Promise<void> {
  if (!supabase) return
  await supabase
    .from('game_rooms')
    .update({
      game_state: nextState,
      status,
      updated_at: new Date().toISOString(),
    })
    .eq('id', roomId)
}

export async function closeRoom(roomId: string): Promise<void> {
  if (!supabase) return
  await supabase
    .from('game_rooms')
    .update({
      status: 'finished',
      updated_at: new Date().toISOString(),
    })
    .eq('id', roomId)
}

export function forfeitRoomKeepalive(
  roomId: string,
  currentState: OnlineGameState,
  leaverRole: 'host' | 'guest',
  isAdminLeaver = false,
): void {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  if (!supabaseUrl || !supabaseAnonKey || !roomId) return

  const winnerRole: 'host' | 'guest' | 'draw' = isAdminLeaver
    ? 'draw'
    : leaverRole === 'host'
      ? 'guest'
      : 'host'
  const hostPips = currentState.hostHand.reduce((sum, t) => sum + t.a + t.b, 0)
  const guestPips = currentState.guestHand.reduce((sum, t) => sum + t.a + t.b, 0)

  const nextState: OnlineGameState = {
    ...currentState,
    stateSeq: (currentState.stateSeq ?? 0) + 1,
    closedByOpponent: true,
    abandonedBy: isAdminLeaver ? null : leaverRole,
    matchOver: true,
    rematchRequest: null,
    roundSummary: {
      winner: winnerRole,
      reason: 'forfeit',
      pointsAwarded: 0,
      hostRemainingPips: hostPips,
      guestRemainingPips: guestPips,
      hostRemainingTiles: currentState.hostHand,
      guestRemainingTiles: currentState.guestHand,
    },
  }

  try {
    void fetch(`${supabaseUrl}/rest/v1/game_rooms?id=eq.${encodeURIComponent(roomId)}`, {
      method: 'PATCH',
      keepalive: true,
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${supabaseAnonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        status: 'finished',
        game_state: nextState,
        updated_at: new Date().toISOString(),
      }),
    })
  } catch {
    // ignore unload network errors
  }
}