import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Bell,
  Check,
  CheckCheck,
  MessageCircle,
  Sparkles,
  Swords,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react'
import { PlayerAvatar } from './PlayerAvatar'
import type {
  FriendItem,
  UserNotification,
} from '../lib/socialApi'

function formatRelativeTime(
  iso: string,
  t: TFunction,
): string {
  const ts = new Date(iso).getTime()
  if (Number.isNaN(ts)) return ''
  const diffSec = Math.max(1, Math.floor((Date.now() - ts) / 1000))
  if (diffSec < 60) return t('time_just_now')
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return t('time_mins_ago', { count: diffMin })
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return t('time_hours_ago', { count: diffHour })
  const diffDay = Math.floor(diffHour / 24)
  return t('time_days_ago', { count: diffDay })
}

interface NotificationsModalProps {
  open: boolean
  incomingRequests: FriendItem[]
  friends: FriendItem[]
  unreadByFriend: Record<string, number>
  notifications: UserNotification[]
  onClose: () => void
  onAcceptFriendRequest: (friendshipId: string, requesterId: string) => Promise<void>
  onDeclineFriendRequest: (friendshipId: string) => Promise<void>
  onOpenFriendChat: (friend: FriendItem) => void
  onJoinGameInvite: (roomCode: string, notificationId: string) => Promise<void>
  onMarkNotificationRead: (notificationId: string) => Promise<void>
  onMarkAllRead: () => Promise<void>
  onDeleteNotification: (notificationId: string) => Promise<void>
}

