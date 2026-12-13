import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawQuery = searchParams.get('order') || '';
  const cleanQuery = rawQuery.replace(/#/g, '').trim().toUpperCase();

  if (!cleanQuery) {
    return NextResponse.json({ message: 'Sipariş numarası gereklidir.' }, { status: 400 });
  }

  const db = dbRepo.read();
  const order = db.orders?.find((o: any) => {
    const oNum = String(o.order_number || '').trim().toUpperCase();
    const oId = String(o.id || '').trim().toUpperCase();
    return oNum === cleanQuery || oId === cleanQuery;
  });

  if (!order) {
    return NextResponse.json({ message: 'Belirtilen numaraya ait sipariş bulunamadı.' }, { status: 404 });
  }

  const items = (db.order_items?.filter((i: any) => i.order_id === order.id) || []).map((i: any) => ({
    id: i.id,
    product_name: i.product_name,
    variant_title: i.variant_title,
    meter_quantity: i.meter_quantity,
    total_price: i.total_price,
    product_image: i.product_image,
  }));
  const history = (db.order_status_history?.filter((h: any) => h.order_id === order.id) || []).map((h: any) => ({
    new_status: h.new_status,
    created_at: h.created_at,
  }));

  // Kişisel veriler (KVKK): sipariş numarasını bilen herkes açabildiği için ad, telefon ve adres maskelenir
  const maskName = (n: any) =>
    String(n || '')
      .trim()
      .split(/\s+/)
      .map((w, i) => (i === 0 ? w : `${w.charAt(0)}.`))
      .join(' ');
  const digits = String(order.customer_phone || '').replace(/\D/g, '');
  const maskPhone = digits.length >= 4 ? `*** *** ${digits.slice(-4, -2)} ${digits.slice(-2)}` : '';
  const addr = order.shipping_address;
  const district = typeof addr === 'object' && addr ? addr.district || '' : '';
  const city = typeof addr === 'object' && addr ? addr.city || '' : order.shipping_city || '';

  return NextResponse.json(
    {
      order: {
        order_number: order.order_number,
        status: order.status,
        payment_status: order.payment_status,
        created_at: order.created_at,
        grand_total: order.grand_total,
        customer_name: maskName(order.customer_name),
        customer_phone: maskPhone,
        shipping_address: [district, city].filter(Boolean).join(' / '),
        order_notes: order.order_notes || '',
        carrier_name: order.carrier_name || '',
        carrier_tracking_code: order.carrier_tracking_code || '',
        tracking_number: order.tracking_number || '',
        tracking_url: order.tracking_url || '',
      },
      items,
      history,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
