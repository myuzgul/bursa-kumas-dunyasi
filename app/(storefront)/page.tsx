import React from 'react';
import Link from 'next/link';
import { dbRepo } from '@/lib/db/repo';
import { ProductCard } from '@/components/storefront/ProductCard';
import { HomepageShowcase } from '@/components/storefront/HomepageShowcase';
import { CategoryShowcaseGrid } from '@/components/storefront/CategoryShowcaseGrid';
import { getShowcaseData } from '@/lib/services/showcaseSettings';
import { slimProductForCard } from '@/lib/services/homepageSections';
import { HomeBanners } from '@/components/storefront/HomeBanners';
import { HomeProductSections } from '@/components/storefront/HomeProductSections';
import { resolveHomeProductSections } from '@/lib/services/homeProductSections';
import { getLiveBanners } from '@/lib/services/banners';
import { 
  ArrowRight, ShieldCheck, Award, Sparkles, CheckCircle2, 
  Truck, Star, Layers, Scissors, HeartHandshake
} from 'lucide-react';
import { getOrganizationSchema, getLocalBusinessSchema } from '@/lib/utils/seo';
import type { Metadata } from 'next';
import { getShippingSettings } from '@/lib/services/shippingSettings';

export const revalidate = 60; // ISR cache revalidation

// Google'da görünen ana sayfa başlığı ve açıklaması
export function generateMetadata(): Metadata {
  let freeShip = '';
  try {
    const t = Number(getShippingSettings().free_shipping_threshold) || 0;
    if (t > 0) freeShip = ` ${t.toLocaleString('tr-TR')} TL üzeri ücretsiz kargo,`;
  } catch {}
  const title = "Bursa Kumaş Dünyası – Bursa'nın Online Kumaş Pazarı";
  const description =
    `1994'ten beri Bursa'dan metre ile kumaş: viskon, keten, modal cupra, krep, saten, müslin ve nevresimlik. Fabrika fiyatı, 0,5 m kesim,${freeShip} kapıda ödeme.`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: '/' },
    openGraph: { title, description, url: '/' },
  };
}

// Ana sayfa alt tanıtım bölümündeki kategori linkleri
const INTRO_LINKS: Array<{ href: string; label: string }> = [
  { href: '/kategori/ithal-viskon', label: 'Viskon Kumaş' },
  { href: '/kategori/keten', label: 'Keten Kumaş' },
  { href: '/kategori/modal', label: 'Modal Cupra' },
  { href: '/kategori/krep-kumaslar', label: 'Krep Kumaş' },
  { href: '/kategori/saten', label: 'Saten Kumaş' },
  { href: '/kategori/oduncu-kumaslar', label: 'Oduncu Kumaş' },
  { href: '/kategori/nevresimlik', label: 'Nevresimlik Kumaş' },
  { href: '/kategori/tum-kumaslar', label: 'Tüm Kumaşlar' },
];

