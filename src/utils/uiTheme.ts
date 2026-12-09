export type UiColorId =
  | 'emerald'
  | 'royal-blue'
  | 'ruby'
  | 'amethyst'
  | 'ocean'
  | 'amber-bronze'

export type UiModeId = 'night' | 'oled' | 'eyecare' | 'day'

export interface UiColorOption {
  id: UiColorId
  name: string
  subtitle: string
  swatch: string
  swatchSecondary: string
}

export interface UiModeOption {
  id: UiModeId
  name: string
  subtitle: string
  badge: string
}

export const UI_COLOR_OPTIONS: UiColorOption[] = [
  {
    id: 'emerald',
    name: 'Zümrüd Yaşıl',
    subtitle: 'Klassik Domino Pro',
    swatch: '#10b981',
    swatchSecondary: '#06281e',
  },
  {
    id: 'royal-blue',
    name: 'Kral Göyü',
    subtitle: 'Dərin safir tonu',
    swatch: '#3b82f6',
    swatchSecondary: '#0a1d3a',
  },
  {
    id: 'ruby',
    name: 'Yaqut Qırmızı',
    subtitle: 'Tünd bordo üslub',
    swatch: '#f43f5e',
    swatchSecondary: '#2d0b16',
  },
  {
    id: 'amethyst',
    name: 'Bənövşəyi',
    subtitle: 'Ametist gecə tonu',
    swatch: '#a855f7',
    swatchSecondary: '#1e0e36',
  },
  {
    id: 'ocean',
    name: 'Okean Firuzə',
    subtitle: 'Sərin dəniz palitrası',
    swatch: '#06b6d4',
    swatchSecondary: '#072730',
  },
  {
    id: 'amber-bronze',
    name: 'Qızılı Kəhrəba',
    subtitle: 'İsti bürünc interfeys',
    swatch: '#f59e0b',
    swatchSecondary: '#261808',
  },
]

export const UI_MODE_OPTIONS: UiModeOption[] = [
  {
    id: 'night',
    name: 'Gecə Rejimi',
    subtitle: 'Klassik tünd və dərin görünüş',
    badge: 'Standart',
  },
  {
    id: 'oled',
    name: 'OLED Qara',
    subtitle: 'AMOLED ekranlar üçün tam qara fon',
    badge: 'AMOLED',
  },
  {
    id: 'eyecare',
    name: 'Göz Qoruyucu',
    subtitle: 'Mavi işığı azaldan isti axşam tonu',
    badge: 'Rahat',
  },
  {
    id: 'day',
    name: 'Gündüz Rejimi',
    subtitle: 'Gün işığı üçün aydın və açıq fon',
    badge: 'İşıqlı',
  },
]

const COLOR_STORAGE_KEY = 'domino_pro_ui_color_v1'
const MODE_STORAGE_KEY = 'domino_pro_ui_mode_v1'
export const UI_THEME_EVENT = 'domino-ui-theme-changed'

interface PaletteTokens {
  bgTop: string
  bgMid: string
  bgBot: string
  headerBg: string
  navBg: string
  cardBg: string
  subcardBg: string
  hoverBg: string
  border: string
  borderStrong: string
  textMain: string
  textMuted: string
  textSubtle: string
  accentTint: string
  accentBorder: string
  accentText: string
  metaTheme: string
}

