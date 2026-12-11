import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { logAuditAction } from '@/lib/services/auditLogger';
import { getSections, saveSections, importHomepageLayout, normalizeSection } from '@/lib/services/homepageSections';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const db = dbRepo.read();
  const featured = (db.products || []).filter((p: any) => p.is_active === 1 && p.is_featured === 1).length;
  return NextResponse.json(
    {
      sections: getSections(db),
      showcase: { title: (db as any).showcase_settings?.title || 'Öne Çıkan Kumaşlarımız', count: featured },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

/** Tüm bölümleri (sırasıyla) kaydeder. */
export async function PUT(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json();
    if (!Array.isArray(body.sections)) {
      return NextResponse.json({ message: 'Geçersiz veri.' }, { status: 400 });
    }
    const sections = saveSections(
      body.sections.map((s: any, i: number) => normalizeSection({ ...s, updated_at: new Date().toISOString() }, i))
    );
    logAuditAction({
      adminEmail: guard.admin?.email || 'admin',
      adminId: guard.admin?.id,
      action: 'HOMEPAGE_SECTIONS_UPDATE',
      details: `Anasayfa bölümleri güncellendi (${sections.length} bölüm).`,
    });
    return NextResponse.json({ success: true, sections });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Kaydedilemedi.' }, { status: 400 });
  }
}

/** Canlı mağaza anasayfasının düzenini içe aktarır. */
export async function POST(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json().catch(() => ({}));
    if (body.action !== 'import') return NextResponse.json({ message: 'Geçersiz işlem.' }, { status: 400 });
    const result = await importHomepageLayout({ url: body.url, replaceShowcase: body.replaceShowcase !== false });
    logAuditAction({
      adminEmail: guard.admin?.email || 'admin',
      adminId: guard.admin?.id,
      action: 'HOMEPAGE_IMPORT',
      details: `Canlı site anasayfa düzeni içe aktarıldı (${result.sections.length} bölüm).`,
    });
    return NextResponse.json({ success: true, result, sections: getSections() });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'İçe aktarılamadı.' }, { status: 400 });
  }
}
