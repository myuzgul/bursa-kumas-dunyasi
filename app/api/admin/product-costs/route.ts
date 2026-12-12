import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { logAuditAction } from '@/lib/services/auditLogger';
import { getCostMap, upsertCosts } from '@/lib/services/productCosts';

export const dynamic = 'force-dynamic';

/**
 * GET ?product_id=...  → tek ürünün alış fiyatı
 * GET                  → alış fiyatı giriş ekranı için tüm ürünler
 */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;

  const db = dbRepo.read();
  const costs = getCostMap(db);
  const { searchParams } = new URL(req.url);
  const productId = searchParams.get('product_id');

  if (productId) {
    return NextResponse.json(
      { product_id: productId, cost_price: costs.has(productId) ? costs.get(productId) : null },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  // Ürün başına satılan metre (çok satanlara öncelik vermek için)
  const cancelled = new Set(
    (db.orders || []).filter((o: any) => o.status === 'Iptal_Edildi').map((o: any) => o.id)
  );
  const sold = new Map<string, number>();
  for (const it of db.order_items || []) {
    if (cancelled.has(it.order_id)) continue;
    sold.set(it.product_id, (sold.get(it.product_id) || 0) + Number(it.meter_quantity || 0));
  }
  const catName = new Map<string, string>((db.categories || []).map((c: any) => [c.id, c.name]));

  const products = (db.products || [])
    .filter((p: any) => p.is_archived !== 1)
    .map((p: any) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      main_image_url: p.main_image_url,
      category_name: catName.get(p.category_id) || p.category_name || '',
      base_price: Number(p.base_price) || 0,
      discount_price: p.discount_price !== null && p.discount_price !== undefined ? Number(p.discount_price) : null,
      is_active: p.is_active,
      cost_price: costs.has(p.id) ? costs.get(p.id) : null,
      sold_meters: Number((sold.get(p.id) || 0).toFixed(2)),
    }));

  return NextResponse.json({ products }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Toplu kayıt: { items: [{ product_id, cost_price }] } – boş değer alış fiyatını siler. */
export async function PUT(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json();
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ message: 'Kaydedilecek veri yok.' }, { status: 400 });
    }
    if (body.items.length > 5000) {
      return NextResponse.json({ message: 'Tek seferde en fazla 5000 ürün kaydedilebilir.' }, { status: 400 });
    }
    const result = upsertCosts(body.items);
    if (result.updated > 0) {
      logAuditAction({
        adminEmail: guard.admin?.email || 'admin',
        adminId: guard.admin?.id,
        action: 'PRODUCT_COST_UPDATE',
        details: `${result.updated} ürünün alış fiyatı güncellendi.`,
      });
    }
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Kaydedilemedi.' }, { status: 400 });
  }
}
