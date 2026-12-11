import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  Check,
  Clock,
  Coins,
  Crown,
  DoorOpen,
  Edit3,
  Eye,
  Globe,
  Loader2,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trophy,
  Unlock,
  Users,
  X,
  Zap,
} from 'lucide-react'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db, isFirebaseConfigured, tsToIso } from '../lib/firebase'
import { useAppStore } from '../store/useAppStore'
import { ADMIN_EMAIL, isAdminEmail, isAdminUser } from '../utils/adminAuth'

interface AdminPlayerRow {
  id: string
  username: string
  email?: string | null
  rating: number
  coins: number | null
  wins: number
  losses: number
  streak: number
  last_seen_at?: string | null
  updated_at?: string | null
}

interface AdminRoomRow {
  id: string
  room_code: string
  status: string
  host_username: string
  guest_username?: string | null
  created_at?: string | null
  game_state?: {
    hostScore?: number
    guestScore?: number
    roundNumber?: number
  } | null
}

function formatLastExitStatus(iso?: string | null): {
  isOnline: boolean
  relative: string
  exact: string
  timestamp: number
} | null {
  if (!iso) return null
  const date = new Date(iso)
  const ts = date.getTime()
  if (Number.isNaN(ts)) return null

  const diffMs = Math.max(0, Date.now() - ts)
  const pad = (n: number) => String(n).padStart(2, '0')
  const exact = `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`

  if (diffMs < 90_000) {
    return { isOnline: true, relative: 'İndi oyundadır', exact, timestamp: ts }
  }
  if (diffMs < 3600_000) {
    const mins = Math.max(1, Math.floor(diffMs / 60_000))
    return { isOnline: false, relative: `${mins} dəq əvvəl`, exact, timestamp: ts }
  }
  if (diffMs < 86_400_000) {
    const hours = Math.floor(diffMs / 3600_000)
    return { isOnline: false, relative: `${hours} saat əvvəl`, exact, timestamp: ts }
  }
  if (diffMs < 172_800_000) {
    return { isOnline: false, relative: 'Dünən', exact, timestamp: ts }
  }
  const days = Math.floor(diffMs / 86_400_000)
  return { isOnline: false, relative: `${days} gün əvvəl`, exact, timestamp: ts }
}

interface AdminPanelProps {
  onClose: () => void
}

