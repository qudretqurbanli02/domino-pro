import type { TableThemeId, TileThemeId } from '../types/domino'

export type LeaderboardCategoryId =
  | 'az_legends'
  | 'pro_club'
  | 'domino_masters'
  | 'regional'
  | 'global_pro'
  | 'casual'

export interface LeaderboardCategoryMeta {
  id: LeaderboardCategoryId
  label: string
  badgeClass: string
}

export const LEADERBOARD_CATEGORY_META: Record<LeaderboardCategoryId, LeaderboardCategoryMeta> = {
  az_legends: {
    id: 'az_legends',
    label: 'Azərbaycan',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  },
  pro_club: {
    id: 'pro_club',
    label: 'Pro & Klan',
    badgeClass: 'bg-amber-400/15 text-amber-300 border-amber-400/35',
  },
  domino_masters: {
    id: 'domino_masters',
    label: 'Domino Ustaları',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-400/30',
  },
  regional: {
    id: 'regional',
    label: 'Türkiyə & Region',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-400/30',
  },
  global_pro: {
    id: 'global_pro',
    label: 'Qlobal Arena',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  },
  casual: {
    id: 'casual',
    label: 'Həvəskarlar',
    badgeClass: 'bg-slate-400/15 text-slate-200 border-slate-400/30',
  },
}

interface RawSeedGroup {
  category: LeaderboardCategoryId
  names: string[]
}

