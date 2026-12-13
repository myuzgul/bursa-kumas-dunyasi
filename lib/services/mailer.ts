/**
 * Hafif e-posta gönderici — ek paket gerektirmez.
 *
 * 1) SMTP (önerilen — Hostinger e-postası). Sunucudaki .env.local dosyasına:
 *   SMTP_HOST=smtp.hostinger.com
 *   SMTP_PORT=465
 *   SMTP_USER=destek@bursakumasdunyasi.com
 *   SMTP_PASS=********
 *   MAIL_FROM="Bursa Kumaş Dünyası <destek@bursakumasdunyasi.com>"   (isteğe bağlı)
 *
 * 2) veya HTTP API: MAIL_PROVIDER=brevo|resend, MAIL_API_KEY, MAIL_FROM
 */
import tls from 'tls';
import net from 'net';
import os from 'os';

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

function smtpConfigured() {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export function getMailerStatus(): { configured: boolean; provider: string | null; from: string | null } {
  if (smtpConfigured()) {
    return { configured: true, provider: 'smtp', from: process.env.MAIL_FROM || process.env.SMTP_USER || null };
  }
  const provider = (process.env.MAIL_PROVIDER || '').toLowerCase();
  const key = process.env.MAIL_API_KEY || '';
  const from = process.env.MAIL_FROM || '';
  const configured = (provider === 'brevo' || provider === 'resend') && !!key && !!from;
  return { configured, provider: provider || null, from: from || null };
}

export async function sendMail(input: MailInput): Promise<MailResult> {
  if (smtpConfigured()) return sendSmtp(input);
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

// ---------------------------------------------------------------------------
// SMTP (465 = doğrudan SSL, 587 = STARTTLS) — ek paket olmadan
// ---------------------------------------------------------------------------
const b64 = (v: string) => Buffer.from(v, 'utf8').toString('base64');
const encHeader = (v: string) => (/^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${b64(v)}?=`);
const wrap76 = (v: string) => v.replace(/.{1,76}/g, (m) => m + '\r\n');

function buildMessage(from: { name: string; email: string }, input: MailInput) {
  const boundary = `bkd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  const domain = from.email.split('@')[1] || 'localhost';
  const headers = [
    `From: ${encHeader(from.name)} <${from.email}>`,
    `To: ${input.toName ? `${encHeader(input.toName)} ` : ''}<${input.to}>`,
    `Subject: ${encHeader(input.subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${Date.now()}.${Math.random().toString(36).slice(2)}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const body = [
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(input.text)),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    wrap76(b64(input.html)),
    `--${boundary}--`,
    '',
  ];
  return headers.join('\r\n') + '\r\n\r\n' + body.join('\r\n');
}

function sendSmtp(input: MailInput): Promise<MailResult> {
  const host = process.env.SMTP_HOST as string;
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER as string;
  const pass = process.env.SMTP_PASS as string;
  const from = parseFrom(process.env.MAIL_FROM || `Bursa Kumaş Dünyası <${user}>`);
  const ehloName = os.hostname() || 'localhost';

  return new Promise((resolve) => {
    let socket: any;
    let buffer = '';
    let done = false;
    let step = 0;
    const finish = (r: MailResult) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        socket?.end();
      } catch {}
      resolve(r);
    };
    const timer = setTimeout(() => finish({ ok: false, error: 'SMTP zaman aşımı.' }), 20000);
    const write = (line: string) => socket.write(line + '\r\n');

    // Adımlar: [beklenen kod, sonra gönderilecek komut]
    const steps: Array<{ expect: number; send?: () => void }> = [];
    const plan = (useStartTls: boolean) => {
      steps.length = 0;
      steps.push({ expect: 220, send: () => write(`EHLO ${ehloName}`) });
      if (useStartTls) {
        steps.push({ expect: 250, send: () => write('STARTTLS') });
        steps.push({
          expect: 220,
          send: () => {
            const upgraded = tls.connect({ socket, servername: host }, () => {
              socket = upgraded;
              write(`EHLO ${ehloName}`);
            });
            upgraded.on('data', onData);
            upgraded.on('error', (e: any) => finish({ ok: false, error: `SMTP: ${e.message}` }));
            socket = upgraded;
          },
        });
      }
      steps.push({ expect: 250, send: () => write('AUTH LOGIN') });
      steps.push({ expect: 334, send: () => write(b64(user)) });
      steps.push({ expect: 334, send: () => write(b64(pass)) });
      steps.push({ expect: 235, send: () => write(`MAIL FROM:<${from.email}>`) });
      steps.push({ expect: 250, send: () => write(`RCPT TO:<${input.to}>`) });
      steps.push({ expect: 250, send: () => write('DATA') });
      steps.push({ expect: 354, send: () => socket.write(buildMessage(from, input) + '\r\n.\r\n') });
      steps.push({ expect: 250, send: () => write('QUIT') });
    };

    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      // Çok satırlı yanıtlar "250-..." ile devam eder, "250 ..." ile biter
      const lines = buffer.split('\r\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!/^\d{3} /.test(line)) continue;
        const code = Number(line.slice(0, 3));
        const cur = steps[step];
        if (!cur) continue;
        if (code !== cur.expect) {
          const which = code === 535 ? ' (kullanıcı adı / şifre hatalı)' : '';
          return finish({ ok: false, error: `SMTP ${code}${which}: ${line.slice(4, 200)}` });
        }
        step++;
        if (step === steps.length) {
          cur.send?.();
          return finish({ ok: true });
        }
        cur.send?.();
      }
    };

    const useStartTls = port === 587 || port === 25;
    plan(useStartTls);
    socket = useStartTls
      ? net.connect({ host, port })
      : tls.connect({ host, port, servername: host });
    socket.on('data', onData);
    socket.on('error', (e: any) => finish({ ok: false, error: `SMTP: ${e.message}` }));
    socket.on('close', () => finish({ ok: false, error: 'SMTP bağlantısı beklenmedik şekilde kapandı.' }));
  });
}
