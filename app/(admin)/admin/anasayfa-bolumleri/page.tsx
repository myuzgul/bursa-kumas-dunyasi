'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutList, Save, Search, Plus, X, ArrowUp, ArrowDown, Trash2, AlertTriangle, CheckCircle2, Eye, EyeOff,
} from 'lucide-react';

interface Prod {
  id: string;
  name: string;
  sku: string;
  image: string;
  price: number;
  is_active: number;
  in_stock: boolean;
}

interface Section {
  id: string;
  title: string;
  is_active: number;
  products: Prod[];
}

const tl = (n: number) => `${Number(n || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;

async function readJson(res: Response) {
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) {
    throw new Error(res.status === 401 ? 'Oturumunuz sona ermiş, tekrar giriş yapın.' : `Sunucu beklenmeyen yanıt verdi (HTTP ${res.status}).`);
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || `Hata (HTTP ${res.status})`);
  return data;
}

const Thumb: React.FC<{ src: string }> = ({ src }) => (
  <img
    src={src || '/placeholder.jpg'}
    alt=""
    className="w-10 h-12 rounded-lg object-cover bg-slate-100 border border-slate-200 flex-shrink-0"
    onError={(e) => {
      const img = e.currentTarget as HTMLImageElement;
      if (!img.src.endsWith('/placeholder.jpg')) img.src = '/placeholder.jpg';
    }}
  />
);

export default function AdminHomeSectionsPage() {
  const [sections, setSections] = useState<Section[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [results, setResults] = useState<Prod[]>([]);
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const seq = useRef(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await readJson(await fetch('/api/admin/home-product-sections', { cache: 'no-store' }));
      const list: Section[] = (data.sections || []).map((s: any) => ({ id: s.id, title: s.title, is_active: s.is_active, products: s.products || [] }));
      setSections(list);
      setActiveId((cur) => cur || list[0]?.id || null);
      setDirty(false);
    } catch (e: any) {
      setToast({ ok: false, text: e.message });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Ürün arama (vitrin aramasıyla aynı)
  useEffect(() => {
    const my = ++seq.current;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const data = await readJson(await fetch(`/api/admin/showcase?q=${encodeURIComponent(q)}`, { cache: 'no-store' }));
        if (my === seq.current) setResults(data.results || []);
      } catch {
        if (my === seq.current) setResults([]);
      } finally {
        if (my === seq.current) setSearching(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const active = sections.find((s) => s.id === activeId) || null;

  const update = (id: string, fn: (s: Section) => Section) => {
    setSections((prev) => prev.map((s) => (s.id === id ? fn(s) : s)));
    setDirty(true);
  };

  const addSection = () => {
    const id = `hps-${Date.now()}`;
    setSections((prev) => [...prev, { id, title: 'Yeni Bölüm', is_active: 1, products: [] }]);
    setActiveId(id);
    setDirty(true);
  };

  const moveSection = (id: string, dir: -1 | 1) => {
    setSections((prev) => {
      const i = prev.findIndex((s) => s.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= prev.length) return prev;
      const next = prev.slice();
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    setDirty(true);
  };

  const removeSection = (id: string) => {
    const s = sections.find((x) => x.id === id);
    if (!s) return;
    if (!window.confirm(`"${s.title}" bölümü silinsin mi? (Ürünler silinmez, sadece bu bölüm kalkar)`)) return;
    setSections((prev) => prev.filter((x) => x.id !== id));
    if (activeId === id) setActiveId(null);
    setDirty(true);
  };

  const addProduct = (p: Prod) => {
    if (!active) return;
    if (active.products.some((x) => x.id === p.id)) return;
    update(active.id, (s) => ({ ...s, products: [...s.products, p] }));
  };

  const moveProduct = (idx: number, dir: -1 | 1) => {
    if (!active) return;
    update(active.id, (s) => {
      const j = idx + dir;
      if (j < 0 || j >= s.products.length) return s;
      const next = s.products.slice();
      [next[idx], next[j]] = [next[j], next[idx]];
      return { ...s, products: next };
    });
  };

  const removeProduct = (pid: string) => {
    if (!active) return;
    update(active.id, (s) => ({ ...s, products: s.products.filter((x) => x.id !== pid) }));
  };

  const save = async () => {
    const empty = sections.find((s) => !s.title.trim());
    if (empty) {
      setToast({ ok: false, text: 'Her bölümün bir başlığı olmalı.' });
      return;
    }
    setSaving(true);
    try {
      await readJson(
        await fetch('/api/admin/home-product-sections', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sections: sections.map((s) => ({ id: s.id, title: s.title.trim(), is_active: s.is_active, product_ids: s.products.map((p) => p.id) })),
          }),
        })
      );
      setDirty(false);
      setToast({ ok: true, text: 'Kaydedildi. Anasayfada en geç 1 dakika içinde görünür.' });
    } catch (e: any) {
      setToast({ ok: false, text: e.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <LayoutList className="w-5 h-5 text-blue-900" /> Anasayfa Bölümleri
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Anasayfada ürün listesinin üstünde başlıklı bölümler (ör. &quot;Nevresimlik Kumaşlar&quot;). Stokta olmayan ürünler bölümde görünmez.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={addSection} className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> Yeni Bölüm
          </button>
          <button
            onClick={save}
            disabled={!dirty || saving}
            className="px-4 py-2 rounded-xl bg-blue-900 text-white text-xs font-bold hover:bg-blue-800 disabled:opacity-50 flex items-center gap-1.5"
          >
            <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor…' : dirty ? 'Kaydet' : 'Kaydedildi'}
          </button>
        </div>
      </div>

      {toast && (
        <div className={`px-4 py-3 rounded-xl text-xs font-bold flex items-center gap-2 ${toast.ok ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />} {toast.text}
        </div>
      )}

      {loading ? (
        <div className="text-xs text-slate-500">Yükleniyor…</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Bölüm listesi */}
          <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-3 space-y-2 h-fit">
            <div className="text-[11px] font-black text-slate-500 uppercase px-1">Bölümler (anasayfa sırası)</div>
            {sections.length === 0 && (
              <div className="text-xs text-slate-500 px-1 py-3">Henüz bölüm yok. &quot;Yeni Bölüm&quot; ile başlayın.</div>
            )}
            {sections.map((s, i) => (
              <div
                key={s.id}
                onClick={() => setActiveId(s.id)}
                className={`rounded-xl border px-3 py-2 cursor-pointer flex items-center gap-2 ${activeId === s.id ? 'border-blue-900 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'}`}
              >
                <div className="flex-1 min-w-0">
                  <div className={`text-xs font-bold truncate ${s.is_active ? 'text-slate-900' : 'text-slate-400 line-through'}`}>{s.title || '(başlıksız)'}</div>
                  <div className="text-[10px] text-slate-500">{s.products.length} ürün</div>
                </div>
                <button onClick={(e) => { e.stopPropagation(); moveSection(s.id, -1); }} disabled={i === 0} className="p-1 rounded hover:bg-white disabled:opacity-30" title="Yukarı">
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button onClick={(e) => { e.stopPropagation(); moveSection(s.id, 1); }} disabled={i === sections.length - 1} className="p-1 rounded hover:bg-white disabled:opacity-30" title="Aşağı">
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          {/* Seçili bölüm */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            {!active ? (
              <div className="text-xs text-slate-500">Düzenlemek için soldan bir bölüm seçin.</div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <input
                    value={active.title}
                    onChange={(e) => update(active.id, (s) => ({ ...s, title: e.target.value }))}
                    placeholder="Bölüm başlığı (ör. Nevresimlik Kumaşlar)"
                    className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold text-slate-900"
                  />
                  <button
                    onClick={() => update(active.id, (s) => ({ ...s, is_active: s.is_active ? 0 : 1 }))}
                    className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1 ${active.is_active ? 'border-emerald-300 bg-emerald-50 text-emerald-700' : 'border-slate-300 bg-slate-50 text-slate-500'}`}
                    title="Anasayfada göster / gizle"
                  >
                    {active.is_active ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />} {active.is_active ? 'Yayında' : 'Gizli'}
                  </button>
                  <button onClick={() => removeSection(active.id)} className="p-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50" title="Bölümü sil">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="text-[11px] font-black text-slate-500 uppercase">Bölümdeki ürünler ({active.products.length}) — anasayfada bu sırayla</div>
                <div className="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
                  {active.products.length === 0 && <div className="text-xs text-slate-500 py-4">Sağdaki aramadan ürün ekleyin.</div>}
                  {active.products.map((p, idx) => (
                    <div key={p.id} className="flex items-center gap-2 border border-slate-200 rounded-xl p-1.5">
                      <span className="w-6 text-center text-[11px] font-bold text-slate-400">{idx + 1}</span>
                      <Thumb src={p.image} />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{p.name}</div>
                        <div className="text-[10px] text-slate-500">
                          {p.sku} · {tl(p.price)}
                          {(!p.in_stock || !p.is_active) && <span className="ml-1 text-red-600 font-bold">· görünmez ({!p.is_active ? 'yayında değil' : 'stokta yok'})</span>}
                        </div>
                      </div>
                      <button onClick={() => moveProduct(idx, -1)} disabled={idx === 0} className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
                      <button onClick={() => moveProduct(idx, 1)} disabled={idx === active.products.length - 1} className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
                      <button onClick={() => removeProduct(p.id)} className="p-1 rounded text-red-600 hover:bg-red-50" title="Bölümden çıkar"><X className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Ürün arama */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Ürün ara (ad, SKU, kategori)…"
                className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold"
              />
            </div>
            <div className="text-[11px] text-slate-500">{searching ? 'Aranıyor…' : `${results.length} sonuç`}{!active && ' · Ürün eklemek için önce bir bölüm seçin'}</div>
            <div className="space-y-1.5 max-h-[60vh] overflow-y-auto pr-1">
              {results.map((p) => {
                const added = !!active?.products.some((x) => x.id === p.id);
                return (
                  <div key={p.id} className="flex items-center gap-2 border border-slate-200 rounded-xl p-1.5">
                    <Thumb src={p.image} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{p.name}</div>
                      <div className="text-[10px] text-slate-500">
                        {p.sku} · {tl(p.price)}
                        {!p.in_stock && <span className="ml-1 text-red-600 font-bold">· stokta yok</span>}
                      </div>
                    </div>
                    <button
                      onClick={() => addProduct(p)}
                      disabled={!active || added}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-900 text-white disabled:bg-slate-200 disabled:text-slate-500"
                    >
                      {added ? 'Eklendi' : 'Ekle'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