const RAW_SEED_GROUPS: RawSeedGroup[] = [
  {
    category: 'az_legends',
    names: [
      'Rəşad_Bakı', 'Kamran_Qarabağ', 'Nihad_Gəncə', 'Orxan_Sumqayıt', 'Tural_Şəki',
      'Fərid_Naxçıvan', 'Vüqar_Lənkəran', 'Cavid_Abşeron', 'Elçin_Quba', 'Sənan_Mingəçevir',
      'Aysel_Baku', 'Nərmin_Xəzər', 'Emin_Şamaxı', 'Zaur_Qazax', 'Ləman_İçərişəhər',
      'Murad_Yasamal', 'Ramin_Nərimanov', 'Eldar_Xətai', 'Fərhad_Səbail', 'İlqar_Nəsimi',
      'Tərlan_Binəqədi', 'Kənan_Şuşa', 'Samir_Ağdam', 'Fuad_Zaqatala', 'Bəxtiyar_Qəbələ',
      'Anar_İsmayıllı', 'Şahin_Göyçay', 'Cavidan_Bərdə', 'Vəli_Sabirabad', 'Rövşən_Salyan',
      'Nurlan_Masallı', 'Günel_Bakı', 'Fidan_Xırdalan', 'Aynur_Gəncə', 'Səbinə_Sumqayıt',
      'Toğrul_Kürdəmir', 'Pərviz_Qusar', 'Rüstəm_Xaçmaz', 'Elnur_Tovuz', 'Müşfiq_Şəmkir',
      'Xəyal_Cəlilabad', 'Elşən_Ağcabədi', 'Yusif_Astara', 'Məhəmməd_Balakən', 'Əli_Bayıl',
      'Həsən_28May', 'Hüseyn_Sahil', 'Ramil_Elmlər', 'Elvin_Qarayev', 'Nicat_Neftçilər',
      'Aqil_Əhmədli', 'Natiq_Biləcəri', 'Süleyman_Mərdəkan', 'Teymur_Buzovna', 'Əziz_Şüvəlan',
      'İbrahim_Pirallahı', 'İsmayıl_Zığ', 'Sərxan_Suraxanı', 'Taleh_Zabrat', 'Seymur_Maştağa',
      'Babək_Kəpəz', 'Kamil_Azərbaycan', 'Sabir_Şirvan', 'Nazim_Hacıqabul', 'Arzu_Bakı',
    ],
  },
  {
    category: 'pro_club',
    names: [
      '[PRO] Kənan', '[VIP] Aynur', '[KING] Rüstəm', '[AZE] Samir', '[ACE] Tofiq',
      '[ELITE] Günel', '[BOSS] İlkin', '[APEX] Murad', '[MVP] Rəşad', '[TOP] Cavid',
      '[GOLD] Nihad', '[LORD] Zaur', '[CLAN] Orxan', '[STAR] Ləman', '[PRO] Fərid',
      '[VIP] Vüqar', '[KING] Tural', '[ACE] Emin', '[ELITE] Sənan', '[APEX] Kamran',
      'xX_Kobra_AZ_Xx', 'Grand_Şahin', 'Titan_Aslan', 'Shadow_Bakı', 'Vortex_Əli',
      'Cyber_Ramil', 'Phantom_Elçin', 'Sniper_Nicat', 'Fury_Aqil', 'Phoenix_Nurlan',
      'Legend_Elnur', 'Nova_Müşfiq', 'Turbo_Seymur', 'Blaze_Teymur', 'Storm_Babək',
      'Alpha_Bəhruz', 'Omega_Taleh', 'Eagle_Rövşən', 'Falcon_Xəyal', 'Wolf_Natiq',
      'Lion_Həsən', 'Tiger_Yusif', 'Dragon_Süleyman', 'Knight_Elşən', 'Baron_Pərviz',
      'Duke_Toğrul', 'Prince_Fuad', 'Czar_Ramin', 'Maestro_Anar', 'Sparta_Kamil',
      'Royal_Nərmin', 'Diamond_Fidan', 'Ruby_Səbinə', 'Emerald_Aysel', 'Crown_Arzu',
    ],
  },
  {
    category: 'domino_masters',
    names: [
      'QoşaŞeş_66', 'BazarKralı', 'DaşUstası', 'PəncəŞeş_Pro', 'BlokMaster_AZ',
      'Telefon_King', 'AllFives_Ace', 'Səkkizli_Qalib', 'DominoFəlsəfəsi', 'DəmirDaş',
      'SonGediş_00', 'AğQara_61', 'ŞeşBeş_Usta', 'Dubl_Hunter', 'Balıq_Strateg',
      'SürətliƏl', 'HesabDahi', 'YüzBir_Şah', 'QızılDaşlar', 'ÇəkicZərbə',
      'DüzXətt_Pro', 'Uzaqgörən', 'SəssizQalib', 'Taktik_Domino', 'ŞanslıBazar',
      'QələbəRuhu', 'BeşOn_Ustası', 'DördDörd_Ace', 'ÜçÜç_Master', 'İkiİki_Pro',
      'BoşBoş_Kral', 'Bazarçı_99', 'MərcanMasa', 'ZümrüdDaş', 'FilSümüyü_VIP',
      'KralQızıl_7', 'MərmərGediş', 'KristalƏl', 'PlatinRütbə', 'TurnirHakimi',
      'Finalçı_AZ', 'RevanşUstası', 'SeriyaOvçusu', 'TəmizHesab', 'AğıllıBlok',
      'QoşaBir_11', 'Qoşaİki_22', 'QoşaÜç_33', 'QoşaDörd_44', 'QoşaBeş_55',
    ],
  },
  {
    category: 'regional',
    names: [
      'Emre_İstanbul', 'Kaan_Ankara', 'Burak_İzmir', 'Mert_Bursa', 'Zeynep_Antalya',
      'Arda_Trabzon', 'Selin_Bodrum', 'Hakan_Adana', 'Batuhan_TR', 'Defne_Eskişehir',
      'Kerem_Kadıköy', 'Eren_Beşiktaş', 'Umut_Samsun', 'Deniz_Mersin', 'Alper_Konya',
      'Yusuf_Gaziantep', 'Cem_Kayseri', 'Tolga_Diyarbakır', 'Onur_Erzurum', 'Buse_Çeşme',
      'Levan_Tbilisi', 'Giorgi_Batumi', 'Nika_Rustavi', 'Dato_Kutaisi', 'Tamara_GE',
      'Ruslan_Mahaçqala', 'Timur_Kazan', 'Marat_Ufa', 'Aidar_Tatar', 'Daniyar_Almatı',
      'Nursultan_Astana', 'Bekzat_Şımkent', 'Azamat_Bişkek', 'Sardor_Taşkent', 'Jasur_Səmərqənd',
      'Farruh_Buxara', 'Murod_Fərqanə', 'Serdar_Aşqabad', 'Elmar_Derbent', 'Rəhim_Təbriz',
      'Omid_Urmiya', 'Behnam_Ərdəbil', 'Sina_Zəncan', 'Kərim_Rəşt', 'Caner_Çanakkale',
    ],
  },
  {
    category: 'global_pro',
    names: [
      'Dmitry_SPB', 'Alexandr_MSK', 'Elena_Vegas', 'Lucas_Madrid', 'Marco_Milano',
      'Kenji_Tokyo', 'Tariq_Dubai', 'Sofia_Vienna', 'Mateo_BuenosAires', 'Liam_Dublin',
      'Henrik_Oslo', 'Mikkel_Copenhagen', 'Soren_Stockholm', 'Niklas_Helsinki', 'Stefan_Berlin',
      'Julien_Paris', 'Claire_Lyon', 'Diego_Bogota', 'Carlos_Havana', 'Rafael_SanJuan',
      'Gabriel_Rio', 'Thiago_SaoPaulo', 'Andre_Lisbon', 'Nuno_Porto', 'Viktor_Prague',
      'Tomasz_Warsaw', 'Janis_Riga', 'Mantas_Vilnius', 'Kaspar_Tallinn', 'Milan_Belgrade',
      'Luka_Zagreb', 'Petar_Sofia', 'Mihai_Bucharest', 'Kostas_Athens', 'Nicos_Limassol',
      'Omar_Cairo', 'Youssef_Casablanca', 'Kareem_Riyadh', 'Zayd_Doha', 'Arthur_London',
      'Noah_Toronto', 'Ethan_NYC', 'Chloe_LA', 'Haruto_Osaka', 'Minho_Seoul',
    ],
  },
  {
    category: 'casual',
    names: [
      'Sənan_94', 'Ülvi_1998', 'Günay_M', 'Anar_88', 'Pərviz_B',
      'Kəmalə_S', 'Bəhruz_05', 'Toğrul_84', 'Şəbnəm_11', 'Ceyhun_23',
      'Vəfa_09', 'Hikmət_61', 'Rauf_77', 'Ülviyyə_K', 'Nəzrin_2000',
      'Aydın_81', 'Elgiz_90', 'Cəmil_85', 'Mətin_97', 'Rəvan_03',
      'İlhamə_79', 'Xatirə_86', 'Nigar_95', 'Fəxri_82', 'Elməddin_91',
      'Şamo_75', 'Coşqun_89', 'Vasif_83', 'Asif_80', 'Akif_72',
      'Mənsur_93', 'Qabil_87', 'Təvəkkül_76', 'Etibar_74', 'Cəfər_96',
      'Əkrəm_78', 'Sadiq_02', 'Həmid_69', 'Nizam_68', 'Zəfər_01',
      'Fərqanə_99', 'Sevinc_84', 'Könül_92', 'Nurlana_98', 'Gülnar_90',
    ],
  },
]

