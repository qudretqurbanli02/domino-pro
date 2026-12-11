import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore'
import {
  auth,
  db,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  tsToIso,
} from './firebase'
import type { TableThemeId, TileThemeId } from '../types/domino'
import {
  getLeaderboardRoster,
  type LeaderboardCategoryId,
} from '../data/leaderboardRoster'

export interface PublicPlayerProfile {
  lastSeenAt?: string | null
  updatedAt?: string | null
  id: string
  username: string
  rating: number
  wins: number
  losses: number
  streak: number
  category?: LeaderboardCategoryId | 'registered'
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

function mapProfileRow(id: string, row: Record<string, unknown>): PublicPlayerProfile {
  return {
    id: String(row.id ?? id),
    username: String(row.username ?? 'Oyunçu'),
    rating: Number(row.rating ?? 1000),
    lastSeenAt: row.last_seen_at ? String(row.last_seen_at) : null,
    updatedAt: row.updated_at ? tsToIso(row.updated_at) : null,
    wins: Number(row.wins ?? 0),
    losses: Number(row.losses ?? 0),
    streak: Number(row.streak ?? 0),
    category: 'registered',
    tile_theme: row.tile_theme ? (String(row.tile_theme) as TileThemeId) : undefined,
    table_theme: row.table_theme ? (String(row.table_theme) as TableThemeId) : undefined,
    avatar_id: row.avatar_id ? String(row.avatar_id) : undefined,
    avatar_url: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    frame_id: row.frame_id ? String(row.frame_id) : undefined,
  }
}

export async function fetchLeaderboard(
  period: 'weekly' | 'monthly' | 'all_time' = 'all_time',
): Promise<PublicPlayerProfile[]> {
  let realPlayers: PublicPlayerProfile[] = []

  if (isFirebaseConfigured && auth.currentUser) {
    const path = 'profiles'
    try {
      let lastSnap: QueryDocumentSnapshot<DocumentData> | null = null
      const maxBatches = 5
      for (let batchIdx = 0; batchIdx < maxBatches; batchIdx++) {
        const q: Query<DocumentData> = lastSnap
          ? query(
              collection(db, path),
              orderBy('rating', 'desc'),
              startAfter(lastSnap),
              limit(100),
            )
          : query(collection(db, path), orderBy('rating', 'desc'), limit(100))
        const snap: QuerySnapshot<DocumentData> = await getDocs(q)
        if (snap.empty) break
        realPlayers.push(
          ...snap.docs.map((d) =>
            mapProfileRow(d.id, d.data() as Record<string, unknown>),
          ),
        )
        if (snap.docs.length < 100) break
        lastSnap = snap.docs[snap.docs.length - 1]
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path)
    }
  }

  const nowMs = Date.now()
  const rosterPlayers: PublicPlayerProfile[] = getLeaderboardRoster(nowMs).map((entry) => ({
    id: entry.id,
    username: entry.username,
    rating: entry.rating,
    wins: entry.wins,
    losses: entry.losses,
    streak: entry.streak,
    category: entry.category,
    tile_theme: entry.tile_theme,
    table_theme: entry.table_theme,
    avatar_id: entry.avatar_id,
    lastSeenAt: entry.lastSeenAt,
    updatedAt: entry.lastSeenAt,
  }))

  const seenIds = new Set(realPlayers.map((p) => p.id))
  const seenNames = new Set(realPlayers.map((p) => p.username.trim().toLowerCase()))
  const combined: PublicPlayerProfile[] = [...realPlayers]

  for (const entry of rosterPlayers) {
    const key = entry.username.trim().toLowerCase()
    if (seenIds.has(entry.id) || seenNames.has(key)) continue
    seenIds.add(entry.id)
    seenNames.add(key)
    combined.push(entry)
  }

  combined.sort((a, b) => {
    if (b.rating !== a.rating) return b.rating - a.rating
    if (b.wins !== a.wins) return b.wins - a.wins
    return a.username.localeCompare(b.username)
  })

  if (period === 'all_time') return combined

  const days = period === 'weekly' ? 7 : 30
  const cutoff = nowMs - days * 24 * 60 * 60 * 1000
  return combined.filter((p) => {
    const ts = p.lastSeenAt ?? p.updatedAt
    return typeof ts === 'string' && !Number.isNaN(Date.parse(ts)) && Date.parse(ts) >= cutoff
  })
}

export async function searchPlayersByUsername(
  searchText: string,
  excludeUserId?: string,
): Promise<PublicPlayerProfile[]> {
  if (!isFirebaseConfigured || !auth.currentUser) return []
  const trimmed = searchText.trim().toLowerCase()
  if (trimmed.length < 2) return []

  const path = 'profiles'
  try {
    const byId = new Map<string, PublicPlayerProfile>()

    const prefixQ = query(
      collection(db, path),
      where('usernameLower', '>=', trimmed),
      where('usernameLower', '<=', `${trimmed}\uf8ff`),
      limit(25),
    )
    const prefixSnap = await getDocs(prefixQ)
    for (const d of prefixSnap.docs) {
      const p = mapProfileRow(d.id, d.data() as Record<string, unknown>)
      if (p.id !== excludeUserId) {
        byId.set(p.id, p)
      }
    }

    if (byId.size < 10) {
      const topQ = query(collection(db, path), orderBy('rating', 'desc'), limit(80))
      const topSnap = await getDocs(topQ)
      for (const d of topSnap.docs) {
        const p = mapProfileRow(d.id, d.data() as Record<string, unknown>)
        if (
          p.id !== excludeUserId &&
          !byId.has(p.id) &&
          p.username.toLowerCase().includes(trimmed)
        ) {
          byId.set(p.id, p)
        }
      }
    }

    return Array.from(byId.values()).slice(0, 15)
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path)
  }
}

