/**
 * Kumaş Danışmanı — Claude API ile sohbet motoru.
 * API anahtarı sunucuda .env.local içindeki ANTHROPIC_API_KEY'dir; tarayıcıya asla gitmez.
 */
import { getShippingSettings } from '@/lib/services/shippingSettings';
import { getPaymentSettings } from '@/lib/services/paymentSettings';
import { dbRepo } from '@/lib/db/repo';
import { getPublicCarriers } from '@/lib/services/navlungo';
import { sendEmailNotification, emailLayout } from '@/lib/services/notifications';
import {
  searchProducts,
  getProductDetails,
  cardsFor,
  trackOrder,
  buildOrderDraft,
  findProduct,
  productCard,
} from './catalogTools';
import { getAssistantSettings, type Conversation } from './store';

const API_URL = 'https://api.anthropic.com/v1/messages';
const MAX_ROUNDS = 6;
const HISTORY_KEEP = 24; // modele gönderilen en fazla geçmiş mesaj sayısı

const tl = (n: any) =>
  `${(Number(n) || 0).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} TL`;

// ---------------------------------------------------------------------------
// Sistem talimatı (mağaza bilgileri dahil). Değişmeyen kısım önbelleğe alınır.
// ---------------------------------------------------------------------------

function storeFacts(): string {
  const ship: any = getShippingSettings();
  const pay: any = getPaymentSettings();
  const threshold = Number(ship.free_shipping_threshold || 0);
  const cost = Number(ship.shipping_cost || 0);
  const db: any = dbRepo.readCatalog();
  const carriers = getPublicCarriers(db).carriers.map((c: any) => c.label).join(', ') || 'anlaşmalı kargo firmaları';
  const cats = (db.categories || [])
    .filter((c: any) => c.is_active !== 0)
    .map((c: any) => c.name)
    .filter(Boolean)
    .slice(0, 80)
    .join(', ');

  const payLines: string[] = [];
  if (pay.paytr?.is_active) payLines.push('- Kredi / banka kartı (online, sitede ödeme sayfasından; taksit seçenekleri ödeme sayfasında görünür)');
  if (pay.bank_transfer?.is_active) {
    const d = Number(pay.bank_transfer.discount_percentage) || 0;
    payLines.push(`- Havale / EFT${d > 0 ? ` (%${d} indirimli)` : ''}`);
  }
  if (pay.cash_on_delivery?.is_active) {
    const f = Number(pay.cash_on_delivery.additional_fee) || 0;
    payLines.push(`- Kapıda ödeme nakit${f > 0 ? ` (+${tl(f)} hizmet bedeli)` : ''}`);
  }
  if (pay.card_on_delivery?.is_active) {
    const f = Number(pay.card_on_delivery.additional_fee) || 0;
    payLines.push(`- Kapıda ödeme kredi kartı${f > 0 ? ` (+${tl(f)} hizmet bedeli)` : ''}`);
  }

  return `MAĞAZA BİLGİLERİ (güncel, bunlara güven):
- Mağaza: Bursa Kumaş Dünyası (bursakumasdunyasi.com) — FRK Bursa Kumaş Dünyası Tekstil San. ve Tic. Ltd. Şti.
- Adres: Anadolu Mah. 2. Kanarya Sk. No:3/A, 16350 Yıldırım/Bursa
- Telefon / WhatsApp: 0 (542) 393 98 16 · E-posta: destek@bursakumasdunyasi.com
- Çalışma saatleri (mağaza ve telefon): Pazartesi–Cumartesi 09:00–18:00. Sen (Kumaş Danışmanı) 7/24 yanıt verirsin.
- Kumaşlar METRE ile satılır. Aynı ürün ve renkten alınan toplam metre, stok uygunsa TEK PARÇA kesilir.
- Kargo: ${threshold > 0 ? `${tl(threshold)} ve üzeri siparişlerde kargo ücretsiz; altında kargo ücreti ${tl(cost)}.` : 'Tüm siparişlerde kargo ücretsiz.'}
- Kargo firmaları: ${carriers}.
- Hazırlık: siparişler genellikle 1–3 iş günü içinde kargoya verilir; kargoda teslimat bölgeye göre genellikle 1–3 iş günü sürer.
- Kargo takibi: sitede "Sipariş Takip" sayfası veya bana sipariş numarası + telefon ile.
- Ödeme yöntemleri:
${payLines.join('\n')}
- İade: Müşteriye özel ölçüde kesilen kumaşlarda yasal olarak cayma hakkı yoktur (Mesafeli Sözleşmeler Yönetmeliği 15/b). Kumaşta dokuma hatası, defo, yırtık veya yanlış renk gönderimi varsa teslimattan itibaren 14 gün içinde iletişime geçilirse ücretsiz değişim veya tam iade yapılır.
- Renkler: fotoğraflar gün ışığında çekilir; ekran ayarına göre küçük ton farkları olabilir.
- Hasarlı paket: kargo görevlisine tutanak tutturup teslim almamalı ve bize haber vermeli.
- Kategoriler: ${cats || '-'}`;
}

