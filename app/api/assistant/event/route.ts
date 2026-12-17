import { NextResponse } from 'next/server';
import { clientIp, hashIp, loadOwnedConversation, rateAllow, saveConversation } from '@/lib/services/assistant/store';

export const dynamic = 'force-dynamic';

/** Sohbetteki kart tıklamaları (istatistik): POST { conversation_id, secret, type } */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  if (!rateAllow(`e:${hashIp(clientIp(req))}`, 60, 5 * 60 * 1000)) return NextResponse.json({ ok: false }, { status: 429 });
  const conv = loadOwnedConversation(body.conversation_id, body.secret);
  if (!conv) return NextResponse.json({ ok: false }, { status: 404 });
  const type = String(body.type || '');
  if (type === 'product_click') conv.events.product_clicks += 1;
  else if (type === 'cart_add') conv.events.cart_adds += 1;
  else if (type === 'checkout_click') conv.events.checkout_clicks += 1;
  else return NextResponse.json({ ok: false }, { status: 400 });
  saveConversation(conv);
  return NextResponse.json({ ok: true });
}
