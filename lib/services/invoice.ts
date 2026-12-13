import { dbRepo } from '../db/repo';

/**
 * Park Bulut e-Fatura / e-Arşiv entegrasyonu.
 * Fatura numarası, seri, ETTN ve satıcı (düzenleyen) bilgileri Park Bulut tarafında oluşur;
 * sitede yalnızca Park Bulut "Web Site Adı" ve "Api Key" tutulur.
 */

export interface InvoiceSettings {
  is_active: number;
  /** Sipariş "Çıktı Alındı" olunca otomatik fatura (Park Bulut bağlantısı kurulana kadar etkisizdir) */
  is_auto_invoice: number;
  /** Park Bulut > E-Ticaret Entegrasyonu ekranındaki "Web Site Adı" */
  parkbulut_web_site: string;
  /** Park Bulut > E-Ticaret Entegrasyonu ekranındaki "Api Key" (gizli) */
  parkbulut_api_key: string;
  /** Kumaş KDV oranı (%) */
  default_vat_rate: number;
}

export interface CreateInvoicePayload {
  orderId?: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  isCorporate: boolean;
  companyName?: string;
  taxNumber?: string;
  taxOffice?: string;
  address: string;
  city?: string;
  district?: string;
  subtotal: number;
  taxTotal: number;
  grandTotal: number;
  discountTotal?: number;
  shippingTotal?: number;
  paymentMethod?: string;
  items: Array<{
    name: string;
    meter: number;
    unitPrice: number;
    totalPrice: number;
    taxRate?: number;
    sku?: string;
  }>;
}

export interface InvoiceResponse {
  success: boolean;
  invoiceNumber: string;
  invoiceUuid: string;
  invoiceUrl: string;
  pdfUrl?: string;
  status: 'created' | 'failed' | 'pending';
  message: string;
  invoiceType: 'EARSIVFATURA' | 'TICARIFATURA';
  issuedAt: string;
  rawResponse?: any;
}

export const defaultInvoiceSettings: InvoiceSettings = {
  is_active: 1,
  is_auto_invoice: 0,
  parkbulut_web_site: 'www.bursakumasdunyasi.com',
  parkbulut_api_key: '',
  default_vat_rate: 10,
};

export function getInvoiceSettings(): InvoiceSettings {
  const db: any = dbRepo.readCatalog();
  const saved = db.invoice_settings || {};
  return {
    is_active: saved.is_active === 0 ? 0 : 1,
    is_auto_invoice: Number(saved.is_auto_invoice_v2 ?? 0) === 1 ? 1 : 0,
    parkbulut_web_site: String(saved.parkbulut_web_site || defaultInvoiceSettings.parkbulut_web_site),
    parkbulut_api_key: String(saved.parkbulut_api_key || ''),
    default_vat_rate: Number(saved.default_vat_rate) > 0 ? Number(saved.default_vat_rate) : 10,
  };
}

export function saveInvoiceSettings(input: Partial<InvoiceSettings>): InvoiceSettings {
  const db: any = dbRepo.read();
  const cur = db.invoice_settings || {};
  const apiKey = String(input.parkbulut_api_key ?? '').trim();
  db.invoice_settings = {
    ...cur,
    is_active: input.is_active === 0 ? 0 : 1,
    // Eski sürümdeki otomatik fatura ayarı (sahte fatura üretiyordu) yok sayılır; yeni anahtar kullanılır
    is_auto_invoice_v2: input.is_auto_invoice === 1 ? 1 : 0,
    parkbulut_web_site: String(input.parkbulut_web_site ?? cur.parkbulut_web_site ?? defaultInvoiceSettings.parkbulut_web_site).trim(),
    // Boş gönderilirse kayıtlı anahtar korunur
    parkbulut_api_key: apiKey || cur.parkbulut_api_key || '',
    default_vat_rate: Number(input.default_vat_rate) > 0 ? Number(input.default_vat_rate) : Number(cur.default_vat_rate) || 10,
  };
  dbRepo.write(db);
  return getInvoiceSettings();
}

/** Ayarlar ekrana gönderilirken Api Key gizlenir */
export function maskInvoiceSettings(s: InvoiceSettings) {
  return {
    ...s,
    parkbulut_api_key: '',
    has_api_key: s.parkbulut_api_key ? 1 : 0,
    api_key_hint: s.parkbulut_api_key ? `••••${s.parkbulut_api_key.slice(-4)}` : '',
  };
}

/** Park Bulut gerçek bağlantı durumu */
export const PARKBULUT_NOT_READY =
  'Park Bulut fatura bağlantısı henüz kurulmadı. Park Bulut > E-Ticaret Entegrasyonu ekranındaki "Entegrasyon şablonu" dosyası gönderildiğinde bağlantı kurulacak. O zamana kadar faturaları Park Bulut panelinden kesiniz.';

export async function testParkBulutConnection(settings?: Partial<InvoiceSettings>): Promise<{
  success: boolean;
  message: string;
  details?: any;
}> {
  const cfg = { ...getInvoiceSettings(), ...(settings || {}) };
  if (!cfg.parkbulut_api_key) {
    return { success: false, message: 'Park Bulut Api Key girilmemiş.' };
  }
  return { success: false, message: PARKBULUT_NOT_READY };
}

