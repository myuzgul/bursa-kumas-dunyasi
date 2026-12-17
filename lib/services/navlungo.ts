/**
 * Navlungo Domestic (yurt içi kargo) entegrasyonu – API v2.1
 * Doküman: https://domestic-docs.navlungo.com/
 *
 * - Müşteri ödeme sayfasında kargo firmasını seçer (Aras Kargo / PTT Kargo).
 * - Yönetici sipariş detayında "Navlungo ile Kargo Oluştur" der; gönderi Navlungo'da açılır,
 *   barkod (etiket) PDF'i alınır, takip numarası siparişe yazılır.
 * - Ayarlar (API kullanıcısı, gönderici adres no, kargo firmaları) `navlungo_settings` içinde tutulur.
 */
import { dbRepo, type DatabaseData } from '../db/repo';

export interface NavlungoCarrier {
  key: string; // site içi anahtar (aras, ptt ...)
  label: string; // müşteriye görünen ad
  carrier_id: number; // Navlungo taşıyıcı no
  is_active: number;
  cod: number; // kapıda ödeme destekliyor mu (Navlungo'dan)
}

export interface NavlungoSettings {
  is_active: number;
  test_mode: number;
  username: string;
  password: string;
  sender_address_id: string;
  post_type: number; // 2 = standart, 1 = aynı gün
  desi_per_meter: number;
  min_desi: number;
  barcode_type: string;
  carriers: NavlungoCarrier[];
  default_carrier: string;
  /** PTT Kargo kapıda ödeme düzeltmesi uygulandı mı (eski kayıtlar için) */
  ptt_cod_v2?: number;
  /** MNG → Aras geçişi uygulandı mı (Navlungo'da MNG yok) */
  carriers_v3?: number;
  /** Aras kaldırıldı (yalnız PTT) */
  carriers_v4?: number;
  /** Aras geri geldi (Aras + PTT) */
  carriers_v5?: number;
  updated_at?: string;
}

export const DEFAULT_NAVLUNGO_SETTINGS: NavlungoSettings = {
  is_active: 0,
  test_mode: 0,
  username: '',
  password: '',
  sender_address_id: '',
  post_type: 2,
  desi_per_meter: 0.5,
  min_desi: 1,
  barcode_type: 'pdf',
  carriers: [
    { key: 'aras', label: 'Aras Kargo', carrier_id: 0, is_active: 1, cod: 1 },
    { key: 'ptt', label: 'PTT Kargo', carrier_id: 14, is_active: 1, cod: 1 },
  ],
  default_carrier: 'aras',
};

const API = {
  live: 'https://domestic-api.navlungo.com/v2.1/',
  test: 'https://domestic-api-qa.navlungo.com/v2.1/',
};

