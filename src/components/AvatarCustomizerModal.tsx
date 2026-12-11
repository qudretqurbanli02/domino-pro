import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Camera,
  Check,
  Coins,
  Crown,
  Flame,
  Frame,
  Gem,
  Shield,
  Star,
  Loader2,
  Lock,
  Sparkles,
  Trophy,
  Upload,
} from 'lucide-react'
import {
  AVATAR_PRESETS,
  PROFILE_FRAMES,
  isUnlockRuleSatisfied,
  type AvatarPresetId,
  type ProfileFrameId,
} from '../utils/avatarCatalog'
import { uploadCustomAvatar } from '../lib/avatarUpload'
import { PlayerAvatar } from './PlayerAvatar'

interface AvatarCustomizerModalProps {
  open: boolean
  username: string
  userId?: string
  isGuest?: boolean
  rating: number
  coins: number
  avatarId: AvatarPresetId
  avatarUrl: string | null
  frameId: ProfileFrameId
  unlockedCosmetics: string[]
  onClose: () => void
  onSpendCoinsForItem: (itemId: string, price: number, label: string) => boolean
  onApplyAvatarPreset: (presetId: AvatarPresetId) => void
  onApplyCustomPhoto: (url: string) => void
  onApplyFrame: (frameId: ProfileFrameId) => void
}

export function AvatarCustomizerModal(props: AvatarCustomizerModalProps) {
  if (!props.open) return null
  return <AvatarCustomizerModalBody {...props} />
}

