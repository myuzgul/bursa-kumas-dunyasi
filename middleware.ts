import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * Eski WooCommerce adreslerinden yeni adreslere KALICI (301) yönlendirmeler.
 * Reklam linkleri, Google sonuçları ve paylaşılmış linkler kırılmaz; UTM / fbclid / gclid gibi
 * takip parametreleri korunur.
 */

const PAGE_MAP: Record<string, string> = {
  '/shop': '/kategori/tum-kumaslar',
  '/magaza': '/kategori/tum-kumaslar',
  '/cart': '/checkout',
  '/sepet': '/checkout',
  '/odeme': '/checkout',
  '/my-account': '/hesabim',
  '/begendiklerim': '/hesabim/favoriler',
  '/wishlist': '/hesabim/favoriler',
  '/hakkimizda': '/kurumsal/hakkimizda',
  '/iletisim': '/kurumsal/iletisim',
  '/mesafeli-satis-sozlesmesi': '/kurumsal/mesafeli-satis-sozlesmesi',
  '/garanti-ve-iade-sartlari': '/kurumsal/iade-ve-degisim',
  '/gizlilik-ve-guvenlik-politikasi': '/kurumsal/kvkk-aydinlatma-metni',
  '/ideas-for-breakfest': '/',
  '/feed': '/',
  '/comments/feed': '/',
  '/wp-login.php': '/auth/giris',
  '/wp-admin': '/admin',
  '/sitemap_index.xml': '/sitemap.xml',
  '/product-sitemap.xml': '/sitemap.xml',
  '/page-sitemap.xml': '/sitemap.xml',
  '/product_cat-sitemap.xml': '/sitemap.xml',
  '/wp-sitemap.xml': '/sitemap.xml',
};

// Yeni sitede var olan hesap sayfaları; bunların dışındaki eski /hesabim/... adresleri hesabım ana sayfasına
const ACCOUNT_PAGES = new Set(['adresler', 'bildirimler', 'degerlendirmelerim', 'favoriler', 'guvenlik', 'kuponlar', 'profil', 'siparisler']);
const ACCOUNT_ALIASES: Record<string, string> = {
  orders: 'siparisler',
  'view-order': 'siparisler',
  'edit-address': 'adresler',
  'edit-account': 'profil',
  adres: 'adresler',
  'hesap-detaylari': 'profil',
};

function redirect(req: NextRequest, pathname: string, params?: URLSearchParams) {
  const url = req.nextUrl.clone();
  url.pathname = pathname;
  url.search = params && params.toString() ? `?${params.toString()}` : '';
  return NextResponse.redirect(url, 301);
}

export function middleware(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const lower = path.toLowerCase();

  // 1. Eski ürün adresi: /product/<slug>/  (renk seçimi ?attribute_pa_renk=13-pudra → ?renk=13-pudra)
  if (lower.startsWith('/product/')) {
    const slug = path.split('/')[2] || '';
    if (!slug) return redirect(req, '/kategori/tum-kumaslar', searchParams);
    const params = new URLSearchParams();
    searchParams.forEach((v: string, k: string) => {
      if (k === 'attribute_pa_renk') params.set('renk', v);
      else if (!k.startsWith('attribute_pa_')) params.set(k, v);
    });
    return redirect(req, `/urun/${slug}`, params);
  }

  // 2. Eski kategori adresi: /product-category/ust/alt/ → /kategori/alt
  if (lower.startsWith('/product-category/')) {
    const parts = path.split('/').filter(Boolean);
    const last = parts[parts.length - 1];
    const sub = parts.length >= 2 && last !== 'page' ? last : '';
    const pageIdx = parts.indexOf('page');
    const slug = pageIdx > 1 ? parts[pageIdx - 1] : sub;
    return redirect(req, slug ? `/kategori/${slug}` : '/kategori/tum-kumaslar', searchParams);
  }
  if (lower.startsWith('/product-tag/') || lower.startsWith('/tag/') || lower.startsWith('/category/') || lower.startsWith('/author/')) {
    return redirect(req, '/kategori/tum-kumaslar', searchParams);
  }

  // 3. Sabit sayfalar
  const mapped = PAGE_MAP[lower];
  if (mapped) return redirect(req, mapped, searchParams);

  // 4. Eski ödeme / hesap alt adresleri
  if (lower.startsWith('/checkout/') || lower.startsWith('/odeme/')) {
    if (lower.includes('order-received') || lower.includes('siparis-alindi')) return redirect(req, '/siparis-takip');
    return redirect(req, '/checkout', searchParams);
  }
  if (lower.startsWith('/my-account/')) {
    const sub = lower.split('/')[2] || '';
    const target = ACCOUNT_ALIASES[sub] || sub;
    return redirect(req, ACCOUNT_PAGES.has(target) ? `/hesabim/${target}` : '/hesabim');
  }
  if (lower.startsWith('/hesabim/')) {
    const sub = lower.split('/')[2] || '';
    if (!ACCOUNT_PAGES.has(sub)) {
      const target = ACCOUNT_ALIASES[sub];
      // /hesabim/siparisler/123 gibi yeni sitenin kendi alt sayfalarına dokunma
      if (target) return redirect(req, `/hesabim/${target}`);
      return redirect(req, '/hesabim');
    }
  }

  // 5. Sorgu parametreli eski linkler: /?p=123, /?product=slug, /?add-to-cart=123, /?s=arama
  if (path === '/' && (searchParams.has('p') || searchParams.has('product') || searchParams.has('add-to-cart') || searchParams.has('page_id') || searchParams.has('product_cat') || searchParams.has('s'))) {
    const url = req.nextUrl.clone();
    url.pathname = '/api/legacy-redirect';
    return NextResponse.rewrite(url);
  }

  // 6. Diğer eski WordPress adresleri
  if (lower.startsWith('/wp-json') || lower === '/xmlrpc.php' || lower.startsWith('/wp-includes')) {
    return new NextResponse('Not Found', { status: 404 });
  }

  return NextResponse.next();
}

export const config = {
  // Next.js dosyaları, API, yüklenen görseller ve eski görsel/katalog adresleri (route ile sunulur) hariç
  matcher: ['/((?!_next/|api/|uploads/|wp-content/|feed-img/|favicon|icon|robots.txt|sitemap.xml).*)'],
};
