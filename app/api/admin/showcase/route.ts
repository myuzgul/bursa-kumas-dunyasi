import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { logAuditAction } from '@/lib/services/auditLogger';
import { getShowcaseSettings, isInStock, saveShowcase } from '@/lib/services/showcaseSettings';

export const dynamic = 'force-dynamic';

const view = (p: any, catName: Map<string, string>) => ({
  id: p.id,
  name: p.name,
  sku: p.sku,
  image: p.main_image_url,
  price: p.discount_price && p.discount_price < p.base_price ? p.discount_price : p.base_price,
  category: catName.get(p.category_id) || p.category_name || '',
  is_active: p.is_active === 1 ? 1 : 0,
  in_stock: isInStock(p),
  is_featured: p.is_featured === 1 || p.is_featured === true ? 1 : 0,
});

/**
 * GET            → ayarlar + vitrindeki ürünler (sıralı)
 * GET ?q=keten   → vitrine eklemek için ürün arama (en fazla 40)
 */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const db = dbRepo.readCatalog();
  const catName = new Map<string, string>((db.categories || []).map((c: any) => [c.id, c.name]));
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get('q') || '').trim().toLocaleLowerCase('tr-TR');

  if (searchParams.has('q')) {
    const list = (db.products || [])
      .filter((p: any) => p.is_archived !== 1)
      .filter((p: any) => !q || `${p.name} ${p.sku} ${catName.get(p.category_id) || ''}`.toLocaleLowerCase('tr-TR').includes(q))
      .sort((a: any, b: any) => Number(isInStock(b) && b.is_active === 1) - Number(isInStock(a) && a.is_active === 1)
        || new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
      .slice(0, 40)
      .map((p: any) => view(p, catName));
    return NextResponse.json({ results: list }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const featured = (db.products || [])
    .filter((p: any) => p.is_featured === 1 || p.is_featured === true)
    .sort((a: any, b: any) => (Number(a.vitrin_order) || 999) - (Number(b.vitrin_order) || 999))
    .map((p: any) => view(p, catName));
  return NextResponse.json({ settings: getShowcaseSettings(), featured }, { headers: { 'Cache-Control': 'no-store' } });
}

/** PUT { settings?, productIds?: string[] } – vitrini tek seferde kaydeder */
export async function PUT(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json();
    const settings = saveShowcase({
      settings: body.settings,
      productIds: Array.isArray(body.productIds) ? body.productIds.map(String).slice(0, 1000) : undefined,
    });
    logAuditAction({
      adminEmail: guard.admin?.email || 'admin',
      adminId: guard.admin?.id,
      action: 'SHOWCASE_UPDATE',
      details: `Anasayfa vitrini güncellendi${Array.isArray(body.productIds) ? ` (${body.productIds.length} ürün)` : ''}.`,
    });
    return NextResponse.json({ success: true, settings });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Kaydedilemedi.' }, { status: 400 });
  }
}
