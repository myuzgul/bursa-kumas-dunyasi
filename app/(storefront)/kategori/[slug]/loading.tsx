import React from 'react';

/** Kategori sayfası açılırken anında gösterilen iskelet */
export default function CategoryLoading() {
  return (
    <div className="max-w-7xl mx-auto px-4 py-6 animate-pulse" aria-busy="true" aria-label="Kumaşlar yükleniyor">
      <div className="h-3 w-40 bg-slate-200 rounded mb-4" />
      <div className="h-8 w-64 bg-slate-200 rounded mb-6" />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="aspect-[3/4] bg-slate-200" />
            <div className="p-3 space-y-2">
              <div className="h-3 w-3/4 bg-slate-200 rounded" />
              <div className="h-3 w-1/2 bg-slate-200 rounded" />
              <div className="h-8 w-full bg-slate-100 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
