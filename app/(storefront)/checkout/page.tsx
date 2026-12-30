'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCart } from '@/components/storefront/CartContext';
import { formatCurrency } from '@/lib/services/meterEngine';
import { 
  ShieldCheck, Lock, CreditCard, Truck, Landmark, Banknote,
  CheckCircle2, AlertCircle, ShoppingBag, ArrowLeft, Copy, Check, Info, Tag, Gift, Scissors
} from 'lucide-react';
import { trackStorefrontEvent } from '@/lib/analytics/dataTier';
import { metaItemId } from '@/lib/analytics/metaIds';
import { cleanPhoneInput, PHONE_PATTERN, PHONE_TITLE } from '@/lib/utils/phoneInput';
import { useCartQuote, fetchCartQuote } from '@/components/storefront/useCartQuote';
import { OutletOfferCard, resetOutletSession, type OutletSelection } from '@/components/storefront/OutletOfferCard';
import { liveTrack, getVisitorId } from '@/lib/analytics/liveClient';
import { ProvinceSelect } from '@/components/storefront/ProvinceSelect';

interface BankAccount {
  id: string;
  bank_name: string;
  account_holder: string;
  iban: string;
  branch_code?: string;
  account_number?: string;
  is_active: number;
}

interface PublicPaymentSettings {
  paytr?: {
    is_active: number;
    title: string;
    description: string;
    test_mode: number;
    max_installment: number;
  };
  bank_transfer?: {
    is_active: number;
    title: string;
    description: string;
    discount_percentage: number;
    accounts: BankAccount[];
  };
  cash_on_delivery?: {
    is_active: number;
    title: string;
    description: string;
    additional_fee: number;
  };
  card_on_delivery?: {
    is_active: number;
    title: string;
    description: string;
    additional_fee: number;
  };
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, couponCode, setCouponCode, clearCart } = useCart();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [isCorporate, setIsCorporate] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [taxNumber, setTaxNumber] = useState('');
  const [taxOffice, setTaxOffice] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  // Fatura adresi teslimat adresinden farklıysa
  const [billingDifferent, setBillingDifferent] = useState(false);
  const [billingFullName, setBillingFullName] = useState('');
  const [billingCity, setBillingCity] = useState('');
  const [billingDistrict, setBillingDistrict] = useState('');
  const [billingAddressLine, setBillingAddressLine] = useState('');
  // Kargo firması seçimi (Navlungo)
  const [carrierOptions, setCarrierOptions] = useState<{ enabled: boolean; default_carrier: string; carriers: Array<{ key: string; label: string; cod: number }> } | null>(null);
  const [shippingCarrier, setShippingCarrier] = useState('');
  // Şeffaf kargo (panelden açılırsa kargo seçiminden sonra sorulur)
  const [transparentOption, setTransparentOption] = useState<{ active: boolean; fee?: number; label?: string; description?: string } | null>(null);
  const [transparentCargo, setTransparentCargo] = useState(false);

  // Payment settings and selection
  const [paymentSettings, setPaymentSettings] = useState<PublicPaymentSettings | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'paytr' | 'bank_transfer' | 'cash_on_delivery' | 'card_on_delivery'>('paytr');
  const [copiedIban, setCopiedIban] = useState<string | null>(null);

  const [agreeTerms, setAgreeTerms] = useState(true);
  // Sepet hatırlatma izni (varsayılan kapalı – yalnızca müşteri işaretlerse iletişim bilgisi saklanır)
  const [reminderConsent, setReminderConsent] = useState(false);
  const cityTouchedRef = React.useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isOrderCompleted, setIsOrderCompleted] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  // Kart ödemesi tamamlanmadıysa müşteriye kapıda ödeme / havale ile tek tıkla tamamlama sunulur
  const [cardFailed, setCardFailed] = useState(false);
  const [autoSubmit, setAutoSubmit] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const formRef = React.useRef<HTMLFormElement | null>(null);
  const DRAFT_KEY = 'bkd_checkout_draft';

  // PayTR'den başarısız ödeme dönüşü: sepet ve form bilgileri korunur, müşteriye ikinci şans sunulur
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('error') === 'paytr_failed') {
      try {
        const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
        if (d && Date.now() - Number(d.t || 0) < 3 * 60 * 60 * 1000) {
          if (d.fullName) setFullName(d.fullName);
          if (d.phone) setPhone(d.phone);
          if (d.email) setEmail(d.email);
          if (d.city) setCity(d.city);
          if (d.district) setDistrict(d.district);
          if (d.addressLine) setAddressLine(d.addressLine);
          if (d.postalCode) setPostalCode(d.postalCode);
          if (d.orderNotes) setOrderNotes(d.orderNotes);
          if (d.isCorporate) {
            setIsCorporate(true);
            setCompanyName(d.companyName || '');
            setTaxNumber(d.taxNumber || '');
            setTaxOffice(d.taxOffice || '');
          }
          if (d.billingDifferent) {
            setBillingDifferent(true);
            setBillingFullName(d.billingFullName || '');
            setBillingCity(d.billingCity || '');
            setBillingDistrict(d.billingDistrict || '');
            setBillingAddressLine(d.billingAddressLine || '');
          }
          if (d.shippingCarrier) setShippingCarrier(d.shippingCarrier);
        }
      } catch {}
      setCardFailed(true);
      setErrorMessage('Kart ödemesi tamamlanmadı. Bilgileriniz ve sepetiniz duruyor; aşağıdan başka bir ödeme yöntemiyle hemen tamamlayabilirsiniz.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kart ödemesine geçmeden önce form bilgilerini sakla (ödeme başarısız dönerse yeniden doldurulur)
  const saveCheckoutDraft = () => {
    try {
      sessionStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          t: Date.now(),
          fullName, phone, email, city, district, addressLine, postalCode, orderNotes,
          isCorporate, companyName, taxNumber, taxOffice,
          billingDifferent, billingFullName, billingCity, billingDistrict, billingAddressLine,
          shippingCarrier,
        })
      );
    } catch {}
  };

  // "Kapıda öde / Havale ile öde" seçilince ödeme yöntemi güncellendikten sonra form gönderilir
  useEffect(() => {
    if (!autoSubmit) return;
    setAutoSubmit(false);
    const f = formRef.current;
    if (f) {
      if (typeof (f as any).requestSubmit === 'function') (f as any).requestSubmit();
      else f.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    }
  }, [autoSubmit, selectedPaymentMethod]);
  const [paytrIframeUrl, setPaytrIframeUrl] = useState<string | null>(null);

  // PayTR ödeme çerçevesinin yüksekliğini içeriğe göre ayarlayan resmi betik (iframeResizer)
  const [paytrResizeOk, setPaytrResizeOk] = useState(true);
  useEffect(() => {
    if (!paytrIframeUrl || typeof window === 'undefined') return;
    let cancelled = false;
    const start = () => {
      const w = window as any;
      if (cancelled) return;
      if (typeof w.iFrameResize === 'function') {
        try {
          w.iFrameResize({ checkOrigin: false }, '#paytriframe');
          setPaytrResizeOk(true);
          return;
        } catch {}
      }
      setPaytrResizeOk(false);
    };
    const w = window as any;
    if (typeof w.iFrameResize === 'function') {
      // çerçeve DOM'a eklendikten sonra
      setTimeout(start, 50);
    } else {
      const sc = document.createElement('script');
      sc.src = 'https://www.paytr.com/js/iframeResizer.min.js';
      sc.async = true;
      sc.onload = start;
      sc.onerror = () => !cancelled && setPaytrResizeOk(false);
      document.body.appendChild(sc);
    }
    // Betik 5 sn içinde çalışmazsa çerçeve uzun ve kaydırılabilir olur
    const t = setTimeout(() => {
      const fr = document.getElementById('paytriframe') as HTMLIFrameElement | null;
      if (fr && fr.offsetHeight <= 630 && typeof (window as any).iFrameResize !== 'function') setPaytrResizeOk(false);
    }, 5000);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [paytrIframeUrl]);

  // Kupon girişi ve outlet fırsatı
  const [couponInput, setCouponInput] = useState(couponCode);
  const [couponFeedback, setCouponFeedback] = useState<{ success: boolean; message: string } | null>(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [outletSelection, setOutletSelection] = useState<OutletSelection | null>(null);

  // Fetch Payment Settings
  useEffect(() => {
    fetch('/api/settings/payment')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.settings) {
          setPaymentSettings(data.settings);
          // Default selection fallback if primary is not active
          if (data.settings.paytr?.is_active) {
            setSelectedPaymentMethod('paytr');
          } else if (data.settings.bank_transfer?.is_active) {
            setSelectedPaymentMethod('bank_transfer');
          } else if (data.settings.cash_on_delivery?.is_active) {
            setSelectedPaymentMethod('cash_on_delivery');
          } else if (data.settings.card_on_delivery?.is_active) {
            setSelectedPaymentMethod('card_on_delivery');
          }
        }
      })
      .catch(() => {});
  }, []);

  // Tüm tutarlar sunucudan: Sepette İndirim + Kupon + ödeme yöntemi + kargo + outlet
  const { quote } = useCartQuote(items, {
    couponCode,
    paymentMethod: selectedPaymentMethod,
    email,
    phone,
    outlet: outletSelection,
    transparentCargo: !!(transparentOption?.active && transparentCargo),
    debounceMs: 400,
  });

  useEffect(() => {
    setCouponInput(couponCode);
  }, [couponCode]);

  // Canlı sepet istatistiği: şehir (yalnızca müşteri değiştirdiyse) ve izinli iletişim bilgisi
  useEffect(() => {
    if (!cityTouchedRef.current || !city.trim()) return;
    const t = setTimeout(() => liveTrack({ t: 'city', c: city.trim() }), 1500);
    return () => clearTimeout(t);
  }, [city]);

  // Satış hunisi: form eksiksiz dolduruldu mu? (sayfa başına bir kez bildirilir)
  const formTrackedRef = React.useRef(false);
  useEffect(() => {
    if (formTrackedRef.current) return;
    const ok =
      fullName.trim().length >= 3 &&
      new RegExp(`^${PHONE_PATTERN}$`).test(phone.trim()) &&
      (selectedPaymentMethod !== 'paytr' ? !email.trim() || /\S+@\S+\.\S+/.test(email.trim()) : /\S+@\S+\.\S+/.test(email.trim())) &&
      city.trim() &&
      district.trim() &&
      addressLine.trim().length >= 5;
    if (!ok) return;
    const t = setTimeout(() => {
      if (formTrackedRef.current) return;
      formTrackedRef.current = true;
      liveTrack({ t: 'cof' });
    }, 1200);
    return () => clearTimeout(t);
  }, [fullName, phone, email, city, district, addressLine, selectedPaymentMethod]);

  // Satış hunisi: sipariş verirken çıkan hata / eksik alan uyarısı
  const trackCheckoutError = (m: string) => {
    try {
      liveTrack({ t: 'coe', m: String(m || '').slice(0, 90) });
    } catch {}
  };
  const lastInvalidRef = React.useRef(0);
  const handleInvalidField = (e: React.FormEvent<HTMLFormElement>) => {
    const el = e.target as HTMLElement;
    const wrapLabel = el.closest('label')?.textContent || '';
    const sibLabel = el.closest('div')?.querySelector('label')?.textContent || '';
    const label = (sibLabel || wrapLabel || (el as any).name || 'alan').replace(/\*/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
    trackCheckoutError(`Eksik/hatalı alan: ${label}`);
    setSubmitAttempted(true);
    // Tarayıcı geçersiz alan yüzünden gönderimi durdurdu: yine de "Siparişi Tamamla"ya basıldı say
    const now = Date.now();
    if (now - lastInvalidRef.current > 3000) {
      lastInvalidRef.current = now;
      liveTrack({ t: 'cos', pm: selectedPaymentMethod });
    }
  };

  const consentInitRef = React.useRef(true);
  useEffect(() => {
    if (consentInitRef.current) {
      consentInitRef.current = false;
      if (!reminderConsent) return;
    }
    const t = setTimeout(() => {
      liveTrack(
        reminderConsent
          ? { t: 'contact', consent: 1, em: email.trim(), ph: phone.trim(), nm: fullName.trim() }
          : { t: 'contact', consent: 0 }
      );
    }, 1500);
    return () => clearTimeout(t);
  }, [reminderConsent, email, phone, fullName]);

  // Kabul edilen outlet parçası bu arada satıldıysa siparişten çıkar ve müşteriyi bilgilendir
  useEffect(() => {
    if (outletSelection && quote && !quote.outlet && quote.outletError) {
      setOutletSelection(null);
      setErrorMessage(quote.outletError);
    }
  }, [quote, outletSelection]);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setIsApplyingCoupon(true);
    setCouponFeedback(null);
    try {
      const q = await fetchCartQuote(items, {
        couponCode: code,
        paymentMethod: selectedPaymentMethod,
        email,
        phone,
        outlet: outletSelection,
      });
      if (q && q.coupon) {
        setCouponCode(code);
        setCouponFeedback({ success: true, message: q.couponMessage || 'Kupon uygulandı.' });
      } else {
        setCouponFeedback({ success: false, message: q?.couponError || 'Kupon uygulanamadı.' });
      }
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setCouponCode('');
    setCouponInput('');
    setCouponFeedback(null);
  };

  const [shippingSettings, setShippingSettings] = useState<{ free_shipping_threshold: number; shipping_cost: number; carrier_name?: string } | null>(null);

  // Fetch shipping settings
  useEffect(() => {
    fetch('/api/settings/shipping')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.settings) {
          setShippingSettings(data.settings);
        }
        if (data && data.carriers) {
          setCarrierOptions(data.carriers);
          setShippingCarrier((prev) => prev || data.carriers.default_carrier || '');
        }
        if (data && data.transparent_cargo) {
          setTransparentOption(data.transparent_cargo);
        }
      })
      .catch(() => {});
  }, []);

  // Seçilen kargo firması kapıda ödeme yapmıyorsa kapıda ödeme seçimini kaldır
  useEffect(() => {
    if (!carrierOptions?.enabled) return;
    const c = carrierOptions.carriers.find((x) => x.key === shippingCarrier);
    if (!c || c.cod === 1) return;
    if (selectedPaymentMethod === 'cash_on_delivery' || selectedPaymentMethod === 'card_on_delivery') {
      if (paymentSettings?.paytr?.is_active) setSelectedPaymentMethod('paytr');
      else if (paymentSettings?.bank_transfer?.is_active) setSelectedPaymentMethod('bank_transfer');
    }
  }, [carrierOptions, shippingCarrier, selectedPaymentMethod, paymentSettings]);

  // Track Meta Pixel / CAPI InitiateCheckout event
  useEffect(() => {
    if (items.length > 0) {
      // Katalogla aynı kimlikler (varyasyon varsa varyasyon numarası)
      const contentIds = items.map((it: any) => metaItemId(it.productId || it.id, it.variantId));
      const contents = items.map((it: any) => ({
        id: metaItemId(it.productId || it.id, it.variantId),
        quantity: Number(it.meter || it.meterQuantity || 1),
        item_price: Number(it.pricePerMeter || it.unitPrice || 0),
        name: it.name || 'Kumaş',
      }));

      trackStorefrontEvent('InitiateCheckout', {
        content_type: 'product',
        content_ids: contentIds,
        contents: contents,
        num_items: items.length,
        value: Number(subtotal || 0),
        currency: 'TRY',
      });
    }
  }, []);

  // Discount & Fee calculations
  const freeThreshold = shippingSettings ? Number(shippingSettings.free_shipping_threshold) : 1000;
  const standardCost = shippingSettings ? Number(shippingSettings.shipping_cost) : 79.90;
  const isAlwaysFree = freeThreshold === 0;

  // Yerel yedek hesaplama (sunucu yanıtı gelene kadar)
  let localHavaleDiscount = 0;
  let localPaymentFee = 0;

  if (selectedPaymentMethod === 'bank_transfer' && paymentSettings?.bank_transfer?.is_active) {
    const rate = Number(paymentSettings.bank_transfer.discount_percentage) || 0;
    if (rate > 0) {
      localHavaleDiscount = Number(((subtotal * rate) / 100).toFixed(2));
    }
  } else if (selectedPaymentMethod === 'cash_on_delivery' && paymentSettings?.cash_on_delivery?.is_active) {
    localPaymentFee = Number(paymentSettings.cash_on_delivery.additional_fee) || 0;
  } else if (selectedPaymentMethod === 'card_on_delivery' && paymentSettings?.card_on_delivery?.is_active) {
    localPaymentFee = Number(paymentSettings.card_on_delivery.additional_fee) || 0;
  }
  const localShippingFee = (isAlwaysFree || subtotal >= freeThreshold || items.length === 0) ? 0 : standardCost;

  const outletLine = quote?.outlet && outletSelection ? quote.outlet : null;
  const orderSubtotal = quote ? quote.subtotal : subtotal;
  const cartDiscountAmount = quote?.cartDiscount?.amount || 0;
  const couponDiscount = quote?.coupon?.amount || 0;
  const discountedSubtotal = Math.max(0, orderSubtotal - cartDiscountAmount - couponDiscount);
  const havaleDiscount = quote ? quote.paymentDiscount : localHavaleDiscount;
  const paymentFee = quote ? quote.paymentFee : localPaymentFee;
  const shippingFee = quote ? quote.shippingTotal : localShippingFee;
  const taxAmount = quote ? quote.taxTotal : (Math.max(0, discountedSubtotal - havaleDiscount) * 10) / 110;
  const transparentFee = transparentOption?.active && transparentCargo
    ? (quote ? Number(quote.transparentCargoFee || 0) : Number(transparentOption.fee || 0))
    : 0;
  const grandTotal = quote ? quote.grandTotal : Math.max(0, discountedSubtotal - havaleDiscount + shippingFee + paymentFee + transparentFee);
  const couponInvalid = !!(couponCode && quote && !quote.coupon && quote.couponError);

  const copyIban = (iban: string) => {
    navigator.clipboard.writeText(iban.replace(/\s+/g, ''));
    setCopiedIban(iban);
    setTimeout(() => setCopiedIban(null), 2500);
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    liveTrack({ t: 'cos', pm: selectedPaymentMethod });
    if (!agreeTerms) {
      setErrorMessage('Lütfen Mesafeli Satış Sözleşmesi ve Ön Bilgilendirme Formunu onaylayınız.');
      trackCheckoutError('Sözleşme onayı işaretlenmedi');
      return;
    }
    if (items.length === 0) {
      setErrorMessage('Sepetiniz boş.');
      trackCheckoutError('Sepet boş');
      return;
    }

    if (couponInvalid) {
      setErrorMessage(`Kupon uygulanamıyor: ${quote?.couponError}. Lütfen kuponu kaldırıp tekrar deneyin.`);
      trackCheckoutError('Kupon uygulanamadı');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: {
            fullName,
            email,
            phone,
            city,
            district,
            addressLine,
            postalCode,
            isCorporate,
            companyName: isCorporate ? companyName : undefined,
            taxNumber: isCorporate ? taxNumber || undefined : undefined,
            taxOffice: isCorporate ? taxOffice : undefined,
            orderNotes,
            billingDifferent,
            billingFullName: billingDifferent ? billingFullName : undefined,
            billingCity: billingDifferent ? billingCity : undefined,
            billingDistrict: billingDifferent ? billingDistrict : undefined,
            billingAddressLine: billingDifferent ? billingAddressLine : undefined,
          },
          shippingCarrier: shippingCarrier || undefined,
          transparentCargo: !!(transparentOption?.active && transparentCargo),
          items: items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            meterQuantity: i.meterQuantity,
          })),
          couponCode,
          paymentMethod: selectedPaymentMethod,
          outlet: outletSelection || undefined,
          analyticsSid: getVisitorId() || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.code === 'OUTLET_UNAVAILABLE') {
          setOutletSelection(null);
        }
        throw new Error(data.message || 'Sipariş oluşturulamadı.');
      }
      resetOutletSession();

      // Eğer PayTR seçildiyse ve aktifse, PayTR iframe token alıp iframe açalım
      if (selectedPaymentMethod === 'paytr') {
        saveCheckoutDraft();
        // Hızlı yol: ödeme sayfası sipariş isteğiyle birlikte hazırlandı
        if (data.paytr?.iframeUrl) {
          // Sepet burada BOŞALTILMAZ; müşteri vazgeçerse sepeti durur (ödeme başarılı olunca boşalır)
          setPaytrIframeUrl(data.paytr.iframeUrl);
          setIsSubmitting(false);
          return;
        }
        try {
          const basketData: any[] = items.map((i) => [
            i.name + (i.variantTitle ? ` (${i.variantTitle})` : ''),
            String((i.unitPrice * i.meterQuantity).toFixed(2)),
            1,
          ]);
          if (outletLine) {
            basketData.push([`OUTLET • ${outletLine.title}`, String(Number(outletLine.offer_price).toFixed(2)), 1]);
          }

          const tokenRes = await fetch('/api/payment/paytr-token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderNumber: data.order.order_number,
              email,
              paymentAmountTL: data.order.grand_total,
              userName: fullName,
              userAddress: `${addressLine} ${district}/${city}`,
              userPhone: phone,
              basket: basketData,
            }),
          });

          const tokenData = await tokenRes.json();
          if (tokenData.success && tokenData.iframeUrl) {
            setPaytrIframeUrl(tokenData.iframeUrl);
            setIsSubmitting(false);
            return;
          }
          throw new Error(tokenData.message || 'Ödeme sayfası açılamadı.');
        } catch (paytrErr: any) {
          console.error('PayTR token request error:', paytrErr);
          // Kart ödemesi başlatılamadı: siparişi "tamamlandı" göstermeden müşteriyi bilgilendir
          throw new Error(
            `Siparişiniz (#${data.order.order_number}) oluşturuldu ancak kart ödeme sayfası açılamadı. ` +
              'Lütfen birkaç dakika sonra tekrar deneyin veya WhatsApp / telefon ile bize ulaşın.'
          );
        }
      }

      setIsOrderCompleted(true);
      try { sessionStorage.removeItem(DRAFT_KEY); } catch {}
      clearCart();
      router.push(`/siparis-basarili?order=${data.order.order_number}`);
    } catch (err: any) {
      setErrorMessage(err.message || 'Bir hata oluştu.');
      trackCheckoutError(err.message || 'Bir hata oluştu.');
      setIsSubmitting(false);
      setIsOrderCompleted(false);
    }
  };

  if (paytrIframeUrl) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8 space-y-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm text-center space-y-2">
          <div className="inline-flex items-center justify-center p-2.5 bg-blue-50 text-blue-900 rounded-xl">
            <CreditCard className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900">PayTR Güvenli Ödeme Ekranı (256-Bit SSL)</h2>
          <p className="text-xs text-slate-500">
            Lütfen kart bilgilerinizi ve bankanızdan gelen 3D Secure SMS şifresini aşağıdaki alana giriniz.
          </p>
          <button
            type="button"
            onClick={() => {
              setPaytrIframeUrl(null);
              setCardFailed(true);
              setErrorMessage('Kart ödemesi tamamlanmadı. Bilgileriniz ve sepetiniz duruyor; aşağıdan başka bir ödeme yöntemiyle hemen tamamlayabilirsiniz.');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-900 underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Vazgeç, sepete / ödeme seçeneklerine dön
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Yükseklik, PayTR içeriğine göre otomatik ayarlanır (taksit seçenekleri açılınca "Ödeme Yap" düğmesi kesilmez) */}
          <iframe
            src={paytrIframeUrl}
            id="paytriframe"
            frameBorder="0"
            scrolling={paytrResizeOk ? 'no' : 'yes'}
            style={{ width: '100%', minHeight: '620px', height: paytrResizeOk ? undefined : '1150px' }}
            title="PayTR Ödeme Ekranı"
          />
        </div>
      </div>
    );
  }

  if (isOrderCompleted) {
    return (
      <div className="max-w-md mx-auto px-4 py-28 text-center space-y-4">
        <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto border-2 border-emerald-200 animate-pulse">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-black text-slate-900">Siparişiniz Alındı!</h2>
          <p className="text-xs text-slate-500">
            Sipariş detay sayfasına aktarılıyorsunuz, lütfen bekleyiniz...
          </p>
        </div>
        <div className="w-6 h-6 border-2 border-blue-900 border-t-transparent rounded-full animate-spin mx-auto mt-4" />
      </div>
    );
  }

  if (items.length === 0 && !isSubmitting) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-full flex items-center justify-center mx-auto">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold text-slate-900">Sepetinizde Kumaş Bulunmamaktadır</h1>
        <p className="text-xs text-slate-500">
          Ödeme adımına geçebilmek için lütfen koleksiyonumuzdan kumaş seçiniz.
        </p>
        <Link
          href="/"
          className="inline-block px-6 py-3 bg-blue-900 text-white font-bold text-xs rounded-xl shadow"
        >
          Kumaşları Keşfet
        </Link>
      </div>
    );
  }

  const isPaytrActive = paymentSettings?.paytr?.is_active === 1;

  // Gönderim denemesinden sonra eksik / hatalı alanların listesi (gönder butonunun üstünde gösterilir)
  const missingFields: string[] = [];
  if (fullName.trim().length < 3) missingFields.push('Ad Soyad');
  if (!new RegExp(`^${PHONE_PATTERN}$`).test(phone.trim())) missingFields.push('Telefon (11 hane, ör. 05321234567)');
  if (selectedPaymentMethod === 'paytr' ? !/\S+@\S+\.\S+/.test(email.trim()) : email.trim() && !/\S+@\S+\.\S+/.test(email.trim()))
    missingFields.push(selectedPaymentMethod === 'paytr' ? 'E-posta (kartla ödemede gerekli)' : 'E-posta (hatalı yazılmış)');
  if (!city) missingFields.push('İl');
  if (!district.trim()) missingFields.push('İlçe');
  if (!addressLine.trim()) missingFields.push('Açık adres');
  if (!agreeTerms) missingFields.push('Sözleşme onayı');
  const isBankActive = paymentSettings?.bank_transfer?.is_active === 1;
  const selectedCarrierObj = carrierOptions?.enabled
    ? carrierOptions.carriers.find((c) => c.key === shippingCarrier) || null
    : null;
  // Seçilen kargo firması kapıda ödeme yapmıyorsa kapıda ödeme seçenekleri gizlenir
  const carrierAllowsCod = !carrierOptions?.enabled || !selectedCarrierObj || selectedCarrierObj.cod === 1;
  const codConfigured = paymentSettings?.cash_on_delivery?.is_active === 1 || paymentSettings?.card_on_delivery?.is_active === 1;
  const isCodActive = paymentSettings?.cash_on_delivery?.is_active === 1 && carrierAllowsCod;
  const isCardCodActive = paymentSettings?.card_on_delivery?.is_active === 1 && carrierAllowsCod;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      {/* Sipariş gönderilirken bekleme ekranı */}
      {isSubmitting && (
        <div className="fixed inset-0 z-[100] bg-white/80 backdrop-blur-sm flex items-center justify-center px-4">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 p-6 text-center space-y-3 max-w-xs w-full">
            <div className="w-10 h-10 border-4 border-blue-900 border-t-transparent rounded-full animate-spin mx-auto" />
            <div className="text-sm font-bold text-slate-900">
              {selectedPaymentMethod === 'paytr' ? 'Güvenli ödeme sayfası hazırlanıyor…' : 'Siparişiniz oluşturuluyor…'}
            </div>
            <div className="text-xs text-slate-500">Lütfen sayfayı kapatmayın.</div>
          </div>
        </div>
      )}
      {/* Checkout Breadcrumb */}
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-900 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Alışverişe Devam Et</span>
        </Link>

        <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>256-Bit SSL Güvenli Ödeme Sayfası</span>
        </div>
      </div>

      <form ref={formRef} onSubmit={handleSubmitOrder} onInvalidCapture={handleInvalidField} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT COLUMN: Customer & Address & Payment (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Kart ödemesi tamamlanmadı: tek tıkla başka yöntemle tamamla */}
          {cardFailed && (
            <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-5 space-y-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-amber-700 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-black text-amber-900">Kart ödemeniz tamamlanmadı</div>
                  <div className="text-xs text-amber-900/80">
                    Bilgileriniz ve sepetiniz duruyor. Siparişinizi aşağıdaki yöntemlerden biriyle tek tıkla tamamlayabilirsiniz.
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {paymentSettings?.cash_on_delivery?.is_active === 1 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setSelectedPaymentMethod('cash_on_delivery');
                      setAutoSubmit(true);
                    }}
                    className="px-3 py-3 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl disabled:opacity-50"
                  >
                    Kapıda Nakit Öde
                  </button>
                )}
                {paymentSettings?.card_on_delivery?.is_active === 1 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setSelectedPaymentMethod('card_on_delivery');
                      setAutoSubmit(true);
                    }}
                    className="px-3 py-3 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl disabled:opacity-50"
                  >
                    Kapıda Kartla Öde
                  </button>
                )}
                {paymentSettings?.bank_transfer?.is_active === 1 && (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      setSelectedPaymentMethod('bank_transfer');
                      setAutoSubmit(true);
                    }}
                    className="px-3 py-3 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl disabled:opacity-50"
                  >
                    Havale / EFT ile Öde
                    {Number(paymentSettings?.bank_transfer?.discount_percentage) > 0 && (
                      <span className="block text-[10px] font-semibold opacity-90">%{paymentSettings?.bank_transfer?.discount_percentage} indirimli</span>
                    )}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setCardFailed(false);
                  setErrorMessage('');
                }}
                className="text-[11px] font-bold text-amber-900 underline"
              >
                Kartla tekrar denemek istiyorum
              </button>
            </div>
          )}

          {/* Size Özel Outlet Fırsatı (süreli) */}
          <OutletOfferCard
            cartSubtotal={subtotal}
            enabled={items.length > 0}
            onChange={setOutletSelection}
          />

          {/* 1. Müşteri & İletişim Bilgileri */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-blue-900 text-white text-xs flex items-center justify-center">
                1
              </span>
              <span>Müşteri & İletişim Bilgileri</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Adınız ve Soyadınız *
                </label>
                <input
                  type="text"
                  required
                  name="name"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Telefon *
                </label>
                <input
                  type="tel"
                  required
                  name="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  pattern={PHONE_PATTERN}
                  title={PHONE_TITLE}
                  placeholder="05XXXXXXXXX"
                  value={phone}
                  onChange={(e) => setPhone(cleanPhoneInput(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  E-Posta Adresi {selectedPaymentMethod === 'paytr' ? '*' : <span className="font-normal text-slate-500">(isteğe bağlı)</span>}
                </label>
                <input
                  type="email"
                  required={selectedPaymentMethod === 'paytr'}
                  placeholder={selectedPaymentMethod === 'paytr' ? 'Kartla ödemede gereklidir' : 'Sipariş ve fatura bilgisi için (isteğe bağlı)'}
                  name="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                />
              </div>
            </div>
          </div>

          {/* 2. Teslimat Adresi */}
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-blue-900 text-white text-xs flex items-center justify-center">
                2
              </span>
              <span>Teslimat Adresi</span>
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  İl *
                </label>
                <ProvinceSelect
                  required
                  value={city}
                  onChange={(v) => {
                    cityTouchedRef.current = true;
                    setCity(v);
                  }}
                  className={`w-full bg-slate-50 border rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800 ${
                    submitAttempted && !city ? 'border-red-500 ring-2 ring-red-200' : 'border-slate-300'
                  }`}
                />
                {submitAttempted && !city && <div className="text-[11px] text-red-600 font-semibold mt-1">Lütfen listeden ilinizi seçin.</div>}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  İlçe *
                </label>
                <input
                  type="text"
                  required
                  name="address-level2"
                  autoComplete="address-level2"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Açık Adres (Mahalle, Cadde, Sokak, No, Daire) *
                </label>
                <textarea
                  rows={2}
                  required
                  name="street-address"
                  autoComplete="street-address"
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kumaş Kesim ve Sipariş Notunuz (İsteğe Bağlı)
                </label>
                <input
                  type="text"
                  placeholder="Örn: Kumaşı 2 parça halinde değil tek parça 10 metre kesiniz..."
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Kargo firması seçimi */}
            {carrierOptions?.enabled && carrierOptions.carriers.length > 0 && (
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <div className="text-xs font-bold text-slate-900">Kargo Firması *</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {carrierOptions.carriers.map((c) => (
                    <label
                      key={c.key}
                      className={`p-3 rounded-xl border-2 cursor-pointer transition flex items-center gap-2.5 ${
                        shippingCarrier === c.key ? 'border-blue-900 bg-blue-50/60' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="shippingCarrier"
                        checked={shippingCarrier === c.key}
                        onChange={() => setShippingCarrier(c.key)}
                      />
                      <Truck className="w-4 h-4 text-blue-900" />
                      <span className="text-xs font-bold text-slate-900">{c.label}</span>
                      {!c.cod && codConfigured && (
                        <span className="ml-auto text-[10px] text-slate-500">Kapıda ödeme yok</span>
                      )}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Şeffaf kargo (kargo seçiminden sonra sorulur) */}
            {transparentOption?.active && (
              <div className="pt-4 border-t border-slate-100">
                <label
                  className={`p-3 rounded-xl border-2 cursor-pointer transition flex items-start gap-2.5 ${
                    transparentCargo ? 'border-blue-900 bg-blue-50/60' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={transparentCargo}
                    onChange={(e) => setTransparentCargo(e.target.checked)}
                  />
                  <span className="flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">
                        {transparentOption.label || 'Şeffaf Kargo'} istiyorum
                      </span>
                      <span className="text-xs font-extrabold text-blue-900">
                        {Number(transparentOption.fee || 0) > 0 ? `+${formatCurrency(Number(transparentOption.fee || 0))}` : 'Ücretsiz'}
                      </span>
                    </span>
                    {transparentOption.description && (
                      <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">{transparentOption.description}</span>
                    )}
                  </span>
                </label>
              </div>
            )}

            {/* Fatura bilgileri */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isCorporate}
                  onChange={(e) => setIsCorporate(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300"
                />
                <span className="text-xs font-bold text-slate-900">Kurumsal fatura istiyorum</span>
              </label>

              {isCorporate && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Firma Unvanı *</label>
                    <input
                      type="text"
                      required
                      placeholder="Örn: ABC Tekstil San. ve Tic. Ltd. Şti."
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Vergi Numarası *</label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      maxLength={11}
                      placeholder="10 haneli vergi no"
                      value={taxNumber}
                      onChange={(e) => setTaxNumber(e.target.value.replace(/\D/g, ''))}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Vergi Dairesi *</label>
                    <input
                      type="text"
                      required
                      placeholder="Örn: Osmangazi"
                      value={taxOffice}
                      onChange={(e) => setTaxOffice(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                    />
                  </div>
                </div>
              )}

              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={billingDifferent}
                  onChange={(e) => setBillingDifferent(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300"
                />
                <span className="text-xs text-slate-800">Fatura adresim teslimat adresinden farklı</span>
              </label>

              {billingDifferent && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6">
                  {!isCorporate && (
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Fatura Adına (Ad Soyad) *</label>
                      <input
                        type="text"
                        required
                        value={billingFullName}
                        onChange={(e) => setBillingFullName(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                      />
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">İl *</label>
                    <ProvinceSelect
                      required
                      value={billingCity}
                      onChange={setBillingCity}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">İlçe *</label>
                    <input
                      type="text"
                      required
                      value={billingDistrict}
                      onChange={(e) => setBillingDistrict(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Fatura Adresi *</label>
                    <textarea
                      rows={2}
                      required
                      value={billingAddressLine}
                      onChange={(e) => setBillingAddressLine(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3. Ödeme Yöntemi Seçimi */}
          <div className="bg-white p-6 rounded-2xl border border-blue-200 shadow-sm space-y-4">
            <h2 className="text-sm font-bold text-slate-900 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-blue-900 text-white text-xs flex items-center justify-center">
                  3
                </span>
                <span>Ödeme Yöntemini Seçiniz</span>
              </div>
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
            </h2>

            {codConfigured && !carrierAllowsCod && selectedCarrierObj && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                {selectedCarrierObj.label} ile kapıda ödeme yapılamıyor. Kapıda ödemek isterseniz yukarıdan başka bir kargo firması seçin.
              </p>
            )}
            {/* Payment Selector Options */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Option 1: PayTR Kredi Kartı */}
              {isPaytrActive && (
                <label
                  onClick={() => setSelectedPaymentMethod('paytr')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition flex items-start gap-3 ${
                    selectedPaymentMethod === 'paytr'
                      ? 'border-blue-900 bg-blue-50/50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_choice"
                    checked={selectedPaymentMethod === 'paytr'}
                    onChange={() => setSelectedPaymentMethod('paytr')}
                    className="mt-0.5 text-blue-900"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-xs text-slate-900 flex items-center justify-between">
                      <span>{paymentSettings?.paytr?.title || 'Kredi / Banka Kartı'}</span>
                      <CreditCard className="w-4 h-4 text-blue-800" />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      256-Bit SSL ile tek çekim veya taksitle güvenli ödeme.
                    </p>
                  </div>
                </label>
              )}

              {/* Option 2: Havale / EFT */}
              {isBankActive && (
                <label
                  onClick={() => setSelectedPaymentMethod('bank_transfer')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition flex items-start gap-3 ${
                    selectedPaymentMethod === 'bank_transfer'
                      ? 'border-emerald-700 bg-emerald-50/50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_choice"
                    checked={selectedPaymentMethod === 'bank_transfer'}
                    onChange={() => setSelectedPaymentMethod('bank_transfer')}
                    className="mt-0.5 text-emerald-700"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-xs text-slate-900 flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <span>{paymentSettings?.bank_transfer?.title || 'Havale / EFT'}</span>
                        {paymentSettings?.bank_transfer?.discount_percentage ? (
                          <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-black rounded">
                            %{paymentSettings.bank_transfer.discount_percentage} İndirim
                          </span>
                        ) : null}
                      </span>
                      <Landmark className="w-4 h-4 text-emerald-700" />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Banka hesabına havale/EFT ile anında indirimli ödeyin.
                    </p>
                  </div>
                </label>
              )}

              {/* Option 3: Kapıda Nakit Ödeme */}
              {isCodActive && (
                <label
                  onClick={() => setSelectedPaymentMethod('cash_on_delivery')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition flex items-start gap-3 ${
                    selectedPaymentMethod === 'cash_on_delivery'
                      ? 'border-amber-600 bg-amber-50/50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_choice"
                    checked={selectedPaymentMethod === 'cash_on_delivery'}
                    onChange={() => setSelectedPaymentMethod('cash_on_delivery')}
                    className="mt-0.5 text-amber-600"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-xs text-slate-900 flex items-center justify-between">
                      <span>{paymentSettings?.cash_on_delivery?.title || 'Kapıda Nakit Ödeme'}</span>
                      <Banknote className="w-4 h-4 text-amber-600" />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Kargo tesliminde nakit ödeme (+{paymentSettings?.cash_on_delivery?.additional_fee || 100} TL)
                    </p>
                  </div>
                </label>
              )}

              {/* Option 4: Kapıda Kredi Kartı Tek Çekim */}
              {isCardCodActive && (
                <label
                  onClick={() => setSelectedPaymentMethod('card_on_delivery')}
                  className={`p-3.5 rounded-xl border-2 cursor-pointer transition flex items-start gap-3 ${
                    selectedPaymentMethod === 'card_on_delivery'
                      ? 'border-purple-600 bg-purple-50/50'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment_choice"
                    checked={selectedPaymentMethod === 'card_on_delivery'}
                    onChange={() => setSelectedPaymentMethod('card_on_delivery')}
                    className="mt-0.5 text-purple-600"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-xs text-slate-900 flex items-center justify-between">
                      <span>{paymentSettings?.card_on_delivery?.title || 'Kapıda Kredi Kartı (Tek Çekim)'}</span>
                      <Truck className="w-4 h-4 text-purple-600" />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Kuryenin POS cihazıyla tek çekim (+{paymentSettings?.card_on_delivery?.additional_fee || 100} TL)
                    </p>
                  </div>
                </label>
              )}
            </div>

            {/* Dynamic Content based on selected payment method */}
            {selectedPaymentMethod === 'paytr' && (
              <div className="mt-4 p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-blue-950 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-blue-900" />
                    <span>PayTR Güvenli Ödeme Altyapısı</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded-full flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-emerald-600" /> 256-Bit SSL
                    </span>
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded-full">
                      3D Secure
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  "Siparişi Onayla &amp; Ödemeye Geç" butonuna tıkladığınızda, bankanızın resmi ve şifreli <strong>PayTR 3D Secure</strong> ödeme ekranı açılacaktır. Tüm Visa, MasterCard ve Troy logolu kredi ve banka kartları ile tek çekim veya taksitle güvenle ödeme yapabilirsiniz.
                </p>

                <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-600 font-medium">
                  <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-md border border-slate-200">
                    💳 Tüm Kredi ve Banka Kartları
                  </span>
                  <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-md border border-slate-200">
                    🔒 Kart bilgileriniz sistemimizde tutulmaz
                  </span>
                  <span className="inline-flex items-center gap-1 bg-white px-2.5 py-1 rounded-md border border-slate-200">
                    📱 SMS Şifresi ile 3D Doğrulama
                  </span>
                </div>
              </div>
            )}

            {selectedPaymentMethod === 'bank_transfer' && (
              <div className="mt-4 p-4 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-emerald-950 flex items-center gap-2">
                    <Landmark className="w-4 h-4 text-emerald-700" />
                    <span>Havale Yapılacak Banka Hesaplarımız</span>
                  </div>
                  {havaleDiscount > 0 && (
                    <span className="text-[11px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                      Kazancınız: -{formatCurrency(havaleDiscount)}
                    </span>
                  )}
                </div>

                <p className="text-[11px] text-slate-600">
                  Lütfen siparişinizi verdikten sonra aşağıdaki hesaplardan birine havale/EFT yapınız. Açıklama kısmına sipariş kodunuzu yazmayı unutmayınız.
                </p>

                <div className="space-y-2 pt-1">
                  {(paymentSettings?.bank_transfer?.accounts || []).map((acc) => (
                    <div
                      key={acc.id}
                      className="p-3 bg-white rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-bold text-slate-900">{acc.bank_name}</div>
                        <div className="text-[11px] text-slate-600">{acc.account_holder}</div>
                        <div className="text-xs font-mono font-bold text-blue-900 mt-0.5">{acc.iban}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyIban(acc.iban)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-md transition"
                      >
                        {copiedIban === acc.iban ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedIban === acc.iban ? 'IBAN Kopyalandı' : 'IBAN Kopyala'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedPaymentMethod === 'cash_on_delivery' && (
              <div className="mt-4 p-4 rounded-xl border border-amber-200 bg-amber-50/40 space-y-2 text-xs">
                <div className="font-bold text-amber-950 flex items-center gap-2">
                  <Banknote className="w-4 h-4 text-amber-700" />
                  <span>Kapıda Nakit Ödeme Koşulları</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Siparişiniz adresinize ulaştığında kargo görevlisine nakit olarak toplam{' '}
                  <strong className="text-slate-900 font-bold">{formatCurrency(grandTotal)}</strong> ödeme yaparak kumaşınızı teslim alabilirsiniz.
                  Kapıda tahsilat hizmet bedeli olarak faturanıza{' '}
                  <strong className="text-amber-900">+{formatCurrency(paymentSettings?.cash_on_delivery?.additional_fee || 100)}</strong> eklenmiştir.
                </p>
              </div>
            )}

            {selectedPaymentMethod === 'card_on_delivery' && (
              <div className="mt-4 p-4 rounded-xl border border-purple-200 bg-purple-50/40 space-y-2 text-xs">
                <div className="font-bold text-purple-950 flex items-center gap-2">
                  <Truck className="w-4 h-4 text-purple-700" />
                  <span>Kapıda Kredi Kartı Tek Çekim Koşulları</span>
                </div>
                <p className="text-slate-600 leading-relaxed">
                  Kargo kuryesi adrese geldiğinde mobil POS cihazı ile banka veya kredi kartınızdan tek çekim olarak{' '}
                  <strong className="text-slate-900 font-bold">{formatCurrency(grandTotal)}</strong> tahsilat yapacaktır.
                  Kapıda mobil POS hizmet bedeli olarak siparişinize{' '}
                  <strong className="text-purple-900">+{formatCurrency(paymentSettings?.card_on_delivery?.additional_fee || 100)}</strong> eklenmiştir.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Order Summary & Confirmation (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4 sticky top-24">
            <h3 className="font-bold text-sm text-slate-900 pb-3 border-b border-slate-100 flex items-center justify-between">
              <span>Sipariş Özeti ({items.length + (outletLine ? 1 : 0)} Ürün)</span>
              <span className="text-xs text-blue-900 font-bold">
                {Math.round((items.reduce((acc, i) => acc + i.meterQuantity, 0) + (outletLine ? Number(outletLine.meter_length) : 0)) * 100) / 100} Metre
              </span>
            </h3>

            {/* Items list */}
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 pr-1">
              {items.map((item) => (
                <div key={`${item.productId}-${item.variantId}`} className="py-2.5 flex items-center gap-3">
                  <img
                    src={item.image}
                    alt={item.name}
                    className="w-12 h-12 rounded-lg object-cover border flex-shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {item.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {item.variantTitle && `${item.variantTitle} • `}
                      <strong>{item.meterQuantity}m</strong> × {formatCurrency(item.unitPrice)}
                    </div>
                  </div>
                  <div className="text-xs font-bold text-blue-950">
                    {formatCurrency(item.unitPrice * item.meterQuantity)}
                  </div>
                </div>
              ))}
              {outletLine && (
                <div className="py-2.5 flex items-center gap-3">
                  {outletLine.image_url ? (
                    <img
                      src={outletLine.image_url}
                      alt={outletLine.title}
                      className="w-12 h-12 rounded-lg object-cover border border-amber-300 flex-shrink-0"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                      }}
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg border border-amber-300 bg-amber-50 flex items-center justify-center flex-shrink-0">
                      <Scissors className="w-5 h-5 text-amber-500" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      <span className="text-[9px] font-black bg-amber-500 text-white px-1 py-0.5 rounded mr-1">OUTLET</span>
                      {outletLine.title}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Tek parça • <strong>{outletLine.meter_length}m</strong>
                    </div>
                  </div>
                  <div className="text-xs font-bold text-emerald-700">
                    {formatCurrency(outletLine.offer_price)}
                  </div>
                </div>
              )}
            </div>

            {/* Kupon Kodu */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              {couponCode ? (
                <div className={`p-2.5 rounded-xl border flex items-center justify-between text-xs ${couponInvalid ? 'bg-red-50 border-red-200' : 'bg-emerald-50 border-emerald-200'}`}>
                  <div className="flex items-center gap-2 min-w-0">
                    {couponInvalid ? (
                      <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                    ) : (
                      <Tag className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                    )}
                    <div className="min-w-0">
                      <span className={`font-bold ${couponInvalid ? 'text-red-800 line-through' : 'text-emerald-900'}`}>{couponCode}</span>
                      {couponInvalid ? (
                        <span className="block text-red-700 text-[11px]">{quote?.couponError}</span>
                      ) : (
                        <span className="text-emerald-700 text-[11px] ml-1">
                          {quote?.coupon?.free_shipping ? 'ücretsiz kargo uygulandı' : 'uygulandı'}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="text-[11px] font-bold text-red-600 hover:underline flex-shrink-0"
                  >
                    Kaldır ✕
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Tag className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Kupon kodunuz varsa giriniz"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyCoupon();
                        }
                      }}
                      className="w-full pl-8 pr-2.5 py-2 bg-slate-50 border border-slate-300 rounded-lg text-xs uppercase font-medium focus:bg-white focus:ring-1 focus:ring-blue-800 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    disabled={isApplyingCoupon || !couponInput.trim()}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg transition disabled:opacity-50"
                  >
                    {isApplyingCoupon ? '...' : 'Uygula'}
                  </button>
                </div>
              )}
              {couponFeedback && !couponCode && (
                <div className={`text-[11px] font-medium ${couponFeedback.success ? 'text-emerald-700' : 'text-red-600'}`}>
                  {couponFeedback.message}
                </div>
              )}
              {quote?.hint && (
                <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 flex items-start gap-2 text-[11px] font-semibold text-amber-900">
                  <Gift className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                  <span>{quote.hint.message}</span>
                </div>
              )}
            </div>

            {/* Price Calculations */}
            <div className="space-y-2 pt-3 border-t border-slate-100 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Ara Toplam (KDV Dahil)</span>
                <span className="font-semibold text-slate-900">{formatCurrency(orderSubtotal)}</span>
              </div>

              {cartDiscountAmount > 0 && quote?.cartDiscount && (
                <div className="flex justify-between text-emerald-700 font-medium">
                  <span>{quote.cartDiscount.label}</span>
                  <span>-{formatCurrency(cartDiscountAmount)}</span>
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

              {havaleDiscount > 0 && (
                <div className="flex justify-between text-emerald-700 font-bold bg-emerald-50 px-2 py-1 rounded">
                  <span>Havale / EFT İndirimi (%{paymentSettings?.bank_transfer?.discount_percentage})</span>
                  <span>-{formatCurrency(havaleDiscount)}</span>
                </div>
              )}

              <div className="flex justify-between text-slate-600">
                <span>{selectedCarrierObj ? `Kargo (${selectedCarrierObj.label})` : 'Kargo'}</span>
                <span>
                  {shippingFee === 0 ? (
                    <span className="text-emerald-600 font-bold">ÜCRETSİZ</span>
                  ) : (
                    formatCurrency(shippingFee)
                  )}
                </span>
              </div>

              {transparentOption?.active && transparentCargo && (
                <div className="flex justify-between text-slate-600">
                  <span>{transparentOption.label || 'Şeffaf Kargo'}</span>
                  <span>{transparentFee > 0 ? `+${formatCurrency(transparentFee)}` : 'Ücretsiz'}</span>
                </div>
              )}

              {paymentFee > 0 && (
                <div className="flex justify-between text-amber-800 font-medium bg-amber-50 px-2 py-1 rounded">
                  <span>Kapıda Ödeme Hizmet Bedeli</span>
                  <span>+{formatCurrency(paymentFee)}</span>
                </div>
              )}

              <div className="flex justify-between text-[11px] text-slate-400 pt-1">
                <span>KDV Tutarı (%10 Dahil)</span>
                <span>{formatCurrency(taxAmount)}</span>
              </div>

              <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
                <span>Ödenecek Toplam</span>
                <span className="text-blue-900">{formatCurrency(grandTotal)}</span>
              </div>
            </div>

            {/* Terms checkbox */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <label className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-600 leading-snug">
                <input
                  type="checkbox"
                  required
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-0.5 rounded text-blue-900"
                />
                <span>
                  <Link href="/kurumsal/mesafeli-satis-sozlesmesi" target="_blank" className="text-blue-900 underline font-semibold">
                    Mesafeli Satış Sözleşmesi
                  </Link>
                  &apos;ni ve Ön Bilgilendirme Koşullarını okudum, onaylıyorum.
                </span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer text-[11px] text-slate-600 leading-snug">
                <input
                  type="checkbox"
                  checked={reminderConsent}
                  onChange={(e) => setReminderConsent(e.target.checked)}
                  className="mt-0.5 rounded text-blue-900"
                />
                <span>
                  Siparişimi tamamlamazsam sepetimle ilgili bana e-posta / WhatsApp ile hatırlatma ve kampanya
                  iletisi gönderilmesine izin veriyorum. (İsteğe bağlı, istediğim zaman iptal edebilirim.)
                </span>
              </label>
            </div>

            {submitAttempted && missingFields.length > 0 && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-start gap-2 border border-red-200">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>
                  Siparişi tamamlamak için şu bilgileri kontrol edin: <b>{missingFields.join(', ')}</b>
                </span>
              </div>
            )}

            {errorMessage && (
              <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl flex items-center gap-2 border border-red-200">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full py-4 bg-blue-900 hover:bg-blue-800 disabled:bg-slate-400 text-white font-bold text-sm rounded-xl shadow-lg shadow-blue-900/15 flex items-center justify-center gap-2 transition transform active:scale-95"
            >
              <Lock className="w-4 h-4" />
              <span>{isSubmitting ? 'İşleminiz Yapılıyor...' : `Siparişi Onayla & Tamamla (${formatCurrency(grandTotal)})`}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
