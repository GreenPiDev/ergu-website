import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';
import { RootLayout } from './components/layout/RootLayout';
import {
  ADMIN_BASE_PATH,
  ADMIN_CERTIFICATES_PATH,
  ADMIN_GALLERY_PATH,
  ADMIN_PRODUCT_USAGE_PATH,
  ADMIN_PROJECTS_PATH,
  ADMIN_REFERENCES_PATH,
  ADMIN_STATS_PATH,
} from './content/adminNavigation';
import {
  CATALOG_PATH,
  CERTIFICATES_PATH,
  CONTACT_PATH,
  GALLERY_PATH,
  HOME_PATH,
  INDUSTRIES_PATH,
  NAV_PAGES,
  PRODUCTS_PATH,
  PROJECTS_PATH,
  REFERENCES_PATH,
  SAMPLE_PAGES,
} from './content/navigation';
import { isIndustryId } from './content/industries';
import { isProductId } from './content/products';
import { localizePath } from './i18n/locale';
import { HomePage } from './pages/HomePage';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { SectionPage } from './pages/SectionPage';

async function loadKnowledgePage() {
  const { KnowledgePage } = await import('./pages/KnowledgePage');
  return { Component: KnowledgePage };
}

async function loadContactPage() {
  const { ContactPage } = await import('./pages/ContactPage');
  return { Component: ContactPage };
}

// Yönetim paneli sitenin paketine girmez, yalnızca panel adresi açılınca yüklenir.
async function loadAdminRoot() {
  const { AdminRoot } = await import('./components/admin/AdminRoot');
  return { Component: AdminRoot };
}

async function loadAdminOverviewPage() {
  const { AdminOverviewPage } = await import('./pages/admin/AdminOverviewPage');
  return { Component: AdminOverviewPage };
}

async function loadAdminGalleryPage() {
  const { AdminGalleryPage } = await import('./pages/admin/AdminCollectionPage');
  return { Component: AdminGalleryPage };
}

async function loadAdminCertificatesPage() {
  const { AdminCertificatesPage } = await import('./pages/admin/AdminCollectionPage');
  return { Component: AdminCertificatesPage };
}

async function loadAdminProjectsPage() {
  const { AdminProjectsPage } = await import('./pages/admin/AdminCollectionPage');
  return { Component: AdminProjectsPage };
}

async function loadAdminReferencesPage() {
  const { AdminReferencesPage } = await import('./pages/admin/AdminCollectionPage');
  return { Component: AdminReferencesPage };
}

async function loadAdminProductUsagePage() {
  const { AdminProductUsagePage } = await import('./pages/admin/AdminProductUsagePage');
  return { Component: AdminProductUsagePage };
}

async function loadAdminStatsPage() {
  const { AdminStatsPage } = await import('./pages/admin/AdminStatsPage');
  return { Component: AdminStatsPage };
}

// Panelin sayfaları (`/admin-panel/...`). Menüsü `src/content/adminNavigation.ts` içindedir.
const adminRoutes: RouteObject[] = [
  { index: true, lazy: loadAdminOverviewPage },
  { path: ADMIN_STATS_PATH.slice(ADMIN_BASE_PATH.length + 1), lazy: loadAdminStatsPage },
  { path: ADMIN_GALLERY_PATH.slice(ADMIN_BASE_PATH.length + 1), lazy: loadAdminGalleryPage },
  { path: ADMIN_CERTIFICATES_PATH.slice(ADMIN_BASE_PATH.length + 1), lazy: loadAdminCertificatesPage },
  { path: ADMIN_PROJECTS_PATH.slice(ADMIN_BASE_PATH.length + 1), lazy: loadAdminProjectsPage },
  { path: ADMIN_REFERENCES_PATH.slice(ADMIN_BASE_PATH.length + 1), lazy: loadAdminReferencesPage },
  { path: ADMIN_PRODUCT_USAGE_PATH.slice(ADMIN_BASE_PATH.length + 1), lazy: loadAdminProductUsagePage },
  { path: '*', element: <Navigate to={ADMIN_BASE_PATH} replace /> },
];

