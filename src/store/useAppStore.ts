import { create } from 'zustand'
import i18n from 'i18next'
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateEmail as fbUpdateEmail,
  updatePassword as fbUpdatePassword,
  updateProfile as fbUpdateProfile,
  type User as FirebaseUser,
} from 'firebase/auth'
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
  tsToIso,
} from '../lib/firebase'
import { updateExtraPlayerStats } from '../utils/playerRanks'
import { isAdminUser } from '../utils/adminAuth'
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
  message?: string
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
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function getCurrentWeekKey(): string {
  const now = new Date()
  const start = new Date(now.getFullYear(), 0, 1)
  const days = Math.floor((now.getTime() - start.getTime()) / 86400000)
  const week = Math.ceil((days + start.getDay() + 1) / 7)
  return `${now.getFullYear()}-W${String(week).padStart(2, '0')}`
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

function hasEconomyStorage(userId?: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(`domino_economy_v1_${userId || 'guest'}`) !== null
  } catch {
    return false
  }
}

function loadEconomyStorage(userId?: string): EconomyState {
  const base = createInitialEconomy(userId)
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

function createInitialEconomy(userId?: string): EconomyState {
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
    quests: hydrateTaskList(buildDefaultQuests(), userId),
    unlockedTables: [],
    unlockedTiles: [],
    unlockedCosmetics: [],
  }
}

interface AppState {
  economy: EconomyState
  heldWheelCoins: number
  setHeldWheelCoins: (coins: number) => void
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
  claimDailyLogin: () => { ok: boolean; reward: number; day?: number }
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
  loginWithGoogle: () => Promise<AuthResult>
  loginWithEmail: (email: string, password: string) => Promise<AuthResult>
  registerWithEmail: (
    username: string,
    email: string,
    password: string,
  ) => Promise<AuthResult>
  resetPasswordWithEmail: (email: string) => Promise<AuthResult>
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

function mapAuthError(rawMessage: string, code?: string): string {
  const errCode = (code || '').toLowerCase()
  const msg = rawMessage.toLowerCase()
  if (
    errCode.includes('operation-not-allowed') ||
    errCode.includes('admin-restricted-operation') ||
    msg.includes('operation-not-allowed') ||
    msg.includes('admin-restricted-operation')
  ) {
    return 'E-poçt və şifrə ilə giriş hələ Firebase Console-da aktivləşdirilməyib. Aktivləşənə qədər "Google ilə daxil ol" düyməsi ilə daxil ola bilərsiniz.'
  }
  if (
    errCode.includes('popup-closed-by-user') ||
    errCode.includes('cancelled-popup-request')
  ) {
    return 'Google giriş pəncərəsi bağlandı. Yenidən cəhd edin.'
  }
  if (errCode.includes('popup-blocked')) {
    return 'Brauzer giriş pəncərəsini blokladı. Pop-up icazəsini açın.'
  }
  if (errCode.includes('unauthorized-domain')) {
    return 'Bu domen Firebase Auth siyahısında təsdiqlənməyib.'
  }
  if (
    errCode.includes('invalid-credential') ||
    errCode.includes('wrong-password') ||
    errCode.includes('user-not-found') ||
    msg.includes('invalid login credentials')
  ) {
    return 'E-poçt ünvanı və ya şifrə yanlışdır.'
  }
  if (
    errCode.includes('email-already-in-use') ||
    msg.includes('user already registered')
  ) {
    return 'Bu e-poçt ünvanı artıq qeydiyyatdan keçib. Əvvəl Google ilə daxil olmusunuzsa, "Google ilə daxil ol" seçin və ya şifrənizi sıfırlayın.'
  }
  if (errCode.includes('too-many-requests') || msg.includes('rate limit')) {
    return 'Çox sayda cəhd edildi. Bir neçə dəqiqə sonra yenidən yoxlayın.'
  }
  if (errCode.includes('requires-recent-login')) {
    return 'Təhlükəsizlik üçün hesabdan çıxıb yenidən daxil olun.'
  }
  if (msg.includes('different from the old password')) {
    return 'Yeni şifrə əvvəlki şifrədən fərqli olmalıdır.'
  }
  if (errCode.includes('weak-password') || msg.includes('password should be at least')) {
    return 'Şifrə ən azı 6 simvoldan ibarət olmalıdır.'
  }
  return rawMessage
}

function sanitizeUsername(raw: string, fallbackUid: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 32)
  if (cleaned.length >= 2) return cleaned
  return `Oyunçu_${fallbackUid.slice(0, 4)}`
}

async function syncPrivateUserRecord(userId: string, email?: string | null) {
  if (!isFirebaseConfigured || !email) return
  if (!auth.currentUser || !auth.currentUser.emailVerified) return
  const cleanEmail = email.trim().toLowerCase().slice(0, 254)
  if (cleanEmail.length < 3) return
  try {
    await setDoc(
      doc(db, 'users_private', userId),
      {
        id: userId,
        email: cleanEmail,
        updated_at: serverTimestamp(),
      },
      { merge: true },
    )
  } catch {
    // non-fatal PII sync failure
  }
}

interface CloudEconomySync {
  doubleCoinsActive?: boolean
  spinTickets?: number
  lastFreeSpinAt?: number
  lastFreeChestAt?: number
  dailyStreakDay?: number
  lastDailyClaimDate?: string
  dailyDateKey?: string
  weeklyKey?: string
  dailyBonusClaimed?: boolean
  dailyVariantsPlayed?: string[]
  weeklyVariantsWon?: string[]
  quests?: Array<{ id: string; progress: number; claimed: boolean }>
}

function buildCloudEconomyPayload(econ: EconomyState): {
  coins: number
  unlocked_cosmetics: string[]
  unlocked_tables: string[]
  unlocked_tiles: string[]
  economy_sync: CloudEconomySync
} {
  return {
    coins: Math.max(0, Math.min(100000000, Math.round(econ.coins))),
    unlocked_cosmetics: econ.unlockedCosmetics.slice(0, 100),
    unlocked_tables: econ.unlockedTables.slice(0, 50),
    unlocked_tiles: econ.unlockedTiles.slice(0, 50),
    economy_sync: {
      doubleCoinsActive: Boolean(econ.doubleCoinsActive),
      spinTickets: Math.max(0, Math.round(econ.spinTickets)),
      lastFreeSpinAt: Number(econ.lastFreeSpinAt) || 0,
      lastFreeChestAt: Number(econ.lastFreeChestAt) || 0,
      dailyStreakDay: Math.max(1, Math.min(7, Number(econ.dailyStreakDay) || 1)),
      lastDailyClaimDate: String(econ.lastDailyClaimDate || ''),
      dailyDateKey: econ.dailyDateKey,
      weeklyKey: econ.weeklyKey,
      dailyBonusClaimed: Boolean(econ.dailyBonusClaimed),
      dailyVariantsPlayed: Array.isArray(econ.dailyVariantsPlayed)
        ? econ.dailyVariantsPlayed.slice(0, 20)
        : [],
      weeklyVariantsWon: Array.isArray(econ.weeklyVariantsWon)
        ? econ.weeklyVariantsWon.slice(0, 20)
        : [],
      quests: econ.quests.map((q) => ({
        id: q.id,
        progress: Math.max(0, Math.round(q.progress)),
        claimed: Boolean(q.claimed),
      })),
    },
  }
}

async function syncEconomyToCloud(userId: string | undefined, isGuest: boolean | undefined, econ: EconomyState) {
  if (!isFirebaseConfigured || !userId || isGuest || !auth.currentUser?.emailVerified) return
  try {
    await updateDoc(doc(db, 'profiles', userId), {
      ...buildCloudEconomyPayload(econ),
      updated_at: serverTimestamp(),
    })
  } catch (err) {
    console.warn('syncEconomyToCloud warning:', err)
  }
}

