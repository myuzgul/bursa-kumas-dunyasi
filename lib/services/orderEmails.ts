/**
 * Sipariş e-postaları: müşteriye sipariş onayı / kargo bilgisi, mağazaya yeni sipariş bildirimi.
 * E-posta servisi ayarlı değilse sessizce atlanır; sipariş akışını asla durdurmaz.
 */
import { sendEmailNotification, emailLayout } from './notifications';
import { getPaymentSettings } from './paymentSettings';

const SITE = 'https://bursakumasdunyasi.com';
const tl = (n: any) => `${Number(n || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
const esc = (s: any) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

const PAYMENT_LABEL: Record<string, string> = {
  paytr: 'Kredi / Banka Kartı',
  bank_transfer: 'Havale / EFT',
  cash_on_delivery: 'Kapıda Nakit Ödeme',
  card_on_delivery: 'Kapıda Kartla Ödeme',
};

function itemsTable(items: any[]) {
  const rows = (items || [])
    .map(
      (i) => `<tr>
  <td style="padding:8px 0;border-bottom:1px solid #eee;font-size:13px">${esc(i.product_name)}${i.variant_title ? ` <span style="color:#64748b">(${esc(i.variant_title)})</span>` : ''}</td>
  <td style="padding:8px 0;border-bottom:1px solid #eee;font-size:13px;text-align:center;white-space:nowrap">${Number(i.meter_quantity || 0)} m</td>
  <td style="padding:8px 0;border-bottom:1px solid #eee;font-size:13px;text-align:right;white-space:nowrap">${tl(i.total_price)}</td>
</tr>`
    )
    .join('');
  return `<table width="100%" cellpadding="0" cellspacing="0" style="margin:12px 0">${rows}</table>`;
}

function bankHtml() {
  try {
    const s: any = getPaymentSettings();
    const accounts = (s?.bank_transfer?.accounts || []).filter((a: any) => a.is_active !== 0);
    if (!accounts.length) return '';
    return accounts
      .map(
        (a: any) =>
          `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:10px;margin:6px 0;font-size:13px">
<b>${esc(a.bank_name)}</b><br>${esc(a.account_holder)}<br><span style="font-family:monospace;font-size:14px;color:#1e3a8a"><b>${esc(a.iban)}</b></span></div>`
      )
      .join('');
  } catch {
    return '';
  }
}

export function sendOrderConfirmationEmails(order: any, items: any[]) {
  try {
    const no = order.order_number;
    const method = PAYMENT_LABEL[order.payment_method] || order.payment_method || '';
    const isHavale = order.payment_method === 'bank_transfer';
    const totals = `<table width="100%" style="font-size:13px">
<tr><td>Kargo</td><td style="text-align:right">${Number(order.shipping_total) > 0 ? tl(order.shipping_total) : 'Ücretsiz'}</td></tr>
${Number(order.transparent_cargo) === 1 ? `<tr><td>Şeffaf Kargo</td><td style="text-align:right">${Number(order.transparent_cargo_fee) > 0 ? tl(order.transparent_cargo_fee) : 'Ücretsiz'}</td></tr>` : ''}
<tr><td><b>Toplam</b></td><td style="text-align:right"><b>${tl(order.grand_total)}</b></td></tr>
<tr><td>Ödeme</td><td style="text-align:right">${esc(method)}</td></tr></table>`;
    const havale = isHavale
      ? `<p style="font-size:14px;margin-top:16px"><b>${tl(order.grand_total)}</b> tutarındaki ödemenizi aşağıdaki hesaba gönderiniz. Açıklama kısmına <b>${esc(no)}</b> yazınız.</p>${bankHtml()}`
      : '';
    const html = emailLayout(
      `Siparişiniz alındı (#${no})`,
      `<p style="font-size:14px;line-height:1.6">Sayın ${esc(order.customer_name)}, siparişiniz için teşekkür ederiz. Kumaşlarınız özenle kesilip en kısa sürede kargoya verilecektir.</p>
${itemsTable(items)}${totals}${havale}
<p style="font-size:13px;margin-top:18px">Siparişinizi <a href="${SITE}/siparis-takip" style="color:#7a1430">Sipariş Takip</a> sayfasından <b>${esc(no)}</b> numarasıyla takip edebilirsiniz.</p>`
    );
    const text = `Sayın ${order.customer_name}, #${no} numaralı siparişiniz alındı. Toplam: ${tl(order.grand_total)}. Ödeme: ${method}. Takip: ${SITE}/siparis-takip`;

    // E-posta isteğe bağlı (kapıda ödeme / havale): adres yoksa müşteriye e-posta gönderilmez
    if (order.customer_email) sendEmailNotification({
      recipientEmail: order.customer_email,
      recipientName: order.customer_name,
      subject: `Siparişiniz alındı (#${no}) - Bursa Kumaş Dünyası`,
      templateType: 'ORDER_CONFIRMATION',
      bodyText: text,
      bodyHtml: html,
    }).catch(() => {});

    // Mağazaya yeni sipariş bildirimi
    const shopMail = process.env.ORDER_NOTIFY_EMAIL || process.env.SMTP_USER;
    if (shopMail) {
      const addr = order.shipping_address || {};
      sendEmailNotification({
        recipientEmail: shopMail,
        subject: `🧵 Yeni sipariş #${no} - ${tl(order.grand_total)} (${method})`,
        templateType: 'ADMIN_ALERT',
        bodyText: `Yeni sipariş #${no} - ${order.customer_name} - ${tl(order.grand_total)}`,
        bodyHtml: emailLayout(
          `Yeni sipariş #${no}`,
          `<p style="font-size:14px"><b>${esc(order.customer_name)}</b> · ${esc(order.customer_phone)}<br>${esc(addr.district || '')} / ${esc(addr.city || '')}<br>Ödeme: ${esc(method)} · Kargo: ${esc(order.carrier_name || '')}</p>
${itemsTable(items)}${totals}
<p><a href="${SITE}/admin/siparisler/${encodeURIComponent(order.id)}" style="color:#7a1430">Siparişi panelde aç</a></p>`
        ),
      }).catch(() => {});
    }
  } catch (e) {
    console.error('[e-posta] sipariş e-postası hazırlanamadı', e);
  }
}

export function sendOrderShippedEmail(order: any) {
  try {
    const no = order.order_number;
    const track = order.tracking_url || '';
    const code = order.tracking_number || order.carrier_tracking_code || '';
    if (!order.customer_email) return;
    sendEmailNotification({
      recipientEmail: order.customer_email,
      recipientName: order.customer_name,
      subject: `Siparişiniz kargoya verildi (#${no}) - Bursa Kumaş Dünyası`,
      templateType: 'ORDER_SHIPPED',
      bodyText: `#${no} numaralı siparişiniz ${order.carrier_name || 'kargo'} ile gönderildi. Takip: ${track || code}`,
      bodyHtml: emailLayout(
        `Siparişiniz kargoda (#${no})`,
        `<p style="font-size:14px;line-height:1.6">Sayın ${esc(order.customer_name)}, siparişiniz <b>${esc(order.carrier_name || 'kargo')}</b> ile yola çıktı.</p>
${code ? `<p style="font-size:14px">Takip numarası: <b>${esc(code)}</b></p>` : ''}
${track ? `<p><a href="${esc(track)}" style="display:inline-block;background:#7a1430;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Kargomu Takip Et</a></p>` : ''}`
      ),
    }).catch(() => {});
  } catch {}
}
