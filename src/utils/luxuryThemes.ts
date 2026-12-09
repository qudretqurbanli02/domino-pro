export type LuxuryTier = 'standard' | 'premium' | 'royal' | 'mythic'

export interface LuxuryTableVisualMeta {
  tier: LuxuryTier
  badgeLabel: string
  badgeClass: string
  subtitle: string
  cardClass: string
  surfaceBg: string
  outerTrimGradient: string
  innerBorderColor: string
  cornerAccentColor: string
  spotlightColor: string
  crestColor: string
  hasShimmer: boolean
  hasSparkles: boolean
}

export interface LuxuryTileVisualMeta {
  tier: LuxuryTier
  badgeLabel: string
  badgeClass: string
  subtitle: string
  cardClass: string
  stageBg: string
  tileFaceBg: string
  tileBorderColor: string
  tileBevelShadow: string
  pipColor: string
  pipGlow: string
  dividerColor: string
  spinnerColor: string
  hasShimmer: boolean
  hasSparkles: boolean
  isMarble?: boolean
}

export function resolveTierByIdAndPrice(id: string, price: number): LuxuryTier {
  const key = id.toLowerCase()
  if (
    price >= 2500 ||
    /(diamond|platinum|empire|vip|mythic|ruby|emerald)/.test(key)
  ) {
    return 'mythic'
  }
  if (
    price >= 900 ||
    /(gold|royal|palace|obsidian|crimson|crystal|turquoise|sapphire|sultan|velvet|mahogany)/.test(key)
  ) {
    return 'royal'
  }
  if (price > 0 || !/(classic|default|standard|green|ivory|white)/.test(key)) {
    return 'premium'
  }
  return 'standard'
}

