import { type SyntheticEvent, useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { revealBatchOnScroll } from '../../animations/reveal';
import { ScrollTrigger, useGSAP } from '../../animations/gsap';
import { getProductImage, PRODUCT_CATEGORIES, type ProductImage, productRowId } from '../../content/products';
import { useDevice, usePrefersReducedMotion } from '../../hooks/useDevice';
import { getLocaleFromPathname, localizePath } from '../../i18n/locale';
import styles from './ProductIndex.module.css';
import { useProductsText } from './useProductsText';

// Sahnedeki görsel sütunun genişliği kadardır (masaüstünde ekranın ~%40'ı); satır içi görsel telefonda tam genişlik,
// dik tablette satırın ~%40'ı.
const STAGE_IMAGE_SIZES = '40vw';
const ROW_IMAGE_SIZES = '(max-width: 599.98px) 100vw, 40vw';

type ProductPictureProps = {
  image: ProductImage;
  sizes: string;
  className: string;
  /** Görsel yüklenince veya yüklenemeyince çağrılır. */
  onSettle?: (event: SyntheticEvent<HTMLImageElement>) => void;
};

function ProductPicture({ image, sizes, className, onSettle }: ProductPictureProps) {
  // Ürünün adı yanında yazdığı için görsel dekoratiftir.
  return (
    <img
      className={className}
      src={image.src}
      srcSet={image.srcSet}
      sizes={sizes}
      width={4}
      height={3}
      alt=""
      loading="lazy"
      decoding="async"
      onLoad={onSettle}
      onError={onSettle}
    />
  );
}

/**
 * Ürün grupları dizini. Masaüstünde ve yatay tablette solda yapışık bir sahne, sağda ürün listesi vardır: fareyle
 * üstüne gelinen veya kaydırırken ekranın ortasına gelen ürünün görseli sahnede belirir. Telefonda ve dik tablette
 * doğal kaydırma korunur, her satır kendi görselini taşır.
 */
export function ProductIndex() {
  const { t, i18n } = useTranslation();
  const locale = getLocaleFromPathname(useLocation().pathname);
  const products = useProductsText();
  const device = useDevice();
  const prefersReducedMotion = usePrefersReducedMotion();
  const sectionRef = useRef<HTMLElement>(null);
  const hasStage = device === 'desktop' || device === 'tabletLandscape';

  const [activeIndex, setActiveIndex] = useState(0);
  // Sahnedeki görseller ilk kez sıra gelince yüklenir, sonra geçiş anında hazır dursun diye yerinde kalır.
  const [shownIndexes, setShownIndexes] = useState<ReadonlySet<number>>(() => new Set([0]));

  // Son istenen satır ve görseli çözülüp gösterilmeye hazır olan satırlar. Görsel DOM'a eklendiği anda etkin
  // yapılırsa geçiş çalışmaz ve görsel yüklenince birden belirir: önce görünmez eklenir, hazır olunca etkinleşir.
  const requestedIndexRef = useRef(0);
  const readyIndexesRef = useRef<Set<number>>(new Set([0]));

  const activate = useCallback((index: number) => {
    requestedIndexRef.current = index;
    if (readyIndexesRef.current.has(index)) {
      setActiveIndex(index);
      return;
    }
    setShownIndexes((current) => (current.has(index) ? current : new Set(current).add(index)));
  }, []);

  const handleStageImageSettle = useCallback((index: number, image: HTMLImageElement) => {
    if (readyIndexesRef.current.has(index)) return;
    // Yüklenemeyen görsel de hazır sayılır, sahne eski görselde takılı kalmaz.
    const decoded = image.complete && image.naturalWidth > 0 ? image.decode() : Promise.resolve();
    void decoded
      .catch(() => undefined)
      .then(() => {
        readyIndexesRef.current.add(index);
        // Beklerken başka satıra geçildiyse bu görsel etkinleşmez.
        if (requestedIndexRef.current === index) setActiveIndex(index);
      });
  }, []);

  useGSAP(
    () => {
      const section = sectionRef.current;
      if (!section) return;

      // Kaydırırken ekranın ortasındaki satır sahneyi belirler (dokunmatik yatay tablette tek yol budur).
      if (hasStage) {
        section.querySelectorAll<HTMLElement>('[data-product-row]').forEach((row, index) => {
          ScrollTrigger.create({
            trigger: row,
            start: 'top center',
            end: 'bottom center',
            onToggle: (self) => {
              if (self.isActive) activate(index);
            },
          });
        });
      }

      if (prefersReducedMotion) return;
      revealBatchOnScroll(Array.from(section.querySelectorAll<HTMLElement>('[data-product-row]')));
    },
    { scope: sectionRef, dependencies: [hasStage, prefersReducedMotion, i18n.language], revertOnUpdate: true },
  );

  return (
    <section
      ref={sectionRef}
      className={styles.section}
      data-surface="light"
      data-tone="white"
      data-layout={hasStage ? 'stage' : 'stack'}
    >
      <div className={styles.layout}>
        {hasStage && (
          <div className={styles.stage} aria-hidden="true">
            <div className={styles.frame}>
              {PRODUCT_CATEGORIES.map((category, index) => {
                const image = getProductImage(category.id);
                if (!shownIndexes.has(index)) return null;
                return (
                  <ProductPicture
                    key={category.id}
                    image={image}
                    sizes={STAGE_IMAGE_SIZES}
                    className={`${styles.stageImage} ${index === activeIndex ? styles.stageImageActive : ''}`}
                    onSettle={(event) => {
                      handleStageImageSettle(index, event.currentTarget);
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}

        <ol className={styles.list} aria-label={products.listing.label}>
          {PRODUCT_CATEGORIES.map((category, index) => {
            const image = getProductImage(category.id);
            const summary = products.items[category.id].intro[0]?.paragraphs[0];
            const isActive = hasStage && index === activeIndex;
            return (
              <li
                key={category.id}
                id={productRowId(category.id)}
                className={styles.row}
                data-product-row
                data-active={isActive || undefined}
                onPointerEnter={(event) => {
                  if (hasStage && event.pointerType === 'mouse') activate(index);
                }}
                onFocus={() => {
                  if (hasStage) activate(index);
                }}
              >
                {!hasStage && <ProductPicture image={image} sizes={ROW_IMAGE_SIZES} className={styles.thumb} />}
                <div className={styles.body}>
                  <h2 className={styles.name}>
                    {/* Bağlantı satırın tamamını kaplar (::after); alt ürün bağlantıları onun üstünde durur. */}
                    <Link className={styles.link} to={localizePath(category.path, locale)}>
                      {t(category.labelKey)}
                    </Link>
                  </h2>
                  {summary && <p className={styles.summary}>{summary}</p>}
                  {category.children.length > 0 && (
                    <ul className={styles.children}>
                      {category.children.map((child) => (
                        <li key={child.id}>
                          <Link className={styles.childLink} to={localizePath(child.path, locale)}>
                            {t(child.labelKey)}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <span className={styles.arrow} aria-hidden="true" />
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
