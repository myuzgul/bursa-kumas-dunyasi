'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { useCart } from '@/components/storefront/CartContext';
import { liveTrack, getFirstSeen } from '@/lib/analytics/liveClient';

const CART_SIG_KEY = 'bkd_live_cart_sig';
const SESSION_KEY = 'bkd_live_ss';

/**
 * Mağaza sayfalarına eklenen görünmez izleyici.
 * - Sayfa görüntüleme, 60 sn'de bir "hâlâ sitede" sinyali (yalnızca sekme açıkken)
 * - Sepet değiştiğinde sepetin anlık görüntüsü (1.5 sn gecikmeli, değişmediyse gönderilmez)
 * - Hatırlatma bağlantısıyla (?sepet=...) gelen müşterinin sepetini geri yükler
 */
export function LiveTracker() {
  const pathname = usePathname();
  const { items, addItem, closeCart } = useCart();
  const pathRef = useRef(pathname);
  const restoredRef = useRef(false);

  // Sayfa görüntüleme
  useEffect(() => {
    pathRef.current = pathname;
    let first = false;
    try {
      if (!sessionStorage.getItem(SESSION_KEY)) {
        sessionStorage.setItem(SESSION_KEY, '1');
        first = true;
      }
    } catch {
      // yok say
    }
    let utm = '';
    try {
      utm = new URLSearchParams(window.location.search).get('utm_source') || '';
    } catch {
      // yok say
    }
    liveTrack({
      t: 'pv',
      p: pathname,
      first,
      r: first ? document.referrer : undefined,
      utm: first ? utm : undefined,
      fs: first ? getFirstSeen() : undefined,
    });
    if (pathname === '/checkout') liveTrack({ t: 'checkout' });
  }, [pathname]);

  // Kalp atışı: sekme görünürken dakikada bir
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') liveTrack({ t: 'hb', p: pathRef.current }, 100);
    }, 60000);
    return () => clearInterval(id);
  }, []);

  // Sepet anlık görüntüsü (değiştiğinde)
  useEffect(() => {
    const t = setTimeout(() => {
      const snapshot = items.map((i) => ({
        k: i.sku || i.productId,
        id: i.productId,
        vid: i.variantId,
        n: i.name,
        vt: i.variantTitle,
        m: i.meterQuantity,
        pr: i.unitPrice,
        img: i.image,
      }));
      const sig = JSON.stringify(snapshot.map((s) => [s.k, s.vid || '', s.m]));
      let prevSig = '';
      try {
        prevSig = localStorage.getItem(CART_SIG_KEY) || '';
      } catch {
        // yok say
      }
      const isEmpty = snapshot.length === 0;
      if (sig === prevSig || (isEmpty && !prevSig)) return;
      try {
        localStorage.setItem(CART_SIG_KEY, isEmpty ? '' : sig);
      } catch {
        // yok say
      }
      liveTrack({ t: 'cart', items: snapshot, st: pathRef.current === '/checkout' ? 'checkout' : 'cart' });
    }, 1500);
    return () => clearTimeout(t);
  }, [items]);

  // Hatırlatma bağlantısından gelen sepeti geri yükle
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    let token = '';
    try {
      const url = new URL(window.location.href);
      token = url.searchParams.get('sepet') || '';
      if (!token) return;
      url.searchParams.delete('sepet');
      window.history.replaceState(null, '', url.pathname + (url.search ? url.search : '') + url.hash);
    } catch {
      return;
    }
    // Sepet localStorage'dan yüklensin diye kısa bekle
    setTimeout(() => {
      fetch(`/api/t/restore?c=${encodeURIComponent(token)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data || !Array.isArray(data.items) || data.items.length === 0) return;
          let existing: any[] = [];
          try {
            existing = JSON.parse(localStorage.getItem('bkd_cart') || '[]');
          } catch {
            existing = [];
          }
          const has = new Set(existing.map((e: any) => `${e.productId}__${e.variantId || 'base'}`));
          let added = 0;
          for (const it of data.items) {
            if (has.has(`${it.productId}__${it.variantId || 'base'}`)) continue;
            addItem(it);
            added++;
          }
          if (added === 0) closeCart();
        })
        .catch(() => {});
    }, 400);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
