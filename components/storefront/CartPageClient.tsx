'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Trash2, Plus, Minus, ShoppingBag, ArrowRight, ArrowLeft, ShieldCheck, Truck, Tag, Gift, AlertCircle } from 'lucide-react';
import { useCart } from './CartContext';
import { formatCurrency } from '@/lib/services/meterEngine';
import { useCartQuote, fetchCartQuote } from './useCartQuote';
import { metaItemId } from '@/lib/analytics/metaIds';

const PLACEHOLDER = '/placeholder.jpg';

export function CartPageClient() {
  const { items, removeItem, updateMeter, subtotal, totalMeters, couponCode, setCouponCode, closeCart } = useCart();
  const [ready, setReady] = useState(false);
  const [couponInput, setCouponInput] = useState(couponCode);
  const [couponStatus, setCouponStatus] = useState<{ message: string; success: boolean } | null>(null);
  const [isApplying, setIsApplying] = useState(false);
  const [shippingSettings, setShippingSettings] = useState<{ free_shipping_threshold: number; shipping_cost: number } | null>(null);
  const trackedRef = useRef(false);

  const { quote } = useCartQuote(items, { couponCode, enabled: ready });

  // Sepet tarayıcı hafızasından yüklenene kadar "boş" göstermeyelim
  useEffect(() => {
    closeCart();
    const t = setTimeout(() => setReady(true), 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetch('/api/settings/shipping')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.settings) setShippingSettings(data.settings);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setCouponInput(couponCode);
  }, [couponCode]);

  // Sepet görüntüleme olayı (Meta: ViewCart özel olay, GA4: view_cart) — sayfa başına bir kez
  useEffect(() => {
    if (!ready || trackedRef.current || items.length === 0) return;
    trackedRef.current = true;
    const contents = items.map((it) => ({
      id: metaItemId(it.productId, it.variantId),
      quantity: Number(it.meterQuantity || 1),
      item_price: Number(it.unitPrice || 0),
    }));
    const data = {
      content_type: 'product',
      content_ids: contents.map((c) => c.id),
      contents,
      num_items: items.length,
      value: Number(subtotal || 0),
      currency: 'TRY',
    };
    const w = window as any;
    const sendPixel = (tries: number) => {
      if (typeof w.fbq === 'function') {
        try {
          w.fbq('trackCustom', 'ViewCart', data);
        } catch {}
      } else if (tries > 0) setTimeout(() => sendPixel(tries - 1), 500);
    };
    sendPixel(16);
    try {
      w.dataLayer = w.dataLayer || [];
      w.dataLayer.push({
        event: 'view_cart',
        ecommerce: {
          currency: 'TRY',
          value: data.value,
          items: items.map((it) => ({ item_id: metaItemId(it.productId, it.variantId), item_name: it.name, price: it.unitPrice, quantity: it.meterQuantity })),
        },
      });
    } catch {}
  }, [ready, items, subtotal]);

  const freeThreshold = shippingSettings ? Number(shippingSettings.free_shipping_threshold) : 1000;
  const standardCost = shippingSettings ? Number(shippingSettings.shipping_cost) : 79.9;
  const isAlwaysFree = freeThreshold === 0;
  const couponFreeShipping = !!quote?.coupon?.free_shipping;
  const remainingForFreeShipping = isAlwaysFree || couponFreeShipping ? 0 : Math.max(0, freeThreshold - subtotal);
  const freeShippingProgress = isAlwaysFree || couponFreeShipping ? 100 : Math.min(100, freeThreshold > 0 ? (subtotal / freeThreshold) * 100 : 100);
  const cartDiscount = quote?.cartDiscount?.amount || 0;
  const couponDiscount = quote?.coupon?.amount || 0;
  const totalDiscount = cartDiscount + couponDiscount;
  const localShippingFee = isAlwaysFree || couponFreeShipping || subtotal >= freeThreshold || items.length === 0 ? 0 : standardCost;
  const shippingFee = quote ? quote.shippingTotal : localShippingFee;
  const grandTotal = quote ? quote.grandTotal : Math.max(0, subtotal - totalDiscount + shippingFee);
  const couponInvalid = !!(couponCode && quote && !quote.coupon && quote.couponError);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponCode('');
      setCouponStatus(null);
      return;
    }
    setIsApplying(true);
    try {
      const q = await fetchCartQuote(items, { couponCode: code });
      if (q && q.coupon) {
        setCouponCode(code);
        setCouponStatus({ success: true, message: q.couponMessage || 'Kupon uygulandı.' });
      } else {
        setCouponStatus({ success: false, message: q?.couponError || 'Kupon uygulanamadı.' });
      }
    } catch {
      setCouponStatus({ success: false, message: 'Kupon uygulanamadı.' });
    } finally {
      setIsApplying(false);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponCode('');
    setCouponInput('');
    setCouponStatus(null);
  };

  if (!ready) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-10">
        <div className="h-7 w-40 bg-slate-200 rounded animate-pulse mb-6" />
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-3">
            {[0, 1].map((i) => (
              <div key={i} className="h-28 bg-slate-100 rounded-xl animate-pulse" />
            ))}
          </div>
          <div className="h-64 bg-slate-100 rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center">
        <div className="w-20 h-20 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto mb-4">
          <ShoppingBag className="w-10 h-10" />
        </div>
        <h1 className="text-xl font-bold text-slate-900 mb-2">Sepetiniz Boş</h1>
        <p className="text-sm text-slate-500 mb-6">Viskon, keten, tensel, ayrobin ve seçkin kumaş koleksiyonumuza göz atın.</p>
        <Link
          href="/kategori/tum-kumaslar"
          className="inline-flex items-center justify-center px-6 py-3 bg-blue-900 text-white text-sm font-semibold rounded-xl hover:bg-blue-800 transition"
        >
          Kumaşları Keşfet
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
          <ShoppingBag className="w-6 h-6 text-blue-900" />
          Sepetim
          <span className="text-xs font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
            {items.length} Ürün / {totalMeters} m
          </span>
        </h1>
        <Link href="/kategori/tum-kumaslar" className="hidden sm:inline-flex items-center gap-1 text-sm font-semibold text-blue-900 hover:underline">
          <ArrowLeft className="w-4 h-4" /> Alışverişe Devam Et
        </Link>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        {/* Ürünler */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-blue-50 border border-blue-100 rounded-xl p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-blue-950 mb-1.5">
              <span className="flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-blue-600" />
                {remainingForFreeShipping === 0 ? 'Tebrikler! Kargonuz Ücretsiz!' : `Ücretsiz kargoya ${formatCurrency(remainingForFreeShipping)} kaldı`}
              </span>
              <span>{Math.round(freeShippingProgress)}%</span>
            </div>
            <div className="w-full h-1.5 bg-blue-200 rounded-full overflow-hidden">
              <div className="h-full bg-blue-600 transition-all duration-300 rounded-full" style={{ width: `${freeShippingProgress}%` }} />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {items.map((item) => (
              <div key={`${item.productId}-${item.variantId}`} className="p-4 flex gap-4">
                <div className="w-24 h-24 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex-shrink-0">
                  <img
                    src={item.image || PLACEHOLDER}
                    alt={item.name}
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.src.endsWith(PLACEHOLDER)) img.src = PLACEHOLDER;
                    }}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-bold text-slate-900 line-clamp-2">{item.name}</h2>
                    <button
                      onClick={() => removeItem(item.productId, item.variantId)}
                      className="text-slate-400 hover:text-red-600 p-1 transition flex-shrink-0"
                      title="Ürünü kaldır"
                      aria-label="Ürünü kaldır"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {item.variantTitle && (
                    <div className="text-xs text-slate-500 font-medium mt-0.5">
                      Renk / Varyant: <span className="text-slate-700">{item.variantTitle}</span>
                    </div>
                  )}
                  <div className="text-xs text-slate-500 mt-0.5">
                    Birim Fiyat: <span className="font-semibold text-slate-700">{formatCurrency(item.unitPrice)} / m</span>
                  </div>
                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-slate-200 rounded-lg bg-slate-50">
                      <button
                        type="button"
                        onClick={() => updateMeter(item.productId, Math.max(1, item.meterQuantity - 0.5), item.variantId)}
                        disabled={item.meterQuantity <= 1}
                        className="p-2 text-slate-600 hover:text-slate-900 disabled:opacity-30"
                        aria-label="Azalt"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-sm font-bold text-slate-900">{item.meterQuantity} m</span>
                      <button
                        type="button"
                        onClick={() => updateMeter(item.productId, item.meterQuantity + 0.5, item.variantId)}
                        className="p-2 text-slate-600 hover:text-slate-900"
                        aria-label="Artır"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="text-base font-extrabold text-blue-950">{formatCurrency(item.unitPrice * item.meterQuantity)}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Özet */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 lg:sticky lg:top-24">
          <h2 className="text-sm font-bold text-slate-900">Sipariş Özeti</h2>

          {quote?.hint && (
            <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-2 text-[11px] font-semibold text-amber-900">
              <Gift className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
              <span>{quote.hint.message}</span>
            </div>
          )}

          {couponCode ? (
            <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${couponInvalid ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-200'}`}>
              <div className="flex items-center gap-2 min-w-0">
                {couponInvalid ? <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" /> : <Tag className="w-4 h-4 text-emerald-600 flex-shrink-0" />}
                <div className="min-w-0">
                  <span className={`font-bold ${couponInvalid ? 'text-red-800 line-through' : 'text-emerald-900'}`}>{couponCode}</span>
                  {couponInvalid ? (
                    <span className="block text-red-700 text-[11px]">{quote?.couponError}</span>
                  ) : (
                    <span className="text-emerald-700 text-[11px] ml-1">uygulandı</span>
                  )}
                </div>
              </div>
              <button type="button" onClick={handleRemoveCoupon} className="text-[11px] font-bold text-red-600 hover:underline">
                Kaldır ✕
              </button>
            </div>
          ) : (
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="İndirim Kuponu"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  className="w-full pl-8 pr-2.5 py-2 bg-white border border-slate-300 rounded-lg text-xs uppercase font-medium focus:ring-1 focus:ring-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={isApplying}
                className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg transition disabled:opacity-50"
              >
                {isApplying ? '...' : 'Uygula'}
              </button>
            </form>
          )}
          {couponStatus && !couponCode && (
            <div className={`text-[11px] font-medium ${couponStatus.success ? 'text-emerald-700' : 'text-red-600'}`}>{couponStatus.message}</div>
          )}

          <div className="space-y-1.5 text-xs pt-1">
            <div className="flex justify-between text-slate-600">
              <span>Ara Toplam (KDV Dahil)</span>
              <span className="font-semibold text-slate-900">{formatCurrency(subtotal)}</span>
            </div>
            {cartDiscount > 0 && quote?.cartDiscount && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>{quote.cartDiscount.label}</span>
                <span>-{formatCurrency(cartDiscount)}</span>
              </div>
            )}
            {couponDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Kupon İndirimi ({quote?.coupon?.code || couponCode})</span>
                <span>-{formatCurrency(couponDiscount)}</span>
              </div>
            )}
            {quote?.notices?.map((n) => (
              <div key={n} className="text-[10px] text-slate-500">{n}</div>
            ))}
            <div className="flex justify-between text-slate-600">
              <span>Kargo Ücreti</span>
              <span>{shippingFee === 0 ? <span className="text-emerald-600 font-bold">ÜCRETSİZ</span> : formatCurrency(shippingFee)}</span>
            </div>
            <div className="flex justify-between text-[11px] text-slate-400 pt-1">
              <span>KDV Tutarı (%10 Dahil)</span>
              <span>{formatCurrency(((subtotal - totalDiscount) * 10) / 110)}</span>
            </div>
            <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
              <span>Genel Toplam</span>
              <span className="text-blue-900">{formatCurrency(grandTotal)}</span>
            </div>
          </div>

          <Link
            href="/checkout"
            className="w-full py-3 bg-blue-900 hover:bg-blue-800 text-white font-bold text-sm rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-blue-900/10 transition"
          >
            <span>Güvenli Ödemeye Geç</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link href="/kategori/tum-kumaslar" className="sm:hidden w-full py-2.5 text-blue-900 font-semibold text-sm flex items-center justify-center gap-1">
            <ArrowLeft className="w-4 h-4" /> Alışverişe Devam Et
          </Link>
          <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>256-Bit SSL & PayTR ile %100 Güvenli Alışveriş</span>
          </div>
        </div>
      </div>
    </div>
  );
}
