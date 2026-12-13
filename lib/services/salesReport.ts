import { isHiddenCardOrder } from '../utils/orderFlags';
/**
 * Satış & Kâr Raporu
 *
 * Tarih aralığına göre ciro, sipariş, metre, kâr; günlük / haftalık / aylık seri;
 * ürün, kategori, ödeme yöntemi, şehir, gün/saat, müşteri, kupon kırılımları.
 *
 * Kâr hesabı:
 *  - Ürün geliri = sipariş toplamı − kargo ücreti − kapıda ödeme ek ücreti (indirimler düşülmüş hali)
 *  - Bu gelir sipariş kalemlerine tutarları oranında dağıtılır
 *  - Maliyet = metre × alış fiyatı (sipariş anında kaydedilen, yoksa güncel alış fiyatı)
 *  - Alış fiyatı girilmemiş ürünler kâra katılmaz; kapsama oranı ayrıca gösterilir
 */
import { dbRepo, type DatabaseData } from '../db/repo';
import { getCostMap } from './productCosts';
import { getPaymentMethodLabel } from '../utils/paymentMethod';
import { provinceFromAddress } from './liveStats';

export type GroupBy = 'day' | 'week' | 'month';
export type StatusScope = 'valid' | 'paid';

export interface ReportSettings {
  shipping_cost_per_order: number; // sizin ödediğiniz ortalama kargo bedeli (sipariş başı)
  card_commission_pct: number; // kredi kartı (PayTR) komisyonu %
  vat_rate: number; // KDV oranı %
  profit_excl_vat: number; // 1 = kârı KDV hariç göster
}

export const DEFAULT_REPORT_SETTINGS: ReportSettings = {
  shipping_cost_per_order: 0,
  card_commission_pct: 0,
  vat_rate: 10,
  profit_excl_vat: 0,
};

const STATUS_LABELS: Record<string, string> = {
  Siparis_Alindi: 'Sipariş Alındı',
  Odeme_Onaylandi: 'Ödeme Onaylandı',
  Hazirlaniyor: 'Hazırlanıyor',
  Kesimde: 'Kesimde',
  Cikti_Alindi: 'Çıktı Alındı',
  Kargoya_Verildi: 'Kargoya Verildi',
  Teslim_Edildi: 'Teslim Edildi',
  Iptal_Edildi: 'İptal Edildi',
};

const TR_OFFSET = 3 * 3600 * 1000;
const DAY = 86400000;

export function getReportSettings(db?: DatabaseData): ReportSettings {
  const src: any = db || dbRepo.read();
  const s = src.report_settings || {};
  const num = (v: any, d: number) => (Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    shipping_cost_per_order: Math.max(0, num(s.shipping_cost_per_order, 0)),
    card_commission_pct: Math.min(50, Math.max(0, num(s.card_commission_pct, 0))),
    vat_rate: Math.min(50, Math.max(0, num(s.vat_rate, Number(src.invoice_settings?.default_vat_rate) || 10))),
    profit_excl_vat: s.profit_excl_vat ? 1 : 0,
  };
}

export function saveReportSettings(input: Partial<ReportSettings>): ReportSettings {
  const db: any = dbRepo.read();
  db.report_settings = { ...getReportSettings(db), ...input };
  db.report_settings = getReportSettings(db);
  dbRepo.write(db);
  return db.report_settings;
}

/** Sipariş zamanı (ms). Saat dilimi yazmayan kayıtlar Türkiye saati kabul edilir. */
export function orderTime(o: any): number {
  const s = String(o?.created_at || '');
  if (!s) return 0;
  const hasTz = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(s);
  const t = Date.parse(hasTz ? s : `${s.replace(' ', 'T')}+03:00`);
  return Number.isFinite(t) ? t : 0;
}

const trDate = (ts: number) => new Date(ts + TR_OFFSET);
export const trDayKey = (ts: number) => trDate(ts).toISOString().slice(0, 10);

function bucketKey(ts: number, group: GroupBy): string {
  const d = trDate(ts);
  if (group === 'month') return d.toISOString().slice(0, 7);
  if (group === 'week') {
    const dow = (d.getUTCDay() + 6) % 7; // Pazartesi = 0
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow)).toISOString().slice(0, 10);
  }
  return d.toISOString().slice(0, 10);
}

function bucketList(startTs: number, endTs: number, group: GroupBy): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (let t = startTs; t <= endTs && keys.length < 1200; t += DAY) {
    const k = bucketKey(t, group);
    if (!seen.has(k)) {
      seen.add(k);
      keys.push(k);
    }
  }
  return keys;
}

