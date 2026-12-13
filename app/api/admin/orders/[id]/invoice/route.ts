import { requireAdmin } from '@/lib/auth/adminGuard';
import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';
import { createParkBulutInvoice, buildInvoicePayloadFromOrder } from '@/lib/services/invoice';
import { logAuditAction } from '@/lib/services/auditLogger';

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const __adminGuard = await requireAdmin(req);
  if (__adminGuard.response) return __adminGuard.response;
  const db = dbRepo.read();
  const order = db.orders?.find((o: any) => o.id === params.id || o.order_number === params.id);

  if (!order) {
    return NextResponse.json({ success: false, message: 'Sipariş bulunamadı.' }, { status: 404 });
  }

  return NextResponse.json({
    success: true,
    invoice_status: order.invoice_status || 'pending',
    invoice_number: order.invoice_number || '',
    invoice_uuid: order.invoice_uuid || '',
    invoice_url: order.invoice_url || '',
    invoice_pdf_url: order.invoice_pdf_url || '',
    invoice_created_at: order.invoice_created_at || null,
    billing_address: order.billing_address || order.shipping_address,
  });
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const __adminGuard = await requireAdmin(req);
  if (__adminGuard.response) return __adminGuard.response;
  try {
    const db = dbRepo.read();
    const order = db.orders?.find((o: any) => o.id === params.id || o.order_number === params.id);

    if (!order) {
      return NextResponse.json({ success: false, message: 'Sipariş bulunamadı.' }, { status: 404 });
    }

    // Aynı siparişe ikinci fatura kesilmez
    if (order.invoice_status === 'created' && order.invoice_number && !String(order.invoice_uuid || '').startsWith('uuid-')) {
      return NextResponse.json({ success: false, message: `Bu sipariş için fatura zaten kesilmiş (${order.invoice_number}).` }, { status: 409 });
    }
    // Aynı anda iki kez basılırsa (çift tıklama / iki sekme) ikincisi reddedilir
    const g = globalThis as any;
    if (!g.__bkdInvoiceLocks) g.__bkdInvoiceLocks = new Set<string>();
    const locks: Set<string> = g.__bkdInvoiceLocks;
    if (locks.has(order.id)) {
      return NextResponse.json({ success: false, message: 'Bu sipariş için fatura işlemi zaten sürüyor, lütfen bekleyin.' }, { status: 409 });
    }
    locks.add(order.id);
    let result: any;
    try {
      const items = db.order_items?.filter((i: any) => i.order_id === order.id) || [];
      result = await createParkBulutInvoice(buildInvoicePayloadFromOrder(order, items));
    } finally {
      locks.delete(order.id);
    }

    logAuditAction({
      adminEmail: 'admin@bursakumasdunyasi.com',
      action: 'INVOICE_CREATE',
      details: `Sipariş #${order.order_number} için Park Bulut Faturası kesildi: ${result.invoiceNumber}`,
    });

    return NextResponse.json(result);
  } catch (err: any) {
    return NextResponse.json(
      { success: false, message: err.message || 'Fatura oluşturulamadı.' },
      { status: 400 }
    );
  }
}
