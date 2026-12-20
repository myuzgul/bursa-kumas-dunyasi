import React from 'react';
import type { Metadata } from 'next';
import { recordSearch } from '@/lib/services/liveStats';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { dbRepo } from '@/lib/db/repo';
import { ProductCard } from '@/components/storefront/ProductCard';
import { CategoryFilterSidebar } from '@/components/storefront/CategoryFilterSidebar';
import { CategorySortSelect } from '@/components/storefront/CategorySortSelect';
import { getBreadcrumbSchema } from '@/lib/utils/seo';
import { getCategoryGuide } from '@/lib/content/categoryGuides';
import { ChevronRight } from 'lucide-react';

interface CategoryPageProps {
  params: { slug: string };
  searchParams: { [key: string]: string | string[] | undefined };
}

const SLUG_ALIASES: Record<string, string[]> = {
  'viskon-kumaslar': ['ithal-viskon', 'viskon', 'duz-renk-viskon-kumaslar', 'desenli-cicekli-viskon'],
  'ithal-viskon': ['viskon-kumaslar', 'viskon'],
  'keten-kumaslar': ['keten'],
  'keten': ['keten-kumaslar'],
  'muslin-kumaslar': ['muslin'],
  'muslin': ['muslin-kumaslar'],
  'saten-kumaslar': ['saten', 'ipek-saten'],
  'saten': ['saten-kumaslar'],
  'tensel-modal-kumaslar': ['tensel', 'modal'],
  'tensel': ['tensel-modal-kumaslar'],
  'modal': ['tensel-modal-kumaslar'],
  'dantel': ['abiyelik'],
  'abiyelik': ['dantel'],
  'fisto': ['poplin'],
  'poplin': ['fisto'],
  'ekose-oduncu-kumaslar': ['oduncu-kumaslar'],
  'oduncu-kumaslar': ['ekose-oduncu-kumaslar'],
  'medine-ipegi-krep': ['krep-kumaslar'],
  'kumlu-krep-kumaslar': ['krep-kumaslar'],
  'krep-kumaslar': ['medine-ipegi-krep', 'kumlu-krep-kumaslar'],
  'yerli-ayrobin-kumaslar': ['ayrobin-kumaslar'],
  'ithal-luks-ayrobin': ['ayrobin-kumaslar'],
  'ayrobin-kumaslar': ['yerli-ayrobin-kumaslar', 'ithal-luks-ayrobin'],
};

const LEGACY_ID_MAP: Record<string, string[]> = {
  'cat-81': ['cat-krep', 'cat-krep-medine', 'cat-krep-kumlu'],
  'cat-krep': ['cat-81'],
  'cat-76': ['cat-viskon', 'cat-viskon-duz', 'cat-viskon-desenli'],
  'cat-viskon': ['cat-76'],
  'cat-15': ['cat-ayrobin', 'cat-ayrobin-yerli', 'cat-ayrobin-ithal'],
  'cat-ayrobin': ['cat-15'],
  'cat-164': ['cat-oduncu', 'cat-oduncu-ekose'],
  'cat-oduncu': ['cat-164'],
  'cat-80': ['cat-keten'],
  'cat-keten': ['cat-80'],
  'cat-83': ['cat-muslin'],
  'cat-muslin': ['cat-83'],
  'cat-88': ['cat-saten'],
  'cat-saten': ['cat-88'],
  'cat-77': ['cat-firsat'],
  'cat-firsat': ['cat-77'],
  'cat-195': ['cat-nevresimlik'],
  'cat-nevresimlik': ['cat-195'],
};

export function generateMetadata({ params }: CategoryPageProps): Metadata {
  const slug = params.slug;
  if (slug === 'tum-kumaslar') {
    return {
      title: 'Tüm Kumaş Çeşitleri - Metre ile Kumaş',
      description: 'Viskon, oduncu, keten, tensel, ayrobin, krep, modal ve müslin kumaşları metre bazında uygun fiyatlarla satın alın.',
      alternates: { canonical: '/kategori/tum-kumaslar' },
    };
  }
  const db: any = dbRepo.readCatalog();
  const cat = (db.categories || []).find((c: any) => c.slug === slug);
  const name = cat?.name || slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const guide = getCategoryGuide(cat?.slug || slug);
  const description = String(cat?.meta_description || guide?.meta || cat?.description || `${name} metre bazında en uygun fiyatlarla Bursa Kumaş Dünyası'nda.`)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 160);
  return {
    title: cat?.meta_title ? String(cat.meta_title).replace(/\s*[-|]\s*Bursa Kumaş Dünyası\s*$/i, '') : (guide?.title || `${name} - Metre Fiyatları`),
    description,
    alternates: { canonical: `/kategori/${slug}` },
  };
}

