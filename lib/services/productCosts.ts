/**
 * Ürün alış fiyatları (maliyet).
 *
 * Maliyetler ürün kaydının içinde DEĞİL, ayrı `product_costs` koleksiyonunda tutulur.
 * Ürün bilgisi mağaza sayfalarında müşterinin tarayıcısına gönderildiği için bu ayrım,
 * alış fiyatlarının hiçbir şekilde dışarı sızmamasını garanti eder.
 */
import { dbRepo, type DatabaseData } from '../db/repo';

export interface ProductCost {
  product_id: string;
  cost_price: number;
  updated_at: string;
}

export function getCostMap(db: DatabaseData): Map<string, number> {
  const map = new Map<string, number>();
  for (const c of ((db as any).product_costs || []) as ProductCost[]) {
    const v = Number(c?.cost_price);
    if (c?.product_id && Number.isFinite(v) && v > 0) map.set(String(c.product_id), v);
  }
  return map;
}

/** Sipariş anında maliyeti kalem üzerine yazmak için (sonradan alış fiyatı değişse de kâr doğru kalır). */
export function getUnitCost(db: DatabaseData, productId: string): number | null {
  const v = getCostMap(db).get(productId);
  return v !== undefined ? v : null;
}

function parseCost(v: any): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(',', '.');
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return NaN;
  return Number(n.toFixed(4));
}

/**
 * Toplu kayıt. Boş değer = alış fiyatını sil.
 * Döner: güncellenen kayıt sayısı ve hatalı satırlar.
 */
export function upsertCosts(items: Array<{ product_id: string; cost_price: any }>) {
  const db: any = dbRepo.read();
  const list: ProductCost[] = Array.isArray(db.product_costs) ? db.product_costs : [];
  const byId = new Map<string, ProductCost>(list.map((c) => [String(c.product_id), c]));
  const productIds = new Set((db.products || []).map((p: any) => String(p.id)));
  const now = new Date().toISOString();
  let updated = 0;
  const errors: string[] = [];

  for (const it of items || []) {
    const pid = String(it?.product_id || '');
    if (!pid || !productIds.has(pid)) {
      errors.push(`${pid || '?'}: ürün bulunamadı`);
      continue;
    }
    const cost = parseCost(it.cost_price);
    if (cost === null) {
      if (byId.delete(pid)) updated++;
      continue;
    }
    if (Number.isNaN(cost)) {
      errors.push(`${pid}: geçersiz fiyat`);
      continue;
    }
    const prev = byId.get(pid);
    if (!prev || Number(prev.cost_price) !== cost) {
      byId.set(pid, { product_id: pid, cost_price: cost, updated_at: now });
      updated++;
    }
  }

  db.product_costs = Array.from(byId.values());
  if (updated > 0) dbRepo.write(db);
  return { updated, errors };
}
