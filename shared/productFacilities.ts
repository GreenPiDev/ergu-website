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
 * Lokasyona bağlanabilen ürünler, ürün menüsündeki sırayla. Alt ürünü olan ana ürünler (Köşkler, Panolar, Güç
 * Kaynakları) listede yoktur: alt ürünlerinden biri bir lokasyonda kullanılıyorsa ana ürün de orada görünür. Liste
 * `src/content/products.ts` içinde ürün kimlikleriyle derlemede karşılaştırılır.
 */
export const USAGE_PRODUCT_IDS = [
  'paintedSheetKiosk',
  'mobileSheetKiosk',
  'towerSheetKiosk',
  'galvanizedSheetKiosk',
  'singleCompartmentKiosk',
  'sandwichPanelKiosk',
  'switchgear',
  'transformers',
  'transformerPanel',
  'factoryPanel',
  'constructionPanel',
  'generators',
  'ups',
  'batteryRectifiers',
  'lightingPoles',
  'relays',
  'instrumentTransformers',
] as const;

export type UsageProductId = (typeof USAGE_PRODUCT_IDS)[number];

export type ProductFacilityMap = Record<UsageProductId, FacilityId[]>;

/** Kendi OG trafo merkezi olan tesisler. Okul, kreş ve banka şubesi şebekeden AG ile beslenir. */
const MV_FACILITIES: FacilityId[] = [
  'hospital',
  'cableCar',
  'housing',
  'greenhouse',
  'militaryCampus',
  'culturalCenter',
  'scienceCenter',
  'airport',
];

/** Sac köşklerin taslak lokasyonları (eski "Sac Köşk Binalar" ürününden). */
const KIOSK_FACILITIES: FacilityId[] = ['cableCar', 'greenhouse', 'militaryCampus', 'airport'];

/** Kesintinin kritik olduğu tesisler: UPS ve akü redresör grupları. */
const CRITICAL_LOAD_FACILITIES: FacilityId[] = [
  'hospital',
  'bank',
  'cableCar',
  'militaryCampus',
  'scienceCenter',
  'airport',
];

/**
 * Taslak ilişki: ürün tanımları ve sektör mantığına göre yerleştirildi, firma onayı bekler (PROGRESS.md). Trafo ve
 * OG ekipmanı yalnızca trafo merkezi olan tesislerde, fabrika panosu üretim ve atölye alanı olan yerlerde, jeneratör,
 * UPS ve akü redresör grupları kesintinin kritik olduğu yerlerde bulunur. Panelden kaydedilince yerini R2'deki kayıt
 * alır; panelde "Taslağa dön" ile yeniden yüklenebilir.
 */
export const DEFAULT_PRODUCT_FACILITIES: ProductFacilityMap = {
  paintedSheetKiosk: KIOSK_FACILITIES,
  mobileSheetKiosk: KIOSK_FACILITIES,
  towerSheetKiosk: KIOSK_FACILITIES,
  galvanizedSheetKiosk: KIOSK_FACILITIES,
  singleCompartmentKiosk: KIOSK_FACILITIES,
  sandwichPanelKiosk: KIOSK_FACILITIES,
  switchgear: ['hospital', 'militaryCampus', 'scienceCenter', 'airport'],
  transformers: MV_FACILITIES,
  transformerPanel: MV_FACILITIES,
  factoryPanel: ['greenhouse', 'militaryCampus', 'airport'],
  constructionPanel: ['housing', 'airport'],
  generators: [
    'hospital',
    'bank',
    'cableCar',
    'housing',
    'greenhouse',
    'militaryCampus',
    'culturalCenter',
    'scienceCenter',
    'airport',
  ],
  ups: CRITICAL_LOAD_FACILITIES,
  batteryRectifiers: CRITICAL_LOAD_FACILITIES,
  lightingPoles: [
    'hospital',
    'school',
    'kindergarten',
    'cableCar',
    'housing',
    'militaryCampus',
    'culturalCenter',
    'scienceCenter',
    'airport',
  ],
  relays: ['hospital', 'cableCar', 'militaryCampus', 'scienceCenter', 'airport'],
  instrumentTransformers: MV_FACILITIES,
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
