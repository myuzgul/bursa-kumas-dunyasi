import { abandonCardOrder, markCardOrderPaid } from '@/lib/services/orderWorkflow';
import { onOrderCreated } from '@/lib/services/liveStats';
import { sendOrderConfirmationEmails } from '@/lib/services/orderEmails';
import { NextRequest } from 'next/server';
import { verifyPayTRCallback } from '@/lib/services/paytr';
import { dbRepo } from '@/lib/db/repo';

export const dynamic = 'force-dynamic';

/**
 * PayTR ödeme bildirimi.
 * PayTR kısa sürede "OK" bekler; bu yüzden imza doğrulanınca HEMEN "OK" döner,
 * siparişin işlenmesi arka planda SIRAYLA yapılır (aynı anda gelen yüzlerce bildirim sunucuyu kilitlemez).
 * Aynı bildirim tekrar gelirse veritabanı hiç açılmadan geçilir.
 */

type Job = { merchant_oid: string; status: string; total_amount: string; payment_amount: string; failed_reason_msg: string };

const g = globalThis as any;
if (!g.__bkdPaytrDone) g.__bkdPaytrDone = new Set<string>(); // işlenmiş "sipariş|durum"
if (!g.__bkdPaytrQueue) g.__bkdPaytrQueue = [] as Job[];
const done: Set<string> = g.__bkdPaytrDone;
const queue: Job[] = g.__bkdPaytrQueue;

function processJob(job: Job) {
  const db = dbRepo.read();
  const norm = (v: any) => String(v ?? '').replace(/[^0-9A-Za-z]/g, '');
  const order =
    db.orders.find((o: any) => String(o.order_number) === job.merchant_oid) ||
    db.orders.find((o: any) => norm(o.order_number) === norm(job.merchant_oid));
  if (!order) {
    console.warn(`[PayTR] bildirim geldi ama sipariş bulunamadı: ${job.merchant_oid} (${job.status})`);
    return;
  }
  if (order.payment_status === 'paid') return; // zaten ödendi
  if (job.status !== 'success' && Number(order.abandoned_card) === 1) return; // zaten iptal edildi

  const paidKurus = Number(job.payment_amount || job.total_amount);
  const amountOk = paidKurus + 1 >= Math.round(Number(order.grand_total) * 100);
  let changed = false;

  if (job.status === 'success' && !amountOk) {
    order.payment_status = 'failed';
    order.awaiting_payment = 0; // para çekildiği için yönetici görsün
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
    changed = true;
  } else if (job.status === 'success') {
    changed = markCardOrderPaid(db, order, `PayTR ile ödeme başarıyla tamamlandı. Tutar: ${(Number(job.total_amount) / 100).toFixed(2)} TL`);
  } else {
    changed = abandonCardOrder(db, order, `PayTR ödemesi tamamlanmadı: ${job.failed_reason_msg || 'müşteri vazgeçti veya kart reddedildi'}`);
  }

  if (!changed) return;
  dbRepo.write(db);

  if (order.payment_status === 'paid') {
    const items = (db.order_items || []).filter((i: any) => i.order_id === order.id);
    sendOrderConfirmationEmails(order, items);
    onOrderCreated(order, order.analytics_sid);
  }
}

function drain() {
  if (g.__bkdPaytrDraining) return;
  g.__bkdPaytrDraining = true;
  setImmediate(() => {
    try {
      while (queue.length) {
        const job = queue.shift() as Job;
        const key = `${job.merchant_oid}|${job.status}`;
        if (done.has(key)) continue;
        try {
          processJob(job);
          done.add(key);
        } catch (e) {
          console.error('[PayTR] bildirim işlenemedi', job.merchant_oid, e);
        }
      }
    } finally {
      g.__bkdPaytrDraining = false;
      if (queue.length) drain();
    }
  });
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const merchant_oid = String(formData.get('merchant_oid') || '');
    const status = String(formData.get('status') || '');
    const total_amount = String(formData.get('total_amount') || '');
    const hash = String(formData.get('hash') || '');

    if (!merchant_oid || !status || !total_amount || !hash) {
      return new Response('PAYTR notification failed: missing parameters', { status: 400 });
    }
    if (!verifyPayTRCallback({ merchant_oid, status, total_amount, hash })) {
      console.error(`PayTR HMAC Verification failed for order ${merchant_oid}`);
      return new Response('PAYTR notification failed: bad hash', { status: 400 });
    }

    const key = `${merchant_oid}|${status}`;
    if (!done.has(key) && !queue.some((j) => j.merchant_oid === merchant_oid && j.status === status)) {
      queue.push({
        merchant_oid,
        status,
        total_amount,
        payment_amount: String(formData.get('payment_amount') || ''),
        failed_reason_msg: String(formData.get('failed_reason_msg') || ''),
      });
      drain();
    }

    // PayTR düz "OK" bekler
    return new Response('OK', { status: 200, headers: { 'Content-Type': 'text/plain' } });
  } catch (error: any) {
    console.error('PayTR callback error:', error);
    return new Response('PAYTR notification failed: server error', { status: 500 });
  }
}
