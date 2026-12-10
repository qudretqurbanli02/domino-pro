import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

interface AnimatedScoreValueProps {
  value: number
  initialFrom?: number
  delayMs?: number
  durationMs?: number
  className?: string
  showBadge?: boolean
  badgeSide?: 'left' | 'right'
  highlightColor?: string
}

export function AnimatedScoreValue({
  value,
  initialFrom,
  delayMs = 0,
  durationMs = 900,
  className = '',
  showBadge = true,
  badgeSide = 'right',
  highlightColor = '#fbbf24',
}: AnimatedScoreValueProps) {
  const startVal = initialFrom !== undefined ? initialFrom : value
  const [displayValue, setDisplayValue] = useState<number>(startVal)
  const [deltaBadge, setDeltaBadge] = useState<{ id: number; amount: number } | null>(null)
  const [isBumping, setIsBumping] = useState(false)
  const prevValueRef = useRef<number>(startVal)
  const prevInitialFromRef = useRef<number | undefined>(initialFrom)
  const badgeSeqRef = useRef(0)

  useEffect(() => {
    const base =
      initialFrom !== undefined && prevInitialFromRef.current !== initialFrom
        ? initialFrom
        : prevValueRef.current
    prevInitialFromRef.current = initialFrom
    const diff = value - base
    prevValueRef.current = value

    if (diff <= 0) {
      const syncRaf = window.requestAnimationFrame(() => {
        setDisplayValue(value)
      })
      return () => window.cancelAnimationFrame(syncRaf)
    }

    const baseRaf =
      base !== value
        ? window.requestAnimationFrame(() => {
            setDisplayValue(base)
          })
        : 0

    let rafId = 0
    let bumpTimer = 0
    let badgeTimer = 0

    const startTimer = window.setTimeout(() => {
      badgeSeqRef.current += 1
      if (showBadge) {
        setDeltaBadge({ id: badgeSeqRef.current, amount: diff })
      }
      setIsBumping(true)

      const startTime = performance.now()
      const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / durationMs)
        const eased = 1 - Math.pow(1 - progress, 3)
        setDisplayValue(Math.round(base + diff * eased))
        if (progress < 1) {
          rafId = window.requestAnimationFrame(step)
        } else {
          setDisplayValue(value)
        }
      }
      rafId = window.requestAnimationFrame(step)

      bumpTimer = window.setTimeout(() => setIsBumping(false), durationMs + 150)
      badgeTimer = window.setTimeout(() => setDeltaBadge(null), durationMs + 700)
    }, delayMs)

    return () => {
      if (baseRaf) window.cancelAnimationFrame(baseRaf)
      window.clearTimeout(startTimer)
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(bumpTimer)
      window.clearTimeout(badgeTimer)
    }
  }, [value, initialFrom, delayMs, durationMs, showBadge])

  return (
    <span className="relative inline-flex items-center justify-center">
      <motion.span
        animate={
          isBumping
            ? { scale: [1, 1.32, 1], color: ['#ffffff', highlightColor, '#ffffff'] }
            : { scale: 1 }
        }
        transition={{ duration: 0.55, ease: 'easeOut' }}
        className={`inline-block tabular-nums ${className}`}
      >
        {displayValue}
      </motion.span>

      <AnimatePresence>
        {showBadge && deltaBadge && (
          <motion.span
            key={deltaBadge.id}
            initial={{ opacity: 0, y: 8, x: badgeSide === 'left' ? 14 : -14, scale: 0.75 }}
            animate={{
              opacity: [0, 1, 1, 0],
              y: [8, -10, -16, -20],
              x: [badgeSide === 'left' ? 14 : -14, 0, 0, 0],
              scale: [0.75, 1.15, 1, 0.9],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.15, times: [0, 0.25, 0.75, 1], ease: 'easeOut' }}
            className={`pointer-events-none absolute -top-5 ${
              badgeSide === 'left' ? 'left-0' : 'right-0'
            } z-30 px-1.5 py-0.5 rounded-full bg-amber-400 text-[#052219] text-[10px] font-black shadow-[0_0_12px_rgba(251,191,36,0.9)] whitespace-nowrap`}
          >
            +{deltaBadge.amount}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}