export function dayRange(start: string, end: string) {
  const startTs = Date.parse(`${start}T00:00:00+03:00`);
  const endTs = Date.parse(`${end}T23:59:59.999+03:00`);
  return { startTs, endTs };
}

const isCancelled = (o: any) =>
  isHiddenCardOrder(o) ||
  o.status === 'Iptal_Edildi' || ['refunded', 'failed', 'cancelled'].includes(String(o.payment_status || ''));
const isPaid = (o: any) => ['paid', 'success'].includes(String(o.payment_status || ''));

function inScope(o: any, scope: StatusScope) {
  if (isCancelled(o)) return false;
  if (scope === 'paid') return isPaid(o);
  return true;
}

function customerKey(o: any): string {
  const email = String(o.customer_email || '').trim().toLowerCase();
  if (email && !email.startsWith('destek@')) return `e:${email}`;
  const phone = String(o.customer_phone || o.shipping_address?.phone || '').replace(/\D/g, '').slice(-10);
  if (phone) return `p:${phone}`;
  return `n:${String(o.customer_name || '').trim().toLocaleLowerCase('tr-TR')}`;
}

const r2 = (n: number) => Number((Number(n) || 0).toFixed(2));

interface Ctx {
  db: DatabaseData;
  itemsByOrder: Map<string, any[]>;
  costMap: Map<string, number>;
  productById: Map<string, any>;
  catById: Map<string, any>;
  settings: ReportSettings;
}

function buildCtx(db: DatabaseData): Ctx {
  const itemsByOrder = new Map<string, any[]>();
  for (const it of db.order_items || []) {
    const arr = itemsByOrder.get(it.order_id);
    if (arr) arr.push(it);
    else itemsByOrder.set(it.order_id, [it]);
  }
  return {
    db,
    itemsByOrder,
    costMap: getCostMap(db),
    productById: new Map((db.products || []).map((p: any) => [p.id, p])),
    catById: new Map((db.categories || []).map((c: any) => [c.id, c])),
    settings: getReportSettings(db),
  };
}

/** Bir siparişin kâr ve gelir dökümü. */
function analyzeOrder(o: any, ctx: Ctx) {
  const items = ctx.itemsByOrder.get(o.id) || [];
  const grand = Number(o.grand_total) || 0;
  const shipping = Number(o.shipping_total) || 0;
  const fee = Number(o.payment_fee) || 0;
  const productNet = Math.max(0, grand - shipping - fee);
  const itemsGross = items.reduce((a, it) => a + (Number(it.total_price) || 0), 0);
  const ratio = itemsGross > 0 ? productNet / itemsGross : 0;

  let meters = 0;
  let cost = 0;
  let revenueWithCost = 0;
  const lines = items.map((it) => {
    const qty = Number(it.meter_quantity) || 0;
    const revenue = (Number(it.total_price) || 0) * ratio;
    const snap = it.unit_cost !== null && it.unit_cost !== undefined && Number(it.unit_cost) > 0 ? Number(it.unit_cost) : null;
    const unitCost = snap ?? (ctx.costMap.has(it.product_id) ? (ctx.costMap.get(it.product_id) as number) : null);
    const lineCost = unitCost !== null ? unitCost * qty : null;
    meters += qty;
    if (lineCost !== null) {
      cost += lineCost;
      revenueWithCost += revenue;
    }
    return { it, qty, revenue, lineCost };
  });

  return {
    grand,
    shipping,
    fee,
    productNet,
    discount: (Number(o.discount_total) || 0) + (Number(o.payment_discount) || 0),
    tax: Number(o.tax_total) || 0,
    meters,
    cost,
    revenueWithCost,
    grossProfit: revenueWithCost - cost,
    isCard: ['paytr', 'paytr_payment_gateway', 'credit_card', 'kredi_karti'].includes(String(o.payment_method || '').toLowerCase()),
    lines,
  };
}

