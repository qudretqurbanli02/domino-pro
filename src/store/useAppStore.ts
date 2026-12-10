import { create } from 'zustand'
import i18n from 'i18next'
import { supabase } from '../lib/supabase'
import { updateExtraPlayerStats } from '../utils/playerRanks'
import type {
  AvatarPresetId,
  ProfileFrameId,
} from '../utils/avatarCatalog'
import type {
  BotDifficultyId,
  DominoVariantId,
  LanguageCode,
  ScreenId,
  TableThemeId,
  TileThemeId,
} from '../types/domino'

export interface UserProfile {
  id?: string
  username: string
  email?: string
  isGuest: boolean
  rating: number
  wins: number
  losses: number
  streak: number
  avatarId?: AvatarPresetId
  avatarUrl?: string | null
  frameId?: ProfileFrameId
}

interface AuthResult {
  error: string | null
}

export interface QuestProgressItem {
  id: string
  period: 'daily' | 'weekly'
  title: string
  desc: string
  target: number
  progress: number
  rewardCoins: number
  claimed: boolean
}

export interface EconomyState {
  coins: number
  doubleCoinsActive: boolean
  spinTickets: number
  lastFreeSpinAt: number
  lastFreeChestAt: number
  dailyStreakDay: number
  lastDailyClaimDate: string
  dailyDateKey: string
  weeklyKey: string
  dailyBonusClaimed: boolean
  dailyVariantsPlayed: string[]
  weeklyVariantsWon: string[]
  quests: QuestProgressItem[]
  unlockedTables: string[]
  unlockedTiles: string[]
  unlockedCosmetics: string[]
}

function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10)
}

