'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, TrendingUp, TrendingDown } from 'lucide-react';

type Point = { hour: number; revenue: number; orders: number };
export type HourlyData = {
  nowHour: number;
  nowMinute: number;
  today: Point[];
  yesterday: Point[];
  yesterdaySameTime: { revenue: number; orders: number };
  generatedAt: string;
};

const W = 1000;
const H = 320;
const L = 70; // sol boşluk (eksen yazıları)
const R = 20;
const T = 20;
const B = 40;

const tl = (v: number) => `₺${v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const shortTl = (v: number) => (v >= 1000 ? `${Math.round(v / 1000).toLocaleString('tr-TR')}B ₺` : `${Math.round(v)} ₺`);
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
}

/** Dashboard: bugünün satışlarını saat saat dünle karşılaştırır (kümülatif çizgi veya saatlik çubuk). */
export function HourlyComparisonChart({ initial }: { initial: HourlyData }) {
  const [data, setData] = useState<HourlyData>(initial);
  const [mode, setMode] = useState<'cum' | 'hourly'>('cum');
  const [metric, setMetric] = useState<'revenue' | 'orders'>('revenue');
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Her dakika tazele
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const res = await fetch('/api/admin/hourly-comparison', { cache: 'no-store' });
        if (res.ok) setData(await res.json());
      } catch {}
    }, 60000);
    return () => clearInterval(t);
  }, []);

  const val = (p: Point) => (metric === 'revenue' ? p.revenue : p.orders);

  const series = useMemo(() => {
    const y: number[] = [];
    const t: (number | null)[] = [];
    let ys = 0;
    let ts = 0;
    for (let h = 0; h < 24; h++) {
      const yv = val(data.yesterday[h]);
      const tv = val(data.today[h]);
      ys += yv;
      ts += tv;
      y.push(mode === 'cum' ? ys : yv);
      t.push(h <= data.nowHour ? (mode === 'cum' ? ts : tv) : null);
    }
    return { y, t };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, mode, metric]);

  const max = niceMax(Math.max(1, ...series.y, ...series.t.map((v) => v || 0)));
  const plotW = W - L - R;
  const plotH = H - T - B;
  const x = (h: number) => L + (h / 23) * plotW;
  const y = (v: number) => T + plotH - (v / max) * plotH;
  const fmtAxis = (v: number) => (metric === 'revenue' ? shortTl(v) : String(Math.round(v)));
  const fmt = (v: number) => (metric === 'revenue' ? tl(v) : `${Math.round(v)} sipariş`);

  const todayTotal = data.today.reduce((a, p) => ({ revenue: a.revenue + p.revenue, orders: a.orders + p.orders }), { revenue: 0, orders: 0 });
  const diff = todayTotal.revenue - data.yesterdaySameTime.revenue;
  const diffPct = data.yesterdaySameTime.revenue > 0 ? (diff / data.yesterdaySameTime.revenue) * 100 : null;
  const nowLabel = `${String(data.nowHour).padStart(2, '0')}:${String(data.nowMinute).padStart(2, '0')}`;

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const h = Math.round(((px - L) / plotW) * 23);
    setHover(Math.max(0, Math.min(23, h)));
  };

  const linePath = (arr: (number | null)[]) =>
    arr
      .map((v, h) => (v === null ? null : `${h === 0 || arr[h - 1] === null ? 'M' : 'L'}${x(h).toFixed(1)},${y(v).toFixed(1)}`))
      .filter(Boolean)
      .join(' ');
  const todayPts = series.t.map((v, h) => (v === null ? null : { h, v }));
  const lastToday = todayPts.filter(Boolean).at(-1) as { h: number; v: number } | undefined;
  const areaPath = lastToday
    ? `${linePath(series.t)} L${x(lastToday.h).toFixed(1)},${y(0)} L${x(0)},${y(0)} Z`
    : '';
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * max);
  const band = plotW / 24;

  const btn = (active: boolean) =>
    `px-3 py-1.5 text-[11px] font-bold rounded-lg transition ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`;

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-600" />
            Saatlik Satış Karşılaştırması: Bugün vs. Dün
            <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">TSİ {nowLabel}</span>
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">Grafiğin üzerinde gezinerek herhangi bir saatte dün ve bugünü karşılaştırabilirsiniz.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="flex bg-slate-100 p-1 rounded-xl">
            <button type="button" className={btn(mode === 'cum')} onClick={() => setMode('cum')}>Kümülatif (O Saate Kadar)</button>
            <button type="button" className={btn(mode === 'hourly')} onClick={() => setMode('hourly')}>Saatlik Dağılım</button>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-xl">
            <button type="button" className={btn(metric === 'revenue')} onClick={() => setMetric('revenue')}>Ciro (TL)</button>
            <button type="button" className={btn(metric === 'orders')} onClick={() => setMetric('orders')}>Sipariş Adedi</button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
        <div>
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-600" /> Bugün ({nowLabel} itibarıyla)
          </div>
          <div className="text-lg font-black text-slate-900">
            {tl(todayTotal.revenue)} <span className="text-xs font-semibold text-slate-500">({todayTotal.orders} sipariş)</span>
          </div>
        </div>
        <div className="sm:border-l sm:pl-3 border-slate-200">
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <span className="w-3 border-t-2 border-dashed border-blue-500" /> Dün aynı saate kadar ({nowLabel})
          </div>
          <div className="text-lg font-black text-slate-900">
            {tl(data.yesterdaySameTime.revenue)} <span className="text-xs font-semibold text-slate-500">({data.yesterdaySameTime.orders} sipariş)</span>
          </div>
        </div>
        <div className="sm:border-l sm:pl-3 border-slate-200">
          <div className="text-[11px] text-slate-500">Düne göre aynı saat farkı</div>
          <div className={`text-lg font-black flex items-center gap-1.5 ${diff >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {diff >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            {diff >= 0 ? '+' : '−'}
            {tl(Math.abs(diff))}
            {diffPct !== null && <span>({diff >= 0 ? '+' : '−'}%{Math.abs(diffPct).toFixed(1)})</span>}
          </div>
        </div>
      </div>

      <div className="relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto select-none"
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
          role="img"
          aria-label="Bugün ve dün saatlik satış karşılaştırması"
        >
          {ticks.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#e2e8f0" strokeDasharray="4 4" />
              <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="12" fill="#94a3b8">
                {fmtAxis(v)}
              </text>
            </g>
          ))}
          {[0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 23].map((h) => (
            <text key={h} x={x(h)} y={H - 12} textAnchor="middle" fontSize="12" fill="#94a3b8">
              {hh(h)}
            </text>
          ))}

          {mode === 'cum' ? (
            <>
              {areaPath && <path d={areaPath} fill="#059669" fillOpacity="0.1" />}
              <path d={linePath(series.y)} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeDasharray="8 6" />
              <path d={linePath(series.t)} fill="none" stroke="#059669" strokeWidth="3" />
              {lastToday && <circle cx={x(lastToday.h)} cy={y(lastToday.v)} r="5" fill="#059669" />}
            </>
          ) : (
            series.y.map((yv, h) => {
              const tv = series.t[h];
              const bw = band * 0.36;
              const cx = L + (h / 23) * plotW;
              return (
                <g key={h}>
                  <rect x={cx - bw} y={y(yv)} width={bw} height={y(0) - y(yv)} fill="#3b82f6" fillOpacity="0.35" rx="2" />
                  {tv !== null && <rect x={cx} y={y(tv)} width={bw} height={y(0) - y(tv)} fill="#059669" rx="2" />}
                </g>
              );
            })
          )}

          {hover !== null && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={T} y2={y(0)} stroke="#334155" strokeDasharray="3 3" />
              {mode === 'cum' && <circle cx={x(hover)} cy={y(series.y[hover])} r="5" fill="#3b82f6" />}
              {mode === 'cum' && series.t[hover] !== null && <circle cx={x(hover)} cy={y(series.t[hover] as number)} r="5" fill="#059669" />}
            </g>
          )}
        </svg>

        {hover !== null && (
          <div
            className="absolute top-2 pointer-events-none bg-slate-900 text-white rounded-xl px-3 py-2 text-[11px] shadow-lg min-w-[190px]"
            style={hover > 15 ? { right: `${((W - x(hover)) / W) * 100 + 1}%` } : { left: `${(x(hover) / W) * 100 + 1}%` }}
          >
            <div className="font-bold mb-1">
              {mode === 'cum' ? (hover === 23 ? 'Gün sonu itibarıyla' : `Saat ${hh(hover + 1)} itibarıyla`) : `${hh(hover)} – ${hover === 23 ? '24:00' : hh(hover + 1)}`}
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-emerald-400 font-semibold">Bugün:</span>
              <span>
                {series.t[hover] === null
                  ? <em className="text-slate-400">Henüz gelmedi</em>
                  : `${fmt(series.t[hover] as number)}${metric === 'revenue' ? ` (${mode === 'cum' ? data.today.slice(0, hover + 1).reduce((a, p) => a + p.orders, 0) : data.today[hover].orders})` : ''}`}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-blue-400 font-semibold">Dün:</span>
              <span>
                {fmt(series.y[hover])}
                {metric === 'revenue' && ` (${mode === 'cum' ? data.yesterday.slice(0, hover + 1).reduce((a, p) => a + p.orders, 0) : data.yesterday[hover].orders})`}
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-100 pt-2">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5"><span className="w-4 border-t-[3px] border-emerald-600" /> Bugün (canlı)</span>
          <span className="flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed border-blue-500" /> Dün (tam gün)</span>
        </div>
        <span>İptal / iade ve ödenmemiş kart siparişleri hariç. Dakikada bir yenilenir.</span>
      </div>
    </div>
  );
}
