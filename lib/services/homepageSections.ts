/**
 * Anasayfa Ürün Bölümleri
 *
 * "Öne Çıkan / Sizin İçin Seçtiklerimiz" vitrininin altında sırayla gösterilen ürün şeritleri:
 *  - manual:   seçilen ürünler, belirlenen sırayla
 *  - newest:   en yeni ürünler (otomatik)
 *  - category: bir kategorideki ürünler (otomatik, en yeniden eskiye)
 *
 * Canlı mağazanın anasayfasındaki bölümler ve ürün sıraları tek tuşla içe aktarılabilir.
 */
import fs from 'fs';
import path from 'path';
import { dbRepo, type DatabaseData } from '../db/repo';

export type SectionType = 'manual' | 'newest' | 'category';

export interface HomepageSection {
  id: string;
  title: string;
  type: SectionType;
  product_ids: string[];
  category_id: string | null;
  limit: number;
  link_url: string;
  sort_order: number;
  is_active: number;
  source?: string;
  created_at: string;
  updated_at: string;
}

const DEFAULT_URL = 'https://bursakumasdunyasi.com';

/** Bir bölümde gösterilebilecek en fazla ürün (anasayfa ürünleri kaydırdıkça yüklenir). */
export const MAX_SECTION_PRODUCTS = 1000;

export function normalizeSection(s: any, idx = 0): HomepageSection {
  const now = new Date().toISOString();
  const type: SectionType = s?.type === 'newest' || s?.type === 'category' ? s.type : 'manual';
  return {
    id: String(s?.id || `hs-${Date.now()}-${idx}`),
    title: String(s?.title || 'Ürünler').slice(0, 120),
    type,
    product_ids: Array.isArray(s?.product_ids) ? s.product_ids.map(String).slice(0, MAX_SECTION_PRODUCTS) : [],
    category_id: s?.category_id ? String(s.category_id) : null,
    limit: Math.min(MAX_SECTION_PRODUCTS, Math.max(1, Math.floor(Number(s?.limit) || 12))),
    link_url: String(s?.link_url || ''),
    sort_order: Number.isFinite(Number(s?.sort_order)) ? Number(s.sort_order) : idx,
    is_active: s?.is_active === 0 || s?.is_active === false ? 0 : 1,
    source: s?.source ? String(s.source) : undefined,
    created_at: String(s?.created_at || now),
    updated_at: String(s?.updated_at || now),
  };
}

export function getSections(db?: DatabaseData): HomepageSection[] {
  const source = db || dbRepo.read();
  return ((source as any).homepage_product_sections || [])
    .map((s: any, i: number) => normalizeSection(s, i))
    .sort((a: HomepageSection, b: HomepageSection) => a.sort_order - b.sort_order);
}

export function saveSections(sections: HomepageSection[]) {
  const db = dbRepo.read();
  (db as any).homepage_product_sections = sections.map((s, i) => ({ ...normalizeSection(s, i), sort_order: i }));
  dbRepo.write(db);
  return getSections(db);
}

/** Mağaza anasayfası için bölümleri ürünleriyle birlikte hazırlar. */
export function resolveSectionsForHome(db: DatabaseData) {
  const active = (db.products || []).filter((p: any) => p.is_active === 1 && p.is_archived !== 1);
  const byId = new Map<string, any>(active.map((p: any) => [p.id, p]));
  const newest = () =>
    [...active].sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());

  return getSections(db)
    .filter((s) => s.is_active === 1)
    .map((s) => {
      let products: any[] = [];
      if (s.type === 'manual') {
        products = s.product_ids.map((id) => byId.get(id)).filter(Boolean);
      } else if (s.type === 'newest') {
        products = newest();
      } else if (s.type === 'category' && s.category_id) {
        const childIds = new Set<string>([s.category_id]);
        for (const c of db.categories || []) if (c.parent_id === s.category_id) childIds.add(c.id);
        products = newest().filter(
          (p: any) => childIds.has(p.category_id) || (Array.isArray(p.category_ids) && p.category_ids.some((c: string) => childIds.has(c)))
        );
      }
      // Elle seçilen bölümlerde eklenen ürünlerin tamamı gösterilir; otomatik bölümlerde sınır uygulanır
      if (s.type !== 'manual') products = products.slice(0, s.limit);
      let link = s.link_url;
      if (!link && s.type === 'category' && s.category_id) {
        const cat = (db.categories || []).find((c: any) => c.id === s.category_id);
        if (cat) link = `/kategori/${cat.slug}`;
      }
      if (!link && s.type === 'newest') link = '/kategori/tum-kumaslar';
      return { id: s.id, title: s.title, link_url: link, products };
    })
    .filter((s) => s.products.length > 0);
}

