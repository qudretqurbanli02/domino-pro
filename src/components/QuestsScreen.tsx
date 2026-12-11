import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Calendar,
  Check,
  Clock,
  Coins,
  Crown,
  Flame,
  Gift,
  Shield,
  Sparkles,
  Target,
  Ticket,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'
import { useAppStore, loadPersistedComponentState, savePersistedComponentState, getLocalCalendarDateKey, getLockedCheckInDisplayDay } from '../store/useAppStore'

const WHEEL_SECTORS = [
  { label: '+15', subKey: 'wheel_sector_coins', fill: '#0b4a38', text: '#fde68a' },
  { label: '+60', subKey: 'wheel_sector_coins', fill: '#d97706', text: '#ffffff' },
  { label: '+30', subKey: 'wheel_sector_coins', fill: '#063729', text: '#6ee7b7' },
  { label: '2X', subKey: 'wheel_sector_bonus', fill: '#0284c7', text: '#ffffff' },
  { label: '+45', subKey: 'wheel_sector_coins', fill: '#0b4a38', text: '#fde68a' },
  { label: '+150', subKey: 'wheel_sector_super', fill: '#7e22ce', text: '#ffffff' },
  { label: '+20', subKey: 'wheel_sector_coins', fill: '#063729', text: '#6ee7b7' },
  { label: '+300', subKey: 'wheel_sector_jackpot', fill: '#f59e0b', text: '#041d15' },
]

const DAILY_STREAK_REWARDS = [
  { day: 1, coins: 15, vip: false },
  { day: 2, coins: 25, vip: false },
  { day: 3, coins: 40, vip: false },
  { day: 4, coins: 60, vip: false },
  { day: 5, coins: 90, vip: false },
  { day: 6, coins: 130, vip: false },
  { day: 7, coins: 250, vip: true },
]

const LED_ANGLES = Array.from({ length: 16 }, (_, i) => i * 22.5)

