import { useCallback, useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowLeft,
  Check,
  Crown,
  DoorOpen,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  Trophy,
  Users,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'

export const ADMIN_EMAIL = 'qudretqurbanli02@gmail.com'

export function isAdminUser(
  user: { email?: string; isGuest?: boolean } | null | undefined,
): boolean {
  if (!user || user.isGuest || !user.email) return false
  return user.email.trim().toLowerCase() === ADMIN_EMAIL
}

interface AdminPlayerRow {
  id: string
  username: string
  email?: string | null
  rating: number
  wins: number
  losses: number
  streak: number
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

interface AdminPanelProps {
  onClose: () => void
}

export function AdminPanel({ onClose }: AdminPanelProps) {
  const [tab, setTab] = useState<'players' | 'rooms'>('players')
  const [players, setPlayers] = useState<AdminPlayerRow[]>([])
  const [rooms, setRooms] = useState<AdminRoomRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [roomFilter, setRoomFilter] = useState<'all' | 'active' | 'finished'>('all')
  const [notice, setNotice] = useState<string | null>(null)

  const showNotice = (msg: string) => {
    setNotice(msg)
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev))
    }, 2600)
  }

  const loadAdminData = useCallback(async () => {
    if (!supabase) return
    setLoading(true)

    const [profilesRes, roomsRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('*')
        .order('rating', { ascending: false }),
      supabase
        .from('game_rooms')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(80),
    ])

    if (profilesRes.data) {
      setPlayers(
        profilesRes.data.map((row) => ({
          id: String(row.id),
          username: String(row.username ?? 'Oyunçu'),
          email: row.email ? String(row.email) : null,
          rating: Number(row.rating ?? 1000),
          wins: Number(row.wins ?? 0),
          losses: Number(row.losses ?? 0),
          streak: Number(row.streak ?? 0),
          updated_at: row.updated_at ? String(row.updated_at) : null,
        })),
      )
    }

    if (roomsRes.data) {
      setRooms(
        roomsRes.data.map((row) => ({
          id: String(row.id),
          room_code: String(row.room_code ?? '------'),
          status: String(row.status ?? 'waiting'),
          host_username: String(row.host_username ?? 'Host'),
          guest_username: row.guest_username ? String(row.guest_username) : null,
          created_at: row.created_at ? String(row.created_at) : null,
          game_state: (row.game_state as AdminRoomRow['game_state']) ?? null,
        })),
      )
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    void loadAdminData()
  }, [loadAdminData])

  const handleAdjustRating = async (player: AdminPlayerRow, delta: number) => {
    if (!supabase) return
    setBusyId(player.id)
    const nextRating = Math.max(500, player.rating + delta)

    const { error } = await supabase
      .from('profiles')
      .update({
        rating: nextRating,
        updated_at: new Date().toISOString(),
      })
      .eq('id', player.id)

    setBusyId(null)
    if (error) {
      showNotice(`Xəta: ${error.message}`)
      return
    }
    setPlayers((prev) =>
      prev.map((p) => (p.id === player.id ? { ...p, rating: nextRating } : p)),
    )
    showNotice(`${player.username} ELO yeniləndi: ${nextRating}`)
  }

  const handleResetPlayerStats = async (player: AdminPlayerRow) => {
    if (!supabase) return
    setBusyId(player.id)

    const { error } = await supabase
      .from('profiles')
      .update({
        rating: 1000,
        wins: 0,
        losses: 0,
        streak: 0,
        updated_at: new Date().toISOString(),
      })
      .eq('id', player.id)

    setBusyId(null)
    if (error) {
      showNotice(`Xəta: ${error.message}`)
      return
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
    if (!supabase) return
    setBusyId(room.id)
    const { error } = await supabase
      .from('game_rooms')
      .update({ status: 'finished' })
      .eq('id', room.id)

    setBusyId(null)
    if (error) {
      showNotice(`Xəta: ${error.message}`)
      return
    }
    setRooms((prev) =>
      prev.map((r) => (r.id === room.id ? { ...r, status: 'finished' } : r)),
    )
    showNotice(`#${room.room_code} otağı bağlandı`)
  }

  const handleDeleteRoom = async (room: AdminRoomRow) => {
    if (!supabase) return
    setBusyId(room.id)
    const { error } = await supabase
      .from('game_rooms')
      .delete()
      .eq('id', room.id)

    setBusyId(null)
    if (error) {
      showNotice(`Xəta: ${error.message}`)
      return
    }
    setRooms((prev) => prev.filter((r) => r.id !== room.id))
    showNotice(`#${room.room_code} otağı silindi`)
  }

  const handleClearFinishedRooms = async () => {
    if (!supabase) return
    setBusyId('clear-finished')
    const { error } = await supabase
      .from('game_rooms')
      .delete()
      .eq('status', 'finished')

    setBusyId(null)
    if (error) {
      showNotice(`Xəta: ${error.message}`)
      return
    }
    setRooms((prev) => prev.filter((r) => r.status !== 'finished'))
    showNotice('Bitmiş bütün otaqlar təmizləndi')
  }

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return players
    return players.filter(
      (p) =>
        p.username.toLowerCase().includes(q) ||
        (p.email && p.email.toLowerCase().includes(q)),
    )
  }, [players, searchQuery])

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
  const topRating = players[0]?.rating ?? 1000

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
                  Şəxsi Admin Panel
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

      <main className="max-w-3xl mx-auto p-4 space-y-4 pb-10">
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

          <div className="rounded-2xl bg-[#0b3f30]/90 border border-emerald-500/25 p-3.5">
            <div className="flex items-center justify-between text-amber-300 mb-1">
              <span className="text-[11px] font-bold">Rekord ELO</span>
              <Trophy className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-white">{topRating}</div>
          </div>
        </div>

        {/* Bölmə Seçimi */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#041a13] border border-emerald-500/20">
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
            Oyunçular ({players.length})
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
            Onlayn Otaqlar ({rooms.length})
          </button>
        </div>

        {loading ? (
          <div className="py-12 flex justify-center">
            <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
          </div>
        ) : tab === 'players' ? (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-emerald-300/60 absolute left-3.5 top-3.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="İstifadəçi adı və ya Gmail ilə axtar..."
                className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#041a13] border border-emerald-500/25 text-sm text-white placeholder-emerald-300/40 focus:outline-none focus:border-amber-400"
              />
            </div>

            {filteredPlayers.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#0b3f30]/70 border border-emerald-500/20 text-center text-xs text-emerald-200/75">
                Oyunçu tapılmadı.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredPlayers.map((player) => {
                  const isSelf =
                    player.email?.trim().toLowerCase() === ADMIN_EMAIL
                  const isBusy = busyId === player.id

                  return (
                    <div
                      key={player.id}
                      className={`rounded-2xl border p-3.5 space-y-2.5 ${
                        isSelf
                          ? 'bg-amber-400/15 border-amber-400/50'
                          : 'bg-[#0b3f30]/85 border-emerald-500/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-extrabold text-white flex items-center gap-1.5">
                            {player.username}
                            {isSelf && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#052219] text-[10px] font-black">
                                ADMIN
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-emerald-200/75 mt-0.5">
                            {player.email ?? 'E-poçt qeyd olunmayıb'}
                          </div>
                          <div className="text-[11px] text-emerald-300/90 mt-1 font-semibold">
                            {player.wins} qələbə • {player.losses} məğlubiyyət •
                            Seriya: {player.streak}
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

                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/10">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAdjustRating(player, 25)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                        >
                          +25 ELO
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleAdjustRating(player, -25)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                        >
                          -25 ELO
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleResetPlayerStats(player)}
                          className="ml-auto px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                        >
                          Sıfırla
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
        )}
      </main>
    </div>
  )
}
