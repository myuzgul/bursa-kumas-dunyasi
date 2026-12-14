import { getPaymentMethodLabel } from '@/lib/utils/paymentMethod';
import { reconcileCardOrders } from '@/lib/services/orderWorkflow';
import { isHiddenCardOrder } from '@/lib/utils/orderFlags';
import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { dbRepo } from '@/lib/db/repo';
import { normalizeOrderAddresses } from '@/lib/utils/turkeyProvinces';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { buildProductLookup, enrichOrderItem } from '@/lib/services/orderItemView';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_CACHE = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

/** Sipariş zamanı (ms). Saat dilimi yazmayan kayıtlar Türkiye saati kabul edilir. */
function orderTime(o: any): number {
  const s = String(o?.created_at || '');
  if (!s) return 0;
  const hasTz = /[zZ]$|[+-]\d{2}:?\d{2}$/.test(s);
  const t = Date.parse(hasTz ? s : `${s.replace(' ', 'T')}+03:00`);
  return Number.isFinite(t) ? t : 0;
}

/**
 * "Çıktı Alınacaklar": 13 Aralık 2026'dan itibaren gelen, onaylanmış (ödendi veya havale/kapıda onaylandı),
 * henüz yazdırılmamış ve kargoya verilmemiş/iptal olmamış siparişler. Eski siparişler dahil edilmez.
 */
const PRINT_QUEUE_FROM = Date.parse('2026-12-13T00:00:00+03:00');
const CLOSED_STATUSES = new Set(['Kargoya_Verildi', 'Teslim_Edildi', 'Iptal_Edildi', 'Iade_Edildi', 'Iptal', 'Iade']);
function isToPrint(o: any): boolean {
  if (o.print_status === 'Yazdırıldı') return false;
  if (CLOSED_STATUSES.has(o.status)) return false;
  if (orderTime(o) < PRINT_QUEUE_FROM) return false;
  if (o.payment_status === 'paid' || Number(o.payment_confirmed) === 1) return true;
  // Kapıda ödemeli siparişler onay beklemeden çıktı sırasına düşer (tahsilat teslimatta)
  return /kap[ıi]da/i.test(getPaymentMethodLabel(o.payment_method));
}

type Index = { mtime: number; size: number; orders: any[]; itemsByOrder: Map<string, any[]> };
const g = globalThis as any;

/**
 * Siparişleri en yeniden eskiye sıralı tutar. Veritabanı dosyası değişmedikçe
 * her istekte 27 bin siparişi yeniden okuyup sıralamaz.
 */
function getIndex(): Index {
  const file = path.join(process.cwd(), 'data', 'bursakumas_db.json');
  let mtime = 0;
  let size = 0;
  try {
    const st = fs.statSync(file);
    mtime = st.mtimeMs;
    size = st.size;
  } catch {
    // dosya yoksa her seferinde okunur
  }
  const cached: Index | undefined = g.__bkdOrderIndex;
  if (cached && mtime && cached.mtime === mtime && cached.size === size) return cached;

  // Hızlı yol: veritabanı en son bu sunucu tarafından yazıldıysa, yazılan veri doğrudan kullanılır
  // (100 MB'lık dosyayı yeniden açıp kopyalamaya gerek yok). Değilse dosyadan okunur.
  let db: any = dbRepo.readOrderSlices();
  if (!db) {
    db = dbRepo.read();
    // Tek seferlik düzeltme: eski siteden gelen "TR34" gibi il kodlarını il adına çevir
    if (normalizeOrderAddresses(db) > 0) {
      dbRepo.write(db);
      const st = fs.statSync(file);
      mtime = st.mtimeMs;
      size = st.size;
    }
  }
  // Kartla ödemesi tamamlanmamış (yarıda bırakılmış) siparişler listede gösterilmez
  const orders = [...(db.orders || [])]
    .filter((o: any) => !isHiddenCardOrder(o))
    .map((o: any) => ({ o, t: orderTime(o) }))
    .sort((a, b) => b.t - a.t || String(b.o.order_number).localeCompare(String(a.o.order_number), 'tr', { numeric: true }))
    .map((x) => x.o);
  const itemsByOrder = new Map<string, any[]>();
  const lookup = buildProductLookup(db);
  for (const raw of db.order_items || []) {
    const it = enrichOrderItem(raw, lookup);
    const arr = itemsByOrder.get(it.order_id);
    if (arr) arr.push(it);
    else itemsByOrder.set(it.order_id, [it]);
  }
  const index = { mtime, size, orders, itemsByOrder };
  g.__bkdOrderIndex = index;
  return index;
}

