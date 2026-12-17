'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Truck, Printer, RefreshCw, XCircle, ExternalLink, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface Info {
  configured: boolean;
  navlungo: any;
  carrier_key: string;
  carriers: Array<{ key: string; label: string; cod: number; ready: boolean }>;
  suggested_desi: number;
  total_meters: number;
  manual_carrier?: string | null;
  tracking_number?: string;
  status?: string;
}

function openPdf(base64: string) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  window.open(url, '_blank');
}

/** Sipariş detayında Navlungo kargo oluşturma / etiket / takip / iptal paneli. */
export const NavlungoShipmentPanel: React.FC<{ orderId: string; paymentMethod?: string; onChange?: () => void }> = ({
  orderId,
  paymentMethod,
  onChange,
}) => {
  const [info, setInfo] = useState<Info | null>(null);
  const [carrierKey, setCarrierKey] = useState('');
  const [desi, setDesi] = useState('');
  const [packages, setPackages] = useState('1');
  const [markShipped, setMarkShipped] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [manualTracking, setManualTracking] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/navlungo`, { cache: 'no-store' });
      if (!res.ok) return;
      const data: Info = await res.json();
      setInfo(data);
      setCarrierKey((prev) => prev || data.carrier_key || data.carriers[0]?.key || '');
      setDesi((prev) => prev || String(data.suggested_desi));
    } catch {
      // panel sessizce boş kalır
    }
  }, [orderId]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (action: string, extra: any = {}) => {
    setBusy(action);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/navlungo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'İşlem başarısız.');
      if (action === 'barcode') {
        if (data.barcode_url) window.open(data.barcode_url, '_blank');
        else if (data.barcode_pdf) openPdf(data.barcode_pdf);
        else throw new Error('Etiket henüz hazır değil, biraz sonra tekrar deneyin.');
      }
      if (action === 'create') setMsg({ ok: true, text: `Gönderi oluşturuldu: ${data.navlungo.post_number}. Etiketi yazdırabilirsiniz.` });
      if (action === 'check') setMsg({ ok: true, text: `Durum: ${data.status.status_name || '-'}${data.status.carrier_tracking_code ? ` · Kargo takip no: ${data.status.carrier_tracking_code}` : ''}${data.status.carrier_error_message ? ` · Kargo firması hatası: ${data.status.carrier_error_message}` : ''}` });
      if (action === 'cancel') setMsg({ ok: true, text: 'Gönderi iptal edildi.' });
      if (action === 'manual_ship') setMsg({ ok: true, text: 'Sipariş "Kargoya Verildi" yapıldı, müşteriye bilgi e-postası gönderildi.' });
      await load();
      onChange?.();
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(null);
    }
  };

  if (!info) return null;

  const nv = info.navlungo && !info.navlungo.cancelled_at ? info.navlungo : null;
  const isCod = ['cod', 'cash_on_delivery', 'card_on_delivery'].includes(String(paymentMethod || '').toLowerCase());
  const selected = info.carriers.find((c) => c.key === carrierKey);

  return (
    <div className="no-print bg-white p-5 rounded-2xl border border-blue-200 shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-xs text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
          <Truck className="w-4 h-4 text-blue-900" /> Kargo (Navlungo)
        </h3>
        <Link href="/admin/navlungo" className="text-[11px] font-bold text-blue-800 hover:underline">Navlungo ayarları</Link>
      </div>

      {!info.configured && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          Navlungo entegrasyonu henüz ayarlanmamış. API bilgilerini ve gönderici adresini Navlungo ayarlarından girin.
        </div>
      )}

      {info.manual_carrier && !nv && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
          <div className="text-[11px] font-semibold text-amber-900 flex gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>
              Müşteri <b>{info.manual_carrier}</b> seçti. Bu gönderiyi şube elle keser. Kesildikten sonra takip numarasını girip
              &quot;Kargoya Verildi&quot; yapın; müşteriye kargo e-postası gider.
            </span>
          </div>
          {info.status === 'Kargoya_Verildi' ? (
            <div className="text-xs font-bold text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Kargoya verildi{info.tracking_number ? ` · Takip no: ${info.tracking_number}` : ''}
            </div>
          ) : (
            <div className="flex flex-wrap gap-2 items-center">
              <input
                value={manualTracking}
                onChange={(e) => setManualTracking(e.target.value)}
                placeholder="Kargo takip no (isteğe bağlı)"
                className="flex-1 min-w-[180px] bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-blue-800"
              />
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => act('manual_ship', { tracking_number: manualTracking })}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50"
              >
                <Truck className="w-4 h-4" /> {busy === 'manual_ship' ? 'Kaydediliyor...' : 'Kargoya Verildi'}
              </button>
            </div>
          )}
          <div className="text-[10px] text-amber-800">İsterseniz aşağıdan PTT ile Navlungo gönderisi de açabilirsiniz.</div>
        </div>
      )}

      {nv ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="p-2 rounded-lg bg-slate-50"><div className="text-[10px] text-slate-500 font-bold">Firma</div><div className="font-black">{nv.carrier_name}</div></div>
            <div className="p-2 rounded-lg bg-slate-50"><div className="text-[10px] text-slate-500 font-bold">Gönderi No</div><div className="font-mono font-black">{nv.post_number}</div></div>
            <div className="p-2 rounded-lg bg-slate-50"><div className="text-[10px] text-slate-500 font-bold">Durum</div><div className="font-bold">{nv.status_name || 'Oluşturuldu'}</div></div>
            <div className="p-2 rounded-lg bg-slate-50"><div className="text-[10px] text-slate-500 font-bold">Kargo Takip No</div><div className="font-mono font-bold">{nv.carrier_tracking_code || '—'}</div></div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => act('barcode')} disabled={busy !== null} className="px-4 py-2 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50">
              <Printer className="w-4 h-4" /> {busy === 'barcode' ? 'Hazırlanıyor...' : 'Kargo Etiketini Yazdır'}
            </button>
            <button type="button" onClick={() => act('check')} disabled={busy !== null} className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50">
              <RefreshCw className={`w-4 h-4 ${busy === 'check' ? 'animate-spin' : ''}`} /> Durumu Sorgula
            </button>
            {nv.tracking_url && (
              <a href={nv.carrier_tracking_url || nv.tracking_url} target="_blank" rel="noreferrer" className="px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl flex items-center gap-1.5">
                <ExternalLink className="w-4 h-4" /> Takip Sayfası
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                if (confirm(`${nv.post_number} numaralı gönderi iptal edilsin mi? (Sadece kargo teslim almadan önce iptal edilebilir)`)) act('cancel');
              }}
              disabled={busy !== null}
              className="px-4 py-2 bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 text-xs font-bold rounded-xl flex items-center gap-1.5 disabled:opacity-50"
            >
              <XCircle className="w-4 h-4" /> Gönderiyi İptal Et
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Kargo Firması</label>
            <select value={carrierKey} onChange={(e) => setCarrierKey(e.target.value)} className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold">
              {info.carriers.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}{info.carrier_key === c.key ? ' (müşterinin seçimi)' : ''}{!c.ready ? ' – taşıyıcı no eksik' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Desi ({info.total_meters} m kumaş)</label>
            <div className="w-full bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-xs font-bold text-slate-700" title="Tüm gönderiler otomatik 1 desi gönderilir">
              1 desi (sabit)
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Koli Sayısı</label>
            <input type="number" min="1" value={packages} onChange={(e) => setPackages(e.target.value)} className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold" />
          </div>
          <button
            type="button"
            onClick={() => act('create', { carrier_key: carrierKey, desi: Number(desi), package_count: Number(packages), mark_shipped: markShipped })}
            disabled={busy !== null || !info.configured || (isCod && selected?.cod === 0)}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Truck className="w-4 h-4" /> {busy === 'create' ? 'Oluşturuluyor...' : 'Kargo Oluştur'}
          </button>
          <label className="sm:col-span-4 flex items-center gap-2 text-[11px] text-slate-600">
            <input type="checkbox" checked={markShipped} onChange={(e) => setMarkShipped(e.target.checked)} />
            Oluşturunca sipariş durumunu &quot;Kargoya Verildi&quot; yap ve müşteriye SMS gönder
          </label>
          {isCod && selected?.cod === 0 && (
            <p className="sm:col-span-4 text-[11px] font-bold text-red-600">
              Bu sipariş kapıda ödemeli; {selected.label} kapıda ödeme kabul etmiyor. Kapıda ödeme destekleyen bir firma seçin.
            </p>
          )}
        </div>
      )}

      {msg && (
        <div className={`p-2.5 rounded-lg text-[11px] font-semibold flex items-start gap-1.5 ${msg.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-700'}`}>
          {msg.ok ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertTriangle className="w-4 h-4 flex-shrink-0" />}
          {msg.text}
        </div>
      )}
    </div>
  );
};
