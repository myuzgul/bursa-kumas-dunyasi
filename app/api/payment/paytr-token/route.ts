import { NextRequest, NextResponse } from 'next/server';
import { generatePayTRToken, getPayTRConfig } from '@/lib/services/paytr';
import { readDb } from '@/lib/db/repo';

export async function POST(request: NextRequest) {
  try {
    const config = getPayTRConfig();
    if (!config.isActive) {
      return NextResponse.json(
        { success: false, message: 'PayTR ile ödeme yöntemi şu an devre dışıdır.' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { orderNumber, basket } = body;

    if (!orderNumber) {
      return NextResponse.json({ success: false, message: 'Eksik ödeme parametreleri.' }, { status: 400 });
    }

    // Tutar ve müşteri bilgileri TARAYICIDAN DEĞİL, kayıtlı siparişten alınır (tutar değiştirilemez)
    const db = readDb();
    const order = (db.orders || []).find((o: any) => o.order_number === String(orderNumber));
    if (!order || order.payment_method !== 'paytr') {
      return NextResponse.json({ success: false, message: 'Sipariş bulunamadı.' }, { status: 404 });
    }
    if (order.payment_status === 'paid') {
      return NextResponse.json({ success: false, message: 'Bu siparişin ödemesi zaten alınmış.' }, { status: 400 });
    }
    const paymentAmountTL = Number(order.grand_total);
    const email = order.customer_email;
    const userName = order.customer_name;
    const addr = order.shipping_address;
    const userAddress =
      typeof addr === 'object' && addr
        ? [addr.addressLine || addr.address_line, addr.district, addr.city].filter(Boolean).join(' ')
        : String(addr || '');
    const userPhone = order.customer_phone;
    if (!(paymentAmountTL > 0) || !email) {
      return NextResponse.json({ success: false, message: 'Sipariş bilgileri eksik.' }, { status: 400 });
    }

    // Determine client IP
    const forwardedFor = request.headers.get('x-forwarded-for');
    const userIp = forwardedFor ? forwardedFor.split(',')[0].trim() : '127.0.0.1';

    const result = await generatePayTRToken({
      orderNumber,
      email,
      paymentAmountTL: Number(paymentAmountTL),
      userName,
      userAddress: userAddress || 'Adres belirtilmedi',
      userPhone: userPhone || '05555555555',
      userIp,
      basket: (() => {
        // Tarayıcıdan gelen sepet yalnızca toplamı sipariş tutarını tutuyorsa kullanılır
        const fallback: Array<[string, string, number]> = [[`Kumaş Siparişi #${order.order_number}`, paymentAmountTL.toFixed(2), 1]];
        if (!Array.isArray(basket) || basket.length === 0 || basket.length > 100) return fallback;
        const sum = basket.reduce((t: number, b: any) => t + Number(b?.[1] || 0) * Number(b?.[2] || 1), 0);
        if (Math.abs(sum - paymentAmountTL) > 1) return fallback;
        return basket.map((b: any) => [String(b[0]).slice(0, 120), Number(b[1]).toFixed(2), Number(b[2]) || 1]) as Array<[string, string, number]>;
      })(),
    });

    return NextResponse.json({
      success: true,
      token: result.token,
      iframeUrl: result.iframeUrl,
      isTest: config.isTest,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
