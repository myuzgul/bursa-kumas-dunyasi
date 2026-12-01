import { NextResponse } from 'next/server';
import { getCartForRestore } from '@/lib/services/liveStats';

export const dynamic = 'force-dynamic';

/** Hatırlatma e-postası / WhatsApp bağlantısındaki imzalı sepeti geri yükler. */
export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('c') || '';
  const items = getCartForRestore(token);
  if (!items) return NextResponse.json({ items: [] }, { status: 404 });
  return NextResponse.json(
    {
      items: items.map((i) => ({
        productId: i.id,
        variantId: i.vid || undefined,
        name: i.n,
        variantTitle: i.vt || undefined,
        sku: i.k,
        image: i.img || '',
        unitPrice: i.pr,
        meterQuantity: i.m,
      })),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
