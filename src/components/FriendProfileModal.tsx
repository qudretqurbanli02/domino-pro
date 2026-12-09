import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Crown,
  Flame,
  Loader2,
  MessageCircle,
  Send,
  Shield,
  Smile,
  Swords,
  TrendingUp,
  Trophy,
  User,
  UserMinus,
  X,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import {
  fetchFriendMessages,
  markFriendMessagesAsRead,
  sendFriendMessage,
  type FriendItem,
  type FriendMessage,
} from '../lib/socialApi'
import { getPlayerRankInfo, PLAYER_RANKS } from '../utils/playerRanks'
import { DominoTile } from './DominoTile'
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
  onClose: () => void
  onInviteToPlay: () => void
  onRemoveFriend: (friendshipId: string) => Promise<void>
  onMessagesRead?: (friendId: string) => void
}

export function FriendProfileModal({
  friend,
  currentUserId,
  onClose,
  onInviteToPlay,
  onRemoveFriend,
  onMessagesRead,
}: FriendProfileModalProps) {
  const [activeTab, setActiveTab] = useState<'chat' | 'profile'>('chat')
  const [messages, setMessages] = useState<FriendMessage[]>([])
  const [loadingMsgs, setLoadingMsgs] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const [inputText, setInputText] = useState('')
  const [sending, setSending] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)

  const bottomRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const friendId = friend?.profile.id ?? ''

  const loadConversation = useCallback(async () => {
    if (!currentUserId || !friendId) return
    setLoadingMsgs(true)
    const res = await fetchFriendMessages(currentUserId, friendId)
    setLoadingMsgs(false)
    if (res.error) {
      setChatError(res.error)
      return
    }
    setChatError(null)
    setMessages(res.messages)
    await markFriendMessagesAsRead(currentUserId, friendId)
    onMessagesRead?.(friendId)
  }, [currentUserId, friendId, onMessagesRead])

  useEffect(() => {
    if (!friend) {
      setMessages([])
      setInputText('')
      setEmojiOpen(false)
      setConfirmRemove(false)
      setChatError(null)
      return
    }

    setActiveTab('chat')
    void loadConversation()
  }, [friend, loadConversation])

  useEffect(() => {
    if (!supabase || !currentUserId || !friendId) return

    const channel = supabase
      .channel(`friend-chat-${[currentUserId, friendId].sort().join('-')}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'friend_messages',
        },
        (payload) => {
          const row = payload.new as FriendMessage
          const isRelevant =
            (row.sender_id === currentUserId && row.receiver_id === friendId) ||
            (row.sender_id === friendId && row.receiver_id === currentUserId)
          if (!isRelevant) return

          setMessages((prev) =>
            prev.some((m) => m.id === row.id) ? prev : [...prev, row],
          )

          if (row.sender_id === friendId && row.receiver_id === currentUserId) {
            void markFriendMessagesAsRead(currentUserId, friendId)
            onMessagesRead?.(friendId)
          }
        },
      )
      .subscribe()

    return () => {
      void supabase?.removeChannel(channel)
    }
  }, [currentUserId, friendId, onMessagesRead])

  useEffect(() => {
    if (activeTab === 'chat') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, activeTab])

  useEffect(() => {
    if (!friend) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (emojiOpen) setEmojiOpen(false)
        else onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [friend, emojiOpen, onClose])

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

  if (!friend) return null

  const p = friend.profile
  const totalGames = p.wins + p.losses
  const winRate = totalGames > 0 ? Math.round((p.wins / totalGames) * 100) : 0
  const rank = getPlayerRankInfo(p.rating)
  const playerTag = `#DP-${p.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()}`
  const friendTileTheme: TileThemeId = p.tile_theme ?? 'ivory'
  const friendTableTheme: TableThemeId = p.table_theme ?? 'emerald'

  const publicBadges = [
    {
      id: 'first-win',
      title: 'İlk Qələbə',
      desc: '1+ qələbə',
      unlocked: p.wins >= 1,
      icon: Trophy,
    },
    {
      id: 'hot-streak',
      title: 'Seriya Ustası',
      desc: '3+ aktiv seriya',
      unlocked: p.streak >= 3,
      icon: Flame,
    },
    {
      id: 'master-elo',
      title: 'Domino Ustası',
      desc: '1800+ ELO',
      unlocked: p.rating >= 1800,
      icon: Crown,
    },
    {
      id: 'veteran',
      title: 'Təcrübəli',
      desc: '20+ oyun',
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
        className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      >
        <motion.div
          initial={{ y: 40, opacity: 0, scale: 0.97 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 30, opacity: 0, scale: 0.97 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-lg h-[90vh] sm:h-[84vh] max-h-[760px] rounded-t-3xl sm:rounded-3xl bg-gradient-to-b from-[#0c4434] via-[#072d22] to-[#041b14] border-t-2 sm:border-2 border-amber-400/45 shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="shrink-0 p-4 pb-3 bg-[#052219]/90 border-b border-emerald-500/25">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/15 text-emerald-100 cursor-pointer shrink-0"
                  title="Geri"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <div className="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-500 to-yellow-600 p-0.5 shadow-md">
                  <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-amber-300 to-amber-500 text-[#052219] font-black text-base flex items-center justify-center">
                    {p.username.slice(0, 2).toUpperCase()}
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-base font-black text-white truncate">
                      {p.username}
                    </h3>
                    <span className="shrink-0 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-black/40 border border-white/15 text-emerald-200/80">
                      {playerTag}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-extrabold ${rank.badgeClass}`}
                    >
                      {rank.title}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-black text-amber-300 tabular-nums">
                      <Trophy className="w-3 h-3" />
                      {p.rating} ELO
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onInviteToPlay()
                  }}
                  title="Oyuna dəvət et"
                  className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052219] text-xs font-black flex items-center gap-1 shadow cursor-pointer"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Oyna</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#041711] border border-emerald-500/20">
              <button
                type="button"
                onClick={() => setActiveTab('chat')}
                className={`py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'chat'
                    ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] shadow'
                    : 'text-emerald-200/75 hover:text-white'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Mesaj və Emojilər
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className={`py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  activeTab === 'profile'
                    ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] shadow'
                    : 'text-emerald-200/75 hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                Açıq Profil ({totalGames} oyun)
              </button>
            </div>
          </div>

          {activeTab === 'chat' ? (
            <>
              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2.5">
                {chatError && (
                  <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200 leading-relaxed">
                    Mesaj xidməti xətası: {chatError}
                  </div>
                )}

                {loadingMsgs ? (
                  <div className="h-full flex items-center justify-center">
                    <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
                    <div className="w-12 h-12 rounded-2xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-2xl">
                      🎲
                    </div>
                    <div className="text-sm font-extrabold text-white">
                      {p.username} ilə söhbətə başla
                    </div>
                    <p className="text-xs text-emerald-200/70 max-w-xs">
                      Aşağıdan mesaj yaza və ya bir toxunuşla emoji göndərə bilərsiniz.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.sender_id === currentUserId
                    const bigEmoji = isPureEmojiMessage(msg.content)

                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${
                          isMine ? 'items-end' : 'items-start'
                        }`}
                      >
                        {bigEmoji ? (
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

              <div className="shrink-0 px-3 pt-2 pb-1 bg-[#052219]/80 border-t border-emerald-500/20">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1.5 no-scrollbar">
                  {EMOJI_PALETTE.slice(0, 10).map((item) => (
                    <button
                      key={item.char}
                      type="button"
                      disabled={sending}
                      onClick={() => void handleSendText(item.char)}
                      title={`${item.label} göndər`}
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
                          Mətnə əlavə et (və ya yuxarıdan birbaşa göndər)
                        </span>
                        <button
                          type="button"
                          onClick={() => setEmojiOpen(false)}
                          className="text-[10px] text-amber-300 font-bold cursor-pointer"
                        >
                          Bağla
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
                  className="flex items-center gap-2 pb-2"
                >
                  <button
                    type="button"
                    onClick={() => setEmojiOpen((prev) => !prev)}
                    title="Emojilər"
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
                    placeholder={`${p.username} üçün mesaj yaz...`}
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
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3.5">
              <div className="rounded-2xl bg-[#052219]/90 border border-amber-400/30 p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-emerald-100/80 flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-amber-300" />
                    Rütbə Səviyyəsi
                  </span>
                  <span className="font-extrabold text-amber-300">
                    {rank.nextTier
                      ? `${rank.nextTier.title} (+${rank.pointsToNext} ELO)`
                      : 'Maksimum Zirvə'}
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-black/50 p-0.5 border border-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full bg-gradient-to-r ${rank.barClass}`}
                    style={{ width: `${rank.progressPercent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-bold text-emerald-200/60 tabular-nums">
                  <span>{rank.minRating} ELO</span>
                  <span className="text-amber-300">{rank.progressPercent}%</span>
                  <span>
                    {rank.nextTier
                      ? `${rank.nextTier.minRating} ELO`
                      : `${PLAYER_RANKS[PLAYER_RANKS.length - 1].minRating}+ ELO`}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-3 rounded-2xl bg-[#052219]/85 border border-emerald-500/20 text-center">
                  <div className="text-base font-black text-white tabular-nums">
                    {totalGames}
                  </div>
                  <div className="text-[10px] font-bold text-emerald-200/70">
                    Ümumi Oyun
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#052219]/85 border border-emerald-500/20 text-center">
                  <div className="text-base font-black text-emerald-300 tabular-nums">
                    {p.wins}
                  </div>
                  <div className="text-[10px] font-bold text-emerald-200/70">
                    Qələbə
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#052219]/85 border border-emerald-500/20 text-center">
                  <div className="text-base font-black text-amber-300 tabular-nums">
                    {winRate}%
                  </div>
                  <div className="text-[10px] font-bold text-emerald-200/70">
                    Qələbə Faizi
                  </div>
                </div>
                <div className="p-3 rounded-2xl bg-[#052219]/85 border border-emerald-500/20 text-center">
                  <div className="text-base font-black text-orange-300 tabular-nums flex items-center justify-center gap-1">
                    <Flame className="w-4 h-4" />
                    {p.streak}
                  </div>
                  <div className="text-[10px] font-bold text-emerald-200/70">
                    Aktiv Seriya
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#052219]/85 border border-emerald-500/20 p-3.5 flex items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="text-[11px] font-extrabold text-amber-300 uppercase tracking-wide">
                    Seçilmiş Arena Üslubu
                  </div>
                  <div className="text-xs text-white font-bold">
                    Daş: {TILE_LABELS[friendTileTheme] ?? friendTileTheme}
                  </div>
                  <div className="text-xs text-emerald-200/75">
                    Masa: {TABLE_LABELS[friendTableTheme] ?? friendTableTheme}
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
                <div className="text-xs font-extrabold text-emerald-200">
                  Qazanılmış Nişanlar
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {publicBadges.map((b) => {
                    const Icon = b.icon
                    return (
                      <div
                        key={b.id}
                        className={`p-2.5 rounded-2xl border flex items-center gap-2.5 ${
                          b.unlocked
                            ? 'bg-amber-400/10 border-amber-400/40 text-white'
                            : 'bg-black/25 border-white/10 text-emerald-200/40'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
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

              <div className="pt-2 border-t border-white/10">
                {!confirmRemove ? (
                  <button
                    type="button"
                    onClick={() => setConfirmRemove(true)}
                    className="w-full py-2.5 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-400/30 text-rose-300 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserMinus className="w-3.5 h-3.5" />
                    Dostluqdan çıxar
                  </button>
                ) : (
                  <div className="p-3 rounded-2xl bg-rose-500/15 border border-rose-400/40 space-y-2">
                    <div className="text-xs text-rose-100 font-bold text-center">
                      {p.username} dost siyahınızdan silinsin?
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmRemove(false)}
                        className="py-2 rounded-xl bg-white/10 text-white text-xs font-bold cursor-pointer"
                      >
                        Ləğv et
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onRemoveFriend(friend.friendshipId)
                          onClose()
                        }}
                        className="py-2 rounded-xl bg-rose-500 text-white text-xs font-black cursor-pointer"
                      >
                        Bəli, sil
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
