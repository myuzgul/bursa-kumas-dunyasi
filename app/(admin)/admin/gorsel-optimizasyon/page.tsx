'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ImageDown, Play, RefreshCw, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

interface Job {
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

const mb = (n: number) => `${(n / 1024 / 1024).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} MB`;

export default function AdminImageOptimizePage() {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [sharpError, setSharpError] = useState('');
  const [pending, setPending] = useState<{ local: number; remote: number }>({ local: 0, remote: 0 });
  const [job, setJob] = useState<Job | null>(null);
  const [includeRemote, setIncludeRemote] = useState(true);
  const [authError, setAuthError] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const logRef = useRef<HTMLPreElement>(null);

  const loadStatus = useCallback(async () => {
    const res = await fetch('/api/admin/image-optimize', { cache: 'no-store' });
    if (res.status === 401) {
      setAuthError(true);
      return;
    }
    const data = await res.json();
    setAvailable(Boolean(data.available));
    setSharpError(data.error || '');
    setPending(data.pending || { local: 0, remote: 0 });
    setJob(data.job || null);
  }, []);

  useEffect(() => {
    loadStatus().catch(() => setMessage('Durum alınamadı.'));
  }, [loadStatus]);

  // Çalışan işi takip et
  useEffect(() => {
    if (!job || job.status !== 'running') return;
    const t = setInterval(async () => {
      try {
        const res = await fetch(`/api/admin/image-optimize?job=${job.id}`, { cache: 'no-store' });
        const data = await res.json();
        if (data.job) {
          setJob(data.job);
          if (data.job.status !== 'running') loadStatus();
        }
      } catch {
        // geçici hata, bir sonraki turda tekrar denenir
      }
    }, 2500);
    return () => clearInterval(t);
  }, [job, loadStatus]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [job?.logs.length]);

  const start = async () => {
    setStarting(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/image-optimize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ includeRemote }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Başlatılamadı.');
      setJob(data.job);
    } catch (err: any) {
      setMessage(err.message);
    } finally {
      setStarting(false);
    }
  };

  if (authError) {
    return (
      <div className="max-w-lg mx-auto mt-16 p-6 bg-white rounded-2xl border border-red-200 text-center space-y-2">
        <AlertTriangle className="w-8 h-8 text-red-500 mx-auto" />
        <p className="font-bold text-sm text-slate-900">Oturum gerekli</p>
        <a href="/auth/giris" className="inline-block mt-2 px-4 py-2 bg-blue-900 text-white text-xs font-bold rounded-xl">Giriş Yap</a>
      </div>
    );
  }

  const running = job?.status === 'running';
  const pct = job && job.total > 0 ? Math.round((job.processed / job.total) * 100) : 0;

