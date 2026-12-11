import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { startSyncJob, getJob, getRunningJob } from '@/lib/services/syncJobs';

export const dynamic = 'force-dynamic';

/** Aktarımı arka planda başlatır ve iş numarasını döner. */
export async function POST(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json().catch(() => ({}));
    const orderLimit = body.orderLimit === 0 || body.orderLimit === '0' ? 0 : Number(body.orderLimit) || 100;
    const job = startSyncJob({
      syncCategories: body.syncCategories ?? true,
      syncProducts: body.syncProducts ?? true,
      syncOrders: body.syncOrders ?? true,
      orderLimit,
      deactivateMissing: body.deactivateMissing ?? true,
      importHomepage: !!body.importHomepage,
      replaceShowcase: body.replaceShowcase ?? true,
      ck: body.ck,
      cs: body.cs,
      url: body.url,
    });
    return NextResponse.json({ success: true, job });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message || 'Aktarım başlatılamadı.' }, { status: 500 });
  }
}

/** İlerleme sorgusu: ?job=<id> (boşsa çalışan iş) */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const id = new URL(req.url).searchParams.get('job');
  const job = id ? getJob(id) : getRunningJob();
  return NextResponse.json({ success: true, job }, { headers: { 'Cache-Control': 'no-store' } });
}
