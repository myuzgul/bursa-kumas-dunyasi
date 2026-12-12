import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { buildSalesReport, saveReportSettings, trDayKey } from '@/lib/services/salesReport';

export const dynamic = 'force-dynamic';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** GET ?start=YYYY-MM-DD&end=YYYY-MM-DD&group=day|week|month&scope=valid|paid */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const { searchParams } = new URL(req.url);
  const today = trDayKey(Date.now());
  const start = DATE_RE.test(searchParams.get('start') || '') ? (searchParams.get('start') as string) : `${today.slice(0, 7)}-01`;
  const end = DATE_RE.test(searchParams.get('end') || '') ? (searchParams.get('end') as string) : today;
  try {
    const report = buildSalesReport({
      start,
      end,
      group: (searchParams.get('group') as any) || 'day',
      scope: (searchParams.get('scope') as any) || 'valid',
    });
    return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Rapor hazırlanamadı.' }, { status: 400 });
  }
}

/** Kâr hesabı ayarları (kargo gideri, kart komisyonu, KDV). */
export async function PUT(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json();
    const settings = saveReportSettings({
      shipping_cost_per_order: Number(body.shipping_cost_per_order),
      card_commission_pct: Number(body.card_commission_pct),
      vat_rate: Number(body.vat_rate),
      profit_excl_vat: body.profit_excl_vat ? 1 : 0,
    });
    return NextResponse.json({ success: true, settings });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Kaydedilemedi.' }, { status: 400 });
  }
}
