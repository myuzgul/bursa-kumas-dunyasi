/**
 * Canlı Sepet İstatistikleri — hafif, bellek içi analiz motoru
 *
 * Sunucuyu yormamak için:
 *  - Mağazadan gelen olaylar yalnızca bellekteki sayaçları günceller (ana veritabanı dosyasına dokunmaz).
 *  - Bellekteki veriler 2 dakikada bir, yalnızca değişiklik varsa, küçük ayrı bir dosyaya yazılır:
 *    data/analytics/live-stats.json
 *  - Eski günler ve eski sepet kayıtları otomatik budanır.
 *  - Sepet hatırlatma e-postaları 5 dakikada bir arka planda kontrol edilir.
 *
 * Not: PM2 tek süreç (fork) modunda çalıştığı varsayılır. Cluster modunda her süreç kendi sayacını tutar.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { sendMail, getMailerStatus } from './mailer';

// ---------------------------------------------------------------------------
// Tipler
// ---------------------------------------------------------------------------

export interface CartLine {
  k: string; // ürün anahtarı (sku / ürün id)
  id: string; // ürün id
  vid?: string; // varyant id
  n: string; // ürün adı
  vt?: string; // varyant başlığı
  m: number; // metre
  pr: number; // birim fiyat
  img?: string;
}

export interface ReminderLog {
  ch: 'email' | 'whatsapp' | 'phone';
  at: string;
  by: 'auto' | 'admin';
  ok: boolean;
  err?: string;
}

export interface CartRecord {
  v: string; // ziyaretçi id
  first_seen: string;
  updated_at: string;
  last_seen: string;
  items: CartLine[];
  value: number;
  stage: 'cart' | 'checkout';
  status: 'open' | 'ordered' | 'recovered' | 'emptied';
  city?: string;
  device?: string;
  source?: string;
  email?: string;
  phone?: string;
  name?: string;
  consent?: boolean;
  member?: boolean;
  reminders: ReminderLog[];
  order_number?: string;
  order_total?: number;
  ordered_at?: string;
  note?: string;
}

interface DayAgg {
  visitors: number;
  new_visitors: number;
  returning_visitors: number;
  pageviews: number;
  product_views: number;
  viewers: number;
  cart_sessions: number;
  checkout_sessions: number;
  add_events: number;
  contacts: number;
  reminders_sent: number;
  recovered_orders: number;
  recovered_revenue: number;
  tracked_orders: number;
  form_sessions?: number; // ödeme formunu eksiksiz dolduran
  submit_sessions?: number; // "Siparişi Tamamla"ya basan
  submit_errors?: number; // sipariş verilirken çıkan hata / eksik alan uyarısı
  error_reasons?: Record<string, number>;
  submit_methods?: Record<string, number>;
  views_by: Record<string, number>;
  adds_by: Record<string, number>;
  removes_by: Record<string, number>;
  cart_cities: Record<string, number>;
  sources: Record<string, number>;
  devices: Record<string, number>;
  hours: number[];
  searches: Record<string, number>;
  zero_searches: Record<string, number>;
  landings: Record<string, number>;
}

interface DaySets {
  v: string[];
  vw: string[];
  c: string[];
  co: string[];
  f?: string[];
  s?: string[];
  nr?: string[];
}

type DaySetLive = { v: Set<string>; vw: Set<string>; c: Set<string>; co: Set<string>; f: Set<string>; s: Set<string>; nr: Set<string> };

export interface LiveSettings {
  auto_email_enabled: boolean;
  first_delay_min: number;
  second_enabled: boolean;
  second_delay_hours: number;
  min_cart_value: number;
  coupon_code: string;
  email_subject: string;
  email_intro: string;
  whatsapp_template: string;
}

interface StoreFile {
  version: 1;
  days: Record<string, DayAgg>;
  sets: Record<string, DaySets>;
  carts: Record<string, CartRecord>;
  products: Record<string, { n: string; img?: string }>;
  settings: LiveSettings;
}

interface Visitor {
  v: string;
  first_seen: number;
  last_seen: number;
  path: string;
  device: string;
  source: string;
  ip?: string;
  city?: string;
  pages: number;
  events: number[]; // hız sınırı için son olay zamanları
}

const DEFAULT_SETTINGS: LiveSettings = {
  auto_email_enabled: false,
  first_delay_min: 60,
  second_enabled: true,
  second_delay_hours: 24,
  min_cart_value: 0,
  coupon_code: '',
  email_subject: 'Sepetinizdeki kumaşlar sizi bekliyor',
  email_intro:
    'Merhaba {ad},\n\nSepetinize eklediğiniz kumaşları sizin için sakladık. Stoklar sınırlı olduğu için siparişinizi tamamlamanızı öneririz.',
  whatsapp_template:
    'Merhaba {ad}, Bursa Kumaş Dünyası’ndan yazıyoruz. Sepetinizde {urunler} kaldı (toplam {tutar}). Siparişinizi tamamlamak için: {link}{kupon} Yardımcı olabileceğimiz bir şey var mı?',
};

const LIVE_WINDOW_MS = 5 * 60 * 1000;
const ABANDON_AFTER_MS = 30 * 60 * 1000;
const DAY_RETENTION = 120;
const CART_RETENTION_DAYS = 45;
const FLUSH_MS = 2 * 60 * 1000;
const REMINDER_TICK_MS = 5 * 60 * 1000;

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------

const TR_OFFSET_MS = 3 * 60 * 60 * 1000; // Türkiye UTC+3 (yaz saati yok)

export function trDayKey(ts: number = Date.now()): string {
  return new Date(ts + TR_OFFSET_MS).toISOString().slice(0, 10);
}
function trHour(ts: number = Date.now()): number {
  return new Date(ts + TR_OFFSET_MS).getUTCHours();
}

const clip = (v: any, max: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const num = (v: any) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const r2 = (n: number) => Math.round(n * 100) / 100;

function inc(map: Record<string, number>, key: string, by = 1) {
  if (!key) return;
  map[key] = (map[key] || 0) + by;
}

/** Büyük sayaç haritalarını sınırlı tutar (en büyük N anahtar kalır). */
function capMap(map: Record<string, number>, max: number) {
  const keys = Object.keys(map);
  if (keys.length <= max) return;
  keys
    .sort((a, b) => map[b] - map[a])
    .slice(max)
    .forEach((k) => delete map[k]);
}

