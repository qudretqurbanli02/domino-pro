import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Award,
  Crown,
  Flame,
  Loader2,
  MessageCircle,
  Send,
  Shield,
  Smile,
  Sparkles,
  Swords,
  TrendingUp,
  Trophy,
  User,
  UserMinus,
  X,
} from 'lucide-react'
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore'
import { db, isFirebaseConfigured, tsToIso } from '../lib/firebase'
import {
  fetchFriendMessages,
  markFriendMessagesAsRead,
  sendFriendMessage,
  type FriendItem,
  type FriendMessage,
} from '../lib/socialApi'
import { getPlayerRankInfo, PLAYER_RANKS } from '../utils/playerRanks'
import { DominoTile } from './DominoTile'
import { PlayerAvatar } from './PlayerAvatar'
import type { TableThemeId, TileThemeId } from '../types/domino'

const EMOJI_PALETTE: { char: string; label: string }[] = [
  { char: '👋', label: 'Salam' },
  { char: '😂', label: 'Gülüş' },
  { char: '😎', label: 'Əla' },
  { char: '🔥', label: 'Alov' },
  { char: '👏', label: 'Alqış' },
  { char: '🏆', label: 'Kubok' },
  { char: '🎲', label: 'Domino' },
  { char: '❤️', label: 'Ürək' },
  { char: '🤝', label: 'Dostluq' },
  { char: '🤔', label: 'Düşüncə' },
  { char: '😮', label: 'Təəccüb' },
  { char: '👑', label: 'Kral' },
  { char: '⚡', label: 'Sürət' },
  { char: '💪', label: 'Güc' },
  { char: '🎯', label: 'Hədəf' },
  { char: '🎉', label: 'Təbrik' },
  { char: '😅', label: 'Çətin' },
  { char: '🙏', label: 'Təşəkkür' },
  { char: '😤', label: 'Həyəcan' },
  { char: '🥳', label: 'Şənlik' },
  { char: '👀', label: 'Baxıram' },
  { char: '💯', label: 'Yüz' },
  { char: '⭐', label: 'Ulduz' },
  { char: '🫡', label: 'Hörmət' },
]

const TILE_LABELS: Record<TileThemeId, string> = {
  ivory: 'Fil Sümüyü',
  'classic-white': 'Klassik Ağ',
  'black-premium': 'Qara Premium',
  'royal-gold': 'Kral Qızılı',
  'walnut-wood': 'Qoz Ağacı',
  'white-marble': 'Ağ Mərmər',
  'cyber-neon': 'Kiber Neon',
  'ruby-crystal': 'Yaqut Kristal',
  'emerald-diamond': 'Zümrüd Brilyant',
  'platinum-diamond': 'Platin Brilyant',
}

const TABLE_LABELS: Record<TableThemeId, string> = {
  emerald: 'Zümrüd Masa',
  'dark-green': 'Tünd Yaşıl',
  'royal-blue': 'Kral Mavisi',
  crimson: 'Al Qırmızı',
  'wood-table': 'Taxta Masa',
  obsidian: 'Obsidian',
  'gold-empire': 'Qızıl İmperiya',
  'turquoise-palace': 'Firuzə Saray',
  'diamond-vip': 'VIP Brilyant',
}

function isPureEmojiMessage(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 14) return false
  const withoutEmoji = trimmed.replace(/[\p{Extended_Pictographic}\uFE0F\u200D\s]/gu, '')
  return withoutEmoji.length === 0
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

interface FriendProfileModalProps {
  friend: FriendItem | null
  currentUserId: string
  unreadCount?: number
  onClose: () => void
  onInviteToPlay: () => void
  onJoinRoomCode?: (roomCode: string) => void
  onRemoveFriend: (friendshipId: string) => Promise<void>
  onMessagesRead?: (friendId: string) => void
}

export function FriendProfileModal(props: FriendProfileModalProps) {
  if (!props.friend) return null
  return (
    <FriendProfileModalBody
      key={props.friend.profile.id}
      {...props}
      friend={props.friend}
    />
  )
}

