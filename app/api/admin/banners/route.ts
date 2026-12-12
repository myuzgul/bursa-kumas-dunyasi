import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { logAuditAction } from '@/lib/services/auditLogger';
import { getBanners, saveBanners, getBannerStats, flushBannerStats, BANNER_SIZES, MOBILE_MAX_BANNERS } from '@/lib/services/banners';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const banners = getBanners();
  return NextResponse.json(
    {
      banners,
      stats: getBannerStats(banners.map((b) => b.id)),
      sizes: BANNER_SIZES,
      mobileMax: MOBILE_MAX_BANNERS,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

/** Tüm bannerları (sırasıyla) kaydeder. */
export async function PUT(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json();
    if (!Array.isArray(body.banners)) {
      return NextResponse.json({ message: 'Geçersiz veri.' }, { status: 400 });
    }
    const banners = saveBanners(body.banners);
    flushBannerStats();
    logAuditAction({
      adminEmail: guard.admin?.email || 'admin',
      adminId: guard.admin?.id,
      action: 'HOME_BANNERS_UPDATE',
      details: `Anasayfa bannerları güncellendi (${banners.length} banner).`,
    });
    return NextResponse.json({ success: true, banners, stats: getBannerStats(banners.map((b) => b.id)) });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Kaydedilemedi.' }, { status: 400 });
  }
}
