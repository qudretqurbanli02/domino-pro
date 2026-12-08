import { create } from 'zustand'
import i18n from 'i18next'
import { supabase } from '../lib/supabase'
import { updateExtraPlayerStats } from '../utils/playerRanks'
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
}

interface AuthResult {
  error: string | null
}

interface AppState {
  screen: ScreenId
  language: LanguageCode
  user: UserProfile | null
  tileTheme: TileThemeId
  tableTheme: TableThemeId
  botDifficulty: BotDifficultyId
  dominoVariant: DominoVariantId
  soundEnabled: boolean
  activeRoomId: string | null

  initAuth: () => Promise<void>
  setScreen: (screen: ScreenId) => void
  setActiveRoomId: (roomId: string | null) => void
  setLanguage: (lang: LanguageCode) => void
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

async function syncProfileFields(
  userId: string,
  fields: Record<string, string | number>,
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

export const useAppStore = create<AppState>((set, get) => ({
  screen: 'splash',
  language: 'az',
  user: null,
  tileTheme: 'ivory',
  tableTheme: 'emerald',
  botDifficulty: 'medium',
  dominoVariant: 'classic-draw',
  soundEnabled: true,
  activeRoomId: null,

  initAuth: async () => {
    if (!supabase) {
      const savedGuest = readGuestUserStorage()
      if (savedGuest) {
        set({ user: savedGuest, screen: 'home' })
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
    void i18n.changeLanguage(savedLang)

    const restoredRoomId = await checkRestorableRoomId(session.user.id)
    const restoredBot = !restoredRoomId ? readRestorableBotMatch() : null

    set({
      language: savedLang,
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
    set({
      user: guestUser,
      screen: 'home',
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

    set({
      language: savedLang,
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