function summarize(orders: any[], ctx: Ctx) {
  let revenue = 0;
  let productRevenue = 0;
  let shippingIncome = 0;
  let feeIncome = 0;
  let discounts = 0;
  let tax = 0;
  let meters = 0;
  let cost = 0;
  let revenueWithCost = 0;
  let cardRevenue = 0;
  for (const o of orders) {
    const a = analyzeOrder(o, ctx);
    revenue += a.grand;
    productRevenue += a.productNet;
    shippingIncome += a.shipping;
    feeIncome += a.fee;
    discounts += a.discount;
    tax += a.tax;
    meters += a.meters;
    cost += a.cost;
    revenueWithCost += a.revenueWithCost;
    if (a.isCard) cardRevenue += a.grand;
  }
  const s = ctx.settings;
  const vatDiv = s.profit_excl_vat ? 1 + s.vat_rate / 100 : 1;
  const grossProfit = (revenueWithCost - cost) / vatDiv;
  const shippingExpense = s.shipping_cost_per_order * orders.length;
  const commission = (cardRevenue * s.card_commission_pct) / 100;
  const netProfit = grossProfit + shippingIncome / vatDiv + feeIncome / vatDiv - shippingExpense - commission;
  return {
    revenue: r2(revenue),
    orders: orders.length,
    aov: orders.length ? r2(revenue / orders.length) : 0,
    productRevenue: r2(productRevenue),
    shippingIncome: r2(shippingIncome),
    feeIncome: r2(feeIncome),
    discounts: r2(discounts),
    tax: r2(tax),
    meters: r2(meters),
    avgPricePerMeter: meters > 0 ? r2(productRevenue / meters) : 0,
    cost: r2(cost),
    revenueWithCost: r2(revenueWithCost),
    costCoverage: productRevenue > 0 ? r2((revenueWithCost / productRevenue) * 100) : 0,
    grossProfit: r2(grossProfit),
    grossMargin: revenueWithCost > 0 ? r2((grossProfit / (revenueWithCost / vatDiv)) * 100) : 0,
    shippingExpense: r2(shippingExpense),
    commission: r2(commission),
    netProfit: r2(netProfit),
  };
}

const pctChange = (cur: number, prev: number) => (prev > 0 ? r2(((cur - prev) / prev) * 100) : cur > 0 ? null : 0);

export interface SalesReportParams {
  start: string;
  end: string;
  group?: GroupBy;
  scope?: StatusScope;
}