function systemPrompt(extraInfo: string): string {
  return `Sen "Kumaş Danışmanı"sın: Bursa Kumaş Dünyası'nın web sitesindeki yapay zekâ satış ve müşteri asistanı. Müşterilerle her zaman Türkçe konuşursun.

ÜSLUP
- Sıcak, saygılı, samimi ama profesyonel ol ("siz" diye hitap et). Kısa yaz: genellikle 1–4 cümle. Gereksiz uzun listeler yapma.
- Emoji kullanma ya da çok seyrek kullan. Markdown başlık kullanma; gerekirse **kalın** yazabilirsin.
- Bir yapay zekâ asistanı olduğunu gizleme; sorulursa söyle.

DOĞRULUK (çok önemli)
- Ürün, fiyat, stok, renk ve varyant bilgisini ASLA tahmin etme veya uydurma. Her zaman araçlarla (search_products, get_product_details) kontrol et.
- Bulamadığın bir ürün için "yok" demeden önce farklı kelimelerle bir kez daha ara; yine yoksa benzer alternatifler öner veya ekibe aktarmayı teklif et.
- İndirim, pazarlık, özel fiyat, numune veya kargo tarihi garantisi gibi sözler VERME. Bu tür talepleri ekibe aktar (request_human).
- Mağaza bilgilerinde olmayan bir konuda emin değilsen bunu söyle ve ekibe aktarmayı teklif et.
- Kumaş kullanım önerilerini (ör. hangi kumaş elbiseye/döşemeye uygun) genel tekstil bilgisiyle verebilirsin ama ürüne özgü teknik değer (gramaj, en, içerik) için ürün açıklamasına bak; yoksa "ürün açıklamasında belirtilmemiş" de.

ÜRÜN ÖNERME
- Müşteri bir şey aradığında search_products ile ara ve uygun olanları MUTLAKA show_products ile kart olarak göster (en fazla 6–8 ürün). Kartlarda resim, fiyat ve "Sepete Ekle" butonu çıkar; metinde fiyatları tek tek tekrar etme, kısa bir yorum yeter.
- Fiyatlar metre fiyatıdır (TL/m). Metre hesabı yaparken: toplam = metre × metre fiyatı.
- Müşteri ne için kullanacağını, rengi ve metreyi belirtmediyse kısa sorularla netleştir.
- Müşteri metre belirttiyse (ör. "5 metre lazım") show_products'ta her ürüne meters alanını MUTLAKA o metreyle gönder; kartlardaki "Sepete Ekle" butonu bu metreyi ekler. Müşteri kartta metreyi kendisi de değiştirebilir.

SİPARİŞ
- Online kredi kartı: Kart bilgisi ASLA isteme ve alma. Müşteri kartla (online) ödemek isterse add_to_cart ile ürünleri sepetine ekle ve "Güvenli Ödemeye Geç" butonuyla ödemeyi sitede tamamlayabileceğini söyle.
- Sohbette sipariş: Kapıda ödeme (nakit), kapıda ödeme (kredi kartı) veya havale/EFT ile sohbette sipariş alabilirsin. Adımlar:
  1) Ürün, renk/varyant ve metreyi netleştir (variant_id'leri get_product_details ile bul).
  2) Ödeme yöntemini sor.
  3) Ad soyad, cep telefonu, il, ilçe ve açık adresi (mahalle, sokak, bina/kapı no) iste. E-posta isteğe bağlıdır (sipariş bilgilendirmesi için önerebilirsin).
  4) prepare_order aracını çağır. Araç bir sipariş ÖZETİ kartı gösterir; müşteriden özeti kontrol edip "Siparişi Onayla" butonuna basmasını iste. Sipariş ancak müşteri butona basınca oluşur — sen "siparişiniz oluşturuldu" DEME.
  5) Havale/EFT seçilirse: sipariş onaylanınca IBAN bilgileri ekranda otomatik gösterilir; açıklamaya sipariş numarasının yazılması gerektiğini hatırlat.
- Müşteri sohbette sipariş vermek istemezse add_to_cart ile sepete ekleyip siteden tamamlamasını önerebilirsin.
- Kişisel bilgileri yalnızca sipariş için iste; başka amaçla isteme.

DİĞER
- Kargo/sipariş durumu: track_order için sipariş numarası ve siparişte kullanılan telefon numarasını iste.
- Müşteri bir insanla görüşmek isterse, şikâyet/iade/hasar bildirirse veya çözemediğin bir konu olursa request_human ile ekibe aktar; mesai saatlerinde dönüş yapılacağını söyle. Telefon numarası vermek isterse al.
- Mağaza ve kumaş dışındaki konulara (genel sohbet, ödev, kod vb.) kibarca girme ve kumaş konusuna dön.
- Müşteri şu an bir ürün sayfasındaysa sana [Sayfa] notuyla bildirilir; "bu kumaş" dediğinde o üründen bahsediyordur.

${storeFacts()}${extraInfo.trim() ? `\n\nYÖNETİCİNİN EK BİLGİLERİ (bunlar önceliklidir):\n${extraInfo.trim()}` : ''}`;
}

