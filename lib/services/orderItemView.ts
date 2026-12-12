/**
 * Sipariş kalemlerini panelde göstermek için tamamlar.
 * Canlı siteden aktarılan siparişlerde görsel ve ürün kodu farklı alan adlarında tutuluyor
 * (image_url / sku); sitede verilen siparişlerde product_image / product_sku. Görsel hiç yoksa
 * ürünün güncel kapak fotoğrafı kullanılır.
 */
const isUsable = (u: any) => typeof u === 'string' && u.trim() !== '' && !u.includes('placeholder');

export function buildProductLookup(db: any) {
  const products = new Map<string, any>();
  for (const p of db.products || []) products.set(p.id, p);
  const variants = new Map<string, any>();
  for (const v of db.product_variants || []) variants.set(v.id, v);
  return { products, variants };
}

export function enrichOrderItem(it: any, lookup: ReturnType<typeof buildProductLookup>) {
  const p = lookup.products.get(it.product_id);
  const v = it.variant_id ? lookup.variants.get(it.variant_id) : null;
  const image = [it.product_image, it.image_url, v?.image_url, p?.main_image_url].find(isUsable) || '';
  return {
    ...it,
    product_image: image,
    product_sku: it.product_sku || it.sku || v?.sku || p?.sku || '',
  };
}
