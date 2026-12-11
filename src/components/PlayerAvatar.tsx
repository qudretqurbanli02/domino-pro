import { Crown, Flame, Gem, Shield, Star } from 'lucide-react'
import { getAvatarPreset, getProfileFrame } from '../utils/avatarCatalog'

export type PlayerAvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

const SIZE_STYLES: Record<
  PlayerAvatarSize,
  {
    outer: string
    pad: string
    radius: string
    innerRadius: string
    emoji: string
    initials: string
    badge: string
    badgeIcon: string
  }
> = {
  xs: {
    outer: 'w-8 h-8',
    pad: 'p-[2px]',
    radius: 'rounded-xl',
    innerRadius: 'rounded-[10px]',
    emoji: 'text-sm',
    initials: 'text-[10px]',
    badge: 'w-3.5 h-3.5 -bottom-1 -right-1',
    badgeIcon: 'w-2 h-2',
  },
  sm: {
    outer: 'w-10 h-10',
    pad: 'p-[2.5px]',
    radius: 'rounded-2xl',
    innerRadius: 'rounded-[13px]',
    emoji: 'text-lg',
    initials: 'text-xs',
    badge: 'w-4 h-4 -bottom-1 -right-1',
    badgeIcon: 'w-2.5 h-2.5',
  },
  md: {
    outer: 'w-12 h-12',
    pad: 'p-[3px]',
    radius: 'rounded-2xl',
    innerRadius: 'rounded-[13px]',
    emoji: 'text-xl',
    initials: 'text-sm',
    badge: 'w-4 h-4 -bottom-1 -right-1',
    badgeIcon: 'w-2.5 h-2.5',
  },
  lg: {
    outer: 'w-16 h-16',
    pad: 'p-[3px]',
    radius: 'rounded-3xl',
    innerRadius: 'rounded-[21px]',
    emoji: 'text-3xl',
    initials: 'text-lg',
    badge: 'w-5 h-5 -bottom-1 -right-1',
    badgeIcon: 'w-3 h-3',
  },
  xl: {
    outer: 'w-24 h-24',
    pad: 'p-1',
    radius: 'rounded-[28px]',
    innerRadius: 'rounded-[24px]',
    emoji: 'text-5xl',
    initials: 'text-2xl',
    badge: 'w-6 h-6 -bottom-1.5 -right-1.5',
    badgeIcon: 'w-3.5 h-3.5',
  },
}

interface PlayerAvatarProps {
  username: string
  avatarId?: string
  avatarUrl?: string | null
  frameId?: string
  size?: PlayerAvatarSize
  showFrameBadge?: boolean
}

export function PlayerAvatar({
  username,
  avatarId,
  avatarUrl,
  frameId,
  size = 'md',
  showFrameBadge = true,
}: PlayerAvatarProps) {
  const preset = getAvatarPreset(avatarId)
  const frame = getProfileFrame(frameId)
  const s = SIZE_STYLES[size]
  const cleanUrl = avatarUrl && avatarUrl.trim().length > 0 ? avatarUrl.trim() : null

  const renderBadgeIcon = () => {
    switch (frame.badgeIcon) {
      case 'crown':
        return <Crown className={s.badgeIcon} />
      case 'flame':
        return <Flame className={s.badgeIcon} />
      case 'gem':
        return <Gem className={s.badgeIcon} />
      case 'star':
        return <Star className={s.badgeIcon} />
      case 'shield':
        return <Shield className={s.badgeIcon} />
      default:
        return null
    }
  }

  return (
    <div
      className={`relative shrink-0 ${s.outer} ${s.radius} ${s.pad} ${frame.ringClass} ${frame.glowClass}`}
    >
      {frame.animated && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[1px] rounded-[inherit] ring-2 ring-amber-300/75 animate-pulse"
        />
      )}
      <div
        className={`w-full h-full ${s.innerRadius} bg-gradient-to-br ${preset.bgClass} overflow-hidden flex items-center justify-center relative`}
      >
        {cleanUrl ? (
          <img
            src={cleanUrl}
            alt={username}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : avatarId ? (
          <span className={`${s.emoji} leading-none select-none drop-shadow`}>
            {preset.emoji}
          </span>
        ) : (
          <span className={`${s.initials} font-black ${preset.accentClass} select-none`}>
            {username.slice(0, 2).toUpperCase()}
          </span>
        )}
      </div>

      {showFrameBadge && frame.badgeIcon && (
        <div
          className={`absolute ${s.badge} rounded-full ${
            frame.badgeBgClass ?? 'bg-amber-400 text-[#052219]'
          } flex items-center justify-center shadow ring-2 ring-[#052219]`}
        >
          {renderBadgeIcon()}
        </div>
      )}
    </div>
  )
}
