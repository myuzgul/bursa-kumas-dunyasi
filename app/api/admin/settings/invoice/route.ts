import { requireAdmin } from '@/lib/auth/adminGuard';
import { NextResponse } from 'next/server';
import { getInvoiceSettings, saveInvoiceSettings, testParkBulutConnection, maskInvoiceSettings } from '@/lib/services/invoice';

export async function GET(__req: Request) {
  const __adminGuard = await requireAdmin(__req);
  if (__adminGuard.response) return __adminGuard.response;
  try {
    // Api Key ekrana açık gönderilmez
    const settings = maskInvoiceSettings(getInvoiceSettings());
    return NextResponse.json({ success: true, settings });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error.message || 'Fatura ayarları alınamadı.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const __adminGuard = await requireAdmin(req);
  if (__adminGuard.response) return __adminGuard.response;
  try {
    const body = await req.json();
    const action = body.action;

    if (action === 'test_connection') {
      const result = await testParkBulutConnection(body.settings);
      return NextResponse.json(result);
    }

    const updated = saveInvoiceSettings(body);
    return NextResponse.json({
      success: true,
      message: 'Fatura ayarları kaydedildi.',
      settings: maskInvoiceSettings(updated),
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, message: error.message || 'Ayarlar kaydedilirken bir hata oluştu.' },
      { status: 500 }
    );
  }
}
