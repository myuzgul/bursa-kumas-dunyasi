/**
 * Panelden sipariş kalemlerini düzenleme: ürün silme / ekleme, metre ve birim fiyat değiştirme.
 * Kaydedildiğinde sipariş toplamları, stok ve sipariş geçmişi tutarlı şekilde güncellenir.
 * Fatura (Park Bulut) siparişi her çekişte güncel kalemlerden okur; kargo kaydı açıksa uyarı/engel verilir.
 */
import { dbRepo } from '../db/repo';
import { getCostMap } from './productCosts';
import { codTypeFor } from './navlungo';

export interface EditLineInput {
  id?: string; // mevcut kalem; yoksa yeni eklenen ürün
  product_id?: string;
  variant_id?: string | null;
  meter_quantity: number;
  unit_price?: number;
}

export interface EditOrderInput {
  items: EditLineInput[];
  shipping_total?: number | null;
  note?: string;
}

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const tl = (n: number) => `${r2(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
const isCancelled = (s: any) => /^(Iptal|Iade)/.test(String(s || ''));
const lineTotal = (i: any) => {
  const t = Number(i.total_price);
  if (Number.isFinite(t)) return t;
  return r2(Number(i.unit_price || 0) * Number(i.meter_quantity || 0));
};

function editError(message: string, status = 400) {
  const e: any = new Error(message);
  e.status = status;
  return e;
}

function isTracked(x: any) {
  return !!x && (x.track_stock === 1 || (x.stock_meter !== null && x.stock_meter !== undefined && x.track_stock !== 0));
}

export function editOrderItems(orderId: string, input: EditOrderInput, adminName: string) {
  const db: any = dbRepo.read();
  const order = (db.orders || []).find((o: any) => String(o.id) === String(orderId) || String(o.order_number) === String(orderId));
  if (!order) throw editError('Sipariş bulunamadı.', 404);
  if (isCancelled(order.status)) throw editError('İptal / iade edilmiş sipariş düzenlenemez.');

  const belongs = (i: any) => String(i.order_id) === String(order.id) || String(i.order_id) === String(order.order_number);
  const oldItems: any[] = (db.order_items || []).filter(belongs);
  const oldById = new Map(oldItems.map((i) => [String(i.id), i]));
  const lines = Array.isArray(input.items) ? input.items : [];
  if (lines.length === 0) throw editError('Siparişte en az bir ürün kalmalı. Siparişi tamamen iptal etmek için durumunu "İptal" yapın.');

  const products = new Map<string, any>((db.products || []).map((p: any) => [String(p.id), p]));
  const variants = new Map<string, any>((db.product_variants || []).map((v: any) => [String(v.id), v]));
  const costMap = getCostMap(db);
  const now = new Date().toISOString();
  const changes: string[] = [];
  const newItems: any[] = [];
  const keptIds = new Set<string>();

  for (const raw of lines) {
    const meters = r2(Number(raw.meter_quantity));
    if (!Number.isFinite(meters) || meters <= 0 || meters > 100000) throw editError('Metre değeri 0’dan büyük olmalı.');
    const price = raw.unit_price === undefined || raw.unit_price === null ? NaN : r2(Number(raw.unit_price));
    if (raw.unit_price !== undefined && raw.unit_price !== null && (!Number.isFinite(price) || price < 0)) {
      throw editError('Birim fiyat geçersiz.');
    }

    if (raw.id && oldById.has(String(raw.id))) {
      const it = oldById.get(String(raw.id));
      keptIds.add(String(raw.id));
      if (it.is_outlet) {
        // Outlet parçaları ayrı stok/teklif kaydına bağlı; olduğu gibi kalır
        newItems.push(it);
        continue;
      }
      const oldM = Number(it.meter_quantity || 0);
      const oldP = r2(Number(it.unit_price || 0));
      const nextP = Number.isFinite(price) ? price : oldP;
      const label = `${it.product_name}${it.variant_title ? ` (${it.variant_title})` : ''}`;
      if (oldM !== meters) changes.push(`${label}: ${oldM} m → ${meters} m`);
      if (oldP !== nextP) changes.push(`${label}: birim fiyat ${tl(oldP)} → ${tl(nextP)}`);
      newItems.push({ ...it, meter_quantity: meters, unit_price: nextP, total_price: r2(nextP * meters) });
      continue;
    }

    // Yeni ürün
    const prod = products.get(String(raw.product_id || ''));
    if (!prod) throw editError('Eklenecek ürün bulunamadı.');
    let variant: any = null;
    if (raw.variant_id) {
      variant = variants.get(String(raw.variant_id));
      if (!variant || String(variant.product_id) !== String(prod.id)) throw editError(`${prod.name} için seçilen renk/desen bulunamadı.`);
    }
    const listPrice = variant
      ? Number(variant.discount_price || variant.price || prod.discount_price || prod.base_price || 0)
      : Number(prod.discount_price || prod.base_price || 0);
    const unit = Number.isFinite(price) ? price : r2(listPrice);
    const item = {
      id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      order_id: order.id,
      product_id: prod.id,
      variant_id: variant ? variant.id : null,
      product_name: prod.name,
      variant_title: variant ? variant.title : '',
      product_sku: (variant && variant.sku) || prod.sku || '',
      product_image: (variant && variant.image_url) || prod.main_image_url || '',
      meter_quantity: meters,
      unit_price: unit,
      total_price: r2(unit * meters),
      unit_cost: costMap.has(prod.id) ? costMap.get(prod.id) : null,
      added_by_admin: 1,
      added_at: now,
    };
    changes.push(`Eklendi: ${item.product_name}${item.variant_title ? ` (${item.variant_title})` : ''} – ${meters} m × ${tl(unit)}`);
    newItems.push(item);
  }

  for (const it of oldItems) {
    if (keptIds.has(String(it.id))) continue;
    if (it.is_outlet) throw editError('Outlet parçası bu ekrandan çıkarılamaz.');
    changes.push(`Silindi: ${it.product_name}${it.variant_title ? ` (${it.variant_title})` : ''} – ${it.meter_quantity} m`);
  }

  // Yeni toplamlar
  const oldSubtotal = r2(Number(order.subtotal ?? oldItems.reduce((a, i) => a + lineTotal(i), 0)));
  const subtotal = r2(newItems.reduce((a, i) => a + lineTotal(i), 0));
  const discount = Math.min(r2(Number(order.discount_total || 0)), subtotal);
  // Havale indirimi: siparişteki orana göre yeniden hesaplanır
  let paymentDiscount = r2(Number(order.payment_discount || 0));
  if (paymentDiscount > 0) {
    const oldBase = Math.max(0, oldSubtotal - r2(Number(order.discount_total || 0)));
    const rate = oldBase > 0 ? paymentDiscount / oldBase : 0;
    paymentDiscount = r2(Math.max(0, subtotal - discount) * rate);
  }
  const paymentFee = r2(Number(order.payment_fee || 0));
  const tcFee = Number(order.transparent_cargo) === 1 ? r2(Number(order.transparent_cargo_fee || 0)) : 0;
  let shipping = r2(Number(order.shipping_total || 0));
  if (input.shipping_total !== undefined && input.shipping_total !== null && String(input.shipping_total) !== '') {
    const s = r2(Number(input.shipping_total));
    if (!Number.isFinite(s) || s < 0) throw editError('Kargo ücreti geçersiz.');
    if (s !== shipping) changes.push(`Kargo ücreti: ${tl(shipping)} → ${tl(s)}`);
    shipping = s;
  }
  const grand = r2(Math.max(0, subtotal - discount - paymentDiscount + shipping + paymentFee + tcFee));
  const tax = r2(((subtotal - discount - paymentDiscount) * 10) / 110);
  const oldGrand = r2(Number(order.grand_total || 0));

  if (changes.length === 0) return { order, items: newItems, changed: false, warnings: [] as string[] };

  // Kapıda ödemeli gönderi açıksa kargo firmasındaki tahsilat tutarı eski kalır: önce gönderi iptal edilmeli
  const activeShipment = !!(order.navlungo?.post_number && !order.navlungo?.cancelled_at);
  if (activeShipment && codTypeFor(order.payment_method) && grand !== oldGrand) {
    throw editError(
      `Bu siparişin kapıda ödemeli kargo kaydı ${tl(Number(order.navlungo.cod_amount || oldGrand))} tahsilatla açılmış (${order.navlungo.post_number}). ` +
        'Tutar değişeceği için önce kargo panelinden gönderiyi iptal edin, sonra düzenleyip yeniden kargoya verin.'
    );
  }

  // Stok: ürün / renk bazında eski ve yeni metre farkı kadar düşülür veya iade edilir
  const qty = (arr: any[]) => {
    const m = new Map<string, { product_id: string; variant_id: string | null; meters: number }>();
    for (const i of arr) {
      if (i.is_outlet) continue;
      const k = `${i.product_id}|${i.variant_id || ''}`;
      const cur = m.get(k) || { product_id: i.product_id, variant_id: i.variant_id || null, meters: 0 };
      cur.meters = r2(cur.meters + Number(i.meter_quantity || 0));
      m.set(k, cur);
    }
    return m;
  };
  const before = qty(oldItems);
  const after = qty(newItems);
  const keys = new Set([...Array.from(before.keys()), ...Array.from(after.keys())]);
  if (!db.stock_history) db.stock_history = [];
  const stockNotes: string[] = [];
  for (const k of Array.from(keys)) {
    const b = before.get(k);
    const a = after.get(k);
    const ref = a || b!;
    const delta = r2((a?.meters || 0) - (b?.meters || 0)); // + ise ek düşüş, - ise iade
    if (!delta) continue;
    const prod = products.get(String(ref.product_id));
    if (prod && isTracked(prod)) {
      const oldStock = Number(prod.stock_meter || 0);
      const newStock = Math.max(0, r2(oldStock - delta));
      if (delta > oldStock) stockNotes.push(`${prod.name}: stok yetersizdi (${oldStock} m), stok 0’a çekildi`);
      prod.stock_meter = newStock;
      db.stock_history.push({
        id: `stk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        product_id: prod.id,
        order_id: order.id,
        old_stock: oldStock,
        change_meter: -delta,
        new_stock: newStock,
        reason: `Sipariş düzenleme #${order.order_number}`,
        created_at: now,
      });
    }
    if (ref.variant_id) {
      const v = variants.get(String(ref.variant_id));
      if (v && isTracked(v)) v.stock_meter = Math.max(0, r2(Number(v.stock_meter || 0) - delta));
    }
  }

  // Kalemleri değiştir
  db.order_items = (db.order_items || []).filter((i: any) => !belongs(i)).concat(newItems);

  order.subtotal = subtotal;
  order.discount_total = discount;
  order.payment_discount = paymentDiscount;
  order.shipping_total = shipping;
  order.tax_total = tax;
  order.grand_total = grand;
  order.items_edited_at = now;
  order.updated_at = now;

  const summary =
    `Ürünler panelden düzenlendi (${adminName}). ` +
    changes.join('; ') +
    `. Toplam: ${tl(oldGrand)} → ${tl(grand)}.` +
    (stockNotes.length ? ` Not: ${stockNotes.join('; ')}.` : '') +
    (input.note ? ` Açıklama: ${String(input.note).slice(0, 300)}` : '');
  if (!db.order_status_history) db.order_status_history = [];
  db.order_status_history.unshift({
    id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    order_id: order.id,
    old_status: order.status,
    new_status: order.status,
    changed_by: adminName,
    notes: summary,
    created_at: now,
  });

  dbRepo.write(db);

  const warnings: string[] = [...stockNotes];
  if (order.payment_method === 'paytr' && order.payment_status === 'paid' && grand !== oldGrand) {
    warnings.push(
      grand < oldGrand
        ? `Kartla ödenmiş sipariş: müşteriden ${tl(oldGrand)} çekilmişti. ${tl(oldGrand - grand)} farkı PayTR panelinden iade etmeniz gerekir.`
        : `Kartla ödenmiş sipariş: müşteriden ${tl(oldGrand)} çekilmişti. ${tl(grand - oldGrand)} farkı ayrıca tahsil edilmeli.`
    );
  }
  if (order.payment_method === 'bank_transfer' && grand !== oldGrand) {
    warnings.push(`Havale siparişi: müşteriye yeni tutarı (${tl(grand)}) bildirmeyi unutmayın.`);
  }
  if (activeShipment) warnings.push('Kargo kaydı açık: ürün değişikliği kargo etiketini etkilemez, gönderi aynen geçerli.');
  if (order.invoice_number || order.invoice_status === 'issued') {
    warnings.push('Bu siparişin faturası daha önce kesilmiş görünüyor; faturayı Park Bulut’ta ayrıca düzeltin.');
  }
  return { order, items: newItems, changed: true, warnings, summary };
}

