import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { logAuditAction } from '@/lib/services/auditLogger';
import { editOrderItems, searchProductsForOrder } from '@/lib/services/orderEdit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/** Siparişe eklenecek ürünü arama: ?q=keten */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const q = new URL(req.url).searchParams.get('q') || '';
  return NextResponse.json({ products: searchProductsForOrder(q) }, { headers: { 'Cache-Control': 'no-store' } });
}

/** Sipariş kalemlerini kaydet: { items: [{ id?, product_id?, variant_id?, meter_quantity, unit_price }], shipping_total?, note? } */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json().catch(() => ({}));
    const adminName = (guard as any).admin?.full_name || (guard as any).admin?.name || (guard as any).admin?.email || 'Admin';
    const result = editOrderItems(String(params.id), body || {}, `Admin (${adminName})`);
    if (result.changed) {
      try {
        logAuditAction({
          adminEmail: (guard as any).admin?.email || 'admin@bursakumasdunyasi.com',
          action: 'ORDER_ITEMS_EDIT',
          details: `Sipariş #${result.order.order_number}: ${result.summary || ''}`,
        });
      } catch {}
    }
    return NextResponse.json({ success: true, changed: result.changed, warnings: result.warnings, order: result.order });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Sipariş güncellenemedi.' }, { status: err.status || 400 });
  }
}
