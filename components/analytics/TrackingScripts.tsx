'use client';

import React, { useEffect, useRef, useState } from 'react';
import Script from 'next/script';
import { usePathname, useSearchParams } from 'next/navigation';

type Settings = {
  meta_pixel_id?: string;
  ga4_measurement_id?: string;
  gtm_id?: string;
  google_ads_conversion_id?: string;
  google_ads_conversion_label?: string;
  is_active?: number;
};

const cleanId = (v?: string) => String(v || '').replace(/[^A-Za-z0-9_-]/g, '');

/**
 * Sayfa içi geçişlerde (Next.js istemci yönlendirmesi) Pixel PageView'ı tekrar gönderir.
 * İlk yükleme PageView'ı Pixel başlatılırken gönderildiği için ilk çalışma atlanır.
 */
function RouteChangePageView({ hasPixel, gtagIds }: { hasPixel: boolean; gtagIds: string[] }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const first = useRef(true);
  const qs = searchParams?.toString() || '';

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const w = window as any;
    if (hasPixel && typeof w.fbq === 'function') {
      try {
        w.fbq('track', 'PageView');
      } catch {}
    }
    if (gtagIds.length && typeof w.gtag === 'function') {
      try {
        w.gtag('event', 'page_view', { page_location: window.location.href, page_path: pathname });
      } catch {}
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, qs]);

  return null;
}

export function TrackingScripts() {
  const pathname = usePathname();
  const [settings, setSettings] = useState<Settings>({});

  useEffect(() => {
    fetch('/api/admin/tracking-settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.settings && data.settings.is_active !== 0) {
          setSettings(data.settings);
        }
      })
      .catch(() => {});
  }, []);

  // Yönetim panelinde reklam/izleme kodu çalışmaz (yönetici gezintileri reklam verisine karışmasın)
  if (pathname?.startsWith('/admin')) return null;

  const pixelId = cleanId(settings.meta_pixel_id);
  const ga4 = cleanId(settings.ga4_measurement_id);
  const gtm = cleanId(settings.gtm_id);
  const ads = cleanId(settings.google_ads_conversion_id);
  const gtagIds = [ga4, ads].filter(Boolean);
  const adsLabel = String(settings.google_ads_conversion_label || '').replace(/[^A-Za-z0-9_-]/g, '');
  if (typeof window !== 'undefined') {
    // Google Ads satın alma dönüşümü için hedef (dataTier Purchase olayında kullanılır)
    (window as any).__bkdAdsSendTo = ads && adsLabel ? `${ads}/${adsLabel}` : '';
  }

  return (
    <>
      {/* 1. Meta Pixel */}
      {pixelId && (
        <Script
          id="meta-pixel-init"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              !function(f,b,e,v,n,t,s)
              {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
              n.callMethod.apply(n,arguments):n.queue.push(arguments)};
              if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
              n.queue=[];t=b.createElement(e);t.async=!0;
              t.src=v;s=b.getElementsByTagName(e)[0];
              s.parentNode.insertBefore(t,s)}(window, document,'script',
              'https://connect.facebook.net/en_US/fbevents.js');
              fbq('init', '${pixelId}');
              fbq('track', 'PageView');
            `,
          }}
        />
      )}

      {/* 2. Google Tag Manager */}
      {gtm && (
        <Script
          id="gtm-init"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
              new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
              j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
              'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
              })(window,document,'script','dataLayer','${gtm}');
            `,
          }}
        />
      )}

      {/* 3. Google etiketi: GA4 ve Google Ads (AW-...) */}
      {gtagIds.length > 0 && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${gtagIds[0]}`} strategy="afterInteractive" />
          <Script
            id="gtag-init"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                window.gtag = gtag;
                gtag('js', new Date());
                ${gtagIds.map((id) => `gtag('config', '${id}');`).join('\n')}
              `,
            }}
          />
        </>
      )}

      {(pixelId || gtagIds.length > 0) && (
        <React.Suspense fallback={null}>
          <RouteChangePageView hasPixel={!!pixelId} gtagIds={gtagIds} />
        </React.Suspense>
      )}
    </>
  );
}
