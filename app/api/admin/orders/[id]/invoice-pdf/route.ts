import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { buildInvoiceLines, buildInvoicePayloadFromOrder } from '@/lib/services/invoice';

/**
 * Fatura görüntüleme.
 *  - Park Bulut'ta gerçekten kesilmiş fatura varsa (invoice_url) oraya yönlendirir.
 *  - Yoksa Park Bulut e-Arşiv faturasıyla aynı düzende bir ÖNİZLEME gösterir (resmi fatura değildir).
 */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;

  const db: any = dbRepo.read();
  const order = db.orders?.find((o: any) => o.id === params.id || o.order_number === params.id);
  if (!order) return new Response('Sipariş bulunamadı.', { status: 404 });

  const realUrl = String(order.invoice_url || '');
  const isReal = order.invoice_status === 'created' && realUrl.startsWith('http') && !String(order.invoice_uuid || '').startsWith('uuid-');
  if (isReal) return NextResponse.redirect(realUrl);

  const items = db.order_items?.filter((i: any) => i.order_id === order.id) || [];
  const payload = buildInvoicePayloadFromOrder(order, items);
  const calc = buildInvoiceLines(payload);
  const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const tl = (n: number, d = 2) => `${Number(n || 0).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d })} TL`;
  const qty = (n: number) => Number(n || 0).toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

  const rows = calc.lines
    .map(
      (l, i) => `<tr><td>${i + 1}</td><td class="l">${esc(l.name)}</td><td>${qty(l.quantity)} ${esc(l.unit)}</td><td>${tl(l.unitPriceExVat, 4)}</td><td>%${l.vatRate.toFixed(2).replace('.', ',')}</td><td>${tl(l.vatAmount)}</td><td>${tl(l.totalExVat)}</td></tr>`
    )
    .join('');

  const html = `<!DOCTYPE html><html lang="tr"><head><meta charset="UTF-8"><title>Fatura Önizleme - ${esc(order.order_number)}</title>
<style>
*{box-sizing:border-box;font-family:Verdana,Arial,sans-serif}
body{margin:0;padding:20px;background:#f1f5f9;color:#111}
.page{max-width:820px;margin:0 auto;background:#fff;padding:0 0 18px;border:1px solid #ddd;position:relative}
.bar{height:16px;background:#14b1e7;border-radius:8px 8px 0 0}
.wm{position:absolute;top:38%;left:0;right:0;text-align:center;font-size:56px;font-weight:900;color:rgba(220,38,38,.12);transform:rotate(-18deg);pointer-events:none}
.warn{margin:12px 16px;padding:8px 10px;border:1px solid #f59e0b;background:#fffbeb;color:#92400e;font-size:12px;font-weight:bold}
.top{display:flex;justify-content:space-between;padding:8px 16px;font-size:12px;line-height:1.45}
h4{margin:10px 0 2px;font-size:12px}
.meta{border:1px solid #333;font-size:12px;border-collapse:collapse;margin-top:110px}
.meta td{padding:2px 8px}
table.items{width:calc(100% - 32px);margin:10px 16px;border-collapse:collapse;font-size:12px}
table.items th,table.items td{border:1px solid #333;padding:2px 6px;text-align:center}
table.items td.l{text-align:left}
table.tot{margin:0 16px 0 auto;border-collapse:collapse;font-size:12px}
table.tot td{border:1px solid #333;padding:2px 6px;text-align:right}
.notes{margin:14px 16px 0;border:1px solid #333;padding:6px 8px;font-size:12px}
@media print{body{background:#fff;padding:0}.page{border:0}}
</style></head><body><div class="page"><div class="bar"></div><div class="wm">ÖNİZLEME</div>
<div class="warn">Bu bir ÖNİZLEMEDİR, resmi fatura değildir. Resmi e-Arşiv / e-Fatura Park Bulut üzerinden kesilir; fatura numarası ve ETTN orada oluşur.</div>
<div class="top"><div>
<h4>DÜZENLEYEN</h4>FRK BURSAKUMAŞDÜNYASI TEKSTİL SANAYİ VE TİCARET LİMİTED ŞİRKETİ<br>ANADOLU MAH 2.KANARYA SK NO:14 İÇ KAPI NO:2<br>YILDIRIM/ BURSA<br>Tel: 5423939816<br>Vergi Dairesi: YILDIRIM<br>VKN: 3881893080
<h4>SAYIN</h4>${esc(payload.isCorporate ? payload.companyName : payload.customerName)}<br>${esc(payload.address)}<br>E-Posta: ${esc(payload.customerEmail)}<br>Tel: ${esc(payload.customerPhone)}<br>${
    payload.isCorporate ? `Vergi Dairesi: ${esc(payload.taxOffice)}<br>VKN: ${esc(payload.taxNumber)}` : `TCKN: ${esc(payload.taxNumber || '11111111111')}`
  }
</div><div><table class="meta">
<tr><td>Senaryo:</td><td>${payload.isCorporate ? 'TICARIFATURA' : 'EARSIVFATURA'}</td></tr>
<tr><td>Fatura Tipi:</td><td>SATIS</td></tr>
<tr><td>Fatura No:</td><td>(Park Bulut verir)</td></tr>
<tr><td>Sipariş No:</td><td>${esc(order.order_number)}</td></tr>
<tr><td>Sipariş Tarihi:</td><td>${new Date(order.created_at).toLocaleDateString('tr-TR')}</td></tr>
</table></div></div>
<table class="items"><tr><th>Sıra</th><th>Mal / Hizmet</th><th>Miktar</th><th>Birim Fiyat</th><th>KDV Oranı</th><th>KDV Tutarı</th><th>Mal Hizmet Tutarı</th></tr>${rows}</table>
<table class="tot">
<tr><td>Mal Hizmet Toplam Tutarı</td><td>${tl(calc.totalExVat)}</td></tr>
${calc.discount > 0 ? `<tr><td>İndirim</td><td>${tl(calc.discount)}</td></tr>` : ''}
<tr><td>Hesaplanan KDV(%${calc.vatRate})</td><td>${tl(calc.totalVat)}</td></tr>
<tr><td>Vergiler Dahil Toplam Tutar</td><td>${tl(calc.totalExVat + calc.totalVat)}</td></tr>
<tr><td><b>Ödenecek Tutar</b></td><td><b>${tl(calc.payable)}</b></td></tr>
</table>
<div class="notes">Not: Web Adresi: https://www.bursakumasdunyasi.com · Ödeme: ${esc(payload.paymentMethod || '')} · Sipariş Ref: ${esc(order.order_number)}</div>
</div></body></html>`;

  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