export function getNavlungoSettings(db?: DatabaseData): NavlungoSettings {
  const src: any = db || dbRepo.readCatalog();
  const s = src.navlungo_settings || {};
  // Eski kayıtlarda PTT Kargo kapıda ödemesiz kaydedilmişti; PTT kapıda ödeme yapıyor
  const legacyPtt = !s.ptt_cod_v2;
  let carriers: NavlungoCarrier[] = Array.isArray(s.carriers) && s.carriers.length
    ? s.carriers.map((c: any) => ({
        key: String(c.key || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || `k${c.carrier_id}`,
        label: String(c.label || '').trim().slice(0, 60) || 'Kargo',
        carrier_id: Math.max(0, Math.floor(Number(c.carrier_id) || 0)),
        is_active: c.is_active === 0 || c.is_active === false ? 0 : 1,
        cod: c.cod ? 1 : legacyPtt && String(c.key) === 'ptt' ? 1 : 0,
      }))
    : DEFAULT_NAVLUNGO_SETTINGS.carriers.map((c) => ({ ...c }));
  // Navlungo'da MNG Kargo yok: eski kayıtlardaki MNG yerine Aras Kargo, Aras + PTT her zaman aktif
  if (!s.carriers_v3) {
    carriers = carriers.filter((c) => c.key !== 'mng' && !/\bmng\b/i.test(c.label));
    for (const d of DEFAULT_NAVLUNGO_SETTINGS.carriers) {
      const ex = carriers.find((c) => c.key === d.key);
      if (ex) ex.is_active = 1;
      else carriers.unshift({ ...d });
    }
    carriers.sort((a, b) => (a.key === 'aras' ? -1 : b.key === 'aras' ? 1 : 0));
  }
  // Aras Kargo kaldırıldı: Navlungo üzerinden yalnızca PTT (DHL/MNG ayrı entegrasyonla gelecek)
  if (!s.carriers_v4) {
    carriers = carriers.filter((c) => c.key !== 'aras' && c.key !== 'mng' && !/\baras\b|\bmng\b/i.test(c.label));
    const ptt = carriers.find((c) => c.key === 'ptt');
    if (ptt) ptt.is_active = 1;
    else carriers.unshift({ ...DEFAULT_NAVLUNGO_SETTINGS.carriers[0] });
  }
  // Aras Kargo geri geldi: Aras + PTT aktif, varsayılan Aras
  if (!s.carriers_v5) {
    for (const d of DEFAULT_NAVLUNGO_SETTINGS.carriers) {
      const ex = carriers.find((c) => c.key === d.key);
      if (ex) ex.is_active = 1;
      else carriers.push({ ...d });
    }
    carriers.sort((a, b) => (a.key === 'aras' ? -1 : b.key === 'aras' ? 1 : 0));
  }
  const oldDefault = String(s.default_carrier || '');
  const defaultKey = !s.carriers_v5 || !oldDefault ? 'aras' : oldDefault;
  const num = (v: any, d: number) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  return {
    is_active: s.is_active ? 1 : 0,
    test_mode: s.test_mode ? 1 : 0,
    username: String(s.username || ''),
    password: String(s.password || ''),
    sender_address_id: String(s.sender_address_id || ''),
    post_type: Number(s.post_type) === 1 ? 1 : 2,
    desi_per_meter: num(s.desi_per_meter, DEFAULT_NAVLUNGO_SETTINGS.desi_per_meter),
    min_desi: num(s.min_desi, DEFAULT_NAVLUNGO_SETTINGS.min_desi),
    barcode_type: ['pdf', 'zpl', 'zpl-10'].includes(s.barcode_type) ? s.barcode_type : 'pdf',
    carriers,
    default_carrier: carriers.some((c) => c.key === defaultKey) ? defaultKey : carriers[0]?.key || '',
    ptt_cod_v2: 1,
    carriers_v3: 1,
    carriers_v4: 1,
    carriers_v5: 1,
    updated_at: s.updated_at,
  };
}

export function saveNavlungoSettings(input: any): NavlungoSettings {
  const db: any = dbRepo.read();
  const current = getNavlungoSettings(db);
  const merged = {
    ...current,
    ...input,
    // şifre boş gönderilirse eskisi korunur (panelde şifre gösterilmez)
    password: input.password ? String(input.password) : current.password,
    updated_at: new Date().toISOString(),
  };
  db.navlungo_settings = merged;
  db.navlungo_settings = { ...getNavlungoSettings(db), updated_at: merged.updated_at };
  dbRepo.write(db);
  tokenCache = null;
  return db.navlungo_settings;
}

/** Ödeme sayfası için: müşteriye gösterilecek kargo firmaları (gizli bilgi içermez). */
/**
 * Entegrasyonu olmayan, gönderisi kargo şubesi tarafından elle kesilen firmalar.
 * active: 0 olanlar ödeme sayfasında ve admin panelinde görünmez (kayıt olarak saklanır).
 *
 * DHL eCommerce (MNG) — ŞU AN KAPALI (vazgeçildi, bilgiler saklanıyor):
 *  - Müşteri no: sunucuda .env.local → MNG_USERNAME / MNG_PASSWORD
 *  - Web servis: https://service.mngkargo.com.tr/musterikargosiparis/musterikargosiparis.asmx (SOAP, IP izni gerekir)
 *  - Sunucu IP: 92.112.181.21
 *  - Gönderi: SiparisGirisiDetayliV3 (pGonderiHizmetSekli=NORMAL, pTeslimSekli=1, pLuOdemeSekli=P,
 *    pKargoParcaList="1:1:1:KUMAS:1:;", kapıda ödeme pFlKapidaOdeme=1 + pMalBedeliOdemeSekli=NAKIT|KREDI_KARTI)
 *  - Barkod: MNGGonderiBarkod · Takip: KargoTakipByReferans / KargoBilgileriByReferans · İptal: MusteriSiparisIptal
 * Tekrar açmak için active: 1 yapmak yeterli (şube elle keser modu).
 */
export const MANUAL_CARRIERS: Array<{ key: string; label: string; cod: number; active: number }> = [
  { key: 'dhl', label: 'DHL (MNG) Kargo', cod: 1, active: 0 },
];

const ACTIVE_MANUAL = () => MANUAL_CARRIERS.filter((c) => c.active === 1);

export function manualCarrier(key: any) {
  const k = normalizeCarrierKey(key);
  return ACTIVE_MANUAL().find((c) => c.key === k) || null;
}

export function getPublicCarriers(db?: DatabaseData) {
  const s = getNavlungoSettings(db);
  const manual = ACTIVE_MANUAL();
  const list = s.carriers.filter((c) => c.is_active === 1 && !manual.some((m) => m.key === c.key));
  const all = [
    ...manual.map((c) => ({ key: c.key, label: c.label, cod: c.cod })),
    ...list.map((c) => ({ key: c.key, label: c.label, cod: c.cod })),
  ];
  return {
    enabled: all.length > 0,
    default_carrier: manual[0]?.key || (list.some((c) => c.key === s.default_carrier) ? s.default_carrier : list[0]?.key || ''),
    carriers: all,
  };
}

/** Site içi kargo anahtarı (küçük harf). Listede olmayan anahtarlar (ör. eski "aras") varsayılan firmaya düşer. */
export function normalizeCarrierKey(key: any) {
  const k = String(key || '').trim().toLowerCase();
  return k;
}

export function findCarrier(key: any, db?: DatabaseData) {
  const s = getNavlungoSettings(db);
  const k = normalizeCarrierKey(key);
  return s.carriers.find((c) => c.key === k) || null;
}

// ---------------------------------------------------------------------------
// API istemcisi
// ---------------------------------------------------------------------------

let tokenCache: { token: string; until: number; base: string } | null = null;

function baseUrl(s: NavlungoSettings) {
  return s.test_mode ? API.test : API.live;
}

export class NavlungoError extends Error {
  status: number;
  details: any;
  constructor(message: string, status = 0, details: any = null) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

function errorText(json: any, fallback: string) {
  if (!json) return fallback;
  const parts: string[] = [];
  if (typeof json.error === 'string') parts.push(json.error);
  if (json.error && typeof json.error === 'object') {
    for (const [k, v] of Object.entries(json.error)) {
      parts.push(`${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`);
    }
  }
  if (json.carrier_error_message) parts.push(String(json.carrier_error_message));
  if (!parts.length && json.message) parts.push(String(json.message));
  return parts.join(' | ') || fallback;
}

async function rawRequest(s: NavlungoSettings, method: 'GET' | 'POST', path: string, body?: any, token?: string) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(baseUrl(s) + path, {
      method,
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'X-localization': 'tr',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: method === 'POST' && body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: res.status, ok: res.ok && json?.status !== false, json, text };
  } catch (err: any) {
    throw new NavlungoError(err?.name === 'AbortError' ? 'Navlungo yanıt vermedi (zaman aşımı).' : `Navlungo'ya bağlanılamadı: ${err?.message || err}`);
  } finally {
    clearTimeout(timer);
  }
}

async function getToken(s: NavlungoSettings, force = false): Promise<string> {
  if (!s.username || !s.password) throw new NavlungoError('Navlungo API kullanıcı adı ve şifresi girilmemiş.');
  const base = baseUrl(s);
  if (!force && tokenCache && tokenCache.base === base && tokenCache.until > Date.now()) return tokenCache.token;
  const r = await rawRequest(s, 'POST', 'auth/api', { username: s.username, password: s.password });
  const token = r.json?.data?.access_token;
  if (!r.ok || !token) throw new NavlungoError(`Navlungo girişi başarısız: ${errorText(r.json, `HTTP ${r.status}`)}`, r.status, r.json);
  // Token 8 saat geçerli; 7 saat sonra yenilenir
  tokenCache = { token, until: Date.now() + 7 * 3600 * 1000, base };
  return token;
}

async function call(method: 'GET' | 'POST', path: string, body?: any, settings?: NavlungoSettings) {
  const s = settings || getNavlungoSettings();
  let token = await getToken(s);
  let r = await rawRequest(s, method, path, body, token);
  if (r.status === 401) {
    token = await getToken(s, true);
    r = await rawRequest(s, method, path, body, token);
  }
  if (!r.ok) throw new NavlungoError(errorText(r.json, `Navlungo hatası (HTTP ${r.status})`), r.status, r.json);
  return r.json;
}

/** Bağlantı testi: giriş + taşıyıcılar + gönderici adresleri. */
export async function testConnection(settings?: NavlungoSettings) {
  const s = settings || getNavlungoSettings();
  await getToken(s, true);
  const out: any = { ok: true, carriers: [], addresses: [], warnings: [] as string[] };
  try {
    const c = await call('GET', 'carrier/getAll?limit=100', undefined, s);
    out.carriers = (c?.data || []).map((x: any) => ({
      id: x.id,
      name: x.carrier_name,
      short_name: x.short_name,
      cod: x.cod,
      post_type: x.post_type,
    }));
  } catch (err: any) {
    out.warnings.push(`Taşıyıcı listesi alınamadı: ${err.message}`);
  }
  try {
    const a = await call('GET', 'address-book/getAll?limit=50&page=1&filters[address_type]=sender', undefined, s);
    out.addresses = (a?.data || []).map((x: any) => ({
      id: x.id,
      name: x.location_name || x.address_name,
      line: [x.address_line, x.address_district, x.address_city].filter(Boolean).join(', '),
      is_main: x.is_main_warehouse,
    }));
  } catch (err: any) {
    out.warnings.push(`Gönderici adresleri alınamadı: ${err.message}`);
  }
  return out;
}

/** Sadece rakam: 05xxxxxxxxx (Aras vb. taşıyıcılar telefonda boşluk / + kabul etmiyor) */
export function digitsPhone(p: any) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('90') && d.length === 12) d = d.slice(2);
  if (d.startsWith('0') && d.length === 11) d = d.slice(1);
  if (d.length !== 10) return String(p || '').replace(/\D/g, '');
  return `0${d}`;
}

