'use client';

import React, { useEffect, useState } from 'react';
import {
  Image as ImageIcon, Upload, Plus, Trash2, ArrowUp, ArrowDown, Save, RefreshCw, MousePointerClick,
  Eye, Monitor, Smartphone, AlertTriangle, CheckCircle2, Info,
} from 'lucide-react';

interface Banner {
  id: string;
  title: string;
  desktop_image_url: string;
  mobile_image_url: string;
  link_url: string;
  open_new_tab: number;
  placement: 'all' | 'desktop' | 'mobile';
  is_active: number;
  sort_order: number;
  starts_at: string | null;
  ends_at: string | null;
}

interface Stat {
  today: { clicks: number; views: number };
  yesterday: { clicks: number; views: number };
  last7: { clicks: number; views: number };
  last30: { clicks: number; views: number };
  total: { clicks: number; views: number };
  ctr_total: number;
  daily: Array<{ date: string; clicks: number; views: number }>;
}

const SIZES = {
  desktop: { width: 1920, height: 600 },
  mobile: { width: 1200, height: 450 },
};

const inputCls = 'w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900';

function newBanner(): Banner {
  return {
    id: `bnr-${Date.now()}`,
    title: '',
    desktop_image_url: '',
    mobile_image_url: '',
    link_url: '',
    open_new_tab: 0,
    placement: 'all',
    is_active: 1,
    sort_order: 0,
    starts_at: null,
    ends_at: null,
  };
}

