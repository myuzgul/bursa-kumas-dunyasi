/**
 * Adres (slug) yardımcıları.
 * "%100 Pamuk …" gibi adlardan oluşan adreslerde "%" karakteri tarayıcıda kod olarak okunur
 * ve sayfa bulunamaz. Adresler yalnızca a-z, 0-9 ve "-" içermelidir.
 */
const TR_MAP: Record<string, string> = { ğ: 'g', ü: 'u', ş: 's', ı: 'i', ö: 'o', ç: 'c', â: 'a', î: 'i', û: 'u' };

export function cleanSlug(input: unknown): string {
  return String(input ?? '')
    .replace(/İ/g, 'i')
    .replace(/I/g, 'ı')
    .toLowerCase()
    .replace(/[ğüşıöçâîû]/g, (ch) => TR_MAP[ch] || ch)
    .replace(/[\u0000-\u001f%]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** Eski adreslerle eşleştirme anahtarı: "%100-pamuk-x", "100-pamuk-x", "0-pamuk-x" → "pamuk-x" */
export function legacySlugKey(input: unknown): string {
  return cleanSlug(input).replace(/^(100|0)-/, '');
}

/** Tam adı bulunamayan bir ürün adresini (eski / bozuk "%100" adresleri) eşleşen ürüne bağlar */
export function findProductByLegacySlug<T extends { slug?: string }>(products: T[], requested: string): T | undefined {
  let raw = String(requested || '');
  try { raw = decodeURIComponent(raw); } catch {}
  const clean = cleanSlug(raw);
  if (!clean) return undefined;
  const exact = products.find((p) => cleanSlug(p.slug) === clean);
  if (exact) return exact;
  const key = legacySlugKey(raw);
  if (!key) return undefined;
  return products.find((p) => legacySlugKey(p.slug) === key);
}