/** Telefonu Navlungo'nun beklediği "+90 5xx xxx xx xx" biçimine çevirir. */
export function formatPhone(p: any) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('90') && d.length === 12) d = d.slice(2);
  if (d.startsWith('0') && d.length === 11) d = d.slice(1);
  if (d.length !== 10) return String(p || '');
  return `+90 ${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6, 8)} ${d.slice(8, 10)}`;
}

const PROVINCE_CODES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Amasya', 'Ankara', 'Antalya', 'Artvin', 'Aydın', 'Balıkesir', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay', 'Isparta', 'Mersin', 'İstanbul', 'İzmir', 'Kars', 'Kastamonu', 'Kayseri', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa', 'Kahramanmaraş', 'Mardin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Şanlıurfa', 'Uşak', 'Van', 'Yozgat', 'Zonguldak', 'Aksaray', 'Bayburt', 'Karaman', 'Kırıkkale', 'Batman', 'Şırnak', 'Bartın', 'Ardahan', 'Iğdır', 'Yalova', 'Karabük', 'Kilis', 'Osmaniye', 'Düzce',
];

/**
 * Sipariş adresinden il / ilçe çıkarır. Eski siteden gelen siparişlerde il "TR16" gibi plaka kodu,
 * ilçe ise "city" alanında tutuluyor.
 */
