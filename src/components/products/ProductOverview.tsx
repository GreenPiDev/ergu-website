import { type MouseEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { revealUpOnScroll } from '../../animations/reveal';
import { MOTION, useGSAP } from '../../animations/gsap';
import { PRODUCT_CATEGORIES, productRowId } from '../../content/products';
import { usePrefersReducedMotion } from '../../hooks/useDevice';
import { useSmoothScroll } from '../../hooks/useSmoothScroll';
import styles from './ProductOverview.module.css';

// Kategoriler yarı yarıya iki satıra bölünür, menüdeki sıra korunur.
const SPLIT_AT = Math.ceil(PRODUCT_CATEGORIES.length / 2);
const rows = [PRODUCT_CATEGORIES.slice(0, SPLIT_AT), PRODUCT_CATEGORIES.slice(SPLIT_AT)];

/**
 * Hero ile ürün dizini arasındaki ince kategori şeridi: iki yana yaslı iki satırda tüm kategori adları, sığmazsa iki
 * satır birlikte yatay kayar. Bir ada tıklayınca sayfa aşağıdaki dizinde o ürünün satırına kayar; satır ekranın
 * ortasına getirilir, böylece masaüstündeki sahne de o ürünün görselini gösterir.
 */
export function ProductOverview() {
  const { t, i18n } = useTranslation();
  const { t: tProducts } = useTranslation('products');
  const prefersReducedMotion = usePrefersReducedMotion();
  const lenisRef = useSmoothScroll();
  const sectionRef = useRef<HTMLElement>(null);
  const rowsRef = useRef<HTMLDivElement>(null);
  // Satırlar sığmayıp yatay kaydığında sağ kenar soluklaşır; sığarken son ad kenara yaslı durduğu için soluklaşmaz.
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const rowsElement = rowsRef.current;
    if (!rowsElement) return;
    const measure = () => {
      setIsOverflowing(rowsElement.scrollWidth > rowsElement.clientWidth + 1);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(rowsElement);
    // Satırlar içerik kadar geniştir; dil değişince adlarla birlikte boyları da değişir.
    rowsElement.querySelectorAll('ul').forEach((list) => {
      observer.observe(list);
    });
    return () => {
      observer.disconnect();
    };
  }, []);

  useGSAP(
    () => {
      const section = sectionRef.current;
      if (!section || prefersReducedMotion) return;
      revealUpOnScroll(section.firstElementChild as HTMLElement);
    },
    { scope: sectionRef, dependencies: [prefersReducedMotion, i18n.language], revertOnUpdate: true },
  );

  const jumpTo = (event: MouseEvent<HTMLAnchorElement>, id: string) => {
    const row = document.getElementById(id);
    if (!row) return;
    event.preventDefault();

    // Satır ekranın ortasına gelir; ekrandan uzunsa üst kenarı header'ın altında kalır (scroll-margin).
    const headerSpace = parseFloat(getComputedStyle(row).scrollMarginBlockStart) || 0;
    const centered = (window.innerHeight - row.offsetHeight) / 2;
    const target = row.getBoundingClientRect().top + window.scrollY - Math.max(headerSpace, centered);

    if (lenisRef.current) lenisRef.current.scrollTo(target, { duration: MOTION.slow * 1.6 });
    else window.scrollTo({ top: target, behavior: prefersReducedMotion ? 'auto' : 'smooth' });

    // Klavyeyle gelen kullanıcı dizinde kaldığı yerden devam etsin.
    row.querySelector<HTMLElement>('a')?.focus({ preventScroll: true });
  };

  return (
    <section ref={sectionRef} className={styles.section} data-surface="light" data-tone="white">
      <nav className={styles.strip} aria-label={tProducts('overview.label')}>
        <div ref={rowsRef} className={styles.rows} data-overflowing={isOverflowing || undefined}>
          {rows.map((row) => (
            <ul key={row[0]?.id} className={styles.list}>
              {row.map((category) => {
                const id = productRowId(category.id);
                return (
                  <li key={category.id} className={styles.item}>
                    <a
                      className={styles.link}
                      href={`#${id}`}
                      onClick={(event) => {
                        jumpTo(event, id);
                      }}
                    >
                      {t(category.labelKey).toLocaleUpperCase(i18n.language)}
                    </a>
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      </nav>
    </section>
  );
}