/** Ürün kartı için gereken alanlar (sayfa ve API yanıtı hafif kalır). */
export function slimProductForCard(p: any) {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    sku: p.sku,
    base_price: p.base_price,
    discount_price: p.discount_price,
    main_image_url: p.main_image_url,
    is_meter_sale: p.is_meter_sale,
    stock_meter: p.stock_meter,
    track_stock: p.track_stock,
    stock_status: p.stock_status,
    is_bestseller: p.is_bestseller,
    is_new: p.is_new,
    category_name: p.category_name,
    badge_ids: p.badge_ids,
  };
}

type CachedSection = { id: string; title: string; link_url: string; products: any[] };
const sectionCache: { mtime: number; size: number; sections: CachedSection[] } =
  (globalThis as any).__bkdHomeSectionCache ||
  ((globalThis as any).__bkdHomeSectionCache = { mtime: -1, size: -1, sections: [] });

/**
 * Anasayfa bölümleri (hafif ürün bilgileriyle). Veritabanı dosyası değişmedikçe
 * bellekten döner; kaydırdıkça yükleme isteklerinde sunucu her seferinde dosyayı okumaz.
 */
export function getHomeSectionsCached(): CachedSection[] {
  const file = path.join(process.cwd(), 'data', 'bursakumas_db.json');
  let mtime = 0;
  let size = 0;
  try {
    const st = fs.statSync(file);
    mtime = st.mtimeMs;
    size = st.size;
  } catch {
    // dosya yoksa her seferinde hesaplanır
  }
  if (mtime && mtime === sectionCache.mtime && size === sectionCache.size) return sectionCache.sections;
  const db = dbRepo.read();
  const sections = resolveSectionsForHome(db).map((s) => ({
    id: s.id,
    title: s.title,
    link_url: s.link_url,
    products: s.products.map(slimProductForCard),
  }));
  sectionCache.mtime = mtime;
  sectionCache.size = size;
  sectionCache.sections = sections;
  return sections;
}

// ---------------------------------------------------------------------------
// Canlı mağaza anasayfasından içe aktarma
// ---------------------------------------------------------------------------

const NAMED_ENTITIES: Record<string, string> = {
  ccedil: 'ç', Ccedil: 'Ç', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', iuml: 'ï', euml: 'ë',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…',
};

function decodeEntities(s: string) {
  return s
    .replace(/&([a-zA-Z]+);/g, (m, name) => NAMED_ENTITIES[name] ?? m)
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ');
}

export interface ParsedSection {
  title: string;
  wcIds: number[];
}

/** Anasayfa HTML'inden bölüm başlıklarını ve her bölümdeki ürün numaralarını sırasıyla çıkarır. */
export function parseStoreHomepage(html: string): ParsedSection[] {
  const re =
    /<h[2-4][^>]*class="[^"]*(?:wd-el-title|woodmart-title-container|info-box-title|section-title|elementor-heading-title)[^"]*"[^>]*>([\s\S]*?)<\/h[2-4]>|data-product_id="(\d+)"/g;
  const sections: ParsedSection[] = [];
  let current: ParsedSection | null = null;
  let seen = new Set<number>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[1] !== undefined) {
      const title = decodeEntities(m[1].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
      if (!title || title.length > 80) continue;
      current = { title, wcIds: [] };
      sections.push(current);
      seen = new Set();
    } else if (m[2] && current) {
      const id = Number(m[2]);
      if (!seen.has(id)) {
        seen.add(id);
        current.wcIds.push(id);
      }
    }
  }
  return sections.filter((s) => s.wcIds.length > 0);
}

