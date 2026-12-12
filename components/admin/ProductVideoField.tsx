'use client';

import React from 'react';
import { PlayCircle, X } from 'lucide-react';
import { parseYoutubeId, youtubeThumbnail } from '@/lib/utils/youtube';

/**
 * Ürün fotoğraflarının altındaki YouTube video bağlantısı alanı.
 * Geçerli bir bağlantı girilirse video, ürün galerisinde 2. sırada gösterilir.
 */
export const ProductVideoField: React.FC<{ value: string; onChange: (v: string) => void }> = ({ value, onChange }) => {
  const id = parseYoutubeId(value);
  const hasValue = String(value || '').trim().length > 0;

  return (
    <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3">
      <div>
        <h3 className="text-xs font-black text-slate-900 flex items-center gap-1.5">
          <PlayCircle className="w-4 h-4 text-red-600" />
          Ürün Videosu (YouTube)
        </h3>
        <p className="text-[11px] text-slate-500 mt-0.5">
          YouTube video veya Shorts bağlantısını yapıştırın. Video, ürün sayfasındaki galeride <strong>2. sırada</strong>{' '}
          görünür; kapak fotoğrafı değişmez. Boş bırakılırsa video gösterilmez.
        </p>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="url"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://www.youtube.com/watch?v=... veya https://youtube.com/shorts/..."
          className={`flex-1 bg-slate-50 border rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 ${
            hasValue && !id ? 'border-red-400' : 'border-slate-300'
          }`}
        />
        {hasValue && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="p-2 rounded-xl bg-slate-100 hover:bg-red-50 hover:text-red-600 text-slate-500"
            title="Videoyu kaldır"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {hasValue && !id && (
        <p className="text-[11px] font-bold text-red-600">
          Bu bağlantı tanınmadı. Lütfen YouTube&apos;daki “Paylaş” butonundan aldığınız bağlantıyı yapıştırın.
        </p>
      )}

      {id && (
        <div className="flex items-center gap-3">
          <div className="relative w-32 aspect-video rounded-lg overflow-hidden bg-slate-900 flex-shrink-0">
            <img
              src={youtubeThumbnail(id)}
              alt="Video önizleme"
              className="w-full h-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <PlayCircle className="absolute inset-0 m-auto w-8 h-8 text-white drop-shadow" />
          </div>
          <div className="text-[11px] text-emerald-700 font-bold">
            Video tanındı ✓
            <a
              href={`https://www.youtube.com/watch?v=${id}`}
              target="_blank"
              rel="noreferrer"
              className="block text-blue-800 font-semibold underline mt-0.5"
            >
              YouTube&apos;da aç
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