/** Yüklenen görselin önerilen orana uyup uymadığını kontrol eder. */
function checkRatio(url: string, kind: 'desktop' | 'mobile'): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new window.Image();
    img.onload = () => {
      const want = SIZES[kind].width / SIZES[kind].height;
      const got = img.naturalWidth / img.naturalHeight;
      const diff = Math.abs(got - want) / want;
      if (img.naturalWidth < SIZES[kind].width * 0.6) {
        resolve(`Görsel küçük (${img.naturalWidth}×${img.naturalHeight}). Net görünmesi için ${SIZES[kind].width}×${SIZES[kind].height} px önerilir.`);
      } else if (diff > 0.08) {
        resolve(`Oran farklı (${img.naturalWidth}×${img.naturalHeight}). Kenarlar kırpılabilir; ${SIZES[kind].width}×${SIZES[kind].height} px önerilir.`);
      } else resolve(null);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

const fmtNum = (n: number) => n.toLocaleString('tr-TR');

export default function AdminBannersPage() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [stats, setStats] = useState<Record<string, Stat>>({});
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<Record<string, string | null>>({});
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/banners', { cache: 'no-store' });
      if (res.status === 401) {
        setAuthError(true);
        return;
      }
      const data = await res.json();
      setBanners(data.banners || []);
      setStats(data.stats || {});
      setDirty(false);
    } catch {
      setToast({ ok: false, text: 'Bannerlar yüklenemedi.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const update = (id: string, patch: Partial<Banner>) => {
    setBanners((list) => list.map((b) => (b.id === id ? { ...b, ...patch } : b)));
    setDirty(true);
  };

  const move = (idx: number, dir: -1 | 1) => {
    setBanners((list) => {
      const copy = [...list];
      const j = idx + dir;
      if (j < 0 || j >= copy.length) return list;
      [copy[idx], copy[j]] = [copy[j], copy[idx]];
      return copy;
    });
    setDirty(true);
  };

  const upload = async (b: Banner, kind: 'desktop' | 'mobile', file: File | undefined) => {
    if (!file) return;
    const key = `${b.id}-${kind}`;
    setUploading(key);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.message || 'Yükleme başarısız.');
      update(b.id, kind === 'desktop' ? { desktop_image_url: data.url } : { mobile_image_url: data.url });
      const w = await checkRatio(data.url, kind);
      setWarnings((prev) => ({ ...prev, [key]: w }));
    } catch (err: any) {
      setToast({ ok: false, text: err.message || 'Görsel yüklenemedi.' });
    } finally {
      setUploading(null);
    }
  };

  const save = async () => {
    setSaving(true);
    setToast(null);
    try {
      const res = await fetch('/api/admin/banners', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ banners }),
      });
      const data = await res.json();
      if (res.status === 401) throw new Error('Oturumunuz sona ermiş. Lütfen tekrar giriş yapın.');
      if (!res.ok) throw new Error(data.message || 'Kaydedilemedi.');
      setBanners(data.banners || []);
      setStats(data.stats || {});
      setDirty(false);
      setToast({ ok: true, text: 'Bannerlar kaydedildi. Anasayfada 1 dakika içinde görünür.' });
    } catch (err: any) {
      setToast({ ok: false, text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const mobileShown = banners.filter((b) => b.is_active === 1 && b.placement !== 'desktop').slice(0, 2).map((b) => b.id);

  const totals = Object.values(stats).reduce(
    (acc, s) => {
      acc.today += s.today.clicks;
      acc.last7 += s.last7.clicks;
      acc.last30 += s.last30.clicks;
      acc.total += s.total.clicks;
      acc.views += s.total.views;
      return acc;
    },
    { today: 0, last7: 0, last30: 0, total: 0, views: 0 }
  );

  if (authError) {
    return (
      <div className="max-w-lg mx-auto mt-16 p-6 bg-white rounded-2xl border border-red-200 text-center space-y-2">
        <AlertTriangle className="w-8 h-8 text-red-500 mx-auto" />
        <p className="font-bold text-sm text-slate-900">Oturum gerekli</p>
        <p className="text-xs text-slate-500">Bu sayfayı görmek için yönetici olarak tekrar giriş yapın.</p>
        <a href="/auth/giris" className="inline-block mt-2 px-4 py-2 bg-blue-900 text-white text-xs font-bold rounded-xl">Giriş Yap</a>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <ImageIcon className="w-6 h-6 text-blue-900" /> Anasayfa Bannerları
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Masaüstünde slider olarak döner, mobilde ilk 2 banner alt alta gösterilir. Tıklama ve gösterimler aşağıda.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Yenile
          </button>
          <button
            onClick={() => {
              setBanners((l) => [...l, newBanner()]);
              setDirty(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-xl"
          >
            <Plus className="w-4 h-4" /> Yeni Banner
          </button>
        </div>
      </div>

      {toast && (
        <div className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 border ${toast.ok ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}

      {/* Ölçü rehberi */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl text-[11px] text-blue-950 space-y-1.5">
          <div className="font-black text-xs flex items-center gap-1.5"><Info className="w-4 h-4" /> Görsel ölçüleri</div>
          <div className="flex items-center gap-2"><Monitor className="w-4 h-4" /> <strong>Masaüstü:</strong> 1920 × 600 px (oran 16:5)</div>
          <div className="flex items-center gap-2"><Smartphone className="w-4 h-4" /> <strong>Mobil:</strong> 1200 × 450 px (oran 8:3)</div>
          <ul className="list-disc pl-5 space-y-0.5 text-blue-900/90">
            <li>Yazı, fiyat ve butonları kenarlardan en az %5 içeride tutun (kırpılmaya karşı).</li>
            <li>JPG, PNG veya WEBP yükleyin; sistem otomatik olarak WebP&apos;ye çevirip küçültür.</li>
            <li>Mobil görsel yüklenmezse masaüstü görseli kırpılarak kullanılır (yazılar kesilebilir).</li>
          </ul>
        </div>
        <div className="p-4 bg-white border border-slate-200 rounded-2xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div><div className="text-[10px] font-bold text-slate-500">Bugün</div><div className="text-xl font-black text-slate-900">{fmtNum(totals.today)}</div></div>
          <div><div className="text-[10px] font-bold text-slate-500">Son 7 gün</div><div className="text-xl font-black text-slate-900">{fmtNum(totals.last7)}</div></div>
          <div><div className="text-[10px] font-bold text-slate-500">Son 30 gün</div><div className="text-xl font-black text-slate-900">{fmtNum(totals.last30)}</div></div>
          <div><div className="text-[10px] font-bold text-slate-500">Toplam</div><div className="text-xl font-black text-blue-900">{fmtNum(totals.total)}</div></div>
          <div className="col-span-2 sm:col-span-4 text-[10px] text-slate-500 flex items-center justify-center gap-1">
            <MousePointerClick className="w-3.5 h-3.5" /> Tüm bannerların toplam tıklaması · {fmtNum(totals.views)} gösterim
          </div>
        </div>
      </div>

      {loading ? (
        <div className="p-12 text-center text-slate-500 text-sm">Yükleniyor...</div>
      ) : banners.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-slate-300 text-sm text-slate-500 space-y-2">
          <ImageIcon className="w-10 h-10 text-slate-300 mx-auto" />
          <p>Henüz banner yok. Banner eklenene kadar anasayfada klasik giriş alanı görünür.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {banners.map((b, idx) => {
            const st = stats[b.id];
            const maxDaily = st ? Math.max(1, ...st.daily.map((d) => d.clicks)) : 1;
            return (
              <div key={b.id} className={`bg-white rounded-2xl border p-4 space-y-4 ${b.is_active ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-75'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-black bg-slate-900 text-white px-2 py-0.5 rounded-full">#{idx + 1}</span>
                    {mobileShown.includes(b.id) && (
                      <span className="text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded-full">Mobilde görünür</span>
                    )}
                    {b.is_active === 1 && b.placement !== 'desktop' && !mobileShown.includes(b.id) && (
                      <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">Mobilde gizli (ilk 2 gösterilir)</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 mr-2 cursor-pointer">
                      <input type="checkbox" checked={b.is_active === 1} onChange={(e) => update(b.id, { is_active: e.target.checked ? 1 : 0 })} />
                      Yayında
                    </label>
                    <button onClick={() => move(idx, -1)} disabled={idx === 0} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button onClick={() => move(idx, 1)} disabled={idx === banners.length - 1} className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30"><ArrowDown className="w-3.5 h-3.5" /></button>
                    <button
                      onClick={() => {
                        if (!confirm('Bu banner silinsin mi?')) return;
                        setBanners((l) => l.filter((x) => x.id !== b.id));
                        setDirty(true);
                      }}
                      className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Görseller */}
                <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                  {(['desktop', 'mobile'] as const).map((kind) => {
                    const url = kind === 'desktop' ? b.desktop_image_url : b.mobile_image_url;
                    const key = `${b.id}-${kind}`;
                    return (
                      <div key={kind} className={kind === 'desktop' ? 'md:col-span-3 space-y-1.5' : 'md:col-span-2 space-y-1.5'}>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                            {kind === 'desktop' ? <Monitor className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
                            {kind === 'desktop' ? 'Masaüstü görseli (1920×600)' : 'Mobil görseli (1200×450)'}
                          </span>
                          {url && (
                            <button onClick={() => update(b.id, kind === 'desktop' ? { desktop_image_url: '' } : { mobile_image_url: '' })} className="text-[10px] font-bold text-red-600 hover:underline">
                              Kaldır
                            </button>
                          )}
                        </div>
                        <div className={`relative w-full ${kind === 'desktop' ? 'aspect-[16/5]' : 'aspect-[8/3]'} rounded-xl overflow-hidden bg-slate-100 border border-slate-200`}>
                          {url ? (
                            <img
                              src={url}
                              alt=""
                              className="absolute inset-0 w-full h-full object-cover"
                              onError={(e) => {
                                (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                              }}
                            />
                          ) : (
                            <div className="absolute inset-0 flex items-center justify-center text-[11px] text-slate-400">
                              {kind === 'mobile' && b.desktop_image_url ? 'Yüklenmezse masaüstü görseli kullanılır' : 'Görsel yok'}
                            </div>
                          )}
                        </div>
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold rounded-lg cursor-pointer">
                          <Upload className="w-3.5 h-3.5" />
                          {uploading === key ? 'Yükleniyor...' : url ? 'Değiştir' : 'Görsel Yükle'}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            disabled={uploading !== null}
                            onChange={(e) => {
                              upload(b, kind, e.target.files?.[0]);
                              e.target.value = '';
                            }}
                          />
                        </label>
                        {warnings[key] && (
                          <p className="text-[10px] font-bold text-amber-700 flex items-start gap-1"><AlertTriangle className="w-3 h-3 mt-0.5 flex-shrink-0" />{warnings[key]}</p>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Ayarlar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Banner adı (görsel açıklaması)</label>
                    <input value={b.title} onChange={(e) => update(b.id, { title: e.target.value })} placeholder="Örn: Evim Pazen Çorum Serisi" className={inputCls} />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Tıklanınca gidilecek link</label>
                    <input value={b.link_url} onChange={(e) => update(b.id, { link_url: e.target.value })} placeholder="/kategori/pazen" className={inputCls} />
                    <label className="flex items-center gap-1.5 text-[10px] text-slate-600 mt-1 cursor-pointer">
                      <input type="checkbox" checked={b.open_new_tab === 1} onChange={(e) => update(b.id, { open_new_tab: e.target.checked ? 1 : 0 })} />
                      Yeni sekmede aç
                    </label>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Nerede görünsün?</label>
                    <select value={b.placement} onChange={(e) => update(b.id, { placement: e.target.value as Banner['placement'] })} className={inputCls}>
                      <option value="all">Masaüstü + Mobil</option>
                      <option value="desktop">Sadece masaüstü</option>
                      <option value="mobile">Sadece mobil</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Başlangıç</label>
                      <input type="datetime-local" value={b.starts_at ? b.starts_at.slice(0, 16) : ''} onChange={(e) => update(b.id, { starts_at: e.target.value || null })} className={inputCls} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Bitiş</label>
                      <input type="datetime-local" value={b.ends_at ? b.ends_at.slice(0, 16) : ''} onChange={(e) => update(b.id, { ends_at: e.target.value || null })} className={inputCls} />
                    </div>
                  </div>
                </div>

                {/* İstatistik */}
                <div className="border-t border-slate-100 pt-3 grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2 overflow-x-auto">
                    <table className="w-full text-[11px]">
                      <thead>
                        <tr className="text-slate-500">
                          <th className="text-left font-bold py-1"></th>
                          <th className="text-right font-bold">Bugün</th>
                          <th className="text-right font-bold">Dün</th>
                          <th className="text-right font-bold">Son 7 gün</th>
                          <th className="text-right font-bold">Son 30 gün</th>
                          <th className="text-right font-bold">Toplam</th>
                        </tr>
                      </thead>
                      <tbody className="font-bold text-slate-900">
                        <tr>
                          <td className="py-1 flex items-center gap-1 text-slate-600"><MousePointerClick className="w-3.5 h-3.5" /> Tıklama</td>
                          <td className="text-right">{fmtNum(st?.today.clicks || 0)}</td>
                          <td className="text-right">{fmtNum(st?.yesterday.clicks || 0)}</td>
                          <td className="text-right">{fmtNum(st?.last7.clicks || 0)}</td>
                          <td className="text-right">{fmtNum(st?.last30.clicks || 0)}</td>
                          <td className="text-right text-blue-900">{fmtNum(st?.total.clicks || 0)}</td>
                        </tr>
                        <tr className="text-slate-600">
                          <td className="py-1 flex items-center gap-1"><Eye className="w-3.5 h-3.5" /> Gösterim</td>
                          <td className="text-right">{fmtNum(st?.today.views || 0)}</td>
                          <td className="text-right">{fmtNum(st?.yesterday.views || 0)}</td>
                          <td className="text-right">{fmtNum(st?.last7.views || 0)}</td>
                          <td className="text-right">{fmtNum(st?.last30.views || 0)}</td>
                          <td className="text-right">{fmtNum(st?.total.views || 0)}</td>
                        </tr>
                      </tbody>
                    </table>
                    <div className="text-[10px] text-slate-500 mt-1">
                      Tıklama oranı (toplam): <strong className="text-slate-800">%{(st?.ctr_total || 0).toLocaleString('tr-TR')}</strong>
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold text-slate-500 mb-1">Son 14 gün tıklama</div>
                    <div className="flex items-end gap-0.5 h-14">
                      {(st?.daily || []).map((d) => (
                        <div key={d.date} className="flex-1 flex flex-col justify-end h-full" title={`${d.date}: ${d.clicks} tıklama, ${d.views} gösterim`}>
                          <div className="bg-blue-800 rounded-t" style={{ height: `${Math.max(d.clicks > 0 ? 8 : 2, (d.clicks / maxDaily) * 100)}%`, opacity: d.clicks > 0 ? 1 : 0.2 }} />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {dirty && (
        <div className="fixed bottom-6 right-6 z-40">
          <button onClick={save} disabled={saving} className="inline-flex items-center gap-2 px-5 py-3 bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black rounded-2xl shadow-xl disabled:opacity-60">
            <Save className="w-4 h-4" /> {saving ? 'Kaydediliyor...' : 'Değişiklikleri Kaydet'}
          </button>
        </div>
      )}
    </div>
  );
}
