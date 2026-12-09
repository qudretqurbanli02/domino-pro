import { supabase } from './supabase'
import { dealRound } from '../engine/dominoEngine'
import type { DominoTileData, PlacedArmTile } from '../types/domino'

export type ReactionEmojiId = 'laugh' | 'cool' | 'think' | 'wow' | 'clap' | 'stressed'

export interface OnlineReactionPayload {
  id: string
  sender: 'host' | 'guest'
  emojiId: ReactionEmojiId
  sentAt: number
}

export interface OnlineChatMessage {
  id: string
  sender: 'host' | 'guest'
  senderName: string
  text: string
  sentAt: number
}

export interface UndoSnapshot {
  hostHand: DominoTileData[]
  guestHand: DominoTileData[]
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
  status: 'pending'
}

export interface OnlineRoundSummary {
  winner: 'host' | 'guest' | 'draw'
  reason: 'domino' | 'blocked' | 'timeout' | 'forfeit'
  pointsAwarded: number
  hostRemainingPips: number
  guestRemainingPips: number
  hostRemainingTiles?: DominoTileData[]
  guestRemainingTiles?: DominoTileData[]
}

export interface OnlineGameState {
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
): OnlineGameState {
  const dealt = dealRound()
  return {
    roundNumber,
    hostScore,
    guestScore,
    hostHand: dealt.playerHand,
    guestHand: dealt.opponentHand,
    bazaar: dealt.bazaar,
    rootTile: null,
    leftArm: [],
    rightArm: [],
    leftEnd: null,
    rightEnd: null,
    latestTileId: null,
    turn: dealt.starter === 'player' ? 'host' : 'guest',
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
): Promise<{ room: GameRoomRow | null; error: string | null }> {
  if (!supabase) return { room: null, error: 'Supabase bağlantısı yoxdur.' }

  await supabase
    .from('game_rooms')
    .delete()
    .eq('host_id', hostId)
    .eq('status', 'waiting')

  const roomCode = generateRoomCode()
  const { data, error } = await supabase
    .from('game_rooms')
    .insert({
      room_code: roomCode,
      is_private: isPrivate,
      status: 'waiting',
      host_id: hostId,
      host_username: hostUsername,
      game_state: null,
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
): Promise<{ room: GameRoomRow | null; error: string | null }> {
  if (!supabase) return { room: null, error: 'Supabase bağlantısı yoxdur.' }

  const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString()

  const { data: openRooms } = await supabase
    .from('game_rooms')
    .select('*')
    .eq('status', 'waiting')
    .eq('is_private', false)
    .is('guest_id', null)
    .neq('host_id', userId)
    .gte('created_at', fifteenMinAgo)
    .order('created_at', { ascending: true })
    .limit(1)

  if (openRooms && openRooms.length > 0) {
    const target = openRooms[0] as GameRoomRow
    const initialState = buildInitialOnlineGameState(1, 0, 0)

    const { data: joined, error } = await supabase
      .from('game_rooms')
      .update({
        guest_id: userId,
        guest_username: username,
        status: 'playing',
        game_state: initialState,
        updated_at: new Date().toISOString(),
      })
      .eq('id', target.id)
      .eq('status', 'waiting')
      .select('*')
      .maybeSingle()

    if (!error && joined) {
      return { room: joined as GameRoomRow, error: null }
    }
  }

  return createRoom(userId, username, false)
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
  if (room.host_id === userId) {
    return { room, error: null }
  }

  if (room.status !== 'waiting' || room.guest_id) {
    return { room: null, error: 'Bu otaq artıq doludur və ya oyun bitib.' }
  }

  const initialState = buildInitialOnlineGameState(1, 0, 0)
  const { data: updated, error } = await supabase
    .from('game_rooms')
    .update({
      guest_id: userId,
      guest_username: username,
      status: 'playing',
      game_state: initialState,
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