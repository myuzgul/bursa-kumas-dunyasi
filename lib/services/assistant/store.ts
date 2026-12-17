/**
 * Kumaş Danışmanı (yapay zekâ satış asistanı) — ayarlar ve konuşma kayıtları.
 *
 * Ana veritabanı (data/bursakumas_db.json) büyük olduğu için asistan verileri ona YAZILMAZ;
 * ayrı küçük dosyalarda tutulur:
 *   data/assistant/settings.json
 *   data/assistant/conversations/<id>.json
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const ROOT = path.join(process.cwd(), 'data', 'assistant');
const CONV_DIR = path.join(ROOT, 'conversations');
const SETTINGS_FILE = path.join(ROOT, 'settings.json');

export interface AssistantSettings {
  /** 1: açık, 0: kapalı */
  is_active: number;
  /** 1: yalnızca yönetici girişi yapmış kişi görür (deneme modu) */
  test_mode: number;
  /** Yöneticinin eklediği ek bilgiler (ör. "Cumartesi kargo çıkmaz") */
  extra_info: string;
  /** Kullanılacak model */
  model: string;
  /** Günlük toplam mesaj üst sınırı (bütçe koruması) */
  daily_message_limit: number;
  updated_at?: string;
}

export const ASSISTANT_MODELS = [
  { id: 'claude-haiku-5-5', label: 'Ekonomik (Haiku 5.5) — önerilen' },
  { id: 'claude-sonnet-5-5', label: 'Daha akıllı (Sonnet 5.5) — daha pahalı' },
];

export const DEFAULT_ASSISTANT_SETTINGS: AssistantSettings = {
  is_active: 1,
  test_mode: 1,
  extra_info: '',
  model: 'claude-haiku-5-5',
  daily_message_limit: 1500,
};

function ensureDirs() {
  fs.mkdirSync(CONV_DIR, { recursive: true });
}

function writeJsonAtomic(file: string, data: any) {
  ensureDirs();
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}

export function getAssistantSettings(): AssistantSettings {
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    const s = { ...DEFAULT_ASSISTANT_SETTINGS, ...raw };
    if (!ASSISTANT_MODELS.some((m) => m.id === s.model)) s.model = DEFAULT_ASSISTANT_SETTINGS.model;
    return s;
  } catch {
    return { ...DEFAULT_ASSISTANT_SETTINGS };
  }
}

export function saveAssistantSettings(input: Partial<AssistantSettings>): AssistantSettings {
  const cur = getAssistantSettings();
  const next: AssistantSettings = {
    is_active: input.is_active === undefined ? cur.is_active : Number(input.is_active) ? 1 : 0,
    test_mode: input.test_mode === undefined ? cur.test_mode : Number(input.test_mode) ? 1 : 0,
    extra_info: input.extra_info === undefined ? cur.extra_info : String(input.extra_info || '').slice(0, 6000),
    model: ASSISTANT_MODELS.some((m) => m.id === input.model) ? String(input.model) : cur.model,
    daily_message_limit:
      input.daily_message_limit === undefined
        ? cur.daily_message_limit
        : Math.max(10, Math.min(20000, Math.floor(Number(input.daily_message_limit) || cur.daily_message_limit))),
    updated_at: new Date().toISOString(),
  };
  writeJsonAtomic(SETTINGS_FILE, next);
  return next;
}

// ---------------------------------------------------------------------------
// Konuşmalar
// ---------------------------------------------------------------------------

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  /** Arayüz blokları (ürün kartları, sipariş özeti ...) */
  blocks?: any[];
  at: string;
}

export interface Conversation {
  id: string;
  /** Tarayıcıya verilen gizli anahtar; konuşmayı yalnızca sahibi sürdürebilir */
  secret: string;
  created_at: string;
  updated_at: string;
  ip_hash: string;
  first_page?: string;
  messages: ChatMessage[];
  /** Modelle sürdürülen ham geçmiş (Claude mesaj biçimi) */
  api_history: any[];
  /** Bir sonraki kullanıcı mesajına eklenecek sistem notları (ör. sipariş onaylandı) */
  pending_notes: string[];
  drafts: Record<string, any>;
  orders: Array<{ order_id: string; order_number: string; grand_total: number; payment_method: string; at: string }>;
  events: { product_clicks: number; cart_adds: number; checkout_clicks: number; products_shown: number };
  needs_human: number;
  human_reason?: string;
  human_contact?: string;
  usage: { input: number; output: number; cache_read: number; cache_write: number; calls: number };
  user_message_count: number;
}

