import { create } from 'zustand'
import i18n from 'i18next'
import { supabase } from '../lib/supabase'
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

const ACTIVE_ROOM_STORAGE_KEY = 'domino_active_room_id'
const GUEST_USER_STORAGE_KEY = 'domino_guest_user'

function saveActiveRoomStorage(roomId: string | null) {
  if (typeof window === 'undefined') return
  try {
    if (roomId) {
      window.localStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, roomId)
    } else {
      window.localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

function readActiveRoomStorage(): string | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage.getItem(ACTIVE_ROOM_STORAGE_KEY)
  } catch {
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
  if (!userId || !supabase) return null

  const savedRoomId = readActiveRoomStorage()
  if (savedRoomId) {
    const { data: roomRow } = await supabase
      .from('game_rooms')
      .select('id, status, host_id, guest_id, game_state')
      .eq('id', savedRoomId)
      .maybeSingle()

    const closed = Boolean(
      (roomRow?.game_state as { closedByOpponent?: boolean } | null)
        ?.closedByOpponent,
    )

    if (
      roomRow &&
      roomRow.status !== 'finished' &&
      !closed &&
      (roomRow.host_id === userId || roomRow.guest_id === userId)
    ) {
      return roomRow.id as string
    }
    saveActiveRoomStorage(null)
  }

  const { data: recentRooms } = await supabase
    .from('game_rooms')
    .select('id, status, host_id, guest_id, game_state, updated_at')
    .or(`host_id.eq.${userId},guest_id.eq.${userId}`)
    .in('status', ['waiting', 'playing'])
    .order('updated_at', { ascending: false })
    .limit(1)

  if (recentRooms && recentRooms.length > 0) {
    const latest = recentRooms[0]
    const closed = Boolean(
      (latest.game_state as { closedByOpponent?: boolean } | null)
        ?.closedByOpponent,
    )
    const updatedMs = latest.updated_at
      ? new Date(latest.updated_at as string).getTime()
      : Date.now()
    const isFresh = Date.now() - updatedMs < 30 * 60 * 1000

    if (!closed && isFresh) {
      saveActiveRoomStorage(latest.id as string)
      return latest.id as string
    }
  }

  return null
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
        set({
          user: savedGuest,
          activeRoomId: restoredRoomId,
          screen: restoredRoomId ? 'online-game' : 'home',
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

    set({
      language: savedLang,
      tileTheme: (profile?.tile_theme as TileThemeId) || get().tileTheme,
      tableTheme: (profile?.table_theme as TableThemeId) || get().tableTheme,
      user: {
        id: session.user.id,
        username:
          profile?.username ??
          metaUsername ??
          session.user.email?.split('@')[0] ??
          'Oyunçu',
        email: profile?.email ?? session.user.email ?? undefined,
        isGuest: false,
        rating: profile?.rating ?? 1000,
        wins: profile?.wins ?? 0,
        losses: profile?.losses ?? 0,
        streak: profile?.streak ?? 0,
      },
      activeRoomId: restoredRoomId,
      screen: restoredRoomId ? 'online-game' : 'home',
    })
  },

  setScreen: (screen) => set({ screen }),

  setActiveRoomId: (activeRoomId) => {
    saveActiveRoomStorage(activeRoomId)
    set({ activeRoomId })
  },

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
    saveActiveRoomStorage(null); saveGuestUserStorage(null); set({ user: null, activeRoomId: null, screen: 'auth' })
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

  recordMatchResult: async (won) => {
    const current = get().user
    if (!current) return

    const nextWins = won ? current.wins + 1 : current.wins
    const nextLosses = !won ? current.losses + 1 : current.losses
    const nextStreak = won ? current.streak + 1 : 0
    const nextRating = won
      ? current.rating + 18
      : Math.max(800, current.rating - 12)

    set({
      user: {
        ...current,
        wins: nextWins,
        losses: nextLosses,
        streak: nextStreak,
        rating: nextRating,
      },
    })

    if (!current.isGuest && current.id) {
      await syncProfileFields(current.id, {
        wins: nextWins,
        losses: nextLosses,
        streak: nextStreak,
        rating: nextRating,
      })
    }
  },
}))