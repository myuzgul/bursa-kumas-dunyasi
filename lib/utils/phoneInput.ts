/**
 * Telefon alanına yazılan / tarayıcının otomatik doldurduğu değeri temizler:
 * yalnızca rakam kalır, +90 / 90 / 0090 öneki atılır, başa 0 eklenir, en fazla 11 hane.
 * Ör: "+90 532 123 45 67" → "05321234567", "532 123 45 67" → "05321234567", "224 123 45 67" → "02241234567"
 */
export function cleanPhoneInput(v: any): string {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.startsWith('0090')) d = d.slice(4);
  if (d.startsWith('90') && d.length > 10) d = d.slice(2);
  if (/^[2-5]/.test(d)) d = `0${d}`;
  return d.slice(0, 11);
}

/** Geçerli Türkiye telefonu mu? (cep 05XXXXXXXXX veya sabit hat 02/03/04XXXXXXXXX) */
export function isValidPhone(v: any): boolean {
  return /^0[2-5]\d{9}$/.test(String(v ?? ''));
}

/** Geçerli Türkiye cep telefonu mu? (05XXXXXXXXX) */
export function isValidMobile(v: any): boolean {
  return /^05\d{9}$/.test(String(v ?? ''));
}

export const PHONE_PATTERN = '0[2-5][0-9]{9}';
export const PHONE_TITLE = 'Telefon numaranızı 11 hane olarak yazın (ör. 05321234567)';
