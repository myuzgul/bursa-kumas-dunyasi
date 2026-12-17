/**
 * Kumaş Danışmanı araçları: ürün arama, ürün ayrıntısı, kargo takibi, sipariş taslağı.
 * Hepsi sitenin kendi verisinden okur; tahmin üretmez.
 */
import { dbRepo } from '@/lib/db/repo';
import { buildCartQuote } from '@/lib/services/cartQuote';
import { getPaymentSettings } from '@/lib/services/paymentSettings';
import { getPublicCarriers } from '@/lib/services/navlungo';
import { matchProvince } from '@/lib/utils/turkeyProvinces';

const SITE = 'https://bursakumasdunyasi.com';

/** Türkçe karakterleri sadeleştirip küçük harfe çevirir (arama için) */
export function fold(v: any): string {
  return String(v ?? '')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const stripHtml = (s: any) =>
  String(s || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const round2 = (n: number) => Math.round(n * 100) / 100;

function isTracked(x: any) {
  return x.track_stock === 1 || (x.stock_meter !== null && x.stock_meter !== undefined && x.track_stock !== 0);
}

function stockInfo(x: any): { in_stock: boolean; stock_meter: number | null } {
  if (!isTracked(x)) return { in_stock: true, stock_meter: null };
  const s = Number(x.stock_meter || 0);
  return { in_stock: s > 0, stock_meter: round2(s) };
}

function productPrice(p: any) {
  const base = Number(p.base_price) || 0;
  const disc = Number(p.discount_price) || 0;
  return disc > 0 && disc < base ? { price: disc, old_price: base } : { price: base || disc, old_price: null };
}

function variantPrice(v: any, p: any) {
  const base = Number(v.price) || 0;
  const disc = Number(v.discount_price) || 0;
  if (disc > 0 && (!base || disc < base)) return { price: disc, old_price: base || null };
  if (base > 0) return { price: base, old_price: null };
  return productPrice(p);
}

function catalog() {
  return dbRepo.readCatalog() as any;
}

function categoryMap(db: any): Map<string, string> {
  return new Map((db.categories || []).map((c: any) => [String(c.id), String(c.name || '')]));
}

function activeVariants(db: any, productId: string) {
  return (db.product_variants || []).filter((v: any) => v.product_id === productId && v.is_active !== 0);
}

/** Model ve arayüz için kısa ürün özeti */
export function productCard(db: any, p: any, variantId?: string | null) {
  const cats = categoryMap(db);
  const vars = activeVariants(db, p.id);
  const v = variantId ? vars.find((x: any) => x.id === variantId) : null;
  const pr = v ? variantPrice(v, p) : productPrice(p);
  const st = v ? stockInfo(v) : vars.length ? { in_stock: vars.some((x: any) => stockInfo(x).in_stock), stock_meter: null } : stockInfo(p);
  return {
    product_id: p.id,
    variant_id: v ? v.id : null,
    name: p.name,
    variant_title: v ? v.title : null,
    slug: p.slug,
    url: `/urun/${p.slug}`,
    image: (v && v.image_url) || p.main_image_url || '',
    sku: (v && v.sku) || p.sku || '',
    category: cats.get(String(p.category_id)) || '',
    price_per_meter: round2(pr.price),
    old_price: pr.old_price ? round2(pr.old_price) : null,
    in_stock: st.in_stock,
    stock_meter: st.stock_meter,
    min_meter: Number(p.min_order_meter) || 1,
    meter_step: Number(p.meter_step) || 0.5,
    variant_count: vars.length,
  };
}

/** Basit puanlamalı ürün arama */
export function searchProducts(input: { query?: string; max_price?: number; in_stock_only?: boolean; limit?: number }) {
  const db = catalog();
  const cats = categoryMap(db);
  const q = fold(input.query || '').replace(/[^a-z0-9\s]/g, ' ');
  const words = q.split(/\s+/).filter((w) => w.length >= 2 && !['ve', 'ile', 'icin', 'bir', 'kumas', 'metre', 'mt', 'renk', 'rengi', 'bana', 'var', 'mi', 'mu'].includes(w));
  const limit = Math.max(1, Math.min(12, Number(input.limit) || 8));
  const maxPrice = Number(input.max_price) || 0;

  const scored: Array<{ p: any; score: number; variantId: string | null }> = [];
  for (const p of db.products || []) {
    if (p.is_active !== 1) continue;
    const vars = activeVariants(db, p.id);
    const name = fold(p.name);
    const cat = fold(cats.get(String(p.category_id)) || '');
    const desc = fold(stripHtml(p.short_description || '')).slice(0, 400);
    const sku = fold(p.sku);
    let score = 0;
    let matchedVariant: any = null;
    if (!words.length) score = 1;
    for (const w of words) {
      let hit = false;
      if (name.includes(w)) {
        score += 6;
        hit = true;
      }
      if (cat.includes(w)) {
        score += 3;
        hit = true;
      }
      if (sku === w || sku.includes(w)) {
        score += 5;
        hit = true;
      }
      if (desc.includes(w)) {
        score += 1;
        hit = true;
      }
      const vHit = vars.find((v: any) => fold(v.title).includes(w));
      if (vHit) {
        score += 4;
        hit = true;
        if (!matchedVariant) matchedVariant = vHit;
      }
      if (!hit) score -= 1;
    }
    if (score <= 0) continue;
    const card = productCard(db, p, matchedVariant ? matchedVariant.id : null);
    if (input.in_stock_only !== false && !card.in_stock) continue;
    if (maxPrice > 0 && card.price_per_meter > maxPrice) continue;
    if (card.in_stock) score += 2;
    scored.push({ p, score, variantId: matchedVariant ? matchedVariant.id : null });
  }
  scored.sort((a, b) => b.score - a.score);
  const results = scored.slice(0, limit).map((s) => productCard(db, s.p, s.variantId));
  return { count: results.length, total_matches: scored.length, products: results };
}

export function findProduct(db: any, idOrSlug: any) {
  const k = String(idOrSlug || '').trim();
  if (!k) return null;
  const clean = k.replace(/^.*\/urun\//, '').replace(/[?#].*$/, '');
  return (db.products || []).find((p: any) => p.is_active === 1 && (p.id === k || p.slug === clean || p.sku === k)) || null;
}

export function getProductDetails(idOrSlug: any) {
  const db = catalog();
  const p = findProduct(db, idOrSlug);
  if (!p) return { error: 'Ürün bulunamadı veya satışta değil.' };
  const vars = activeVariants(db, p.id).map((v: any) => {
    const pr = variantPrice(v, p);
    const st = stockInfo(v);
    return {
      variant_id: v.id,
      title: v.title,
      price_per_meter: round2(pr.price),
      in_stock: st.in_stock,
      stock_meter: st.stock_meter,
    };
  });
  return {
    ...productCard(db, p),
    description: stripHtml(p.description || p.short_description || '').slice(0, 1200),
    variants: vars.slice(0, 40),
  };
}

/** Arayüzde gösterilecek kartlar (ürün id'si, isteğe bağlı varyant id'si ile) */
export function cardsFor(items: Array<{ product_id: string; variant_id?: string | null; meters?: number }>) {
  const db = catalog();
  const out: any[] = [];
  for (const it of (items || []).slice(0, 10)) {
    const p = findProduct(db, it.product_id);
    if (!p) continue;
    const vars = activeVariants(db, p.id);
    const vid = it.variant_id && vars.some((v: any) => v.id === it.variant_id) ? it.variant_id : null;
    const card: any = productCard(db, p, vid);
    // Müşterinin istediği metre (kartta "Sepete Ekle" bu metreyle gelir)
    const want = Number(it.meters);
    if (Number.isFinite(want) && want > 0) {
      let m = Math.max(card.min_meter, Math.round(want / card.meter_step) * card.meter_step);
      if (card.stock_meter !== null && card.stock_meter > 0) m = Math.min(m, card.stock_meter);
      card.meters = round2(m);
    }
    out.push(card);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Kargo takibi
// ---------------------------------------------------------------------------

const STATUS_TR: Record<string, string> = {
  Siparis_Alindi: 'Sipariş alındı, hazırlanıyor',
  Odeme_Bekleniyor: 'Ödeme bekleniyor',
  Hazirlaniyor: 'Hazırlanıyor',
  Uretimde: 'Kesim / hazırlık aşamasında',
  Kargoya_Verildi: 'Kargoya verildi',
  Teslim_Edildi: 'Teslim edildi',
  Iptal_Edildi: 'İptal edildi',
  Iade_Edildi: 'İade edildi',
};

export function trackOrder(orderNumber: any, phone: any) {
  const no = String(orderNumber || '').replace(/[^0-9A-Za-z-]/g, '');
  const digits = String(phone || '').replace(/\D/g, '');
  if (!no || digits.length < 4) return { error: 'Sipariş numarası ve siparişte kullanılan telefon numarası gerekli.' };
  const slices = dbRepo.readOrderSlices();
  const orders: any[] = (slices ? slices.orders : (dbRepo.read() as any).orders) || [];
  const o = orders.find((x: any) => String(x.order_number) === no);
  const oDigits = o ? String(o.customer_phone || o.shipping_address?.phone || '').replace(/\D/g, '') : '';
  // Telefonun son 4 hanesi eşleşmeli (kişisel veri koruması)
  if (!o || !oDigits || oDigits.slice(-4) !== digits.slice(-4) || o.awaiting_payment === 1) {
    return { error: 'Bu numara ve telefonla eşleşen bir sipariş bulunamadı. Bilgileri kontrol eder misiniz?' };
  }
  return {
    order_number: o.order_number,
    status: STATUS_TR[o.status] || String(o.status || '').replace(/_/g, ' '),
    created_at: o.created_at,
    carrier: o.carrier_name || '',
    tracking_number: o.tracking_number || '',
    tracking_url: o.tracking_url || '',
    grand_total: Number(o.grand_total) || 0,
    payment: o.payment_method,
    note: 'Siparişler genellikle 1–3 iş günü içinde kargoya verilir; kargoda teslimat genellikle 1–3 iş günü sürer.',
  };
}

// ---------------------------------------------------------------------------
// Sipariş taslağı (müşteri onaylayınca gerçek sipariş oluşur)
// ---------------------------------------------------------------------------

export const CHAT_PAYMENT_METHODS: Record<string, string> = {
  cash_on_delivery: 'Kapıda Ödeme (Nakit)',
  card_on_delivery: 'Kapıda Ödeme (Kredi Kartı)',
  bank_transfer: 'Havale / EFT',
};

export function buildOrderDraft(input: any): { ok: true; draft: any; summary: any } | { ok: false; error: string } {
  const db = catalog();
  const items: any[] = Array.isArray(input?.items) ? input.items.slice(0, 15) : [];
  if (!items.length) return { ok: false, error: 'Siparişte ürün yok.' };

  const method = String(input?.payment_method || '');
  if (!CHAT_PAYMENT_METHODS[method]) {
    return { ok: false, error: 'Ödeme yöntemi kapıda nakit, kapıda kredi kartı veya havale/EFT olmalı. Kartla online ödeme için ürünleri sepete ekleyip ödeme sayfasına yönlendir.' };
  }
  const ps = getPaymentSettings() as any;
  if (!ps?.[method]?.is_active) return { ok: false, error: `${CHAT_PAYMENT_METHODS[method]} şu an kullanılamıyor.` };

  const c = input?.customer || {};
  const fullName = String(c.full_name || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  const phoneDigits = String(c.phone || '').replace(/\D/g, '');
  let phone = phoneDigits;
  if (phone.startsWith('90') && phone.length === 12) phone = phone.slice(2);
  if (phone.length === 10) phone = `0${phone}`;
  const city = matchProvince(c.city);
  const district = String(c.district || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const address = String(c.address || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const email = String(c.email || '').trim().slice(0, 120);
  const note = String(c.note || '').replace(/\s+/g, ' ').trim().slice(0, 300);

  const missing: string[] = [];
  if (fullName.split(' ').length < 2) missing.push('ad soyad');
  if (!/^05\d{9}$/.test(phone)) missing.push('geçerli cep telefonu (05xx xxx xx xx)');
  if (!city) missing.push('il');
  if (district.length < 2) missing.push('ilçe');
  if (address.length < 10) missing.push('açık adres (mahalle, sokak, kapı no)');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) missing.push('geçerli e-posta (isteğe bağlı, boş bırakılabilir)');
  if (missing.length) return { ok: false, error: `Eksik veya hatalı bilgi: ${missing.join(', ')}.` };

  // Ürün, varyant, metre ve stok kontrolü
  const lines: any[] = [];
  for (const it of items) {
    const p = findProduct(db, it.product_id);
    if (!p) return { ok: false, error: `Ürün bulunamadı: ${it.product_id}` };
    const vars = activeVariants(db, p.id);
    let v: any = null;
    if (vars.length) {
      v = vars.find((x: any) => x.id === it.variant_id) || null;
      if (!v) {
        return {
          ok: false,
          error: `"${p.name}" için renk/varyant seçilmeli. Seçenekler: ${vars.map((x: any) => `${x.title} (${x.id})`).slice(0, 25).join(', ')}`,
        };
      }
    }
    const min = Number(p.min_order_meter) || 1;
    const step = Number(p.meter_step) || 0.5;
    let m = Number(it.meters);
    if (!Number.isFinite(m) || m <= 0) return { ok: false, error: `"${p.name}" için metre belirtilmeli.` };
    m = Math.max(min, Math.round(m / step) * step);
    m = round2(m);
    const st = stockInfo(v || p);
    if (!st.in_stock) return { ok: false, error: `"${p.name}${v ? ` (${v.title})` : ''}" stokta yok.` };
    if (st.stock_meter !== null && st.stock_meter < m) {
      return { ok: false, error: `"${p.name}${v ? ` (${v.title})` : ''}" için stokta ${st.stock_meter} m var; ${m} m istenemez.` };
    }
    lines.push({ productId: p.id, variantId: v ? v.id : null, meterQuantity: m, name: p.name, variant_title: v ? v.title : null, image: (v && v.image_url) || p.main_image_url || '', slug: p.slug });
  }

  // Tutarlar: ödeme sayfasıyla birebir aynı hesap
  const quote: any = buildCartQuote({
    items: lines.map((l) => ({ productId: l.productId, variantId: l.variantId, meterQuantity: l.meterQuantity })),
    couponCode: null,
    paymentMethod: method,
    customer: { userId: null, email: email || null, phone },
  });
  const qLines = quote.lines || [];
  const summaryLines = lines.map((l) => {
    const q = qLines.find((x: any) => x.productId === l.productId && (x.variantId || null) === (l.variantId || null));
    return {
      name: l.name,
      variant_title: l.variant_title,
      meters: l.meterQuantity,
      unit_price: q ? q.unitPrice : 0,
      total: q ? q.totalPrice : 0,
      image: l.image,
      url: `/urun/${l.slug}`,
    };
  });

  const carriers = getPublicCarriers(db);
  const carrier = carriers.carriers.find((x: any) => x.key === carriers.default_carrier) || carriers.carriers[0] || null;

  const summary = {
    lines: summaryLines,
    product_subtotal: quote.productSubtotal,
    discount: quote.totalDiscount || 0,
    discount_label: quote.cartDiscount?.label || null,
    shipping: quote.shippingTotal,
    payment_fee: quote.paymentFee || 0,
    payment_discount: quote.paymentDiscount || 0,
    grand_total: quote.grandTotal,
    remaining_for_free_shipping: quote.remainingForFreeShipping || 0,
    payment_method: method,
    payment_label: CHAT_PAYMENT_METHODS[method],
    carrier: carrier ? carrier.label : '',
    customer: { full_name: fullName, phone, city, district, address, email: email || null, note: note || null },
  };

  const draft = {
    items: lines.map((l) => ({ productId: l.productId, variantId: l.variantId || undefined, meterQuantity: l.meterQuantity })),
    payment_method: method,
    carrier_key: carrier ? carrier.key : undefined,
    customer: { fullName, phone, city, district, addressLine: address, email, orderNotes: note },
    expected_total: quote.grandTotal,
    created_at: Date.now(),
  };
  return { ok: true, draft, summary };
}

/** Havale bilgileri (sipariş sonrası müşteriye gösterilir) */
export function bankAccounts() {
  const ps = getPaymentSettings() as any;
  return (ps?.bank_transfer?.accounts || [])
    .filter((a: any) => a.is_active !== 0 && a.iban)
    .map((a: any) => ({ bank_name: a.bank_name, account_holder: a.account_holder, iban: a.iban }));
}

export { SITE };
