import { requireAdmin } from '@/lib/auth/adminGuard';
import { NextResponse } from 'next/server';
import { updateOrderStatus } from '@/lib/services/orderWorkflow';

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const __adminGuard = await requireAdmin(req);
  if (__adminGuard.response) return __adminGuard.response;
  try {
    const body = await req.json();
    const updated = await updateOrderStatus(
      params.id,
      body.status,
      body.adminName || 'Yönetici',
      body.notes
    );
    return NextResponse.json({ success: true, order: updated });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Durum güncellenemedi.' }, { status: 400 });
  }
}
