'use client';

import React, { useState, useEffect } from 'react';
import { Receipt, Save, CheckCircle2, AlertCircle, Key, Info } from 'lucide-react';

interface Settings {
  is_active: number;
  is_auto_invoice: number;
  parkbulut_web_site: string;
  parkbulut_api_key: string;
  default_vat_rate: number;
  has_api_key?: number;
  api_key_hint?: string;
}

const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-900';

export default function AdminInvoiceSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [settings, setSettings] = useState<Settings>({
    is_active: 1,
    is_auto_invoice: 0,
    parkbulut_web_site: 'www.bursakumasdunyasi.com',
    parkbulut_api_key: '',
    default_vat_rate: 10,
  });

  useEffect(() => {
    fetch('/api/admin/settings/invoice', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.settings) setSettings((prev) => ({ ...prev, ...data.settings, parkbulut_api_key: '' }));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/admin/settings/invoice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Kaydedilemedi.');
      setSettings((prev) => ({ ...prev, ...data.settings, parkbulut_api_key: '' }));
      setMsg({ ok: true, text: 'Fatura ayarları kaydedildi.' });
    } catch (err: any) {
      setMsg({ ok: false, text: err.message || 'Kaydedilemedi.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="text-xs text-slate-500">Yükleniyor…</div>;

  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-xl font-black text-slate-900 flex items-center gap-2">
          <Receipt className="w-5 h-5 text-blue-900" /> Fatura Ayarları (Park Bulut)
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Fatura numarası, seri, ETTN ve firma (düzenleyen) bilgileri Park Bulut tarafından otomatik oluşturulur; burada girilmez.
        </p>
      </div>

      <div className="flex gap-2 items-start bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-3 text-xs">
        <Info className="w-4 h-4 mt-0.5 shrink-0" />
        <div>
          Park Bulut ile otomatik fatura bağlantısı <b>henüz kurulmadı</b>. Park Bulut &gt; E-Ticaret Entegrasyonu ekranındaki
          &quot;Entegrasyon şablonu&quot; dosyası ile kurulacak. O zamana kadar faturaları Park Bulut panelinden kesiniz; site hiçbir siparişi
          &quot;fatura kesildi&quot; olarak işaretlemez.
        </div>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <label className="flex items-center gap-2 text-sm font-bold text-slate-800">
          <input
            type="checkbox"
            checked={settings.is_active === 1}
            onChange={(e) => setSettings({ ...settings, is_active: e.target.checked ? 1 : 0 })}
          />
          Fatura entegrasyonu açık
        </label>

        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Web Site Adı (Park Bulut&apos;taki ile aynı)</label>
          <input
            className={inputCls}
            value={settings.parkbulut_web_site}
            onChange={(e) => setSettings({ ...settings, parkbulut_web_site: e.target.value })}
            placeholder="www.bursakumasdunyasi.com"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1 flex items-center gap-1">
            <Key className="w-3.5 h-3.5" /> Api Key
          </label>
          <input
            type="password"
            autoComplete="off"
            className={inputCls}
            value={settings.parkbulut_api_key}
            onChange={(e) => setSettings({ ...settings, parkbulut_api_key: e.target.value })}
            placeholder={settings.has_api_key ? `Kayıtlı (${settings.api_key_hint}) — değiştirmek için yeni anahtarı yazın` : 'Park Bulut > E-Ticaret Entegrasyonu > Api Key'}
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 mb-1">Kumaş KDV Oranı (%)</label>
          <input
            type="number"
            min={1}
            className={inputCls + ' max-w-[120px]'}
            value={settings.default_vat_rate}
            onChange={(e) => setSettings({ ...settings, default_vat_rate: Number(e.target.value) || 10 })}
          />
        </div>

        <label className="flex items-center gap-2 text-sm font-bold text-slate-400" title="Park Bulut bağlantısı kurulunca açılabilir">
          <input type="checkbox" disabled checked={false} readOnly />
          Otomatik fatura kesimi (bağlantı kurulunca açılacak)
        </label>

        {msg && (
          <div className={`flex items-center gap-2 text-xs font-bold rounded-xl px-3 py-2 ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
            {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />} {msg.text}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-bold flex items-center gap-2 disabled:opacity-60"
        >
          <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor…' : 'Kaydet'}
        </button>
      </form>
    </div>
  );
}
