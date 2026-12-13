'use client';

import React, { useState } from 'react';
import { ProductCard } from './ProductCard';

interface Section {
  id: string;
  title: string;
  products: any[];
}

const STEP = 8;

/** Tek bölüm: başlık + ürünler (8'er gösterilir, "Daha fazla göster" ile açılır) */
function SectionBlock({ section }: { section: Section }) {
  const [shown, setShown] = useState(STEP);
  const visible = section.products.slice(0, shown);
  const rest = section.products.length - visible.length;

  return (
    <section className="max-w-7xl mx-auto px-4 space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">{section.title}</h2>
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
          {section.products.length} Kumaş
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-6">
        {visible.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
      {rest > 0 && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setShown((n) => n + STEP * 2)}
            className="px-6 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-bold text-slate-800 shadow-sm"
          >
            Daha Fazla Göster ({rest})
          </button>
        </div>
      )}
    </section>
  );
}

export function HomeProductSections({ sections }: { sections: Section[] }) {
  if (!sections || sections.length === 0) return null;
  return (
    <>
      {sections.map((s) => (
        <SectionBlock key={s.id} section={s} />
      ))}
    </>
  );
}
