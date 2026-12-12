/**
 * Görsel optimizasyonu (WebP).
 *
 * 1) Yeni yüklenen görseller yükleme anında WebP'ye çevrilir ve en fazla 2000 px genişliğe küçültülür.
 * 2) Sitedeki mevcut görseller panelden tek tuşla WebP'ye çevrilir:
 *    - /uploads altındaki JPG/PNG dosyaları → yanına .webp kopyası oluşturulur
 *    - (isteğe bağlı) bursakumasdunyasi.com/wp-content/uploads adresinden gelen görseller indirilip
 *      /uploads/wc/ altına WebP olarak kaydedilir. Bu, alan adı yeni sunucuya taşındığında
 *      eski görsellerin kırılmasını da önler.
 *    Ardından veritabanındaki adresler yeni WebP adresleriyle değiştirilir. Orijinal dosyalar silinmez.
 *
 * WebP dönüşümü için `sharp` paketi gerekir. Kurulu değilse site çalışmaya devam eder,
 * görseller olduğu gibi kaydedilir.
 */
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { readDb, writeDb } from '../db/repo';

const UPLOADS_DIR = path.join(process.cwd(), 'public', 'uploads');
export const WEBP_MAX_WIDTH = 2000;
export const WEBP_QUALITY = 80;

declare const __non_webpack_require__: any;

let sharpCache: any | null | undefined;
let sharpCheckedAt = 0;
let sharpError = '';

/** Derleyiciye (webpack) takılmadan Node'un kendi require fonksiyonunu döner. */
function nodeRequire(): any {
  try {
    if (typeof __non_webpack_require__ === 'function') return __non_webpack_require__;
  } catch {
    // yok sayılır
  }
  try {
    // eslint-disable-next-line no-eval
    return eval('require');
  } catch {
    return null;
  }
}

/**
 * sharp'ı çalışma anında yükler. Paket yoksa null döner, site çalışmaya devam eder.
 * Bulunamazsa dakikada bir tekrar dener (sonradan kurulursa yeniden başlatmadan da algılanır).
 */
export function getSharp(): any | null {
  if (sharpCache) return sharpCache;
  if (sharpCache === null && Date.now() - sharpCheckedAt < 60 * 1000) return null;
  sharpCheckedAt = Date.now();
  const req = nodeRequire();
  const candidates = ['sharp', path.join(process.cwd(), 'node_modules', 'sharp')];
  for (const c of candidates) {
    try {
      if (!req) throw new Error('require kullanılamıyor');
      const mod = req(c);
      sharpCache = mod && mod.default ? mod.default : mod;
      sharpError = '';
      return sharpCache;
    } catch (err: any) {
      sharpError = String(err?.message || err).split('\n')[0].slice(0, 300);
    }
  }
  sharpCache = null;
  console.error('[webp] sharp yüklenemedi:', sharpError);
  return null;
}

export function getSharpError() {
  return sharpError;
}

export function isWebpAvailable() {
  return Boolean(getSharp());
}

