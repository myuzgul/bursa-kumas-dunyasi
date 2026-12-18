'use client';

import React, { useEffect, useState } from 'react';
import { 
  Truck, 
  Save, 
  CheckCircle2, 
  AlertCircle, 
  Sparkles, 
  ShoppingBag, 
  CreditCard, 
  Info,
  Layers,
  ArrowRight,
  ShieldCheck
} from 'lucide-react';
import { formatCurrency } from '@/lib/services/meterEngine';

export default function AdminShippingSettingsPage() {
  const [threshold, setThreshold] = useState<number>(1000);
  const [cost, setCost] = useState<number>(79.90);
  const [carrierName, setCarrierName] = useState<string>('DHL Kargo');
  const [announcementText, setAnnouncementText] = useState<string>('');
  const [isActive, setIsActive] = useState<number>(1);

  // DHL Specific integration fields
  const [dhlActive, setDhlActive] = useState<number>(1);
  const [dhlTestMode, setDhlTestMode] = useState<number>(0);
  const [dhlCustomerCode, setDhlCustomerCode] = useState<string>('');
  const [dhlApiKey, setDhlApiKey] = useState<string>('');
  const [dhlApiSecret, setDhlApiSecret] = useState<string>('');
  const [dhlBranchCode, setDhlBranchCode] = useState<string>('');
  const [dhlSenderName, setDhlSenderName] = useState<string>('Bursa Kumaş Dünyası');
  const [dhlSenderPhone, setDhlSenderPhone] = useState<string>('0 (542) 393 98 16');
  const [dhlSenderAddress, setDhlSenderAddress] = useState<string>('Anadolu, 2. Kanarya Sk. No:3/A, 16350 Yıldırım/Bursa');
  const [dhlAutoLabel, setDhlAutoLabel] = useState<number>(1);

  // Şeffaf kargo (ödeme sayfasında kargodan sonra sorulan ek hizmet)
  const [tcActive, setTcActive] = useState<number>(0);
  const [tcFee, setTcFee] = useState<number>(15);
  const [tcLabel, setTcLabel] = useState<string>('Şeffaf Kargo');
  const [tcDesc, setTcDesc] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [successMsg, setSuccessMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/admin/settings/shipping');
      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          setThreshold(data.settings.free_shipping_threshold ?? 1000);
          setCost(data.settings.shipping_cost ?? 79.90);
          setCarrierName(data.settings.carrier_name || 'DHL Kargo');
          setAnnouncementText(data.settings.announcement_text || '');
          setIsActive(data.settings.is_active ?? 1);
          setDhlActive(data.settings.dhl_integration_active ?? 1);
          setDhlTestMode(data.settings.dhl_test_mode ?? 0);
          setDhlCustomerCode(data.settings.dhl_customer_code || '');
          setDhlApiKey(data.settings.dhl_api_key || '');
          setDhlApiSecret(data.settings.dhl_api_secret || '');
          setDhlBranchCode(data.settings.dhl_branch_code || '');
          setDhlSenderName(data.settings.dhl_sender_name || 'Bursa Kumaş Dünyası');
          setDhlSenderPhone(data.settings.dhl_sender_phone || '0 (542) 393 98 16');
          setDhlSenderAddress(data.settings.dhl_sender_address || 'Anadolu, 2. Kanarya Sk. No:3/A, 16350 Yıldırım/Bursa');
          setDhlAutoLabel(data.settings.dhl_auto_generate_label ?? 1);
          setTcActive(Number(data.settings.transparent_cargo_active) === 1 ? 1 : 0);
          setTcFee(data.settings.transparent_cargo_fee ?? 15);
          setTcLabel(data.settings.transparent_cargo_label || 'Şeffaf Kargo');
          setTcDesc(data.settings.transparent_cargo_description || '');
        }
      }
    } catch (e) {
      // Ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg('');
    setErrorMsg('');

    try {
      const res = await fetch('/api/admin/settings/shipping', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          free_shipping_threshold: Number(threshold),
          shipping_cost: Number(cost),
          carrier_name: carrierName,
          announcement_text: announcementText,
          is_active: isActive,
          dhl_integration_active: dhlActive,
          dhl_test_mode: dhlTestMode,
          dhl_customer_code: dhlCustomerCode,
          dhl_api_key: dhlApiKey,
          dhl_api_secret: dhlApiSecret,
          dhl_branch_code: dhlBranchCode,
          dhl_sender_name: dhlSenderName,
          dhl_sender_phone: dhlSenderPhone,
          dhl_sender_address: dhlSenderAddress,
          dhl_auto_generate_label: dhlAutoLabel,
          transparent_cargo_active: tcActive,
          transparent_cargo_fee: Number(tcFee),
          transparent_cargo_label: tcLabel,
          transparent_cargo_description: tcDesc,
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setSuccessMsg('Kargo ve DHL entegrasyon ayarları başarıyla kaydedildi!');
        setTimeout(() => setSuccessMsg(''), 4000);
      } else {
        setErrorMsg(data.error || 'Ayarlar kaydedilemedi.');
      }
    } catch (err: any) {
      setErrorMsg('Bir bağlantı hatası oluştu.');
    } finally {
      setSaving(false);
    }
  };

  const isAlwaysFree = Number(threshold) === 0;

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <Truck className="w-6 h-6 text-blue-600" />
            Kargo ve Ücretsiz Teslimat Ayarları
          </h1>
          <p className="text-xs text-slate-500">
            Ücretsiz kargo sepet limiti, sabit kargo ücreti ve duyuru çubuğu metinlerini buradan yönetebilirsiniz.
          </p>
        </div>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 text-emerald-800 rounded-2xl border border-emerald-200 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-red-50 text-red-700 rounded-2xl border border-red-200 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white p-12 rounded-3xl border border-slate-200 text-center text-xs text-slate-400">
          Ayarlar yükleniyor...
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Form (7 cols) */}
            <div className="lg:col-span-7 bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm space-y-5 text-xs">
              {/* Free Shipping Threshold */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-800 text-sm">
                    Ücretsiz Kargo Sepet Alt Limiti (TL)
                  </label>
                  {isAlwaysFree ? (
                    <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full font-black text-[11px]">
                      🎉 Tüm Siparişlerde Kargo Bedava!
                    </span>
                  ) : (
                    <span className="text-slate-500 font-semibold">
                      {Number(threshold).toLocaleString('tr-TR')} TL ve üzeri
                    </span>
                  )}
                </div>

                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="50"
                    required
                    value={threshold}
                    onChange={(e) => setThreshold(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-3 text-slate-900 font-bold text-base focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
                    TL
                  </span>
                </div>

                <p className="text-[11px] text-slate-500 leading-relaxed">
                  💡 <strong>Önemli Kural:</strong> Buraya <strong>0</strong> yazarsanız sepet tutarı ne olursa olsun <strong>tüm siparişlerde kargo doğrudan bedava</strong> olur.
                </p>

                {/* Quick Presets */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <span className="text-slate-400 text-[11px] self-center mr-1">Hızlı Seçim:</span>
                  {[
                    { label: '0 TL (Her Zaman Bedava)', val: 0 },
                    { label: '500 TL', val: 500 },
                    { label: '750 TL', val: 750 },
                    { label: '1.000 TL', val: 1000 },
                    { label: '1.500 TL', val: 1500 },
                    { label: '2.000 TL', val: 2000 },
                  ].map((p) => (
                    <button
                      key={p.val}
                      type="button"
                      onClick={() => setThreshold(p.val)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition border ${
                        threshold === p.val
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Standard Shipping Cost */}
              <div className="space-y-2 pt-3 border-t border-slate-100">
                <label className="font-bold text-slate-800 text-sm block">
                  Sabit Kargo Ücreti (Limit Altı İçin)
                </label>
                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="0.10"
                    required
                    value={cost}
                    onChange={(e) => setCost(parseFloat(e.target.value) || 0)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-slate-900 font-bold text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-bold">
                    TL
                  </span>
                </div>
                <p className="text-[11px] text-slate-400">
                  Ücretsiz kargo limitinin altında kalan siparişlerden tahsil edilecek kargo bedeli.
                </p>
              </div>

              {/* Carrier Name */}
              <div className="space-y-2 pt-3 border-t border-slate-100">
                <label className="font-bold text-slate-800 text-sm block">
                  Anlaşmalı Kargo Firması
                </label>
                <input
                  type="text"
                  required
                  value={carrierName}
                  onChange={(e) => setCarrierName(e.target.value)}
                  placeholder="Örn: DHL Kargo"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-4 py-2.5 text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {/* Şeffaf Kargo */}
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <label className="font-bold text-slate-800 text-sm block">Şeffaf Kargo Seçeneği</label>
                    <p className="text-[11px] text-slate-500">
                      Açıkken ödeme sayfasında kargo seçiminden sonra müşteriye sorulur; seçerse ücret siparişe eklenir ve iş kağıdında belirgin görünür.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTcActive(tcActive ? 0 : 1)}
                    className={`flex-shrink-0 px-3 py-1.5 rounded-full text-[11px] font-black border transition ${
                      tcActive ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-100 text-slate-500 border-slate-300'
                    }`}
                  >
                    {tcActive ? 'AÇIK' : 'KAPALI'}
                  </button>
                </div>
                {tcActive ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="font-semibold text-slate-600 block mb-1">Ücret (TL)</label>
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={tcFee}
                        onChange={(e) => setTcFee(parseFloat(e.target.value) || 0)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-bold focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="font-semibold text-slate-600 block mb-1">Görünen ad</label>
                      <input
                        type="text"
                        value={tcLabel}
                        onChange={(e) => setTcLabel(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="font-semibold text-slate-600 block mb-1">Müşteriye gösterilecek açıklama</label>
                      <textarea
                        rows={2}
                        value={tcDesc}
                        onChange={(e) => setTcDesc(e.target.value)}
                        placeholder="Örn: Siparişiniz şeffaf kargo poşetiyle gönderilir."
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                ) : null}
              </div>

              {/* Kargo entegrasyonu: Navlungo */}
              <a
                href="/admin/navlungo"
                className="block p-4 rounded-2xl border border-blue-200 bg-blue-50/60 hover:bg-blue-50 transition"
              >
                <div className="text-xs font-black text-blue-950 flex items-center gap-1.5">
                  <Truck className="w-4 h-4" /> Kargo entegrasyonu: Navlungo
                </div>
                <p className="text-[11px] text-blue-900/80 mt-1">
                  Kargo kesimi, etiket yazdırma ve müşteriye sunulan kargo firmaları (PTT / MNG) Navlungo ayarlarından yönetilir. Ayarlara gitmek için tıklayın →
                </p>
              </a>

              {/* Save Button */}
              <div className="pt-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-black text-xs rounded-xl shadow-md transition flex items-center justify-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Kaydediliyor...' : 'Kargo & DHL Ayarlarını Kaydet'}</span>
                </button>
              </div>
            </div>

            {/* Right Live Preview Box (5 cols) */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-slate-900 text-white p-6 rounded-3xl shadow-sm space-y-4">
                <h3 className="font-black text-sm text-slate-200 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Müşterinin Göreceği Canlı Önizleme
                </h3>

                {/* 1. Header Top Announcement */}
                <div className="space-y-1.5 bg-slate-800/80 p-3.5 rounded-2xl border border-slate-700 text-xs">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">1. Site Üst Duyuru Çubuğu</span>
                  <div className="flex items-center gap-2 font-bold text-white">
                    <Truck className="w-4 h-4 text-blue-400" />
                    <span>
                      {isAlwaysFree
                        ? 'Tüm Siparişlerde Ücretsiz Kargo'
                        : `${Number(threshold).toLocaleString('tr-TR')} TL Üzeri Ücretsiz Kargo`}
                    </span>
                  </div>
                </div>

                {/* 2. Product Detail Page Box */}
                <div className="space-y-1.5 bg-slate-800/80 p-3.5 rounded-2xl border border-slate-700 text-xs">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">2. Ürün Detay Sayfası</span>
                  <p className="text-slate-300">
                    {isAlwaysFree
                      ? 'KDV Dahildir. Tüm siparişlerde kargo ücretsizdir.'
                      : `KDV Dahildir. ${Number(threshold).toLocaleString('tr-TR')} TL üzeri siparişlerde kargo ücretsizdir.`}
                  </p>
                </div>

                {/* 3. Cart Drawer Calculation */}
                <div className="space-y-1.5 bg-slate-800/80 p-3.5 rounded-2xl border border-slate-700 text-xs">
                  <span className="text-[10px] text-slate-400 uppercase font-bold block">3. Sepet Çekmecesi & Ödeme</span>
                  <div className="bg-slate-950 p-3 rounded-xl space-y-1">
                    <div className="flex justify-between text-slate-400">
                      <span>Örnek Sepet Tutarı:</span>
                      <span>450,00 TL</span>
                    </div>
                    <div className="flex justify-between text-slate-300 font-bold">
                      <span>Kargo Ücreti:</span>
                      <span className={isAlwaysFree ? 'text-emerald-400' : 'text-slate-200'}>
                        {isAlwaysFree ? 'ÜCRETSİZ' : `${Number(cost).toFixed(2)} TL`}
                      </span>
                    </div>
                    <div className="flex justify-between text-white font-black pt-1 border-t border-slate-800">
                      <span>Genel Toplam:</span>
                      <span className="text-amber-400">
                        {isAlwaysFree ? '450,00 TL' : `${(450 + Number(cost)).toFixed(2)} TL`}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-blue-50 border border-blue-200 rounded-3xl text-xs text-blue-900 space-y-1.5">
                <p className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-700" />
                  Otomatik Eşzamanlama
                </p>
                <p className="text-[11px] text-blue-800 leading-relaxed">
                  Burada yaptığınız değişiklikler veritabanına anında yazılır ve mağaza başlığı, ürün sayfaları, sepet çekmecesi ve checkout adımlarında anında aktif olur.
                </p>
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
