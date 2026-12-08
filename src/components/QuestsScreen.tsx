import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Calendar,
  Check,
  Clock,
  Coins,
  Crown,
  Flame,
  Gift,
  Sparkles,
  Star,
  Target,
  Ticket,
  Trophy,
  Zap,
} from 'lucide-react'
import { useAppStore } from '../store/useAppStore'

const WHEEL_SECTORS = [
  { label: '+25', sub: 'Qəpik', color: '#0f513e', text: '#fde68a' },
  { label: '+100', sub: 'Qəpik', color: '#d97706', text: '#ffffff' },
  { label: '+50', sub: 'Qəpik', color: '#064e3b', text: '#a7f3d0' },
  { label: '2X', sub: 'Bonus', color: '#0284c7', text: '#ffffff' },
  { label: '+75', sub: 'Qəpik', color: '#0f513e', text: '#fde68a' },
  { label: '+250', sub: 'Super', color: '#9333ea', text: '#ffffff' },
  { label: '+40', sub: 'Qəpik', color: '#064e3b', text: '#a7f3d0' },
  { label: '+500', sub: 'JACKPOT', color: '#f59e0b', text: '#052219' },
]

const DAILY_STREAK_REWARDS = [
  { day: 1, coins: 30, vip: false },
  { day: 2, coins: 50, vip: false },
  { day: 3, coins: 80, vip: false },
  { day: 4, coins: 120, vip: false },
  { day: 5, coins: 180, vip: false },
  { day: 6, coins: 250, vip: false },
  { day: 7, coins: 500, vip: true },
]

