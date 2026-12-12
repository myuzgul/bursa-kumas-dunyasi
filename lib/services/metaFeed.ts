/**
 * Meta (Facebook/Instagram) ürün kataloğu XML akışı.
 *
 * Eski mağazanın katalog akışıyla (PixelYourSite "Aktif Katalog") AYNI kimlik ve biçimde üretilir:
 *  - basit ürün:   g:id = ürün numarası, g:item_group_id = ürün numarası
 *  - varyasyon:    g:id = varyasyon numarası, g:item_group_id = ana ürün numarası
 * Böylece Meta'daki katalog, ürün setleri ve reklamlar hiçbir değişiklik olmadan çalışmaya devam eder.
 * Görseller Meta'nın istediği JPEG biçiminde sunulur (/feed-img/...).
 */
import { dbRepo } from '../db/repo';
import { metaProductId, metaVariantId } from '../analytics/metaIds';
import { isInStock } from './showcaseSettings';

export const SITE_URL = (process.env.SITE_URL || 'https://bursakumasdunyasi.com').replace(/\/+$/, '');

const xmlText = (v: any) =>
  String(v ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
const cdata = (v: any) => `<![CDATA[ ${String(v ?? '').replace(/]]>/g, ']]&gt;')} ]]>`;
const money = (n: any) => `${Number(n || 0).toFixed(2)} TRY`;

/** Katalog için JPEG görsel adresi */
export function feedImageUrl(src: any): string {
  const s = String(src || '');
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.startsWith('/uploads/')) return `${SITE_URL}/feed-img${s.replace(/\.(webp|png|jpe?g|gif|avif)$/i, '')}.jpg`;
  return `${SITE_URL}${s.startsWith('/') ? '' : '/'}${s}`;
}

function categoryPath(db: any, catId: string) {
  const byId = new Map<string, any>((db.categories || []).map((c: any) => [c.id, c]));
  const names: string[] = [];
  let cur = byId.get(catId);
  let guard = 0;
  while (cur && guard++ < 5) {
    names.unshift(cur.name);
    cur = cur.parent_id ? byId.get(cur.parent_id) : null;
  }
  return names.join(' > ');
}

const variantInStock = (v: any, p: any) => {
  if (v.is_active === 0) return false;
  if (v.stock_status === 'outofstock') return false;
  const tracked = v.track_stock === 1 || (v.stock_meter !== null && v.stock_meter !== undefined && v.track_stock !== 0);
  if (tracked) return Number(v.stock_meter || 0) > 0;
  return isInStock(p);
};

function priceTags(regular: number, sale: number | null) {
  const r = Number(regular) || 0;
  const s = sale !== null && sale !== undefined && Number(sale) > 0 && Number(sale) < r ? Number(sale) : null;
  return `<g:price>${money(r || s)}</g:price>${s ? `\n<g:sale_price>${money(s)}</g:sale_price>` : ''}`;
}

let cache: { key: any; xml: string } | null = null;

export function buildMetaFeedXml(): string {
  const db: any = dbRepo.readCatalog();
  if (cache && cache.key === db) return cache.xml;

  const variantsByProduct = new Map<string, any[]>();
  for (const v of db.product_variants || []) {
    const arr = variantsByProduct.get(v.product_id);
    if (arr) arr.push(v);
    else variantsByProduct.set(v.product_id, [v]);
  }

  const items: string[] = [];
  for (const p of db.products || []) {
    if (p.is_active !== 1 || p.is_archived === 1 || !p.slug) continue;
    const groupId = metaProductId(p.id);
    const desc = String(p.short_description || p.description || p.name || '').replace(/<[^>]*>/g, ' ').trim() || p.name;
    const productType = categoryPath(db, p.category_id);
    const link = `${SITE_URL}/urun/${p.slug}`;
    const variants = (variantsByProduct.get(p.id) || []).filter((v: any) => v.is_active !== 0);

    const common = (id: string, title: string, url: string, image: string, price: string, available: boolean) =>
      `<item>
<g:id>${xmlText(id)}</g:id>
<g:quantity_to_sell_on_facebook>5</g:quantity_to_sell_on_facebook>
<g:description>${cdata(desc)}</g:description>
<g:condition>new</g:condition>
<g:mpn>${xmlText(id)}</g:mpn>
<g:title>${xmlText(title)}</g:title>
<g:availability>${available ? 'in stock' : 'out of stock'}</g:availability>
${price}
<g:link>${cdata(url)}</g:link>
<g:image_link>${cdata(feedImageUrl(image))}</g:image_link>
<g:item_group_id>${xmlText(groupId)}</g:item_group_id>
${productType ? `<g:product_type>${xmlText(productType)}</g:product_type>\n` : ''}</item>`;

    if (Number(p.has_variants) === 1 && variants.length > 0) {
      for (const v of variants) {
        const id = metaVariantId(v.id);
        items.push(
          common(
            id,
            p.name,
            `${link}?v=${encodeURIComponent(id)}`,
            v.image_url && !String(v.image_url).includes('placeholder') ? v.image_url : p.main_image_url,
            priceTags(v.price || p.base_price, v.discount_price),
            variantInStock(v, p)
          )
        );
      }
    } else {
      items.push(common(groupId, p.name, link, p.main_image_url, priceTags(p.base_price, p.discount_price), isInStock(p)));
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
<channel>
<title>${cdata('Bursa Kumaş Dünyası Products')}</title>
<link>${cdata(`${SITE_URL}/`)}</link>
<description>Bursa Kumaş Dünyası ürün kataloğu</description>
${items.join('\n')}
</channel>
</rss>`;
  cache = { key: db, xml };
  return xml;
}