function AvatarCustomizerModalBody({
  username,
  userId,
  isGuest = false,
  rating,
  coins,
  avatarId,
  avatarUrl,
  frameId,
  unlockedCosmetics,
  onClose,
  onSpendCoinsForItem,
  onApplyAvatarPreset,
  onApplyCustomPhoto,
  onApplyFrame,
}: AvatarCustomizerModalProps) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<'avatars' | 'frames'>('avatars')
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setErrorMsg(null)
    setNotice(null)

    if (isGuest || !userId) {
      setErrorMsg(t('avatar_login_required'))
      return
    }

    setUploading(true)
    const res = await uploadCustomAvatar(userId, file)
    setUploading(false)

    if (res.error || !res.url) {
      setErrorMsg(res.error ?? t('avatar_upload_failed'))
      return
    }

    onApplyCustomPhoto(res.url)
    setNotice(t('avatar_upload_success'))
  }

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-stretch sm:items-center justify-center p-0 sm:p-4"
      >
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 30, stiffness: 320 }}
          onClick={(e) => e.stopPropagation()}
          className="w-full h-[100dvh] sm:h-[88vh] sm:max-h-[820px] sm:max-w-lg rounded-none sm:rounded-3xl bg-gradient-to-b from-[#0b3e30] via-[#06261d] to-[#031510] sm:border border-amber-400/40 shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="shrink-0 pt-[max(0.85rem,env(safe-area-inset-top))] px-4 pb-3.5 bg-gradient-to-b from-[#105743] to-[#052219] border-b border-emerald-500/25">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-emerald-100 text-xs font-extrabold transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t('back_label')}</span>
              </button>

              <div className="text-xs font-black uppercase tracking-widest text-amber-300">
                {t('avatar_modal_title')}
              </div>

              <div className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-300 text-xs font-black tabular-nums">
                <Coins className="w-3.5 h-3.5" />
                <span>{coins}</span>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-3.5 p-3 rounded-2xl bg-[#041812]/85 border border-emerald-500/20">
              <PlayerAvatar
                username={username}
                avatarId={avatarId}
                avatarUrl={avatarUrl}
                frameId={frameId}
                size="lg"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-black text-white truncate">
                  {username}
                </div>
                <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1 mt-0.5">
                  <Trophy className="w-3 h-3" />
                  <span>{rating} ELO • {t('avatar_collection_sub')}</span>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#052219] text-[11px] font-black inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{t('upload_own_photo')}</span>
                  </button>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => onApplyAvatarPreset(avatarId)}
                      className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-emerald-100 text-[11px] font-bold transition cursor-pointer"
                    >
                      {t('back_to_preset')}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#041711] border border-emerald-500/20">
              <button
                type="button"
                onClick={() => setTab('avatars')}
                className={`py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  tab === 'avatars'
                    ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] shadow'
                    : 'text-emerald-200/75 hover:text-white'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{t('avatars_tab')} ({AVATAR_PRESETS.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('frames')}
                className={`py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  tab === 'frames'
                    ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-[#052219] shadow'
                    : 'text-emerald-200/75 hover:text-white'
                }`}
              >
                <Frame className="w-3.5 h-3.5" />
                <span>{t('frames_tab')} ({PROFILE_FRAMES.length})</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
            {errorMsg && (
              <div className="sticky top-0 z-10 backdrop-blur-md p-3 rounded-2xl bg-rose-950/90 border border-rose-400/50 text-xs text-rose-200 shadow-lg font-semibold">
                {errorMsg}
              </div>
            )}
            {notice && (
              <div className="sticky top-0 z-10 backdrop-blur-md p-3 rounded-2xl bg-[#04241b]/95 border border-emerald-400/50 text-xs text-emerald-200 shadow-lg font-bold">
                {notice}
              </div>
            )}

            {tab === 'avatars' ? (
              <div className="grid grid-cols-2 gap-2.5">
                {AVATAR_PRESETS.map((preset) => {
                  const unlocked = isUnlockRuleSatisfied(
                    preset.unlock,
                    `avatar:${preset.id}`,
                    unlockedCosmetics,
                    rating,
                  )
                  const selected = !avatarUrl && avatarId === preset.id
                  const canAfford =
                    preset.unlock.type === 'coins' && coins >= preset.unlock.price

                  return (
                    <div
                      key={preset.id}
                      className={`p-3 rounded-2xl border flex flex-col justify-between gap-2.5 transition ${
                        selected
                          ? 'bg-amber-400/15 border-amber-400 shadow-lg'
                          : unlocked
                            ? 'bg-[#052219]/90 border-emerald-500/25'
                            : 'bg-black/35 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br ${preset.bgClass} flex items-center justify-center text-2xl shadow`}
                        >
                          {preset.emoji}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">
                            {preset.name}
                          </div>
                          <div className="text-[10px] font-bold text-emerald-200/70 truncate mt-0.5">
                            {preset.unlock.type === 'free'
                              ? t('free_label')
                              : preset.unlock.type === 'coins'
                                ? `${preset.unlock.price} ${t('coins_unit').toLowerCase()}`
                                : preset.unlock.rankLabel}
                          </div>
                        </div>
                      </div>

                      {selected ? (
                        <div className="py-1.5 px-2.5 rounded-xl bg-amber-400 text-[#052219] text-[11px] font-black flex items-center justify-center gap-1">
                          <Check className="w-3.5 h-3.5" />
                          <span>{t('selected_label')}</span>
                        </div>
                      ) : unlocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            setErrorMsg(null)
                            onApplyAvatarPreset(preset.id)
                            setNotice(t('avatar_selected_notice', { name: preset.name }))
                          }}
                          className="py-1.5 px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-extrabold transition cursor-pointer"
                        >
                          {t('select_btn')}
                        </button>
                      ) : preset.unlock.type === 'coins' ? (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => {
                            const price = (preset.unlock as { type: 'coins'; price: number }).price
                            const ok = onSpendCoinsForItem(
                              `avatar:${preset.id}`,
                              price,
                              preset.name,
                            )
                            if (!ok) {
                              setErrorMsg(t('not_enough_coins'))
                              return
                            }
                            setErrorMsg(null)
                            onApplyAvatarPreset(preset.id)
                            setNotice(t('avatar_bought_notice', { name: preset.name }))
                          }}
                          className={`py-1.5 px-2.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1 transition ${
                            canAfford
                              ? 'bg-amber-400 hover:bg-amber-300 text-[#052219] cursor-pointer'
                              : 'bg-white/5 text-emerald-200/40 cursor-not-allowed'
                          }`}
                        >
                          <Coins className="w-3 h-3" />
                          <span>{t('buy_btn')} ({preset.unlock.price})</span>
                        </button>
                      ) : (
                        <div className="py-1.5 px-2 rounded-xl bg-black/40 border border-white/10 text-emerald-200/60 text-[10px] font-extrabold flex items-center justify-center gap-1">
                          <Lock className="w-3 h-3 text-amber-300/80" />
                          {preset.unlock.type === 'rating' && (<span className="truncate">{preset.unlock.rankLabel}</span>)}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="space-y-2.5">
                {PROFILE_FRAMES.map((frame) => {
                  const unlocked = isUnlockRuleSatisfied(
                    frame.unlock,
                    `frame:${frame.id}`,
                    unlockedCosmetics,
                    rating,
                  )
                  const selected = frameId === frame.id
                  const canAfford =
                    frame.unlock.type === 'coins' && coins >= frame.unlock.price

                  return (
                    <div
                      key={frame.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-3 transition ${
                        selected
                          ? 'bg-amber-400/15 border-amber-400 shadow-lg'
                          : unlocked
                            ? 'bg-[#052219]/90 border-emerald-500/25'
                            : 'bg-black/35 border-white/10'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-12 h-12 shrink-0 rounded-2xl p-[3px] ${frame.ringClass} ${frame.glowClass}`}
                        >
                          <div className="w-full h-full rounded-[13px] bg-[#06261d] flex items-center justify-center text-amber-300">
                            {frame.badgeIcon === 'crown' ? (
                              <Crown className="w-5 h-5" />
                            ) : frame.badgeIcon === 'flame' ? (
                            <Flame className="w-5 h-5 text-orange-400" />
                          ) : frame.badgeIcon === 'gem' ? (
                            <Gem className="w-5 h-5 text-cyan-300" />
                          ) : frame.badgeIcon === 'star' ? (
                            <Star className="w-5 h-5 text-sky-300" />
                          ) : frame.badgeIcon === 'shield' ? (
                            <Shield className="w-5 h-5 text-slate-200" />
                          ) : (
                            <Sparkles className="w-5 h-5 text-emerald-300" />
                          )}
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">
                            {frame.name}
                          </div>
                          <div className="text-[11px] text-emerald-200/70 truncate">
                            {frame.subtitle}
                          </div>
                          <div className="mt-0.5 text-[10px] font-extrabold">
                            {frame.unlock.type === 'free' ? (
                              <span className="text-emerald-300">{t('starter_tier_label')}</span>
                            ) : frame.unlock.type === 'coins' ? (
                              <span className="text-amber-300">
                                {frame.unlock.price} {t('coins_unit').toLowerCase()}
                              </span>
                            ) : (
                              <span className="text-sky-300">
                                {frame.unlock.rankLabel}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {selected ? (
                          <span className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#052219] text-[11px] font-black inline-flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" />
                            <span>{t('active_label')}</span>
                          </span>
                        ) : unlocked ? (
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg(null)
                              onApplyFrame(frame.id)
                              setNotice(t('frame_applied_notice', { name: frame.name }))
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-extrabold transition cursor-pointer"
                          >
                            {t('equip_btn')}
                          </button>
                        ) : frame.unlock.type === 'coins' ? (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => {
                              const price = (frame.unlock as { type: 'coins'; price: number }).price
                              const ok = onSpendCoinsForItem(
                                `frame:${frame.id}`,
                                price,
                                frame.name,
                              )
                              if (!ok) {
                                setErrorMsg(t('not_enough_coins'))
                                return
                              }
                              setErrorMsg(null)
                              onApplyFrame(frame.id)
                              setNotice(t('frame_bought_notice', { name: frame.name }))
                            }}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-black inline-flex items-center gap-1 transition ${
                              canAfford
                                ? 'bg-amber-400 hover:bg-amber-300 text-[#052219] cursor-pointer'
                                : 'bg-white/5 text-emerald-200/40 cursor-not-allowed'
                            }`}
                          >
                            <Coins className="w-3 h-3" />
                            <span>{frame.unlock.price}</span>
                          </button>
                        ) : (
                          <div className="px-2.5 py-1.5 rounded-xl bg-black/45 border border-white/10 text-emerald-200/60 text-[10px] font-extrabold inline-flex items-center gap-1">
                            <Lock className="w-3 h-3 text-amber-300/80" />
                            {frame.unlock.type === 'rating' && (<span>{frame.unlock.minRating}+ ELO</span>)}
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