function getCurrentWeekKey(): string {
  const now = new Date()
  const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1))
  const days = Math.floor((now.getTime() - start.getTime()) / 86400000)
  const week = Math.ceil((days + start.getUTCDay() + 1) / 7)
  return `${now.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

function buildDefaultQuests(): QuestProgressItem[] {
  return [
    {
      id: 'daily-play-1',
      period: 'daily',
      title: 'İlk İsinmə',
      desc: 'İstənilən rejimdə 1 oyun tamamla',
      target: 1,
      progress: 0,
      rewardCoins: 15,
      claimed: false,
    },
    {
      id: 'daily-win-2',
      period: 'daily',
      title: 'Qələbə Dadı',
      desc: 'Gün ərzində 2 oyun qazan',
      target: 2,
      progress: 0,
      rewardCoins: 35,
      claimed: false,
    },
    {
      id: 'daily-variants-2',
      period: 'daily',
      title: 'Növ Kəşfiyyatı',
      desc: '2 fərqli domino növündə oyna',
      target: 2,
      progress: 0,
      rewardCoins: 25,
      claimed: false,
    },
    {
      id: 'daily-hard-win',
      period: 'daily',
      title: 'Ağıllı Rəqib',
      desc: 'Çətin/Çox Çətin bota və ya onlayn rəqibə qalib gəl',
      target: 1,
      progress: 0,
      rewardCoins: 50,
      claimed: false,
    },
    {
      id: 'weekly-wins-15',
      period: 'weekly',
      title: 'Həftənin Çempionu',
      desc: 'Həftə ərzində 15 qələbə qazan',
      target: 15,
      progress: 0,
      rewardCoins: 220,
      claimed: false,
    },
    {
      id: 'weekly-online-5',
      period: 'weekly',
      title: 'Canlı Arena',
      desc: 'Onlayn otaqda 5 qələbə qazan',
      target: 5,
      progress: 0,
      rewardCoins: 300,
      claimed: false,
    },
    {
      id: 'weekly-variants-3',
      period: 'weekly',
      title: 'Növ Ustası',
      desc: '3 fərqli domino növündə qələbə qazan',
      target: 3,
      progress: 0,
      rewardCoins: 180,
      claimed: false,
    },
    {
      id: 'weekly-streak-4',
      period: 'weekly',
      title: 'Seriya Rekordu',
      desc: 'Ardıcıl 4 qələbə seriyası yığ',
      target: 4,
      progress: 0,
      rewardCoins: 250,
      claimed: false,
    },
  ]
}

function createInitialEconomy(): EconomyState {
  return {
    coins: 150,
    doubleCoinsActive: false,
    spinTickets: 0,
    lastFreeSpinAt: 0,
    lastFreeChestAt: 0,
    dailyStreakDay: 1,
    lastDailyClaimDate: '',
    dailyDateKey: getTodayDateKey(),
    weeklyKey: getCurrentWeekKey(),
    dailyBonusClaimed: false,
    dailyVariantsPlayed: [],
    weeklyVariantsWon: [],
    quests: hydrateTaskList(buildDefaultQuests()),
    unlockedTables: [],
    unlockedTiles: [],
    unlockedCosmetics: [],
  }
}

function loadEconomyStorage(userId?: string): EconomyState {
  const base = createInitialEconomy()
  if (typeof window === 'undefined') return base
  const key = `domino_economy_v1_${userId || 'guest'}`
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return base
    const parsed = JSON.parse(raw) as Partial<EconomyState>
    const today = getTodayDateKey()
    const week = getCurrentWeekKey()
    const defaultQuests = buildDefaultQuests()

    const mergedQuests = defaultQuests.map((dq) => {
      const saved = parsed.quests?.find((sq) => sq.id === dq.id)
      if (!saved) return dq
      if (dq.period === 'daily' && parsed.dailyDateKey !== today) return dq
      if (dq.period === 'weekly' && parsed.weeklyKey !== week) return dq
      return {
        ...dq,
        progress: Math.min(dq.target, saved.progress ?? 0),
        claimed: Boolean(saved.claimed),
      }
    })

    return {
      ...base,
      ...parsed,
      dailyDateKey: today,
      weeklyKey: week,
      dailyBonusClaimed: parsed.dailyDateKey === today ? Boolean(parsed.dailyBonusClaimed) : false,
      dailyVariantsPlayed: parsed.dailyDateKey === today ? (parsed.dailyVariantsPlayed ?? []) : [],
      weeklyVariantsWon: parsed.weeklyKey === week ? (parsed.weeklyVariantsWon ?? []) : [],
      quests: mergedQuests,
      unlockedTables: Array.isArray(parsed.unlockedTables) ? parsed.unlockedTables : [],
      unlockedTiles: Array.isArray(parsed.unlockedTiles) ? parsed.unlockedTiles : [],
      unlockedCosmetics: Array.isArray(parsed.unlockedCosmetics) ? parsed.unlockedCosmetics.map(String) : [],
    }
  } catch {
    return base
  }
}

function saveEconomyStorage(econ: EconomyState, userId?: string): void {
  if (typeof window === 'undefined') return
  const key = `domino_economy_v1_${userId || 'guest'}`
  try {
    window.localStorage.setItem(key, JSON.stringify(econ))
  } catch {
    // ignore storage quota error
  }
}

interface AppState {
  economy: EconomyState
  isAdmin: boolean
  setIsAdmin: (active: boolean) => void
  adminPrivileges: AdminPrivileges
  updateAdminPrivileges: (patch: Partial<AdminPrivileges>) => void
  adminAdjustCoins: (delta: number) => void
  adminSetCoins: (amount: number) => void
  adminAdjustRating: (delta: number) => void
  adminSetRating: (value: number) => void
  adminUnlockAllItems: () => void
  adminResetStats: () => void
  getHasClaimableRewards: () => boolean
  claimDailyLogin: () => { ok: boolean; reward: number }
  claimFreeChest: () => { ok: boolean; reward: number }
  claimQuestReward: (questId: string) => { ok: boolean; reward: number }
  claimDailyMasterBonus: () => { ok: boolean; reward: number }
  spinLuckyWheel: () => {
    ok: boolean
    sectorIndex: number
    label: string
    rewardCoins: number
    isDoubleBoost?: boolean
  }
  unlockShopItem: (
    kind: 'table' | 'tile',
    itemId: string,
    price: number
  ) => { ok: boolean; error?: string }
  screen: ScreenId
  language: LanguageCode
  user: UserProfile | null
  tileTheme: TileThemeId
  tableTheme: TableThemeId
  botDifficulty: BotDifficultyId
  botPlayerCount: 2 | 3 | 4
  botTeam2v2: boolean
  botFastTurn: boolean
  botHintMode: boolean
  dominoVariant: DominoVariantId
  soundEnabled: boolean
  activeRoomId: string | null

  initAuth: () => Promise<void>
  setScreen: (screen: ScreenId) => void
  setActiveRoomId: (roomId: string | null) => void
  setLanguage: (lang: LanguageCode) => void
  setAvatarPreset: (presetId: AvatarPresetId) => void
  setCustomAvatarUrl: (url: string | null) => void
  setProfileFrame: (frameId: ProfileFrameId) => void
  purchaseCosmetic: (itemId: string, price: number) => boolean
  loginAsGuest: () => void
  loginWithEmail: (email: string, password: string) => Promise<AuthResult>
  registerWithEmail: (
    username: string,
    email: string,
    password: string,
  ) => Promise<AuthResult>
  logout: () => Promise<void>
  setTileTheme: (theme: TileThemeId) => void
  setTableTheme: (theme: TableThemeId) => void
  setBotDifficulty: (diff: BotDifficultyId) => void
  setBotPlayerCount: (count: 2 | 3 | 4) => void
  setBotTeam2v2: (team2v2: boolean) => void
  setBotFastTurn: (fast: boolean) => void
  setBotHintMode: (hint: boolean) => void
  setDominoVariant: (variant: DominoVariantId) => void
  toggleSound: () => void
  recordMatchResult: (won: boolean) => Promise<void>
  updateUsername: (newUsername: string) => Promise<AuthResult>
  updateEmail: (newEmail: string) => Promise<{ error: string | null; message?: string }>
  updatePassword: (currentPassword: string, newPassword: string) => Promise<AuthResult>
}

function mapAuthError(rawMessage: string): string {
  const msg = rawMessage.toLowerCase()
  if (msg.includes('invalid login credentials')) {
    return 'E-poçt ünvanı və ya şifrə yanlışdır.'
  }
  if (msg.includes('email not confirmed')) {
    return 'Supabase-də "Confirm email" ayarını söndürün.'
  }
  if (msg.includes('user already registered')) {
    return 'Bu e-poçt ünvanı artıq qeydiyyatdan keçib.'
  }
  if (msg.includes('rate limit')) {
    return 'Çox sayda cəhd edildi. Bir neçə dəqiqə sonra yenidən yoxlayın.'
  }
  if (msg.includes('different from the old password')) {
    return 'Yeni şifrə əvvəlki şifrədən fərqli olmalıdır.'
  }
  if (msg.includes('password should be at least')) {
    return 'Şifrə ən azı 6 simvoldan ibarət olmalıdır.'
  }
  return rawMessage
}

async function syncProfileCoinsSafe(userId: string, coins: number) {
  if (!supabase) return
  const { error } = await supabase
    .from('profiles')
    .update({ coins, updated_at: new Date().toISOString() })
    .eq('id', userId)
  if (error) {
    // Fallback if coins column is not yet created in Supabase profiles
    await supabase
      .from('profiles')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', userId)
  }
}

export async function touchPlayerLastSeen(userId?: string, isGuest?: boolean) {
  if (!supabase || !userId || isGuest) return
  const nowIso = new Date().toISOString()
  const { error } = await supabase
    .from('profiles')
    .update({ last_seen_at: nowIso, updated_at: nowIso })
    .eq('id', userId)
  if (error) {
    await supabase
      .from('profiles')
      .update({ updated_at: nowIso })
      .eq('id', userId)
  }
}

async function syncProfileFields(
  userId: string,
  fields: Record<string, unknown>,
) {
  if (!supabase) return
  await supabase
    .from('profiles')
    .update({
      ...fields,
      updated_at: new Date().toISOString(),
    })
    .eq('id', userId)
}

async function loadOrCreateProfile(
  userId: string,
  email?: string,
  preferredUsername?: string,
) {
  if (!supabase) return null

  const { data: existing } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  if (existing) return existing

  const fallbackName =
    preferredUsername?.trim() ||
    `${(email ?? 'player').split('@')[0]}_${userId.slice(0, 4)}`

  const { data: created } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        username: fallbackName,
        email: email ?? null,
      },
      { onConflict: 'id' },
    )
    .select('*')
    .maybeSingle()

  return created
}

const LIVE_MATCH_STORAGE_KEY = 'domino_live_match_v2'
const GUEST_USER_STORAGE_KEY = 'domino_guest_user'
const MAX_ROOM_IDLE_MS = 5 * 60 * 1000

interface StoredMatchSession {
  roomId: string
  userId: string
  timestamp: number
}

function saveActiveRoomStorage(roomId: string | null, userId?: string) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem('domino_active_room_id')
    if (roomId && userId) {
      const payload: StoredMatchSession = {
        roomId,
        userId,
        timestamp: Date.now(),
      }
      window.sessionStorage.setItem(LIVE_MATCH_STORAGE_KEY, JSON.stringify(payload))
    } else {
      window.sessionStorage.removeItem(LIVE_MATCH_STORAGE_KEY); window.localStorage.removeItem(LIVE_MATCH_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

function readActiveRoomStorage(expectedUserId?: string): string | null {
  if (typeof window === 'undefined') return null
  try {
    window.localStorage.removeItem('domino_active_room_id')
    const raw = window.sessionStorage.getItem(LIVE_MATCH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredMatchSession
    if (
      !parsed ||
      !parsed.roomId ||
      !parsed.userId ||
      (expectedUserId && parsed.userId !== expectedUserId) ||
      Date.now() - Number(parsed.timestamp || 0) > MAX_ROOM_IDLE_MS
    ) {
      window.sessionStorage.removeItem(LIVE_MATCH_STORAGE_KEY); window.localStorage.removeItem(LIVE_MATCH_STORAGE_KEY)
      return null
    }
    return parsed.roomId
  } catch {
    window.sessionStorage.removeItem(LIVE_MATCH_STORAGE_KEY); window.localStorage.removeItem(LIVE_MATCH_STORAGE_KEY)
    return null
  }
}

function saveGuestUserStorage(user: UserProfile | null) {
  if (typeof window === 'undefined') return
  try {
    if (user && user.isGuest) {
      window.localStorage.setItem(GUEST_USER_STORAGE_KEY, JSON.stringify(user))
    } else {
      window.localStorage.removeItem(GUEST_USER_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

function readGuestUserStorage(): UserProfile | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(GUEST_USER_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as UserProfile
    if (parsed && parsed.isGuest && parsed.username) {
      if (!parsed.id) {
        parsed.id = `guest_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
      }
      return parsed
    }
    return null
  } catch {
    return null
  }
}

