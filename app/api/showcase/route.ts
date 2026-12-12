import { NextResponse } from 'next/server';
import { getShowcaseData } from '@/lib/services/showcaseSettings';
import { slimProductForCard } from '@/lib/services/homepageSections';

export const dynamic = 'force-dynamic';

/** Anasayfa vitrini – aşağı kaydırdıkça sıradaki ürünler: ?offset=8&limit=8 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const offset = Math.max(0, Math.floor(Number(searchParams.get('offset')) || 0));
  const limit = Math.min(24, Math.max(1, Math.floor(Number(searchParams.get('limit')) || 8)));
  const data = getShowcaseData();
  const products = data.products.slice(offset, offset + limit).map(slimProductForCard);
  return NextResponse.json(
    { products, total: data.products.length, hasMore: offset + products.length < data.products.length },
    { headers: { 'Cache-Control': 'public, max-age=30' } }
  );
}
