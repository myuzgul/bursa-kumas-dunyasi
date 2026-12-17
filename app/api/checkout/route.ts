import { NextResponse } from 'next/server';
import { processCheckoutOrder } from '@/lib/services/orderWorkflow';
import { getAuthenticatedUser } from '@/lib/auth';
import { generatePayTRToken, getPayTRConfig } from '@/lib/services/paytr';

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Üyelik bazlı kupon/kampanya kontrolleri için kimlik yalnızca oturum çerezinden alınır
    delete body.promoUserId;
    delete body.source; // sipariş kanalı yalnızca sunucuda belirlenir
    const auth = await getAuthenticatedUser(req).catch(() => null);
    if (auth && auth.role === 'customer' && auth.user?.id) {
      body.promoUserId = auth.user.id;
    }

    const result: any = await processCheckoutOrder(body);

    // Kartla ödeme: PayTR ödeme sayfası aynı istekte hazırlanır (ikinci bekleme olmaz).
    // Hazırlanamazsa tarayıcı eski yoldan (/api/payment/paytr-token) tekrar dener.
    const order = result?.order;
    if (order && order.payment_method === 'paytr') {
      try {
        const cfg = getPayTRConfig();
        if (cfg.isActive) {
          const addr = order.shipping_address || {};
          const userIp = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || '127.0.0.1';
          const amount = Number(order.grand_total);
          const lines = (result.items || []).map((i: any) => [
            `${String(i.product_name || 'Kumaş').slice(0, 100)}${i.variant_title ? ` (${String(i.variant_title).slice(0, 40)})` : ''}`,
            Number(i.total_price || 0).toFixed(2),
            1,
          ]) as Array<[string, string, number]>;
          const sum = lines.reduce((t, l) => t + Number(l[1]), 0);
          const basket: Array<[string, string, number]> =
            lines.length > 0 && Math.abs(sum - amount) <= 1
              ? lines
              : [[`Kumaş Siparişi #${order.order_number}`, amount.toFixed(2), 1]];
          const pay = await generatePayTRToken({
            orderNumber: order.order_number,
            email: order.customer_email,
            paymentAmountTL: amount,
            userName: order.customer_name,
            userAddress: [addr.addressLine, addr.district, addr.city].filter(Boolean).join(' ') || 'Adres belirtilmedi',
            userPhone: order.customer_phone || '05555555555',
            userIp,
            basket,
          });
          result.paytr = { iframeUrl: pay.iframeUrl };
        }
      } catch (e: any) {
        console.error('[checkout] PayTR ödeme sayfası hazırlanamadı:', e?.message);
      }
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { message: error.message || 'Sipariş işlenirken bir hata oluştu.', code: error.code || null },
      { status: 400 }
    );
  }
}