function emptyDay(): DayAgg {
  return {
    visitors: 0,
    new_visitors: 0,
    returning_visitors: 0,
    pageviews: 0,
    product_views: 0,
    viewers: 0,
    cart_sessions: 0,
    checkout_sessions: 0,
    add_events: 0,
    contacts: 0,
    reminders_sent: 0,
    recovered_orders: 0,
    recovered_revenue: 0,
    tracked_orders: 0,
    form_sessions: 0,
    submit_sessions: 0,
    submit_errors: 0,
    error_reasons: {},
    submit_methods: {},
    views_by: {},
    adds_by: {},
    removes_by: {},
    cart_cities: {},
    sources: {},
    devices: {},
    hours: new Array(24).fill(0),
    searches: {},
    zero_searches: {},
    landings: {},
  };
}

export function normalizeCity(raw: any): string {
  const s = clip(raw, 40);
  if (!s) return '';
  return s.toLocaleLowerCase('tr-TR').replace(/(^|\s)\S/g, (c) => c.toLocaleUpperCase('tr-TR'));
}

// Plaka kodu sırasıyla il adları (TR01 = Adana … TR81 = Düzce)
const PROVINCES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Amasya', 'Ankara', 'Antalya', 'Artvin', 'Aydın',
  'Balıkesir', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı',
  'Çorum', 'Denizli', 'Diyarbakır', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep',
  'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay', 'Isparta', 'Mersin', 'İstanbul', 'İzmir', 'Kars',
  'Kastamonu', 'Kayseri', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa',
  'Kahramanmaraş', 'Mardin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Rize', 'Sakarya',
  'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Şanlıurfa',
  'Uşak', 'Van', 'Yozgat', 'Zonguldak', 'Aksaray', 'Bayburt', 'Karaman', 'Kırıkkale', 'Batman',
  'Şırnak', 'Bartın', 'Ardahan', 'Iğdır', 'Yalova', 'Karabük', 'Kilis', 'Osmaniye', 'Düzce',
];

/** Sipariş adresinden il adını çıkarır (aktarılan eski siparişlerde il "TR34" gibi kodla tutulur). */
export function provinceFromAddress(addr: any): string {
  if (!addr || typeof addr !== 'object') return '';
  for (const v of [addr.district, addr.state, addr.city]) {
    const m = String(v || '').trim().match(/^TR-?(\d{2})$/i);
    if (m) {
      const idx = Number(m[1]) - 1;
      if (PROVINCES[idx]) return PROVINCES[idx];
    }
  }
  const city = normalizeCity(addr.city);
  if (!city) return '';
  const hit = PROVINCES.find((p) => p.toLocaleLowerCase('tr-TR') === city.toLocaleLowerCase('tr-TR'));
  return hit || city;
}

function detectDevice(ua: string): string {
  if (/iPad|Tablet/i.test(ua)) return 'Tablet';
  if (/Mobi|Android|iPhone/i.test(ua)) return 'Mobil';
  return 'Masaüstü';
}

export function isBot(ua: string): boolean {
  return !ua || /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse|monitor/i.test(ua);
}

function detectSource(referrer: string, utm: string, ownHost: string): string {
  const u = utm.toLowerCase();
  const map: [RegExp, string][] = [
    [/google/, 'Google'],
    [/insta/, 'Instagram'],
    [/facebook|fb\b|^fb/, 'Facebook'],
    [/whatsapp|wa\b/, 'WhatsApp'],
    [/tiktok/, 'TikTok'],
    [/youtube|youtu\.be/, 'YouTube'],
    [/pinterest/, 'Pinterest'],
    [/bing/, 'Bing'],
    [/yandex/, 'Yandex'],
    [/t\.co|twitter|x\.com/, 'X (Twitter)'],
    [/mail|e-?posta|newsletter|bulten/, 'E-posta'],
  ];
  if (u) {
    for (const [re, name] of map) if (re.test(u)) return name;
    return clip(utm, 30);
  }
  if (!referrer) return 'Doğrudan';
  let host = '';
  try {
    host = new URL(referrer).hostname.replace(/^www\./, '');
  } catch {
    return 'Doğrudan';
  }
  if (!host || (ownHost && host === ownHost.replace(/^www\./, ''))) return 'Doğrudan';
  for (const [re, name] of map) if (re.test(host)) return name;
  return host.slice(0, 40);
}

// ---------------------------------------------------------------------------
// Depo (bellek + dosya)
// ---------------------------------------------------------------------------

const DATA_DIR = path.join(process.cwd(), 'data', 'analytics');
const DATA_FILE = path.join(DATA_DIR, 'live-stats.json');

interface Runtime {
  loaded: boolean;
  dirty: boolean;
  file: StoreFile;
  visitors: Map<string, Visitor>;
  sets: Map<string, DaySetLive>;
  ipCity: Map<string, string>;
  timersStarted: boolean;
  reminderRunning: boolean;
  ordersCache?: { at: number; orders: any[] };
}

const g = globalThis as any;
function rt(): Runtime {
  if (!g.__bkdLiveStats) {
    g.__bkdLiveStats = {
      loaded: false,
      dirty: false,
      file: { version: 1, days: {}, sets: {}, carts: {}, products: {}, settings: { ...DEFAULT_SETTINGS } },
      visitors: new Map(),
      sets: new Map(),
      ipCity: new Map(),
      timersStarted: false,
      reminderRunning: false,
    } as Runtime;
  }
  return g.__bkdLiveStats as Runtime;
}

function load(): Runtime {
  const r = rt();
  if (r.loaded) return r;
  r.loaded = true;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
      if (parsed && parsed.version === 1) {
        r.file = {
          version: 1,
          days: parsed.days || {},
          sets: parsed.sets || {},
          carts: parsed.carts || {},
          products: parsed.products || {},
          settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
        };
        for (const [day, s] of Object.entries(r.file.sets)) {
          r.sets.set(day, {
            v: new Set(s.v || []),
            vw: new Set(s.vw || []),
            c: new Set(s.c || []),
            co: new Set(s.co || []),
            f: new Set(s.f || []),
            s: new Set(s.s || []),
            nr: new Set(s.nr || []),
          });
        }
      }
    }
  } catch (err) {
    console.error('[liveStats] veri dosyası okunamadı, boş başlatılıyor:', err);
  }
  startTimers();
  return r;
}

