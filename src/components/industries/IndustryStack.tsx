import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { gsap, useGSAP } from '../../animations/gsap';
import { formatIndustryNumber, getIndustryCover, INDUSTRIES } from '../../content/industries';
import { useDevice, usePrefersReducedMotion } from '../../hooks/useDevice';
import { getLocaleFromPathname, localizePath } from '../../i18n/locale';
import { IndustryPicture } from './IndustryPicture';
import styles from './IndustryStack.module.css';
import { useIndustriesText } from './useIndustriesText';

// Geride kalan panel bu kadar küçülür ve kararır; yeni gelen panelin fotoğrafı bu ölçekten yerine oturur.
const COVERED_SCALE = 0.9;
const COVERED_SHADE = 0.65;
const ENTER_IMAGE_SCALE = 1.14;

/**
 * Sektör panelleri. Masaüstünde ve yatay tablette her sektör ekranı dolduran bir paneldir; kaydırdıkça sıradaki
 * panel bir öncekinin üstüne kayar (yapışık konum, pin yok, kaydırma doğal kalır), geride kalan panel küçülüp kararır.
 * Telefonda ve dik tablette paneller üst üste binmeden alt alta akar. Her panel sektör sayfasına gider.
 */
export function IndustryStack() {
  const { t, i18n } = useTranslation();
  const locale = getLocaleFromPathname(useLocation().pathname);
  const text = useIndustriesText();
  const device = useDevice();
  const prefersReducedMotion = usePrefersReducedMotion();
  const listRef = useRef<HTMLOListElement>(null);
  const isStacked = device === 'desktop' || device === 'tabletLandscape';
  const total = formatIndustryNumber(INDUSTRIES.length);

  useGSAP(
    () => {
      const list = listRef.current;
      if (!list || !isStacked || prefersReducedMotion) return;

      const panels = gsap.utils.toArray<HTMLElement>('[data-panel]', list);
      // Paneller eşit yükseklikte olduğu için konumlar sıradan hesaplanır; yapışık öğelerin ölçüsüne güvenilmez.
      const panelHeight = () => list.offsetHeight / panels.length;

      panels.forEach((panel, index) => {
        const frame = panel.querySelector<HTMLElement>('[data-frame]');
        const shade = panel.querySelector<HTMLElement>('[data-shade]');
        const media = panel.querySelector<HTMLElement>('[data-media]');

        // Panel ekrana girerken fotoğrafı hafif büyükten yerine oturur.
        if (index > 0 && media) {
          gsap.fromTo(
            media,
            { scale: ENTER_IMAGE_SCALE },
            {
              scale: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: list,
                start: () => `top+=${index * panelHeight() - window.innerHeight} top`,
                end: () => `top+=${index * panelHeight()} top`,
                scrub: true,
                invalidateOnRefresh: true,
              },
            },
          );
        }

        // Sıradaki panel üstüne binerken bu panel geride kalır.
        if (index < panels.length - 1 && frame && shade) {
          gsap
            .timeline({
              scrollTrigger: {
                trigger: list,
                start: () => `top+=${(index + 1) * panelHeight() - window.innerHeight} top`,
                end: () => `top+=${(index + 1) * panelHeight()} top`,
                scrub: true,
                invalidateOnRefresh: true,
              },
            })
            .to(frame, { scale: COVERED_SCALE, ease: 'none' }, 0)
            .to(shade, { opacity: COVERED_SHADE, ease: 'none' }, 0);
        }
      });
    },
    { scope: listRef, dependencies: [isStacked, prefersReducedMotion, i18n.language], revertOnUpdate: true },
  );

  return (
    <section className={styles.stack} data-surface="dark" aria-label={text.index.label}>
      <ol ref={listRef} className={styles.list} data-stacked={isStacked || undefined}>
        {INDUSTRIES.map((industry, index) => (
          <li key={industry.id} className={styles.panel} data-panel>
            <div className={styles.frame} data-frame>
              <div className={styles.media} data-media>
                {/* Sektörün adı panelde yazdığı için fotoğraf dekoratiftir. */}
                <IndustryPicture
                  image={getIndustryCover(industry.id)}
                  sizes="100vw"
                  className={styles.picture}
                  imageClassName={styles.image}
                  isPriority={index === 0}
                />
              </div>
              <div className={styles.veil} aria-hidden="true" />
              <div className={styles.shade} data-shade aria-hidden="true" />

              <div className={styles.content}>
                <p className={styles.counter} aria-hidden="true">
                  <span className={styles.number}>{formatIndustryNumber(index + 1)}</span>
                  <span className={styles.total}>/ {total}</span>
                </p>
                <h2 className={styles.name}>
                  <Link className={styles.link} to={localizePath(industry.path, locale)}>
                    {t(industry.labelKey)}
                  </Link>
                </h2>
                <div className={styles.aside}>
                  <p className={styles.summary}>{text.items[industry.id].summary}</p>
                  <span className={styles.explore} aria-hidden="true">
                    <span className={styles.exploreLabel}>
                      {text.index.explore.toLocaleUpperCase(i18n.language)}
                    </span>
                    <span className={styles.arrow} />
                  </span>
                </div>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