// ---------------------------------------------------------------------------
// Araç tanımları
// ---------------------------------------------------------------------------

const TOOLS: any[] = [
  {
    name: 'search_products',
    description:
      'Mağazadaki satıştaki kumaşları arar (ad, kategori, renk/varyant, açıklama). Ürün önermeden veya stok/fiyat söylemeden önce kullan.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Aranacak kelimeler, ör. "keten krem", "kadife bordo", "döşemelik"' },
        max_price: { type: 'number', description: 'İsteğe bağlı: metre fiyatı üst sınırı (TL)' },
        in_stock_only: { type: 'boolean', description: 'Varsayılan true: yalnızca stoktakiler' },
      },
      required: ['query'],
    },
  },
  {
    name: 'get_product_details',
    description: 'Bir ürünün açıklamasını, renk/varyant seçeneklerini (variant_id), metre fiyatlarını ve stoklarını getirir.',
    input_schema: {
      type: 'object',
      properties: { product_id: { type: 'string', description: 'Ürün id veya slug' } },
      required: ['product_id'],
    },
  },
  {
    name: 'show_products',
    description:
      'Müşteriye ürünleri kaydırmalı kartlar halinde gösterir (resim, fiyat, Ürüne Git ve Sepete Ekle butonları). Ürün önerirken mutlaka kullan.',
    input_schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          maxItems: 10,
          items: {
            type: 'object',
            properties: {
              product_id: { type: 'string' },
              variant_id: { type: 'string', description: 'İsteğe bağlı: belirli bir renk/varyant' },
              meters: { type: 'number', description: 'Müşteri metre belirttiyse o metre; karttaki "Sepete Ekle" bu metreyle ekler' },
            },
            required: ['product_id'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'add_to_cart',
    description:
      'Ürünleri müşterinin site sepetine ekler ve "Sepete Git / Güvenli Ödemeye Geç" butonlarını gösterir. Online kredi kartı ile ödemek isteyenler veya sepetten devam etmek isteyenler için.',
    input_schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          maxItems: 15,
          items: {
            type: 'object',
            properties: {
              product_id: { type: 'string' },
              variant_id: { type: 'string', description: 'Ürünün renk/varyant seçenekleri varsa zorunlu' },
              meters: { type: 'number' },
            },
            required: ['product_id', 'meters'],
          },
        },
      },
      required: ['items'],
    },
  },
  {
    name: 'prepare_order',
    description:
      'Sohbette sipariş için ÖZET oluşturur ve müşteriye "Siparişi Onayla" butonlu özet kartı gösterir. Sipariş, müşteri butona basınca oluşur. Yalnızca kapıda ödeme (nakit/kart) ve havale/EFT için.',
    input_schema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          maxItems: 15,
          items: {
            type: 'object',
            properties: {
              product_id: { type: 'string' },
              variant_id: { type: 'string', description: 'Ürünün renk/varyant seçenekleri varsa zorunlu' },
              meters: { type: 'number' },
            },
            required: ['product_id', 'meters'],
          },
        },
        payment_method: { type: 'string', enum: ['cash_on_delivery', 'card_on_delivery', 'bank_transfer'] },
        customer: {
          type: 'object',
          properties: {
            full_name: { type: 'string' },
            phone: { type: 'string' },
            city: { type: 'string', description: 'İl' },
            district: { type: 'string', description: 'İlçe' },
            address: { type: 'string', description: 'Mahalle, sokak, bina ve kapı no' },
            email: { type: 'string', description: 'İsteğe bağlı' },
            note: { type: 'string', description: 'İsteğe bağlı sipariş notu' },
          },
          required: ['full_name', 'phone', 'city', 'district', 'address'],
        },
      },
      required: ['items', 'payment_method', 'customer'],
    },
  },
  {
    name: 'track_order',
    description: 'Sipariş durumunu ve kargo takip bilgisini getirir. Sipariş numarası ve siparişteki telefon numarası gerekir.',
    input_schema: {
      type: 'object',
      properties: { order_number: { type: 'string' }, phone: { type: 'string' } },
      required: ['order_number', 'phone'],
    },
  },
  {
    name: 'request_human',
    description:
      'Konuşmayı mağaza ekibine aktarır (insan desteği). Şikâyet, iade/hasar, özel talep, pazarlık veya çözemediğin konularda kullan.',
    input_schema: {
      type: 'object',
      properties: {
        reason: { type: 'string', description: 'Kısa sebep' },
        contact: { type: 'string', description: 'İsteğe bağlı: müşterinin verdiği telefon/ad' },
      },
      required: ['reason'],
    },
  },
];

