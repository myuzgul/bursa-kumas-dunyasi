'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { ProductCard } from './ProductCard';

export interface SectionData {
  id: string;
  title: string;
  link_url: string;
  total: number;
  /** Sunucuda hazırlanan ilk ürünler (ilk bölüm için); diğerleri ekrana yaklaşınca yüklenir. */
  products: any[];
}

const PAGE_SIZE = 12;

const CARD_WIDTH = 'snap-start flex-shrink-0 w-[calc(50%-5px)] sm:w-[calc(33.333%-11px)] lg:w-[calc(25%-12px)]';

const CardSkeleton = () => (
  <div className={CARD_WIDTH}>
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden animate-pulse">
      <div className="aspect-[3/4] bg-slate-100" />
      <div className="p-3 space-y-2">
        <div className="h-3 bg-slate-100 rounded w-4/5" />
        <div className="h-3 bg-slate-100 rounded w-2/5" />
      </div>
    </div>
  </div>
);

const SectionRow: React.FC<{ section: SectionData }> = ({ section }) => {
  const rootRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [products, setProducts] = useState<any[]>(section.products || []);
  const [total, setTotal] = useState(section.total);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const loadingRef = useRef(false);

  const hasMore = products.length < total;

  const loadMore = useCallback(async () => {
    if (loadingRef.current || failed) return;
    loadingRef.current = true;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/home-sections?id=${encodeURIComponent(section.id)}&offset=${products.length}&limit=${PAGE_SIZE}`
      );
      if (!res.ok) throw new Error('yüklenemedi');
      const data = await res.json();
      setTotal(Number(data.total) || 0);
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...(data.products || []).filter((p: any) => !seen.has(p.id))];
      });
    } catch {
      setFailed(true);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [section.id, products.length, failed]);

  // Bölüm ekrana yaklaşınca ilk ürünleri getir
  useEffect(() => {
    if (products.length > 0 || total === 0) return;
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      loadMore();
      return;
    }
    const io = new IntersectionObserver(
      ([en]) => {
        if (en.isIntersecting) {
          io.disconnect();
          loadMore();
        }
      },
      { rootMargin: '600px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [products.length, total, loadMore]);

  // Yatay kaydırmada sona yaklaşınca sonraki ürünleri getir
  const checkEnd = useCallback(() => {
    const el = scrollerRef.current;
    if (!el || !hasMore || loadingRef.current) return;
    if (el.scrollLeft + el.clientWidth * 2 >= el.scrollWidth) loadMore();
  }, [hasMore, loadMore]);

  const scroll = (dir: 'left' | 'right') => {
    if (!scrollerRef.current) return;
    const w = scrollerRef.current.clientWidth * 0.85;
    scrollerRef.current.scrollBy({ left: dir === 'left' ? -w : w, behavior: 'smooth' });
    if (dir === 'right') setTimeout(checkEnd, 400);
  };

  if (total === 0 || (failed && products.length === 0)) return null;

  return (
    <section ref={rootRef} className="max-w-7xl mx-auto px-4 space-y-4">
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
          {total > 2 && (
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
        ref={scrollerRef}
        onScroll={checkEnd}
        className="flex gap-2.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {products.map((product) => (
          <div key={product.id} className={CARD_WIDTH}>
            <ProductCard product={product} />
          </div>
        ))}
        {(loading || (products.length === 0 && !failed)) &&
          Array.from({ length: products.length === 0 ? 4 : 2 }).map((_, i) => <CardSkeleton key={`sk-${i}`} />)}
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

/** Anasayfada vitrinin altında sırayla gösterilen ürün bölümleri (kaydırdıkça yüklenir). */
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
