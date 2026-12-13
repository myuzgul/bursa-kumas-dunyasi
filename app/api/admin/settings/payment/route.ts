import { requireAdmin } from '@/lib/auth/adminGuard';
import { NextRequest, NextResponse } from 'next/server';
import { getPaymentSettings, updatePaymentSettings } from '@/lib/services/paymentSettings';

export async function GET(__req: Request) {
  const __adminGuard = await requireAdmin(__req);
  if (__adminGuard.response) return __adminGuard.response;
  try {
    const settings = getPaymentSettings();
    return NextResponse.json({ success: true, settings });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const __adminGuard = await requireAdmin(request);
  if (__adminGuard.response) return __adminGuard.response;
  try {
    const body = await request.json();
    const updated = updatePaymentSettings(body);
    return NextResponse.json({
      success: true,
      message: 'Ödeme ayarları başarıyla güncellendi.',
      settings: updated,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
