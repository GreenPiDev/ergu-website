/**
 * Ürün sayfaları. Yollar ve sıralama `navigation.ts › PRODUCTS_NAV` içindedir; menü, `/products` kategori listesi ve
 * ürün sayfaları oradan beslenir. Metinler `src/locales/{tr,en}/products.json › items` altındadır (kaynak: firmanın
 * eski sitesi ve kurumsal kataloğu; köşk çeşitleri firmanın verdiği tanımlardan genişletildi).
 *
 * Yeni ürün eklemek: `PRODUCTS_NAV` içine bağlantıyı, `nav.main` altına adını, `products.json › items` altına
 * metnini, aşağıdaki listeye kimliğini, `PRODUCT_IMAGES` içine görselini ve `shared/stats.ts › STATS_PAGES` listesine yolunu ekle.
 */

import {
  type FacilityId,
  type ProductFacilityMap,
  USAGE_PRODUCT_IDS,
  type UsageProductId,
} from '../../shared/productFacilities';
import type trProducts from '../locales/tr/products.json';
import { type NavLabelKey, NAV_PAGES, type NavNode, PRODUCTS_NAV } from './navigation';

export type ProductId = keyof typeof trProducts.items;

/** Sayfası olan ürünler. Eksik veya fazla kimlik derlemede yakalanır. */
const PRODUCT_IDS: Readonly<Record<ProductId, true>> = {
  kiosks: true,
  paintedSheetKiosk: true,
  mobileSheetKiosk: true,
  towerSheetKiosk: true,
  galvanizedSheetKiosk: true,
  singleCompartmentKiosk: true,
  sandwichPanelKiosk: true,
  switchgear: true,
  transformers: true,
  panels: true,
  transformerPanel: true,
  factoryPanel: true,
  constructionPanel: true,
  generators: true,
  powerSupplies: true,
  ups: true,
  batteryRectifiers: true,
  lightingPoles: true,
  relays: true,
  instrumentTransformers: true,
};

export function isProductId(id: string): id is ProductId {
  return Object.hasOwn(PRODUCT_IDS, id);
}

export type ProductImage = {
  /** Küçük boyut (480 px genişlik), `srcSet` desteklenmezse kullanılır. */
  src: string;
  srcSet: string;
};

/**
 * Kategori kartı görseli: 4:3, WebP, `public/img/products/{kimlik}-480.webp` ve `-960.webp`. Kaynak, firmanın eski
 * sitesindeki ürün fotoğraflarıdır; köşk çeşitleri firmanın verdiği şeffaf zeminli görsellerdir ve `--color-paper`
 * tonunda zemine ortalanmıştır. Her ürünün görseli vardır, eksiği derlemede yakalanır. Yeni görsel eklemek: iki boyutu
 * bu adlarla koy, kimliği aşağıya yaz. Büyük dosya 960 px'ten darsa gerçek genişliği ikinci değer olarak verilir.
 */
function productImage(id: ProductId, largeWidth = 960): ProductImage {
  const base = `/img/products/${id}`;
  return { src: `${base}-480.webp`, srcSet: `${base}-480.webp 480w, ${base}-960.webp ${largeWidth}w` };
}

const PRODUCT_IMAGES: Record<ProductId, ProductImage> = {
  kiosks: productImage('kiosks'),
  paintedSheetKiosk: productImage('paintedSheetKiosk'),
  mobileSheetKiosk: productImage('mobileSheetKiosk'),
  towerSheetKiosk: productImage('towerSheetKiosk'),
  galvanizedSheetKiosk: productImage('galvanizedSheetKiosk'),
  singleCompartmentKiosk: productImage('singleCompartmentKiosk'),
  sandwichPanelKiosk: productImage('sandwichPanelKiosk'),
  switchgear: productImage('switchgear'),
  transformers: productImage('transformers'),
  panels: productImage('panels'),
  transformerPanel: productImage('transformerPanel'),
  factoryPanel: productImage('factoryPanel'),
  constructionPanel: productImage('constructionPanel'),
  generators: productImage('generators'),
  powerSupplies: productImage('powerSupplies', 780),
  ups: productImage('ups', 736),
  batteryRectifiers: productImage('batteryRectifiers'),
  lightingPoles: productImage('lightingPoles'),
  relays: productImage('relays'),
  instrumentTransformers: productImage('instrumentTransformers'),
};

export function getProductImage(id: ProductId): ProductImage {
  return PRODUCT_IMAGES[id];
}

export type ProductLink = { id: ProductId; labelKey: NavLabelKey; path: string };

export type ProductCategory = ProductLink & {
  /** Alt ürünler (ör. Panolar altındaki trafo, fabrika ve şantiye panoları). */
  children: ProductLink[];
};

function toProductLink(node: NavNode): ProductLink | null {
  if (!isProductId(node.id) || !node.path) return null;
  return { id: node.id, labelKey: node.labelKey, path: node.path };
}

