import React from 'react';
import { MapPin, Phone, Mail, MessageCircle, Clock } from 'lucide-react';

export const metadata = {
  title: 'İletişim | Bursa Kumaş Dünyası',
  description: 'Bursa Kumaş Dünyası iletişim bilgileri: adres, telefon, WhatsApp ve e-posta.',
};

const ADDRESS = 'Anadolu Mah. 2. Kanarya Sk. No:3/A, 16350 Yıldırım/Bursa';
const PHONE_DISPLAY = '0 (542) 393 98 16';
const PHONE_TEL = '+905423939816';
const EMAIL = 'destek@bursakumasdunyasi.com';

export default function ContactPage() {
  const mapSrc = `https://www.google.com/maps?q=${encodeURIComponent(ADDRESS)}&output=embed`;
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-8">
      <div className="text-center space-y-3">
        <h1 className="text-3xl sm:text-4xl font-black text-slate-900">İletişim</h1>
        <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto">
          Sipariş, kumaş seçimi ve numune talepleriniz için bize aşağıdaki kanallardan ulaşabilirsiniz.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-5 text-sm text-slate-700">
          <div className="flex gap-3">
            <MapPin className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-900">Adres</div>
              <div>{ADDRESS}</div>
            </div>
          </div>
          <div className="flex gap-3">
            <Phone className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-900">Telefon</div>
              <a href={`tel:${PHONE_TEL}`} className="hover:underline">{PHONE_DISPLAY}</a>
            </div>
          </div>
          <div className="flex gap-3">
            <MessageCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-900">WhatsApp</div>
              <a href={`https://wa.me/${PHONE_TEL.replace('+', '')}`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                WhatsApp&apos;tan yazın
              </a>
            </div>
          </div>
          <div className="flex gap-3">
            <Mail className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-900">E-posta</div>
              <a href={`mailto:${EMAIL}`} className="hover:underline">{EMAIL}</a>
            </div>
          </div>
          <div className="flex gap-3">
            <MapPin className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-900">Firma Bilgileri</div>
              <div>FRK Bursa Kumaş Dünyası Tekstil Sanayi ve Ticaret Ltd. Şti.</div>
              <div>Yıldırım Vergi Dairesi · VKN 3881893080</div>
            </div>
          </div>
          <div className="flex gap-3">
            <Clock className="w-5 h-5 text-blue-900 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-900">Çalışma Saatleri</div>
              <div>Pazartesi – Cumartesi, 09:00 – 18:00</div>
            </div>
          </div>
        </div>
        <div className="rounded-3xl overflow-hidden border border-slate-200 shadow-sm min-h-[280px] bg-slate-100">
          <iframe
            title="Bursa Kumaş Dünyası konum"
            src={mapSrc}
            className="w-full h-full min-h-[280px] border-0"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
          />
        </div>
      </div>
    </div>
  );
}
