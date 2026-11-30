/**
 * Okuyucunun görünümleri. Tek sayfa düzeninde her görünüm bir sayfadır. Çift sayfa (kitap) düzeninde kapak tek başına
 * sağda açılır, sonra sayfalar ikişer ikişer gelir (2-3, 4-5...), çift sayıda sayfası olan katalogda arka kapak solda
 * tek kalır. Sayfa numaraları 1'den başlar, boş taraf `null`dır.
 */
export type CatalogView = readonly (number | null)[];

export function buildViews(pageCount: number, isSpread: boolean): CatalogView[] {
  if (!isSpread) return Array.from({ length: pageCount }, (_, index) => [index + 1]);

  const views: CatalogView[] = [[null, 1]];
  for (let page = 2; page <= pageCount; page += 2) views.push([page, page + 1 <= pageCount ? page + 1 : null]);
  return views;
}

export function viewIndexOfPage(page: number, isSpread: boolean): number {
  return isSpread ? Math.floor(page / 2) : page - 1;
}

export function viewPages(view: CatalogView): number[] {
  return view.filter((page): page is number => page !== null);
}

/** Görünümün ilk sayfası; adreste bu sayfa tutulur. */
export function firstPageOf(view: CatalogView): number {
  return viewPages(view)[0];
}

/** "12–13" veya "1": sayaçta ve ekran okuyucu duyurusunda. */
export function viewRange(view: CatalogView): string {
  return viewPages(view).join('–');
}
