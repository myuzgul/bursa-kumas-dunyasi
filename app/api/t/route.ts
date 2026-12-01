import { ingestEvents } from '@/lib/services/liveStats';

export const dynamic = 'force-dynamic';

/**
 * Mağaza izleyicisinin olay paketi (navigator.sendBeacon ile gelir).
 * Yalnızca bellekteki sayaçlar güncellenir; ana veritabanına yazılmaz.
 */
export async function POST(req: Request) {
  try {
    const raw = await req.text();
    if (raw.length > 20000) return new Response(null, { status: 413 });
    const body = JSON.parse(raw || '{}');
    const xff = req.headers.get('x-forwarded-for') || '';
    const ip = (req.headers.get('x-real-ip') || xff.split(',')[0] || '').trim();
    const cookie = req.headers.get('cookie') || '';
    ingestEvents(body.v, body.e, {
      ua: req.headers.get('user-agent') || '',
      ip,
      host: (req.headers.get('host') || '').split(':')[0],
      isMember: /(?:^|;\s*)bkd_token=/.test(cookie),
    });
  } catch {
    // izleme hataları sessizce yok sayılır
  }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
