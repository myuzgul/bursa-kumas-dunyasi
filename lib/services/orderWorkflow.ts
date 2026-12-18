import { dbRepo } from '../db/repo';
import { computePromotions, recordPromotionUsage, releasePromotionUsage } from './promotions';
import { computeOrderTotals } from './cartQuote';
import { getTransparentCargoOption } from './shippingSettings';
import { resolveAcceptedOutlet, buildOutletOrderLine, commitOutletSale, releaseOutletSale } from './outlet';
import { onOrderCreated } from './liveStats';
import { getCostMap } from './productCosts';
import { sendSmsNotification } from './notifications';
import { sendOrderConfirmationEmails, sendOrderShippedEmail } from './orderEmails';
import { getPublicCarriers, codTypeFor } from './navlungo';
import { createParkBulutInvoice, buildInvoicePayloadFromOrder, getInvoiceSettings } from './invoice';
import { queryPayTRPaymentStatus } from './paytr';

export interface CheckoutCustomerData {
  fullName: string;
  email: string;
  phone: string;
  addressTitle?: string;
  city: string;
  district: string;
  addressLine: string;
  postalCode?: string;
  isCorporate?: boolean;
  companyName?: string;
  taxNumber?: string;
  taxOffice?: string;
  orderNotes?: string;
  /** Fatura adresi teslimat adresinden farklıysa */
  billingDifferent?: boolean;
  billingFullName?: string;
  billingCity?: string;
  billingDistrict?: string;
  billingAddressLine?: string;
}

export interface CheckoutItem {
  productId: string;
  variantId?: string;
  meterQuantity: number;
}

export interface CreateOrderParams {
  customer: CheckoutCustomerData;
  items: CheckoutItem[];
  couponCode?: string;
  paymentMethod?: string;
  userId?: string;
  /** Kupon/kampanya müşteri kontrolleri için sunucuda (oturum çerezinden) belirlenen üye kimliği */
  promoUserId?: string | null;
  /** Ödeme sayfasında kabul edilen outlet fırsatı */
  outlet?: { reservationId?: string; sessionId?: string } | null;
  /** Canlı sepet istatistiği ziyaretçi kimliği (sepeti "sipariş verildi" işaretlemek için) */
  analyticsSid?: string | null;
  /** Müşterinin seçtiği kargo firması (Navlungo ayarlarındaki anahtar: mng, ptt ...) */
  shippingCarrier?: string;
  /** Siparişin geldiği kanal (ör. 'kumas_danismani'); boşsa site ödeme sayfası */
  source?: string;
  /** Müşteri ödeme sayfasında şeffaf kargo istedi mi */
  transparentCargo?: boolean;
}

function checkoutError(message: string, code: string): Error {
  const err: any = new Error(message);
  err.code = code;
  return err;
}

export function isCancelledOrderStatus(status: any): boolean {
  const s = String(status || '');
  return s.startsWith('Iptal') || s.startsWith('Iade');
}

export function generateOrderNumber(dbArg?: any): string {
  // Çağıran zaten veritabanını okuduysa tekrar okunmaz (sipariş verme hızlanır)
  const db = dbArg || dbRepo.read();
  const BASE_START_NUMBER = 12354;
  
  if (!db.orders || db.orders.length === 0) {
    return BASE_START_NUMBER.toString();
  }

  // Find the highest numeric 5-digit order number
  let maxOrderNum = BASE_START_NUMBER - 1;

  for (const order of db.orders) {
    if (order.order_number) {
      const trimmed = String(order.order_number).replace(/[^0-9]/g, '');
      const num = parseInt(trimmed, 10);
      if (!isNaN(num) && num >= BASE_START_NUMBER && num < 999999) {
        if (num > maxOrderNum) {
          maxOrderNum = num;
        }
      }
    }
  }

  return (maxOrderNum + 1).toString();
}