export function AdminPanel({ onClose }: AdminPanelProps) {
  const {
    user: currentUser,
    economy,
    isAdmin,
    setIsAdmin,
    adminPrivileges,
    updateAdminPrivileges,
    adminSetCoins,
    adminSetRating,
    adminUnlockAllItems,
  } = useAppStore()

  const [tab, setTab] = useState<'players' | 'rooms' | 'privileges'>('players')
  const [players, setPlayers] = useState<AdminPlayerRow[]>([])
  const [rooms, setRooms] = useState<AdminRoomRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [playerSort, setPlayerSort] = useState<'rating' | 'lastExit'>('rating')
  const [roomFilter, setRoomFilter] = useState<'all' | 'active' | 'finished'>('all')
  const [notice, setNotice] = useState<string | null>(null)

  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null)
  const [editUsername, setEditUsername] = useState('')
  const [editRating, setEditRating] = useState('1000')
  const [editCoins, setEditCoins] = useState('150')
  const [editWins, setEditWins] = useState('0')
  const [editLosses, setEditLosses] = useState('0')
  const [editStreak, setEditStreak] = useState('0')
  const [announceInput, setAnnounceInput] = useState(
    adminPrivileges.globalAnnouncement ?? '',
  )

  const showNotice = (msg: string) => {
    setNotice(msg)
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev))
    }, 3200)
  }

  const loadAdminData = useCallback(async () => {
    if (!isFirebaseConfigured || !isAdminUser(currentUser)) return
    setLoading(true)

    try {
      const [profilesSnap, privateSnap, roomsSnap] = await Promise.all([
        getDocs(query(collection(db, 'profiles'), orderBy('rating', 'desc'), limit(100))),
        getDocs(query(collection(db, 'users_private'), limit(100))).catch(() => null),
        getDocs(query(collection(db, 'game_rooms'), orderBy('created_at', 'desc'), limit(100))).catch(
          () => getDocs(query(collection(db, 'game_rooms'), limit(100))),
        ),
      ])

      const emailMap = new Map<string, string>()
      if (privateSnap) {
        for (const d of privateSnap.docs) {
          const mail = (d.data() as { email?: string }).email
          if (typeof mail === 'string') {
            emailMap.set(d.id, mail)
          }
        }
      }

      setPlayers(
        profilesSnap.docs.map((d) => {
          const row = d.data() as Record<string, unknown>
          const email = emailMap.get(d.id) ?? null
          const isSelf =
            (currentUser?.id && d.id === currentUser.id) ||
            isAdminEmail(email)
          const rawCoins =
            typeof row.coins === 'number'
              ? row.coins
              : isSelf
                ? economy.coins
                : null
          return {
            id: d.id,
            username: String(row.username ?? 'Oyunçu'),
            email,
            rating: Number(row.rating ?? 1000),
            coins: rawCoins,
            wins: Number(row.wins ?? 0),
            losses: Number(row.losses ?? 0),
            streak: Number(row.streak ?? 0),
            last_seen_at: row.last_seen_at ? String(row.last_seen_at) : null,
            updated_at: row.updated_at ? tsToIso(row.updated_at) : null,
          }
        }),
      )

      setRooms(
        roomsSnap.docs.map((d) => {
          const row = d.data() as Record<string, unknown>
          return {
            id: d.id,
            room_code: String(row.room_code ?? '------'),
            status: String(row.status ?? 'waiting'),
            host_username: String(row.host_username ?? 'Host'),
            guest_username: row.guest_username ? String(row.guest_username) : null,
            created_at: row.created_at ? tsToIso(row.created_at) : null,
            game_state: (row.game_state as AdminRoomRow['game_state']) ?? null,
          }
        }),
      )
    } catch (err) {
      showNotice(
        `Xəta: ${err instanceof Error ? err.message : 'Admin məlumatları yüklənmədi'}`,
      )
    }

    setLoading(false)
  }, [currentUser, economy.coins])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAdminData()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [loadAdminData])

  const openPlayerEditor = (player: AdminPlayerRow) => {
    if (editingPlayerId === player.id) {
      setEditingPlayerId(null)
      return
    }
    const isSelf =
      player.id === currentUser?.id ||
      isAdminEmail(player.email)
    setEditingPlayerId(player.id)
    setEditUsername(player.username)
    setEditRating(String(player.rating))
    setEditCoins(String(player.coins ?? (isSelf ? economy.coins : 150)))
    setEditWins(String(player.wins))
    setEditLosses(String(player.losses))
    setEditStreak(String(player.streak))
  }

  const handleAdjustRating = async (player: AdminPlayerRow, delta: number) => {
    if (!isFirebaseConfigured) return
    setBusyId(player.id)
    const nextRating = Math.max(100, Math.round(player.rating + delta))

    try {
      await updateDoc(doc(db, 'profiles', player.id), {
        rating: nextRating,
        updated_at: serverTimestamp(),
      })
    } catch (err) {
      setBusyId(null)
      showNotice(`Xəta: ${err instanceof Error ? err.message : 'Yenilənmədi'}`)
      return
    }

    setBusyId(null)

    const isSelf =
      player.id === currentUser?.id ||
      isAdminEmail(player.email)
    if (isSelf) {
      adminSetRating(nextRating)
    }

    setPlayers((prev) =>
      prev.map((p) => (p.id === player.id ? { ...p, rating: nextRating } : p)),
    )
    if (editingPlayerId === player.id) setEditRating(String(nextRating))
    showNotice(`${player.username} ELO yeniləndi: ${nextRating}`)
  }

  const handleAdjustCoins = async (player: AdminPlayerRow, delta: number) => {
    if (!isFirebaseConfigured) return
    setBusyId(player.id)
    const isSelf =
      player.id === currentUser?.id ||
      isAdminEmail(player.email)
    const currentCoins = player.coins ?? (isSelf ? economy.coins : 150)
    const nextCoins = Math.max(0, Math.round(currentCoins + delta))

    try {
      await updateDoc(doc(db, 'profiles', player.id), {
        coins: nextCoins,
        updated_at: serverTimestamp(),
      })
    } catch (err) {
      setBusyId(null)
      showNotice(`Xəta: ${err instanceof Error ? err.message : 'Yenilənmədi'}`)
      return
    }

    setBusyId(null)

    if (isSelf) {
      adminSetCoins(nextCoins)
    }

    setPlayers((prev) =>
      prev.map((p) => (p.id === player.id ? { ...p, coins: nextCoins } : p)),
    )
    if (editingPlayerId === player.id) setEditCoins(String(nextCoins))
    showNotice(`${player.username} qəpik balansı: ${nextCoins.toLocaleString()}`)
  }

  const handleSaveFullPlayerEdit = async (player: AdminPlayerRow) => {
    if (!isFirebaseConfigured) return
    setBusyId(player.id)

    const nextUsername = (editUsername.trim() || player.username).slice(0, 32)
    const nextRating = Math.max(100, Math.round(Number(editRating) || player.rating))
    const nextCoins = Math.max(0, Math.round(Number(editCoins) || 0))
    const nextWins = Math.max(0, Math.round(Number(editWins) || 0))
    const nextLosses = Math.max(0, Math.round(Number(editLosses) || 0))
    const nextStreak = Math.max(0, Math.round(Number(editStreak) || 0))

    try {
      await updateDoc(doc(db, 'profiles', player.id), {
        username: nextUsername,
        usernameLower: nextUsername.toLowerCase(),
        rating: nextRating,
        coins: nextCoins,
        wins: nextWins,
        losses: nextLosses,
        streak: nextStreak,
        updated_at: serverTimestamp(),
      })
    } catch (err) {
      setBusyId(null)
      showNotice(`Xəta: ${err instanceof Error ? err.message : 'Yenilənmədi'}`)
      return
    }

    setBusyId(null)

    const isSelf =
      player.id === currentUser?.id ||
      isAdminEmail(player.email)
    if (isSelf) {
      adminSetRating(nextRating)
      adminSetCoins(nextCoins)
      useAppStore.setState((s) =>
        s.user
          ? {
              user: {
                ...s.user,
                username: nextUsername,
                rating: nextRating,
                wins: nextWins,
                losses: nextLosses,
                streak: nextStreak,
              },
            }
          : s,
      )
    }

    setPlayers((prev) =>
      prev.map((p) =>
        p.id === player.id
          ? {
              ...p,
              username: nextUsername,
              rating: nextRating,
              coins: nextCoins,
              wins: nextWins,
              losses: nextLosses,
              streak: nextStreak,
            }
          : p,
      ),
    )
    setEditingPlayerId(null)
    showNotice(`${nextUsername} məlumatları tam yeniləndi!`)
  }

  const handleResetPlayerStats = async (player: AdminPlayerRow) => {
    if (!isFirebaseConfigured) return
    setBusyId(player.id)

    try {
      await updateDoc(doc(db, 'profiles', player.id), {
        rating: 1000,
        wins: 0,
        losses: 0,
        streak: 0,
        updated_at: serverTimestamp(),
      })
    } catch (err) {
      setBusyId(null)
      showNotice(`Xəta: ${err instanceof Error ? err.message : 'Sıfırlanmadı'}`)
      return
    }

    setBusyId(null)

    const isSelf =
      player.id === currentUser?.id ||
      isAdminEmail(player.email)
    if (isSelf) {
      adminSetRating(1000)
    }

    setPlayers((prev) =>
      prev.map((p) =>
        p.id === player.id
          ? { ...p, rating: 1000, wins: 0, losses: 0, streak: 0 }
          : p,
      ),
    )
    showNotice(`${player.username} statistikası sıfırlandı`)
  }

  const handleCloseRoom = async (room: AdminRoomRow) => {
    if (!isFirebaseConfigured) return
    setBusyId(room.id)
    try {
      await updateDoc(doc(db, 'game_rooms', room.id), {
        status: 'finished',
        updated_at: serverTimestamp(),
      })
    } catch (err) {
      setBusyId(null)
      showNotice(`Xəta: ${err instanceof Error ? err.message : 'Otaq bağlanmadı'}`)
      return
    }

    setBusyId(null)
    setRooms((prev) =>
      prev.map((r) => (r.id === room.id ? { ...r, status: 'finished' } : r)),
    )
    showNotice(`#${room.room_code} otağı bağlandı`)
  }

  const handleDeleteRoom = async (room: AdminRoomRow) => {
    if (!isFirebaseConfigured) return
    setBusyId(room.id)
    try {
      await deleteDoc(doc(db, 'game_rooms', room.id))
    } catch (err) {
      setBusyId(null)
      showNotice(`Xəta: ${err instanceof Error ? err.message : 'Otaq silinmədi'}`)
      return
    }

    setBusyId(null)
    setRooms((prev) => prev.filter((r) => r.id !== room.id))
    showNotice(`#${room.room_code} otağı silindi`)
  }

  const handleClearFinishedRooms = async () => {
    if (!isFirebaseConfigured) return
    setBusyId('clear-finished')
    try {
      const snap = await getDocs(
        query(collection(db, 'game_rooms'), where('status', '==', 'finished'), limit(100)),
      )
      if (!snap.empty) {
        const batch = writeBatch(db)
        snap.docs.forEach((d) => batch.delete(d.ref))
        await batch.commit()
      }
    } catch (err) {
      setBusyId(null)
      showNotice(`Xəta: ${err instanceof Error ? err.message : 'Təmizlənmədi'}`)
      return
    }

    setBusyId(null)
    setRooms((prev) => prev.filter((r) => r.status !== 'finished'))
    showNotice('Bitmiş bütün otaqlar təmizləndi')
  }

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const base = !q
      ? players
      : players.filter(
          (p) =>
            p.username.toLowerCase().includes(q) ||
            (p.email && p.email.toLowerCase().includes(q)) ||
            p.id.toLowerCase().includes(q),
        )

    if (playerSort === 'lastExit') {
      return [...base].sort((a, b) => {
        const ta = new Date(a.last_seen_at || a.updated_at || 0).getTime()
        const tb = new Date(b.last_seen_at || b.updated_at || 0).getTime()
        return tb - ta
      })
    }
    return base
  }, [players, searchQuery, playerSort])

  const filteredRooms = useMemo(() => {
    if (roomFilter === 'active') {
      return rooms.filter((r) => r.status === 'waiting' || r.status === 'playing')
    }
    if (roomFilter === 'finished') {
      return rooms.filter((r) => r.status === 'finished')
    }
    return rooms
  }, [rooms, roomFilter])

  const activeRoomsCount = useMemo(
    () => rooms.filter((r) => r.status === 'waiting' || r.status === 'playing').length,
    [rooms],
  )
  const finishedRoomsCount = useMemo(
    () => rooms.filter((r) => r.status === 'finished').length,
    [rooms],
  )
  const onlinePlayersCount = useMemo(
    () =>
      players.filter((p) => formatLastExitStatus(p.last_seen_at || p.updated_at)?.isOnline)
        .length,
    [players],
  )

  if (!isAdminUser(currentUser)) return null

  return (
    <div className="fixed inset-0 z-50 bg-gradient-to-b from-[#052119] via-[#072e23] to-[#03150f] text-slate-100 overflow-y-auto">
      {/* Üst Başlıq */}
      <header className="sticky top-0 z-20 bg-[#041a13]/95 backdrop-blur-md border-b border-amber-400/30 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-[#0b3f30] border border-emerald-500/25 text-amber-300 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-amber-400" />
                <h1 className="text-base font-black text-amber-300">
                  Şəxsi Admin Panel (Tam Nəzarət)
                </h1>
              </div>
              <p className="text-[11px] text-emerald-200/75">{ADMIN_EMAIL}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadAdminData()}
            className="px-3 py-2 rounded-xl bg-[#0b3f30] border border-amber-400/35 text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Yenilə
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-4 space-y-4 pb-12">
        {notice && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl bg-amber-400/20 border border-amber-400/50 px-3.5 py-2.5 text-xs font-bold text-amber-200 flex items-center gap-2"
          >
            <Check className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{notice}</span>
          </motion.div>
        )}

        {/* Ümumi Statistika Kartları */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl bg-[#0b3f30]/90 border border-emerald-500/25 p-3.5">
            <div className="flex items-center justify-between text-emerald-300 mb-1">
              <span className="text-[11px] font-bold">Oyunçular</span>
              <Users className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-white">{players.length}</div>
          </div>

          <div className="rounded-2xl bg-[#0b3f30]/90 border border-emerald-500/25 p-3.5">
            <div className="flex items-center justify-between text-emerald-300 mb-1">
              <span className="text-[11px] font-bold">İndi Oyunda</span>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            </div>
            <div className="text-2xl font-black text-emerald-300">
              {onlinePlayersCount}
            </div>
          </div>

          <div className="rounded-2xl bg-[#0b3f30]/90 border border-emerald-500/25 p-3.5">
            <div className="flex items-center justify-between text-amber-300 mb-1">
              <span className="text-[11px] font-bold">Aktiv Otaqlar</span>
              <Globe className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-amber-300">
              {activeRoomsCount}
            </div>
          </div>

          <div className="rounded-2xl bg-[#0b3f30]/90 border border-emerald-500/25 p-3.5">
            <div className="flex items-center justify-between text-sky-300 mb-1">
              <span className="text-[11px] font-bold">Bitmiş Oyunlar</span>
              <DoorOpen className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-white">
              {finishedRoomsCount}
            </div>
          </div>
        </div>

        {/* Bölmə Seçimi (3 Tab) */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#041a13] border border-emerald-500/20">
          <button
            type="button"
            onClick={() => setTab('players')}
            className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              tab === 'players'
                ? 'bg-amber-400 text-[#052219]'
                : 'text-emerald-200/75 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Oyunçular ({players.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('rooms')}
            className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              tab === 'rooms'
                ? 'bg-amber-400 text-[#052219]'
                : 'text-emerald-200/75 hover:text-white'
            }`}
          >
            <Globe className="w-4 h-4" />
            <span>Otaqlar ({rooms.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('privileges')}
            className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              tab === 'privileges'
                ? 'bg-amber-400 text-[#052219]'
                : 'text-emerald-200/75 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>İmtiyazlar</span>
          </button>
        </div>

        {loading && tab !== 'privileges' ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
          </div>
        ) : tab === 'players' ? (
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-emerald-300/60 absolute left-3.5 top-3.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tam istifadəçi adı, Gmail və ya ID ilə axtar..."
                  className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#041a13] border border-emerald-500/25 text-sm text-white placeholder-emerald-300/40 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setPlayerSort('rating')}
                  className={`px-3 py-2.5 rounded-2xl text-xs font-extrabold border cursor-pointer flex items-center gap-1.5 ${
                    playerSort === 'rating'
                      ? 'bg-amber-400 text-[#052219] border-amber-300'
                      : 'bg-[#041a13] text-emerald-200/80 border-emerald-500/25'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>ELO üzrə</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlayerSort('lastExit')}
                  className={`px-3 py-2.5 rounded-2xl text-xs font-extrabold border cursor-pointer flex items-center gap-1.5 ${
                    playerSort === 'lastExit'
                      ? 'bg-amber-400 text-[#052219] border-amber-300'
                      : 'bg-[#041a13] text-emerald-200/80 border-emerald-500/25'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Son çıxış</span>
                </button>
              </div>
            </div>

            {filteredPlayers.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#0b3f30]/70 border border-emerald-500/20 text-center text-xs text-emerald-200/75">
                Oyunçu tapılmadı.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredPlayers.map((player) => {
                  const isSelf =
                    player.id === currentUser?.id ||
                    isAdminEmail(player.email)
                  const isBusy = busyId === player.id
                  const isEditing = editingPlayerId === player.id
                  const displayCoins =
                    player.coins ?? (isSelf ? economy.coins : null)
                  const exitStatus = formatLastExitStatus(
                    player.last_seen_at || player.updated_at,
                  )

                  return (
                    <div
                      key={player.id}
                      className={`rounded-2xl border p-3.5 space-y-2.5 ${
                        isSelf
                          ? 'bg-amber-400/15 border-amber-400/55'
                          : 'bg-[#0b3f30]/85 border-emerald-500/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-white flex items-center gap-1.5 flex-wrap">
                            <span>{player.username}</span>
                            {isSelf && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#052219] text-[10px] font-black">
                                ADMIN (SİZ)
                              </span>
                            )}
                            {exitStatus && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${
                                  exitStatus.isOnline
                                    ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                                    : 'bg-black/35 border-white/15 text-amber-200'
                                }`}
                              >
                                {exitStatus.isOnline ? (
                                  <>
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                                    <span>İndi oyundadır</span>
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-2.5 h-2.5 text-amber-300" />
                                    <span>
                                      Son çıxış: {exitStatus.relative} ({exitStatus.exact})
                                    </span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-emerald-200/75 mt-0.5 truncate">
                            {player.email ?? 'E-poçt qeyd olunmayıb'}
                          </div>
                          <div className="text-[11px] text-emerald-300/90 mt-1 font-semibold flex flex-wrap items-center gap-2">
                            <span>
                              {player.wins} qələbə • {player.losses} məğlubiyyət •
                              Seriya: {player.streak}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-200 font-black">
                              <Coins className="w-3 h-3 text-amber-300" />
                              {displayCoins !== null
                                ? `${displayCoins.toLocaleString()} qəpik`
                                : '150 qəpik'}
                            </span>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-base font-black text-amber-300">
                            {player.rating}
                          </div>
                          <div className="text-[10px] text-emerald-200/70">
                            ELO XAL
                          </div>
                        </div>
                      </div>

                      {/* Sürətli ELO və Qəpik Müdaxiləsi */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAdjustRating(player, 50)}
                          className="px-2 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                        >
                          +50 ELO
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAdjustRating(player, -50)}
                          className="px-2 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                        >
                          -50 ELO
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAdjustCoins(player, 1000)}
                          className="px-2 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/40 text-amber-200 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                        >
                          +1,000 Qəpik
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAdjustCoins(player, -500)}
                          className="px-2 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-200 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                        >
                          -500 Qəpik
                        </button>

                        <div className="ml-auto flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => openPlayerEditor(player)}
                            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-black flex items-center gap-1 cursor-pointer ${
                              isEditing
                                ? 'bg-amber-400 text-[#052219] border-amber-300'
                                : 'bg-sky-500/20 hover:bg-sky-500/35 border-sky-400/40 text-sky-200'
                            }`}
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Tam Redaktə</span>
                          </button>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleResetPlayerStats(player)}
                            title="Statistikanı sıfırla"
                            className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/40 text-rose-200 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                          >
                            Sıfırla
                          </button>
                        </div>
                      </div>

                      {/* Genişləndirilmiş Tam Redaktə Formu */}
                      {isEditing && (
                        <div className="mt-2 p-3 rounded-2xl bg-black/45 border border-amber-400/40 space-y-2.5">
                          <div className="text-[11px] font-black text-amber-300 uppercase">
                            Oyunçu Məlumatlarına Birbaşa Müdaxilə
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] font-bold text-emerald-200/75 block mb-1">
                                İstifadəçi Adı
                              </label>
                              <input
                                type="text"
                                value={editUsername}
                                onChange={(e) => setEditUsername(e.target.value)}
                                className="w-full px-3 py-1.5 rounded-xl bg-[#041a13] border border-white/15 text-xs font-bold text-white"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-amber-300 block mb-1">
                                ELO Reytinq Xalı
                              </label>
                              <input
                                type="number"
                                value={editRating}
                                onChange={(e) => setEditRating(e.target.value)}
                                className="w-full px-3 py-1.5 rounded-xl bg-[#041a13] border border-amber-400/35 text-xs font-bold text-amber-200"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] font-bold text-amber-300 block mb-1">
                                Qəpik Balansı
                              </label>
                              <input
                                type="number"
                                value={editCoins}
                                onChange={(e) => setEditCoins(e.target.value)}
                                className="w-full px-3 py-1.5 rounded-xl bg-[#041a13] border border-amber-400/35 text-xs font-bold text-amber-200"
                              />
                            </div>
                            <div className="grid grid-cols-3 gap-1.5">
                              <div>
                                <label className="text-[10px] font-bold text-emerald-300 block mb-1">
                                  Qələbə
                                </label>
                                <input
                                  type="number"
                                  value={editWins}
                                  onChange={(e) => setEditWins(e.target.value)}
                                  className="w-full px-2 py-1.5 rounded-xl bg-[#041a13] border border-white/15 text-xs font-bold text-white"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-rose-300 block mb-1">
                                  Məğlub.
                                </label>
                                <input
                                  type="number"
                                  value={editLosses}
                                  onChange={(e) => setEditLosses(e.target.value)}
                                  className="w-full px-2 py-1.5 rounded-xl bg-[#041a13] border border-white/15 text-xs font-bold text-white"
                                />
                              </div>
                              <div>
                                <label className="text-[10px] font-bold text-sky-300 block mb-1">
                                  Seriya
                                </label>
                                <input
                                  type="number"
                                  value={editStreak}
                                  onChange={(e) => setEditStreak(e.target.value)}
                                  className="w-full px-2 py-1.5 rounded-xl bg-[#041a13] border border-white/15 text-xs font-bold text-white"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="flex justify-end gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => setEditingPlayerId(null)}
                              className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold text-white cursor-pointer"
                            >
                              Ləğv et
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleSaveFullPlayerEdit(player)}
                              className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 text-[#052219] text-xs font-black flex items-center gap-1.5 cursor-pointer"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>Yadda Saxla</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : tab === 'rooms' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'all', label: 'Hamısı' },
                    { id: 'active', label: 'Aktiv' },
                    { id: 'finished', label: 'Bitmiş' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRoomFilter(item.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      roomFilter === item.id
                        ? 'bg-amber-400 text-[#052219]'
                        : 'bg-[#041a13] text-emerald-200/75 border border-emerald-500/20'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {finishedRoomsCount > 0 && (
                <button
                  type="button"
                  disabled={busyId === 'clear-finished'}
                  onClick={() => void handleClearFinishedRooms()}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-bold cursor-pointer"
                >
                  Bitmişləri təmizlə ({finishedRoomsCount})
                </button>
              )}
            </div>

            {filteredRooms.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#0b3f30]/70 border border-emerald-500/20 text-center text-xs text-emerald-200/75">
                Bu filtr üzrə otaq tapılmadı.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredRooms.map((room) => {
                  const isBusy = busyId === room.id
                  const isActive =
                    room.status === 'waiting' || room.status === 'playing'

                  return (
                    <div
                      key={room.id}
                      className="rounded-2xl bg-[#0b3f30]/85 border border-emerald-500/20 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-lg bg-black/40 border border-amber-400/35 text-xs font-black text-amber-300 tracking-wider">
                            #{room.room_code}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                              room.status === 'playing'
                                ? 'bg-emerald-500/25 text-emerald-300'
                                : room.status === 'waiting'
                                  ? 'bg-amber-400/25 text-amber-300'
                                  : 'bg-slate-600/35 text-slate-300'
                            }`}
                          >
                            {room.status === 'playing'
                              ? 'Oyunda'
                              : room.status === 'waiting'
                                ? 'Gözləyir'
                                : 'Bitib'}
                          </span>
                        </div>

                        <div className="text-xs font-bold text-white mt-1.5">
                          {room.host_username}{' '}
                          <span className="text-amber-300">vs</span>{' '}
                          {room.guest_username ?? 'Rəqib gözlənilir...'}
                        </div>

                        {room.game_state && (
                          <div className="text-[11px] text-emerald-200/75 mt-0.5">
                            Hesab: {room.game_state.hostScore ?? 0} :{' '}
                            {room.game_state.guestScore ?? 0} • Raund{' '}
                            {room.game_state.roundNumber ?? 1}
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isActive && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleCloseRoom(room)}
                            className="px-2.5 py-1.5 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold cursor-pointer"
                          >
                            Bağla
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteRoom(room)}
                          title="Otağı sil"
                          className="p-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-2xl bg-[#0b3f30]/90 border border-amber-400/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-amber-300">
                    Admin Rejimi Statusu
                  </h3>
                  <p className="text-[11px] text-emerald-200/75">
                    Bütün canlı oyun və gizli reytinq imtiyazlarının aktivliyi
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAdmin(!isAdmin)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer ${
                    isAdmin
                      ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                      : 'bg-rose-500/25 border-rose-400/50 text-rose-200'
                  }`}
                >
                  {isAdmin ? 'Aktiv ✓' : 'Bağlı'}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() =>
                    updateAdminPrivileges({
                      xrayOpponentTiles: !adminPrivileges.xrayOpponentTiles,
                    })
                  }
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs font-black cursor-pointer ${
                    adminPrivileges.xrayOpponentTiles
                      ? 'bg-purple-500/20 border-purple-400/55 text-purple-100'
                      : 'bg-black/40 border-white/10 text-white/60'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Eye className="w-4 h-4 text-purple-300" />
                    <span>Oyun Zamanı Rəqib Daşlarını Gör (Bot &amp; Onlayn X-Ray)</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/40">
                    {adminPrivileges.xrayOpponentTiles ? 'Açıq' : 'Bağlı'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateAdminPrivileges({
                      godModeOverlay: !adminPrivileges.godModeOverlay,
                    })
                  }
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs font-black cursor-pointer ${
                    adminPrivileges.godModeOverlay
                      ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-100'
                      : 'bg-black/40 border-white/10 text-white/60'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-300" />
                    <span>Canlı Oyun Müdaxilə Paneli (Xal, Gediş, Bazar Daşları)</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/40">
                    {adminPrivileges.godModeOverlay ? 'Açıq' : 'Bağlı'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateAdminPrivileges({
                      showFullLeaderboardNames:
                        !adminPrivileges.showFullLeaderboardNames,
                    })
                  }
                  className={`p-3 rounded-xl border flex items-center justify-between text-xs font-black cursor-pointer ${
                    adminPrivileges.showFullLeaderboardNames
                      ? 'bg-amber-400/20 border-amber-400/55 text-amber-100'
                      : 'bg-black/40 border-white/10 text-white/60'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-300" />
                    <span>Reytinqdə Bütün Adları Tam Göstər (Yalnız Adminə)</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-black/40">
                    {adminPrivileges.showFullLeaderboardNames ? 'Tam Adlar' : 'Gizli'}
                  </span>
                </button>
              </div>

              <div className="pt-2 border-t border-white/10 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    adminUnlockAllItems()
                    showNotice('Bütün VIP masalar və daş dəstləri açıldı!')
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-amber-400/20 hover:bg-amber-400/35 border border-amber-400/45 text-amber-200 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Unlock className="w-4 h-4" />
                  <span>Bütün Mağaza Əşyalarını Aç</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    adminSetCoins(999999)
                    showNotice('Öz qəpik balansınız 999,999 edildi!')
                  }}
                  className="py-2.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-emerald-200 text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Limitsiz Qəpik (999K)</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl bg-[#0b3f30]/90 border border-amber-400/30 p-4 space-y-2.5">
              <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                <Megaphone className="w-4 h-4" />
                <span>Ana Ekranda Qlobal Elan</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={announceInput}
                  onChange={(e) => setAnnounceInput(e.target.value)}
                  placeholder="Bütün oyunçulara görünəcək elan..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#041a13] border border-white/15 text-xs font-semibold text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const msg = announceInput.trim()
                    updateAdminPrivileges({
                      globalAnnouncement: msg,
                    })
                    if (isFirebaseConfigured) {
                      void setDoc(
                        doc(db, 'app_config', 'announcement'),
                        { message: msg, updated_at: serverTimestamp() },
                        { merge: true },
                      ).catch(() => {})
                    }
                    showNotice('Qlobal elan yeniləndi!')
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-400 text-[#041d15] text-xs font-black shrink-0 cursor-pointer"
                >
                  Yayımla
                </button>
                {adminPrivileges.globalAnnouncement && (
                  <button
                    type="button"
                    onClick={() => {
                      setAnnounceInput('')
                      updateAdminPrivileges({ globalAnnouncement: '' })
                      if (isFirebaseConfigured) {
                        void setDoc(
                          doc(db, 'app_config', 'announcement'),
                          { message: '', updated_at: serverTimestamp() },
                          { merge: true },
                        ).catch(() => {})
                      }
                      showNotice('Elan silindi')
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-500/25 border border-rose-400/40 text-rose-200 text-xs font-black shrink-0 cursor-pointer"
                  >
                    Sil
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