export function flushLiveStats(): void {
  const r = rt();
  if (!r.loaded || !r.dirty) return;
  try {
    prune();
    // Yalnızca bugünün ve dünün tekil ziyaretçi kümeleri saklanır
    const today = trDayKey();
    const yesterday = trDayKey(Date.now() - 86400000);
    const sets: Record<string, DaySets> = {};
    for (const [day, s] of Array.from(r.sets.entries())) {
      if (day === today || day === yesterday) {
        sets[day] = {
          v: Array.from(s.v),
          vw: Array.from(s.vw),
          c: Array.from(s.c),
          co: Array.from(s.co),
          f: Array.from(s.f),
          s: Array.from(s.s),
          nr: Array.from(s.nr),
        };
      } else {
        r.sets.delete(day);
      }
    }
    r.file.sets = sets;
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(r.file), 'utf-8');
    fs.renameSync(tmp, DATA_FILE);
    r.dirty = false;
  } catch (err) {
    console.error('[liveStats] veri dosyası yazılamadı:', err);
  }
}

function startTimers() {
  const r = rt();
  if (r.timersStarted) return;
  r.timersStarted = true;
  const flushTimer = setInterval(flushLiveStats, FLUSH_MS);
  const reminderTimer = setInterval(() => {
    runReminderTick().catch((e) => console.error('[liveStats] hatırlatma hatası:', e));
  }, REMINDER_TICK_MS);
  (flushTimer as any).unref?.();
  (reminderTimer as any).unref?.();
  const onExit = () => {
    try {
      flushLiveStats();
    } catch {
      // ignore
    }
  };
  process.once('SIGINT', () => {
    onExit();
    process.exit(0);
  });
  process.once('SIGTERM', () => {
    onExit();
    process.exit(0);
  });
  process.once('beforeExit', onExit);
}

function prune() {
  const r = rt();
  const days = Object.keys(r.file.days).sort();
  while (days.length > DAY_RETENTION) delete r.file.days[days.shift() as string];
  const cutoff = Date.now() - CART_RETENTION_DAYS * 86400000;
  for (const [k, c] of Object.entries(r.file.carts)) {
    if (new Date(c.updated_at).getTime() < cutoff) delete r.file.carts[k];
  }
  const pkeys = Object.keys(r.file.products);
  if (pkeys.length > 3000) pkeys.slice(0, pkeys.length - 3000).forEach((k) => delete r.file.products[k]);
  // Bellekteki eski ziyaretçiler
  const liveCut = Date.now() - 30 * 60 * 1000;
  for (const [k, v] of Array.from(r.visitors.entries())) if (v.last_seen < liveCut) r.visitors.delete(k);
}

function day(key: string = trDayKey()): DayAgg {
  const r = rt();
  if (!r.file.days[key]) r.file.days[key] = emptyDay();
  return r.file.days[key];
}

function daySet(key: string = trDayKey()) {
  const r = rt();
  let s = r.sets.get(key);
  if (!s) {
    s = { v: new Set(), vw: new Set(), c: new Set(), co: new Set(), f: new Set(), s: new Set(), nr: new Set() };
    r.sets.set(key, s);
  }
  return s;
}

// ---------------------------------------------------------------------------
// Olay alımı
// ---------------------------------------------------------------------------

export interface TrackContext {
  ua: string;
  ip: string;
  host: string;
  isMember: boolean;
}

function isPrivateIp(ip: string) {
  return !ip || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1|fc|fd|localhost)/i.test(ip);
}

/** IPINFO_TOKEN tanımlıysa, sepeti dolu ziyaretçinin şehrini (yalnızca bir kez) IP'den tahmin eder. */
function lookupCityByIp(visitor: Visitor, cart: CartRecord | undefined) {
  const token = process.env.IPINFO_TOKEN;
  if (!token || !visitor.ip || isPrivateIp(visitor.ip)) return;
  const r = rt();
  const cached = r.ipCity.get(visitor.ip);
  if (cached !== undefined) {
    if (cached) {
      visitor.city = visitor.city || cached;
      if (cart && !cart.city) cart.city = cached;
    }
    return;
  }
  r.ipCity.set(visitor.ip, ''); // eşzamanlı tekrar sorguyu engelle
  if (r.ipCity.size > 5000) r.ipCity.clear();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  fetch(`https://ipinfo.io/${encodeURIComponent(visitor.ip)}/json?token=${encodeURIComponent(token)}`, {
    signal: controller.signal,
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data: any) => {
      const city = data && data.country === 'TR' ? normalizeCity(data.region || data.city || '') : '';
      r.ipCity.set(visitor.ip as string, city);
      if (city) {
        visitor.city = visitor.city || city;
        const c = r.file.carts[visitor.v];
        if (c && !c.city) {
          c.city = city;
          r.dirty = true;
        }
      }
    })
    .catch(() => {})
    .finally(() => clearTimeout(timer));
}

