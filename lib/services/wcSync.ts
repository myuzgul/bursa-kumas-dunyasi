import { normalizeTrAddress } from '../utils/turkeyProvinces';
import { readDb, writeDb } from '@/lib/db/repo';

export interface SyncOptions {
  syncCategories?: boolean;
  syncProducts?: boolean;
  syncOrders?: boolean;
  /** 0 = tüm siparişler */
  orderLimit?: number;
  /** Canlıda yayında olmayan (silinmiş / taslak) ürünleri yeni sitede pasife al */
  deactivateMissing?: boolean;
  ck?: string;
  cs?: string;
  url?: string;
}

const DEFAULT_URL = 'https://bursakumasdunyasi.com';
const DEFAULT_CK = 'ck_6dc86fd48c4761862bd63b1f438cb0738993069c';
const DEFAULT_CS = 'cs_33987a75b760a1664214914a07f6b1f491ee1a41';

async function fetchWc(endpoint: string, options: { ck?: string; cs?: string; url?: string } = {}) {
  const baseUrl = (options.url || DEFAULT_URL).replace(/\/$/, '');
  const ck = options.ck || DEFAULT_CK;
  const cs = options.cs || DEFAULT_CS;

  const separator = endpoint.includes('?') ? '&' : '?';
  const fullUrl = `${baseUrl}/wp-json/wc/v3/${endpoint}${separator}consumer_key=${ck}&consumer_secret=${cs}`;

  const res = await fetch(fullUrl, {
    headers: { 'User-Agent': 'BursaKumasNextSync/1.0' },
    cache: 'no-store',
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`WooCommerce API Error (${res.status}): ${errorText.slice(0, 200)}`);
  }

  const total = Number(res.headers.get('x-wp-total') || 0);
  const totalPages = Number(res.headers.get('x-wp-totalpages') || 1);
  const data = await res.json();

  return { data, total, totalPages };
}

