'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3, Calendar, Download, RefreshCw, TrendingUp, TrendingDown, Settings2, AlertTriangle, Wallet,
  ShoppingBag, Scissors, Receipt, Truck, Percent, Users, MapPin, Clock, Tag, X, Search,
} from 'lucide-react';

type Group = 'day' | 'week' | 'month';
type Scope = 'valid' | 'paid';

const TR_OFFSET = 3 * 3600 * 1000;
const DAY = 86400000;
const todayKey = () => new Date(Date.now() + TR_OFFSET).toISOString().slice(0, 10);
const addDays = (key: string, n: number) => new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const tl = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : `${Number(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
const num = (n: number, d = 0) => Number(n || 0).toLocaleString('tr-TR', { maximumFractionDigits: d });

function presetRange(id: string): { start: string; end: string; group: Group } {
  const t = todayKey();
  const d = new Date(`${t}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7;
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth();
  const ym = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 1)).toISOString().slice(0, 10);
  switch (id) {
    case 'today':
      return { start: t, end: t, group: 'day' };
    case 'yesterday':
      return { start: addDays(t, -1), end: addDays(t, -1), group: 'day' };
    case 'week':
      return { start: addDays(t, -dow), end: t, group: 'day' };
    case 'last7':
      return { start: addDays(t, -6), end: t, group: 'day' };
    case 'month':
      return { start: ym(y, m), end: t, group: 'day' };
    case 'lastMonth':
      return { start: ym(y, m - 1), end: addDays(ym(y, m), -1), group: 'day' };
    case 'last30':
      return { start: addDays(t, -29), end: t, group: 'day' };
    case 'last90':
      return { start: addDays(t, -89), end: t, group: 'week' };
    case 'year':
      return { start: `${y}-01-01`, end: t, group: 'month' };
    case 'last12':
      return { start: ym(y, m - 11), end: t, group: 'month' };
    default:
      return { start: ym(y, m), end: t, group: 'day' };
  }
}

const PRESETS = [
  ['today', 'Bugün'],
  ['yesterday', 'Dün'],
  ['week', 'Bu Hafta'],
  ['last7', 'Son 7 Gün'],
  ['month', 'Bu Ay'],
  ['lastMonth', 'Geçen Ay'],
  ['last30', 'Son 30 Gün'],
  ['last90', 'Son 90 Gün'],
  ['year', 'Bu Yıl'],
  ['last12', 'Son 12 Ay'],
] as const;

const WEEKDAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function bucketLabel(key: string, group: Group) {
  if (group === 'month') {
    const [y, m] = key.split('-');
    return `${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
  }
  const [, m, d] = key.split('-');
  return group === 'week' ? `${Number(d)} ${MONTHS[Number(m) - 1]} haftası` : `${Number(d)} ${MONTHS[Number(m) - 1]}`;
}

const Change: React.FC<{ v: number | null | undefined }> = ({ v }) => {
  if (v === undefined) return null;
  if (v === null) return <span className="text-[10px] font-bold text-emerald-700">yeni</span>;
  if (v === 0) return <span className="text-[10px] font-bold text-slate-400">%0</span>;
  const up = v > 0;
  return (
    <span className={`inline-flex items-center gap-0.5 text-[10px] font-black ${up ? 'text-emerald-700' : 'text-red-600'}`}>
      {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}%{num(Math.abs(v), 1)}
    </span>
  );
};

const Kpi: React.FC<{ icon: React.ReactNode; label: string; value: string; change?: number | null; sub?: string; tone?: string }> = ({
  icon, label, value, change, sub, tone = 'text-slate-900',
}) => (
  <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-1">
    <div className="flex items-center justify-between">
      <span className="text-[11px] text-slate-500 font-bold flex items-center gap-1.5">{icon}{label}</span>
      <Change v={change} />
    </div>
    <div className={`text-xl font-black ${tone}`}>{value}</div>
    {sub && <div className="text-[10px] text-slate-500 font-semibold">{sub}</div>}
  </div>
);

const Card: React.FC<{ title: string; icon?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string }> = ({
  title, icon, right, children, className = '',
}) => (
  <section className={`bg-white rounded-2xl border border-slate-200 shadow-sm ${className}`}>
    <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
      <h2 className="text-sm font-black text-slate-900 flex items-center gap-1.5">{icon}{title}</h2>
      {right}
    </div>
    <div className="p-4">{children}</div>
  </section>
);

/** Basit, bağımlılıksız sütun grafiği. */
const BarChart: React.FC<{ data: Array<{ label: string; value: number; value2?: number }>; format: (n: number) => string; showSecond?: boolean }> = ({
  data, format, showSecond,
}) => {
  const max = Math.max(1, ...data.map((d) => Math.max(d.value, d.value2 || 0)));
  const step = Math.max(1, Math.ceil(data.length / 12));
  return (
    <div>
      <div className="flex items-end gap-[2px] h-56">
        {data.map((d, i) => (
          <div key={i} className="flex-1 h-full flex items-end gap-[1px] group relative min-w-0">
            <div className="flex-1 bg-blue-800/90 hover:bg-blue-700 rounded-t" style={{ height: `${(d.value / max) * 100}%`, minHeight: d.value > 0 ? 2 : 0 }} />
            {showSecond && (
              <div className={`flex-1 rounded-t ${(d.value2 || 0) >= 0 ? 'bg-emerald-500/90' : 'bg-red-500/90'}`} style={{ height: `${(Math.abs(d.value2 || 0) / max) * 100}%`, minHeight: d.value2 ? 2 : 0 }} />
            )}
            <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1 z-10 whitespace-nowrap bg-slate-900 text-white text-[10px] font-bold px-2 py-1 rounded-lg shadow">
              {d.label}: {format(d.value)}
              {showSecond && <span className="text-emerald-300"> · Kâr {format(d.value2 || 0)}</span>}
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-[2px] mt-1">
        {data.map((d, i) => (
          <div key={i} className="flex-1 min-w-0 text-[9px] text-slate-400 text-center truncate">{i % step === 0 ? d.label : ''}</div>
        ))}
      </div>
    </div>
  );
};

const MiniBars: React.FC<{ rows: Array<{ label: string; value: number; extra?: string }>; format?: (n: number) => string }> = ({ rows, format = (n) => num(n) }) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-1.5">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 text-[11px]">
          <span className="w-24 truncate font-semibold text-slate-700" title={r.label}>{r.label}</span>
          <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-blue-800 rounded-full" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <span className="w-28 text-right font-bold text-slate-900">{format(r.value)}{r.extra ? <span className="text-slate-400 font-semibold"> {r.extra}</span> : null}</span>
        </div>
      ))}
    </div>
  );
};

function downloadCsv(filename: string, rows: Array<Array<string | number | null>>) {
  const esc = (v: any) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = '﻿' + rows.map((r) => r.map(esc).join(';')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const csvNum = (n: number | null) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

export default function AdminReportsPage() {
  const initial = presetRange('month');
  const [preset, setPreset] = useState<string>('month');
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const [group, setGroup] = useState<Group>(initial.group);
  const [scope, setScope] = useState<Scope>('valid');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [authError, setAuthError] = useState(false);
  const [chartMetric, setChartMetric] = useState<'revenue' | 'orders' | 'meters' | 'profit'>('revenue');
  const [prodSort, setProdSort] = useState<'revenue' | 'meters' | 'profit' | 'margin' | 'orders'>('revenue');
  const [prodQ, setProdQ] = useState('');
  const [prodLimit, setProdLimit] = useState(25);
  const [showSettings, setShowSettings] = useState(false);
  const [settingsForm, setSettingsForm] = useState({ shipping_cost_per_order: '0', card_commission_pct: '0', vat_rate: '10', profit_excl_vat: false });
  const [savingSettings, setSavingSettings] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ start, end, group, scope });
      const res = await fetch(`/api/admin/sales-report?${qs}`, { cache: 'no-store' });
      if (res.status === 401) {
        setAuthError(true);
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Rapor alınamadı.');
      setData(json);
      setSettingsForm({
        shipping_cost_per_order: String(json.settings.shipping_cost_per_order),
        card_commission_pct: String(json.settings.card_commission_pct),
        vat_rate: String(json.settings.vat_rate),
        profit_excl_vat: json.settings.profit_excl_vat === 1,
      });
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [start, end, group, scope]);

  useEffect(() => {
    load();
  }, [load]);

  const applyPreset = (id: string) => {
    const r = presetRange(id);
    setPreset(id);
    setStart(r.start);
    setEnd(r.end);
    setGroup(r.group);
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/sales-report', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shipping_cost_per_order: parseFloat(settingsForm.shipping_cost_per_order.replace(',', '.')) || 0,
          card_commission_pct: parseFloat(settingsForm.card_commission_pct.replace(',', '.')) || 0,
          vat_rate: parseFloat(settingsForm.vat_rate.replace(',', '.')) || 0,
          profit_excl_vat: settingsForm.profit_excl_vat,
        }),
      });
      if (!res.ok) throw new Error('Kaydedilemedi');
      setShowSettings(false);
      await load();
    } catch {
      alert('Ayarlar kaydedilemedi. Oturumunuzu kontrol edin.');
    } finally {
      setSavingSettings(false);
    }
  };

  const products = useMemo(() => {
    if (!data) return [];
    const term = prodQ.trim().toLocaleLowerCase('tr-TR');
    const list = (data.products as any[]).filter((p) => !term || `${p.name} ${p.sku} ${p.category}`.toLocaleLowerCase('tr-TR').includes(term));
    const val = (p: any) => (p[prodSort] === null || p[prodSort] === undefined ? -Infinity : p[prodSort]);
    return [...list].sort((a, b) => val(b) - val(a));
  }, [data, prodQ, prodSort]);

  const exportCsv = () => {
    if (!data) return;
    const rows: Array<Array<string | number | null>> = [
      [`Satış Raporu ${data.range.start} - ${data.range.end}`],
      [],
      ['Özet'],
      ['Ciro', csvNum(data.totals.revenue)],
      ['Sipariş', data.totals.orders],
      ['Ortalama Sepet', csvNum(data.totals.aov)],
      ['Satılan Metre', csvNum(data.totals.meters)],
      ['Ürün Geliri', csvNum(data.totals.productRevenue)],
      ['Maliyet', csvNum(data.totals.cost)],
      ['Brüt Kâr', csvNum(data.totals.grossProfit)],
      ['Tahmini Net Kâr', csvNum(data.totals.netProfit)],
      ['İndirimler', csvNum(data.totals.discounts)],
      ['Kargo Geliri', csvNum(data.totals.shippingIncome)],
      [],
      ['Dönem', 'Ciro', 'Sipariş', 'Metre', 'Maliyet', 'Brüt Kâr'],
      ...data.series.map((s: any) => [s.key, csvNum(s.revenue), s.orders, csvNum(s.meters), csvNum(s.cost), csvNum(s.profit)]),
      [],
      ['Ürün', 'Kod', 'Kategori', 'Metre', 'Sipariş', 'Gelir', 'Ort. m Fiyatı', 'Maliyet', 'Kâr', 'Marj %'],
      ...data.products.map((p: any) => [p.name, p.sku, p.category, csvNum(p.meters), p.orders, csvNum(p.revenue), csvNum(p.avgPrice), csvNum(p.cost), csvNum(p.profit), csvNum(p.margin)]),
      [],
      ['Kategori', 'Metre', 'Sipariş', 'Gelir', 'Pay %', 'Maliyet', 'Kâr', 'Marj %'],
      ...data.categories.map((c: any) => [c.name, csvNum(c.meters), c.orders, csvNum(c.revenue), csvNum(c.share), csvNum(c.cost), csvNum(c.profit), csvNum(c.margin)]),
    ];
    downloadCsv(`satis-raporu_${data.range.start}_${data.range.end}.csv`, rows);
  };

  if (authError) {
    return (
      <div className="max-w-lg mx-auto mt-16 p-6 bg-white rounded-2xl border border-red-200 text-center space-y-2">
        <AlertTriangle className="w-8 h-8 text-red-500 mx-auto" />
        <p className="font-bold text-sm text-slate-900">Oturum gerekli</p>
        <p className="text-xs text-slate-500">Raporları görmek için yönetici olarak tekrar giriş yapın.</p>
        <a href="/auth/giris" className="inline-block mt-2 px-4 py-2 bg-blue-900 text-white text-xs font-bold rounded-xl">Giriş Yap</a>
      </div>
    );
  }

  const t = data?.totals;
  const ch = data?.changes || {};
  const chartData = (data?.series || []).map((s: any) => ({
    label: bucketLabel(s.key, data.range.group),
    value: chartMetric === 'profit' ? Math.max(0, s.profit) : s[chartMetric],
    value2: chartMetric === 'revenue' ? s.profit : undefined,
  }));
  const chartFormat = chartMetric === 'orders' ? (n: number) => `${num(n)} sipariş` : chartMetric === 'meters' ? (n: number) => `${num(n, 1)} m` : (n: number) => tl(n);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-16">
      {/* Başlık */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-purple-700" /> Satış &amp; Kâr Raporları
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Ciro, sipariş, metre ve kâr; ürün, kategori, şehir ve müşteri bazında. Önceki dönemle karşılaştırmalı.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/admin/alis-fiyatlari" className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl">
            <Wallet className="w-4 h-4 text-emerald-700" /> Alış Fiyatları
          </Link>
          <button onClick={() => setShowSettings(true)} className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl">
            <Settings2 className="w-4 h-4" /> Kâr Ayarları
          </button>
          <button onClick={exportCsv} disabled={!data} className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl disabled:opacity-50">
            <Download className="w-4 h-4" /> Excel (CSV)
          </button>
        </div>
      </div>

      {/* Filtreler */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map(([id, label]) => (
            <button
              key={id}
              onClick={() => applyPreset(id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition ${preset === id ? 'bg-blue-900 text-white border-blue-900' : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Calendar className="w-4 h-4 text-slate-500" />
          <input type="date" value={start} max={end} onChange={(e) => { setStart(e.target.value); setPreset('custom'); }} className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 font-semibold" />
          <span className="text-slate-400">—</span>
          <input type="date" value={end} min={start} onChange={(e) => { setEnd(e.target.value); setPreset('custom'); }} className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 font-semibold" />
          <select value={group} onChange={(e) => setGroup(e.target.value as Group)} className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 font-bold">
            <option value="day">Günlük</option>
            <option value="week">Haftalık</option>
            <option value="month">Aylık</option>
          </select>
          <select value={scope} onChange={(e) => setScope(e.target.value as Scope)} className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 font-bold">
            <option value="valid">Tüm siparişler (iptal/iade hariç)</option>
            <option value="paid">Sadece ödemesi alınanlar</option>
          </select>
          <button onClick={load} className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg font-bold text-slate-700">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Yenile
          </button>
        </div>
      </div>

      {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">{error}</div>}

      {!data ? (
        <div className="p-16 text-center text-slate-500 text-sm">{loading ? 'Rapor hazırlanıyor...' : 'Veri yok.'}</div>
      ) : (
        <div className={`space-y-5 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {data.missingCost.count > 0 && (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex flex-col sm:flex-row sm:items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span className="flex-1">
                Bu dönemde satılan <strong>{data.missingCost.count} ürünün</strong> alış fiyatı girilmemiş; bu ürünler kâra dahil edilmedi.
                Kâr hesabı cironun <strong>%{num(t.costCoverage, 1)}</strong>&apos;ini kapsıyor.
              </span>
              <Link href="/admin/alis-fiyatlari" className="px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg whitespace-nowrap">Alış fiyatlarını gir</Link>
            </div>
          )}

          {/* KPI */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Kpi icon={<Receipt className="w-3.5 h-3.5" />} label="Ciro" value={tl(t.revenue)} change={ch.revenue} sub={`Önceki dönem: ${tl(data.previous.revenue)}`} tone="text-blue-950" />
            <Kpi icon={<ShoppingBag className="w-3.5 h-3.5" />} label="Sipariş" value={num(t.orders)} change={ch.orders} sub={`İptal/iade: ${num(data.cancelled.orders)} (${tl(data.cancelled.amount)})`} />
            <Kpi icon={<TrendingUp className="w-3.5 h-3.5" />} label="Ortalama Sepet" value={tl(t.aov)} change={ch.aov} />
            <Kpi icon={<Scissors className="w-3.5 h-3.5" />} label="Satılan Metre" value={`${num(t.meters, 1)} m`} change={ch.meters} sub={`Metre başı ort. ${tl(t.avgPricePerMeter)}`} />
            <Kpi icon={<Wallet className="w-3.5 h-3.5" />} label="Brüt Kâr" value={tl(t.grossProfit)} change={ch.grossProfit} sub={`Marj %${num(t.grossMargin, 1)} · Maliyet ${tl(t.cost)}`} tone={t.grossProfit >= 0 ? 'text-emerald-700' : 'text-red-600'} />
            <Kpi icon={<Wallet className="w-3.5 h-3.5" />} label="Tahmini Net Kâr" value={tl(t.netProfit)} change={ch.netProfit} sub={`Kargo gideri ${tl(t.shippingExpense)} · Komisyon ${tl(t.commission)}`} tone={t.netProfit >= 0 ? 'text-emerald-800' : 'text-red-600'} />
            <Kpi icon={<Percent className="w-3.5 h-3.5" />} label="İndirimler" value={tl(t.discounts)} sub="Kupon, sepet ve havale indirimleri" />
            <Kpi icon={<Truck className="w-3.5 h-3.5" />} label="Kargo Geliri" value={tl(t.shippingIncome)} sub={`KDV toplamı: ${tl(t.tax)}`} />
          </div>

          {/* Grafik */}
          <Card
            title={`${data.range.group === 'day' ? 'Günlük' : data.range.group === 'week' ? 'Haftalık' : 'Aylık'} Satış Grafiği`}
            icon={<BarChart3 className="w-4 h-4 text-blue-800" />}
            right={
              <div className="flex gap-1">
                {([['revenue', 'Ciro + Kâr'], ['orders', 'Sipariş'], ['meters', 'Metre'], ['profit', 'Kâr']] as const).map(([k, l]) => (
                  <button key={k} onClick={() => setChartMetric(k)} className={`px-2 py-1 rounded-md text-[10px] font-bold ${chartMetric === k ? 'bg-blue-900 text-white' : 'bg-slate-100 text-slate-600'}`}>{l}</button>
                ))}
              </div>
            }
          >
            {chartData.length > 0 ? <BarChart data={chartData} format={chartFormat} showSecond={chartMetric === 'revenue'} /> : <p className="text-xs text-slate-500">Veri yok.</p>}
            <details className="mt-3">
              <summary className="text-[11px] font-bold text-blue-900 cursor-pointer">Dönem tablosunu göster</summary>
              <div className="overflow-x-auto mt-2 max-h-80 overflow-y-auto">
                <table className="w-full text-[11px]">
                  <thead className="text-slate-500 sticky top-0 bg-white">
                    <tr><th className="text-left py-1">Dönem</th><th className="text-right">Ciro</th><th className="text-right">Sipariş</th><th className="text-right">Metre</th><th className="text-right">Maliyet</th><th className="text-right">Brüt Kâr</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-semibold">
                    {[...data.series].reverse().map((s: any) => (
                      <tr key={s.key}>
                        <td className="py-1">{bucketLabel(s.key, data.range.group)}</td>
                        <td className="text-right">{tl(s.revenue)}</td>
                        <td className="text-right">{num(s.orders)}</td>
                        <td className="text-right">{num(s.meters, 1)}</td>
                        <td className="text-right">{tl(s.cost)}</td>
                        <td className={`text-right ${s.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{tl(s.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </Card>

          {/* Ürünler */}
          <Card
            title={`Ürün Bazlı Satış (${products.length})`}
            icon={<ShoppingBag className="w-4 h-4 text-amber-600" />}
            right={
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input value={prodQ} onChange={(e) => setProdQ(e.target.value)} placeholder="Ürün ara" className="pl-7 pr-2 py-1 text-[11px] bg-slate-50 border border-slate-300 rounded-lg w-36" />
                </div>
                <select value={prodSort} onChange={(e) => setProdSort(e.target.value as any)} className="text-[11px] bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 font-bold">
                  <option value="revenue">Gelire göre</option>
                  <option value="meters">Metreye göre</option>
                  <option value="orders">Sipariş sayısına göre</option>
                  <option value="profit">Kâra göre</option>
                  <option value="margin">Marja göre</option>
                </select>
              </div>
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead className="text-slate-500">
                  <tr>
                    <th className="text-left py-1.5">Ürün</th>
                    <th className="text-right">Metre</th>
                    <th className="text-right">Sipariş</th>
                    <th className="text-right">Gelir</th>
                    <th className="text-right">Ort. m</th>
                    <th className="text-right">Maliyet</th>
                    <th className="text-right">Kâr</th>
                    <th className="text-right">Marj</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.slice(0, prodLimit).map((p: any, i: number) => (
                    <tr key={p.id}>
                      <td className="py-1.5">
                        <div className="flex items-center gap-2 min-w-[220px]">
                          <span className="w-5 text-slate-400 font-bold">{i + 1}</span>
                          <img src={p.image} alt="" className="w-8 h-10 rounded object-cover bg-slate-100 flex-shrink-0" onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 line-clamp-1">{p.name}</div>
                            <div className="text-[10px] text-slate-500">{p.sku} · {p.category}</div>
                          </div>
                        </div>
                      </td>
                      <td className="text-right font-semibold">{num(p.meters, 1)}</td>
                      <td className="text-right font-semibold">{num(p.orders)}</td>
                      <td className="text-right font-bold text-slate-900">{tl(p.revenue)}</td>
                      <td className="text-right text-slate-600">{tl(p.avgPrice)}</td>
                      <td className="text-right text-slate-600">{p.cost === null ? <Link href="/admin/alis-fiyatlari" className="text-amber-700 font-bold">gir</Link> : tl(p.cost)}</td>
                      <td className={`text-right font-bold ${p.profit === null ? 'text-slate-300' : p.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{tl(p.profit)}{p.partialCost ? '*' : ''}</td>
                      <td className={`text-right font-bold ${p.margin === null ? 'text-slate-300' : p.margin >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{p.margin === null ? '—' : `%${num(p.margin, 1)}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {products.length > prodLimit && (
              <button onClick={() => setProdLimit((l) => l + 50)} className="mt-2 text-[11px] font-bold text-blue-900 hover:underline">Daha fazla göster ({products.length - prodLimit})</button>
            )}
          </Card>

          {/* Kategoriler */}
          <Card title="Kategori Bazlı Satış" icon={<Tag className="w-4 h-4 text-emerald-600" />}>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead className="text-slate-500">
                  <tr>
                    <th className="text-left py-1.5">Kategori</th>
                    <th className="text-left w-40">Pay</th>
                    <th className="text-right">Ürün</th>
                    <th className="text-right">Metre</th>
                    <th className="text-right">Sipariş</th>
                    <th className="text-right">Gelir</th>
                    <th className="text-right">Kâr</th>
                    <th className="text-right">Marj</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.categories.map((c: any) => (
                    <tr key={c.name}>
                      <td className="py-1.5 font-bold text-slate-900">{c.name}</td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-emerald-600" style={{ width: `${c.share}%` }} /></div>
                          <span className="w-10 text-right font-bold">%{num(c.share, 1)}</span>
                        </div>
                      </td>
                      <td className="text-right">{num(c.products)}</td>
                      <td className="text-right">{num(c.meters, 1)}</td>
                      <td className="text-right">{num(c.orders)}</td>
                      <td className="text-right font-bold">{tl(c.revenue)}</td>
                      <td className={`text-right font-bold ${c.profit === null ? 'text-slate-300' : c.profit >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                        {tl(c.profit)}
                        {c.profit !== null && c.costCoverage < 99 && <span className="text-[9px] text-amber-700 font-bold" title="Bu kategoride alış fiyatı eksik ürünler var"> (%{num(c.costCoverage)})</span>}
                      </td>
                      <td className={`text-right font-bold ${c.margin === null ? 'text-slate-300' : 'text-slate-800'}`}>{c.margin === null ? '—' : `%${num(c.margin, 1)}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card title="Ödeme Yöntemleri" icon={<Receipt className="w-4 h-4 text-blue-700" />}>
              <MiniBars rows={data.payments.map((p: any) => ({ label: p.label, value: p.revenue, extra: `(${p.orders})` }))} format={tl} />
            </Card>
            <Card title="Yeni / Tekrar Eden Müşteri" icon={<Users className="w-4 h-4 text-teal-600" />}>
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="p-3 rounded-xl bg-teal-50 border border-teal-100">
                  <div className="text-[10px] font-bold text-teal-800">Yeni müşteri</div>
                  <div className="text-xl font-black text-teal-900">{num(data.customerMix.newCustomers)}</div>
                  <div className="text-[10px] text-slate-600">{num(data.customerMix.newOrders)} sipariş · {tl(data.customerMix.newRevenue)}</div>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100">
                  <div className="text-[10px] font-bold text-indigo-800">Tekrar eden</div>
                  <div className="text-xl font-black text-indigo-900">{num(data.customerMix.returningCustomers)}</div>
                  <div className="text-[10px] text-slate-600">{num(data.customerMix.returningOrders)} sipariş · {tl(data.customerMix.returningRevenue)}</div>
                </div>
              </div>
            </Card>
            <Card title="Şehirler (ilk 15)" icon={<MapPin className="w-4 h-4 text-rose-600" />}>
              <MiniBars rows={data.cities.slice(0, 15).map((c: any) => ({ label: c.city, value: c.revenue, extra: `(${c.orders})` }))} format={tl} />
            </Card>
            <Card title="Günlere ve Saatlere Göre Sipariş" icon={<Clock className="w-4 h-4 text-purple-600" />}>
              <MiniBars rows={data.weekdays.map((w: any) => ({ label: WEEKDAYS[w.day], value: w.orders, extra: tl(w.revenue) }))} />
              <div className="mt-4">
                <div className="text-[10px] font-bold text-slate-500 mb-1">Saat dağılımı (sipariş sayısı)</div>
                <div className="flex items-end gap-[2px] h-20">
                  {data.hours.map((h: any) => {
                    const max = Math.max(1, ...data.hours.map((x: any) => x.orders));
                    return (
                      <div key={h.hour} className="flex-1 h-full flex items-end" title={`${String(h.hour).padStart(2, '0')}:00 – ${h.orders} sipariş`}>
                        <div className="w-full bg-purple-600/80 rounded-t" style={{ height: `${(h.orders / max) * 100}%`, minHeight: h.orders ? 2 : 0 }} />
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between text-[9px] text-slate-400 mt-0.5"><span>00</span><span>06</span><span>12</span><span>18</span><span>23</span></div>
              </div>
            </Card>
            <Card title="En Çok Alışveriş Yapan Müşteriler" icon={<Users className="w-4 h-4 text-blue-700" />}>
              <table className="w-full text-[11px]">
                <tbody className="divide-y divide-slate-100">
                  {data.topCustomers.map((c: any, i: number) => (
                    <tr key={i}>
                      <td className="py-1.5">
                        <div className="font-bold text-slate-900">{c.name}</div>
                        <div className="text-[10px] text-slate-500">{c.phone}{c.email && !String(c.email).startsWith('destek@') ? ` · ${c.email}` : ''}</div>
                      </td>
                      <td className="text-right text-slate-600">{num(c.orders)} sipariş</td>
                      <td className="text-right font-bold">{tl(c.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
            <Card title="Sipariş Durumları ve Kuponlar" icon={<Tag className="w-4 h-4 text-rose-600" />}>
              <MiniBars rows={data.statuses.map((s: any) => ({ label: s.label, value: s.orders, extra: tl(s.revenue) }))} />
              <div className="mt-4">
                <div className="text-[10px] font-bold text-slate-500 mb-1">Kullanılan kuponlar</div>
                {data.coupons.length === 0 ? (
                  <p className="text-[11px] text-slate-400">Bu dönemde kupon kullanılmadı.</p>
                ) : (
                  <table className="w-full text-[11px]">
                    <tbody className="divide-y divide-slate-100">
                      {data.coupons.map((c: any) => (
                        <tr key={c.code}>
                          <td className="py-1 font-mono font-bold">{c.code}</td>
                          <td className="text-right">{num(c.uses)} kullanım</td>
                          <td className="text-right text-red-600 font-bold">−{tl(c.discount)}</td>
                          <td className="text-right">{tl(c.revenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </Card>
          </div>

          <p className="text-[10px] text-slate-400">
            Kâr = indirimler düşülmüş ürün geliri − (metre × alış fiyatı). Sipariş anındaki alış fiyatı kullanılır; eski siparişlerde güncel alış fiyatı esas alınır.
            Tahmini net kâr; kargo geliri ve kapıda ödeme ücreti eklenip, Kâr Ayarları&apos;ndaki kargo gideri ve kart komisyonu düşülerek hesaplanır.
            {data.settings.profit_excl_vat === 1 ? ` Kâr tutarları KDV hariçtir (%${data.settings.vat_rate}).` : ' Tutarlar KDV dahildir.'}
          </p>
        </div>
      )}

      {/* Kâr ayarları */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4" onClick={() => setShowSettings(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-black text-slate-900 flex items-center gap-2"><Settings2 className="w-5 h-5" /> Kâr Hesabı Ayarları</h3>
              <button onClick={() => setShowSettings(false)} className="p-1 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button>
            </div>
            <label className="block">
              <span className="text-xs font-bold text-slate-800">Sipariş başı kargo gideriniz (TL)</span>
              <input value={settingsForm.shipping_cost_per_order} onChange={(e) => setSettingsForm({ ...settingsForm, shipping_cost_per_order: e.target.value })} className="mt-1 w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold" />
              <span className="text-[10px] text-slate-500">Kargo firmasına ödediğiniz ortalama tutar.</span>
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-800">Kredi kartı komisyonu (%)</span>
              <input value={settingsForm.card_commission_pct} onChange={(e) => setSettingsForm({ ...settingsForm, card_commission_pct: e.target.value })} className="mt-1 w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold" />
              <span className="text-[10px] text-slate-500">Online kartla ödenen siparişlerde düşülür.</span>
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-800">KDV oranı (%)</span>
              <input value={settingsForm.vat_rate} onChange={(e) => setSettingsForm({ ...settingsForm, vat_rate: e.target.value })} className="mt-1 w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-bold" />
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <input type="checkbox" checked={settingsForm.profit_excl_vat} onChange={(e) => setSettingsForm({ ...settingsForm, profit_excl_vat: e.target.checked })} />
              Kârı KDV hariç göster
            </label>
            <button onClick={saveSettings} disabled={savingSettings} className="w-full py-2.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-black rounded-xl disabled:opacity-60">
              {savingSettings ? 'Kaydediliyor...' : 'Kaydet ve Raporu Yenile'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
