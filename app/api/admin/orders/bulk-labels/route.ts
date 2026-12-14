import { requireAdmin } from '@/lib/auth/adminGuard';
import { dbRepo } from '@/lib/db/repo';
import { getBarcode } from '@/lib/services/navlungo';
import { PDFDocument } from 'pdf-lib';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

async function fetchPdf(url: string): Promise<Uint8Array | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(url, { signal: ctrl.signal, redirect: 'follow' });
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    return isPdf(buf) ? buf : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function isPdf(b: Uint8Array) {
  return b.length > 4 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
}

/**
 * Seçilen siparişlerin Navlungo kargo etiketlerini tek PDF'te birleştirir.
 * POST { ids: string[] } → application/pdf  (atlananlar X-Skipped başlığında)
 */
export async function POST(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;

  const body = await req.json().catch(() => ({}));
  const ids: string[] = Array.isArray(body.ids) ? body.ids.map(String).slice(0, 200) : [];
  if (!ids.length) return Response.json({ message: 'Sipariş seçilmedi.' }, { status: 400 });

  const slices = dbRepo.readOrderSlices();
  const orders: any[] = (slices ? slices.orders : dbRepo.read().orders) || [];
  const byKey = new Map<string, any>();
  for (const o of orders) {
    byKey.set(String(o.id), o);
    byKey.set(String(o.order_number), o);
  }

  const out = await PDFDocument.create();
  const skipped: string[] = [];
  let added = 0;

  for (const id of ids) {
    const o = byKey.get(id);
    const no = o?.order_number || id;
    const post = o?.navlungo?.post_number;
    if (!o || !post || o.navlungo?.cancelled_at) {
      skipped.push(`#${no}: kargo kaydı yok`);
      continue;
    }
    try {
      let bytes: Uint8Array | null = null;
      if (o.navlungo.barcode_url) bytes = await fetchPdf(o.navlungo.barcode_url);
      if (!bytes) {
        const b = await getBarcode(post);
        if (b.barcode_url) bytes = await fetchPdf(b.barcode_url);
        if (!bytes && b.barcode_pdf) {
          const buf = new Uint8Array(Buffer.from(String(b.barcode_pdf), 'base64'));
          if (isPdf(buf)) bytes = buf;
        }
      }
      if (!bytes) {
        skipped.push(`#${no}: etiket henüz hazır değil`);
        continue;
      }
      const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach((p) => out.addPage(p));
      added++;
    } catch (err: any) {
      skipped.push(`#${no}: ${String(err?.message || 'etiket alınamadı').slice(0, 120)}`);
    }
  }

  if (!added) {
    return Response.json({ message: 'Yazdırılacak etiket bulunamadı.', skipped }, { status: 404 });
  }

  const pdf = await out.save();
  return new Response(pdf as any, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="kargo-etiketleri-${Date.now()}.pdf"`,
      'Cache-Control': 'no-store',
      'X-Label-Count': String(added),
      'X-Skipped': encodeURIComponent(JSON.stringify(skipped)),
    },
  });
}
