/**
 * Uzun süren canlı site aktarımlarını arka planda çalıştırır.
 * Tarayıcı isteği beklemez (Nginx zaman aşımına takılmaz); panel ilerlemeyi birkaç saniyede bir sorar.
 */
import { runWooCommerceSync, type SyncOptions } from './wcSync';
import { importHomepageLayout } from './homepageSections';

export interface SyncJob {
  id: string;
  status: 'running' | 'done' | 'error';
  logs: string[];
  result: any;
  error: string | null;
  started_at: string;
  finished_at: string | null;
}

const g = globalThis as any;
function jobs(): Map<string, SyncJob> {
  if (!g.__bkdSyncJobs) g.__bkdSyncJobs = new Map<string, SyncJob>();
  return g.__bkdSyncJobs;
}

export function getRunningJob(): SyncJob | null {
  for (const j of Array.from(jobs().values())) if (j.status === 'running') return j;
  return null;
}

export function getJob(id: string): SyncJob | null {
  return jobs().get(id) || null;
}

export function startSyncJob(options: SyncOptions & { importHomepage?: boolean; replaceShowcase?: boolean }): SyncJob {
  const running = getRunningJob();
  if (running) return running;

  const job: SyncJob = {
    id: `sync-${Date.now()}`,
    status: 'running',
    logs: [],
    result: null,
    error: null,
    started_at: new Date().toISOString(),
    finished_at: null,
  };
  const log = (msg: string) => {
    job.logs.push(`[${new Date().toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul' })}] ${msg}`);
    if (job.logs.length > 500) job.logs.splice(0, job.logs.length - 500);
  };
  // Eski işleri temizle
  for (const [k, j] of Array.from(jobs().entries())) if (j.status !== 'running') jobs().delete(k);
  jobs().set(job.id, job);

  (async () => {
    try {
      const result: any = await runWooCommerceSync(options, log);
      if (options.importHomepage) {
        log('Canlı sitenin anasayfa düzeni okunuyor...');
        const hp = await importHomepageLayout({
          url: options.url,
          replaceShowcase: options.replaceShowcase !== false,
        });
        result.homepage = hp;
        log(`Anasayfa: ${hp.sections.length} bölüm aktarıldı.${hp.missingCount ? ` ${hp.missingCount} ürün yeni sitede bulunamadı.` : ''}`);
      }
      job.result = result;
      job.status = 'done';
    } catch (err: any) {
      job.error = err?.message || 'Aktarım sırasında hata oluştu.';
      job.status = 'error';
      log(`HATA: ${job.error}`);
    } finally {
      job.finished_at = new Date().toISOString();
    }
  })();

  return job;
}
