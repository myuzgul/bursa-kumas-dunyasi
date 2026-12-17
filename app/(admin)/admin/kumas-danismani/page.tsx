'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bot, RefreshCw, Save, MessageSquare, ShoppingCart, Package, Headphones, X, CheckCircle2, AlertTriangle } from 'lucide-react';

const tl = (n: any) =>
  `${(Number(n) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
const dt = (s: any) => (s ? new Date(s).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '');
const num = (n: any) => (Number(n) || 0).toLocaleString('tr-TR');

export default function KumasDanismaniAdminPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'human' | 'orders'>('all');
  const [form, setForm] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [period, setPeriod] = useState<'today' | 'd7' | 'd30'>('d7');
  const [detail, setDetail] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/assistant?filter=${filter}&limit=100`, { cache: 'no-store' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || 'Yüklenemedi');
      setData(d);
      setForm((f: any) => f || { ...d.settings });
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  // E-postadaki bağlantıdan gelinirse konuşmayı aç
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get('c');
    if (c) openDetail(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch('/api/admin/assistant', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || 'Kaydedilemedi');
      setForm({ ...d.settings });
      setMsg({ ok: true, text: 'Ayarlar kaydedildi.' });
      load();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (id: string) => {
    setDetail({ loading: true, id });
    try {
      const res = await fetch(`/api/admin/assistant/${encodeURIComponent(id)}`, { cache: 'no-store' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message || 'Açılamadı');
      setDetail(d.conversation);
    } catch (e: any) {
      setDetail({ error: e.message, id });
    }
  };

  const resolve = async (id: string) => {
    await fetch(`/api/admin/assistant/${encodeURIComponent(id)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'resolve' }),
    }).catch(() => {});
    setDetail((d: any) => (d ? { ...d, needs_human: 0 } : d));
    load();
  };

  const s = data?.stats?.[period] || {};
  const conv = Number(s.conversations) || 0;

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <Bot className="w-7 h-7 text-[#801030]" /> Kumaş Danışmanı
          </h1>
          <p className="text-sm text-slate-500 mt-1">Sitedeki yapay zekâ satış asistanı: ayarlar, performans ve konuşmalar.</p>
        </div>
        <button onClick={load} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold flex items-center gap-1.5 hover:bg-slate-50">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Yenile
        </button>
      </div>

      {data && !data.api_key_configured && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex gap-2">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>
            Sunucuda <b>ANTHROPIC_API_KEY</b> tanımlı değil; danışman çalışmaz. Anahtarı sunucuya kaydedip uygulamayı yeniden başlatın.
          </span>
        </div>
      )}

      {/* AYARLAR */}
      {form && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="font-bold text-slate-900">Ayarlar</h2>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer">
              <input type="checkbox" className="mt-1" checked={!!form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked ? 1 : 0 })} />
              <span>
                <span className="font-semibold text-slate-900 block">Kumaş Danışmanı açık</span>
                <span className="text-xs text-slate-500">Kapatırsanız sitedeki sohbet balonu hemen kaybolur.</span>
              </span>
            </label>
            <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 cursor-pointer">
              <input type="checkbox" className="mt-1" checked={!!form.test_mode} onChange={(e) => setForm({ ...form, test_mode: e.target.checked ? 1 : 0 })} />
              <span>
                <span className="font-semibold text-slate-900 block">Deneme modu (yalnızca yöneticiler görür)</span>
                <span className="text-xs text-slate-500">
                  Açıkken balonu sadece admin girişi yapmış tarayıcılar görür. Müşterilere açmak için bu kutuyu kaldırıp kaydedin.
                </span>
              </span>
            </label>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Model</label>
              <select
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
              >
                {(data?.models || []).map((m: any) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Günlük mesaj üst sınırı (bütçe koruması)</label>
              <input
                type="number"
                min={10}
                value={form.daily_message_limit}
                onChange={(e) => setForm({ ...form, daily_message_limit: e.target.value })}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Danışmana ek bilgiler (müşterilere verilecek cevaplarda kullanılır)
            </label>
            <textarea
              value={form.extra_info || ''}
              onChange={(e) => setForm({ ...form, extra_info: e.target.value })}
              rows={7}
              placeholder={'Örnekler:\n- Cumartesi kargo çıkmaz; cuma 15:00\'ten sonraki siparişler pazartesi kargolanır.\n- Toptan alımlar için telefonla iletişime geçilmeli.\n- Kadife kumaşlar 30 derecede tersten yıkanmalı.'}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono"
            />
            <div className="text-[11px] text-slate-500 mt-1">
              Fiyat, stok, kargo ücreti ve ödeme seçenekleri siteden otomatik okunur; buraya yazmanıza gerek yok.
            </div>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={save}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#801030] text-white font-bold text-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor…' : 'Kaydet'}
            </button>
            {msg && <span className={`text-sm font-semibold ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</span>}
          </div>
        </div>
      )}

      {/* PERFORMANS */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-bold text-slate-900">Performans</h2>
          <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
            {(
              [
                ['today', 'Bugün'],
                ['d7', 'Son 7 gün'],
                ['d30', 'Son 30 gün'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                onClick={() => setPeriod(k)}
                className={`px-3 py-1 rounded-md text-xs font-bold ${period === k ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Stat icon={<MessageSquare className="w-4 h-4" />} label="Konuşma" value={num(s.conversations)} sub={`${num(s.messages)} müşteri mesajı`} />
          <Stat
            icon={<ShoppingCart className="w-4 h-4" />}
            label="Sepete ekleme"
            value={num(s.cart_adds)}
            sub={`${num(s.product_clicks)} ürün tıklaması · ${num(s.checkout_clicks)} ödemeye geçiş`}
          />
          <Stat
            icon={<Package className="w-4 h-4" />}
            label="Sohbetten sipariş"
            value={num(s.orders)}
            sub={`${tl(s.revenue)} · dönüşüm %${conv ? ((100 * (Number(s.orders) || 0)) / conv).toFixed(1) : '0'}`}
          />
          <Stat icon={<Headphones className="w-4 h-4" />} label="Ekibe aktarılan" value={num(s.handoffs)} sub="İnsan desteği istenen konuşma" />
        </div>
        <div className="text-[11px] text-slate-500">
          Kullanılan metin: {num(s.input_tokens)} giriş + {num(s.cache_read_tokens)} önbellek + {num(s.output_tokens)} çıkış token. Gerçek
          harcamayı{' '}
          <a href="https://platform.claude.com" target="_blank" rel="noopener noreferrer" className="underline">
            Claude Console
          </a>{' '}
          → Spending &amp; usage sayfasından takip edin. Sohbetten sipariş tutarı, onaylanan siparişlerin genel toplamıdır (sonradan iptal edilenler dahil).
        </div>
      </div>

      {/* KONUŞMALAR */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-bold text-slate-900">Konuşmalar (son 30 gün)</h2>
          <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
            {(
              [
                ['all', 'Tümü'],
                ['human', 'Ekibe aktarılan'],
                ['orders', 'Sipariş verilen'],
              ] as const
            ).map(([k, l]) => (
              <button
                key={k}
                onClick={() => setFilter(k)}
                className={`px-3 py-1 rounded-md text-xs font-bold ${filter === k ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {(data?.conversations || []).length === 0 && <div className="text-sm text-slate-500 py-6 text-center">Henüz konuşma yok.</div>}
          {(data?.conversations || []).map((c: any) => (
            <button key={c.id} onClick={() => openDetail(c.id)} className="w-full text-left py-3 px-2 hover:bg-slate-50 rounded-lg flex gap-3 items-start">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">{c.first_message || '(mesaj yok)'}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {dt(c.updated_at)} · {c.user_messages} mesaj{c.first_page ? ` · ${c.first_page}` : ''}
                </div>
              </div>
              <div className="flex gap-1 flex-wrap justify-end">
                {c.needs_human ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">Ekibe aktarıldı</span>
                ) : null}
                {c.orders?.length ? (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">Sipariş #{c.orders.join(', #')}</span>
                ) : null}
                {c.cart_adds ? <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">Sepet {c.cart_adds}</span> : null}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* KONUŞMA AYRINTISI */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-black/40 flex justify-end" onClick={() => setDetail(null)}>
          <div className="w-full max-w-xl h-full bg-slate-50 overflow-y-auto shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="sticky top-0 bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-2">
              <div className="flex-1">
                <div className="font-bold text-slate-900">Konuşma</div>
                <div className="text-[11px] text-slate-500">{detail.created_at ? `${dt(detail.created_at)} – ${dt(detail.updated_at)}` : ''}</div>
              </div>
              {detail.needs_human ? (
                <button onClick={() => resolve(detail.id)} className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> Çözüldü
                </button>
              ) : null}
              <button onClick={() => setDetail(null)} className="p-1.5 rounded-full hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {detail.loading && <div className="text-sm text-slate-500">Yükleniyor…</div>}
              {detail.error && <div className="text-sm text-red-600">{detail.error}</div>}
              {detail.needs_human ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <b>Ekibe aktarıldı:</b> {detail.human_reason || '-'}
                  {detail.human_contact ? (
                    <>
                      <br />
                      <b>İletişim:</b> {detail.human_contact}
                    </>
                  ) : null}
                </div>
              ) : null}
              {(detail.orders || []).map((o: any) => (
                <Link
                  key={o.order_id}
                  href={`/admin/siparisler/${encodeURIComponent(o.order_id)}`}
                  className="block p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold"
                >
                  Sipariş #{o.order_number} · {tl(o.grand_total)} → siparişi aç
                </Link>
              ))}
              {(detail.messages || []).map((m: any, i: number) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : ''}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-[13px] whitespace-pre-wrap break-words ${
                      m.role === 'user' ? 'bg-[#801030] text-white' : 'bg-white border border-slate-200 text-slate-800'
                    }`}
                  >
                    {m.text}
                    {(m.blocks || []).map((b: any, j: number) => (
                      <div key={j} className="mt-1.5 text-[11px] opacity-80 italic">
                        {b.type === 'products'
                          ? `▸ ${b.products?.length || 0} ürün kartı gösterildi: ${(b.products || []).map((p: any) => p.name).join(', ')}`
                          : b.type === 'cart'
                            ? `▸ Sepete eklendi: ${(b.items || []).map((p: any) => `${p.name} ${p.meters} m`).join(', ')}`
                            : b.type === 'order_summary'
                              ? `▸ Sipariş özeti gösterildi (${tl(b.summary?.grand_total)})`
                              : b.type === 'order_created'
                                ? `▸ Sipariş oluşturuldu #${b.order_number}`
                                : b.type === 'handoff'
                                  ? '▸ Ekibe aktarıldı'
                                  : ''}
                      </div>
                    ))}
                    <div className={`text-[10px] mt-1 ${m.role === 'user' ? 'text-white/60' : 'text-slate-400'}`}>{dt(m.at)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50">
      <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
        {icon} {label}
      </div>
      <div className="text-2xl font-extrabold text-slate-900 mt-1">{value}</div>
      <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>
    </div>
  );
}