export function resolveCityDistrict(addr: any) {
  const a = addr || {};
  const fields = [a.district, a.state, a.city].map((v) => String(v || '').trim());
  let province = '';
  let codeField = -1;
  fields.forEach((v, i) => {
    const m = v.match(/^TR-?(\d{2})$/i);
    if (m && !province) {
      province = PROVINCE_CODES[Number(m[1]) - 1] || '';
      codeField = i;
    }
  });
  if (province) {
    const district = [a.city, a.district].map((v) => String(v || '').trim()).find((v, i) => v && !/^TR-?\d{2}$/i.test(v)) || province;
    return { city: province, district };
  }
  return { city: String(a.city || '').trim(), district: String(a.district || '').trim() || String(a.city || '').trim() };
}

// ---------------------------------------------------------------------------
// Taşıyıcı numarası: ayarlarda girilmemişse (ör. Aras) Navlungo'nun taşıyıcı listesinden adla bulunur
// ---------------------------------------------------------------------------

let carrierListCache: { list: any[]; until: number; base: string } | null = null;

const foldName = (v: any) =>
  String(v || '')
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c');

const truthy = (v: any) => v === true || v === 1 || v === '1' || v === 'true';

async function navlungoCarrierList(s: NavlungoSettings) {
  const base = baseUrl(s);
  if (carrierListCache && carrierListCache.base === base && carrierListCache.until > Date.now()) return carrierListCache.list;
  const json = await call('GET', 'carrier/getAll?limit=100', undefined, s);
  const list = Array.isArray(json?.data) ? json.data : [];
  carrierListCache = { list, until: Date.now() + 6 * 3600 * 1000, base };
  return list;
}

