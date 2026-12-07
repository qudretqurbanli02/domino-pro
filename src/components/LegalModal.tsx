import { useState } from 'react'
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
  const [activeTab, setActiveTab] = useState<LegalTabId>(initialTab)

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-lg max-h-[85vh] rounded-3xl bg-[#0b3f30] border-2 border-amber-400/40 shadow-2xl flex flex-col overflow-hidden">
        {/* Başlıq və Bağlama Düyməsi */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-emerald-500/20 bg-[#072c21]">
          <h3 className="text-base font-black text-amber-300">
            DOMINO PRO — Məlumat və Qaydalar
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sekmələr */}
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
            Qaydalar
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
            Məxfilik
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
            Şərtlər
          </button>
        </div>

        {/* Məzmun */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs text-emerald-100/90 leading-relaxed">
          {activeTab === 'rules' && (
            <div className="space-y-3">
              <h4 className="text-sm font-extrabold text-amber-300">
                Əsas Domino Qaydaları
              </h4>
              <p>
                Hər oyunçu raundun əvvəlində əlinə daş dəsti alır. Masadakı
                açıq uclara (sol və sağ) uyğun nömrəsi olan daş qoyulmalıdır.
              </p>
              <ul className="list-disc pl-4 space-y-1.5 text-emerald-100/85">
                <li>
                  <strong>Domino qələbəsi:</strong> Əlindəki bütün daşları ilk
                  bitirən oyunçu raundu qazanır və rəqibin əlində qalan
                  nöqtələrin cəmi qədər xal alır.
                </li>
                <li>
                  <strong>Bazar və Pas:</strong> Uyğun daşı olmayan oyunçu
                  bazardan daş çəkir; bazar boşdursa və ya rejim "Bağlı"
                  seçilibsə, gediş ötürülür.
                </li>
                <li>
                  <strong>All Fives / All Threes:</strong> Açıq ucların cəmi
                  müvafiq olaraq 5-ə və ya 3-ə bölündükdə dərhal bonus xal
                  verilir.
                </li>
              </ul>
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-3">
              <h4 className="text-sm font-extrabold text-amber-300">
                Məxfilik Siyasəti
              </h4>
              <p>
                <strong>DOMINO PRO</strong> istifadəçi məxfiliyini qoruyur və
                yalnız oyunun işləməsi üçün zəruri məlumatları saxlayır.
              </p>
              <ul className="list-disc pl-4 space-y-1.5 text-emerald-100/85">
                <li>
                  <strong>Saxlanılan məlumatlar:</strong> İstifadəçi adı,
                  e-poçt ünvanı, ELO reytinqi, qələbə/məğlubiyyət statistikası
                  və seçilmiş daş/masa dizaynları.
                </li>
                <li>
                  <strong>Üçüncü tərəflərlə paylaşım:</strong> Şəxsi
                  məlumatlarınız reklam məqsədilə satılmır və üçüncü şəxslərə
                  ötürülmür.
                </li>
                <li>
                  <strong>Qonaq rejimi:</strong> Qonaq girişində e-poçt tələb
                  olunmur; nəticələr yalnız yerli sessiya ərzində saxlanılır.
                </li>
              </ul>
            </div>
          )}

          {activeTab === 'terms' && (
            <div className="space-y-3">
              <h4 className="text-sm font-extrabold text-amber-300">
                İstifadə Şərtləri
              </h4>
              <p>
                Platformadan istifadə etməklə aşağıdakı ədalətli oyun və
                təhlükəsizlik qaydalarını qəbul etmiş sayılırsınız:
              </p>
              <ul className="list-disc pl-4 space-y-1.5 text-emerald-100/85">
                <li>
                  Təhqiredici istifadəçi adlarından və digər oyunçuları
                  narahat edən davranışlardan istifadə qadağandır.
                </li>
                <li>
                  Reytinq (ELO) xalları oynanılan matçların nəticəsinə əsasən
                  avtomatik hesablanır.
                </li>
                <li>
                  Oyun hazırda pulsuz rejimdə təqdim olunur; gələcək
                  yeniləmələrdə əlavə funksiyalar əlavə edilə bilər.
                </li>
              </ul>
            </div>
          )}
        </div>

        {/* Alt Düymə */}
        <div className="p-4 border-t border-emerald-500/20 bg-[#072c21]">
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-amber-400 text-[#052219] text-xs font-black cursor-pointer"
          >
            Bağla
          </button>
        </div>
      </div>
    </div>
  )
}