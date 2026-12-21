import React from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { findProductByLegacySlug } from '@/lib/utils/slug';
import type { Metadata } from 'next';
import { dbRepo } from '@/lib/db/repo';
import { ProductDetailClient } from '@/components/storefront/ProductDetailClient';
import { getProductSchema, getBreadcrumbSchema } from '@/lib/utils/seo';
import { getShippingSettings } from '@/lib/services/shippingSettings';
import { getCategoryGuide } from '@/lib/content/categoryGuides';
import Link from 'next/link';
import { parseYoutubeId, youtubeThumbnail } from '@/lib/utils/youtube';
import { feedImageUrl } from '@/lib/services/metaFeed';

// Sayfa 60 sn önbellekte tutulur; tıklayınca anında açılır, fiyat/stok değişikliği en geç 1 dk'da yansır
export const revalidate = 60;

interface ProductPageProps {
  params: { slug: string };
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const db = dbRepo.readCatalog();
  const product = db.products?.find((p: any) => p.slug === params.slug && p.is_active === 1);
  if (!product) return {};

  // Google açıklaması: fiyat + ürün açıklamasının başı + alışveriş avantajları (en fazla ~160 karakter)
  const price = Number(product.discount_price || product.base_price) || 0;
  const priceText = price > 0 ? ` metre fiyatı ${price.toLocaleString('tr-TR', { minimumFractionDigits: Number.isInteger(price) ? 0 : 2, maximumFractionDigits: 2 })} TL.` : '.';
  const head = `${product.name}${priceText}`;
  const tail = ' 0,5 m kesim, hızlı kargo, kapıda ödeme.';
  const body = String(product.short_description || product.description || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const room = 160 - head.length - tail.length - 1;
  let bodyPart = '';
  if (body && room > 25) {
    bodyPart = body.length > room ? body.substring(0, room).replace(/\s+\S*$/, '') + '…' : body;
    bodyPart = ' ' + bodyPart;
  }
  const description = `${head}${bodyPart}${tail}`.trim();
  // Başlıkta "kumaş" kelimesi yoksa eklenir: "Sofia Keten Kumaş - Metre Fiyatı"
  const hasKumas = /kuma[sş]/i.test(product.name || '');
  return {
    // Site adı şablonla eklenir ("… | Bursa Kumaş Dünyası")
    title: hasKumas ? `${product.name} - Metre Fiyatı` : `${product.name} Kumaş - Metre Fiyatı`,
    description,
    // Renk / reklam parametreli adresler (?v=, ?renk=, utm…) tek adrese toplanır
    alternates: { canonical: `/urun/${product.slug}` },
    openGraph: {
      title: product.name,
      description,
      url: `/urun/${product.slug}`,
      // WhatsApp / Facebook önizlemesi için JPEG
      images: product.main_image_url ? [{ url: feedImageUrl(product.main_image_url) }] : undefined,
    },
  };
}

export default function ProductPage({ params }: ProductPageProps) {
  const db = dbRepo.readCatalog();
  const product = db.products?.find((p: any) => p.slug === params.slug && p.is_active === 1);

  if (!product) {
    // Eski veya "%100 …" ile bozulmuş adresler: aynı ürünü bulup kalıcı olarak doğru adrese yönlendir
    const match = findProductByLegacySlug((db.products || []).filter((p: any) => p.is_active === 1), params.slug);
    // "0-" ile başlayan adresler yönlendirme katmanında "100-"e çevrildiği için oraya geri yönlendirilmez (döngü olmasın)
    if (match && match.slug && match.slug !== params.slug && !/^0-/.test(match.slug)) {
      permanentRedirect(`/urun/${encodeURIComponent(match.slug)}`);
    }
    notFound();
  }

  const category = db.categories?.find((c: any) => c.id === product.category_id);
  const variants = db.product_variants?.filter((v: any) => v.product_id === product.id && v.is_active === 1) || [];
  const dbImages = db.product_images?.filter((i: any) => i.product_id === product.id) || [];
  const reviews = db.reviews?.filter((r: any) => r.product_id === product.id && r.is_approved === 1) || [];
  
  // 4 Random active products (excluding current product)
  const otherProducts = db.products?.filter((p: any) => p.id !== product.id && p.is_active === 1) || [];
  const shuffledProducts = [...otherProducts].sort(() => 0.5 - Math.random());
  const relatedProducts = shuffledProducts.slice(0, 4);

  // Compile all images from product.images (array), db.product_images, and main_image_url
  let allImages: Array<{ id: string; image_url: string; alt_text?: string; video_id?: string }> = [];
  if (Array.isArray(product.images) && product.images.length > 0) {
    allImages = product.images.map((img: any, idx: number) => ({
      id: typeof img === 'object' && img.id ? img.id : `img-${idx}`,
      image_url: typeof img === 'object' ? (img.image_url || img.url) : String(img),
      alt_text: product.name,
    }));
  } else if (dbImages.length > 0) {
    allImages = dbImages.map((img: any, idx: number) => ({
      id: img.id || `img-${idx}`,
      image_url: img.image_url || img.url || String(img),
      alt_text: img.alt_text || product.name,
    }));
  } else if (product.main_image_url) {
    allImages = [{ id: 'main', image_url: product.main_image_url, alt_text: product.name }];
  }

  // YouTube videosu varsa galeride 2. sıraya yerleştirilir (kapak fotoğrafı ilk sırada kalır)
  const videoId = parseYoutubeId(product.youtube_url);
  if (videoId) {
    const base = allImages.length > 0
      ? allImages
      : (product.main_image_url ? [{ id: 'main', image_url: product.main_image_url, alt_text: product.name }] : []);
    const videoItem = {
      id: `yt-${videoId}`,
      image_url: youtubeThumbnail(videoId),
      alt_text: `${product.name} videosu`,
      video_id: videoId,
    };
    allImages = [...base.slice(0, 1), videoItem, ...base.slice(1)];
  }

  let shippingCost = 0;
  try { shippingCost = Number(getShippingSettings().shipping_cost) || 0; } catch {}
  const productSchema = getProductSchema(product, reviews, { cost: shippingCost });
  const guide = getCategoryGuide(category?.slug);
  const breadcrumbs = [
    { name: 'Anasayfa', url: '/' },
    { name: category ? category.name : 'Kumaşlar', url: category ? `/kategori/${category.slug}` : '/kategori/tum-kumaslar' },
    { name: product.name, url: `/urun/${product.slug}` },
  ];
  const breadcrumbSchema = getBreadcrumbSchema(breadcrumbs);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      {/* Schema.org Product & Breadcrumb JSON-LD */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(productSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      <ProductDetailClient
        product={product}
        category={category}
        variants={variants}
        images={allImages}
        reviews={reviews}
        relatedProducts={relatedProducts}
      />

      {/* Kumaş türü hakkında kısa bilgi + kategori linki (kategori rehberi varsa) */}
      {guide && category && (
        <section className="mt-8 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 text-sm text-slate-600 leading-relaxed space-y-2">
          <h2 className="text-base sm:text-lg font-black text-slate-900">{guide.heading}</h2>
          <p>{guide.intro[0]}</p>
          <Link href={`/kategori/${category.slug}`} className="inline-block text-xs font-bold text-blue-900 hover:underline">
            Tüm {category.name} kumaşları ve sık sorulan sorular →
          </Link>
        </section>
      )}
    </div>
  );
}