const TILE_THEMES: TileThemeId[] = [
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
]

const TABLE_THEMES: TableThemeId[] = [
  'emerald',
  'dark-green',
  'royal-blue',
  'crimson',
  'wood-table',
  'obsidian',
  'gold-empire',
  'turquoise-palace',
  'diamond-vip',
]

const AVATAR_IDS = [
  'classic-domino',
  'emerald-strategist',
  'golden-lion',
  'royal-crown',
  'shadow-samurai',
  'crimson-dragon',
  'grandmaster-phoenix',
  'domino-legend',
]

export interface LeaderboardSeedEntry {
  id: string
  username: string
  category: LeaderboardCategoryId
  rating: number
  wins: number
  losses: number
  streak: number
  tile_theme: TileThemeId
  table_theme: TableThemeId
  avatar_id: string
  lastSeenAt: string
}

function seededRand(index: number, salt: number): number {
  const x = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453
  return x - Math.floor(x)
}

function buildRatingForSlot(rankIdx: number, total: number, jitter: number): number {
  const ratio = 1 - rankIdx / Math.max(1, total - 1)
  // Curve spans from ~870 up to ~3360 across all 7 ranks
  const base = 870 + Math.pow(ratio, 1.48) * 2480
  return Math.max(850, Math.round(base + (jitter - 0.5) * 32))
}