/** Gönderiden önce taşıyıcıyı Navlungo ile eşleştirir (numara + kapıda ödeme desteği). */
export async function resolveCarrier(carrier: NavlungoCarrier, s: NavlungoSettings): Promise<NavlungoCarrier> {
  let list: any[] = [];
  try {
    list = await navlungoCarrierList(s);
  } catch (err: any) {
    if (carrier.carrier_id) return carrier; // liste alınamadı ama numara biliniyor
    throw new NavlungoError(`${carrier.label} için Navlungo taşıyıcı listesi alınamadı: ${err?.message || err}`);
  }
  if (!list.length) {
    if (carrier.carrier_id) return carrier;
    throw new NavlungoError(`Navlungo hesabınızda kullanılabilir kargo firması bulunamadı (${carrier.label}).`);
  }
  const byId = carrier.carrier_id ? list.find((x) => Number(x.id) === carrier.carrier_id) : null;
  let match = byId;
  if (!match) {
    const words = [carrier.key, foldName(carrier.label).split(/\s+/)[0]].filter((w) => w && w.length >= 3 && w !== 'kargo');
    const cands = list.filter((x) => {
      const n = foldName(`${x.carrier_name || ''} ${x.short_name || ''}`);
      return words.some((w) => n.includes(foldName(w)));
    });
    const postOk = (x: any) => {
      const pt = x.post_type;
      if (pt === undefined || pt === null || pt === '') return true;
      const arr = Array.isArray(pt) ? pt : String(pt).split(/[^0-9]+/);
      return arr.map(Number).includes(s.post_type);
    };
    cands.sort((a, b) => {
      const pa = postOk(a) ? 0 : 1, pb = postOk(b) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return String(a.carrier_name || '').length - String(b.carrier_name || '').length;
    });
    match = cands[0];
  }
  if (!match) {
    const names = list.map((x) => x.carrier_name).filter(Boolean).join(', ');
    throw new NavlungoError(`${carrier.label} Navlungo hesabınızda açık değil. Hesaptaki firmalar: ${names || '-'}`);
  }
  return {
    ...carrier,
    carrier_id: Number(match.id) || carrier.carrier_id,
    cod: match.cod === undefined || match.cod === null ? carrier.cod : truthy(match.cod) ? 1 : 0,
  };
}

/** Tüm gönderiler sabit 1 desi olarak bildirilir */
export const FIXED_DESI = 1;

export function suggestDesi(_totalMeters?: number, _s?: NavlungoSettings) {
  return FIXED_DESI;
}

/** Ödeme yöntemine göre kapıda ödeme tipi: 1 = nakit, 2 = kart, '' = yok */
export function codTypeFor(paymentMethod: any): 1 | 2 | '' {
  const m = String(paymentMethod || '').toLowerCase();
  if (m === 'cod' || m === 'cash_on_delivery') return 1;
  if (m === 'card_on_delivery') return 2;
  return '';
}

export interface CreatePostInput {
  order: any;
  carrier: NavlungoCarrier;
  desi: number;
  packageCount: number;
  note?: string;
}

