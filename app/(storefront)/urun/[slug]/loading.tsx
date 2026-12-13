import React from 'react';

/** Ürün sayfası açılırken anında gösterilen iskelet (bekleme hissini kaldırır) */
export default function ProductLoading() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-6 animate-pulse" aria-busy="true" aria-label="Ürün yükleniyor">
      <div className="h-3 w-48 bg-slate-200 rounded mb-6" />
      <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="aspect-square w-full bg-slate-200 rounded-2xl" />
        <div className="space-y-4">
          <div className="h-4 w-24 bg-slate-200 rounded-full" />
          <div className="h-7 w-3/4 bg-slate-200 rounded" />
          <div className="h-3 w-40 bg-slate-200 rounded" />
          <div className="h-20 w-full bg-slate-100 rounded-xl" />
          <div className="h-24 w-full bg-slate-100 rounded-2xl" />
          <div className="flex gap-2 flex-wrap">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-8 w-20 bg-slate-200 rounded-xl" />
            ))}
          </div>
          <div className="h-12 w-full bg-slate-300 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