export function getLeaderboardRoster(nowMs = Date.now()): LeaderboardSeedEntry[] {
  const flattened: Array<{ username: string; category: LeaderboardCategoryId }> = []
  const seenLower = new Set<string>()

  // Interleave categories so all rating tiers contain a rich mix of categories
  const maxGroupLen = Math.max(...RAW_SEED_GROUPS.map((g) => g.names.length))
  for (let i = 0; i < maxGroupLen; i++) {
    for (const group of RAW_SEED_GROUPS) {
      const name = group.names[i]
      if (!name) continue
      const key = name.toLowerCase()
      if (seenLower.has(key)) continue
      seenLower.add(key)
      flattened.push({ username: name, category: group.category })
    }
  }

  const total = flattened.length

  return flattened.map((item, idx) => {
    // Deterministic permutation for rank ordering across categories
    const sortHash = seededRand(idx, 11)
    const tierPosition = Math.floor(sortHash * total)
    const rating = buildRatingForSlot(tierPosition, total, seededRand(idx, 23))

    const skillFactor = Math.max(0.2, Math.min(1, (rating - 850) / 2500))
    const totalGames = Math.round(18 + skillFactor * 260 + seededRand(idx, 37) * 90)
    const winRate = 0.42 + skillFactor * 0.34 + (seededRand(idx, 41) - 0.5) * 0.08
    const wins = Math.max(2, Math.round(totalGames * Math.min(0.84, Math.max(0.32, winRate))))
    const losses = Math.max(1, totalGames - wins)
    const streak =
      rating >= 2200
        ? Math.floor(seededRand(idx, 53) * 11)
        : rating >= 1500
          ? Math.floor(seededRand(idx, 53) * 6)
          : Math.floor(seededRand(idx, 53) * 3)

    // Distribute recency: ~32% within 7 days (weekly), ~65% within 30 days (monthly), rest 31..95 days
    const recencyRoll = seededRand(idx, 67)
    const daysAgo =
      recencyRoll < 0.32
        ? recencyRoll * 20 // 0..6.4 days
        : recencyRoll < 0.65
          ? 7.5 + (recencyRoll - 0.32) * 64 // ~7.5..28.6 days
          : 32 + (recencyRoll - 0.65) * 180 // ~32..95 days

    const lastSeenAt = new Date(nowMs - daysAgo * 86_400_000).toISOString()

    return {
      id: `roster_${item.category}_${idx + 1}`,
      username: item.username,
      category: item.category,
      rating,
      wins,
      losses,
      streak,
      tile_theme: TILE_THEMES[Math.floor(seededRand(idx, 71) * TILE_THEMES.length)] ?? 'ivory',
      table_theme: TABLE_THEMES[Math.floor(seededRand(idx, 83) * TABLE_THEMES.length)] ?? 'emerald',
      avatar_id: AVATAR_IDS[Math.floor(seededRand(idx, 97) * AVATAR_IDS.length)] ?? 'classic-domino',
      lastSeenAt,
    }
  })
}