const NIGHT_COLORS: Record<UiColorId, PaletteTokens> = {
  emerald: {
    bgTop: '#06281e',
    bgMid: '#083427',
    bgBot: '#041913',
    headerBg: 'rgba(4, 26, 19, 0.95)',
    navBg: 'rgba(4, 26, 19, 0.96)',
    cardBg: 'rgba(9, 54, 41, 0.92)',
    subcardBg: '#041d15',
    hoverBg: '#0b3f30',
    border: 'rgba(16, 185, 129, 0.25)',
    borderStrong: 'rgba(251, 191, 36, 0.35)',
    textMain: '#f8fafc',
    textMuted: 'rgba(167, 243, 208, 0.78)',
    textSubtle: 'rgba(167, 243, 208, 0.6)',
    accentTint: 'rgba(16, 185, 129, 0.16)',
    accentBorder: 'rgba(52, 211, 153, 0.35)',
    accentText: '#6ee7b7',
    metaTheme: '#06281e',
  },
  'royal-blue': {
    bgTop: '#081833',
    bgMid: '#0c2347',
    bgBot: '#051024',
    headerBg: 'rgba(6, 18, 40, 0.95)',
    navBg: 'rgba(6, 18, 40, 0.96)',
    cardBg: 'rgba(14, 38, 76, 0.92)',
    subcardBg: '#07142b',
    hoverBg: '#133163',
    border: 'rgba(59, 130, 246, 0.28)',
    borderStrong: 'rgba(96, 165, 250, 0.42)',
    textMain: '#f8fafc',
    textMuted: 'rgba(191, 219, 254, 0.8)',
    textSubtle: 'rgba(147, 197, 253, 0.62)',
    accentTint: 'rgba(59, 130, 246, 0.18)',
    accentBorder: 'rgba(96, 165, 250, 0.38)',
    accentText: '#93c5fd',
    metaTheme: '#081833',
  },
  ruby: {
    bgTop: '#290913',
    bgMid: '#380e1c',
    bgBot: '#1a050c',
    headerBg: 'rgba(28, 6, 13, 0.95)',
    navBg: 'rgba(28, 6, 13, 0.96)',
    cardBg: 'rgba(61, 16, 31, 0.92)',
    subcardBg: '#1f070f',
    hoverBg: '#4f1528',
    border: 'rgba(244, 63, 94, 0.28)',
    borderStrong: 'rgba(251, 113, 133, 0.4)',
    textMain: '#fff1f2',
    textMuted: 'rgba(254, 205, 211, 0.8)',
    textSubtle: 'rgba(253, 164, 175, 0.62)',
    accentTint: 'rgba(244, 63, 94, 0.18)',
    accentBorder: 'rgba(251, 113, 133, 0.38)',
    accentText: '#fda4af',
    metaTheme: '#290913',
  },
  amethyst: {
    bgTop: '#1a0b33',
    bgMid: '#251147',
    bgBot: '#100621',
    headerBg: 'rgba(18, 7, 36, 0.95)',
    navBg: 'rgba(18, 7, 36, 0.96)',
    cardBg: 'rgba(42, 20, 79, 0.92)',
    subcardBg: '#140829',
    hoverBg: '#361966',
    border: 'rgba(168, 85, 247, 0.28)',
    borderStrong: 'rgba(192, 132, 252, 0.4)',
    textMain: '#faf5ff',
    textMuted: 'rgba(233, 213, 255, 0.8)',
    textSubtle: 'rgba(216, 180, 254, 0.62)',
    accentTint: 'rgba(168, 85, 247, 0.18)',
    accentBorder: 'rgba(192, 132, 252, 0.38)',
    accentText: '#d8b4fe',
    metaTheme: '#1a0b33',
  },
  ocean: {
    bgTop: '#06242d',
    bgMid: '#09323d',
    bgBot: '#04171d',
    headerBg: 'rgba(4, 24, 30, 0.95)',
    navBg: 'rgba(4, 24, 30, 0.96)',
    cardBg: 'rgba(11, 56, 68, 0.92)',
    subcardBg: '#051c24',
    hoverBg: '#0f4959',
    border: 'rgba(6, 182, 212, 0.28)',
    borderStrong: 'rgba(34, 211, 238, 0.4)',
    textMain: '#ecfeff',
    textMuted: 'rgba(165, 243, 252, 0.8)',
    textSubtle: 'rgba(103, 232, 249, 0.62)',
    accentTint: 'rgba(6, 182, 212, 0.18)',
    accentBorder: 'rgba(34, 211, 238, 0.38)',
    accentText: '#67e8f9',
    metaTheme: '#06242d',
  },
  'amber-bronze': {
    bgTop: '#241607',
    bgMid: '#331f0a',
    bgBot: '#170d04',
    headerBg: 'rgba(24, 14, 4, 0.95)',
    navBg: 'rgba(24, 14, 4, 0.96)',
    cardBg: 'rgba(56, 35, 12, 0.92)',
    subcardBg: '#1c1105',
    hoverBg: '#4a2e10',
    border: 'rgba(245, 158, 11, 0.28)',
    borderStrong: 'rgba(251, 191, 36, 0.42)',
    textMain: '#fffbeb',
    textMuted: 'rgba(253, 230, 138, 0.8)',
    textSubtle: 'rgba(252, 211, 77, 0.62)',
    accentTint: 'rgba(245, 158, 11, 0.18)',
    accentBorder: 'rgba(251, 191, 36, 0.4)',
    accentText: '#fcd34d',
    metaTheme: '#241607',
  },
}

