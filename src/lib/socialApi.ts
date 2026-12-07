import { supabase } from './supabase'

export interface PublicPlayerProfile {
  id: string
  username: string
  rating: number
  wins: number
  losses: number
  streak: number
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

function mapProfileRow(row: Record<string, unknown>): PublicPlayerProfile {
  return {
    id: String(row.id ?? ''),
    username: String(row.username ?? 'Oyunçu'),
    rating: Number(row.rating ?? 1000),
    wins: Number(row.wins ?? 0),
    losses: Number(row.losses ?? 0),
    streak: Number(row.streak ?? 0),
  }
}

export async function fetchLeaderboard(): Promise<PublicPlayerProfile[]> {
  if (!supabase) return []

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('rating', { ascending: false })
    .limit(50)

  if (error || !data) return []
  return (data as Record<string, unknown>[]).map(mapProfileRow)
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