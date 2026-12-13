import React from 'react';

export const metadata = {
  title: 'Mesafeli Satış Sözleşmesi | Bursa Kumaş Dünyası',
  description: 'Bursa Kumaş Dünyası mesafeli satış sözleşmesi.',
};

// Satıcı bilgileri (gerekirse yalnızca burayı güncelleyin)
const SELLER = {
  name: 'FRK BURSA KUMAŞ DÜNYASI TEKSTİL SANAYİ VE TİCARET LİMİTED ŞİRKETİ',
  brand: 'Bursa Kumaş Dünyası',
  taxOffice: 'Yıldırım Vergi Dairesi',
  taxNo: '3881893080',
  address: 'Anadolu Mah. 2. Kanarya Sk. No:3/A, 16350 Yıldırım/Bursa',
  phone: '0 (542) 393 98 16',
  email: 'destek@bursakumasdunyasi.com',
  web: 'https://bursakumasdunyasi.com',
};

const H = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-base font-bold text-slate-900 pt-4 border-b pb-2">{children}</h2>
);

export default function DistanceSalesPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-12 space-y-6">
      <h1 className="text-2xl sm:text-3xl font-black text-slate-900 text-center">Mesafeli Satış Sözleşmesi</h1>
      <div className="bg-white p-6 sm:p-10 rounded-3xl border border-slate-200 shadow-sm space-y-3 text-xs sm:text-sm text-slate-700 leading-relaxed">
        <H>1. Taraflar</H>
        <p>
          <strong>Satıcı:</strong> {SELLER.name} ({SELLER.brand}) — Vergi Dairesi / No: {SELLER.taxOffice} / {SELLER.taxNo} — Adres: {SELLER.address} — Telefon: {SELLER.phone} — E-posta: {SELLER.email} — Web: {SELLER.web}
        </p>
        <p>
          <strong>Alıcı:</strong> {SELLER.web} adresinden sipariş veren ve sipariş sırasında adı, adresi ve iletişim bilgileri alınan kişidir.
        </p>

        <H>2. Konu</H>
        <p>
          İşbu sözleşmenin konusu, Alıcı&apos;nın Satıcı&apos;ya ait internet sitesinden elektronik ortamda sipariş verdiği, nitelikleri ve satış fiyatı sitede belirtilen ürünün satışı ve teslimi ile ilgili olarak 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği hükümleri gereğince tarafların hak ve yükümlülüklerinin belirlenmesidir.
        </p>

        <H>3. Sözleşme Konusu Ürün</H>
        <p>
          Ürünün türü, metre miktarı, rengi/deseni, KDV dahil satış fiyatı, kargo ücreti ve ödeme şekli sipariş özetinde ve Alıcı&apos;ya gönderilen sipariş onayında belirtildiği gibidir. Kumaşlar Alıcı&apos;nın talep ettiği metre ölçüsünde kesilerek gönderilir.
        </p>

        <H>4. Genel Hükümler</H>
        <p>
          Alıcı, ürünün temel nitelikleri, satış fiyatı, ödeme şekli ve teslimata ilişkin ön bilgileri okuyup bilgi sahibi olduğunu ve elektronik ortamda gerekli onayı verdiğini kabul eder. Ürün, yasal 30 günlük süreyi aşmamak kaydıyla sitede belirtilen süre içinde Alıcı&apos;nın gösterdiği adrese kargo ile teslim edilir. Satıcı, siparişin tedarik edilememesi halinde bunu Alıcı&apos;ya bildirir ve ödenen tutarı en geç 14 gün içinde iade eder.
        </p>

        <H>5. Ödeme</H>
        <p>
          Ödeme; kredi/banka kartı, havale/EFT veya (sitede sunulduğu durumlarda) kapıda ödeme yöntemleriyle yapılır. Kart ile yapılan ödemelerde taksit ve faiz koşulları ilgili bankanın kurallarına tabidir.
        </p>

        <H>6. Teslimat</H>
        <p>
          Teslimat, Alıcı&apos;nın sipariş sırasında seçtiği kargo firması ile yapılır. Teslim anında Alıcı&apos;nın adresinde bulunmaması halinde Satıcı edimini yerine getirmiş sayılır. Ürün paketinin hasarlı olması halinde Alıcı&apos;nın kargo görevlisine tutanak tutturması gerekir.
        </p>

        <H>7. Cayma Hakkı</H>
        <p>
          Alıcı, ürünü teslim aldığı tarihten itibaren 14 gün içinde herhangi bir gerekçe göstermeksizin ve cezai şart ödemeksizin sözleşmeden cayma hakkına sahiptir. Cayma bildirimi {SELLER.email} adresine veya {SELLER.phone} numarasına yapılabilir. Cayma hakkı kullanılan ürün; kullanılmamış, yıkanmamış ve yeniden satılabilir durumda, faturası ile birlikte iade edilmelidir. Satıcı, cayma bildiriminin ulaşmasından itibaren 14 gün içinde ürün bedelini Alıcı&apos;nın ödeme yöntemine uygun şekilde iade eder.
        </p>

        <H>8. Cayma Hakkının Kullanılamayacağı Haller</H>
        <p>
          Mesafeli Sözleşmeler Yönetmeliği uyarınca, Alıcı&apos;nın istekleri veya kişisel ihtiyaçları doğrultusunda hazırlanan ürünlerde cayma hakkı kullanılamaz. Alıcı&apos;nın talebi üzerine özel ölçüde kesilen, kesildikten sonra kullanılmış, yıkanmış veya üzerinde işlem yapılmış kumaşlarda cayma hakkı kullanılamaz; ayıplı ürünlerde Alıcı&apos;nın yasal hakları saklıdır.
        </p>

        <H>9. Ayıplı Ürün</H>
        <p>
          Teslim edilen üründe ayıp bulunması halinde Alıcı, 6502 sayılı Kanun&apos;un 11. maddesinde sayılan seçimlik haklarından birini kullanabilir. Ayıplı ürünün iade kargo bedeli Satıcı&apos;ya aittir.
        </p>

        <H>10. Kişisel Veriler</H>
        <p>
          Alıcı&apos;ya ait kişisel veriler, siparişin yerine getirilmesi ve yasal yükümlülükler amacıyla 6698 sayılı KVKK kapsamında işlenir. Ayrıntılar KVKK Aydınlatma Metni&apos;nde yer alır.
        </p>

        <H>11. Uyuşmazlıkların Çözümü</H>
        <p>
          İşbu sözleşmeden doğan uyuşmazlıklarda, Ticaret Bakanlığı&apos;nca ilan edilen parasal sınırlar dahilinde Alıcı&apos;nın yerleşim yerindeki veya işlemin yapıldığı yerdeki Tüketici Hakem Heyetleri ile Tüketici Mahkemeleri yetkilidir.
        </p>

        <H>12. Yürürlük</H>
        <p>
          Alıcı, siparişini onaylamadan önce işbu sözleşmenin tüm koşullarını okuduğunu ve kabul ettiğini beyan eder. Sözleşme, siparişin onaylanmasıyla yürürlüğe girer.
        </p>
      </div>
    </div>
  );
}
