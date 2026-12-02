import { useEffect } from 'react';
import { isStatsPage } from '../../shared/stats';
import type { Locale } from '../i18n/locale';
import { sendStat, trackView } from './stats';

const CATALOG_PDF = /^\/catalogs\/([a-z0-9-]+)\.pdf$/;

function trackLinkClick(event: MouseEvent): void {
  const href = (event.target as Element | null)?.closest?.('a[href]')?.getAttribute('href');
  if (!href) return;
  // E-posta bağlantısı konu satırı alabildiği için başlangıcı karşılaştırılır.
  if (href.startsWith('mailto:')) return sendStat({ type: 'contact', channel: 'email' });
  if (href.startsWith('tel:')) return sendStat({ type: 'contact', channel: 'phone' });
  const pdf = CATALOG_PDF.exec(href);
  if (pdf) sendStat({ type: 'download', id: pdf[1] });
}

/**
 * Sitenin sayaçları: sayfa görüntülenmesi, iletişim bağlantısı tıklaması ve katalog indirmesi. Açılan kataloglar
 * `CatalogPage` içinde sayılır. `path` dil önekisiz yoldur; `STATS_PAGES` listesinde olmayan sayfa sayılmaz.
 */
export function useSiteStats(path: string, locale: Locale): void {
  useEffect(() => {
    const normalized = path.length > 1 ? path.replace(/\/+$/, '') : path;
    if (isStatsPage(normalized)) trackView(normalized, locale);
    else if (import.meta.env.DEV) console.warn(`İstatistik: "${normalized}" shared/stats.ts › STATS_PAGES listesinde yok.`);
  }, [path, locale]);

  useEffect(() => {
    // Yakalama aşaması: bir bileşen olayı durdursa da tıklama sayılır.
    document.addEventListener('click', trackLinkClick, true);
    return () => document.removeEventListener('click', trackLinkClick, true);
  }, []);
}
