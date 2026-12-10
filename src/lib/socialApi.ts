import { supabase } from './supabase'
import type { TableThemeId, TileThemeId } from '../types/domino'

export interface PublicPlayerProfile {
  lastSeenAt?: string | null
  updatedAt?: string | null
  id: string
  username: string
  rating: number
  wins: number
  losses: number
  streak: number
  tile_theme?: TileThemeId
  table_theme?: TableThemeId
  avatar_id?: string
  avatar_url?: string | null
  frame_id?: string
}

export interface FriendItem {
  friendshipId: string
  profile: PublicPlayerProfile
}

export interface SocialOverview {
  friends: FriendItem[]
  incoming: FriendItem[]
  outgoing: FriendItem[]
}

export interface FriendMessage {
  id: string
  sender_id: string
  receiver_id: string
  content: string
  is_read: boolean
  created_at: string
}

function mapProfileRow(row: Record<string, unknown>): PublicPlayerProfile {
  return {
    id: String(row.id ?? ''),
    username: String(row.username ?? 'Oyunçu'),
    rating: Number(row.rating ?? 1000),
    lastSeenAt: row.last_seen_at ? String(row.last_seen_at) : null,
    updatedAt: row.updated_at ? String(row.updated_at) : null,
    wins: Number(row.wins ?? 0),
    losses: Number(row.losses ?? 0),
    streak: Number(row.streak ?? 0),
    tile_theme: row.tile_theme ? (String(row.tile_theme) as TileThemeId) : undefined,
    table_theme: row.table_theme ? (String(row.table_theme) as TableThemeId) : undefined,
    avatar_id: row.avatar_id ? String(row.avatar_id) : undefined,
    avatar_url: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    frame_id: row.frame_id ? String(row.frame_id) : undefined,
  }
}

export async function fetchLeaderboard(period: 'weekly' | 'monthly' | 'all_time' = 'all_time'): Promise<PublicPlayerProfile[]> {
  if (!supabase) return []
  const { data, error } = await supabase.from('profiles').select('*').order('rating', { ascending: false }).limit(100)
  if (error || !data) return []
  const rows = data as Record<string, unknown>[]
  if (period === 'all_time') return rows.slice(0, 50).map(mapProfileRow)
  const days = period === 'weekly' ? 7 : 30
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000
  return rows.filter((r) => { const ts = r.last_seen_at ?? r.updated_at ?? r.last_active_at ?? r.created_at; return typeof ts === 'string' && !Number.isNaN(Date.parse(ts)) && Date.parse(ts) >= cutoff }).slice(0, 50).map(mapProfileRow)
}

export async function searchPlayersByUsername(
  query: string,
  excludeUserId?: string,
): Promise<PublicPlayerProfile[]> {
  if (!supabase) return []
  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .ilike('username', `%${trimmed}%`)
    .order('rating', { ascending: false })
    .limit(15)

  if (error || !data) return []
  return (data as Record<string, unknown>[])
    .map(mapProfileRow)
    .filter((p) => p.id !== excludeUserId)
}

export async function fetchSocialOverview(
  currentUserId: string,
): Promise<SocialOverview> {
  const empty: SocialOverview = { friends: [], incoming: [], outgoing: [] }
  if (!supabase) return empty

  const { data: rows, error } = await supabase
    .from('friendships')
    .select('id, requester_id, addressee_id, status')
    .or(`requester_id.eq.${currentUserId},addressee_id.eq.${currentUserId}`)

  if (error || !rows || rows.length === 0) return empty

  const otherIds = Array.from(
    new Set(
      rows.map((r) =>
        r.requester_id === currentUserId ? r.addressee_id : r.requester_id,
      ),
    ),
  )

  const { data: profilesData } = await supabase
    .from('profiles')
    .select('*')
    .in('id', otherIds)

  const profileMap = new Map<string, PublicPlayerProfile>()
  for (const raw of (profilesData ?? []) as Record<string, unknown>[]) {
    const mapped = mapProfileRow(raw)
    profileMap.set(mapped.id, mapped)
  }

  const friends: FriendItem[] = []
  const incoming: FriendItem[] = []
  const outgoing: FriendItem[] = []

  for (const row of rows) {
    const isRequester = row.requester_id === currentUserId
    const otherId = isRequester ? row.addressee_id : row.requester_id
    const profile = profileMap.get(otherId)
    if (!profile) continue

    const item: FriendItem = {
      friendshipId: row.id as string,
      profile,
    }

    if (row.status === 'accepted') {
      friends.push(item)
    } else if (isRequester) {
      outgoing.push(item)
    } else {
      incoming.push(item)
    }
  }

  return { friends, incoming, outgoing }
}

