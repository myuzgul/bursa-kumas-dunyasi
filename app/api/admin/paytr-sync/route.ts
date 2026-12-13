import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { reconcileCardOrders } from '@/lib/services/orderWorkflow';

export const dynamic = 'force-dynamic';

/**
 * Kart ödemelerini PayTR ile eşitle (yönetici):
 * https://bursakumasdunyasi.com/api/admin/paytr-sync
 * PayTR'de ödenmiş ama sitede görünmeyen siparişleri bulup "ödendi" yapar.
 */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const r = await reconcileCardOrders();
  return NextResponse.json(
    {
      kontrol_edilen: r.checked,
      kurtarilan_siparisler: r.recovered,
      iptal_edilenler: r.cancelled,
      uyarilar: r.errors,
      mesaj: r.recovered.length
        ? `${r.recovered.length} sipariş PayTR'de ödenmiş olarak bulundu ve sisteme düşürüldü.`
        : "PayTR'de ödenmiş olup sistemde eksik görünen sipariş bulunamadı.",
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
