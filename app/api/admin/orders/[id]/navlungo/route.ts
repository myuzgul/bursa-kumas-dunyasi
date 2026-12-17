import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { logAuditAction } from '@/lib/services/auditLogger';
import { updateOrderStatus } from '@/lib/services/orderWorkflow';
import {
  cancelPost, checkPost, createPost, findCarrier, getBarcode, getNavlungoSettings, manualCarrier, normalizeCarrierKey, resolveCarrier, suggestDesi,
} from '@/lib/services/navlungo';

export const dynamic = 'force-dynamic';

/** Gönderi Navlungo panelinden iptal edilmiş mi? (sitede iptal kaydı olmasa bile) */
async function cancelledOnNavlungo(postNumber: string): Promise<boolean> {
  try {
    const st = await checkPost(postNumber);
    const name = String(st.status_name || '').toLocaleLowerCase('tr');
    return name.includes('iptal') || name.includes('cancel');
  } catch (err: any) {
    // Navlungo gönderiyi artık bulamıyorsa iptal edilmiş sayılır
    return Number(err?.status) === 404 || /bulunamad|not found/i.test(String(err?.message || ''));
  }
}

function markCancelled(o: any) {
  o.navlungo = { ...o.navlungo, cancelled_at: new Date().toISOString() };
  o.tracking_number = '';
  o.tracking_url = '';
}

function findOrder(db: any, id: string) {
  return (db.orders || []).find((o: any) => String(o.id) === id || String(o.order_number) === id);
}

