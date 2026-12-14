import { requireAdmin } from '@/lib/auth/adminGuard';
import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';
import { logAuditAction } from '@/lib/services/auditLogger';
import { isCancelledOrderStatus } from '@/lib/services/orderWorkflow';
import { releasePromotionUsage } from '@/lib/services/promotions';
import { releaseOutletSale } from '@/lib/services/outlet';
import { buildProductLookup, enrichOrderItem } from '@/lib/services/orderItemView';
import { matchProvince } from '@/lib/utils/turkeyProvinces';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const __adminGuard = await requireAdmin(req);
  if (__adminGuard.response) return __adminGuard.response;
  const db = dbRepo.read();
  const searchId = String(params.id);
  const order = db.orders?.find((o: any) => String(o.id) === searchId || String(o.order_number) === searchId);

  if (!order) {
    return NextResponse.json({ message: 'Sipariş bulunamadı.' }, { status: 404 });
  }

  const lookup = buildProductLookup(db);
  const items = (db.order_items?.filter((i: any) => String(i.order_id) === String(order.id) || String(i.order_id) === String(order.order_number)) || [])
    .map((i: any) => enrichOrderItem(i, lookup));
  const history = db.order_status_history?.filter((h: any) => String(h.order_id) === String(order.id) || String(h.order_id) === String(order.order_number)) || [];

  return NextResponse.json(
    {
      order,
      items,
      history,
    },
    {
      headers: {
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
      },
    }
  );
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const __adminGuard = await requireAdmin(req);
  if (__adminGuard.response) return __adminGuard.response;
  try {
    const body = await req.json();
    const db = dbRepo.read();
    const searchId = String(params.id);
    const orderIdx = db.orders?.findIndex((o: any) => String(o.id) === searchId || String(o.order_number) === searchId);

    if (orderIdx === -1 || orderIdx === undefined) {
      return NextResponse.json({ message: 'Sipariş bulunamadı.' }, { status: 404 });
    }

    if (body.print_status !== undefined) {
      db.orders[orderIdx].print_status = body.print_status;
    }
    if (body.status !== undefined) {
      const previousStatus = db.orders[orderIdx].status;
      db.orders[orderIdx].status = body.status;
      // İptal / iade: kupon-kampanya kullanımını ve outlet parçasını serbest bırak
      if (isCancelledOrderStatus(body.status) && !isCancelledOrderStatus(previousStatus)) {
        releasePromotionUsage(db, db.orders[orderIdx]);
        releaseOutletSale(db, db.orders[orderIdx]);
      }
    }

    // Havale / kapıda ödeme onayı (sipariş listesindeki "Onayla" düğmesi)
    if (body.confirm_payment === true) {
      const o = db.orders[orderIdx];
      const method = String(o.payment_method || '').toLowerCase();
      const isTransfer = ['bank_transfer', 'bacs', 'havale', 'eft'].some((k) => method.includes(k));
      o.payment_confirmed = 1;
      o.payment_confirmed_at = new Date().toISOString();
      o.payment_confirmed_by = __adminGuard.admin?.full_name || __adminGuard.admin?.email || 'Yönetici';
      // Havale/EFT onaylanınca ödeme alınmış sayılır (ciroya girer). Kapıda ödemede tahsilat teslimatta olur.
      if (isTransfer) o.payment_status = 'paid';
      if (!db.order_status_history) db.order_status_history = [];
      db.order_status_history.unshift({
        id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        order_id: o.id,
        old_status: o.status,
        new_status: o.status,
        changed_by: o.payment_confirmed_by,
        notes: isTransfer ? 'Havale/EFT ödemesi onaylandı.' : 'Kapıda ödemeli sipariş onaylandı.',
        created_at: new Date().toISOString(),
      });
    }

    // Teslimat adresi düzeltme (sipariş detayındaki "Adresi Düzelt")
    if (body.shipping_address && typeof body.shipping_address === 'object') {
      const o = db.orders[orderIdx];
      const parse = (v: any) => {
        if (!v) return null;
        if (typeof v === 'string') {
          try {
            return JSON.parse(v);
          } catch {
            return null;
          }
        }
        return v;
      };
      const str = (v: any, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
      const a = body.shipping_address;
      const oldShip = parse(o.shipping_address) || {};
      const city = matchProvince(a.city) || str(a.city, 40);
      const district = str(a.district, 60);
      const addressLine = str(a.addressLine, 300);
      if (!city || !district || !addressLine) throw new Error('İl, ilçe ve açık adres boş olamaz.');
      const fields = {
        fullName: str(a.fullName, 100) || oldShip.fullName || o.customer_name || '',
        phone: str(a.phone, 25) || oldShip.phone || o.customer_phone || '',
        city,
        district,
        addressLine,
        postalCode: str(a.postalCode, 10),
      };
      const newShip = { ...oldShip, ...fields };
      o.shipping_address = newShip;

      const oldBill = parse(o.billing_address);
      if (body.apply_to_billing) {
        o.billing_address = oldBill
          ? { ...oldBill, city, district, addressLine, postalCode: fields.postalCode, ...(oldBill.isCorporate || oldBill.companyName ? {} : { fullName: fields.fullName }) }
          : { ...newShip };
      }
      // İş kağıdında görünen alıcı adı / telefonu eski teslimat bilgisiyle aynıysa onları da güncelle
      if (!o.customer_name || o.customer_name === oldShip.fullName) o.customer_name = fields.fullName;
      if (!o.customer_phone || o.customer_phone === oldShip.phone) o.customer_phone = fields.phone;

      if (!db.order_status_history) db.order_status_history = [];
      const fmt = (x: any) => [x.addressLine, `${x.district || ''} / ${x.city || ''}`, x.phone].filter(Boolean).join(' · ');
      db.order_status_history.unshift({
        id: `hist-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        order_id: o.id,
        old_status: o.status,
        new_status: o.status,
        changed_by: __adminGuard.admin?.full_name || __adminGuard.admin?.email || 'Yönetici',
        notes: `Teslimat adresi düzeltildi. Eski: ${fmt(oldShip)} → Yeni: ${fmt(newShip)}`,
        created_at: new Date().toISOString(),
      });
    }

    db.orders[orderIdx].updated_at = new Date().toISOString();
    dbRepo.write(db);

    logAuditAction({
      adminEmail: 'admin@bursakumasdunyasi.com',
      action: 'ORDER_UPDATE',
      details: `Sipariş #${db.orders[orderIdx].order_number} güncellendi: ${JSON.stringify(body)}`,
    });

    return NextResponse.json(
      { success: true, order: db.orders[orderIdx] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Güncelleme başarısız.' }, { status: 400 });
  }
}

export async function DELETE(req: Request, { params }: { params: { id: string } }) {
  const __adminGuard = await requireAdmin(req);
  if (__adminGuard.response) return __adminGuard.response;
  try {
    const db = dbRepo.read();
    const searchId = String(params.id);
    const targetOrder = db.orders?.find((o: any) => String(o.id) === searchId || String(o.order_number) === searchId);

    if (!targetOrder) {
      return NextResponse.json({ message: 'Sipariş bulunamadı veya zaten silinmiş.' }, { status: 404 });
    }

    const targetId = String(targetOrder.id);
    const targetOrderNum = String(targetOrder.order_number);
    const idsToDelete = new Set([targetId, targetOrderNum]);

    db.orders = (db.orders || []).filter((o: any) => !idsToDelete.has(String(o.id)) && !idsToDelete.has(String(o.order_number)));
    db.order_items = (db.order_items || []).filter((i: any) => !idsToDelete.has(String(i.order_id)));
    db.order_status_history = (db.order_status_history || []).filter((h: any) => !idsToDelete.has(String(h.order_id)));
    
    if (db.payments) {
      db.payments = db.payments.filter((p: any) => !idsToDelete.has(String(p.order_id)));
    }
    if (db.shipping_logs) {
      db.shipping_logs = db.shipping_logs.filter((s: any) => !idsToDelete.has(String(s.order_id)));
    }
    if (db.invoice_logs) {
      db.invoice_logs = db.invoice_logs.filter((inv: any) => !idsToDelete.has(String(inv.order_id)));
    }

    dbRepo.write(db);

    logAuditAction({
      adminEmail: 'admin@bursakumasdunyasi.com',
      action: 'ORDER_DELETE',
      details: `Sipariş silindi: #${targetOrder.order_number} (${targetOrder.customer_name})`,
    });

    return NextResponse.json(
      { success: true, message: 'Sipariş silindi.', deletedId: targetId },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Silme işlemi başarısız.' }, { status: 400 });
  }
}
