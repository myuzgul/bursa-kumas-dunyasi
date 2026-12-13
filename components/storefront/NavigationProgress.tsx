'use client';

import React, { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';

/**
 * Sayfa geçişlerinde üstte ince ilerleme çubuğu + (uzarsa) imleç bekleme.
 * Ürüne / menüye tıklanır tıklanmaz başlar, yeni sayfa açılınca tamamlanır.
 * Ayrıca PayTR ödeme sonucu sayfası ödeme çerçevesinin içinde açılırsa tüm pencereye taşır.
 */
function ProgressInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  const timer = useRef<any>(null);
  const safety = useRef<any>(null);

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    if (safety.current) clearTimeout(safety.current);
    timer.current = null;
    setWidth(100);
    setTimeout(() => {
      setVisible(false);
      setWidth(0);
    }, 250);
    document.documentElement.classList.remove('bkd-navigating');
  };

  const start = () => {
    if (timer.current) return;
    setVisible(true);
    setWidth(8);
    document.documentElement.classList.add('bkd-navigating');
    timer.current = setInterval(() => {
      // Yavaşlayarak %90'a kadar ilerler
      setWidth((w) => (w < 90 ? w + Math.max(0.5, (90 - w) * 0.08) : w));
    }, 120);
    // Bir sorun olursa çubuk takılı kalmasın
    safety.current = setTimeout(stop, 15000);
  };

  // Yeni sayfa açıldı → bitir
  useEffect(() => {
    if (timer.current) stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, searchParams?.toString()]);

  // Site içi link tıklamalarını yakala
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement)?.closest?.('a') as HTMLAnchorElement | null;
      if (!a || !a.href || a.target === '_blank' || a.hasAttribute('download')) return;
      let url: URL;
      try {
        url = new URL(a.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (url.pathname.startsWith('/api/')) return;
      start();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // PayTR sonuç sayfası çerçeve içinde açıldıysa tüm pencereye taşı
  useEffect(() => {
    try {
      if (window.top && window.top !== window.self && window.top.location.origin === window.location.origin) {
        window.top.location.href = window.location.href;
      }
    } catch {
      // farklı kaynak: dokunma
    }
  }, []);

  if (!visible) return null;
  return (
    <div className="fixed top-0 left-0 right-0 z-[200] h-[3px] pointer-events-none">
      <div
        className="h-full bg-[#801030] shadow-[0_0_8px_rgba(128,16,48,0.6)] transition-[width] duration-200 ease-out"
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

export function NavigationProgress() {
  return (
    <React.Suspense fallback={null}>
      <ProgressInner />
    </React.Suspense>
  );
}
