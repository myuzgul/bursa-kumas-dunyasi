/**
 * Telefon alanına yazılan / tarayıcının otomatik doldurduğu değeri temizler:
 * yalnızca rakam kalır, +90 / 90 öneki atılır, başa 0 eklenir, en fazla 11 hane.
 * Ör: "+90 532 123 45 67" → "05321234567", "Yılmaz" → ""
 */
export function cleanPhoneInput(v: any): string {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.startsWith('90') && d.length > 10) d = d.slice(2);
  if (d.startsWith('5')) d = `0${d}`;
  return d.slice(0, 11);
}

/** Geçerli Türkiye cep telefonu mu? (05XXXXXXXXX) */
export function isValidMobile(v: any): boolean {
  return /^05\d{9}$/.test(String(v ?? ''));
}

export const PHONE_PATTERN = '05[0-9]{9}';
export const PHONE_TITLE = 'Cep telefonunuzu 05 ile başlayan 11 hane olarak yazın (ör. 05321234567)';
