'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  LayoutList, Plus, Trash2, ArrowUp, ArrowDown, Save, Download, AlertCircle, CheckCircle2,
  Search, X, Power, Sparkles, Info, RefreshCw,
} from 'lucide-react';
import { useAdminCatalog } from '@/components/admin/promo/shared';

type SectionType = 'manual' | 'newest' | 'category';

interface Section {
  id: string;
  title: string;
  type: SectionType;
  product_ids: string[];
  category_id: string | null;
  limit: number;
  link_url: string;
  sort_order: number;
  is_active: number;
  source?: string;
}

const inputCls =
  'w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800';

export default function HomepageSectionsPage() {
  const { products, categories, loaded } = useAdminCatalog();
  const [sections, setSections] = useState<Section[]>([]);
  const [showcase, setShowcase] = useState<{ title: string; count: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [authError, setAuthError] = useState(false);
  const [importing, setImporting] = useState(false);
  const [replaceShowcase, setReplaceShowcase] = useState(true);
  const [importResult, setImportResult] = useState<any>(null);
  const [searchFor, setSearchFor] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const notify = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 5000);
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/homepage-sections', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthError(true);
        return;
      }
      const data = await res.json();
      setSections(data.sections || []);
      setShowcase(data.showcase || null);
      setDirty(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const update = (id: string, patch: Partial<Section>) => {
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    setDirty(true);
  };

  const move = (idx: number, dir: -1 | 1) => {
    setSections((prev) => {
      const next = [...prev];
      const j = idx + dir;
      if (j < 0 || j >= next.length) return prev;
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });
    setDirty(true);
  };

  const moveProduct = (sec: Section, idx: number, dir: -1 | 1) => {
    const ids = [...sec.product_ids];
    const j = idx + dir;
    if (j < 0 || j >= ids.length) return;
    [ids[idx], ids[j]] = [ids[j], ids[idx]];
    update(sec.id, { product_ids: ids });
  };

  const addSection = () => {
    setSections((prev) => [
      ...prev,
      {
        id: `hs-${Date.now()}`,
        title: 'Yeni Bölüm',
        type: 'manual',
        product_ids: [],
        category_id: null,
        limit: 12,
        link_url: '',
        sort_order: prev.length,
        is_active: 1,
      },
    ]);
    setDirty(true);
  };

  const removeSection = (s: Section) => {
    if (!confirm(`"${s.title}" bölümü silinsin mi?`)) return;
    setSections((prev) => prev.filter((x) => x.id !== s.id));
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/admin/homepage-sections', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sections }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(false, data.message || 'Kaydedilemedi.');
        return;
      }
      setSections(data.sections || []);
      setDirty(false);
      notify(true, 'Anasayfa bölümleri kaydedildi. Değişiklikler 1 dakika içinde anasayfada görünür.');
    } finally {
      setSaving(false);
    }
  };

  const runImport = async () => {
    if (
      !confirm(
        'Canlı sitenin anasayfasındaki bölümler ve ürün sıraları buraya aktarılacak.' +
          (replaceShowcase ? '\n\nİlk bölüm ("Sizin İçin Seçtiklerimiz") mevcut vitrinin yerine geçecek; vitrindeki diğer ürünler vitrinden çıkarılacak.' : '') +
          '\n\nDevam edilsin mi?'
      )
    )
      return;
    setImporting(true);
    setImportResult(null);
    try {
      const res = await fetch('/api/admin/homepage-sections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'import', replaceShowcase }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(false, data.message || 'İçe aktarılamadı.');
        return;
      }
      setImportResult(data.result);
      notify(true, 'Canlı sitenin anasayfa düzeni aktarıldı.');
      load();
    } finally {
      setImporting(false);
    }
  };

  const searchResults = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return [];
    return products
      .filter((p) => p.is_active === 1 && (p.name.toLocaleLowerCase('tr-TR').includes(q) || p.sku.toLowerCase().includes(q)))
      .slice(0, 8);
  }, [products, query]);

  if (authError) {
    return (
      <div className="max-w-lg mx-auto mt-16 p-6 bg-white rounded-2xl border border-red-200 text-center space-y-2">
        <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
        <h2 className="font-bold text-slate-900">Oturum gerekli</h2>
        <p className="text-xs text-slate-600">Bu sayfayı görüntülemek için yönetici olarak giriş yapınız.</p>
        <a href="/auth/giris" className="inline-block mt-2 px-4 py-2 bg-blue-900 text-white text-xs font-bold rounded-lg">Giriş Yap</a>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <LayoutList className="w-6 h-6 text-blue-700" />
            Anasayfa Ürün Bölümleri
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Anasayfada vitrinin altında sırayla gösterilen ürün şeritleri (En Yeniler, Krep Kumaşlar, Fırsat Ürünleri…).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={addSection} className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl">
            <Plus className="w-4 h-4" /> Yeni Bölüm
          </button>
          <button onClick={save} disabled={!dirty || saving} className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl disabled:opacity-40">
            <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor...' : dirty ? 'Değişiklikleri Kaydet' : 'Kaydedildi'}
          </button>
        </div>
      </div>

      {toast && (
        <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${toast.ok ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}

      {/* İçe aktarma */}
      <div className="bg-gradient-to-r from-purple-50 to-white border border-purple-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center gap-3 justify-between">
        <div className="text-xs text-slate-700 space-y-1">
          <div className="font-black text-purple-900 flex items-center gap-1.5"><Download className="w-4 h-4" /> Canlı siteden birebir aktar</div>
          <p>Canlı mağazanın anasayfasındaki bölüm başlıkları ve ürün sıraları okunup buraya aynen aktarılır. Önce “Canlı Site Aktarımı” ile ürünleri güncellemeniz önerilir.</p>
          <label className="flex items-center gap-1.5 font-semibold cursor-pointer">
            <input type="checkbox" checked={replaceShowcase} onChange={(e) => setReplaceShowcase(e.target.checked)} className="rounded" />
            İlk bölüm (Sizin İçin Seçtiklerimiz) üstteki vitrinin yerine geçsin
          </label>
        </div>
        <button onClick={runImport} disabled={importing} className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold rounded-xl disabled:opacity-50 flex-shrink-0">
          <RefreshCw className={`w-4 h-4 ${importing ? 'animate-spin' : ''}`} /> {importing ? 'Aktarılıyor...' : 'Anasayfa Düzenini Aktar'}
        </button>
      </div>

      {importResult && (
        <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 space-y-1">
          {importResult.showcase && <div>✔ Vitrin: <strong>{importResult.showcase.title}</strong> ({importResult.showcase.count} ürün)</div>}
          {importResult.sections.map((s: any) => (
            <div key={s.title}>✔ {s.title} ({s.type === 'newest' ? `en yeni ${s.count} ürün, otomatik` : `${s.count} ürün`})</div>
          ))}
          {importResult.missingCount > 0 && (
            <div className="text-amber-700 font-semibold">
              ⚠ {importResult.missingCount} ürün yeni sitede bulunamadı (canlı ürün no: {importResult.missingIds.join(', ')}). Önce “Canlı Site Aktarımı” ile ürünleri güncelleyip tekrar aktarın.
            </div>
          )}
        </div>
      )}

      {/* Vitrin bilgisi */}
      {showcase && (
        <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 flex items-start gap-2">
          <Sparkles className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            En üstteki bölüm <strong>“{showcase.title}”</strong> ({showcase.count} ürün) vitrindir ve{' '}
            <Link href="/admin/vitrin" className="underline font-bold">Ana Sayfa Vitrini</Link> sayfasından yönetilir. Aşağıdaki bölümler onun altında bu sırayla gösterilir.
          </span>
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center text-sm text-slate-500">Yükleniyor...</div>
      ) : sections.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 text-sm text-slate-500">
          Henüz bölüm yok. “Anasayfa Düzenini Aktar” ile canlı siteden alabilir veya “Yeni Bölüm” ekleyebilirsiniz.
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((s, idx) => (
            <div key={s.id} className={`bg-white rounded-2xl border p-4 space-y-3 ${s.is_active ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-70'}`}>
              <div className="flex flex-col md:flex-row md:items-center gap-2">
                <div className="flex items-center gap-1">
                  <span className="w-7 h-7 rounded-lg bg-slate-900 text-white text-xs font-black flex items-center justify-center">{idx + 1}</span>
                  <button onClick={() => move(idx, -1)} disabled={idx === 0} className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30" title="Yukarı taşı"><ArrowUp className="w-4 h-4" /></button>
                  <button onClick={() => move(idx, 1)} disabled={idx === sections.length - 1} className="p-1.5 rounded-lg hover:bg-slate-100 disabled:opacity-30" title="Aşağı taşı"><ArrowDown className="w-4 h-4" /></button>
                </div>
                <input value={s.title} onChange={(e) => update(s.id, { title: e.target.value })} className={`${inputCls} font-bold text-sm md:flex-1`} />
                <div className="flex items-center gap-1">
                  <button onClick={() => update(s.id, { is_active: s.is_active ? 0 : 1 })} title={s.is_active ? 'Gizle' : 'Göster'} className={`p-1.5 rounded-lg ${s.is_active ? 'text-emerald-600 hover:bg-emerald-50' : 'text-slate-400 hover:bg-slate-100'}`}>
                    <Power className="w-4 h-4" />
                  </button>
                  <button onClick={() => removeSection(s)} title="Sil" className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"><Trash2 className="w-4 h-4" /></button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Ürünler nereden gelsin?</label>
                  <select value={s.type} onChange={(e) => update(s.id, { type: e.target.value as SectionType })} className={inputCls}>
                    <option value="manual">Seçtiğim ürünler (sıralı)</option>
                    <option value="newest">En yeni ürünler (otomatik)</option>
                    <option value="category">Bir kategoriden (otomatik)</option>
                  </select>
                </div>
                {s.type === 'category' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Kategori</label>
                    <select value={s.category_id || ''} onChange={(e) => update(s.id, { category_id: e.target.value || null })} className={inputCls}>
                      <option value="">Seçiniz</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>{c.parent_id ? `↳ ${c.name}` : c.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                {s.type !== 'manual' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">En fazla ürün</label>
                  <input type="number" min={1} max={1000} value={s.limit} onChange={(e) => update(s.id, { limit: Number(e.target.value) || 1 })} className={inputCls} />
                </div>
                )}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">“Tümünü Gör” linki</label>
                  <input value={s.link_url} onChange={(e) => update(s.id, { link_url: e.target.value })} placeholder="/kategori/..." className={inputCls} />
                </div>
              </div>

              {s.type === 'manual' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-600">{s.product_ids.length} ürün (anasayfada bu sırayla görünür)</span>
                    <button
                      onClick={() => {
                        setSearchFor(searchFor === s.id ? null : s.id);
                        setQuery('');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-900 hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" /> Ürün ekle
                    </button>
                  </div>

                  {searchFor === s.id && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={loaded ? 'Ürün adı veya stok kodu yazın...' : 'Ürünler yükleniyor...'} className={`${inputCls} pl-8`} />
                      {searchResults.length > 0 && (
                        <div className="absolute z-10 mt-1 w-full border border-slate-200 rounded-xl bg-white shadow-lg divide-y divide-slate-100 max-h-72 overflow-y-auto">
                          {searchResults.map((p) => {
                            const already = s.product_ids.includes(p.id);
                            return (
                              <button
                                key={p.id}
                                disabled={already}
                                onClick={() => update(s.id, { product_ids: [...s.product_ids, p.id] })}
                                className="w-full flex items-center gap-2 p-2 text-left hover:bg-slate-50 disabled:opacity-40"
                              >
                                {p.image && <img src={p.image} alt="" className="w-8 h-10 rounded object-cover" />}
                                <div className="min-w-0 flex-1">
                                  <div className="text-xs font-semibold text-slate-900 truncate">{p.name}</div>
                                  <div className="text-[10px] text-slate-500">{p.sku}{already ? ' • zaten ekli' : ''}</div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {s.product_ids.length === 0 ? (
                    <div className="text-[11px] text-slate-400 py-3 text-center border border-dashed border-slate-200 rounded-xl">Bu bölümde ürün yok.</div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {s.product_ids.map((pid, pIdx) => {
                        const p = productById.get(pid);
                        return (
                          <div key={pid} className={`flex items-center gap-2 p-1.5 rounded-xl border ${p ? (p.is_active === 1 ? 'border-slate-200' : 'border-amber-300 bg-amber-50') : 'border-red-200 bg-red-50'}`}>
                            <span className="text-[10px] font-bold text-slate-400 w-5 text-center">{pIdx + 1}</span>
                            {p?.image ? (
                              <img src={p.image} alt="" className="w-8 h-10 rounded object-cover flex-shrink-0" onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
                            ) : (
                              <div className="w-8 h-10 rounded bg-slate-100 flex-shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-[11px] font-semibold text-slate-900 truncate">{p ? p.name : `Bulunamadı (${pid})`}</div>
                              <div className="text-[10px] text-slate-500">{p ? (p.is_active === 1 ? p.sku : 'pasif – anasayfada görünmez') : 'aktarımdan sonra görünür'}</div>
                            </div>
                            <div className="flex flex-col">
                              <button onClick={() => moveProduct(s, pIdx, -1)} disabled={pIdx === 0} className="p-0.5 hover:bg-slate-100 rounded disabled:opacity-30"><ArrowUp className="w-3 h-3" /></button>
                              <button onClick={() => moveProduct(s, pIdx, 1)} disabled={pIdx === s.product_ids.length - 1} className="p-0.5 hover:bg-slate-100 rounded disabled:opacity-30"><ArrowDown className="w-3 h-3" /></button>
                            </div>
                            <button onClick={() => update(s.id, { product_ids: s.product_ids.filter((x) => x !== pid) })} className="p-1 text-slate-400 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {s.type !== 'manual' && (
                <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5" />
                  {s.type === 'newest' ? 'Siteye eklenen en yeni ürünler otomatik gösterilir.' : 'Seçilen kategorideki ürünler en yeniden eskiye otomatik gösterilir.'}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {dirty && (
        <div className="fixed bottom-4 right-4 z-40">
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 px-5 py-3 bg-blue-900 hover:bg-blue-800 text-white text-sm font-bold rounded-2xl shadow-xl">
            <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
          </button>
        </div>
      )}
    </div>
  );
}
