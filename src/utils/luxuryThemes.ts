export type LuxuryTier = 'standard' | 'classic_plus' | 'premium' | 'vip' | 'mythic'

export interface LuxuryTableVisualMeta {
  tier: LuxuryTier
  badgeLabel: string
  badgeClass: string
  subtitle: string
  cardClass: string
  surfaceBg: string
  outerTrimGradient: string
  tableBaseShadow: string
  innerBorderColor: string
  cornerAccentColor: string
  spotlightColor: string
  crestText: string
  miniTileBg: string
  miniTileBorder: string
  miniPipColor: string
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
  isCyber?: boolean
}

export function getLuxuryTableMeta(id: string, price = 0): LuxuryTableVisualMeta {
  const key = id.toLowerCase()

  if (key.includes('diamond') || key.includes('almaz') || key.includes('vip') || price >= 7000) {
    return {
      tier: 'mythic',
      badgeLabel: 'ƏFSANƏVİ 💎',
      badgeClass:
        'bg-gradient-to-r from-cyan-200 via-white to-amber-200 text-[#041b24] border border-white shadow-[0_0_18px_rgba(125,211,252,0.85)]',
      subtitle: 'Saf Brilyant Almaz & Platin Tac',
      cardClass:
        'bg-gradient-to-b from-[#173a5e] via-[#0b1f36] to-[#050e1a] border-2 border-sky-300/90 promax-mythic-card',
      surfaceBg: 'radial-gradient(circle at 50% 42%, #2563eb 0%, #0e3a5e 52%, #051626 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #ffffff 0%, #38bdf8 26%, #fef08a 50%, #0284c7 76%, #e0f2fe 100%)',
      tableBaseShadow: '0 7px 0 #0369a1, 0 14px 28px rgba(56, 189, 248, 0.58)',
      innerBorderColor: 'rgba(224, 242, 254, 0.9)',
      cornerAccentColor: '#7dd3fc',
      spotlightColor: 'rgba(125, 211, 252, 0.48)',
      crestText: 'ALMAZ VIP',
      miniTileBg: 'linear-gradient(145deg, #ffffff 0%, #bae6fd 100%)',
      miniTileBorder: '#38bdf8',
      miniPipColor: '#0284c7',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('turquoise') || key.includes('firuze') || key.includes('palace') || price >= 5000) {
    return {
      tier: 'vip',
      badgeLabel: 'VIP SARAY ♛',
      badgeClass:
        'bg-gradient-to-r from-teal-200 via-amber-200 to-teal-300 text-[#042320] border border-white shadow-[0_0_16px_rgba(45,212,191,0.75)]',
      subtitle: 'Şərq Firuzəsi & 24K Qızıl Nəqqaş',
      cardClass:
        'bg-gradient-to-b from-[#0e4a44] via-[#072926] to-[#031413] border-2 border-teal-300/85 shadow-[0_12px_34px_rgba(20,184,166,0.38)]',
      surfaceBg: 'radial-gradient(circle at 50% 42%, #0d9488 0%, #115e59 56%, #042f2e 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #fef08a 0%, #2dd4bf 40%, #f59e0b 72%, #99f6e4 100%)',
      tableBaseShadow: '0 6px 0 #0f766e, 0 13px 26px rgba(13, 148, 136, 0.48)',
      innerBorderColor: 'rgba(253, 230, 138, 0.82)',
      cornerAccentColor: '#fde047',
      spotlightColor: 'rgba(45, 212, 191, 0.44)',
      crestText: 'FİRUZƏ SARAY',
      miniTileBg: 'linear-gradient(145deg, #fef9c3 0%, #fde047 100%)',
      miniTileBorder: '#f59e0b',
      miniPipColor: '#0f766e',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('gold') || key.includes('qizil') || key.includes('empire') || price >= 3500) {
    return {
      tier: 'vip',
      badgeLabel: 'VIP İMPERİYA 👑',
      badgeClass:
        'bg-gradient-to-r from-amber-300 via-yellow-100 to-amber-400 text-[#1c1102] border border-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.8)]',
      subtitle: '24K Saf Qızıl Çərçivə & Sultan Tacı',
      cardClass:
        'bg-gradient-to-b from-[#3d2908] via-[#211504] to-[#0f0902] border-2 border-amber-400/90 shadow-[0_12px_34px_rgba(245,158,11,0.4)]',
      surfaceBg: 'radial-gradient(circle at 50% 42%, #9a6312 0%, #4d2f06 56%, #1f1202 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #fef9c3 0%, #f59e0b 28%, #ffffff 50%, #b45309 76%, #fde047 100%)',
      tableBaseShadow: '0 7px 0 #92400e, 0 14px 26px rgba(245, 158, 11, 0.55)',
      innerBorderColor: 'rgba(254, 240, 138, 0.88)',
      cornerAccentColor: '#fde047',
      spotlightColor: 'rgba(251, 191, 36, 0.48)',
      crestText: '24K İMPERİYA',
      miniTileBg: 'linear-gradient(145deg, #fef08a 0%, #f59e0b 100%)',
      miniTileBorder: '#ffffff',
      miniPipColor: '#451a03',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('obsidian') || key.includes('black') || key.includes('qara') || price >= 2400) {
    return {
      tier: 'premium',
      badgeLabel: 'PREMİUM ★',
      badgeClass:
        'bg-gradient-to-r from-amber-300 to-amber-500 text-[#140d02] border border-amber-100 shadow-md',
      subtitle: 'Vulkanik Obsidian & Qızıl Damarlar',
      cardClass:
        'bg-gradient-to-b from-[#282832] via-[#14141a] to-[#09090b] border-2 border-amber-400/75 shadow-[0_12px_30px_rgba(0,0,0,0.75)]',
      surfaceBg: 'radial-gradient(circle at 50% 42%, #3f3f4a 0%, #18181f 58%, #09090c 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #fef08a 0%, #71717a 35%, #f59e0b 68%, #fef08a 100%)',
      tableBaseShadow: '0 6px 0 #78350f, 0 13px 24px rgba(0, 0, 0, 0.82)',
      innerBorderColor: 'rgba(251, 191, 36, 0.78)',
      cornerAccentColor: '#fbbf24',
      spotlightColor: 'rgba(251, 191, 36, 0.34)',
      crestText: 'OBSİDİAN',
      miniTileBg: 'linear-gradient(145deg, #27272a 0%, #09090b 100%)',
      miniTileBorder: '#fbbf24',
      miniPipColor: '#fde047',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('wood') || key.includes('taxta') || key.includes('walnut') || price >= 1500) {
    return {
      tier: 'premium',
      badgeLabel: 'PREMİUM ★',
      badgeClass:
        'bg-gradient-to-r from-amber-200 to-orange-300 text-[#271104] border border-amber-100 shadow-md',
      subtitle: 'Oymalı Qoz Ağacı & Mis İşləmə',
      cardClass:
        'bg-gradient-to-b from-[#4a2812] via-[#291508] to-[#140a03] border-2 border-amber-500/70 shadow-[0_10px_28px_rgba(180,83,9,0.38)]',
      surfaceBg: 'radial-gradient(circle at 50% 42%, #9a4d19 0%, #5c2b0c 58%, #291204 100%)',
      outerTrimGradient:
        'linear-gradient(135deg, #fde68a 0%, #b45309 45%, #f59e0b 75%, #fef3c7 100%)',
      tableBaseShadow: '0 6px 0 #451a03, 0 12px 22px rgba(0, 0, 0, 0.65)',
      innerBorderColor: 'rgba(253, 230, 138, 0.7)',
      cornerAccentColor: '#fcd34d',
      spotlightColor: 'rgba(245, 158, 11, 0.34)',
      crestText: 'KRAL QOZ',
      miniTileBg: 'linear-gradient(145deg, #fffbeb 0%, #fde68a 100%)',
      miniTileBorder: '#b45309',
      miniPipColor: '#451a03',
      hasShimmer: true,
      hasSparkles: false,
    }
  }

  if (key.includes('crimson') || key.includes('red') || key.includes('qirmizi') || price >= 1000) {
    return {
      tier: 'classic_plus',
      badgeLabel: 'KLASSİK+ ✦',
      badgeClass: 'bg-gradient-to-r from-rose-300 to-amber-200 text-[#26040b] border border-rose-100',
      subtitle: 'Yaqut Məxmər & Qızıl Xətt',
      cardClass:
        'bg-gradient-to-b from-[#450e1c] via-[#26060f] to-[#120307] border border-rose-400/70 shadow-[0_10px_26px_rgba(225,29,72,0.32)]',
      surfaceBg: 'radial-gradient(circle at 50% 42%, #be123c 0%, #700a26 58%, #2e0310 100%)',
      outerTrimGradient: 'linear-gradient(135deg, #fde68a 0%, #fb7185 50%, #d97706 100%)',
      tableBaseShadow: '0 5px 0 #881337, 0 11px 20px rgba(225, 29, 72, 0.38)',
      innerBorderColor: 'rgba(253, 230, 138, 0.65)',
      cornerAccentColor: '#fde047',
      spotlightColor: 'rgba(251, 113, 133, 0.34)',
      crestText: 'YAQUT MƏXMƏR',
      miniTileBg: 'linear-gradient(145deg, #ffffff 0%, #ffe4e6 100%)',
      miniTileBorder: '#fda4af',
      miniPipColor: '#9f1239',
      hasShimmer: true,
      hasSparkles: false,
    }
  }

  if (key.includes('blue') || key.includes('mavi') || price > 0) {
    return {
      tier: 'classic_plus',
      badgeLabel: 'KLASSİK+ ✦',
      badgeClass: 'bg-gradient-to-r from-sky-300 to-indigo-300 text-[#071530] border border-white/80',
      subtitle: 'Kral Göyü Mahud & Gümüş Çərçivə',
      cardClass:
        'bg-gradient-to-b from-[#133061] via-[#0a1a38] to-[#050d1f] border border-sky-400/65 shadow-[0_10px_24px_rgba(37,99,235,0.3)]',
      surfaceBg: 'radial-gradient(circle at 50% 42%, #2563eb 0%, #1e3a8a 58%, #0f172a 100%)',
      outerTrimGradient: 'linear-gradient(135deg, #f8fafc 0%, #60a5fa 50%, #cbd5e1 100%)',
      tableBaseShadow: '0 5px 0 #1e40af, 0 11px 20px rgba(37, 99, 235, 0.36)',
      innerBorderColor: 'rgba(147, 197, 253, 0.65)',
      cornerAccentColor: '#93c5fd',
      spotlightColor: 'rgba(96, 165, 250, 0.32)',
      crestText: 'KRAL MAVİSİ',
      miniTileBg: 'linear-gradient(145deg, #ffffff 0%, #dbeafe 100%)',
      miniTileBorder: '#93c5fd',
      miniPipColor: '#1e3a8a',
      hasShimmer: true,
      hasSparkles: false,
    }
  }

  const isDarkCasino = key.includes('casino') || key.includes('dark')
  return {
    tier: 'standard',
    badgeLabel: 'STANDART',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35',
    subtitle: isDarkCasino ? 'Klassik Tünd Kazino Mahudu' : 'Klassik Klub Yaşıl Mahudu',
    cardClass: 'bg-gradient-to-b from-[#103529] to-[#071c15] border border-emerald-400/25',
    surfaceBg: isDarkCasino
      ? 'radial-gradient(circle at 50% 42%, #065f46 0%, #022c22 62%, #011812 100%)'
      : 'radial-gradient(circle at 50% 42%, #047857 0%, #064e3b 62%, #022c22 100%)',
    outerTrimGradient: 'linear-gradient(135deg, #6ee7b7 0%, #059669 50%, #34d399 100%)',
    tableBaseShadow: '0 4px 0 #064e3b, 0 8px 14px rgba(0, 0, 0, 0.45)',
    innerBorderColor: 'rgba(110, 231, 183, 0.35)',
    cornerAccentColor: '#6ee7b7',
    spotlightColor: 'rgba(16, 185, 129, 0.2)',
    crestText: 'DOMİNO PRO',
    miniTileBg: '#ffffff',
    miniTileBorder: '#cbd5e1',
    miniPipColor: '#0f172a',
    hasShimmer: false,
    hasSparkles: false,
  }
}

export function getLuxuryTileMeta(id: string, price = 0): LuxuryTileVisualMeta {
  const key = id.toLowerCase()

  if (key.includes('platinum') || key.includes('platin') || price >= 8000) {
    return {
      tier: 'mythic',
      badgeLabel: 'ƏFSANƏVİ 💎',
      badgeClass:
        'bg-gradient-to-r from-cyan-200 via-white to-sky-300 text-[#061826] border border-white shadow-[0_0_18px_rgba(56,189,248,0.85)]',
      subtitle: 'Platin Gövdə & Brilyant Nöqtələr',
      cardClass:
        'bg-gradient-to-b from-[#1b3b5c] via-[#0e2136] to-[#060f1a] border-2 border-sky-300/90 promax-mythic-card',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(56,189,248,0.46) 0%, rgba(14,116,144,0.22) 55%, rgba(4,12,24,0.95) 100%)',
      tileFaceBg: 'linear-gradient(145deg, #ffffff 0%, #e0f2fe 35%, #bae6fd 70%, #f8fafc 100%)',
      tileBorderColor: '#7dd3fc',
      tileBevelShadow:
        '0 5px 0 #38bdf8, 0 9px 0 #0369a1, 0 18px 30px rgba(2, 132, 199, 0.68), inset 0 2px 3px rgba(255,255,255,1)',
      pipColor: '#0284c7',
      pipGlow: '0 0 10px rgba(56, 189, 248, 0.98)',
      dividerColor: 'linear-gradient(90deg, #0284c7, #38bdf8, #0284c7)',
      spinnerColor: '#f59e0b',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('emerald') || key.includes('zumrud') || price >= 5800) {
    return {
      tier: 'mythic',
      badgeLabel: 'ƏFSANƏVİ 💎',
      badgeClass:
        'bg-gradient-to-r from-emerald-300 via-amber-200 to-teal-300 text-[#032018] border border-white shadow-[0_0_18px_rgba(16,185,129,0.85)]',
      subtitle: 'Zümrüd Kristal & Qızıl Almaz',
      cardClass:
        'bg-gradient-to-b from-[#0e4738] via-[#06261d] to-[#03120e] border-2 border-emerald-300/90 promax-mythic-card',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(16,185,129,0.46) 0%, rgba(251,191,36,0.22) 55%, rgba(2,18,14,0.95) 100%)',
      tileFaceBg: 'linear-gradient(145deg, #10b981 0%, #047857 48%, #022c22 100%)',
      tileBorderColor: '#fde047',
      tileBevelShadow:
        '0 5px 0 #b45309, 0 9px 0 #064e3b, 0 18px 30px rgba(16, 185, 129, 0.62), inset 0 2px 3px rgba(254,240,138,0.85)',
      pipColor: '#fef08a',
      pipGlow: '0 0 10px rgba(253, 224, 71, 0.98)',
      dividerColor: 'linear-gradient(90deg, #f59e0b, #fef08a, #f59e0b)',
      spinnerColor: '#ecfeff',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('ruby') || key.includes('yaqut') || price >= 4200) {
    return {
      tier: 'vip',
      badgeLabel: 'VIP KRİSTAL 🔥',
      badgeClass:
        'bg-gradient-to-r from-rose-400 via-amber-200 to-red-400 text-[#240308] border border-amber-100 shadow-[0_0_16px_rgba(244,63,94,0.8)]',
      subtitle: 'Alovlu Yaqut & 24K Qızıl Nöqtə',
      cardClass:
        'bg-gradient-to-b from-[#520c1f] via-[#29050f] to-[#120206] border-2 border-rose-400/90 shadow-[0_12px_34px_rgba(244,63,94,0.42)]',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(244,63,94,0.46) 0%, rgba(251,191,36,0.2) 55%, rgba(18,2,6,0.95) 100%)',
      tileFaceBg: 'linear-gradient(145deg, #f43f5e 0%, #be123c 48%, #4c0519 100%)',
      tileBorderColor: '#fde047',
      tileBevelShadow:
        '0 5px 0 #b45309, 0 9px 0 #4c0519, 0 18px 30px rgba(225, 29, 72, 0.62), inset 0 2px 3px rgba(254,240,138,0.8)',
      pipColor: '#fef08a',
      pipGlow: '0 0 10px rgba(253, 224, 71, 0.98)',
      dividerColor: 'linear-gradient(90deg, #f59e0b, #fef08a, #f59e0b)',
      spinnerColor: '#fff1f2',
      hasShimmer: true,
      hasSparkles: true,
    }
  }

  if (key.includes('neon') || key.includes('cyber') || key.includes('kiber') || price >= 3000) {
    return {
      tier: 'premium',
      badgeLabel: 'NEON PRO ⚡',
      badgeClass:
        'bg-gradient-to-r from-cyan-300 via-fuchsia-300 to-cyan-300 text-[#070b19] border border-white shadow-[0_0_14px_rgba(34,211,238,0.8)]',
      subtitle: 'Kiber Karbon & Lazer Neon Xallar',
      cardClass:
        'bg-gradient-to-b from-[#161c36] via-[#0b0f21] to-[#050712] border-2 border-cyan-400/80 promax-neon-card',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(34,211,238,0.38) 0%, rgba(217,70,239,0.24) 55%, rgba(5,7,18,0.96) 100%)',
      tileFaceBg: 'linear-gradient(145deg, #1e1b4b 0%, #0f172a 52%, #020617 100%)',
      tileBorderColor: '#22d3ee',
      tileBevelShadow:
        '0 5px 0 #0891b2, 0 9px 0 #86198f, 0 16px 28px rgba(34, 211, 238, 0.55), inset 0 1px 3px rgba(34,211,238,0.8)',
      pipColor: '#22d3ee',
      pipGlow: '0 0 10px rgba(34, 211, 238, 1)',
      dividerColor: 'linear-gradient(90deg, #22d3ee, #e879f9, #22d3ee)',
      spinnerColor: '#e879f9',
      hasShimmer: true,
      hasSparkles: true,
      isCyber: true,
    }
  }

  if (key.includes('marble') || key.includes('mermer') || price >= 2000) {
    return {
      tier: 'premium',
      badgeLabel: 'PREMİUM ★',
      badgeClass:
        'bg-gradient-to-r from-slate-200 via-amber-100 to-slate-300 text-[#0f172a] border border-white',
      subtitle: 'İtalyan Ağ Mərməri & 24K Qızıl',
      cardClass:
        'bg-gradient-to-b from-[#2e3a4a] via-[#171e29] to-[#0b0e14] border-2 border-amber-300/75 shadow-[0_12px_30px_rgba(148,163,184,0.3)]',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(226,232,240,0.34) 0%, rgba(251,191,36,0.18) 55%, rgba(11,14,20,0.95) 100%)',
      tileFaceBg: 'linear-gradient(145deg, #ffffff 0%, #e2e8f0 48%, #cbd5e1 100%)',
      tileBorderColor: '#f59e0b',
      tileBevelShadow:
        '0 5px 0 #b45309, 0 9px 0 #475569, 0 16px 26px rgba(15, 23, 42, 0.6), inset 0 2px 3px rgba(255,255,255,0.98)',
      pipColor: '#b45309',
      pipGlow: '0 0 7px rgba(245, 158, 11, 0.65)',
      dividerColor: 'linear-gradient(90deg, #d97706, #fde047, #d97706)',
      spinnerColor: '#d97706',
      hasShimmer: true,
      hasSparkles: false,
      isMarble: true,
    }
  }

  if (key.includes('walnut') || key.includes('qoz') || key.includes('wood') || price >= 1400) {
    return {
      tier: 'premium',
      badgeLabel: 'PREMİUM ★',
      badgeClass:
        'bg-gradient-to-r from-amber-200 to-orange-300 text-[#271104] border border-amber-100',
      subtitle: 'Cilalanmış Qoz Ağacı & Mis Haşiyə',
      cardClass:
        'bg-gradient-to-b from-[#452612] via-[#261408] to-[#120903] border border-amber-500/65 shadow-[0_10px_26px_rgba(180,83,9,0.35)]',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(217,119,6,0.34) 0%, rgba(120,53,15,0.22) 55%, rgba(18,9,3,0.95) 100%)',
      tileFaceBg: 'linear-gradient(145deg, #92400e 0%, #78350f 52%, #451a03 100%)',
      tileBorderColor: '#fcd34d',
      tileBevelShadow:
        '0 5px 0 #451a03, 0 9px 0 #1c0a00, 0 16px 24px rgba(0, 0, 0, 0.72), inset 0 1px 2px rgba(253,230,138,0.55)',
      pipColor: '#fef3c7',
      pipGlow: '0 0 6px rgba(254, 243, 199, 0.55)',
      dividerColor: 'linear-gradient(90deg, #f59e0b, #fef08a, #f59e0b)',
      spinnerColor: '#fde047',
      hasShimmer: false,
      hasSparkles: false,
    }
  }

  if (key.includes('gold') || key.includes('qizil') || key.includes('royal') || price >= 800) {
    return {
      tier: 'classic_plus',
      badgeLabel: 'KLASSİK+ ✦',
      badgeClass:
        'bg-gradient-to-r from-amber-300 to-yellow-400 text-[#1c1002] border border-amber-100',
      subtitle: 'Cilalı Qızıl Gövdə & Yaqut Xallar',
      cardClass:
        'bg-gradient-to-b from-[#3b2708] via-[#211503] to-[#0f0901] border border-amber-400/75 shadow-[0_10px_26px_rgba(245,158,11,0.3)]',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.36) 0%, rgba(180,83,9,0.2) 55%, rgba(15,9,1,0.95) 100%)',
      tileFaceBg: 'linear-gradient(145deg, #fef08a 0%, #f59e0b 45%, #b45309 100%)',
      tileBorderColor: '#fffbeb',
      tileBevelShadow:
        '0 5px 0 #92400e, 0 9px 0 #451a03, 0 16px 24px rgba(245, 158, 11, 0.48), inset 0 2px 3px rgba(255,255,255,0.85)',
      pipColor: '#7f1d1d',
      pipGlow: '0 1px 0 rgba(254, 240, 138, 0.8)',
      dividerColor: 'linear-gradient(90deg, #451a03, #78350f, #451a03)',
      spinnerColor: '#dc2626',
      hasShimmer: true,
      hasSparkles: false,
    }
  }

  if (key.includes('black') || key.includes('qara') || price > 0) {
    return {
      tier: 'classic_plus',
      badgeLabel: 'KLASSİK+ ✦',
      badgeClass:
        'bg-gradient-to-r from-amber-300 to-amber-500 text-[#140d02] border border-amber-100/90',
      subtitle: 'Qara Oniks Daşı & Qızıl Xallar',
      cardClass:
        'bg-gradient-to-b from-[#282830] via-[#15151a] to-[#09090b] border border-amber-400/65 shadow-[0_10px_24px_rgba(0,0,0,0.65)]',
      stageBg:
        'radial-gradient(circle at 50% 45%, rgba(251,191,36,0.28) 0%, rgba(39,39,42,0.26) 55%, rgba(9,9,11,0.96) 100%)',
      tileFaceBg: 'linear-gradient(145deg, #3f3f46 0%, #18181b 50%, #09090b 100%)',
      tileBorderColor: '#fbbf24',
      tileBevelShadow:
        '0 5px 0 #92400e, 0 9px 0 #000000, 0 16px 24px rgba(0, 0, 0, 0.8), inset 0 1px 2px rgba(254,240,138,0.55)',
      pipColor: '#fde047',
      pipGlow: '0 0 8px rgba(251, 191, 36, 0.85)',
      dividerColor: 'linear-gradient(90deg, #d97706, #fde047, #d97706)',
      spinnerColor: '#fde047',
      hasShimmer: true,
      hasSparkles: false,
    }
  }

  const isIvory = key.includes('ivory') || key.includes('fil')
  return {
    tier: 'standard',
    badgeLabel: 'STANDART',
    badgeClass: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35',
    subtitle: isIvory ? 'Təbii Fil Sümüyü Daşlar' : 'Klassik Ağ Klub Daşları',
    cardClass: 'bg-gradient-to-b from-[#103529] to-[#071c15] border border-emerald-400/25',
    stageBg:
      'radial-gradient(circle at 50% 45%, rgba(16,185,129,0.16) 0%, rgba(4,47,36,0.3) 65%, rgba(2,20,15,0.9) 100%)',
    tileFaceBg: isIvory
      ? 'linear-gradient(145deg, #fffbeb 0%, #fef3c7 55%, #fde68a 100%)'
      : 'linear-gradient(145deg, #ffffff 0%, #f8fafc 55%, #e2e8f0 100%)',
    tileBorderColor: isIvory ? '#fcd34d' : '#cbd5e1',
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
