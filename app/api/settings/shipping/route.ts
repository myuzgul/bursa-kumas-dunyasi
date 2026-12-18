import { NextResponse } from 'next/server';
import { getShippingSettings, getTransparentCargoOption } from '@/lib/services/shippingSettings';
import { getPublicCarriers } from '@/lib/services/navlungo';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const all: any = getShippingSettings();
    // Müşteriye yalnızca gerekli alanlar gönderilir (API anahtarları vb. gizli kalır)
    const settings = {
      free_shipping_threshold: all.free_shipping_threshold,
      shipping_cost: all.shipping_cost,
      carrier_name: all.carrier_name,
      announcement_text: all.announcement_text,
      is_active: all.is_active,
    };
    const tc = getTransparentCargoOption();
    return NextResponse.json({
      settings,
      carriers: getPublicCarriers(),
      transparent_cargo: tc.active ? tc : { active: false },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
