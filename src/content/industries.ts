/**
 * Endüstri sayfaları. Yollar ve sıralama `navigation.ts › INDUSTRIES_NAV` içindedir; menü, `/industries` panelleri ve
 * sektör sayfaları oradan beslenir. Metinler `src/locales/{tr,en}/industries.json › items` altındadır (kaynak: firmanın
 * eski sitesi, İngilizce metinler yayından önce firma onayından geçer).
 *
 * Görseller `npm run industries:images` ile üretilir (`scripts/build-industry-images.mjs`), ölçüleri
 * `industryImages.json` içindedir. Yeni sektör eklemek: `INDUSTRIES_NAV` içine bağlantıyı, `nav.main` altına adını,
 * `industries.json › items` altına metnini, betikteki `SOURCES` listesine görsellerini ve `shared/stats.ts › STATS_PAGES`
 * listesine yolunu ekle.
 */

import type trIndustries from '../locales/tr/industries.json';
import IMAGE_MANIFEST from './industryImages.json';
import { INDUSTRIES_NAV, type NavLabelKey, NAV_PAGES } from './navigation';

export type IndustryId = keyof typeof trIndustries.items;

/** Sayfası olan sektörler. Eksik veya fazla kimlik derlemede yakalanır. */
const INDUSTRY_IDS: Readonly<Record<IndustryId, true>> = {
  solarPlants: true,
  biomassPlants: true,
  industrialFacilities: true,
  energyDistribution: true,
  oilGas: true,
  waterSystems: true,
};

export function isIndustryId(id: string): id is IndustryId {
  return Object.hasOwn(INDUSTRY_IDS, id);
}

type ManifestImage = { widths: number[]; width: number; height: number };
type ManifestEntry = { cover: ManifestImage; gallery: ManifestImage[] };

/** Her sektörün görseli betikle üretilmiş olmalı; eksik kimlik derlemede yakalanır. */
const MANIFEST: Record<IndustryId, ManifestEntry> = IMAGE_MANIFEST;

export type IndustryImage = {
  /** `<source type="image/avif">` için. */
  avifSrcSet: string;
  /** WebP yedeği; `img` bunu taşır. */
  webpSrcSet: string;
  /** `srcSet` desteklenmezse kullanılan en küçük WebP. */
  src: string;
  /** Lightbox'ta açılan en büyük WebP. */
  largeSrc: string;
  /** Oran için; sayfa kaymasın diye `img` üzerine yazılır. */
  width: number;
  height: number;
};

function toImage(base: string, image: ManifestImage): IndustryImage {
  const srcSet = (format: string) => image.widths.map((width) => `${base}-${width}.${format} ${width}w`).join(', ');
  return {
    avifSrcSet: srcSet('avif'),
    webpSrcSet: srcSet('webp'),
    src: `${base}-${image.widths[0]}.webp`,
    largeSrc: `${base}-${image.widths[image.widths.length - 1]}.webp`,
    width: image.width,
    height: image.height,
  };
}

export function getIndustryCover(id: IndustryId): IndustryImage {
  return toImage(`/img/industries/${id}/cover`, MANIFEST[id].cover);
}

export function getIndustryGallery(id: IndustryId): IndustryImage[] {
  return MANIFEST[id].gallery.map((image, index) => toImage(`/img/industries/${id}/gallery-${index + 1}`, image));
}

export type IndustryLink = { id: IndustryId; labelKey: NavLabelKey; path: string };

/** Sektörler, menüdeki sırayla. */
export const INDUSTRIES: IndustryLink[] = INDUSTRIES_NAV.children.flatMap((node) =>
  node.kind === 'link' && isIndustryId(node.id) ? [{ id: node.id, labelKey: node.labelKey, path: node.path }] : [],
);

/** Dilden bağımsız yolun sektör sayfası (`/industries/oil-and-gas` gibi), yoksa null. */
export function getIndustryPage(route: string): IndustryLink | null {
  const page = NAV_PAGES.find((node) => node.path === route);
  if (!page || !isIndustryId(page.id)) return null;
  return INDUSTRIES.find((item) => item.id === page.id) ?? null;
}

/** Sektörün sırası, 1'den başlar. */
export function getIndustryPosition(id: IndustryId): number {
  return INDUSTRIES.findIndex((item) => item.id === id) + 1;
}

/** Sayfanın sonundaki "Sonraki Sektör": menüdeki bir sonraki sektör, sonuncudan sonra ilki. */
export function getNextIndustry(id: IndustryId): IndustryLink {
  const index = INDUSTRIES.findIndex((item) => item.id === id);
  return INDUSTRIES[(index + 1) % INDUSTRIES.length];
}

/** Kimliği verilen sektörün bağlantısı, yoksa null. İletişim formu ön doldurmada kullanır. */
export function getIndustryLink(id: string): IndustryLink | null {
  return INDUSTRIES.find((item) => item.id === id) ?? null;
}

/** 1 → "01": panel ve sayfa numaraları iki hanelidir. */
export function formatIndustryNumber(value: number): string {
  return String(value).padStart(2, '0');
}
