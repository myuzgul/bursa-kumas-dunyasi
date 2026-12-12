import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';

export const dynamic = 'force-dynamic';

/**
 * Eski WordPress/WooCommerce sorgu linkleri → yeni adres (301).
 *   /?p=10287 · /?add-to-cart=10314 · /?product=dabil-krep · /?product_cat=krep · /?s=keten
 * (Bu uç, middleware tarafından "/" isteklerinde içeriden çağrılır.)
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const sp = url.searchParams;
  const site = `${url.protocol}//${req.headers.get('x-forwarded-host') || req.headers.get('host') || url.host}`;
  const go = (path: string) => NextResponse.redirect(`${site}${path}`, 301);

  const db = dbRepo.readCatalog();
  const id = sp.get('p') || sp.get('add-to-cart') || sp.get('page_id');
  if (id && /^\d+$/.test(id)) {
    const n = Number(id);
    const prod = (db.products || []).find((p: any) => Number(p.wc_id) === n || p.id === `prod-${id}`);
    if (prod?.slug) return go(`/urun/${prod.slug}`);
    const v = (db.product_variants || []).find((x: any) => Number(x.wc_id) === n);
    if (v) {
      const parent = (db.products || []).find((p: any) => p.id === v.product_id);
      if (parent?.slug) return go(`/urun/${parent.slug}?v=${id}`);
    }
    return go('/');
  }
  const productSlug = sp.get('product');
  if (productSlug) return go(`/urun/${encodeURIComponent(productSlug)}`);
  const cat = sp.get('product_cat');
  if (cat) return go(`/kategori/${encodeURIComponent(cat)}`);
  const s = sp.get('s');
  if (s) return go(`/kategori/tum-kumaslar?q=${encodeURIComponent(s)}`);
  return go('/');
}