export function ingestEvents(rawVisitorId: any, rawEvents: any, ctx: TrackContext): void {
  const vId = clip(rawVisitorId, 40).replace(/[^a-zA-Z0-9_-]/g, '');
  if (vId.length < 8 || !Array.isArray(rawEvents) || isBot(ctx.ua)) return;
  const r = load();
  const now = Date.now();
  const today = trDayKey(now);
  const d = day(today);
  const ds = daySet(today);

  let visitor = r.visitors.get(vId);
  if (!visitor) {
    visitor = {
      v: vId,
      first_seen: now,
      last_seen: now,
      path: '/',
      device: detectDevice(ctx.ua),
      source: 'Doğrudan',
      ip: ctx.ip,
      pages: 0,
      events: [],
    };
    r.visitors.set(vId, visitor);
  }
  // Hız sınırı: dakikada en fazla 40 paket
  visitor.events = visitor.events.filter((t) => now - t < 60000);
  if (visitor.events.length >= 40) return;
  visitor.events.push(now);
  visitor.last_seen = now;
  visitor.ip = ctx.ip || visitor.ip;

  // Günün ilk teması
  if (!ds.v.has(vId)) {
    ds.v.add(vId);
    d.visitors++;
    d.devices[visitor.device] = (d.devices[visitor.device] || 0) + 1;
  }

  const cart = r.file.carts[vId];
  if (cart) cart.last_seen = new Date(now).toISOString();

  for (const ev of rawEvents.slice(0, 20)) {
    if (!ev || typeof ev !== 'object') continue;
    const t = String(ev.t || '');

    if (t === 'pv') {
      const p = clip(ev.p, 120) || '/';
      visitor.path = p;
      visitor.pages++;
      d.pageviews++;
      d.hours[trHour(now)]++;
      if (ev.first) {
        // Oturumun ilk sayfası: kaynak + giriş sayfası + yeni/geri dönen
        visitor.source = detectSource(clip(ev.r, 300), clip(ev.utm, 60), ctx.host);
        inc(d.sources, visitor.source);
        inc(d.landings, p.split('?')[0]);
        capMap(d.landings, 60);
        capMap(d.sources, 40);
        // Yeni / geri dönen: ziyaretçi başına günde bir kez sayılır (her oturumda değil)
        if (!ds.nr.has(vId)) {
          ds.nr.add(vId);
          const fs0 = num(ev.fs);
          if (fs0 && trDayKey(fs0) !== today) d.returning_visitors++;
          else d.new_visitors++;
        }
      }
    } else if (t === 'hb') {
      if (ev.p) visitor.path = clip(ev.p, 120);
    } else if (t === 'view') {
      const k = clip(ev.k, 80);
      if (!k) continue;
      d.product_views++;
      inc(d.views_by, k);
      capMap(d.views_by, 400);
      if (!ds.vw.has(vId)) {
        ds.vw.add(vId);
        d.viewers++;
      }
      rememberProduct(k, ev.n, ev.img);
    } else if (t === 'cart') {
      handleCartSnapshot(vId, visitor, ev, ctx, d, ds, now);
    } else if (t === 'checkout') {
      const c = r.file.carts[vId];
      if (c && c.items.length) {
        c.stage = 'checkout';
        c.updated_at = new Date(now).toISOString();
      }
      if (!ds.co.has(vId)) {
        ds.co.add(vId);
        d.checkout_sessions++;
      }
    } else if (t === 'cof') {
      // Ödeme formu eksiksiz dolduruldu
      if (!ds.f.has(vId)) {
        ds.f.add(vId);
        d.form_sessions = (d.form_sessions || 0) + 1;
      }
    } else if (t === 'cos') {
      // "Siparişi Tamamla"ya basıldı
      if (!ds.s.has(vId)) {
        ds.s.add(vId);
        d.submit_sessions = (d.submit_sessions || 0) + 1;
        const pm = clip(ev.pm, 30).replace(/[^a-z_]/g, '') || 'bilinmiyor';
        if (!d.submit_methods) d.submit_methods = {};
        inc(d.submit_methods, pm);
        capMap(d.submit_methods, 10);
      }
    } else if (t === 'coe') {
      // Sipariş verilirken çıkan hata veya eksik alan uyarısı (sipariş numaraları gizlenir)
      const m = clip(ev.m, 90).replace(/#?\d{3,}/g, '#').trim();
      if (!m) continue;
      d.submit_errors = (d.submit_errors || 0) + 1;
      if (!d.error_reasons) d.error_reasons = {};
      inc(d.error_reasons, m);
      capMap(d.error_reasons, 60);
    } else if (t === 'city') {
      const city = normalizeCity(ev.c);
      if (!city) continue;
      const hadCity = visitor.city;
      visitor.city = city;
      const c = r.file.carts[vId];
      if (c) {
        if (c.city !== city && c.items.length) {
          if (c.city && d.cart_cities[c.city]) d.cart_cities[c.city] = Math.max(0, d.cart_cities[c.city] - 1);
          inc(d.cart_cities, city);
        }
        c.city = city;
      } else if (!hadCity) {
        // sepet yoksa şehir yalnızca ziyaretçide tutulur
      }
    } else if (t === 'contact') {
      const c = r.file.carts[vId];
      if (!c) continue;
      const consent = !!ev.consent;
      if (consent) {
        const email = clip(ev.em, 120).toLowerCase();
        const phone = clip(ev.ph, 30).replace(/[^\d+]/g, '');
        if (email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) c.email = email;
        if (phone.replace(/\D/g, '').length >= 10) c.phone = phone;
        if (ev.nm) c.name = clip(ev.nm, 80);
        if (!c.consent && (c.email || c.phone)) d.contacts++;
        c.consent = true;
      } else {
        // İzin geri alındı → iletişim bilgisi silinir
        c.consent = false;
        delete c.email;
        delete c.phone;
      }
    }
  }
  r.dirty = true;
}

function rememberProduct(k: string, name: any, img: any) {
  const r = rt();
  const n = clip(name, 120);
  if (!n) return;
  const prev = r.file.products[k];
  if (!prev || prev.n !== n || (img && !prev.img)) {
    r.file.products[k] = { n, img: clip(img, 300) || prev?.img };
  }
}

function handleCartSnapshot(
  vId: string,
  visitor: Visitor,
  ev: any,
  ctx: TrackContext,
  d: DayAgg,
  ds: { c: Set<string> },
  now: number
) {
  const r = rt();
  const items: CartLine[] = (Array.isArray(ev.items) ? ev.items : []).slice(0, 30).map((i: any) => ({
    k: clip(i.k || i.id, 80),
    id: clip(i.id, 60),
    vid: i.vid ? clip(i.vid, 60) : undefined,
    n: clip(i.n, 120),
    vt: i.vt ? clip(i.vt, 80) : undefined,
    m: Math.max(0, r2(num(i.m))),
    pr: Math.max(0, r2(num(i.pr))),
    img: i.img ? clip(i.img, 300) : undefined,
  })).filter((i: CartLine) => i.k && i.m > 0);

  const nowIso = new Date(now).toISOString();
  let cart = r.file.carts[vId];
  const prevItems = cart ? cart.items : [];

  // Ekleme / çıkarma farkları
  const prevMap = new Map(prevItems.map((i) => [`${i.k}|${i.vid || ''}`, i]));
  const nextMap = new Map(items.map((i) => [`${i.k}|${i.vid || ''}`, i]));
  for (const [key, it] of Array.from(nextMap.entries())) {
    const before = prevMap.get(key);
    if (!before || it.m > before.m) {
      d.add_events++;
      inc(d.adds_by, it.k);
      rememberProduct(it.k, it.n, it.img);
    }
  }
  for (const [key, it] of Array.from(prevMap.entries())) {
    if (!nextMap.has(key)) inc(d.removes_by, it.k);
  }
  capMap(d.adds_by, 400);
  capMap(d.removes_by, 400);

  if (items.length === 0) {
    if (cart && cart.status === 'open') {
      cart.items = [];
      cart.value = 0;
      cart.status = 'emptied';
      cart.updated_at = nowIso;
    }
    return;
  }

  if (!cart || cart.status !== 'open') {
    // Yeni sepet (önceki sipariş verildiyse yenisi açılır, iletişim izni korunur)
    const prev = cart;
    cart = {
      v: vId,
      first_seen: nowIso,
      updated_at: nowIso,
      last_seen: nowIso,
      items: [],
      value: 0,
      stage: 'cart',
      status: 'open',
      city: prev?.city || visitor.city,
      device: visitor.device,
      source: visitor.source,
      email: prev?.consent ? prev.email : undefined,
      phone: prev?.consent ? prev.phone : undefined,
      name: prev?.consent ? prev.name : undefined,
      consent: prev?.consent || false,
      member: ctx.isMember,
      reminders: [],
    };
    r.file.carts[vId] = cart;
  }
  cart.items = items;
  cart.value = r2(items.reduce((a, i) => a + i.m * i.pr, 0));
  cart.updated_at = nowIso;
  cart.last_seen = nowIso;
  cart.member = cart.member || ctx.isMember;
  if (ev.st === 'checkout') cart.stage = 'checkout';

  if (!ds.c.has(vId)) {
    ds.c.add(vId);
    d.cart_sessions++;
    if (cart.city) inc(d.cart_cities, cart.city);
  }
  if (!cart.city) lookupCityByIp(visitor, cart);
}

// ---------------------------------------------------------------------------
// Arama ve sipariş kancaları (sunucu içinden çağrılır)
// ---------------------------------------------------------------------------

export function recordSearch(term: string, resultCount: number): void {
  const q = clip(term, 60).toLocaleLowerCase('tr-TR');
  if (q.length < 2) return;
  try {
    const r = load();
    const d = day();
    inc(d.searches, q);
    capMap(d.searches, 300);
    if (resultCount === 0) {
      inc(d.zero_searches, q);
      capMap(d.zero_searches, 200);
    }
    r.dirty = true;
  } catch {
    // istatistik hatası siteyi etkilemez
  }
}

export function onOrderCreated(order: any, visitorId?: string | null): void {
  try {
    const r = load();
    const email = String(order?.customer_email || '').toLowerCase();
    const phoneDigits = String(order?.customer_phone || '').replace(/\D/g, '').slice(-10);
    const d = day();
    d.tracked_orders++;
    const vId = clip(visitorId, 40);
    const candidates: CartRecord[] = [];
    if (vId && r.file.carts[vId]) candidates.push(r.file.carts[vId]);
    for (const c of Object.values(r.file.carts)) {
      if (c.status !== 'open' || candidates.includes(c)) continue;
      if (email && c.email === email) candidates.push(c);
      else if (phoneDigits.length === 10 && c.phone && c.phone.replace(/\D/g, '').slice(-10) === phoneDigits) candidates.push(c);
    }
    for (const c of candidates) {
      if (c.status !== 'open') continue;
      const reminded = c.reminders.some((x) => x.ok);
      c.status = reminded ? 'recovered' : 'ordered';
      c.order_number = order?.order_number;
      c.order_total = num(order?.grand_total);
      c.ordered_at = new Date().toISOString();
      if (reminded) {
        d.recovered_orders++;
        d.recovered_revenue = r2(d.recovered_revenue + num(order?.grand_total));
      }
    }
    r.dirty = true;
  } catch {
    // istatistik hatası siparişi etkilemez
  }
}

// ---------------------------------------------------------------------------
// Sepeti geri yükleme bağlantısı (imzalı) ve abonelikten çıkma
// ---------------------------------------------------------------------------

function secret(): string {
  return process.env.JWT_SECRET || 'bkd-live-stats';
}

export function cartToken(vId: string): string {
  const sig = crypto.createHmac('sha256', secret()).update(`cart:${vId}`).digest('base64url').slice(0, 22);
  return `${vId}.${sig}`;
}

export function verifyCartToken(token: string): string | null {
  const [vId, sig] = String(token || '').split('.');
  if (!vId || !sig) return null;
  const expected = cartToken(vId).split('.')[1];
  try {
    if (sig.length !== expected.length) return null;
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? vId : null;
  } catch {
    return null;
  }
}

export function siteUrl(): string {
  return (process.env.SITE_URL || 'http://92.112.181.21').replace(/\/+$/, '');
}

export function getCartForRestore(token: string): CartLine[] | null {
  const vId = verifyCartToken(token);
  if (!vId) return null;
  const r = load();
  const c = r.file.carts[vId];
  return c && c.items.length ? c.items : null;
}

export function unsubscribeByToken(token: string): boolean {
  const vId = verifyCartToken(token);
  if (!vId) return false;
  const r = load();
  const c = r.file.carts[vId];
  if (!c) return false;
  c.consent = false;
  delete c.email;
  delete c.phone;
  r.dirty = true;
  flushLiveStats();
  return true;
}

// ---------------------------------------------------------------------------
// Hatırlatma mesajları
// ---------------------------------------------------------------------------

const tl = (n: number) =>
  new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', minimumFractionDigits: 2 }).format(n);

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
}