export async function touchPlayerLastSeen(userId?: string, isGuest?: boolean) {
  if (!isFirebaseConfigured || !userId || isGuest || !auth.currentUser?.emailVerified) return
  const nowIso = new Date().toISOString()
  try {
    await updateDoc(doc(db, 'profiles', userId), {
      last_seen_at: nowIso,
      updated_at: serverTimestamp(),
    })
  } catch {
    // ignore background heartbeat write errors
  }
}

async function syncProfileFields(
  userId: string,
  fields: Record<string, unknown>,
) {
  if (!isFirebaseConfigured || !auth.currentUser?.emailVerified) return
  const cleanFields: Record<string, unknown> = { ...fields }
  if (typeof cleanFields.username === 'string') {
    const safeName = sanitizeUsername(cleanFields.username, userId)
    cleanFields.username = safeName
    cleanFields.usernameLower = safeName.toLowerCase()
  }
  if ('email' in cleanFields) {
    const mail = typeof cleanFields.email === 'string' ? cleanFields.email : null
    delete cleanFields.email
    await syncPrivateUserRecord(userId, mail)
  }
  if (Object.keys(cleanFields).length === 0) return
  try {
    await updateDoc(doc(db, 'profiles', userId), {
      ...cleanFields,
      updated_at: serverTimestamp(),
    })
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `profiles/${userId}`)
  }
}

interface FirestoreProfileRecord {
  id: string
  username: string
  usernameLower: string
  rating: number
  wins: number
  losses: number
  streak: number
  coins: number
  tile_theme?: string
  table_theme?: string
  avatar_id?: string
  avatar_url?: string | null
  frame_id?: string
  unlocked_cosmetics?: string[]
  unlocked_tables?: string[]
  unlocked_tiles?: string[]
  economy_sync?: CloudEconomySync | null
  language?: LanguageCode
  last_seen_at?: string | null
}

function hydrateEconomyFromCloud(
  userId: string,
  localEcon: EconomyState,
  profile: FirestoreProfileRecord | null,
): EconomyState {
  if (!profile) return localEcon
  const today = getTodayDateKey()
  const week = getCurrentWeekKey()
  const hadLocal = hasEconomyStorage(userId)

  const dbCosmetics = Array.isArray(profile.unlocked_cosmetics)
    ? profile.unlocked_cosmetics.map(String)
    : []
  const dbTables = Array.isArray(profile.unlocked_tables)
    ? profile.unlocked_tables.map(String)
    : []
  const dbTiles = Array.isArray(profile.unlocked_tiles)
    ? profile.unlocked_tiles.map(String)
    : []

  const cloudSync = profile.economy_sync
  const mergedCoins =
    typeof profile.coins === 'number'
      ? cloudSync || !hadLocal
        ? profile.coins
        : Math.max(localEcon.coins, profile.coins)
      : localEcon.coins

  const defaultQuests = buildDefaultQuests()
  const cloudQuests = Array.isArray(cloudSync?.quests) ? cloudSync.quests : []
  const cloudDailyMatches = cloudSync?.dailyDateKey === today
  const cloudWeeklyMatches = cloudSync?.weeklyKey === week

  const mergedQuests = defaultQuests.map((dq) => {
    const localQ = localEcon.quests.find((q) => q.id === dq.id)
    const cloudQ = cloudQuests.find((q) => q.id === dq.id)
    if (dq.period === 'daily') {
      const cProg = cloudDailyMatches && cloudQ ? cloudQ.progress : 0
      const cClaim = cloudDailyMatches && cloudQ ? Boolean(cloudQ.claimed) : false
      const lProg = localEcon.dailyDateKey === today && localQ ? localQ.progress : 0
      const lClaim = localEcon.dailyDateKey === today && localQ ? Boolean(localQ.claimed) : false
      return {
        ...dq,
        progress: Math.min(dq.target, Math.max(cProg, lProg)),
        claimed: cClaim || lClaim,
      }
    }
    const cProg = cloudWeeklyMatches && cloudQ ? cloudQ.progress : 0
    const cClaim = cloudWeeklyMatches && cloudQ ? Boolean(cloudQ.claimed) : false
    const lProg = localEcon.weeklyKey === week && localQ ? localQ.progress : 0
    const lClaim = localEcon.weeklyKey === week && localQ ? Boolean(localQ.claimed) : false
    return {
      ...dq,
      progress: Math.min(dq.target, Math.max(cProg, lProg)),
      claimed: cClaim || lClaim,
    }
  })

  const dailyVariants = Array.from(
    new Set([
      ...(localEcon.dailyDateKey === today ? localEcon.dailyVariantsPlayed : []),
      ...(cloudDailyMatches && Array.isArray(cloudSync?.dailyVariantsPlayed)
        ? cloudSync.dailyVariantsPlayed.map(String)
        : []),
    ]),
  )
  const weeklyVariants = Array.from(
    new Set([
      ...(localEcon.weeklyKey === week ? localEcon.weeklyVariantsWon : []),
      ...(cloudWeeklyMatches && Array.isArray(cloudSync?.weeklyVariantsWon)
        ? cloudSync.weeklyVariantsWon.map(String)
        : []),
    ]),
  )

  const lastDailyClaimDate =
    cloudSync?.lastDailyClaimDate === today || localEcon.lastDailyClaimDate === today
      ? today
      : cloudSync?.lastDailyClaimDate || localEcon.lastDailyClaimDate || ''

  return {
    ...localEcon,
    coins: mergedCoins,
    doubleCoinsActive:
      typeof cloudSync?.doubleCoinsActive === 'boolean'
        ? cloudSync.doubleCoinsActive
        : localEcon.doubleCoinsActive,
    spinTickets:
      typeof cloudSync?.spinTickets === 'number'
        ? cloudSync.spinTickets
        : localEcon.spinTickets,
    lastFreeSpinAt: Math.max(Number(cloudSync?.lastFreeSpinAt) || 0, localEcon.lastFreeSpinAt),
    lastFreeChestAt: Math.max(Number(cloudSync?.lastFreeChestAt) || 0, localEcon.lastFreeChestAt),
    dailyStreakDay:
      typeof cloudSync?.dailyStreakDay === 'number'
        ? Math.max(1, Math.min(7, cloudSync.dailyStreakDay))
        : localEcon.dailyStreakDay,
    lastDailyClaimDate,
    dailyDateKey: today,
    weeklyKey: week,
    dailyBonusClaimed:
      (cloudDailyMatches && Boolean(cloudSync?.dailyBonusClaimed)) || localEcon.dailyBonusClaimed,
    dailyVariantsPlayed: dailyVariants,
    weeklyVariantsWon: weeklyVariants,
    quests: mergedQuests,
    unlockedCosmetics: Array.from(new Set([...localEcon.unlockedCosmetics, ...dbCosmetics])),
    unlockedTables: Array.from(new Set([...localEcon.unlockedTables, ...dbTables])),
    unlockedTiles: Array.from(new Set([...localEcon.unlockedTiles, ...dbTiles])),
  }
}

