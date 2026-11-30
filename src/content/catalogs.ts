/**
 * E-katalog sayfasındaki kataloglar. Bir katalogun bir veya birkaç dil baskısı olabilir; her baskı bir PDF'tir.
 *
 * Yeni katalog veya baskı eklemek: PDF'i `public/catalogs/` altına koy, kimliğini `scripts/build-catalog-pages.mjs`
 * listesine ve aşağıya ekle, `npm run catalogs:build` çalıştır. Sayfa görselleri ve ölçüleri (`catalogPages.json`) bu
 * betikle üretilir, elle düzenlenmez. Başlık, açıklama ve bölüm adları `src/locales/{tr,en}/catalog.json` içindedir.
 */

import type catalogText from '../locales/tr/catalog.json';
import type { Locale } from '../i18n/locale';
import catalogPages from './catalogPages.json';

export type CatalogId = keyof typeof catalogText.catalogs;
type ChapterKeys = typeof catalogText.chapters;

export type CatalogEditionId = keyof typeof catalogPages;

type ChapterKey<Id extends CatalogId> = keyof ChapterKeys[Id] & string;

export type CatalogChapter = {
  key: { [Id in CatalogId]: ChapterKey<Id> }[CatalogId];
  /** Bölümün başladığı sayfa (1'den başlar). Dil baskılarında sayfa düzeni aynıdır. */
  page: number;
};

export type CatalogEdition = {
  id: CatalogEditionId;
  locale: Locale;
  /** İndirilen PDF'in adresi. */
  file: string;
  fileSize: number;
  /** Her sayfanın piksel ölçüsü: [genişlik, yükseklik]. */
  pages: readonly (readonly [number, number])[];
};

export type Catalog = {
  id: CatalogId;
  /** Adresteki adı (`?catalog=`), her dilde İngilizce. */
  slug: string;
  orientation: 'landscape' | 'portrait';
  editions: readonly CatalogEdition[];
  chapters: readonly CatalogChapter[];
};

function edition(id: CatalogEditionId, locale: Locale, file: string): CatalogEdition {
  const { fileSize, pages } = catalogPages[id];
  return {
    id,
    locale,
    file: `/catalogs/${file}`,
    fileSize,
    pages: pages as unknown as CatalogEdition['pages'],
  };
}

const corporateChapters: { key: ChapterKey<'corporate'>; page: number }[] = [
  { key: 'about', page: 3 },
  { key: 'quality', page: 4 },
  { key: 'transformers', page: 5 },
  { key: 'airInsulated', page: 10 },
  { key: 'metalClad', page: 14 },
  { key: 'gasInsulated', page: 16 },
  { key: 'transformerCenters', page: 17 },
  { key: 'lowVoltage', page: 26 },
  { key: 'neutralGrounding', page: 28 },
  { key: 'generators', page: 29 },
  { key: 'upsRectifiers', page: 31 },
  { key: 'instrumentTransformers', page: 34 },
  { key: 'lighting', page: 35 },
  { key: 'mvSwitches', page: 36 },
  { key: 'cableTerminations', page: 38 },
];

const evChargerChapters: { key: ChapterKey<'evCharger'>; page: number }[] = [
  { key: 'about', page: 2 },
  { key: 'acChargers', page: 3 },
  { key: 'portableCharger', page: 7 },
  { key: 'mobileApp', page: 16 },
  { key: 'dcStations', page: 18 },
];

export const CATALOGS: readonly Catalog[] = [
  {
    id: 'corporate',
    slug: 'corporate',
    orientation: 'landscape',
    editions: [
      edition('corporate-tr', 'tr', 'ergu-corporate-catalog-tr.pdf'),
      edition('corporate-en', 'en', 'ergu-corporate-catalog-en.pdf'),
    ],
    chapters: corporateChapters,
  },
  {
    id: 'evCharger',
    slug: 'ev-charger',
    orientation: 'portrait',
    // Yalnızca Türkçe baskısı var; İngilizce sitede "Yalnızca Türkçe" etiketiyle görünür.
    editions: [edition('ev-charger-tr', 'tr', 'ergu-ev-charger-catalog-tr.pdf')],
    chapters: evChargerChapters,
  },
];

/** Sitenin dilindeki baskı, yoksa ilk baskı. */
export function getEdition(catalog: Catalog, locale: string): CatalogEdition {
  return catalog.editions.find((item) => item.locale === locale) ?? catalog.editions[0];
}

/** Sayfanın görseli. `page` 1'den başlar. Küçük resim kapak destesi ve sayfa şeridi içindir. */
export function getPageImage(editionId: CatalogEditionId, page: number, size: 'full' | 'thumb'): string {
  const name = String(page).padStart(2, '0');
  return `/catalogs/${editionId}/${name}${size === 'thumb' ? '-thumb' : ''}.webp`;
}