/** Siparişin kargo bilgisi + önerilen desi + seçilebilir firmalar */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const db = dbRepo.read();
  const order = findOrder(db, String(params.id));
  if (!order) return NextResponse.json({ message: 'Sipariş bulunamadı.' }, { status: 404 });
  const s = getNavlungoSettings(db);
  const meters = (db.order_items || [])
    .filter((i: any) => i.order_id === order.id)
    .reduce((a: number, i: any) => a + (Number(i.meter_quantity) || 0), 0);
  return NextResponse.json(
    {
      configured: Boolean(s.is_active && s.username && s.sender_address_id),
      navlungo: order.navlungo || null,
      // Müşteri elle kesilen bir firma seçtiyse (ör. DHL/MNG) panel bunu gösterir
      manual_carrier: manualCarrier(order.shipping_carrier_key)?.label || null,
      tracking_number: order.tracking_number || '',
      status: order.status,
      carrier_key: s.carriers.some((c) => c.key === normalizeCarrierKey(order.shipping_carrier_key))
        ? normalizeCarrierKey(order.shipping_carrier_key)
        : s.default_carrier,
      // Taşıyıcı numarası girilmemiş firmalar gönderi anında Navlungo'dan adla bulunur
      carriers: s.carriers.filter((c) => c.is_active === 1).map((c) => ({ key: c.key, label: c.label, cod: c.cod, ready: true })),
      suggested_desi: suggestDesi(meters, s),
      total_meters: meters,
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

/**
 * { action: 'create', carrier_key, desi, package_count, note, mark_shipped }
 * { action: 'barcode' } | { action: 'check' } | { action: 'cancel' }
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const body = await req.json().catch(() => ({}));
  const id = String(params.id);

  try {
    // Elle kesilen kargo (ör. DHL/MNG şubesi): takip numarası girilir, sipariş "Kargoya Verildi" olur
    if (body.action === 'manual_ship') {
      const db = dbRepo.read();
      const order = findOrder(db, id);
      if (!order) throw new Error('Sipariş bulunamadı.');
      const mc = manualCarrier(body.carrier_key || order.shipping_carrier_key) || manualCarrier('dhl');
      const tracking = String(body.tracking_number || '').replace(/\s+/g, '').slice(0, 40);
      order.carrier_name = mc?.label || order.carrier_name;
      order.shipping_carrier_key = mc?.key || order.shipping_carrier_key;
      if (tracking) {
        order.tracking_number = tracking;
        order.tracking_url = '';
      }
      order.updated_at = new Date().toISOString();
      dbRepo.write(db);
      logAuditAction({
        adminEmail: guard.admin?.email || 'admin',
        adminId: guard.admin?.id,
        action: 'MANUAL_SHIP',
        details: `#${order.order_number} ${order.carrier_name} ile elle kargoya verildi${tracking ? ` (takip: ${tracking})` : ''}.`,
      });
      if (order.status !== 'Kargoya_Verildi') {
        await updateOrderStatus(order.id, 'Kargoya_Verildi', guard.admin?.full_name || guard.admin?.email || 'Yönetici', `${order.carrier_name} ile kargoya verildi (şube).`);
      }
      return NextResponse.json({ success: true, tracking_number: tracking });
    }

    const s = getNavlungoSettings();
    if (!s.is_active) throw new Error('Navlungo entegrasyonu kapalı. Admin > Navlungo Kargo sayfasından açın.');

    if (body.action === 'create') {
      let db = dbRepo.read();
      let order = findOrder(db, id);
      if (!order) throw new Error('Sipariş bulunamadı.');
      if (order.navlungo?.post_number && !order.navlungo?.cancelled_at) {
        // Navlungo panelinden iptal edildiyse sitede de iptal sayılır ve yeni gönderi açılır
        if (await cancelledOnNavlungo(order.navlungo.post_number)) {
          db = dbRepo.read();
          order = findOrder(db, id);
          markCancelled(order);
          dbRepo.write(db);
        } else {
          throw new Error(`Bu sipariş için zaten gönderi var (${order.navlungo.post_number}). Yenisi için önce iptal edin.`);
        }
      }
      const mc = manualCarrier(body.carrier_key || order.shipping_carrier_key);
      if (mc) {
        throw new Error(`Müşteri ${mc.label} seçti: bu gönderi şube tarafından elle kesilecek. Kesildikten sonra sipariş detayından takip numarasını girip "Kargoya Verildi" yapın.`);
      }
      const picked = findCarrier(body.carrier_key || order.shipping_carrier_key || s.default_carrier) || findCarrier(s.default_carrier);
      if (!picked) throw new Error('Kargo firması seçilmedi.');
      const carrier = await resolveCarrier(picked, s);

      const attempt = Number(order.navlungo_attempt || 0);
      const result = await createPost({
        order: { ...order, navlungo_attempt: attempt },
        carrier,
        desi: Math.max(0.1, Number(body.desi) || s.min_desi),
        packageCount: Number(body.package_count) || 1,
        note: body.note,
      });

      // Gönderi açıldı: siparişe yaz (taze veriyle)
      db = dbRepo.read();
      order = findOrder(db, id);
      order.navlungo = {
        post_number: result.post_number,
        reference_id: result.reference_id,
        tracking_url: result.tracking_url,
        barcode_url: result.barcode_url,
        carrier_key: carrier.key,
        carrier_id: carrier.carrier_id,
        carrier_name: carrier.label,
        desi: result.request.post.desi,
        package_count: result.request.post.package_count,
        cod_amount: result.request.post.price || 0,
        created_at: new Date().toISOString(),
        created_by: guard.admin?.email || 'admin',
      };
      order.navlungo_attempt = attempt + 1;
      order.shipping_carrier_key = carrier.key;
      order.carrier_name = carrier.label;
      order.tracking_number = result.post_number;
      order.tracking_url = result.tracking_url;
      order.updated_at = new Date().toISOString();
      dbRepo.write(db);

      logAuditAction({
        adminEmail: guard.admin?.email || 'admin',
        adminId: guard.admin?.id,
        action: 'NAVLUNGO_CREATE',
        details: `#${order.order_number} için ${carrier.label} gönderisi açıldı (${result.post_number}).`,
      });

      if (body.mark_shipped !== false && order.status !== 'Kargoya_Verildi') {
        await updateOrderStatus(order.id, 'Kargoya_Verildi', guard.admin?.full_name || 'Yönetici',
          `${carrier.label} gönderisi Navlungo üzerinden oluşturuldu (${result.post_number}).`);
      }
      return NextResponse.json({ success: true, navlungo: order.navlungo });
    }

    const db = dbRepo.read();
    const order = findOrder(db, id);
    if (!order) throw new Error('Sipariş bulunamadı.');
    const postNumber = order.navlungo?.post_number;
    if (!postNumber) throw new Error('Bu sipariş için Navlungo gönderisi yok.');

    if (body.action === 'barcode') {
      const b = await getBarcode(postNumber);
      if (b.barcode_url) {
        const fresh = dbRepo.read();
        const o = findOrder(fresh, id);
        o.navlungo = { ...o.navlungo, barcode_url: b.barcode_url };
        dbRepo.write(fresh);
      }
      return NextResponse.json({ success: true, barcode_url: b.barcode_url, barcode_pdf: b.barcode_url ? '' : b.barcode_pdf });
    }

    if (body.action === 'check') {
      const st = await checkPost(postNumber);
      const fresh = dbRepo.read();
      const o = findOrder(fresh, id);
      o.navlungo = {
        ...o.navlungo,
        status_code: st.status_code,
        status_name: st.status_name,
        carrier_tracking_code: st.carrier_tracking_code,
        carrier_tracking_url: st.carrier_tracking_url,
        carrier_error_message: st.carrier_error_message,
        checked_at: new Date().toISOString(),
      };
      if (st.carrier_tracking_url) o.tracking_url = st.carrier_tracking_url;
      else if (st.tracking_url) o.tracking_url = st.tracking_url;
      if (st.carrier_tracking_code) o.carrier_tracking_code = st.carrier_tracking_code;
      dbRepo.write(fresh);
      return NextResponse.json({ success: true, status: st, navlungo: o.navlungo });
    }

    if (body.action === 'cancel') {
      try {
        await cancelPost(postNumber);
      } catch (err) {
        // Navlungo panelinden zaten iptal edildiyse sitede de iptal olarak işaretle
        if (!(await cancelledOnNavlungo(postNumber))) throw err;
      }
      const fresh = dbRepo.read();
      const o = findOrder(fresh, id);
      markCancelled(o);
      dbRepo.write(fresh);
      logAuditAction({
        adminEmail: guard.admin?.email || 'admin',
        adminId: guard.admin?.id,
        action: 'NAVLUNGO_CANCEL',
        details: `#${o.order_number} Navlungo gönderisi iptal edildi (${postNumber}).`,
      });
      return NextResponse.json({ success: true, navlungo: o.navlungo });
    }

    throw new Error('Geçersiz işlem.');
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'İşlem başarısız.' }, { status: 400 });
  }
}
