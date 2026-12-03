import { useEffect, useState } from 'react';
import { z } from 'zod';
import {
  DEFAULT_PRODUCT_FACILITIES,
  normalizeProductFacilities,
  type ProductFacilityMap,
} from '../../../../shared/productFacilities';

/** Ürün ve lokasyon ilişkisi: `GET /api/product-facilities` (`server/productFacilities.ts`). */
const API_URL = '/api/product-facilities';

const responseSchema = z.object({ products: z.unknown() });

export type ProductFacilitiesState = { status: 'loading' } | { status: 'ready'; products: ProductFacilityMap };

// Sayfa içinde bir kez çekilir: ana sayfaya dönüldüğünde yeniden istek atılmaz.
let request: Promise<ProductFacilityMap> | null = null;

function loadProductFacilities(): Promise<ProductFacilityMap> {
  request ??= fetch(API_URL, { headers: { Accept: 'application/json' } })
    .then(async (response) => {
      if (!response.ok) throw new Error(`${API_URL} yüklenemedi: ${response.status}`);
      const products = normalizeProductFacilities(responseSchema.parse(await response.json()).products);
      if (!products) throw new Error(`${API_URL} yanıtı tanınmadı.`);
      return products;
    })
    .catch((error: unknown) => {
      // Ulaşılamazsa taslak gösterilir; bir sonraki ziyarette yeniden denenir.
      console.error(error);
      request = null;
      return DEFAULT_PRODUCT_FACILITIES;
    });
  return request;
}

/**
 * İlişkiyi `enabled` olunca çeker (şehir hazır olduktan sonra: açılışta ağ ve ana iş parçacığı şehre kalır).
 * Hata olursa taslağa düşer, panel her durumda çalışır.
 */
export function useProductFacilities(enabled: boolean): ProductFacilitiesState {
  const [state, setState] = useState<ProductFacilitiesState>({ status: 'loading' });

  useEffect(() => {
    if (!enabled) return;
    let isActive = true;
    void loadProductFacilities().then((products) => isActive && setState({ status: 'ready', products }));
    return () => {
      isActive = false;
    };
  }, [enabled]);

  return state;
}