/** Sipariş düzenleme ekranındaki ürün arama: tüm ürünler (pasifler dahil), fiyat, stok ve renk/desenlerle */
export function searchProductsForOrder(q: string) {
  const db: any = dbRepo.readCatalog();
  const s = String(q || '').toLocaleLowerCase('tr').trim();
  if (s.length < 2) return [];
  const variantsBy = new Map<string, any[]>();
  for (const v of db.product_variants || []) {
    if (v.is_active === 0) continue;
    const arr = variantsBy.get(String(v.product_id)) || [];
    arr.push(v);
    variantsBy.set(String(v.product_id), arr);
  }
  return (db.products || [])
    .filter((p: any) => Number(p.is_archived) !== 1)
    .filter((p: any) => `${p.name || ''} ${p.sku || ''}`.toLocaleLowerCase('tr').includes(s))
    .sort((a: any, b: any) => (b.is_active === 1 ? 1 : 0) - (a.is_active === 1 ? 1 : 0))
    .slice(0, 12)
    .map((p: any) => ({
      id: p.id,
      name: p.name,
      sku: p.sku || '',
      image: p.main_image_url || '',
      price: Number(p.discount_price || p.base_price || 0),
      stock: isTracked(p) ? Number(p.stock_meter || 0) : null,
      is_active: p.is_active === 1,
      variants: (variantsBy.get(String(p.id)) || []).map((v: any) => ({
        id: v.id,
        title: v.title,
        price: Number(v.discount_price || v.price || p.discount_price || p.base_price || 0),
        stock: isTracked(v) ? Number(v.stock_meter || 0) : null,
      })),
    }));
}
