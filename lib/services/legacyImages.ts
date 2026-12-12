/**
 * Eski site görsel adresleri ve katalog için JPEG görseller.
 *
 * - /wp-content/uploads/2026/10/IMG_5498-scaled.jpeg  → sunucuya indirilmiş kopyası (WebP'ye çevrilmişti)
 *   JPEG olarak sunulur. Eski reklam/katalog/paylaşım görselleri kırılmaz.
 * - /feed-img/uploads/....jpg → /uploads/....webp dosyasının JPEG hali (Meta kataloğu WebP kabul etmiyor).
 * Üretilen JPEG'ler public/uploads/_jpg altında saklanır; bir kez üretilir, sonra doğrudan okunur.
 */
import fs from 'fs';
import path from 'path';
import { getSharp, remoteWebpPath } from './imageOptimizer';

const UPLOADS = path.join(process.cwd(), 'public', 'uploads');
const JPG_CACHE = path.join(UPLOADS, '_jpg');

const MIME: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

export interface ImageResult {
  body: any;
  type: string;
}

function safeJoin(base: string, rel: string) {
  const p = path.normalize(path.join(base, rel));
  return p.startsWith(base) ? p : null;
}

/** Kaynak dosyayı JPEG'e çevirir (önbellekli). Dönüştürücü yoksa dosyayı olduğu gibi döner. */
async function asJpeg(srcFile: string, cacheKey: string): Promise<ImageResult | null> {
  if (!fs.existsSync(srcFile)) return null;
  const ext = path.extname(srcFile).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return { body: fs.readFileSync(srcFile), type: 'image/jpeg' };

  const cacheFile = safeJoin(JPG_CACHE, `${cacheKey.replace(/\.[a-z0-9]+$/i, '')}.jpg`);
  if (cacheFile && fs.existsSync(cacheFile) && fs.statSync(cacheFile).mtimeMs >= fs.statSync(srcFile).mtimeMs) {
    return { body: fs.readFileSync(cacheFile), type: 'image/jpeg' };
  }
  const sharp = getSharp();
  if (!sharp) return { body: fs.readFileSync(srcFile), type: MIME[ext] || 'application/octet-stream' };
  try {
    const out = await sharp(fs.readFileSync(srcFile), { failOn: 'none' })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    if (cacheFile) {
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      const tmp = `${cacheFile}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, out);
      fs.renameSync(tmp, cacheFile);
    }
    return { body: out, type: 'image/jpeg' };
  } catch {
    return { body: fs.readFileSync(srcFile), type: MIME[ext] || 'application/octet-stream' };
  }
}

/** /feed-img/uploads/a/b.jpg → public/uploads/a/b.(webp|png|jpg|...) dosyasının JPEG'i */
export async function feedImage(relPath: string): Promise<ImageResult | null> {
  const rel = decodeURIComponent(relPath).replace(/^\/+/, '').replace(/^uploads\//, '');
  if (rel.includes('..')) return null;
  const base = rel.replace(/\.[a-z0-9]+$/i, '');
  for (const ext of ['.webp', '.jpg', '.jpeg', '.png', '.avif', '.gif']) {
    const f = safeJoin(UPLOADS, base + ext);
    if (f && fs.existsSync(f)) return asJpeg(f, base);
  }
  return null;
}

/** Eski /wp-content/uploads/... adresi → sunucudaki kopyası */
export async function legacyUpload(relPath: string): Promise<ImageResult | null> {
  const rel = relPath.replace(/^\/+/, '');
  if (rel.includes('..')) return null;
  const wantsWebp = /\.webp$/i.test(rel);

  // Aynı görselin olası adresleri (www'li/www'siz, küçük boyut ekleri olmadan)
  const variants = new Set<string>([rel]);
  variants.add(rel.replace(/-\d+x\d+(\.[a-z0-9]+)$/i, '$1'));
  variants.add(rel.replace(/-\d+x\d+(\.[a-z0-9]+)$/i, '-scaled$1'));
  variants.add(rel.replace(/\.webp$/i, '.jpg'));
  variants.add(rel.replace(/\.webp$/i, '.jpeg'));

  for (const r of Array.from(variants)) {
    for (const host of ['https://bursakumasdunyasi.com', 'https://www.bursakumasdunyasi.com', 'http://bursakumasdunyasi.com']) {
      let candidate: string;
      try {
        candidate = remoteWebpPath(`${host}/wp-content/uploads/${r}`).out;
      } catch {
        continue;
      }
      if (fs.existsSync(candidate)) {
        if (wantsWebp) return { body: fs.readFileSync(candidate), type: 'image/webp' };
        return asJpeg(candidate, `wc-legacy/${r}`);
      }
    }
  }
  // Eski dosya olduğu gibi kopyalanmışsa (public/wp-content/uploads/...)
  const direct = safeJoin(path.join(process.cwd(), 'public', 'wp-content', 'uploads'), rel);
  if (direct && fs.existsSync(direct)) {
    return { body: fs.readFileSync(direct), type: MIME[path.extname(direct).toLowerCase()] || 'application/octet-stream' };
  }
  return null;
}