function toCategory(node: NavNode): ProductCategory | null {
  const link = toProductLink(node);
  if (!link) return null;
  const children = node.kind === 'group' ? node.children.map(toProductLink).filter((child) => child !== null) : [];
  return { ...link, children };
}

/** `/products` sayfasındaki kategoriler, menüdeki sırayla. */
export const PRODUCT_CATEGORIES: ProductCategory[] = PRODUCTS_NAV.children
  .map(toCategory)
  .filter((category) => category !== null);

/** `/products` dizinindeki ürün satırının kimliği; üstteki kategori özeti bu satıra kaydırır. */
export function productRowId(id: ProductId): string {
  return `product-${id}`;
}

/** Dilden bağımsız yolun ürün sayfası (`/products/relays` gibi), yoksa null. */
export function getProductPage(route: string): ProductCategory | null {
  const page = NAV_PAGES.find((node) => node.path === route);
  if (!page || !isProductId(page.id)) return null;
  const category = PRODUCT_CATEGORIES.find((item) => item.id === page.id);
  return { id: page.id, labelKey: page.labelKey, path: page.path, children: category?.children ?? [] };
}

/** Menüdeki sırayla tüm ürün sayfaları, alt ürünler ana ürünün hemen ardından. */
const PRODUCT_SEQUENCE: ProductLink[] = PRODUCT_CATEGORIES.flatMap(({ children, ...link }) => [link, ...children]);

/** Sayfanın sonundaki "Sonraki Ürün" bağlantısı: menüdeki bir sonraki ürün, sonuncudan sonra ilki. */
export function getNextProduct(id: ProductId): ProductLink {
  const index = PRODUCT_SEQUENCE.findIndex((item) => item.id === id);
  return PRODUCT_SEQUENCE[(index + 1) % PRODUCT_SEQUENCE.length];
}

/** Kimliği verilen ürünün bağlantısı (alt ürünler dahil), yoksa null. İletişim formu ön doldurmada kullanır. */
export function getProductLink(id: string): ProductLink | null {
  return PRODUCT_SEQUENCE.find((item) => item.id === id) ?? null;
}

/**
 * Lokasyona bağlanan ürünler (`shared/productFacilities.ts`) ürün kimlikleriyle derlemede karşılaştırılır: listede
 * olmayan kimlik hata verir, alt ürünü olan ana ürünler dışında listeye eklenmemiş ürün de hata verir.
 */
type ParentProductId = 'kiosks' | 'panels' | 'powerSupplies';
type AssertNever<T extends never> = T;
export type UsageProductCoverage = AssertNever<
  Exclude<UsageProductId, ProductId> | Exclude<ProductId, UsageProductId | ParentProductId>
>;

function isUsageProductId(id: ProductId): id is UsageProductId {
  return (USAGE_PRODUCT_IDS as readonly ProductId[]).includes(id);
}

/** Lokasyonun ürün panelindeki satır: ürün ve bağlı olduğu kategori (kategori kendisi de olabilir). */
export type FacilityProduct = ProductLink & { category: ProductLink };

/**
 * Lokasyonda kullanılan ürünler, menüdeki sırayla. Alt ürünü olan ana ürün, alt ürünlerinden biri orada kullanılıyorsa
 * listeye girer; alt ürünler ana ürünün hemen ardından gelir.
 */
export function getFacilityProducts(map: ProductFacilityMap, facility: FacilityId): FacilityProduct[] {
  const isUsedHere = (id: ProductId) => isUsageProductId(id) && map[id].includes(facility);
  return PRODUCT_CATEGORIES.flatMap(({ children, ...category }) => {
    const usedChildren = children.filter((child) => isUsedHere(child.id));
    const isCategoryUsed = isUsageProductId(category.id) ? isUsedHere(category.id) : usedChildren.length > 0;
    const items = isCategoryUsed ? [category, ...usedChildren] : usedChildren;
    return items.map((item) => ({ ...item, category }));
  });
}

/** Paneldeki düzenleme satırı: lokasyona bağlanan ürün ve alt ürünse ana ürünün etiketi. */
export type UsageProductRow = { id: UsageProductId; labelKey: NavLabelKey; parentLabelKey: NavLabelKey | null };

/** Yönetim panelindeki "Ürün Kullanım Alanları" tablosunun satırları, menüdeki sırayla. */
export const USAGE_PRODUCT_ROWS: UsageProductRow[] = PRODUCT_CATEGORIES.flatMap((category) => {
  const own: UsageProductRow[] = isUsageProductId(category.id)
    ? [{ id: category.id, labelKey: category.labelKey, parentLabelKey: null }]
    : [];
  const children = category.children.flatMap((child): UsageProductRow[] =>
    isUsageProductId(child.id) ? [{ id: child.id, labelKey: child.labelKey, parentLabelKey: category.labelKey }] : [],
  );
  return [...own, ...children];
});
