
import {
  LuxuryTableStage,
  LuxuryTileShowcase,
  LuxuryPreviewModal,
  type LuxuryPreviewItem,
  } from './components/LuxuryShopVisuals'
import { AVATAR_PRESETS,
  PROFILE_FRAMES,
  type AvatarPresetId,
  type ProfileFrameId } from './utils/avatarCatalog'
import { getLuxuryTableMeta,
  getLuxuryTileMeta } from './utils/luxuryThemes'
import './locales/translations'
import { useCallback,
  useEffect,
  useMemo,
  useState,
  useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence,
  motion } from 'framer-motion'
import {
  ArrowLeft,
  Award,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Cpu,
  Crown,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Gift,
  Globe,
  Home,
  KeyRound,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Palette,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  User,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react'
import { useAppStore, touchPlayerLastSeen } from './store/useAppStore'
import {
  getExtraPlayerStats,
  getPlayerRankInfo,
  PLAYER_RANKS,
} from './utils/playerRanks'
import { QuestsScreen } from './components/QuestsScreen'
import { DominoTile } from './components/DominoTile'
import { GameScreen } from './components/GameScreen'
import { OnlineGameScreen } from './components/OnlineGameScreen'
import { LegalModal, type LegalTabId } from './components/LegalModal'
import { FriendProfileModal } from './components/FriendProfileModal'
import { NotificationsModal } from './components/NotificationsModal'
import { PlayerAvatar } from './components/PlayerAvatar'
import { AvatarCustomizerModal } from './components/AvatarCustomizerModal'
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore'
import { auth, db, isFirebaseConfigured, tsToIso } from './lib/firebase'
import { AdminPanel } from './components/AdminPanel'
import { isAdminUser } from './utils/adminAuth'
import {
  LEADERBOARD_CATEGORY_META,
  type LeaderboardCategoryId,
} from './data/leaderboardRoster'
import {
  acceptFriendRequest,
  fetchLeaderboard,
  fetchSocialOverview,
  removeFriendship,
  searchPlayersByUsername,
  sendFriendRequest,
  fetchUnreadMessageSenders,
  deleteUserNotification,
  markAllNotificationsRead,
  markNotificationRead,
  sendUserNotification,
  type FriendItem,
  type UserNotification,
  type PublicPlayerProfile,
  type SocialOverview,
  sendFriendMessage,
} from './lib/socialApi'
import {
  createRoom,
  findOrCreateQuickMatch,
  joinRoomByCode,
} from './lib/multiplayerApi'
import type {
  BotDifficultyId,
  DominoVariantId,
  LanguageCode,
  ScreenId,
  TableThemeId,
  TileThemeId,
} from './types/domino'

function RankCrest({ tierIndex, size = 'md' }: { tierIndex: number; size?: 'sm' | 'md' }) {
  const palettes = [
    { from: '#94a3b8', to: '#475569', stroke: '#cbd5e1', gem: '#e2e8f0' },
    { from: '#34d399', to: '#059669', stroke: '#6ee7b7', gem: '#a7f3d0' },
    { from: '#38bdf8', to: '#0284c7', stroke: '#7dd3fc', gem: '#bae6fd' },
    { from: '#fbbf24', to: '#d97706', stroke: '#fde68a', gem: '#fef3c7' },
    { from: '#fb923c', to: '#ea580c', stroke: '#fdba74', gem: '#ffedd5' },
    { from: '#e879f9', to: '#9333ea', stroke: '#f5d0fe', gem: '#fae8ff' },
    { from: '#fde047', to: '#ca8a04', stroke: '#fef08a', gem: '#ffffff' },
  ]
  const p = palettes[Math.min(palettes.length - 1, Math.max(0, tierIndex))]
  const dim = size === 'sm' ? 'w-8 h-8' : 'w-11 h-11'
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][tierIndex] ?? 'I'
  const gradId = `crest-grad-${tierIndex}-${size}`

  return (
    <div className={`relative ${dim} shrink-0 flex items-center justify-center`}>
      <svg viewBox="0 0 48 48" className="w-full h-full drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={p.from} />
            <stop offset="100%" stopColor={p.to} />
          </linearGradient>
        </defs>
        {tierIndex >= 3 && (
          <path
            d="M15 11 L19 5 L24 10 L29 5 L33 11 Z"
            fill={p.from}
            stroke={p.stroke}
            strokeWidth="1.2"
          />
        )}
        <path
          d="M24 9 L39 15 V26 C39 34.5 32.5 40.5 24 44 C15.5 40.5 9 34.5 9 26 V15 Z"
          fill={`url(#${gradId})`}
          stroke={p.stroke}
          strokeWidth="2"
        />
        <path
          d="M24 13 L35 17.8 V25.8 C35 32.2 30.2 36.8 24 39.6 C17.8 36.8 13 32.2 13 25.8 V17.8 Z"
          fill="rgba(4, 24, 18, 0.35)"
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center font-black tracking-tight text-[#041a13] drop-shadow-[0_1px_0_rgba(255,255,255,0.45)] ${
          size === 'sm' ? 'text-[10px] pt-0.5' : 'text-xs pt-1'
        }`}
      >
        {roman}
      </span>
    </div>
  )
}

function maskLeaderboardName(name: string): string {
  const clean = name.trim()
  if (clean.length <= 2) return `${clean[0] ?? '*'}***`
  if (clean.length <= 4) return `${clean[0]}***${clean[clean.length - 1]}`
  return `${clean.slice(0, 2)}***${clean.slice(-1)}`
}

const LANGUAGES: { code: LanguageCode; label: string }[] = [
  { code: 'az', label: 'AZ' },
  { code: 'en', label: 'EN' },
  { code: 'ru', label: 'RU' },
  { code: 'tr', label: 'TR' },
]

const TILE_THEMES: { id: TileThemeId; name: string }[] = [
  { id: 'ivory', name: 'Fil Sümüyü' },
  { id: 'classic-white', name: 'Klassik Ağ' },
  { id: 'black-premium', name: 'Qara Premium' },
  { id: 'royal-gold', name: 'Qızılı Kral' },
  { id: 'walnut-wood', name: 'Qoz Ağacı' },
  { id: 'white-marble', name: 'Ağ Mərmər' },
  { id: 'cyber-neon', name: 'Neon Kiber' },
  { id: 'ruby-crystal', name: 'Yaqut Kristal' },
  { id: 'emerald-diamond', name: 'Zümrüd Brilyant' },
  { id: 'platinum-diamond', name: 'Platin Almaz' },
]

const TABLE_THEMES: {
  id: TableThemeId
  name: string
  gradient: string
  border: string
}[] = [
  {
    id: 'emerald',
    name: 'Zümrüd Yaşıl',
    gradient: 'from-[#0c4a38] via-[#08382a] to-[#042118]',
    border: 'border-amber-400/40',
  },
  {
    id: 'dark-green',
    name: 'Tünd Kazino',
    gradient: 'from-[#072e22] via-[#041f17] to-[#02120d]',
    border: 'border-emerald-500/30',
  },
  {
    id: 'royal-blue',
    name: 'Kral Mavisi',
    gradient: 'from-[#0f2e59] via-[#0a2142] to-[#051226]',
    border: 'border-sky-400/40',
  },
  {
    id: 'crimson',
    name: 'Tünd Qırmızı',
    gradient: 'from-[#59131e] via-[#3d0c14] to-[#21060b]',
    border: 'border-amber-300/40',
  },
  {
    id: 'wood-table',
    name: 'Klassik Taxta',
    gradient: 'from-[#5c361a] via-[#422510] to-[#291608]',
    border: 'border-amber-500/40',
  },
  {
    id: 'obsidian',
    name: 'Qara Obsidian',
    gradient: 'from-[#1e2028] via-[#13151a] to-[#090a0d]',
    border: 'border-amber-400/50',
  },
  {
    id: 'gold-empire',
    name: 'Qızıl İmperiya',
    gradient: 'from-amber-800 via-yellow-900 to-stone-950',
    border: 'border-amber-400/60',
  },
  {
    id: 'turquoise-palace',
    name: 'Firuzə Saray',
    gradient: 'from-cyan-900 via-teal-950 to-slate-950',
    border: 'border-cyan-400/60',
  },
  {
    id: 'diamond-vip',
    name: 'Almaz VIP',
    gradient: 'from-indigo-950 via-slate-900 to-zinc-950',
    border: 'border-sky-300/70',
  },
]

const DOMINO_VARIANTS: {
  id: DominoVariantId
  title: string
  shortTitle: string
  set: string
  tilesCount: string
  players: string
  tag: string
  category: 'classic' | 'points' | 'large'
  desc: string
  pipTop: number
  pipBottom: number
}[] = [
  {
    id: 'classic',
    title: 'Klassik Domino',
    shortTitle: 'Klassik',
    set: 'Double-6 (28 daş)',
    tilesCount: '28 daş',
    players: '2 oyunçu',
    tag: 'Standart',
    category: 'classic',
    desc: '28 daşlıq standart domino — 101 xala qədər klassik qaydalar',
    pipTop: 6,
    pipBottom: 5,
  },
  {
    id: 'azerbaijani',
    title: 'Bizim 101',
    shortTitle: 'Bizim 101',
    set: 'Double-6 (28 daş)',
    tilesCount: '28 daş',
    players: '2 oyunçu',
    tag: 'Milli',
    category: 'classic',
    desc: 'Ənənəvi Azərbaycan 101 dominosu — rəqibin əlində qalan xalları topla',
    pipTop: 6,
    pipBottom: 6,
  },
  {
    id: 'telefon',
    title: 'Telefon (5-lik)',
    shortTitle: 'Telefon',
    set: 'Double-6 (28 daş)',
    tilesCount: '28 daş',
    players: '2 oyunçu',
    tag: 'Xallı',
    category: 'points',
    desc: 'Açıq ucların cəmi 5-ə bölündükdə dərhal xal qazan (150 xala qədər)',
    pipTop: 5,
    pipBottom: 5,
  },
]

export function App() {
  const [_luxPreviewItem, _setLuxPreviewItem] = useState<LuxuryPreviewItem | null>(null)


  const inviteUser = useAppStore((s) => s.user)
  const openInviteRoom = useAppStore((s) => s.setActiveRoomId)
  const navigateInviteScreen = useAppStore((s) => s.setScreen)
  const [inviteCode, setInviteCode] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null
    const params = new URLSearchParams(window.location.search)
    const raw = params.get('room')
    if (!raw) return null
    const clean = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (clean.length >= 4 && clean.length <= 8) {
      window.history.replaceState({}, '', window.location.pathname)
      return clean
    }
    return null
  })

  const consumedInviteRef = useRef<string | null>(null)

  useEffect(() => {
    if (!inviteUser?.id || !inviteCode) return
    if (consumedInviteRef.current === inviteCode) return
    consumedInviteRef.current = inviteCode
    const codeToJoin = inviteCode
    void (async () => {
      setInviteCode(null)
      const joined = await joinRoomByCode(
        codeToJoin,
        inviteUser.id ?? '',
        inviteUser.username ?? 'Oyunçu',
      )
      if (joined.room) {
        openInviteRoom(joined.room.id)
        navigateInviteScreen('online-game')
      } else {
        navigateInviteScreen('online-lobby')
      }
    })()
  }, [inviteUser, inviteCode, openInviteRoom, navigateInviteScreen])
  const { t } = useTranslation()
  const {
    screen,
    language,
    user,
    tileTheme,
    tableTheme,
    botDifficulty,
    botPlayerCount,
    botTeam2v2,
    botFastTurn,
    botHintMode,
    dominoVariant,
    soundEnabled,
    activeRoomId,
    initAuth,
    setScreen,
    setActiveRoomId,
    setLanguage,
    loginAsGuest,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    resetPasswordWithEmail,
    logout,
    setTileTheme,
    setTableTheme,
    setBotDifficulty,
    setBotPlayerCount,
    setBotTeam2v2,
    setBotFastTurn,
    setBotHintMode,
    setDominoVariant,
    toggleSound,
    economy,
    heldWheelCoins,
    isAdmin, setIsAdmin, adminPrivileges, getHasClaimableRewards,
    unlockShopItem,
    updateUsername,
    updateEmail,
    updatePassword,
  } = useAppStore()

  const [authTab, setAuthTab] = useState<'login' | 'register'>('login')
  const [usernameInput, setUsernameInput] = useState('')
  const [emailInput, setEmailInput] = useState('')
  const [passwordInput, setPasswordInput] = useState('')
  const [showAuthPassword, setShowAuthPassword] = useState(false)
  const [authLoading, setAuthLoading] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [authNotice, setAuthNotice] = useState<string | null>(null)

  const [rankTab, setRankTab] = useState<'weekly' | 'monthly' | 'all_time'>(
    'all_time',
  )
  const [leaderboardCategory, setLeaderboardCategory] = useState<
    'all' | LeaderboardCategoryId
  >('all')
  const [leaderboardLimit, setLeaderboardLimit] = useState<number>(60)
  const [leaderboardLoadedAtMs, setLeaderboardLoadedAtMs] = useState<number>(() =>
    Date.now(),
  )
  const [leaderboardList, setLeaderboardList] = useState<PublicPlayerProfile[]>(
    [],
  )
  const [leaderboardLoading, setLeaderboardLoading] = useState(false)

  const [friendSearch, setFriendSearch] = useState('')
  const [selectedFriend, setSelectedFriend] = useState<FriendItem | null>(null)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [customizerOpen, setCustomizerOpen] = useState(false)
  const [notifications, setNotifications] = useState<UserNotification[]>([])
  const [unreadByFriend, setUnreadByFriend] = useState<Record<string, number>>({})
  const [searchResults, setSearchResults] = useState<PublicPlayerProfile[]>([])
  const [searchingPlayers, setSearchingPlayers] = useState(false)
  const [socialData, setSocialData] = useState<SocialOverview>({
    friends: [],
    incoming: [],
    outgoing: [],
  })
  const [socialLoading, setSocialLoading] = useState(false)
  const [socialFeedback, setSocialFeedback] = useState<string | null>(null)

  const [joinCodeInput, setJoinCodeInput] = useState('')
  const [lobbyBusy, setLobbyBusy] = useState(false)
  const [lobbyError, setLobbyError] = useState<string | null>(null)
  const [legalModalTab, setLegalModalTab] = useState<LegalTabId | null>(null)
  const [shopNotice, setShopNotice] = useState<string | null>(null)
  const [shopFilter, setShopFilter] = useState<'all' | 'tables' | 'tiles'>('all')
  const [previewTableId, setPreviewTableId] = useState<string | null>(null)
  const [previewTileId, setPreviewTileId] = useState<string | null>(null)
  const [accountEditField, setAccountEditField] = useState<
    'username' | 'email' | 'password' | null
  >(null)
  const [editUsernameVal, setEditUsernameVal] = useState('')
  const [editEmailVal, setEditEmailVal] = useState('')
  const [editCurrentPassVal, setEditCurrentPassVal] = useState('')
  const [editNewPassVal, setEditNewPassVal] = useState('')
  const [editConfirmPassVal, setEditConfirmPassVal] = useState('')
  const [showEditPass, setShowEditPass] = useState(false)
  const [accountSaving, setAccountSaving] = useState(false)
  const [accountNotice, setAccountNotice] = useState<{
    type: 'ok' | 'err'
    text: string
  } | null>(null)
  const [adminOpen, setAdminOpen] = useState(false)
  const [hapticsEnabled, setHapticsEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true
    return window.localStorage.getItem('domino_haptics_enabled') !== 'false'
  })

  const toggleHaptics = () => {
    setHapticsEnabled((prev) => {
      const next = !prev
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('domino_haptics_enabled', String(next))
        if (next && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate(25)
          } catch {
            // ignore unsupported vibrate
          }
        }
      }
      return next
    })
  }
  const [profileTab, setProfileTab] = useState<'stats' | 'ranks'>('stats')
  const [lobbyFocusMode, setLobbyFocusMode] = useState<'quick' | 'private'>('quick')
  const [roomMaxPlayers, setRoomMaxPlayers] = useState<2 | 3 | 4>(2)
  const [roomTargetScore, setRoomTargetScore] = useState<number>(101)
  const [roomTurnSeconds, setRoomTurnSeconds] = useState<number>(30)
  const [roomAllowUndo, setRoomAllowUndo] = useState<boolean>(true); void setRoomAllowUndo
  const [roomIsTeam2v2, setRoomIsTeam2v2] = useState<boolean>(false)
  const [roomAssistMode, setRoomAssistMode] = useState<boolean>(true)
  const [privateLobbyTab, setPrivateLobbyTab] = useState<'create' | 'join'>('create')
  const [launchFlow, setLaunchFlow] = useState<{ mode: 'bot' | 'online' | 'private'; step: 'difficulty' | 'variant' } | null>(null)
  const [inviteTargetFriend, setInviteTargetFriend] = useState<FriendItem | null>(null)
  const [inviteVariant, setInviteVariant] = useState<DominoVariantId>('classic')
  const [inviteMaxPlayers, setInviteMaxPlayers] = useState<2 | 3 | 4>(2)
  const [inviteIsTeam2v2, setInviteIsTeam2v2] = useState<boolean>(false)
  const [inviteTurnSeconds, setInviteTurnSeconds] = useState<number>(30)
  const [inviteAssistMode, setInviteAssistMode] = useState<boolean>(true)
  const myRank = getPlayerRankInfo(user?.rating)
  const myExtraStats = getExtraPlayerStats(
    user?.id ?? user?.username,
    user?.streak ?? 0,
  )

  useEffect(() => {
    void initAuth()
  }, [initAuth])


  useEffect(() => {
    const allowed = isAdminUser(user)
    if (allowed && !isAdmin) {
      setIsAdmin(true)
    } else if (!allowed && isAdmin) {
      setIsAdmin(false)
    }
  }, [user, isAdmin, setIsAdmin])

  useEffect(() => {
    if (!user?.id || user.isGuest) return
    let lastTouchMs = 0

    const recordSeen = (force = false) => {
      const now = Date.now()
      if (!force && now - lastTouchMs < 45_000) return
      lastTouchMs = now
      void touchPlayerLastSeen(user.id, false)
    }

    recordSeen(true)

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        recordSeen(true)
      } else if (document.visibilityState === 'visible') {
        recordSeen(false)
      }
    }

    const handlePageHide = () => {
      recordSeen(true)
    }

    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        recordSeen(false)
      }
    }, 120_000)

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pagehide', handlePageHide)

    return () => {
      window.clearInterval(heartbeat)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pagehide', handlePageHide)
    }
  }, [user?.id, user?.isGuest])

  const loadLeaderboardData = useCallback(async () => {
    setLeaderboardLoading(true)
    try {
      const rows = await fetchLeaderboard('all_time')
      setLeaderboardLoadedAtMs(Date.now())
      setLeaderboardList(rows)
    } finally {
      setLeaderboardLoading(false)
    }
  }, [])

  const mergedLeaderboardBase = useMemo(() => {
    if (!user?.id || !user.username) return leaderboardList
    if (leaderboardList.some((row) => row.id === user.id)) {
      return leaderboardList
    }
    const selfEntry: PublicPlayerProfile = {
      id: user.id,
      username: user.username,
      rating: user.rating,
      wins: user.wins,
      losses: user.losses,
      streak: user.streak,
      category: 'registered',
      lastSeenAt: new Date(leaderboardLoadedAtMs).toISOString(),
      updatedAt: new Date(leaderboardLoadedAtMs).toISOString(),
    }
    return [...leaderboardList, selfEntry].sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating
      if (b.wins !== a.wins) return b.wins - a.wins
      return a.username.localeCompare(b.username)
    })
  }, [leaderboardList, leaderboardLoadedAtMs, user])

  const periodLeaderboard = useMemo(() => {
    if (rankTab === 'all_time') return mergedLeaderboardBase
    const days = rankTab === 'weekly' ? 7 : 30
    const cutoff = leaderboardLoadedAtMs - days * 86_400_000
    return mergedLeaderboardBase.filter((row) => {
      if (user?.id && row.id === user.id) return true
      const ts = row.lastSeenAt ?? row.updatedAt
      return (
        typeof ts === 'string' &&
        !Number.isNaN(Date.parse(ts)) &&
        Date.parse(ts) >= cutoff
      )
    })
  }, [mergedLeaderboardBase, rankTab, leaderboardLoadedAtMs, user])

  const leaderboardCategoryCounts = useMemo(() => {
    const counts: Record<'all' | LeaderboardCategoryId, number> = {
      all: periodLeaderboard.length,
      az_legends: 0,
      pro_club: 0,
      domino_masters: 0,
      regional: 0,
      global_pro: 0,
      casual: 0,
    }
    for (const row of periodLeaderboard) {
      if (row.category && row.category !== 'registered') {
        counts[row.category] += 1
      }
    }
    return counts
  }, [periodLeaderboard])

  const filteredLeaderboard = useMemo(() => {
    if (leaderboardCategory === 'all') return periodLeaderboard
    return periodLeaderboard.filter((row) => row.category === leaderboardCategory)
  }, [periodLeaderboard, leaderboardCategory])

  const visibleLeaderboard = useMemo(
    () => filteredLeaderboard.slice(0, leaderboardLimit),
    [filteredLeaderboard, leaderboardLimit],
  )

  const myPeriodRankIndex = useMemo(() => {
    if (!user?.id) return -1
    return periodLeaderboard.findIndex((row) => row.id === user.id)
  }, [periodLeaderboard, user])

  const loadSocialData = useCallback(async () => {
    if (!user || user.isGuest || !user.id) return
    setSocialLoading(true)
    const [overview, unreadMap] = await Promise.all([fetchSocialOverview(user.id), fetchUnreadMessageSenders(user.id)])
    setUnreadByFriend(unreadMap)
    setSocialData(overview)
    setSocialLoading(false)
  }, [user])

  useEffect(() => {
    if (screen === 'leaderboard') {
      const timer = window.setTimeout(() => {
        void loadLeaderboardData()
      }, 0)
      return () => window.clearTimeout(timer)
    }
    if (screen === 'friends' || screen === 'home' || screen === 'online-lobby') {
      const timer = window.setTimeout(() => {
        void loadSocialData()
      }, 0)
      return () => window.clearTimeout(timer)
    }
  }, [screen, loadLeaderboardData, loadSocialData])

  const shouldShowSearchResults =
    screen === 'friends' &&
    Boolean(user && !user.isGuest && user.id) &&
    friendSearch.trim().length >= 2

  useEffect(() => {
    if (!shouldShowSearchResults || !user?.id) return
    const trimmed = friendSearch.trim()

    const timer = setTimeout(async () => {
      setSearchingPlayers(true)
      const found = await searchPlayersByUsername(trimmed, user.id!)
      setSearchResults(found)
      setSearchingPlayers(false)
    }, 350)

    return () => clearTimeout(timer)
  }, [friendSearch, shouldShowSearchResults, user?.id])

  const visibleSearchResults = shouldShowSearchResults ? searchResults : []

  const showSocialNotice = (msg: string) => {
    setSocialFeedback(msg)
    setTimeout(() => {
      setSocialFeedback((prev) => (prev === msg ? null : prev))
    }, 2500)
  }

  const handleSendFriendRequest = async (targetUser: PublicPlayerProfile) => {
    if (!user || user.isGuest || !user.id) return
    const res = await sendFriendRequest(user.id, targetUser.id)
    if (res.error) {
      showSocialNotice(res.error)
    } else {
      showSocialNotice(`${targetUser.username} adlı oyunçuya sorğu göndərildi!`)
      await loadSocialData()
    }
  }

  const handleAcceptRequest = async (friendshipId: string) => {
    await acceptFriendRequest(friendshipId)
    showSocialNotice('Dostluq sorğusu qəbul edildi!')
    await loadSocialData()
  }

  const handleRemoveFriendship = async (friendshipId: string) => {
    await removeFriendship(friendshipId)
    await loadSocialData()
  }

  const handleStartQuickMatch = async () => {
    if (!user || user.isGuest || !user.id) return
    setLobbyError(null)
    setLobbyBusy(true)
    const res = await findOrCreateQuickMatch(user.id, user.username, dominoVariant, { maxPlayers: roomMaxPlayers, targetScore: roomTargetScore, turnDurationSec: roomTurnSeconds, allowUndo: roomAllowUndo, isTeam2v2: roomMaxPlayers === 4 ? roomIsTeam2v2 : false, assistMode: roomAssistMode })
    setLobbyBusy(false)
    if (res.error || !res.room) {
      setLobbyError(res.error ?? 'Otaq tapılmadı.')
      return
    }
    setActiveRoomId(res.room.id)
    setScreen('online-game')
  }


  const notificationsSubscribed = Boolean(
    user && !user.isGuest && user.id && isFirebaseConfigured,
  )

  useEffect(() => {
    if (!notificationsSubscribed || !user?.id) return

    const q = query(
      collection(db, 'user_notifications'),
      where('user_id', '==', user.id),
      limit(40),
    )

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: UserNotification[] = snapshot.docs.map((d) => {
          const raw = d.data() as Record<string, unknown>
          return {
            id: d.id,
            user_id: String(raw.user_id ?? user.id),
            actor_id: raw.actor_id ? String(raw.actor_id) : null,
            actor_username: String(raw.actor_username ?? 'Oyunçu'),
            type: (raw.type as UserNotification['type']) ?? 'system',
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
        list.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        )
        setNotifications(list)
      },
      (err) => {
        console.warn('Notifications snapshot warning:', err)
      },
    )

    return () => {
      unsubscribe()
    }
  }, [user, notificationsSubscribed])

  const openFriendInviteModal = (friend: FriendItem) => {
    setInviteVariant(dominoVariant)
    setInviteMaxPlayers(roomMaxPlayers)
    setInviteIsTeam2v2(roomMaxPlayers === 4 ? roomIsTeam2v2 : false)
    setInviteTurnSeconds(roomTurnSeconds)
    setInviteAssistMode(roomAssistMode)
    setInviteTargetFriend(friend)
  }

  const handleCreatePrivateRoom = async (
    inviteFriendId?: string,
    overrides?: {
      variant?: DominoVariantId
      maxPlayers?: 2 | 3 | 4
      isTeam2v2?: boolean
      turnDurationSec?: number
      assistMode?: boolean
    },
  ) => {
    if (!user || user.isGuest || !user.id) return
    const finalVariant = overrides?.variant ?? dominoVariant
    const finalMaxPlayers = overrides?.maxPlayers ?? roomMaxPlayers
    const finalIsTeam2v2 =
      finalMaxPlayers === 4 ? (overrides?.isTeam2v2 ?? roomIsTeam2v2) : false
    const finalTargetScore = finalVariant === 'telefon' ? 150 : 101
    const finalTurnSeconds = overrides?.turnDurationSec ?? roomTurnSeconds
    const finalAssistMode = overrides?.assistMode ?? roomAssistMode

    setLobbyError(null)
    setLobbyBusy(true)
    const res = await createRoom(user.id, user.username, true, finalVariant, {
      maxPlayers: finalMaxPlayers,
      targetScore: finalTargetScore,
      turnDurationSec: finalTurnSeconds,
      allowUndo: roomAllowUndo,
      isTeam2v2: finalIsTeam2v2,
      assistMode: finalAssistMode,
    })
    setLobbyBusy(false)
    if (res.error || !res.room) {
      setLobbyError(res.error ?? 'Otaq yaradılmadı.')
      return
    }
    if (inviteFriendId) {
      const selectedVariantTitle =
        (DOMINO_VARIANTS.find((v) => v.id === finalVariant) ?? DOMINO_VARIANTS[0]).title
      void sendFriendMessage(
        user.id,
        inviteFriendId,
        `🎲 Şəxsi oyun təklifi (${selectedVariantTitle}) — Otaq kodu: ${res.room.room_code}`,
      )
      void sendUserNotification(
        inviteFriendId,
        user.id,
        user.username,
        'game_invite',
        'Oyuna dəvət!',
        `${user.username} sizi ${selectedVariantTitle} masasına dəvət edir.`,
        { room_code: res.room.room_code },
      )
    }
    setActiveRoomId(res.room.id)
    setScreen('online-game')
  }

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || user.isGuest || !user.id) return
    setLobbyError(null)
    setLobbyBusy(true)
    const res = await joinRoomByCode(joinCodeInput, user.id, user.username)
    setLobbyBusy(false)
    if (res.error || !res.room) {
      setLobbyError(res.error ?? 'Qoşulmaq mümkün olmadı.')
      return
    }
    setActiveRoomId(res.room.id)
    setScreen('online-game')
  }

  const openAccountEditor = (field: 'username' | 'email' | 'password') => {
    setAccountNotice(null)
    setShowEditPass(false)
    if (accountEditField === field) {
      setAccountEditField(null)
      return
    }
    setAccountEditField(field)
    if (field === 'username') {
      setEditUsernameVal(user?.username ?? '')
    } else if (field === 'email') {
      setEditEmailVal(user?.email ?? '')
    } else {
      setEditCurrentPassVal('')
      setEditNewPassVal('')
      setEditConfirmPassVal('')
    }
  }

  const handleSaveAccountField = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!accountEditField || accountSaving) return
    setAccountNotice(null)

    if (accountEditField === 'username') {
      setAccountSaving(true)
      const res = await updateUsername(editUsernameVal)
      setAccountSaving(false)
      if (res.error) {
        setAccountNotice({ type: 'err', text: res.error })
      } else {
        setAccountNotice({
          type: 'ok',
          text: 'İstifadəçi adı uğurla yeniləndi!',
        })
        setAccountEditField(null)
      }
      return
    }

    if (accountEditField === 'email') {
      setAccountSaving(true)
      const res = await updateEmail(editEmailVal)
      setAccountSaving(false)
      if (res.error) {
        setAccountNotice({ type: 'err', text: res.error })
      } else {
        setAccountNotice({
          type: 'ok',
          text: res.message ?? 'Gmail ünvanı yeniləndi!',
        })
        setAccountEditField(null)
      }
      return
    }

    if (accountEditField === 'password') {
      if (editNewPassVal !== editConfirmPassVal) {
        setAccountNotice({
          type: 'err',
          text: 'Yeni şifrə və təkrar şifrə uyğun gəlmir.',
        })
        return
      }
      setAccountSaving(true)
      const res = await updatePassword(editCurrentPassVal, editNewPassVal)
      setAccountSaving(false)
      if (res.error) {
        setAccountNotice({ type: 'err', text: res.error })
      } else {
        setAccountNotice({
          type: 'ok',
          text: res.message ?? 'Şifrə uğurla dəyişdirildi!',
        })
        setEditCurrentPassVal('')
        setEditNewPassVal('')
        setEditConfirmPassVal('')
        setAccountEditField(null)
      }
    }
  }

  const isPopNavRef = useRef(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    window.history.replaceState({ dominoScreen: 'home' }, '')

    const onPopState = (event: PopStateEvent) => {
      if ((window as { __dominoMatchGuardActive?: boolean }).__dominoMatchGuardActive) {
        return
      }
      isPopNavRef.current = true
      setSelectedFriend((prev) => (prev ? null : prev))
      setLegalModalTab((prev) => (prev ? null : prev))
      setAdminOpen((prev) => (prev ? false : prev))
      const targetScreen = event.state?.dominoScreen
      if (
        typeof targetScreen === 'string' &&
        targetScreen !== 'table-preview' &&
        targetScreen !== 'online-game' &&
        targetScreen !== 'auth' &&
        targetScreen !== 'splash'
      ) {
        setScreen(targetScreen as typeof screen)
      } else {
        setScreen('home')
      }
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [setScreen])

  useEffect(() => {
    if (typeof window === 'undefined') return
    if ((window as { __dominoMatchGuardActive?: boolean }).__dominoMatchGuardActive) {
      return
    }
    if (isPopNavRef.current) {
      isPopNavRef.current = false
      return
    }
    if (
      screen !== 'home' &&
      screen !== 'table-preview' &&
      screen !== 'online-game' &&
      screen !== 'auth' &&
      screen !== 'splash'
    ) {
      window.history.pushState({ dominoScreen: screen }, '')
    }
  }, [screen])

  const activeTable =
    TABLE_THEMES.find((tbl) => tbl.id === tableTheme) ?? TABLE_THEMES[0]

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setAuthError(null)
    setAuthNotice(null)
    setAuthLoading(true)

    const result =
      authTab === 'login'
        ? await loginWithEmail(emailInput, passwordInput)
        : await registerWithEmail(usernameInput, emailInput, passwordInput)

    setAuthLoading(false)
    if (result.error) {
      setAuthError(result.error)
    } else if (result.message) {
      setAuthNotice(result.message)
    }
  }

  const handleForgotPassword = async () => {
    setAuthError(null)
    setAuthNotice(null)
    setAuthLoading(true)
    const result = await resetPasswordWithEmail(emailInput)
    setAuthLoading(false)
    if (result.error) {
      setAuthError(result.error)
    } else if (result.message) {
      setAuthNotice(result.message)
    }
  }

  const handleGoogleSignIn = async () => {
    setAuthError(null)
    setAuthNotice(null)
    setAuthLoading(true)
    const result = await loginWithGoogle()
    setAuthLoading(false)
    if (result.error) {
      setAuthError(result.error)
    }
  }

  if (screen === 'splash') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#06281e] via-[#09382a] to-[#031711] flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(251,191,36,0.12),transparent_65%)]" />

        <motion.div
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.6, type: 'spring' }}
          className="relative z-10 flex flex-col items-center max-w-sm"
        >
          <div className="mb-6 flex items-center gap-3">
            <DominoTile top={6} bottom={6} theme="ivory" size="md" />
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-amber-300 via-amber-500 to-yellow-600 shadow-2xl shadow-amber-500/30 border border-amber-200">
              <Crown className="h-11 w-11 text-[#06281e]" strokeWidth={2.5} />
            </div>
            <DominoTile top={5} bottom={5} theme="black-premium" size="md" />
          </div>

          <h1 className="text-4xl font-black tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-500">
            {t('app_name')}
          </h1>
          <p className="mt-2 text-sm text-emerald-100/80">{t('tagline')}</p>

          <div className="mt-6 flex items-center gap-2 bg-[#041c15]/80 p-1.5 rounded-2xl border border-emerald-500/20">
            {LANGUAGES.map((lng) => (
              <button
                key={lng.code}
                type="button"
                onClick={() => setLanguage(lng.code)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  language === lng.code
                    ? 'bg-amber-400 text-[#06281e] shadow'
                    : 'text-emerald-200/70 hover:text-white'
                }`}
              >
                {lng.label}
              </button>
            ))}
          </div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => setScreen('auth')}
            className="mt-8 w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-amber-400 via-amber-500 to-yellow-500 text-[#052118] font-extrabold text-base shadow-xl shadow-amber-500/25 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            {t('enter_arena')}
          </motion.button>
        </motion.div>
      </div>
    )
  }

  if (screen === 'auth') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#06281e] via-[#083326] to-[#041a13] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md">
          <div className="flex justify-between items-center mb-4">
            <div className="flex items-center gap-2">
              <Crown className="w-6 h-6 text-amber-400" />
              <span className="font-extrabold text-amber-300 tracking-wide">
                {t('app_name')}
              </span>
            </div>
            <div className="flex gap-1 bg-[#041c15] p-1 rounded-xl border border-emerald-500/20">
              {LANGUAGES.map((lng) => (
                <button
                  key={lng.code}
                  type="button"
                  onClick={() => setLanguage(lng.code)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    language === lng.code
                      ? 'bg-amber-400 text-[#06281e]'
                      : 'text-emerald-200/70'
                  }`}
                >
                  {lng.label}
                </button>
              ))}
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-amber-400/25 bg-[#0b3f30]/90 backdrop-blur-md p-6 shadow-2xl"
          >
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#052219] border border-emerald-500/20 mb-5">
              <button
                type="button"
                onClick={() => {
                  setAuthTab('login')
                  setAuthError(null)
                  setAuthNotice(null)
                }}
                className={`py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                  authTab === 'login'
                    ? 'bg-amber-400 text-[#052219]'
                    : 'text-emerald-100/75 hover:text-white'
                }`}
              >
                {t('login')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab('register')
                  setAuthError(null)
                  setAuthNotice(null)
                }}
                className={`py-2.5 rounded-xl text-sm font-bold transition cursor-pointer ${
                  authTab === 'register'
                    ? 'bg-amber-400 text-[#052219]'
                    : 'text-emerald-100/75 hover:text-white'
                }`}
              >
                {t('register')}
              </button>
            </div>

            {inviteCode && (
              <div className="mb-4 rounded-xl bg-amber-400/15 border border-amber-400/50 px-3.5 py-2.5 text-xs font-bold text-amber-200 flex items-center justify-between">
                <span>Otaq dəvəti: #{inviteCode}</span>
                <span className="text-[11px] text-emerald-200">
                  Daxil olun və qoşulun
                </span>
              </div>
            )}

            {authNotice && (
              <div className="mb-4 rounded-xl bg-emerald-500/20 border border-emerald-400/50 px-3.5 py-2.5 text-xs font-semibold text-emerald-100 leading-relaxed">
                {authNotice}
              </div>
            )}

            {authError && (
              <div className="mb-4 rounded-xl bg-rose-500/20 border border-rose-400/50 px-3.5 py-2.5 text-xs font-semibold text-rose-200 leading-relaxed">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authTab === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-emerald-200 mb-1">
                    {t('username')}
                  </label>
                  <input
                    type="text"
                    required
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="məs: BakuDomino99"
                    className="w-full rounded-xl bg-[#052219] border border-emerald-500/30 px-4 py-3 text-sm text-white placeholder-emerald-400/40 focus:outline-none focus:border-amber-400"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-emerald-200 mb-1">
                  {t('email')}
                </label>
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="ad@mail.com"
                  className="w-full rounded-xl bg-[#052219] border border-emerald-500/30 px-4 py-3 text-sm text-white placeholder-emerald-400/40 focus:outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-emerald-200">
                    {t('password')}
                  </label>
                  {authTab === 'login' && (
                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={() => void handleForgotPassword()}
                      className="text-[11px] font-bold text-amber-300 hover:text-amber-200 transition cursor-pointer disabled:opacity-50"
                    >
                      {t('forgot_password')}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    type={showAuthPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl bg-[#052219] border border-emerald-500/30 pl-4 pr-10 py-3 text-sm text-white placeholder-emerald-400/40 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAuthPassword((v) => !v)}
                    aria-label={t('toggle_password_visibility')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-300/70 hover:text-amber-300 cursor-pointer"
                  >
                    {showAuthPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] font-extrabold text-sm shadow-lg hover:brightness-105 transition flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {authTab === 'login' ? t('login') : t('register')}
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-emerald-400/20" />
              <span className="text-xs text-emerald-200/50 uppercase">{t('or_separator')}</span>
              <div className="h-px flex-1 bg-emerald-400/20" />
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleGoogleSignIn()}
                className="w-full py-3.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-extrabold text-sm shadow-lg transition flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.8 9.1-9.2 0-.6-.1-1.1-.2-1.6H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M3.7 7.6l3.2 2.3C7.7 7.8 9.7 6.4 12 6.4c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.3 5.1z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 21.5c2.5 0 4.7-.8 6.2-2.3l-2.9-2.4c-.8.6-1.9 1-3.3 1-3.8 0-5.1-2.5-5.4-3.8l-3.2 2.5c1.5 3 4.6 5 8.6 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M21.1 12.3c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.2-1 2.2-2.1 2.9l2.9 2.4c1.7-1.6 2.9-4 2.9-7.6z"
                  />
                </svg>
                <span>{t('google_auth')}</span>
              </button>

              <button
                type="button"
                onClick={loginAsGuest}
                className="w-full py-3.5 rounded-xl bg-emerald-700/40 hover:bg-emerald-700/60 border border-emerald-400/40 text-emerald-100 font-bold text-sm transition cursor-pointer"
              >
                {t('continue_guest')}
              </button>
            </div>
            <p className="mt-2.5 text-[11px] text-center text-emerald-200/65 leading-relaxed">
              {t('guest_note')}
            </p>
          </motion.div>
        </div>
      </div>
    )
  }

  if (screen === 'table-preview') {
    return (
      <GameScreen
        tableGradient={activeTable.gradient}
        tableBorder={activeTable.border}
      />
    )
  }

  if (screen === 'online-game' && activeRoomId) {
    return (
      <OnlineGameScreen
        roomId={activeRoomId}
        tableGradient={activeTable.gradient}
        tableBorder={activeTable.border}
      />
    )
  }

  const navItems: { id: ScreenId; label: string; icon: typeof Home }[] = [
    { id: 'home', label: t('nav_home'), icon: Home },
    { id: 'quests', label: t('nav_quests'), icon: Gift },
    { id: 'customize', label: t('nav_shop'), icon: Palette },
    { id: 'leaderboard', label: t('nav_rank'), icon: Trophy },
    { id: 'friends', label: t('nav_friends'), icon: Users },
    { id: 'profile', label: t('nav_profile'), icon: User },
  ]

  const connectedIds = new Set<string>([
    ...socialData.friends.map((f) => f.profile.id),
    ...socialData.incoming.map((f) => f.profile.id),
    ...socialData.outgoing.map((f) => f.profile.id),
  ])

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_50%_28%,#0e4f3c_0%,#06261d_52%,#03120e_100%)] text-slate-100 flex flex-col pb-20">
      <header className="sticky top-0 z-30 bg-[#03130e]/85 backdrop-blur-xl border-b border-white/[0.06]">
        <div className="max-w-3xl mx-auto px-3.5 py-2 flex items-center justify-between gap-2">
          {/* Sol: Yığcam Reytinq & Qəpik Balansı */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScreen('leaderboard')}
              title="Reytinq və Liqa"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-black text-amber-300 tabular-nums transition active:scale-95 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{user?.rating ?? 1000}</span>
            </button>

            <button
              type="button"
              onClick={() => setScreen('quests')}
              title={t('coins_quests_tooltip')}
              className="relative inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-full bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-100 text-xs font-black tabular-nums cursor-pointer transition active:scale-95"
            >
              <Coins className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>{Math.max(0, economy.coins - heldWheelCoins).toLocaleString()}</span>
              <span className="w-4 h-4 rounded-full bg-amber-400 text-[#041d15] flex items-center justify-center text-[11px] font-black leading-none">
                +
              </span>
              {getHasClaimableRewards() && (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-300 ring-2 ring-[#03130e] animate-ping" />
              )}
            </button>
          </div>

          {/* Sağ: Bildiriş + Admin + Ayarlar */}
          <div className="flex items-center gap-1.5 shrink-0">
            {(() => {
              const unreadMsgsCount = Object.values(unreadByFriend).reduce((a, b) => a + b, 0)
              const unreadNotifsCount = (notificationsSubscribed ? notifications : []).filter((n) => !n.is_read).length
              const totalAlerts = socialData.incoming.length + unreadMsgsCount + unreadNotifsCount

              return (
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(true)}
                  aria-label={t('notifications_btn')}
                  title={t('notifications_btn')}
                  className="relative w-8 h-8 rounded-full bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-emerald-100 hover:text-amber-300 flex items-center justify-center transition active:scale-95 cursor-pointer"
                >
                  <Bell className="w-4 h-4 shrink-0" />
                  {totalAlerts > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-[#052219] text-[9px] font-black flex items-center justify-center shadow ring-2 ring-[#03130e]">
                      {totalAlerts > 99 ? '99+' : totalAlerts}
                    </span>
                  )}
                </button>
              )
            })()}

            {isAdminUser(user) && (
              <button
                type="button"
                onClick={() => setAdminOpen(true)}
                className="w-8 h-8 sm:w-auto sm:px-2.5 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-300 font-black text-xs flex items-center justify-center gap-1 active:scale-95 cursor-pointer"
                title="Admin Panel"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="hidden sm:inline">Admin</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setScreen(screen === 'settings' ? 'home' : 'settings')}
              title={t('settings')}
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition active:scale-95 cursor-pointer ${
                screen === 'settings'
                  ? 'bg-amber-400 border-amber-300 text-[#052219]'
                  : 'bg-white/[0.05] hover:bg-white/[0.12] border-white/10 text-emerald-100 hover:text-amber-300'
              }`}
            >
              <Settings className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>

        {/* Qlobal Admin Elan Lentası */}
        {adminPrivileges.globalAnnouncement && (
          <div className="bg-amber-400/15 border-t border-amber-400/25 px-4 py-1.5">
            <div className="max-w-3xl mx-auto flex items-center justify-center gap-1.5 text-[11px] font-bold text-amber-200 text-center">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="truncate">{adminPrivileges.globalAnnouncement}</span>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-3.5 pt-3.5 pb-6 flex flex-col">
        <AnimatePresence mode="wait">
          {screen === 'home' && (() => {
            const botTiers: {
              id: BotDifficultyId
              title: string
              eloHint: string
              desc: string
              badgeClass: string
            }[] = [
              {
                id: 'easy',
                title: 'Asan',
                eloHint: '+2 ELO',
                desc: 'Yeni başlayanlar üçün rahat oyun tempi',
                badgeClass: 'bg-emerald-500/20 border-emerald-400/35 text-emerald-300',
              },
              {
                id: 'medium',
                title: 'Orta',
                eloHint: '+4 ELO',
                desc: 'Balanslı gedişlər və klassik taktika',
                badgeClass: 'bg-sky-500/20 border-sky-400/35 text-sky-300',
              },
              {
                id: 'hard',
                title: 'Çətin',
                eloHint: '+7 ELO',
                desc: 'Daş sayma və bloklama strategiyası',
                badgeClass: 'bg-amber-400/20 border-amber-400/40 text-amber-300',
              },
              {
                id: 'very-hard',
                title: 'Çox Çətin',
                eloHint: '+10 ELO',
                desc: 'Peşəkar səviyyəli dərin hesablama',
                badgeClass: 'bg-rose-500/20 border-rose-400/40 text-rose-300',
              },
            ]

            const totalGames = (user?.wins ?? 0) + (user?.losses ?? 0)
            const winRate =
              totalGames > 0 ? Math.round(((user?.wins ?? 0) / totalGames) * 100) : 0

            
            const handleSelectVariant = (variantId: typeof dominoVariant) => {
              const mode = launchFlow?.mode ?? 'online'
              setDominoVariant(variantId)
              setLaunchFlow(null)

              if (mode === 'bot') {
                setScreen('table-preview')
                return
              }
              if (mode === 'online') {
                setLobbyFocusMode('quick')
                setLobbyError(null)
                setScreen('online-lobby')
                return
              }
              setLobbyFocusMode('private'); setPrivateLobbyTab('create')
              setLobbyError(null)
              setScreen('online-lobby')
            }

            // ADDIM-ADDIM SEÇİM EKRANI (Rejimə daxil olduqda)
            if (launchFlow) {
              const isBot = launchFlow.mode === 'bot'
              const modeLabel = isBot
                ? 'Botla oyna'
                : launchFlow.mode === 'online'
                  ? 'Canlı rəqib'
                  : 'Dostla oyna'

              return (
                <motion.div
                  key={`flow-${launchFlow.mode}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.16 }}
                  className="space-y-3.5 pb-4"
                >
                  {/* Üst Başlıq */}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300/90">
                        AI DOMİNO ARENA
                      </div>
                      <h2 className="text-2xl font-black text-white tracking-tight leading-tight mt-0.5">
                        {modeLabel}
                      </h2>
                    </div>

                    <button
                      type="button"
                      onClick={() => setLaunchFlow(null)}
                      aria-label="Bağla"
                      className="w-9 h-9 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 flex items-center justify-center text-emerald-100 hover:text-white transition cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Məlumat Kartı */}
                  <div className="rounded-2xl bg-[#072920]/90 border border-emerald-500/20 px-3.5 py-2.5 flex items-start gap-2.5">
                    <div className="w-5 h-5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center text-[11px] font-black shrink-0 mt-0.5">
                      i
                    </div>
                    <p className="text-[11px] text-emerald-100/80 leading-relaxed">
                      {isBot
                        ? 'Oyun növünü, oyunçu sayını (2, 3, 4 nəfər və ya Para 2×2) və botun çətinlik səviyyəsini seçib masaya daxil olun.'
                        : 'Oyun növünü seçib otaq bölməsinə keçin.'}
                    </p>
                  </div>

                  {/* 1. OYUN NÖVÜ */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[11px] font-black uppercase tracking-wider text-emerald-200/85">
                        Oyun növü
                      </span>
                      <span className="text-[11px] font-bold text-amber-300/90">
                        {dominoVariant === 'telefon' ? '150 xal' : '101 xal'}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {DOMINO_VARIANTS.map((v) => {
                        const active = dominoVariant === v.id
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setDominoVariant(v.id)}
                            className={`rounded-2xl p-3 border text-left transition-all cursor-pointer active:scale-[0.98] ${
                              active
                                ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-yellow-500 border-amber-200 text-[#052219] shadow-[0_8px_22px_rgba(251,191,36,0.28)]'
                                : 'bg-[#06241b]/95 hover:bg-[#093327] border-white/10 text-emerald-100'
                            }`}
                          >
                            <div className="text-xs font-black leading-tight">{v.shortTitle}</div>
                            <div
                              className={`text-[10px] font-bold mt-1 leading-tight ${
                                active ? 'text-[#052219]/80' : 'text-emerald-200/65'
                              }`}
                            >
                              {v.tag} • {v.tilesCount}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {isBot && (
                    <>
                      {/* 2. OYUN MODU (2 / 3 / 4 nəfər / Para 2×2) */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-200/85">
                            Oyun modu
                          </span>
                          <span className="text-[11px] font-bold text-emerald-200/75">
                            {botPlayerCount === 4 && botTeam2v2
                              ? 'komanda 2×2 (Siz + Ortaq)'
                              : botPlayerCount === 2
                                ? '1v1 duel'
                                : `${botPlayerCount} nəfər hamı təkli`}
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-2">
                          {([
                            { id: '2p', max: 2 as const, team: false, label: '2 nəfər' },
                            { id: '3p', max: 3 as const, team: false, label: '3 nəfər' },
                            { id: '4p', max: 4 as const, team: false, label: '4 nəfər' },
                            { id: '2v2', max: 4 as const, team: true, label: 'Para 2×2' },
                          ]).map((m) => {
                            const active =
                              botPlayerCount === m.max &&
                              (m.max !== 4 || botTeam2v2 === m.team)
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setBotPlayerCount(m.max)
                                  setBotTeam2v2(m.team)
                                }}
                                className={`rounded-2xl py-3 px-2 border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                                  active
                                    ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-yellow-500 border-amber-200 text-[#052219] shadow-[0_8px_22px_rgba(251,191,36,0.28)]'
                                    : 'bg-[#06241b]/95 hover:bg-[#093327] border-white/10 text-emerald-100/85'
                                }`}
                              >
                                <Users className={`w-4 h-4 ${active ? 'text-[#052219]' : 'text-amber-300/80'}`} />
                                <span className="text-[11px] font-black leading-none text-center">
                                  {m.label}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      {/* 3. ÇƏTİNLİK DƏRƏCƏSİ */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between px-0.5">
                          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-200/85">
                            Çətinlik dərəcəsi
                          </span>
                          <span className="text-[11px] font-bold text-emerald-200/75">
                            {botTiers.find((b) => b.id === botDifficulty)?.eloHint}
                          </span>
                        </div>

                        <div className="grid grid-cols-4 gap-2">
                          {botTiers.map((tier) => {
                            const active = botDifficulty === tier.id
                            return (
                              <button
                                key={tier.id}
                                type="button"
                                onClick={() => setBotDifficulty(tier.id)}
                                className={`rounded-2xl py-2.5 px-2 border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer active:scale-[0.98] ${
                                  active
                                    ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-yellow-500 border-amber-200 text-[#052219] shadow-[0_8px_22px_rgba(251,191,36,0.28)]'
                                    : 'bg-[#06241b]/95 hover:bg-[#093327] border-white/10 text-emerald-100/85'
                                }`}
                              >
                                <Cpu className={`w-4 h-4 ${active ? 'text-[#052219]' : 'text-emerald-300/80'}`} />
                                <span className="text-[11px] font-black leading-tight text-center">
                                  {tier.title}
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      {/* 4. ƏLAVƏ QAYDALAR */}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setBotFastTurn(!botFastTurn)}
                          className={`rounded-2xl px-3 py-2.5 border flex items-center justify-between gap-2 transition cursor-pointer ${
                            botFastTurn
                              ? 'bg-emerald-500/20 border-emerald-400/55 text-white'
                              : 'bg-[#06241b]/95 border-white/10 text-emerald-100/80'
                          }`}
                        >
                          <span className="text-[11px] font-extrabold text-left leading-tight">
                            Sürətli oyun (15s)
                          </span>
                          <span
                            className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] font-black shrink-0 ${
                              botFastTurn
                                ? 'bg-amber-400 text-[#052219]'
                                : 'bg-white/10 text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setBotHintMode(!botHintMode)}
                          className={`rounded-2xl px-3 py-2.5 border flex items-center justify-between gap-2 transition cursor-pointer ${
                            botHintMode
                              ? 'bg-emerald-500/20 border-emerald-400/55 text-white'
                              : 'bg-[#06241b]/95 border-white/10 text-emerald-100/80'
                          }`}
                        >
                          <span className="text-[11px] font-extrabold text-left leading-tight">
                            Kömək rejimi
                          </span>
                          <span
                            className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] font-black shrink-0 ${
                              botHintMode
                                ? 'bg-amber-400 text-[#052219]'
                                : 'bg-white/10 text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                        </button>
                      </div>
                    </>
                  )}

                  {/* DAVAM ET / BAŞLA DÜYMƏSİ */}
                  <button
                    type="button"
                    onClick={() => handleSelectVariant(dominoVariant)}
                    className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 hover:brightness-105 text-[#052219] text-sm font-black shadow-[0_12px_28px_rgba(245,158,11,0.35)] flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer"
                  >
                    <span>{isBot ? 'Oyuna başla' : 'Davam et'}</span>
                    <ChevronRight className="w-4 h-4 stroke-[2.6]" />
                  </button>
                </motion.div>
              )
            }

            // ƏSAS EKRAN: TƏKMİLLƏŞDİRİLMİŞ LÜKS MASA VİTRİNİ + 3 REJİM SKELETİ
            return (
              <motion.div
                key="home-modes"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                className="flex-1 flex flex-col justify-between gap-3.5"
              >
                {/* YUXARI VIP MASA KARTI (Parça Toxumalı + Qızılı Haşiyə + Səliqəli 1-Sətir Başlıq) */}
                <div
                  className={`relative overflow-hidden rounded-[28px] bg-gradient-to-br ${activeTable.gradient} border border-amber-400/35 p-4 shadow-[0_20px_48px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.16)] flex flex-col justify-between gap-3.5`}
                >
                  {/* Parça Toxuması, Daxili Qızılı Çərçivə & Atmosferik İşıq */}
                  <div
                    className="pointer-events-none absolute inset-0 opacity-[0.065]"
                    style={{
                      backgroundImage:
                        'radial-gradient(#ffffff 0.75px, transparent 0.75px)',
                      backgroundSize: '9px 9px',
                    }}
                  />
                  <div className="pointer-events-none absolute inset-2 rounded-[20px] border border-amber-300/15" />
                  <div className="pointer-events-none absolute -right-12 -top-12 w-52 h-52 rounded-full bg-amber-300/20 blur-3xl" />
                  <div className="pointer-events-none absolute -left-12 -bottom-12 w-44 h-44 rounded-full bg-emerald-400/15 blur-2xl" />
                  <div className="pointer-events-none absolute inset-x-10 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-300/75 to-transparent" />

                  {/* Üst Nəzarət Sətri: Masa Stili (Sol) & Performans (Sağ) */}
                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setScreen('customize')}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/45 hover:bg-black/65 border border-amber-400/35 text-[11px] font-extrabold text-amber-200 backdrop-blur-md transition cursor-pointer"
                    >
                      <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                      <span>{activeTable.name}</span>
                      <Palette className="w-3 h-3 text-amber-300" />
                    </button>

                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/45 border border-white/10 text-[11px] font-extrabold text-emerald-100 backdrop-blur-md tabular-nums">
                      <span className="inline-flex items-center gap-1 text-amber-300">
                        <Flame className="w-3 h-3 fill-amber-400/30" />
                        <span>{user?.streak ?? 0} {t('streak_label')}</span>
                      </span>
                      <span className="text-white/20">•</span>
                      <span>{winRate}% {t('win_label')}</span>
                    </div>
                  </div>

                  {/* Alt Məzmun Sətri: Arena Başlığı + Zərif 3D Domino Cütlüyü */}
                  <div className="relative z-10 flex items-center justify-between gap-3 pt-1">
                    <div className="min-w-0 flex-1">
                      <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.2em] text-amber-300/95">
                        <Sparkles className="w-3 h-3 text-amber-300" />
                        <span>{t('vip_lobby')}</span>
                      </div>

                      <h1 className="mt-1 text-2xl sm:text-[26px] font-black text-white tracking-tight leading-none drop-shadow-[0_3px_12px_rgba(0,0,0,0.6)]">
                        Domino Pro Arena
                      </h1>

                      <p className="mt-1.5 text-xs font-medium text-emerald-100/80">
                        {t('home_subtitle')}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setScreen('customize')}
                      title="Daş və Masa Dizaynını Dəyiş"
                      className="relative shrink-0 w-22 h-18 flex items-center justify-center group cursor-pointer select-none"
                    >
                      <div className="absolute w-16 h-10 rounded-full bg-black/50 blur-lg translate-y-4" />
                      <div className="relative -rotate-[14deg] -translate-x-2.5 transition-transform duration-300 group-hover:-rotate-[20deg] group-hover:-translate-x-3.5 drop-shadow-[0_14px_18px_rgba(0,0,0,0.75)]">
                        <DominoTile top={5} bottom={3} theme={tileTheme} size="sm" />
                      </div>
                      <div className="relative rotate-[14deg] translate-x-2.5 translate-y-0.5 transition-transform duration-300 group-hover:rotate-[20deg] group-hover:translate-x-3.5 drop-shadow-[0_16px_22px_rgba(0,0,0,0.85)]">
                        <DominoTile top={6} bottom={6} theme={tileTheme} size="sm" />
                      </div>
                    </button>
                  </div>
                </div>

                {/* 3 XÜSUSİ OYUN REJİMİ KARTI */}
                <div className="flex-1 flex flex-col justify-center space-y-2.5">
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      <span className="text-[11px] font-black uppercase tracking-[0.18em] text-amber-300/95">
                        {t('game_modes')}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-emerald-200/65">
                      Klassik • Bizim 101 • Telefon
                    </span>
                  </div>

                  {/* 1. BOTLA OYNA */}
                  <button
                    type="button"
                    onClick={() =>
                      setLaunchFlow({ mode: 'bot', step: 'difficulty' })
                    }
                    className="group relative w-full overflow-hidden rounded-[24px] bg-gradient-to-r from-[#0d4434] via-[#083024] to-[#052018] hover:from-[#115541] hover:to-[#072a1f] border border-emerald-400/35 hover:border-emerald-300/65 p-4 text-left shadow-[0_14px_30px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.1)] flex items-center justify-between gap-3.5 transition-all active:scale-[0.99] cursor-pointer"
                  >
                    <div className="pointer-events-none absolute -right-8 -top-8 w-36 h-36 rounded-full bg-emerald-400/15 blur-2xl group-hover:bg-emerald-300/25 transition" />

                    <div className="relative flex items-center gap-3.5 min-w-0">
                      <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-b from-emerald-400/25 to-emerald-500/10 border border-emerald-300/40 flex items-center justify-center text-emerald-300 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                        <Cpu className="w-6 h-6" />
                        <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-[#03130e] border border-emerald-400/45 text-[9px] font-black text-emerald-300">
                          01
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-base sm:text-lg font-black text-white group-hover:text-emerald-200 transition-colors">
                            {t('bot_card_title')}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/35 text-[10px] font-black text-emerald-300 shrink-0">
                            AI Arena
                          </span>
                        </div>
                        <p className="text-xs font-medium text-emerald-100/75 mt-1 leading-snug">
                          {t('bot_card_desc')}
                        </p>
                      </div>
                    </div>

                    <div className="relative w-10 h-10 rounded-2xl bg-emerald-400/15 group-hover:bg-emerald-400 border border-emerald-400/35 text-emerald-200 group-hover:text-[#041d15] flex items-center justify-center shrink-0 transition-all">
                      <ChevronRight className="w-5 h-5 stroke-[2.5] group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </button>

                  {/* 2. CANLI RƏQİB */}
                  <button
                    type="button"
                    onClick={() =>
                      { setLobbyFocusMode('quick'); setLobbyError(null); setScreen('online-lobby'); }
                    }
                    className="group relative w-full overflow-hidden rounded-[24px] bg-gradient-to-r from-[#1d3e27] via-[#0f3829] to-[#062219] hover:from-[#254d31] hover:to-[#082c21] border border-amber-400/55 hover:border-amber-300 p-4 text-left shadow-[0_16px_36px_rgba(245,158,11,0.18),inset_0_1px_0_rgba(251,191,36,0.25)] flex items-center justify-between gap-3.5 transition-all active:scale-[0.99] cursor-pointer"
                  >
                    <div className="pointer-events-none absolute -right-8 -top-8 w-40 h-40 rounded-full bg-amber-400/20 blur-2xl group-hover:bg-amber-300/30 transition" />

                    <div className="relative flex items-center gap-3.5 min-w-0">
                      <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-b from-amber-300/30 to-amber-500/15 border border-amber-400/50 flex items-center justify-center text-amber-300 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]">
                        <Globe className="w-6 h-6" />
                        <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-gradient-to-b from-amber-300 to-amber-500 text-[#041d15] text-[9px] font-black shadow-sm">
                          02
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-base sm:text-lg font-black text-white group-hover:text-amber-300 transition-colors">
                            {t('live_card_title')}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-400/45 text-[10px] font-black text-amber-300 shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            +12 ELO
                          </span>
                        </div>
                        <p className="text-xs font-medium text-emerald-100/80 mt-1 leading-snug">
                          {t('live_card_desc')}
                        </p>
                      </div>
                    </div>

                    <div className="relative w-10 h-10 rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-[#041d15] border-b-2 border-amber-700/80 shadow-[0_6px_18px_rgba(245,158,11,0.38),inset_0_1px_0_rgba(255,255,255,0.75)] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                      <ChevronRight className="w-5 h-5 stroke-[2.6]" />
                    </div>
                  </button>

                  {/* 3. DOSTLA OYNA */}
                  <button
                    type="button"
                    onClick={() =>
                      { setLobbyFocusMode('private'); setPrivateLobbyTab('create'); setLobbyError(null); setScreen('online-lobby'); }
                    }
                    className="group relative w-full overflow-hidden rounded-[24px] bg-gradient-to-r from-[#0d3d49] via-[#082c35] to-[#051b21] hover:from-[#114d5c] hover:to-[#07242c] border border-sky-400/35 hover:border-sky-300/65 p-4 text-left shadow-[0_14px_30px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.1)] flex items-center justify-between gap-3.5 transition-all active:scale-[0.99] cursor-pointer"
                  >
                    <div className="pointer-events-none absolute -right-8 -top-8 w-36 h-36 rounded-full bg-sky-400/15 blur-2xl group-hover:bg-sky-300/25 transition" />

                    <div className="relative flex items-center gap-3.5 min-w-0">
                      <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-b from-sky-400/25 to-sky-500/10 border border-sky-300/40 flex items-center justify-center text-sky-300 shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]">
                        <UserPlus className="w-6 h-6" />
                        <span className="absolute -top-1.5 -left-1.5 px-1.5 py-0.5 rounded-md bg-[#03130e] border border-sky-400/45 text-[9px] font-black text-sky-300">
                          03
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-base sm:text-lg font-black text-white group-hover:text-sky-200 transition-colors">
                            {t('friend_card_title')}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-sky-400/15 border border-sky-400/35 text-[10px] font-black text-sky-300 shrink-0">
                            {t('private_room_tag')}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-sky-100/75 mt-1 leading-snug">
                          {t('friend_card_desc')}
                        </p>
                      </div>
                    </div>

                    <div className="relative w-10 h-10 rounded-2xl bg-sky-400/15 group-hover:bg-sky-400 border border-sky-400/35 text-sky-300 group-hover:text-[#041922] flex items-center justify-center shrink-0 transition-all">
                      <ChevronRight className="w-5 h-5 stroke-[2.5] group-hover:translate-x-0.5 transition-transform" />
                    </div>
                  </button>
                </div>
              </motion.div>
            )
          })()}

          {screen === 'quests' && (
            <QuestsScreen onGoShop={() => setScreen('customize')} />
          )}

          {screen === 'online-lobby' && (
            <motion.div
              key="online-lobby"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3.5 pb-4"
            >
              {/* Üst Başlıq */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[10px] font-black uppercase tracking-[0.18em] text-amber-300/90">
                    {lobbyFocusMode === 'private' ? 'ŞƏXSİ DOMİNO MASASI' : 'CANLI ONLAYN MASA'}
                  </div>
                  <h2 className="text-2xl font-black text-white tracking-tight leading-tight mt-0.5">
                    {lobbyFocusMode === 'private'
                      ? privateLobbyTab === 'create'
                        ? 'Masa qur'
                        : 'Hazır masaya qoşul'
                      : 'Otaq axtar'}
                  </h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#072b21] border border-amber-400/35 text-xs font-black text-amber-200 tabular-nums">
                    <Coins className="w-3.5 h-3.5 text-amber-300" />
                    <span>{Math.max(0, economy.coins - heldWheelCoins).toLocaleString()}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScreen('home')}
                    aria-label="Bağla"
                    className="w-9 h-9 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 flex items-center justify-center text-emerald-100 hover:text-white transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {!isFirebaseConfigured ? (
                <div className="rounded-3xl bg-[#0b3f30]/85 border border-amber-400/35 p-6 text-center space-y-3">
                  <Globe className="w-10 h-10 text-amber-300 mx-auto" />
                  <h3 className="text-base font-extrabold text-white">
                    {t('offline_online_title')}
                  </h3>
                  <p className="text-xs text-emerald-200/80 leading-relaxed max-w-sm mx-auto">
                    {t('offline_online_desc')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setScreen('home')
                      setLaunchFlow({ mode: 'bot', step: 'difficulty' })
                    }}
                    className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052219] text-xs font-extrabold cursor-pointer transition"
                  >
                    {t('play_bot_instead')}
                  </button>
                </div>
              ) : user?.isGuest ? (
                <div className="rounded-3xl bg-[#0b3f30]/85 border border-amber-400/30 p-6 text-center space-y-3">
                  <Globe className="w-10 h-10 text-amber-300 mx-auto" />
                  <h3 className="text-base font-extrabold text-white">Onlayn oyun üçün hesab lazımdır</h3>
                  <p className="text-xs text-emerald-200/80 leading-relaxed">
                    Qonaq rejimində yalnız botlara qarşı oynaya bilərsiniz. Real rəqiblərlə və dostlarla canlı oynamaq üçün pulsuz hesab yaradın.
                  </p>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="px-5 py-2.5 rounded-xl bg-amber-400 text-[#052219] text-xs font-extrabold cursor-pointer"
                  >
                    Hesab yarat / Daxil ol
                  </button>
                </div>
              ) : (
                <>
                  {lobbyFocusMode === 'private' && (
                    <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#051e17]/95 border border-white/10">
                      <button
                        type="button"
                        onClick={() => {
                          setLobbyError(null)
                          setPrivateLobbyTab('create')
                        }}
                        className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                          privateLobbyTab === 'create'
                            ? 'bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-[#052219] shadow-[0_6px_18px_rgba(251,191,36,0.28)]'
                            : 'text-emerald-100/75 hover:text-white hover:bg-white/[0.05]'
                        }`}
                      >
                        Masa qur
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setLobbyError(null)
                          setPrivateLobbyTab('join')
                        }}
                        className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                          privateLobbyTab === 'join'
                            ? 'bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-[#052219] shadow-[0_6px_18px_rgba(251,191,36,0.28)]'
                            : 'text-emerald-100/75 hover:text-white hover:bg-white/[0.05]'
                        }`}
                      >
                        Hazır masaya qoşul
                      </button>
                    </div>
                  )}

                  {lobbyError && (
                    <div className="rounded-2xl bg-rose-500/20 border border-rose-400/50 px-4 py-3 text-xs font-bold text-rose-200">
                      {lobbyError}
                    </div>
                  )}

                  {lobbyFocusMode === 'private' && privateLobbyTab === 'join' ? (
                    <form onSubmit={handleJoinByCode} className="space-y-4">
                      <div className="rounded-2xl bg-[#072920]/90 border border-emerald-500/20 px-3.5 py-3 flex items-start gap-2.5">
                        <div className="w-5 h-5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center text-[11px] font-black shrink-0 mt-0.5">
                          i
                        </div>
                        <p className="text-[11px] text-emerald-100/80 leading-relaxed">
                          Dostunuzun paylaşdığı 6 simvollu otaq kodunu daxil edin və birbaşa onun qurduğu masaya qoşulun.
                        </p>
                      </div>

                      <div className="rounded-2xl bg-[#06241b]/95 border border-white/10 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="private-room-code-input"
                            className="text-[11px] font-black uppercase tracking-wider text-emerald-200/85"
                          >
                            Otaq kodu
                          </label>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const clip = await navigator.clipboard?.readText()
                                if (clip) {
                                  const cleaned = clip.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8)
                                  if (cleaned) setJoinCodeInput(cleaned)
                                }
                              } catch {
                                // Mübadilə buferi icazəsi olmadıqda səssiz keç
                              }
                            }}
                            className="text-[11px] font-extrabold text-amber-300 hover:text-amber-200 transition cursor-pointer"
                          >
                            Kodu yapışdır
                          </button>
                        </div>

                        <input
                          id="private-room-code-input"
                          type="text"
                          maxLength={8}
                          value={joinCodeInput}
                          onChange={(e) => setJoinCodeInput(e.target.value.replace(/\s+/g, '').toUpperCase())}
                          placeholder="MƏS: A7K9P2"
                          className="w-full rounded-2xl bg-[#041711] border border-emerald-500/30 px-4 py-3.5 text-center text-lg font-black tracking-[0.28em] text-amber-300 uppercase placeholder:text-xs placeholder:tracking-[0.16em] placeholder-emerald-400/40 focus:outline-none focus:border-amber-400"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={lobbyBusy || joinCodeInput.trim().length < 4}
                        className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 hover:brightness-105 text-[#052219] font-black text-base shadow-[0_12px_30px_rgba(251,191,36,0.3)] flex items-center justify-center gap-2 disabled:opacity-50 transition active:scale-[0.99] cursor-pointer"
                      >
                        {lobbyBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>Masaya qoşul</span>
                      </button>
                    </form>
                  ) : (
                  <div className="space-y-4">
                    {/* Məlumat Kartı */}
                    <div className="rounded-2xl bg-[#072920]/90 border border-emerald-500/20 px-3.5 py-3 flex items-start gap-2.5">
                      <div className="w-5 h-5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center text-[11px] font-black shrink-0 mt-0.5">
                        i
                      </div>
                      <p className="text-[11px] text-emerald-100/80 leading-relaxed">
                        {lobbyFocusMode === 'private'
                          ? 'Masanı qurduqdan sonra 6 simvollu otaq kodu və dəvət linki yaranacaq. Kodu kopyalayıb paylaşa və ya oyundaxili dostlarınıza bir toxunuşla göndərə bilərsiniz.'
                          : 'Oyun növünü və qaydaları seçib «Otaq axtar» düyməsini sıxın. Seçdiyiniz parametrlərə uyğun açıq masa varsa avtomatik qoşulacaqsınız, yoxdursa yeni masa açılıb rəqib gözləniləcək.'}
                      </p>
                    </div>

                    {/* 1. OYUN NÖVÜ */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between px-0.5">
                        <span className="text-[11px] font-black uppercase tracking-wider text-emerald-200/85">
                          Oyun növü
                        </span>
                        <span className="text-[11px] font-bold text-amber-300/90">
                          {dominoVariant === 'telefon' ? '150 xal' : '101 xal'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {DOMINO_VARIANTS.map((v) => {
                          const active = dominoVariant === v.id
                          return (
                            <button
                              key={v.id}
                              type="button"
                              onClick={() => {
                                setDominoVariant(v.id)
                                setRoomTargetScore(v.id === 'telefon' ? 150 : 101)
                              }}
                              className={`rounded-2xl p-3 border text-left transition-all cursor-pointer active:scale-[0.98] ${
                                active
                                  ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-yellow-500 border-amber-200 text-[#052219] shadow-[0_8px_22px_rgba(251,191,36,0.28)]'
                                  : 'bg-[#06241b]/95 hover:bg-[#093327] border-white/10 text-emerald-100'
                              }`}
                            >
                              <div className="text-xs font-black leading-tight">{v.shortTitle}</div>
                              <div
                                className={`text-[10px] font-bold mt-1 leading-tight ${
                                  active ? 'text-[#052219]/80' : 'text-emerald-200/65'
                                }`}
                              >
                                {v.tag} • {v.tilesCount}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* 2. OYUN MODU */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between px-0.5">
                        <span className="text-[11px] font-black uppercase tracking-wider text-emerald-200/85">
                          Oyun modu
                        </span>
                        <span className="text-[11px] font-bold text-emerald-200/75">
                          {roomMaxPlayers === 4 && roomIsTeam2v2 ? 'komanda 2×2' : 'hamı təkli'}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-2">
                        {([
                          { id: '2p', max: 2 as const, team: false, label: '2 nəfər' },
                          { id: '3p', max: 3 as const, team: false, label: '3 nəfər' },
                          { id: '4p', max: 4 as const, team: false, label: '4 nəfər' },
                          { id: '2v2', max: 4 as const, team: true, label: 'Para 2×2' },
                        ]).map((m) => {
                          const active =
                            roomMaxPlayers === m.max &&
                            (m.max !== 4 || roomIsTeam2v2 === m.team)
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setRoomMaxPlayers(m.max)
                                setRoomIsTeam2v2(m.team)
                              }}
                              className={`rounded-2xl py-3 px-2 border flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] ${
                                active
                                  ? 'bg-gradient-to-b from-amber-300 via-amber-400 to-yellow-500 border-amber-200 text-[#052219] shadow-[0_8px_22px_rgba(251,191,36,0.28)]'
                                  : 'bg-[#06241b]/95 hover:bg-[#093327] border-white/10 text-emerald-100/85'
                              }`}
                            >
                              <Users className={`w-4 h-4 ${active ? 'text-[#052219]' : 'text-amber-300/80'}`} />
                              <span className="text-[11px] font-black leading-none text-center">
                                {m.label}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>

                    {/* 3. QAYDALAR */}
                    <div className="space-y-2">
                      <div className="px-0.5">
                        <span className="text-[11px] font-black uppercase tracking-wider text-emerald-200/85">
                          Qaydalar
                        </span>
                      </div>

                      <div className="rounded-2xl bg-[#06241b]/95 border border-white/10 divide-y divide-white/[0.07]">
                        {/* Sürətli oyun */}
                        <button
                          type="button"
                          onClick={() => setRoomTurnSeconds((prev) => (prev === 15 ? 30 : 15))}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-amber-400/12 border border-amber-400/25 flex items-center justify-center text-amber-300 shrink-0">
                              <Clock className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-black text-white">Sürətli oyun</div>
                              <div className="text-[11px] text-emerald-200/70">
                                Gediş üçün 30 yox, 15 saniyə
                              </div>
                            </div>
                          </div>

                          <span
                            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                              roomTurnSeconds === 15 ? 'bg-amber-400 justify-end' : 'bg-white/15 justify-start'
                            }`}
                          >
                            <span className="w-5 h-5 rounded-full bg-white shadow" />
                          </span>
                        </button>

                        {/* Kömək rejimi */}
                        <button
                          type="button"
                          onClick={() => setRoomAssistMode((prev) => !prev)}
                          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-emerald-400/12 border border-emerald-400/25 flex items-center justify-center text-emerald-300 shrink-0">
                              <Sparkles className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-black text-white">Kömək rejimi</div>
                              <div className="text-[11px] text-emerald-200/70">
                                Oynanıla bilən daşlar işıqlanır
                              </div>
                            </div>
                          </div>

                          <span
                            className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                              roomAssistMode ? 'bg-amber-400 justify-end' : 'bg-white/15 justify-start'
                            }`}
                          >
                            <span className="w-5 h-5 rounded-full bg-white shadow" />
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* STANDART QAYDALAR */}
                    <div className="space-y-2.5">
                      <p className="text-center text-[11px] font-semibold text-emerald-200/70 px-2">
                        {dominoVariant === 'telefon'
                          ? 'Həmişə: Qoşa ilə açılış • Açıq uclar 5-ə bölünəndə xal • 150-də bitir'
                          : 'Həmişə: Qoşa ilə açılış • Xal yalnız əl bitəndə • 101-də bitir'}
                      </p>

                      <div className="rounded-2xl bg-[#051e17]/95 border border-white/10 p-4 space-y-2">
                        <div className="text-[11px] font-black uppercase tracking-wider text-amber-300/90">
                          STANDART QAYDALAR
                        </div>
                        <p className="text-[11px] text-emerald-200/70">
                          {lobbyFocusMode === 'private'
                            ? 'Şəxsi masa aşağıdakı qaydalarla oynanılır:'
                            : 'Canlı rəqib masası seçdiyiniz qaydalarla oynanılır:'}
                        </p>
                        <ul className="space-y-1 text-[11px] text-emerald-100/85 list-disc pl-4">
                          <li>Gediş varsa bazara gedilmir</li>
                          <li>Açılışda ən böyük qoşa daş oynanılır</li>
                          <li>Kömək rejimi {roomAssistMode ? 'aktivdir' : 'bağlıdır'}</li>
                          <li>Hər gediş üçün vaxt: {roomTurnSeconds} saniyə</li>
                          {roomMaxPlayers === 4 && roomIsTeam2v2 && (
                            <li>Para 2×2: Qarşı-qarşıya oturanlar partnyordur — birinin daşı bitsə komanda udur</li>
                          )}
                          {roomMaxPlayers === 4 && !roomIsTeam2v2 && (
                            <li>
                              {dominoVariant === 'telefon'
                                ? '4 nəfər təkli (Telefon): Hər oyunçuya 5 daş paylanır, 8 daş bazarda qalır'
                                : '4 nəfər təkli: Hər oyunçuya 7 daş paylanır, bazarda daş qalmır'}
                            </li>
                          )}
                          {roomMaxPlayers === 3 && (
                            <li>
                              {dominoVariant === 'telefon'
                                ? '3 nəfər (Telefon): Hər oyunçuya 5 daş paylanır, 13 daş bazarda qalır'
                                : '3 nəfər: Hər oyunçuya 7 daş paylanır, 7 daş bazarda qalır'}
                            </li>
                          )}
                        </ul>
                      </div>
                    </div>

                    {/* ƏSAS CTA DÜYMƏSİ: "Masanı qur" (Dostla) və ya "Otaq axtar" (Canlı rəqib) */}
                    <div className="space-y-2 pt-1">
                      {lobbyFocusMode === 'private' ? (
                        <button
                          type="button"
                          disabled={lobbyBusy}
                          onClick={() => void handleCreatePrivateRoom()}
                          className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 hover:brightness-105 text-[#052219] font-black text-base shadow-[0_12px_30px_rgba(251,191,36,0.3)] flex items-center justify-center gap-2 disabled:opacity-60 transition active:scale-[0.99] cursor-pointer"
                        >
                          {lobbyBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                          <span>Masanı qur</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={lobbyBusy}
                          onClick={() => void handleStartQuickMatch()}
                          className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 hover:brightness-105 text-[#052219] font-black text-base shadow-[0_12px_30px_rgba(251,191,36,0.3)] flex items-center justify-center gap-2 disabled:opacity-60 transition active:scale-[0.99] cursor-pointer"
                        >
                          {lobbyBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Search className="w-4 h-4 stroke-[2.5]" />
                          )}
                          <span>Otaq axtar</span>
                        </button>
                      )}
                    </div>
                  </div>
                  )}
                </>
              )}
            </motion.div>
          )}

          {screen === 'domino-types' && (() => {
            
            return (
              <motion.div
                key="domino-types"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label={t('back_home')}
                      onClick={() => setScreen('home')}
                      className="w-9 h-9 rounded-xl bg-[#093629] hover:bg-[#0d4a38] border border-emerald-500/25 flex items-center justify-center text-amber-300 transition active:scale-95 cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div>
                      <h2 className="text-lg font-black text-white leading-tight">
                        Domino Növünü Seç
                      </h2>
                      <p className="text-[11px] text-emerald-200/65">
                        Klassik, Bizim 101 və Telefon domino rejimləri
                      </p>
                    </div>
                  </div>
                </div>

                {/* Domino Növləri Kartları (Klassik, Bizim 101, Telefon) */}
                <div className="grid grid-cols-1 gap-3">
                  {DOMINO_VARIANTS.map((variant) => {
                    const active = dominoVariant === variant.id
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => {
                          setDominoVariant(variant.id)
                          setScreen('home')
                        }}
                        className={`text-left p-3.5 rounded-3xl border transition active:scale-[0.99] cursor-pointer flex items-center gap-3.5 ${
                          active
                            ? 'bg-gradient-to-br from-amber-400/20 via-amber-400/10 to-[#06241b] border-amber-400 shadow-[0_8px_24px_rgba(251,191,36,0.2)]'
                            : 'bg-[#093629]/85 hover:bg-[#0c4434] border-emerald-500/25'
                        }`}
                      >
                        <div className="shrink-0 pointer-events-none">
                          <DominoTile
                            top={variant.pipTop}
                            bottom={variant.pipBottom}
                            theme={tileTheme}
                            size="sm"
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                                active
                                  ? 'bg-amber-400 text-[#052219]'
                                  : 'bg-emerald-500/20 text-emerald-200'
                              }`}
                            >
                              {variant.tag}
                            </span>

                            {active ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-black text-amber-300">
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                                Seçilib
                              </span>
                            ) : (
                              <span className="text-[11px] font-extrabold text-emerald-200/65">
                                Seç →
                              </span>
                            )}
                          </div>

                          <div className="font-black text-white text-sm leading-snug truncate">
                            {variant.title}
                          </div>

                          <p className="text-[11px] text-emerald-100/75 leading-snug line-clamp-2">
                            {variant.desc}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </motion.div>
            )
          })()}

          {screen === 'customize' && (() => {
            const hasRewards = getHasClaimableRewards()

            const TABLE_PRICES = [0, 0, 600, 1100, 1750, 2600, 3800, 5200, 7500]
            const TILE_PRICES = [0, 0, 500, 950, 1500, 2200, 3200, 4500, 6000, 8500]

            const getTablePrice = (idx: number) =>
              TABLE_PRICES[idx] ?? 7500 + (idx - 8) * 2500
            const getTilePrice = (idx: number) =>
              TILE_PRICES[idx] ?? 8500 + (idx - 9) * 2500

            const getTableSurfaceStyle = (id: string, idx: number) => {
              const key = id.toLowerCase()
              if (key.includes('gold-empire') || idx === 6) {
                return {
                  felt: 'radial-gradient(circle at 50% 35%, #b45309 0%, #78350f 62%, #291003 100%)',
                  rail: '#fde047',
                  accent: '#fef08a',
                }
              }
              if (key.includes('turquoise') || idx === 7) {
                return {
                  felt: 'radial-gradient(circle at 50% 35%, #0e7490 0%, #115e59 64%, #042f2e 100%)',
                  rail: '#67e8f9',
                  accent: '#a5f3fc',
                }
              }
              if (key.includes('diamond') || idx === 8) {
                return {
                  felt: 'radial-gradient(circle at 50% 35%, #312e81 0%, #1e1b4b 64%, #090a1a 100%)',
                  rail: '#e0f2fe',
                  accent: '#7dd3fc',
                }
              }
              if (key.includes('emerald') || key.includes('green') || idx === 0) {
                return {
                  felt: 'radial-gradient(circle at 50% 35%, #16805d 0%, #0a4d38 65%, #04291e 100%)',
                  rail: '#d97706',
                  accent: '#34d399',
                }
              }
              if (key.includes('dark') || key.includes('casino') || idx === 1) {
                return {
                  felt: 'radial-gradient(circle at 50% 35%, #1e293b 0%, #0f172a 68%, #020617 100%)',
                  rail: '#eab308',
                  accent: '#38bdf8',
                }
              }
              if (key.includes('royal') || key.includes('blue') || idx === 2) {
                return {
                  felt: 'radial-gradient(circle at 50% 35%, #1d4ed8 0%, #1e3a8a 68%, #0c1944 100%)',
                  rail: '#fbbf24',
                  accent: '#93c5fd',
                }
              }
              if (key.includes('crimson') || key.includes('red') || idx === 3) {
                return {
                  felt: 'radial-gradient(circle at 50% 35%, #b91c1c 0%, #7f1d1d 68%, #3b0707 100%)',
                  rail: '#f59e0b',
                  accent: '#fca5a5',
                }
              }
              if (key.includes('wood') || key.includes('classic') || idx === 4) {
                return {
                  felt: 'radial-gradient(circle at 50% 35%, #92400e 0%, #5c2808 68%, #2e1203 100%)',
                  rail: '#fcd34d',
                  accent: '#fdba74',
                }
              }
              return {
                felt: 'radial-gradient(circle at 50% 35%, #27272a 0%, #18181b 68%, #09090b 100%)',
                rail: '#fbbf24',
                accent: '#fde68a',
              }
            }

            const stageTableIdx = Math.max(
              0,
              TABLE_THEMES.findIndex((x) => x.id === (previewTableId ?? tableTheme))
            )
            const stageTableObj = TABLE_THEMES[stageTableIdx] ?? TABLE_THEMES[0]
            const stageTablePrice = getTablePrice(stageTableIdx)
            const stageTableUnlocked =
              stageTablePrice === 0 || economy.unlockedTables.includes(stageTableObj.id)
            const stageTableStyle = getTableSurfaceStyle(stageTableObj.id, stageTableIdx)

            const stageTileIdx = Math.max(
              0,
              TILE_THEMES.findIndex((x) => x.id === (previewTileId ?? tileTheme))
            )
            const stageTileObj = TILE_THEMES[stageTileIdx] ?? TILE_THEMES[0]
            const stageTilePrice = getTilePrice(stageTileIdx)
            const stageTileUnlocked =
              stageTilePrice === 0 || economy.unlockedTiles.includes(stageTileObj.id)

            return (
              <motion.div
                key="customize"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="space-y-3.5"
              >
                {/* Mağaza Üst Balans Paneli */}
                <div className="rounded-3xl bg-gradient-to-r from-[#115a45] via-[#09382a] to-[#041d15] border border-amber-400/40 p-3.5 flex items-center justify-between gap-3 shadow-[0_14px_34px_rgba(0,0,0,0.4)]">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 text-[#041d15] flex items-center justify-center shadow-md shrink-0">
                      <Coins className="w-6 h-6 stroke-[2.3]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold text-emerald-200/80">
                        {t('customize_shop')}
                      </div>
                      <div className="text-xl font-black text-amber-300 tabular-nums leading-tight">
                        {Math.max(0, economy.coins - heldWheelCoins).toLocaleString()} {t('coins_unit')}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setScreen('quests')}
                    className="relative px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-300 to-amber-500 hover:brightness-105 text-[#041d15] font-black text-xs flex items-center gap-1.5 shadow transition active:scale-95 shrink-0 cursor-pointer"
                  >
                    <Gift className="w-4 h-4" />
                    <span>Qəpik Qazan</span>
                    {hasRewards && (
                      <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping" />
                    )}
                  </button>
                </div>

                {/* Sticky Canlı Masa & Daş Səhnəsi */}
                <div className="sticky top-[54px] z-20 rounded-3xl bg-[#052018]/95 backdrop-blur-md border border-amber-400/45 p-3 shadow-[0_16px_34px_rgba(0,0,0,0.75)] space-y-2.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Canlı Səhnə Önİzləməsi</span>
                    </span>
                    <span className="text-[11px] font-extrabold text-emerald-100 truncate max-w-[56%]">
                      {stageTableObj.name} • {stageTileObj.name}
                    </span>
                  </div>

                  {(() => {
                    const _liveTbl = getLuxuryTableMeta(stageTableObj.id, stageTablePrice)
                    const _liveTile = getLuxuryTileMeta(stageTileObj.id, stageTilePrice)
                    return (
                      <div
                        className={`relative h-32 rounded-2xl p-2 shadow-inner overflow-hidden flex items-center justify-center promax-felt-pattern ${
                          _liveTbl.hasShimmer ? 'promax-shine-overlay' : ''
                        }`}
                        style={{
                          background: _liveTbl.surfaceBg,
                          border: `2.5px solid ${stageTableStyle.rail}`,
                          boxShadow: _liveTbl.tableBaseShadow,
                        }}
                      >
                        <div
                          className="absolute inset-2 rounded-xl pointer-events-none opacity-65 promax-table-3d"
                          style={{ border: `1px solid ${_liveTbl.innerBorderColor}` }}
                        />

                        <span
                          className={`absolute top-2 left-2 z-[2] px-2 py-0.5 rounded-full text-[8px] font-black uppercase ${_liveTbl.badgeClass}`}
                        >
                          {_liveTbl.badgeLabel}
                        </span>

                        <div className="relative z-[1] flex items-center gap-2.5 drop-shadow-[0_12px_20px_rgba(0,0,0,0.68)] promax-float-tile">
                          <div className="-rotate-6 scale-90">
                            <DominoTile top={6} bottom={6} theme={stageTileObj.id} size="md" />
                          </div>
                          <div className="rotate-6 scale-90">
                            <DominoTile top={6} bottom={5} theme={stageTileObj.id} size="md" />
                          </div>
                        </div>

                        <span
                          className={`absolute bottom-2 left-2 z-[2] px-2 py-0.5 rounded-full text-[8px] font-black uppercase ${_liveTile.badgeClass}`}
                        >
                          {_liveTile.badgeLabel}
                        </span>

                        {(!stageTableUnlocked || !stageTileUnlocked) && (
                          <div className="absolute top-2 right-2 z-[2] px-2.5 py-0.5 rounded-full bg-black/80 border border-amber-400/50 text-[9.5px] font-black text-amber-300 flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>Sınaq Baxışı</span>
                          </div>
                        )}
                      </div>
                    )
                  })()}

                  {!stageTableUnlocked && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-2xl bg-black/45 border border-amber-400/35">
                      <div className="text-xs font-extrabold text-white truncate">
                        {stageTableObj.name} ({stageTablePrice.toLocaleString()} Qəpik)
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShopNotice(null)
                          const res = unlockShopItem('table', stageTableObj.id, stageTablePrice)
                          if (res.ok) {
                            setTableTheme(stageTableObj.id)
                            setPreviewTableId(null)
                          } else {
                            setShopNotice(
                              `"${stageTableObj.name}" üçün ${stageTablePrice.toLocaleString()} Qəpik lazımdır!`
                            )
                          }
                        }}
                        className="shrink-0 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#041d15] text-xs font-black cursor-pointer"
                      >
                        Masaya Sahib Ol
                      </button>
                    </div>
                  )}

                  {!stageTileUnlocked && (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-2xl bg-black/45 border border-amber-400/35">
                      <div className="text-xs font-extrabold text-white truncate">
                        {stageTileObj.name} ({stageTilePrice.toLocaleString()} Qəpik)
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShopNotice(null)
                          const res = unlockShopItem('tile', stageTileObj.id, stageTilePrice)
                          if (res.ok) {
                            setTileTheme(stageTileObj.id)
                            setPreviewTileId(null)
                          } else {
                            setShopNotice(
                              `"${stageTileObj.name}" üçün ${stageTilePrice.toLocaleString()} Qəpik lazımdır!`
                            )
                          }
                        }}
                        className="shrink-0 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#041d15] text-xs font-black cursor-pointer"
                      >
                        Daşı Aç
                      </button>
                    </div>
                  )}

                  {shopNotice && (
                    <div className="rounded-2xl bg-rose-500/15 border border-rose-400/45 px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-rose-200">
                      <span className="truncate">{shopNotice}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setShopNotice(null)
                          setScreen('quests')
                        }}
                        className="shrink-0 px-2.5 py-1 rounded-lg bg-amber-400 text-[#041d15] text-[11px] font-black cursor-pointer"
                      >
                        Tapşırıqlara Get
                      </button>
                    </div>
                  )}
                </div>

                {/* Kateqoriya Filtrləri */}
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#041a13] border border-white/10">
                  {[
                    { id: 'all' as const, label: 'Hamısı' },
                    { id: 'tables' as const, label: `Masalar (${TABLE_THEMES.length})` },
                    { id: 'tiles' as const, label: `Daşlar (${TILE_THEMES.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setShopFilter(tab.id)}
                      className={`py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                        shopFilter === tab.id
                          ? 'bg-amber-400 text-[#041d15] shadow'
                          : 'text-emerald-200/75 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Oyun Masaları (9 Masa) */}
                {(shopFilter === 'all' || shopFilter === 'tables') && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-0.5">
                      <h3 className="text-xs font-black uppercase tracking-wider text-amber-300">
                        Oyun Masaları
                      </h3>
                      <span className="text-[11px] text-emerald-200/65 font-bold">
                        Toxunaraq canlı sınayın
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {TABLE_THEMES.map((tbl, idx) => {
                        const price = getTablePrice(idx)
                        const unlocked = price === 0 || economy.unlockedTables.includes(tbl.id)
                        const selected = tableTheme === tbl.id
                        const isPreviewing = previewTableId === tbl.id
                        const isNewItem = ['gold-empire', 'turquoise-palace', 'diamond-vip'].includes(tbl.id)
                        const _tMeta = getLuxuryTableMeta(tbl.id, price)

                        return (
                          <div
                            key={tbl.id}
                            onClick={() => {
                              setShopNotice(null)
                              if (unlocked) {
                                setTableTheme(tbl.id)
                                setPreviewTableId(null)
                              } else {
                                setPreviewTableId(tbl.id)
                              }
                            }}
                            className={`relative z-0 p-2.5 rounded-3xl text-left transition cursor-pointer flex flex-col justify-between gap-2 ${_tMeta.cardClass} ${
                              selected
                                ? 'ring-2 ring-amber-400'
                                : isPreviewing
                                  ? 'ring-2 ring-sky-400'
                                  : ''
                            }`}
                          >
                            <LuxuryTableStage
                              id={tbl.id}
                              price={price}
                              unlocked={unlocked}
                              selected={selected}
                              isNew={isNewItem}
                              onInspect={() =>
                                _setLuxPreviewItem({
                                  kind: 'table',
                                  id: tbl.id,
                                  name: tbl.name,
                                  price,
                                })
                              }
                            />

                            <div className="px-0.5 space-y-1">
                              <div className="text-xs font-black text-white truncate leading-tight">
                                {tbl.name}
                              </div>
                              <div className="text-[10px] font-semibold text-emerald-100/75 truncate leading-tight">
                                {_tMeta.subtitle}
                              </div>

                              <div className="pt-0.5 flex items-center justify-between gap-1">
                                {selected && unlocked ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-400/20 border border-amber-400/45 text-[10px] font-black text-amber-300">
                                    Seçilib ✓
                                  </span>
                                ) : unlocked ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-[10px] font-black text-emerald-300">
                                    {price === 0 ? 'Pulsuz' : 'Alınıb ✓'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/50 border border-amber-400/45 text-[10px] font-black text-amber-300 tabular-nums">
                                    <Coins className="w-3 h-3 text-amber-400 shrink-0" />
                                    <span>{price.toLocaleString()}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })}</div>
                  </div>
                )}

                {/* Domino Daşları (10 Daş) */}
                {(shopFilter === 'all' || shopFilter === 'tiles') && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between px-0.5">
                      <h3 className="text-xs font-black uppercase tracking-wider text-amber-300">
                        Domino Daşları
                      </h3>
                      <span className="text-[11px] text-emerald-200/65 font-bold">
                        Xüsusi kolleksiya
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {TILE_THEMES.map((th, idx) => {
                        const price = getTilePrice(idx)
                        const unlocked = price === 0 || economy.unlockedTiles.includes(th.id)
                        const selected = tileTheme === th.id
                        const isPreviewing = previewTileId === th.id
                        const isNewItem = ['ruby-crystal', 'emerald-diamond', 'platinum-diamond'].includes(th.id)
                        const _dMeta = getLuxuryTileMeta(th.id, price)

                        return (
                          <div
                            key={th.id}
                            onClick={() => {
                              setShopNotice(null)
                              if (unlocked) {
                                setTileTheme(th.id)
                                setPreviewTileId(null)
                              } else {
                                setPreviewTileId(th.id)
                              }
                            }}
                            className={`relative z-0 p-2.5 rounded-3xl text-left transition cursor-pointer flex flex-col justify-between gap-2 ${_dMeta.cardClass} ${
                              selected
                                ? 'ring-2 ring-amber-400'
                                : isPreviewing
                                  ? 'ring-2 ring-sky-400'
                                  : ''
                            }`}
                          >
                            <LuxuryTileShowcase
                              id={th.id}
                              price={price}
                              unlocked={unlocked}
                              selected={selected}
                              isNew={isNewItem}
                              onInspect={() =>
                                _setLuxPreviewItem({
                                  kind: 'tile',
                                  id: th.id,
                                  name: th.name,
                                  price,
                                })
                              }
                            />

                            <div className="px-0.5 space-y-1">
                              <div className="text-xs font-black text-white truncate leading-tight">
                                {th.name}
                              </div>
                              <div className="text-[10px] font-semibold text-emerald-100/75 truncate leading-tight">
                                {_dMeta.subtitle}
                              </div>

                              <div className="pt-0.5 flex items-center justify-between gap-1">
                                {selected && unlocked ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-400/20 border border-amber-400/45 text-[10px] font-black text-amber-300">
                                    Seçilib ✓
                                  </span>
                                ) : unlocked ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-[10px] font-black text-emerald-300">
                                    {price === 0 ? 'Pulsuz' : 'Alınıb ✓'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/50 border border-amber-400/45 text-[10px] font-black text-amber-300 tabular-nums">
                                    <Coins className="w-3 h-3 text-amber-400 shrink-0" />
                                    <span>{price.toLocaleString()}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        )
                      })}</div>
                  </div>
                )}
              </motion.div>
            )
          })()}

          {screen === 'leaderboard' && (() => {
            const canViewFullLeaderboardNames = Boolean(
              isAdminUser(user) && isAdmin && adminPrivileges.showFullLeaderboardNames,
            )
            return (
              <motion.div
                key="leaderboard"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-extrabold text-amber-300">
                      {t('leaderboard')}
                    </h2>
                    {!leaderboardLoading && (
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-bold text-emerald-200 tabular-nums">
                        {filteredLeaderboard.length} {t('players_unit')}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadLeaderboardData()}
                    className="p-2 rounded-xl bg-[#0b3f30] border border-emerald-500/25 text-amber-300 hover:brightness-110 cursor-pointer"
                    title={t('refresh_btn')}
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${leaderboardLoading ? 'animate-spin' : ''}`}
                    />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-[#052219] p-1 rounded-2xl border border-emerald-500/20">
                  {(['weekly', 'monthly', 'all_time'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => {
                        setRankTab(tab)
                        setLeaderboardLimit(60)
                      }}
                      className={`py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        rankTab === tab
                          ? 'bg-amber-400 text-[#052219]'
                          : 'text-emerald-200/75'
                      }`}
                    >
                      {t(tab)}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => {
                      setLeaderboardCategory('all')
                      setLeaderboardLimit(60)
                    }}
                    className={`shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                      leaderboardCategory === 'all'
                        ? 'bg-amber-400 text-[#052219] border-amber-300'
                        : 'bg-[#052219]/80 text-emerald-200/80 border-emerald-500/20 hover:border-emerald-400/40'
                    }`}
                  >
                    {t('all_filter')} ({leaderboardCategoryCounts.all})
                  </button>
                  {Object.values(LEADERBOARD_CATEGORY_META).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setLeaderboardCategory(cat.id)
                        setLeaderboardLimit(60)
                      }}
                      className={`shrink-0 px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                        leaderboardCategory === cat.id
                          ? 'bg-amber-400 text-[#052219] border-amber-300'
                          : 'bg-[#052219]/80 text-emerald-200/80 border-emerald-500/20 hover:border-emerald-400/40'
                      }`}
                    >
                      {cat.label} ({leaderboardCategoryCounts[cat.id]})
                    </button>
                  ))}
                </div>

                {!leaderboardLoading && user && myPeriodRankIndex >= 0 && (
                  <div className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-amber-400/12 border border-amber-400/40">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="px-2 py-1 rounded-lg bg-amber-400 text-[#052219] text-xs font-black tabular-nums">
                        #{myPeriodRankIndex + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-amber-200/80">
                          {t('your_rank_pos')}
                        </div>
                        <div className="text-xs font-extrabold text-white truncate">
                          {user.username}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-amber-300 tabular-nums">
                        {user.rating} ELO
                      </div>
                      <div className="text-[10px] text-emerald-200/70 tabular-nums">
                        {t('among_players', { count: periodLeaderboard.length })}
                      </div>
                    </div>
                  </div>
                )}

                {leaderboardLoading ? (
                  <div className="py-10 flex justify-center">
                    <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
                  </div>
                ) : visibleLeaderboard.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-[#0b3f30]/70 border border-emerald-500/20 text-center text-xs text-emerald-200/80">
                    {t('leaderboard_empty_cat')}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleLeaderboard.map((row, idx) => {
                      const isMe = row.id === user?.id
                      const rank = idx + 1
                      const playerTier = getPlayerRankInfo(row.rating)
                      const catMeta =
                        row.category && row.category !== 'registered'
                          ? LEADERBOARD_CATEGORY_META[row.category]
                          : null
                      return (
                        <div
                          key={row.id}
                          className={`flex items-center justify-between p-3.5 rounded-2xl border ${
                            isMe
                              ? 'bg-amber-400/15 border-amber-400/60'
                              : 'bg-[#0b3f30]/85 border-emerald-500/20'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 h-8 shrink-0 rounded-xl font-black text-xs flex items-center justify-center tabular-nums ${
                                rank === 1
                                  ? 'bg-amber-400 text-[#052219]'
                                  : rank === 2
                                    ? 'bg-slate-300 text-[#052219]'
                                    : rank === 3
                                      ? 'bg-amber-700 text-amber-100'
                                      : 'bg-amber-400/15 text-amber-300'
                              }`}
                            >
                              #{rank}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white flex items-center gap-1.5 flex-wrap">
                                <span className="truncate">
                                  {(isMe || canViewFullLeaderboardNames)
                                    ? row.username
                                    : maskLeaderboardName(row.username)}
                                </span>
                                {isMe && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400 text-[#052219] font-extrabold">
                                    {t('you_badge')}
                                  </span>
                                )}
                                {catMeta && (
                                  <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded-md border font-bold ${catMeta.badgeClass}`}
                                  >
                                    {catMeta.label}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-emerald-200/70 flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span className={`font-bold ${playerTier.textClass}`}>
                                  {playerTier.title}
                                </span>
                                <span>•</span>
                                <span>
                                  {row.wins} {t('stats_wins')} • {row.losses} {t('stats_losses').toLowerCase()}
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="text-sm font-black text-amber-300 shrink-0 tabular-nums ml-2">
                            {row.rating} ELO
                          </div>
                        </div>
                      )
                    })}

                    {filteredLeaderboard.length > leaderboardLimit && (
                      <div className="pt-2 flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setLeaderboardLimit((prev) => prev + 60)
                          }
                          className="px-4 py-2 rounded-xl bg-[#0b3f30] border border-emerald-500/30 text-xs font-bold text-emerald-100 hover:border-amber-400/50 cursor-pointer"
                        >
                          {t('show_more_60', { count: filteredLeaderboard.length - leaderboardLimit })}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setLeaderboardLimit(filteredLeaderboard.length)
                          }
                          className="px-4 py-2 rounded-xl bg-amber-400/15 border border-amber-400/40 text-xs font-bold text-amber-300 hover:bg-amber-400/25 cursor-pointer"
                        >
                          {t('show_all_count', { count: filteredLeaderboard.length })}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )
          })()}

          {screen === 'friends' && (
            <motion.div
              key="friends"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-amber-300">
                  {t('friends_list')}
                </h2>
                {!user?.isGuest && (
                  <button
                    type="button"
                    onClick={() => void loadSocialData()}
                    className="p-2 rounded-xl bg-[#0b3f30] border border-emerald-500/25 text-amber-300 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${socialLoading ? 'animate-spin' : ''}`}
                    />
                  </button>
                )}
              </div>

              {socialFeedback && (
                <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/50 px-3.5 py-2.5 text-xs font-bold text-emerald-200">
                  {socialFeedback}
                </div>
              )}

              {user?.isGuest ? (
                <div className="rounded-3xl bg-[#0b3f30]/85 border border-amber-400/30 p-6 text-center space-y-3">
                  <Users className="w-10 h-10 text-amber-300 mx-auto" />
                  <h3 className="text-base font-extrabold text-white">
                    Dostluq sistemi üçün hesab lazımdır
                  </h3>
                  <p className="text-xs text-emerald-200/80 leading-relaxed">
                    Qonaq rejimində dost axtarışı və sorğu göndərmək bağlıdır.
                    Pulsuz hesab yaradaraq real oyunçularla dost ola bilərsiniz.
                  </p>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="px-5 py-2.5 rounded-xl bg-amber-400 text-[#052219] text-xs font-extrabold cursor-pointer"
                  >
                    Hesab yarat / Daxil ol
                  </button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="w-4 h-4 text-emerald-300/60 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      value={friendSearch}
                      onChange={(e) => setFriendSearch(e.target.value)}
                      placeholder={`${t('search_user')} (ən azı 2 hərf)...`}
                      className="w-full pl-10 pr-4 py-3 rounded-2xl bg-[#052219] border border-emerald-500/25 text-sm text-white placeholder-emerald-300/40 focus:outline-none focus:border-amber-400"
                    />
                  </div>

                  {friendSearch.trim().length >= 2 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-emerald-200">
                        Axtarış nəticələri
                      </div>
                      {searchingPlayers ? (
                        <div className="py-4 flex justify-center">
                          <Loader2 className="w-5 h-5 text-amber-400 animate-spin" />
                        </div>
                      ) : visibleSearchResults.length === 0 ? (
                        <div className="p-3 rounded-xl bg-[#052219] text-xs text-emerald-200/70">
                          Bu adda oyunçu tapılmadı.
                        </div>
                      ) : (
                        visibleSearchResults.map((player) => {
                          const alreadyConnected = connectedIds.has(player.id)
                          return (
                            <div
                              key={player.id}
                              className="flex items-center justify-between p-3 rounded-2xl bg-[#0b3f30]/90 border border-amber-400/25"
                            >
                              <div className="flex items-center gap-3">
                                <PlayerAvatar
                                  username={player.username}
                                  avatarId={player.avatar_id}
                                  avatarUrl={player.avatar_url}
                                  frameId={player.frame_id}
                                  size="sm"
                                />
                                <div>
                                  <div className="text-sm font-bold text-white">
                                    {player.username}
                                  </div>
                                  <div className="text-[11px] text-emerald-200/70">
                                    {player.rating} ELO • {player.wins} {t('win_label')}
                                  </div>
                                </div>
                              </div>

                              {alreadyConnected ? (
                                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 text-[11px] font-bold flex items-center gap-1">
                                  <UserCheck className="w-3.5 h-3.5" />
                                  {t('friend_added_label')}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleSendFriendRequest(player)
                                  }
                                  className="px-3.5 py-2 rounded-xl bg-amber-400 text-[#052219] text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                  {t('add_friend_btn')}
                                </button>
                              )}
                            </div>
                          )
                        })
                      )}
                    </div>
                  )}

                  {socialData.incoming.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-amber-300">
                        {t('friend_requests_section')} ({socialData.incoming.length})
                      </div>
                      {socialData.incoming.map((req) => (
                        <div
                          key={req.friendshipId}
                          className="flex items-center justify-between p-3.5 rounded-2xl bg-amber-400/10 border border-amber-400/40"
                        >
                          <div>
                            <div className="text-sm font-bold text-white">
                              {req.profile.username}
                            </div>
                            <div className="text-xs text-emerald-200/75">
                              {req.profile.rating} ELO
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void handleAcceptRequest(req.friendshipId)
                              }
                              className="px-3 py-1.5 rounded-xl bg-emerald-500 text-[#052219] text-xs font-extrabold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {t('accept_btn')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleRemoveFriendship(req.friendshipId)
                              }
                              className="p-1.5 rounded-xl bg-rose-500/20 text-rose-300 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {socialData.outgoing.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-emerald-200/75">
                        {t('outgoing_requests_section')} ({socialData.outgoing.length})
                      </div>
                      {socialData.outgoing.map((req) => (
                        <div
                          key={req.friendshipId}
                          className="flex items-center justify-between p-3 rounded-2xl bg-[#052219] border border-emerald-500/20"
                        >
                          <div className="flex items-center gap-2.5">
                            <Clock className="w-4 h-4 text-amber-300" />
                            <span className="text-sm font-semibold text-white">
                              {req.profile.username}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void handleRemoveFriendship(req.friendshipId)
                            }
                            className="text-xs text-rose-300 hover:underline cursor-pointer"
                          >
                            {t('cancel_btn')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-emerald-200">
                      {t('my_friends_section')} ({socialData.friends.length})
                    </div>
                    {socialData.friends.length === 0 ? (
                      <div className="p-5 rounded-2xl bg-[#0b3f30]/60 border border-emerald-500/20 text-center text-xs text-emerald-200/75">
                        {t('friends_empty_hint')}
                      </div>
                    ) : (
                      socialData.friends.map((friend) => {
                        const unreadCount = unreadByFriend[friend.profile.id] ?? 0
                        return (
                          <div
                            key={friend.friendshipId}
                            className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#0b3f30]/85 border border-emerald-500/20"
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedFriend(friend)}
                              className="group flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div className="relative shrink-0">
                                <PlayerAvatar
                                  username={friend.profile.username}
                                  avatarId={friend.profile.avatar_id}
                                  avatarUrl={friend.profile.avatar_url}
                                  frameId={friend.profile.frame_id}
                                  size="sm"
                                />
                                {unreadCount > 0 && (
                                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#052219] text-[10px] font-black flex items-center justify-center shadow z-10">
                                    {unreadCount}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="text-sm font-extrabold text-white group-hover:text-amber-300 transition truncate">
                                  {friend.profile.username}
                                </div>
                                <div className="text-xs text-emerald-200/70 truncate">
                                  {friend.profile.rating} ELO •{' '}
                                  {friend.profile.wins} {t('win_label')}
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={() => openFriendInviteModal(friend)}
                              className="shrink-0 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052219] text-xs font-extrabold cursor-pointer"
                            >
                              {t('invite')}
                            </button>
                          </div>
                        )
                      })
                    )}
                  </div>
                </>
              )}
            </motion.div>
          )}

          {screen === 'profile' && (() => {
            const totalGames = (user?.wins ?? 0) + (user?.losses ?? 0)
            const winRate =
              totalGames > 0
                ? Math.round(((user?.wins ?? 0) / totalGames) * 100)
                : 0
            const lossRate = totalGames > 0 ? 100 - winRate : 0
            const playerTag = `#DP-${(user?.id ?? '1000').replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase()}`
            const ringCirc = 163.36
            const ringOffset = ringCirc * (1 - winRate / 100)

            const activeAvatarPreset = AVATAR_PRESETS.find(
              (a) => a.id === (user?.avatarId ?? 'classic-domino'),
            )
            const activeFrameItem = PROFILE_FRAMES.find(
              (f) => f.id === (user?.frameId ?? 'frame-starter'),
            )
            const unlockedCosmeticsCount = (economy.unlockedCosmetics ?? []).length

            const badges = [
              {
                id: 'first-win',
                title: 'İlk Qələbə',
                desc: '1+ qələbə',
                unlocked: (user?.wins ?? 0) >= 1,
                icon: Trophy,
              },
              {
                id: 'hot-streak',
                title: '5-lik Seriya',
                desc: '5 ardıcıl qələbə',
                unlocked: myExtraStats.bestStreak >= 5,
                icon: Flame,
              },
              {
                id: 'master-elo',
                title: 'Domino Ustası',
                desc: '1800+ ELO',
                unlocked: (user?.rating ?? 1000) >= 1800,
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
              <div className="space-y-3">
              <motion.div
                key="profile"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-3.5"
              >
                {/* 1. VIP Oyunçu Viziya Kartı */}
                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0f523f] via-[#093629] to-[#041d15] border border-amber-400/40 p-4 sm:p-5 shadow-[0_16px_36px_rgba(0,0,0,0.4)]">
                  <div className="pointer-events-none absolute -top-20 -right-14 w-48 h-48 rounded-full bg-amber-400/15 blur-2xl" />
                  <div className="pointer-events-none absolute -bottom-20 -left-14 w-44 h-44 rounded-full bg-emerald-400/15 blur-2xl" />

                  <div className="relative flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setCustomizerOpen(true)}
                        title="Şəkil və Çərçivəni Dəyiş"
                        className="relative shrink-0 group cursor-pointer transition active:scale-95"
                      >
                        <PlayerAvatar
                          username={user?.username ?? 'Oyunçu'}
                          avatarId={user?.avatarId}
                          avatarUrl={user?.avatarUrl}
                          frameId={user?.frameId}
                          size="lg"
                        />
                        <span className="absolute -top-1.5 -left-1.5 w-6 h-6 rounded-full bg-amber-400 text-[#052219] flex items-center justify-center shadow-md ring-2 ring-[#052219] group-hover:scale-110 transition">
                          <Pencil className="w-3 h-3" />
                        </span>
                      </button>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="text-lg sm:text-xl font-black text-white truncate">
                            {user?.username}
                          </h2>
                          <span className="shrink-0 text-[10px] font-extrabold px-2 py-0.5 rounded-md bg-black/35 border border-white/15 text-emerald-200/80 tabular-nums">
                            {user?.isGuest ? 'QONAQ' : playerTag}
                          </span>
                        </div>

                        <div className="mt-1.5 flex items-center gap-2 flex-wrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-extrabold ${myRank.badgeClass}`}
                          >
                            {myRank.title}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-black text-amber-300 tabular-nums">
                            <Trophy className="w-3.5 h-3.5" />
                            {user?.rating ?? 1000} ELO
                          </span>
                        </div>

                        <div className="mt-2 flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setCustomizerOpen(true)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-amber-200 text-[11px] font-extrabold transition active:scale-95 cursor-pointer"
                          >
                            <Sparkles className="w-3 h-3 text-amber-300" />
                            <span>Şəkil & Çərçivə ({activeFrameItem?.name ?? 'Klassik'})</span>
                          </button>
                          <span className="text-[10px] font-semibold text-emerald-200/65">
                            {user?.avatarUrl ? 'Şəxsi şəkil' : (activeAvatarPreset?.name ?? 'Klassik Oyunçu')} • {unlockedCosmeticsCount} əlavə
                          </span>
                        </div>
                      </div>
                    </div>

                    <RankCrest tierIndex={myRank.tierIndex} size="md" />
                  </div>

                  {/* Kartdaxili Rütbə İrəliləyiş Zolağı */}
                  <div className="relative mt-4 pt-3.5 border-t border-white/10 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-emerald-100/80 flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5 text-amber-300" />
                        Növbəti rütbə
                      </span>
                      <span className="font-extrabold text-amber-300">
                        {myRank.nextTier
                          ? `${myRank.nextTier.title} (+${myRank.pointsToNext} ELO)`
                          : 'Maksimum Zirvə'}
                      </span>
                    </div>

                    <div className="w-full h-2.5 rounded-full bg-black/45 p-0.5 border border-white/10 overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-gradient-to-r ${myRank.barClass} shadow-[0_0_12px_rgba(251,191,36,0.45)] transition-all duration-500`}
                        style={{ width: `${myRank.progressPercent}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-bold text-emerald-200/60 tabular-nums">
                      <span>{myRank.minRating} ELO</span>
                      <span className="text-amber-300/90">{myRank.progressPercent}%</span>
                      <span>
                        {myRank.nextTier
                          ? `${myRank.nextTier.minRating} ELO`
                          : `${PLAYER_RANKS[PLAYER_RANKS.length - 1].minRating}+ ELO`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Bölmə Keçidi (Statistika | Rütbə Liqası) */}
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#041a13] border border-emerald-500/25">
                  <button
                    type="button"
                    onClick={() => setProfileTab('stats')}
                    className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      profileTab === 'stats'
                        ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] shadow'
                        : 'text-emerald-200/75 hover:text-white'
                    }`}
                  >
                    <Target className="w-3.5 h-3.5" />
                    Statistika & Nişanlar
                  </button>
                  <button
                    type="button"
                    onClick={() => setProfileTab('ranks')}
                    className={`py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      profileTab === 'ranks'
                        ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] shadow'
                        : 'text-emerald-200/75 hover:text-white'
                    }`}
                  >
                    <Award className="w-3.5 h-3.5" />
                    Rütbə Liqası (7)
                  </button>
                </div>

                {profileTab === 'stats' ? (
                  <>
                    {/* Fokuslaşdırılmış Qələbə Diaqramı + Nisbət Zolağı */}
                    <div className="rounded-3xl bg-[#093629]/90 border border-emerald-500/25 p-4 shadow-lg flex items-center gap-4">
                      <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
                        <svg className="w-16 h-16 -rotate-90" viewBox="0 0 60 60">
                          <circle
                            cx="30"
                            cy="30"
                            r="26"
                            fill="rgba(4,26,19,0.7)"
                            stroke="rgba(255,255,255,0.1)"
                            strokeWidth="5"
                          />
                          <circle
                            cx="30"
                            cy="30"
                            r="26"
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth="5"
                            strokeLinecap="round"
                            strokeDasharray={ringCirc}
                            strokeDashoffset={ringOffset}
                          />
                        </svg>
                        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                          <span className="text-sm font-black text-amber-300 tabular-nums">
                            {winRate}%
                          </span>
                          <span className="text-[8px] font-bold text-emerald-200/70 uppercase mt-0.5">
                            Qələbə
                          </span>
                        </div>
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center justify-between text-xs font-extrabold">
                          <span className="text-emerald-300">
                            {user?.wins ?? 0} Qələbə
                          </span>
                          <span className="text-rose-300">
                            {user?.losses ?? 0} Məğlubiyyət
                          </span>
                        </div>

                        <div className="w-full h-2.5 rounded-full bg-black/50 overflow-hidden flex border border-white/10">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all duration-500"
                            style={{ width: `${winRate}%` }}
                          />
                          <div
                            className="h-full bg-gradient-to-r from-rose-500 to-red-400 transition-all duration-500"
                            style={{ width: `${lossRate}%` }}
                          />
                        </div>

                        <div className="text-[11px] text-emerald-200/70 font-semibold">
                          Cəmi <span className="text-white font-extrabold">{totalGames}</span> rəsmi qarşılaşma tamamlanıb
                        </div>
                      </div>
                    </div>

                    {/* 3 Əsas Performans Kartı */}
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-3 rounded-2xl bg-[#093629]/85 border border-white/10 text-center">
                        <div className="w-7 h-7 mx-auto rounded-xl bg-white/10 text-slate-200 flex items-center justify-center mb-1.5">
                          <LayoutGrid className="w-3.5 h-3.5" />
                        </div>
                        <div className="text-base font-black text-white tabular-nums leading-none">
                          {totalGames}
                        </div>
                        <div className="text-[10px] font-semibold text-emerald-200/70 mt-1">
                          {t('stats_games')}
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-[#093629]/85 border border-sky-400/25 text-center">
                        <div className="w-7 h-7 mx-auto rounded-xl bg-sky-400/20 text-sky-300 flex items-center justify-center mb-1.5">
                          <Zap className="w-3.5 h-3.5" />
                        </div>
                        <div className="text-base font-black text-sky-300 tabular-nums leading-none">
                          {user?.streak ?? 0}
                        </div>
                        <div className="text-[10px] font-semibold text-emerald-200/70 mt-1">
                          Cari seriya
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-[#093629]/85 border border-orange-400/25 text-center">
                        <div className="w-7 h-7 mx-auto rounded-xl bg-orange-400/20 text-orange-300 flex items-center justify-center mb-1.5">
                          <Flame className="w-3.5 h-3.5" />
                        </div>
                        <div className="text-base font-black text-orange-300 tabular-nums leading-none">
                          {myExtraStats.bestStreak}
                        </div>
                        <div className="text-[10px] font-semibold text-emerald-200/70 mt-1">
                          Ən yaxşı seriya
                        </div>
                      </div>
                    </div>

                    {/* Nailiyyət Nişanları */}
                    <div className="rounded-3xl bg-[#093629]/90 border border-amber-400/20 p-4 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          Oyunçu Nişanları
                        </span>
                        <span className="text-[11px] font-bold text-emerald-200/70">
                          {badges.filter((b) => b.unlocked).length}/{badges.length} açıq
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {badges.map((b) => {
                          const BadgeIcon = b.icon
                          return (
                            <div
                              key={b.id}
                              className={`p-2.5 rounded-2xl border flex items-center gap-2.5 ${
                                b.unlocked
                                  ? 'bg-[#041d15] border-amber-400/40'
                                  : 'bg-[#03150f]/75 border-white/10 opacity-55'
                              }`}
                            >
                              <div
                                className={`w-8 h-8 rounded-xl shrink-0 flex items-center justify-center ${
                                  b.unlocked
                                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                                    : 'bg-white/5 text-slate-400'
                                }`}
                              >
                                <BadgeIcon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <div className="text-xs font-extrabold text-white truncate">
                                  {b.title}
                                </div>
                                <div className="text-[10px] text-emerald-200/65 truncate">
                                  {b.desc}
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  /* 7 Səviyyəli Xüsusi Gerbli Rütbə Liqası */
                  <div className="rounded-3xl bg-[#093629]/90 border border-amber-400/25 p-3.5 shadow-lg space-y-2">
                    {PLAYER_RANKS.map((tier, idx) => {
                      const unlocked = idx < myRank.tierIndex
                      const isCurrent = idx === myRank.tierIndex
                      return (
                        <div
                          key={tier.id}
                          className={`flex items-center justify-between p-2.5 rounded-2xl border transition ${
                            isCurrent
                              ? 'bg-gradient-to-r from-amber-400/20 via-amber-400/10 to-transparent border-amber-400 shadow-[0_4px_18px_rgba(251,191,36,0.2)]'
                              : unlocked
                                ? 'bg-[#041d15] border-emerald-400/30'
                                : 'bg-[#031610]/80 border-white/10 opacity-65'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <RankCrest tierIndex={idx} size="sm" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`text-xs font-extrabold truncate ${
                                    isCurrent ? 'text-white' : tier.textClass
                                  }`}
                                >
                                  {tier.title}
                                </span>
                                {isCurrent && (
                                  <span className="shrink-0 text-[9px] px-1.5 py-0.5 rounded bg-amber-400 text-[#052219] font-black uppercase">
                                    Cari
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-emerald-200/65">
                                {isCurrent
                                  ? myRank.nextTier
                                    ? `Növbəti səviyyəyə ${myRank.pointsToNext} ELO`
                                    : 'Ən yüksək liqa'
                                  : unlocked
                                    ? 'Tamamlanıb'
                                    : `${tier.minRating} ELO tələb olunur`}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] font-extrabold text-emerald-100/85 tabular-nums">
                              {tier.maxRating
                                ? `${tier.minRating}–${tier.maxRating}`
                                : `${tier.minRating}+`}
                            </span>
                            {unlocked ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : !isCurrent ? (
                              <Lock className="w-3.5 h-3.5 text-slate-400" />
                            ) : null}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </motion.div>
              </div>
            )
          })()}

          {screen === 'settings' && (
            <motion.div
              key="settings"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3.5"
            >
              {/* Başlıq zolağı */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    aria-label={t('back_home')}
                    onClick={() => setScreen('home')}
                    className="w-9 h-9 rounded-xl bg-[#093629] hover:bg-[#0d4a38] border border-emerald-500/25 flex items-center justify-center text-amber-300 transition active:scale-95 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div>
                    <h2 className="text-lg font-black text-white leading-tight">
                      {t('settings')}
                    </h2>
                    <p className="text-[11px] text-emerald-200/65">
                      {t('settings_sub')}
                    </p>
                  </div>
                </div>
              </div>

              {/* 1. Səs və Toxunuş Hissiyyatı */}
              <div className="rounded-3xl bg-[#093629]/90 border border-emerald-500/25 p-4 shadow-lg space-y-3">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300/90">
                  {t('settings_audio_haptics')}
                </div>

                {/* Səs effektləri switch */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#041d15] border border-white/10">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border ${
                        soundEnabled
                          ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                          : 'bg-white/5 border-white/10 text-slate-400'
                      }`}
                    >
                      {soundEnabled ? (
                        <Volume2 className="w-4 h-4" />
                      ) : (
                        <VolumeX className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-white">
                        {t('sound_fx')}
                      </div>
                      <div className="text-[11px] text-emerald-200/65 truncate">
                        {t('sound_fx_sub')}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-label={t('sound_fx')}
                    aria-checked={soundEnabled}
                    onClick={toggleSound}
                    className={`relative w-12 h-7 rounded-full transition-colors duration-200 shrink-0 cursor-pointer border ${
                      soundEnabled
                        ? 'bg-emerald-500 border-emerald-300/60'
                        : 'bg-slate-700/80 border-white/15'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-md transition-transform duration-200 ${
                        soundEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Vibrasiya (Haptic) switch */}
                <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-[#041d15] border border-white/10">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl shrink-0 flex items-center justify-center border ${
                        hapticsEnabled
                          ? 'bg-amber-400/20 border-amber-400/40 text-amber-300'
                          : 'bg-white/5 border-white/10 text-slate-400'
                      }`}
                    >
                      <Smartphone className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold text-white">
                        {t('haptics_label')}
                      </div>
                      <div className="text-[11px] text-emerald-200/65 truncate">
                        {t('haptics_sub')}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={hapticsEnabled}
                    onClick={toggleHaptics}
                    className={`relative w-12 h-7 rounded-full transition-colors duration-200 shrink-0 cursor-pointer border ${
                      hapticsEnabled
                        ? 'bg-amber-400 border-amber-200/70'
                        : 'bg-slate-700/80 border-white/15'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white shadow-md transition-transform duration-200 ${
                        hapticsEnabled ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
              {/* 2. İnterfeys Dili və Masa Üslubu */}
              <div className="rounded-3xl bg-[#093629]/90 border border-emerald-500/25 p-4 shadow-lg space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300/90 flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5" />
                    {t('language')}
                  </span>
                  <span className="text-[11px] font-bold text-emerald-200/65">
                    {t('four_lang_support')}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {[
                    { code: 'az' as LanguageCode, native: 'Azərbaycan', tag: 'AZ' },
                    { code: 'en' as LanguageCode, native: 'English', tag: 'EN' },
                    { code: 'ru' as LanguageCode, native: 'Русский', tag: 'RU' },
                    { code: 'tr' as LanguageCode, native: 'Türkçe', tag: 'TR' },
                  ].map((item) => {
                    const active = language === item.code
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => setLanguage(item.code)}
                        className={`p-2.5 rounded-2xl border flex items-center justify-between transition cursor-pointer ${
                          active
                            ? 'bg-amber-400/15 border-amber-400 shadow-[0_4px_14px_rgba(251,191,36,0.16)]'
                            : 'bg-[#041d15] border-white/10 hover:border-emerald-400/35'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg text-[10px] font-black flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-amber-400 text-[#052219]'
                                : 'bg-white/10 text-emerald-200'
                            }`}
                          >
                            {item.tag}
                          </span>
                          <span
                            className={`text-xs font-extrabold truncate ${
                              active ? 'text-white' : 'text-emerald-100/80'
                            }`}
                          >
                            {item.native}
                          </span>
                        </div>
                        {active && (
                          <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                        )}
                      </button>
                    )
                  })}
                </div>

                {/* Aktiv Masa & Daş Qısa Keçidi */}
                <button
                  type="button"
                  onClick={() => setScreen('customize')}
                  className="w-full p-3 rounded-2xl bg-[#041d15] hover:bg-[#06261c] border border-white/10 flex items-center justify-between transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-sky-400/15 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                      <Palette className="w-4 h-4" />
                    </div>
                    <div className="text-left min-w-0">
                      <div className="text-xs font-extrabold text-white">
                        {t('table_tile_look')}
                      </div>
                      <div className="text-[11px] text-emerald-200/65 truncate">
                        {activeTable.name} •{' '}
                        {TILE_THEMES.find((x) => x.id === tileTheme)?.name ?? 'Fil Sümüyü'}
                      </div>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-300 shrink-0">
                    {t('change_btn')}
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </button>
              </div>

              {/* 3. Qaydalar və Hüquqi Məlumatlar */}
              <div className="rounded-3xl bg-[#093629]/90 border border-emerald-500/25 p-4 shadow-lg space-y-2.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300/90">
                  {t('legal_section_title')}
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setLegalModalTab('rules')}
                    className="w-full p-3 rounded-2xl bg-[#041d15] hover:bg-[#06261c] border border-white/10 flex items-center justify-between transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                        <BookOpen className="w-4 h-4" />
                      </div>
                      <div className="text-left min-w-0">
                        <div className="text-xs font-extrabold text-white">
                          {t('rules_card_title')}
                        </div>
                        <div className="text-[10px] text-emerald-200/65 truncate">
                          {t('rules_card_sub')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-200/60 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setLegalModalTab('privacy')}
                    className="w-full p-3 rounded-2xl bg-[#041d15] hover:bg-[#06261c] border border-white/10 flex items-center justify-between transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="text-left min-w-0">
                        <div className="text-xs font-extrabold text-white">
                          {t('privacy_card_title')}
                        </div>
                        <div className="text-[10px] text-emerald-200/65 truncate">
                          {t('privacy_card_sub')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-200/60 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setLegalModalTab('terms')}
                    className="w-full p-3 rounded-2xl bg-[#041d15] hover:bg-[#06261c] border border-white/10 flex items-center justify-between transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-purple-400/15 border border-purple-400/30 text-purple-300 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="text-left min-w-0">
                        <div className="text-xs font-extrabold text-white">
                          {t('terms_card_title')}
                        </div>
                        <div className="text-[10px] text-emerald-200/65 truncate">
                          {t('terms_card_sub')}
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-emerald-200/60 shrink-0" />
                  </button>
                </div>
              </div>

              {/* 4. Hesab və Təhlükəsizlik */}
              <div className="rounded-3xl bg-[#093629]/90 border border-emerald-500/25 p-4 shadow-lg space-y-2.5">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300/90">
                  {t('account_mgmt_title')}
                </div>

                <div className="p-3 rounded-2xl bg-[#041d15] border border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">
                        {user?.username}
                      </div>
                      <div className="text-[10px] text-emerald-200/65 truncate">
                        {user?.isGuest
                          ? t('guest_session_local')
                          : t('verified_online_account')}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-[10px] font-extrabold px-2.5 py-1 rounded-lg border ${
                      user?.isGuest
                        ? 'bg-amber-400/15 border-amber-400/35 text-amber-300'
                        : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                    }`}
                  >
                    {user?.isGuest ? t('guest_badge') : t('active_badge')}
                  </span>
                </div>

                {accountNotice && (
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-xs font-bold border ${
                      accountNotice.type === 'ok'
                        ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
                        : 'bg-rose-500/15 border-rose-400/45 text-rose-200'
                    }`}
                  >
                    {accountNotice.text}
                  </div>
                )}

                <div className="space-y-2">
                  {/* 1. İstifadəçi adı */}
                  <div className="rounded-2xl bg-[#041d15] border border-white/10 overflow-hidden">
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                          <User className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-emerald-200/70">
                            {t('username')}
                          </div>
                          <div className="text-xs font-extrabold text-white truncate">
                            {user?.username}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAccountEditor('username')}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-amber-400 hover:text-[#052219] text-amber-300 text-[11px] font-extrabold flex items-center gap-1 transition shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        {accountEditField === 'username' ? t('close_btn') : t('change_btn')}
                      </button>
                    </div>

                    {accountEditField === 'username' && (
                      <form
                        onSubmit={handleSaveAccountField}
                        className="px-3 pb-3 pt-1 border-t border-white/10 space-y-2"
                      >
                        <input
                          type="text"
                          required
                          minLength={3}
                          maxLength={24}
                          value={editUsernameVal}
                          onChange={(e) => setEditUsernameVal(e.target.value)}
                          placeholder="Yeni istifadəçi adı"
                          className="w-full rounded-xl bg-[#02120d] border border-emerald-500/35 px-3 py-2.5 text-xs font-bold text-white placeholder-emerald-400/40 focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="submit"
                          disabled={accountSaving}
                          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                        >
                          {accountSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          İstifadəçi adını yadda saxla
                        </button>
                      </form>
                    )}
                  </div>

                  {/* 2. Gmail / E-poçt */}
                  <div className="rounded-2xl bg-[#041d15] border border-white/10 overflow-hidden">
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-sky-400/15 border border-sky-400/30 text-sky-300 flex items-center justify-center shrink-0">
                          <Mail className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-emerald-200/70">
                            {t('gmail_email_label')}
                          </div>
                          <div className="text-xs font-extrabold text-white truncate">
                            {user?.isGuest
                              ? t('linked_guest_account')
                              : user?.email ?? t('not_set_label')}
                          </div>
                        </div>
                      </div>
                      {!user?.isGuest && (
                        <button
                          type="button"
                          onClick={() => openAccountEditor('email')}
                          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-amber-400 hover:text-[#052219] text-amber-300 text-[11px] font-extrabold flex items-center gap-1 transition shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          {accountEditField === 'email' ? t('close_btn') : t('change_btn')}
                        </button>
                      )}
                    </div>

                    {!user?.isGuest && accountEditField === 'email' && (
                      <form
                        onSubmit={handleSaveAccountField}
                        className="px-3 pb-3 pt-1 border-t border-white/10 space-y-2"
                      >
                        <input
                          type="email"
                          required
                          value={editEmailVal}
                          onChange={(e) => setEditEmailVal(e.target.value)}
                          placeholder="yeni.unvan@gmail.com"
                          className="w-full rounded-xl bg-[#02120d] border border-emerald-500/35 px-3 py-2.5 text-xs font-bold text-white placeholder-emerald-400/40 focus:outline-none focus:border-amber-400"
                        />
                        <button
                          type="submit"
                          disabled={accountSaving}
                          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                        >
                          {accountSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          Gmail ünvanını yenilə
                        </button>
                      </form>
                    )}
                  </div>

                  {/* 3. Şifrə / Parol */}
                  <div className="rounded-2xl bg-[#041d15] border border-white/10 overflow-hidden">
                    <div className="p-3 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-purple-400/15 border border-purple-400/30 text-purple-300 flex items-center justify-center shrink-0">
                          <KeyRound className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[11px] font-bold text-emerald-200/70">
                            {t('password')}
                          </div>
                          <div className="text-xs font-extrabold text-white tracking-widest">
                            {user?.isGuest ? t('not_set_label') : '••••••••'}
                          </div>
                        </div>
                      </div>
                      {!user?.isGuest && (
                        <button
                          type="button"
                          onClick={() => openAccountEditor('password')}
                          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-amber-400 hover:text-[#052219] text-amber-300 text-[11px] font-extrabold flex items-center gap-1 transition shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          {accountEditField === 'password' ? t('close_btn') : t('change_btn')}
                        </button>
                      )}
                    </div>

                    {!user?.isGuest && accountEditField === 'password' && (() => {
                      const hasPasswordProvider = Boolean(
                        auth.currentUser?.providerData.some((p) => p.providerId === 'password'),
                      )
                      return (
                        <form
                          onSubmit={handleSaveAccountField}
                          className="px-3 pb-3 pt-1 border-t border-white/10 space-y-2"
                        >
                          {!hasPasswordProvider && (
                            <p className="text-[11px] text-emerald-200/80 leading-relaxed">
                              Google hesabınıza şifrə əlavə edin — mövcud reytinq və qəpikləriniz qorunacaq, həm Google, həm də e-poçt/şifrə ilə daxil ola biləcəksiniz.
                            </p>
                          )}

                          {hasPasswordProvider && (
                            <div className="relative">
                              <input
                                type={showEditPass ? 'text' : 'password'}
                                required
                                value={editCurrentPassVal}
                                onChange={(e) => setEditCurrentPassVal(e.target.value)}
                                placeholder="Cari şifrə"
                                className="w-full rounded-xl bg-[#02120d] border border-emerald-500/35 pl-3 pr-9 py-2.5 text-xs font-bold text-white placeholder-emerald-400/40 focus:outline-none focus:border-amber-400"
                              />
                              <button
                                type="button"
                                onClick={() => setShowEditPass((v) => !v)}
                                className="absolute right-2.5 top-2.5 text-emerald-300/70 hover:text-amber-300 cursor-pointer"
                              >
                                {showEditPass ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            </div>
                          )}

                          <div className="relative">
                            <input
                              type={showEditPass ? 'text' : 'password'}
                              required
                              minLength={6}
                              value={editNewPassVal}
                              onChange={(e) => setEditNewPassVal(e.target.value)}
                              placeholder="Yeni şifrə (ən azı 6 simvol)"
                              className="w-full rounded-xl bg-[#02120d] border border-emerald-500/35 pl-3 pr-9 py-2.5 text-xs font-bold text-white placeholder-emerald-400/40 focus:outline-none focus:border-amber-400"
                            />
                            {!hasPasswordProvider && (
                              <button
                                type="button"
                                onClick={() => setShowEditPass((v) => !v)}
                                className="absolute right-2.5 top-2.5 text-emerald-300/70 hover:text-amber-300 cursor-pointer"
                              >
                                {showEditPass ? (
                                  <EyeOff className="w-4 h-4" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                            )}
                          </div>

                          <input
                            type={showEditPass ? 'text' : 'password'}
                            required
                            minLength={6}
                            value={editConfirmPassVal}
                            onChange={(e) => setEditConfirmPassVal(e.target.value)}
                            placeholder="Yeni şifrəni təkrarla"
                            className="w-full rounded-xl bg-[#02120d] border border-emerald-500/35 px-3 py-2.5 text-xs font-bold text-white placeholder-emerald-400/40 focus:outline-none focus:border-amber-400"
                          />

                          <button
                            type="submit"
                            disabled={accountSaving}
                            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                          >
                            {accountSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            {hasPasswordProvider ? 'Şifrəni yenilə' : 'Şifrə təyin et'}
                          </button>
                        </form>
                      )
                    })()}
                  </div>
                </div>

                {isAdminUser(user) && (
                  <button
                    type="button"
                    onClick={() => setAdminOpen(true)}
                    className="w-full p-3 rounded-2xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 flex items-center justify-between transition cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-amber-400 text-[#052219] flex items-center justify-center shrink-0">
                        <Crown className="w-4 h-4" />
                      </div>
                      <div className="text-left">
                        <div className="text-xs font-extrabold text-amber-200">
                          Şəxsi Admin Panel
                        </div>
                        <div className="text-[10px] text-amber-300/75">
                          Oyunçular və otaqlar üzərində nəzarət
                        </div>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-amber-300 shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void logout()}
                  className="w-full py-3 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-extrabold text-xs flex items-center justify-center gap-2 transition active:scale-[0.99] cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  {t('logout')}
                </button>
              </div>

              <div className="text-center text-[10px] font-bold text-emerald-200/45 pt-1">
                DOMINO PRO • Baku Edition • v2.4
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {user?.id && !user.isGuest && (
        <FriendProfileModal
          friend={selectedFriend}
          unreadCount={selectedFriend ? (unreadByFriend[selectedFriend.profile.id] ?? 0) : 0}
          currentUserId={user.id}
          onClose={() => setSelectedFriend(null)}
          onInviteToPlay={() => {
            if (selectedFriend) openFriendInviteModal(selectedFriend)
          }}
          onJoinRoomCode={async (code) => {
            if (!user?.id) return
            setSelectedFriend(null)
            setLobbyError(null)
            setLobbyBusy(true)
            const res = await joinRoomByCode(code, user.id, user.username)
            setLobbyBusy(false)
            if (res.error || !res.room) {
              setLobbyError(res.error ?? 'Otaq artıq aktiv deyil.')
              setLobbyFocusMode('private'); setPrivateLobbyTab('create')
              setScreen('online-lobby')
              return
            }
            setActiveRoomId(res.room.id)
            setScreen('online-game')
          }}
          onRemoveFriend={handleRemoveFriendship}
          onMessagesRead={(fid) =>
            setUnreadByFriend((prev) => ({ ...prev, [fid]: 0 }))
          }
        />
      )}

      <NotificationsModal
        open={notificationsOpen}
        incomingRequests={socialData.incoming}
        friends={socialData.friends}
        unreadByFriend={unreadByFriend}
        notifications={notificationsSubscribed ? notifications : []}
        onClose={() => setNotificationsOpen(false)}
        onAcceptFriendRequest={async (friendshipId, requesterId) => {
          await acceptFriendRequest(friendshipId)
          if (user && !user.isGuest && user.id) {
            void sendUserNotification(
              requesterId,
              user.id,
              user.username,
              'friend_accepted',
              'Dostluq qəbul edildi',
              `${user.username} dostluq təklifinizi qəbul etdi.`,
            )
            void loadSocialData()
          }
        }}
        onDeclineFriendRequest={async (friendshipId) => {
          await removeFriendship(friendshipId)
          void loadSocialData()
        }}
        onOpenFriendChat={(friend) => {
          setSelectedFriend(friend)
        }}
        onJoinGameInvite={async (roomCode, notificationId) => {
          await markNotificationRead(notificationId)
          setNotifications((prev) =>
            prev.map((n) =>
              n.id === notificationId ? { ...n, is_read: true } : n,
            ),
          )
          setNotificationsOpen(false)
          if (!user?.id) return
          const joined = await joinRoomByCode(
            roomCode,
            user.id,
            user.username ?? 'Oyunçu',
          )
          if (joined.room) {
            openInviteRoom(joined.room.id)
            setScreen('online-game')
          } else {
            setLobbyError(joined.error ?? 'Otaq artıq aktiv deyil.')
            setScreen('online-lobby')
          }
        }}
        onMarkNotificationRead={async (notificationId) => {
          await markNotificationRead(notificationId)
          setNotifications((prev) =>
            prev.map((n) =>
              n.id === notificationId ? { ...n, is_read: true } : n,
            ),
          )
        }}
        onMarkAllRead={async () => {
          if (!user?.id) return
          await markAllNotificationsRead(user.id)
          setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
        }}
        onDeleteNotification={async (notificationId) => {
          await deleteUserNotification(notificationId)
          setNotifications((prev) => prev.filter((n) => n.id !== notificationId))
        }}
      />

      {user && (
        <AvatarCustomizerModal
          open={customizerOpen}
          username={user.username}
          userId={user.id}
          isGuest={user.isGuest}
          rating={user.rating}
          coins={economy.coins}
          avatarId={(user.avatarId ?? 'classic-domino') as AvatarPresetId}
          avatarUrl={user.avatarUrl ?? null}
          frameId={(user.frameId ?? 'frame-starter') as ProfileFrameId}
          unlockedCosmetics={economy.unlockedCosmetics ?? []}
          onClose={() => setCustomizerOpen(false)}
          onSpendCoinsForItem={(itemId, price) =>
            useAppStore.getState().purchaseCosmetic(itemId, price)
          }
          onApplyAvatarPreset={(presetId) =>
            useAppStore.getState().setAvatarPreset(presetId)
          }
          onApplyCustomPhoto={(url) =>
            useAppStore.getState().setCustomAvatarUrl(url)
          }
          onApplyFrame={(fid) => useAppStore.getState().setProfileFrame(fid)}
        />
      )}

      {inviteTargetFriend && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setInviteTargetFriend(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#0b3e30] to-[#052219] border-2 border-amber-400/45 p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  {t('invite_modal_subtitle')}
                </div>
                <h3 className="text-base font-black text-white truncate">
                  {t('invite_modal_title', { name: inviteTargetFriend.profile.username })}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInviteTargetFriend(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-emerald-200/80">
                {t('select_variant')}
              </div>
              <div className="grid grid-cols-3 gap-2">
                {DOMINO_VARIANTS.map((v) => {
                  const active = inviteVariant === v.id
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setInviteVariant(v.id)}
                      className={`rounded-2xl p-2.5 border text-left transition cursor-pointer ${
                        active
                          ? 'bg-gradient-to-b from-amber-300 to-amber-500 border-amber-200 text-[#052219]'
                          : 'bg-[#041d15] border-white/10 text-emerald-100 hover:bg-[#072c21]'
                      }`}
                    >
                      <div className="text-xs font-black leading-tight">{v.shortTitle}</div>
                      <div className={`text-[10px] font-bold mt-0.5 ${active ? 'text-[#052219]/80' : 'text-emerald-200/65'}`}>
                        {v.id === 'telefon' ? '150' : '101'} {t('pts')}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[11px] font-black uppercase tracking-wider text-emerald-200/80">
                {t('game_modes')}
              </div>
              <div className="grid grid-cols-4 gap-2">
                {([
                  { id: '2p', max: 2 as const, team: false, label: t('mode_2p_short') },
                  { id: '3p', max: 3 as const, team: false, label: t('mode_3p_short') },
                  { id: '4p', max: 4 as const, team: false, label: t('mode_4p_short') },
                  { id: '2v2', max: 4 as const, team: true, label: t('mode_2v2_short') },
                ]).map((m) => {
                  const active =
                    inviteMaxPlayers === m.max &&
                    (m.max !== 4 || inviteIsTeam2v2 === m.team)
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setInviteMaxPlayers(m.max)
                        setInviteIsTeam2v2(m.team)
                      }}
                      className={`rounded-2xl py-2.5 px-2 border text-center text-[11px] font-black transition cursor-pointer ${
                        active
                          ? 'bg-gradient-to-b from-amber-300 to-amber-500 border-amber-200 text-[#052219]'
                          : 'bg-[#041d15] border-white/10 text-emerald-100 hover:bg-[#072c21]'
                      }`}
                    >
                      {m.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setInviteTurnSeconds((p) => (p === 15 ? 30 : 15))}
                className={`rounded-2xl px-3 py-2.5 border flex items-center justify-between text-[11px] font-extrabold cursor-pointer ${
                  inviteTurnSeconds === 15
                    ? 'bg-emerald-500/20 border-emerald-400/55 text-white'
                    : 'bg-[#041d15] border-white/10 text-emerald-100/80'
                }`}
              >
                <span>{t('fast_turn_15s')}</span>
                <span className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] font-black ${inviteTurnSeconds === 15 ? 'bg-amber-400 text-[#052219]' : 'bg-white/10 text-transparent'}`}>✓</span>
              </button>

              <button
                type="button"
                onClick={() => setInviteAssistMode((p) => !p)}
                className={`rounded-2xl px-3 py-2.5 border flex items-center justify-between text-[11px] font-extrabold cursor-pointer ${
                  inviteAssistMode
                    ? 'bg-emerald-500/20 border-emerald-400/55 text-white'
                    : 'bg-[#041d15] border-white/10 text-emerald-100/80'
                }`}
              >
                <span>{t('assist_mode_label')}</span>
                <span className={`w-4 h-4 rounded-md flex items-center justify-center text-[10px] font-black ${inviteAssistMode ? 'bg-amber-400 text-[#052219]' : 'bg-white/10 text-transparent'}`}>✓</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setInviteTargetFriend(null)}
                className="py-3 rounded-2xl bg-white/10 hover:bg-white/15 text-white text-xs font-extrabold cursor-pointer"
              >
                {t('cancel_btn')}
              </button>
              <button
                type="button"
                disabled={lobbyBusy}
                onClick={() => {
                  const targetId = inviteTargetFriend.profile.id
                  setInviteTargetFriend(null)
                  void handleCreatePrivateRoom(targetId, {
                    variant: inviteVariant,
                    maxPlayers: inviteMaxPlayers,
                    isTeam2v2: inviteIsTeam2v2,
                    turnDurationSec: inviteTurnSeconds,
                    assistMode: inviteAssistMode,
                  })
                }}
                className="py-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-[#052219] text-xs font-black flex items-center justify-center gap-1.5 shadow cursor-pointer disabled:opacity-60"
              >
                {lobbyBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t('send_invite_btn')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {legalModalTab && (
        <LegalModal
          initialTab={legalModalTab}
          onClose={() => setLegalModalTab(null)}
        />
      )}

      {adminOpen && isAdminUser(user) && (
        <AdminPanel onClose={() => setAdminOpen(false)} />
      )}

      <nav className="fixed bottom-0 inset-x-0 z-30 bg-[#03130e]/92 backdrop-blur-2xl border-t border-white/[0.08]">
        <div className="max-w-3xl mx-auto grid grid-cols-6 gap-1 px-1.5 py-1.5">
          {navItems.map((item) => {
            const Icon = item.icon
            const active =
              screen === item.id ||
              (item.id === 'home' &&
                (screen === 'online-lobby' || screen === 'domino-types'))
            const showQuestDot = item.id === 'quests' && getHasClaimableRewards()
            const unreadFriendsCount =
              item.id === 'friends'
                ? socialData.incoming.length +
                  Object.values(unreadByFriend).reduce((a, b) => a + b, 0)
                : 0

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => { if (item.id === 'home') setLaunchFlow(null); setScreen(item.id) }}
                className={`relative flex flex-col items-center justify-center py-1.5 px-1 rounded-xl transition-colors cursor-pointer ${
                  active
                    ? 'text-amber-300'
                    : 'text-emerald-100/50 hover:text-emerald-100'
                }`}
              >
                {active && (
                  <span className="absolute top-0 w-5 h-[2px] rounded-full bg-amber-400" />
                )}
                <div className="relative">
                  <Icon className="w-[18px] h-[18px]" />
                  {showQuestDot && (
                    <span className="absolute -top-0.5 -right-1 w-2 h-2 rounded-full bg-amber-300 ring-2 ring-[#03130e]" />
                  )}
                  {unreadFriendsCount > 0 && (
                    <span className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center shadow">
                      {unreadFriendsCount > 9 ? '9+' : unreadFriendsCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-extrabold mt-0.5 tracking-tight truncate max-w-full">
                  {item.label}
                </span>
              </button>
            )
          })}
        </div>
      </nav>

                    <LuxuryPreviewModal
        item={_luxPreviewItem}
        onClose={() => _setLuxPreviewItem(null)}
      />
</div>
  )
}

export default App
