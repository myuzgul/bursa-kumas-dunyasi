'use client';

import React, { useEffect, useState } from 'react';
import { Truck, Save, PlugZap, Plus, Trash2, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

interface Carrier {
  key: string;
  label: string;
  carrier_id: number;
  is_active: number;
  cod: number;
}

interface Settings {
  is_active: number;
  test_mode: number;
  username: string;
  has_password: boolean;
  sender_address_id: string;
  post_type: number;
  desi_per_meter: number;
  min_desi: number;
  barcode_type: string;
  carriers: Carrier[];
  default_carrier: string;
}

const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900';

export default function AdminNavlungoPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [test, setTest] = useState<any>(null);
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    fetch('/api/admin/navlungo', { cache: 'no-store' })
      .then(async (r) => {
        if (r.status === 401) {
          setAuthError(true);
          return null;
        }
        return r.json();
      })
      .then((d) => d && setS(d.settings))
      .catch(() => setMsg({ ok: false, text: 'Ayarlar yüklenemedi.' }));
  }, []);

  const set = (patch: Partial<Settings>) => setS((prev) => (prev ? { ...prev, ...patch } : prev));
  const setCarrier = (idx: number, patch: Partial<Carrier>) =>
    setS((prev) => (prev ? { ...prev, carriers: prev.carriers.map((c, i) => (i === idx ? { ...c, ...patch } : c)) } : prev));

  const save = async (): Promise<boolean> => {
    if (!s) return false;
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/admin/navlungo', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...s, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Kaydedilemedi.');
      setS(data.settings);
      setPassword('');
      setMsg({ ok: true, text: 'Navlungo ayarları kaydedildi.' });
      return true;
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    setMsg(null);
    try {
      if (!(await save())) return;
      const res = await fetch('/api/admin/navlungo', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Bağlantı kurulamadı.');
      setTest(data);
      setMsg({ ok: true, text: 'Navlungo bağlantısı başarılı.' });
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setTesting(false);
    }
  };

  if (authError) {
    return (
      <div className="max-w-lg mx-auto mt-16 p-6 bg-white rounded-2xl border border-red-200 text-center space-y-2">
        <AlertTriangle className="w-8 h-8 text-red-500 mx-auto" />
        <p className="font-bold text-sm text-slate-900">Oturum gerekli</p>
        <a href="/auth/giris" className="inline-block mt-2 px-4 py-2 bg-blue-900 text-white text-xs font-bold rounded-xl">Giriş Yap</a>
      </div>
    );
  }
  if (!s) return <div className="p-12 text-center text-sm text-slate-500">Yükleniyor...</div>;

  return (
    <div className="space-y-5 max-w-4xl mx-auto pb-16">
      <div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
          <Truck className="w-6 h-6 text-blue-900" /> Navlungo Kargo Entegrasyonu
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Kargolar Navlungo üzerinden kesilir. Müşteri ödeme sayfasında buradaki aktif kargo firmalarından birini seçer.
        </p>
      </div>

      {msg && (
        <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${msg.ok ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
          {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {msg.text}
        </div>
      )}

      {/* API bilgileri */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <input type="checkbox" checked={s.is_active === 1} onChange={(e) => set({ is_active: e.target.checked ? 1 : 0 })} />
            Entegrasyon aktif
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <input type="checkbox" checked={s.test_mode === 1} onChange={(e) => set({ test_mode: e.target.checked ? 1 : 0 })} />
            Test ortamı (domestic-qa)
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">API Kullanıcı Adı</label>
            <input value={s.username} onChange={(e) => set({ username: e.target.value })} className={inputCls} autoComplete="off" />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">API Şifresi</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={s.has_password ? '•••••••• (kayıtlı – değiştirmek için yazın)' : ''}
              className={inputCls}
              autoComplete="new-password"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Gönderici Adres No (Adres Defteri)</label>
            <input value={s.sender_address_id} onChange={(e) => set({ sender_address_id: e.target.value.replace(/\D/g, '') })} placeholder="Bağlantı testinden seçebilirsiniz" className={inputCls} />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Gönderi Tipi</label>
            <select value={s.post_type} onChange={(e) => set({ post_type: Number(e.target.value) })} className={inputCls}>
              <option value={2}>Standart teslimat</option>
              <option value={1}>Aynı gün teslimat</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Metre başı desi (öneri için)</label>
            <input type="number" step="0.05" value={s.desi_per_meter} onChange={(e) => set({ desi_per_meter: Number(e.target.value) })} className={inputCls} />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">En az desi</label>
            <input type="number" step="0.5" value={s.min_desi} onChange={(e) => set({ min_desi: Number(e.target.value) })} className={inputCls} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-black rounded-xl disabled:opacity-50">
            <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor...' : 'Kaydet'}
          </button>
          <button onClick={runTest} disabled={testing || saving} className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-xl disabled:opacity-50">
            <PlugZap className="w-4 h-4" /> {testing ? 'Deneniyor...' : 'Kaydet ve Bağlantıyı Test Et'}
          </button>
        </div>
        <p className="text-[10px] text-slate-500 flex items-start gap-1">
          <Info className="w-3.5 h-3.5 flex-shrink-0" />
          API kullanıcı adı ve şifresini Navlungo panelinizden (Entegrasyonlar / API) alabilirsiniz. Test ortamı için domestic-qa.navlungo.com üzerinden ayrı üyelik gerekir.
        </p>
      </section>

      {/* Test sonucu */}
      {test && (
        <section className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-4">
          {test.warnings?.length > 0 && (
            <div className="text-[11px] text-amber-800 bg-amber-50 rounded-lg p-2">{test.warnings.join(' · ')}</div>
          )}
          <div>
            <h3 className="text-xs font-black text-slate-900 mb-2">Gönderici adresleriniz (birini seçin)</h3>
            {test.addresses.length === 0 ? (
              <p className="text-[11px] text-slate-500">Navlungo adres defterinizde gönderici adresi yok. Navlungo panelinden ekleyin.</p>
            ) : (
              <div className="space-y-1.5">
                {test.addresses.map((a: any) => (
                  <label key={a.id} className="flex items-center gap-2 text-[11px] p-2 rounded-lg border border-slate-200 cursor-pointer hover:bg-slate-50">
                    <input type="radio" checked={s.sender_address_id === String(a.id)} onChange={() => set({ sender_address_id: String(a.id) })} />
                    <strong>#{a.id}</strong> {a.name} – {a.line} {a.is_main ? '(ana depo)' : ''}
                  </label>
                ))}
              </div>
            )}
          </div>
          <div>
            <h3 className="text-xs font-black text-slate-900 mb-2">Hesabınızdaki taşıyıcılar</h3>
            <div className="flex flex-wrap gap-1.5">
              {test.carriers.map((c: any) => (
                <span key={c.id} className="text-[11px] px-2 py-1 rounded-lg bg-slate-100 font-semibold">
                  #{c.id} {c.name} {c.cod ? '· kapıda ödeme ✓' : ''}
                </span>
              ))}
            </div>
            <p className="text-[10px] text-slate-500 mt-1">Aşağıdaki kargo firmalarına bu numaraları yazın, sonra Kaydet&apos;e basın.</p>
          </div>
        </section>
      )}

      {/* Kargo firmaları */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-black text-slate-900">Müşteriye sunulan kargo firmaları</h2>
          <button
            onClick={() => set({ carriers: [...s.carriers, { key: `k${Date.now() % 100000}`, label: 'Yeni Kargo', carrier_id: 0, is_active: 0, cod: 0 }] })}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold rounded-lg"
          >
            <Plus className="w-3.5 h-3.5" /> Firma Ekle
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-slate-500">
              <tr>
                <th className="text-left py-1">Varsayılan</th>
                <th className="text-left">Müşteriye görünen ad</th>
                <th className="text-left">Navlungo taşıyıcı no</th>
                <th className="text-center">Kapıda ödeme</th>
                <th className="text-center">Aktif</th>
                <th></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {s.carriers.map((c, i) => (
                <tr key={c.key}>
                  <td className="py-2"><input type="radio" checked={s.default_carrier === c.key} onChange={() => set({ default_carrier: c.key })} /></td>
                  <td><input value={c.label} onChange={(e) => setCarrier(i, { label: e.target.value })} className={`${inputCls} max-w-[180px]`} /></td>
                  <td>
                    <input type="number" value={c.carrier_id || ''} onChange={(e) => setCarrier(i, { carrier_id: Number(e.target.value) || 0 })} placeholder="ör. 14" className={`${inputCls} max-w-[110px] ${c.carrier_id ? '' : 'border-amber-400'}`} />
                  </td>
                  <td className="text-center"><input type="checkbox" checked={c.cod === 1} onChange={(e) => setCarrier(i, { cod: e.target.checked ? 1 : 0 })} /></td>
                  <td className="text-center"><input type="checkbox" checked={c.is_active === 1} onChange={(e) => setCarrier(i, { is_active: e.target.checked ? 1 : 0 })} /></td>
                  <td className="text-right">
                    <button onClick={() => set({ carriers: s.carriers.filter((_, j) => j !== i) })} className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100"><Trash2 className="w-3.5 h-3.5" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[10px] text-slate-500">
          PTT Kargo&apos;nun Navlungo numarası 14&apos;tür ve Navlungo dokümanına göre kapıda ödeme desteklemez. MNG Kargo&apos;nun numarası hesabınıza göre değişir;
          &quot;Bağlantıyı Test Et&quot; ile listeden bakıp yazın. Kapıda ödeme olmayan firma seçilirse müşteri ödeme sayfasında kapıda ödemeyi seçemez.
        </p>
        <button onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-black rounded-xl disabled:opacity-50">
          <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor...' : 'Kaydet'}
        </button>
      </section>
    </div>
  );
}
