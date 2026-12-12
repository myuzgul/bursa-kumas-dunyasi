/**
 * Anasayfa bannerları + tıklama / gösterim istatistikleri.
 *
 * - Bannerlar `home_banners` koleksiyonunda tutulur (eski demo `homepage_banners` kullanılmaz).
 * - Masaüstünde slider, mobilde ilk 2 banner alt alta gösterilir.
 * - İstatistikler sunucuyu yormamak için bellekte toplanır ve dakikada bir
 *   data/analytics/banner-stats.json dosyasına yazılır (veritabanı dosyasına dokunmaz).
 */
import fs from 'fs';
import path from 'path';
import { dbRepo, type DatabaseData } from '../db/repo';

export type BannerPlacement = 'all' | 'desktop' | 'mobile';

export interface HomeBanner {
  id: string;
  title: string;
  desktop_image_url: string;
  mobile_image_url: string;
  link_url: string;
  open_new_tab: number;
  placement: BannerPlacement;
  is_active: number;
  sort_order: number;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
  updated_at: string;
}

/** Önerilen görsel ölçüleri (admin ekranında ve storefront oranlarında kullanılır). */
export const BANNER_SIZES = {
  desktop: { width: 1920, height: 600 },
  mobile: { width: 1200, height: 450 },
};

export const MOBILE_MAX_BANNERS = 2;

function str(v: any, max = 500) {
  return String(v ?? '').trim().slice(0, max);
}

function safeLink(v: any) {
  const s = str(v, 500);
  if (!s) return '';
  if (s.startsWith('/') || /^https?:\/\//i.test(s)) return s;
  return '';
}

function dateOrNull(v: any): string | null {
  let s = str(v, 40);
  if (!s) return null;
  // Panelden gelen saat dilimsiz değer Türkiye saati kabul edilir
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(s)) s = `${s}+03:00`;
  return Number.isFinite(Date.parse(s)) ? s : null;
}

export function normalizeBanner(b: any, idx = 0): HomeBanner {
  const now = new Date().toISOString();
  const placement: BannerPlacement = b?.placement === 'desktop' || b?.placement === 'mobile' ? b.placement : 'all';
  return {
    id: str(b?.id, 80) || `bnr-${Date.now()}-${idx}`,
    title: str(b?.title, 160),
    desktop_image_url: str(b?.desktop_image_url, 1000),
    mobile_image_url: str(b?.mobile_image_url, 1000),
    link_url: safeLink(b?.link_url),
    open_new_tab: b?.open_new_tab ? 1 : 0,
    placement,
    is_active: b?.is_active === 0 || b?.is_active === false ? 0 : 1,
    sort_order: Number.isFinite(Number(b?.sort_order)) ? Number(b.sort_order) : idx,
    starts_at: dateOrNull(b?.starts_at),
    ends_at: dateOrNull(b?.ends_at),
    created_at: str(b?.created_at, 40) || now,
    updated_at: str(b?.updated_at, 40) || now,
  };
}

export function getBanners(db?: DatabaseData): HomeBanner[] {
  const source: any = db || dbRepo.read();
  return (source.home_banners || [])
    .map((b: any, i: number) => normalizeBanner(b, i))
    .sort((a: HomeBanner, b: HomeBanner) => a.sort_order - b.sort_order);
}

export function saveBanners(list: any[]): HomeBanner[] {
  const db: any = dbRepo.read();
  const now = new Date().toISOString();
  db.home_banners = (Array.isArray(list) ? list : []).map((b, i) => ({
    ...normalizeBanner(b, i),
    sort_order: i,
    updated_at: now,
  }));
  dbRepo.write(db);
  bannerIdCache = null;
  return getBanners(db);
}

/** Şu an yayında olan bannerlar (aktif + tarih aralığında + görseli olan). */
export function getLiveBanners(db?: DatabaseData, now = Date.now()) {
  return getBanners(db).filter((b) => {
    if (b.is_active !== 1) return false;
    if (!b.desktop_image_url && !b.mobile_image_url) return false;
    if (b.starts_at && Date.parse(b.starts_at) > now) return false;
    if (b.ends_at && Date.parse(b.ends_at) < now) return false;
    return true;
  });
}

// ---------------------------------------------------------------------------
// İstatistikler
// ---------------------------------------------------------------------------

interface DayStat {
  c: number; // tıklama
  v: number; // gösterim
}
interface BannerStat {
  days: Record<string, DayStat>;
  total_clicks: number;
  total_views: number;
}
interface StatsStore {
  loaded: boolean;
  dirty: boolean;
  data: Record<string, BannerStat>;
  recent: Map<string, number>;
  timer: any;
}

const STATS_FILE = path.join(process.cwd(), 'data', 'analytics', 'banner-stats.json');
const KEEP_DAYS = 400;

const g = globalThis as any;
const store: StatsStore =
  g.__bkdBannerStats || (g.__bkdBannerStats = { loaded: false, dirty: false, data: {}, recent: new Map(), timer: null });

