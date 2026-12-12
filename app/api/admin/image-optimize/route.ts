import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { readDb } from '@/lib/db/repo';
import { logAuditAction } from '@/lib/services/auditLogger';
import {
  collectImageUrls, getImageJob, getLastImageJob, getRunningImageJob, getSharpError, isWebpAvailable, startImageJob,
} from '@/lib/services/imageOptimizer';

export const dynamic = 'force-dynamic';

/** Durum: dönüştürücü kurulu mu, kaç görsel bekliyor, son iş. GET ?job=... ile tek iş. */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get('job');
  if (jobId) {
    return NextResponse.json({ job: getImageJob(jobId) }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const { local, remote } = collectImageUrls(readDb());
  return NextResponse.json(
    {
      available: isWebpAvailable(),
      error: getSharpError(),
      pending: { local: local.length, remote: remote.length },
      job: getRunningImageJob() || getLastImageJob(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

/** Dönüştürmeyi başlatır: { includeRemote: boolean } */
export async function POST(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json().catch(() => ({}));
    const job = startImageJob({ includeRemote: body.includeRemote !== false });
    logAuditAction({
      adminEmail: guard.admin?.email || 'admin',
      adminId: guard.admin?.id,
      action: 'IMAGE_WEBP_CONVERT',
      details: `Görseller WebP'ye çevriliyor (canlı site görselleri: ${job.includeRemote ? 'dahil' : 'hariç'}).`,
    });
    return NextResponse.json({ success: true, job });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Başlatılamadı.' }, { status: 400 });
  }
}
