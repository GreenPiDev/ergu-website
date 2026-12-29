// Site istatistiklerinin ortak tipleri ve sınırları. Hem arayüz hem de sunucu kullanır.
// Yalnızca toplam sayılar tutulur: kişisel veri, IP veya çerez yoktur.

/**
 * Sayılan sayfalar: dil önekisiz yol (`/en/contact` → `/contact`). `src/content/navigation.ts` içindeki asıl menü
 * sayfalarıyla aynı tutulur; listede olmayan sayfa sayılmaz (geliştirme sunucusunda konsola uyarı yazılır).
 */
export const STATS_PAGES = [
  '/home',
  '/contact',
  '/gallery',
  '/certificates',
  '/e-catalog',
  '/projects',
  '/references',
  '/industries',
  '/industries/solar-power-plants',
  '/industries/biomass-power-plants',
  '/industries/industrial-facilities',
  '/industries/energy-distribution',
  '/industries/oil-and-gas',
  '/industries/water-and-wastewater',
  '/products',
  '/products/kiosks',
  '/products/kiosks/painted-sheet-metal-kiosk',
  '/products/kiosks/mobile-sheet-metal-kiosk',
  '/products/kiosks/tower-type-sheet-metal-kiosk',
  '/products/kiosks/galvanized-sheet-metal-kiosk',
  '/products/kiosks/single-compartment-sheet-metal-kiosk',
  '/products/kiosks/sandwich-panel-kiosk',
  '/products/switchgear',
  '/products/transformers',
  '/products/panels',
  '/products/panels/transformer-panel',
  '/products/panels/factory-panel',
  '/products/panels/construction-site-panel',
  '/products/generators',
  '/products/power-supplies',
  '/products/power-supplies/ups',
  '/products/power-supplies/battery-rectifier-groups',
  '/products/lighting-poles',
  '/products/relays',
  '/products/current-and-voltage-transformers',
] as const;
export type StatsPage = (typeof STATS_PAGES)[number];

export function isStatsPage(path: string): path is StatsPage {
  return (STATS_PAGES as readonly string[]).includes(path);
}

export const CONTACT_CHANNELS = ['phone', 'email'] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

/** Katalogların ve indirilen PDF'lerin kimliği: adres parçası, ör. `corporate` veya `ergu-corporate-catalog-tr`. */
export const ID_PATTERN = /^[a-z0-9-]{1,100}$/;

/** Tarayıcının `POST /api/stats` ile gönderdiği olaylar. */
export type StatsEvent =
  | { type: 'view'; page: StatsPage; locale: 'tr' | 'en' }
  | { type: 'contact'; channel: ContactChannel }
  | { type: 'download'; id: string }
  | { type: 'catalog'; id: string };

/** Panelde seçilebilen dönemler (gün). */
export const STATS_RANGES = [7, 30, 90] as const;
export type StatsRange = (typeof STATS_RANGES)[number];

export interface StatsCount {
  id: string;
  count: number;
}

export interface StatsDay {
  /** `YYYY-MM-DD`, Türkiye saatiyle. */
  date: string;
  views: number;
  contacts: number;
  downloads: number;
}

/** `GET /api/admin/stats` yanıtı. Listeler çoktan aza sıralıdır. */
export interface StatsReport {
  /** Eskiden yeniye. */
  days: StatsDay[];
  pages: StatsCount[];
  locales: StatsCount[];
  contacts: StatsCount[];
  catalogs: StatsCount[];
  downloads: StatsCount[];
}