function buildTokens(color: UiColorId, mode: UiModeId): PaletteTokens {
  const base = NIGHT_COLORS[color] ?? NIGHT_COLORS.emerald

  if (mode === 'night') {
    return base
  }

  if (mode === 'oled') {
    return {
      ...base,
      bgTop: '#000000',
      bgMid: '#030304',
      bgBot: '#000000',
      headerBg: 'rgba(0, 0, 0, 0.97)',
      navBg: 'rgba(0, 0, 0, 0.98)',
      cardBg: 'rgba(12, 13, 16, 0.96)',
      subcardBg: '#060709',
      hoverBg: '#14171c',
      metaTheme: '#000000',
    }
  }

  if (mode === 'eyecare') {
    const warmAccents: Record<UiColorId, { tint: string; border: string; text: string }> = {
      emerald: { tint: 'rgba(132, 204, 22, 0.16)', border: 'rgba(163, 230, 53, 0.34)', text: '#bef264' },
      'royal-blue': { tint: 'rgba(56, 189, 248, 0.16)', border: 'rgba(125, 211, 252, 0.34)', text: '#bae6fd' },
      ruby: { tint: 'rgba(251, 113, 133, 0.16)', border: 'rgba(253, 164, 175, 0.34)', text: '#fecdd3' },
      amethyst: { tint: 'rgba(192, 132, 252, 0.16)', border: 'rgba(216, 180, 254, 0.34)', text: '#e9d5ff' },
      ocean: { tint: 'rgba(45, 212, 191, 0.16)', border: 'rgba(94, 234, 212, 0.34)', text: '#99f6e4' },
      'amber-bronze': { tint: 'rgba(245, 158, 11, 0.2)', border: 'rgba(251, 191, 36, 0.4)', text: '#fde68a' },
    }
    const wa = warmAccents[color] ?? warmAccents.emerald
    return {
      bgTop: '#1f1912',
      bgMid: '#292117',
      bgBot: '#17120c',
      headerBg: 'rgba(24, 19, 13, 0.96)',
      navBg: 'rgba(24, 19, 13, 0.97)',
      cardBg: 'rgba(46, 37, 26, 0.94)',
      subcardBg: '#1c160f',
      hoverBg: '#3b2f21',
      border: wa.border,
      borderStrong: 'rgba(245, 158, 11, 0.42)',
      textMain: '#f5efe6',
      textMuted: 'rgba(235, 220, 198, 0.82)',
      textSubtle: 'rgba(214, 194, 165, 0.65)',
      accentTint: wa.tint,
      accentBorder: wa.border,
      accentText: wa.text,
      metaTheme: '#1f1912',
    }
  }

  // Day (Light) Mode
  const dayTints: Record<UiColorId, { bgTop: string; bgBot: string; border: string; tint: string; text: string }> = {
    emerald: {
      bgTop: '#eef6f2',
      bgBot: '#e2efe9',
      border: 'rgba(16, 185, 129, 0.28)',
      tint: 'rgba(16, 185, 129, 0.13)',
      text: '#047857',
    },
    'royal-blue': {
      bgTop: '#eef4fc',
      bgBot: '#e2ecfa',
      border: 'rgba(59, 130, 246, 0.28)',
      tint: 'rgba(59, 130, 246, 0.13)',
      text: '#1d4ed8',
    },
    ruby: {
      bgTop: '#fdf1f3',
      bgBot: '#fae4e8',
      border: 'rgba(244, 63, 94, 0.28)',
      tint: 'rgba(244, 63, 94, 0.13)',
      text: '#be123c',
    },
    amethyst: {
      bgTop: '#f5f0fc',
      bgBot: '#ece3fa',
      border: 'rgba(168, 85, 247, 0.28)',
      tint: 'rgba(168, 85, 247, 0.13)',
      text: '#7e22ce',
    },
    ocean: {
      bgTop: '#edf8fa',
      bgBot: '#dff2f6',
      border: 'rgba(6, 182, 212, 0.28)',
      tint: 'rgba(6, 182, 212, 0.13)',
      text: '#0e7490',
    },
    'amber-bronze': {
      bgTop: '#fbf6ec',
      bgBot: '#f5ecda',
      border: 'rgba(217, 119, 6, 0.28)',
      tint: 'rgba(245, 158, 11, 0.15)',
      text: '#b45309',
    },
  }
  const dt = dayTints[color] ?? dayTints.emerald
  return {
    bgTop: dt.bgTop,
    bgMid: '#f8fafc',
    bgBot: dt.bgBot,
    headerBg: 'rgba(255, 255, 255, 0.94)',
    navBg: 'rgba(255, 255, 255, 0.96)',
    cardBg: 'rgba(255, 255, 255, 0.96)',
    subcardBg: '#f1f5f9',
    hoverBg: '#e2e8f0',
    border: dt.border,
    borderStrong: 'rgba(217, 119, 6, 0.45)',
    textMain: '#0f172a',
    textMuted: '#334155',
    textSubtle: '#64748b',
    accentTint: dt.tint,
    accentBorder: dt.border,
    accentText: dt.text,
    metaTheme: dt.bgTop,
  }
}

