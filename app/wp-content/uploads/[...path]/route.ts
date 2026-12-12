import { NextResponse } from 'next/server';
import { buildMetaFeedXml } from '@/lib/services/metaFeed';
import { legacyUpload } from '@/lib/services/legacyImages';

export const dynamic = 'force-dynamic';

/**
 * Eski WordPress yükleme klasörü adresleri:
 *  - /wp-content/uploads/wpwoof-feed/xml/aktif-katalog.xml → Meta kataloğu (aynı adres, aynı kimlikler)
 *  - /wp-content/uploads/2026/10/xxx.jpeg                  → ürün görselinin sunucudaki kopyası (JPEG)
 */
export async function GET(_req: Request, { params }: { params: { path: string[] } }) {
  const parts = (params.path || []).map((p) => decodeURIComponent(p));
  const rel = parts.join('/');

  if (parts[0] === 'wpwoof-feed' && /\.xml$/i.test(rel)) {
    return new NextResponse(buildMetaFeedXml(), {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=600',
      },
    });
  }

  const img = await legacyUpload(rel);
  if (!img) return new NextResponse('Not Found', { status: 404 });
  return new NextResponse(img.body, {
    headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=2592000' },
  });
}
