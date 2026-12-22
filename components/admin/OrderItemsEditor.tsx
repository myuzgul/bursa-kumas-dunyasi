'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Package, Pencil, Save, X, Trash2, Plus, Search, AlertCircle, CheckCircle2 } from 'lucide-react';

type Line = {
  key: string;
  id?: string;
  product_id: string;
  variant_id?: string | null;
  name: string;
  variant_title?: string;
  is_outlet?: boolean;
  meter_quantity: string;
  unit_price: string;
};

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const money = (n: number) => `${r2(n).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;
const toNum = (v: string) => Number(String(v).replace(',', '.'));

/** Sipariş detayında ürün silme / ekleme, metre ve fiyat düzeltme kutusu (yazdırmada görünmez). */
export function OrderItemsEditor({ order, items, onSaved }: { order: any; items: any[]; onSaved?: () => void }) {
  const cancelled = /^(Iptal|Iade)/.test(String(order.status || ''));
  const hasShipment = Boolean(order.navlungo?.post_number && !order.navlungo?.cancelled_at);
  const isCod = order.payment_method === 'cash_on_delivery' || order.payment_method === 'card_on_delivery';

  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [shipping, setShipping] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; warnings?: string[] } | null>(null);

  // Ürün ekleme
  const [q, setQ] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [pick, setPick] = useState<any>(null);
  const [pickVariant, setPickVariant] = useState('');
  const [pickMeters, setPickMeters] = useState('1');
  const [pickPrice, setPickPrice] = useState('');
  const searchSeq = useRef(0);

  const start = () => {
    setLines(
      items.map((it: any) => ({
        key: String(it.id),
        id: String(it.id),
        product_id: it.product_id,
        variant_id: it.variant_id || null,
        name: it.product_name,
        variant_title: it.variant_title || '',
        is_outlet: !!it.is_outlet,
        meter_quantity: String(it.meter_quantity ?? ''),
        unit_price: String(r2(Number(it.unit_price || 0))),
      }))
    );
    setShipping(String(r2(Number(order.shipping_total || 0))));
    setNote('');
    setMsg(null);
    setQ('');
    setResults([]);
    setPick(null);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const s = q.trim();
    if (s.length < 2) {
      setResults([]);
      return;
    }
    const seq = ++searchSeq.current;
    const t = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}/items?q=${encodeURIComponent(s)}`);
        const data = await res.json().catch(() => ({}));
        if (seq === searchSeq.current) setResults(Array.isArray(data.products) ? data.products : []);
      } finally {
        if (seq === searchSeq.current) setSearching(false);
      }
    }, 300);
    return () => clearTimeout(t);
  }, [q, open, order.id]);

  const choose = (p: any) => {
    setPick(p);
    setPickVariant('');
    setPickMeters('1');
    setPickPrice(String(r2(p.price)));
  };

  useEffect(() => {
    if (!pick) return;
    const v = pick.variants?.find((x: any) => x.id === pickVariant);
    setPickPrice(String(r2(v ? v.price : pick.price)));
  }, [pickVariant, pick]);

  const addPicked = () => {
    if (!pick) return;
    if (pick.variants?.length && !pickVariant) {
      setMsg({ ok: false, text: 'Lütfen renk / desen seçin.' });
      return;
    }
    const v = pick.variants?.find((x: any) => x.id === pickVariant);
    setLines((ls) => [
      ...ls,
      {
        key: `new-${Date.now()}`,
        product_id: pick.id,
        variant_id: v ? v.id : null,
        name: pick.name,
        variant_title: v ? v.title : '',
        meter_quantity: pickMeters,
        unit_price: pickPrice,
      },
    ]);
    setPick(null);
    setQ('');
    setResults([]);
    setMsg(null);
  };

  const update = (key: string, field: 'meter_quantity' | 'unit_price', value: string) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, [field]: value } : l)));
  const remove = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key));

  // Önizleme toplamları (kesin hesap kayıtta sunucuda yapılır)
  const preview = useMemo(() => {
    const subtotal = r2(lines.reduce((a, l) => a + r2(toNum(l.unit_price) * toNum(l.meter_quantity)), 0));
    const oldSub = Number(order.subtotal || 0);
    const disc = Math.min(Number(order.discount_total || 0), subtotal);
    let payDisc = Number(order.payment_discount || 0);
    if (payDisc > 0) {
      const base = Math.max(0, oldSub - Number(order.discount_total || 0));
      payDisc = r2(Math.max(0, subtotal - disc) * (base > 0 ? payDisc / base : 0));
    }
    const ship = toNum(shipping) || 0;
    const tc = Number(order.transparent_cargo) === 1 ? Number(order.transparent_cargo_fee || 0) : 0;
    const grand = r2(Math.max(0, subtotal - disc - payDisc + ship + Number(order.payment_fee || 0) + tc));
    return { subtotal, disc, payDisc, ship, tc, grand };
  }, [lines, shipping, order]);

  const totalChanges = r2(preview.grand) !== r2(Number(order.grand_total || 0));

  const save = async () => {
    for (const l of lines) {
      if (!(toNum(l.meter_quantity) > 0)) return setMsg({ ok: false, text: `${l.name}: metre 0'dan büyük olmalı.` });
      if (!(toNum(l.unit_price) >= 0)) return setMsg({ ok: false, text: `${l.name}: birim fiyat geçersiz.` });
    }
    if (lines.length === 0) return setMsg({ ok: false, text: 'Siparişte en az bir ürün kalmalı.' });
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}/items`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: lines.map((l) => ({
            id: l.id,
            product_id: l.product_id,
            variant_id: l.variant_id || null,
            meter_quantity: toNum(l.meter_quantity),
            unit_price: toNum(l.unit_price),
          })),
          shipping_total: toNum(shipping),
          note,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Kaydedilemedi.');
      setOpen(false);
      setMsg({
        ok: true,
        text: data.changed ? 'Sipariş güncellendi; toplamlar, stok ve sipariş geçmişi yenilendi.' : 'Değişiklik yapılmadı.',
        warnings: data.warnings || [],
      });
      onSaved?.();
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const input = 'w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800';

  return (
    <div className="no-print bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
          <Package className="w-4 h-4 text-blue-700" /> Sipariş Ürünleri
        </h3>
        {!open && !cancelled && (
          <button
            type="button"
            onClick={start}
            className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-lg flex items-center gap-1.5"
          >
            <Pencil className="w-3.5 h-3.5" /> Ürünleri Düzenle
          </button>
        )}
      </div>

      {!open && cancelled && <div className="text-xs text-slate-500">İptal / iade edilmiş sipariş düzenlenemez.</div>}

      {open && (
        <div className="space-y-4">
          {hasShipment && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                Kargo kaydı açık ({order.navlungo.post_number}).{' '}
                {isCod
                  ? 'Kapıda ödemeli gönderide tahsilat tutarı kargoya önceden bildirildi; toplam değişirse kayıt engellenir. Önce gönderiyi iptal edin.'
                  : 'Ürün değişikliği kargo kaydını etkilemez.'}
              </span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-[10px] uppercase text-slate-500 bg-slate-50">
                  <th className="p-2 text-left">Ürün</th>
                  <th className="p-2 text-right w-24">Metre</th>
                  <th className="p-2 text-right w-28">Birim Fiyat (TL)</th>
                  <th className="p-2 text-right w-28">Tutar</th>
                  <th className="p-2 w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lines.map((l) => (
                  <tr key={l.key} className={l.id ? '' : 'bg-emerald-50/50'}>
                    <td className="p-2">
                      <div className="font-bold text-slate-900">
                        {l.is_outlet && <span className="mr-1 px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9px] font-black">OUTLET</span>}
                        {!l.id && <span className="mr-1 px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-black">YENİ</span>}
                        {l.name}
                      </div>
                      {l.variant_title && <div className="text-[11px] text-slate-500">{l.variant_title}</div>}
                    </td>
                    <td className="p-2">
                      <input
                        className={`${input} text-right`}
                        inputMode="decimal"
                        value={l.meter_quantity}
                        disabled={l.is_outlet}
                        onChange={(e) => update(l.key, 'meter_quantity', e.target.value)}
                      />
                    </td>
                    <td className="p-2">
                      <input
                        className={`${input} text-right`}
                        inputMode="decimal"
                        value={l.unit_price}
                        disabled={l.is_outlet}
                        onChange={(e) => update(l.key, 'unit_price', e.target.value)}
                      />
                    </td>
                    <td className="p-2 text-right font-bold text-slate-900">{money(toNum(l.unit_price) * toNum(l.meter_quantity))}</td>
                    <td className="p-2 text-center">
                      {!l.is_outlet && (
                        <button type="button" onClick={() => remove(l.key)} title="Ürünü siparişten çıkar" className="p-1.5 rounded-lg text-red-600 hover:bg-red-50">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Ürün ekle */}
          <div className="p-3 rounded-xl border border-dashed border-slate-300 space-y-2">
            <div className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Siparişe ürün ekle
            </div>
            {!pick && (
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input className={`${input} pl-8`} placeholder="Ürün adı veya kodu yazın…" value={q} onChange={(e) => setQ(e.target.value)} />
                {(results.length > 0 || searching) && (
                  <div className="mt-1 max-h-60 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-white">
                    {searching && results.length === 0 && <div className="p-2 text-[11px] text-slate-400">Aranıyor…</div>}
                    {results.map((p) => (
                      <button key={p.id} type="button" onClick={() => choose(p)} className="w-full text-left p-2 hover:bg-blue-50 flex items-center justify-between gap-2">
                        <span>
                          <span className="font-semibold text-slate-900 text-xs">{p.name}</span>
                          {!p.is_active && <span className="ml-1 text-[10px] text-amber-700 font-bold">(satışta değil)</span>}
                          <span className="block text-[10px] text-slate-500">
                            {p.sku} {p.variants?.length ? `• ${p.variants.length} renk/desen` : ''} {p.stock !== null ? `• stok ${p.stock} m` : ''}
                          </span>
                        </span>
                        <span className="text-xs font-bold text-blue-900">{money(p.price)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {pick && (
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-end">
                <div className="sm:col-span-2">
                  <div className="text-xs font-bold text-slate-900">{pick.name}</div>
                  {pick.variants?.length > 0 && (
                    <select className={`${input} mt-1`} value={pickVariant} onChange={(e) => setPickVariant(e.target.value)}>
                      <option value="">Renk / desen seçin</option>
                      {pick.variants.map((v: any) => (
                        <option key={v.id} value={v.id}>
                          {v.title} {v.stock !== null ? `(stok ${v.stock} m)` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Metre</label>
                  <input className={`${input} text-right`} inputMode="decimal" value={pickMeters} onChange={(e) => setPickMeters(e.target.value)} />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Birim fiyat (TL)</label>
                  <input className={`${input} text-right`} inputMode="decimal" value={pickPrice} onChange={(e) => setPickPrice(e.target.value)} />
                </div>
                <div className="flex gap-1.5">
                  <button type="button" onClick={addPicked} className="flex-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg">
                    Ekle
                  </button>
                  <button type="button" onClick={() => setPick(null)} className="px-2 py-1.5 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-lg">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Toplamlar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kargo ücreti (TL)</label>
                <input className={input} inputMode="decimal" value={shipping} onChange={(e) => setShipping(e.target.value)} />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Açıklama (sipariş geçmişine yazılır, isteğe bağlı)</label>
                <input className={input} placeholder="Örn: Müşteri telefonda 1 ürünü iptal etti" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
            </div>
            <div className="text-xs space-y-1 bg-slate-50 rounded-xl p-3">
              <div className="flex justify-between"><span>Ara toplam</span><span className="font-semibold">{money(preview.subtotal)}</span></div>
              {preview.disc > 0 && <div className="flex justify-between text-emerald-700"><span>İndirim</span><span>-{money(preview.disc)}</span></div>}
              {preview.payDisc > 0 && <div className="flex justify-between text-emerald-700"><span>Havale indirimi</span><span>-{money(preview.payDisc)}</span></div>}
              {Number(order.payment_fee) > 0 && <div className="flex justify-between"><span>Kapıda ödeme bedeli</span><span>+{money(Number(order.payment_fee))}</span></div>}
              <div className="flex justify-between"><span>Kargo</span><span>{preview.ship > 0 ? money(preview.ship) : 'ÜCRETSİZ'}</span></div>
              {preview.tc > 0 && <div className="flex justify-between"><span>Şeffaf kargo</span><span>+{money(preview.tc)}</span></div>}
              <div className="flex justify-between font-black text-sm pt-1 border-t border-slate-300">
                <span>Yeni toplam</span>
                <span className="text-blue-900">{money(preview.grand)}</span>
              </div>
              {totalChanges && (
                <div className="text-[11px] text-slate-500">Eski toplam: {money(Number(order.grand_total || 0))}</div>
              )}
            </div>
          </div>

          {order.payment_method === 'paytr' && order.payment_status === 'paid' && totalChanges && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>Kartla ödenmiş sipariş: müşteriden çekilen tutar değişmez. Fark için PayTR panelinden iade / ek tahsilat yapmanız gerekir.</span>
            </div>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={saving}
              className="px-4 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1.5"
            >
              <X className="w-4 h-4" /> Vazgeç
            </button>
          </div>
        </div>
      )}

      {msg && (
        <div className={`text-xs font-semibold space-y-1 ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>
          <div className="flex items-center gap-1.5">
            {msg.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            {msg.text}
          </div>
          {msg.warnings?.map((w, i) => (
            <div key={i} className="text-amber-800 font-semibold flex items-start gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" /> {w}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
