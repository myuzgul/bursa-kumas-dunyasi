import { unsubscribeByToken } from '@/lib/services/liveStats';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const token = new URL(req.url).searchParams.get('c') || '';
  const ok = unsubscribeByToken(token);
  const msg = ok
    ? 'Sepet hatırlatma iletileri için izniniz kaldırıldı. Size bu konuda tekrar ileti gönderilmeyecek.'
    : 'Bağlantı geçersiz veya kayıt zaten silinmiş. Size bu konuda ileti gönderilmeyecek.';
  const html = `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bursa Kumaş Dünyası</title></head>
<body style="margin:0;font-family:Arial,Helvetica,sans-serif;background:#f1f5f9;display:flex;align-items:center;justify-content:center;min-height:100vh">
<div style="max-width:420px;background:#fff;border:1px solid #e2e8f0;border-radius:14px;padding:28px;text-align:center">
<div style="font-weight:900;color:#1e3a8a;margin-bottom:12px">BURSA KUMAŞ DÜNYASI</div>
<p style="color:#334155;font-size:14px;line-height:1.6">${msg}</p>
<a href="/" style="display:inline-block;margin-top:12px;color:#1e3a8a;font-weight:bold;font-size:13px">Siteye dön</a>
</div></body></html>`;
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