export async function processCheckoutOrder(params: CreateOrderParams) {
  const db = dbRepo.read();

  if (!params.items || params.items.length === 0) {
    throw new Error('Sepetinizde ürün bulunmamaktadır.');
  }

  // 1. Verify products & stock server-side
  let calculatedSubtotal = 0;
  const orderItemsData: any[] = [];
  const costMap = getCostMap(db);

  for (const item of params.items) {
    const product = db.products.find((p: any) => p.id === item.productId && p.is_active === 1);
    if (!product) {
      throw new Error(`Ürün bulunamadı veya satışta değil: ${item.productId}`);
    }

    let unitPrice = product.discount_price || product.base_price;
    let variantTitle = '';
    let productSku = product.sku;
    let productImage = product.main_image_url;

    if (item.variantId) {
      const variant = db.product_variants.find(
        (v: any) => v.id === item.variantId && v.product_id === product.id && v.is_active === 1
      );
      if (variant) {
        unitPrice = variant.discount_price || variant.price;
        variantTitle = variant.title;
        productSku = variant.sku;
        if (variant.image_url) productImage = variant.image_url;

        // Stock check (only if variant tracks stock)
        const isVariantStockTracked = variant.track_stock === 1 || (variant.stock_meter !== null && variant.stock_meter !== undefined && variant.track_stock !== 0);
        if (isVariantStockTracked) {
          if (Number(variant.stock_meter || 0) <= 0) {
            throw new Error(`${product.name} (${variant.title}) tükendi / stokta kalmadı.`);
          }
          if (Number(variant.stock_meter || 0) < item.meterQuantity) {
            throw new Error(
              `${product.name} (${variant.title}) için talep edilen ${item.meterQuantity}m stokta yok. Mevcut stok: ${variant.stock_meter}m.`
            );
          }
        }
      }
    } else {
      // Stock check (only if product tracks stock)
      const isProductStockTracked = product.track_stock === 1 || (product.stock_meter !== null && product.stock_meter !== undefined && product.track_stock !== 0);
      if (isProductStockTracked) {
        if (Number(product.stock_meter || 0) <= 0) {
          throw new Error(`${product.name} tükendi / stokta kalmadı.`);
        }
        if (Number(product.stock_meter || 0) < item.meterQuantity) {
          throw new Error(
            `${product.name} için talep edilen ${item.meterQuantity}m stokta yok. Mevcut stok: ${product.stock_meter}m.`
          );
        }
      }
    }

    const itemTotal = Number((unitPrice * item.meterQuantity).toFixed(2));
    calculatedSubtotal += itemTotal;

    orderItemsData.push({
      id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      product_id: product.id,
      variant_id: item.variantId || null,
      product_name: product.name,
      variant_title: variantTitle,
      product_sku: productSku,
      product_image: productImage,
      meter_quantity: item.meterQuantity,
      unit_price: unitPrice,
      total_price: itemTotal,
      // Kâr raporu için o anki alış fiyatı (sonradan değişse de bu sipariş doğru hesaplanır)
      unit_cost: costMap.has(product.id) ? costMap.get(product.id) : null,
    });
  }

  // 2. Outlet fırsatı (ödeme sayfasında kabul edildiyse) – son kontrol
  let outletOffer: any = null;
  let outletReservation: any = null;
  if (params.outlet && params.outlet.reservationId) {
    const resolved = resolveAcceptedOutlet(db, params.outlet);
    if (!resolved.offer) {
      throw checkoutError(
        resolved.error || 'Outlet fırsatı artık geçerli değil.',
        'OUTLET_UNAVAILABLE'
      );
    }
    outletOffer = resolved.offer;
    outletReservation = resolved.reservation;
    const outletLine = buildOutletOrderLine(db, outletOffer);
    orderItemsData.push(outletLine);
    calculatedSubtotal = Number((calculatedSubtotal + outletLine.total_price).toFixed(2));
  }

  // 3. Sunucu tarafında indirim (Sepette İndirim + Kupon) ve ödeme ayarlamaları
  const promoCustomer = {
    userId: params.promoUserId || params.userId || null,
    email: params.customer.email,
    phone: params.customer.phone,
  };
  const promotions = computePromotions(
    db,
    orderItemsData.map((oi: any) => ({
      product_id: oi.product_id,
      variant_id: oi.variant_id,
      meter_quantity: oi.meter_quantity,
      unit_price: oi.unit_price,
      total_price: oi.total_price,
      is_outlet: oi.is_outlet ? 1 : 0,
    })),
    { couponCode: params.couponCode, customer: promoCustomer }
  );

  if (params.couponCode && String(params.couponCode).trim() && promotions.couponError) {
    throw checkoutError(`Kupon uygulanamadı: ${promotions.couponError}`, 'COUPON_INVALID');
  }

  const finalDiscountTotal = promotions.totalDiscount;
  const paymentMethod = params.paymentMethod || 'paytr';

  // Kargo firması seçimi (Navlungo ayarlarındaki aktif firmalardan)
  const carrierOptions = getPublicCarriers(db);
  let selectedCarrier: any = null;
  if (carrierOptions.enabled) {
    // Artık sunulmayan bir firma seçili kaldıysa (ör. eski "aras") varsayılan firma kullanılır
    const wanted = String(params.shippingCarrier || carrierOptions.default_carrier).toLowerCase();
    selectedCarrier =
      carrierOptions.carriers.find((c) => c.key === wanted) ||
      carrierOptions.carriers.find((c) => c.key === carrierOptions.default_carrier) ||
      null;
    if (!selectedCarrier) {
      throw checkoutError('Lütfen geçerli bir kargo firması seçin.', 'CARRIER_INVALID');
    }
    if (codTypeFor(paymentMethod) && !selectedCarrier.cod) {
      throw checkoutError(
        `${selectedCarrier.label} kapıda ödemeli gönderim yapmıyor. Lütfen başka bir ödeme yöntemi veya kargo firması seçin.`,
        'CARRIER_NO_COD'
      );
    }
  }
  const totals = computeOrderTotals({
    subtotal: calculatedSubtotal,
    totalDiscount: finalDiscountTotal,
    freeShipping: promotions.freeShipping,
    paymentMethod,
    hasItems: orderItemsData.length > 0,
    transparentCargo: params.transparentCargo === true,
  });
  const shippingTotal = totals.shippingTotal;
  const paymentFee = totals.paymentFee;
  const paymentDiscount = totals.paymentDiscount;
  const taxTotal = totals.taxTotal;
  const grandTotal = totals.grandTotal;

  const orderNumber = generateOrderNumber(db);
  const orderId = `ord-${Date.now()}`;

  const addressSnapshot = {
    fullName: params.customer.fullName,
    phone: params.customer.phone,
    city: params.customer.city,
    district: params.customer.district,
    addressLine: params.customer.addressLine,
    postalCode: params.customer.postalCode || '',
    isCorporate: params.customer.isCorporate || false,
    companyName: params.customer.companyName || '',
    taxNumber: params.customer.taxNumber || '',
    taxOffice: params.customer.taxOffice || '',
  };

  const newOrder = {
    id: orderId,
    order_number: orderNumber,
    user_id: params.userId || null,
    is_guest: params.userId ? 0 : 1,
    customer_name: params.customer.fullName,
    customer_email: params.customer.email,
    customer_phone: params.customer.phone,
    shipping_address: addressSnapshot,
    billing_address: params.customer.billingDifferent
      ? {
          ...addressSnapshot,
          fullName: params.customer.billingFullName || addressSnapshot.fullName,
          city: params.customer.billingCity || addressSnapshot.city,
          district: params.customer.billingDistrict || addressSnapshot.district,
          addressLine: params.customer.billingAddressLine || addressSnapshot.addressLine,
          postalCode: '',
        }
      : addressSnapshot,
    billing_different: params.customer.billingDifferent ? 1 : 0,
    subtotal: calculatedSubtotal,
    discount_total: finalDiscountTotal,
    payment_discount: paymentDiscount,
    payment_fee: paymentFee,
    coupon_code: promotions.coupon ? promotions.coupon.code : null,
    coupon_id: promotions.coupon ? promotions.coupon.id : null,
    coupon_discount_total: promotions.couponDiscount,
    free_shipping_coupon: promotions.freeShipping ? 1 : 0,
    cart_discount_total: promotions.cartDiscount,
    cart_discount_rule_id: promotions.cartRule ? promotions.cartRule.id : null,
    cart_discount_label: promotions.cartRule ? promotions.cartRule.label : null,
    outlet_offer_id: outletOffer ? outletOffer.id : null,
    outlet_total: outletOffer ? outletOffer.offer_price : 0,
    shipping_total: shippingTotal,
    // Şeffaf kargo (iş kağıdında belirgin gösterilir)
    transparent_cargo: params.transparentCargo === true && getTransparentCargoOption().active ? 1 : 0,
    transparent_cargo_fee: totals.transparentCargoFee,
    tax_total: taxTotal,
    grand_total: grandTotal,
    status: 'Siparis_Alindi',
    // Kartla ödemede sipariş, PayTR ödemenin alındığını bildirene kadar 'pending' kalır
    payment_status: 'pending',
    // Kartla ödemede: ödeme onayı gelene kadar listede/raporlarda görünmez
    awaiting_payment: paymentMethod === 'paytr' ? 1 : 0,
    analytics_sid: paymentMethod === 'paytr' ? params.analyticsSid || null : undefined,
    payment_method: paymentMethod,
    order_source: params.source || 'web',
    order_notes: params.customer.orderNotes || '',
    carrier_name: selectedCarrier ? selectedCarrier.label : '',
    shipping_carrier_key: selectedCarrier ? selectedCarrier.key : null,
    tracking_number: '',
    tracking_url: '',
    invoice_status: 'pending',
    invoice_number: '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // 3. Atomic stock deduction and DB persistence
  db.orders.unshift(newOrder);

  for (const oi of orderItemsData) {
    oi.order_id = orderId;
    db.order_items.push(oi);

    // Outlet parçaları ayrı stoktur; bağlı ürünün metre stoğundan düşülmez
    if (oi.is_outlet) continue;

    // Deduct stock safely if tracked
    const prod = db.products.find((p: any) => p.id === oi.product_id);
    if (prod) {
      const isProductStockTracked = prod.track_stock === 1 || (prod.stock_meter !== null && prod.stock_meter !== undefined && prod.track_stock !== 0);
      if (isProductStockTracked) {
        const oldStock = Number(prod.stock_meter || 0);
        const newStock = Math.max(0, Number((oldStock - oi.meter_quantity).toFixed(2)));
        prod.stock_meter = newStock;

        if (!db.stock_history) db.stock_history = [];
        db.stock_history.push({
          id: `stk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          product_id: prod.id,
          order_id: orderId,
          old_stock: oldStock,
          change_meter: -oi.meter_quantity,
          new_stock: newStock,
          reason: `Sipariş Satışı #${orderNumber}`,
          created_at: new Date().toISOString(),
        });
      }
    }

    if (oi.variant_id) {
      const vari = db.product_variants.find((v: any) => v.id === oi.variant_id);
      if (vari) {
        const isVariantStockTracked = vari.track_stock === 1 || (vari.stock_meter !== null && vari.stock_meter !== undefined && vari.track_stock !== 0);
        if (isVariantStockTracked) {
          vari.stock_meter = Math.max(0, Number(((vari.stock_meter || 0) - oi.meter_quantity).toFixed(2)));
        }
      }
    }
  }

  // Kupon / kampanya kullanım kayıtları
  recordPromotionUsage(db, promotions, newOrder, promoCustomer);

  // Outlet parçasını satıldı olarak işaretle
  if (outletOffer && outletReservation) {
    commitOutletSale(db, outletOffer, outletReservation, newOrder);
  }

  // Add initial status log
  db.order_status_history.unshift({
    id: `hist-${Date.now()}`,
    order_id: orderId,
    old_status: null,
    new_status: 'Siparis_Alindi',
    changed_by: 'Sistem (Otomatik)',
    notes: `Sipariş oluşturuldu. Toplam: ${grandTotal} TL`,
    created_at: new Date().toISOString(),
  });

  // Save DB
  dbRepo.write(db);

  // Canlı sepet istatistiği: bu ziyaretçinin sepetini "sipariş verildi" olarak işaretle (yalnızca bellek)
  if (paymentMethod !== 'paytr') onOrderCreated(newOrder, params.analyticsSid);
  else trackPendingCardOrder(newOrder.id);

  // Send notifications
  // Müşteriye sipariş onayı + mağazaya yeni sipariş e-postası (arka planda; siparişi bekletmez)
  // Kartla ödemede e-posta, ödeme PayTR'den onaylanınca gönderilir
  if (paymentMethod !== 'paytr') sendOrderConfirmationEmails(newOrder, orderItemsData);

  return {
    success: true,
    order: newOrder,
    items: orderItemsData,
  };
}

export async function updateOrderStatus(orderId: string, newStatus: string, adminName: string, notes?: string) {
  const db = dbRepo.read();
  const order = db.orders.find((o: any) => o.id === orderId);
  if (!order) {
    throw new Error('Sipariş bulunamadı.');
  }

  const oldStatus = order.status;
  order.status = newStatus;
  order.updated_at = new Date().toISOString();

  // İptal / iade: kupon-kampanya kullanımını ve outlet parçasını serbest bırak
  if (isCancelledOrderStatus(newStatus) && !isCancelledOrderStatus(oldStatus)) {
    releasePromotionUsage(db, order);
    releaseOutletSale(db, order);
  }

  // Kargoya verildi: kargo kaydı Navlungo üzerinden açılır (sipariş detayı > Navlungo ile Kargo Oluştur).
  // Takip bilgisi varsa müşteriye SMS gönderilir.
  if (newStatus === 'Kargoya_Verildi' && oldStatus !== 'Kargoya_Verildi') {
    sendOrderShippedEmail(order);
  }
  if (newStatus === 'Kargoya_Verildi' && oldStatus !== 'Kargoya_Verildi' && order.tracking_number) {
    sendSmsNotification({
      phoneNumber: order.customer_phone,
      messageContent: `Bursa Kumaş Dünyası: #${order.order_number} nolu kumaş siparişiniz ${order.carrier_name || 'kargo'} ile sevk edilmiştir. Takip: ${order.tracking_url || order.tracking_number}`,
    });
  }

  // If status changed to Hazirlaniyor / Cikti_Alindi / Fatura
  // Otomatik fatura: yalnızca ayarlarda açıksa ve Park Bulut gerçekten fatura keserse işaretlenir
  if (newStatus === 'Cikti_Alindi' && order.invoice_status !== 'created' && getInvoiceSettings().is_auto_invoice === 1) {
    try {
      const orderItems = (db.order_items || []).filter((it: any) => it.order_id === order.id);
      const invoice = await createParkBulutInvoice(buildInvoicePayloadFromOrder(order, orderItems));
      if (invoice.success && invoice.status === 'created') {
        order.invoice_status = invoice.status;
        order.invoice_number = invoice.invoiceNumber;
      }
    } catch (e: any) {
      console.warn('[fatura] otomatik fatura kesilemedi:', e?.message);
    }
  }

  db.order_status_history.unshift({
    id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    order_id: orderId,
    old_status: oldStatus,
    new_status: newStatus,
    changed_by: adminName || 'Yönetici',
    notes: notes || `Sipariş durumu ${newStatus} olarak güncellendi.`,
    created_at: new Date().toISOString(),
  });

  dbRepo.write(db);
  return order;
}


// ---------------------------------------------------------------------------
// Kartla ödemesi tamamlanmayan siparişler
// ---------------------------------------------------------------------------
const CARD_TIMEOUT_MIN = 40; // PayTR ödeme sayfası 30 dk geçerli; güvenlik payıyla 40 dk
const gCard = globalThis as any;

function trackPendingCardOrder(orderId: string) {
  if (!gCard.__bkdPendingCard) gCard.__bkdPendingCard = new Set<string>();
  gCard.__bkdPendingCard.add(orderId);
  ensureCardCleanupTimer();
}

function ensureCardCleanupTimer() {
  if (gCard.__bkdCardTimer) return;
  gCard.__bkdCardTimer = setInterval(() => {
    try {
      const pending: Set<string> | undefined = gCard.__bkdPendingCard;
      if (!pending || pending.size === 0) return;
      reconcileCardOrders().catch((e) => console.error('[kart] eşitleme hatası', e));
    } catch (e) {
      console.error('[kart] temizleme hatası', e);
    }
  }, 5 * 60 * 1000);
  if (typeof gCard.__bkdCardTimer?.unref === 'function') gCard.__bkdCardTimer.unref();
}

/**
 * Ödenmemiş kart siparişini iptal eder: düşülen stok geri eklenir, kupon/kampanya ve outlet serbest bırakılır.
 * Veritabanını YAZMAZ; çağıran yazar.
 */
export function abandonCardOrder(db: any, order: any, reason: string) {
  if (!order || order.payment_status === 'paid') return false;
  // Zaten iptal edilmişse tekrar işlem yapılmaz (aynı bildirim defalarca gelebilir; stok iki kez iade edilmez)
  if (Number(order.abandoned_card) === 1) return false;
  const now = new Date().toISOString();
  const items = (db.order_items || []).filter((i: any) => i.order_id === order.id);
  const history = db.stock_history || [];
  for (const oi of items) {
    if (oi.is_outlet) continue;
    const deducted = history.some((h: any) => h.order_id === order.id && h.product_id === oi.product_id);
    const prod = (db.products || []).find((p: any) => p.id === oi.product_id);
    if (prod && deducted) {
      const oldStock = Number(prod.stock_meter || 0);
      const newStock = Number((oldStock + Number(oi.meter_quantity || 0)).toFixed(2));
      prod.stock_meter = newStock;
      history.push({
        id: `stk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        product_id: prod.id,
        order_id: order.id,
        old_stock: oldStock,
        change_meter: Number(oi.meter_quantity || 0),
        new_stock: newStock,
        reason: `Kart ödemesi tamamlanmadı, stok iade #${order.order_number}`,
        created_at: now,
      });
    }
    if (oi.variant_id) {
      const vari = (db.product_variants || []).find((v: any) => v.id === oi.variant_id);
      const tracked = vari && (vari.track_stock === 1 || (vari.stock_meter !== null && vari.stock_meter !== undefined && vari.track_stock !== 0));
      if (vari && tracked) vari.stock_meter = Number((Number(vari.stock_meter || 0) + Number(oi.meter_quantity || 0)).toFixed(2));
    }
  }
  if (db.stock_history) db.stock_history = history;
  try {
    releasePromotionUsage(db, order);
  } catch {}
  try {
    releaseOutletSale(db, order);
  } catch {}
  const oldStatus = order.status;
  order.status = 'Iptal_Edildi';
  order.payment_status = 'failed';
  order.awaiting_payment = 0;
  order.abandoned_card = 1;
  order.updated_at = now;
  db.order_status_history.unshift({
    id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    order_id: order.id,
    old_status: oldStatus,
    new_status: 'Iptal_Edildi',
    changed_by: 'Sistem (Kart ödemesi)',
    notes: reason,
    created_at: now,
  });
  const pending: Set<string> | undefined = gCard.__bkdPendingCard;
  pending?.delete(order.id);
  return true;
}

/** Süresi dolan ödenmemiş kart siparişlerini iptal eder. Değişiklik yoksa yazmaz. */
export function cleanupAbandonedCardOrders(): number {
  const db = dbRepo.read();
  const limit = Date.now() - CARD_TIMEOUT_MIN * 60 * 1000;
  let changed = 0;
  const stillPending = new Set<string>();
  for (const o of db.orders || []) {
    if (Number(o.awaiting_payment) !== 1) continue;
    const t = Date.parse(o.created_at || '');
    if (Number.isFinite(t) && t < limit) {
      if (abandonCardOrder(db, o, 'Kart ödemesi 40 dakika içinde tamamlanmadı; sipariş otomatik iptal edildi, stok geri eklendi.')) changed++;
    } else {
      stillPending.add(o.id);
    }
  }
  if (changed > 0) dbRepo.write(db);
  gCard.__bkdPendingCard = stillPending;
  if (stillPending.size > 0) ensureCardCleanupTimer();
  return changed;
}


/**
 * Kart siparişini "ödendi" yapar (PayTR bildirimi veya durum sorgusuyla).
 * Süresi dolduğu için iptal edilmişse yeniden açılır ve iade edilen stok tekrar düşülür.
 * Veritabanını YAZMAZ; çağıran yazar. Dönüş: daha önce ödenmemişse true.
 */
export function markCardOrderPaid(db: any, order: any, note: string): boolean {
  if (!order || order.payment_status === 'paid') return false;
  const now = new Date().toISOString();
  const wasAbandoned = Number(order.abandoned_card) === 1;
  if (wasAbandoned) {
    const items = (db.order_items || []).filter((i: any) => i.order_id === order.id);
    const history = db.stock_history || [];
    for (const oi of items) {
      if (oi.is_outlet) continue;
      const restored = history.some(
        (h: any) => h.order_id === order.id && h.product_id === oi.product_id && String(h.reason || '').includes('stok iade')
      );
      const prod = (db.products || []).find((p: any) => p.id === oi.product_id);
      if (prod && restored) {
        const oldStock = Number(prod.stock_meter || 0);
        const newStock = Number(Math.max(0, oldStock - Number(oi.meter_quantity || 0)).toFixed(2));
        prod.stock_meter = newStock;
        history.push({
          id: `stk-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          product_id: prod.id,
          order_id: order.id,
          old_stock: oldStock,
          change_meter: -Number(oi.meter_quantity || 0),
          new_stock: newStock,
          reason: `Geç gelen kart ödemesi, stok yeniden düşüldü #${order.order_number}`,
          created_at: now,
        });
      }
      if (oi.variant_id && restored) {
        const vari = (db.product_variants || []).find((v: any) => v.id === oi.variant_id);
        const tracked = vari && (vari.track_stock === 1 || (vari.stock_meter !== null && vari.stock_meter !== undefined && vari.track_stock !== 0));
        if (vari && tracked) vari.stock_meter = Number(Math.max(0, Number(vari.stock_meter || 0) - Number(oi.meter_quantity || 0)).toFixed(2));
      }
    }
    if (db.stock_history) db.stock_history = history;
    order.status = 'Siparis_Alindi';
  }
  order.payment_status = 'paid';
  order.payment_method = 'paytr';
  order.awaiting_payment = 0;
  order.abandoned_card = 0;
  order.updated_at = now;
  if (!db.order_status_history) db.order_status_history = [];
  db.order_status_history.unshift({
    id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    order_id: order.id,
    old_status: wasAbandoned ? 'Iptal_Edildi' : order.status,
    new_status: order.status,
    changed_by: 'PayTR',
    notes: note + (wasAbandoned ? ' Sipariş yeniden açıldı, stok tekrar düşüldü.' : ''),
    created_at: now,
  });
  const pending: Set<string> | undefined = gCard.__bkdPendingCard;
  pending?.delete(order.id);
  return true;
}

/**
 * Kart siparişlerini PayTR ile eşitler:
 *  - ödeme bekleyen siparişler ve son 3 günde "tamamlanmadı" diye iptal edilenler PayTR'ye sorulur,
 *  - PayTR "ödendi" diyorsa sipariş ödendi yapılır (bildirim gelmese bile),
 *  - ödenmemiş ve 40 dakikayı geçmiş olanlar iptal edilir.
 * Sorgular bittikten sonra veritabanı TAZE okunup yazılır (bu arada gelen siparişler ezilmez).
 */
export async function reconcileCardOrders(): Promise<{ checked: number; recovered: string[]; cancelled: string[]; errors: string[] }> {
  const g = gCard;
  if (g.__bkdCardReconcileRunning) return { checked: 0, recovered: [], cancelled: [], errors: ['zaten çalışıyor'] };
  g.__bkdCardReconcileRunning = true;
  try {
    const snap = dbRepo.read();
    const now = Date.now();
    const limit = now - CARD_TIMEOUT_MIN * 60 * 1000;
    const since = now - 3 * 24 * 3600 * 1000;
    const candidates = (snap.orders || []).filter((o: any) => {
      if (o.payment_method !== 'paytr' || o.payment_status === 'paid') return false;
      if (Number(o.awaiting_payment) === 1) return true;
      const t = Date.parse(o.created_at || '');
      return Number(o.abandoned_card) === 1 && Number.isFinite(t) && t >= since;
    });
    const results: Array<{ id: string; paid: boolean; amountTL: number | null; error?: string }> = [];
    for (const o of candidates) {
      const r = await queryPayTRPaymentStatus(String(o.order_number));
      results.push({ id: o.id, paid: r.paid, amountTL: r.amountTL, error: r.error });
    }

    const db = dbRepo.read();
    const recovered: any[] = [];
    const cancelled: string[] = [];
    const errors: string[] = [];
    const stillPending = new Set<string>();
    for (const r of results) {
      const o = (db.orders || []).find((x: any) => x.id === r.id);
      if (!o || o.payment_status === 'paid') continue;
      if (r.paid) {
        const totalOk = r.amountTL === null || r.amountTL + 0.01 >= Number(o.grand_total) || r.amountTL / 100 + 0.01 >= Number(o.grand_total);
        if (!totalOk) {
          errors.push(`#${o.order_number}: PayTR'de ödenen tutar (${r.amountTL}) sipariş tutarından az, elle kontrol edin`);
          o.awaiting_payment = 0;
          o.abandoned_card = 0;
          continue;
        }
        if (markCardOrderPaid(db, o, `PayTR ödeme durum sorgusu: ödeme başarılı${r.amountTL !== null ? ` (${r.amountTL} TL)` : ''}.`)) recovered.push(o);
      } else if (Number(o.awaiting_payment) === 1) {
        const t = Date.parse(o.created_at || '');
        // PayTR'ye ulaşılamadıysa (ağ hatası / bilgiler eksik) iptal etme, sonra tekrar dene
        const unreachable = !!r.error && /fetch|timeout|ağ|network|girilmemiş|başarısız/i.test(r.error);
        if (Number.isFinite(t) && t < limit && !unreachable) {
          if (abandonCardOrder(db, o, 'Kart ödemesi 40 dakika içinde tamamlanmadı (PayTR sorgusu: ödeme yok); sipariş otomatik iptal edildi, stok geri eklendi.')) cancelled.push(o.order_number);
        } else {
          stillPending.add(o.id);
        }
      }
    }
    if (recovered.length || cancelled.length || errors.length) dbRepo.write(db);
    g.__bkdPendingCard = stillPending;
    if (stillPending.size > 0) ensureCardCleanupTimer();

    // Kurtarılan siparişler için onay e-postası + canlı istatistik
    for (const o of recovered) {
      try {
        const items = (db.order_items || []).filter((i: any) => i.order_id === o.id);
        sendOrderConfirmationEmails(o, items);
        onOrderCreated(o, o.analytics_sid);
      } catch {}
    }
    return { checked: candidates.length, recovered: recovered.map((o) => o.order_number), cancelled, errors };
  } finally {
    g.__bkdCardReconcileRunning = false;
  }
}
