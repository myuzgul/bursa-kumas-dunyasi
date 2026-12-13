import { abandonCardOrder, markCardOrderPaid } from '@/lib/services/orderWorkflow';
import { onOrderCreated } from '@/lib/services/liveStats';
import { sendOrderConfirmationEmails } from '@/lib/services/orderEmails';
import { NextRequest, NextResponse } from 'next/server';
import { verifyPayTRCallback } from '@/lib/services/paytr';
import { dbRepo } from '@/lib/db/repo';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const merchant_oid = formData.get('merchant_oid') as string;
    const status = formData.get('status') as string;
    const total_amount = formData.get('total_amount') as string;
    const hash = formData.get('hash') as string;
    const failed_reason_msg = (formData.get('failed_reason_msg') as string) || '';

    if (!merchant_oid || !status || !total_amount || !hash) {
      return new Response('PAYTR notification failed: missing parameters', { status: 400 });
    }

    const isValid = verifyPayTRCallback({
      merchant_oid,
      status,
      total_amount,
      hash,
    });

    if (!isValid) {
      console.error(`PayTR HMAC Verification failed for order ${merchant_oid}`);
      return new Response('PAYTR notification failed: bad hash', { status: 400 });
    }

    const db = dbRepo.read();
    const norm = (v: any) => String(v ?? '').replace(/[^0-9A-Za-z]/g, '');
    const order =
      db.orders.find((o: any) => String(o.order_number) === merchant_oid) ||
      db.orders.find((o: any) => norm(o.order_number) === norm(merchant_oid));
    if (!order) console.warn(`[PayTR] bildirim geldi ama sipariş bulunamadı: ${merchant_oid} (${status})`);

    // Ödenen tutar sipariş tutarından az ise ödeme kabul edilmez
    const paidKurus = Number(formData.get('payment_amount') || total_amount);
    const amountOk = !order || paidKurus + 1 >= Math.round(Number(order.grand_total) * 100);

    if (order && order.payment_status === 'paid') {
      // Aynı bildirim tekrar gelebilir; ödenmiş sipariş değiştirilmez
      return new Response('OK', { status: 200 });
    }

    if (order) {
      if (status === 'success' && !amountOk) {
        order.payment_status = 'failed';
        order.updated_at = new Date().toISOString();
        db.order_status_history.unshift({
          id: `hist-${Date.now()}`,
          order_id: order.id,
          old_status: order.status,
          new_status: order.status,
          changed_by: 'PayTR Webhook',
          notes: `DİKKAT: Ödenen tutar (${(paidKurus / 100).toFixed(2)} TL) sipariş tutarından az. Ödeme kabul edilmedi, kontrol edin.`,
          created_at: new Date().toISOString(),
        });
        // Para çekildiği için yönetici görsün diye listede gösterilir
        order.awaiting_payment = 0;
      } else if (status === 'success') {
        markCardOrderPaid(db, order, `PayTR ile ödeme başarıyla tamamlandı. Tutar: ${(Number(total_amount) / 100).toFixed(2)} TL`);
      } else {
        // Ödeme başarısız / vazgeçildi: sipariş iptal edilir, stok ve kupon geri bırakılır; listede görünmez
        abandonCardOrder(db, order, `PayTR ödemesi tamamlanmadı: ${failed_reason_msg || 'müşteri vazgeçti veya kart reddedildi'}`);
      }

      dbRepo.write(db);

      if (order.payment_status === 'paid') {
        const items = (db.order_items || []).filter((i: any) => i.order_id === order.id);
        sendOrderConfirmationEmails(order, items);
        // Canlı sepet istatistiği: ödeme tamamlanınca "sipariş verildi" sayılır
        onOrderCreated(order, order.analytics_sid);
      }
    }

    // PayTR requires plain 'OK' response
    return new Response('OK', { status: 200 });
  } catch (error: any) {
    console.error('PayTR callback error:', error);
    return new Response('PAYTR notification failed: server error', { status: 500 });
  }
}
