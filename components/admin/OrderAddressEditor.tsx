'use client';

import React, { useState } from 'react';
import { MapPin, Pencil, Save, X, AlertCircle } from 'lucide-react';
import { ProvinceSelect } from '@/components/storefront/ProvinceSelect';

const parse = (v: any) => {
  if (!v) return null;
  if (typeof v === 'string') {
    try {
      return JSON.parse(v);
    } catch {
      return null;
    }
  }
  return v;
};

/** Sipariş detayında müşterinin girdiği teslimat adresini düzeltme kutusu (yazdırmada görünmez). */
export function OrderAddressEditor({ order, onSaved }: { order: any; onSaved?: () => void }) {
  const ship = parse(order.shipping_address) || {};
  const bill = parse(order.billing_address);
  const billSame = !bill || (!bill.isCorporate && !bill.companyName && String(bill.addressLine || '') === String(ship.addressLine || ''));
  const hasShipment = Boolean(order.navlungo?.post_number && !order.navlungo?.cancelled_at);

  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    city: '',
    district: '',
    addressLine: '',
    postalCode: '',
    applyBilling: true,
  });

  const start = () => {
    setForm({
      fullName: String(ship.fullName || order.customer_name || ''),
      phone: String(ship.phone || order.customer_phone || ''),
      city: String(ship.city || ''),
      district: String(ship.district || ''),
      addressLine: String(ship.addressLine || ''),
      postalCode: String(ship.postalCode || ''),
      applyBilling: billSame,
    });
    setMsg(null);
    setOpen(true);
  };

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.city || !form.district.trim() || !form.addressLine.trim()) {
      setMsg({ ok: false, text: 'İl, ilçe ve açık adres boş olamaz.' });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shipping_address: {
            fullName: form.fullName,
            phone: form.phone,
            city: form.city,
            district: form.district,
            addressLine: form.addressLine,
            postalCode: form.postalCode,
          },
          apply_to_billing: form.applyBilling,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Adres kaydedilemedi.');
      setOpen(false);
      setMsg({ ok: true, text: 'Adres güncellendi.' });
      onSaved?.();
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const input = 'w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-900 focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-800';
  const label = 'block text-[11px] font-semibold text-slate-600 mb-1';

  return (
    <div className="no-print bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
          <MapPin className="w-4 h-4 text-blue-700" /> Teslimat Adresi
        </h3>
        {!open && (
          <button
            type="button"
            onClick={start}
            className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold rounded-lg flex items-center gap-1.5"
          >
            <Pencil className="w-3.5 h-3.5" /> Adresi Düzelt
          </button>
        )}
      </div>

      {!open && (
        <div className="text-xs text-slate-800">
          <div className="font-bold">{ship.fullName || order.customer_name} · {ship.phone || order.customer_phone}</div>
          <div className="mt-0.5">{ship.addressLine}</div>
          <div className="font-bold">
            {ship.district} / {ship.city}
            {ship.postalCode ? ` (${ship.postalCode})` : ''}
          </div>
        </div>
      )}

      {open && (
        <form onSubmit={save} className="space-y-3">
          {hasShipment && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
              <span>
                Bu sipariş için kargo kaydı zaten açılmış ({order.navlungo.post_number}). Yeni adresin kargoya gitmesi için kaydettikten sonra
                gönderiyi iptal edip yeniden oluşturun.
              </span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={label}>Alıcı Ad Soyad</label>
              <input className={input} value={form.fullName} onChange={set('fullName')} required />
            </div>
            <div>
              <label className={label}>Cep Telefonu</label>
              <input className={input} value={form.phone} onChange={set('phone')} inputMode="tel" required />
            </div>
            <div>
              <label className={label}>İl</label>
              <ProvinceSelect required value={form.city} onChange={(v) => setForm((f) => ({ ...f, city: v }))} className={input} />
            </div>
            <div>
              <label className={label}>İlçe</label>
              <input className={input} value={form.district} onChange={set('district')} required />
            </div>
            <div className="sm:col-span-2">
              <label className={label}>Açık Adres (mahalle, sokak, no, daire)</label>
              <textarea className={`${input} min-h-[70px]`} value={form.addressLine} onChange={set('addressLine')} required />
            </div>
            <div>
              <label className={label}>Posta Kodu (isteğe bağlı)</label>
              <input className={input} value={form.postalCode} onChange={set('postalCode')} inputMode="numeric" />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 self-end pb-2">
              <input
                type="checkbox"
                checked={form.applyBilling}
                onChange={(e) => setForm((f) => ({ ...f, applyBilling: e.target.checked }))}
              />
              Fatura adresine de uygula
            </label>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor...' : 'Adresi Kaydet'}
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
        </form>
      )}

      {msg && <div className={`text-xs font-semibold ${msg.ok ? 'text-emerald-700' : 'text-red-600'}`}>{msg.text}</div>}
    </div>
  );
}
