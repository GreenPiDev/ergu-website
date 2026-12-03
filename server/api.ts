import { handleAdminRequest } from './admin/handler.js';
import { apiError } from './http.js';
import { findFileCollection, findListCollection, handleImageFile, handlePublicList } from './imageCollection.js';
import { handlePublicProductFacilities, PRODUCT_FACILITIES_PATH } from './productFacilities.js';
import { handleStatsCollect } from './stats/collect.js';
import { findTextListCollection, handlePublicTextList } from './textCollection.js';

/**
 * Tüm API isteklerinin ortak girişi. Vercel'de `api/*.ts` dosyaları, geliştirme sunucusunda Vite eklentisi
 * (`server/vite-api.ts`) buraya bağlanır. Beklenmeyen hatalar ayrıntı sızdırmadan 500 döner.
 */
export const API_PREFIXES = [
  '/api/admin',
  '/api/gallery',
  '/api/certificates',
  '/api/projects',
  '/api/references',
  '/api/product-facilities',
  '/api/stats',
] as const;

export async function handleApiRequest(request: Request): Promise<Response> {
  const pathname = new URL(request.url).pathname.replace(/\/+$/, '');
  try {
    const listCollection = findListCollection(pathname);
    if (listCollection) return await handlePublicList(request, listCollection);
    const textListCollection = findTextListCollection(pathname);
    if (textListCollection) return await handlePublicTextList(request, textListCollection);
    const fileCollection = findFileCollection(pathname);
    if (fileCollection) return await handleImageFile(request, fileCollection, pathname);
    if (pathname === PRODUCT_FACILITIES_PATH) return await handlePublicProductFacilities(request);
    if (pathname === '/api/stats') return await handleStatsCollect(request);
    if (pathname === '/api/admin' || pathname.startsWith('/api/admin/')) return await handleAdminRequest(request);
    return apiError('not_found', 404);
  } catch (cause) {
    console.error(cause);
    return apiError('server_error', 500);
  }
}
