/**
 * YouTube bağlantı yardımcıları (ürün videoları için).
 * Desteklenen biçimler:
 *  https://www.youtube.com/watch?v=ID   https://youtu.be/ID
 *  https://www.youtube.com/shorts/ID     https://www.youtube.com/embed/ID
 *  https://www.youtube.com/live/ID       https://m.youtube.com/watch?v=ID
 *  veya doğrudan 11 karakterlik video kimliği
 */

const ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function parseYoutubeId(input: unknown): string | null {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  if (ID_RE.test(raw)) return raw;

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }

  const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '').toLowerCase();
  let id: string | null = null;

  if (host === 'youtu.be') {
    id = url.pathname.split('/').filter(Boolean)[0] || null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com' || host === 'music.youtube.com') {
    const v = url.searchParams.get('v');
    if (v) {
      id = v;
    } else {
      const parts = url.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(parts[0])) id = parts[1];
    }
  }

  return id && ID_RE.test(id) ? id : null;
}

/** Kaydedilecek standart bağlantı (geçersizse boş metin). */
export function normalizeYoutubeUrl(input: unknown): string {
  const id = parseYoutubeId(input);
  return id ? `https://www.youtube.com/watch?v=${id}` : '';
}

export function youtubeThumbnail(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

export function youtubeEmbedUrl(id: string, autoplay = true): string {
  return `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1${autoplay ? '&autoplay=1' : ''}`;
}