  return (
    <div className="space-y-5 max-w-4xl mx-auto pb-16">
      <div>
        <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
          <ImageDown className="w-6 h-6 text-blue-900" /> Görselleri WebP&apos;ye Çevir
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          WebP görseller aynı kalitede 3-10 kat daha küçüktür; site özellikle mobilde çok daha hızlı açılır.
          Yeni yüklediğiniz görseller zaten otomatik olarak WebP&apos;ye çevrilir.
        </p>
      </div>

      {available === false && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
          <div className="font-black flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> WebP dönüştürücü sunucuda kurulu değil</div>
          <p>Sunucuda proje klasöründe <code className="bg-white px-1 rounded">npm install</code> çalıştırıp siteyi yeniden başlatın. O zamana kadar görseller orijinal hâliyle kaydedilir; site normal çalışır.</p>
          {sharpError && <p className="font-mono text-[10px] bg-white/70 rounded p-2 break-all">Teknik ayrıntı: {sharpError}</p>}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="p-4 bg-white rounded-2xl border border-slate-200">
          <div className="text-[11px] font-bold text-slate-500">Sunucudaki JPG/PNG görseller</div>
          <div className="text-2xl font-black text-slate-900">{pending.local}</div>
          <div className="text-[10px] text-slate-500">/uploads klasöründe, henüz WebP olmayan</div>
        </div>
        <div className="p-4 bg-white rounded-2xl border border-slate-200">
          <div className="text-[11px] font-bold text-slate-500">Eski siteden gelen görseller</div>
          <div className="text-2xl font-black text-amber-700">{pending.remote}</div>
          <div className="text-[10px] text-slate-500">bursakumasdunyasi.com/wp-content adresinden çekiliyor</div>
        </div>
      </div>

      {pending.remote > 0 && (
        <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex gap-2">
          <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            Bu görseller hâlâ eski siteden yükleniyor. Alan adı yeni sunucuya geçtiğinde <strong>kırılırlar</strong>.
            Aşağıdaki seçenek işaretliyken başlatırsanız hepsi indirilip bu sunucuya WebP olarak kaydedilir.
            Alan adı geçişinden önce (WooCommerce aktarımından sonra) mutlaka çalıştırın.
          </span>
        </div>
      )}

      <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3">
        <label className="flex items-start gap-2 text-xs font-bold text-slate-800 cursor-pointer">
          <input type="checkbox" checked={includeRemote} onChange={(e) => setIncludeRemote(e.target.checked)} disabled={running} className="mt-0.5" />
          <span>
            Eski siteden gelen görselleri de indir ve bu sunucuya WebP olarak kaydet
            <span className="block text-[10px] font-semibold text-slate-500">Taşıma için önerilir. Orijinal dosyalar silinmez, işlem tekrar çalıştırılabilir.</span>
          </span>
        </label>
        <div className="flex items-center gap-2">
          <button
            onClick={start}
            disabled={running || starting || available === false}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-black rounded-xl disabled:opacity-50"
          >
            {running ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? 'Çevriliyor...' : 'Dönüştürmeyi Başlat'}
          </button>
          <button onClick={() => loadStatus()} className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl">
            <RefreshCw className="w-4 h-4" /> Yenile
          </button>
        </div>
        {message && <p className="text-xs font-bold text-red-600">{message}</p>}
      </div>

      {job && (
        <div className="p-4 bg-white rounded-2xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="flex items-center gap-1.5">
              {job.status === 'done' ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : job.status === 'error' ? <AlertTriangle className="w-4 h-4 text-red-600" /> : <RefreshCw className="w-4 h-4 animate-spin text-blue-800" />}
              {job.status === 'done' ? 'Tamamlandı' : job.status === 'error' ? 'Hata' : 'Çalışıyor'} · {job.processed} / {job.total}
            </span>
            <span className="text-slate-500">%{pct}</span>
          </div>
          <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
            <div className="h-full bg-blue-800 transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[11px]">
            <div className="p-2 rounded-lg bg-slate-50"><div className="text-slate-500 font-bold">Çevrilen</div><div className="font-black text-slate-900">{job.converted}</div></div>
            <div className="p-2 rounded-lg bg-slate-50"><div className="text-slate-500 font-bold">İndirilen</div><div className="font-black text-slate-900">{job.downloaded}</div></div>
            <div className="p-2 rounded-lg bg-slate-50"><div className="text-slate-500 font-bold">Boyut</div><div className="font-black text-emerald-700">{mb(job.bytesBefore)} → {mb(job.bytesAfter)}</div></div>
            <div className="p-2 rounded-lg bg-slate-50"><div className="text-slate-500 font-bold">Atlanan</div><div className={`font-black ${job.failed ? 'text-amber-700' : 'text-slate-900'}`}>{job.failed}</div></div>
          </div>
          <pre ref={logRef} className="text-[10px] leading-relaxed bg-slate-950 text-slate-200 rounded-xl p-3 max-h-64 overflow-auto whitespace-pre-wrap">
            {job.logs.join('\n') || 'Başlıyor...'}
          </pre>
        </div>
      )}
    </div>
  );
}