export function buildSalesReport(params: SalesReportParams, dbIn?: DatabaseData) {
  const db = dbIn || dbRepo.read();
  const ctx = buildCtx(db);
  const group: GroupBy = params.group === 'week' || params.group === 'month' ? params.group : 'day';
  const scope: StatusScope = params.scope === 'paid' ? 'paid' : 'valid';
  const { startTs, endTs } = dayRange(params.start, params.end);
  if (!Number.isFinite(startTs) || !Number.isFinite(endTs) || endTs < startTs) {
    throw new Error('Geçersiz tarih aralığı.');
  }
  if (endTs - startTs > 3 * 366 * DAY) throw new Error('En fazla 3 yıllık aralık seçilebilir.');

  const allOrders = db.orders || [];
  const rangeAll = allOrders.filter((o: any) => {
    const t = orderTime(o);
    return t >= startTs && t <= endTs;
  });
  const orders = rangeAll.filter((o: any) => inScope(o, scope));

  // Önceki dönem (aynı uzunlukta)
  const span = endTs - startTs + 1;
  const prevOrders = allOrders.filter((o: any) => {
    const t = orderTime(o);
    return t >= startTs - span && t < startTs && inScope(o, scope);
  });

  const totals = summarize(orders, ctx);
  const prev = summarize(prevOrders, ctx);
  const changes = {
    revenue: pctChange(totals.revenue, prev.revenue),
    orders: pctChange(totals.orders, prev.orders),
    aov: pctChange(totals.aov, prev.aov),
    meters: pctChange(totals.meters, prev.meters),
    grossProfit: pctChange(totals.grossProfit, prev.grossProfit),
    netProfit: pctChange(totals.netProfit, prev.netProfit),
  };

  const vatDiv = ctx.settings.profit_excl_vat ? 1 + ctx.settings.vat_rate / 100 : 1;

  // Seri
  const keys = bucketList(startTs, endTs, group);
  const series = new Map<string, { key: string; revenue: number; orders: number; meters: number; profit: number; cost: number }>();
  for (const k of keys) series.set(k, { key: k, revenue: 0, orders: 0, meters: 0, profit: 0, cost: 0 });

  // Kırılımlar
  const products = new Map<string, any>();
  const categories = new Map<string, any>();
  const payments = new Map<string, { label: string; orders: number; revenue: number }>();
  const cities = new Map<string, { city: string; orders: number; revenue: number }>();
  const weekdays = Array.from({ length: 7 }, (_, i) => ({ day: i, orders: 0, revenue: 0 }));
  const hours = Array.from({ length: 24 }, (_, i) => ({ hour: i, orders: 0, revenue: 0 }));
  const customers = new Map<string, any>();
  const coupons = new Map<string, { code: string; uses: number; discount: number; revenue: number }>();

  // Müşterinin ilk sipariş zamanı (yeni / tekrar eden ayrımı için, tüm zamanlar)
  const firstOrder = new Map<string, number>();
  for (const o of allOrders) {
    if (isCancelled(o)) continue;
    const k = customerKey(o);
    const t = orderTime(o);
    if (!firstOrder.has(k) || t < (firstOrder.get(k) as number)) firstOrder.set(k, t);
  }
  const newCust = { customers: new Set<string>(), orders: 0, revenue: 0 };
  const retCust = { customers: new Set<string>(), orders: 0, revenue: 0 };

  for (const o of orders) {
    const t = orderTime(o);
    const a = analyzeOrder(o, ctx);
    const b = series.get(bucketKey(t, group));
    if (b) {
      b.revenue += a.grand;
      b.orders += 1;
      b.meters += a.meters;
      b.profit += a.grossProfit / vatDiv;
      b.cost += a.cost;
    }

    for (const ln of a.lines) {
      const it = ln.it;
      const prod = ctx.productById.get(it.product_id);
      const pid = String(it.product_id || it.product_name || 'bilinmiyor');
      let p = products.get(pid);
      if (!p) {
        const cat = prod ? ctx.catById.get(prod.category_id) : null;
        p = {
          id: pid,
          name: prod?.name || it.product_name || 'Silinmiş ürün',
          sku: prod?.sku || it.sku || it.product_sku || '',
          image: prod?.main_image_url || it.image_url || it.product_image || '',
          slug: prod?.slug || '',
          category: cat?.name || prod?.category_name || 'Diğer',
          meters: 0,
          orderIds: new Set<string>(),
          revenue: 0,
          cost: 0,
          revenueWithCost: 0,
          hasCost: ctx.costMap.has(it.product_id),
        };
        products.set(pid, p);
      }
      p.meters += ln.qty;
      p.orderIds.add(o.id);
      p.revenue += ln.revenue;
      if (ln.lineCost !== null) {
        p.cost += ln.lineCost;
        p.revenueWithCost += ln.revenue;
      }

      const catKey = p.category;
      let c = categories.get(catKey);
      if (!c) {
        c = { name: catKey, meters: 0, orderIds: new Set<string>(), revenue: 0, cost: 0, revenueWithCost: 0, productIds: new Set<string>() };
        categories.set(catKey, c);
      }
      c.meters += ln.qty;
      c.orderIds.add(o.id);
      c.productIds.add(pid);
      c.revenue += ln.revenue;
      if (ln.lineCost !== null) {
        c.cost += ln.lineCost;
        c.revenueWithCost += ln.revenue;
      }
    }

    const payLabel = getPaymentMethodLabel(o.payment_method);
    const pay = payments.get(payLabel) || { label: payLabel, orders: 0, revenue: 0 };
    pay.orders++;
    pay.revenue += a.grand;
    payments.set(payLabel, pay);

    const city = provinceFromAddress(o.shipping_address) || 'Bilinmiyor';
    const ct = cities.get(city) || { city, orders: 0, revenue: 0 };
    ct.orders++;
    ct.revenue += a.grand;
    cities.set(city, ct);

    const d = trDate(t);
    const wd = weekdays[(d.getUTCDay() + 6) % 7];
    wd.orders++;
    wd.revenue += a.grand;
    const hr = hours[d.getUTCHours()];
    hr.orders++;
    hr.revenue += a.grand;

    const ck = customerKey(o);
    const cu = customers.get(ck) || {
      name: o.customer_name || '-',
      email: o.customer_email || '',
      phone: o.customer_phone || '',
      orders: 0,
      revenue: 0,
      last: 0,
    };
    cu.orders++;
    cu.revenue += a.grand;
    if (t > cu.last) {
      cu.last = t;
      cu.name = o.customer_name || cu.name;
    }
    customers.set(ck, cu);

    const isNew = (firstOrder.get(ck) ?? t) >= startTs;
    const bucket = isNew ? newCust : retCust;
    bucket.customers.add(ck);
    bucket.orders++;
    bucket.revenue += a.grand;

    const code = String(o.coupon_code || '').trim().toUpperCase();
    if (code) {
      const cp = coupons.get(code) || { code, uses: 0, discount: 0, revenue: 0 };
      cp.uses++;
      cp.discount += Number(o.coupon_discount_total ?? o.discount_total) || 0;
      cp.revenue += a.grand;
      coupons.set(code, cp);
    }
  }

  const statuses = new Map<string, { status: string; label: string; orders: number; revenue: number }>();
  let cancelledCount = 0;
  let cancelledAmount = 0;
  for (const o of rangeAll) {
    const st = String(o.status || 'Bilinmiyor');
    const e = statuses.get(st) || { status: st, label: STATUS_LABELS[st] || st, orders: 0, revenue: 0 };
    e.orders++;
    e.revenue += Number(o.grand_total) || 0;
    statuses.set(st, e);
    if (isCancelled(o)) {
      cancelledCount++;
      cancelledAmount += Number(o.grand_total) || 0;
    }
  }

  const productRows = Array.from(products.values())
    .map((p) => {
      const profit = (p.revenueWithCost - p.cost) / vatDiv;
      const costKnown = p.revenueWithCost > 0 || (p.revenue === 0 && p.hasCost);
      return {
        id: p.id,
        name: p.name,
        sku: p.sku,
        image: p.image,
        slug: p.slug,
        category: p.category,
        meters: r2(p.meters),
        orders: p.orderIds.size,
        revenue: r2(p.revenue),
        avgPrice: p.meters > 0 ? r2(p.revenue / p.meters) : 0,
        cost: costKnown ? r2(p.cost) : null,
        profit: costKnown ? r2(profit) : null,
        margin: costKnown && p.revenueWithCost > 0 ? r2((profit / (p.revenueWithCost / vatDiv)) * 100) : null,
        partialCost: costKnown && p.revenueWithCost < p.revenue - 0.01,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  const categoryRows = Array.from(categories.values())
    .map((c) => {
      const profit = (c.revenueWithCost - c.cost) / vatDiv;
      return {
        name: c.name,
        meters: r2(c.meters),
        orders: c.orderIds.size,
        products: c.productIds.size,
        revenue: r2(c.revenue),
        share: totals.productRevenue > 0 ? r2((c.revenue / totals.productRevenue) * 100) : 0,
        cost: c.revenueWithCost > 0 ? r2(c.cost) : null,
        profit: c.revenueWithCost > 0 ? r2(profit) : null,
        margin: c.revenueWithCost > 0 ? r2((profit / (c.revenueWithCost / vatDiv)) * 100) : null,
        costCoverage: c.revenue > 0 ? r2((c.revenueWithCost / c.revenue) * 100) : 0,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  const missingCost = productRows.filter((p) => p.cost === null || p.partialCost);

  return {
    range: { start: params.start, end: params.end, group, scope },
    settings: ctx.settings,
    totals,
    previous: prev,
    changes,
    series: Array.from(series.values()).map((s) => ({
      ...s,
      revenue: r2(s.revenue),
      meters: r2(s.meters),
      profit: r2(s.profit),
      cost: r2(s.cost),
    })),
    products: productRows,
    categories: categoryRows,
    payments: Array.from(payments.values()).map((p) => ({ ...p, revenue: r2(p.revenue) })).sort((a, b) => b.revenue - a.revenue),
    cities: Array.from(cities.values()).map((c) => ({ ...c, revenue: r2(c.revenue) })).sort((a, b) => b.revenue - a.revenue),
    weekdays: weekdays.map((w) => ({ ...w, revenue: r2(w.revenue) })),
    hours: hours.map((h) => ({ ...h, revenue: r2(h.revenue) })),
    topCustomers: Array.from(customers.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 15)
      .map((c) => ({ ...c, revenue: r2(c.revenue), last: c.last ? new Date(c.last).toISOString() : null })),
    customerMix: {
      newCustomers: newCust.customers.size,
      newOrders: newCust.orders,
      newRevenue: r2(newCust.revenue),
      returningCustomers: retCust.customers.size,
      returningOrders: retCust.orders,
      returningRevenue: r2(retCust.revenue),
    },
    coupons: Array.from(coupons.values()).map((c) => ({ ...c, discount: r2(c.discount), revenue: r2(c.revenue) })).sort((a, b) => b.uses - a.uses),
    statuses: Array.from(statuses.values()).map((s) => ({ ...s, revenue: r2(s.revenue) })).sort((a, b) => b.orders - a.orders),
    cancelled: { orders: cancelledCount, amount: r2(cancelledAmount) },
    missingCost: { count: missingCost.length, top: missingCost.slice(0, 10).map((p) => ({ id: p.id, name: p.name, revenue: p.revenue })) },
    generatedAt: new Date().toISOString(),
  };
}
