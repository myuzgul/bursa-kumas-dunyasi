'use client';

// Unified Analytics & Meta Pixel / CAPI Deduplication Data Layer

import { liveTrack } from './liveClient';

export interface TrackingUserData {
  email?: string;
  phone?: string;
  firstName?: string;
  lastName?: string;
  city?: string;
  zipCode?: string;
  country?: string;
}

export interface TrackingEventData {
  content_name?: string;
  content_category?: string;
  content_ids?: string[];
  contents?: Array<{ id: string; quantity: number; item_price?: number; name?: string; category?: string }>;
  content_type?: string;
  value?: number;
  currency?: string;
  num_items?: number;
  order_id?: string;
  search_string?: string;
  status?: string;
  [key: string]: any;
}

// Generate unique event ID for Pixel & CAPI Deduplication
export function generateEventId(prefix: string = 'bkd'): string {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 9);
  return `${prefix}_${timestamp}_${random}`;
}

// Unified client-side tracker
export async function trackStorefrontEvent(
  eventName: 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase' | 'Search' | 'Contact',
  eventData: TrackingEventData = {},
  userData?: TrackingUserData,
  customEventId?: string
) {
  if (typeof window === 'undefined') return;

  const eventId = customEventId || generateEventId(eventName.toLowerCase());
  const currentUrl = window.location.href;

  // 0. Canlı Sepet İstatistikleri (kendi sunucumuz, çok hafif)
  if (eventName === 'ViewContent') {
    const key = eventData.content_ids?.[0];
    if (key) liveTrack({ t: 'view', k: String(key), n: eventData.content_name || '' });
  }

  // 1. Push to Google Data Layer (GTM / GA4)
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({
    event: eventName,
    eventId,
    ecommerce: {
      currency: eventData.currency || 'TRY',
      value: eventData.value,
      items: eventData.contents?.map((c) => ({
        item_id: c.id,
        item_name: c.name || c.id,
        price: c.item_price,
        quantity: c.quantity,
      })),
    },
    ...eventData,
  });

  // 2. Client-side Meta Pixel with EventID for deduplication
  //    Pixel, ayarlar yüklendikten sonra başlatılır; sayfa açılır açılmaz gelen olaylar (ViewContent vb.)
  //    kaybolmasın diye Pixel hazır olana kadar kısa süre beklenir.
  const sendPixel = (tries: number) => {
    const w = window as any;
    if (typeof w.fbq === 'function') {
      try {
        w.fbq('track', eventName, eventData, { eventID: eventId });
      } catch (e) {
        console.warn('Meta Pixel dispatch error:', e);
      }
    } else if (tries > 0) {
      setTimeout(() => sendPixel(tries - 1), 500);
    }
  };
  sendPixel(16);

  // 3. Client-side GA4 / Google Ads gtag
  if (typeof (window as any).gtag === 'function') {
    try {
      (window as any).gtag('event', eventName, {
        ...eventData,
        event_id: eventId,
      });
    } catch (e) {
      console.warn('Google gtag dispatch error:', e);
    }
  }

  // 3b. Google Ads satın alma dönüşümü (Ayarlar > Google Ads dönüşüm kimliği + etiketi girildiyse)
  if (eventName === 'Purchase') {
    const sendConversion = (tries: number) => {
      const w = window as any;
      const sendTo = w.__bkdAdsSendTo;
      if (sendTo && typeof w.gtag === 'function') {
        try {
          w.gtag('event', 'conversion', {
            send_to: sendTo,
            value: eventData.value,
            currency: eventData.currency || 'TRY',
            transaction_id: eventData.order_id || '',
          });
        } catch {}
      } else if (tries > 0) {
        setTimeout(() => sendConversion(tries - 1), 1000);
      }
    };
    sendConversion(8);
  }

  // 4. Server-side Meta Conversions API (CAPI) Relay
  try {
    fetch('/api/tracking/meta-capi', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_name: eventName,
        event_id: eventId,
        event_source_url: currentUrl,
        user_data: userData || {},
        custom_data: {
          currency: eventData.currency || 'TRY',
          value: eventData.value,
          ...eventData,
        },
      }),
    }).catch(() => {
      // Non-blocking background relay
    });
  } catch (err) {
    // Non-blocking
  }

  return eventId;
}

// Type definitions for window global objects
declare global {
  interface Window {
    dataLayer: any[];
    fbq: any;
    gtag: any;
  }
}