export async function createPost(input: CreatePostInput) {
  const s = getNavlungoSettings();
  if (!s.sender_address_id) throw new NavlungoError('Navlungo gönderici adres numarası girilmemiş (Navlungo ayarları).');
  input = { ...input, carrier: await resolveCarrier(input.carrier, s) };
  if (!input.carrier.carrier_id) throw new NavlungoError(`"${input.carrier.label}" için Navlungo taşıyıcı numarası bulunamadı.`);

  const o = input.order;
  const addr = o.shipping_address || {};
  const { city, district } = resolveCityDistrict(addr);
  const codType = codTypeFor(o.payment_method);
  if (codType && !input.carrier.cod) {
    throw new NavlungoError(`${input.carrier.label} kapıda ödemeli gönderi kabul etmiyor. Kapıda ödeme destekleyen bir kargo firması seçin.`);
  }

  const post: any = {
    reference_id: `BKD-${o.order_number}${o.navlungo_attempt ? `-${o.navlungo_attempt}` : ''}`,
    carrier_id: input.carrier.carrier_id,
    post_type: s.post_type,
    cod_payment_type: codType,
    sender: { addressId: Number(s.sender_address_id) },
    recipient: {
      name: String(addr.fullName || o.customer_name || '').slice(0, 100),
      // PTT eskisi gibi "+90 5xx ..." biçiminde; diğer firmalar (Aras) yalnızca rakam istiyor
      phone: input.carrier.key === 'ptt' ? formatPhone(addr.phone || o.customer_phone) : digitsPhone(addr.phone || o.customer_phone),
      email: o.customer_email && !String(o.customer_email).startsWith('destek@') ? o.customer_email : '',
      address: String(addr.addressLine || '').slice(0, 250),
      country: 'tr',
      city,
      district,
      post_code: String(addr.postalCode || ''),
    },
    post: {
      // Her gönderi 1 desi (ekrandan farklı bir değer gelse bile)
      desi: FIXED_DESI,
      package_count: Math.max(1, Math.floor(input.packageCount || 1)),
      note: String(input.note || `Sipariş #${o.order_number}`).slice(0, 200),
      ...(codType ? { price: Number(Number(o.grand_total || 0).toFixed(2)) } : {}),
    },
    barcode_format: s.barcode_type === 'pdf' ? 'pdf-A5' : '',
    custom_data_1: String(o.order_number || ''),
  };

  let json: any;
  try {
    json = await call('POST', 'post/create', { platform: 'Bursa Kumaş Dünyası', posts: [post] }, s);
  } catch (err: any) {
    // Navlungo telefon biçimini reddederse diğer biçimle bir kez daha dene
    if (!(err instanceof NavlungoError) || !/telefon|phone/i.test(err.message)) throw err;
    const raw = addr.phone || o.customer_phone;
    post.recipient.phone = post.recipient.phone === formatPhone(raw) ? digitsPhone(raw) : formatPhone(raw);
    json = await call('POST', 'post/create', { platform: 'Bursa Kumaş Dünyası', posts: [post] }, s);
  }
  const data = Array.isArray(json?.data) ? json.data[0] : json?.data;
  if (!data?.post_number) throw new NavlungoError(`Gönderi oluşturuldu ancak gönderi numarası alınamadı: ${JSON.stringify(json).slice(0, 300)}`);
  return {
    post_number: String(data.post_number),
    reference_id: data.reference_id || post.reference_id,
    tracking_url: data.tracking_url || '',
    barcode_url: data.barcode_url || '',
    request: post,
  };
}

export async function getBarcode(postNumber: string) {
  const s = getNavlungoSettings();
  const json = await call('POST', 'barcode/getBarcode', { post_number: postNumber, barcode_type: s.barcode_type }, s);
  return { barcode_url: json?.data?.barcode_url || '', barcode_pdf: json?.data?.barcode_pdf || '' };
}

export async function checkPost(postNumber: string) {
  const json = await call('GET', `post/check/${encodeURIComponent(postNumber)}`);
  const d = json?.data || {};
  return {
    post_number: d.post_number,
    tracking_url: d.tracking_url || '',
    carrier_tracking_code: d.carrier_tracking_code || d.carrier_post_number || '',
    carrier_tracking_url: d.carrier_tracking_url || '',
    barcode: d.barcode || '',
    barcode_status: d.barcode_status,
    status_code: d.status?.status_code ?? null,
    status_name: d.status?.status_name || '',
    carrier_name: d.post?.carrier_name || '',
    carrier_error_message: d.carrier_error_message || '',
    logs: Array.isArray(d.logs) ? d.logs.slice(-10) : [],
  };
}

export async function cancelPost(postNumber: string) {
  await call('POST', 'post/cancel', { post_number: postNumber });
  return true;
}