const trNorm = (s: string) =>
  s
    .toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i')
    .replace(/[^a-z0-9çğöşü ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

function findCategoryForTitle(db: DatabaseData, title: string): any | null {
  const t = trNorm(title);
  const cats = (db.categories || []).filter((c: any) => c.is_active === 1);
  const exact = cats.find((c: any) => trNorm(c.name) === t);
  if (exact) return exact;
  // "Fırsat Ürünlerimiz" ↔ "Fırsat Ürünleri" gibi ek farkları
  const stem = (x: string) => x.replace(/(lerimiz|larımız|larimiz|leri|ları|lari|imiz|ımız|umuz|ümüz)$/, '');
  return cats.find((c: any) => stem(trNorm(c.name)) && stem(trNorm(c.name)) === stem(t)) || null;
}

export async function importHomepageLayout(params: { url?: string; replaceShowcase?: boolean }) {
  const base = (params.url || DEFAULT_URL).replace(/\/+$/, '');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  let html = '';
  try {
    const res = await fetch(`${base}/`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (BursaKumasNextSync)', Accept: 'text/html' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Canlı anasayfa okunamadı (${res.status}).`);
    html = await res.text();
  } finally {
    clearTimeout(timer);
  }

  const parsed = parseStoreHomepage(html);
  if (parsed.length === 0) throw new Error('Canlı anasayfada ürün bölümü bulunamadı.');

  const db = dbRepo.read();
  const productIds = new Set((db.products || []).filter((p: any) => p.is_active === 1).map((p: any) => p.id));
  const now = new Date().toISOString();
  let missingCount = 0;
  const missingIds: number[] = [];

  // 1. bölüm → mevcut vitrin ("Öne Çıkan" alanı) olarak kullanılır
  let showcase: { title: string; count: number } | null = null;
  let rest = parsed;
  if (params.replaceShowcase !== false && parsed.length > 0 && !/en yeni/i.test(parsed[0].title)) {
    const first = parsed[0];
    const ids = first.wcIds.map((w) => `prod-${w}`);
    for (const p of db.products || []) {
      if (p.is_featured === 1) p.is_featured = 0;
    }
    let order = 1;
    for (const id of ids) {
      const p = (db.products || []).find((x: any) => x.id === id);
      if (p) {
        p.is_featured = 1;
        p.vitrin_order = order++;
      } else {
        missingCount++;
        missingIds.push(Number(id.slice(5)));
      }
    }
    (db as any).showcase_settings = {
      ...((db as any).showcase_settings || {}),
      title: first.title,
      is_active: 1,
      max_items: Math.max(Number((db as any).showcase_settings?.max_items) || 24, ids.length),
    };
    showcase = { title: first.title, count: order - 1 };
    rest = parsed.slice(1);
  }

  const sections: HomepageSection[] = rest.map((p, i) => {
    const isNewest = /en yeni/i.test(p.title);
    const cat = findCategoryForTitle(db, p.title);
    const ids = p.wcIds.map((w) => `prod-${w}`);
    if (!isNewest) {
      for (const id of ids) {
        if (!productIds.has(id)) {
          missingCount++;
          missingIds.push(Number(id.slice(5)));
        }
      }
    }
    return normalizeSection(
      {
        id: `hs-${Date.now()}-${i}`,
        title: p.title,
        type: isNewest ? 'newest' : 'manual',
        product_ids: isNewest ? [] : ids,
        category_id: cat ? cat.id : null,
        limit: isNewest ? Math.min(p.wcIds.length, 100) : Math.max(ids.length, 1),
        link_url: isNewest ? '/kategori/tum-kumaslar' : cat ? `/kategori/${cat.slug}` : '',
        sort_order: i,
        is_active: 1,
        source: 'canli-site',
        created_at: now,
        updated_at: now,
      },
      i
    );
  });

  // Elle eklenmiş (canlı siteden gelmeyen) bölümler korunur, içe aktarılanlar yenilenir
  const manualKeep = getSections(db).filter((s) => s.source !== 'canli-site');
  (db as any).homepage_product_sections = [...sections, ...manualKeep].map((s, i) => ({ ...s, sort_order: i }));
  dbRepo.write(db);

  return {
    showcase,
    sections: sections.map((s) => ({ title: s.title, type: s.type, count: s.type === 'newest' ? s.limit : s.product_ids.length })),
    missingCount,
    missingIds: Array.from(new Set(missingIds)).slice(0, 50),
  };
}
