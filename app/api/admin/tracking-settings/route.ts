import { NextRequest, NextResponse } from 'next/server';
import { readDb, writeDb } from '@/lib/db/repo';
import { getAuthenticatedUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

const EMPTY = {
  meta_pixel_id: '',
  meta_capi_token: '',
  meta_test_code: '',
  ga4_measurement_id: '',
  gtm_id: '',
  google_ads_conversion_id: '',
  google_ads_conversion_label: '',
  is_active: 1,
};

/**
 * Site herkese yalnızca tarayıcıda gereken kimlikleri verir (Pixel ID, GA4, GTM, Google Ads).
 * Meta Conversions API anahtarı (token) yalnızca yönetici girişiyle görülebilir.
 */
export async function GET(req: NextRequest) {
  try {
    const db = readDb();
    const settings = { ...EMPTY, ...(db.tracking_settings || {}) };
    const auth = await getAuthenticatedUser(req).catch(() => null);
    if (auth?.role === 'admin') return NextResponse.json({ settings }, { headers: { 'Cache-Control': 'no-store' } });
    const { meta_capi_token, meta_test_code, ...publicSettings } = settings;
    return NextResponse.json(
      { settings: { ...publicSettings, meta_test_code: '' } },
      { headers: { 'Cache-Control': 'public, max-age=60' } }
    );
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await getAuthenticatedUser(req).catch(() => null);
  if (auth?.role !== 'admin') {
    return NextResponse.json({ error: 'Bu işlem için yönetici girişi gereklidir.' }, { status: 401 });
  }
  try {
    const body = await req.json();
    const db = readDb();
    const current = { ...EMPTY, ...(db.tracking_settings || {}) };
    const clean = (v: any) => String(v ?? '').trim();

    db.tracking_settings = {
      meta_pixel_id: clean(body.meta_pixel_id).replace(/\D/g, ''),
      // Token alanı boş gönderilirse kayıtlı token korunur
      meta_capi_token: clean(body.meta_capi_token) || current.meta_capi_token,
      meta_test_code: clean(body.meta_test_code),
      ga4_measurement_id: clean(body.ga4_measurement_id),
      gtm_id: clean(body.gtm_id),
      google_ads_conversion_id: clean(body.google_ads_conversion_id),
      google_ads_conversion_label: clean(body.google_ads_conversion_label),
      is_active: body.is_active ? 1 : 0,
    };

    writeDb(db);
    return NextResponse.json({ success: true, settings: db.tracking_settings });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