const STATUS_GROUPS: Record<string, string[]> = {
  Hazirlaniyor: ['Hazirlaniyor', 'Uretimde'],
};

/**
 * GET /api/admin/orders-list
 *   ?page=1&limit=25        sayfalı liste (en yeni sipariş en üstte)
 *   &status=Siparis_Alindi  durum filtresi (all = hepsi)
 *   &q=...                  sipariş no / müşteri / telefon / e-posta araması
 *   ?ids=a,b,c              toplu yazdırma için belirli siparişler
 */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;

  // Yarıda bırakılmış kart siparişlerini en fazla 10 dakikada bir temizle (stok geri eklenir)
  const gAny = globalThis as any;
  if (!gAny.__bkdCardCleanupAt || Date.now() - gAny.__bkdCardCleanupAt > 5 * 60 * 1000) {
    gAny.__bkdCardCleanupAt = Date.now();
    // PayTR'ye sorarak: ödenmiş ama bildirimi gelmemiş kart siparişleri yakalanır, ödenmeyenler iptal edilir.
    // Liste yanıtını bekletmesin diye birkaç saniye sonra arka planda çalışır.
    setTimeout(() => {
      reconcileCardOrders().catch(() => {});
    }, 5000);
  }

  const { searchParams } = new URL(req.url);
  const index = getIndex();
  const pickItems = (list: any[]) => list.flatMap((o) => index.itemsByOrder.get(o.id) || []);

  // Belirli siparişler (toplu yazdırma)
  const idsParam = searchParams.get('ids');
  if (idsParam) {
    const ids = new Set(idsParam.split(',').map((s) => s.trim()).filter(Boolean));
    const orders = index.orders.filter((o) => ids.has(String(o.id)) || ids.has(String(o.order_number)));
    return NextResponse.json({ orders, items: pickItems(orders) }, { headers: NO_CACHE });
  }

  const page = Math.max(1, Math.floor(Number(searchParams.get('page')) || 1));
  const limit = Math.min(200, Math.max(5, Math.floor(Number(searchParams.get('limit')) || 25)));
  const status = searchParams.get('status') || 'all';
  const q = (searchParams.get('q') || '').trim().toLocaleLowerCase('tr-TR');
  const qDigits = q.replace(/\D/g, '');

  const counts = { all: index.orders.length, Hazirlaniyor: 0, Siparis_Alindi: 0, Kargoya_Verildi: 0, Cikti_Alinacak: 0 };
  for (const o of index.orders) {
    if (isToPrint(o)) counts.Cikti_Alinacak++;
    if (o.status === 'Hazirlaniyor' || o.status === 'Uretimde') counts.Hazirlaniyor++;
    else if (o.status === 'Siparis_Alindi') counts.Siparis_Alindi++;
    else if (o.status === 'Kargoya_Verildi') counts.Kargoya_Verildi++;
  }

  const printQueue = status === 'Cikti_Alinacak';
  const statuses = status === 'all' || printQueue ? null : new Set(STATUS_GROUPS[status] || [status]);
  const filtered = index.orders.filter((o) => {
    if (printQueue && !isToPrint(o)) return false;
    if (statuses && !statuses.has(o.status)) return false;
    if (!q) return true;
    if (String(o.order_number || '').toLocaleLowerCase('tr-TR').includes(q)) return true;
    if (String(o.customer_name || '').toLocaleLowerCase('tr-TR').includes(q)) return true;
    if (String(o.customer_email || '').toLowerCase().includes(q)) return true;
    if (qDigits.length >= 4 && String(o.customer_phone || '').replace(/\D/g, '').includes(qDigits)) return true;
    return false;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const orders = filtered.slice((safePage - 1) * limit, safePage * limit);

  return NextResponse.json(
    { orders, items: pickItems(orders), total, page: safePage, limit, totalPages, counts },
    { headers: NO_CACHE }
  );
}
