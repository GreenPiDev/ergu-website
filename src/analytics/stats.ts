import type { StatsEvent, StatsPage } from '../../shared/stats';

/** Olayı sayaca gönderir. Yanıt beklenmez; başarısız olursa sessizce geçilir. */
export function sendStat(event: StatsEvent): void {
  // Otomasyonla açılan tarayıcılar sayılmaz.
  if (navigator.webdriver) return;
  // `keepalive`: bağlantı sayfadan çıkarsa istek yine tamamlanır.
  void fetch('/api/stats', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(event),
    keepalive: true,
  }).catch(() => undefined);
}

let lastView = '';

/** Aynı görüntüleme art arda iki kez sayılmaz (ör. StrictMode'da çift çalışan efektler). */
export function trackView(page: StatsPage, locale: 'tr' | 'en'): void {
  const view = `${locale}:${page}`;
  if (view === lastView) return;
  lastView = view;
  sendStat({ type: 'view', page, locale });
}