function formatDuration(ms: number): string {
  if (ms <= 0) return 'Hazırdır!'
  const totalSec = Math.floor(ms / 1000)
  const h = Math.floor(totalSec / 3600)
  const m = Math.floor((totalSec % 3600) / 60)
  const s = totalSec % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function QuestsScreen({
  onGoShop,
}: {
  onGoShop: () => void
}) {
  const {
    economy,
    claimDailyLogin,
    claimFreeChest,
    claimQuestReward,
    claimDailyMasterBonus,
    spinLuckyWheel,
  } = useAppStore()

  const [questTab, setQuestTab] = useState<'daily' | 'weekly'>('daily')
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [wheelRotation, setWheelRotation] = useState(0)
  const [isSpinning, setIsSpinning] = useState(false)
  const [rewardPopup, setRewardPopup] = useState<{
    title: string
    subtitle: string
    coins: number
    extra?: string
  } | null>(null)

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const todayKey = new Date(nowMs).toISOString().slice(0, 10)
  const dailyLoginReady = economy.lastDailyClaimDate !== todayKey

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

  const handleSpin = () => {
    if (!canSpin) return
    const result = spinLuckyWheel()
    if (!result.ok) return

    setIsSpinning(true)
    const sliceDeg = 360 / WHEEL_SECTORS.length
    const targetAngle = 360 - (result.sectorIndex * sliceDeg + sliceDeg / 2)
    const currentMod = ((wheelRotation % 360) + 360) % 360
    const delta = (targetAngle - currentMod + 360) % 360
    const nextRotation = wheelRotation + 360 * 5 + delta
    setWheelRotation(nextRotation)

    window.setTimeout(() => {
      setIsSpinning(false)
      setRewardPopup({
        title: result.label === '+500' ? 'JACKPOT UDUŞU!' : 'Bəxt Çarxı Mükafatı!',
        subtitle: result.isDoubleBoost
          ? 'Qəpik balansınıza əlavə olundu və növbəti qələbə üçün 2X Qəpik aktivləşdi!'
          : 'Mükafat balansınıza dərhal əlavə edildi.',
        coins: result.rewardCoins,
        extra: result.isDoubleBoost ? '2X Qəpik Kartı Aktivdir' : undefined,
      })
    }, 3400)
  }

  const handleClaimChest = () => {
    const res = claimFreeChest()
    if (!res.ok) return
    setRewardPopup({
      title: 'Kömək Sandığı Açıldı!',
      subtitle: 'Hər 4 saatdan bir pulsuz Qəpik sandığı götürə bilərsiniz.',
      coins: res.reward,
    })
  }

  const handleClaimDailyLogin = () => {
    const res = claimDailyLogin()
    if (!res.ok) return
    setRewardPopup({
      title: `${economy.dailyStreakDay}-ci Gün Mükafatı!`,
      subtitle: 'Ardıcıl hər gün daxil olaraq daha böyük Qəpik qazanın.',
      coins: res.reward,
    })
  }

  const handleClaimQuest = (questId: string, questTitle: string) => {
    const res = claimQuestReward(questId)
    if (!res.ok) return
    setRewardPopup({
      title: 'Tapşırıq Tamamlandı!',
      subtitle: questTitle,
      coins: res.reward,
    })
  }

  const handleClaimMasterBonus = () => {
    const res = claimDailyMasterBonus()
    if (!res.ok) return
    setRewardPopup({
      title: 'Gündəlik Böyük Sandıq!',
      subtitle: 'Bütün gündəlik tapşırıqları tamamladığınız üçün xüsusi mükafat!',
      coins: res.reward,
      extra: '+1 Bəxt Çarxı Bileti',
    })
  }

  const wheelGradient = WHEEL_SECTORS.map((s, idx) => {
    const start = idx * 45
    const end = (idx + 1) * 45
    return `${s.color} ${start}deg ${end}deg`
  }).join(', ')

  return (
    <motion.div
      key="quests"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.12 }}
      className="space-y-3.5"
    >
      {/* 1. Qəpik Balansı və 4 Saatlıq Pulsuz Sandıq */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#105440] via-[#093629] to-[#041d15] border border-amber-400/40 p-4 shadow-[0_14px_34px_rgba(0,0,0,0.38)]">
        <div className="pointer-events-none absolute -top-16 -right-12 w-44 h-44 rounded-full bg-amber-400/15 blur-2xl" />

        <div className="relative flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-300 via-amber-400 to-yellow-600 text-[#052219] flex items-center justify-center shadow-[0_8px_20px_rgba(245,158,11,0.35)] shrink-0">
              <Coins className="w-6 h-6 stroke-[2.4]" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-200/75">
                Qəpik Balansınız
              </div>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-black text-amber-300 tabular-nums leading-tight">
                  {economy.coins.toLocaleString()}
                </span>
                <span className="text-xs font-black text-amber-200/85">Qəpik</span>
                {economy.doubleCoinsActive && (
                  <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-sky-500/25 border border-sky-400/50 text-sky-200">
                    2X Aktiv
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onGoShop}
            className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052219] font-black text-xs shadow transition active:scale-95 shrink-0 cursor-pointer"
          >
            Mağazaya Keç
          </button>
        </div>

        {/* 4 Saatlıq Pulsuz Sandıq Zolağı */}
        <div className="relative mt-3.5 pt-3 border-t border-white/10 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                freeChestReady
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 animate-pulse'
                  : 'bg-black/35 border-white/10 text-emerald-200/60'
              }`}
            >
              <Gift className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-white truncate">
                4 Saatlıq Kömək Sandığı
              </div>
              <div className="text-[10px] text-emerald-200/70 flex items-center gap-1 tabular-nums">
                <Clock className="w-3 h-3 text-amber-300 shrink-0" />
                <span>
                  {freeChestReady
                    ? 'Pulsuz +25 Qəpik götürməyə hazırdır!'
                    : `Növbəti sandıq: ${formatDuration(chestRemainingMs)}`}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!freeChestReady}
            onClick={handleClaimChest}
            className={`px-3 py-2 rounded-xl text-[11px] font-black shrink-0 transition cursor-pointer ${
              freeChestReady
                ? 'bg-emerald-400 hover:bg-emerald-300 text-[#052219] shadow-[0_4px_14px_rgba(52,211,153,0.35)]'
                : 'bg-white/10 text-emerald-200/50 cursor-not-allowed'
            }`}
          >
            {freeChestReady ? '+25 Götür' : 'Gözlə'}
          </button>
        </div>
      </div>

      {/* 2. Bəxt Çarxı (Lucky Wheel) */}
      <div className="rounded-3xl bg-[#093629]/95 border border-amber-400/30 p-4 shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" />
              <span>Bəxt Çarxı</span>
            </div>
            <div className="text-[11px] text-emerald-200/70">
              Hər gün 1 pulsuz fırlatma • Jackpot +500 Qəpik
            </div>
          </div>

          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-black/40 border border-amber-400/30 text-[11px] font-black text-amber-300">
            <Ticket className="w-3.5 h-3.5" />
            <span>
              {freeSpinReady
                ? '1 Pulsuz'
                : economy.spinTickets > 0
                  ? `${economy.spinTickets} Bilet`
                  : formatDuration(spinRemainingMs)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-1">
          <div className="relative w-36 h-36 sm:w-40 sm:h-40 shrink-0 mx-auto">
            <div className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-20 w-0 h-0 border-l-[9px] border-l-transparent border-r-[9px] border-r-transparent border-t-[15px] border-t-amber-300 drop-shadow-[0_3px_6px_rgba(0,0,0,0.6)]" />

            <div
              className="w-full h-full rounded-full border-4 border-amber-400 shadow-[0_0_25px_rgba(251,191,36,0.28)] relative overflow-hidden"
              style={{
                background: `conic-gradient(${wheelGradient})`,
                transform: `rotate(${wheelRotation}deg)`,
                transition: isSpinning
                  ? 'transform 3.3s cubic-bezier(0.15, 0.85, 0.2, 1)'
                  : 'none',
              }}
            >
              {WHEEL_SECTORS.map((sec, idx) => {
                const angle = idx * 45 + 22.5
                return (
                  <div
                    key={idx}
                    className="absolute inset-0 flex justify-center pt-2.5 pointer-events-none"
                    style={{ transform: `rotate(${angle}deg)` }}
                  >
                    <div className="text-center leading-none">
                      <div
                        className="text-[11px] font-black tracking-tight"
                        style={{ color: sec.text }}
                      >
                        {sec.label}
                      </div>
                      <div
                        className="text-[7px] font-extrabold uppercase opacity-85 mt-0.5"
                        style={{ color: sec.text }}
                      >
                        {sec.sub}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <button
              type="button"
              disabled={!canSpin}
              onClick={handleSpin}
              className={`absolute inset-0 m-auto w-12 h-12 rounded-full border-2 font-black text-[10px] uppercase tracking-wider shadow-xl flex items-center justify-center transition cursor-pointer z-10 ${
                canSpin
                  ? 'bg-gradient-to-br from-amber-300 to-amber-500 border-white text-[#052219] hover:scale-105 active:scale-95'
                  : 'bg-[#041d15] border-white/20 text-emerald-200/50 cursor-not-allowed'
              }`}
            >
              {isSpinning ? '...' : 'FIRLAT'}
            </button>
          </div>

          <div className="flex-1 min-w-0 space-y-2.5">
            <div className="p-2.5 rounded-2xl bg-[#041d15] border border-white/10 space-y-1">
              <div className="text-[11px] font-extrabold text-white">
                Böyük Mükafatlar
              </div>
              <div className="text-[10px] text-emerald-200/75 leading-snug">
                +25-dən <span className="text-amber-300 font-black">+500 Qəpik</span> Jackpot və <span className="text-sky-300 font-black">2X Qəpik</span> kartı qazanın!
              </div>
            </div>

            <button
              type="button"
              disabled={!canSpin}
              onClick={handleSpin}
              className={`w-full py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition cursor-pointer ${
                canSpin
                  ? 'bg-gradient-to-r from-amber-300 via-amber-400 to-yellow-500 text-[#052219] shadow-[0_6px_18px_rgba(245,158,11,0.3)] active:scale-[0.98]'
                  : 'bg-white/10 text-emerald-200/50 cursor-not-allowed'
              }`}
            >
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>
                {isSpinning
                  ? 'Fırlanır...'
                  : freeSpinReady
                    ? 'Pulsuz Fırlat'
                    : economy.spinTickets > 0
                      ? 'Biletlə Fırlat'
                      : 'Sabah Yenilənəcək'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* 3. 7 Günlük Giriş Təqvimi */}
      <div className="rounded-3xl bg-[#093629]/90 border border-emerald-500/25 p-4 shadow-lg space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black text-white flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-amber-300" />
            <span>7 Günlük Giriş Təqvimi</span>
          </span>
          <span className="text-[11px] font-extrabold text-amber-300">
            Gün {economy.dailyStreakDay}/7
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {DAILY_STREAK_REWARDS.map((item) => {
            const isPast = item.day < economy.dailyStreakDay
            const isToday = item.day === economy.dailyStreakDay
            const isClaimedToday = isToday && !dailyLoginReady

            return (
              <div
                key={item.day}
                className={`rounded-xl p-1.5 border text-center flex flex-col items-center justify-between gap-1 ${
                  isToday && dailyLoginReady
                    ? 'bg-gradient-to-b from-amber-400/30 to-amber-500/10 border-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.28)]'
                    : isPast || isClaimedToday
                      ? 'bg-emerald-500/15 border-emerald-400/40'
                      : 'bg-[#041d15] border-white/10 opacity-65'
                }`}
              >
                <span className="text-[9px] font-extrabold text-emerald-200/75">
                  G{item.day}
                </span>

                {isPast || isClaimedToday ? (
                  <div className="w-5 h-5 rounded-full bg-emerald-400 text-[#052219] flex items-center justify-center">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </div>
                ) : item.vip ? (
                  <Crown className="w-4 h-4 text-amber-300" />
                ) : (
                  <Coins className="w-4 h-4 text-amber-300" />
                )}

                <span className="text-[9px] font-black text-amber-300 tabular-nums">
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
          className={`w-full py-2.5 rounded-xl font-black text-xs transition cursor-pointer ${
            dailyLoginReady
              ? 'bg-gradient-to-r from-emerald-400 to-teal-300 text-[#052219] shadow-md active:scale-[0.99]'
              : 'bg-[#041d15] border border-white/10 text-emerald-200/55 cursor-not-allowed'
          }`}
        >
          {dailyLoginReady
            ? `Bugünkü Mükafatı Götür (+${DAILY_STREAK_REWARDS[economy.dailyStreakDay - 1]?.coins ?? 30} Qəpik)`
            : 'Bugünkü Giriş Mükafatı Götürülüb ✓'}
        </button>
      </div>

      {/* 4. Gündəlik və Həftəlik Tapşırıqlar */}
      <div className="rounded-3xl bg-[#093629]/90 border border-emerald-500/25 p-4 shadow-lg space-y-3">
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#041a13] border border-white/10">
          <button
            type="button"
            onClick={() => setQuestTab('daily')}
            className={`py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
              questTab === 'daily'
                ? 'bg-amber-400 text-[#052219] shadow'
                : 'text-emerald-200/75 hover:text-white'
            }`}
          >
            <Target className="w-3.5 h-3.5" />
            <span>Gündəlik ({dailyCompletedCount}/{dailyQuests.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setQuestTab('weekly')}
            className={`py-2 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition cursor-pointer ${
              questTab === 'weekly'
                ? 'bg-amber-400 text-[#052219] shadow'
                : 'text-emerald-200/75 hover:text-white'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Həftəlik Marafon</span>
          </button>
        </div>

        {/* Gündəlik 4/4 Böyük Bonus Sandığı */}
        {questTab === 'daily' && (
          <div className="p-3 rounded-2xl bg-gradient-to-r from-amber-400/15 via-amber-400/10 to-[#041d15] border border-amber-400/35 flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 shrink-0" />
                <span>4/4 Gündəlik Tamamlama Bonusu</span>
              </div>
              <div className="text-[10px] text-emerald-100/80 mt-0.5">
                +100 Qəpik və +1 Bəxt Çarxı Bileti
              </div>
            </div>

            <button
              type="button"
              disabled={!allDailyCompleted || economy.dailyBonusClaimed}
              onClick={handleClaimMasterBonus}
              className={`px-3 py-2 rounded-xl text-[11px] font-black shrink-0 transition cursor-pointer ${
                economy.dailyBonusClaimed
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                  : allDailyCompleted
                    ? 'bg-amber-400 hover:bg-amber-300 text-[#052219] shadow'
                    : 'bg-white/10 text-emerald-200/50 cursor-not-allowed'
              }`}
            >
              {economy.dailyBonusClaimed
                ? 'Alınıb'
                : allDailyCompleted
                  ? 'Sandığı Aç'
                  : `${dailyCompletedCount}/${dailyQuests.length}`}
            </button>
          </div>
        )}

        {/* Tapşırıq Siyahısı */}
        <div className="space-y-2">
          {activeQuests.map((q) => {
            const done = q.progress >= q.target
            const pct = Math.min(100, Math.round((q.progress / q.target) * 100))

            return (
              <div
                key={q.id}
                className={`p-3 rounded-2xl border transition space-y-2 ${
                  q.claimed
                    ? 'bg-[#031610]/80 border-white/10 opacity-65'
                    : done
                      ? 'bg-[#06291e] border-amber-400/50 shadow-[0_4px_14px_rgba(251,191,36,0.12)]'
                      : 'bg-[#041d15] border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                      <span className="text-xs font-black text-white truncate">
                        {q.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-200/70 mt-0.5 truncate">
                      {q.desc}
                    </p>
                  </div>

                  {q.claimed ? (
                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-black text-emerald-300">
                      <Check className="w-3.5 h-3.5" />
                      Alınıb
                    </span>
                  ) : done ? (
                    <button
                      type="button"
                      onClick={() => handleClaimQuest(q.id, q.title)}
                      className="shrink-0 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-300 to-amber-500 text-[#052219] text-[11px] font-black shadow transition active:scale-95 cursor-pointer"
                    >
                      +{q.rewardCoins} Götür
                    </button>
                  ) : (
                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-black/35 border border-amber-400/25 text-[11px] font-black text-amber-300 tabular-nums">
                      <Coins className="w-3 h-3" />+{q.rewardCoins}
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="w-full h-2 rounded-full bg-black/45 overflow-hidden border border-white/5">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        done
                          ? 'bg-gradient-to-r from-amber-300 to-yellow-500'
                          : 'bg-gradient-to-r from-emerald-400 to-teal-300'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-bold text-emerald-200/65 tabular-nums">
                    <span>İrəliləyiş</span>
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
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setRewardPopup(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xs rounded-3xl bg-[#07291f] border-2 border-amber-400/65 p-5 text-center shadow-2xl space-y-3"
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 text-[#052219] flex items-center justify-center shadow-lg">
                <Coins className="w-8 h-8 stroke-[2.4]" />
              </div>

              <div className="space-y-1">
                <h3 className="text-lg font-black text-white">
                  {rewardPopup.title}
                </h3>
                <div className="text-2xl font-black text-amber-300 tabular-nums">
                  +{rewardPopup.coins} Qəpik
                </div>
                {rewardPopup.extra && (
                  <div className="inline-block px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/40 text-[11px] font-black text-sky-200">
                    {rewardPopup.extra}
                  </div>
                )}
                <p className="text-xs text-emerald-100/80 pt-1">
                  {rewardPopup.subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setRewardPopup(null)}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] font-black text-xs shadow-lg cursor-pointer"
              >
                Əla!
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
