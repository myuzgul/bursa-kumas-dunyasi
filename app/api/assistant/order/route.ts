import { NextResponse } from 'next/server';
import { processCheckoutOrder } from '@/lib/services/orderWorkflow';
import { assistantEnabledFor } from '@/lib/services/assistant/access';
import { clientIp, hashIp, loadOwnedConversation, rateAllow, saveConversation } from '@/lib/services/assistant/store';
import { bankAccounts, CHAT_PAYMENT_METHODS } from '@/lib/services/assistant/catalogTools';

export const dynamic = 'force-dynamic';

const DRAFT_TTL = 2 * 3600 * 1000;

/**
 * Müşteri sohbetteki "Siparişi Onayla" butonuna bastığında çağrılır.
 * POST { conversation_id, secret, draft_id } → { order_number, grand_total, payment_method, bank_accounts? }
 */
export async function POST(req: Request) {
  if (!(await assistantEnabledFor(req))) {
    return NextResponse.json({ message: 'Kumaş Danışmanı şu an kapalı.' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const conv = loadOwnedConversation(body.conversation_id, body.secret);
  if (!conv) return NextResponse.json({ message: 'Sohbet bulunamadı. Lütfen sayfayı yenileyip tekrar deneyin.' }, { status: 404 });

  const draftId = String(body.draft_id || '');
  const draft = conv.drafts?.[draftId];
  if (!draft) {
    const done = conv.orders.find((o: any) => o.draft_id === draftId);
    if (done) {
      return NextResponse.json({
        order_number: done.order_number,
        grand_total: done.grand_total,
        payment_method: done.payment_method,
        bank_accounts: done.payment_method === 'bank_transfer' ? bankAccounts() : undefined,
        already: true,
      });
    }
    return NextResponse.json({ message: 'Bu sipariş özeti artık geçerli değil. Lütfen Kumaş Danışmanı\'ndan yeni bir özet isteyin.' }, { status: 410 });
  }
  if (Date.now() - Number(draft.created_at || 0) > DRAFT_TTL) {
    delete conv.drafts[draftId];
    saveConversation(conv);
    return NextResponse.json({ message: 'Sipariş özetinin süresi doldu. Lütfen Kumaş Danışmanı\'ndan yeni bir özet isteyin.' }, { status: 410 });
  }

  // Kötüye kullanıma karşı: aynı bağlantı / telefon için sınır
  const ipHash = hashIp(clientIp(req));
  const phone = String(draft.customer?.phone || '').replace(/\D/g, '');
  if (!rateAllow(`o:${ipHash}`, 3, 3600 * 1000) || !rateAllow(`op:${phone}`, 3, 24 * 3600 * 1000)) {
    return NextResponse.json(
      { message: 'Kısa sürede çok sayıda sipariş denemesi yapıldı. Lütfen bizimle 0 (542) 393 98 16 numarasından iletişime geçin.' },
      { status: 429 }
    );
  }

  try {
    const result: any = await processCheckoutOrder({
      customer: {
        fullName: draft.customer.fullName,
        email: draft.customer.email || '',
        phone: draft.customer.phone,
        city: draft.customer.city,
        district: draft.customer.district,
        addressLine: draft.customer.addressLine,
        orderNotes: draft.customer.orderNotes || '',
      },
      items: draft.items,
      paymentMethod: draft.payment_method,
      shippingCarrier: draft.carrier_key,
      source: 'kumas_danismani',
    } as any);

    const order = result.order;
    delete conv.drafts[draftId];
    conv.orders.push({
      order_id: order.id,
      order_number: order.order_number,
      grand_total: Number(order.grand_total) || 0,
      payment_method: order.payment_method,
      at: new Date().toISOString(),
      draft_id: draftId,
    } as any);
    const label = CHAT_PAYMENT_METHODS[order.payment_method] || order.payment_method;
    conv.pending_notes.push(
      `Müşteri sipariş özetini onayladı ve sipariş oluşturuldu: #${order.order_number}, toplam ${order.grand_total} TL, ödeme: ${label}.${
        order.payment_method === 'bank_transfer' ? ' IBAN bilgileri ekranda gösterildi; açıklamaya sipariş numarası yazılmalı.' : ''
      }`
    );
    conv.messages.push({
      role: 'assistant',
      text: `Siparişiniz oluşturuldu: #${order.order_number}`,
      blocks: [{ type: 'order_created', id: `b-${Date.now().toString(36)}`, order_number: order.order_number, grand_total: order.grand_total, payment_method: order.payment_method }],
      at: new Date().toISOString(),
    });
    saveConversation(conv);

    return NextResponse.json({
      order_number: order.order_number,
      grand_total: Number(order.grand_total) || 0,
      payment_method: order.payment_method,
      payment_label: label,
      bank_accounts: order.payment_method === 'bank_transfer' ? bankAccounts() : undefined,
    });
  } catch (e: any) {
    return NextResponse.json({ message: e?.message || 'Sipariş oluşturulamadı.' }, { status: 400 });
  }
}