async function loadGalleryPage() {
  const { GalleryPage } = await import('./pages/GalleryPage');
  return { Component: GalleryPage };
}

async function loadCatalogPage() {
  const { CatalogPage } = await import('./pages/CatalogPage');
  return { Component: CatalogPage };
}

async function loadProjectsPage() {
  const { ProjectsPage } = await import('./pages/ProjectsPage');
  return { Component: ProjectsPage };
}

async function loadReferencesPage() {
  const { ReferencesPage } = await import('./pages/ReferencesPage');
  return { Component: ReferencesPage };
}

async function loadProductsPage() {
  const { ProductsPage } = await import('./pages/ProductsPage');
  return { Component: ProductsPage };
}

async function loadProductPage() {
  const { ProductPage } = await import('./pages/ProductPage');
  return { Component: ProductPage };
}

async function loadIndustriesPage() {
  const { IndustriesPage } = await import('./pages/IndustriesPage');
  return { Component: IndustriesPage };
}

async function loadIndustryPage() {
  const { IndustryPage } = await import('./pages/IndustryPage');
  return { Component: IndustryPage };
}

async function loadCertificatesPage() {
  const { CertificatesPage } = await import('./pages/CertificatesPage');
  return { Component: CertificatesPage };
}

// Ana sayfa 3D şehir hero'sudur. Örnek sayfalar başlıklı hero ve test bölümlerini, asıl menüde içeriği henüz
// yazılmamış sayfalar yer tutucu gösterir. Taslak dönemi: kök adres ana sayfaya (`/home`) yönlenir.
const pageRoutes: RouteObject[] = NAV_PAGES.map(({ id, path, labelKey }) => {
  const routePath = path.slice(1);
  if (path === HOME_PATH) return { path: routePath, element: <HomePage /> };
  if (path === CONTACT_PATH) return { path: routePath, lazy: loadContactPage };
  if (path === GALLERY_PATH) return { path: routePath, lazy: loadGalleryPage };
  if (path === CERTIFICATES_PATH) return { path: routePath, lazy: loadCertificatesPage };
  if (path === CATALOG_PATH) return { path: routePath, lazy: loadCatalogPage };
  if (path === PROJECTS_PATH) return { path: routePath, lazy: loadProjectsPage };
  if (path === REFERENCES_PATH) return { path: routePath, lazy: loadReferencesPage };
  if (path === PRODUCTS_PATH) return { path: routePath, lazy: loadProductsPage };
  if (isProductId(id)) return { path: routePath, lazy: loadProductPage };
  if (path === INDUSTRIES_PATH) return { path: routePath, lazy: loadIndustriesPage };
  if (isIndustryId(id)) return { path: routePath, lazy: loadIndustryPage };
  const sample = SAMPLE_PAGES.find((page) => page.path === path);
  if (sample?.key === 'knowledgeCenter') return { path: routePath, lazy: loadKnowledgePage };
  if (sample) return { path: routePath, element: <SectionPage navKey={sample.key} /> };
  return { path: routePath, element: <PlaceholderPage labelKey={labelKey} /> };
});

// Header tek layout'ta durur, dil değişse de yeniden oluşturulmaz.
export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    // Doğrudan lazy bir sayfadan açılışta paket inene kadar html zemini görünür.
    hydrateFallbackElement: <></>,
    children: [
      { index: true, element: <Navigate to={localizePath(HOME_PATH, 'tr')} replace /> },
      ...pageRoutes,
      {
        path: 'en',
        children: [{ index: true, element: <Navigate to={localizePath(HOME_PATH, 'en')} replace /> }, ...pageRoutes],
      },
      { path: '*', element: <Navigate to={HOME_PATH} replace /> },
    ],
  },
  // Site layout'unun (header, perde, smooth scroll) dışındadır, dil öneki yoktur.
  {
    path: ADMIN_BASE_PATH,
    lazy: loadAdminRoot,
    hydrateFallbackElement: <></>,
    children: adminRoutes,
  },
]);