function firstName(c: CartRecord) {
  return (c.name || '').split(' ')[0] || 'Değerli Müşterimiz';
}

export function buildWhatsappMessage(c: CartRecord, settings: LiveSettings = load().file.settings): string {
  const products = c.items
    .slice(0, 3)
    .map((i) => `${i.n} (${i.m} m)`)
    .join(', ') + (c.items.length > 3 ? ` ve ${c.items.length - 3} ürün daha` : '');
  const coupon = settings.coupon_code ? ` Size özel indirim kodu: ${settings.coupon_code}.` : '';
  return settings.whatsapp_template
    .replace(/\{ad\}/g, firstName(c))
    .replace(/\{urunler\}/g, products)
    .replace(/\{tutar\}/g, tl(c.value))
    .replace(/\{link\}/g, `${siteUrl()}/?sepet=${cartToken(c.v)}`)
    .replace(/\{kupon\}/g, coupon);
}

export function whatsappUrl(c: CartRecord): string | null {
  if (!c.phone) return null;
  let digits = c.phone.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = digits.slice(1);
  if (digits.length === 10) digits = `90${digits}`;
  if (digits.length < 11) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(buildWhatsappMessage(c))}`;
}

function buildReminderEmail(c: CartRecord, settings: LiveSettings, isSecond: boolean) {
  const link = `${siteUrl()}/?sepet=${cartToken(c.v)}`;
  const unsub = `${siteUrl()}/api/t/unsubscribe?c=${cartToken(c.v)}`;
  const intro = settings.email_intro.replace(/\{ad\}/g, firstName(c));
  const subject = isSecond ? `Son hatırlatma: ${settings.email_subject}` : settings.email_subject;
  const rows = c.items
    .map(
      (i) => `<tr>
        <td style="padding:8px 0;width:64px">${i.img ? `<img src="${esc(i.img.startsWith('http') ? i.img : siteUrl() + i.img)}" width="56" height="64" style="object-fit:cover;border-radius:8px;display:block" alt="">` : ''}</td>
        <td style="padding:8px 10px;font-size:14px;color:#0f172a"><strong>${esc(i.n)}</strong>${i.vt ? `<br><span style="color:#64748b;font-size:12px">${esc(i.vt)}</span>` : ''}<br><span style="color:#64748b;font-size:12px">${i.m} metre</span></td>
        <td style="padding:8px 0;font-size:14px;text-align:right;white-space:nowrap;color:#0f172a">${tl(i.m * i.pr)}</td>
      </tr>`
    )
    .join('');
  const couponHtml = settings.coupon_code
    ? `<div style="margin:16px 0;padding:12px;border:2px dashed #e11d48;border-radius:10px;text-align:center;font-size:14px;color:#9f1239">Size özel indirim kodu: <strong style="font-size:18px;letter-spacing:1px">${esc(settings.coupon_code)}</strong></div>`
    : '';
  const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="background:#ffffff;border-radius:14px;padding:24px;border:1px solid #e2e8f0">
      <div style="font-size:20px;font-weight:900;color:#1e3a8a;margin-bottom:16px">BURSA KUMAŞ DÜNYASI</div>
      <div style="font-size:14px;color:#334155;line-height:1.6;white-space:pre-line">${esc(intro)}</div>
      <table style="width:100%;border-collapse:collapse;margin-top:16px;border-top:1px solid #e2e8f0">${rows}</table>
      <div style="text-align:right;font-size:15px;font-weight:bold;color:#0f172a;border-top:1px solid #e2e8f0;padding-top:10px">Toplam: ${tl(c.value)}</div>
      ${couponHtml}
      <div style="text-align:center;margin:24px 0 8px">
        <a href="${link}" style="display:inline-block;background:#1e3a8a;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:10px;font-size:15px">Sepetime Dön ve Siparişi Tamamla</a>
      </div>
    </div>
    <div style="text-align:center;font-size:11px;color:#94a3b8;margin-top:14px;line-height:1.6">
      Bu e-postayı, ödeme sayfasında sepet hatırlatmalarına izin verdiğiniz için aldınız.<br>
      <a href="${unsub}" style="color:#94a3b8">Bu hatırlatmaları bir daha almak istemiyorum</a>
    </div>
  </div></body></html>`;
  const text = `${intro}\n\n${c.items.map((i) => `- ${i.n} ${i.vt ? `(${i.vt}) ` : ''}${i.m} m: ${tl(i.m * i.pr)}`).join('\n')}\nToplam: ${tl(c.value)}\n${settings.coupon_code ? `\nSize özel indirim kodu: ${settings.coupon_code}\n` : ''}\nSepetinize dönmek için: ${link}\n\nHatırlatmaları durdurmak için: ${unsub}`;
  return { subject, html, text };
}