function formatDuration(ms: number, readyLabel: string): string {
  if (ms <= 0) return readyLabel
  const totalSec = Math.floor(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function getQuestVisual(questId: string) {
  if (questId.includes('online')) {
    return {
      icon: Users,
      badgeKey: 'quest_badge_online',
      badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-400/35',
      iconBox: 'from-sky-400/25 to-blue-600/20 border-sky-400/40 text-sky-300',
    }
  }
  if (questId.includes('hard') || questId.includes('wins-15')) {
    return {
      icon: Shield,
      badgeKey: 'quest_badge_master',
      badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-400/35',
      iconBox: 'from-purple-400/25 to-fuchsia-600/20 border-purple-400/40 text-purple-300',
    }
  }
  if (questId.includes('streak')) {
    return {
      icon: Flame,
      badgeKey: 'quest_badge_streak',
      badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-400/35',
      iconBox: 'from-orange-400/25 to-red-600/20 border-orange-400/40 text-orange-300',
    }
  }
  if (questId.includes('variants')) {
    return {
      icon: Target,
      badgeKey: 'quest_badge_variants',
      badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-400/35',
      iconBox: 'from-teal-400/25 to-emerald-600/20 border-teal-400/40 text-teal-300',
    }
  }
  return {
    icon: Trophy,
    badgeKey: 'quest_badge_daily',
    badgeClass: 'bg-amber-400/20 text-amber-300 border-amber-400/35',
    iconBox: 'from-amber-400/25 to-yellow-600/20 border-amber-400/40 text-amber-300',
  }
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  }
}

function describeSlice(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle)
  const end = polarToCartesian(cx, cy, r, startAngle)
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1'
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`
}

export function QuestsScreen({
  onGoShop,
}: {
  onGoShop: () => void
}) {
  const { t } = useTranslation()
  const {
    economy,
    heldWheelCoins,
    setHeldWheelCoins,
    claimDailyLogin,
    claimFreeChest,
    claimQuestReward,
    claimDailyMasterBonus,
    spinLuckyWheel,
  } = useAppStore()

  const [questTab, setQuestTab] = useState<'daily' | 'weekly'>(() => loadPersistedComponentState('QuestsScreen_questTab', 'daily'))
  useEffect(() => {
    savePersistedComponentState('QuestsScreen_questTab', questTab)
  }, [questTab])
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [wheelRotation, setWheelRotation] = useState(() => loadPersistedComponentState('QuestsScreen_wheelRotation', 0))
  useEffect(() => {
    savePersistedComponentState('QuestsScreen_wheelRotation', wheelRotation)
  }, [wheelRotation])
  const [isSpinning, setIsSpinning] = useState(false)
  const [rewardPopup, setRewardPopup] = useState<{
    title: string
    subtitle: string
    coins: number
    extra?: string
  } | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => {
      window.clearInterval(timer)
      setHeldWheelCoins(0)
    }
  }, [setHeldWheelCoins])

  const todayKey = getLocalCalendarDateKey()
  const dailyLoginReady = economy.lastDailyClaimDate !== todayKey
  const displayStreakDay = dailyLoginReady
    ? Math.max(1, Math.min(7, Number(economy.dailyStreakDay) || 1))
    : getLockedCheckInDisplayDay(Number(economy.dailyStreakDay) || 1)

  const chestCooldownMs = 4 * 60 * 60 * 1000
  const chestRemainingMs = Math.max(0, chestCooldownMs - (nowMs - economy.lastFreeChestAt))
  const freeChestReady = chestRemainingMs === 0

  const spinCooldownMs = 24 * 60 * 60 * 1000
  const spinRemainingMs = Math.max(0, spinCooldownMs - (nowMs - economy.lastFreeSpinAt))
  const freeSpinReady = spinRemainingMs === 0
  const canSpin = !isSpinning && (freeSpinReady || economy.spinTickets > 0)

  const dailyQuests = economy.quests.filter((q) => q.period === 'daily')
  const weeklyQuests = economy.quests.filter((q) => q.period === 'weekly')
  const activeQuests = questTab === 'daily' ? dailyQuests : weeklyQuests

  const dailyCompletedCount = dailyQuests.filter((q) => q.progress >= q.target).length
  const allDailyCompleted = dailyQuests.length > 0 && dailyCompletedCount === dailyQuests.length
  const ledPhase = Math.floor(nowMs / (isSpinning ? 140 : 650)) % 2

  const handleSpin = () => {
    if (!canSpin) return
    const result = spinLuckyWheel()
    if (!result.ok) return

    setHeldWheelCoins(result.rewardCoins)
    setIsSpinning(true)
    const sliceDeg = 360 / WHEEL_SECTORS.length
    const targetAngle = 360 - (result.sectorIndex * sliceDeg + sliceDeg / 2)
    const currentMod = ((wheelRotation % 360) + 360) % 360
    const delta = (targetAngle - currentMod + 360) % 360
    const nextRotation = wheelRotation + 360 * 6 + delta
    setWheelRotation(nextRotation)

    window.setTimeout(() => {
      setHeldWheelCoins(0)
      setIsSpinning(false)
      setRewardPopup({
        title: result.label === '+300' ? t('wheel_jackpot_title') : t('wheel_reward_title'),
        subtitle: result.isDoubleBoost
          ? t('wheel_boost_sub')
          : t('wheel_reward_sub'),
        coins: result.rewardCoins,
        extra: result.isDoubleBoost ? t('wheel_boost_badge') : undefined,
      })
    }, 3600)
  }

  const handleClaimChest = () => {
    const res = claimFreeChest()
    if (!res.ok) return
    setRewardPopup({
      title: t('chest_opened_title'),
      subtitle: t('chest_opened_sub'),
      coins: res.reward,
    })
  }

  const handleClaimDailyLogin = () => {
    const res = claimDailyLogin()
    if (!res.ok) return
    const claimedDay = res.day ?? displayStreakDay
    setRewardPopup({
      title: t('daily_day_reward_title', { day: claimedDay }),
      subtitle: t('daily_day_reward_sub'),
      coins: res.reward,
    })
  }

  const handleClaimQuest = (questId: string, questTitle: string) => {
    const res = claimQuestReward(questId)
    if (!res.ok) return
    setRewardPopup({
      title: t('quest_done_popup_title'),
      subtitle: questTitle,
      coins: res.reward,
    })
  }

  const handleClaimMasterBonus = () => {
    const res = claimDailyMasterBonus()
    if (!res.ok) return
    setRewardPopup({
      title: t('daily_master_popup_title'),
      subtitle: t('daily_master_popup_sub'),
      coins: res.reward,
      extra: t('daily_master_popup_extra'),
    })
  }

  const displayedQuestCoins = Math.max(0, economy.coins - heldWheelCoins)

  return (
    <motion.div
      key="quests"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14 }}
      className="space-y-4"
    >
      {/* 1. VIP Qəpik Xəzinəsi & 4 Saatlıq Sandıq */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#13634b] via-[#09382a] to-[#031912] border border-amber-400/45 p-4 shadow-[0_18px_40px_rgba(0,0,0,0.48)]">
        <div className="pointer-events-none absolute -top-20 -right-14 w-52 h-52 rounded-full bg-amber-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 -left-12 w-40 h-40 rounded-full bg-emerald-400/15 blur-2xl" />

        <div className="relative flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-13 h-13 rounded-2xl bg-gradient-to-br from-amber-200 via-amber-400 to-amber-600 p-0.5 shadow-[0_8px_24px_rgba(245,158,11,0.42)] shrink-0">
              <div className="w-full h-full rounded-[14px] bg-gradient-to-br from-amber-300 to-yellow-600 text-[#041d15] flex items-center justify-center">
                <Coins className="w-7 h-7 stroke-[2.3]" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-black uppercase tracking-widest text-amber-200/80">
                {t('quests_balance_title')}
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-3xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-300 to-yellow-500 tabular-nums leading-none">
                  {displayedQuestCoins.toLocaleString()}
                </span>
                <span className="text-xs font-black text-amber-200/90">{t('coins_unit')}</span>
              </div>
              {economy.doubleCoinsActive && (
                <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/25 border border-sky-400/50 text-[10px] font-black text-sky-200">
                  <Zap className="w-3 h-3 fill-current" />
                  <span>2X</span>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onGoShop}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 hover:brightness-105 text-[#041d15] font-black text-xs shadow-[0_6px_18px_rgba(251,191,36,0.35)] transition active:scale-95 shrink-0 cursor-pointer"
          >
            {t('go_to_shop')}
          </button>
        </div>

        {/* 4 Saatlıq Pulsuz Sandıq */}
        <div className="relative mt-4 pt-3.5 border-t border-white/10 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 border ${
                freeChestReady
                  ? 'bg-gradient-to-br from-emerald-400/30 to-teal-500/20 border-emerald-400/60 text-emerald-300 shadow-[0_0_16px_rgba(52,211,153,0.3)]'
                  : 'bg-black/40 border-white/10 text-emerald-200/55'
              }`}
            >
              <Gift className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-black text-white truncate">
                {t('free_chest_title')}
              </div>
              <div className="text-[11px] text-emerald-200/75 flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3 text-amber-300 shrink-0" />
                <span>
                  {freeChestReady
                    ? t('chest_ready_desc')
                    : `${t('next_chest_prefix')}: ${formatDuration(chestRemainingMs, t('ready_now'))}`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!freeChestReady}
            onClick={handleClaimChest}
            className={`px-3.5 py-2 rounded-xl text-xs font-black shrink-0 transition cursor-pointer ${
              freeChestReady
                ? 'bg-gradient-to-r from-emerald-400 to-teal-300 text-[#041d15] shadow-[0_6px_16px_rgba(52,211,153,0.4)] active:scale-95'
                : 'bg-white/10 text-emerald-200/45 cursor-not-allowed'
            }`}
          >
            {freeChestReady ? t('claim_15') : t('wait_label')}
          </button>
        </div>
      </div>

      {/* 2. AAA Casino-Style SVG Bəxt Çarxı */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-b from-[#0b3f30] to-[#041d15] border border-amber-400/35 p-4 shadow-[0_16px_38px_rgba(0,0,0,0.42)] space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-sm font-black text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              <span>{t('lucky_wheel_title')}</span>
            </div>
            <div className="text-[11px] text-emerald-200/75">
              {t('lucky_wheel_sub')}
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/45 border border-amber-400/35 text-xs font-black text-amber-300 tabular-nums">
            <Ticket className="w-3.5 h-3.5" />
            <span>
              {freeSpinReady
                ? t('free_spin_ready')
                : economy.spinTickets > 0
                  ? `${economy.spinTickets}`
                  : formatDuration(spinRemainingMs, t('ready_now'))}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-4 pt-1">
          {/* Multi-layered SVG Wheel with Glowing LED Rim */}
          <div className="relative w-48 h-48 shrink-0 mx-auto select-none">
            {/* Ambient Gold Halo */}
            <div className="pointer-events-none absolute inset-2 rounded-full bg-amber-400/20 blur-xl" />

            {/* Top Mechanical Gold Pointer */}
            <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-30 drop-shadow-[0_4px_8px_rgba(0,0,0,0.85)]">
              <svg width="28" height="26" viewBox="0 0 28 26">
                <polygon
                  points="14,25 2,3 26,3"
                  fill="#fbbf24"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <circle cx="14" cy="6" r="3" fill="#041d15" />
              </svg>
            </div>

            {/* Static Gold Outer Bezel with 16 Animated LED Bulbs */}
            <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow-[0_12px_24px_rgba(0,0,0,0.65)]">
              <defs>
                <linearGradient id="goldBezel" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fde68a" />
                  <stop offset="45%" stopColor="#f59e0b" />
                  <stop offset="100%" stopColor="#92400e" />
                </linearGradient>
              </defs>

              <circle cx="100" cy="100" r="98" fill="url(#goldBezel)" />
              <circle cx="100" cy="100" r="88" fill="#041912" />

              {LED_ANGLES.map((deg, idx) => {
                const pos = polarToCartesian(100, 100, 93, deg)
                const lit = (idx + ledPhase) % 2 === 0
                return (
                  <circle
                    key={idx}
                    cx={pos.x}
                    cy={pos.y}
                    r={lit ? '2.7' : '2.1'}
                    fill={lit ? '#ffffff' : '#fef08a'}
                    opacity={lit ? '1' : '0.45'}
                  />
                )
              })}
            </svg>

            {/* Rotating SVG Pie Slices */}
            <div
              className="absolute inset-[13px] rounded-full overflow-hidden"
              style={{
                transform: `rotate(${wheelRotation}deg)`,
                transition: isSpinning
                  ? 'transform 3.5s cubic-bezier(0.12, 0.88, 0.18, 1)'
                  : 'none',
              }}
            >
              <svg viewBox="0 0 200 200" className="w-full h-full">
                {WHEEL_SECTORS.map((sec, idx) => {
                  const startAngle = idx * 45
                  const endAngle = (idx + 1) * 45
                  const midAngle = startAngle + 22.5
                  const labelPos = polarToCartesian(100, 100, 62, midAngle)
                  return (
                    <g key={idx}>
                      <path
                        d={describeSlice(100, 100, 99, startAngle, endAngle)}
                        fill={sec.fill}
                        stroke="#fbbf24"
                        strokeWidth="1.2"
                      />
                      <g transform={`translate(${labelPos.x}, ${labelPos.y}) rotate(${midAngle})`}>
                        <text
                          x="0"
                          y="-2"
                          textAnchor="middle"
                          fill={sec.text}
                          fontSize="13.5"
                          fontWeight="900"
                          fontFamily="system-ui, sans-serif"
                        >
                          {sec.label}
                        </text>
                        <text
                          x="0"
                          y="9"
                          textAnchor="middle"
                          fill={sec.text}
                          fontSize="6.8"
                          fontWeight="800"
                          opacity="0.9"
                          fontFamily="system-ui, sans-serif"
                        >
                          {t(sec.subKey)}
                        </text>
                      </g>
                    </g>
                  )
                })}
              </svg>
            </div>

            {/* Center 3D Medallion Spin Button */}
            <button
              type="button"
              disabled={!canSpin}
              onClick={handleSpin}
              className={`absolute inset-0 m-auto w-14 h-14 rounded-full border-[3px] font-black text-[11px] uppercase tracking-wider shadow-[0_6px_18px_rgba(0,0,0,0.75)] flex items-center justify-center transition cursor-pointer z-20 ${
                canSpin
                  ? 'bg-gradient-to-b from-amber-200 via-amber-400 to-amber-600 border-white text-[#041d15] hover:scale-105 active:scale-95'
                  : 'bg-gradient-to-b from-[#0d4635] to-[#041d15] border-amber-400/40 text-amber-200/70 cursor-not-allowed'
              }`}
            >
              {isSpinning ? '...' : t('wheel_spin_short')}
            </button>
          </div>

          {/* Right Info & Action Card */}
          <div className="w-full flex-1 min-w-0 space-y-2.5">
            <div className="p-3 rounded-2xl bg-black/35 border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-white">{t('wheel_sectors_title')}</span>
                <span className="px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-[10px] font-black text-amber-300">
                  {t('wheel_rewards_count')}
                </span>
              </div>
              <p className="text-[11px] text-emerald-100/80 leading-relaxed">
                {t('wheel_promo_desc')}
              </p>
            </div>

            <button
              type="button"
              disabled={!canSpin}
              onClick={handleSpin}
              className={`w-full py-3 px-4 rounded-2xl font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer ${
                canSpin
                  ? 'bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-[#041d15] shadow-[0_8px_22px_rgba(245,158,11,0.35)] active:scale-[0.98]'
                  : 'bg-white/10 text-emerald-200/50 cursor-not-allowed'
              }`}
            >
              <Zap className="w-4 h-4 fill-current" />
              <span>
                {isSpinning
                  ? t('wheel_spinning')
                  : freeSpinReady
                    ? t('wheel_spin_free')
                    : economy.spinTickets > 0
                      ? t('wheel_spin_ticket', { count: economy.spinTickets })
                      : t('wheel_next_in', { time: formatDuration(spinRemainingMs, t('ready_now')) })}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. 7 Günlük Giriş Təqvimi */}
      <div className="rounded-3xl bg-[#093629]/95 border border-emerald-500/25 p-4 shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black text-white flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-amber-300" />
            <span>{t('daily_calendar_title')}</span>
          </span>
          <span className="px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-[11px] font-black text-amber-300">
            {t('daily_calendar_progress', { day: displayStreakDay })}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {DAILY_STREAK_REWARDS.map((item) => {
            const isPast = item.day < displayStreakDay
            const isToday = item.day === displayStreakDay
            const isClaimedToday = isToday && !dailyLoginReady

            return (
              <div
                key={item.day}
                className={`rounded-2xl py-2 px-1 border text-center flex flex-col items-center justify-between gap-1.5 transition ${
                  isToday && dailyLoginReady
                    ? 'bg-gradient-to-b from-amber-400/35 to-amber-500/10 border-amber-400 shadow-[0_0_16px_rgba(251,191,36,0.3)] scale-[1.03]'
                    : isPast || isClaimedToday
                      ? 'bg-emerald-500/20 border-emerald-400/45'
                      : item.vip
                        ? 'bg-gradient-to-b from-purple-500/20 to-[#041d15] border-purple-400/35'
                        : 'bg-[#041d15] border-white/10 opacity-70'
                }`}
              >
                <span className="text-[9px] font-black text-emerald-200/80">
                  {t('daily_day_short', { day: item.day })}
                </span>

                {isPast || isClaimedToday ? (
                  <div className="w-5 h-5 rounded-full bg-emerald-400 text-[#041d15] flex items-center justify-center shadow">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                ) : item.vip ? (
                  <Crown className="w-4 h-4 text-amber-300" />
                ) : (
                  <Coins className="w-4 h-4 text-amber-300" />
                )}

                <span className="text-[10px] font-black text-amber-300 tabular-nums">
                  +{item.coins}
                </span>
              </div>
            )
          })}
        </div>

        <button
          type="button"
          disabled={!dailyLoginReady}
          onClick={handleClaimDailyLogin}
          className={`w-full py-2.5 rounded-2xl font-black text-xs transition cursor-pointer ${
            dailyLoginReady
              ? 'bg-gradient-to-r from-emerald-400 to-teal-300 text-[#041d15] shadow-md active:scale-[0.99]'
              : 'bg-[#041d15] border border-white/10 text-emerald-200/55 cursor-not-allowed'
          }`}
        >
          {dailyLoginReady
            ? t('daily_claim_today', { coins: DAILY_STREAK_REWARDS[displayStreakDay - 1]?.coins ?? 15 })
            : t('daily_claimed_today')}
        </button>
      </div>

      {/* 4. Gündəlik və Həftəlik Tapşırıqlar */}
      <div className="rounded-3xl bg-[#093629]/95 border border-emerald-500/25 p-4 shadow-lg space-y-3">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#041a13] border border-white/10">
          <button
            type="button"
            onClick={() => setQuestTab('daily')}
            className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
              questTab === 'daily'
                ? 'bg-gradient-to-r from-amber-300 to-amber-500 text-[#041d15] shadow'
                : 'text-emerald-200/75 hover:text-white'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>{t('quests_daily_tab')} ({dailyCompletedCount}/{dailyQuests.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setQuestTab('weekly')}
            className={`py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
              questTab === 'weekly'
                ? 'bg-gradient-to-r from-amber-300 to-amber-500 text-[#041d15] shadow'
                : 'text-emerald-200/75 hover:text-white'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>{t('quests_weekly_tab')}</span>
          </button>
        </div>

        {/* Gündəlik 4/4 Böyük Bonus Sandığı */}
        {questTab === 'daily' && (
          <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-400/20 via-amber-500/10 to-[#041d15] border border-amber-400/40 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-400/45 text-amber-300 flex items-center justify-center shrink-0">
                <Trophy className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-amber-300 truncate">
                  {t('daily_master_bonus')}
                </div>
                <div className="text-[11px] text-emerald-100/80 mt-0.5 truncate">
                  +60 {t('coins_unit')} & +1 {t('spin_ticket_unit')}
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!allDailyCompleted || economy.dailyBonusClaimed}
              onClick={handleClaimMasterBonus}
              className={`px-3.5 py-2 rounded-xl text-xs font-black shrink-0 transition cursor-pointer ${
                economy.dailyBonusClaimed
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : allDailyCompleted
                    ? 'bg-amber-400 hover:bg-amber-300 text-[#041d15] shadow'
                    : 'bg-white/10 text-emerald-200/55 cursor-not-allowed tabular-nums'
              }`}
            >
              {economy.dailyBonusClaimed
                ? t('daily_master_claimed')
                : allDailyCompleted
                  ? t('open_chest')
                  : `${dailyCompletedCount}/${dailyQuests.length}`}
            </button>
          </div>
        )}

        {/* Tapşırıq Siyahısı */}
        <div className="space-y-2.5">
          {activeQuests.map((q) => {
            const done = q.progress >= q.target
            const pct = Math.min(100, Math.round((q.progress / q.target) * 100))
            const vis = getQuestVisual(q.id)
            const IconComp = vis.icon

            return (
              <div
                key={q.id}
                className={`p-3.5 rounded-2xl border transition space-y-2.5 ${
                  q.claimed
                    ? 'bg-[#031610]/85 border-white/10 opacity-65'
                    : done
                      ? 'bg-gradient-to-r from-[#0a382a] to-[#052319] border-amber-400/55 shadow-[0_6px_18px_rgba(251,191,36,0.14)]'
                      : 'bg-[#041d15] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl bg-gradient-to-br ${vis.iconBox} border flex items-center justify-center shrink-0`}
                    >
                      <IconComp className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-white truncate">
                          {t(`quest_${q.id}_title`, { defaultValue: q.title })}
                        </span>
                        <span
                          className={`text-[9px] font-black px-1.5 py-0.5 rounded-md border shrink-0 ${vis.badgeClass}`}
                        >
                          {t(vis.badgeKey)}
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-200/75 mt-0.5 leading-snug">
                        {t(`quest_${q.id}_desc`, { defaultValue: q.desc })}
                      </p>
                    </div>
                  </div>

                  {q.claimed ? (
                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-black text-emerald-300">
                      <Check className="w-3.5 h-3.5" />
                      {t('daily_master_claimed')}
                    </span>
                  ) : done ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleClaimQuest(
                          q.id,
                          t(`quest_${q.id}_title`, { defaultValue: q.title }),
                        )
                      }
                      className="shrink-0 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 text-[#041d15] text-xs font-black shadow transition active:scale-95 cursor-pointer"
                    >
                      {t('quest_claim_btn', { coins: q.rewardCoins })}
                    </button>
                  ) : (
                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/40 border border-amber-400/30 text-xs font-black text-amber-300 tabular-nums">
                      <Coins className="w-3.5 h-3.5" />+{q.rewardCoins}
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="w-full h-2.5 rounded-full bg-black/50 overflow-hidden border border-white/10 p-0.5">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        done
                          ? 'bg-gradient-to-r from-amber-300 to-yellow-500'
                          : 'bg-gradient-to-r from-emerald-400 to-teal-300'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-bold text-emerald-200/70 tabular-nums">
                    <span>{t('quest_progress_label')}</span>
                    <span>
                      {Math.min(q.progress, q.target)} / {q.target}
                    </span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Mükafat Bildiriş Modalı */}
      <AnimatePresence>
        {rewardPopup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setRewardPopup(null)}
          >
            <motion.div
              initial={{ scale: 0.88, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.88, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs rounded-3xl bg-gradient-to-b from-[#0c4433] to-[#041d15] border-2 border-amber-400/70 p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.75)] space-y-3.5"
            >
              <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-200 via-amber-400 to-yellow-600 text-[#041d15] flex items-center justify-center shadow-[0_10px_28px_rgba(251,191,36,0.45)]">
                <Coins className="w-9 h-9 stroke-[2.3]" />
              </div>

              <div className="space-y-1">
                <h3 className="text-lg font-black text-white">
                  {rewardPopup.title}
                </h3>
                <div className="text-3xl font-black text-amber-300 tabular-nums">
                  +{rewardPopup.coins} {t('coins_unit')}
                </div>
                {rewardPopup.extra && (
                  <div className="inline-block px-3 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/45 text-[11px] font-black text-sky-200">
                    {rewardPopup.extra}
                  </div>
                )}
                <p className="text-xs text-emerald-100/80 pt-1 leading-relaxed">
                  {rewardPopup.subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setRewardPopup(null)}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-[#041d15] font-black text-xs shadow-lg cursor-pointer"
              >
                {t('popup_awesome')}
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