export default function HomePage() {
  const db = dbRepo.readCatalog();
  const showcaseData = getShowcaseData();
  // Vitrin: açılışta ilk 8 ürün; kalanlar ziyaretçi aşağı kaydırdıkça yüklenir
  const showcaseProducts = (showcaseData.products || []).slice(0, 8).map(slimProductForCard);
  // Anasayfa ürün bölümleri (admin > Anasayfa Bölümleri)
  const productSections = resolveHomeProductSections(db);

  // Anasayfa bannerları (admin > Bannerlar). Hiç banner yoksa klasik giriş alanı gösterilir.
  const liveBanners = getLiveBanners(db).map((b) => ({
    id: b.id,
    title: b.title,
    desktop: b.desktop_image_url,
    mobile: b.mobile_image_url,
    link: b.link_url,
    newTab: b.open_new_tab === 1,
    placement: b.placement,
  }));
  const showcaseCategories = (db.categories?.filter((c: any) => c.is_active === 1 && c.is_featured_home === 1) || [])
    .sort((a: any, b: any) => (a.display_order || 0) - (b.display_order || 0));
  // Yalnızca yayındaki ürünlere ait (veya genel) onaylı yorumlar; kaldırılmış/deneme ürünlerine ait yorumlar gösterilmez
  const activeProductIds = new Set((db.products || []).filter((p: any) => p.is_active === 1).map((p: any) => p.id));
  const reviews = (db.reviews?.filter((r: any) => r.is_approved === 1 && (!r.product_id || activeProductIds.has(r.product_id))) || [])
    .sort((a: any, b: any) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
    .slice(0, 6);

  const orgSchema = getOrganizationSchema();

  return (
    <div className="pb-16">
      {/* Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(orgSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(getLocalBusinessSchema()) }}
      />

      {/* 1. HERO BANNER SECTION */}
      {liveBanners.length > 0 ? (
        <HomeBanners banners={liveBanners} />
      ) : (
      <section className="relative bg-slate-900 text-white overflow-hidden">
        <div className="absolute inset-0 z-0">
          <img
            src="https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=1600&q=85"
            alt="İlham Veren Kumaşlar: Viskon, Krep ve Ayrobin Koleksiyonu"
            className="w-full h-full object-cover opacity-35 filter brightness-90"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/85 to-transparent" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 py-16 sm:py-24 lg:py-32 flex flex-col justify-center min-h-[500px]">
          <div className="max-w-2xl space-y-4">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-600/30 border border-blue-400/40 text-blue-300 text-xs font-bold tracking-wide">
              <Sparkles className="w-3.5 h-3.5 text-blue-400" />
              <span>KUMAŞIN BAŞKENTİ BURSA&apos;DAN DOĞRUDAN KAPINIZA</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight text-white">
              İlham Veren Kumaşlar: Viskon, Krep ve Ayrobin Koleksiyonu
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
              Gömlek, ceket ve şık kışlık tasarımlarınız için tok ve yumuşak dokulu oduncu kumaşlar uygun parça fiyatlarıyla sizi bekliyor.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/kategori/tum-kumaslar"
                className="px-7 py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-sm rounded-xl shadow-lg shadow-blue-600/30 flex items-center gap-2 transition transform active:scale-95"
              >
                <span>Ürünleri İnceleyin</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
      )}

      <div className={`space-y-12 ${liveBanners.length > 0 ? 'mt-6 md:mt-10' : 'mt-10'}`}>
        {/* 2. POPULAR CATEGORIES GRID (SCREENSHOT COMPLIANT) */}
        <CategoryShowcaseGrid initialCategories={showcaseCategories} />

      {/* 2b. ANASAYFA ÜRÜN BÖLÜMLERİ (ör. Nevresimlik Kumaşlar, Krep Kumaşlar) */}
      <HomeProductSections sections={productSections} />

      {/* 3. FEATURED PRODUCTS SHOWCASE (ÖNE ÇIKAN VİTRİN KUMAŞLARI) */}
      <HomepageShowcase
        initialProducts={showcaseProducts}
        total={showcaseData.products.length}
        settings={showcaseData.settings}
      />




      {/* 5. WHY BURSA KUMAŞ DÜNYASI (AVANTAJLAR VE KALİTE STANDARTLARI) */}
      <section className="bg-slate-100 py-12 border-y border-slate-200">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center max-w-xl mx-auto mb-10">
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">
              Neden Bursa Kumaş Dünyası?
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              Geleneksel Bursa dokuma tecrübesini modern e-ticaret teknolojisi ve garantili metre kesimiyle buluşturuyoruz.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-900 flex items-center justify-center">
                <Scissors className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-slate-900 text-sm">
                0.5m Hassas Metraj & Kesim Masası
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                İhtiyacınız kadar alın, kumaş israfını önleyin. Özel kesim masalarımızda hassas şekilde ölçülerek tek parça halinde özenle sevk edilir.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-900 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-slate-900 text-sm">
                Seçkin Giyimlik Kumaşlar
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Viskon, keten, krep, ayrobin, tensel, modal ve müslin; yerli ve ithal yüzlerce kumaşı tek adreste, metre ile uygun fiyata bulun.
              </p>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3">
              <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-900 flex items-center justify-center">
                <Truck className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-slate-900 text-sm">
                Hızlı Kargo
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Siparişleriniz özenle kesilip paketlenerek en kısa sürede kargoya verilir. Kargonuzu Sipariş Takip sayfasından sipariş numaranızla izleyebilirsiniz.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. VERIFIED REVIEWS */}
      {reviews.length > 0 && (
        <section className="max-w-7xl mx-auto px-4">
          <div className="text-center max-w-lg mx-auto mb-8">
            <div className="text-xs font-bold text-blue-900 uppercase tracking-wider">
              Müşteri Memnuniyeti
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">
              Gerçek Müşteri Deneyimleri
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {reviews.map((r: any) => {
              const product = db.products?.find((p: any) => p.id === r.product_id);

              return (
                <div
                  key={r.id}
                  className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3 flex flex-col justify-between hover:shadow-md hover:border-slate-300 transition"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex text-amber-400">
                        {[...Array(r.rating || 5)].map((_, i) => (
                          <Star key={i} className="w-4 h-4 fill-amber-400" />
                        ))}
                      </div>
                      {r.is_verified_purchase === 1 && (
                        <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          Doğrulanmış Sipariş
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed italic">
                      &ldquo;{r.comment}&rdquo;
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-3 border-t border-slate-100">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">{r.customer_name}</span>
                      <span className="text-[11px] text-slate-400">Bursa Kumaş Dünyası Müşterisi</span>
                    </div>

                    {/* Clickable Product Link on Bottom Right */}
                    {product && (
                      <Link
                        href={`/urun/${product.slug}`}
                        className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200/80 hover:border-blue-300 transition group"
                        title={`${product.name} ürününü incele`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <img
                            src={product.main_image_url}
                            alt={product.name}
                            className="w-8 h-8 rounded-lg object-cover border border-slate-200 flex-shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-[10px] text-slate-400 font-medium">İlgili Kumaş:</div>
                            <div className="text-xs font-bold text-slate-900 group-hover:text-blue-950 truncate">
                              {product.name}
                            </div>
                          </div>
                        </div>
                        <span className="text-[11px] font-black text-blue-900 group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5 flex-shrink-0 whitespace-nowrap bg-white group-hover:bg-blue-100/60 px-2 py-1 rounded-lg border border-slate-200/80 group-hover:border-blue-200">
                          <span>Ürüne Git</span>
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      </div>

      {/* SEO TANITIM: Bursa'nın online kumaş pazarı */}
      <section className="max-w-7xl mx-auto px-4 mt-16">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 text-slate-600 text-sm leading-relaxed space-y-3">
          {liveBanners.length > 0 ? (
            <h1 className="text-lg sm:text-xl font-black text-slate-900">Bursa&apos;nın Online Kumaş Pazarı</h1>
          ) : (
            <h2 className="text-lg sm:text-xl font-black text-slate-900">Bursa&apos;nın Online Kumaş Pazarı</h2>
          )}
          <p>
            Bursa Kumaş Dünyası, 1994&apos;ten bu yana Türkiye&apos;nin tekstil merkezi Bursa&apos;da kumaş satışı yapıyor.
            Viskon, keten, modal cupra, krep, saten, müslin, şönil ve nevresimlik kumaşlarımızı artık internetten metre ile
            sipariş edebilir, fabrika fiyatına kapınıza kadar getirtebilirsiniz.
          </p>
          <p>
            Bursa kumaş pazarını gezmeye vakit bulamayanlar için yüzlerce çeşit tek yerde: giyimlik, abiyelik, döşemelik ve
            perdelik kumaşları renk ve desen seçenekleriyle inceleyin, ihtiyacınız kadarını 0,5 metre hassasiyetle kestirin.
            Terziler, atölyeler ve butikler için toptan kumaş alımlarında da yanınızdayız.
          </p>
          <p>
            Siparişleriniz özenle paketlenip anlaşmalı kargo firmalarımızla tüm Türkiye&apos;ye gönderilir. Kredi kartı,
            havale/EFT veya kapıda ödeme seçenekleriyle güvenle alışveriş yapabilirsiniz.
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            {INTRO_LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="text-xs font-bold text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-100 px-3 py-1.5 rounded-full transition"
              >
                {l.label}
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
