'use client';

import React, { useRef } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { ProductCard } from './ProductCard';

interface SectionData {
  id: string;
  title: string;
  link_url: string;
  products: any[];
}

const SectionRow: React.FC<{ section: SectionData }> = ({ section }) => {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 'left' | 'right') => {
    if (!ref.current) return;
    const w = ref.current.clientWidth * 0.85;
    ref.current.scrollBy({ left: dir === 'left' ? -w : w, behavior: 'smooth' });
  };

  return (
    <section className="max-w-7xl mx-auto px-4 space-y-4">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">{section.title}</h2>
        <div className="flex items-center gap-2 flex-shrink-0">
          {section.link_url && (
            <Link
              href={section.link_url}
              className="hidden sm:inline-flex items-center gap-1 text-xs font-bold text-blue-900 hover:underline mr-2"
            >
              Tümünü Gör <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
          {section.products.length > 2 && (
            <>
              <button
                type="button"
                onClick={() => scroll('left')}
                aria-label="Önceki ürünler"
                className="w-8 h-8 rounded-full border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scroll('right')}
                aria-label="Sonraki ürünler"
                className="w-8 h-8 rounded-full border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </div>

      <div
        ref={ref}
        className="flex gap-2.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {section.products.map((product) => (
          <div
            key={product.id}
            className="snap-start flex-shrink-0 w-[calc(50%-5px)] sm:w-[calc(33.333%-11px)] lg:w-[calc(25%-12px)]"
          >
            <ProductCard product={product} />
          </div>
        ))}
      </div>

      {section.link_url && (
        <div className="sm:hidden text-center">
          <Link href={section.link_url} className="inline-flex items-center gap-1 text-xs font-bold text-blue-900">
            Tümünü Gör <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </section>
  );
};

/** Anasayfada vitrinin altında sırayla gösterilen ürün bölümleri. */
export const HomepageSections: React.FC<{ sections: SectionData[] }> = ({ sections }) => {
  if (!sections || sections.length === 0) return null;
  return (
    <>
      {sections.map((s) => (
        <SectionRow key={s.id} section={s} />
      ))}
    </>
  );
};
