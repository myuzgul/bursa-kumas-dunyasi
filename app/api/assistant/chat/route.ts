import { NextResponse } from 'next/server';
import { dbRepo } from '@/lib/db/repo';
import { assistantEnabledFor } from '@/lib/services/assistant/access';
import {
  clientIp,
  dailyCountAndInc,
  getAssistantSettings,
  hashIp,
  loadOwnedConversation,
  newConversation,
  rateAllow,
  saveConversation,
} from '@/lib/services/assistant/store';
import { runAssistant } from '@/lib/services/assistant/engine';
import { findProduct } from '@/lib/services/assistant/catalogTools';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const MAX_LEN = 1000;
const MAX_USER_MESSAGES = 60;

/**
 * POST { conversation_id?, secret?, message, page? }
 * → { conversation_id, secret, reply, blocks }
 */
export async function POST(req: Request) {
  if (!(await assistantEnabledFor(req))) {
    return NextResponse.json({ message: 'Kumaş Danışmanı şu an kapalı.' }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const text = String(body.message || '').replace(/\s+\n/g, '\n').trim().slice(0, MAX_LEN);
  if (!text) return NextResponse.json({ message: 'Mesaj boş olamaz.' }, { status: 400 });

  const ip = clientIp(req);
  const ipHash = hashIp(ip);
  if (!rateAllow(`m:${ipHash}`, 20, 5 * 60 * 1000) || !rateAllow(`d:${ipHash}`, 200, 24 * 3600 * 1000)) {
    return NextResponse.json(
      { message: 'Çok fazla mesaj gönderdiniz. Lütfen birkaç dakika sonra tekrar deneyin.' },
      { status: 429 }
    );
  }

  const settings = getAssistantSettings();
  if (!dailyCountAndInc(settings.daily_message_limit)) {
    return NextResponse.json(
      { message: 'Kumaş Danışmanı bugün yoğun. Bize 0 (542) 393 98 16 numarasından ulaşabilirsiniz.' },
      { status: 429 }
    );
  }

  const page = String(body.page || '').slice(0, 200);
  let conv = body.conversation_id ? loadOwnedConversation(body.conversation_id, body.secret) : null;
  if (!conv) conv = newConversation(ipHash, page);
  if (conv.user_message_count >= MAX_USER_MESSAGES) {
    return NextResponse.json(
      {
        conversation_id: conv.id,
        secret: conv.secret,
        reply: 'Bu sohbet çok uzadı. Yeni bir sohbet başlatabilir veya bize 0 (542) 393 98 16 numarasından ulaşabilirsiniz.',
        blocks: [],
      },
      { status: 200 }
    );
  }

  // Ürün sayfasındaysa o ürünü bağlam olarak ekle
  let pageContext = '';
  const m = page.match(/^\/urun\/([^/?#]+)/);
  if (m) {
    const p = findProduct(dbRepo.readCatalog(), decodeURIComponent(m[1]));
    if (p) pageContext = `Müşteri şu an "${p.name}" ürün sayfasında (product_id: ${p.id}).`;
  }

  conv.user_message_count += 1;
  conv.messages.push({ role: 'user', text, at: new Date().toISOString() });

  const result = await runAssistant(conv, text, pageContext);
  conv.messages.push({ role: 'assistant', text: result.reply, blocks: result.blocks, at: new Date().toISOString() });
  saveConversation(conv);

  return NextResponse.json(
    { conversation_id: conv.id, secret: conv.secret, reply: result.reply, blocks: result.blocks },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