export async function sendFriendRequest(
  requesterId: string,
  addresseeId: string,
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Bağlantı yoxdur.' }

  const { data: existing } = await supabase
    .from('friendships')
    .select('id, requester_id, status')
    .or(
      `and(requester_id.eq.${requesterId},addressee_id.eq.${addresseeId}),and(requester_id.eq.${addresseeId},addressee_id.eq.${requesterId})`,
    )
    .maybeSingle()

  if (existing) {
    if (existing.status === 'accepted') {
      return { error: 'Artıq dost siyahınızdadır.' }
    }
    if (existing.requester_id === addresseeId) {
      await supabase
        .from('friendships')
        .update({ status: 'accepted' })
        .eq('id', existing.id)
      return { error: null }
    }
    return { error: 'Artıq sorğu göndərilib.' }
  }

  const { error } = await supabase.from('friendships').insert({
    requester_id: requesterId,
    addressee_id: addresseeId,
    status: 'pending',
  })

  if (error) {
    return { error: 'Sorğu göndərilə bilmədi.' }
  }
  return { error: null }
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  if (!supabase) return
  await supabase
    .from('friendships')
    .update({ status: 'accepted' })
    .eq('id', friendshipId)
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  if (!supabase) return
  await supabase.from('friendships').delete().eq('id', friendshipId)
}

export async function fetchFriendMessages(
  currentUserId: string,
  friendId: string,
): Promise<{ messages: FriendMessage[]; error: string | null }> {
  if (!supabase) return { messages: [], error: 'Supabase bağlantısı yoxdur.' }

  const { data, error } = await supabase
    .from('friend_messages')
    .select('id, sender_id, receiver_id, content, is_read, created_at')
    .or(
      `and(sender_id.eq.${currentUserId},receiver_id.eq.${friendId}),and(sender_id.eq.${friendId},receiver_id.eq.${currentUserId})`,
    )
    .order('created_at', { ascending: true })
    .limit(120)

  if (error) {
    return { messages: [], error: error.message }
  }

  return {
    messages: (data ?? []) as FriendMessage[],
    error: null,
  }
}

export async function sendFriendMessage(
  senderId: string,
  receiverId: string,
  rawContent: string,
): Promise<{ message: FriendMessage | null; error: string | null }> {
  if (!supabase) return { message: null, error: 'Supabase bağlantısı yoxdur.' }

  const content = rawContent.trim()
  if (!content) return { message: null, error: 'Boş mesaj göndərilə bilməz.' }

  const { data, error } = await supabase
    .from('friend_messages')
    .insert({
      sender_id: senderId,
      receiver_id: receiverId,
      content: content.slice(0, 500),
    })
    .select('id, sender_id, receiver_id, content, is_read, created_at')
    .single()

  if (error || !data) {
    return {
      message: null,
      error: error?.message ?? 'Mesaj göndərilə bilmədi.',
    }
  }

  return { message: data as FriendMessage, error: null }
}

export async function markFriendMessagesAsRead(
  currentUserId: string,
  friendId: string,
): Promise<void> {
  if (!supabase) return
  await supabase
    .from('friend_messages')
    .update({ is_read: true })
    .eq('sender_id', friendId)
    .eq('receiver_id', currentUserId)
    .eq('is_read', false)
}

export async function fetchUnreadMessageSenders(
  currentUserId: string,
): Promise<Record<string, number>> {
  if (!supabase) return {}

  const { data, error } = await supabase
    .from('friend_messages')
    .select('sender_id')
    .eq('receiver_id', currentUserId)
    .eq('is_read', false)

  if (error || !data) return {}

  const counts: Record<string, number> = {}
  for (const row of data) {
    const sid = String(row.sender_id ?? '')
    if (!sid) continue
    counts[sid] = (counts[sid] ?? 0) + 1
  }
  return counts
}

export type UserNotificationType = 'game_invite' | 'friend_accepted' | 'system'

export interface UserNotification {
  id: string
  user_id: string
  actor_id: string | null
  actor_username: string
  type: UserNotificationType
  title: string
  body: string
  payload: Record<string, string>
  is_read: boolean
  created_at: string
}

export async function fetchUserNotifications(
  userId: string,
): Promise<UserNotification[]> {
  if (!supabase || !userId) return []
  const { data, error } = await supabase
    .from('user_notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(40)
  if (error || !data) return []
  return data as UserNotification[]
}

export async function sendUserNotification(
  targetUserId: string,
  actorId: string,
  actorUsername: string,
  type: UserNotificationType,
  title: string,
  body: string,
  payload: Record<string, string> = {},
): Promise<void> {
  if (!supabase || !targetUserId || !actorId || targetUserId === actorId) return
  await supabase.from('user_notifications').insert({
    user_id: targetUserId,
    actor_id: actorId,
    actor_username: actorUsername,
    type,
    title,
    body,
    payload,
  })
}

export async function markNotificationRead(
  notificationId: string,
): Promise<void> {
  if (!supabase || !notificationId) return
  await supabase
    .from('user_notifications')
    .update({ is_read: true })
    .eq('id', notificationId)
}

export async function markAllNotificationsRead(
  userId: string,
): Promise<void> {
  if (!supabase || !userId) return
  await supabase
    .from('user_notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false)
}

export async function deleteUserNotification(
  notificationId: string,
): Promise<void> {
  if (!supabase || !notificationId) return
  await supabase
    .from('user_notifications')
    .delete()
    .eq('id', notificationId)
}
