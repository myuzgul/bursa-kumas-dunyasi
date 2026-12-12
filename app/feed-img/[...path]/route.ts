import { NextResponse } from 'next/server';
import { feedImage } from '@/lib/services/legacyImages';

export const dynamic = 'force-dynamic';

/** Katalog görselleri: /feed-img/uploads/....jpg → sunucudaki görselin JPEG hali (Meta WebP kabul etmiyor) */
export async function GET(_req: Request, { params }: { params: { path: string[] } }) {
  const img = await feedImage((params.path || []).join('/'));
  if (!img) return new NextResponse('Not Found', { status: 404 });
  return new NextResponse(img.body, {
    headers: { 'Content-Type': img.type, 'Cache-Control': 'public, max-age=2592000' },
  });
}
