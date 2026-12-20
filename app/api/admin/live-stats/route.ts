import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';
import { requireAdmin } from '@/lib/auth/adminGuard';
import {
  buildLiveReport,
  sendCartReminderEmail,
  logManualContact,
  updateLiveSettings,
  deleteCartRecord,
  sendTestEmail,
} from '@/lib/services/liveStats';

export const dynamic = 'force-dynamic';

// Siparişler ana veritabanından okunur; panel sık yenilendiği için 30 sn önbelleklenir
const g = globalThis as any;
function getOrders(): any[] {
  const now = Date.now();
  if (g.__bkdLiveOrders && now - g.__bkdLiveOrders.at < 30000) return g.__bkdLiveOrders.orders;
  const db = dbRepo.read();
  // Yarım kalan kart ödemelerinin nedeni (PayTR bildirimi sipariş geçmişine not olarak yazılır)
  const failNotes = new Map<string, string>();
  for (const h of db.order_status_history || []) {
    if (h && h.changed_by === 'Sistem (Kart ödemesi)' && h.order_id && !failNotes.has(h.order_id)) {
      const note = String(h.notes || '');
      const m = note.match(/PayTR ödemesi tamamlanmadı:\s*(.+)$/);
      failNotes.set(
        h.order_id,
        m ? m[1].trim().slice(0, 80) : /40 dakika/.test(note) ? 'Ödeme sayfasında bırakıldı (40 dk içinde ödeme yok)' : note.slice(0, 80)
      );
    }
  }
  const orders = (db.orders || []).map((o: any) => ({
    created_at: o.created_at,
    status: o.status,
    grand_total: o.grand_total,
    shipping_address: o.shipping_address,
    billing_address: o.billing_address,
    payment_method: o.payment_method,
    payment_status: o.payment_status,
    abandoned_card: o.abandoned_card,
    awaiting_payment: o.awaiting_payment,
    card_fail_reason: Number(o.abandoned_card) === 1 ? failNotes.get(o.id) || '' : '',
  }));
  g.__bkdLiveOrders = { at: now, orders };
  return orders;
}

export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const rangeParam = new URL(req.url).searchParams.get('range');
  const range = (['today', 'yesterday', '7d', '30d'] as const).find((r) => r === rangeParam) || 'today';
  const report = buildLiveReport({ range, orders: getOrders() });
  return NextResponse.json(report, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  try {
    const body = await req.json();
    switch (body.action) {
      case 'send_email': {
        const res = await sendCartReminderEmail(String(body.id || ''), 'admin');
        return NextResponse.json({ success: res.ok, message: res.ok ? 'Hatırlatma e-postası gönderildi.' : res.error }, { status: res.ok ? 200 : 400 });
      }
      case 'log_contact': {
        const ok = logManualContact(String(body.id || ''), body.channel === 'phone' ? 'phone' : 'whatsapp');
        return NextResponse.json({ success: ok });
      }
      case 'save_settings': {
        const settings = updateLiveSettings(body.settings || {});
        return NextResponse.json({ success: true, settings });
      }
      case 'delete_cart': {
        const ok = deleteCartRecord(String(body.id || ''));
        return NextResponse.json({ success: ok });
      }
      case 'test_email': {
        const to = String(body.to || guard.admin?.email || '').trim();
        if (!to) return NextResponse.json({ success: false, message: 'Alıcı e-posta adresi giriniz.' }, { status: 400 });
        const res = await sendTestEmail(to);
        return NextResponse.json({ success: res.ok, message: res.ok ? `Test e-postası ${to} adresine gönderildi.` : res.error }, { status: res.ok ? 200 : 400 });
      }
      default:
        return NextResponse.json({ success: false, message: 'Geçersiz işlem.' }, { status: 400 });
    }
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message || 'İşlem yapılamadı.' }, { status: 400 });
  }
}
