import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { logAuditAction } from '@/lib/services/auditLogger';
import { getNavlungoSettings, saveNavlungoSettings, testConnection } from '@/lib/services/navlungo';

export const dynamic = 'force-dynamic';

function safe(s: any) {
  const { password, ...rest } = s;
  return { ...rest, has_password: Boolean(password) };
}

export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  return NextResponse.json({ settings: safe(getNavlungoSettings()) }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json();
    const settings = saveNavlungoSettings({
      is_active: body.is_active ? 1 : 0,
      test_mode: body.test_mode ? 1 : 0,
      username: String(body.username || '').trim(),
      password: body.password ? String(body.password) : '',
      sender_address_id: String(body.sender_address_id || '').trim(),
      post_type: Number(body.post_type) === 1 ? 1 : 2,
      desi_per_meter: Number(body.desi_per_meter),
      min_desi: Number(body.min_desi),
      barcode_type: body.barcode_type,
      carriers: Array.isArray(body.carriers) ? body.carriers : undefined,
      default_carrier: body.default_carrier,
    });
    logAuditAction({
      adminEmail: guard.admin?.email || 'admin',
      adminId: guard.admin?.id,
      action: 'NAVLUNGO_SETTINGS_UPDATE',
      details: 'Navlungo kargo ayarları güncellendi.',
    });
    return NextResponse.json({ success: true, settings: safe(settings) });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Kaydedilemedi.' }, { status: 400 });
  }
}

/** { action: 'test' } → bağlantıyı dener, taşıyıcıları ve gönderici adreslerini döner */
export async function POST(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const result = await testConnection();
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Bağlantı kurulamadı.' }, { status: 400 });
  }
}
