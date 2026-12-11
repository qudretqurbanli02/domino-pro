import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BookOpen, FileText, ShieldCheck, X } from 'lucide-react'

export type LegalTabId = 'rules' | 'privacy' | 'terms'

interface LegalModalProps {
  initialTab?: LegalTabId
  onClose: () => void
}

export function LegalModal({
  initialTab = 'rules',
  onClose,
}: LegalModalProps) {
  const { t } = useTranslation()
  const [activeTab, setActiveTab] = useState<LegalTabId>(initialTab)

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg max-h-[85vh] rounded-3xl bg-[#0b3f30] border-2 border-amber-400/40 shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-500/20 bg-[#072c21]">
          <h3 className="text-base font-black text-amber-300">
            {t('legal_modal_title')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('legal_close')}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 p-2.5 bg-[#052219] border-b border-emerald-500/20">
          <button
            type="button"
            onClick={() => setActiveTab('rules')}
            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'rules'
                ? 'bg-amber-400 text-[#052219]'
                : 'text-emerald-200/80 hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            {t('legal_tab_rules')}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('privacy')}
            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'privacy'
                ? 'bg-amber-400 text-[#052219]'
                : 'text-emerald-200/80 hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {t('legal_tab_privacy')}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('terms')}
            className={`py-2 px-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === 'terms'
                ? 'bg-amber-400 text-[#052219]'
                : 'text-emerald-200/80 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            {t('legal_tab_terms')}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-emerald-100/90 leading-relaxed">
          {activeTab === 'rules' && (
            <div className="space-y-3">
              <h4 className="text-sm font-extrabold text-amber-300">
                {t('legal_rules_heading')}
              </h4>
              <p>{t('legal_rules_intro')}</p>
              <ul className="list-disc pl-4 space-y-1.5 text-emerald-100/85">
                <li>{t('legal_rules_opening')}</li>
                <li>{t('legal_rules_classic_101')}</li>
                <li>{t('legal_rules_telefon')}</li>
                <li>{t('legal_rules_bazaar')}</li>
              </ul>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-3">
              <h4 className="text-sm font-extrabold text-amber-300">
                {t('legal_privacy_heading')}
              </h4>
              <p>{t('legal_privacy_intro')}</p>
              <ul className="list-disc pl-4 space-y-1.5 text-emerald-100/85">
                <li>{t('legal_privacy_stored')}</li>
                <li>{t('legal_privacy_sharing')}</li>
                <li>{t('legal_privacy_guest')}</li>
              </ul>
            </div>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-3">
              <h4 className="text-sm font-extrabold text-amber-300">
                {t('legal_terms_heading')}
              </h4>
              <p>{t('legal_terms_intro')}</p>
              <ul className="list-disc pl-4 space-y-1.5 text-emerald-100/85">
                <li>{t('legal_terms_conduct')}</li>
                <li>{t('legal_terms_elo')}</li>
                <li>{t('legal_terms_free')}</li>
              </ul>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-emerald-500/20 bg-[#072c21]">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-amber-400 text-[#052219] text-xs font-black cursor-pointer"
          >
            {t('legal_close')}
          </button>
        </div>
      </div>
    </div>
  )
}