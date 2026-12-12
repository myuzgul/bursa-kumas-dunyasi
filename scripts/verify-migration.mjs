#!/usr/bin/env node
/**
 * Geçiş öncesi kontrol: eski mağazadaki HER linkin ve Meta kataloğundaki HER ürün numarasının
 * yeni sitede karşılığı var mı?
 *
 * Sunucuda çalıştırın (alan adı hâlâ eski siteyi gösterirken):
 *   node scripts/verify-migration.mjs
 * İsteğe bağlı: node scripts/verify-migration.mjs http://127.0.0.1:3000
 */
const OLD = 'https://bursakumasdunyasi.com';
const NEW = (process.argv[2] || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const FEED_PATH = '/wp-content/uploads/wpwoof-feed/xml/aktif-katalog.xml';

const text = async (url) => {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (BKD migration check)' } });
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.text();
};
const locs = (xml) => [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*(.*?)\s*(?:\]\]>)?\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));
const tag = (xml, t) => {
  const m = xml.match(new RegExp(`<g:${t}>\\s*(?:<!\\[CDATA\\[)?\\s*([\\s\\S]*?)\\s*(?:\\]\\]>)?\\s*</g:${t}>`));
  return m ? m[1].trim() : '';
};
const items = (xml) => xml.split('<item>').slice(1).map((s) => s.split('</item>')[0]);

/** Yeni sitede adresi açar, yönlendirmeleri izler; son durum kodunu ve adresini döner */
async function resolveNew(pathAndQuery) {
  let url = NEW + pathAndQuery;
  const hops = [];
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, { redirect: 'manual', headers: { Host: 'bursakumasdunyasi.com', 'User-Agent': 'Mozilla/5.0 (BKD migration check)' } });
    if (r.status >= 300 && r.status < 400) {
      const loc = new URL(r.headers.get('location') || '/', NEW);
      hops.push(`${r.status}→${loc.pathname}${loc.search}`);
      url = NEW + loc.pathname + loc.search;
      continue;
    }
    return { status: r.status, type: r.headers.get('content-type') || '', hops, final: url.replace(NEW, '') };
  }
  return { status: 'LOOP', hops, final: url.replace(NEW, '') };
}

async function pool(list, n, fn) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < list.length) {
      const idx = i++;
      out[idx] = await fn(list[idx]);
    }
  }));
  return out;
}

(async () => {
  let problems = 0;

  // 1) Eski site haritasındaki tüm linkler
  console.log('\n=== 1) ESKİ SİTE LİNKLERİ ===');
  let urls = [];
  try {
    const root = await text(`${OLD}/sitemap.xml`).catch(() => text(`${OLD}/sitemap_index.xml`));
    const first = locs(root);
    for (const u of first) {
      if (/\.xml(\?|$)/i.test(u)) urls.push(...locs(await text(u).catch(() => '')));
      else urls.push(u);
    }
  } catch (e) {
    console.log('Eski site haritası okunamadı:', e.message);
  }
  urls = [...new Set(urls)].filter((u) => u.startsWith('http'));
  console.log(`${urls.length} adres kontrol ediliyor...`);
  const res = await pool(urls, 6, async (u) => {
    const p = new URL(u);
    return { u: p.pathname + p.search, ...(await resolveNew(p.pathname + p.search)) };
  });
  const bad = res.filter((r) => r.status !== 200);
  for (const r of bad) console.log(`  SORUN ${r.status}  ${r.u}  ${r.hops.join(' ')}`);
  console.log(`Linkler: ${res.length - bad.length}/${res.length} sorunsuz`);
  problems += bad.length;

  // 2) Meta kataloğu: eski ve yeni ürün numaraları
  console.log('\n=== 2) META KATALOĞU ===');
  const oldXml = await text(OLD + FEED_PATH).catch((e) => (console.log('Eski katalog okunamadı:', e.message), ''));
  const newXml = await text(NEW + FEED_PATH);
  const oldItems = items(oldXml).map((x) => ({ id: tag(x, 'id'), group: tag(x, 'item_group_id'), title: tag(x, 'title'), avail: tag(x, 'availability') }));
  const newItems = new Map(items(newXml).map((x) => [tag(x, 'id'), { group: tag(x, 'item_group_id'), link: tag(x, 'link'), image: tag(x, 'image_link'), avail: tag(x, 'availability') }]));
  console.log(`Eski katalog: ${oldItems.length} ürün · Yeni katalog: ${newItems.size} ürün`);
  let missing = 0, groupDiff = 0;
  for (const o of oldItems) {
    const n = newItems.get(o.id);
    if (!n) { missing++; console.log(`  EKSİK  id ${o.id}  (${o.title})`); continue; }
    if (o.group && n.group !== o.group) { groupDiff++; console.log(`  GRUP FARKLI id ${o.id}: eski ${o.group} yeni ${n.group}`); }
  }
  console.log(`Katalog: ${oldItems.length - missing}/${oldItems.length} ürün numarası yeni katalogda var${groupDiff ? `, ${groupDiff} grup farkı` : ''}`);
  problems += missing + groupDiff;

  // 3) Yeni katalogdaki ürün linkleri ve görseller açılıyor mu?
  console.log('\n=== 3) KATALOG LİNK VE GÖRSELLERİ ===');
  const list = [...newItems.entries()];
  const checks = await pool(list, 6, async ([id, n]) => {
    const l = new URL(n.link), i = n.image ? new URL(n.image) : null;
    const link = await resolveNew(l.pathname + l.search);
    const img = i ? await resolveNew(i.pathname + i.search) : { status: 'YOK', type: '' };
    return { id, link, img, imgUrl: i ? i.pathname : '' };
  });
  let linkBad = 0, imgBad = 0;
  for (const c of checks) {
    if (c.link.status !== 200) { linkBad++; console.log(`  LİNK SORUNU id ${c.id}: ${c.link.status} ${c.link.final}`); }
    if (c.img.status !== 200 || !/jpe?g|png/i.test(c.img.type)) { imgBad++; console.log(`  GÖRSEL SORUNU id ${c.id}: ${c.img.status} ${c.img.type} ${c.imgUrl}`); }
  }
  console.log(`Katalog linkleri: ${checks.length - linkBad}/${checks.length} · Görseller (JPEG/PNG): ${checks.length - imgBad}/${checks.length}`);
  problems += linkBad + imgBad;

  console.log(`\n${problems === 0 ? '✅ HER ŞEY TAMAM — geçişe hazır.' : `⚠️  ${problems} sorun bulundu (yukarıda listelendi).`}\n`);
})();
