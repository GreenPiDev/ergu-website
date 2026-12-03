/**
 * Ürün sayfaları. Yollar ve sıralama `navigation.ts › PRODUCTS_NAV` içindedir; menü, `/products` kategori listesi ve
 * ürün sayfaları oradan beslenir. Metinler `src/locales/{tr,en}/products.json › items` altındadır (kaynak: firmanın
 * eski sitesi, İngilizce metinler yayından önce firma onayından geçer).
 *
 * Yeni ürün eklemek: `PRODUCTS_NAV` içine bağlantıyı, `nav.main` altına adını, `products.json › items` altına
 * metnini, aşağıdaki listeye kimliğini, `PRODUCT_IMAGES` içine görselini ve `shared/stats.ts › STATS_PAGES` listesine yolunu ekle.
 */

import type trProducts from '../locales/tr/products.json';
import { type NavLabelKey, NAV_PAGES, type NavNode, PRODUCTS_NAV } from './navigation';

export type ProductId = keyof typeof trProducts.items;

/** Sayfası olan ürünler. Eksik veya fazla kimlik derlemede yakalanır. */
const PRODUCT_IDS: Readonly<Record<ProductId, true>> = {
  instrumentTransformers: true,
  lowVoltagePanels: true,
  transformerPanel: true,
  factoryPanel: true,
  constructionPanel: true,
  evCharging: true,
  lightingPoles: true,
  steelKiosks: true,
  concreteKiosks: true,
  prefabBuildings: true,
  busbar: true,
  gasInsulatedSwitchgear: true,
  generators: true,
  cables: true,
  relayScada: true,
  transformers: true,
  upsRectifiers: true,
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
 * sitesindeki ürün fotoğraflarıdır. Her ürünün görseli vardır, eksiği derlemede yakalanır. Yeni görsel eklemek: iki
 * boyutu bu adlarla koy, kimliği aşağıya yaz. Büyük dosya 960 px'ten darsa gerçek genişliği ikinci değer olarak verilir.
 */
function productImage(id: ProductId, largeWidth = 960): ProductImage {
  const base = `/img/products/${id}`;
  return { src: `${base}-480.webp`, srcSet: `${base}-480.webp 480w, ${base}-960.webp ${largeWidth}w` };
}

const PRODUCT_IMAGES: Record<ProductId, ProductImage> = {
  instrumentTransformers: productImage('instrumentTransformers'),
  lowVoltagePanels: productImage('lowVoltagePanels'),
  transformerPanel: productImage('transformerPanel'),
  factoryPanel: productImage('factoryPanel'),
  constructionPanel: productImage('constructionPanel'),
  evCharging: productImage('evCharging'),
  lightingPoles: productImage('lightingPoles'),
  steelKiosks: productImage('steelKiosks'),
  concreteKiosks: productImage('concreteKiosks'),
  prefabBuildings: productImage('prefabBuildings'),
  busbar: productImage('busbar'),
  gasInsulatedSwitchgear: productImage('gasInsulatedSwitchgear'),
  generators: productImage('generators'),
  cables: productImage('cables'),
  relayScada: productImage('relayScada'),
  transformers: productImage('transformers'),
  upsRectifiers: productImage('upsRectifiers', 780),
};

export function getProductImage(id: ProductId): ProductImage {
  return PRODUCT_IMAGES[id];
}

export type ProductLink = { id: ProductId; labelKey: NavLabelKey; path: string };

export type ProductCategory = ProductLink & {
  /** Alt ürünler (ör. Alçak Gerilim Dağıtım Panoları altındaki panolar). */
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

/** Dilden bağımsız yolun ürün sayfası (`/products/busbar` gibi), yoksa null. */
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