export async function fetchSocialOverview(
  currentUserId: string,
): Promise<SocialOverview> {
  const empty: SocialOverview = { friends: [], incoming: [], outgoing: [] }
  if (!isFirebaseConfigured || !auth.currentUser || !currentUserId) return empty

  const path = 'friendships'
  try {
    const q = query(
      collection(db, path),
      where('participants', 'array-contains', currentUserId),
      limit(100),
    )
    const snap = await getDocs(q)
    if (snap.empty) return empty

    const rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as {
        requester_id: string
        addressee_id: string
        status: string
      }),
    }))

    const otherIds = Array.from(
      new Set(
        rows.map((r) =>
          r.requester_id === currentUserId ? r.addressee_id : r.requester_id,
        ),
      ),
    )

    const profileDocs = await Promise.all(
      otherIds.map(async (pid) => {
        try {
          const pSnap = await getDoc(doc(db, 'profiles', pid))
          if (!pSnap.exists()) return null
          return mapProfileRow(pSnap.id, pSnap.data() as Record<string, unknown>)
        } catch {
          return null
        }
      }),
    )

    const profileMap = new Map<string, PublicPlayerProfile>()
    for (const p of profileDocs) {
      if (p) profileMap.set(p.id, p)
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
        friendshipId: row.id,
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
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path)
  }
}

