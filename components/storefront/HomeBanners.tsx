'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface HomeBannerView {
  id: string;
  title: string;
  desktop: string;
  mobile: string;
  link: string;
  newTab: boolean;
  placement: 'all' | 'desktop' | 'mobile';
}

const MOBILE_MAX = 2;
const AUTOPLAY_MS = 5500;

function sendBannerEvent(id: string, type: 'click' | 'view') {
  try {
    const body = JSON.stringify({ id, type });
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      navigator.sendBeacon('/api/banner-event', new Blob([body], { type: 'application/json' }));
    } else {
      fetch('/api/banner-event', { method: 'POST', body, keepalive: true }).catch(() => {});
    }
  } catch {
    // izleme hatası sayfayı etkilemez
  }
}

/** Görsel kırılırsa önce diğer cihaz görseline, o da yoksa gri zemine düşer. */
function handleBannerImgError(e: React.SyntheticEvent<HTMLImageElement>, alt: string) {
  const img = e.currentTarget;
  if (alt && img.dataset.fallback !== '1' && img.src !== alt) {
    img.dataset.fallback = '1';
    img.src = alt;
    return;
  }
  img.style.visibility = 'hidden';
}

const BannerLink: React.FC<{
  banner: HomeBannerView;
  className?: string;
  children: React.ReactNode;
}> = ({ banner, className, children }) => {
  if (!banner.link) return <div className={className}>{children}</div>;
  return (
    <a
      href={banner.link}
      target={banner.newTab ? '_blank' : undefined}
      rel={banner.newTab ? 'noopener noreferrer' : undefined}
      onClick={() => sendBannerEvent(banner.id, 'click')}
      className={className}
      aria-label={banner.title || 'Kampanya'}
      draggable={false}
    >
      {children}
    </a>
  );
};

/** Mobil: en fazla 2 banner alt alta (8:3 oran). */
const MobileBanners: React.FC<{ banners: HomeBannerView[]; seen: React.MutableRefObject<Set<string>> }> = ({
  banners,
  seen,
}) => {
  const refs = useRef<Array<HTMLDivElement | null>>([]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          if (!en.isIntersecting) continue;
          const id = (en.target as HTMLElement).dataset.bannerId;
          if (id && !seen.current.has(`m-${id}`)) {
            seen.current.add(`m-${id}`);
            sendBannerEvent(id, 'view');
          }
        }
      },
      { threshold: 0.5 }
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [banners, seen]);

  if (banners.length === 0) return null;
  return (
    <div className="md:hidden px-3 pt-3 space-y-2.5">
      {banners.map((b, i) => (
        <div key={b.id} ref={(el) => { refs.current[i] = el; }} data-banner-id={b.id}>
          <BannerLink banner={b} className="block relative w-full aspect-[8/3] rounded-2xl overflow-hidden bg-slate-100 shadow-sm">
            <img
              src={b.mobile || b.desktop}
              alt={b.title || 'Kampanya'}
              loading={i === 0 ? 'eager' : 'lazy'}
              decoding="async"
              {...(i === 0 ? { fetchpriority: 'high' } : {})}
              onError={(e) => handleBannerImgError(e, b.desktop)}
              className="absolute inset-0 w-full h-full object-cover"
            />
          </BannerLink>
        </div>
      ))}
    </div>
  );
};

/** Masaüstü / tablet: otomatik dönen slider (16:5 oran). */
const DesktopSlider: React.FC<{ banners: HomeBannerView[]; seen: React.MutableRefObject<Set<string>> }> = ({
  banners,
  seen,
}) => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [visible, setVisible] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<number | null>(null);
  const count = banners.length;

  const go = useCallback((n: number) => setIndex(((n % count) + count) % count), [count]);

  // Ekranda mı? (gösterim sayımı ve otomatik geçiş için)
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(([en]) => setVisible(en.isIntersecting && en.intersectionRatio >= 0.5), {
      threshold: [0, 0.5, 1],
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Otomatik geçiş
  useEffect(() => {
    if (count < 2 || paused || !visible) return;
    const t = setTimeout(() => go(index + 1), AUTOPLAY_MS);
    return () => clearTimeout(t);
  }, [index, paused, visible, count, go]);

  // Gösterim kaydı: slayt gerçekten ekranda görüldüğünde, sayfa başına bir kez
  useEffect(() => {
    if (!visible) return;
    const b = banners[index];
    if (b && !seen.current.has(`d-${b.id}`)) {
      seen.current.add(`d-${b.id}`);
      sendBannerEvent(b.id, 'view');
    }
  }, [visible, index, banners, seen]);

  if (count === 0) return null;

  return (
    <div className="hidden md:block max-w-7xl mx-auto px-4 pt-6">
      <div
        ref={wrapRef}
        className="relative w-full aspect-[16/5] rounded-2xl overflow-hidden bg-slate-100 shadow-sm group select-none"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') dragStart.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (dragStart.current === null) return;
          const diff = dragStart.current - e.clientX;
          dragStart.current = null;
          if (Math.abs(diff) > 50) go(index + (diff > 0 ? 1 : -1));
        }}
      >
        <div
          className="flex h-full transition-transform duration-700 ease-out"
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {banners.map((b, i) => (
            <BannerLink key={b.id} banner={b} className="relative block w-full h-full flex-shrink-0">
              <img
                src={b.desktop || b.mobile}
                alt={b.title || 'Kampanya'}
                loading={i === 0 ? 'eager' : 'lazy'}
                decoding="async"
                {...(i === 0 ? { fetchpriority: 'high' } : {})}
                onError={(e) => handleBannerImgError(e, b.mobile)}
                className="absolute inset-0 w-full h-full object-cover"
                draggable={false}
              />
            </BannerLink>
          ))}
        </div>

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label="Önceki banner"
              className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-slate-900 shadow flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label="Sonraki banner"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/85 hover:bg-white text-slate-900 shadow flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-black/20 backdrop-blur-sm px-2 py-1 rounded-full">
              {banners.map((b, i) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`${i + 1}. banner`}
                  className={`h-2 rounded-full transition-all ${i === index ? 'w-6 bg-white' : 'w-2 bg-white/60 hover:bg-white/90'}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/** Anasayfa bannerları: masaüstünde slider, mobilde 2'li alt alta. */
export const HomeBanners: React.FC<{ banners: HomeBannerView[] }> = ({ banners }) => {
  const seen = useRef<Set<string>>(new Set());
  const desktop = banners.filter((b) => b.placement !== 'mobile' && (b.desktop || b.mobile));
  const mobile = banners.filter((b) => b.placement !== 'desktop' && (b.mobile || b.desktop)).slice(0, MOBILE_MAX);

  return (
    <section aria-label="Kampanyalar">
      <MobileBanners banners={mobile} seen={seen} />
      <DesktopSlider banners={desktop} seen={seen} />
    </section>
  );
};
