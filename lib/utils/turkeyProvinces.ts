/** Plaka sırasına göre Türkiye illeri (01 Adana ... 81 Düzce). */
export const TR_PROVINCES = [
  'Adana', 'Adıyaman', 'Afyonkarahisar', 'Ağrı', 'Amasya', 'Ankara', 'Antalya', 'Artvin', 'Aydın', 'Balıkesir', 'Bilecik', 'Bingöl', 'Bitlis', 'Bolu', 'Burdur', 'Bursa', 'Çanakkale', 'Çankırı', 'Çorum', 'Denizli', 'Diyarbakır', 'Edirne', 'Elazığ', 'Erzincan', 'Erzurum', 'Eskişehir', 'Gaziantep', 'Giresun', 'Gümüşhane', 'Hakkari', 'Hatay', 'Isparta', 'Mersin', 'İstanbul', 'İzmir', 'Kars', 'Kastamonu', 'Kayseri', 'Kırklareli', 'Kırşehir', 'Kocaeli', 'Konya', 'Kütahya', 'Malatya', 'Manisa', 'Kahramanmaraş', 'Mardin', 'Muğla', 'Muş', 'Nevşehir', 'Niğde', 'Ordu', 'Rize', 'Sakarya', 'Samsun', 'Siirt', 'Sinop', 'Sivas', 'Tekirdağ', 'Tokat', 'Trabzon', 'Tunceli', 'Şanlıurfa', 'Uşak', 'Van', 'Yozgat', 'Zonguldak', 'Aksaray', 'Bayburt', 'Karaman', 'Kırıkkale', 'Batman', 'Şırnak', 'Bartın', 'Ardahan', 'Iğdır', 'Yalova', 'Karabük', 'Kilis', 'Osmaniye', 'Düzce',
];

const CODE_RE = /^TR-?(\d{2})$/i;

/** "TR34" / "TR-34" → "İstanbul"; tanınmazsa boş metin. */
export function provinceFromCode(v: any): string {
  const m = String(v ?? '').trim().match(CODE_RE);
  return m ? TR_PROVINCES[Number(m[1]) - 1] || '' : '';
}

export function hasProvinceCode(addr: any): boolean {
  if (!addr || typeof addr !== 'object') return false;
  return CODE_RE.test(String(addr.city ?? '').trim()) || CODE_RE.test(String(addr.district ?? '').trim());
}

/**
 * Eski siteden gelen adreslerde il "TR34" gibi plaka koduyla, ilçe ise "city" alanında geliyordu.
 * Bunu city = İl adı, district = İlçe olacak şekilde düzeltir. Düzgün adreslere dokunmaz.
 */
export function normalizeTrAddress<T extends Record<string, any>>(addr: T): T {
  if (!hasProvinceCode(addr)) return addr;
  const cityRaw = String(addr.city ?? '').trim();
  const districtRaw = String(addr.district ?? '').trim();
  if (CODE_RE.test(districtRaw)) {
    const province = provinceFromCode(districtRaw);
    const district = cityRaw && !CODE_RE.test(cityRaw) ? cityRaw : '';
    return { ...addr, city: province || cityRaw, district };
  }
  // il alanı kod, ilçe ayrı yazılmış
  return { ...addr, city: provinceFromCode(cityRaw) || cityRaw };
}

/** Veritabanındaki tüm siparişlerin adreslerini düzeltir. Değişen sipariş sayısını döner. */
export function normalizeOrderAddresses(db: any): number {
  let changed = 0;
  for (const o of db.orders || []) {
    let touched = false;
    for (const key of ['shipping_address', 'billing_address']) {
      const a = o[key];
      if (a && typeof a === 'object' && hasProvinceCode(a)) {
        o[key] = normalizeTrAddress(a);
        touched = true;
      }
    }
    if (touched) changed++;
  }
  return changed;
}

/** 81 il, Türkçe alfabe sırasına göre (adres formlarındaki il listesi) */
export const TR_PROVINCES_SORTED: string[] = [...TR_PROVINCES].sort((a, b) => a.localeCompare(b, 'tr'));

const foldTr = (v: string) =>
  v
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '');

const FOLDED = new Map<string, string>(TR_PROVINCES.map((p) => [foldTr(p), p]));
FOLDED.set('icel', 'Mersin');
FOLDED.set('afyon', 'Afyonkarahisar');
FOLDED.set('maras', 'Kahramanmaraş');
FOLDED.set('urfa', 'Şanlıurfa');
FOLDED.set('antep', 'Gaziantep');

/** Serbest yazılmış il adını (ör. "istanbul", "IZMIR", "TR16") listedeki resmi ada çevirir; bulamazsa boş döner. */
export function matchProvince(v: any): string {
  const s = String(v ?? '').trim();
  if (!s) return '';
  const fromCode = provinceFromCode(s);
  if (fromCode) return fromCode;
  return FOLDED.get(foldTr(s)) || '';
}