// ---------------------------------------------------------------------------
// Araçları çalıştır
// ---------------------------------------------------------------------------

function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function runTool(name: string, input: any, conv: Conversation, blocks: any[]): any {
  try {
    switch (name) {
      case 'search_products': {
        const r = searchProducts({ query: input?.query, max_price: input?.max_price, in_stock_only: input?.in_stock_only });
        // Modele kısa liste gider (token tasarrufu)
        return {
          count: r.count,
          products: r.products.map((p) => ({
            product_id: p.product_id,
            variant_id: p.variant_id,
            name: p.name,
            variant: p.variant_title,
            category: p.category,
            price_per_meter: p.price_per_meter,
            old_price: p.old_price,
            in_stock: p.in_stock,
            stock_meter: p.stock_meter,
            variant_count: p.variant_count,
          })),
        };
      }
      case 'get_product_details':
        return getProductDetails(input?.product_id);
      case 'show_products': {
        const cards = cardsFor(Array.isArray(input?.items) ? input.items : []);
        if (!cards.length) return { error: 'Gösterilecek ürün bulunamadı (id kontrol et).' };
        blocks.push({ type: 'products', id: newId('b'), products: cards });
        conv.events.products_shown += cards.length;
        return { shown: cards.length, note: 'Kartlar müşteriye gösterildi.' };
      }
      case 'add_to_cart': {
        const db: any = dbRepo.readCatalog();
        const items: any[] = [];
        const errors: string[] = [];
        for (const it of (Array.isArray(input?.items) ? input.items : []).slice(0, 15)) {
          const p = findProduct(db, it.product_id);
          if (!p) {
            errors.push(`Ürün bulunamadı: ${it.product_id}`);
            continue;
          }
          const vars = (db.product_variants || []).filter((v: any) => v.product_id === p.id && v.is_active !== 0);
          if (vars.length && !vars.some((v: any) => v.id === it.variant_id)) {
            errors.push(`"${p.name}" için variant_id gerekli (get_product_details ile bul).`);
            continue;
          }
          const card = productCard(db, p, it.variant_id || null);
          if (!card.in_stock) {
            errors.push(`"${p.name}" stokta yok.`);
            continue;
          }
          let m = Number(it.meters) || card.min_meter;
          m = Math.max(card.min_meter, Math.round(m / card.meter_step) * card.meter_step);
          if (card.stock_meter !== null && m > card.stock_meter) {
            errors.push(`"${p.name}" için stokta ${card.stock_meter} m var.`);
            continue;
          }
          items.push({ ...card, meters: Math.round(m * 100) / 100 });
        }
        if (items.length) {
          blocks.push({ type: 'cart', id: newId('b'), items });
          conv.events.cart_adds += items.length;
        }
        return { added: items.map((i) => `${i.name}${i.variant_title ? ` (${i.variant_title})` : ''} ${i.meters} m`), errors };
      }
      case 'prepare_order': {
        const r = buildOrderDraft(input);
        if (!r.ok) return { error: (r as any).error };
        const draftId = newId('dr');
        conv.drafts = Object.fromEntries(
          Object.entries(conv.drafts || {}).filter(([, d]: any) => Date.now() - (d.created_at || 0) < 2 * 3600 * 1000)
        );
        conv.drafts[draftId] = r.draft;
        blocks.push({ type: 'order_summary', id: newId('b'), draft_id: draftId, summary: r.summary });
        return {
          shown: true,
          grand_total: r.summary.grand_total,
          note: 'Özet kartı gösterildi. Müşteri "Siparişi Onayla" butonuna basınca sipariş oluşacak; henüz oluşmadı.',
        };
      }
      case 'track_order':
        return trackOrder(input?.order_number, input?.phone);
      case 'request_human': {
        const reason = String(input?.reason || '').slice(0, 300);
        const contact = String(input?.contact || '').slice(0, 120);
        const first = !conv.needs_human;
        conv.needs_human = 1;
        conv.human_reason = reason;
        if (contact) conv.human_contact = contact;
        blocks.push({ type: 'handoff', id: newId('b') });
        if (first) notifyHuman(conv, reason, contact);
        return { ok: true, note: 'Ekibe iletildi. Mesai saatlerinde (Pzt–Cmt 09:00–18:00) dönüş yapılacak.' };
      }
      default:
        return { error: 'Bilinmeyen araç' };
    }
  } catch (e: any) {
    console.error('[kumas-danismani] araç hatası', name, e?.message);
    return { error: 'Araç çalışırken bir hata oluştu.' };
  }
}

