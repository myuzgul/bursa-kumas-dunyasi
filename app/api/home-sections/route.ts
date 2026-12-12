import { NextResponse } from 'next/server';
import { getHomeSectionsCached } from '@/lib/services/homepageSections';

export const dynamic = 'force-dynamic';

/**
 * Anasayfa bölümlerinin ürünlerini parça parça verir (kaydırdıkça yükleme).
 * GET /api/home-sections?id=<bölüm>&offset=0&limit=12
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get('id') || '';
  const offset = Math.max(0, Math.floor(Number(searchParams.get('offset')) || 0));
  const limit = Math.min(48, Math.max(1, Math.floor(Number(searchParams.get('limit')) || 12)));

  const section = getHomeSectionsCached().find((s) => s.id === id);
  if (!section) {
    return NextResponse.json({ products: [], total: 0, hasMore: false }, { status: 404 });
  }

  const products = section.products.slice(offset, offset + limit);
  return NextResponse.json(
    { products, total: section.products.length, hasMore: offset + products.length < section.products.length },
    { headers: { 'Cache-Control': 'public, max-age=30, stale-while-revalidate=60' } }
  );
}
