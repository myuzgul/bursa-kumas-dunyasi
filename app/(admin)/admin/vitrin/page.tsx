'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Sparkles, Save, Search, Plus, X, ArrowUp, ArrowDown, ChevronsUp, AlertTriangle, CheckCircle2, ExternalLink, Package,
} from 'lucide-react';

interface Item {
  id: string;
  name: string;
  sku: string;
  image: string;
  price: number;
  category: string;
  is_active: number;
  in_stock: boolean;
  is_featured: number;
}

interface Settings {
  title: string;
  subtitle: string;
  badge_suffix: string;
  show_model_count: number;
  is_active: number;
}

const tl = (n: number) => `${Number(n || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900';

/** Sunucu yanıtını güvenle okur (HTML hata sayfası gelirse anlaşılır mesaj verir). */
async function readJson(res: Response) {
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) {
    throw new Error(res.status === 401 ? 'Oturumunuz sona ermiş, tekrar giriş yapın.' : `Sunucu beklenmeyen yanıt verdi (HTTP ${res.status}). Sayfayı yenileyip tekrar deneyin.`);
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Hata (HTTP ${res.status})`);
  return data;
}

const Thumb: React.FC<{ src: string }> = ({ src }) => (
  <img
    src={src}
    alt=""
    className="w-11 h-14 rounded-lg object-cover bg-slate-100 border border-slate-200 flex-shrink-0"
    onError={(e) => {
      (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
    }}
  />
);

export default function AdminVitrinPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [featured, setFeatured] = useState<Item[]>([]);
  const [results, setResults] = useState<Item[]>([]);
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const searchSeq = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await readJson(await fetch('/api/admin/showcase', { cache: 'no-store' }));
      setSettings({
        title: data.settings.title || '',
        subtitle: data.settings.subtitle || '',
        badge_suffix: data.settings.badge_suffix || 'Kumaş',
        show_model_count: data.settings.show_model_count ?? 1,
        is_active: data.settings.is_active ?? 1,
      });
      setFeatured(data.featured || []);
      setDirty(false);
    } catch (err: any) {
      setToast({ ok: false, text: err.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Ürün arama (yazmayı bırakınca)
  useEffect(() => {
    const seq = ++searchSeq.current;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await readJson(await fetch(`/api/admin/showcase?q=${encodeURIComponent(q.trim())}`, { cache: 'no-store' }));
        if (seq === searchSeq.current) setResults(data.results || []);
      } catch (err: any) {
        if (seq === searchSeq.current) setToast({ ok: false, text: err.message });
      } finally {
        if (seq === searchSeq.current) setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const featuredIds = new Set(featured.map((f) => f.id));

  const add = (item: Item, toTop = false) => {
    if (featuredIds.has(item.id)) return;
    setFeatured((list) => (toTop ? [{ ...item, is_featured: 1 }, ...list] : [...list, { ...item, is_featured: 1 }]));
    setDirty(true);
  };
  const remove = (id: string) => {
    setFeatured((list) => list.filter((x) => x.id !== id));
    setDirty(true);
  };
  const move = (idx: number, to: number) => {
    setFeatured((list) => {
      if (to < 0 || to >= list.length) return list;
      const copy = [...list];
      const [it] = copy.splice(idx, 1);
      copy.splice(to, 0, it);
      return copy;
    });
    setDirty(true);
  };
  const setS = (patch: Partial<Settings>) => {
    setSettings((s) => (s ? { ...s, ...patch } : s));
    setDirty(true);
  };

  const save = async () => {
    if (!settings) return;
    setSaving(true);
    setToast(null);
    try {
      await readJson(
        await fetch('/api/admin/showcase', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ settings, productIds: featured.map((f) => f.id) }),
        })
      );
      setDirty(false);
      setToast({ ok: true, text: 'Vitrin kaydedildi. Anasayfada 1 dakika içinde görünür.' });
    } catch (err: any) {
      setToast({ ok: false, text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const hiddenCount = featured.filter((f) => !f.in_stock || f.is_active !== 1).length;

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-24">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-amber-500" /> Anasayfa Vitrini
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Sağdan ürün arayıp ekleyin, soldan sırasını ayarlayın, en son <strong>Kaydet</strong>&apos;e basın.
            Stokta olmayan ürünler anasayfada otomatik gizlenir.
          </p>
        </div>
        <Link href="/" target="_blank" className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl">
          <ExternalLink className="w-4 h-4" /> Anasayfayı Aç
        </Link>
      </div>

      {toast && (
        <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${toast.ok ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}

      {/* Ayarlar */}
      {settings && (
        <section className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Vitrin başlığı</label>
            <input value={settings.title} onChange={(e) => setS({ title: e.target.value })} className={inputCls} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Alt açıklama (isteğe bağlı)</label>
            <input value={settings.subtitle} onChange={(e) => setS({ subtitle: e.target.value })} className={inputCls} />
          </div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <input type="checkbox" checked={settings.is_active === 1} onChange={(e) => setS({ is_active: e.target.checked ? 1 : 0 })} />
            Vitrin anasayfada görünsün
          </label>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <input type="checkbox" checked={settings.show_model_count === 1} onChange={(e) => setS({ show_model_count: e.target.checked ? 1 : 0 })} />
            Başlığın yanında ürün sayısı
          </label>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Sayı etiketi</label>
            <input value={settings.badge_suffix} onChange={(e) => setS({ badge_suffix: e.target.value })} placeholder="Kumaş" className={inputCls} />
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Vitrindeki ürünler */}
        <section className="lg:col-span-3 bg-white rounded-2xl border border-slate-200">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-900">Vitrindeki ürünler ({featured.length})</h2>
            {hiddenCount > 0 && (
              <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                {hiddenCount} ürün stokta yok / pasif – sitede gizli
              </span>
            )}
          </div>
          {loading ? (
            <div className="p-10 text-center text-xs text-slate-500">Yükleniyor...</div>
          ) : featured.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 space-y-2">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <p>Vitrinde ürün yok. Sağdaki aramadan ürün ekleyin.</p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-[70vh] overflow-y-auto">
              {featured.map((f, i) => {
                const hidden = !f.in_stock || f.is_active !== 1;
                return (
                  <li key={f.id} className={`flex items-center gap-3 px-3 py-2 ${hidden ? 'bg-amber-50/50' : ''}`}>
                    <span className="w-7 text-center text-[11px] font-black text-slate-400">{i + 1}</span>
                    <Thumb src={f.image} />
                    <div className="min-w-0 flex-1">
                      <div className={`text-xs font-bold line-clamp-1 ${hidden ? 'text-slate-500' : 'text-slate-900'}`}>{f.name}</div>
                      <div className="text-[10px] text-slate-500">
                        {f.sku} · {f.category} · {tl(f.price)}
                        {hidden && <span className="ml-1 font-bold text-amber-700">· {f.is_active !== 1 ? 'pasif' : 'stokta yok'}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button onClick={() => move(i, 0)} disabled={i === 0} title="En üste" className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30"><ChevronsUp className="w-3.5 h-3.5" /></button>
                      <button onClick={() => move(i, i - 1)} disabled={i === 0} title="Yukarı" className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
                      <button onClick={() => move(i, i + 1)} disabled={i === featured.length - 1} title="Aşağı" className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
                      <button onClick={() => remove(f.id)} title="Vitrinden çıkar" className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Ürün arama */}
        <section className="lg:col-span-2 bg-white rounded-2xl border border-slate-200">
          <div className="px-4 py-3 border-b border-slate-100 space-y-2">
            <h2 className="text-sm font-black text-slate-900">Ürün ekle</h2>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ürün adı, kod veya kategori yazın..." className={`${inputCls} pl-9`} />
            </div>
          </div>
          <ul className="divide-y divide-slate-100 max-h-[70vh] overflow-y-auto">
            {searching && results.length === 0 ? (
              <li className="p-6 text-center text-xs text-slate-500">Aranıyor...</li>
            ) : results.length === 0 ? (
              <li className="p-6 text-center text-xs text-slate-500">Sonuç yok.</li>
            ) : (
              results.map((r) => {
                const inShowcase = featuredIds.has(r.id);
                const hidden = !r.in_stock || r.is_active !== 1;
                return (
                  <li key={r.id} className="flex items-center gap-3 px-3 py-2">
                    <Thumb src={r.image} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold text-slate-900 line-clamp-1">{r.name}</div>
                      <div className="text-[10px] text-slate-500">
                        {r.sku} · {tl(r.price)}
                        {hidden && <span className="ml-1 font-bold text-amber-700">· {r.is_active !== 1 ? 'pasif' : 'stokta yok'}</span>}
                      </div>
                    </div>
                    {inShowcase ? (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-1 rounded-lg">Vitrinde</span>
                    ) : (
                      <button onClick={() => add(r)} className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-blue-900 hover:bg-blue-800 text-white text-[11px] font-bold rounded-lg">
                        <Plus className="w-3.5 h-3.5" /> Ekle
                      </button>
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </section>
      </div>

      {dirty && (
        <div className="fixed bottom-6 right-6 z-40">
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black rounded-2xl shadow-xl disabled:opacity-60">
            <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor...' : 'Vitrini Kaydet'}
          </button>
        </div>
      )}
    </div>
  );
}
