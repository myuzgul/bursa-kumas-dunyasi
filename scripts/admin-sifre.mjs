#!/usr/bin/env node
/**
 * Yönetici şifresi değiştirme (sunucuda çalıştırılır):
 *   node scripts/admin-sifre.mjs admin@bursakumasdunyasi.com
 * Yeni şifre sorulur; şifrelenmiş olarak kaydedilir. Site çalışırken güvenle kullanılabilir.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import readline from 'readline';

const SALT = 'bursa_kumas_salt_2026'; // lib/auth ile aynı
const hash = (pw) => crypto.pbkdf2Sync(pw, SALT, 10000, 64, 'sha512').toString('hex');
const DB = path.join(process.cwd(), 'data', 'bursakumas_db.json');

const email = (process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.log('Kullanım: node scripts/admin-sifre.mjs <yonetici-eposta>');
  process.exit(1);
}
if (!fs.existsSync(DB)) {
  console.log('Veritabanı bulunamadı. Komutu proje klasöründe çalıştırın: cd /var/www/bursa-kumas-dunyasi');
  process.exit(1);
}

const ask = (q) =>
  new Promise((res) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(q, (a) => {
      rl.close();
      res(a);
    });
  });

const pw1 = await ask('Yeni şifre (en az 10 karakter): ');
const pw2 = await ask('Yeni şifre (tekrar): ');
if (pw1 !== pw2) { console.log('Şifreler aynı değil. İşlem yapılmadı.'); process.exit(1); }
if (pw1.length < 10) { console.log('Şifre en az 10 karakter olmalı. İşlem yapılmadı.'); process.exit(1); }
const newHash = hash(pw1);

for (let attempt = 1; attempt <= 5; attempt++) {
  const before = fs.statSync(DB);
  const db = JSON.parse(fs.readFileSync(DB, 'utf8'));
  const admin = (db.admin_users || []).find((a) => String(a.email || '').toLowerCase() === email);
  if (!admin) {
    console.log('Bu e-postaya ait yönetici yok. Mevcut yöneticiler:', (db.admin_users || []).map((a) => a.email).join(', '));
    process.exit(1);
  }
  admin.password_hash = newHash;
  admin.updated_at = new Date().toISOString();
  const tmp = `${DB}.sifre-${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db));
  const now = fs.statSync(DB);
  // Bu sırada site veritabanına yazdıysa (ör. yeni sipariş) onu ezmemek için baştan dene
  if (now.mtimeMs !== before.mtimeMs || now.size !== before.size) {
    fs.unlinkSync(tmp);
    console.log('Veritabanı o an güncellendi, tekrar deneniyor...');
    continue;
  }
  fs.renameSync(tmp, DB);
  console.log(`✅ ${email} şifresi değiştirildi. Yeni şifreyle /auth/giris sayfasından giriş yapabilirsiniz.`);
  process.exit(0);
}
console.log('Veritabanı sürekli güncellendiği için kaydedilemedi. Birazdan tekrar deneyin.');
process.exit(1);