export async function runWooCommerceSync(options: SyncOptions = {}, onProgress?: (msg: string) => void) {
  const log = (msg: string) => {
    if (onProgress) onProgress(msg);
  };

  log('WooCommerce senkronizasyonu başlatılıyor...');
  const db = readDb();

  let categoriesCount = 0;
  let productsCount = 0;
  let variationsCount = 0;
  let ordersCount = 0;

  // 1. KATEGORİLER
  if (options.syncCategories !== false) {
    log('Kategoriler çekiliyor...');
    let page = 1;
    let hasMore = true;
    const allWcCategories: any[] = [];

    while (hasMore) {
      const { data, totalPages } = await fetchWc(`products/categories?per_page=100&page=${page}`, options);
      if (Array.isArray(data) && data.length > 0) {
        allWcCategories.push(...data);
      }
      if (page >= totalPages || data.length === 0) {
        hasMore = false;
      } else {
        page++;
      }
    }

    log(`${allWcCategories.length} kategori bulundu. Dönüştürülüyor...`);

    const existingCats = db.categories || [];
    const catMap = new Map<string, any>();
    existingCats.forEach((c: any) => catMap.set(c.id, c));

    // Priority categories that should show in top menu
    const MENU_SLUGS = new Set([
      'ayrobin-kumaslar',
      'firsat-urunleri',
      'ithal-viskon',
      'viskon-kumaslar',
      'krep-kumaslar',
      'modal',
      'poly-viskon',
      'saten',
      'tensel',
      'nevresimlik',
      'keten',
      'oduncu-kumaslar',
      'tul-perde',
      'muslin',
      'kaz-ayagi'
    ]);

    for (const wcCat of allWcCategories) {
      const catId = `cat-${wcCat.id}`;
      const parentId = wcCat.parent && wcCat.parent > 0 ? `cat-${wcCat.parent}` : null;
      const imageUrl = wcCat.image?.src || '';

      const existing = catMap.get(catId);
      const shouldShowInMenu = existing?.show_in_menu !== undefined 
        ? existing.show_in_menu 
        : (MENU_SLUGS.has(wcCat.slug) ? 1 : 0);

      const categoryObj = {
        id: catId,
        parent_id: parentId,
        name: wcCat.name || '',
        slug: wcCat.slug || '',
        description: wcCat.description ? wcCat.description.replace(/<[^>]*>/g, '').trim() : '',
        image_url: imageUrl || existing?.image_url || '/placeholder.jpg',
        display_order: wcCat.menu_order || existing?.display_order || 0,
        is_active: 1,
        is_featured_home: existing ? (existing.is_featured_home ?? 0) : (MENU_SLUGS.has(wcCat.slug) ? 1 : 0),
        show_in_menu: shouldShowInMenu,
        meta_title: `${wcCat.name} - Bursa Kumaş Dünyası`,
        meta_description: wcCat.description ? wcCat.description.slice(0, 160) : '',
        created_at: existing?.created_at || new Date().toISOString(),
        updated_at: new Date().toISOString(),
        wc_id: wcCat.id,
      };

      catMap.set(catId, categoryObj);
    }

    db.categories = Array.from(catMap.values());
    categoriesCount = allWcCategories.length;
    writeDb(db);
    log(`${categoriesCount} kategori kaydedildi.`);
  }

  // 2. AKTİF ÜRÜNLER & VARYASYONLAR
  if (options.syncProducts !== false) {
    log('Aktif ürünler çekiliyor (status=publish)...');
    let page = 1;
    let hasMore = true;
    const allWcProducts: any[] = [];

    while (hasMore) {
      const { data, totalPages } = await fetchWc(`products?status=publish&per_page=100&page=${page}`, options);
      if (Array.isArray(data) && data.length > 0) {
        allWcProducts.push(...data);
      }
      if (page >= totalPages || data.length === 0) {
        hasMore = false;
      } else {
        page++;
      }
    }

    log(`${allWcProducts.length} aktif ürün bulundu. Varyasyonlar ve kumaş özellikleri çekiliyor...`);

    const existingProducts = db.products || [];
    const prodMap = new Map<string, any>();
    existingProducts.forEach((p: any) => prodMap.set(p.id, p));

    const existingVariants = db.product_variants || [];
    const varMap = new Map<string, any>();
    existingVariants.forEach((v: any) => varMap.set(v.id, v));

    const variableProducts: any[] = [];

    for (let i = 0; i < allWcProducts.length; i++) {
      const p = allWcProducts[i];
      const prodId = `prod-${p.id}`;
      const existing = prodMap.get(prodId);

      const catIds = (p.categories || []).map((c: any) => `cat-${c.id}`);
      const catSlugs = (p.categories || []).map((c: any) => c.slug);
      const catNames = (p.categories || []).map((c: any) => c.name);
      const primaryCatId = catIds[0] || (existing?.category_id || 'cat-81');
      const primaryCatName = catNames[0] || 'Kumaş';

      const regularPrice = Number(p.regular_price || 0);
      const salePrice = Number(p.sale_price || 0);
      const rawPrice = Number(p.price || 0);
      let basePrice = regularPrice > 0 ? regularPrice : rawPrice;
      let discountPrice = (salePrice > 0 && salePrice < basePrice) ? salePrice : (rawPrice > 0 && rawPrice < basePrice ? rawPrice : null);
      if (basePrice <= 0 && rawPrice > 0) basePrice = rawPrice;

      const wcImages = (p.images || []).map((img: any) => img.src);
      // Panelden yeni sunucuya yüklenmiş görseller korunur
      const hasLocalImages = typeof existing?.main_image_url === 'string' && existing.main_image_url.startsWith('/uploads/');
      const images = hasLocalImages ? (existing.images || [existing.main_image_url]) : wcImages;
      const mainImageUrl = hasLocalImages ? existing.main_image_url : (wcImages[0] || existing?.main_image_url || '/placeholder.jpg');

      const isVariable = p.type === 'variable' && Array.isArray(p.variations) && p.variations.length > 0;
      if (isVariable) {
        variableProducts.push(p);
      }

      const attributesObj: Record<string, string[]> = {};
      if (Array.isArray(p.attributes)) {
        for (const attr of p.attributes) {
          if (attr.name && Array.isArray(attr.options)) {
            attributesObj[attr.name] = attr.options;
          }
        }
      }

      const stepMeta = (p.meta_data || []).find((m: any) => m.key === 'woodecimalproduct_step_qnt');
      const minMeta = (p.meta_data || []).find((m: any) => m.key === 'woodecimalproduct_min_qnt');
      const maxMeta = (p.meta_data || []).find((m: any) => m.key === 'woodecimalproduct_max_qnt');

      const meterStep = stepMeta && Number(stepMeta.value) > 0 ? Number(stepMeta.value) : 0.5;
      const minMeter = minMeta && Number(minMeta.value) > 0 ? Number(minMeta.value) : 1;
      const maxMeter = maxMeta && Number(maxMeta.value) > 0 ? Number(maxMeta.value) : 100;

      // Stok: WooCommerce'te stok takibi açıksa gerçek metre alınır; kapalıysa uydurma bir sayı (100) YAZILMAZ,
      // ürün "takipsiz" olur ve yalnızca stokta / tükendi durumu kullanılır.
      const isOutOfStock = p.stock_status === 'outofstock';
      const wcManaged = p.manage_stock === true && p.stock_quantity !== null && p.stock_quantity !== undefined;
      const stockMeter: number | null = isOutOfStock
        ? 0
        : wcManaged
          ? Math.max(0, Number(p.stock_quantity))
          : null;
      const trackStock = isOutOfStock || wcManaged ? 1 : 0;

      const productObj = {
        id: prodId,
        category_id: primaryCatId,
        category_ids: catIds,
        category_slugs: catSlugs,
        category_name: primaryCatName,
        sku: p.sku || `BKD-${p.id}`,
        barcode: '',
        name: p.name || '',
        slug: p.slug || '',
        short_description: p.short_description ? p.short_description.replace(/<[^>]*>/g, '').trim() : '',
        description: p.description ? p.description.replace(/<[^>]*>/g, '').trim() : '',
        technical_specs: existing?.technical_specs || {},
        attributes: attributesObj,
        base_price: basePrice,
        discount_price: discountPrice,
        tax_rate: 20,
        is_meter_sale: 1,
        min_order_meter: minMeter,
        meter_step: meterStep,
        max_order_meter: maxMeter,
        stock_meter: stockMeter,
        track_stock: trackStock,
        stock_status: p.stock_status || (stockMeter === null || stockMeter > 0 ? 'instock' : 'outofstock'),
        has_variants: isVariable ? 1 : 0,
        main_image_url: mainImageUrl,
        images: images.length > 0 ? images : [mainImageUrl],
        youtube_url: existing?.youtube_url || '',
        wc_synced_at: new Date().toISOString(),
        badge_ids: existing?.badge_ids || (p.featured ? ['badge-cok-satan'] : []),
        is_active: 1,
        is_archived: 0,
        is_featured: p.featured ? 1 : (existing?.is_featured || 0),
        is_bestseller: existing?.is_bestseller || 0,
        is_new: existing?.is_new || 0,
        vitrin_order: existing?.vitrin_order || 0,
        meta_title: `${p.name} - Metre Fiyatı | Bursa Kumaş Dünyası`,
        meta_description: p.short_description ? p.short_description.replace(/<[^>]*>/g, '').trim().slice(0, 160) : '',
        canonical_url: `/urun/${p.slug || p.id}`,
        created_at: p.date_created || existing?.created_at || new Date().toISOString(),
        updated_at: new Date().toISOString(),
        wc_id: p.id,
      };

      prodMap.set(prodId, productObj);

      if ((i + 1) % 20 === 0 || i + 1 === allWcProducts.length) {
        log(`Ürün işleniyor: ${i + 1} / ${allWcProducts.length}`);
      }
    }

    // Canlı sitede artık yayında olmayan ürünleri pasife al (yerel olarak eklenen ürünlere dokunulmaz)
    if (options.deactivateMissing !== false) {
      const liveIds = new Set(allWcProducts.map((p: any) => `prod-${p.id}`));
      const linked = Array.from(prodMap.values()).filter((p: any) => p.wc_id);
      // Güvenlik: API eksik yanıt verdiyse toplu pasifleştirme yapma
      if (allWcProducts.length >= Math.max(10, Math.floor(linked.length * 0.5))) {
        let deactivated = 0;
        for (const p of linked) {
          if (!liveIds.has(p.id) && p.is_active === 1) {
            p.is_active = 0;
            p.wc_unpublished_at = new Date().toISOString();
            deactivated++;
          }
        }
        if (deactivated > 0) log(`${deactivated} ürün canlı sitede yayında olmadığı için pasife alındı.`);
      } else {
        log('Uyarı: Canlı siteden beklenenden az ürün geldi; pasife alma işlemi güvenlik için atlandı.');
      }
    }

    // Persist all products immediately before variations so data is 100% safe
    db.products = Array.from(prodMap.values());
    productsCount = allWcProducts.length;
    writeDb(db);
    log(`${productsCount} ürün temel bilgileri kaydedildi. Varyasyonlar işleniyor (${variableProducts.length} varyasyonlu ürün)...`);

    // Process variations in small batches of 4
    for (let i = 0; i < variableProducts.length; i += 4) {
      const batch = variableProducts.slice(i, i + 4);
      await Promise.all(
        batch.map(async (vp) => {
          try {
            const { data: variationsData } = await fetchWc(`products/${vp.id}/variations?per_page=100`, options);
            if (Array.isArray(variationsData)) {
              // Canlıda silinmiş varyasyonları pasife al
              const liveVarIds = new Set(variationsData.map((v: any) => `var-${vp.id}-${v.id}`));
              for (const ev of Array.from(varMap.values())) {
                if (ev.product_id === `prod-${vp.id}` && ev.wc_id && !liveVarIds.has(ev.id)) ev.is_active = 0;
              }
              for (const v of variationsData) {
                const varId = `var-${vp.id}-${v.id}`;
                const varPrice = Number(v.regular_price || v.price || vp.regular_price || vp.price || 0);
                const varDiscount = v.sale_price ? Number(v.sale_price) : null;
                // Varyasyon stoğu: takip açıksa gerçek metre; tükendiyse 0; takip kapalıysa takipsiz (null)
                const varOut = v.stock_status === 'outofstock';
                const varManaged = !!v.manage_stock && v.stock_quantity !== null && v.stock_quantity !== undefined;
                const varStock: number | null = varOut ? 0 : varManaged ? Math.max(0, Number(v.stock_quantity)) : null;
                const varImage = v.image?.src || vp.images?.[0]?.src || '/placeholder.jpg';

                const attrTitle = Array.isArray(v.attributes) && v.attributes.length > 0
                  ? v.attributes.map((a: any) => a.option).join(' / ')
                  : `Varyant #${v.id}`;

                const variantObj = {
                  id: varId,
                  product_id: `prod-${vp.id}`,
                  sku: v.sku || `BKD-${vp.id}-${v.id}`,
                  title: attrTitle,
                  price: varPrice,
                  discount_price: varDiscount,
                  stock_meter: varStock,
                  track_stock: varOut || varManaged ? 1 : 0,
                  stock_status: v.stock_status || 'instock',
                  image_url: varImage,
                  is_active: 1,
                  created_at: v.date_created || new Date().toISOString(),
                  wc_id: v.id,
                  wc_parent_id: vp.id,
                };

                varMap.set(varId, variantObj);
                variationsCount++;
              }
            }
          } catch (err: any) {
            log(`Uyarı: Ürün #${vp.id} varyasyonları atlandı: ${err.message}`);
          }
        })
      );
    }

    db.product_variants = Array.from(varMap.values());
    writeDb(db);
    log(`${productsCount} aktif ürün ve ${variationsCount} varyasyon güncellendi.`);
  }

  // 3. SİPARİŞLER
  if (options.syncOrders !== false) {
    const limit = options.orderLimit === 0 ? 100000 : options.orderLimit || 100;
    log(options.orderLimit === 0 ? 'Tüm siparişler çekiliyor...' : `Siparişler çekiliyor (Son ${limit} sipariş)...`);

    let page = 1;
    let fetchedCount = 0;
    const allWcOrders: any[] = [];

    while (fetchedCount < limit) {
      const perPage = Math.min(100, limit - fetchedCount);
      const { data, totalPages } = await fetchWc(`orders?per_page=${perPage}&page=${page}`, options);

      if (Array.isArray(data) && data.length > 0) {
        allWcOrders.push(...data.filter((o: any) => o.status !== 'checkout-draft' && o.status !== 'trash'));
        fetchedCount += data.length;
      }

      if (page >= totalPages || data.length === 0) {
        break;
      } else {
        page++;
        if (page % 5 === 0) log(`Sipariş sayfası ${page} / ${totalPages} çekiliyor...`);
      }
    }

    log(`${allWcOrders.length} sipariş bulundu. Dönüştürülüyor...`);

    const existingOrders = db.orders || [];
    const orderMap = new Map<string, any>();
    existingOrders.forEach((o: any) => orderMap.set(o.id, o));

    const existingOrderItems = db.order_items || [];
    const itemMap = new Map<string, any>();
    existingOrderItems.forEach((it: any) => itemMap.set(it.id, it));

    for (const o of allWcOrders) {
      const orderId = `ord-wc-${o.id}`;
      const customerFullName = [o.billing?.first_name, o.billing?.last_name].filter(Boolean).join(' ') || 'Müşteri';

      const existingOrder = orderMap.get(orderId);
      let localStatus = 'Siparis_Alindi';
      if (o.status === 'completed') {
        localStatus = 'Kargoya_Verildi';
      } else if (o.status === 'processing') {
        localStatus = 'Hazirlaniyor';
      } else if (o.status === 'cancelled' || o.status === 'failed' || o.status === 'refunded') {
        localStatus = 'Iptal_Edildi';
      }
      // Yeni panelde ileri bir aşamaya taşınmış siparişin durumu geri alınmaz
      const LOCAL_ONLY = ['Cikti_Alindi', 'Teslim_Edildi'];
      if (existingOrder && LOCAL_ONLY.includes(existingOrder.status) && localStatus !== 'Iptal_Edildi') {
        localStatus = existingOrder.status;
      }

      const orderObj = {
        id: orderId,
        order_number: String(o.number || o.id),
        user_id: null,
        is_guest: o.customer_id === 0 ? 1 : 0,
        customer_name: customerFullName,
        customer_email: o.billing?.email || '',
        customer_phone: o.billing?.phone || '',
        shipping_address: normalizeTrAddress({
          fullName: [o.shipping?.first_name, o.shipping?.last_name].filter(Boolean).join(' ') || customerFullName,
          phone: o.shipping?.phone || o.billing?.phone || '',
          city: o.shipping?.city || o.billing?.city || '',
          district: o.shipping?.state || o.billing?.state || '',
          addressLine: [o.shipping?.address_1, o.shipping?.address_2].filter(Boolean).join(' ') || o.billing?.address_1 || '',
          postalCode: o.shipping?.postcode || o.billing?.postcode || '',
          isCorporate: Boolean(o.billing?.company),
          companyName: o.billing?.company || '',
          taxNumber: '',
          taxOffice: '',
        }),
        billing_address: normalizeTrAddress({
          fullName: customerFullName,
          phone: o.billing?.phone || '',
          city: o.billing?.city || '',
          district: o.billing?.state || '',
          addressLine: [o.billing?.address_1, o.billing?.address_2].filter(Boolean).join(' ') || '',
          postalCode: o.billing?.postcode || '',
          isCorporate: Boolean(o.billing?.company),
          companyName: o.billing?.company || '',
          taxNumber: '',
          taxOffice: '',
        }),
        subtotal: Number(o.total) - Number(o.shipping_total || 0),
        discount_total: Number(o.discount_total || 0),
        payment_discount: 0,
        payment_fee: 0,
        coupon_code: (o.coupon_lines && o.coupon_lines[0]?.code) || null,
        shipping_total: Number(o.shipping_total || 0),
        tax_total: Number(o.total_tax || 0),
        grand_total: Number(o.total || 0),
        status: localStatus,
        payment_status: o.status === 'refunded' ? 'refunded' : ['completed', 'processing'].includes(o.status) ? 'paid' : 'pending',
        wc_status: o.status,
        payment_method: o.payment_method || 'paytr',
        order_notes: o.customer_note || '',
        // Yeni panelde girilmiş kargo / fatura bilgileri korunur
        carrier_name: existingOrder?.carrier_name || '',
        tracking_number: existingOrder?.tracking_number || '',
        tracking_url: existingOrder?.tracking_url || '',
        invoice_status: existingOrder?.invoice_status || 'pending',
        invoice_number: existingOrder?.invoice_number || '',
        admin_notes: existingOrder?.admin_notes,
        created_at: o.date_created || new Date().toISOString(),
        updated_at: o.date_modified || new Date().toISOString(),
        wc_id: o.id,
      };

      orderMap.set(orderId, orderObj);

      if (Array.isArray(o.line_items)) {
        // Siparişin eski kalemlerini temizle (canlıda düzenlenmiş olabilir)
        for (const [k, v] of Array.from(itemMap.entries())) {
          if (v.order_id === orderId) itemMap.delete(k);
        }
        for (const it of o.line_items) {
          const itemId = `item-wc-${it.id}`;
          const prodId = `prod-${it.product_id}`;
          const varId = it.variation_id ? `var-${it.product_id}-${it.variation_id}` : null;

          const itemObj = {
            id: itemId,
            order_id: orderId,
            product_id: prodId,
            variant_id: varId,
            product_name: it.name || 'Kumaş',
            sku: it.sku || `BKD-${it.product_id}`,
            meter_quantity: Number(it.quantity || 1),
            // Raporlarla uyumlu olsun diye satır tutarı KDV dahil tutulur (sitedeki siparişlerle aynı)
            unit_price: Number(it.quantity) > 0
              ? Number(((Number(it.total || 0) + Number(it.total_tax || 0)) / Number(it.quantity)).toFixed(4))
              : Number(it.price || 0),
            total_price: Number((Number(it.total || 0) + Number(it.total_tax || 0)).toFixed(2)),
            net_total: Number(it.total || 0),
            line_tax: Number(it.total_tax || 0),
            tax_rate: 20,
            image_url: it.image?.src || '/placeholder.jpg',
            created_at: o.date_created || new Date().toISOString(),
          };

          itemMap.set(itemId, itemObj);
        }
      }
    }

    db.orders = Array.from(orderMap.values());
    db.order_items = Array.from(itemMap.values());
    ordersCount = allWcOrders.length;
    log(`${ordersCount} sipariş senkronize edildi.`);
  }

  writeDb(db);
  log('Senkronizasyon tamamlandı ve veritabanı başarıyla güncellendi!');

  return {
    success: true,
    categoriesCount,
    productsCount,
    variationsCount,
    ordersCount,
  };
}
