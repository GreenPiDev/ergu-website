// Firmanın çalışma alanları: şehir hero'sundaki lokasyon butonlarının sırası ve kimlikleri. Liste sunucuyla ortaktır
// (`shared/productFacilities.ts`). Etiketler src/locales/{tr,en}/common.json içinde `home.facilities.items.<id>`
// altında, şehirdeki sınırlar cityLayout.ts içinde.
import type { FacilityId } from '../../shared/productFacilities';

export { FACILITY_IDS, type FacilityId } from '../../shared/productFacilities';

/** Lokasyonun renk token'ının adı (src/styles/tokens.css): `cableCar` → `--color-facility-cable-car`. */
export function facilityColorToken(id: FacilityId): string {
  return `--color-facility-${id.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}
