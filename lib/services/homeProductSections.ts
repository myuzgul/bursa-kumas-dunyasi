/**
 * Anasayfa Ürün Bölümleri (ör. "Nevresimlik Kumaşlar", "Krep Kumaşlar").
 * Her bölüm: başlık + elle seçilen ürünler (sırayla). Anasayfada vitrinin üstünde gösterilir.
 * Stokta olmayan veya yayında olmayan ürünler bölümde görünmez.
 */
import { dbRepo } from '../db/repo';
import { isInStock } from './showcaseSettings';
import { slimProductForCard } from './homepageSections';

export interface HomeProductSection {
  id: string;
  title: string;
  product_ids: string[];
  is_active: number;
  sort_order: number;
}

const KEY = 'home_product_sections';
export const MAX_PRODUCTS_PER_SECTION = 200;

function normalize(s: any, idx: number): HomeProductSection {
  return {
    id: String(s?.id || `hps-${Date.now()}-${idx}`),
    title: String(s?.title || '').trim().slice(0, 80),
    product_ids: Array.isArray(s?.product_ids)
      ? Array.from(new Set<string>(s.product_ids.map((x: any) => String(x)))).slice(0, MAX_PRODUCTS_PER_SECTION)
      : [],
    is_active: s?.is_active === 0 || s?.is_active === false ? 0 : 1,
    sort_order: idx,
  };
}

export function getHomeProductSections(db?: any): HomeProductSection[] {
  const d: any = db || dbRepo.readCatalog();
  const list = Array.isArray(d?.[KEY]) ? d[KEY] : [];
  return list
    .slice()
    .sort((a: any, b: any) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0))
    .map((s: any, i: number) => normalize(s, i));
}

export function saveHomeProductSections(input: any[]): HomeProductSection[] {
  const list = (Array.isArray(input) ? input : [])
    .slice(0, 30)
    .map((s, i) => normalize(s, i))
    .filter((s) => s.title.length > 0);
  const db: any = dbRepo.read();
  db[KEY] = list;
  dbRepo.write(db);
  return list;
}

/** Anasayfa için: aktif bölümler + stokta olan yayındaki ürünler (hafif alanlarla) */
export function resolveHomeProductSections(db?: any) {
  const d: any = db || dbRepo.readCatalog();
  const byId = new Map<string, any>((d.products || []).map((p: any) => [p.id, p]));
  return getHomeProductSections(d)
    .filter((s) => s.is_active === 1)
    .map((s) => ({
      id: s.id,
      title: s.title,
      products: s.product_ids
        .map((id) => byId.get(id))
        .filter((p: any) => p && p.is_active === 1 && p.is_archived !== 1 && isInStock(p))
        .map(slimProductForCard),
    }))
    .filter((s) => s.products.length > 0);
}
