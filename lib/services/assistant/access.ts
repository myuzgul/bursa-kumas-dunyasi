import { verifyToken } from '@/lib/auth';
import { getAssistantSettings } from './store';

/** Çerezdeki oturum yönetici mi? (veritabanı okumadan, imzalı oturum anahtarından) */
export async function isAdminRequest(req: Request): Promise<boolean> {
  try {
    const m = (req.headers.get('cookie') || '').match(/bkd_token=([^;]+)/);
    if (!m) return false;
    const payload: any = await verifyToken(m[1]);
    return !!payload && payload.role === 'admin';
  } catch {
    return false;
  }
}

/** Danışman bu ziyaretçi için açık mı? (deneme modunda yalnızca yöneticiler görür) */
export async function assistantEnabledFor(req: Request): Promise<boolean> {
  const s = getAssistantSettings();
  if (!s.is_active) return false;
  if (!process.env.ANTHROPIC_API_KEY) return false;
  if (s.test_mode) return isAdminRequest(req);
  return true;
}
