import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Sıkça Sorulan Sorular',
  description: 'Metre ile kumaş siparişi, kesim, kargo, ödeme ve iade hakkında sıkça sorulan sorular.',
};

const FAQ: Array<{ q: string; a: React.ReactNode }> = [
  {
    q: 'Kumaşlar nasıl satılıyor?',
    a: 'Kumaşlarımız metre ile satılır. Ürün sayfasında istediğiniz metre miktarını seçerek sepete ekleyebilirsiniz; kumaşınız tek parça halinde kesilerek gönderilir.',
  },
  {
    q: 'Birden fazla metre alırsam parça parça mı gelir?',
    a: 'Hayır. Aynı ürün ve renkten aldığınız toplam metre, stok uygun olduğu sürece tek parça kesilir.',
  },
  {
    q: 'Siparişim ne zaman kargoya verilir?',
    a: (
      <>
        Siparişler genellikle 1–3 iş günü içinde kargoya verilir. Ayrıntılar için{' '}
        <Link href="/kurumsal/kargo-ve-teslimat" className="text-blue-900 font-semibold underline">Kargo ve Teslimat</Link> sayfasına bakabilirsiniz.
      </>
    ),
  },
  {
    q: 'Hangi ödeme yöntemleri var?',
    a: 'Kredi / banka kartı, havale / EFT ve kargo firmasına göre kapıda ödeme seçenekleri ödeme sayfasında gösterilir.',
  },
  {
    q: 'Kesilen kumaşı iade edebilir miyim?',
    a: (
      <>
        Talebinize özel ölçüde kesilen kumaşlarda yasal olarak cayma hakkı bulunmaz; ancak kumaşta hata veya yanlış gönderim varsa ücretsiz değişim ya da iade yapılır. Ayrıntılar:{' '}
        <Link href="/kurumsal/iade-ve-degisim" className="text-blue-900 font-semibold underline">İade ve Değişim</Link>.
      </>
    ),
  },
  {
    q: 'Siparişimi nasıl takip ederim?',
    a: (
      <>
        <Link href="/siparis-takip" className="text-blue-900 font-semibold underline">Sipariş Takip</Link> sayfasından sipariş numaranızla sorgulayabilirsiniz.
      </>
    ),
  },
  {
    q: 'Renkler fotoğraftaki gibi mi?',
    a: 'Fotoğrafları gün ışığında çekmeye özen gösteriyoruz; ancak ekran ayarlarına göre küçük ton farkları olabilir. Emin olamadığınız renkler için bize WhatsApp’tan yazabilirsiniz.',
  },
  {
    q: 'Size nasıl ulaşabilirim?',
    a: (
      <>
        Tüm iletişim bilgilerimiz <Link href="/kurumsal/iletisim" className="text-blue-900 font-semibold underline">İletişim</Link> sayfasındadır.
      </>
    ),
  },
];

export default function FaqPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
      <h1 className="text-2xl sm:text-3xl font-black text-slate-900">Sıkça Sorulan Sorular</h1>
      <div className="space-y-3">
        {FAQ.map((f, i) => (
          <details key={i} className="group bg-white rounded-2xl border border-slate-200 shadow-sm p-5 open:shadow-md">
            <summary className="cursor-pointer font-bold text-slate-900 text-sm list-none flex justify-between items-center">
              {f.q}
              <span className="text-blue-900 transition group-open:rotate-45 text-lg leading-none">+</span>
            </summary>
            <div className="pt-3 text-xs sm:text-sm text-slate-700 leading-relaxed">{f.a}</div>
          </details>
        ))}
      </div>
    </div>
  );
}