export async function sendCartReminderEmail(vId: string, by: 'auto' | 'admin'): Promise<{ ok: boolean; error?: string }> {
  const r = load();
  const c = r.file.carts[vId];
  if (!c) return { ok: false, error: 'Sepet bulunamadı.' };
  if (!c.consent || !c.email) return { ok: false, error: 'Bu müşterinin e-posta izni yok.' };
  if (c.status !== 'open' || !c.items.length) return { ok: false, error: 'Bu sepet artık açık değil.' };
  const emailCount = c.reminders.filter((x) => x.ch === 'email' && x.ok).length;
  const mail = buildReminderEmail(c, r.file.settings, emailCount >= 1);
  const res = await sendMail({ to: c.email, toName: c.name, ...mail });
  c.reminders.push({ ch: 'email', at: new Date().toISOString(), by, ok: res.ok, err: res.error });
  if (res.ok) day().reminders_sent++;
  r.dirty = true;
  return res;
}

export function logManualContact(vId: string, ch: 'whatsapp' | 'phone'): boolean {
  const r = load();
  const c = r.file.carts[vId];
  if (!c) return false;
  c.reminders.push({ ch, at: new Date().toISOString(), by: 'admin', ok: true });
  day().reminders_sent++;
  r.dirty = true;
  return true;
}

async function runReminderTick() {
  const r = load();
  const s = r.file.settings;
  if (!s.auto_email_enabled || r.reminderRunning || !getMailerStatus().configured) return;
  r.reminderRunning = true;
  try {
    const now = Date.now();
    let sent = 0;
    for (const c of Object.values(r.file.carts)) {
      if (sent >= 20) break; // tur başına en fazla 20 e-posta
      if (c.status !== 'open' || !c.items.length || !c.consent || !c.email) continue;
      if (c.value < s.min_cart_value) continue;
      const idle = now - new Date(c.updated_at).getTime();
      if (idle > 7 * 86400000) continue;
      const autoMails = c.reminders.filter((x) => x.ch === 'email' && x.by === 'auto');
      const okMails = c.reminders.filter((x) => x.ch === 'email' && x.ok);
      if (autoMails.length >= 3) continue; // başarısız denemeler dahil sınır
      if (okMails.length === 0 && idle >= s.first_delay_min * 60000) {
        await sendCartReminderEmail(c.v, 'auto');
        sent++;
      } else if (
        okMails.length === 1 &&
        s.second_enabled &&
        idle >= s.second_delay_hours * 3600000 &&
        now - new Date(okMails[0].at).getTime() >= 6 * 3600000
      ) {
        await sendCartReminderEmail(c.v, 'auto');
        sent++;
      }
    }
  } finally {
    r.reminderRunning = false;
  }
}

// ---------------------------------------------------------------------------
// Ayarlar
// ---------------------------------------------------------------------------

export function getLiveSettings(): LiveSettings {
  return { ...load().file.settings };
}

export function updateLiveSettings(input: Partial<LiveSettings>): LiveSettings {
  const r = load();
  const s = r.file.settings;
  if (input.auto_email_enabled !== undefined) s.auto_email_enabled = !!input.auto_email_enabled;
  if (input.first_delay_min !== undefined) s.first_delay_min = Math.min(1440, Math.max(15, Math.floor(num(input.first_delay_min)) || 60));
  if (input.second_enabled !== undefined) s.second_enabled = !!input.second_enabled;
  if (input.second_delay_hours !== undefined) s.second_delay_hours = Math.min(168, Math.max(6, Math.floor(num(input.second_delay_hours)) || 24));
  if (input.min_cart_value !== undefined) s.min_cart_value = Math.max(0, num(input.min_cart_value));
  if (input.coupon_code !== undefined) s.coupon_code = clip(input.coupon_code, 32).toUpperCase();
  if (input.email_subject !== undefined) s.email_subject = clip(input.email_subject, 150) || DEFAULT_SETTINGS.email_subject;
  if (input.email_intro !== undefined) s.email_intro = String(input.email_intro || '').slice(0, 1500) || DEFAULT_SETTINGS.email_intro;
  if (input.whatsapp_template !== undefined) s.whatsapp_template = String(input.whatsapp_template || '').slice(0, 1000) || DEFAULT_SETTINGS.whatsapp_template;
  r.dirty = true;
  flushLiveStats();
  return { ...s };
}

