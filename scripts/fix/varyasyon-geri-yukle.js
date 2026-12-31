#!/usr/bin/env node
/**
 * Ürün düzenleme ekranındaki hata yüzünden varyasyonları silinmiş ürünleri, sunucudaki en yeni yedekten geri yükler.
 * Yalnızca "varyasyonlu" işaretli olup şu an hiç varyasyonu olmayan ürünlere dokunur; siparişler vb. değişmez.
 * Varsayılan: sadece listeler. Uygulamak için: node scripts/fix/varyasyon-geri-yukle.js --uygula
 * --uygula öncesi site durdurulmalı (pm2 stop bursa-kumas), sonra başlatılmalı.
 */
const fs = require('fs');
const path = require('path');

const DB = path.join(__dirname, '..', '..', 'data', 'bursakumas_db.json');
const APPLY = process.argv.includes('--uygula');
const BACKUP_DIR = '/root';

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
if ((db.products || []).length < 50) {
  console.error('Veritabanı canlı katalog gibi görünmüyor, işlem yapılmadı.');
  process.exit(1);
}
const variants = db.product_variants || (db.product_variants = []);
const hasVar = new Set(variants.map((v) => v.product_id));
const missing = db.products.filter((p) => Number(p.has_variants) === 1 && !hasVar.has(p.id));
console.log(`Varyasyonlu işaretli ama varyasyonu olmayan ürün: ${missing.length}`);
if (!missing.length) process.exit(0);

// Yedekler: en yeniden eskiye
const backups = fs
  .readdirSync(BACKUP_DIR)
  .filter((f) => /^canli_db_.*\.json$/.test(f))
  .map((f) => ({ f: path.join(BACKUP_DIR, f), t: fs.statSync(path.join(BACKUP_DIR, f)).mtimeMs }))
  .sort((a, b) => b.t - a.t);
if (!backups.length) {
  console.error('Yedek bulunamadı (/root/canli_db_*.json).');
  process.exit(1);
}

const todo = new Map(missing.map((p) => [p.id, p]));
const restore = []; // { product, vars, from }
for (const b of backups) {
  if (!todo.size) break;
  let bdb;
  try {
    bdb = JSON.parse(fs.readFileSync(b.f, 'utf8'));
  } catch {
    continue;
  }
  const byProd = new Map();
  for (const v of bdb.product_variants || []) {
    if (!todo.has(v.product_id)) continue;
    const arr = byProd.get(v.product_id) || [];
    arr.push(v);
    byProd.set(v.product_id, arr);
  }
  for (const [pid, vars] of byProd) {
    const bp = (bdb.products || []).find((x) => x.id === pid);
    restore.push({ product: todo.get(pid), vars, from: path.basename(b.f), attrs: bp && bp.attributes });
    todo.delete(pid);
  }
}

for (const r of restore) {
  console.log(`\n${r.product.name}  ←  ${r.vars.length} varyasyon (${r.from})`);
  for (const v of r.vars) {
    console.log(`   - ${v.title}  | fiyat ${v.discount_price || v.price}  | stok ${v.track_stock ? v.stock_meter + ' m' : 'takipsiz'}${Number(v.is_active) === 0 ? ' | pasif' : ''}`);
  }
}
if (todo.size) {
  console.log(`\nYedeklerde bulunamayan (elle yeniden oluşturulmalı): ${Array.from(todo.values()).map((p) => p.name).join(', ')}`);
}
console.log(`\nGeri yüklenecek ürün: ${restore.length}`);
if (!APPLY) {
  console.log('Sadece listelendi. Uygulamak için --uygula ekleyin.');
  process.exit(0);
}
if (!restore.length) process.exit(0);

const backup = `/root/canli_db_varyasyon_oncesi_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
fs.copyFileSync(DB, backup);
for (const r of restore) {
  for (const v of r.vars) variants.push(v);
  if ((!r.product.attributes || !Object.keys(r.product.attributes).length) && r.attrs) r.product.attributes = r.attrs;
}
const tmp = `${DB}.tmp-var`;
fs.writeFileSync(tmp, JSON.stringify(db), 'utf8');
fs.renameSync(tmp, DB);
console.log(`Uygulandı. Yedek: ${backup}`);
