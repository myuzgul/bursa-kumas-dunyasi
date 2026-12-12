import { recordBannerEvent } from '@/lib/services/banners';

export const dynamic = 'force-dynamic';

/**
 * Banner tıklama / gösterim kaydı (navigator.sendBeacon ile gelir).
 * Sadece bellekteki sayaçlar artar; dakikada bir ayrı bir dosyaya yazılır.
 */
export async function POST(req: Request) {
  try {
    const raw = await req.text();
    if (raw.length > 2000) return new Response(null, { status: 413 });
    const body = JSON.parse(raw || '{}');
    const type = body.type === 'click' ? 'click' : body.type === 'view' ? 'view' : null;
    const id = typeof body.id === 'string' ? body.id.slice(0, 80) : '';
    if (type && id) {
      const xff = req.headers.get('x-forwarded-for') || '';
      const ip = (req.headers.get('x-real-ip') || xff.split(',')[0] || '').trim();
      const ua = req.headers.get('user-agent') || '';
      recordBannerEvent(id, type, `${ip}|${ua.slice(0, 120)}`, ua);
    }
  } catch {
    // izleme hataları sessizce yok sayılır
  }
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
}