export function getSavedUiColor(): UiColorId {
  try {
    const raw = localStorage.getItem(COLOR_STORAGE_KEY) as UiColorId | null
    if (raw && UI_COLOR_OPTIONS.some((c) => c.id === raw)) return raw
  } catch {
    // ignore storage errors
  }
  return 'emerald'
}

export function getSavedUiMode(): UiModeId {
  try {
    const raw = localStorage.getItem(MODE_STORAGE_KEY) as UiModeId | null
    if (raw && UI_MODE_OPTIONS.some((m) => m.id === raw)) return raw
  } catch {
    // ignore storage errors
  }
  return 'night'
}

export function applyUiTheme(color: UiColorId, mode: UiModeId): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const tokens = buildTokens(color, mode)

  root.setAttribute('data-ui-color', color)
  root.setAttribute('data-ui-mode', mode)

  root.style.setProperty('--ui-bg-top', tokens.bgTop)
  root.style.setProperty('--ui-bg-mid', tokens.bgMid)
  root.style.setProperty('--ui-bg-bot', tokens.bgBot)
  root.style.setProperty('--ui-header-bg', tokens.headerBg)
  root.style.setProperty('--ui-nav-bg', tokens.navBg)
  root.style.setProperty('--ui-card-bg', tokens.cardBg)
  root.style.setProperty('--ui-subcard-bg', tokens.subcardBg)
  root.style.setProperty('--ui-hover-bg', tokens.hoverBg)
  root.style.setProperty('--ui-border', tokens.border)
  root.style.setProperty('--ui-border-strong', tokens.borderStrong)
  root.style.setProperty('--ui-text-main', tokens.textMain)
  root.style.setProperty('--ui-text-muted', tokens.textMuted)
  root.style.setProperty('--ui-text-subtle', tokens.textSubtle)
  root.style.setProperty('--ui-accent-tint', tokens.accentTint)
  root.style.setProperty('--ui-accent-border', tokens.accentBorder)
  root.style.setProperty('--ui-accent-text', tokens.accentText)

  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', tokens.metaTheme)
  }
}

export function setUiColor(color: UiColorId): void {
  try {
    localStorage.setItem(COLOR_STORAGE_KEY, color)
  } catch {
    // ignore
  }
  const mode = getSavedUiMode()
  applyUiTheme(color, mode)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UI_THEME_EVENT, { detail: { color, mode } }))
  }
}

export function setUiMode(mode: UiModeId): void {
  try {
    localStorage.setItem(MODE_STORAGE_KEY, mode)
  } catch {
    // ignore
  }
  const color = getSavedUiColor()
  applyUiTheme(color, mode)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UI_THEME_EVENT, { detail: { color, mode } }))
  }
}

export function initUiTheme(): { color: UiColorId; mode: UiModeId } {
  const color = getSavedUiColor()
  const mode = getSavedUiMode()
  applyUiTheme(color, mode)
  return { color, mode }
}

// Auto-initialize immediately on load
initUiTheme()
