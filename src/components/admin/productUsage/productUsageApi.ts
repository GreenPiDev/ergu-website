import type { ProductFacilitiesResponse, ProductFacilityMap } from '../../../../shared/productFacilities';
import { adminRequest, sendAdminJson } from '../adminApi';

/** Ürün kullanım alanları: `GET|PUT /api/admin/product-facilities` (`server/productFacilities.ts`). */
const PATH = '/product-facilities';

export function fetchProductUsage(): Promise<ProductFacilitiesResponse> {
  return adminRequest<ProductFacilitiesResponse>(PATH);
}

export function saveProductUsage(products: ProductFacilityMap): Promise<ProductFacilitiesResponse> {
  return sendAdminJson<ProductFacilitiesResponse>('PUT', PATH, { products });
}
