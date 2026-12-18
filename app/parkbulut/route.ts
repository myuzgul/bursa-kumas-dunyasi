import crypto from 'crypto';
import { dbRepo } from '@/lib/db/repo';
import { getInvoiceSettings, buildInvoicePayloadFromOrder } from '@/lib/services/invoice';
import { isHiddenCardOrder } from '@/lib/utils/orderFlags';

export const dynamic = 'force-dynamic';

/**
 * Park Bulut (Ticari Bulut) sipariş aktarımı.
 * Park Bulut bu adresi çağırıp siparişleri XML olarak çeker; faturalar Park Bulut'ta kesilir.
 *   GET /parkbulut?baslangicTarihi=29/06/2025&bitisTarihi=01/07/2025&apikey=XXXX
 *
 * Gönderilen siparişler: yeni sitede verilmiş (WooCommerce'ten aktarılanlar hariç; onlar zaten Park Bulut'ta),
 * iptal/iade olmamış ve ödemesi alınmış ya da onaylanmış (veya kargoya verilmiş) siparişler.
 */

const CANCELLED = new Set(['Iptal_Edildi', 'Iade_Edildi', 'Iptal', 'Iade']);
const SHIPPED = new Set(['Kargoya_Verildi', 'Teslim_Edildi']);

const esc = (v: any) =>
  String(v ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const num = (n: number) => String(Math.round(n * 100) / 100);

/** "29/06/2025" veya "2025-06-29" → Türkiye saatiyle o günün başlangıcı (ms) */
function parseDay(v: string | null): number | null {
  if (!v) return null;
  let d: string | null = null;
  let m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(v.trim());
  if (m) d = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (m) d = v.trim();
  if (!d) return null;
  const t = Date.parse(`${d}T00:00:00+03:00`);
  return Number.isFinite(t) ? t : null;
}

function orderTime(o: any): number {
  const s = String(o?.created_at || '');
  if (!s) return 0;
  const hasTz = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(s);
  const t = Date.parse(hasTz ? s : `${s.replace(' ', 'T')}+03:00`);
  return Number.isFinite(t) ? t : 0;
}

const utcStamp = (ms: number) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19);

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** Fatura satırları: KDV dahil satır tutarları; toplam, siparişin ödenen tutarına eşitlenir */
function buildLines(order: any, items: any[]) {
  const lines = items.map((it: any) => ({
    name: (it.product_name || 'Kumaş') + (it.variant_title ? ` (${it.variant_title})` : ''),
    qty: Number(it.meter_quantity) || 1,
    total: Number(it.total_price) || 0,
  }));
  const ship = Number(order.shipping_total) || 0;
  const tcFee = Number(order.transparent_cargo) === 1 ? Number(order.transparent_cargo_fee) || 0 : 0;
  const target = Number(order.grand_total) || 0;
  const itemsSum = lines.reduce((t, l) => t + l.total, 0);
  const diff = Math.round((target - itemsSum - ship - tcFee) * 100) / 100;

  if (diff < -0.009 && itemsSum > 0) {
    // İndirim (kupon / sepette indirim / ödeme indirimi): ürün satırlarına oranla dağıtılır
    let left = Math.round(-diff * 100) / 100;
    lines.forEach((l, i) => {
      const cut = i === lines.length - 1 ? left : Math.round(((-diff * l.total) / itemsSum) * 100) / 100;
      l.total = Math.max(0, Math.round((l.total - cut) * 100) / 100);
      left = Math.round((left - cut) * 100) / 100;
    });
  }
  if (ship > 0) lines.push({ name: 'Kargo Ücreti', qty: 1, total: ship });
  if (tcFee > 0) lines.push({ name: 'Şeffaf Kargo', qty: 1, total: tcFee });
  if (diff > 0.009) lines.push({ name: 'Hizmet Bedeli', qty: 1, total: diff }); // ör. kapıda ödeme bedeli
  return lines;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const sp = url.searchParams;
  const settings = getInvoiceSettings();
  const key = sp.get('apikey') || sp.get('apiKey') || sp.get('ApiKey') || '';

  if (!settings.parkbulut_api_key || !key || !safeEqual(key, settings.parkbulut_api_key)) {
    return new Response('<Hata>Gecersiz apikey</Hata>', { status: 401, headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  }
  if (!settings.is_active) {
    return new Response('<Siparisler></Siparisler>', { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
  }

  const start = parseDay(sp.get('baslangicTarihi'));
  const endDay = parseDay(sp.get('bitisTarihi'));
  if (start === null || endDay === null) {
    return new Response('<Hata>Tarih formati gun/ay/yil olmali (29/06/2025)</Hata>', {
      status: 400,
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }
  const end = endDay + 24 * 3600 * 1000; // bitiş günü dahil
  if (end - start > 93 * 24 * 3600 * 1000) {
    return new Response('<Hata>En fazla 3 aylik aralik sorgulanabilir</Hata>', {
      status: 400,
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    });
  }

  const db: any = dbRepo.read();
  const itemsByOrder = new Map<string, any[]>();
  for (const it of db.order_items || []) {
    const arr = itemsByOrder.get(it.order_id);
    if (arr) arr.push(it);
    else itemsByOrder.set(it.order_id, [it]);
  }

  const out: string[] = [];
  const orders = (db.orders || [])
    .filter((o: any) => {
      if (o.wc_id) return false; // WooCommerce döneminin siparişleri zaten Park Bulut'ta
      if (isHiddenCardOrder(o) || CANCELLED.has(o.status)) return false;
      const t = orderTime(o);
      if (t < start || t >= end) return false;
      return o.payment_status === 'paid' || Number(o.payment_confirmed) === 1 || SHIPPED.has(o.status);
    })
    .sort((a: any, b: any) => orderTime(a) - orderTime(b));

  for (const o of orders) {
    const items = itemsByOrder.get(o.id) || [];
    const p = buildInvoicePayloadFromOrder(o, items);
    const tc = !p.isCorporate ? String(p.taxNumber || '').replace(/\D/g, '') : '';
    const lines = buildLines(o, items);
    out.push(`  <Siparis>
    <Siparis_Id>${esc(o.order_number)}</Siparis_Id>
    <Olusturma_Tarihi_UTC>${utcStamp(orderTime(o))}</Olusturma_Tarihi_UTC>
    <FaturaBilgileri>
      <Isim_Soyisim>${esc(p.isCorporate ? p.companyName : p.customerName)}</Isim_Soyisim>
      <E_Posta>${esc(p.customerEmail)}</E_Posta>
      <Telefon_Numarasi>${esc(String(p.customerPhone || '').replace(/[^\d+]/g, ''))}</Telefon_Numarasi>
      <Adres>${esc(p.address)}</Adres>
      <Sehir>${esc(p.city)}</Sehir>
      <Ilce>${esc(p.district)}</Ilce>
      <Posta_Kodu/>
      <Fatura_TC>${esc(tc.length === 11 ? tc : p.isCorporate ? '' : '11111111111')}</Fatura_TC>
      <Vergi_Numarasi>${esc(p.isCorporate ? p.taxNumber : '')}</Vergi_Numarasi>
      <Vergi_Dairesi>${esc(p.isCorporate ? p.taxOffice : '')}</Vergi_Dairesi>
    </FaturaBilgileri>
    <Urunler>
${lines
  .map(
    (l) => `      <Urun>
        <Urun_Adi>${esc(l.name)}</Urun_Adi>
        <Fiyat_Kdv_Dahil>${num(l.total)}</Fiyat_Kdv_Dahil>
        <Kdv_Yuzde>${settings.default_vat_rate}</Kdv_Yuzde>
        <Miktar>${num(l.qty)}</Miktar>
      </Urun>`
  )
  .join('\n')}
    </Urunler>
  </Siparis>`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<Siparisler>\n${out.join('\n')}\n</Siparisler>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'no-store' } });
}