export function NotificationsModal({
  open,
  incomingRequests,
  friends,
  unreadByFriend,
  notifications,
  onClose,
  onAcceptFriendRequest,
  onDeclineFriendRequest,
  onOpenFriendChat,
  onJoinGameInvite,
  onMarkNotificationRead,
  onMarkAllRead,
  onDeleteNotification,
}: NotificationsModalProps) {
  const { t } = useTranslation()
  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  const unreadFriends = friends.filter(
    (f) => (unreadByFriend[f.profile.id] ?? 0) > 0,
  )
  const totalUnreadMessages = unreadFriends.reduce(
    (sum, f) => sum + (unreadByFriend[f.profile.id] ?? 0),
    0,
  )
  const unreadSystemCount = notifications.filter((n) => !n.is_read).length
  const totalBadgeCount =
    incomingRequests.length + totalUnreadMessages + unreadSystemCount

  const isEmpty =
    incomingRequests.length === 0 &&
    unreadFriends.length === 0 &&
    notifications.length === 0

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
          className="w-full h-[100dvh] sm:h-[86vh] sm:max-h-[780px] sm:max-w-lg rounded-none sm:rounded-3xl bg-gradient-to-b from-[#0b3e30] via-[#06261d] to-[#031510] sm:border border-amber-400/40 shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="shrink-0 pt-[max(0.85rem,env(safe-area-inset-top))] px-4 pb-3.5 bg-gradient-to-b from-[#105743] to-[#052219] border-b border-emerald-500/25">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 text-emerald-100 text-xs font-extrabold transition cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t('back_label')}</span>
              </button>

              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-300" />
                <span className="text-xs font-black uppercase tracking-widest text-amber-300">
                  {t('notifications_title')}
                </span>
                {totalBadgeCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#052219] text-[10px] font-black">
                    {totalBadgeCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 text-white transition cursor-pointer"
                title={t('legal_close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {unreadSystemCount > 0 && (
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => void onMarkAllRead()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/35 text-amber-200 text-[11px] font-extrabold transition cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  {t('mark_all_read')}
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
            {isEmpty ? (
              <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center px-6 space-y-2.5">
                <div className="w-14 h-14 rounded-3xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center text-amber-300">
                  <Bell className="w-7 h-7" />
                </div>
                <div className="text-base font-black text-white">
                  {t('notifications_empty_title')}
                </div>
                <p className="text-xs text-emerald-200/70 max-w-xs leading-relaxed">
                  {t('notifications_empty_desc')}
                </p>
              </div>
            ) : (
              <>
                {incomingRequests.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                      <UserPlus className="w-3.5 h-3.5" />
                      {t('friend_requests_section')} ({incomingRequests.length})
                    </div>

                    {incomingRequests.map((req) => (
                      <div
                        key={req.friendshipId}
                        className="p-3.5 rounded-2xl bg-gradient-to-r from-[#0e4d3b] to-[#083327] border border-amber-400/40 flex items-center justify-between gap-3 shadow"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <PlayerAvatar
                            username={req.profile.username}
                            avatarId={req.profile.avatar_id}
                            avatarUrl={req.profile.avatar_url}
                            frameId={req.profile.frame_id}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-black text-white truncate">
                              {req.profile.username}
                            </div>
                            <div className="text-[11px] text-emerald-200/75">
                              {req.profile.rating} ELO • {t('sent_friend_request')}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              void onAcceptFriendRequest(
                                req.friendshipId,
                                req.profile.id,
                              )
                            }
                            title={t('accept_btn')}
                            className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#052219] text-xs font-black flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>{t('accept_short')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onDeclineFriendRequest(req.friendshipId)
                            }
                            title={t('decline_btn')}
                            className="p-2 rounded-xl bg-white/10 hover:bg-rose-500/25 text-rose-300 transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {unreadFriends.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5 text-amber-300" />
                      {t('new_messages_section')} ({totalUnreadMessages})
                    </div>

                    {unreadFriends.map((f) => {
                      const count = unreadByFriend[f.profile.id] ?? 0
                      return (
                        <button
                          key={f.friendshipId}
                          type="button"
                          onClick={() => {
                            onClose()
                            onOpenFriendChat(f)
                          }}
                          className="w-full p-3.5 rounded-2xl bg-[#093629] hover:bg-[#0d4736] border border-emerald-400/30 flex items-center justify-between gap-3 text-left transition cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="relative shrink-0">
                              <PlayerAvatar
                                username={f.profile.username}
                                avatarId={f.profile.avatar_id}
                                avatarUrl={f.profile.avatar_url}
                                frameId={f.profile.frame_id}
                                size="sm"
                              />
                              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-[#052219] text-[10px] font-black flex items-center justify-center z-10">
                                {count}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-black text-white truncate">
                                {f.profile.username}
                              </div>
                              <div className="text-xs text-amber-200/90 truncate">
                                {t('unread_messages_count', { count })}
                              </div>
                            </div>
                          </div>

                          <span className="shrink-0 px-3 py-1.5 rounded-xl bg-amber-400/20 border border-amber-400/40 text-amber-300 text-xs font-extrabold">
                            {t('read_btn')}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}

                {notifications.length > 0 && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-black uppercase tracking-wider text-emerald-200/80 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                      {t('invites_and_alerts_section')}
                    </div>

                    {notifications.map((n) => {
                      const isInvite = n.type === 'game_invite' && Boolean(n.payload?.room_code)
                      const isFriendAccepted = n.type === 'friend_accepted'

                      return (
                        <div
                          key={n.id}
                          onClick={() => {
                            if (!n.is_read) void onMarkNotificationRead(n.id)
                          }}
                          className={`p-3.5 rounded-2xl border transition ${
                            n.is_read
                              ? 'bg-[#052219]/80 border-white/10'
                              : 'bg-gradient-to-r from-[#0e4d3b] to-[#072d22] border-amber-400/45 shadow'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className={`mt-0.5 w-9 h-9 shrink-0 rounded-xl flex items-center justify-center ${
                                  isInvite
                                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                                    : isFriendAccepted
                                      ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
                                      : 'bg-sky-400/20 text-sky-300 border border-sky-400/40'
                                }`}
                              >
                                {isInvite ? (
                                  <Swords className="w-4 h-4" />
                                ) : isFriendAccepted ? (
                                  <UserCheck className="w-4 h-4" />
                                ) : (
                                  <Bell className="w-4 h-4" />
                                )}
                              </div>

                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-black text-white">
                                    {n.title}
                                  </span>
                                  {!n.is_read && (
                                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                                  )}
                                </div>
                                <p className="mt-0.5 text-xs text-emerald-100/85 leading-relaxed break-words">
                                  {n.body}
                                </p>
                                <div className="mt-1 text-[10px] text-emerald-200/50">
                                  {formatRelativeTime(n.created_at, t)}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                void onDeleteNotification(n.id)
                              }}
                              title={t('delete_btn')}
                              className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-200/50 hover:text-rose-300 transition cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {isInvite && (
                            <div className="mt-2.5 pl-12">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  void onJoinGameInvite(
                                    n.payload.room_code,
                                    n.id,
                                  )
                                }}
                                className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-[#052219] text-xs font-black flex items-center justify-center gap-1.5 shadow cursor-pointer"
                              >
                                <Swords className="w-3.5 h-3.5" />
                                <span>{t('join_game_btn')} (#{n.payload.room_code})</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