/**
 * Fatura satırları — Park Bulut e-Arşiv faturasıyla aynı yapı:
 * birim fiyat ve tutarlar KDV HARİÇ, KDV ayrı; kargo ücreti ayrı satır.
 */
export function buildInvoiceLines(payload: CreateInvoicePayload, vatRate?: number) {
  const rate = Number(vatRate) > 0 ? Number(vatRate) : getInvoiceSettings().default_vat_rate;
  const k = 1 + rate / 100;
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const r4 = (n: number) => Math.round(n * 10000) / 10000;
  const lines = payload.items.map((it) => {
    const gross = Number(it.totalPrice) || 0;
    const qty = Number(it.meter) || 1;
    const net = r2(gross / k);
    return {
      name: it.name,
      quantity: qty,
      unit: 'Metre',
      unitPriceExVat: r4(gross / k / qty),
      vatRate: rate,
      vatAmount: r2(gross - net),
      totalExVat: net,
      totalIncVat: r2(gross),
    };
  });
  const ship = Number(payload.shippingTotal) || 0;
  if (ship > 0) {
    const net = r2(ship / k);
    lines.push({
      name: 'Kargo Ücreti',
      quantity: 1,
      unit: 'Adet',
      unitPriceExVat: r4(ship / k),
      vatRate: rate,
      vatAmount: r2(ship - net),
      totalExVat: net,
      totalIncVat: r2(ship),
    });
  }
  const totalExVat = r2(lines.reduce((t, l) => t + l.totalExVat, 0));
  const totalVat = r2(lines.reduce((t, l) => t + l.vatAmount, 0));
  const discount = r2(Number(payload.discountTotal) || 0);
  return {
    lines,
    vatRate: rate,
    totalExVat,
    totalVat,
    discount,
    payable: r2(Number(payload.grandTotal) || totalExVat + totalVat - discount),
  };
}

/**
 * Park Bulut'ta fatura keser. Gerçek bağlantı kurulmadan ASLA "kesildi" demez,
 * sipariş üzerinde fatura numarası oluşturmaz.
 */
export async function createParkBulutInvoice(payload: CreateInvoicePayload): Promise<InvoiceResponse> {
  const settings = getInvoiceSettings();
  if (!settings.is_active) throw new Error('Fatura entegrasyonu kapalı (Admin > Fatura Ayarları).');
  if (!settings.parkbulut_api_key) throw new Error('Park Bulut Api Key girilmemiş (Admin > Fatura Ayarları).');
  void payload;
  throw new Error(PARKBULUT_NOT_READY);
}

/**
 * Siparişten fatura bilgisini hazırlar. Fatura adresi (farklı fatura adresi seçildiyse o),
 * kurumsal bilgiler (unvan, vergi no, vergi dairesi) ve sipariş kalemleri buradan alınır.
 * Hem elle "Fatura Kes" hem de otomatik fatura bu fonksiyonu kullanır.
 */
export function buildInvoicePayloadFromOrder(order: any, items: any[]): CreateInvoicePayload {
  const parse = (v: any) => (typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return { addressLine: v }; } })() : v);
  const shipping = parse(order.shipping_address) || {};
  const billing = parse(order.billing_address) || shipping;
  const corp = billing.companyName ? billing : shipping;
  const taxNumber = String(corp.taxNumber || '').replace(/\D/g, '');
  const isCorporate = Boolean(corp.isCorporate || corp.companyName || taxNumber.length === 10);
  return {
    orderId: order.id,
    orderNumber: order.order_number,
    customerName: billing.fullName || order.customer_name,
    customerEmail: order.customer_email,
    customerPhone: billing.phone || order.customer_phone,
    isCorporate,
    companyName: isCorporate ? corp.companyName || billing.fullName || order.customer_name : undefined,
    taxNumber: taxNumber || undefined,
    taxOffice: isCorporate ? corp.taxOffice || '' : undefined,
    address: [billing.addressLine, billing.district && billing.city ? `${billing.district} / ${billing.city}` : billing.city || billing.district]
      .filter(Boolean)
      .join(' '),
    city: billing.city || '',
    district: billing.district || '',
    subtotal: order.subtotal,
    taxTotal: order.tax_total,
    grandTotal: order.grand_total,
    discountTotal: (Number(order.discount_total) || 0) + (Number(order.payment_discount) || 0),
    shippingTotal: order.shipping_total,
    paymentMethod: order.payment_method,
    items: items.map((it: any) => ({
      name: (it.product_name || it.name || 'Kumaş') + (it.variant_title ? ` (${it.variant_title})` : ''),
      meter: Number(it.meter_quantity) || 1,
      unitPrice: Number(it.unit_price) || 0,
      totalPrice: Number(it.total_price) || 0,
      // KDV oranı fatura ayarlarındaki varsayılan orandan alınır (kumaş: %10)
      taxRate: undefined,
      sku: it.product_sku || it.sku || '',
    })),
  };
}