let bannerIdCache: { at: number; ids: Set<string> } | null = null;

/** Türkiye saatine göre gün anahtarı (YYYY-MM-DD). */
export function trDayKey(ts = Date.now()) {
  return new Date(ts + 3 * 3600 * 1000).toISOString().slice(0, 10);
}

function load() {
  if (store.loaded) return;
  store.loaded = true;
  try {
    if (fs.existsSync(STATS_FILE)) {
      const raw = JSON.parse(fs.readFileSync(STATS_FILE, 'utf8'));
      if (raw && typeof raw === 'object') store.data = raw;
    }
  } catch {
    store.data = {};
  }
}

function prune() {
  const cutoff = trDayKey(Date.now() - KEEP_DAYS * 86400000);
  for (const st of Object.values(store.data)) {
    for (const k of Object.keys(st.days || {})) if (k < cutoff) delete st.days[k];
  }
  const t = Date.now();
  store.recent.forEach((exp, key) => {
    if (exp < t) store.recent.delete(key);
  });
}

export function flushBannerStats() {
  if (!store.dirty) return;
  try {
    prune();
    fs.mkdirSync(path.dirname(STATS_FILE), { recursive: true });
    const tmp = `${STATS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store.data), 'utf8');
    fs.renameSync(tmp, STATS_FILE);
    store.dirty = false;
  } catch (err) {
    console.error('[banner-stats] kaydedilemedi:', err);
  }
}

function ensureTimer() {
  if (store.timer) return;
  store.timer = setInterval(flushBannerStats, 60 * 1000);
  if (store.timer && typeof store.timer.unref === 'function') store.timer.unref();
}

function isKnownBanner(id: string) {
  const now = Date.now();
  if (!bannerIdCache || now - bannerIdCache.at > 60 * 1000) {
    try {
      bannerIdCache = { at: now, ids: new Set(getBanners().map((b) => b.id)) };
    } catch {
      bannerIdCache = { at: now, ids: new Set() };
    }
  }
  return bannerIdCache.ids.has(id);
}

const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse|monitor/i;

/**
 * Tıklama/gösterim kaydı. Aynı ziyaretçinin art arda tekrarları sayılmaz
 * (tıklama 10 sn, gösterim 30 dk içinde tekrar sayılmaz).
 */
export function recordBannerEvent(id: string, type: 'click' | 'view', visitorKey: string, userAgent: string): boolean {
  if (!id || !isKnownBanner(id)) return false;
  if (!userAgent || BOT_RE.test(userAgent)) return false;
  load();
  ensureTimer();

  const key = `${type}|${id}|${visitorKey}`;
  const now = Date.now();
  const until = store.recent.get(key);
  if (until && until > now) return false;
  store.recent.set(key, now + (type === 'click' ? 10 * 1000 : 30 * 60 * 1000));
  if (store.recent.size > 50000) prune();

  const st = store.data[id] || (store.data[id] = { days: {}, total_clicks: 0, total_views: 0 });
  const day = trDayKey(now);
  const d = st.days[day] || (st.days[day] = { c: 0, v: 0 });
  if (type === 'click') {
    d.c++;
    st.total_clicks++;
  } else {
    d.v++;
    st.total_views++;
  }
  store.dirty = true;
  return true;
}

export interface BannerStatsSummary {
  today: { clicks: number; views: number };
  yesterday: { clicks: number; views: number };
  last7: { clicks: number; views: number };
  last30: { clicks: number; views: number };
  total: { clicks: number; views: number };
  ctr_total: number;
  daily: Array<{ date: string; clicks: number; views: number }>;
}

export function getBannerStats(ids: string[]): Record<string, BannerStatsSummary> {
  load();
  const now = Date.now();
  const dayKeys = Array.from({ length: 30 }, (_, i) => trDayKey(now - i * 86400000)); // [bugün, dün, ...]
  const out: Record<string, BannerStatsSummary> = {};
  for (const id of ids) {
    const st = store.data[id] || { days: {}, total_clicks: 0, total_views: 0 };
    const sum = (n: number) => {
      let c = 0;
      let v = 0;
      for (let i = 0; i < n; i++) {
        const d = st.days[dayKeys[i]];
        if (d) {
          c += d.c;
          v += d.v;
        }
      }
      return { clicks: c, views: v };
    };
    const y = st.days[dayKeys[1]];
    out[id] = {
      today: sum(1),
      yesterday: { clicks: y?.c || 0, views: y?.v || 0 },
      last7: sum(7),
      last30: sum(30),
      total: { clicks: st.total_clicks, views: st.total_views },
      ctr_total: st.total_views > 0 ? Number(((st.total_clicks / st.total_views) * 100).toFixed(2)) : 0,
      daily: dayKeys
        .slice(0, 14)
        .reverse()
        .map((k) => ({ date: k, clicks: st.days[k]?.c || 0, views: st.days[k]?.v || 0 })),
    };
  }
  return out;
}
