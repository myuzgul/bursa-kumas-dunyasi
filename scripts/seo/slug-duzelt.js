#!/usr/bin/env node
/**
 * Ürün adreslerindeki geçersiz karakterleri düzeltir ("%100-pamuk-akfil" → "100-pamuk-akfil").
 * Yalnızca ürünlerin slug (ve canonical_url) alanına dokunur; siparişler, stok, fiyat vb. değişmez.
 * Varsayılan: sadece listeler. Değiştirmek için: node scripts/seo/slug-duzelt.js --uygula
 * --uygula kullanmadan önce site durdurulmalı (pm2 stop bursa-kumas), işlem bitince başlatılmalı.
 */
const fs = require('fs');
const path = require('path');

const DB = path.join(__dirname, '..', '..', 'data', 'bursakumas_db.json');
const APPLY = process.argv.includes('--uygula');
const TR = { ğ: 'g', ü: 'u', ş: 's', ı: 'i', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };
const cleanSlug = (s) => String(s ?? '')
  .replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase()
  .replace(/[ğüşıöçâîû]/g, (c) => TR[c] || c)
  .replace(/[\u0000-\u001f%]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/(^-|-$)/g, '');

const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
const products = db.products || [];
if (products.length < 50) {
  console.error(`Veritabanında yalnızca ${products.length} ürün var; canlı katalog gibi görünmüyor, işlem yapılmadı.`);
  process.exit(1);
}
const used = new Set(products.map((p) => p.slug));
const changes = [];
for (const p of products) {
  if (!p.slug) continue;
  let next = cleanSlug(p.slug);
  // Eski siteden "0-pamuk-x" olarak gelen "%100 …" ürünleri → "100-pamuk-x"
  if (/^0-/.test(next) && /^\s*%\s*100/.test(String(p.name || ''))) next = `100-${next.slice(2)}`;
  if (!next || next === p.slug) continue;
  if (used.has(next)) { let i = 2; while (used.has(`${next}-${i}`)) i++; next = `${next}-${i}`; }
  used.delete(p.slug); used.add(next);
  changes.push({ p, from: p.slug, to: next });
}
for (const c of changes) console.log(`${c.from}  →  ${c.to}   (${c.p.name})`);
const badCats = (db.categories || []).filter((c) => c.slug && cleanSlug(c.slug) !== c.slug);
if (badCats.length) console.log('\nUyarı: düzeltilmesi gereken kategori adresleri (dokunulmadı):', badCats.map((c) => c.slug).join(', '));
console.log(`\nToplam ${products.length} ürün, düzeltilecek adres: ${changes.length}`);

if (!APPLY) { console.log('Sadece listelendi. Uygulamak için --uygula ekleyin.'); process.exit(0); }
if (!changes.length) process.exit(0);

const backup = `/root/canli_db_slug_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
fs.copyFileSync(DB, backup);
for (const c of changes) {
  c.p.slug = c.to;
  if (typeof c.p.canonical_url === 'string' && c.p.canonical_url.startsWith('/urun/')) c.p.canonical_url = `/urun/${c.to}`;
}
const tmp = `${DB}.tmp-slug`;
fs.writeFileSync(tmp, JSON.stringify(db), 'utf8');
fs.renameSync(tmp, DB);
console.log(`Uygulandı. Yedek: ${backup}`);
