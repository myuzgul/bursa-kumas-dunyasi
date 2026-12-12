import { NextResponse } from 'next/server';
import { buildMetaFeedXml } from '@/lib/services/metaFeed';

export const dynamic = 'force-dynamic';

/** Meta kataloğu (eski adresle aynı içerik): /api/feeds/meta-catalog */
export async function GET() {
  return new NextResponse(buildMetaFeedXml(), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=600' },
  });
}
