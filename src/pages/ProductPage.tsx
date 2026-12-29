import '../i18n/products';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router';
import { gsap, useGSAP } from '../animations/gsap';
import { revealBatchOnScroll, revealUpOnScroll, revealWordsOnScroll } from '../animations/reveal';
import { PageHero } from '../components/layout/PageHero/PageHero';
import { RollArrow, RollText } from '../components/ui/RollText/RollText';
import { useProductsText } from '../components/products/useProductsText';
import { usePrefersReducedMotion } from '../hooks/useDevice';
import { CONTACT_PATH, PRODUCTS_PATH } from '../content/navigation';
import { getNextProduct, getProductImage, getProductPage } from '../content/products';
import { getLocaleFromPathname, localizePath, stripLocale } from '../i18n/locale';
import styles from './ProductPage.module.css';

// Görsel masaüstünde sayfanın ~%40'ı, telefonda ve dik tablette tam genişliktir.
const IMAGE_SIZES = '(max-width: 63.99rem) 100vw, 40vw';

/**
 * Ürün sayfası. Bölümler sırayla: tanıtım ve görsel, varsa çeşitler (Köşkler, Panolar, Güç Kaynakları), koyu zeminde
 * öne çıkanlar, sık sorulan sorular, koyu zeminde iletişime yönlendirme ve menüdeki bir sonraki ürüne geçiş. Art arda gelen açık bölümler beyaz ve kâğıt
 * tonuyla ayrışır.
 */
export function ProductPage() {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const locale = getLocaleFromPathname(pathname);
  const products = useProductsText();
  const prefersReducedMotion = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const page = getProductPage(stripLocale(pathname));

  useGSAP(
    () => {
      if (prefersReducedMotion) return;

      gsap.utils.toArray<HTMLElement>('[data-reveal-words]').forEach(revealWordsOnScroll);
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach(revealUpOnScroll);
      revealBatchOnScroll(gsap.utils.toArray<HTMLElement>('[data-reveal-batch]'));
    },
    { scope: rootRef, dependencies: [i18n.language, prefersReducedMotion, page?.id], revertOnUpdate: true },
  );

  if (!page) return <Navigate to={localizePath(PRODUCTS_PATH, locale)} replace />;

  const { intro, highlights, faq } = products.items[page.id];
  const image = getProductImage(page.id);
  const next = getNextProduct(page.id);
  // İletişim formu bu parametrelerle konuyu "Teklif talebi" seçili, mesajı ürün adıyla dolu açar.
  const contactHref = `${localizePath(CONTACT_PATH, locale)}?${new URLSearchParams({ topic: 'quote', product: page.id })}`;

  return (
    <>
      <PageHero title={t(page.labelKey).toLocaleUpperCase(i18n.language)} />

      <div ref={rootRef}>
        <section className={styles.overview} data-surface="light" data-tone="white">
          <div className={styles.media} data-reveal>
            {/* Ürünün adı hero'da yazdığı için görsel dekoratiftir. İlk ekranda olduğu için hemen yüklenir. */}
            <img
              className={styles.image}
              src={image.src}
              srcSet={image.srcSet}
              sizes={IMAGE_SIZES}
              width={4}
              height={3}
              alt=""
              fetchPriority="high"
              decoding="async"
            />
          </div>
          <div className={styles.intro}>
            {intro.map((part, index) => (
              <div key={part.heading ?? index} className={styles.introPart}>
                {part.heading && <h2 className={styles.introHeading}>{part.heading}</h2>}
                {part.paragraphs.map((paragraph) => (
                  <p key={paragraph} className={index === 0 ? styles.lead : styles.text}>
                    {paragraph}
                  </p>
                ))}
              </div>
            ))}
          </div>
        </section>

        {page.children.length > 0 && (
          <section className={styles.variants} data-surface="light">
            <h2 className={styles.sectionHeading} data-reveal-words>
              {products.subProducts}
            </h2>
            <ul className={styles.variantList}>
              {page.children.map((child) => (
                <li key={child.id} className={styles.variant} data-reveal-batch>
                  <Link className={styles.variantLink} to={localizePath(child.path, locale)}>
                    {t(child.labelKey)}
                  </Link>
                  <span className={styles.arrow} aria-hidden="true" />
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className={styles.highlights} data-surface="dark">
          <div className={styles.highlightsHead}>
            <h2 className={styles.sectionHeading} data-reveal-words>
              {highlights.heading}
            </h2>
            <div className={styles.highlightsLead}>
              {highlights.paragraphs.map((paragraph) => (
                <p key={paragraph} className={styles.text} data-reveal>
                  {paragraph}
                </p>
              ))}
            </div>
          </div>
          <ul className={styles.highlightList}>
            {highlights.items.map((item) => (
              <li key={item.title} className={styles.highlight} data-reveal-batch>
                <h3 className={styles.highlightTitle}>{item.title}</h3>
                <p className={styles.text}>{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className={styles.faq} data-surface="light">
          <h2 className={`${styles.sectionHeading} ${styles.faqHeading}`} data-reveal-words>
            {faq.heading}
          </h2>
          <div className={styles.questions}>
            {faq.items.map((item) => (
              <details key={item.question} className={styles.question} data-reveal-batch>
                <summary className={styles.summary}>
                  <span className={styles.questionText}>{item.question}</span>
                  <span className={styles.toggle} aria-hidden="true" />
                </summary>
                <div className={styles.answer}>
                  {item.answer.map((paragraph) => (
                    <p key={paragraph} className={styles.text}>
                      {paragraph}
                    </p>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </section>

        <section className={styles.contact} data-surface="dark">
          <div className={styles.contactText}>
            <h2 className={styles.sectionHeading} data-reveal-words>
              {products.contactCta.heading}
            </h2>
            <p className={styles.text} data-reveal>
              {products.contactCta.text}
            </p>
          </div>
          <div data-reveal>
            <Link className={styles.contactLink} to={contactHref}>
              <RollText text={products.contactCta.action.toLocaleUpperCase(i18n.language)} />
              <RollArrow />
            </Link>
          </div>
        </section>

        <section className={styles.next} data-surface="light" data-tone="white">
          <Link className={styles.nextLink} to={localizePath(next.path, locale)}>
            <span className={styles.nextLabel}>{products.nextProduct}</span>
            <span className={styles.nextName}>{t(next.labelKey)}</span>
          </Link>
          <span className={styles.arrow} aria-hidden="true" />
        </section>
      </div>
    </>
  );
}
