import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { logAuditAction } from '@/lib/services/auditLogger';
import { isInStock } from '@/lib/services/showcaseSettings';
import { getHomeProductSections, saveHomeProductSections } from '@/lib/services/homeProductSections';

export const dynamic = 'force-dynamic';

/** GET → bölümler + içlerindeki ürünlerin kısa bilgileri */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const db: any = dbRepo.readCatalog();
  const byId = new Map<string, any>((db.products || []).map((p: any) => [p.id, p]));
  const sections = getHomeProductSections(db).map((s) => ({
    ...s,
    products: s.product_ids
      .map((id) => byId.get(id))
      .filter(Boolean)
      .map((p: any) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        image: p.main_image_url,
        price: p.discount_price && p.discount_price < p.base_price ? p.discount_price : p.base_price,
        is_active: p.is_active === 1 ? 1 : 0,
        in_stock: isInStock(p),
      })),
  }));
  return NextResponse.json({ sections }, { headers: { 'Cache-Control': 'no-store' } });
}

/** PUT { sections: [{ id, title, product_ids, is_active }] } → hepsini tek seferde kaydeder */
export async function PUT(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json();
    const saved = saveHomeProductSections(body.sections || []);
    logAuditAction({
      adminEmail: guard.admin?.email || 'admin',
      adminId: guard.admin?.id,
      action: 'HOME_SECTIONS_UPDATE',
      details: `Anasayfa ürün bölümleri güncellendi (${saved.length} bölüm).`,
    });
    return NextResponse.json({ success: true, sections: saved });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Kaydedilemedi.' }, { status: 400 });
  }
}
