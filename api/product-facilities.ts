import { handleApiRequest } from '../server/api.js';

// Ana sayfadaki şehir için ürün ve lokasyon ilişkisi (`GET /api/product-facilities`). Mantık
// `server/productFacilities.ts` içindedir.
export default {
  fetch(request: Request): Promise<Response> {
    return handleApiRequest(request);
  },
};