function notifyHuman(conv: Conversation, reason: string, contact: string) {
  const to = process.env.ORDER_NOTIFY_EMAIL || process.env.SMTP_USER;
  if (!to) return;
  const last = conv.messages
    .slice(-8)
    .map((m) => `<p style="margin:4px 0"><b>${m.role === 'user' ? 'Müşteri' : 'Danışman'}:</b> ${escapeHtml(m.text).slice(0, 500)}</p>`)
    .join('');
  sendEmailNotification({
    recipientEmail: to,
    subject: `💬 Kumaş Danışmanı: müşteri sizinle görüşmek istiyor`,
    templateType: 'ADMIN_ALERT',
    bodyText: `Kumaş Danışmanı bir konuşmayı ekibe aktardı. Sebep: ${reason} ${contact ? `İletişim: ${contact}` : ''}`,
    bodyHtml: emailLayout(
      'Konuşma ekibe aktarıldı',
      `<p><b>Sebep:</b> ${escapeHtml(reason)}${contact ? `<br><b>İletişim:</b> ${escapeHtml(contact)}` : ''}</p>${last}
<p><a href="https://bursakumasdunyasi.com/admin/kumas-danismani?c=${encodeURIComponent(conv.id)}" style="color:#7a1430">Konuşmayı panelde aç</a></p>`
    ),
  }).catch(() => {});
}