/** Görseli WebP'ye çevirir. Başarısız olursa null döner. */
export async function convertToWebp(input: any, maxWidth = WEBP_MAX_WIDTH, quality = WEBP_QUALITY): Promise<any | null> {
  const sharp = getSharp();
  if (!sharp) return null;
  try {
    return await sharp(input, { failOn: 'none' })
      .rotate()
      .resize({ width: maxWidth, withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer();
  } catch {
    return null;
  }
}

function writeAtomic(file: string, data: any) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

// ---------------------------------------------------------------------------
// Veritabanındaki görsel adresleri
// ---------------------------------------------------------------------------

const SKIP_COLLECTIONS = new Set([
  'audit_logs', 'email_logs', 'sms_logs', 'security_logs', 'user_sessions', 'stock_history', 'price_history',
  'carts', 'cart_items', 'payments', 'shipping_logs', 'invoice_logs', 'order_status_history',
]);

const LOCAL_RE = /^\/uploads\/[^?#]+\.(jpe?g|png)$/i;
const REMOTE_RE = /^https?:\/\/(www\.)?bursakumasdunyasi\.com\/wp-content\/uploads\/[^?#]+\.(jpe?g|png|webp)(\?[^#]*)?$/i;

function walkStrings(node: any, visit: (s: string) => string | void, depth = 0): any {
  if (depth > 12 || node === null || node === undefined) return node;
  if (typeof node === 'string') {
    const r = visit(node);
    return r === undefined ? node : r;
  }
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) node[i] = walkStrings(node[i], visit, depth + 1);
    return node;
  }
  if (typeof node === 'object') {
    for (const k of Object.keys(node)) node[k] = walkStrings(node[k], visit, depth + 1);
  }
  return node;
}

function forEachCollection(db: any, fn: (value: any, key: string) => any) {
  for (const key of Object.keys(db)) {
    if (SKIP_COLLECTIONS.has(key)) continue;
    db[key] = fn(db[key], key);
  }
}

export function collectImageUrls(db: any) {
  const local = new Set<string>();
  const remote = new Set<string>();
  forEachCollection(db, (v) =>
    walkStrings(v, (s) => {
      if (s.length > 1000) return;
      if (LOCAL_RE.test(s)) local.add(s);
      else if (REMOTE_RE.test(s)) remote.add(s);
    })
  );
  return { local: Array.from(local), remote: Array.from(remote) };
}

/** Taze veritabanında eşleşen adresleri değiştirir ve kaydeder. Değişen alan sayısını döner. */
function applyMapping(mapping: Map<string, string>): number {
  if (mapping.size === 0) return 0;
  const db: any = readDb();
  let changed = 0;
  forEachCollection(db, (v) =>
    walkStrings(v, (s) => {
      const to = mapping.get(s);
      if (to && to !== s) {
        changed++;
        return to;
      }
    })
  );
  if (changed > 0) writeDb(db);
  return changed;
}

function localWebpPath(url: string) {
  // /uploads/a/b.jpg → public/uploads/a/b.webp
  const rel = decodeURIComponent(url.replace(/^\/uploads\//, ''));
  if (rel.includes('..')) return null;
  const src = path.join(UPLOADS_DIR, rel);
  const outRel = rel.replace(/\.(jpe?g|png)$/i, '.webp');
  return { src, out: path.join(UPLOADS_DIR, outRel), url: `/uploads/${outRel.split(path.sep).join('/')}` };
}

export function remoteWebpPath(url: string) {
  const u = new URL(url);
  const rel = decodeURIComponent(u.pathname.replace(/^\/wp-content\/uploads\//, ''));
  const dir = path.posix.dirname(rel).replace(/[^0-9A-Za-z/_-]/g, '');
  const base = path.posix.basename(rel).replace(/\.(jpe?g|png|webp)$/i, '').replace(/[^0-9A-Za-z_-]/g, '-').slice(0, 80);
  const hash = crypto.createHash('sha1').update(url).digest('hex').slice(0, 8);
  const outRel = `wc/${dir && dir !== '.' ? `${dir}/` : ''}${base}-${hash}.webp`;
  return { out: path.join(UPLOADS_DIR, ...outRel.split('/')), url: `/uploads/${outRel}` };
}

async function fetchImage(url: string): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'Mozilla/5.0 (BursaKumasDunyasi image migrator)' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const type = res.headers.get('content-type') || '';
    if (type && !type.startsWith('image/')) throw new Error(`görsel değil (${type})`);
    const ab = await res.arrayBuffer();
    if (ab.byteLength > 40 * 1024 * 1024) throw new Error('dosya çok büyük');
    return Buffer.from(ab);
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Arka plan işi
// ---------------------------------------------------------------------------

export interface ImageJob {
  id: string;
  status: 'running' | 'done' | 'error';
  includeRemote: boolean;
  startedAt: string;
  finishedAt: string | null;
  total: number;
  processed: number;
  converted: number;
  downloaded: number;
  reused: number;
  failed: number;
  bytesBefore: number;
  bytesAfter: number;
  dbChanges: number;
  logs: string[];
  error: string | null;
}

const g = globalThis as any;
const jobs: Map<string, ImageJob> = g.__bkdImageJobs || (g.__bkdImageJobs = new Map());

export function getImageJob(id: string) {
  return jobs.get(id) || null;
}

export function getRunningImageJob() {
  return Array.from(jobs.values()).find((j) => j.status === 'running') || null;
}

export function getLastImageJob() {
  const all = Array.from(jobs.values());
  return all.length ? all[all.length - 1] : null;
}

export function startImageJob(options: { includeRemote: boolean }): ImageJob {
  const running = getRunningImageJob();
  if (running) return running;
  if (!getSharp()) {
    throw new Error('WebP dönüştürücü (sharp) sunucuda kurulu değil. Kurulum komutunu çalıştırıp siteyi yeniden başlatın.');
  }
  const job: ImageJob = {
    id: `img-${Date.now()}`,
    status: 'running',
    includeRemote: options.includeRemote,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    total: 0,
    processed: 0,
    converted: 0,
    downloaded: 0,
    reused: 0,
    failed: 0,
    bytesBefore: 0,
    bytesAfter: 0,
    dbChanges: 0,
    logs: [],
    error: null,
  };
  jobs.set(job.id, job);
  // eski işleri temizle
  if (jobs.size > 5) jobs.delete(jobs.keys().next().value as string);
  runJob(job).catch((err) => {
    job.status = 'error';
    job.error = err?.message || String(err);
    job.finishedAt = new Date().toISOString();
    log(job, `HATA: ${job.error}`);
  });
  return job;
}

function log(job: ImageJob, msg: string) {
  const line = `[${new Date().toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul' })}] ${msg}`;
  job.logs.push(line);
  if (job.logs.length > 400) job.logs.splice(0, job.logs.length - 400);
}

async function runJob(job: ImageJob) {
  const { local, remote } = collectImageUrls(readDb());
  const tasks: Array<{ kind: 'local' | 'remote'; url: string }> = [
    ...local.map((url) => ({ kind: 'local' as const, url })),
    ...(job.includeRemote ? remote.map((url) => ({ kind: 'remote' as const, url })) : []),
  ];
  job.total = tasks.length;
  log(job, `${local.length} yerel görsel${job.includeRemote ? `, ${remote.length} canlı site görseli` : ''} bulundu.`);
  if (!job.includeRemote && remote.length > 0) {
    log(job, `Not: ${remote.length} görsel hâlâ eski siteden geliyor (canlı site görsellerini dahil etmediniz).`);
  }

  const pending = new Map<string, string>();
  const flush = () => {
    const n = applyMapping(pending);
    job.dbChanges += n;
    pending.clear();
  };

  let cursor = 0;
  const worker = async () => {
    while (cursor < tasks.length) {
      const t = tasks[cursor++];
      try {
        if (t.kind === 'local') {
          const p = localWebpPath(t.url);
          if (!p) throw new Error('geçersiz yol');
          if (fs.existsSync(p.out)) {
            job.reused++;
          } else {
            if (!fs.existsSync(p.src)) throw new Error('dosya bulunamadı');
            const buf = fs.readFileSync(p.src);
            const out = await convertToWebp(buf);
            if (!out) throw new Error('dönüştürülemedi');
            writeAtomic(p.out, out);
            job.converted++;
            job.bytesBefore += buf.length;
            job.bytesAfter += out.length;
          }
          pending.set(t.url, p.url);
        } else {
          const p = remoteWebpPath(t.url);
          if (fs.existsSync(p.out)) {
            job.reused++;
          } else {
            const buf = await fetchImage(t.url);
            job.downloaded++;
            const out = await convertToWebp(buf);
            if (!out) throw new Error('dönüştürülemedi');
            writeAtomic(p.out, out);
            job.converted++;
            job.bytesBefore += buf.length;
            job.bytesAfter += out.length;
          }
          pending.set(t.url, p.url);
        }
      } catch (err: any) {
        job.failed++;
        if (job.failed <= 50) log(job, `Atlandı: ${t.url} (${err?.message || err})`);
      } finally {
        job.processed++;
        if (pending.size >= 40) flush();
        if (job.processed % 50 === 0) log(job, `İlerleme: ${job.processed} / ${job.total}`);
      }
    }
  };

  await Promise.all([worker(), worker(), worker()]);
  flush();

  const mb = (n: number) => (n / 1024 / 1024).toFixed(1);
  log(
    job,
    `Bitti. ${job.converted} görsel WebP'ye çevrildi (${mb(job.bytesBefore)} MB → ${mb(job.bytesAfter)} MB), ` +
      `${job.reused} görsel daha önce çevrilmişti, ${job.failed} görsel atlandı. Veritabanında ${job.dbChanges} adres güncellendi.`
  );
  job.status = 'done';
  job.finishedAt = new Date().toISOString();
}
