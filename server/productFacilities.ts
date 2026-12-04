import { z } from 'zod';
import {
  DEFAULT_PRODUCT_FACILITIES,
  normalizeProductFacilities,
  productFacilitiesInputSchema,
  sortFacilities,
  USAGE_PRODUCT_IDS,
  type ProductFacilitiesResponse,
  type ProductFacilityMap,
} from '../shared/productFacilities.js';
import { handleDevNetworkError } from './devNetwork.js';
import { apiError, json, methodNotAllowed, readJsonBody } from './http.js';
import { getStorage } from './imageCollection.js';
import type { Storage } from './storage.js';

/**
 * Ürün ve lokasyon ilişkisi (`shared/productFacilities.ts`). R2'de tek dosyada durur:
 * `product-facilities/index.json` → `{ version: 1, products: { <ürün>: [<lokasyon>, …] }, updatedAt }`.
 *
 * - `GET /api/product-facilities`       → site için herkese açık, kısa süre CDN önbelleğinde
 * - `GET /api/admin/product-facilities` → panel için (oturum `admin/handler.ts` içinde doğrulanır)
 * - `PUT /api/admin/product-facilities` { products } → tüm ilişkiyi değiştirir
 *
 * Kayıt yoksa taslak döner (`isDefault: true`).
 */
export const PRODUCT_FACILITIES_PATH = '/api/product-facilities';
export const PRODUCT_FACILITIES_NAME = 'product-facilities';

const STORAGE_KEY = 'product-facilities/index.json';
const MAX_WRITE_ATTEMPTS = 4;

const storedSchema = z.object({ version: z.literal(1), products: z.unknown(), updatedAt: z.string() }).loose();

type StoredState = { response: ProductFacilitiesResponse; etag: string | null };

function defaultResponse(): ProductFacilitiesResponse {
  return { products: DEFAULT_PRODUCT_FACILITIES, isDefault: true, updatedAt: null };
}

async function readState(storage: Storage): Promise<StoredState> {
  const stored = await storage.getJson(STORAGE_KEY);
  if (!stored) return { response: defaultResponse(), etag: null };
  const parsed = storedSchema.safeParse(stored.data);
  const products = parsed.success ? normalizeProductFacilities(parsed.data.products) : null;
  // Bozuk dosya siteyi düşürmez: taslak gösterilir, panelden kaydetmek dosyayı düzeltir.
  if (!parsed.success || !products) {
    console.error(`${STORAGE_KEY} okunamadı, taslak kullanılıyor.`);
    return { response: defaultResponse(), etag: stored.etag };
  }
  return { response: { products, isDefault: false, updatedAt: parsed.data.updatedAt }, etag: stored.etag };
}

/** Geliştirme sunucusunda R2'ye ulaşılamazsa istek düşmez, taslak döner. */
async function readPublicResponse(storage: Storage): Promise<ProductFacilitiesResponse> {
  try {
    return (await readState(storage)).response;
  } catch (cause) {
    if (handleDevNetworkError('Ürün–tesis (R2)', cause)) return defaultResponse();
    throw cause;
  }
}

/** Herkese açık liste. Depo yapılandırılmadıysa da site çalışsın diye taslak döner. */
export async function handlePublicProductFacilities(request: Request): Promise<Response> {
  if (request.method.toUpperCase() !== 'GET') return methodNotAllowed(['GET']);
  const storage = getStorage();
  const response = storage ? await readPublicResponse(storage) : defaultResponse();
  return json(response, 200, { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600' });
}

async function saveProducts(request: Request, storage: Storage): Promise<Response> {
  const input = productFacilitiesInputSchema.safeParse(await readJsonBody(request));
  if (!input.success) return apiError('invalid_request', 400);

  const products = Object.fromEntries(
    USAGE_PRODUCT_IDS.map((id) => [id, sortFacilities(input.data.products[id])]),
  ) as ProductFacilityMap;
  const updatedAt = new Date().toISOString();

  // Tek yönetici olduğu için son kayıt geçerlidir; ETag yalnızca aynı anda gelen iki yazmanın birbirini bozmasını önler.
  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
    const { etag } = await readState(storage);
    if ((await storage.putJson(STORAGE_KEY, { version: 1, products, updatedAt }, etag)) === 'ok') {
      const response: ProductFacilitiesResponse = { products, isDefault: false, updatedAt };
      return json(response);
    }
  }
  return apiError('conflict', 409);
}

export async function handleAdminProductFacilities(request: Request, method: string): Promise<Response> {
  const storage = getStorage();
  if (!storage) return apiError('storage_not_configured', 500);
  if (method === 'GET') return json((await readState(storage)).response);
  if (method === 'PUT') return saveProducts(request, storage);
  return methodNotAllowed(['GET', 'PUT']);
}