async function checkRestorableRoomId(userId?: string): Promise<string | null> {
  if (!userId) return null

  const savedRoomId = readActiveRoomStorage(userId)
  if (!savedRoomId) return null
  if (!supabase) return savedRoomId

  const { data: roomRow } = await supabase
    .from('game_rooms')
    .select('*')
    .eq('id', savedRoomId)
    .maybeSingle()

  const gs = roomRow?.game_state as {
    closedByOpponent?: boolean
    matchOver?: boolean
  } | null

  const updatedMs = roomRow?.updated_at
    ? new Date(roomRow.updated_at as string).getTime()
    : 0
  const isFresh = updatedMs > 0 && Date.now() - updatedMs < MAX_ROOM_IDLE_MS

  if (
    roomRow &&
    roomRow.status !== 'finished' &&
    !gs?.closedByOpponent &&
    !gs?.matchOver &&
    isFresh &&
    (roomRow.host_id === userId || roomRow.guest_id === userId)
  ) {
    saveActiveRoomStorage(roomRow.id as string, userId)
    return roomRow.id as string
  }

  saveActiveRoomStorage(null)
  return null
}

const BOT_MATCH_STORAGE_KEY = 'domino_bot_match_v1'
const MAX_BOT_IDLE_MS = 30 * 60 * 1000

interface StoredBotMeta {
  savedAt: number
  dominoVariant: DominoVariantId
  botDifficulty: BotDifficultyId
  botPlayerCount: 2 | 3 | 4
  botTeam2v2: boolean
  botFastTurn: boolean
  botHintMode: boolean
  matchOver?: boolean
}

function readRestorableBotMatch(): StoredBotMeta | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(BOT_MATCH_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredBotMeta
    if (
      !parsed ||
      parsed.matchOver ||
      Date.now() - Number(parsed.savedAt || 0) > MAX_BOT_IDLE_MS
    ) {
      window.sessionStorage.removeItem(BOT_MATCH_STORAGE_KEY); window.localStorage.removeItem(BOT_MATCH_STORAGE_KEY)
      return null
    }
    return parsed
  } catch {
    window.sessionStorage.removeItem(BOT_MATCH_STORAGE_KEY); window.localStorage.removeItem(BOT_MATCH_STORAGE_KEY)
    return null
  }
}

function clearBotMatchStorage() {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(BOT_MATCH_STORAGE_KEY); window.localStorage.removeItem(BOT_MATCH_STORAGE_KEY)
  } catch {
    // ignore storage errors
  }
}


export interface AdminPrivileges {
  godModeOverlay: boolean
  xrayOpponentTiles: boolean
  showFullLeaderboardNames: boolean
  globalAnnouncement: string
}

const ADMIN_PRIVILEGES_KEY = 'domino_pro_admin_privileges_v1'
const ADMIN_SESSION_KEY = 'domino_pro_is_admin_v1'

export const DEFAULT_ADMIN_PRIVILEGES: AdminPrivileges = {
  godModeOverlay: true,
  xrayOpponentTiles: true,
  showFullLeaderboardNames: true,
  globalAnnouncement: '',
}

export function formatLeaderboardName(rawName: string, isAdminViewer: boolean): string {
  const clean = (rawName || 'Oyunçu').trim()
  if (isAdminViewer) return clean
  if (clean.length <= 2) return clean[0] + '*'
  if (clean.length <= 4) return clean.slice(0, 1) + '**' + clean.slice(-1)
  return clean.slice(0, 2) + '***' + clean.slice(-1)
}

const STRICT_ADMIN_EMAIL = 'qudretqurbanli02@gmail.com'

function isStrictAdminAccount(
  user: { email?: string; isGuest?: boolean } | null | undefined,
): boolean {
  if (!user || user.isGuest || !user.email) return false
  return user.email.trim().toLowerCase() === STRICT_ADMIN_EMAIL
}

function saveAdminSessionFlag(active: boolean) {
  try {
    if (active) window.localStorage.setItem(ADMIN_SESSION_KEY, '1')
    else window.localStorage.removeItem(ADMIN_SESSION_KEY)
  } catch {}
}

function loadAdminPrivilegesStorage(): AdminPrivileges {
  try {
    const raw = window.localStorage.getItem(ADMIN_PRIVILEGES_KEY)
    if (!raw) return { ...DEFAULT_ADMIN_PRIVILEGES }
    const parsed = JSON.parse(raw) as Partial<AdminPrivileges>
    return {
      godModeOverlay: parsed.godModeOverlay ?? DEFAULT_ADMIN_PRIVILEGES.godModeOverlay,
      xrayOpponentTiles: parsed.xrayOpponentTiles ?? DEFAULT_ADMIN_PRIVILEGES.xrayOpponentTiles,
      showFullLeaderboardNames:
        parsed.showFullLeaderboardNames ?? DEFAULT_ADMIN_PRIVILEGES.showFullLeaderboardNames,
      globalAnnouncement:
        typeof parsed.globalAnnouncement === 'string' ? parsed.globalAnnouncement : '',
    }
  } catch {
    return { ...DEFAULT_ADMIN_PRIVILEGES }
  }
}

function saveAdminPrivilegesStorage(privs: AdminPrivileges) {
  try {
    window.localStorage.setItem(ADMIN_PRIVILEGES_KEY, JSON.stringify(privs))
  } catch {}
}


const TASK_PERSIST_STORAGE_KEY = 'domino_pro_tasks_persist_v1'

export interface PersistedTaskRecord {
  dateKey: string
  claimedIds: string[]
  completedIds: string[]
  progressMap: Record<string, number>
}