export default function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const db = dbRepo.readCatalog();
  const slug = params.slug;

  let currentCategory: any = null;
  let products: any[] = [];

  if (slug === 'tum-kumaslar') {
    currentCategory = {
      name: 'Tüm Kumaş Çeşitleri',
      description: 'Bursa Kumaş Dünyası geniş kumaş kataloğu. Viskon, oduncu, keten, tensel, ayrobin, krep, modal ve müslin kumaşları metre bazında satın alın.',
      slug: 'tum-kumaslar',
    };
    products = db.products?.filter((p: any) => p.is_active === 1) || [];
  } else {
    // 1. Try exact slug match
    currentCategory = db.categories?.find((c: any) => c.slug === slug);

    // 2. Try alias match
    if (!currentCategory) {
      const aliases = SLUG_ALIASES[slug] || [];
      for (const al of aliases) {
        currentCategory = db.categories?.find((c: any) => c.slug === al);
        if (currentCategory) break;
      }
    }

    // 3. Try clean keyword match fallback
    if (!currentCategory) {
      const cleanKeyword = slug.replace(/-kumaslar?$/i, '').replace(/-/g, ' ').toLowerCase();
      currentCategory = db.categories?.find((c: any) =>
        c.name.toLowerCase().includes(cleanKeyword) || cleanKeyword.includes(c.name.toLowerCase())
      );
    }

    if (!currentCategory) {
      // Create synthetic fallback so page never crashes with 404
      const readableName = slug
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      currentCategory = {
        name: readableName,
        slug: slug,
        description: `${readableName} metre bazında en uygun fiyatlarla Bursa Kumaş Dünyası'nda.`,
      };
    }

    // Get direct products or child category products
    const childCatIds = db.categories
      ?.filter((c: any) => c.parent_id === currentCategory.id)
      .map((c: any) => c.id) || [];
    const directCatIds = [currentCategory.id, ...childCatIds].filter(Boolean);

    const validCatIds = new Set<string>(directCatIds);
    for (const cid of directCatIds) {
      const mapped = LEGACY_ID_MAP[cid];
      if (mapped) mapped.forEach((m) => validCatIds.add(m));
    }

    const aliases = SLUG_ALIASES[slug] || [];
    const validSlugs = new Set<string>([slug, currentCategory.slug, ...aliases].filter(Boolean));

    products = db.products?.filter((p: any) => {
      if (p.is_active !== 1) return false;
      const pCatIds: string[] = Array.isArray(p.category_ids) && p.category_ids.length > 0
        ? p.category_ids
        : (p.category_id ? [p.category_id] : []);
      const pCatSlugs: string[] = Array.isArray(p.category_slugs) ? p.category_slugs : [];

      const idMatch = pCatIds.some((id) => validCatIds.has(id));
      const slugMatch = pCatSlugs.some((s) => validSlugs.has(s));
      const textMatch = currentCategory.name && (
        p.name.toLowerCase().includes(currentCategory.name.toLowerCase()) ||
        (p.category_name && p.category_name.toLowerCase().includes(currentCategory.name.toLowerCase()))
      );

      return idMatch || slugMatch || textMatch;
    }) || [];
  }

  // Handle Search Query if any
  const searchQuery = typeof searchParams.q === 'string' ? searchParams.q.toLowerCase() : '';
  if (searchQuery) {
    products = products.filter(
      (p: any) =>
        p.name.toLowerCase().includes(searchQuery) ||
        p.sku.toLowerCase().includes(searchQuery) ||
        (p.short_description && p.short_description.toLowerCase().includes(searchQuery))
    );
    // Canlı istatistik: aranan kelime ve sonuç sayısı (yalnızca bellek, sunucuyu yormaz)
    recordSearch(searchQuery, products.length);
  }

  // Handle Price Filter
  const minPrice = typeof searchParams.min_price === 'string' ? searchParams.min_price : '';
  const maxPrice = typeof searchParams.max_price === 'string' ? searchParams.max_price : '';

  if (minPrice && !isNaN(Number(minPrice))) {
    const minVal = Number(minPrice);
    products = products.filter((p: any) => {
      const effectivePrice = Number(p.discount_price || p.base_price) || 0;
      return effectivePrice >= minVal;
    });
  }

  if (maxPrice && !isNaN(Number(maxPrice))) {
    const maxVal = Number(maxPrice);
    products = products.filter((p: any) => {
      const effectivePrice = Number(p.discount_price || p.base_price) || 0;
      return effectivePrice <= maxVal;
    });
  }

  // Handle Sorting
  const sort = typeof searchParams.sort === 'string' ? searchParams.sort : 'recommended';
  if (sort === 'price_asc') {
    products.sort((a: any, b: any) => (a.discount_price || a.base_price) - (b.discount_price || b.base_price));
  } else if (sort === 'price_desc') {
    products.sort((a: any, b: any) => (b.discount_price || b.base_price) - (a.discount_price || a.base_price));
  } else if (sort === 'newest') {
    products.sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  // Stokta olmayan kumaşlar her sıralamada listenin en altında gösterilir (kendi aralarındaki sıra korunur)
  {
    const outOfStock = (p: any) => {
      if (p.stock_status === 'outofstock') return true;
      const tracked = p.track_stock === 1 || (p.stock_meter !== null && p.stock_meter !== undefined && p.track_stock !== 0);
      return tracked && Number(p.stock_meter || 0) <= 0;
    };
    products = [...products.filter((p: any) => !outOfStock(p)), ...products.filter((p: any) => outOfStock(p))];
  }

  // Sayfalama: sayfa hızlı açılsın diye ürünler 48'er gösterilir (?sayfa=2 ...)
  const PER_PAGE = 48;
  const totalPages = Math.max(1, Math.ceil(products.length / PER_PAGE));
  const pageNum = Math.min(totalPages, Math.max(1, parseInt(String(searchParams.sayfa || '1'), 10) || 1));
  const pageProducts = products.slice((pageNum - 1) * PER_PAGE, pageNum * PER_PAGE);
  const pageHref = (n: number) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(searchParams || {})) {
      if (k !== 'sayfa' && typeof v === 'string' && v) qs.set(k, v);
    }
    if (n > 1) qs.set('sayfa', String(n));
    const q = qs.toString();
    return `/kategori/${slug}${q ? `?${q}` : ''}`;
  };
  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === totalPages || Math.abs(n - pageNum) <= 2
  );

  // Categories with counts for sidebar
  const allCategories = (db.categories || [])
    .filter((c: any) => c.is_active === 1 || c.is_active === undefined)
    .map((c: any) => {
      const childIds = (db.categories || [])
        .filter((child: any) => child.parent_id === c.id)
        .map((child: any) => child.id);
      const catIdsSet = new Set<string>([c.id, ...childIds]);
      const mapped = LEGACY_ID_MAP[c.id];
      if (mapped) mapped.forEach((m) => catIdsSet.add(m));

      const aliases = SLUG_ALIASES[c.slug] || [];
      const slugSet = new Set<string>([c.slug, ...aliases]);

      const count = (db.products || []).filter((p: any) => {
        if (p.is_active !== 1) return false;
        // Stok Kontrolü: Stokta olmayan veya 0 metre olan ürünleri filtrede gösterme
        if (p.stock_status === 'outofstock') return false;
        if (p.stock_meter !== null && p.stock_meter !== undefined && Number(p.stock_meter) <= 0) return false;
        if ((p as any).track_stock === 1 && Number(p.stock_meter || 0) <= 0) return false;

        const pCatIds: string[] = Array.isArray(p.category_ids) && p.category_ids.length > 0
          ? p.category_ids
          : (p.category_id ? [p.category_id] : []);
        const pCatSlugs: string[] = Array.isArray(p.category_slugs) ? p.category_slugs : [];
        return pCatIds.some((id: string) => catIdsSet.has(id)) || pCatSlugs.some((s: string) => slugSet.has(s));
      }).length;
      return {
        id: c.id,
        name: c.name,
        slug: c.slug,
        productCount: count,
      };
    })
    .filter((c: any) => (c.productCount || 0) > 0)
    .sort((a: any, b: any) => (b.productCount || 0) - (a.productCount || 0));

  const breadcrumbs = [
    { name: 'Anasayfa', url: '/' },
    { name: 'Kategoriler', url: '/kategori/tum-kumaslar' },
    { name: currentCategory.name, url: `/kategori/${currentCategory.slug}` },
  ];

  const breadcrumbSchema = getBreadcrumbSchema(breadcrumbs);

  // Kategori rehberi (tanıtım + sık sorulan sorular): yalnızca ilk sayfada, filtre/arama yokken
  const guide = getCategoryGuide(currentCategory.slug);
  const showGuide = !!guide && pageNum === 1 && !searchQuery && !minPrice && !maxPrice;
  const faqSchema = showGuide && guide
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: guide.faq.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      }
    : null;

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      {/* Schema.org Breadcrumbs */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />

      {/* Breadcrumb Navigation */}
      <nav className="flex items-center gap-1.5 text-xs text-slate-500">
        <Link href="/" className="hover:text-blue-900 transition">Anasayfa</Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <Link href="/kategori/tum-kumaslar" className="hover:text-blue-900 transition">Kumaşlar</Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
        <span className="font-bold text-slate-900">{currentCategory.name}</span>
      </nav>

      {/* Category Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900">
          {currentCategory.name}
        </h1>
        {currentCategory.description && (
          <p className="text-xs sm:text-sm text-slate-600 mt-2 max-w-3xl leading-relaxed">
            {currentCategory.description}
          </p>
        )}
      </div>

      {/* Main Content Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Sidebar Filters */}
        <div className="lg:col-span-1">
          <CategoryFilterSidebar
            categories={allCategories}
            currentSlug={slug}
            minPrice={minPrice}
            maxPrice={maxPrice}
          />
        </div>

        {/* Product Grid */}
        <main className="lg:col-span-3 space-y-4">
          {/* Sorting Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-xs">
            <div className="text-slate-600">
              Toplam <span className="font-bold text-slate-900">{products.length}</span> kumaş modeli listeleniyor
              {(minPrice || maxPrice) && (
                <span className="ml-2 text-blue-900 font-semibold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-100">
                  (Filtrelendi: {minPrice ? `${minPrice} TL` : '0 TL'} - {maxPrice ? `${maxPrice} TL` : 'Sınırsız'})
                </span>
              )}
            </div>

            <CategorySortSelect currentSort={sort} />
          </div>

          {/* Grid */}
          {products.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
              <div className="text-lg font-bold text-slate-800">
                Aradığınız Kriterde Kumaş Bulunamadı
              </div>
              <p className="text-xs text-slate-500">
                Filtreleri temizleyebilir veya diğer kategorilerimize göz atabilirsiniz.
              </p>
              <Link
                href="/kategori/tum-kumaslar"
                className="inline-block px-5 py-2.5 bg-blue-900 text-white text-xs font-bold rounded-xl"
              >
                Tüm Kumaşları İncele
              </Link>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
                {pageProducts.map((product: any) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {totalPages > 1 && (
                <nav className="flex flex-wrap items-center justify-center gap-1.5 pt-4 text-xs font-bold" aria-label="Sayfalar">
                  {pageNum > 1 && (
                    <Link href={pageHref(pageNum - 1)} className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700">
                      ‹ Önceki
                    </Link>
                  )}
                  {pageNumbers.map((n, i) => (
                    <React.Fragment key={n}>
                      {i > 0 && n - pageNumbers[i - 1] > 1 && <span className="px-1 text-slate-400">…</span>}
                      <Link
                        href={pageHref(n)}
                        className={`min-w-[36px] text-center px-3 py-2 rounded-lg border ${
                          n === pageNum ? 'bg-blue-900 text-white border-blue-900' : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        {n}
                      </Link>
                    </React.Fragment>
                  ))}
                  {pageNum < totalPages && (
                    <Link href={pageHref(pageNum + 1)} className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700">
                      Sonraki ›
                    </Link>
                  )}
                </nav>
              )}
            </>
          )}
        </main>
      </div>

      {/* Kategori rehberi: tanıtım ve sık sorulan sorular */}
      {showGuide && guide && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 text-sm text-slate-600 leading-relaxed space-y-4">
          {faqSchema && (
            <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />
          )}
          <h2 className="text-lg sm:text-xl font-black text-slate-900">{guide.heading}</h2>
          {guide.intro.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
          <h3 className="text-base font-black text-slate-900 pt-2">Sık Sorulan Sorular</h3>
          <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl">
            {guide.faq.map((f, i) => (
              <details key={i} className="group px-4 py-3" open={i === 0}>
                <summary className="cursor-pointer list-none font-bold text-slate-800 flex items-center justify-between gap-3">
                  <span>{f.q}</span>
                  <span className="text-blue-900 text-lg leading-none group-open:rotate-45 transition-transform">+</span>
                </summary>
                <p className="mt-2 text-slate-600">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
