'use client';

import React from 'react';
import { Truck } from 'lucide-react';

/** Sipariş fişinin sağ üstündeki kargo kutusu (Navlungo gönderi bilgisi). */
export const ShipmentInfoBox: React.FC<{ order: any; shippingAddress?: any; totalMeters?: number }> = ({ order, totalMeters }) => {
  const nv = order?.navlungo && !order.navlungo.cancelled_at ? order.navlungo : null;
  const carrier = nv?.carrier_name || order?.carrier_name || '';
  return (
    <div className="border-2 border-slate-900 rounded-xl p-3 min-w-[200px] text-xs space-y-1">
      <div className="flex items-center gap-1.5 font-black text-slate-900 uppercase tracking-wide text-[11px]">
        <Truck className="w-4 h-4" /> {carrier || 'Kargo'}
      </div>
      {nv ? (
        <>
          <div className="text-[10px] text-slate-500 font-bold">Gönderi No</div>
          <div className="font-mono font-black text-base text-slate-900">{nv.post_number}</div>
          {(order.carrier_tracking_code || nv.carrier_tracking_code) && (
            <div className="text-[10px] font-mono text-slate-700">Takip: {order.carrier_tracking_code || nv.carrier_tracking_code}</div>
          )}
          <div className="text-[10px] text-slate-600">
            {nv.desi} desi · {nv.package_count} koli{nv.cod_amount ? ` · Kapıda ${Number(nv.cod_amount).toFixed(2)} ₺` : ''}
          </div>
        </>
      ) : order?.tracking_number ? (
        <div className="font-mono font-bold text-slate-900">{order.tracking_number}</div>
      ) : (
        <div className="text-[10px] text-slate-500">Kargo kaydı henüz oluşturulmadı.</div>
      )}
      {totalMeters ? <div className="text-[10px] text-slate-600 pt-1 border-t border-slate-200">Toplam {totalMeters} m kumaş</div> : null}
    </div>
  );
};