function getTodayTaskDateKey(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function loadPersistedTasks(): PersistedTaskRecord {
  const today = getTodayTaskDateKey()
  try {
    const raw = window.localStorage.getItem(TASK_PERSIST_STORAGE_KEY)
    if (!raw) {
      return { dateKey: today, claimedIds: [], completedIds: [], progressMap: {} }
    }
    const parsed = JSON.parse(raw) as Partial<PersistedTaskRecord>
    if (parsed.dateKey && parsed.dateKey !== today) {
      const fresh: PersistedTaskRecord = {
        dateKey: today,
        claimedIds: [],
        completedIds: [],
        progressMap: {},
      }
      window.localStorage.setItem(TASK_PERSIST_STORAGE_KEY, JSON.stringify(fresh))
      return fresh
    }
    return {
      dateKey: today,
      claimedIds: Array.isArray(parsed.claimedIds) ? parsed.claimedIds.map(String) : [],
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds.map(String) : [],
      progressMap:
        parsed.progressMap && typeof parsed.progressMap === 'object'
          ? (parsed.progressMap as Record<string, number>)
          : {},
    }
  } catch {
    return { dateKey: today, claimedIds: [], completedIds: [], progressMap: {} }
  }
}

export function savePersistedTasks(patch: Partial<PersistedTaskRecord>): PersistedTaskRecord {
  const current = loadPersistedTasks()
  const next: PersistedTaskRecord = {
    dateKey: getTodayTaskDateKey(),
    claimedIds: patch.claimedIds
      ? Array.from(new Set(patch.claimedIds.map(String)))
      : current.claimedIds,
    completedIds: patch.completedIds
      ? Array.from(new Set(patch.completedIds.map(String)))
      : current.completedIds,
    progressMap: patch.progressMap
      ? { ...current.progressMap, ...patch.progressMap }
      : current.progressMap,
  }
  try {
    window.localStorage.setItem(TASK_PERSIST_STORAGE_KEY, JSON.stringify(next))
  } catch {}
  return next
}

export function hydrateTaskList<T extends { id: string | number }>(list: T[]): T[] {
  const saved = loadPersistedTasks()
  const claimedSet = new Set(saved.claimedIds)
  const completedSet = new Set(saved.completedIds)
  return list.map((item) => {
    const id = String(item.id)
    const isClaimed = claimedSet.has(id)
    const isCompleted = completedSet.has(id) || isClaimed
    const savedProg = saved.progressMap[id]
    const next: Record<string, unknown> = { ...item }
    if ('claimed' in item || isClaimed) {
      next.claimed = Boolean((item as Record<string, unknown>).claimed) || isClaimed
    }
    if ('completed' in item || isCompleted) {
      next.completed = Boolean((item as Record<string, unknown>).completed) || isCompleted
    }
    if ('isClaimed' in item || isClaimed) {
      next.isClaimed = Boolean((item as Record<string, unknown>).isClaimed) || isClaimed
    }
    if ('isCompleted' in item || isCompleted) {
      next.isCompleted = Boolean((item as Record<string, unknown>).isCompleted) || isCompleted
    }
    if (typeof savedProg === 'number' && 'progress' in item) {
      next.progress = Math.max(Number((item as Record<string, unknown>).progress ?? 0), savedProg)
    }
    return next as T
  })
}

export function persistTaskListSnapshot<T extends { id: string | number }>(list: T[]): void {
  const claimedIds: string[] = []
  const completedIds: string[] = []
  const progressMap: Record<string, number> = {}
  for (const item of list) {
    const id = String(item.id)
    const rec = item as Record<string, unknown>
    if (rec.claimed === true || rec.isClaimed === true) {
      claimedIds.push(id)
      completedIds.push(id)
    }
    if (rec.completed === true || rec.isCompleted === true) {
      completedIds.push(id)
    }
    if (typeof rec.progress === 'number') {
      progressMap[id] = rec.progress
    }
  }
  savePersistedTasks({ claimedIds, completedIds, progressMap })
}


const DOMINO_FULL_PROGRESS_KEY = 'domino_pro_full_progress_v3'
const DOMINO_COMPONENT_KV_KEY = 'domino_pro_component_kv_v3'

export function getLocalCalendarDateKey(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function readComponentKv(): Record<string, unknown> {
  try {
    const raw = window.localStorage.getItem(DOMINO_COMPONENT_KV_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

export function loadPersistedComponentState<T>(key: string, fallback: T): T {
  const store = readComponentKv()
  if (!(key in store)) return fallback
  const val = store[key]
  return val === undefined || val === null ? fallback : (val as T)
}

export function savePersistedComponentState<T>(key: string, value: T): void {
  try {
    const store = readComponentKv()
    store[key] = value
    window.localStorage.setItem(DOMINO_COMPONENT_KV_KEY, JSON.stringify(store))
  } catch {}
}

function loadFullProgressSnapshot(): Record<string, unknown> | null {
  try {
    const raw = window.localStorage.getItem(DOMINO_FULL_PROGRESS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null
  } catch {
    return null
  }
}

function saveFullProgressSnapshot(state: unknown): void {
  try {
    const s = state as Record<string, unknown>
    if (!s || typeof s !== 'object') return
    const snapshot: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(s)) {
      if (typeof v === 'function') continue
      if (k === 'screen' || k === 'activeModal' || k === 'toast') continue
      snapshot[k] = v
    }
    window.localStorage.setItem(DOMINO_FULL_PROGRESS_KEY, JSON.stringify(snapshot))
  } catch {}
}


const CHECKIN_LOCK_DATE_KEY = 'domino_pro_checkin_lock_date_v4'
const CHECKIN_LOCK_DAY_KEY = 'domino_pro_checkin_lock_day_v4'

export function getCheckInDateKey(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isDailyCheckInClaimedToday(): boolean {
  try {
    return window.localStorage.getItem(CHECKIN_LOCK_DATE_KEY) === getCheckInDateKey()
  } catch {
    return false
  }
}

export function tryAcquireDailyCheckInLock(dayNumber?: number): boolean {
  const today = getCheckInDateKey()
  try {
    if (window.localStorage.getItem(CHECKIN_LOCK_DATE_KEY) === today) {
      return false
    }
    window.localStorage.setItem(CHECKIN_LOCK_DATE_KEY, today)
    if (typeof dayNumber === 'number' && !Number.isNaN(dayNumber) && dayNumber >= 1) {
      window.localStorage.setItem(CHECKIN_LOCK_DAY_KEY, String(Math.min(7, Math.round(dayNumber))))
    }
    return true
  } catch {
    return true
  }
}

export function getLockedCheckInDisplayDay(fallbackDay: number): number {
  const safeFallback = Number.isNaN(fallbackDay) ? 1 : Math.max(1, Math.min(7, Math.round(fallbackDay)))
  try {
    if (window.localStorage.getItem(CHECKIN_LOCK_DATE_KEY) === getCheckInDateKey()) {
      const savedDay = Number(window.localStorage.getItem(CHECKIN_LOCK_DAY_KEY))
      if (!Number.isNaN(savedDay) && savedDay >= 1 && savedDay <= 7) {
        return savedDay
      }
      return Math.max(1, Math.min(7, safeFallback - 1))
    }
  } catch {}
  return safeFallback
}

// Repair accidental same-day double-claim ([1, 2]) if saved in localStorage earlier today
try {
  const _todayKey = getCheckInDateKey()
  for (const _kvKey of ['domino_pro_component_kv_v3', 'domino_pro_component_kv_v4']) {
    const _rawKv = window.localStorage.getItem(_kvKey)
    if (!_rawKv) continue
    const _kv = JSON.parse(_rawKv) as Record<string, unknown>
    let _dirty = false
    for (const [_k, _v] of Object.entries(_kv)) {
      if (Array.isArray(_v) && _v.length === 2 && _v[0] === 1 && _v[1] === 2) {
        _kv[_k] = [1]
        _dirty = true
      }
      if (typeof _v === 'number' && _v === 2 && /(loginDay|streakDay|checkInDay|currentDay)/i.test(_k)) {
        _kv[_k] = 1
        _dirty = true
      }
    }
    if (_dirty) {
      window.localStorage.setItem(_kvKey, JSON.stringify(_kv))
      window.localStorage.setItem(CHECKIN_LOCK_DATE_KEY, _todayKey)
      window.localStorage.setItem(CHECKIN_LOCK_DAY_KEY, '1')
    }
  }
} catch {}

export const useAppStore = create<AppState>((set, get) => ({
  economy: loadEconomyStorage(),
  isAdmin: false,
  setIsAdmin: (active) => {
    const allowed = active && isStrictAdminAccount(get().user)
    saveAdminSessionFlag(allowed)
    set({ isAdmin: allowed })
  },
  adminPrivileges: loadAdminPrivilegesStorage(),
  updateAdminPrivileges: (patch) =>
    set((state) => {
      if (!state.user || !isStrictAdminAccount(state.user)) return state
      const next: AdminPrivileges = { ...state.adminPrivileges, ...patch }
      saveAdminPrivilegesStorage(next)
      return { adminPrivileges: next }
    }),
  adminAdjustCoins: (delta) =>
    set((state) => {
      if (!state.user || !isStrictAdminAccount(state.user)) return state
      const nextCoins = Math.max(0, Math.round(state.economy.coins + delta))
      const nextEcon = { ...state.economy, coins: nextCoins }
      saveEconomyStorage(nextEcon)
      if (state.user?.id && !state.user.isGuest) {
        void syncProfileCoinsSafe(state.user.id, nextCoins)
      }
      return { economy: nextEcon }
    }),
  adminSetCoins: (amount) =>
    set((state) => {
      if (!state.user || !isStrictAdminAccount(state.user)) return state
      const nextCoins = Math.max(0, Math.round(amount))
      const nextEcon = { ...state.economy, coins: nextCoins }
      saveEconomyStorage(nextEcon)
      if (state.user?.id && !state.user.isGuest) {
        void syncProfileCoinsSafe(state.user.id, nextCoins)
      }
      return { economy: nextEcon }
    }),
  adminAdjustRating: (delta) =>
    set((state) => {
      if (!state.user || !isStrictAdminAccount(state.user)) return state
      const nextRating = Math.max(100, Math.round(state.user.rating + delta))
      const nextUser = { ...state.user, rating: nextRating }
      if (state.user.isGuest) window.localStorage.setItem(GUEST_USER_STORAGE_KEY, JSON.stringify(nextUser))
      else if (state.user.id) void syncProfileFields(state.user.id, { rating: nextRating })
      return { user: nextUser }
    }),
  adminSetRating: (value) =>
    set((state) => {
      if (!state.user || !isStrictAdminAccount(state.user)) return state
      const nextRating = Math.max(100, Math.round(value))
      const nextUser = { ...state.user, rating: nextRating }
      if (state.user.isGuest) window.localStorage.setItem(GUEST_USER_STORAGE_KEY, JSON.stringify(nextUser))
      else if (state.user.id) void syncProfileFields(state.user.id, { rating: nextRating })
      return { user: nextUser }
    }),
  adminUnlockAllItems: () =>
    set((state) => {
      if (!state.user || !isStrictAdminAccount(state.user)) return state
      const nextEcon: EconomyState = {
        ...state.economy,
        unlockedTables: [
          'classic-green',
          'royal-blue',
          'mahogany-wood',
          'obsidian-gold',
          'pearl-marble',
          'crimson-velvet',
          'emerald-diamond',
          'cyber-neon',
        ],
        unlockedTiles: [
          'ivory-classic',
          'midnight-obsidian',
          'royal-gold',
          'jade-emerald',
          'ruby-crimson',
          'sapphire-ice',
          'cyber-holo',
        ],
      }
      saveEconomyStorage(nextEcon)
      return { economy: nextEcon }
    }),
  adminResetStats: () =>
    set((state) => {
      if (!state.user || !isStrictAdminAccount(state.user)) return state
      const nextUser = { ...state.user, rating: 1000, wins: 0, losses: 0, streak: 0 }
      if (state.user.isGuest) window.localStorage.setItem(GUEST_USER_STORAGE_KEY, JSON.stringify(nextUser))
      else if (state.user.id) {
        void syncProfileFields(state.user.id, { rating: 1000, wins: 0, losses: 0, streak: 0 })
      }
      return { user: nextUser }
    }),

  getHasClaimableRewards: () => {
    const econ = get().economy
    const now = Date.now()
    const today = getTodayDateKey()
    if (econ.lastDailyClaimDate !== today) return true
    if (now - econ.lastFreeChestAt >= 4 * 60 * 60 * 1000) return true
    if (now - econ.lastFreeSpinAt >= 24 * 60 * 60 * 1000 || econ.spinTickets > 0) return true
    if (econ.quests.some((q) => q.progress >= q.target && !q.claimed)) return true
    const dailyQuests = econ.quests.filter((q) => q.period === 'daily')
    if (
      dailyQuests.length > 0 &&
      dailyQuests.every((q) => q.progress >= q.target) &&
      !econ.dailyBonusClaimed
    ) {
      return true
    }
    return false
  },

  claimDailyLogin: () => {
    if (!tryAcquireDailyCheckInLock()) return { ok: false, reward: 0 }
    const econ = get().economy
    const today = getTodayDateKey()
    if (econ.lastDailyClaimDate === today) return { ok: false, reward: 0 }
    const table = [15, 25, 40, 60, 90, 130, 250]
    const reward = table[econ.dailyStreakDay - 1] ?? 30
    const nextDay = econ.dailyStreakDay >= 7 ? 1 : econ.dailyStreakDay + 1
    const nextEcon: EconomyState = {
      ...econ,
      coins: econ.coins + reward,
      dailyStreakDay: nextDay,
      lastDailyClaimDate: today,
    }
    saveEconomyStorage(nextEcon, get().user?.id)
    set({ economy: nextEcon })
    return { ok: true, reward }
  },

  claimFreeChest: () => {
    const econ = get().economy
    const now = Date.now()
    if (now - econ.lastFreeChestAt < 4 * 60 * 60 * 1000) {
      return { ok: false, reward: 0 }
    }
    const reward = 15
    const nextEcon: EconomyState = {
      ...econ,
      coins: econ.coins + reward,
      lastFreeChestAt: now,
    }
    saveEconomyStorage(nextEcon, get().user?.id)
    set({ economy: nextEcon })
    return { ok: true, reward }
  },

  claimQuestReward: (questId) => {
    const econ = get().economy
    const targetQuest = econ.quests.find((q) => q.id === questId)
    if (!targetQuest || targetQuest.claimed || targetQuest.progress < targetQuest.target) {
      return { ok: false, reward: 0 }
    }
    const nextQuests = econ.quests.map((q) =>
      q.id === questId ? { ...q, claimed: true } : q
    )
    const nextEcon: EconomyState = {
      ...econ,
      coins: econ.coins + targetQuest.rewardCoins,
      quests: nextQuests,
    }
    saveEconomyStorage(nextEcon, get().user?.id)
    set({ economy: nextEcon })
    return { ok: true, reward: targetQuest.rewardCoins }
  },

  claimDailyMasterBonus: () => {
    if (!tryAcquireDailyCheckInLock()) return { ok: false, reward: 0 }
    const econ = get().economy
    const dailyQuests = econ.quests.filter((q) => q.period === 'daily')
    const allDone = dailyQuests.length > 0 && dailyQuests.every((q) => q.progress >= q.target)
    if (!allDone || econ.dailyBonusClaimed) {
      return { ok: false, reward: 0 }
    }
    const reward = 60
    const nextEcon: EconomyState = {
      ...econ,
      coins: econ.coins + reward,
      spinTickets: econ.spinTickets + 1,
      dailyBonusClaimed: true,
    }
    saveEconomyStorage(nextEcon, get().user?.id)
    set({ economy: nextEcon })
    return { ok: true, reward }
  },

  spinLuckyWheel: () => {
    const econ = get().economy
    const now = Date.now()
    const freeReady = now - econ.lastFreeSpinAt >= 24 * 60 * 60 * 1000
    if (!freeReady && econ.spinTickets <= 0) {
      return { ok: false, sectorIndex: 0, label: '+25', rewardCoins: 0 }
    }

    const sectors = [
      { label: '+15', coins: 15, weight: 25, boost: false },
      { label: '+60', coins: 60, weight: 12, boost: false },
      { label: '+30', coins: 30, weight: 22, boost: false },
      { label: '2X', coins: 25, weight: 10, boost: true },
      { label: '+45', coins: 45, weight: 14, boost: false },
      { label: '+150', coins: 150, weight: 5, boost: false },
      { label: '+20', coins: 20, weight: 10, boost: false },
      { label: '+300', coins: 300, weight: 2, boost: false },
    ]
    const totalW = sectors.reduce((s, x) => s + x.weight, 0)
    let roll = Math.random() * totalW
    let chosenIdx = 0
    for (let i = 0; i < sectors.length; i++) {
      roll -= sectors[i].weight
      if (roll <= 0) {
        chosenIdx = i
        break
      }
    }
    const chosen = sectors[chosenIdx]
    const nextEcon: EconomyState = {
      ...econ,
      coins: econ.coins + chosen.coins,
      doubleCoinsActive: chosen.boost ? true : econ.doubleCoinsActive,
      lastFreeSpinAt: freeReady ? now : econ.lastFreeSpinAt,
      spinTickets: freeReady ? econ.spinTickets : Math.max(0, econ.spinTickets - 1),
    }
    saveEconomyStorage(nextEcon, get().user?.id)
    set({ economy: nextEcon })
    return {
      ok: true,
      sectorIndex: chosenIdx,
      label: chosen.label,
      rewardCoins: chosen.coins,
      isDoubleBoost: chosen.boost,
    }
  },

  unlockShopItem: (kind, itemId, price) => {
    const econ = get().economy
    const list = kind === 'table' ? econ.unlockedTables : econ.unlockedTiles
    if (list.includes(itemId)) {
      return { ok: true }
    }
    if (econ.coins < price) {
      return { ok: false, error: 'Kifayət qədər Qəpik yoxdur!' }
    }
    const nextEcon: EconomyState = {
      ...econ,
      coins: econ.coins - price,
      unlockedTables:
        kind === 'table' ? [...econ.unlockedTables, itemId] : econ.unlockedTables,
      unlockedTiles:
        kind === 'tile' ? [...econ.unlockedTiles, itemId] : econ.unlockedTiles,
    }
    saveEconomyStorage(nextEcon, get().user?.id)
    set({ economy: nextEcon })
    return { ok: true }
  },
  screen: 'splash',
  language: 'az',
  user: null,
  tileTheme: 'ivory',
  tableTheme: 'emerald',
  botDifficulty: 'medium',
  botPlayerCount: 2,
  botTeam2v2: false,
  botFastTurn: false,
  botHintMode: false,
  dominoVariant: 'classic',
  soundEnabled: true,
  activeRoomId: null,

  initAuth: async () => {
    if (!supabase) {
      const savedGuest = readGuestUserStorage()
      if (savedGuest) {
        set({ user: savedGuest, economy: loadEconomyStorage(savedGuest?.id), screen: 'home' })
      }
      return
    }

    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (!session?.user) {
      const savedGuest = readGuestUserStorage()
      if (savedGuest) {
        saveGuestUserStorage(savedGuest)
        const restoredRoomId = await checkRestorableRoomId(savedGuest.id)
        const restoredBot = !restoredRoomId ? readRestorableBotMatch() : null
        set({
          user: savedGuest,
          activeRoomId: restoredRoomId,
          dominoVariant: restoredBot?.dominoVariant ?? get().dominoVariant,
          botDifficulty: restoredBot?.botDifficulty ?? get().botDifficulty,
          screen: restoredRoomId
            ? 'online-game'
            : restoredBot
              ? 'table-preview'
              : 'home',
        })
      } else {
        saveActiveRoomStorage(null)
      }
      return
    }

    const metaUsername = session.user.user_metadata?.username as
      | string
      | undefined
    const profile = await loadOrCreateProfile(
      session.user.id,
      session.user.email,
      metaUsername,
    )

    const savedLang = (profile?.language as LanguageCode) || get().language
    const localEcon = loadEconomyStorage(session.user.id)
    const dbCosmetics = Array.isArray(profile?.unlocked_cosmetics)
      ? (profile.unlocked_cosmetics as unknown[]).map(String)
      : []
    const mergedCosmetics = Array.from(new Set([...localEcon.unlockedCosmetics, ...dbCosmetics]))
    const mergedEconomy = { ...localEcon, unlockedCosmetics: mergedCosmetics }
    saveEconomyStorage(mergedEconomy, session.user.id)
    void i18n.changeLanguage(savedLang)

    const restoredRoomId = await checkRestorableRoomId(session.user.id)
    const restoredBot = !restoredRoomId ? readRestorableBotMatch() : null

    set({
      language: savedLang,
      economy: mergedEconomy,
      tileTheme: (profile?.tile_theme as TileThemeId) || get().tileTheme,
      tableTheme: (profile?.table_theme as TableThemeId) || get().tableTheme,
      dominoVariant: restoredBot?.dominoVariant ?? get().dominoVariant,
      botDifficulty: restoredBot?.botDifficulty ?? get().botDifficulty,
      user: {
        id: session.user.id,
        username:
          profile?.username ??
          metaUsername ??
          session.user.email?.split('@')[0] ??
          'Oyunçu',
        email: session.user.email ?? profile?.email ?? undefined,
        isGuest: false,
        rating: profile?.rating ?? 1000,
        wins: profile?.wins ?? 0,
        losses: profile?.losses ?? 0,
        streak: profile?.streak ?? 0,
        avatarId: (profile?.avatar_id as AvatarPresetId) || 'classic-domino',
        avatarUrl: typeof profile?.avatar_url === 'string' ? profile.avatar_url : null,
        frameId: (profile?.frame_id as ProfileFrameId) || 'frame-starter',
      },
      activeRoomId: restoredRoomId,
      screen: restoredRoomId
        ? 'online-game'
        : restoredBot
          ? 'table-preview'
          : 'home',
    })
  },

  setScreen: (screen) => { if (screen !== 'table-preview') clearBotMatchStorage(); set({ screen }) },

  setActiveRoomId: (activeRoomId) => { saveActiveRoomStorage(activeRoomId, get().user?.id); set({ activeRoomId }) },

  setLanguage: (language) => {
    void i18n.changeLanguage(language)
    set({ language })
    const user = get().user
    if (user && !user.isGuest && user.id) {
      void syncProfileFields(user.id, { language })
    }
  },

  setAvatarPreset: (presetId) => {
    const currentUser = get().user
    const nextUser: UserProfile | null = currentUser
      ? { ...currentUser, avatarId: presetId, avatarUrl: null }
      : null
    set({ user: nextUser })
    if (nextUser?.isGuest) {
      saveGuestUserStorage(nextUser)
    } else if (currentUser && !currentUser.isGuest && currentUser.id) {
      void syncProfileFields(currentUser.id, {
        avatar_id: presetId,
        avatar_url: null,
      })
    }
  },

  setCustomAvatarUrl: (url) => {
    const currentUser = get().user
    const nextUser: UserProfile | null = currentUser
      ? { ...currentUser, avatarUrl: url }
      : null
    set({ user: nextUser })
    if (nextUser?.isGuest) {
      saveGuestUserStorage(nextUser)
    } else if (currentUser && !currentUser.isGuest && currentUser.id) {
      void syncProfileFields(currentUser.id, {
        avatar_url: url,
      })
    }
  },

  setProfileFrame: (frameId) => {
    const currentUser = get().user
    const nextUser: UserProfile | null = currentUser
      ? { ...currentUser, frameId }
      : null
    set({ user: nextUser })
    if (nextUser?.isGuest) {
      saveGuestUserStorage(nextUser)
    } else if (currentUser && !currentUser.isGuest && currentUser.id) {
      void syncProfileFields(currentUser.id, {
        frame_id: frameId,
      })
    }
  },

  purchaseCosmetic: (itemId, price) => {
    const eco = get().economy
    if (eco.unlockedCosmetics.includes(itemId)) return true
    if (price < 0 || eco.coins < price) return false
    const nextUnlocked = [...eco.unlockedCosmetics, itemId]
    const nextEcon: EconomyState = {
      ...eco,
      coins: eco.coins - price,
      unlockedCosmetics: nextUnlocked,
    }
    const currentUser = get().user
    saveEconomyStorage(nextEcon, currentUser?.id)
    set({ economy: nextEcon })
    if (currentUser && !currentUser.isGuest && currentUser.id && supabase) {
      void supabase
        .from('profiles')
        .update({ unlocked_cosmetics: nextUnlocked })
        .eq('id', currentUser.id)
    }
    return true
  },

  loginAsGuest: () => {
    const existingGuest = readGuestUserStorage()
    const guestCode = Math.floor(1000 + Math.random() * 9000)
    const guestUser: UserProfile = existingGuest ?? {
      id: `guest_${guestCode}_${Math.random().toString(36).slice(2, 7)}`,
      username: `Qonaq_${guestCode}`,
      isGuest: true,
      rating: 1000,
      wins: 0,
      losses: 0,
      streak: 0,
    }
    saveGuestUserStorage(guestUser)
    set({ user: guestUser, economy: loadEconomyStorage(guestUser?.id), screen: 'home',
    })
  },

  loginWithEmail: async (email, password) => {
    if (!supabase) {
      return {
        error: 'Supabase bağlantısı tapılmadı. .env faylını yoxlayın.',
      }
    }

    const cleanEmail = email.trim()
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    })

    if (error || !data.user) {
      return {
        error: mapAuthError(error?.message ?? 'Giriş zamanı xəta baş verdi.'),
      }
    }

    const profile = await loadOrCreateProfile(
      data.user.id,
      cleanEmail,
      data.user.user_metadata?.username as string | undefined,
    )

    const savedLang = (profile?.language as LanguageCode) || get().language
    void i18n.changeLanguage(savedLang)
    const localLoginEcon = loadEconomyStorage(data.user.id)
    const dbLoginCosmetics = Array.isArray(profile?.unlocked_cosmetics)
      ? (profile.unlocked_cosmetics as unknown[]).map(String)
      : []
    const loginEcon = {
      ...localLoginEcon,
      unlockedCosmetics: Array.from(new Set([...localLoginEcon.unlockedCosmetics, ...dbLoginCosmetics])),
    }
    saveEconomyStorage(loginEcon, data.user.id)

    set({
      language: savedLang,
      economy: loginEcon,
      tileTheme: (profile?.tile_theme as TileThemeId) || get().tileTheme,
      tableTheme: (profile?.table_theme as TableThemeId) || get().tableTheme,
      user: {
        id: data.user.id,
        username: profile?.username ?? cleanEmail.split('@')[0],
        email: cleanEmail,
        isGuest: false,
        rating: profile?.rating ?? 1000,
        wins: profile?.wins ?? 0,
        losses: profile?.losses ?? 0,
        streak: profile?.streak ?? 0,
        avatarId: (profile?.avatar_id as AvatarPresetId) || 'classic-domino',
        avatarUrl: typeof profile?.avatar_url === 'string' ? profile.avatar_url : null,
        frameId: (profile?.frame_id as ProfileFrameId) || 'frame-starter',
      },
      screen: 'home',
    })

    return { error: null }
  },

  registerWithEmail: async (username, email, password) => {
    if (!supabase) {
      return {
        error: 'Supabase bağlantısı tapılmadı. .env faylını yoxlayın.',
      }
    }

    const cleanUsername = username.trim()
    const cleanEmail = email.trim()

    if (cleanUsername.length < 3) {
      return { error: 'İstifadəçi adı ən azı 3 simvol olmalıdır.' }
    }
    if (password.length < 6) {
      return { error: 'Şifrə ən azı 6 simvoldan ibarət olmalıdır.' }
    }

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          username: cleanUsername,
        },
      },
    })

    if (error || !data.user) {
      return {
        error: mapAuthError(
          error?.message ?? 'Qeydiyyat zamanı xəta baş verdi.',
        ),
      }
    }

    if (!data.session) {
      return {
        error:
          'Hesab yaradıldı, lakin sessiya açılmadı. Supabase-də "Confirm email" seçimini söndürün.',
      }
    }

    await supabase.from('profiles').upsert(
      {
        id: data.user.id,
        username: cleanUsername,
        email: cleanEmail,
        tile_theme: get().tileTheme,
        table_theme: get().tableTheme,
        language: get().language,
      },
      { onConflict: 'id' },
    )

    set({
      user: {
        id: data.user.id,
        username: cleanUsername,
        email: cleanEmail,
        isGuest: false,
        rating: 1000,
        wins: 0,
        losses: 0,
        streak: 0,
      },
      screen: 'home',
    })

    return { error: null }
  },

  logout: async () => {
    const _leavingUser = get().user
    if (_leavingUser?.id && !_leavingUser.isGuest) {
      await touchPlayerLastSeen(_leavingUser.id, false)
    }
    if (supabase) {
      await supabase.auth.signOut()
    }
    clearBotMatchStorage(); saveActiveRoomStorage(null); saveGuestUserStorage(null); set({ user: null, activeRoomId: null, screen: 'auth' })
  },

  setTileTheme: (tileTheme) => {
    set({ tileTheme })
    const user = get().user
    if (user && !user.isGuest && user.id) {
      void syncProfileFields(user.id, { tile_theme: tileTheme })
    }
  },

  setTableTheme: (tableTheme) => {
    set({ tableTheme })
    const user = get().user
    if (user && !user.isGuest && user.id) {
      void syncProfileFields(user.id, { table_theme: tableTheme })
    }
  },

  setBotDifficulty: (botDifficulty) => set({ botDifficulty }),
  setBotPlayerCount: (botPlayerCount) =>
    set((state) => ({
      botPlayerCount,
      botTeam2v2: botPlayerCount === 4 ? state.botTeam2v2 : false,
    })),
  setBotTeam2v2: (botTeam2v2) =>
    set((state) => ({
      botTeam2v2: state.botPlayerCount === 4 ? botTeam2v2 : false,
    })),
  setBotFastTurn: (botFastTurn) => set({ botFastTurn }),
  setBotHintMode: (botHintMode) => set({ botHintMode }),

  setDominoVariant: (dominoVariant) => set({ dominoVariant }),

  toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),

  updateUsername: async (newUsername) => {
    const current = get().user
    if (!current) return { error: 'Aktiv hesab tapılmadı.' }

    const clean = newUsername.trim()
    if (clean.length < 3) {
      return { error: 'İstifadəçi adı ən azı 3 simvol olmalıdır.' }
    }
    if (clean.length > 24) {
      return { error: 'İstifadəçi adı maksimum 24 simvol ola bilər.' }
    }
    if (!/[a-zA-Z0-9əƏıİöÖüÜçÇşŞğĞ]/.test(clean)) {
      return { error: 'İstifadəçi adında ən azı bir hərf və ya rəqəm olmalıdır.' }
    }
    if (!/^[a-zA-Z0-9_.-]+$/.test(clean)) {
      return { error: 'Yalnız hərf, rəqəm və _ . - simvolları istifadə edin.' }
    }
    if (clean === current.username) {
      return { error: 'Yeni istifadəçi adı hazırkı ilə eynidir.' }
    }

    if (current.isGuest) {
      const updatedGuest: UserProfile = { ...current, username: clean }
      saveGuestUserStorage(updatedGuest)
      set({ user: updatedGuest })
      return { error: null }
    }

    if (!supabase || !current.id) {
      return { error: 'Supabase bağlantısı tapılmadı.' }
    }

    const { data: taken } = await supabase
      .from('profiles')
      .select('id')
      .ilike('username', clean)
      .neq('id', current.id)
      .maybeSingle()

    if (taken) {
      return { error: 'Bu istifadəçi adı artıq başqa oyunçu tərəfindən tutulub.' }
    }

    const { error: profileErr } = await supabase
      .from('profiles')
      .update({
        username: clean,
        updated_at: new Date().toISOString(),
      })
      .eq('id', current.id)

    if (profileErr) {
      return { error: mapAuthError(profileErr.message) }
    }

    await supabase.auth.updateUser({
      data: { username: clean },
    })

    set({
      user: {
        ...current,
        username: clean,
      },
    })

    return { error: null }
  },

  updateEmail: async (newEmail) => {
    const current = get().user
    if (!current || current.isGuest || !current.id) {
      return { error: 'Qonaq hesabında Gmail dəyişdirilə bilməz.' }
    }
    if (!supabase) {
      return { error: 'Supabase bağlantısı tapılmadı.' }
    }

    const clean = newEmail.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return { error: 'Düzgün Gmail / e-poçt ünvanı daxil edin.' }
    }
    if (clean === current.email?.toLowerCase()) {
      return { error: 'Yeni e-poçt ünvanı hazırkı ilə eynidir.' }
    }

    const { data, error } = await supabase.auth.updateUser({
      email: clean,
    })

    if (error) {
      return { error: mapAuthError(error.message) }
    }

    if (data.user?.email?.toLowerCase() === clean) {
      await syncProfileFields(current.id, { email: clean })
      set({
        user: {
          ...current,
          email: clean,
        },
      })
      return {
        error: null,
        message: 'Gmail / e-poçt ünvanı uğurla yeniləndi!',
      }
    }

    return {
      error: null,
      message:
        'Yeni Gmail ünvanınıza təsdiq linki göndərildi. Təsdiqlədikdən sonra yenilənəcək.',
    }
  },

  updatePassword: async (currentPassword, newPassword) => {
    const current = get().user
    if (!current || current.isGuest) {
      return { error: 'Qonaq hesabında şifrə təyin edilə bilməz.' }
    }
    if (!supabase) {
      return { error: 'Supabase bağlantısı tapılmadı.' }
    }
    if (!currentPassword) {
      return { error: 'Cari şifrəni daxil edin.' }
    }
    if (newPassword.length < 6) {
      return { error: 'Yeni şifrə ən azı 6 simvoldan ibarət olmalıdır.' }
    }
    if (currentPassword === newPassword) {
      return { error: 'Yeni şifrə köhnə şifrə ilə eyni ola bilməz.' }
    }

    if (current.email) {
      const { error: verifyErr } = await supabase.auth.signInWithPassword({
        email: current.email,
        password: currentPassword,
      })
      if (verifyErr) {
        return { error: 'Cari şifrə yanlışdır.' }
      }
    }

    const { error } = await supabase.auth.updateUser({
      password: newPassword,
    })

    if (error) {
      return { error: mapAuthError(error.message) }
    }

    return { error: null }
  },

  recordMatchResult: async (won) => {
    const current = get().user
    if (!current) return

    const nextWins = won ? current.wins + 1 : current.wins
    const nextLosses = !won ? current.losses + 1 : current.losses
    const nextStreak = won ? current.streak + 1 : 0
    const activeScreen = get().screen
    const activeDiff = get().botDifficulty
    let winGain = 12
    let lossPenalty = 14

    if (activeScreen !== 'online-game') {
      if (activeDiff === 'easy') {
        winGain = 2
        lossPenalty = 16
      } else if (activeDiff === 'medium') {
        winGain = 4
        lossPenalty = 13
      } else if (activeDiff === 'hard') {
        winGain = 7
        lossPenalty = 11
      } else {
        winGain = 10
        lossPenalty = 9
      }
    }

    if (current.rating >= 2900) {
      winGain = Math.max(1, winGain - 3)
      lossPenalty += 4
    } else if (current.rating >= 2300) {
      winGain = Math.max(2, winGain - 2)
      lossPenalty += 2
    }

    const nextRating = won
      ? current.rating + winGain
      : Math.max(800, current.rating - lossPenalty)

    const updatedUser: UserProfile = {
      ...current,
      wins: nextWins,
      losses: nextLosses,
      streak: nextStreak,
      rating: nextRating,
    }

    set({ user: updatedUser })
    updateExtraPlayerStats(current.id ?? current.username, won, nextStreak)

    if (current.isGuest) {
      saveGuestUserStorage(updatedUser)
    } else if (current.id) {
      await syncProfileFields(current.id, {
        wins: nextWins,
        losses: nextLosses,
        streak: nextStreak,
        rating: nextRating,
      })
    }
  },
}))
useAppStore.subscribe((state) => {
  const s = state as unknown as Record<string, unknown>
  for (const k of ['tasks', 'dailyTasks', 'quests', 'missions']) {
    if (Array.isArray(s[k])) {
      persistTaskListSnapshot(s[k] as Array<{ id: string | number }>)
    }
  }
  for (const k of ['claimedTaskIds', 'claimedTasks', 'claimedQuests']) {
    if (Array.isArray(s[k])) {
      savePersistedTasks({ claimedIds: (s[k] as unknown[]).map(String) })
    }
  }
  for (const k of ['completedTaskIds', 'completedTasks', 'completedQuests']) {
    if (Array.isArray(s[k])) {
      savePersistedTasks({ completedIds: (s[k] as unknown[]).map(String) })
    }
  }
})

