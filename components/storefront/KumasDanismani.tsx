'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { MessageCircle, X, Send, ArrowRight, CheckCircle2, Copy, Headphones, Scissors, Minus, Plus } from 'lucide-react';
import { useCart } from './CartContext';

/**
 * Kumaş Danışmanı — sitenin sağ altındaki yapay zekâ satış asistanı.
 * Konuşma tarayıcıda (localStorage) saklanır; sayfa değişince kaldığı yerden devam eder.
 */

type Block = any;
interface Msg {
  role: 'user' | 'assistant';
  text: string;
  blocks?: Block[];
}

const STORE_KEY = 'bkd_kd_v1';
const APPLIED_KEY = 'bkd_kd_applied';
const PLACEHOLDER = '/placeholder.jpg';
const MAX_AGE = 48 * 3600 * 1000;
const BRAND = '#801030';

const QUICK = ['Elbiselik kumaş arıyorum', 'Kargo ücreti ne kadar?', 'Kapıda ödeme var mı?', 'Siparişim nerede?'];

const tl = (n: any) =>
  `${(Number(n) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;

function loadState(): { id: string; secret: string; messages: Msg[] } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (!raw || Date.now() - Number(raw.ts || 0) > MAX_AGE) return null;
    return { id: raw.id || '', secret: raw.secret || '', messages: Array.isArray(raw.messages) ? raw.messages : [] };
  } catch {
    return null;
  }
}

function saveState(id: string, secret: string, messages: Msg[]) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ id, secret, messages: messages.slice(-40), ts: Date.now() }));
  } catch {}
}

function appliedSet(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(APPLIED_KEY) || '[]'));
  } catch {
    return new Set();
  }
}
function markApplied(id: string) {
  try {
    const s = appliedSet();
    s.add(id);
    localStorage.setItem(APPLIED_KEY, JSON.stringify(Array.from(s).slice(-200)));
  } catch {}
}

/** **kalın**, satır sonları ve bağlantılar */
function RichText({ text }: { text: string }) {
  const parts = String(text || '').split(/(\*\*[^*]+\*\*|https?:\/\/[^\s)]+|\/urun\/[a-z0-9-]+)/gi);
  return (
    <>
      {parts.map((p, i) => {
        if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={i}>{p.slice(2, -2)}</strong>;
        if (/^https?:\/\//i.test(p))
          return (
            <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="underline break-all">
              {p}
            </a>
          );
        if (/^\/urun\//i.test(p))
          return (
            <Link key={i} href={p} className="underline">
              ürünü görüntüle
            </Link>
          );
        return (
          <React.Fragment key={i}>
            {p.split('\n').map((line, j, arr) => (
              <React.Fragment key={j}>
                {line}
                {j < arr.length - 1 && <br />}
              </React.Fragment>
            ))}
          </React.Fragment>
        );
      })}
    </>
  );
}

function Img({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src || PLACEHOLDER}
      alt={alt}
      loading="lazy"
      className={className}
      onError={(e) => {
        const im = e.currentTarget;
        if (!im.src.endsWith(PLACEHOLDER)) im.src = PLACEHOLDER;
      }}
    />
  );
}

export function KumasDanismani() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { addItem, closeCart } = useCart();
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [convId, setConvId] = useState('');
  const [secret, setSecret] = useState('');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [unread, setUnread] = useState(false);
  const [added, setAdded] = useState<Record<string, boolean>>({});
  const [qty, setQty] = useState<Record<string, number>>({});
  const [orderState, setOrderState] = useState<Record<string, { busy?: boolean; error?: string; result?: any }>>({});
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Açık mı? (deneme modunda yalnızca yöneticiler görür)
  useEffect(() => {
    let alive = true;
    fetch('/api/assistant/status', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((d) => alive && setEnabled(!!d.enabled))
      .catch(() => {});
    const st = loadState();
    if (st) {
      setConvId(st.id);
      setSecret(st.secret);
      setMessages(st.messages);
    }
    return () => {
      alive = false;
    };
  }, []);

  // "Yukarı çık" düğmesi balonun üstüne kaysın
  useEffect(() => {
    if (enabled) document.body.classList.add('kd-on');
    return () => document.body.classList.remove('kd-on');
  }, [enabled]);

  useEffect(() => {
    if (open) {
      setUnread(false);
      setTimeout(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
        inputRef.current?.focus();
      }, 50);
    }
  }, [open, messages.length]);

  const track = useCallback(
    (type: string) => {
      if (!convId) return;
      fetch('/api/assistant/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversation_id: convId, secret, type }),
        keepalive: true,
      }).catch(() => {});
    },
    [convId, secret]
  );

  // Site içi sayfaya git (telefonda sohbet penceresi kapanır ki sayfa görünsün)
  const go = (e: React.MouseEvent | null, url: string, eventType?: string) => {
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return; // yeni sekme isteği: tarayıcıya bırak
    e?.preventDefault();
    if (eventType) track(eventType);
    if (typeof window !== 'undefined' && window.innerWidth < 640) setOpen(false);
    router.push(url);
  };

  const addCardToCart = useCallback(
    (p: any, meters?: number, silent?: boolean) => {
      addItem({
        productId: p.product_id,
        variantId: p.variant_id || undefined,
        name: p.name,
        variantTitle: p.variant_title || undefined,
        sku: p.sku || '',
        image: p.image || '',
        unitPrice: Number(p.price_per_meter) || 0,
        meterQuantity: Number(meters || p.min_meter || 1),
        maxStockMeter: p.stock_meter ?? undefined,
      });
      // Sohbet açıkken sepet çekmecesi üstüne açılmasın
      setTimeout(() => closeCart(), 0);
      if (!silent) track('cart_add');
    },
    [addItem, closeCart, track]
  );

  // Asistan "sepete ekle" dediyse ürünleri bir kez sepete ekle
  const applyCartBlocks = useCallback(
    (blocks: Block[]) => {
      const done = appliedSet();
      for (const b of blocks || []) {
        if (b?.type !== 'cart' || done.has(b.id)) continue;
        for (const it of b.items || []) addCardToCart(it, it.meters, true);
        markApplied(b.id);
      }
    },
    [addCardToCart]
  );

  const send = async (textArg?: string) => {
    const text = String(textArg ?? input).trim();
    if (!text || busy) return;
    setInput('');
    const next: Msg[] = [...messages, { role: 'user', text }];
    setMessages(next);
    setBusy(true);
    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversation_id: convId || undefined, secret: secret || undefined, message: text, page: pathname }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok && !data.reply) throw new Error(data.message || 'Şu an yanıt veremiyorum.');
      const id = data.conversation_id || convId;
      const sec = data.secret || secret;
      setConvId(id);
      setSecret(sec);
      const blocks = Array.isArray(data.blocks) ? data.blocks : [];
      applyCartBlocks(blocks);
      const all: Msg[] = [...next, { role: 'assistant', text: data.reply || '', blocks }];
      setMessages(all);
      saveState(id, sec, all);
      if (!open) setUnread(true);
    } catch (e: any) {
      const all: Msg[] = [...next, { role: 'assistant', text: e.message || 'Bir sorun oluştu, lütfen tekrar deneyin.' }];
      setMessages(all);
      saveState(convId, secret, all);
    } finally {
      setBusy(false);
    }
  };

  const confirmOrder = async (draftId: string) => {
    setOrderState((s) => ({ ...s, [draftId]: { busy: true } }));
    try {
      const res = await fetch('/api/assistant/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversation_id: convId, secret, draft_id: draftId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || 'Sipariş oluşturulamadı.');
      setOrderState((s) => ({ ...s, [draftId]: { result: data } }));
      // Sonucu sohbet geçmişine yaz (sayfa değişse de görünsün)
      setMessages((prev) => {
        const all = prev.map((m) => ({
          ...m,
          blocks: (m.blocks || []).map((b) => (b.type === 'order_summary' && b.draft_id === draftId ? { ...b, confirmed: data } : b)),
        }));
        saveState(convId, secret, all);
        return all;
      });
    } catch (e: any) {
      setOrderState((s) => ({ ...s, [draftId]: { error: e.message } }));
    }
  };

  const resetChat = () => {
    if (!confirm('Yeni bir sohbet başlatılsın mı?')) return;
    setMessages([]);
    setConvId('');
    setSecret('');
    try {
      localStorage.removeItem(STORE_KEY);
    } catch {}
  };

  if (!enabled || pathname.startsWith('/checkout')) return null;

  // ---------------------------------------------------------------------------
  // Bloklar
  // ---------------------------------------------------------------------------

  const clampQty = (p: any, v: number) => {
    const step = Number(p.meter_step) || 0.5;
    const min = Number(p.min_meter) || 1;
    let m = Math.max(min, Math.round(v / step) * step);
    if (p.stock_meter !== null && p.stock_meter !== undefined && Number(p.stock_meter) > 0) m = Math.min(m, Number(p.stock_meter));
    return Math.round(m * 100) / 100;
  };

  const renderProducts = (b: Block) => (
    <div key={b.id} className="flex gap-2.5 overflow-x-auto pb-2 -mx-1 px-1" style={{ scrollbarWidth: 'thin' }}>
      {(b.products || []).map((p: any) => {
        const key = `${b.id}:${p.product_id}:${p.variant_id || ''}`;
        const low = p.stock_meter !== null && p.stock_meter !== undefined && p.stock_meter > 0 && p.stock_meter < 10;
        const canAdd = p.in_stock && (p.variant_count === 0 || p.variant_id);
        const m = qty[key] ?? clampQty(p, Number(p.meters) || Number(p.min_meter) || 1);
        const step = Number(p.meter_step) || 0.5;
        return (
          <div key={key} className="flex-shrink-0 w-44 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
            <a href={p.url} onClick={(e) => go(e, p.url, 'product_click')} className="block aspect-square bg-slate-100 cursor-pointer">
              <Img src={p.image} alt={p.name} className="w-full h-full object-cover" />
            </a>
            <div className="p-2 flex-1 flex flex-col">
              <a
                href={p.url}
                onClick={(e) => go(e, p.url, 'product_click')}
                className="text-[12px] font-bold text-slate-900 leading-tight line-clamp-2 hover:underline cursor-pointer"
              >
                {p.name}
              </a>
              {p.variant_title && <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">{p.variant_title}</div>}
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-[13px] font-extrabold" style={{ color: BRAND }}>
                  {tl(p.price_per_meter)}
                </span>
                <span className="text-[10px] text-slate-500">/m</span>
                {p.old_price ? <span className="text-[10px] text-slate-400 line-through">{tl(p.old_price)}</span> : null}
              </div>
              <div className={`text-[10px] font-semibold mt-0.5 ${!p.in_stock ? 'text-red-600' : low ? 'text-amber-600' : 'text-emerald-600'}`}>
                {!p.in_stock ? 'Tükendi' : low ? `Son ${p.stock_meter} m` : 'Stokta'}
              </div>
              <div className="mt-auto pt-2 flex flex-col gap-1">
                {canAdd ? (
                  added[key] ? (
                    <a
                      href="/sepet"
                      onClick={(e) => go(e, '/sepet')}
                      className="text-center text-[11px] font-bold py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-pointer"
                    >
                      {m} m eklendi ✓ · Sepete Git
                    </a>
                  ) : (
                    <>
                      <div className="flex items-center justify-between border border-slate-200 rounded-lg bg-slate-50">
                        <button
                          type="button"
                          aria-label="Azalt"
                          onClick={() => setQty((q) => ({ ...q, [key]: clampQty(p, m - step) }))}
                          className="p-1.5 text-slate-600 disabled:opacity-30"
                          disabled={m <= (Number(p.min_meter) || 1)}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="text-[12px] font-bold text-slate-900">{m} m</span>
                        <button
                          type="button"
                          aria-label="Artır"
                          onClick={() => setQty((q) => ({ ...q, [key]: clampQty(p, m + step) }))}
                          className="p-1.5 text-slate-600 disabled:opacity-30"
                          disabled={p.stock_meter !== null && p.stock_meter !== undefined && Number(p.stock_meter) > 0 && m >= Number(p.stock_meter)}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-[10px] text-slate-500 text-center">Toplam: {tl(m * (Number(p.price_per_meter) || 0))}</div>
                      <button
                        type="button"
                        onClick={() => {
                          addCardToCart(p, m);
                          setAdded((s) => ({ ...s, [key]: true }));
                        }}
                        className="text-[11px] font-bold py-1.5 rounded-lg text-white"
                        style={{ background: BRAND }}
                      >
                        Sepete Ekle ({m} m)
                      </button>
                    </>
                  )
                ) : null}
                <a
                  href={p.url}
                  onClick={(e) => go(e, p.url, 'product_click')}
                  className="text-center text-[11px] font-bold py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  {p.in_stock && p.variant_count > 0 && !p.variant_id ? 'Renk Seç' : 'Ürüne Git'}
                </a>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderCart = (b: Block) => (
    <div key={b.id} className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-[12px]">
      <div className="font-bold text-emerald-800 flex items-center gap-1.5 mb-1.5">
        <CheckCircle2 className="w-4 h-4" /> Sepetinize eklendi
      </div>
      <ul className="space-y-0.5 text-slate-700 mb-2">
        {(b.items || []).map((it: any, i: number) => (
          <li key={i}>
            • {it.name}
            {it.variant_title ? ` (${it.variant_title})` : ''} — {it.meters} m
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <a
          href="/sepet"
          onClick={(e) => go(e, '/sepet')}
          className="flex-1 text-center py-1.5 rounded-lg border border-emerald-300 bg-white font-bold text-emerald-800 cursor-pointer"
        >
          Sepete Git
        </a>
        <a
          href="/checkout"
          onClick={(e) => go(e, '/checkout', 'checkout_click')}
          className="flex-1 text-center py-1.5 rounded-lg font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
          style={{ background: BRAND }}
        >
          Güvenli Ödeme <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );

  const renderBankInfo = (accounts: any[], orderNo: string, total: number) => (
    <div className="mt-2 space-y-2">
      <div className="text-[12px] text-slate-700">
        <b>{tl(total)}</b> tutarındaki ödemenizi aşağıdaki hesaba gönderiniz. Açıklama kısmına <b>{orderNo}</b> yazmayı unutmayın.
      </div>
      {(accounts || []).map((a: any, i: number) => (
        <div key={i} className="bg-white border border-slate-200 rounded-lg p-2 text-[12px]">
          <div className="font-bold text-slate-900">{a.bank_name}</div>
          <div className="text-slate-600">{a.account_holder}</div>
          <div className="flex items-center justify-between gap-2 mt-1">
            <span className="font-mono text-[12px] font-bold text-blue-900 break-all">{a.iban}</span>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(String(a.iban).replace(/\s+/g, ''))}
              className="flex-shrink-0 p-1.5 rounded-md border border-slate-200 hover:bg-slate-50"
              title="IBAN'ı kopyala"
            >
              <Copy className="w-3.5 h-3.5 text-slate-600" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );

  const renderOrderSummary = (b: Block) => {
    const s = b.summary || {};
    const st = orderState[b.draft_id] || {};
    const done = st.result || b.confirmed;
    return (
      <div key={b.id} className="bg-white border-2 rounded-xl p-3 text-[12px]" style={{ borderColor: done ? '#10b981' : BRAND }}>
        <div className="font-extrabold text-slate-900 mb-2">{done ? 'Sipariş Oluşturuldu' : 'Sipariş Özeti'}</div>
        <div className="space-y-1.5">
          {(s.lines || []).map((l: any, i: number) => (
            <div key={i} className="flex gap-2">
              <Img src={l.image} alt={l.name} className="w-10 h-10 rounded-md object-cover bg-slate-100 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-slate-900 leading-tight">{l.name}</div>
                {l.variant_title && <div className="text-[11px] text-slate-500">{l.variant_title}</div>}
                <div className="text-[11px] text-slate-500">
                  {l.meters} m × {tl(l.unit_price)}
                </div>
              </div>
              <div className="font-bold text-slate-900">{tl(l.total)}</div>
            </div>
          ))}
        </div>
        <div className="border-t border-slate-100 mt-2 pt-2 space-y-0.5 text-slate-600">
          <div className="flex justify-between">
            <span>Ara toplam</span>
            <span>{tl(s.product_subtotal)}</span>
          </div>
          {s.discount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>{s.discount_label || 'İndirim'}</span>
              <span>-{tl(s.discount)}</span>
            </div>
          )}
          {s.payment_discount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Havale indirimi</span>
              <span>-{tl(s.payment_discount)}</span>
            </div>
          )}
          {s.payment_fee > 0 && (
            <div className="flex justify-between">
              <span>Kapıda ödeme bedeli</span>
              <span>{tl(s.payment_fee)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Kargo{s.carrier ? ` (${s.carrier})` : ''}</span>
            <span>{s.shipping > 0 ? tl(s.shipping) : <b className="text-emerald-600">Ücretsiz</b>}</span>
          </div>
          <div className="flex justify-between text-[14px] font-extrabold text-slate-900 pt-1">
            <span>Genel Toplam</span>
            <span style={{ color: BRAND }}>{tl(done?.grand_total ?? s.grand_total)}</span>
          </div>
        </div>
        <div className="mt-2 p-2 rounded-lg bg-slate-50 text-[11px] text-slate-700 leading-snug">
          <b>{s.customer?.full_name}</b> · {s.customer?.phone}
          <br />
          {s.customer?.address}
          <br />
          {s.customer?.district} / {s.customer?.city}
          <div className="mt-1">
            Ödeme: <b>{s.payment_label}</b>
          </div>
        </div>
        {done ? (
          <div className="mt-2 p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
            <div className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" /> Sipariş No: #{done.order_number}
            </div>
            <div className="text-[11px] mt-0.5">Siparişiniz alındı. Kargoya verildiğinde bilgilendirileceksiniz.</div>
            {done.payment_method === 'bank_transfer' && (
              renderBankInfo(done.bank_accounts || [], done.order_number, done.grand_total)
            )}
          </div>
        ) : (
          <>
            {st.error && <div className="mt-2 text-[11px] font-semibold text-red-600">{st.error}</div>}
            <button
              type="button"
              disabled={st.busy}
              onClick={() => confirmOrder(b.draft_id)}
              className="mt-2 w-full py-2.5 rounded-xl text-white font-extrabold text-[13px] disabled:opacity-60"
              style={{ background: BRAND }}
            >
              {st.busy ? 'Sipariş oluşturuluyor…' : 'Siparişi Onayla'}
            </button>
            <div className="text-[10px] text-slate-500 mt-1 text-center">
              Bilgiler yanlışsa Kumaş Danışmanı&apos;na yazın, özeti düzeltsin.
            </div>
          </>
        )}
      </div>
    );
  };

  const renderBlock = (b: Block) => {
    switch (b?.type) {
      case 'products':
        return renderProducts(b);
      case 'cart':
        return renderCart(b);
      case 'order_summary':
        return renderOrderSummary(b);
      case 'handoff':
        return (
          <div key={b.id} className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-900">
            <Headphones className="w-4 h-4 flex-shrink-0" />
            <span>Mesajınız ekibimize iletildi. Mesai saatlerinde (Pzt–Cmt 09:00–18:00) size dönüş yapılacak.</span>
          </div>
        );
      default:
        return null;
    }
  };

  // ---------------------------------------------------------------------------

  return (
    <>
      {/* Balon */}
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Kumaş Danışmanı ile sohbet et"
          className="fixed right-4 bottom-5 sm:right-6 sm:bottom-6 z-[95] flex items-center gap-2 pl-3 pr-4 h-12 rounded-full text-white shadow-lg shadow-black/25 hover:scale-[1.03] transition"
          style={{ background: BRAND }}
        >
          <span className="relative">
            <MessageCircle className="w-5 h-5" />
            {unread && <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 border border-white" />}
          </span>
          <span className="text-sm font-bold hidden sm:inline">Kumaş Danışmanı</span>
        </button>
      )}

      {/* Sohbet penceresi */}
      {open && (
        <div
          className="fixed z-[100] inset-0 sm:inset-auto sm:right-6 sm:bottom-6 sm:w-[390px] sm:h-[620px] sm:max-h-[calc(100vh-48px)] bg-slate-50 sm:rounded-2xl shadow-2xl shadow-black/30 flex flex-col overflow-hidden border border-slate-200"
          role="dialog"
          aria-label="Kumaş Danışmanı"
        >
          <div className="flex items-center gap-3 px-4 py-3 text-white" style={{ background: BRAND }}>
            <div className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center">
              <Scissors className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-extrabold text-[15px] leading-tight">Kumaş Danışmanı</div>
              <div className="text-[11px] text-white/80 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" /> 7/24 çevrimiçi · Bursa Kumaş Dünyası
              </div>
            </div>
            {messages.length > 0 && (
              <button type="button" onClick={resetChat} className="text-[11px] text-white/80 hover:text-white underline mr-1">
                Yeni sohbet
              </button>
            )}
            <button type="button" onClick={() => setOpen(false)} aria-label="Kapat" className="p-1.5 rounded-full hover:bg-white/15">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div ref={listRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
            {/* Karşılama */}
            <div className="flex">
              <div className="max-w-[88%] bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-3 py-2 text-[13px] text-slate-800 shadow-sm">
                Merhaba! Ben <b>Kumaş Danışmanı</b>. Kumaş seçimi, renk, metre hesabı, kargo ve siparişle ilgili size yardımcı olabilirim. Ne arıyorsunuz?
              </div>
            </div>
            {messages.length === 0 && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => send(q)}
                    className="text-[12px] px-3 py-1.5 rounded-full border bg-white hover:bg-slate-50 font-semibold"
                    style={{ borderColor: BRAND, color: BRAND }}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}

            {messages.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} className="flex justify-end">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm px-3 py-2 text-[13px] text-white whitespace-pre-wrap break-words" style={{ background: BRAND }}>
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={i} className="space-y-2">
                  {m.text && (
                    <div className="flex">
                      <div className="max-w-[88%] bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-3 py-2 text-[13px] text-slate-800 shadow-sm break-words">
                        <RichText text={m.text} />
                      </div>
                    </div>
                  )}
                  {(m.blocks || []).map((b) => renderBlock(b))}
                </div>
              )
            )}

            {busy && (
              <div className="flex">
                <div className="bg-white border border-slate-200 rounded-2xl rounded-tl-sm px-3 py-2.5 shadow-sm flex gap-1">
                  <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" />
                  <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:120ms]" />
                  <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:240ms]" />
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-slate-200 bg-white p-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
              className="flex items-end gap-2"
            >
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value.slice(0, 1000))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                rows={1}
                placeholder="Mesajınızı yazın…"
                className="flex-1 resize-none max-h-28 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-[14px] focus:bg-white focus:outline-none focus:ring-1"
              />
              <button
                type="submit"
                disabled={busy || !input.trim()}
                aria-label="Gönder"
                className="h-10 w-10 flex-shrink-0 rounded-xl text-white flex items-center justify-center disabled:opacity-40"
                style={{ background: BRAND }}
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
            <div className="text-[10px] text-slate-400 mt-1.5 text-center">
              Yapay zekâ destekli asistan; yanıtlar hatalı olabilir. Sohbetler hizmet kalitesi için saklanır ·{' '}
              <Link href="/kurumsal/kvkk-aydinlatma-metni" className="underline">
                KVKK
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default KumasDanismani;
