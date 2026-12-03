/**
 * Yönetim panelinin yolları ve menüsü. Panel sitenin arayüzünden bağlantı almaz, yalnızca adresle açılır.
 * Yollar İngilizcedir (ör. `/admin-panel/gallery`), etiketler `admin` çevirisinin `nav.*` anahtarlarından gelir.
 * Yeni bir bölüm eklenince menüye buradan, rotası `src/router.tsx` içindeki `adminRoutes` listesine eklenir.
 */
import type admin from '../locales/tr/admin.json';

type AdminNavId = Exclude<keyof typeof admin.nav, 'label'>;

export type AdminNavItem = {
  id: AdminNavId;
  labelKey: `nav.${AdminNavId}`;
  path: string;
};

export const ADMIN_BASE_PATH = '/admin-panel';
export const ADMIN_MAIN_ID = 'admin-main';

export const ADMIN_GALLERY_PATH = `${ADMIN_BASE_PATH}/gallery`;
export const ADMIN_CERTIFICATES_PATH = `${ADMIN_BASE_PATH}/certificates`;
export const ADMIN_PROJECTS_PATH = `${ADMIN_BASE_PATH}/projects`;
export const ADMIN_REFERENCES_PATH = `${ADMIN_BASE_PATH}/references`;
export const ADMIN_PRODUCT_USAGE_PATH = `${ADMIN_BASE_PATH}/product-usage`;
export const ADMIN_STATS_PATH = `${ADMIN_BASE_PATH}/statistics`;

export const ADMIN_NAV: AdminNavItem[] = [
  { id: 'overview', labelKey: 'nav.overview', path: ADMIN_BASE_PATH },
  { id: 'statistics', labelKey: 'nav.statistics', path: ADMIN_STATS_PATH },
  { id: 'gallery', labelKey: 'nav.gallery', path: ADMIN_GALLERY_PATH },
  { id: 'certificates', labelKey: 'nav.certificates', path: ADMIN_CERTIFICATES_PATH },
  { id: 'projects', labelKey: 'nav.projects', path: ADMIN_PROJECTS_PATH },
  { id: 'references', labelKey: 'nav.references', path: ADMIN_REFERENCES_PATH },
  { id: 'productUsage', labelKey: 'nav.productUsage', path: ADMIN_PRODUCT_USAGE_PATH },
];
