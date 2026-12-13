import React from 'react';
import Link from 'next/link';

export const metadata = {
  title: 'Gizlilik ve Çerez Politikası',
  description: 'Bursa Kumaş Dünyası gizlilik ve çerez politikası.',
};

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-sm font-bold text-slate-900 pt-2 border-b pb-1">{children}</h2>
);

export default function PrivacyCookiePage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
      <h1 className="text-2xl sm:text-3xl font-black text-slate-900">Gizlilik ve Çerez Politikası</h1>
      <div className="bg-white p-6 sm:p-10 rounded-3xl border border-slate-200 shadow-sm space-y-4 text-xs sm:text-sm text-slate-700 leading-relaxed">
        <p>
          FRK Bursa Kumaş Dünyası Tekstil Sanayi ve Ticaret Ltd. Şti. (&ldquo;Bursa Kumaş Dünyası&rdquo;) olarak bursakumasdunyasi.com
          ziyaretçilerimizin gizliliğine önem veriyoruz. Kişisel verilerinizin işlenmesine ilişkin ayrıntılar{' '}
          <Link href="/kurumsal/kvkk-aydinlatma-metni" className="text-blue-900 font-semibold underline">KVKK Aydınlatma Metni</Link>&apos;nde yer alır.
        </p>

        <H>1. Toplanan Bilgiler</H>
        <p>
          Sipariş verirken paylaştığınız ad-soyad, telefon, e-posta ve adres bilgileri; siparişin hazırlanması, teslimatı, faturalandırılması ve
          sizinle iletişim kurulması amacıyla kullanılır. Kart bilgileriniz sitemizde saklanmaz; kartlı ödemeler PayTR güvenli ödeme altyapısı
          üzerinden gerçekleşir.
        </p>

        <H>2. Çerezler</H>
        <p>Sitemizde aşağıdaki çerez türleri kullanılır:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><strong>Zorunlu çerezler:</strong> Sepet, oturum açma ve güvenlik için gereklidir.</li>
          <li><strong>Analiz çerezleri:</strong> Sitenin nasıl kullanıldığını anlamamıza ve geliştirmemize yardımcı olur (ör. Google Analytics).</li>
          <li><strong>Reklam çerezleri:</strong> Size ilgili ürünlerin gösterilmesi ve reklam performansının ölçülmesi için kullanılır (ör. Meta Pixel, Google Ads).</li>
        </ul>
        <p>Tarayıcınızın ayarlarından çerezleri silebilir veya engelleyebilirsiniz; bu durumda sepet gibi bazı özellikler çalışmayabilir.</p>

        <H>3. Bilgilerin Paylaşımı</H>
        <p>
          Bilgileriniz yalnızca siparişin yerine getirilmesi için gerekli iş ortaklarıyla (kargo firmaları, ödeme kuruluşu, e-fatura hizmet sağlayıcısı)
          ve yasal zorunluluk hâlinde yetkili kurumlarla paylaşılır. Bilgileriniz satılmaz.
        </p>

        <H>4. Güvenlik</H>
        <p>Siteye bağlantınız SSL ile şifrelenir. Hesap şifreniz şifrelenmiş olarak saklanır.</p>

        <H>5. İletişim</H>
        <p>
          Gizlilikle ilgili talepleriniz için <a href="mailto:destek@bursakumasdunyasi.com" className="text-blue-900 font-semibold underline">destek@bursakumasdunyasi.com</a>{' '}
          adresine yazabilirsiniz.
        </p>
      </div>
    </div>
  );
}
