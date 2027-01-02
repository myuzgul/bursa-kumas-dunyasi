import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { getHourlyComparison } from '@/lib/services/reports';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

/** Dashboard saatlik karşılaştırma grafiği için veri (bugün vs dün) */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  return NextResponse.json(getHourlyComparison(), { headers: { 'Cache-Control': 'no-store' } });
}