export async function sendFriendRequest(
  requesterId: string,
  addresseeId: string,
): Promise<{ error: string | null }> {
  if (!isFirebaseConfigured || !auth.currentUser) {
    return { error: 'Bağlantı yoxdur.' }
  }
  if (!requesterId || !addresseeId || requesterId === addresseeId) {
    return { error: 'Yanlış istifadəçi seçimi.' }
  }

  const pairId = [requesterId, addresseeId].sort().join('_')
  const path = `friendships/${pairId}`

  try {
    const q = query(
      collection(db, 'friendships'),
      where('participants', 'array-contains', requesterId),
      limit(100),
    )
    const snap = await getDocs(q)
    const existingDoc = snap.docs.find((d) => {
      const data = d.data() as { participants?: string[] }
      return Array.isArray(data.participants) && data.participants.includes(addresseeId)
    })

    if (existingDoc) {
      const existing = existingDoc.data() as {
        requester_id: string
        status: string
      }
      if (existing.status === 'accepted') {
        return { error: 'Artıq dost siyahınızdadır.' }
      }
      if (existing.requester_id === addresseeId) {
        await updateDoc(doc(db, 'friendships', existingDoc.id), {
          status: 'accepted',
          updated_at: serverTimestamp(),
        })
        return { error: null }
      }
      return { error: 'Artıq sorğu göndərilib.' }
    }

    await setDoc(doc(db, 'friendships', pairId), {
      requester_id: requesterId,
      addressee_id: addresseeId,
      participants: [requesterId, addresseeId],
      status: 'pending',
      created_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    })

    return { error: null }
  } catch (err) {
    console.error('sendFriendRequest error:', err)
    try {
      handleFirestoreError(err, OperationType.WRITE, path)
    } catch {
      return { error: 'Sorğu göndərilə bilmədi.' }
    }
  }
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  if (!isFirebaseConfigured || !auth.currentUser || !friendshipId) return
  const path = `friendships/${friendshipId}`
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status: 'accepted',
      updated_at: serverTimestamp(),
    })
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path)
  }
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  if (!isFirebaseConfigured || !auth.currentUser || !friendshipId) return
  const path = `friendships/${friendshipId}`
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId))
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path)
  }
}

export async function fetchFriendMessages(
  currentUserId: string,
  friendId: string,
): Promise<{ messages: FriendMessage[]; error: string | null }> {
  if (!isFirebaseConfigured || !auth.currentUser) {
    return { messages: [], error: 'Firebase bağlantısı yoxdur.' }
  }

  const path = 'friend_messages'
  try {
    const q = query(
      collection(db, path),
      where('participants', 'array-contains', currentUserId),
      limit(150),
    )
    const snap = await getDocs(q)
    const messages: FriendMessage[] = snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>
        return {
          id: d.id,
          sender_id: String(raw.sender_id ?? ''),
          receiver_id: String(raw.receiver_id ?? ''),
          content: String(raw.content ?? ''),
          is_read: Boolean(raw.is_read),
          created_at: tsToIso(raw.created_at),
        }
      })
      .filter(
        (m) =>
          (m.sender_id === currentUserId && m.receiver_id === friendId) ||
          (m.sender_id === friendId && m.receiver_id === currentUserId),
      )
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
      )
      .slice(-120)

    return { messages, error: null }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path)
  }
}

export async function sendFriendMessage(
  senderId: string,
  receiverId: string,
  rawContent: string,
): Promise<{ message: FriendMessage | null; error: string | null }> {
  if (!isFirebaseConfigured || !auth.currentUser) {
    return { message: null, error: 'Firebase bağlantısı yoxdur.' }
  }

  const content = rawContent.trim().slice(0, 500)
  if (!content) return { message: null, error: 'Boş mesaj göndərilə bilməz.' }

  const path = 'friend_messages'
  try {
    const docRef = await addDoc(collection(db, path), {
      sender_id: senderId,
      receiver_id: receiverId,
      participants: [senderId, receiverId],
      content,
      is_read: false,
      created_at: serverTimestamp(),
    })

    return {
      message: {
        id: docRef.id,
        sender_id: senderId,
        receiver_id: receiverId,
        content,
        is_read: false,
        created_at: new Date().toISOString(),
      },
      error: null,
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path)
  }
}

export async function markFriendMessagesAsRead(
  currentUserId: string,
  friendId: string,
): Promise<void> {
  if (!isFirebaseConfigured || !auth.currentUser || !currentUserId || !friendId) return
  const path = 'friend_messages'
  try {
    const q = query(
      collection(db, path),
      where('participants', 'array-contains', currentUserId),
      limit(150),
    )
    const snap = await getDocs(q)
    const unreadDocs = snap.docs.filter((d) => {
      const raw = d.data() as Record<string, unknown>
      return (
        raw.receiver_id === currentUserId &&
        raw.sender_id === friendId &&
        raw.is_read === false
      )
    })
    if (unreadDocs.length === 0) return

    const batch = writeBatch(db)
    for (const d of unreadDocs) {
      batch.update(d.ref, { is_read: true })
    }
    await batch.commit()
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path)
  }
}

