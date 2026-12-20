'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, Users, ShoppingCart, CreditCard, TrendingUp, Eye, MapPin, Smartphone, Search,
  Mail, MessageCircle, RefreshCw, AlertCircle, CheckCircle2, Clock, Settings2, X, Trash2,
  Copy, Check, ExternalLink, Info, Gift, Phone, ShieldCheck, Link2,
} from 'lucide-react';
import { formatCurrency } from '@/lib/services/meterEngine';

type Range = 'today' | 'yesterday' | '7d' | '30d';

const RANGES: { key: Range; label: string }[] = [
  { key: 'today', label: 'Bugün' },
  { key: 'yesterday', label: 'Dün' },
  { key: '7d', label: 'Son 7 Gün' },
  { key: '30d', label: 'Son 30 Gün' },
];

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);

function timeAgo(iso: string) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s} sn önce`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} dk önce`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} saat önce`;
  return `${Math.round(h / 24)} gün önce`;
}

function pathLabel(p: string) {
  if (!p || p === '/') return 'Ana sayfa';
  if (p === '/checkout') return 'Ödeme sayfası';
  if (p.startsWith('/urun/')) return `Ürün: ${decodeURIComponent(p.slice(6)).replace(/-/g, ' ')}`;
  if (p.startsWith('/kategori/')) return `Kategori: ${decodeURIComponent(p.slice(10)).replace(/-/g, ' ')}`;
  if (p.startsWith('/hesabim')) return 'Hesabım';
  if (p.startsWith('/siparis-basarili')) return 'Sipariş tamamlandı';
  return p;
}

const Card: React.FC<{ title: string; icon?: React.ReactNode; children: React.ReactNode; right?: React.ReactNode; className?: string }> = ({
  title,
  icon,
  children,
  right,
  className = '',
}) => (
  <div className={`bg-white rounded-2xl border border-slate-200 p-4 space-y-3 ${className}`}>
    <div className="flex items-center justify-between gap-2">
      <div className="text-[11px] font-black uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
        {icon}
        {title}
      </div>
      {right}
    </div>
    {children}
  </div>
);

const BarList: React.FC<{ rows: { label: string; value: number; sub?: string; img?: string }[]; empty: string; color?: string; format?: (n: number) => string }> = ({
  rows,
  empty,
  color = 'bg-blue-600',
  format = (n) => String(n),
}) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <div className="text-xs text-slate-400 py-4 text-center">{empty}</div>;
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={`${r.label}-${i}`} className="flex items-center gap-2">
          {r.img !== undefined && (
            r.img ? (
              <img
                src={r.img}
                alt=""
                className="w-8 h-8 rounded object-cover border border-slate-200 flex-shrink-0"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                }}
              />
            ) : (
              <div className="w-8 h-8 rounded bg-slate-100 flex-shrink-0" />
            )
          )}
          <div className="flex-1 min-w-0">
            <div className="flex justify-between gap-2 text-xs">
              <span className="truncate font-semibold text-slate-800" title={r.label}>{r.label}</span>
              <span className="font-bold text-slate-900 whitespace-nowrap">
                {format(r.value)}
                {r.sub && <span className="font-normal text-slate-400 ml-1">{r.sub}</span>}
              </span>
            </div>
            <div className="h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden">
              <div className={`h-full ${color} rounded-full`} style={{ width: `${Math.max(3, (r.value / max) * 100)}%` }} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

export default function LiveCartStatsPage() {
  const [range, setRange] = useState<Range>('today');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<number>(0);
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [onlyConsent, setOnlyConsent] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsForm, setSettingsForm] = useState<any>(null);
  const [testTo, setTestTo] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [, setTick] = useState(0);

  const notify = (ok: boolean, text: string) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 4000);
  };

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch(`/api/admin/live-stats?range=${range}`, { cache: 'no-store' });
        if (res.status === 401) {
          setAuthError(true);
          return;
        }
        if (res.ok) {
          setData(await res.json());
          setLastUpdated(Date.now());
        }
      } catch {
        // ağ hatası: bir sonraki turda tekrar denenir
      } finally {
        setLoading(false);
      }
    },
    [range]
  );

  useEffect(() => {
    load();
  }, [load]);

  // Sekme açıkken 15 sn'de bir yenile (sekme arka plandaysa sunucuyu yormaz)
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') load(true);
      setTick((t) => t + 1);
    }, 15000);
    return () => clearInterval(id);
  }, [load]);

  const post = async (body: any) => {
    const res = await fetch('/api/admin/live-stats', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok && json.success !== false, json };
  };

  const sendEmail = async (c: any) => {
    setBusyId(c.id);
    const { ok, json } = await post({ action: 'send_email', id: c.id });
    setBusyId(null);
    notify(ok, json.message || (ok ? 'Gönderildi.' : 'Gönderilemedi.'));
    load(true);
  };

  const openWhatsapp = async (c: any) => {
    if (!c.whatsapp_url) return;
    window.open(c.whatsapp_url, '_blank', 'noopener');
    await post({ action: 'log_contact', id: c.id, channel: 'whatsapp' });
    load(true);
  };

  const logPhone = async (c: any) => {
    await post({ action: 'log_contact', id: c.id, channel: 'phone' });
    notify(true, 'Telefonla arama kaydedildi.');
    load(true);
  };

  const removeCart = async (c: any) => {
    if (!confirm('Bu sepet kaydı listeden silinsin mi?')) return;
    await post({ action: 'delete_cart', id: c.id });
    load(true);
  };

  const copy = (text: string, key: string) => {
    try {
      navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      // yok say
    }
  };

  const saveSettings = async () => {
    const { ok, json } = await post({ action: 'save_settings', settings: settingsForm });
    if (ok) {
      setSettingsOpen(false);
      notify(true, 'Hatırlatma ayarları kaydedildi.');
      load(true);
    } else notify(false, json.message || 'Kaydedilemedi.');
  };

  const testEmail = async () => {
    const { ok, json } = await post({ action: 'test_email', to: testTo });
    notify(ok, json.message || (ok ? 'Gönderildi.' : 'Gönderilemedi.'));
  };

  const abandoned = useMemo(() => {
    const list = data?.abandoned || [];
    return onlyConsent ? list.filter((c: any) => c.consent && (c.email || c.phone)) : list;
  }, [data, onlyConsent]);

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

  const t = data?.totals;
  const live = data?.live;
  const maxHour = Math.max(1, ...(data?.hours || [0]));
  const maxDaily = Math.max(1, ...((data?.daily || []).map((d: any) => d.visitors) as number[]));

  return (
    <div className="space-y-6">
      {/* Başlık */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <Activity className="w-6 h-6 text-emerald-600" />
            Canlı Sepet İstatistikleri
          </h1>
          <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            15 saniyede bir otomatik yenilenir
            {lastUpdated > 0 && <span className="text-slate-400">• son güncelleme {timeAgo(new Date(lastUpdated).toISOString())}</span>}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex p-1 bg-slate-100 rounded-xl">
            {RANGES.map((r) => (
              <button
                key={r.key}
                onClick={() => setRange(r.key)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold ${range === r.key ? 'bg-white text-blue-900 shadow-sm' : 'text-slate-600'}`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <button onClick={() => load()} className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Yenile
          </button>
          <button
            onClick={() => {
              setSettingsForm({ ...(data?.settings || {}) });
              setSettingsOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl"
          >
            <Settings2 className="w-4 h-4" /> Hatırlatma Ayarları
          </button>
        </div>
      </div>

      {toast && (
        <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${toast.ok ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}

      {!data ? (
        <div className="p-12 text-center text-sm text-slate-500">{loading ? 'Yükleniyor...' : 'Veri alınamadı.'}</div>
      ) : (
        <>
          {/* CANLI */}
          <div className="bg-gradient-to-r from-slate-900 to-blue-950 rounded-2xl p-5 text-white grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Şu an sitede', value: String(live.visitors), icon: <Users className="w-4 h-4" /> },
              { label: 'Sepeti dolu olan', value: String(live.with_cart), icon: <ShoppingCart className="w-4 h-4" /> },
              { label: 'Ödeme sayfasında', value: String(live.at_checkout), icon: <CreditCard className="w-4 h-4" /> },
              { label: 'Canlı sepetlerdeki tutar', value: formatCurrency(live.cart_value), icon: <TrendingUp className="w-4 h-4" /> },
            ].map((s) => (
              <div key={s.label}>
                <div className="text-[11px] font-bold text-blue-200 uppercase tracking-wider flex items-center gap-1.5">
                  {s.icon}
                  {s.label}
                </div>
                <div className="text-2xl font-black mt-1">{s.value}</div>
              </div>
            ))}
          </div>

          {/* KPI */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
            {[
              { label: 'Ziyaretçi', value: String(t.visitors), sub: `${t.new_visitors} yeni • ${t.returning_visitors} geri dönen` },
              { label: 'Sayfa Görüntüleme', value: String(t.pageviews), sub: `kişi başı ${t.pages_per_visitor} sayfa` },
              { label: 'Sepete Ekleyen', value: String(t.cart_sessions), sub: `ziyaretçilerin %${pct(t.cart_sessions, t.visitors)}’i` },
              { label: 'Sipariş', value: String(t.orders), sub: formatCurrency(t.order_revenue) },
              { label: 'Dönüşüm Oranı', value: `%${pct(t.orders, t.visitors)}`, sub: 'ziyaretçi → sipariş' },
              { label: 'Sepet Terk Oranı', value: `%${t.cart_sessions ? Math.max(0, Math.round((1 - t.orders / t.cart_sessions) * 1000) / 10) : 0}`, sub: 'sepete ekleyip almayan' },
              { label: 'Terk Edilen Sepet', value: String(t.abandoned_carts), sub: formatCurrency(t.abandoned_value) },
              { label: 'Kurtarılan Sipariş', value: String(t.recovered_orders), sub: formatCurrency(t.recovered_revenue) },
              { label: 'Ortalama Sepet', value: formatCurrency(t.avg_cart_value), sub: 'sepet oluşturanlarda' },
              { label: 'Ortalama Sipariş', value: formatCurrency(t.avg_order_value), sub: `${t.reminders_sent} hatırlatma gönderildi` },
            ].map((k) => (
              <div key={k.label} className="bg-white p-4 rounded-2xl border border-slate-200">
                <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">{k.label}</div>
                <div className="text-xl font-black text-slate-900 mt-1">{k.value}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{k.sub}</div>
              </div>
            ))}
          </div>

          {/* Huni + Günlük */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card title="Satış Hunisi" icon={<TrendingUp className="w-3.5 h-3.5" />}>
              <div className="space-y-2.5">
                {data.funnel.map((f: any, i: number) => {
                  const first = data.funnel[0].value || 1;
                  const prev = i > 0 ? data.funnel[i - 1].value : f.value;
                  return (
                    <div key={f.label}>
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-slate-800">{f.label}</span>
                        <span className="font-bold text-slate-900">
                          {f.value}
                          {i > 0 && <span className="text-[10px] text-slate-400 font-normal ml-1">(bir önceki adımın %{pct(f.value, prev)}’i)</span>}
                        </span>
                      </div>
                      <div className="h-3 bg-slate-100 rounded-full mt-1 overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-blue-700 to-emerald-500 rounded-full" style={{ width: `${Math.max(2, (f.value / first) * 100)}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {data.daily.length > 1 ? (
              <Card title="Günlük Trend" icon={<Activity className="w-3.5 h-3.5" />} right={
                <div className="flex items-center gap-3 text-[10px] text-slate-500">
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-blue-200" />Ziyaretçi</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-amber-500" />Sepet</span>
                  <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-600" />Sipariş</span>
                </div>
              }>
                <div className="flex items-end gap-1 h-40">
                  {data.daily.map((d: any) => (
                    <div key={d.day} className="flex-1 flex flex-col items-center justify-end h-full group relative" title={`${d.day}: ${d.visitors} ziyaretçi, ${d.carts} sepet, ${d.orders} sipariş`}>
                      <div className="w-full flex items-end justify-center gap-px h-full">
                        <div className="w-1/3 bg-blue-200 rounded-t" style={{ height: `${(d.visitors / maxDaily) * 100}%` }} />
                        <div className="w-1/3 bg-amber-500 rounded-t" style={{ height: `${(d.carts / maxDaily) * 100}%` }} />
                        <div className="w-1/3 bg-emerald-600 rounded-t" style={{ height: `${(d.orders / maxDaily) * 100}%` }} />
                      </div>
                      <div className="text-[9px] text-slate-400 mt-1">{d.day.slice(8, 10)}</div>
                    </div>
                  ))}
                </div>
              </Card>
            ) : (
              <Card title="Saatlik Yoğunluk (sayfa görüntüleme)" icon={<Clock className="w-3.5 h-3.5" />}>
                <div className="flex items-end gap-0.5 h-40">
                  {data.hours.map((h: number, i: number) => (
                    <div key={i} className="flex-1 flex flex-col items-center justify-end h-full" title={`${i}:00 – ${h} görüntüleme`}>
                      <div className="w-full bg-blue-600/80 rounded-t" style={{ height: `${(h / maxHour) * 100}%` }} />
                      <div className="text-[8px] text-slate-400 mt-1">{i % 3 === 0 ? i : ''}</div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>

          {/* Ödeme adımı detayı: müşteri nerede vazgeçiyor? */}
          {data.checkout_detail && (
            <Card title="Ödeme Adımı Detayı" icon={<CreditCard className="w-3.5 h-3.5" />}>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 text-xs">
                <div>
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Ödeme yöntemine göre sonuç</div>
                  {data.checkout_detail.payment_methods.length === 0 ? (
                    <div className="text-slate-400">Bu aralıkta sipariş yok.</div>
                  ) : (
                    <table className="w-full">
                      <thead>
                        <tr className="text-[10px] uppercase text-slate-400">
                          <th className="text-left py-1">Yöntem</th>
                          <th className="text-right py-1">Deneme</th>
                          <th className="text-right py-1">Tamam</th>
                          <th className="text-right py-1">Başarısız</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.checkout_detail.payment_methods.map((m: any) => (
                          <tr key={m.method}>
                            <td className="py-1.5 font-semibold text-slate-800">{m.label}</td>
                            <td className="py-1.5 text-right">{m.created}</td>
                            <td className="py-1.5 text-right text-emerald-700 font-bold">{m.completed}</td>
                            <td className="py-1.5 text-right text-rose-600 font-bold">
                              {m.failed + m.cancelled}
                              {m.pending > 0 && <span className="text-amber-600 font-normal"> (+{m.pending} bekliyor)</span>}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  <div className="text-[10px] text-slate-400 mt-2 leading-snug">
                    Kartta "Başarısız": PayTR ekranında kartı reddedilen veya ödemeyi yarıda bırakan. Diğerlerinde iptal edilen siparişler.
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Kart ödemesi neden tamamlanmadı?</div>
                  {data.checkout_detail.card_fail_reasons.length === 0 ? (
                    <div className="text-slate-400">Başarısız kart ödemesi yok.</div>
                  ) : (
                    <ul className="space-y-1.5">
                      {data.checkout_detail.card_fail_reasons.map((r: any) => (
                        <li key={r.key} className="flex justify-between gap-3">
                          <span className="text-slate-700">{r.key}</span>
                          <span className="font-bold text-slate-900">{r.count}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Sipariş verirken çıkan uyarılar ({data.checkout_detail.submit_errors})
                  </div>
                  {data.checkout_detail.error_reasons.length === 0 ? (
                    <div className="text-slate-400">Henüz kayıt yok.</div>
                  ) : (
                    <ul className="space-y-1.5">
                      {data.checkout_detail.error_reasons.map((r: any) => (
                        <li key={r.key} className="flex justify-between gap-3">
                          <span className="text-slate-700">{r.key}</span>
                          <span className="font-bold text-slate-900">{r.count}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  {data.checkout_detail.submit_methods.length > 0 && (
                    <div className="mt-3 text-[11px] text-slate-500">
                      "Siparişi Tamamla"ya basanların seçtiği yöntem:{' '}
                      {data.checkout_detail.submit_methods.map((m: any) => `${m.label} ${m.count}`).join(' • ')}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          )}

          {/* Canlı ziyaretçiler */}
          <Card title={`Şu An Sitede Olanlar (${live.list.length})`} icon={<Users className="w-3.5 h-3.5" />}>
            {live.list.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">Şu an sitede aktif ziyaretçi yok.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[10px] uppercase text-slate-500 bg-slate-50">
                      <th className="p-2 text-left">Ziyaretçi</th>
                      <th className="p-2 text-left">Şu an baktığı sayfa</th>
                      <th className="p-2 text-left">Kaynak</th>
                      <th className="p-2 text-left">Cihaz</th>
                      <th className="p-2 text-left">Şehir</th>
                      <th className="p-2 text-right">Sepet</th>
                      <th className="p-2 text-right">Son hareket</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {live.list.map((v: any) => (
                      <tr key={v.id} className={v.stage === 'checkout' ? 'bg-emerald-50/60' : ''}>
                        <td className="p-2 font-mono text-slate-500">#{v.id}<div className="text-[10px] font-sans">{v.pages} sayfa • {v.on_site_min} dk</div></td>
                        <td className="p-2 text-slate-800 font-semibold max-w-[260px] truncate" title={v.path}>{pathLabel(v.path)}</td>
                        <td className="p-2 text-slate-600">{v.source}</td>
                        <td className="p-2 text-slate-600">{v.device}</td>
                        <td className="p-2 text-slate-600">{v.city || '—'}</td>
                        <td className="p-2 text-right">
                          {v.cart_items > 0 ? (
                            <span className="font-bold text-slate-900">
                              {formatCurrency(v.cart_value)}
                              <span className="block text-[10px] font-normal text-slate-500">
                                {v.cart_items} ürün{v.stage === 'checkout' ? ' • ödemede' : ''}
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="p-2 text-right text-slate-500 whitespace-nowrap">{v.seconds_ago < 60 ? 'şimdi' : `${Math.round(v.seconds_ago / 60)} dk önce`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Ürünler */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <Card title="En Çok Bakılan Ürünler" icon={<Eye className="w-3.5 h-3.5" />}>
              <BarList
                rows={data.top_viewed.map((p: any) => ({ label: p.name, value: p.count, sub: `• ${p.adds} sepete`, img: p.img }))}
                empty="Henüz ürün görüntüleme yok."
              />
            </Card>
            <Card title="En Çok Sepete Eklenen Ürünler" icon={<ShoppingCart className="w-3.5 h-3.5" />}>
              <BarList
                rows={data.top_added.map((p: any) => ({ label: p.name, value: p.count, sub: `• ${p.views} bakış`, img: p.img }))}
                empty="Henüz sepete ekleme yok."
                color="bg-amber-500"
              />
            </Card>
            <Card title="Çok Bakılıp Sepete Eklenmeyenler" icon={<AlertCircle className="w-3.5 h-3.5" />} right={<span className="text-[10px] text-slate-400">fiyat / görsel / açıklama kontrol edilmeli</span>}>
              <BarList
                rows={data.low_conversion.map((p: any) => ({ label: p.name, value: p.views, sub: `bakış • ${p.adds} sepete`, img: p.img }))}
                empty="Bu dönemde dikkat gerektiren ürün yok (en az 5 bakış gerekir)."
                color="bg-rose-500"
              />
            </Card>
            <Card title="Sepetten Çıkarılan Ürünler" icon={<Trash2 className="w-3.5 h-3.5" />}>
              <BarList rows={data.top_removed.map((p: any) => ({ label: p.name, value: p.count }))} empty="Sepetten çıkarılan ürün yok." color="bg-slate-500" />
            </Card>
          </div>

          {/* Şehir, kaynak, cihaz */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <Card title="Sepete Ekleyenlerin Şehri" icon={<MapPin className="w-3.5 h-3.5" />}>
              <BarList rows={data.cart_cities.map((c: any) => ({ label: c.key, value: c.count }))} empty={data.ip_city_enabled ? 'Henüz veri yok.' : 'Şehir, müşteri ödeme sayfasında il seçince görünür.'} color="bg-amber-500" />
            </Card>
            <Card title="Siparişlerin Şehri" icon={<MapPin className="w-3.5 h-3.5" />}>
              <BarList rows={data.order_cities.map((c: any) => ({ label: c.key, value: c.count }))} empty="Bu dönemde sipariş yok." color="bg-emerald-600" />
            </Card>
            <Card title="Trafik Kaynakları" icon={<Link2 className="w-3.5 h-3.5" />}>
              <BarList rows={data.sources.map((c: any) => ({ label: c.key, value: c.count }))} empty="Henüz veri yok." color="bg-purple-500" />
            </Card>
            <Card title="Cihaz" icon={<Smartphone className="w-3.5 h-3.5" />}>
              <BarList rows={data.devices.map((c: any) => ({ label: c.key, value: c.count, sub: `%${pct(c.count, t.visitors)}` }))} empty="Henüz veri yok." color="bg-sky-500" />
            </Card>
          </div>

          {/* Arama ve giriş sayfaları */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            <Card title="Sitede En Çok Arananlar" icon={<Search className="w-3.5 h-3.5" />}>
              <BarList rows={data.searches.map((c: any) => ({ label: c.key, value: c.count }))} empty="Henüz arama yapılmadı." color="bg-blue-500" />
            </Card>
            <Card title="Sonuç Bulunamayan Aramalar" icon={<Search className="w-3.5 h-3.5" />} right={<span className="text-[10px] text-slate-400">ürün fırsatı</span>}>
              <BarList rows={data.zero_searches.map((c: any) => ({ label: c.key, value: c.count }))} empty="Sonuçsuz arama yok." color="bg-rose-500" />
            </Card>
            <Card title="Ziyaretçilerin Giriş Sayfaları" icon={<ExternalLink className="w-3.5 h-3.5" />}>
              <BarList rows={data.landings.map((c: any) => ({ label: pathLabel(c.key), value: c.count }))} empty="Henüz veri yok." color="bg-slate-600" />
            </Card>
          </div>

          {data.daily.length > 1 && (
            <Card title="Saatlik Yoğunluk (sayfa görüntüleme)" icon={<Clock className="w-3.5 h-3.5" />}>
              <div className="flex items-end gap-0.5 h-32">
                {data.hours.map((h: number, i: number) => (
                  <div key={i} className="flex-1 flex flex-col items-center justify-end h-full" title={`${i}:00 – ${h} görüntüleme`}>
                    <div className="w-full bg-blue-600/80 rounded-t" style={{ height: `${(h / maxHour) * 100}%` }} />
                    <div className="text-[8px] text-slate-400 mt-1">{i % 2 === 0 ? i : ''}</div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Terk edilen sepetler */}
          <Card
            title={`Sepete Ekleyip Almayanlar (${abandoned.length})`}
            icon={<ShoppingCart className="w-3.5 h-3.5" />}
            right={
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 cursor-pointer">
                <input type="checkbox" checked={onlyConsent} onChange={(e) => setOnlyConsent(e.target.checked)} className="rounded" />
                Sadece iletişim izni olanlar
              </label>
            }
          >
            <p className="text-[11px] text-slate-500 flex items-start gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0 mt-0.5 text-emerald-600" />
              Ad, e-posta ve telefon yalnızca ödeme sayfasında hatırlatma iznini işaretleyen müşterilerde görünür.
              Son 30 dakikadır hareketsiz kalan, sipariş verilmemiş sepetler listelenir.
            </p>
            {abandoned.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">Bu dönemde terk edilen sepet yok.</div>
            ) : (
              <div className="divide-y divide-slate-100">
                {abandoned.map((c: any) => {
                  const emailsOk = c.reminders.filter((x: any) => x.ch === 'email' && x.ok).length;
                  const lastFail = [...c.reminders].reverse().find((x: any) => !x.ok);
                  return (
                    <div key={c.id} className="py-3 flex flex-col lg:flex-row lg:items-start gap-3">
                      <div className="lg:w-56 flex-shrink-0 space-y-0.5">
                        <div className="text-xs font-bold text-slate-900">
                          {c.name || (c.member ? 'Üye müşteri' : 'Ziyaretçi')}{' '}
                          <span className="font-mono text-[10px] text-slate-400">#{c.id.slice(-6)}</span>
                        </div>
                        {c.email && <div className="text-[11px] text-slate-600 truncate">{c.email}</div>}
                        {c.phone && <div className="text-[11px] text-slate-600">{c.phone}</div>}
                        <div className="text-[10px] text-slate-400">
                          {timeAgo(c.updated_at)} • {c.city || 'şehir yok'} • {c.device} • {c.source}
                        </div>
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {c.stage === 'checkout' && <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">Ödeme sayfasına geldi</span>}
                          {c.consent ? (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">İletişim izni var</span>
                          ) : (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">İzin yok</span>
                          )}
                          {c.reminders.length > 0 && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-100 text-blue-800">
                              {c.reminders.filter((x: any) => x.ok).length} hatırlatma
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap gap-2">
                          {c.items.slice(0, 4).map((i: any, idx: number) => (
                            <div key={idx} className="flex items-center gap-2 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg max-w-[240px]">
                              {i.img ? (
                                <img src={i.img} alt="" className="w-7 h-8 rounded object-cover flex-shrink-0" onError={(e) => { (e.currentTarget as HTMLImageElement).style.visibility = 'hidden'; }} />
                              ) : null}
                              <div className="min-w-0">
                                <div className="text-[11px] font-semibold text-slate-800 truncate">{i.n}</div>
                                <div className="text-[10px] text-slate-500">{i.m} m • {formatCurrency(i.m * i.pr)}</div>
                              </div>
                            </div>
                          ))}
                          {c.items.length > 4 && <div className="text-[11px] text-slate-500 self-center">+{c.items.length - 4} ürün</div>}
                        </div>
                        {lastFail && <div className="text-[10px] text-red-600 mt-1">Son gönderim hatası: {lastFail.err}</div>}
                      </div>

                      <div className="lg:w-64 flex-shrink-0 flex flex-col items-stretch lg:items-end gap-1.5">
                        <div className="text-sm font-black text-slate-900">{formatCurrency(c.value)}</div>
                        <div className="flex flex-wrap gap-1.5 lg:justify-end">
                          {c.email && (
                            <button
                              disabled={busyId === c.id || !data.mailer.configured}
                              onClick={() => sendEmail(c)}
                              title={data.mailer.configured ? (emailsOk ? 'Tekrar e-posta gönder' : 'Hatırlatma e-postası gönder') : 'E-posta servisi ayarlanmamış'}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white text-[11px] font-bold disabled:opacity-40"
                            >
                              <Mail className="w-3.5 h-3.5" /> {busyId === c.id ? '...' : emailsOk ? 'Tekrar Mail' : 'Mail At'}
                            </button>
                          )}
                          {c.whatsapp_url && (
                            <button onClick={() => openWhatsapp(c)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold">
                              <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                            </button>
                          )}
                          {c.phone && (
                            <a href={`tel:${c.phone}`} onClick={() => logPhone(c)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold">
                              <Phone className="w-3.5 h-3.5" /> Ara
                            </a>
                          )}
                          <button onClick={() => copy(c.restore_url, c.id)} title="Müşteriye gönderebileceğiniz sepet bağlantısını kopyala" className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold">
                            {copied === c.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Sepet Linki
                          </button>
                          <button onClick={() => removeCart(c)} title="Listeden sil" className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {data.recovered.length > 0 && (
            <Card title="Hatırlatma Sonrası Gelen Siparişler" icon={<Gift className="w-3.5 h-3.5" />}>
              <div className="divide-y divide-slate-100">
                {data.recovered.map((r: any) => (
                  <div key={r.order_number} className="py-2 flex justify-between text-xs">
                    <span className="font-semibold text-slate-800">#{r.order_number} {r.name && `• ${r.name}`} <span className="text-slate-400 font-normal">({r.channels.join(', ')})</span></span>
                    <span className="font-bold text-emerald-700">{formatCurrency(r.total)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600 flex items-start gap-2">
            <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>
              Ziyaretçi sayıları sitenin kendi hafif sayacından gelir (botlar hariç); Google Analytics ile birebir aynı olmayabilir.
              “Şu an sitede” son 5 dakika içinde hareketi olanları gösterir. Sipariş ve ciro rakamları sipariş kayıtlarından alınır (iptaller hariç).
              Birden fazla günlük aralıkta ziyaretçi sayısı günlük tekillerin toplamıdır.
            </span>
          </div>
        </>
      )}

      {/* Ayarlar */}
      {settingsOpen && settingsForm && (
        <div className="fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setSettingsOpen(false)} />
          <div className="relative ml-auto w-full max-w-xl h-full bg-slate-50 shadow-2xl flex flex-col">
            <div className="p-4 bg-white border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-black text-slate-900 text-sm">Sepet Hatırlatma Ayarları</h2>
              <button onClick={() => setSettingsOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className={`p-3 rounded-xl border text-xs ${data?.mailer?.configured ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
                {data?.mailer?.configured ? (
                  <>
                    <strong>E-posta servisi bağlı</strong> ({data.mailer.provider}) • Gönderen: {data.mailer.from}
                  </>
                ) : (
                  <>
                    <strong>E-posta servisi henüz bağlı değil.</strong> Otomatik ve tek tıkla e-posta için sunucudaki .env dosyasına
                    <code className="mx-1">MAIL_PROVIDER</code>, <code className="mx-1">MAIL_API_KEY</code> ve <code className="mx-1">MAIL_FROM</code> eklenmelidir.
                    Bu sırada WhatsApp ve sepet linki ile manuel hatırlatma yapabilirsiniz.
                  </>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <label className="flex items-start gap-2 cursor-pointer">
                  <input type="checkbox" checked={!!settingsForm.auto_email_enabled} onChange={(e) => setSettingsForm({ ...settingsForm, auto_email_enabled: e.target.checked })} className="mt-0.5 rounded" />
                  <span className="text-xs">
                    <span className="font-bold text-slate-900">Otomatik hatırlatma e-postası gönder</span>
                    <span className="block text-[10px] text-slate-500">Yalnızca izin veren ve e-posta adresi olan müşterilere gönderilir.</span>
                  </span>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">1. e-posta (dakika sonra)</label>
                    <input type="number" min="15" max="1440" value={settingsForm.first_delay_min} onChange={(e) => setSettingsForm({ ...settingsForm, first_delay_min: e.target.value })} className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">2. e-posta (saat sonra)</label>
                    <input type="number" min="6" max="168" disabled={!settingsForm.second_enabled} value={settingsForm.second_delay_hours} onChange={(e) => setSettingsForm({ ...settingsForm, second_delay_hours: e.target.value })} className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs disabled:opacity-50" />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input type="checkbox" checked={!!settingsForm.second_enabled} onChange={(e) => setSettingsForm({ ...settingsForm, second_enabled: e.target.checked })} className="rounded" />
                  İkinci (son) hatırlatmayı da gönder
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">Minimum sepet tutarı (TL)</label>
                    <input type="number" min="0" value={settingsForm.min_cart_value} onChange={(e) => setSettingsForm({ ...settingsForm, min_cart_value: e.target.value })} className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1">Mesaja eklenecek kupon</label>
                    <input value={settingsForm.coupon_code} onChange={(e) => setSettingsForm({ ...settingsForm, coupon_code: e.target.value.toUpperCase() })} placeholder="Örn: SEPET10" className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono uppercase" />
                  </div>
                </div>
                <p className="text-[10px] text-slate-500">Kupon kodunu önce “Kupon Kodları” sayfasında oluşturun (örneğin kişi başı 1 kullanımlık).</p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">E-posta konusu</label>
                  <input value={settingsForm.email_subject} onChange={(e) => setSettingsForm({ ...settingsForm, email_subject: e.target.value })} className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">E-posta giriş metni <span className="font-normal text-slate-500">({'{ad}'} müşterinin adıdır)</span></label>
                  <textarea rows={4} value={settingsForm.email_intro} onChange={(e) => setSettingsForm({ ...settingsForm, email_intro: e.target.value })} className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs" />
                  <p className="text-[10px] text-slate-500 mt-1">E-postaya ürün listesi, toplam tutar, kupon ve “Sepetime Dön” düğmesi otomatik eklenir.</p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">WhatsApp mesaj şablonu</label>
                  <textarea rows={4} value={settingsForm.whatsapp_template} onChange={(e) => setSettingsForm({ ...settingsForm, whatsapp_template: e.target.value })} className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs" />
                  <p className="text-[10px] text-slate-500 mt-1">Kullanılabilir alanlar: {'{ad}'} {'{urunler}'} {'{tutar}'} {'{link}'} {'{kupon}'}</p>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                <div className="text-xs font-bold text-slate-800">Test e-postası gönder</div>
                <div className="flex gap-2">
                  <input value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="ornek@mail.com" className="flex-1 bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs" />
                  <button onClick={testEmail} disabled={!data?.mailer?.configured} className="px-3 py-2 bg-slate-800 text-white text-xs font-bold rounded-lg disabled:opacity-40">Gönder</button>
                </div>
              </div>
            </div>
            <div className="p-4 bg-white border-t border-slate-200 flex justify-end gap-2">
              <button onClick={() => setSettingsOpen(false)} className="px-4 py-2.5 text-xs font-bold text-slate-600 rounded-xl hover:bg-slate-100">Vazgeç</button>
              <button onClick={saveSettings} className="px-5 py-2.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl">Kaydet</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
