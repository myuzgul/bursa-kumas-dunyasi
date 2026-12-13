#!/usr/bin/env node
/**
 * Başarısız kart ödemesi bildirimleri tekrar tekrar geldiğinde stok birden fazla kez iade edilmiş olabilir.
 * Bu betik fazladan yapılan iadeleri bulur.
 *
 *   node scripts/kart-stok-kontrol.mjs           → sadece RAPOR (hiçbir şey değiştirmez)
 *   node scripts/kart-stok-kontrol.mjs --uygula  → fazladan eklenen metreleri stoktan geri düşer
 */
import fs from 'fs';
import path from 'path';

const APPLY = process.argv.includes('--uygula');
const DB = path.join(process.cwd(), 'data', 'bursakumas_db.json');
if (!fs.existsSync(DB)) {
  console.log('Veritabanı bulunamadı. Önce: cd /var/www/bursa-kumas-dunyasi');
  process.exit(1);
}

for (let attempt = 1; attempt <= 5; attempt++) {
  const before = fs.statSync(DB);
  const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
  const hist = db.stock_history || [];
  const isRestore = (h) => String(h.reason || '').startsWith('Kart ödemesi tamamlanmadı, stok iade') && !String(h.reason).includes('[tekrar - geri alındı]');

  // (sipariş, ürün) başına iade kayıtları
  const groups = new Map();
  hist.forEach((h, idx) => {
    if (!isRestore(h)) return;
    const k = `${h.order_id}|${h.product_id}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(idx);
  });

  const products = new Map((db.products || []).map((p) => [p.id, p]));
  const orders = new Map((db.orders || []).map((o) => [o.id, o]));
  const fixes = [];
  const removeIdx = new Set();
  for (const [k, idxs] of groups) {
    if (idxs.length <= 1) continue;
    const [orderId, productId] = k.split('|');
    const extra = idxs.slice(1);
    const excess = extra.reduce((t, i) => t + Number(hist[i].change_meter || 0), 0);
    extra.forEach((i) => removeIdx.add(i));
    fixes.push({ orderId, productId, times: idxs.length, extraTimes: extra.length, excess });
  }

  if (fixes.length === 0) {
    console.log('✅ Fazladan stok iadesi bulunmadı. Stoklar doğru.');
    process.exit(0);
  }

  let totalExcess = 0;
  console.log(`⚠️  ${fixes.length} ürün/sipariş için fazladan stok iadesi bulundu:\n`);
  for (const f of fixes) {
    const p = products.get(f.productId);
    const o = orders.get(f.orderId);
    totalExcess += f.excess;
    console.log(
      `  #${o?.order_number || f.orderId}  ${p?.name || f.productId}: ${f.times} kez iade edilmiş (olması gereken 1) → fazladan +${f.excess.toFixed(2)} m  | şu anki stok: ${p?.stock_meter ?? '-'} m`
    );
  }
  console.log(`\nToplam fazladan eklenen: ${totalExcess.toFixed(2)} m`);

  if (!APPLY) {
    console.log('\nDüzeltmek için: node scripts/kart-stok-kontrol.mjs --uygula');
    process.exit(0);
  }

  const now = new Date().toISOString();
  for (const f of fixes) {
    const p = products.get(f.productId);
    if (p) {
      const old = Number(p.stock_meter || 0);
      p.stock_meter = Number(Math.max(0, old - f.excess).toFixed(2));
      hist.push({
        id: `stk-fix-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        product_id: p.id,
        order_id: f.orderId,
        old_stock: old,
        change_meter: -f.excess,
        new_stock: p.stock_meter,
        reason: `Düzeltme: tekrar eden kart bildirimi nedeniyle fazladan iade edilen stok geri alındı`,
        created_at: now,
      });
    }
    // Varyasyon stoğu (kayıt tutulmadığı için aynı sayıda geri alınır)
    for (const oi of (db.order_items || []).filter((i) => i.order_id === f.orderId && i.product_id === f.productId && i.variant_id)) {
      const v = (db.product_variants || []).find((x) => x.id === oi.variant_id);
      const tracked = v && (v.track_stock === 1 || (v.stock_meter !== null && v.stock_meter !== undefined && v.track_stock !== 0));
      if (v && tracked) v.stock_meter = Number(Math.max(0, Number(v.stock_meter || 0) - Number(oi.meter_quantity || 0) * f.extraTimes).toFixed(2));
    }
  }
  // Fazladan iade kayıtlarını işaretle (silmeden)
  removeIdx.forEach((i) => (hist[i].reason = `${hist[i].reason} [tekrar - geri alındı]`));
  db.stock_history = hist;

  const tmp = `${DB}.stok-${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  const nowStat = fs.statSync(DB);
  if (nowStat.mtimeMs !== before.mtimeMs || nowStat.size !== before.size) {
    fs.unlinkSync(tmp);
    console.log('Veritabanı o an güncellendi, tekrar deneniyor...');
    continue;
  }
  fs.renameSync(tmp, DB);
  console.log('\n✅ Düzeltildi: fazladan eklenen stoklar geri düşüldü.');
  process.exit(0);
}
console.log('Veritabanı sürekli güncellendiği için kaydedilemedi, birazdan tekrar deneyin.');
process.exit(1);
