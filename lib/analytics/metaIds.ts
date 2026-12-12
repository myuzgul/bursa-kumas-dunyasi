/**
 * Meta (Facebook) Pixel ve Katalog için ürün kimlikleri.
 *
 * Eski mağazada katalog ve Pixel WooCommerce numaralarını kullanıyordu:
 *  - basit ürün:      ürün numarası              (ör. 10287)
 *  - renk/varyasyon:  varyasyon numarası          (ör. 10314)  + grup = ana ürün numarası (10309)
 * Yeni sistemde ürünler "prod-10309", varyasyonlar "var-10309-10314" olarak saklanır. Bu yardımcılar
 * aynı numaraları üretir; böylece mevcut katalog, reklamlar ve Pixel verisi birebir eşleşmeye devam eder.
 * Yeni sitede açılan ürünler (WooCommerce numarası olmayan) kendi kimlikleriyle gönderilir.
 */
export function metaProductId(productId: unknown): string {
  const s = String(productId ?? '');
  const m = /^prod-(\d+)$/.exec(s);
  return m ? m[1] : s;
}

export function metaVariantId(variantId: unknown): string {
  const s = String(variantId ?? '');
  const m = /^var-\d+-(\d+)$/.exec(s);
  return m ? m[1] : s;
}

/** Sepet / satın alma kalemi için kimlik: varyasyon varsa varyasyon, yoksa ürün numarası. */
export function metaItemId(productId: unknown, variantId?: unknown): string {
  return variantId ? metaVariantId(variantId) : metaProductId(productId);
}

/** WordPress'in sanitize_title benzeri: "13 Pudra" → "13-pudra", "Fuşya" → "fusya" */
export function wpSlug(text: unknown): string {
  const map: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', Ç: 'c', Ğ: 'g', İ: 'i', Ö: 'o', Ş: 's', Ü: 'u' };
  return String(text ?? '')
    .replace(/[çğıöşüÇĞİÖŞÜ]/g, (c) => map[c] || c)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