export function deleteCartRecord(vId: string): boolean {
  const r = load();
  if (!r.file.carts[vId]) return false;
  delete r.file.carts[vId];
  r.dirty = true;
  return true;
}

export async function sendTestEmail(to: string) {
  return sendMail({
    to,
    subject: 'Bursa Kumaş Dünyası – Test E-postası',
    html: '<p>E-posta servisi doğru çalışıyor. Sepet hatırlatmaları bu adres üzerinden gönderilecek.</p>',
    text: 'E-posta servisi doğru çalışıyor. Sepet hatırlatmaları bu adres üzerinden gönderilecek.',
  });
}

// ---------------------------------------------------------------------------
// Rapor (yönetim paneli)
// ---------------------------------------------------------------------------

function sumMaps(target: Record<string, number>, src: Record<string, number>) {
  for (const [k, v] of Object.entries(src || {})) target[k] = (target[k] || 0) + v;
}

function topList(map: Record<string, number>, n: number) {
  return Object.entries(map)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([key, count]) => ({ key, count }));
}

function isCancelled(status: any) {
  const s = String(status || '');
  return s.startsWith('Iptal') || s.startsWith('Iade');
}

export function buildLiveReport(params: { range: 'today' | 'yesterday' | '7d' | '30d'; orders: any[] }) {
  const r = load();
  const now = Date.now();
  const today = trDayKey(now);
  const rangeDays: string[] = [];
  if (params.range === 'yesterday') rangeDays.push(trDayKey(now - 86400000));
  else {
    const n = params.range === '7d' ? 7 : params.range === '30d' ? 30 : 1;
    for (let i = 0; i < n; i++) rangeDays.push(trDayKey(now - i * 86400000));
  }
  const rangeSet = new Set(rangeDays);

  // Toplam
  const agg = emptyDay();
  for (const key of rangeDays) {
    const d = r.file.days[key];
    if (!d) continue;
    for (const f of [
      'visitors', 'new_visitors', 'returning_visitors', 'pageviews', 'product_views', 'viewers',
      'cart_sessions', 'checkout_sessions', 'add_events', 'contacts', 'reminders_sent',
      'recovered_orders', 'recovered_revenue', 'tracked_orders',
      'form_sessions', 'submit_sessions', 'submit_errors',
    ] as const) {
      (agg as any)[f] += (d as any)[f] || 0;
    }
    for (const f of ['views_by', 'adds_by', 'removes_by', 'cart_cities', 'sources', 'devices', 'searches', 'zero_searches', 'landings', 'error_reasons', 'submit_methods'] as const) {
      sumMaps((agg as any)[f], (d as any)[f]);
    }
    d.hours.forEach((h, i) => (agg.hours[i] += h));
  }
  agg.recovered_revenue = r2(agg.recovered_revenue);

  // Siparişler (ana veritabanından, iptaller hariç)
  const rangeOrders = params.orders.filter(
    (o) => o.created_at && rangeSet.has(trDayKey(new Date(o.created_at).getTime())) && !isCancelled(o.status)
  );
  const orderRevenue = r2(rangeOrders.reduce((a, o) => a + num(o.grand_total), 0));

  // Ödeme yöntemine göre sonuç (kart ödemesinde başarısız / yarım kalanlar dahil)
  const PM_LABELS: Record<string, string> = {
    paytr: 'Kredi / Banka Kartı',
    bank_transfer: 'Havale / EFT',
    cash_on_delivery: 'Kapıda Nakit',
    card_on_delivery: 'Kapıda Kredi Kartı',
  };
  const pmStats: Record<string, { method: string; label: string; created: number; completed: number; failed: number; pending: number; cancelled: number }> = {};
  const cardFailReasons: Record<string, number> = {};
  for (const o of params.orders) {
    if (!o.created_at || !rangeSet.has(trDayKey(new Date(o.created_at).getTime()))) continue;
    const pm = String(o.payment_method || 'bilinmiyor');
    const row = (pmStats[pm] ||= { method: pm, label: PM_LABELS[pm] || pm, created: 0, completed: 0, failed: 0, pending: 0, cancelled: 0 });
    row.created++;
    if (pm === 'paytr') {
      if (o.payment_status === 'paid') row.completed++;
      else if (Number(o.abandoned_card) === 1) {
        row.failed++;
        inc(cardFailReasons, o.card_fail_reason || 'Sonuç bilinmiyor');
      } else if (Number(o.awaiting_payment) === 1) row.pending++;
      else if (isCancelled(o.status)) row.cancelled++;
      else row.completed++;
    } else if (isCancelled(o.status)) row.cancelled++;
    else row.completed++;
  }
  const orderCities: Record<string, number> = {};
  for (const o of rangeOrders) {
    const city = provinceFromAddress(o.shipping_address) || provinceFromAddress(o.billing_address);
    if (city) inc(orderCities, city);
  }

  // Canlı
  const liveVisitors = Array.from(r.visitors.values()).filter((v) => now - v.last_seen <= LIVE_WINDOW_MS);
  const liveList = liveVisitors
    .sort((a, b) => b.last_seen - a.last_seen)
    .slice(0, 60)
    .map((v) => {
      const c = r.file.carts[v.v];
      const open = c && c.status === 'open' && c.items.length ? c : null;
      return {
        id: v.v.slice(-6),
        path: v.path,
        device: v.device,
        source: v.source,
        city: open?.city || v.city || '',
        pages: v.pages,
        seconds_ago: Math.round((now - v.last_seen) / 1000),
        on_site_min: Math.max(1, Math.round((v.last_seen - v.first_seen) / 60000)),
        cart_value: open ? open.value : 0,
        cart_items: open ? open.items.length : 0,
        stage: open ? open.stage : null,
      };
    });
  const liveCarts = liveList.filter((l) => l.cart_items > 0);

  // Sepetler
  const allCarts = Object.values(r.file.carts);
  const inRange = (iso: string) => rangeSet.has(trDayKey(new Date(iso).getTime()));
  const abandoned = allCarts.filter(
    (c) => c.status === 'open' && c.items.length && now - new Date(c.last_seen || c.updated_at).getTime() > ABANDON_AFTER_MS && inRange(c.updated_at)
  );
  const openActive = allCarts.filter(
    (c) => c.status === 'open' && c.items.length && now - new Date(c.last_seen || c.updated_at).getTime() <= ABANDON_AFTER_MS
  );
  const recovered = allCarts.filter((c) => c.status === 'recovered' && c.ordered_at && inRange(c.ordered_at));

  const cartList = [...abandoned]
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 200)
    .map((c) => ({
      id: c.v,
      updated_at: c.updated_at,
      first_seen: c.first_seen,
      value: c.value,
      stage: c.stage,
      items: c.items.map((i) => ({ n: i.n, vt: i.vt, m: i.m, pr: i.pr, img: i.img })),
      city: c.city || '',
      device: c.device || '',
      source: c.source || '',
      name: c.consent ? c.name || '' : '',
      email: c.consent ? c.email || '' : '',
      phone: c.consent ? c.phone || '' : '',
      consent: !!c.consent,
      member: !!c.member,
      reminders: c.reminders,
      whatsapp_url: c.consent ? whatsappUrl(c) : null,
      restore_url: `${siteUrl()}/?sepet=${cartToken(c.v)}`,
    }));

  const recoveredList = recovered
    .sort((a, b) => String(b.ordered_at).localeCompare(String(a.ordered_at)))
    .slice(0, 30)
    .map((c) => ({ order_number: c.order_number, total: c.order_total || 0, name: c.name || '', ordered_at: c.ordered_at, channels: Array.from(new Set(c.reminders.map((x) => x.ch))) }));

  const name = (k: string) => r.file.products[k]?.n || k;
  const img = (k: string) => r.file.products[k]?.img || '';
  const topViewed = topList(agg.views_by, 10).map((x) => ({ ...x, name: name(x.key), img: img(x.key), adds: agg.adds_by[x.key] || 0 }));
  const topAdded = topList(agg.adds_by, 10).map((x) => ({ ...x, name: name(x.key), img: img(x.key), views: agg.views_by[x.key] || 0 }));
  const topRemoved = topList(agg.removes_by, 8).map((x) => ({ ...x, name: name(x.key) }));
  const lowConversion = Object.entries(agg.views_by)
    .filter(([, v]) => v >= 5)
    .map(([k, v]) => ({ key: k, name: name(k), img: img(k), views: v, adds: agg.adds_by[k] || 0, rate: (agg.adds_by[k] || 0) / v }))
    .filter((x) => x.rate < 0.05)
    .sort((a, b) => b.views - a.views)
    .slice(0, 8);

  const abandonedValue = r2(abandoned.reduce((a, c) => a + c.value, 0));
  const cartValues = allCarts.filter((c) => c.items.length && inRange(c.first_seen)).map((c) => c.value);
  const avgCart = cartValues.length ? r2(cartValues.reduce((a, b) => a + b, 0) / cartValues.length) : 0;

  return {
    generated_at: new Date(now).toISOString(),
    range: params.range,
    live: {
      visitors: liveVisitors.length,
      with_cart: liveCarts.length,
      at_checkout: liveCarts.filter((l) => l.stage === 'checkout').length,
      cart_value: r2(liveCarts.reduce((a, l) => a + l.cart_value, 0)),
      list: liveList,
    },
    totals: {
      visitors: agg.visitors,
      new_visitors: agg.new_visitors,
      returning_visitors: agg.returning_visitors,
      pageviews: agg.pageviews,
      product_views: agg.product_views,
      viewers: agg.viewers,
      cart_sessions: agg.cart_sessions,
      checkout_sessions: agg.checkout_sessions,
      add_events: agg.add_events,
      orders: rangeOrders.length,
      order_revenue: orderRevenue,
      avg_order_value: rangeOrders.length ? r2(orderRevenue / rangeOrders.length) : 0,
      avg_cart_value: avgCart,
      abandoned_carts: abandoned.length,
      abandoned_value: abandonedValue,
      open_active_carts: openActive.length,
      contacts: agg.contacts,
      reminders_sent: agg.reminders_sent,
      recovered_orders: agg.recovered_orders,
      recovered_revenue: agg.recovered_revenue,
      pages_per_visitor: agg.visitors ? r2(agg.pageviews / agg.visitors) : 0,
    },
    funnel: [
      { label: 'Ziyaretçi', value: agg.visitors },
      { label: 'Ürün inceledi', value: agg.viewers },
      { label: 'Sepete ekledi', value: agg.cart_sessions },
      { label: 'Ödeme sayfasına geldi', value: agg.checkout_sessions },
      { label: 'Formu eksiksiz doldurdu', value: agg.form_sessions || 0 },
      { label: '"Siparişi Tamamla"ya bastı', value: agg.submit_sessions || 0 },
      { label: 'Sipariş verdi', value: rangeOrders.length },
    ],
    checkout_detail: {
      submit_errors: agg.submit_errors || 0,
      error_reasons: topList(agg.error_reasons || {}, 10),
      submit_methods: topList(agg.submit_methods || {}, 6).map((x) => ({ ...x, label: PM_LABELS[x.key] || x.key })),
      payment_methods: Object.values(pmStats).sort((a, b) => b.created - a.created),
      card_fail_reasons: topList(cardFailReasons, 8),
    },
    top_viewed: topViewed,
    top_added: topAdded,
    top_removed: topRemoved,
    low_conversion: lowConversion,
    cart_cities: topList(agg.cart_cities, 15),
    order_cities: topList(orderCities, 15),
    sources: topList(agg.sources, 12),
    devices: topList(agg.devices, 5),
    landings: topList(agg.landings, 10),
    searches: topList(agg.searches, 15),
    zero_searches: topList(agg.zero_searches, 15),
    hours: agg.hours,
    daily: rangeDays
      .slice()
      .reverse()
      .map((key) => {
        const d = r.file.days[key];
        const ords = params.orders.filter((o) => o.created_at && trDayKey(new Date(o.created_at).getTime()) === key && !isCancelled(o.status));
        return { day: key, visitors: d?.visitors || 0, carts: d?.cart_sessions || 0, orders: ords.length };
      }),
    abandoned: cartList,
    recovered: recoveredList,
    settings: r.file.settings,
    mailer: getMailerStatus(),
    ip_city_enabled: !!process.env.IPINFO_TOKEN,
    today,
  };
}
