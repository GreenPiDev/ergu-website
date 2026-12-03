import { ArrowRightIcon } from '@phosphor-icons/react/dist/csr/ArrowRight';
import { MagnifyingGlassIcon } from '@phosphor-icons/react/dist/csr/MagnifyingGlass';
import { XIcon } from '@phosphor-icons/react/dist/csr/X';
import { type CSSProperties, type KeyboardEvent, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { type FacilityId, facilityColorToken } from '../../../content/facilities';
import { type FacilityProduct, getFacilityProducts, getProductImage, type ProductId } from '../../../content/products';
import { useIsNavCollapsed } from '../../../hooks/useDevice';
import { getLocaleFromPathname, localizePath } from '../../../i18n/locale';
import type { FrameInset } from '../CityHero/CityCanvas';
import { type CategoryOption, CategoryFilter } from './CategoryFilter';
import styles from './FacilityProducts.module.css';
import type { ProductFacilitiesState } from './useProductFacilities';

const NO_INSET: FrameInset = { right: 0, bottom: 0 };

/**
 * Aramada karşılaştırılan biçim: aktif dilde küçük harf, aksansız (ş → s, ğ → g, ı → i). "sac kosk" yazan da
 * "Sac Köşk Binalar"ı bulur.
 */
function searchKey(text: string, language: string): string {
  return text
    .toLocaleLowerCase(language)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ı/g, 'i');
}

/** Lokasyondaki ürünlerin kategorileri, menüdeki sırayla ve kaç ürün taşıdıklarıyla. */
function collectCategories(products: FacilityProduct[]): CategoryOption[] {
  const options = new Map<ProductId, CategoryOption>();
  for (const { category } of products) {
    const option = options.get(category.id);
    if (option) option.count += 1;
    else options.set(category.id, { id: category.id, labelKey: category.labelKey, count: 1 });
  }
  return [...options.values()];
}

type PanelBodyProps = {
  facility: FacilityId;
  data: ProductFacilitiesState;
  titleId: string;
  onClose: () => void;
};

