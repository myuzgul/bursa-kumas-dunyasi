import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminGuard';
import {
  ASSISTANT_MODELS,
  getAssistantSettings,
  listConversationFiles,
  loadConversation,
  saveAssistantSettings,
} from '@/lib/services/assistant/store';

export const dynamic = 'force-dynamic';

const DAY = 86400000;

/** Türkiye saatine göre bugünün başlangıcı */
function trTodayStart() {
  const TR = 3 * 3600 * 1000;
  const t = new Date(Date.now() + TR);
  return Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - TR;
}

function emptyStats() {
  return { conversations: 0, messages: 0, product_clicks: 0, cart_adds: 0, checkout_clicks: 0, orders: 0, revenue: 0, handoffs: 0, input_tokens: 0, output_tokens: 0, cache_read_tokens: 0 };
}

/**
 * GET ?filter=all|human|orders&limit=50 → ayarlar, istatistikler, konuşma listesi
 * PUT { is_active, test_mode, extra_info, model, daily_message_limit } → ayarları kaydet
 */
export async function GET(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const url = new URL(req.url);
  const filter = url.searchParams.get('filter') || 'all';
  const limit = Math.max(10, Math.min(200, Number(url.searchParams.get('limit')) || 50));

  const today = trTodayStart();
  const periods = { today, d7: today - 6 * DAY, d30: today - 29 * DAY };
  const stats: Record<string, any> = { today: emptyStats(), d7: emptyStats(), d30: emptyStats() };
  const list: any[] = [];

  const files = listConversationFiles(periods.d30 - DAY);
  for (const f of files) {
    const c = loadConversation(f.id);
    if (!c) continue;
    const created = Date.parse(c.created_at);
    const userMsgs = c.messages.filter((m) => m.role === 'user').length;
    for (const [k, start] of Object.entries(periods)) {
      if (created < start) continue;
      const s = stats[k];
      s.conversations += 1;
      s.messages += userMsgs;
      s.product_clicks += c.events?.product_clicks || 0;
      s.cart_adds += c.events?.cart_adds || 0;
      s.checkout_clicks += c.events?.checkout_clicks || 0;
      s.orders += c.orders?.length || 0;
      s.revenue += (c.orders || []).reduce((a: number, o: any) => a + (Number(o.grand_total) || 0), 0);
      s.handoffs += c.needs_human ? 1 : 0;
      s.input_tokens += (c.usage?.input || 0) + (c.usage?.cache_write || 0);
      s.output_tokens += c.usage?.output || 0;
      s.cache_read_tokens += c.usage?.cache_read || 0;
    }
    if (filter === 'human' && !c.needs_human) continue;
    if (filter === 'orders' && !(c.orders || []).length) continue;
    if (list.length < limit) {
      const firstUser = c.messages.find((m) => m.role === 'user');
      list.push({
        id: c.id,
        created_at: c.created_at,
        updated_at: c.updated_at,
        first_message: firstUser ? firstUser.text.slice(0, 140) : '',
        user_messages: userMsgs,
        orders: (c.orders || []).map((o: any) => o.order_number),
        cart_adds: c.events?.cart_adds || 0,
        needs_human: c.needs_human ? 1 : 0,
        human_reason: c.human_reason || '',
        first_page: c.first_page || '',
      });
    }
  }
  for (const s of Object.values(stats)) s.revenue = Math.round(s.revenue * 100) / 100;

  return NextResponse.json({
    settings: getAssistantSettings(),
    models: ASSISTANT_MODELS,
    api_key_configured: Boolean(process.env.ANTHROPIC_API_KEY),
    stats,
    conversations: list,
  });
}

export async function PUT(req: Request) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const body = await req.json().catch(() => ({}));
  const settings = saveAssistantSettings(body || {});
  return NextResponse.json({ success: true, settings });
}