export function getLuxuryTableMeta(id: string, price = 0): LuxuryTableVisualMeta {
  const key = id.toLowerCase()
  const tier = resolveTierByIdAndPrice(key, price)

  if (key.includes('diamond') || key.includes('vip') || key.includes('platinum')) {
    return {
      tier: 'mythic',
      badgeLabel: 'VIP PRO MAX 💎',
      badgeClass:
        'bg-gradient-to-r from-cyan-300 via-sky-200 to-amber-200 text-[#051b24] border border-white/80 shadow-[0_0_16px_rgba(56,189,248,0.65)]',
      subtitle: 'Brilyant Almaz Oyma & Platin Kənarlıq',
      cardClass:
        'bg-gradient-to-b from-[#132c46] via-[#0b1b2e] to-[#060f1a] border-2 border-sky-300/75 promax-mythic-card',
      surfaceBg:
        'radial-gradient(circle at 50% 42%, #1d5c87 0%, #0d3252 55%, #061829 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #e0f2fe 0%, #38bdf8 30%, #fef08a 55%, #0284c7 80%, #f0f9ff 100%)',
      innerBorderColor: 'rgba(186, 230, 253, 0.75)',
      cornerAccentColor: '#7dd3fc',
      spotlightColor: 'rgba(125, 211, 252, 0.36)',
      crestColor: 'rgba(224, 242, 254, 0.34)',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('gold') || key.includes('empire') || key.includes('sultan')) {
    return {
      tier: 'mythic',
      badgeLabel: 'VIP PRO MAX 👑',
      badgeClass:
        'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 text-[#1c1102] border border-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.7)]',
      subtitle: '24K Saf Qızıl İmperiya & Kral Məxməri',
      cardClass:
        'bg-gradient-to-b from-[#2f2108] via-[#1b1204] to-[#0e0902] border-2 border-amber-400/80 promax-mythic-card',
      surfaceBg:
        'radial-gradient(circle at 50% 42%, #784f10 0%, #452a06 58%, #1e1102 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #fef08a 0%, #f59e0b 32%, #fffbeb 52%, #b45309 78%, #fde047 100%)',
      innerBorderColor: 'rgba(253, 224, 71, 0.75)',
      cornerAccentColor: '#fde047',
      spotlightColor: 'rgba(251, 191, 36, 0.36)',
      crestColor: 'rgba(254, 240, 138, 0.32)',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('turquoise') || key.includes('palace') || key.includes('emerald')) {
    return {
      tier: 'royal',
      badgeLabel: 'KRALİYƏT ♛',
      badgeClass:
        'bg-gradient-to-r from-teal-300 to-amber-200 text-[#042320] border border-teal-100/80 shadow-md',
      subtitle: 'Şərq Firuzəsi & Qızıl Nəqqaş Çərçivə',
      cardClass:
        'bg-gradient-to-b from-[#0d3b38] via-[#072422] to-[#041413] border-2 border-teal-300/65 shadow-[0_12px_30px_rgba(20,184,166,0.28)]',
      surfaceBg:
        'radial-gradient(circle at 50% 42%, #0f766e 0%, #115e59 56%, #042f2e 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #fde68a 0%, #2dd4bf 45%, #f59e0b 75%, #99f6e4 100%)',
      innerBorderColor: 'rgba(253, 230, 138, 0.65)',
      cornerAccentColor: '#fcd34d',
      spotlightColor: 'rgba(45, 212, 191, 0.34)',
      crestColor: 'rgba(204, 251, 241, 0.28)',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('obsidian') || key.includes('black') || key.includes('dark') || key.includes('midnight')) {
    return {
      tier: 'royal',
      badgeLabel: 'KRALİYƏT ♛',
      badgeClass:
        'bg-gradient-to-r from-amber-300 to-amber-500 text-[#140d02] border border-amber-200/80 shadow-md',
      subtitle: 'Qara Vulkanik Obsidian & Qızıl Xətt',
      cardClass:
        'bg-gradient-to-b from-[#232329] via-[#131317] to-[#09090b] border-2 border-amber-400/60 shadow-[0_12px_30px_rgba(0,0,0,0.75)]',
      surfaceBg:
        'radial-gradient(circle at 50% 42%, #33333d 0%, #18181f 58%, #09090c 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #fde047 0%, #71717a 35%, #f59e0b 68%, #fef08a 100%)',
      innerBorderColor: 'rgba(251, 191, 36, 0.62)',
      cornerAccentColor: '#fbbf24',
      spotlightColor: 'rgba(251, 191, 36, 0.22)',
      crestColor: 'rgba(253, 224, 71, 0.24)',
      hasShimmer: true,
      hasSparkles: false,
    }
  }

  if (key.includes('crimson') || key.includes('ruby') || key.includes('red') || key.includes('velvet')) {
    return {
      tier: 'royal',
      badgeLabel: 'KRALİYƏT ♛',
      badgeClass:
        'bg-gradient-to-r from-rose-300 via-amber-200 to-rose-400 text-[#26040b] border border-rose-100/80 shadow-md',
      subtitle: 'Sultan Yaqut Məxməri & Qızıl Haşiyə',
      cardClass:
        'bg-gradient-to-b from-[#3d0d19] via-[#24060e] to-[#120307] border-2 border-rose-400/65 shadow-[0_12px_30px_rgba(244,63,94,0.28)]',
      surfaceBg:
        'radial-gradient(circle at 50% 42%, #9f1239 0%, #6b0924 58%, #2e0310 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #fde68a 0%, #fb7185 45%, #d97706 78%, #fecdd3 100%)',
      innerBorderColor: 'rgba(253, 230, 138, 0.6)',
      cornerAccentColor: '#fde047',
      spotlightColor: 'rgba(251, 113, 133, 0.3)',
      crestColor: 'rgba(255, 228, 230, 0.25)',
      hasShimmer: true,
      hasSparkles: false,
    }
  }

  if (key.includes('royal-blue') || key.includes('blue') || key.includes('sapphire') || key.includes('navy')) {
    return {
      tier: 'premium',
      badgeLabel: 'PREMİUM ★',
      badgeClass:
        'bg-gradient-to-r from-sky-300 to-indigo-300 text-[#071530] border border-white/70',
      subtitle: 'Kral Göyü Mahud & Gümüş Çərçivə',
      cardClass:
        'bg-gradient-to-b from-[#112a54] via-[#0a1936] to-[#050d1f] border border-sky-400/55 shadow-[0_10px_24px_rgba(56,189,248,0.22)]',
      surfaceBg:
        'radial-gradient(circle at 50% 42%, #1d4ed8 0%, #1e3a8a 58%, #0f172a 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #e2e8f0 0%, #60a5fa 50%, #cbd5e1 100%)',
      innerBorderColor: 'rgba(147, 197, 253, 0.55)',
      cornerAccentColor: '#93c5fd',
      spotlightColor: 'rgba(96, 165, 250, 0.28)',
      crestColor: 'rgba(219, 234, 254, 0.22)',
      hasShimmer: true,
      hasSparkles: false,
    }
  }

  if (tier !== 'standard') {
    return {
      tier,
      badgeLabel: tier === 'mythic' ? 'VIP PRO MAX 💎' : tier === 'royal' ? 'KRALİYƏT ♛' : 'PREMİUM ★',
      badgeClass:
        'bg-gradient-to-r from-amber-300 to-yellow-400 text-[#041d15] border border-amber-100',
      subtitle: 'Lüks Turnir Səthi & Metal Kənarlıq',
      cardClass:
        'bg-gradient-to-b from-[#143d30] via-[#0a231b] to-[#05130f] border-2 border-amber-400/60 shadow-[0_12px_28px_rgba(251,191,36,0.22)]',
      surfaceBg:
        'radial-gradient(circle at 50% 42%, #059669 0%, #065f46 58%, #022c22 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #fde68a 0%, #34d399 50%, #f59e0b 100%)',
      innerBorderColor: 'rgba(253, 230, 138, 0.55)',
      cornerAccentColor: '#fcd34d',
      spotlightColor: 'rgba(52, 211, 153, 0.26)',
      crestColor: 'rgba(209, 250, 229, 0.2)',
      hasShimmer: true,
      hasSparkles: tier === 'mythic',
    }
  }

  return {
    tier: 'standard',
    badgeLabel: 'KLASSİK',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35',
    subtitle: 'Klassik Klub Yaşıl Mahudu',
    cardClass:
      'bg-gradient-to-b from-[#103529] to-[#071c15] border border-emerald-400/25',
    surfaceBg:
      'radial-gradient(circle at 50% 42%, #047857 0%, #064e3b 62%, #022c22 100%)',
    outerTrimGradient:
      'linear-gradient(135deg, #6ee7b7 0%, #059669 50%, #34d399 100%)',
    innerBorderColor: 'rgba(110, 231, 183, 0.35)',
    cornerAccentColor: '#6ee7b7',
    spotlightColor: 'rgba(16, 185, 129, 0.2)',
    crestColor: 'rgba(167, 243, 208, 0.16)',
    hasShimmer: false,
    hasSparkles: false,
  }
}

export function getLuxuryTileMeta(id: string, price = 0): LuxuryTileVisualMeta {
  const key = id.toLowerCase()
  const tier = resolveTierByIdAndPrice(key, price)

  if (key.includes('platinum') || key.includes('diamond')) {
    return {
      tier: 'mythic',
      badgeLabel: 'VIP PRO MAX 💎',
      badgeClass:
        'bg-gradient-to-r from-cyan-200 via-white to-sky-300 text-[#061826] border border-white shadow-[0_0_16px_rgba(125,211,252,0.75)]',
      subtitle: 'Platin Gövdə & Saf Brilyant Nöqtələr',
      cardClass:
        'bg-gradient-to-b from-[#17314a] via-[#0d1c2e] to-[#060e18] border-2 border-sky-300/80 promax-mythic-card',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(56,189,248,0.34) 0%, rgba(14,116,144,0.16) 55%, rgba(4,12,24,0.92) 100%)',
      tileFaceBg:
        'linear-gradient(145deg, #ffffff 0%, #e0f2fe 38%, #bae6fd 72%, #f8fafc 100%)',
      tileBorderColor: '#7dd3fc',
      tileBevelShadow:
        '0 5px 0 #38bdf8, 0 8px 0 #0369a1, 0 16px 28px rgba(2, 132, 199, 0.55), inset 0 2px 3px rgba(255,255,255,0.95)',
      pipColor: '#0284c7',
      pipGlow: '0 0 8px rgba(56, 189, 248, 0.85)',
      dividerColor: 'linear-gradient(90deg, #0284c7, #38bdf8, #0284c7)',
      spinnerColor: '#f59e0b',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('emerald')) {
    return {
      tier: 'mythic',
      badgeLabel: 'VIP PRO MAX 💎',
      badgeClass:
        'bg-gradient-to-r from-emerald-300 via-amber-200 to-teal-300 text-[#032018] border border-white/80 shadow-[0_0_16px_rgba(52,211,153,0.7)]',
      subtitle: 'Zümrüd Kristal & Qızıl Almaz İşləmə',
      cardClass:
        'bg-gradient-to-b from-[#0d3b2e] via-[#06221a] to-[#03120e] border-2 border-emerald-300/80 promax-mythic-card',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(16,185,129,0.36) 0%, rgba(251,191,36,0.14) 55%, rgba(2,18,14,0.92) 100%)',
      tileFaceBg:
        'linear-gradient(145deg, #10b981 0%, #047857 48%, #022c22 100%)',
      tileBorderColor: '#fde047',
      tileBevelShadow:
        '0 5px 0 #b45309, 0 8px 0 #064e3b, 0 16px 28px rgba(16, 185, 129, 0.5), inset 0 2px 3px rgba(254,240,138,0.7)',
      pipColor: '#fef08a',
      pipGlow: '0 0 8px rgba(253, 224, 71, 0.9)',
      dividerColor: 'linear-gradient(90deg, #f59e0b, #fef08a, #f59e0b)',
      spinnerColor: '#ecfeff',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('ruby') || key.includes('crimson')) {
    return {
      tier: 'mythic',
      badgeLabel: 'VIP PRO MAX 🔥',
      badgeClass:
        'bg-gradient-to-r from-rose-400 via-amber-200 to-red-400 text-[#240308] border border-amber-100 shadow-[0_0_16px_rgba(244,63,94,0.7)]',
      subtitle: 'Alovlu Yaqut Kristal & 24K Qızıl Nöqtə',
      cardClass:
        'bg-gradient-to-b from-[#450a1a] via-[#26050e] to-[#120206] border-2 border-rose-400/80 promax-mythic-card',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(244,63,94,0.36) 0%, rgba(251,191,36,0.15) 55%, rgba(18,2,6,0.94) 100%)',
      tileFaceBg:
        'linear-gradient(145deg, #f43f5e 0%, #be123c 48%, #4c0519 100%)',
      tileBorderColor: '#fde047',
      tileBevelShadow:
        '0 5px 0 #b45309, 0 8px 0 #4c0519, 0 16px 28px rgba(225, 29, 72, 0.52), inset 0 2px 3px rgba(254,240,138,0.65)',
      pipColor: '#fef08a',
      pipGlow: '0 0 8px rgba(253, 224, 71, 0.9)',
      dividerColor: 'linear-gradient(90deg, #f59e0b, #fef08a, #f59e0b)',
      spinnerColor: '#fff1f2',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('gold') || key.includes('royal')) {
    return {
      tier: 'royal',
      badgeLabel: 'KRALİYƏT ♛',
      badgeClass:
        'bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-500 text-[#1c1002] border border-amber-100 shadow-md',
      subtitle: '24K Qızıl Külçə & Dərin Yaqut Xallar',
      cardClass:
        'bg-gradient-to-b from-[#332207] via-[#1d1303] to-[#0f0901] border-2 border-amber-400/75 shadow-[0_12px_32px_rgba(251,191,36,0.32)]',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.34) 0%, rgba(180,83,9,0.16) 55%, rgba(15,9,1,0.94) 100%)',
      tileFaceBg:
        'linear-gradient(145deg, #fef08a 0%, #f59e0b 45%, #b45309 100%)',
      tileBorderColor: '#fffbeb',
      tileBevelShadow:
        '0 5px 0 #92400e, 0 8px 0 #451a03, 0 16px 26px rgba(245, 158, 11, 0.45), inset 0 2px 3px rgba(255,255,255,0.85)',
      pipColor: '#1f1202',
      pipGlow: '0 1px 0 rgba(254, 240, 138, 0.7)',
      dividerColor: 'linear-gradient(90deg, #451a03, #78350f, #451a03)',
      spinnerColor: '#dc2626',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('marble') || key.includes('pearl')) {
    return {
      tier: 'royal',
      badgeLabel: 'KRALİYƏT ♛',
      badgeClass:
        'bg-gradient-to-r from-slate-200 via-amber-100 to-slate-300 text-[#0f172a] border border-white',
      subtitle: 'İtalyan Ağ Mərməri & Qızıl Xətt',
      cardClass:
        'bg-gradient-to-b from-[#26303d] via-[#151b24] to-[#0b0e14] border-2 border-amber-300/60 shadow-[0_12px_28px_rgba(148,163,184,0.26)]',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(226,232,240,0.26) 0%, rgba(251,191,36,0.12) 55%, rgba(11,14,20,0.94) 100%)',
      tileFaceBg:
        'linear-gradient(145deg, #ffffff 0%, #e2e8f0 48%, #cbd5e1 100%)',
      tileBorderColor: '#f59e0b',
      tileBevelShadow:
        '0 5px 0 #b45309, 0 8px 0 #475569, 0 15px 24px rgba(15, 23, 42, 0.55), inset 0 2px 3px rgba(255,255,255,0.95)',
      pipColor: '#b45309',
      pipGlow: '0 0 6px rgba(245, 158, 11, 0.55)',
      dividerColor: 'linear-gradient(90deg, #d97706, #fde047, #d97706)',
      spinnerColor: '#d97706',
      hasShimmer: true,
      hasSparkles: false,
      isMarble: true,
    }
  }

  if (key.includes('black') || key.includes('obsidian') || key.includes('onyx') || key.includes('dark')) {
    return {
      tier: 'premium',
      badgeLabel: 'PREMİUM ★',
      badgeClass:
        'bg-gradient-to-r from-amber-300 to-amber-500 text-[#140d02] border border-amber-100/80',
      subtitle: 'Qara Oniks Daşı & Parlaq Qızıl Xallar',
      cardClass:
        'bg-gradient-to-b from-[#25252b] via-[#141418] to-[#09090b] border border-amber-400/55 shadow-[0_12px_26px_rgba(0,0,0,0.7)]',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.24) 0%, rgba(39,39,42,0.22) 55%, rgba(9,9,11,0.95) 100%)',
      tileFaceBg:
        'linear-gradient(145deg, #3f3f46 0%, #18181b 50%, #09090b 100%)',
      tileBorderColor: '#fbbf24',
      tileBevelShadow:
        '0 5px 0 #92400e, 0 8px 0 #000000, 0 15px 24px rgba(0, 0, 0, 0.75), inset 0 1px 2px rgba(254,240,138,0.45)',
      pipColor: '#fde047',
      pipGlow: '0 0 7px rgba(251, 191, 36, 0.75)',
      dividerColor: 'linear-gradient(90deg, #d97706, #fde047, #d97706)',
      spinnerColor: '#fde047',
      hasShimmer: true,
      hasSparkles: false,
    }
  }

  if (key.includes('walnut') || key.includes('wood') || key.includes('mahogany')) {
    return {
      tier: 'premium',
      badgeLabel: 'PREMİUM ★',
      badgeClass:
        'bg-gradient-to-r from-amber-200 to-orange-300 text-[#271104] border border-amber-100/80',
      subtitle: 'Cilalanmış Qoz Ağacı & Fil Sümüyü Xal',
      cardClass:
        'bg-gradient-to-b from-[#3b2110] via-[#241308] to-[#120903] border border-amber-500/50 shadow-[0_10px_24px_rgba(180,83,9,0.28)]',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(217,119,6,0.28) 0%, rgba(120,53,15,0.2) 55%, rgba(18,9,3,0.94) 100%)',
      tileFaceBg:
        'linear-gradient(145deg, #92400e 0%, #78350f 52%, #451a03 100%)',
      tileBorderColor: '#fcd34d',
      tileBevelShadow:
        '0 5px 0 #451a03, 0 8px 0 #1c0a00, 0 14px 22px rgba(0, 0, 0, 0.65), inset 0 1px 2px rgba(253,230,138,0.45)',
      pipColor: '#fef3c7',
      pipGlow: '0 0 5px rgba(254, 243, 199, 0.5)',
      dividerColor: 'linear-gradient(90deg, #f59e0b, #fef08a, #f59e0b)',
      spinnerColor: '#fde047',
      hasShimmer: false,
      hasSparkles: false,
    }
  }

  if (tier !== 'standard') {
    return {
      tier,
      badgeLabel: tier === 'mythic' ? 'VIP PRO MAX 💎' : tier === 'royal' ? 'KRALİYƏT ♛' : 'PREMİUM ★',
      badgeClass:
        'bg-gradient-to-r from-amber-300 to-yellow-400 text-[#041d15] border border-amber-100',
      subtitle: 'Eksklüziv Turnir Daş Dəsti',
      cardClass:
        'bg-gradient-to-b from-[#163d31] via-[#0b231c] to-[#05130f] border-2 border-amber-400/65 shadow-[0_12px_28px_rgba(251,191,36,0.25)]',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.26) 0%, rgba(6,78,59,0.2) 55%, rgba(4,19,14,0.94) 100%)',
      tileFaceBg:
        'linear-gradient(145deg, #fffbeb 0%, #fef3c7 52%, #fde68a 100%)',
      tileBorderColor: '#f59e0b',
      tileBevelShadow:
        '0 5px 0 #b45309, 0 8px 0 #451a03, 0 14px 22px rgba(0, 0, 0, 0.55), inset 0 2px 2px rgba(255,255,255,0.9)',
      pipColor: '#0f172a',
      pipGlow: 'none',
      dividerColor: 'linear-gradient(90deg, #b45309, #f59e0b, #b45309)',
      spinnerColor: '#d97706',
      hasShimmer: true,
      hasSparkles: tier === 'mythic',
    }
  }

  return {
    tier: 'standard',
    badgeLabel: 'KLASSİK',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35',
    subtitle: 'Klassik Fil Sümüyü Daşlar',
    cardClass:
      'bg-gradient-to-b from-[#103529] to-[#071c15] border border-emerald-400/25',
    stageBg:
      'radial-gradient(circle at 50% 45%, rgba(16,185,129,0.16) 0%, rgba(4,47,36,0.3) 65%, rgba(2,20,15,0.9) 100%)',
    tileFaceBg:
      'linear-gradient(145deg, #ffffff 0%, #f8fafc 55%, #e2e8f0 100%)',
    tileBorderColor: '#cbd5e1',
    tileBevelShadow:
      '0 4px 0 #94a3b8, 0 7px 0 #475569, 0 12px 18px rgba(0, 0, 0, 0.45), inset 0 2px 2px rgba(255,255,255,0.95)',
    pipColor: '#0f172a',
    pipGlow: 'none',
    dividerColor: 'linear-gradient(90deg, #64748b, #334155, #64748b)',
    spinnerColor: '#eab308',
    hasShimmer: false,
    hasSparkles: false,
  }
}
