'use client';

/**
 * Canlı Sepet İstatistikleri için çok hafif istemci kuyruğu.
 * Olaylar biriktirilip tek paket halinde navigator.sendBeacon ile gönderilir
 * (sayfa yüklemesini ve kullanıcıyı bekletmez).
 */

const VID_KEY = 'bkd_vid';
const FS_KEY = 'bkd_vid_fs';

let queue: any[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let listenersBound = false;

function randomId() {
  try {
    const arr = new Uint8Array(12);
    crypto.getRandomValues(arr);
    return 'v' + Array.from(arr, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
  } catch {
    return 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }
}

export function getVisitorId(): string {
  if (typeof window === 'undefined') return '';
  try {
    let id = localStorage.getItem(VID_KEY);
    if (!id) {
      id = randomId();
      localStorage.setItem(VID_KEY, id);
      localStorage.setItem(FS_KEY, String(Date.now()));
    }
    return id;
  } catch {
    return '';
  }
}

export function getFirstSeen(): number {
  try {
    return Number(localStorage.getItem(FS_KEY)) || Date.now();
  } catch {
    return Date.now();
  }
}

function send() {
  timer = null;
  if (!queue.length) return;
  const v = getVisitorId();
  if (!v) {
    queue = [];
    return;
  }
  const payload = JSON.stringify({ v, e: queue.splice(0, 20) });
  try {
    if (navigator.sendBeacon && navigator.sendBeacon('/api/t', new Blob([payload], { type: 'text/plain' }))) {
      // gönderildi
    } else {
      fetch('/api/t', { method: 'POST', body: payload, keepalive: true }).catch(() => {});
    }
  } catch {
    // yok say
  }
  if (queue.length) timer = setTimeout(send, 500);
}

function bindListeners() {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;
  const flushNow = () => {
    if (timer) clearTimeout(timer);
    send();
  };
  window.addEventListener('pagehide', flushNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushNow();
  });
}

/** Olayı kuyruğa ekler; kısa bir gecikmeyle diğer olaylarla birlikte gönderilir. */
export function liveTrack(event: Record<string, any>, delayMs = 800) {
  if (typeof window === 'undefined') return;
  bindListeners();
  queue.push(event);
  if (queue.length > 50) queue = queue.slice(-50);
  if (timer) clearTimeout(timer);
  timer = setTimeout(send, delayMs);
}
