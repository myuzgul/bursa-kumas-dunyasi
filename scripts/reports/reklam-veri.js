#!/usr/bin/env node
/**
 * Reklam planı için satış verisi özeti (yalnızca okur, hiçbir şeyi değiştirmez).
 * Kullanım: node scripts/reports/reklam-veri.js [gün=30]
 * Tam tablo ayrıca /root/reklam-veri.csv dosyasına yazılır.
 */
const fs = require('fs');
const path = require('path');

const DAYS = Math.max(7, Math.min(120, Number(process.argv[2]) || 30));
const ROOT = path.join(__dirname, '..', '..');
const db = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'bursakumas_db.json'), 'utf8'));
let live = { days: {} };
try { live = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'analytics', 'live-stats.json'), 'utf8')); } catch {}

const TR = 3 * 3600 * 1000;
const dayKey = (ms) => new Date(ms + TR).toISOString().slice(0, 10);
const now = Date.now();
const startMs = now - DAYS * 86400000;
const dayKeys = new Set();
for (let t = startMs; t <= now; t += 86400000) dayKeys.add(dayKey(t));
const n2 = (x) => Math.round((Number(x) || 0) * 100) / 100;
const tl = (x) => Math.round(Number(x) || 0).toLocaleString('tr-TR');
const pct = (a, b) => (b > 0 ? `%${((a / b) * 100).toFixed(1)}` : '-');
const pad = (s, w) => { s = String(s); return s.length >= w ? s.slice(0, w) : s + ' '.repeat(w - s.length); };
const lpad = (s, w) => { s = String(s); return s.length >= w ? s : ' '.repeat(w - s.length) + s; };

const cancelled = (s) => /^(Iptal|Iade)/.test(String(s || ''));
const orders = (db.orders || []).filter((o) => {
  const t = new Date(o.created_at).getTime();
  return t >= startMs && !cancelled(o.status) && Number(o.abandoned_card) !== 1 && Number(o.awaiting_payment) !== 1;
});
const orderIds = new Set(orders.map((o) => String(o.id)));
const orderNos = new Set(orders.map((o) => String(o.order_number)));
const items = (db.order_items || []).filter((i) => orderIds.has(String(i.order_id)) || orderNos.has(String(i.order_id)));

const products = new Map((db.products || []).map((p) => [String(p.id), p]));
const cats = new Map((db.categories || []).map((c) => [String(c.id), c.name]));
const cost = new Map();
for (const c of db.product_costs || []) if (Number(c.cost_price) > 0) cost.set(String(c.product_id), Number(c.cost_price));

// Canlı istatistikte ürünler stok koduyla (SKU; renkli ürünlerde renk kodu) tutulur → ürüne eşle
const skuMap = new Map();
for (const p of db.products || []) if (p.sku) skuMap.set(String(p.sku).toUpperCase(), String(p.id));
for (const v of db.product_variants || []) if (v.sku && v.product_id) skuMap.set(String(v.sku).toUpperCase(), String(v.product_id));
const resolve = (k) => {
  const key = String(k || '');
  if (products.has(key)) return key;
  return skuMap.get(key.toUpperCase()) || key;
};

// Canlı istatistik: ürün görüntüleme ve sepete ekleme
const views = {}, adds = {};
let liveVisitors = 0, liveCart = 0, liveCheckout = 0;
const devices = {}, sources = {};
for (const [k, d] of Object.entries(live.days || {})) {
  if (!dayKeys.has(k)) continue;
  liveVisitors += Number(d.visitors) || 0;
  liveCart += Number(d.cart_sessions) || 0;
  liveCheckout += Number(d.checkout_sessions) || 0;
  for (const [p, v] of Object.entries(d.views_by || {})) { const id = resolve(p); views[id] = (views[id] || 0) + v; }
  for (const [p, v] of Object.entries(d.adds_by || {})) { const id = resolve(p); adds[id] = (adds[id] || 0) + v; }
  for (const [p, v] of Object.entries(d.devices || {})) devices[p] = (devices[p] || 0) + v;
  for (const [p, v] of Object.entries(d.sources || {})) sources[p] = (sources[p] || 0) + v;
}

// Ürün bazında
const per = new Map();
for (const it of items) {
  if (it.is_outlet) continue;
  const pid = String(it.product_id || '');
  const r = per.get(pid) || { pid, orders: new Set(), meters: 0, revenue: 0 };
  r.orders.add(String(it.order_id));
  r.meters += Number(it.meter_quantity) || 0;
  r.revenue += Number(it.total_price) || n2(Number(it.unit_price) * Number(it.meter_quantity));
  per.set(pid, r);
}
for (const pid of Object.keys(adds)) if (!per.has(pid)) per.set(pid, { pid, orders: new Set(), meters: 0, revenue: 0 });

const rows = Array.from(per.values()).map((r) => {
  const p = products.get(r.pid) || {};
  const avg = r.meters > 0 ? r.revenue / r.meters : Number(p.discount_price || p.base_price || 0);
  const c = cost.get(r.pid);
  const margin = c && avg > 0 ? (avg - c) / avg : null;
  const tracked = Number(p.track_stock) === 1 || (p.stock_meter !== null && p.stock_meter !== undefined && Number(p.track_stock) !== 0);
  return {
    pid: r.pid,
    name: p.name || (live.products && live.products[r.pid] && live.products[r.pid].n) || r.pid,
    cat: cats.get(String(p.category_id)) || '',
    slug: p.slug || '',
    active: Number(p.is_active) === 1,
    orders: r.orders.size,
    meters: n2(r.meters),
    revenue: n2(r.revenue),
    avg: n2(avg),
    margin,
    views: views[r.pid] || 0,
    adds: adds[r.pid] || 0,
    stock: tracked ? Number(p.stock_meter || 0) : null,
  };
});