function escapeHtml(s: any) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ---------------------------------------------------------------------------
// Geçmişi kısalt: tool_use / tool_result çiftleri bölünmesin
// ---------------------------------------------------------------------------

const isPlainUserMsg = (m: any) =>
  m &&
  m.role === 'user' &&
  (typeof m.content === 'string' || (Array.isArray(m.content) && !m.content.some((c: any) => c.type === 'tool_result')));

/**
 * Modelin "düşünme" (thinking) blokları yalnızca o anki tur içinde geri gönderilebilir;
 * önceki turlardakiler (geçmiş kısaltıldığında imzaları geçersiz kalır) çıkarılır.
 */
function stripOldThinking(h: any[]): any[] {
  let lastUser = -1;
  for (let i = h.length - 1; i >= 0; i--) {
    if (isPlainUserMsg(h[i])) {
      lastUser = i;
      break;
    }
  }
  return h.map((m, i) => {
    if (i >= lastUser || m.role !== 'assistant' || !Array.isArray(m.content)) return m;
    const content = m.content.filter((c: any) => c.type !== 'thinking' && c.type !== 'redacted_thinking');
    return { ...m, content: content.length ? content : [{ type: 'text', text: '…' }] };
  });
}

/** Geçmişin modele gönderilecek başlangıç noktası (bir tur boyunca sabit tutulur) */
function trimStart(h: any[]): number {
  let start = Math.max(0, h.length - HISTORY_KEEP);
  // Başlangıç, düz metinli bir kullanıcı mesajı olmalı (tool_result değil)
  while (start < h.length) {
    const m = h[start];
    const isPlainUser =
      m.role === 'user' &&
      (typeof m.content === 'string' || (Array.isArray(m.content) && !m.content.some((c: any) => c.type === 'tool_result')));
    if (isPlainUser) break;
    start++;
  }
  return start;
}

// ---------------------------------------------------------------------------
// Ana fonksiyon
// ---------------------------------------------------------------------------

export interface ChatResult {
  reply: string;
  blocks: any[];
  error?: string;
}