const ID_RE = /^[a-z0-9-]{8,64}$/;

export function newConversation(ipHash: string, page?: string): Conversation {
  const now = new Date().toISOString();
  return {
    id: `kd-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
    secret: crypto.randomBytes(16).toString('hex'),
    created_at: now,
    updated_at: now,
    ip_hash: ipHash,
    first_page: page ? String(page).slice(0, 200) : undefined,
    messages: [],
    api_history: [],
    pending_notes: [],
    drafts: {},
    orders: [],
    events: { product_clicks: 0, cart_adds: 0, checkout_clicks: 0, products_shown: 0 },
    needs_human: 0,
    usage: { input: 0, output: 0, cache_read: 0, cache_write: 0, calls: 0 },
    user_message_count: 0,
  };
}

export function loadConversation(id: any): Conversation | null {
  const sid = String(id || '');
  if (!ID_RE.test(sid)) return null;
  try {
    return JSON.parse(fs.readFileSync(path.join(CONV_DIR, `${sid}.json`), 'utf8'));
  } catch {
    return null;
  }
}

/** Tarayıcıdan gelen kimlik + gizli anahtar eşleşirse konuşmayı döner */
export function loadOwnedConversation(id: any, secret: any): Conversation | null {
  const c = loadConversation(id);
  if (!c) return null;
  const a = Buffer.from(String(c.secret || ''));
  const b = Buffer.from(String(secret || ''));
  if (a.length === 0 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return c;
}

export function saveConversation(c: Conversation) {
  c.updated_at = new Date().toISOString();
  writeJsonAtomic(path.join(CONV_DIR, `${c.id}.json`), c);
}

/** Konuşma dosyalarını (en yeniden eskiye) listeler */
export function listConversationFiles(sinceMs = 0): Array<{ id: string; mtimeMs: number }> {
  try {
    ensureDirs();
    return fs
      .readdirSync(CONV_DIR)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        const st = fs.statSync(path.join(CONV_DIR, f));
        return { id: f.slice(0, -5), mtimeMs: st.mtimeMs };
      })
      .filter((x) => x.mtimeMs >= sinceMs)
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Hız sınırı ve günlük sayaç (bellek içi; sunucu yeniden başlarsa sıfırlanır)
// ---------------------------------------------------------------------------

const g = globalThis as any;
if (!g.__kdRate) g.__kdRate = new Map<string, number[]>();
if (!g.__kdDaily) g.__kdDaily = { day: '', count: 0 };

/** windowMs içinde en fazla max istek. Aşıldıysa false döner. */
export function rateAllow(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const arr: number[] = (g.__kdRate.get(key) || []).filter((t: number) => now - t < windowMs);
  if (arr.length >= max) {
    g.__kdRate.set(key, arr);
    return false;
  }
  arr.push(now);
  g.__kdRate.set(key, arr);
  if (g.__kdRate.size > 20000) {
    // Bellek şişmesin
    for (const [k, v] of g.__kdRate) if (!v.length || now - v[v.length - 1] > 86400000) g.__kdRate.delete(k);
  }
  return true;
}

/** Günlük toplam mesaj sayacı (Türkiye günü) */
export function dailyCountAndInc(limit: number): boolean {
  const day = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  if (g.__kdDaily.day !== day) g.__kdDaily = { day, count: 0 };
  if (g.__kdDaily.count >= limit) return false;
  g.__kdDaily.count++;
  return true;
}

export function clientIp(req: Request): string {
  return (
    req.headers.get('cf-connecting-ip') ||
    (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    'unknown'
  );
}

export function hashIp(ip: string): string {
  return crypto.createHash('sha256').update(`kd:${ip}`).digest('hex').slice(0, 16);
}
