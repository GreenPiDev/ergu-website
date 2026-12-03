// Ürünlerin şehirdeki hangi lokasyonlarda kullanıldığı (çoka çok ilişki). Hem arayüz hem de sunucu kullanır.
// İlişki yönetim panelinden düzenlenir (`/admin-panel/product-usage`) ve R2'de tutulur
// (`server/productFacilities.ts`). Panelden henüz kaydedilmediyse aşağıdaki taslak kullanılır.

import { z } from 'zod';

/**
 * Şehir hero'sundaki lokasyonlar, butonlardaki sırayla. Etiketler `src/locales/{tr,en}/common.json` içinde
 * `home.facilities.items.<id>` altında, şehirdeki sınırlar `cityLayout.ts` içinde.
 */
export const FACILITY_IDS = [
  'hospital',
  'school',
  'kindergarten',
  'bank',
  'cableCar',
  'housing',
  'greenhouse',
  'militaryCampus',
  'culturalCenter',
  'scienceCenter',
  'airport',
] as const;

export type FacilityId = (typeof FACILITY_IDS)[number];

/**
 * Lokasyona bağlanabilen ürünler, ürün menüsündeki sırayla. Alt ürünü olan ana ürün (Alçak Gerilim Dağıtım Panoları)
 * listede yoktur: alt ürünlerinden biri bir lokasyonda kullanılıyorsa ana ürün de orada görünür. Liste
 * `src/content/products.ts` içinde ürün kimlikleriyle derlemede karşılaştırılır.
 */
export const USAGE_PRODUCT_IDS = [
  'instrumentTransformers',
  'transformerPanel',
  'factoryPanel',
  'constructionPanel',
  'evCharging',
  'lightingPoles',
  'steelKiosks',
  'concreteKiosks',
  'prefabBuildings',
  'busbar',
  'gasInsulatedSwitchgear',
  'generators',
  'cables',
  'relayScada',
  'transformers',
  'upsRectifiers',
] as const;

export type UsageProductId = (typeof USAGE_PRODUCT_IDS)[number];

export type ProductFacilityMap = Record<UsageProductId, FacilityId[]>;

const ALL_FACILITIES = [...FACILITY_IDS];

/**
 * Taslak ilişki: sektör mantığına göre yerleştirildi, firma onayı bekler (PROGRESS.md). Panelden kaydedilince
 * yerini R2'deki kayıt alır; panelde "Taslağa dön" ile yeniden yüklenebilir.
 */
export const DEFAULT_PRODUCT_FACILITIES: ProductFacilityMap = {
  instrumentTransformers: ['hospital', 'cableCar', 'militaryCampus', 'culturalCenter', 'scienceCenter', 'airport'],
  transformerPanel: ['hospital', 'cableCar', 'housing', 'militaryCampus', 'scienceCenter', 'airport'],
  factoryPanel: ALL_FACILITIES,
  constructionPanel: ['housing', 'airport'],
  evCharging: ['hospital', 'bank', 'housing', 'culturalCenter', 'scienceCenter', 'airport'],
  lightingPoles: [
    'hospital',
    'school',
    'kindergarten',
    'cableCar',
    'housing',
    'militaryCampus',
    'culturalCenter',
    'airport',
  ],
  steelKiosks: ['school', 'housing', 'greenhouse', 'militaryCampus'],
  concreteKiosks: ['hospital', 'housing', 'militaryCampus', 'culturalCenter', 'scienceCenter', 'airport'],
  prefabBuildings: ['cableCar', 'greenhouse', 'militaryCampus', 'airport'],
  busbar: ['hospital', 'bank', 'culturalCenter', 'scienceCenter', 'airport'],
  gasInsulatedSwitchgear: ['hospital', 'militaryCampus', 'scienceCenter', 'airport'],
  generators: ['hospital', 'bank', 'cableCar', 'greenhouse', 'militaryCampus', 'scienceCenter', 'airport'],
  cables: ALL_FACILITIES,
  relayScada: ['hospital', 'cableCar', 'militaryCampus', 'scienceCenter', 'airport'],
  transformers: [
    'hospital',
    'cableCar',
    'housing',
    'greenhouse',
    'militaryCampus',
    'culturalCenter',
    'scienceCenter',
    'airport',
  ],
  upsRectifiers: ['hospital', 'bank', 'militaryCampus', 'scienceCenter', 'airport'],
};

function isFacilityId(value: string): value is FacilityId {
  return (FACILITY_IDS as readonly string[]).includes(value);
}

/** Lokasyonları tekrarsız ve buton sırasıyla döndürür: kayıt ve karşılaştırma hep aynı biçimde olur. */
export function sortFacilities(facilities: readonly FacilityId[]): FacilityId[] {
  const set = new Set(facilities);
  return FACILITY_IDS.filter((id) => set.has(id));
}

/** Kaydı yazılırken doğrulayan şema: tüm ürünler bulunmalı, bilinmeyen ürün veya lokasyon kabul edilmez. */
export const productFacilitiesInputSchema = z.object({
  products: z.record(z.enum(USAGE_PRODUCT_IDS), z.array(z.enum(FACILITY_IDS)).max(FACILITY_IDS.length)),
});

const storedProductsSchema = z.record(z.string(), z.array(z.string()));

/**
 * Kayıtlı ilişkiyi esnek okur: sonradan kaldırılan ürün ve lokasyonlar atılır, sonradan eklenen ve kayıtta olmayan
 * ürünler taslaktaki lokasyonlarıyla gelir. Biçim tanınmazsa `null`.
 */
export function normalizeProductFacilities(value: unknown): ProductFacilityMap | null {
  const parsed = storedProductsSchema.safeParse(value);
  if (!parsed.success) return null;
  const stored = parsed.data;
  const entries = USAGE_PRODUCT_IDS.map((id) => {
    const facilities = Object.hasOwn(stored, id) ? stored[id].filter(isFacilityId) : DEFAULT_PRODUCT_FACILITIES[id];
    return [id, sortFacilities(facilities)] as const;
  });
  return Object.fromEntries(entries) as ProductFacilityMap;
}

/**
 * API yanıtı (`GET /api/product-facilities`, `GET /api/admin/product-facilities`). `isDefault`: panelden henüz
 * kaydedilmedi, taslak gösteriliyor. `updatedAt`: son kaydın zamanı (taslakta `null`).
 */
export type ProductFacilitiesResponse = {
  products: ProductFacilityMap;
  isDefault: boolean;
  updatedAt: string | null;
};