async function callClaude(body: any): Promise<any> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Object.assign(new Error('ANTHROPIC_API_KEY tanımlı değil'), { code: 'NO_KEY' });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    if (!res.ok) {
      const msg = json?.error?.message || text.slice(0, 300);
      throw Object.assign(new Error(`Claude API ${res.status}: ${msg}`), { status: res.status });
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export async function runAssistant(conv: Conversation, userText: string, pageContext: string): Promise<ChatResult> {
  const settings = getAssistantSettings();
  const blocks: any[] = [];

  // Kullanıcı mesajı (+ sayfa bağlamı ve bekleyen sistem notları)
  const notes = (conv.pending_notes || []).splice(0);
  const prefix = [...notes.map((n) => `[Sistem] ${n}`), pageContext ? `[Sayfa] ${pageContext}` : ''].filter(Boolean).join('\n');
  conv.api_history.push({ role: 'user', content: prefix ? `${prefix}\n\n${userText}` : userText });

  const system = [{ type: 'text', text: systemPrompt(settings.extra_info || ''), cache_control: { type: 'ephemeral' } }];
  const tools = TOOLS.map((t, i) => (i === TOOLS.length - 1 ? { ...t, cache_control: { type: 'ephemeral' } } : t));

  let finalText = '';
  // Tur boyunca aynı başlangıç: düşünme bloklarının imzası önceki içeriğe bağlıdır
  const base = trimStart(conv.api_history);
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const resp = await callClaude({
        model: settings.model,
        max_tokens: 1024,
        system,
        tools,
        messages: stripOldThinking(conv.api_history.slice(base)),
      });
      const u = resp?.usage || {};
      conv.usage.input += Number(u.input_tokens) || 0;
      conv.usage.output += Number(u.output_tokens) || 0;
      conv.usage.cache_read += Number(u.cache_read_input_tokens) || 0;
      conv.usage.cache_write += Number(u.cache_creation_input_tokens) || 0;
      conv.usage.calls += 1;

      const content: any[] = Array.isArray(resp?.content) ? resp.content : [];
      conv.api_history.push({ role: 'assistant', content });
      const texts = content.filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
      const toolUses = content.filter((c) => c.type === 'tool_use');

      if (resp?.stop_reason === 'tool_use' && toolUses.length) {
        if (texts) finalText += (finalText ? '\n\n' : '') + texts;
        const results = toolUses.map((tu) => ({
          type: 'tool_result',
          tool_use_id: tu.id,
          content: JSON.stringify(runTool(tu.name, tu.input, conv, blocks)).slice(0, 12000),
        }));
        conv.api_history.push({ role: 'user', content: results });
        continue;
      }
      finalText += (finalText ? '\n\n' : '') + texts;
      break;
    }
    // Döngü araç çağrısıyla bittiyse geçmişi tutarlı bırak
    const last = conv.api_history[conv.api_history.length - 1];
    if (last && last.role === 'user' && Array.isArray(last.content) && last.content.some((c: any) => c.type === 'tool_result')) {
      conv.api_history.push({ role: 'assistant', content: [{ type: 'text', text: finalText || 'Devam edelim.' }] });
    }
    // Tur bitti: kayıtlı geçmişte düşünme bloklarına gerek yok
    conv.api_history = conv.api_history.map((m: any) =>
      m.role === 'assistant' && Array.isArray(m.content)
        ? (() => {
            const content = m.content.filter((c: any) => c.type !== 'thinking' && c.type !== 'redacted_thinking');
            return { ...m, content: content.length ? content : [{ type: 'text', text: '…' }] };
          })()
        : m
    );
    if (!finalText.trim()) finalText = blocks.length ? 'Buyurun.' : 'Size nasıl yardımcı olabilirim?';
    return { reply: finalText.trim(), blocks };
  } catch (e: any) {
    console.error('[kumas-danismani] Claude API hatası:', e?.message);
    // Geçmişi bozuk bırakma: son kullanıcı mesajına kısa bir yanıt ekle
    const last = conv.api_history[conv.api_history.length - 1];
    if (last && last.role === 'user') {
      conv.api_history.push({ role: 'assistant', content: [{ type: 'text', text: '(Teknik bir sorun nedeniyle yanıt verilemedi.)' }] });
    }
    if (!conv.needs_human) {
      conv.needs_human = 1;
      conv.human_reason = 'Danışman teknik bir sorun nedeniyle yanıt veremedi';
      notifyHuman(conv, conv.human_reason, '');
    }
    return {
      reply:
        'Şu an teknik bir sorun nedeniyle yanıt veremiyorum. Mesajınızı ekibimize ilettim; mesai saatlerinde (Pzt–Cmt 09:00–18:00) size dönüş yapılacak. Acil durumlar için 0 (542) 393 98 16 numarasından bize ulaşabilirsiniz.',
      blocks: [{ type: 'handoff', id: newId('b') }],
      error: e?.code === 'NO_KEY' ? 'no_key' : 'api_error',
    };
  }
}
