/**
 * Site menüsü ve sayfa yolları. Yollar dilden bağımsızdır ve her zaman İngilizcedir, etiketler `labelKey` çevirisinden gelir.
 * Header, mobil menü, rotalar ve sayfa geçişi perdesi buradan beslenir.
 */

import type common from '../locales/tr/common.json';

type MainId = keyof typeof common.nav.main;
export type SampleKey = keyof typeof common.nav.items;
/** Menü etiketinin çeviri anahtarı; yanlış anahtar derlemede yakalanır. */
export type NavLabelKey = `nav.main.${MainId}` | `nav.items.${SampleKey}` | 'nav.allButtons' | 'nav.overview';

export type NavLinkNode = { kind: 'link'; id: string; labelKey: NavLabelKey; path: string };
export type NavGroupNode = {
  kind: 'group';
  id: string;
  labelKey: NavLabelKey;
  children: NavNode[];
  /** Grubun kendi sayfası (ör. Ürünlerimiz → `/products`). Varsa başlık o sayfaya gider, ok alt menüyü açar. */
  path?: string;
};
export type NavNode = NavLinkNode | NavGroupNode;

const link = (id: MainId, path: string): NavLinkNode => ({ kind: 'link', id, labelKey: `nav.main.${id}`, path });
const group = (id: MainId, children: NavNode[], path?: string): NavGroupNode => ({
  kind: 'group',
  id,
  labelKey: `nav.main.${id}`,
  children,
  ...(path ? { path } : {}),
});

export const HOME_PATH = '/home';
export const CONTACT_PATH = '/contact';
export const GALLERY_PATH = '/gallery';
export const CERTIFICATES_PATH = '/certificates';
export const CATALOG_PATH = '/e-catalog';
export const PROJECTS_PATH = '/projects';
export const REFERENCES_PATH = '/references';
export const PRODUCTS_PATH = '/products';
export const INDUSTRIES_PATH = '/industries';

/** Endüstri: menüde açılır grup, `/industries` sayfasında sektör panelleri. Sıra, sayfalardaki sırayı da belirler. */
export const INDUSTRIES_NAV: NavGroupNode = group(
  'industries',
  [
    link('solarPlants', '/industries/solar-power-plants'),
    link('biomassPlants', '/industries/biomass-power-plants'),
    link('industrialFacilities', '/industries/industrial-facilities'),
    link('energyDistribution', '/industries/energy-distribution'),
    link('oilGas', '/industries/oil-and-gas'),
    link('waterSystems', '/industries/water-and-wastewater'),
  ],
  INDUSTRIES_PATH,
);

/** Ürünlerimiz: menüde açılır grup, `/products` sayfasında kategori listesi. */
export const PRODUCTS_NAV: NavGroupNode = group(
  'products',
  [
    group(
      'kiosks',
      [
        link('paintedSheetKiosk', '/products/kiosks/painted-sheet-metal-kiosk'),
        link('mobileSheetKiosk', '/products/kiosks/mobile-sheet-metal-kiosk'),
        link('towerSheetKiosk', '/products/kiosks/tower-type-sheet-metal-kiosk'),
        link('galvanizedSheetKiosk', '/products/kiosks/galvanized-sheet-metal-kiosk'),
        link('singleCompartmentKiosk', '/products/kiosks/single-compartment-sheet-metal-kiosk'),
        link('sandwichPanelKiosk', '/products/kiosks/sandwich-panel-kiosk'),
      ],
      '/products/kiosks',
    ),
    link('switchgear', '/products/switchgear'),
    link('transformers', '/products/transformers'),
    group(
      'panels',
      [
        link('transformerPanel', '/products/panels/transformer-panel'),
        link('factoryPanel', '/products/panels/factory-panel'),
        link('constructionPanel', '/products/panels/construction-site-panel'),
      ],
      '/products/panels',
    ),
    link('generators', '/products/generators'),
    group(
      'powerSupplies',
      [
        link('ups', '/products/power-supplies/ups'),
        link('batteryRectifiers', '/products/power-supplies/battery-rectifier-groups'),
      ],
      '/products/power-supplies',
    ),
    link('lightingPoles', '/products/lighting-poles'),
    link('relays', '/products/relays'),
    link('instrumentTransformers', '/products/current-and-voltage-transformers'),
  ],
  PRODUCTS_PATH,
);

/** Header'daki asıl menü. */
export const MAIN_NAV: NavNode[] = [
  link('home', HOME_PATH),
  group('corporate', [
    link('contact', CONTACT_PATH),
    link('gallery', GALLERY_PATH),
    link('certificates', CERTIFICATES_PATH),
  ]),
  INDUSTRIES_NAV,
  PRODUCTS_NAV,
  group('projects', [link('projectList', PROJECTS_PATH), link('references', REFERENCES_PATH)]),
  link('eCatalog', CATALOG_PATH),
  link('contact', CONTACT_PATH),
];

/**
 * Taslak dönemi: stil örneği olarak duran sayfalar, header'da "Tüm Butonlar" altında. Gerçek sayfalar yazılınca
 * bu liste, `SAMPLE_NAV` ve `SectionPage` kaldırılır.
 */
export const SAMPLE_PAGES: { key: SampleKey; path: string }[] = [
  { key: 'home', path: HOME_PATH },
  { key: 'about', path: '/sample-about' },
  { key: 'services', path: '/sample-services' },
  { key: 'projects', path: '/sample-projects' },
  { key: 'knowledgeCenter', path: '/sample-knowledge-center' },
];

export const SAMPLE_NAV: NavGroupNode = {
  kind: 'group',
  id: 'allButtons',
  labelKey: 'nav.allButtons',
  children: SAMPLE_PAGES.map(({ key, path }) => ({ kind: 'link', id: key, labelKey: `nav.items.${key}`, path })),
};

/** Asıl menü ve örnek sayfalar; sayfa listesi örnekler menüde gizliyken de bundan üretilir. */
const ALL_NAV: NavNode[] = [...MAIN_NAV, SAMPLE_NAV];

/**
 * Header ve mobil menüde sırasıyla gösterilenler. "Tüm Butonlar" yalnızca geliştirme sunucusunda görünür,
 * yayındaki build'de (müşteriye verilen adres) yer almaz.
 */
export const HEADER_NAV: NavNode[] = import.meta.env.DEV ? ALL_NAV : MAIN_NAV;

function collectLinks(nodes: NavNode[]): NavLinkNode[] {
  return nodes.flatMap((node) => {
    if (node.kind === 'link') return [node];
    // Kendi sayfası olan grup, sayfa listesine bağlantı gibi girer.
    const own: NavLinkNode[] = node.path
      ? [{ kind: 'link', id: node.id, labelKey: node.labelKey, path: node.path }]
      : [];
    return [...own, ...collectLinks(node.children)];
  });
}

/** Sitedeki bütün menü sayfaları, her yol bir kez. İlk geçen etiket kullanılır (ör. Ana Sayfa asıl menüden). */
export const NAV_PAGES: NavLinkNode[] = collectLinks(ALL_NAV).filter(
  (page, index, list) => list.findIndex((other) => other.path === page.path) === index,
);

/** Grubun altında verilen yol (veya onun alt yolu) var mı; açılır menü başlığını aktif göstermek için. */
export function groupContainsPath(node: NavGroupNode, route: string): boolean {
  if (node.path === route) return true;
  return node.children.some((child) =>
    child.kind === 'link' ? child.path === route : groupContainsPath(child, route),
  );
}

export const MAIN_CONTENT_ID = 'main';