const totalRev = orders.reduce((a, o) => a + Number(o.grand_total || 0), 0);
console.log(`\n=== SON ${DAYS} GÜN ÖZET ===`);
console.log(`Sipariş: ${orders.length}  | Ciro: ${tl(totalRev)} TL  | Ort. sepet: ${tl(totalRev / Math.max(1, orders.length))} TL  | Günlük ort: ${(orders.length / DAYS).toFixed(1)} sipariş / ${tl(totalRev / DAYS)} TL`);
console.log(`Ziyaretçi: ${liveVisitors}  | Sepet oluşturan: ${liveCart}  | Ödemeye gelen: ${liveCheckout}  | Dönüşüm: ${pct(orders.length, liveVisitors)}`);

const pm = {};
for (const o of orders) pm[o.payment_method || '?'] = (pm[o.payment_method || '?'] || 0) + 1;
console.log('Ödeme: ' + Object.entries(pm).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v, orders.length)}`).join('  '));
const totalDev = Object.values(devices).reduce((a, b) => a + b, 0);
if (totalDev) console.log('Cihaz: ' + Object.entries(devices).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v, totalDev)}`).join('  '));
const totalSrc = Object.values(sources).reduce((a, b) => a + b, 0);
if (totalSrc) console.log('Kaynak: ' + Object.entries(sources).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k, v]) => `${k} ${pct(v, totalSrc)}`).join('  '));

const city = {};
for (const o of orders) {
  const a = o.shipping_address || {};
  const c = String(a.city || a.il || '').trim() || '?';
  city[c] = (city[c] || 0) + 1;
}
console.log('İl (ilk 10): ' + Object.entries(city).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${v}`).join(', '));

const hours = new Array(24).fill(0), wd = new Array(7).fill(0);
for (const o of orders) {
  const d = new Date(new Date(o.created_at).getTime() + TR);
  hours[d.getUTCHours()]++;
  wd[d.getUTCDay()]++;
}
const blocks = [[0, 6], [6, 9], [9, 12], [12, 15], [15, 18], [18, 21], [21, 24]];
console.log('Saat: ' + blocks.map(([a, b]) => `${String(a).padStart(2, '0')}-${String(b).padStart(2, '0')} ${pct(hours.slice(a, b).reduce((x, y) => x + y, 0), orders.length)}`).join('  '));
console.log('Gün: ' + ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'].map((g, i) => `${g} ${wd[i]}`).join('  '));

const catRev = {};
for (const r of rows) if (r.revenue > 0) catRev[r.cat || '?'] = (catRev[r.cat || '?'] || 0) + r.revenue;
console.log('Kategori ciro (ilk 8): ' + Object.entries(catRev).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${tl(v)}`).join(', '));

const head = `${pad('#', 3)}${pad('Ürün', 34)}${lpad('Sip', 5)}${lpad('Metre', 7)}${lpad('Ciro', 9)}${lpad('Ort₺', 6)}${lpad('Kâr%', 6)}${lpad('Gör', 6)}${lpad('Sepet', 6)}${lpad('Al/Sp', 7)}${lpad('Stok', 6)}`;
const line = (r, i) =>
  `${pad(i + 1, 3)}${pad((r.active ? '' : '(pasif) ') + r.name, 34)}${lpad(r.orders, 5)}${lpad(Math.round(r.meters), 7)}${lpad(tl(r.revenue), 9)}${lpad(Math.round(r.avg), 6)}${lpad(r.margin === null ? '-' : Math.round(r.margin * 100), 6)}${lpad(r.views, 6)}${lpad(r.adds, 6)}${lpad(pct(r.orders, r.adds), 7)}${lpad(r.stock === null ? '∞' : Math.round(r.stock), 6)}`;

console.log(`\n=== EN ÇOK CİRO YAPAN 25 ÜRÜN ===`);
console.log(head);
rows.filter((r) => r.revenue > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 25).forEach((r, i) => console.log(line(r, i)));

console.log(`\n=== ÇOK SEPETE EKLENİP AZ ALINAN 12 ÜRÜN (fırsat) ===`);
console.log(head);
rows.filter((r) => r.adds >= 5).sort((a, b) => b.adds - b.orders * 3 - (a.adds - a.orders * 3)).slice(0, 12).forEach((r, i) => console.log(line(r, i)));

const csv = ['urun_id;urun;kategori;adres;aktif;siparis;metre;ciro;ort_fiyat;kar_orani;goruntuleme;sepete_ekleme;stok']
  .concat(rows.sort((a, b) => b.revenue - a.revenue).map((r) => [r.pid, r.name, r.cat, `/urun/${r.slug}`, r.active ? 1 : 0, r.orders, r.meters, r.revenue, r.avg, r.margin === null ? '' : n2(r.margin), r.views, r.adds, r.stock === null ? '' : r.stock].join(';')))
  .join('\n');
try { fs.writeFileSync('/root/reklam-veri.csv', csv, 'utf8'); console.log('\nTam liste: /root/reklam-veri.csv'); } catch {}
