import { dbRepo } from '../db/repo';

export interface ShowcaseSettings {
  title: string;
  subtitle: string;
  badge_suffix: string; // e.g. "Model" or "Kumaş"
  show_model_count: number;
  show_all_tab: number;
  all_tab_title: string;
  max_items: number;
  is_active: number;
}

export const defaultShowcaseSettings: ShowcaseSettings = {
  title: 'Öne Çıkan Kumaşlarımız',
  subtitle: '',
  badge_suffix: 'Kumaş',
  show_model_count: 1,
  show_all_tab: 1,
  all_tab_title: 'Tümü',
  max_items: 24,
  is_active: 1,
};

export function getShowcaseSettings(): ShowcaseSettings {
  const db = dbRepo.readCatalog();
  if (!db.showcase_settings) {
    return defaultShowcaseSettings;
  }
  return {
    ...defaultShowcaseSettings,
    ...db.showcase_settings,
  };
}

export function updateShowcaseSettings(updates: Partial<ShowcaseSettings>): ShowcaseSettings {
  const db = dbRepo.read();
  const current = getShowcaseSettings();
  const merged = { ...current, ...updates };
  db.showcase_settings = merged;
  dbRepo.write(db);
  return merged;
}

export function toggleProductShowcase(productId: string, isFeatured?: boolean): { productId: string; is_featured: number } {
  const db = dbRepo.read();
  const prod = db.products.find((p: any) => p.id === productId);
  if (!prod) {
    throw new Error('Ürün bulunamadı');
  }

  if (isFeatured !== undefined) {
    prod.is_featured = isFeatured ? 1 : 0;
  } else {
    prod.is_featured = prod.is_featured === 1 ? 0 : 1;
  }

  prod.updated_at = new Date().toISOString();
  dbRepo.write(db);
  return { productId: prod.id, is_featured: prod.is_featured };
}

export function updateProductShowcaseOrder(productId: string, orderIndex: number) {
  const db = dbRepo.read();
  const prod = db.products.find((p: any) => p.id === productId);
  if (!prod) {
    throw new Error('Ürün bulunamadı');
  }
  prod.vitrin_order = Number(orderIndex) || 0;
  prod.updated_at = new Date().toISOString();
  dbRepo.write(db);
  return { productId: prod.id, vitrin_order: prod.vitrin_order };
}

export function getShowcaseData() {
  const db = dbRepo.readCatalog();
  const settings = getShowcaseSettings();
  
  if (!settings.is_active) {
    return {
      settings,
      totalCount: 0,
      categories: [],
      products: [],
    };
  }

  // Vitrindeki aktif ve STOKTA OLAN ürünler (stokta olmayanlar vitrinde hiç görünmez)
  const featured = (db.products || [])
    .filter((p: any) => p.is_active === 1 && p.is_archived !== 1 && (p.is_featured === 1 || p.is_featured === true) && isInStock(p))
    .sort((a: any, b: any) => {
      const orderA = a.vitrin_order !== undefined ? Number(a.vitrin_order) : 999;
      const orderB = b.vitrin_order !== undefined ? Number(b.vitrin_order) : 999;
      if (orderA !== orderB) return orderA - orderB;
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    })
    .slice(0, 1000);

  // Group by categories and get counts
  const categoryMap = new Map<string, { id: string; name: string; slug: string; count: number }>();

  for (const prod of featured) {
    const cat = db.categories?.find((c: any) => c.id === prod.category_id);
    if (cat) {
      if (!categoryMap.has(cat.id)) {
        categoryMap.set(cat.id, {
          id: cat.id,
          name: cat.name,
          slug: cat.slug,
          count: 0,
        });
      }
      categoryMap.get(cat.id)!.count += 1;
    }
  }

  const categoryList = Array.from(categoryMap.values()).slice(0, 6);

  return {
    settings,
    totalCount: featured.length,
    categories: categoryList,
    products: featured,
  };
}


/** Ürün satışa açık stokta mı? (Ürün kartındaki "Stokta yok" kuralıyla aynı) */
export function isInStock(p: any): boolean {
  if (!p) return false;
  if (p.stock_status === 'outofstock') return false;
  const tracked = p.track_stock === 1 || (p.stock_meter !== null && p.stock_meter !== undefined && p.track_stock !== 0);
  if (tracked && Number(p.stock_meter || 0) <= 0) return false;
  return true;
}

/**
 * Vitrini tek seferde kaydeder: verilen sıradaki ürünler vitrine alınır (vitrin_order = sıra),
 * listede olmayanlar vitrinden çıkarılır. Ayarlar da aynı yazımda güncellenir.
 */
export function saveShowcase(input: { productIds?: string[]; settings?: Partial<ShowcaseSettings> }) {
  const db = dbRepo.read();
  if (input.settings) {
    const current = { ...defaultShowcaseSettings, ...(db.showcase_settings || {}) };
    const s = input.settings;
    db.showcase_settings = {
      ...current,
      title: s.title !== undefined ? String(s.title).slice(0, 120) : current.title,
      subtitle: s.subtitle !== undefined ? String(s.subtitle).slice(0, 300) : current.subtitle,
      badge_suffix: s.badge_suffix !== undefined ? String(s.badge_suffix).slice(0, 30) : current.badge_suffix,
      show_model_count: s.show_model_count !== undefined ? (s.show_model_count ? 1 : 0) : current.show_model_count,
      is_active: s.is_active !== undefined ? (s.is_active ? 1 : 0) : current.is_active,
      max_items: 1000,
    };
  }
  if (Array.isArray(input.productIds)) {
    const order = new Map<string, number>();
    input.productIds.forEach((id, i) => {
      if (!order.has(String(id))) order.set(String(id), i + 1);
    });
    const now = new Date().toISOString();
    for (const p of db.products || []) {
      const idx = order.get(p.id);
      const wasFeatured = p.is_featured === 1 || p.is_featured === true;
      if (idx !== undefined) {
        if (!wasFeatured || Number(p.vitrin_order) !== idx) {
          p.is_featured = 1;
          p.vitrin_order = idx;
          p.updated_at = now;
        }
      } else if (wasFeatured) {
        p.is_featured = 0;
        p.vitrin_order = 0;
        p.updated_at = now;
      }
    }
  }
  dbRepo.write(db);
  return getShowcaseSettings();
}
