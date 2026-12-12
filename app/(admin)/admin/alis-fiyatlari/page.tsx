'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Wallet, Search, Save, AlertTriangle, CheckCircle2, RefreshCw, Wand2 } from 'lucide-react';

interface Row {
  id: string;
  name: string;
  sku: string;
  main_image_url: string;
  category_name: string;
  base_price: number;
  discount_price: number | null;
  is_active: number;
  cost_price: number | null;
  sold_meters: number;
}

const fmt = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const salePrice = (r: Row) => (r.discount_price && r.discount_price > 0 && r.discount_price < r.base_price ? r.discount_price : r.base_price);

export default function AdminCostPricesPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'all' | 'missing' | 'filled'>('missing');
  const [sort, setSort] = useState<'sold' | 'name'>('sold');
  const [onlyActive, setOnlyActive] = useState(true);
  const [limit, setLimit] = useState(150);
  const [pct, setPct] = useState('60');

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/product-costs', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthError(true);
        return;
      }
      const data = await res.json();
      setRows(data.products || []);
      setEdits({});
    } catch {
      setToast({ ok: false, text: 'Ürünler yüklenemedi.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const valueOf = (r: Row) => (edits[r.id] !== undefined ? edits[r.id] : r.cost_price !== null ? String(r.cost_price) : '');

  const filtered = useMemo(() => {
    const term = q.trim().toLocaleLowerCase('tr-TR');
    let list = rows.filter((r) => {
      if (onlyActive && r.is_active !== 1) return false;
      if (term && !`${r.name} ${r.sku} ${r.category_name}`.toLocaleLowerCase('tr-TR').includes(term)) return false;
      const has = r.cost_price !== null && r.cost_price > 0;
      if (filter === 'missing' && has) return false;
      if (filter === 'filled' && !has) return false;
      return true;
    });
    list = [...list].sort((a, b) => (sort === 'sold' ? b.sold_meters - a.sold_meters : a.name.localeCompare(b.name, 'tr')));
    return list;
  }, [rows, q, filter, sort, onlyActive]);

  const changed = Object.keys(edits).filter((id) => {
    const r = rows.find((x) => x.id === id);
    if (!r) return false;
    const orig = r.cost_price !== null ? String(r.cost_price) : '';
    return edits[id].trim() !== orig;
  });

  const filledCount = rows.filter((r) => r.cost_price !== null && r.cost_price > 0).length;

  const fillByPercent = () => {
    const p = parseFloat(pct.replace(',', '.'));
    if (!Number.isFinite(p) || p <= 0 || p >= 100) {
      setToast({ ok: false, text: 'Lütfen 1 ile 99 arasında bir yüzde girin.' });
      return;
    }
    if (!confirm(`Listede alış fiyatı BOŞ olan ${filtered.filter((r) => !valueOf(r)).length} ürüne, satış fiyatının %${p}'i tahmini alış fiyatı olarak yazılacak. Kaydetmeden önce kontrol edebilirsiniz. Devam edilsin mi?`)) return;
    const next = { ...edits };
    for (const r of filtered) {
      if (valueOf(r)) continue;
      next[r.id] = String(Number(((salePrice(r) * p) / 100).toFixed(2)));
    }
    setEdits(next);
  };

  const save = async () => {
    if (changed.length === 0) return;
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch('/api/admin/product-costs', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: changed.map((id) => ({ product_id: id, cost_price: edits[id] })) }),
      });
      const data = await res.json();
      if (res.status === 401) throw new Error('Oturumunuz sona ermiş. Lütfen tekrar giriş yapın.');
      if (!res.ok) throw new Error(data.message || 'Kaydedilemedi.');
      setToast({
        ok: (data.errors || []).length === 0,
        text: `${data.updated} ürünün alış fiyatı kaydedildi.${(data.errors || []).length ? ` Hatalı: ${data.errors.slice(0, 5).join(', ')}` : ''}`,
      });
      await load();
    } catch (err: any) {
      setToast({ ok: false, text: err.message });
    } finally {
      setSaving(false);
    }
  };

  if (authError) {
    return (
      <div className="max-w-lg mx-auto mt-16 p-6 bg-white rounded-2xl border border-red-200 text-center space-y-2">
        <AlertTriangle className="w-8 h-8 text-red-500 mx-auto" />
        <p className="font-bold text-sm text-slate-900">Oturum gerekli</p>
        <p className="text-xs text-slate-500">Alış fiyatlarını görmek için yönetici olarak tekrar giriş yapın.</p>
        <a href="/auth/giris" className="inline-block mt-2 px-4 py-2 bg-blue-900 text-white text-xs font-bold rounded-xl">Giriş Yap</a>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-24">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Wallet className="w-6 h-6 text-emerald-700" /> Alış Fiyatları (Maliyet)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Ürünlerin metre alış fiyatlarını buradan topluca girin. Kâr hesapları{' '}
            <Link href="/admin/raporlar" className="text-blue-800 font-bold underline">Satış &amp; Kâr Raporları</Link> sayfasında görünür.
            Alış fiyatları müşterilere hiçbir şekilde gösterilmez.
          </p>
        </div>
        <div className="text-right">
          <div className="text-[11px] font-bold text-slate-500">Girilen</div>
          <div className="text-lg font-black text-slate-900">
            {filledCount} / {rows.length} <span className="text-xs text-slate-500">ürün</span>
          </div>
          <div className="w-48 h-1.5 bg-slate-200 rounded-full overflow-hidden mt-1 ml-auto">
            <div className="h-full bg-emerald-500" style={{ width: `${rows.length ? (filledCount / rows.length) * 100 : 0}%` }} />
          </div>
        </div>
      </div>

      {toast && (
        <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${toast.ok ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ürün adı, kod veya kategori ara..." className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold" />
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value as any)} className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold">
          <option value="missing">Alış fiyatı girilmemiş</option>
          <option value="filled">Alış fiyatı girilmiş</option>
          <option value="all">Tüm ürünler</option>
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as any)} className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold">
          <option value="sold">Çok satanlar önce</option>
          <option value="name">Ada göre</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <input type="checkbox" checked={onlyActive} onChange={(e) => setOnlyActive(e.target.checked)} /> Sadece yayındakiler
        </label>
        <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex flex-col sm:flex-row sm:items-center gap-2 text-[11px] text-amber-900">
        <Wand2 className="w-4 h-4 flex-shrink-0" />
        <span className="flex-1">
          Hızlı başlangıç: Listede alış fiyatı boş olan ürünlere satış fiyatının belli bir yüzdesini tahmini maliyet olarak yazabilirsiniz (kaydetmeden önce düzeltebilirsiniz).
        </span>
        <div className="flex items-center gap-1.5">
          <span className="font-bold">%</span>
          <input value={pct} onChange={(e) => setPct(e.target.value)} className="w-14 bg-white border border-amber-300 rounded-lg px-2 py-1 text-xs font-bold" />
          <button onClick={fillByPercent} className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg">Boşları Doldur</button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-left font-bold px-3 py-2.5">Ürün</th>
                <th className="text-right font-bold px-3">Satılan</th>
                <th className="text-right font-bold px-3">Satış Fiyatı</th>
                <th className="text-right font-bold px-3 w-36">Alış Fiyatı (TL/m)</th>
                <th className="text-right font-bold px-3">Kâr / m</th>
                <th className="text-right font-bold px-3">Marj</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr><td colSpan={6} className="p-10 text-center text-slate-500">Yükleniyor...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} className="p-10 text-center text-slate-500">Bu filtrede ürün yok.</td></tr>
              ) : (
                filtered.slice(0, limit).map((r) => {
                  const v = valueOf(r);
                  const cost = parseFloat(v.replace(',', '.'));
                  const sale = salePrice(r);
                  const ok = Number.isFinite(cost) && cost > 0;
                  const profit = ok ? sale - cost : 0;
                  const margin = ok && sale > 0 ? (profit / sale) * 100 : 0;
                  const isChanged = changed.includes(r.id);
                  return (
                    <tr key={r.id} className={isChanged ? 'bg-emerald-50/60' : ''}>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2.5 min-w-[220px]">
                          <img
                            src={r.main_image_url}
                            alt=""
                            className="w-9 h-11 rounded-md object-cover bg-slate-100 border border-slate-200 flex-shrink-0"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                            }}
                          />
                          <div className="min-w-0">
                            <Link href={`/admin/urunler/${r.id}`} className="font-bold text-slate-900 hover:text-blue-900 line-clamp-1">{r.name}</Link>
                            <div className="text-[10px] text-slate-500 font-mono">{r.sku} · {r.category_name}{r.is_active !== 1 ? ' · pasif' : ''}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 text-right text-slate-600 font-semibold whitespace-nowrap">{r.sold_meters > 0 ? `${r.sold_meters.toLocaleString('tr-TR')} m` : '—'}</td>
                      <td className="px-3 text-right font-bold text-slate-900 whitespace-nowrap">{fmt(sale)} ₺</td>
                      <td className="px-3 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={v}
                          onChange={(e) => setEdits((prev) => ({ ...prev, [r.id]: e.target.value }))}
                          placeholder="—"
                          className={`w-28 text-right bg-white border rounded-lg px-2 py-1.5 text-xs font-bold ${isChanged ? 'border-emerald-500' : 'border-slate-300'}`}
                        />
                      </td>
                      <td className={`px-3 text-right font-bold whitespace-nowrap ${!ok ? 'text-slate-300' : profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{ok ? `${fmt(profit)} ₺` : '—'}</td>
                      <td className={`px-3 text-right font-bold whitespace-nowrap ${!ok ? 'text-slate-300' : margin >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{ok ? `%${margin.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}` : '—'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {filtered.length > limit && (
          <div className="p-3 text-center border-t border-slate-100">
            <button onClick={() => setLimit((l) => l + 150)} className="text-xs font-bold text-blue-900 hover:underline">
              Daha fazla göster ({filtered.length - limit} ürün daha)
            </button>
          </div>
        )}
      </div>

      {changed.length > 0 && (
        <div className="fixed bottom-6 right-6 z-40">
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black rounded-2xl shadow-xl disabled:opacity-60">
            <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor...' : `${changed.length} Ürünü Kaydet`}
          </button>
        </div>
      )}
    </div>
  );
}