/** Panelin içi. Lokasyon değişince yeniden kurulur: arama ve kategori seçimi sıfırlanır. */
function PanelBody({ facility, data, titleId, onClose }: PanelBodyProps) {
  const { t, i18n } = useTranslation();
  const locale = getLocaleFromPathname(useLocation().pathname);
  const searchId = useId();
  const [query, setQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<ProductId[]>([]);

  const products = useMemo(
    () => (data.status === 'ready' ? getFacilityProducts(data.products, facility) : []),
    [data, facility],
  );
  const categories = useMemo(() => collectCategories(products), [products]);
  const needle = searchKey(query.trim(), i18n.language);
  const visible = products.filter(
    (product) =>
      (selectedCategories.length === 0 || selectedCategories.includes(product.category.id)) &&
      (needle === '' ||
        searchKey(`${t(product.labelKey)} ${t(product.category.labelKey)}`, i18n.language).includes(needle)),
  );
  const isFiltered = needle !== '' || selectedCategories.length > 0;

  const clearFilters = () => {
    setQuery('');
    setSelectedCategories([]);
  };

  return (
    <>
      <div className={styles.head}>
        <div className={styles.heading}>
          <p className={styles.eyebrow}>{t('home.facilityProducts.eyebrow')}</p>
          <h2 id={titleId} className={styles.title}>
            {t(`home.facilities.items.${facility}`)}
          </h2>
          {data.status === 'ready' && (
            <p className={styles.count}>{t('home.facilityProducts.count', { count: products.length })}</p>
          )}
        </div>
        <button type="button" className={styles.close} aria-label={t('home.facilityProducts.close')} onClick={onClose}>
          <XIcon aria-hidden="true" />
        </button>
      </div>

      {data.status === 'loading' && <p className={styles.message}>{t('home.facilityProducts.loading')}</p>}

      {data.status === 'ready' && products.length === 0 && (
        <p className={styles.message}>{t('home.facilityProducts.empty')}</p>
      )}

      {products.length > 0 && (
        <>
          <div className={styles.filters}>
            <label className={styles.search} htmlFor={searchId}>
              <span className={styles.srOnly}>{t('home.facilityProducts.searchLabel')}</span>
              <MagnifyingGlassIcon className={styles.searchIcon} aria-hidden="true" />
              <input
                id={searchId}
                className={styles.searchInput}
                type="search"
                value={query}
                placeholder={t('home.facilityProducts.searchPlaceholder')}
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="search"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>

            {categories.length > 1 && (
              <CategoryFilter options={categories} selected={selectedCategories} onChange={setSelectedCategories} />
            )}
          </div>

          <p className={styles.srOnly} role="status">
            {isFiltered ? t('home.facilityProducts.results', { count: visible.length }) : ''}
          </p>

          {visible.length === 0 ? (
            <div className={styles.noResults}>
              <p>{t('home.facilityProducts.noResults')}</p>
              <button type="button" className={styles.chip} onClick={clearFilters}>
                {t('home.facilityProducts.clearFilters')}
              </button>
            </div>
          ) : (
            <ul className={styles.list} data-lenis-prevent>
              {visible.map((product) => {
                const image = getProductImage(product.id);
                const isChild = product.category.id !== product.id;
                return (
                  <li key={product.id}>
                    {/* Alt ürün girintisiz durur (görseller hizalı); ana ürünü adının altında yazar. */}
                    <Link className={styles.item} to={localizePath(product.path, locale)}>
                      {/* Ürünün adı yanında yazdığı için görsel dekoratiftir. */}
                      <img
                        className={styles.thumb}
                        src={image.src}
                        width={4}
                        height={3}
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                      <span className={styles.itemText}>
                        <span className={styles.itemName}>{t(product.labelKey)}</span>
                        {isChild && <span className={styles.itemCategory}>{t(product.category.labelKey)}</span>}
                      </span>
                      <ArrowRightIcon className={styles.itemArrow} aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </>
  );
}

type FacilityProductsProps = {
  /** Seçili lokasyon; null olunca panel kapanır. */
  facility: FacilityId | null;
  data: ProductFacilitiesState;
  /** Kapatma düğmesi ve Esc: seçimi kaldırır (kamera şehrin geneline döner). */
  onClose: () => void;
  /** Panelin şehirden kapladığı pay: kamera, seçili tesisi kalan alanın ortasına alır. */
  onInsetChange: (inset: FrameInset) => void;
};

/**
 * Seçili lokasyonda kullanılan ürünler. Masaüstü ve tablette sağdan, telefonda alttan açılır; arama ve kategori
 * çipleriyle süzülür, satır ürün sayfasına götürür. Kapanırken son lokasyonla birlikte kayarak çıkar.
 */
export function FacilityProducts({ facility, data, onClose, onInsetChange }: FacilityProductsProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const open = facility !== null;
  // Header'daki e-posta ve telefon yalnızca menü açıkken (dar düzende değil) görünür; panel üst kenarını onlara göre alır.
  const isBelowContact = !useIsNavCollapsed();
  // Kapanış animasyonunda içerik boşalmasın: son seçili lokasyon tutulur.
  const [shown, setShown] = useState<FacilityId | null>(facility);
  if (facility !== null && facility !== shown) setShown(facility);

  // Panelin kapladığı pay. Telefonda panel tam genişlikte ve alttan açılır (alt pay), diğerlerinde sağda (sağ pay).
  // Yerleşim değerleri (`offset*`) kayma animasyonundan etkilenmez: kamera, panel gelirken hedef kadraja süzülür.
  useLayoutEffect(() => {
    const panel = rootRef.current;
    const host = panel?.offsetParent;
    if (!open || !panel || !(host instanceof HTMLElement)) {
      onInsetChange(NO_INSET);
      return;
    }
    const measure = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (width === 0 || height === 0) return;
      const isSheet = panel.offsetWidth > width * 0.8;
      onInsetChange(
        isSheet
          ? { right: 0, bottom: (height - panel.offsetTop) / height }
          : { right: (width - panel.offsetLeft) / width, bottom: 0 },
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [open, onInsetChange]);

  // Açılınca odak panele geçer (klavye ve ekran okuyucu içerikten devam eder; telefonda klavye açılmasın diye arama
  // kutusuna değil). Kapanınca odak paneldeyse açan öğeye döner.
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const panel = rootRef.current;
    if (!panel) return;
    if (open) {
      if (!panel.contains(document.activeElement)) {
        returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        panel.focus({ preventScroll: true });
      }
      return;
    }
    if (panel.contains(document.activeElement)) {
      const target = returnFocus.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
      else (document.activeElement as HTMLElement | null)?.blur();
    }
    returnFocus.current = null;
  }, [open, facility]);

  // Esc paneli kapatır. Dolu arama kutusunda ilk Esc tarayıcının kendi temizlemesine kalır.
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape') return;
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type === 'search' && target.value !== '') return;
    event.stopPropagation();
    onClose();
  };

  return (
    <aside
      ref={rootRef}
      className={styles.root}
      data-open={open}
      data-below-contact={isBelowContact}
      aria-labelledby={shown ? titleId : undefined}
      aria-label={shown ? undefined : t('home.facilityProducts.eyebrow')}
      tabIndex={-1}
      inert={!open}
      onKeyDown={handleKeyDown}
      style={shown ? ({ '--facility-color': `var(${facilityColorToken(shown)})` } as CSSProperties) : undefined}
    >
      {shown && <PanelBody key={shown} facility={shown} data={data} titleId={titleId} onClose={onClose} />}
    </aside>
  );
}
