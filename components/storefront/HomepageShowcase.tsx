'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ProductCard } from './ProductCard';

interface ShowcaseSettings {
  title: string;
  subtitle?: string;
  badge_suffix?: string;
  show_model_count?: number;
  is_active?: number;
}

interface HomepageShowcaseProps {
  /** Sunucuda hazırlanan ilk ürünler (sayfa açılışında görünenler) */
  initialProducts: any[];
  /** Vitrindeki toplam (stokta olan) ürün sayısı */
  total?: number;
  categories?: any[];
  settings: ShowcaseSettings;
}

const STEP = 8;

const CardSkeleton = () => (
  <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden animate-pulse">
    <div className="aspect-[3/4] bg-slate-100" />
    <div className="p-3 space-y-2">
      <div className="h-3 bg-slate-100 rounded w-4/5" />
      <div className="h-3 bg-slate-100 rounded w-2/5" />
    </div>
  </div>
);

/**
 * Anasayfa vitrini. Açılışta yalnızca ilk ürünler gelir; ziyaretçi aşağı kaydırdıkça
 * sıradaki ürünler sunucudan küçük parçalar halinde yüklenir. Stokta olmayan ürünler gösterilmez.
 */
export const HomepageShowcase: React.FC<HomepageShowcaseProps> = ({ initialProducts, total, settings }) => {
  const [products, setProducts] = useState<any[]>(initialProducts || []);
  const [totalCount, setTotalCount] = useState<number>(total ?? (initialProducts || []).length);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const loadingRef = useRef(false);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const hasMore = !failed && products.length < totalCount;

  const loadMore = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    try {
      const res = await fetch(`/api/showcase?offset=${products.length}&limit=${STEP}`);
      if (!res.ok) throw new Error('yüklenemedi');
      const data = await res.json();
      setTotalCount(Number(data.total) || 0);
      setProducts((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        return [...prev, ...(data.products || []).filter((p: any) => !seen.has(p.id))];
      });
      if (!data.products || data.products.length === 0) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [products.length]);

  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      ([en]) => {
        if (en.isIntersecting) loadMore();
      },
      { rootMargin: '250px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadMore]);

  if (settings.is_active === 0 || totalCount === 0) return null;
  const badgeSuffix = settings.badge_suffix || 'Kumaş';

  return (
    <section className="max-w-7xl mx-auto px-4 space-y-6">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
            {settings.title || 'Öne Çıkan Kumaşlarımız'}
          </h2>
          {settings.show_model_count !== 0 && (
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
              {totalCount} {badgeSuffix}
            </span>
          )}
        </div>
        {settings.subtitle && settings.subtitle.trim().length > 0 && (
          <p className="text-xs sm:text-sm text-slate-500 max-w-2xl">{settings.subtitle}</p>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-6">
        {products.map((product, i) => (
          <div
            key={product.id}
            className="animate-in fade-in duration-500"
            style={i >= (initialProducts || []).length ? { animationDelay: `${(i % STEP) * 40}ms`, animationFillMode: 'both' } : undefined}
          >
            <ProductCard product={product} />
          </div>
        ))}
        {loading && Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={`sk-${i}`} />)}
      </div>

      {hasMore && <div ref={sentinelRef} aria-hidden className="h-4" />}
    </section>
  );
};
