import { AnimatePresence, motion } from 'framer-motion'
import { Layers, X } from 'lucide-react'
import { DominoTile } from './DominoTile'
import type { DominoTileData, TileThemeId } from '../types/domino'

interface BazaarModalProps {
  isOpen: boolean
  tiles: DominoTileData[]
  tileTheme: TileThemeId
  leftEnd: number | null
  rightEnd: number | null
  hintMessage?: string | null
  onPickTile: (index: number) => void
  onClose: () => void
}

export function BazaarModal({
  isOpen,
  tiles,
  tileTheme,
  leftEnd,
  rightEnd,
  hintMessage,
  onPickTile,
  onClose,
}: BazaarModalProps) {
  return (
    <AnimatePresence>
      {isOpen && tiles.length > 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-40 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.88, opacity: 0, y: 18 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 12 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            className="w-full max-w-md rounded-3xl bg-[#0b3f30]/95 border-2 border-amber-400/50 p-4 sm:p-5 shadow-2xl"
          >
            {/* Başlıq və Bağla düyməsi */}
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-amber-400/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-amber-300">
                    Bazardan daş seçin
                  </h3>
                  {leftEnd !== null && rightEnd !== null && (
                    <p className="text-[11px] text-emerald-100/80">
                      Masadakı açıq uclar:{' '}
                      <strong className="text-amber-300">{leftEnd}</strong> və{' '}
                      <strong className="text-amber-300">{rightEnd}</strong>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-xl bg-black/40 border border-white/10 text-xs font-extrabold text-amber-300">
                  {tiles.length} daş
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  title="Masaya bax"
                  className="p-1.5 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-emerald-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Uyğun gəlməyən daş seçildikdə qısa bildiriş */}
            {hintMessage && (
              <motion.div
                key={hintMessage}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="mb-3 px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/35 text-center text-[11px] font-bold text-amber-200"
              >
                {hintMessage}
              </motion.div>
            )}

            {/* Bazardakı bütün daşlar arxası bizə tərəf */}
            <div className="rounded-2xl bg-[#052219]/90 border border-emerald-500/20 p-3 max-h-[55dvh] overflow-y-auto">
              <div className="grid grid-cols-5 sm:grid-cols-7 gap-2 justify-items-center">
                {tiles.map((tile, idx) => (
                  <motion.button
                    key={tile.id}
                    type="button"
                    whileHover={{ y: -6, scale: 1.08 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => onPickTile(idx)}
                    className="relative group cursor-pointer focus:outline-none rounded-lg"
                  >
                    <DominoTile
                      top={0}
                      bottom={0}
                      theme={tileTheme}
                      size="sm"
                      faceDown
                    />
                    <span className="absolute inset-0 rounded-lg ring-0 group-hover:ring-2 ring-amber-400/80 transition pointer-events-none" />
                  </motion.button>
                ))}
              </div>
            </div>

            <p className="text-center text-[11px] text-emerald-200/75 mt-2.5">
              İstədiyiniz daşa toxunaraq əlinizə götürün
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