export async function fetchUnreadMessageSenders(
  currentUserId: string,
): Promise<Record<string, number>> {
  if (!isFirebaseConfigured || !auth.currentUser || !currentUserId) return {}
  const path = 'friend_messages'
  try {
    const q = query(
      collection(db, path),
      where('participants', 'array-contains', currentUserId),
      limit(200),
    )
    const snap = await getDocs(q)
    const counts: Record<string, number> = {}
    for (const d of snap.docs) {
      const raw = d.data() as Record<string, unknown>
      if (raw.receiver_id !== currentUserId || raw.is_read !== false) continue
      const sid = String(raw.sender_id ?? '')
      if (!sid) continue
      counts[sid] = (counts[sid] ?? 0) + 1
    }
    return counts
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path)
  }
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
  if (!isFirebaseConfigured || !auth.currentUser || !userId) return []
  const path = 'user_notifications'
  try {
    const q = query(
      collection(db, path),
      where('user_id', '==', userId),
      limit(40),
    )
    const snap = await getDocs(q)
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>
        return {
          id: d.id,
          user_id: String(raw.user_id ?? userId),
          actor_id: raw.actor_id ? String(raw.actor_id) : null,
          actor_username: String(raw.actor_username ?? 'Oyunçu'),
          type: (raw.type as UserNotificationType) ?? 'system',
          title: String(raw.title ?? ''),
          body: String(raw.body ?? ''),
          payload:
            raw.payload && typeof raw.payload === 'object'
              ? (raw.payload as Record<string, string>)
              : {},
          is_read: Boolean(raw.is_read),
          created_at: tsToIso(raw.created_at),
        }
      })
      .sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      )
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path)
  }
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
  if (
    !isFirebaseConfigured ||
    !auth.currentUser ||
    !targetUserId ||
    !actorId ||
    targetUserId === actorId
  ) {
    return
  }

  const path = 'user_notifications'
  try {
    await addDoc(collection(db, path), {
      user_id: targetUserId,
      actor_id: actorId,
      actor_username: (actorUsername || 'Oyunçu').trim().slice(0, 32) || 'Oyunçu',
      type,
      title: (title || 'Bildiriş').trim().slice(0, 100) || 'Bildiriş',
      body: (body || 'Yeni bildiriş').trim().slice(0, 300) || 'Yeni bildiriş',
      payload,
      is_read: false,
      created_at: serverTimestamp(),
    })
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path)
  }
}

export async function markNotificationRead(
  notificationId: string,
): Promise<void> {
  if (!isFirebaseConfigured || !auth.currentUser || !notificationId) return
  const path = `user_notifications/${notificationId}`
  try {
    await updateDoc(doc(db, 'user_notifications', notificationId), {
      is_read: true,
    })
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path)
  }
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  if (!isFirebaseConfigured || !auth.currentUser || !userId) return
  const path = 'user_notifications'
  try {
    const q = query(
      collection(db, path),
      where('user_id', '==', userId),
      limit(40),
    )
    const snap = await getDocs(q)
    const unread = snap.docs.filter((d) => !(d.data() as { is_read?: boolean }).is_read)
    if (unread.length === 0) return

    const batch = writeBatch(db)
    for (const d of unread) {
      batch.update(d.ref, { is_read: true })
    }
    await batch.commit()
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path)
  }
}

export async function deleteUserNotification(
  notificationId: string,
): Promise<void> {
  if (!isFirebaseConfigured || !auth.currentUser || !notificationId) return
  const path = `user_notifications/${notificationId}`
  try {
    await deleteDoc(doc(db, 'user_notifications', notificationId))
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path)
  }
}
