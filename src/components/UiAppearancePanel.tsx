import React, { useEffect, useState } from 'react'
import { Check, Eye, Moon, Palette, Sparkles, Sun, Tv, X } from 'lucide-react'
import {
  UI_COLOR_OPTIONS,
  UI_MODE_OPTIONS,
  UI_THEME_EVENT,
  getSavedUiColor,
  getSavedUiMode,
  setUiColor,
  setUiMode,
  type UiColorId,
  type UiModeId,
} from '../utils/uiTheme'

export function useUiThemeState() {
  const [color, setColorState] = useState<UiColorId>(() => getSavedUiColor())
  const [mode, setModeState] = useState<UiModeId>(() => getSavedUiMode())

  useEffect(() => {
    const sync = () => {
      setColorState(getSavedUiColor())
      setModeState(getSavedUiMode())
    }
    window.addEventListener(UI_THEME_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(UI_THEME_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const updateColor = (next: UiColorId) => {
    setColorState(next)
    setUiColor(next)
  }

  const updateMode = (next: UiModeId) => {
    setModeState(next)
    setUiMode(next)
  }

  return { color, mode, updateColor, updateMode }
}

function ModeIcon({ id }: { id: UiModeId }) {
  switch (id) {
    case 'night':
      return <Moon className="w-4 h-4" />
    case 'oled':
      return <Tv className="w-4 h-4" />
    case 'eyecare':
      return <Eye className="w-4 h-4" />
    case 'day':
      return <Sun className="w-4 h-4" />
  }
}

export const UiAppearanceCard: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { color, mode, updateColor, updateMode } = useUiThemeState()

  return (
    <div className="rounded-3xl bg-[#093629]/90 border border-emerald-500/25 p-4 shadow-lg space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300/90 flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5" />
            <span>Tətbiq Rəngi &amp; Görünüş Rejimi</span>
          </div>
          {!compact && (
            <p className="text-[11px] text-emerald-200/70 mt-0.5">
              Oyun masası və daşların rəngindən tam müstəqildir
            </p>
          )}
        </div>
        <span className="shrink-0 px-2 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[10px] font-black">
          4 Rejim • 6 Rəng
        </span>
      </div>

      {/* 4 Görünüş Rejimi */}
      <div className="space-y-1.5">
        <div className="text-[11px] font-extrabold text-emerald-200/80">
          Görünüş Rejimi
        </div>
        <div className="grid grid-cols-2 gap-2">
          {UI_MODE_OPTIONS.map((item) => {
            const active = mode === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => updateMode(item.id)}
                className={`p-2.5 rounded-2xl border text-left transition cursor-pointer flex items-start justify-between gap-2 ${
                  active
                    ? 'bg-amber-400/15 border-amber-400 shadow-[0_4px_14px_rgba(251,191,36,0.18)]'
                    : 'bg-[#041d15] border-white/10 hover:border-emerald-400/35'
                }`}
              >
                <div className="flex items-start gap-2 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-xl shrink-0 flex items-center justify-center mt-0.5 ${
                      active
                        ? 'bg-amber-400 text-[#052219]'
                        : 'bg-white/10 text-emerald-200'
                    }`}
                  >
                    <ModeIcon id={item.id} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-emerald-200/65 leading-tight mt-0.5 line-clamp-2">
                      {item.subtitle}
                    </div>
                  </div>
                </div>
                {active && (
                  <Check className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* 6 İnterfeys Rəngi */}
      <div className="space-y-1.5 pt-1 border-t border-white/10">
        <div className="text-[11px] font-extrabold text-emerald-200/80">
          İnterfeys Rəng Palitrası
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {UI_COLOR_OPTIONS.map((item) => {
            const active = color === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => updateColor(item.id)}
                className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-amber-400/15 border-amber-400 shadow-[0_4px_14px_rgba(251,191,36,0.18)]'
                    : 'bg-[#041d15] border-white/10 hover:border-emerald-400/35'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-6 h-6 rounded-full shrink-0 border-2 border-white/30 shadow-inner"
                    style={{
                      background: `linear-gradient(135deg, ${item.swatch} 0%, ${item.swatchSecondary} 100%)`,
                    }}
                  />
                  <div className="text-left min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-emerald-200/60 truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </div>
                {active && (
                  <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                )}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

export const UiAppearanceQuickModal: React.FC<{
  open: boolean
  onClose: () => void
}> = ({ open, onClose }) => {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[#093629] border border-amber-400/40 p-4 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span className="text-sm font-black text-white">
              Görünüş Rejimi və Rəngi
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <UiAppearanceCard compact />
      </div>
    </div>
  )
}
