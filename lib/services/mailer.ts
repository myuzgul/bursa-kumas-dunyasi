/**
 * Hafif e-posta gönderici — ek paket gerektirmez, sağlayıcının HTTP API'sini kullanır.
 *
 * Sunucudaki .env dosyasına eklenir:
 *   MAIL_PROVIDER=brevo        (brevo | resend)
 *   MAIL_API_KEY=xxxxx
 *   MAIL_FROM="Bursa Kumaş Dünyası <destek@bursakumasdunyasi.com>"
 */

export interface MailInput {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text: string;
}

export interface MailResult {
  ok: boolean;
  error?: string;
}

function parseFrom(raw: string): { name: string; email: string } {
  const m = raw.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || 'Bursa Kumaş Dünyası', email: m[2].trim() };
  return { name: 'Bursa Kumaş Dünyası', email: raw.trim() };
}

export function getMailerStatus(): { configured: boolean; provider: string | null; from: string | null } {
  const provider = (process.env.MAIL_PROVIDER || '').toLowerCase();
  const key = process.env.MAIL_API_KEY || '';
  const from = process.env.MAIL_FROM || '';
  const configured = (provider === 'brevo' || provider === 'resend') && !!key && !!from;
  return { configured, provider: provider || null, from: from || null };
}

export async function sendMail(input: MailInput): Promise<MailResult> {
  const status = getMailerStatus();
  if (!status.configured) {
    return { ok: false, error: 'E-posta servisi ayarlanmamış (MAIL_PROVIDER / MAIL_API_KEY / MAIL_FROM).' };
  }
  const from = parseFrom(process.env.MAIL_FROM as string);
  const key = process.env.MAIL_API_KEY as string;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    let res: Response;
    if (status.provider === 'brevo') {
      res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: from.name, email: from.email },
          to: [{ email: input.to, name: input.toName || input.to }],
          subject: input.subject,
          htmlContent: input.html,
          textContent: input.text,
        }),
        signal: controller.signal,
      });
    } else {
      res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: `${from.name} <${from.email}>`,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
        signal: controller.signal,
      });
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      return { ok: false, error: `E-posta servisi hata döndü (${res.status}) ${body.slice(0, 200)}` };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.name === 'AbortError' ? 'E-posta servisi zaman aşımı.' : String(err?.message || err) };
  } finally {
    clearTimeout(timer);
  }
}
