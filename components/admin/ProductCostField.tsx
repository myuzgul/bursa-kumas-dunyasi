'use client';

import React, { useEffect, useState } from 'react';
import { Wallet } from 'lucide-react';

/** Alış fiyatını korumalı uç noktaya kaydeder. Boş değer kaydı siler. */
export async function saveProductCost(productId: string, value: string): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/product-costs', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ product_id: productId, cost_price: value }] }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

const fmt = (n: number) => n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Ürün formundaki "Alış Fiyatı" alanı. Değer ürün kaydında değil, ayrı ve sadece yöneticinin
 * görebildiği maliyet tablosunda tutulur; böylece müşteri tarafına hiçbir şekilde gitmez.
 */
export const ProductCostField: React.FC<{
  productId: string | null;
  value: string;
  onChange: (v: string) => void;
  onLoaded?: (v: string) => void;
  salePrice: number;
}> = ({ productId, value, onChange, onLoaded, salePrice }) => {
  const [loading, setLoading] = useState(Boolean(productId));
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    if (!productId) return;
    let cancelled = false;
    fetch(`/api/admin/product-costs?product_id=${encodeURIComponent(productId)}`, { cache: 'no-store' })
      .then(async (r) => {
        if (r.status === 401) {
          if (!cancelled) setAuthError(true);
          return null;
        }
        return r.ok ? r.json() : null;
      })
      .then((data) => {
        if (cancelled || !data) return;
        const v = data.cost_price !== null && data.cost_price !== undefined ? String(data.cost_price) : '';
        onLoaded?.(v);
      })
      .catch(() => {})
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const cost = parseFloat(value);
  const sale = Number(salePrice);
  const hasCalc = Number.isFinite(cost) && cost > 0 && Number.isFinite(sale) && sale > 0;
  const profit = hasCalc ? sale - cost : 0;
  const margin = hasCalc ? (profit / sale) * 100 : 0;

  return (
    <div className="p-4 bg-emerald-50/60 rounded-2xl border border-emerald-200 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
          <Wallet className="w-4 h-4 text-emerald-700" />
          Alış Fiyatı / Metre Maliyeti (TL)
        </label>
        <span className="text-[10px] text-slate-500 font-semibold">Sadece siz görürsünüz</span>
      </div>
      <input
        type="number"
        step="0.01"
        min="0"
        value={value}
        disabled={loading}
        onChange={(e) => onChange(e.target.value)}
        placeholder={loading ? 'Yükleniyor...' : 'Örn: 85.00'}
        className="w-full bg-white border border-emerald-300 rounded-xl px-3 py-2 text-xs font-bold text-emerald-900"
      />
      {authError && (
        <p className="text-[11px] font-bold text-red-600">Alış fiyatını görmek için yönetici olarak tekrar giriş yapın.</p>
      )}
      {hasCalc ? (
        <p className={`text-[11px] font-bold ${profit >= 0 ? 'text-emerald-800' : 'text-red-600'}`}>
          Metre başı kâr: {fmt(profit)} TL · Kâr marjı: %{fmt(margin)}
        </p>
      ) : (
        <p className="text-[11px] text-slate-500">
          Satış raporlarındaki kâr hesabı bu fiyattan yapılır. Satış fiyatıyla aynı şekilde (KDV dahil) girmeniz önerilir.
        </p>
      )}
    </div>
  );
};
