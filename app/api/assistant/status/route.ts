import { NextResponse } from 'next/server';
import { assistantEnabledFor } from '@/lib/services/assistant/access';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const enabled = await assistantEnabledFor(req);
  return NextResponse.json({ enabled }, { headers: { 'Cache-Control': 'no-store' } });
}