async function loadOrCreateProfile(
  fbUser: FirebaseUser,
  preferredUsername?: string,
  initialPrefs?: {
    tileTheme?: TileThemeId
    tableTheme?: TableThemeId
    language?: LanguageCode
    coins?: number
  },
): Promise<FirestoreProfileRecord | null> {
  if (!isFirebaseConfigured) return null
  const userId = fbUser.uid
  const profileRef = doc(db, 'profiles', userId)

  let snap
  try {
    snap = await getDoc(profileRef)
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `profiles/${userId}`)
  }

  if (snap.exists()) {
    const raw = snap.data() as Record<string, unknown>
    await syncPrivateUserRecord(userId, fbUser.email)
    return {
      id: String(raw.id ?? userId),
      username: String(raw.username ?? 'Oyunçu'),
      usernameLower: String(raw.usernameLower ?? String(raw.username ?? 'oyuncu').toLowerCase()),
      rating: Number(raw.rating ?? 1000),
      wins: Number(raw.wins ?? 0),
      losses: Number(raw.losses ?? 0),
      streak: Number(raw.streak ?? 0),
      coins: Number(raw.coins ?? 150),
      tile_theme: typeof raw.tile_theme === 'string' ? raw.tile_theme : undefined,
      table_theme: typeof raw.table_theme === 'string' ? raw.table_theme : undefined,
      avatar_id: typeof raw.avatar_id === 'string' ? raw.avatar_id : undefined,
      avatar_url: typeof raw.avatar_url === 'string' ? raw.avatar_url : null,
      frame_id: typeof raw.frame_id === 'string' ? raw.frame_id : undefined,
      unlocked_cosmetics: Array.isArray(raw.unlocked_cosmetics)
        ? raw.unlocked_cosmetics.map(String)
        : [],
      unlocked_tables: Array.isArray(raw.unlocked_tables)
        ? raw.unlocked_tables.map(String)
        : [],
      unlocked_tiles: Array.isArray(raw.unlocked_tiles)
        ? raw.unlocked_tiles.map(String)
        : [],
      economy_sync:
        raw.economy_sync && typeof raw.economy_sync === 'object'
          ? (raw.economy_sync as CloudEconomySync)
          : null,
      language:
        raw.language === 'az' || raw.language === 'en' || raw.language === 'ru' || raw.language === 'tr'
          ? raw.language
          : undefined,
      last_seen_at: typeof raw.last_seen_at === 'string' ? raw.last_seen_at : null,
    }
  }

  const fallbackRaw =
    preferredUsername?.trim() ||
    fbUser.displayName?.trim() ||
    `${(fbUser.email ?? 'player').split('@')[0]}_${userId.slice(0, 4)}`
  const username = sanitizeUsername(fallbackRaw, userId)
  const nowIso = new Date().toISOString()

  const newProfileData = {
    id: userId,
    username,
    usernameLower: username.toLowerCase(),
    rating: 1000,
    wins: 0,
    losses: 0,
    streak: 0,
    coins: Math.max(0, Math.round(initialPrefs?.coins ?? 150)),
    tile_theme: initialPrefs?.tileTheme ?? 'ivory',
    table_theme: initialPrefs?.tableTheme ?? 'emerald',
    avatar_id: 'classic-domino',
    avatar_url: null,
    frame_id: 'frame-starter',
    unlocked_cosmetics: [] as string[],
    unlocked_tables: [] as string[],
    unlocked_tiles: [] as string[],
    language: initialPrefs?.language ?? 'az',
    last_seen_at: nowIso,
    updated_at: serverTimestamp(),
  }

  try {
    await setDoc(profileRef, newProfileData)
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `profiles/${userId}`)
  }

  await syncPrivateUserRecord(userId, fbUser.email)

  return {
    id: userId,
    username,
    usernameLower: username.toLowerCase(),
    rating: 1000,
    wins: 0,
    losses: 0,
    streak: 0,
    coins: newProfileData.coins,
    tile_theme: newProfileData.tile_theme,
    table_theme: newProfileData.table_theme,
    avatar_id: 'classic-domino',
    avatar_url: null,
    frame_id: 'frame-starter',
    unlocked_cosmetics: [],
    unlocked_tables: [],
    unlocked_tiles: [],
    economy_sync: null,
    language: newProfileData.language,
    last_seen_at: nowIso,
  }
}

const LIVE_MATCH_STORAGE_KEY = 'domino_live_match_v2'
const GUEST_USER_STORAGE_KEY = 'domino_guest_user'
const GUEST_MIGRATION_STORAGE_KEY = 'domino_pending_guest_migration_v1'
const MAX_ROOM_IDLE_MS = 5 * 60 * 1000

interface PendingGuestMigration {
  email: string
  savedAt: number
  coins: number
  unlockedTables: string[]
  unlockedTiles: string[]
  unlockedCosmetics: string[]
  tileTheme: TileThemeId
  tableTheme: TableThemeId
  avatarId?: AvatarPresetId
  avatarUrl?: string | null
  frameId?: ProfileFrameId
}

function savePendingGuestMigration(
  email: string,
  payload: Omit<PendingGuestMigration, 'email' | 'savedAt'>,
) {
  if (typeof window === 'undefined') return
  const cleanEmail = email.trim().toLowerCase()
  if (!cleanEmail) return
  try {
    const record: PendingGuestMigration = {
      ...payload,
      email: cleanEmail,
      savedAt: Date.now(),
    }
    window.localStorage.setItem(GUEST_MIGRATION_STORAGE_KEY, JSON.stringify(record))
  } catch {
    // ignore storage errors
  }
}

