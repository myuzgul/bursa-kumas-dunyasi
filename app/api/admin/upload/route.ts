import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { convertToWebp } from '@/lib/services/imageOptimizer';
import { getAuthenticatedUser, checkRateLimit } from '@/lib/auth';

// Yalnızca görsel dosyalar kabul edilir
const ALLOWED_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.svg', '.heic', '.heif']);
// Bu türler otomatik olarak WebP'ye çevrilir (gif animasyonu, svg vektörü bozulmasın diye çevrilmez)
const CONVERT_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.heic', '.heif']);

export async function POST(req: Request) {
  try {
    const formData = await req.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return NextResponse.json({ message: 'Dosya seçilmedi.' }, { status: 400 });
    }

    const ext = (path.extname(file.name) || '.jpg').toLowerCase();
    if (!ALLOWED_EXT.has(ext)) {
      return NextResponse.json({ message: 'Sadece görsel dosyaları yüklenebilir (JPG, PNG, WEBP, GIF, AVIF, SVG).' }, { status: 400 });
    }

    // Yönetici dışındaki yüklemeler (ürün yorumu fotoğrafı): yalnızca fotoğraf, en fazla 8 MB,
    // dakikada 10 dosya ve mutlaka WebP'ye çevrilerek kaydedilir (SVG/GIF gibi dosyalar kabul edilmez).
    const auth = await getAuthenticatedUser(req).catch(() => null);
    const isAdmin = auth?.role === 'admin';
    if (!isAdmin) {
      const ip = req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
      if (!checkRateLimit(`upload_${ip}`, 10, 60 * 1000).allowed) {
        return NextResponse.json({ message: 'Çok fazla yükleme yapıldı. Lütfen biraz sonra tekrar deneyin.' }, { status: 429 });
      }
      if (!CONVERT_EXT.has(ext)) {
        return NextResponse.json({ message: 'Sadece fotoğraf yüklenebilir (JPG, PNG, WEBP).' }, { status: 400 });
      }
      if (file.size > 8 * 1024 * 1024) {
        return NextResponse.json({ message: 'Fotoğraf en fazla 8 MB olabilir.' }, { status: 400 });
      }
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Create uploads directory if not exists
    const uploadsDir = path.join(process.cwd(), 'public', 'uploads');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    // Generate safe unique filename
    const cleanName = path.basename(file.name, path.extname(file.name)).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
    const stamp = `kumas-${Date.now()}-${cleanName}`;

    // WebP'ye çevir (sunucuda dönüştürücü yoksa orijinal dosya kaydedilir, yükleme yine çalışır)
    let output = buffer;
    let finalExt = ext;
    let converted = false;
    if (CONVERT_EXT.has(ext)) {
      const webp = await convertToWebp(buffer);
      if (webp && (ext !== '.webp' || webp.length < buffer.length)) {
        output = webp;
        finalExt = '.webp';
        converted = true;
      }
    }

    if (!isAdmin && !converted) {
      return NextResponse.json({ message: 'Fotoğraf işlenemedi. Lütfen farklı bir fotoğraf deneyin.' }, { status: 400 });
    }

    const filename = `${stamp}${finalExt}`;
    const filepath = path.join(uploadsDir, filename);
    fs.writeFileSync(filepath, output);

    const publicUrl = `/uploads/${filename}`;
    return NextResponse.json({
      success: true,
      url: publicUrl,
      filename,
      webp: converted || finalExt === '.webp',
      original_size: buffer.length,
      size: output.length,
    });
  } catch (err: any) {
    return NextResponse.json({ message: err.message || 'Yükleme başarısız.' }, { status: 500 });
  }
}