let _userHasInteractedAfterBoot = false
if (typeof window !== 'undefined') {
  const markInteracted = () => {
    _userHasInteractedAfterBoot = true
  }
  window.addEventListener('pointerdown', markInteracted, { once: true, capture: true })
  window.addEventListener('keydown', markInteracted, { once: true, capture: true })
}

function restoreFullStoreProgressOnBoot() {
  const saved = loadFullProgressSnapshot()
  if (!saved) return
  const current = useAppStore.getState() as unknown as Record<string, unknown>
  const patch: Record<string, unknown> = {}

  if (saved.economy && typeof saved.economy === 'object' && current.economy && typeof current.economy === 'object') {
    patch.economy = {
      ...(current.economy as Record<string, unknown>),
      ...(saved.economy as Record<string, unknown>),
    }
  }

  for (const [k, v] of Object.entries(saved)) {
    if (k === 'economy' || k === 'screen' || typeof current[k] === 'function') continue
    if (/(task|quest|mission|daily|claim|reward|chest|wheel|spin|streak|login|checkIn|achiev|today|week|marathon)/i.test(k)) {
      patch[k] = v
    }
  }

  if (Object.keys(patch).length > 0) {
    useAppStore.setState(patch as Partial<ReturnType<typeof useAppStore.getState>>)
  }
}

restoreFullStoreProgressOnBoot()

let _isRestoringBootGuard = false
useAppStore.subscribe((state) => {
  if (_isRestoringBootGuard) return
  const saved = loadFullProgressSnapshot()
  const currObj = state as unknown as Record<string, unknown>
  const currEcon = currObj.economy as Record<string, unknown> | undefined
  const savedEcon = saved?.economy as Record<string, unknown> | undefined

  // Prevent initial mount / guest profile boot effect from overwriting saved coins (e.g. 210) back to default 150
  if (
    !_userHasInteractedAfterBoot &&
    savedEcon &&
    currEcon &&
    typeof savedEcon.coins === 'number' &&
    typeof currEcon.coins === 'number' &&
    savedEcon.coins !== 150 &&
    currEcon.coins === 150
  ) {
    _isRestoringBootGuard = true
    restoreFullStoreProgressOnBoot()
    _isRestoringBootGuard = false
    return
  }

  saveFullProgressSnapshot(state)
})