function consumePendingGuestMigration(email?: string | null): PendingGuestMigration | null {
  if (typeof window === 'undefined' || !email) return null
  const cleanEmail = email.trim().toLowerCase()
  try {
    const raw = window.localStorage.getItem(GUEST_MIGRATION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PendingGuestMigration
    if (
      !parsed ||
      parsed.email !== cleanEmail ||
      Date.now() - Number(parsed.savedAt || 0) > 7 * 24 * 60 * 60 * 1000
    ) {
      return null
    }
    window.localStorage.removeItem(GUEST_MIGRATION_STORAGE_KEY)
    return parsed
  } catch {
    return null
  }
}

function computeOnlineRatingOutcome(current: UserProfile, won: boolean) {
  const wins = won ? current.wins + 1 : current.wins
  const losses = !won ? current.losses + 1 : current.losses
  const streak = won ? current.streak + 1 : 0
  let winGain = 12
  let lossPenalty = 14

  if (current.rating >= 2900) {
    winGain = Math.max(1, winGain - 3)
    lossPenalty += 4
  } else if (current.rating >= 2300) {
    winGain = Math.max(2, winGain - 2)
    lossPenalty += 2
  }

  const rating = won
    ? current.rating + winGain
    : Math.max(800, current.rating - lossPenalty)

  return { wins, losses, streak, rating }
}

async function processPendingRankedForfeit(
  uid: string,
  userProfile: UserProfile,
): Promise<UserProfile> {
  if (typeof window === 'undefined' || !uid) return userProfile
  const forfeitKey = `domino_pending_forfeit_${uid}`
  try {
    const raw = window.localStorage.getItem(forfeitKey)
    if (!raw) return userProfile
    window.localStorage.removeItem(forfeitKey)
    const outcome = computeOnlineRatingOutcome(userProfile, false)
    const updatedUser: UserProfile = {
      ...userProfile,
      wins: outcome.wins,
      losses: outcome.losses,
      streak: outcome.streak,
      rating: outcome.rating,
    }
    await syncProfileFields(uid, {
      wins: outcome.wins,
      losses: outcome.losses,
      streak: outcome.streak,
      rating: outcome.rating,
    })
    return updatedUser
  } catch {
    return userProfile
  }
}

let unsubscribeProfileListener: (() => void) | null = null
let unsubscribeAnnouncementListener: (() => void) | null = null

function detachCloudLiveSync() {
  if (unsubscribeProfileListener) {
    unsubscribeProfileListener()
    unsubscribeProfileListener = null
  }
  if (unsubscribeAnnouncementListener) {
    unsubscribeAnnouncementListener()
    unsubscribeAnnouncementListener = null
  }
}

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
  if (!isFirebaseConfigured || !auth.currentUser) return savedRoomId

  try {
    const snap = await getDoc(doc(db, 'game_rooms', savedRoomId))
    if (snap.exists()) {
      const roomRow = snap.data() as Record<string, unknown>
      const gs = roomRow.game_state as {
        closedByOpponent?: boolean
        matchOver?: boolean
      } | null
      const participants = Array.isArray(roomRow.participantIds)
        ? roomRow.participantIds.map(String)
        : []

      const updatedMs = roomRow.updated_at
        ? new Date(tsToIso(roomRow.updated_at)).getTime()
        : 0
      const isFresh = updatedMs > 0 && Date.now() - updatedMs < MAX_ROOM_IDLE_MS

      if (
        roomRow.status !== 'finished' &&
        !gs?.closedByOpponent &&
        !gs?.matchOver &&
        isFresh &&
        (roomRow.host_id === userId ||
          roomRow.guest_id === userId ||
          participants.includes(userId))
      ) {
        saveActiveRoomStorage(snap.id, userId)
        return snap.id
      }
    }
  } catch {
    // ignore stale/inaccessible room restore error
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

function isStrictAdminAccount(
  user: { email?: string; isGuest?: boolean } | null | undefined,
): boolean {
  return isAdminUser(user)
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

function getStorageScopeId(explicitUserId?: string): string {
  if (explicitUserId) return explicitUserId
  if (auth.currentUser?.uid) return auth.currentUser.uid
  const guest = readGuestUserStorage()
  return guest?.id || 'guest'
}

const TASK_PERSIST_STORAGE_KEY = 'domino_pro_tasks_persist_v2'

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

export function loadPersistedTasks(userId?: string): PersistedTaskRecord {
  const today = getTodayTaskDateKey()
  const storageKey = `${TASK_PERSIST_STORAGE_KEY}_${getStorageScopeId(userId)}`
  try {
    const raw = window.localStorage.getItem(storageKey)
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
      window.localStorage.setItem(storageKey, JSON.stringify(fresh))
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

export function savePersistedTasks(
  patch: Partial<PersistedTaskRecord>,
  userId?: string,
): PersistedTaskRecord {
  const storageKey = `${TASK_PERSIST_STORAGE_KEY}_${getStorageScopeId(userId)}`
  const current = loadPersistedTasks(userId)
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
    window.localStorage.setItem(storageKey, JSON.stringify(next))
  } catch {}
  return next
}

export function hydrateTaskList<T extends { id: string | number }>(
  list: T[],
  userId?: string,
): T[] {
  const saved = loadPersistedTasks(userId)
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

export function persistTaskListSnapshot<T extends { id: string | number }>(
  list: T[],
  userId?: string,
): void {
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
  savePersistedTasks({ claimedIds, completedIds, progressMap }, userId)
}

const DOMINO_COMPONENT_KV_KEY = 'domino_pro_component_kv_v4'

export function getLocalCalendarDateKey(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function readComponentKv(userId?: string): Record<string, unknown> {
  try {
    const raw = window.localStorage.getItem(`${DOMINO_COMPONENT_KV_KEY}_${getStorageScopeId(userId)}`)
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
    const storageKey = `${DOMINO_COMPONENT_KV_KEY}_${getStorageScopeId()}`
    const store = readComponentKv()
    store[key] = value
    window.localStorage.setItem(storageKey, JSON.stringify(store))
  } catch {}
}

const CHECKIN_LOCK_DATE_KEY = 'domino_pro_checkin_lock_date_v5'
const CHECKIN_LOCK_DAY_KEY = 'domino_pro_checkin_lock_day_v5'

export function getCheckInDateKey(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isDailyCheckInClaimedToday(): boolean {
  try {
    const today = getCheckInDateKey()
    if (useAppStore.getState().economy.lastDailyClaimDate === today) return true
    return window.localStorage.getItem(`${CHECKIN_LOCK_DATE_KEY}_${getStorageScopeId()}`) === today
  } catch {
    return false
  }
}

export function tryAcquireDailyCheckInLock(dayNumber?: number): boolean {
  const today = getCheckInDateKey()
  const scope = getStorageScopeId()
  try {
    if (window.localStorage.getItem(`${CHECKIN_LOCK_DATE_KEY}_${scope}`) === today) {
      return false
    }
    window.localStorage.setItem(`${CHECKIN_LOCK_DATE_KEY}_${scope}`, today)
    if (typeof dayNumber === 'number' && !Number.isNaN(dayNumber) && dayNumber >= 1) {
      window.localStorage.setItem(`${CHECKIN_LOCK_DAY_KEY}_${scope}`, String(Math.min(7, Math.round(dayNumber))))
    }
    return true
  } catch {
    return true
  }
}

export function getLockedCheckInDisplayDay(fallbackDay: number): number {
  const safeFallback = Number.isNaN(fallbackDay) ? 1 : Math.max(1, Math.min(7, Math.round(fallbackDay)))
  const scope = getStorageScopeId()
  try {
    if (window.localStorage.getItem(`${CHECKIN_LOCK_DATE_KEY}_${scope}`) === getCheckInDateKey()) {
      const savedDay = Number(window.localStorage.getItem(`${CHECKIN_LOCK_DAY_KEY}_${scope}`))
      if (!Number.isNaN(savedDay) && savedDay >= 1 && savedDay <= 7) {
        return savedDay
      }
    }
  } catch {}
  return Math.max(1, Math.min(7, safeFallback > 1 ? safeFallback - 1 : 7))
}

function attachCloudLiveSync(uid: string) {
  detachCloudLiveSync()
  if (!isFirebaseConfigured || !uid || !auth.currentUser?.emailVerified) return

  unsubscribeProfileListener = onSnapshot(
    doc(db, 'profiles', uid),
    (snap) => {
      if (!snap.exists()) return
      const raw = snap.data() as Record<string, unknown>
      useAppStore.setState((state) => {
        if (!state.user || state.user.isGuest || state.user.id !== uid) return state
        const nextRating =
          typeof raw.rating === 'number' ? raw.rating : state.user.rating
        const nextWins =
          typeof raw.wins === 'number' ? raw.wins : state.user.wins
        const nextLosses =
          typeof raw.losses === 'number' ? raw.losses : state.user.losses
        const nextStreak =
          typeof raw.streak === 'number' ? raw.streak : state.user.streak
        const nextUsername =
          typeof raw.username === 'string' && raw.username.trim().length > 0
            ? raw.username
            : state.user.username
        const nextCoins =
          typeof raw.coins === 'number' ? raw.coins : state.economy.coins

        const userChanged =
          nextRating !== state.user.rating ||
          nextWins !== state.user.wins ||
          nextLosses !== state.user.losses ||
          nextStreak !== state.user.streak ||
          nextUsername !== state.user.username

        const coinsChanged = nextCoins !== state.economy.coins
        if (!userChanged && !coinsChanged) return state

        const nextEcon = coinsChanged
          ? { ...state.economy, coins: nextCoins }
          : state.economy
        if (coinsChanged) {
          saveEconomyStorage(nextEcon, uid)
        }

        return {
          user: userChanged
            ? {
                ...state.user,
                rating: nextRating,
                wins: nextWins,
                losses: nextLosses,
                streak: nextStreak,
                username: nextUsername,
              }
            : state.user,
          economy: nextEcon,
        }
      })
    },
    () => {
      // ignore snapshot permission/transient warnings
    },
  )

  unsubscribeAnnouncementListener = onSnapshot(
    doc(db, 'app_config', 'announcement'),
    (snap) => {
      const msg =
        snap.exists() && typeof snap.data()?.message === 'string'
          ? (snap.data().message as string)
          : ''
      useAppStore.setState((state) => {
        if (state.adminPrivileges.globalAnnouncement === msg) return state
        const nextPrivs = { ...state.adminPrivileges, globalAnnouncement: msg }
        saveAdminPrivilegesStorage(nextPrivs)
        return { adminPrivileges: nextPrivs }
      })
    },
    () => {
      // ignore announcement snapshot errors
    },
  )
}

export const useAppStore = create<AppState>((set, get) => ({
  economy: loadEconomyStorage(),
  heldWheelCoins: 0,
  setHeldWheelCoins: (coins) =>
    set({ heldWheelCoins: Math.max(0, Math.round(coins)) }),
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
      saveEconomyStorage(nextEcon, state.user?.id)
      void syncEconomyToCloud(state.user?.id, state.user?.isGuest, nextEcon)
      return { economy: nextEcon }
    }),
  adminSetCoins: (amount) =>
    set((state) => {
      if (!state.user || !isStrictAdminAccount(state.user)) return state
      const nextCoins = Math.max(0, Math.round(amount))
      const nextEcon = { ...state.economy, coins: nextCoins }
      saveEconomyStorage(nextEcon, state.user?.id)
      void syncEconomyToCloud(state.user?.id, state.user?.isGuest, nextEcon)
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
          'emerald',
          'dark-green',
          'royal-blue',
          'crimson',
          'wood-table',
          'obsidian',
          'gold-empire',
          'turquoise-palace',
          'diamond-vip',
        ],
        unlockedTiles: [
          'ivory',
          'classic-white',
          'black-premium',
          'royal-gold',
          'walnut-wood',
          'white-marble',
          'cyber-neon',
          'ruby-crystal',
          'emerald-diamond',
          'platinum-diamond',
        ],
        unlockedCosmetics: Array.from(
          new Set([
            ...state.economy.unlockedCosmetics,
            'avatar:golden-lion',
            'avatar:shadow-samurai',
            'avatar:royal-crown',
            'frame:frame-emerald-gem',
            'frame:frame-cyber-neon',
            'frame:frame-royal-empire',
          ]),
        ),
      }
      saveEconomyStorage(nextEcon, state.user?.id)
      void syncEconomyToCloud(state.user?.id, state.user?.isGuest, nextEcon)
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
    const econ = get().economy
    const today = getTodayDateKey()
    if (econ.lastDailyClaimDate === today) return { ok: false, reward: 0 }
    const claimedDay = Math.max(1, Math.min(7, Number(econ.dailyStreakDay) || 1))
    const table = [15, 25, 40, 60, 90, 130, 250]
    const reward = table[claimedDay - 1] ?? 15
    const nextDay = claimedDay >= 7 ? 1 : claimedDay + 1
    const nextEcon: EconomyState = {
      ...econ,
      coins: econ.coins + reward,
      dailyStreakDay: nextDay,
      lastDailyClaimDate: today,
    }
    const currentUser = get().user
    const scope = getStorageScopeId(currentUser?.id)
    try {
      window.localStorage.setItem(`${CHECKIN_LOCK_DATE_KEY}_${scope}`, getCheckInDateKey())
      window.localStorage.setItem(`${CHECKIN_LOCK_DAY_KEY}_${scope}`, String(claimedDay))
    } catch {
      // ignore storage errors
    }
    saveEconomyStorage(nextEcon, currentUser?.id)
    set({ economy: nextEcon })
    void syncEconomyToCloud(currentUser?.id, currentUser?.isGuest, nextEcon)
    return { ok: true, reward, day: claimedDay }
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
    const currentUser = get().user
    saveEconomyStorage(nextEcon, currentUser?.id)
    set({ economy: nextEcon })
    void syncEconomyToCloud(currentUser?.id, currentUser?.isGuest, nextEcon)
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
    const currentUser = get().user
    saveEconomyStorage(nextEcon, currentUser?.id)
    persistTaskListSnapshot(nextQuests, currentUser?.id)
    set({ economy: nextEcon })
    void syncEconomyToCloud(currentUser?.id, currentUser?.isGuest, nextEcon)
    return { ok: true, reward: targetQuest.rewardCoins }
  },

  claimDailyMasterBonus: () => {
    const econ = get().economy
    const today = getTodayDateKey()
    const dailyQuests = econ.quests.filter((q) => q.period === 'daily')
    const allDone = dailyQuests.length > 0 && dailyQuests.every((q) => q.progress >= q.target)
    if (!allDone || (econ.dailyDateKey === today && econ.dailyBonusClaimed)) {
      return { ok: false, reward: 0 }
    }
    const reward = 60
    const nextEcon: EconomyState = {
      ...econ,
      dailyDateKey: today,
      coins: econ.coins + reward,
      spinTickets: econ.spinTickets + 1,
      dailyBonusClaimed: true,
    }
    const currentUser = get().user
    saveEconomyStorage(nextEcon, currentUser?.id)
    set({ economy: nextEcon })
    void syncEconomyToCloud(currentUser?.id, currentUser?.isGuest, nextEcon)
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
    const currentUser = get().user
    saveEconomyStorage(nextEcon, currentUser?.id)
    set({ economy: nextEcon })
    void syncEconomyToCloud(currentUser?.id, currentUser?.isGuest, nextEcon)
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
    const currentUser = get().user
    saveEconomyStorage(nextEcon, currentUser?.id)
    set({ economy: nextEcon })
    void syncEconomyToCloud(currentUser?.id, currentUser?.isGuest, nextEcon)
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
    if (!isFirebaseConfigured) {
      const savedGuest = readGuestUserStorage()
      if (savedGuest) {
        set({ user: savedGuest, economy: loadEconomyStorage(savedGuest?.id), screen: 'home' })
      }
      return
    }

    await new Promise<void>((resolve) => {
      let resolved = false
      const finish = () => {
        if (!resolved) {
          resolved = true
          resolve()
        }
      }

      onAuthStateChanged(auth, async (fbUser) => {
        try {
          if (!fbUser || !fbUser.emailVerified) {
            detachCloudLiveSync()
            const savedGuest = readGuestUserStorage()
            if (savedGuest) {
              saveGuestUserStorage(savedGuest)
              const restoredRoomId = await checkRestorableRoomId(savedGuest.id)
              const restoredBot = !restoredRoomId ? readRestorableBotMatch() : null
              set({
                user: savedGuest,
                economy: loadEconomyStorage(savedGuest?.id),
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
            finish()
            return
          }

          const localEcon = loadEconomyStorage(fbUser.uid)
          const pendingGuest = consumePendingGuestMigration(fbUser.email)
          const profile = await loadOrCreateProfile(fbUser, fbUser.displayName ?? undefined, {
            tileTheme: pendingGuest?.tileTheme ?? get().tileTheme,
            tableTheme: pendingGuest?.tableTheme ?? get().tableTheme,
            language: get().language,
            coins: Math.max(localEcon.coins, pendingGuest?.coins ?? 0),
          })

          const savedLang = (profile?.language as LanguageCode) || get().language
          let mergedEconomy = hydrateEconomyFromCloud(fbUser.uid, localEcon, profile)
          if (pendingGuest) {
            mergedEconomy = {
              ...mergedEconomy,
              coins: Math.max(mergedEconomy.coins, pendingGuest.coins),
              unlockedTables: Array.from(
                new Set([...mergedEconomy.unlockedTables, ...pendingGuest.unlockedTables]),
              ),
              unlockedTiles: Array.from(
                new Set([...mergedEconomy.unlockedTiles, ...pendingGuest.unlockedTiles]),
              ),
              unlockedCosmetics: Array.from(
                new Set([...mergedEconomy.unlockedCosmetics, ...pendingGuest.unlockedCosmetics]),
              ),
            }
          }
          saveEconomyStorage(mergedEconomy, fbUser.uid)
          if (pendingGuest || (profile && !profile.economy_sync)) {
            void syncEconomyToCloud(fbUser.uid, false, mergedEconomy)
          }
          if (pendingGuest) {
            saveGuestUserStorage(null)
          }
          void i18n.changeLanguage(savedLang)

          const restoredRoomId = await checkRestorableRoomId(fbUser.uid)
          const restoredBot = !restoredRoomId ? readRestorableBotMatch() : null

          let hydratedUser: UserProfile = {
            id: fbUser.uid,
            username:
              profile?.username ??
              fbUser.displayName ??
              fbUser.email?.split('@')[0] ??
              'Oyunçu',
            email: fbUser.email ?? undefined,
            isGuest: false,
            rating: profile?.rating ?? 1000,
            wins: profile?.wins ?? 0,
            losses: profile?.losses ?? 0,
            streak: profile?.streak ?? 0,
            avatarId:
              (profile?.avatar_id as AvatarPresetId) ||
              pendingGuest?.avatarId ||
              'classic-domino',
            avatarUrl:
              typeof profile?.avatar_url === 'string'
                ? profile.avatar_url
                : (pendingGuest?.avatarUrl ?? null),
            frameId:
              (profile?.frame_id as ProfileFrameId) ||
              pendingGuest?.frameId ||
              'frame-starter',
          }

          if (!restoredRoomId) {
            hydratedUser = await processPendingRankedForfeit(fbUser.uid, hydratedUser)
          }

          set({
            language: savedLang,
            economy: mergedEconomy,
            tileTheme:
              (profile?.tile_theme as TileThemeId) ||
              pendingGuest?.tileTheme ||
              get().tileTheme,
            tableTheme:
              (profile?.table_theme as TableThemeId) ||
              pendingGuest?.tableTheme ||
              get().tableTheme,
            dominoVariant: restoredBot?.dominoVariant ?? get().dominoVariant,
            botDifficulty: restoredBot?.botDifficulty ?? get().botDifficulty,
            user: hydratedUser,
            activeRoomId: restoredRoomId,
            screen: restoredRoomId
              ? 'online-game'
              : restoredBot
                ? 'table-preview'
                : 'home',
          })
          attachCloudLiveSync(fbUser.uid)
        } catch (err) {
          console.error('Auth state hydration error:', err)
        } finally {
          finish()
        }
      })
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
    void syncEconomyToCloud(currentUser?.id, currentUser?.isGuest, nextEcon)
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
    set({ user: guestUser, economy: loadEconomyStorage(guestUser?.id), screen: 'home' })
  },

  loginWithGoogle: async () => {
    if (!isFirebaseConfigured) {
      return { error: 'Firebase bağlantısı konfiqurasiya edilməyib.' }
    }
    try {
      const cred = await signInWithPopup(auth, googleProvider)
      const fbUser = cred.user
      const localLoginEcon = loadEconomyStorage(fbUser.uid)
      const pendingGuest = consumePendingGuestMigration(fbUser.email)
      const profile = await loadOrCreateProfile(
        fbUser,
        fbUser.displayName ?? undefined,
        {
          tileTheme: pendingGuest?.tileTheme ?? get().tileTheme,
          tableTheme: pendingGuest?.tableTheme ?? get().tableTheme,
          language: get().language,
          coins: Math.max(localLoginEcon.coins, pendingGuest?.coins ?? 0),
        },
      )

      const savedLang = (profile?.language as LanguageCode) || get().language
      void i18n.changeLanguage(savedLang)
      let loginEcon = hydrateEconomyFromCloud(fbUser.uid, localLoginEcon, profile)
      if (pendingGuest) {
        loginEcon = {
          ...loginEcon,
          coins: Math.max(loginEcon.coins, pendingGuest.coins),
          unlockedTables: Array.from(
            new Set([...loginEcon.unlockedTables, ...pendingGuest.unlockedTables]),
          ),
          unlockedTiles: Array.from(
            new Set([...loginEcon.unlockedTiles, ...pendingGuest.unlockedTiles]),
          ),
          unlockedCosmetics: Array.from(
            new Set([...loginEcon.unlockedCosmetics, ...pendingGuest.unlockedCosmetics]),
          ),
        }
      }
      saveEconomyStorage(loginEcon, fbUser.uid)
      if (pendingGuest || (profile && !profile.economy_sync)) {
        void syncEconomyToCloud(fbUser.uid, false, loginEcon)
      }
      saveGuestUserStorage(null)

      let loggedInUser: UserProfile = {
        id: fbUser.uid,
        username:
          profile?.username ??
          fbUser.displayName ??
          fbUser.email?.split('@')[0] ??
          'Oyunçu',
        email: fbUser.email ?? undefined,
        isGuest: false,
        rating: profile?.rating ?? 1000,
        wins: profile?.wins ?? 0,
        losses: profile?.losses ?? 0,
        streak: profile?.streak ?? 0,
        avatarId:
          (profile?.avatar_id as AvatarPresetId) ||
          pendingGuest?.avatarId ||
          'classic-domino',
        avatarUrl:
          typeof profile?.avatar_url === 'string'
            ? profile.avatar_url
            : (pendingGuest?.avatarUrl ?? null),
        frameId:
          (profile?.frame_id as ProfileFrameId) ||
          pendingGuest?.frameId ||
          'frame-starter',
      }
      loggedInUser = await processPendingRankedForfeit(fbUser.uid, loggedInUser)

      set({
        language: savedLang,
        economy: loginEcon,
        tileTheme:
          (profile?.tile_theme as TileThemeId) ||
          pendingGuest?.tileTheme ||
          get().tileTheme,
        tableTheme:
          (profile?.table_theme as TableThemeId) ||
          pendingGuest?.tableTheme ||
          get().tableTheme,
        user: loggedInUser,
        screen: 'home',
      })
      attachCloudLiveSync(fbUser.uid)

      return { error: null }
    } catch (err) {
      const e = err as { code?: string; message?: string }
      return {
        error: mapAuthError(e?.message ?? 'Google ilə giriş zamanı xəta baş verdi.', e?.code),
      }
    }
  },

  loginWithEmail: async (email, password) => {
    if (!isFirebaseConfigured) {
      return { error: 'Firebase bağlantısı konfiqurasiya edilməyib.' }
    }

    const cleanEmail = email.trim()
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password)
      const fbUser = cred.user
      if (!fbUser.emailVerified) {
        try {
          await sendEmailVerification(fbUser)
        } catch {
          // ignore throttled verification resend
        }
        await signOut(auth)
        return {
          error:
            'E-poçt ünvanınız hələ təsdiqlənməyib. Təsdiq linki göndərildi və ya "Google ilə daxil ol" seçin.',
        }
      }

      const localLoginEcon = loadEconomyStorage(fbUser.uid)
      const pendingGuest = consumePendingGuestMigration(fbUser.email ?? cleanEmail)
      const profile = await loadOrCreateProfile(
        fbUser,
        fbUser.displayName ?? undefined,
        {
          tileTheme: pendingGuest?.tileTheme ?? get().tileTheme,
          tableTheme: pendingGuest?.tableTheme ?? get().tableTheme,
          language: get().language,
          coins: Math.max(localLoginEcon.coins, pendingGuest?.coins ?? 0),
        },
      )

      const savedLang = (profile?.language as LanguageCode) || get().language
      void i18n.changeLanguage(savedLang)
      let loginEcon = hydrateEconomyFromCloud(fbUser.uid, localLoginEcon, profile)
      if (pendingGuest) {
        loginEcon = {
          ...loginEcon,
          coins: Math.max(loginEcon.coins, pendingGuest.coins),
          unlockedTables: Array.from(
            new Set([...loginEcon.unlockedTables, ...pendingGuest.unlockedTables]),
          ),
          unlockedTiles: Array.from(
            new Set([...loginEcon.unlockedTiles, ...pendingGuest.unlockedTiles]),
          ),
          unlockedCosmetics: Array.from(
            new Set([...loginEcon.unlockedCosmetics, ...pendingGuest.unlockedCosmetics]),
          ),
        }
      }
      saveEconomyStorage(loginEcon, fbUser.uid)
      if (pendingGuest || (profile && !profile.economy_sync)) {
        void syncEconomyToCloud(fbUser.uid, false, loginEcon)
      }
      saveGuestUserStorage(null)

      let loggedInUser: UserProfile = {
        id: fbUser.uid,
        username: profile?.username ?? fbUser.displayName ?? cleanEmail.split('@')[0],
        email: fbUser.email ?? cleanEmail,
        isGuest: false,
        rating: profile?.rating ?? 1000,
        wins: profile?.wins ?? 0,
        losses: profile?.losses ?? 0,
        streak: profile?.streak ?? 0,
        avatarId:
          (profile?.avatar_id as AvatarPresetId) ||
          pendingGuest?.avatarId ||
          'classic-domino',
        avatarUrl:
          typeof profile?.avatar_url === 'string'
            ? profile.avatar_url
            : (pendingGuest?.avatarUrl ?? null),
        frameId:
          (profile?.frame_id as ProfileFrameId) ||
          pendingGuest?.frameId ||
          'frame-starter',
      }
      loggedInUser = await processPendingRankedForfeit(fbUser.uid, loggedInUser)

      set({
        language: savedLang,
        economy: loginEcon,
        tileTheme:
          (profile?.tile_theme as TileThemeId) ||
          pendingGuest?.tileTheme ||
          get().tileTheme,
        tableTheme:
          (profile?.table_theme as TableThemeId) ||
          pendingGuest?.tableTheme ||
          get().tableTheme,
        user: loggedInUser,
        screen: 'home',
      })
      attachCloudLiveSync(fbUser.uid)

      return { error: null }
    } catch (err) {
      const e = err as { code?: string; message?: string }
      return {
        error: mapAuthError(e?.message ?? 'Giriş zamanı xəta baş verdi.', e?.code),
      }
    }
  },

  registerWithEmail: async (username, email, password) => {
    if (!isFirebaseConfigured) {
      return { error: 'Firebase bağlantısı konfiqurasiya edilməyib.' }
    }

    const cleanUsername = username.trim()
    const cleanEmail = email.trim()

    if (cleanUsername.length < 3) {
      return { error: 'İstifadəçi adı ən azı 3 simvol olmalıdır.' }
    }
    if (password.length < 6) {
      return { error: 'Şifrə ən azı 6 simvoldan ibarət olmalıdır.' }
    }

    const currentGuest = get().user?.isGuest ? get().user : null
    const currentGuestEcon = get().economy
    const guestCoins = currentGuest ? currentGuestEcon.coins : 150

    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password)
      const fbUser = cred.user
      await fbUpdateProfile(fbUser, { displayName: cleanUsername })
      if (!fbUser.emailVerified) {
        if (currentGuest) {
          savePendingGuestMigration(cleanEmail, {
            coins: currentGuestEcon.coins,
            unlockedTables: currentGuestEcon.unlockedTables,
            unlockedTiles: currentGuestEcon.unlockedTiles,
            unlockedCosmetics: currentGuestEcon.unlockedCosmetics,
            tileTheme: get().tileTheme,
            tableTheme: get().tableTheme,
            avatarId: currentGuest.avatarId,
            avatarUrl: currentGuest.avatarUrl ?? null,
            frameId: currentGuest.frameId,
          })
        }
        try {
          await sendEmailVerification(fbUser)
        } catch {
          // ignore email send issue
        }
        await signOut(auth)
        return {
          error: null,
          message:
            'Qeydiyyat tamamlandı! E-poçt ünvanınıza təsdiq linki göndərildi (Spam qovluğunu da yoxlayın). Təsdiqlədikdən sonra e-poçt və şifrə ilə daxil ola bilərsiniz.',
        }
      }

      const profile = await loadOrCreateProfile(fbUser, cleanUsername, {
        tileTheme: get().tileTheme,
        tableTheme: get().tableTheme,
        language: get().language,
        coins: Math.max(guestCoins, loadEconomyStorage(fbUser.uid).coins),
      })

      const regEcon = hydrateEconomyFromCloud(
        fbUser.uid,
        loadEconomyStorage(fbUser.uid),
        profile,
      )
      saveEconomyStorage(regEcon, fbUser.uid)
      saveGuestUserStorage(null)

      set({
        economy: regEcon,
        user: {
          id: fbUser.uid,
          username: profile?.username ?? cleanUsername,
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
      attachCloudLiveSync(fbUser.uid)

      return { error: null }
    } catch (err) {
      const e = err as { code?: string; message?: string }
      return {
        error: mapAuthError(e?.message ?? 'Qeydiyyat zamanı xəta baş verdi.', e?.code),
      }
    }
  },

  resetPasswordWithEmail: async (email) => {
    if (!isFirebaseConfigured) {
      return { error: 'Firebase bağlantısı konfiqurasiya edilməyib.' }
    }
    const cleanEmail = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { error: 'Şifrə sıfırlama linki üçün əvvəlcə e-poçt ünvanınızı daxil edin.' }
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail)
      return {
        error: null,
        message:
          'Şifrə sıfırlama linki e-poçt ünvanınıza göndərildi. Gələn qutusu və Spam qovluğunu yoxlayın.',
      }
    } catch (err) {
      const e = err as { code?: string; message?: string }
      return {
        error: mapAuthError(e?.message ?? 'Şifrə sıfırlama sorğusu göndərilmədi.', e?.code),
      }
    }
  },

  logout: async () => {
    detachCloudLiveSync()
    const _leavingUser = get().user
    if (_leavingUser?.id && !_leavingUser.isGuest) {
      await touchPlayerLastSeen(_leavingUser.id, false)
    }
    if (isFirebaseConfigured) {
      try {
        await signOut(auth)
      } catch {
        // ignore signOut error
      }
    }
    clearBotMatchStorage()
    saveActiveRoomStorage(null)
    saveGuestUserStorage(null)
    saveAdminSessionFlag(false)
    set({
      user: null,
      isAdmin: false,
      heldWheelCoins: 0,
      economy: createInitialEconomy(),
      activeRoomId: null,
      screen: 'auth',
    })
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

    if (!isFirebaseConfigured || !current.id) {
      return { error: 'Firebase bağlantısı tapılmadı.' }
    }

    const q = query(
      collection(db, 'profiles'),
      where('usernameLower', '==', clean.toLowerCase()),
      limit(5),
    )
    const takenSnap = await getDocs(q)
    const takenByOther = takenSnap.docs.some((d) => d.id !== current.id)
    if (takenByOther) {
      return { error: 'Bu istifadəçi adı artıq başqa oyunçu tərəfindən tutulub.' }
    }

    try {
      await syncProfileFields(current.id, {
        username: clean,
        usernameLower: clean.toLowerCase(),
      })
      if (auth.currentUser) {
        await fbUpdateProfile(auth.currentUser, { displayName: clean })
      }
    } catch (err) {
      const e = err as { code?: string; message?: string }
      return { error: mapAuthError(e?.message ?? 'Ad yenilənmədi.', e?.code) }
    }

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
    if (!isFirebaseConfigured || !auth.currentUser) {
      return { error: 'Firebase bağlantısı tapılmadı.' }
    }

    const clean = newEmail.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return { error: 'Düzgün Gmail / e-poçt ünvanı daxil edin.' }
    }
    if (clean === current.email?.toLowerCase()) {
      return { error: 'Yeni e-poçt ünvanı hazırkı ilə eynidir.' }
    }

    try {
      await fbUpdateEmail(auth.currentUser, clean)
      await syncPrivateUserRecord(current.id, clean)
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
    } catch (err) {
      const e = err as { code?: string; message?: string }
      return { error: mapAuthError(e?.message ?? 'E-poçt yenilənmədi.', e?.code) }
    }
  },

  updatePassword: async (currentPassword, newPassword) => {
    const current = get().user
    if (!current || current.isGuest) {
      return { error: 'Qonaq hesabında şifrə təyin edilə bilməz.' }
    }
    if (!isFirebaseConfigured || !auth.currentUser) {
      return { error: 'Firebase bağlantısı tapılmadı.' }
    }
    if (newPassword.length < 6) {
      return { error: 'Yeni şifrə ən azı 6 simvoldan ibarət olmalıdır.' }
    }

    const fbUser = auth.currentUser
    const hasPasswordProvider = fbUser.providerData.some(
      (p) => p.providerId === 'password',
    )

    if (hasPasswordProvider) {
      if (!currentPassword) {
        return { error: 'Cari şifrəni daxil edin.' }
      }
      if (currentPassword === newPassword) {
        return { error: 'Yeni şifrə köhnə şifrə ilə eyni ola bilməz.' }
      }
      try {
        const targetEmail = fbUser.email || current.email
        if (targetEmail) {
          const cred = EmailAuthProvider.credential(targetEmail, currentPassword)
          await reauthenticateWithCredential(fbUser, cred)
        }
        await fbUpdatePassword(fbUser, newPassword)
        return { error: null, message: 'Şifrə uğurla yeniləndi!' }
      } catch (err) {
        const e = err as { code?: string; message?: string }
        if (e?.code === 'auth/wrong-password' || e?.code === 'auth/invalid-credential') {
          return { error: 'Cari şifrə yanlışdır.' }
        }
        return { error: mapAuthError(e?.message ?? 'Şifrə dəyişdirilmədi.', e?.code) }
      }
    }

    // Google-only existing account: link an Email/Password credential to the SAME uid
    const targetEmail = fbUser.email || current.email
    if (!targetEmail) {
      return { error: 'Hesabınızda e-poçt ünvanı tapılmadı.' }
    }
    const emailCred = EmailAuthProvider.credential(targetEmail, newPassword)
    try {
      await linkWithCredential(fbUser, emailCred)
      return {
        error: null,
        message:
          'Şifrə mövcud hesabınıza əlavə edildi! Artıq həm Google, həm də e-poçt + şifrə ilə daxil ola bilərsiniz.',
      }
    } catch (err) {
      const e = err as { code?: string; message?: string }
      if (e?.code === 'auth/requires-recent-login') {
        try {
          await reauthenticateWithPopup(fbUser, googleProvider)
          await linkWithCredential(fbUser, emailCred)
          return {
            error: null,
            message:
              'Şifrə mövcud hesabınıza əlavə edildi! Artıq həm Google, həm də e-poçt + şifrə ilə daxil ola bilərsiniz.',
          }
        } catch (innerErr) {
          const ie = innerErr as { code?: string; message?: string }
          return { error: mapAuthError(ie?.message ?? 'Şifrə əlavə edilmədi.', ie?.code) }
        }
      }
      return { error: mapAuthError(e?.message ?? 'Şifrə əlavə edilmədi.', e?.code) }
    }
  },

  recordMatchResult: async (won) => {
    const current = get().user
    if (!current) return

    const activeScreen = get().screen
    const activeDiff = get().botDifficulty
    const activeVariant = get().dominoVariant
    const isOnline = activeScreen === 'online-game'

    // Bot matches never inflate/modify ranked ELO, ranked wins/losses, or leaderboard rating.
    let nextWins = current.wins
    let nextLosses = current.losses
    let nextStreak = current.streak
    let nextRating = current.rating

    if (isOnline) {
      const outcome = computeOnlineRatingOutcome(current, won)
      nextWins = outcome.wins
      nextLosses = outcome.losses
      nextStreak = outcome.streak
      nextRating = outcome.rating
    }

    const updatedUser: UserProfile = {
      ...current,
      wins: nextWins,
      losses: nextLosses,
      streak: nextStreak,
      rating: nextRating,
    }

    // Update economy coins (including 2X boost) & daily/weekly quest progress
    const econ = get().economy
    const today = getTodayDateKey()
    const week = getCurrentWeekKey()
    const baseQuests = buildDefaultQuests()

    const prevQuests = econ.quests.map((q) => {
      const def = baseQuests.find((d) => d.id === q.id) ?? q
      if (q.period === 'daily' && econ.dailyDateKey !== today) {
        return { ...def, progress: 0, claimed: false }
      }
      if (q.period === 'weekly' && econ.weeklyKey !== week) {
        return { ...def, progress: 0, claimed: false }
      }
      return q
    })

    const baseDailyVariants = econ.dailyDateKey === today ? econ.dailyVariantsPlayed : []
    const nextDailyVariants = baseDailyVariants.includes(activeVariant)
      ? baseDailyVariants
      : [...baseDailyVariants, activeVariant]

    const baseWeeklyVariants = econ.weeklyKey === week ? econ.weeklyVariantsWon : []
    const nextWeeklyVariants = won
      ? baseWeeklyVariants.includes(activeVariant)
        ? baseWeeklyVariants
        : [...baseWeeklyVariants, activeVariant]
      : baseWeeklyVariants

    const nextQuests = prevQuests.map((q) => {
      if (q.id === 'daily-play-1') {
        return { ...q, progress: Math.min(q.target, q.progress + 1) }
      }
      if (q.id === 'daily-win-2' && won) {
        return { ...q, progress: Math.min(q.target, q.progress + 1) }
      }
      if (q.id === 'daily-variants-2') {
        return { ...q, progress: Math.min(q.target, nextDailyVariants.length) }
      }
      if (q.id === 'daily-hard-win' && won && (isOnline || activeDiff === 'hard' || activeDiff === 'very-hard')) {
        return { ...q, progress: Math.min(q.target, q.progress + 1) }
      }
      if (q.id === 'weekly-wins-15' && won) {
        return { ...q, progress: Math.min(q.target, q.progress + 1) }
      }
      if (q.id === 'weekly-online-5' && won && isOnline) {
        return { ...q, progress: Math.min(q.target, q.progress + 1) }
      }
      if (q.id === 'weekly-variants-3' && won) {
        return { ...q, progress: Math.min(q.target, nextWeeklyVariants.length) }
      }
      if (q.id === 'weekly-streak-4' && isOnline) {
        return { ...q, progress: Math.min(q.target, Math.max(q.progress, nextStreak)) }
      }
      return q
    })

    const baseMatchCoins = won
      ? isOnline
        ? 15
        : activeDiff === 'very-hard'
          ? 10
          : activeDiff === 'hard'
            ? 8
            : activeDiff === 'medium'
              ? 6
              : 4
      : 2
    const consumedDouble = won && econ.doubleCoinsActive
    const earnedCoins = consumedDouble ? baseMatchCoins * 2 : baseMatchCoins

    const nextEcon: EconomyState = {
      ...econ,
      coins: econ.coins + earnedCoins,
      doubleCoinsActive: consumedDouble ? false : econ.doubleCoinsActive,
      dailyDateKey: today,
      weeklyKey: week,
      dailyBonusClaimed: econ.dailyDateKey === today ? econ.dailyBonusClaimed : false,
      dailyVariantsPlayed: nextDailyVariants,
      weeklyVariantsWon: nextWeeklyVariants,
      quests: nextQuests,
    }

    saveEconomyStorage(nextEcon, current.id)
    persistTaskListSnapshot(nextQuests, current.id)
    set({ user: updatedUser, economy: nextEcon })
    if (isOnline) {
      updateExtraPlayerStats(current.id ?? current.username, won, nextStreak)
    }

    if (current.isGuest) {
      saveGuestUserStorage(updatedUser)
    } else if (current.id) {
      const economyPayload = buildCloudEconomyPayload(nextEcon)
      if (isOnline) {
        await syncProfileFields(current.id, {
          wins: nextWins,
          losses: nextLosses,
          streak: nextStreak,
          rating: nextRating,
          ...economyPayload,
        })
      } else {
        void syncEconomyToCloud(current.id, false, nextEcon)
      }
    }
  },
}))
