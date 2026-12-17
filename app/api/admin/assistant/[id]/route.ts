import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth/adminGuard';
import { loadConversation, saveConversation } from '@/lib/services/assistant/store';

export const dynamic = 'force-dynamic';

/** Tek konuşmanın ayrıntısı (yönetici) */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const c = loadConversation(params.id);
  if (!c) return NextResponse.json({ message: 'Konuşma bulunamadı.' }, { status: 404 });
  // Gizli anahtar ve ham model geçmişi panele gönderilmez
  const rest: any = { ...c };
  delete rest.secret;
  delete rest.api_history;
  delete rest.drafts;
  return NextResponse.json({ conversation: rest });
}

/** POST { action: 'resolve' } → "insana aktarıldı" işaretini kaldır */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const guard = await requireAdmin(req);
  if (guard.response) return guard.response;
  const body = await req.json().catch(() => ({}));
  const c = loadConversation(params.id);
  if (!c) return NextResponse.json({ message: 'Konuşma bulunamadı.' }, { status: 404 });
  if (body.action === 'resolve') {
    c.needs_human = 0;
    saveConversation(c);
  }
  return NextResponse.json({ success: true });
}
