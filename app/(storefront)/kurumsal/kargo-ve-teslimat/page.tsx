import React from 'react';
import Link from 'next/link';
import { getShippingSettings } from '@/lib/services/shippingSettings';
import { formatCurrency } from '@/lib/services/meterEngine';

export const metadata = {
  title: 'Kargo ve Teslimat Koşulları',
  description: 'Bursa Kumaş Dünyası kargo ücretleri, ücretsiz kargo sınırı, kargo firmaları ve teslimat süreleri.',
};

export const revalidate = 300;

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-sm font-bold text-slate-900 pt-2 border-b pb-1">{children}</h2>
);

export default function ShippingPolicyPage() {
  const s = getShippingSettings();
  const threshold = Number(s.free_shipping_threshold || 0);
  const cost = Number(s.shipping_cost || 0);

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
      <h1 className="text-2xl sm:text-3xl font-black text-slate-900">Kargo ve Teslimat Koşulları</h1>
      <div className="bg-white p-6 sm:p-10 rounded-3xl border border-slate-200 shadow-sm space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
        <H>1. Kargo Ücreti</H>
        {threshold > 0 ? (
          <p>
            <strong>{formatCurrency(threshold)}</strong> ve üzeri siparişlerde kargo <strong>ücretsizdir</strong>. Bu tutarın altındaki siparişlerde kargo ücreti{' '}
            <strong>{formatCurrency(cost)}</strong>&apos;dir. Güncel kargo ücreti ödeme sayfasında ayrıca gösterilir.
          </p>
        ) : (
          <p>Tüm siparişlerde kargo ücretsizdir.</p>
        )}

        <H>2. Kargo Firmaları</H>
        <p>
          Siparişleriniz <strong>Aras Kargo</strong> veya <strong>PTT Kargo</strong> ile gönderilir. Kargo firmasını ödeme sayfasında siz seçersiniz. Kapıda ödeme seçeneği, seçtiğiniz kargo firmasının sunduğu imkânlara göre ödeme sayfasında gösterilir.
        </p>

        <H>3. Hazırlık ve Teslimat Süresi</H>
        <p>
          Kumaşlarınız sipariş ettiğiniz metre ölçüsünde özenle kesilip paketlenir. Siparişler genellikle <strong>1–3 iş günü</strong> içinde kargoya verilir. Kargoya verildikten sonra teslimat, bulunduğunuz bölgeye göre genellikle 1–3 iş günü sürer. Yasal teslim süresi en fazla 30 gündür.
        </p>

        <H>4. Kargo Takibi</H>
        <p>
          Siparişiniz kargoya verildiğinde takip numaranız sipariş kaydınıza eklenir. Siparişinizin durumunu{' '}
          <Link href="/siparis-takip" className="text-blue-900 font-semibold underline">Sipariş Takip</Link> sayfasından sipariş numaranızla sorgulayabilirsiniz.
        </p>

        <H>5. Teslim Alırken</H>
        <p>
          Paketi teslim alırken lütfen kontrol ediniz. Paket hasarlı ise kargo görevlisine tutanak tutturarak teslim almayınız ve bizimle iletişime geçiniz.
        </p>
      </div>
    </div>
  );
}
