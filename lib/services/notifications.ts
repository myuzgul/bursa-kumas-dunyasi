import fs from 'fs';
import path from 'path';
import { sendMail, getMailerStatus } from './mailer';

export interface EmailParams {
  recipientEmail: string;
  recipientName?: string;
  subject: string;
  templateType: 'ORDER_CONFIRMATION' | 'ORDER_SHIPPED' | 'ORDER_CANCELLED' | 'ADMIN_ALERT';
  bodyText: string;
  /** İsteğe bağlı HTML içerik (verilmezse bodyText'ten oluşturulur) */
  bodyHtml?: string;
}

export interface SmsParams {
  phoneNumber: string;
  messageContent: string;
  provider?: string;
}

// Gönderim kayıtları ana veritabanını büyütmesin diye ayrı dosyaya yazılır
const LOG_DIR = path.join(process.cwd(), 'data', 'analytics');
function appendLog(file: string, entry: any) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(path.join(LOG_DIR, file), JSON.stringify(entry) + '\n');
  } catch {}
}

const esc = (s: any) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

/** Marka şablonu */
export function emailLayout(title: string, innerHtml: string) {
  return `<!DOCTYPE html><html lang="tr"><body style="margin:0;background:#f5f1ea;font-family:Arial,Helvetica,sans-serif;color:#1e293b">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#f5f1ea;padding:24px 0"><tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#7a1430;color:#fff;padding:18px 24px;font-size:18px;font-weight:bold;letter-spacing:.5px">BURSA KUMAŞ DÜNYASI</td></tr>
<tr><td style="padding:24px">
<h1 style="font-size:18px;margin:0 0 14px">${esc(title)}</h1>
${innerHtml}
</td></tr>
<tr><td style="background:#f8fafc;padding:16px 24px;font-size:12px;color:#64748b">
Bursa Kumaş Dünyası · 0 (542) 393 98 16 · <a href="https://bursakumasdunyasi.com" style="color:#7a1430">bursakumasdunyasi.com</a>
</td></tr></table></td></tr></table></body></html>`;
}

export async function sendEmailNotification(params: EmailParams): Promise<boolean> {
  const to = String(params.recipientEmail || '').trim();
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return false;

  const html =
    params.bodyHtml ||
    emailLayout(
      params.subject,
      `<p style="font-size:14px;line-height:1.6">${esc(params.bodyText).replace(/\n/g, '<br>')}</p>`
    );

  let ok = false;
  let error: string | null = null;
  if (getMailerStatus().configured) {
    const res = await sendMail({ to, toName: params.recipientName, subject: params.subject, html, text: params.bodyText });
    ok = res.ok;
    error = res.error || null;
    if (!ok) console.error('[e-posta] gönderilemedi:', to, error);
  } else {
    error = 'E-posta servisi ayarlanmamış';
  }

  appendLog('email-log.jsonl', {
    at: new Date().toISOString(),
    to,
    subject: params.subject,
    type: params.templateType,
    status: ok ? 'sent' : 'failed',
    error,
  });
  return ok;
}

export async function sendSmsNotification(params: SmsParams): Promise<boolean> {
  // SMS sağlayıcısı (Netgsm) henüz bağlı değil: yalnızca kayıt tutulur
  appendLog('sms-log.jsonl', {
    at: new Date().toISOString(),
    phone: params.phoneNumber,
    message: params.messageContent,
    provider: params.provider || 'Netgsm',
    status: 'not_configured',
  });
  return false;
}