function FriendProfileModalBody({
  friend,
  currentUserId,
  unreadCount = 0,
  onClose,
  onInviteToPlay,
  onJoinRoomCode,
  onRemoveFriend,
  onMessagesRead,
}: Omit<FriendProfileModalProps, 'friend'> & { friend: FriendItem }) {
  const { t } = useTranslation()
  const [activeTab, setActiveTab] = useState<'profile' | 'chat'>('profile')
  const [messages, setMessages] = useState<FriendMessage[]>([])
  const [loadingMsgs, setLoadingMsgs] = useState(true)
  const [chatError, setChatError] = useState<string | null>(null)
  const [inputText, setInputText] = useState('')
  const [sending, setSending] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)

  const bottomRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const onMessagesReadRef = useRef(onMessagesRead)
  const activeTabRef = useRef(activeTab)
  useEffect(() => {
    onMessagesReadRef.current = onMessagesRead
  }, [onMessagesRead])
  useEffect(() => {
    activeTabRef.current = activeTab
  }, [activeTab])

  const friendId = friend.profile.id

  useEffect(() => {
    if (!currentUserId || !friendId) return
    let cancelled = false
    void (async () => {
      const res = await fetchFriendMessages(currentUserId, friendId)
      if (cancelled) return
      setLoadingMsgs(false)
      if (res.error) {
        setChatError(res.error)
        return
      }
      setChatError(null)
      setMessages(res.messages)
    })()
    return () => {
      cancelled = true
    }
  }, [currentUserId, friendId])

  useEffect(() => {
    if (friendId && activeTab === 'chat') {
      void markFriendMessagesAsRead(currentUserId, friendId)
      onMessagesReadRef.current?.(friendId)
    }
  }, [friendId, activeTab, currentUserId])

  useEffect(() => {
    if (!isFirebaseConfigured || !currentUserId || !friendId) return

    const q = query(
      collection(db, 'friend_messages'),
      where('participants', 'array-contains', currentUserId),
      limit(150),
    )

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: FriendMessage[] = snapshot.docs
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
            (row) =>
              (row.sender_id === currentUserId && row.receiver_id === friendId) ||
              (row.sender_id === friendId && row.receiver_id === currentUserId),
          )
          .sort(
            (a, b) =>
              new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
          )
          .slice(-120)

        setMessages(list)
        setChatError(null)

        if (
          activeTabRef.current === 'chat' &&
          list.some(
            (row) =>
              row.sender_id === friendId &&
              row.receiver_id === currentUserId &&
              !row.is_read,
          )
        ) {
          void markFriendMessagesAsRead(currentUserId, friendId)
          onMessagesReadRef.current?.(friendId)
        }
      },
      (err) => {
        console.warn('Friend chat snapshot warning:', err)
      },
    )

    return () => {
      unsubscribe()
    }
  }, [currentUserId, friendId])

  useEffect(() => {
    if (activeTab === 'chat') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, activeTab])

  useEffect(() => {
    if (!friendId) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (emojiOpen) setEmojiOpen(false)
        else if (activeTabRef.current === 'chat') setActiveTab('profile')
        else onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [friendId, emojiOpen, onClose])

  const handleSendText = async (overrideText?: string) => {
    if (!friend || sending) return
    const textToSend = (overrideText ?? inputText).trim()
    if (!textToSend) return

    setSending(true)
    if (!overrideText) setInputText('')
    setEmojiOpen(false)

    const res = await sendFriendMessage(
      currentUserId,
      friend.profile.id,
      textToSend,
    )
    setSending(false)

    if (res.error) {
      setChatError(res.error)
      if (!overrideText) setInputText(textToSend)
      return
    }

    setChatError(null)
    if (res.message) {
      setMessages((prev) =>
        prev.some((m) => m.id === res.message!.id) ? prev : [...prev, res.message!],
      )
    }
  }

  const handleAppendEmojiToInput = (emoji: string) => {
    setInputText((prev) => `${prev}${emoji}`)
    inputRef.current?.focus()
  }

  const p = friend.profile
  const totalGames = p.wins + p.losses
  const winRate = totalGames > 0 ? Math.round((p.wins / totalGames) * 100) : 0
  const lossRate = totalGames > 0 ? 100 - winRate : 0
  const rank = getPlayerRankInfo(p.rating)
  const playerTag = `#DP-${p.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()}`
  const friendTileTheme: TileThemeId = p.tile_theme ?? 'ivory'
  const friendTableTheme: TableThemeId = p.table_theme ?? 'emerald'

  const publicBadges = [
    {
      id: 'first-win',
      title: t('badge_first_win_title'),
      desc: t('badge_first_win_desc'),
      unlocked: p.wins >= 1,
      icon: Trophy,
    },
    {
      id: 'hot-streak',
      title: t('badge_streak_title'),
      desc: t('badge_streak_desc'),
      unlocked: p.streak >= 3,
      icon: Flame,
    },
    {
      id: 'master-elo',
      title: t('badge_master_title'),
      desc: t('badge_master_desc'),
      unlocked: p.rating >= 1800,
      icon: Crown,
    },
    {
      id: 'veteran',
      title: t('badge_veteran_title'),
      desc: t('badge_veteran_desc'),
      unlocked: totalGames >= 20,
      icon: Shield,
    },
  ]

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4"
      >
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 30, stiffness: 320 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full h-[100dvh] sm:h-[88vh] sm:max-h-[820px] sm:max-w-lg rounded-none sm:rounded-3xl bg-gradient-to-b from-[#0b3e30] via-[#06261d] to-[#031510] sm:border border-amber-400/40 shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="relative shrink-0 pt-[max(0.85rem,env(safe-area-inset-top))] px-4 pb-3.5 bg-gradient-to-b from-[#105743] to-[#052219] border-b border-emerald-500/25 overflow-hidden">
            <div className="pointer-events-none absolute -top-16 left-1/2 -translate-x-1/2 w-72 h-36 rounded-full bg-amber-400/15 blur-2xl" />

            <div className="relative flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  if (activeTab === 'chat') setActiveTab('profile')
                  else onClose()
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 text-emerald-100 text-xs font-extrabold transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{activeTab === 'chat' ? t('nav_profile') : t('back_label')}</span>
              </button>

              <div className="text-xs font-black uppercase tracking-widest text-amber-300">
                {activeTab === 'profile' ? t('friend_profile_title') : t('friend_chat_title')}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-white transition cursor-pointer"
                title={t('legal_close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeTab === 'profile' ? (
              <div className="relative mt-4 flex flex-col items-center text-center">
                <div className="relative">
                  <PlayerAvatar
                    username={p.username}
                    avatarId={p.avatar_id}
                    avatarUrl={p.avatar_url}
                    frameId={p.frame_id}
                    size="xl"
                  />
                  <div className="-bottom-1.5 left-1/2 -translate-x-1/2 absolute px-2.5 py-0.5 rounded-full bg-amber-400 text-[#052219] text-[10px] font-black shadow whitespace-nowrap">
                    {p.rating} ELO
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-center gap-1.5">
                  <h3 className="text-xl font-black text-white tracking-tight">
                    {p.username}
                  </h3>
                  <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-black/45 border border-white/15 text-emerald-200/80">
                    {playerTag}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center justify-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-extrabold ${rank.badgeClass}`}
                  >
                    <Award className="w-3 h-3" />
                    {rank.title}
                  </span>
                  {p.streak > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-orange-500/15 border border-orange-400/35 text-orange-300 text-[11px] font-extrabold">
                      <Flame className="w-3 h-3" />
                      {p.streak} {t('streak_label')}
                    </span>
                  )}
                </div>

                <div className="mt-4 w-full grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('chat')}
                    className="relative py-3 px-4 rounded-2xl bg-[#0e4f3c] hover:bg-[#13634b] border border-emerald-400/35 text-white text-xs font-black flex items-center justify-center gap-2 shadow-lg transition active:scale-[0.98] cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 text-amber-300" />
                    <span>{t('write_message')}</span>
                    {unreadCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#052219] text-[10px] font-black flex items-center justify-center">
                        {unreadCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onInviteToPlay()
                    }}
                    className="py-3 px-4 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-[#052219] text-xs font-black flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition active:scale-[0.98] cursor-pointer"
                  >
                    <Swords className="w-4 h-4" />
                    <span>{t('invite_to_play')}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative mt-3 flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#041812]/80 border border-emerald-500/20">
                <div className="flex items-center gap-2.5 min-w-0">
                  <PlayerAvatar
                    username={p.username}
                    avatarId={p.avatar_id}
                    avatarUrl={p.avatar_url}
                    frameId={p.frame_id}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-black text-white truncate">
                      {p.username}
                    </div>
                    <div className="text-[11px] text-amber-300 font-bold">
                      {rank.title} • {p.rating} ELO
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onInviteToPlay()
                  }}
                  className="shrink-0 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052219] text-xs font-black flex items-center gap-1 cursor-pointer"
                >
                  <Swords className="w-3.5 h-3.5" />
                  {t('play_btn')}
                </button>
              </div>
            )}
          </div>

          {activeTab === 'profile' ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
              <div className="rounded-2xl bg-[#052219]/90 border border-amber-400/30 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-emerald-100 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-amber-300" />
                    {t('rank_progression')}
                  </span>
                  <span className="font-black text-amber-300">
                    {rank.nextTier
                      ? `${rank.nextTier.title} (+${rank.pointsToNext} ELO)`
                      : t('max_peak')}
                  </span>
                </div>
                <div className="w-full h-3 rounded-full bg-black/55 p-0.5 border border-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${rank.barClass} transition-all duration-500`}
                    style={{ width: `${rank.progressPercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-bold text-emerald-200/65 tabular-nums">
                  <span>{rank.minRating} ELO</span>
                  <span className="text-amber-300 font-black">{rank.progressPercent}%</span>
                  <span>
                    {rank.nextTier
                      ? `${rank.nextTier.minRating} ELO`
                      : `${PLAYER_RANKS[PLAYER_RANKS.length - 1].minRating}+ ELO`}
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-[#052219]/90 border border-emerald-500/25 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-emerald-100 flex items-center gap-1.5">
                    <Trophy className="w-4 h-4 text-amber-300" />
                    {t('game_stats_title')}
                  </span>
                  <span className="text-xs font-black text-amber-300 tabular-nums">
                    {winRate}% {t('win_label')}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  <div className="p-2.5 rounded-xl bg-black/30 border border-white/10 text-center">
                    <div className="text-base font-black text-white tabular-nums">
                      {totalGames}
                    </div>
                    <div className="text-[10px] font-bold text-emerald-200/70">
                      {t('stats_games')}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/30 border border-white/10 text-center">
                    <div className="text-base font-black text-emerald-300 tabular-nums">
                      {p.wins}
                    </div>
                    <div className="text-[10px] font-bold text-emerald-200/70">
                      {t('stats_wins')}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/30 border border-white/10 text-center">
                    <div className="text-base font-black text-rose-300 tabular-nums">
                      {p.losses}
                    </div>
                    <div className="text-[10px] font-bold text-emerald-200/70">
                      {t('stats_losses_short')}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-black/30 border border-white/10 text-center">
                    <div className="text-base font-black text-orange-300 tabular-nums">
                      {p.streak}
                    </div>
                    <div className="text-[10px] font-bold text-emerald-200/70">
                      {t('stats_streak')}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="w-full h-2 rounded-full bg-black/50 overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-400"
                      style={{ width: `${totalGames > 0 ? winRate : 50}%` }}
                    />
                    <div
                      className="h-full bg-rose-500/70"
                      style={{ width: `${totalGames > 0 ? lossRate : 50}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-bold text-emerald-200/60">
                    <span>{t('stats_wins')}: {winRate}%</span>
                    <span>{t('stats_losses')}: {lossRate}%</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#052219]/90 border border-emerald-500/25 p-4 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[11px] font-black text-amber-300 uppercase tracking-wider flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    {t('selected_arena_style')}
                  </div>
                  <div className="text-sm text-white font-extrabold">
                    {t('tile_label')}: {TILE_LABELS[friendTileTheme] ?? friendTileTheme}
                  </div>
                  <div className="text-xs text-emerald-200/75">
                    {t('table_label')}: {TABLE_LABELS[friendTableTheme] ?? friendTableTheme}
                  </div>
                </div>
                <div className="shrink-0 pointer-events-none">
                  <DominoTile
                    top={6}
                    bottom={6}
                    theme={friendTileTheme}
                    size="sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-emerald-200 flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-amber-300" />
                  {t('earned_badges')}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {publicBadges.map((b) => {
                    const Icon = b.icon
                    return (
                      <div
                        key={b.id}
                        className={`p-3 rounded-2xl border flex items-center gap-2.5 ${
                          b.unlocked
                            ? 'bg-gradient-to-br from-amber-400/15 to-amber-500/5 border-amber-400/40 text-white'
                            : 'bg-black/25 border-white/10 text-emerald-200/40'
                        }`}
                      >
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            b.unlocked
                              ? 'bg-amber-400/20 text-amber-300'
                              : 'bg-white/5 text-emerald-200/35'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">
                            {b.title}
                          </div>
                          <div className="text-[10px] opacity-75 truncate">
                            {b.desc}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div className="pt-2 pb-4 border-t border-white/10">
                {!confirmRemove ? (
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(true)}
                    className="w-full py-3 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/30 text-rose-300 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserMinus className="w-4 h-4" />
                    {t('remove_friend')}
                  </button>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-400/40 space-y-2.5">
                    <div className="text-xs text-rose-100 font-bold text-center">
                      {t('remove_friend_confirm', { name: p.username })}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmRemove(false)}
                        className="py-2.5 rounded-xl bg-white/10 text-white text-xs font-bold cursor-pointer"
                      >
                        {t('cancel_btn')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onRemoveFriend(friend.friendshipId)
                          onClose()
                        }}
                        className="py-2.5 rounded-xl bg-rose-500 text-white text-xs font-black cursor-pointer"
                      >
                        {t('confirm_delete_btn')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2.5">
                {chatError && (
                  <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 leading-relaxed">
                    {t('chat_error_prefix')}: {chatError}
                  </div>
                )}

                {loadingMsgs ? (
                  <div className="h-full flex items-center justify-center">
                    <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-2xl">
                      {'🎲'}
                    </div>
                    <div className="text-sm font-extrabold text-white">
                      {t('start_chat_with', { name: p.username })}
                    </div>
                    <p className="text-xs text-emerald-200/70 max-w-xs">
                      {t('start_chat_hint')}
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.sender_id === currentUserId
                    const bigEmoji = isPureEmojiMessage(msg.content)
                    const inviteMatch = msg.content.match(/Otaq kodu:\s*([A-Z0-9]{4,8})/i)
                    const inviteCode = inviteMatch ? inviteMatch[1].toUpperCase() : null
                    const variantMatch = inviteCode ? msg.content.match(/\(([^)]+)\)/) : null
                    const inviteVariant = variantMatch ? variantMatch[1] : null

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isMine ? 'items-end' : 'items-start'
                        }`}
                      >
                        {inviteCode ? (
                          <div
                            className={`max-w-[86%] w-64 p-3.5 rounded-2xl border shadow-lg space-y-2.5 ${
                              isMine
                                ? 'bg-gradient-to-br from-[#134e3d] to-[#082c22] border-amber-400/45 text-white rounded-br-sm'
                                : 'bg-gradient-to-br from-[#165946] to-[#0a3327] border-amber-400/60 text-white rounded-bl-sm'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                                <Swords className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-black text-amber-300">
                                  {t('private_invite_card')}
                                </div>
                                {inviteVariant && (
                                  <div className="text-[11px] text-emerald-100/80 truncate">
                                    {inviteVariant}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="px-2.5 py-1.5 rounded-xl bg-black/35 border border-white/10 flex items-center justify-between text-[11px]">
                              <span className="text-emerald-200/75 font-bold">{t('room_code_label')}:</span>
                              <span className="font-black tracking-widest text-amber-300">
                                {inviteCode}
                              </span>
                            </div>

                            {!isMine && onJoinRoomCode ? (
                              <button
                                type="button"
                                onClick={() => onJoinRoomCode(inviteCode)}
                                className="w-full py-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-[#052219] text-xs font-black shadow flex items-center justify-center gap-1.5 transition active:scale-[0.98] cursor-pointer"
                              >
                                <Swords className="w-3.5 h-3.5" />
                                {t('join_game_btn')}
                              </button>
                            ) : (
                              <div className="text-[10px] font-bold text-emerald-200/70 text-center">
                                {t('invite_sent_chat')}
                              </div>
                            )}
                          </div>
                        ) : bigEmoji ? (
                          <motion.div
                            initial={{ scale: 0.6, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className="px-2 py-1 text-4xl leading-none select-none drop-shadow"
                          >
                            {msg.content}
                          </motion.div>
                        ) : (
                          <div
                            className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs sm:text-sm leading-relaxed break-words shadow ${
                              isMine
                                ? 'bg-gradient-to-br from-amber-400 to-yellow-500 text-[#052219] font-semibold rounded-br-sm'
                                : 'bg-[#0e4d3b] border border-emerald-400/25 text-white rounded-bl-sm'
                            }`}
                          >
                            {msg.content}
                          </div>
                        )}
                        <span className="mt-1 px-1 text-[10px] text-emerald-200/50 tabular-nums">
                          {formatMessageTime(msg.created_at)}
                        </span>
                      </div>
                    )
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <div className="shrink-0 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-[#052219]/90 border-t border-emerald-500/20">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 no-scrollbar">
                  {EMOJI_PALETTE.slice(0, 10).map((item) => (
                    <button
                      key={item.char}
                      type="button"
                      disabled={sending}
                      onClick={() => void handleSendText(item.char)}
                      title={item.label}
                      className="shrink-0 w-8 h-8 rounded-xl bg-white/5 hover:bg-amber-400/20 border border-white/10 flex items-center justify-center text-base transition active:scale-90 cursor-pointer"
                    >
                      {item.char}
                    </button>
                  ))}
                </div>

                <AnimatePresence>
                  {emojiOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      className="mb-2 p-2.5 rounded-2xl bg-[#041812] border border-amber-400/35 shadow-xl"
                    >
                      <div className="flex items-center justify-between mb-1.5 px-1">
                        <span className="text-[10px] font-bold text-emerald-200/75">
                          {t('add_to_text')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setEmojiOpen(false)}
                          className="text-[10px] text-amber-300 font-bold cursor-pointer"
                        >
                          {t('legal_close')}
                        </button>
                      </div>
                      <div className="grid grid-cols-8 gap-1">
                        {EMOJI_PALETTE.map((item) => (
                          <button
                            key={item.char}
                            type="button"
                            onClick={() => handleAppendEmojiToInput(item.char)}
                            title={item.label}
                            className="h-9 rounded-xl hover:bg-white/10 flex items-center justify-center text-xl transition active:scale-90 cursor-pointer"
                          >
                            {item.char}
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void handleSendText()
                  }}
                  className="flex items-center gap-2 pb-1"
                >
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((prev) => !prev)}
                    title="Emoji"
                    className={`p-2.5 rounded-xl border transition cursor-pointer shrink-0 ${
                      emojiOpen
                        ? 'bg-amber-400/25 border-amber-400 text-amber-300'
                        : 'bg-[#0b3f30] border-emerald-500/25 text-amber-300 hover:bg-[#0e4f3c]'
                    }`}
                  >
                    <Smile className="w-5 h-5" />
                  </button>

                  <input
                    ref={inputRef}
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={t('chat_input_placeholder', { name: p.username })}
                    maxLength={500}
                    className="flex-1 min-w-0 px-3.5 py-2.5 rounded-2xl bg-[#041812] border border-emerald-500/30 text-xs sm:text-sm text-white placeholder-emerald-300/40 focus:outline-none focus:border-amber-400"
                  />

                  <button
                    type="submit"
                    disabled={sending || !inputText.trim()}
                    className="p-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-[#052219] font-black transition cursor-pointer shrink-0"
                  >
                    {sending ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Send className="w-5 h-5" />
                    )}
                  </button>
                </form>
              </div>
            </>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
