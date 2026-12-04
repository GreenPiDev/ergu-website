import { useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { gsap, useGSAP } from '../../animations/gsap';
import { getIndustryCover, INDUSTRIES, type IndustryId, type IndustryImage } from '../../content/industries';
import { useDevice, useHasFinePointer, usePrefersReducedMotion, type Device } from '../../hooks/useDevice';
import { getLocaleFromPathname, localizePath } from '../../i18n/locale';
import { IndustryPicture } from './IndustryPicture';
import styles from './IndustryMosaic.module.css';
import { useIndustriesText } from './useIndustriesText';

type Layout = {
  columns: number;
  // Kart boyları (yükseklik / genişlik), kart sırasıyla. Sütun toplamları eşittir: üst ve alt kenar düz biter.
  heights: number[];
  // Her sütunun kaydırmadaki kayması, px. Bölümün üst kenarı ekranın tepesine gelince 0'dan bu değere iner; ilk
  // satırın üst kenarı ekrandayken sütunlar hizalı kalır.
  drift: number[];
};

// Kartlar sütunlara sırayla dağılır (1→A, 2→B, 3→C, 4→A…). Ortadaki sütun en hızlı yükselir.
const DESKTOP_HEIGHTS = [1.35, 1, 1.25, 0.95, 1.3, 1.05];
const LAYOUTS: Record<Device, Layout> = {
  desktop: { columns: 3, heights: DESKTOP_HEIGHTS, drift: [-60, -180, -110] },
  tabletLandscape: { columns: 3, heights: DESKTOP_HEIGHTS, drift: [-50, -140, -90] },
  tabletPortrait: { columns: 2, heights: [1.3, 1, 1, 1.3, 1.25, 1.25], drift: [-50, -120] },
  mobile: { columns: 1, heights: [1.2, 1.05, 1.15, 1.1, 1.2, 1.05], drift: [] },
};

// Görsel kaydırırken "nefes alır": girerken yakından başlar, ortada açılır, çıkarken yeniden yaklaşır.
const BREATHE: [number, number, number] = [1.22, 1, 1.12];
// Görselin kart içindeki kayması (%); telefonda kullanılmaz.
const PARALLAX = 10;
// Fareyle üstüne gelinen kartın sütunu bu oranda genişler, komşu sütunlar farkı paylaşarak daralır.
const HOVER_GROW = 0.08;

type ActiveCard = { column: number; id: IndustryId };

/**
 * Tarayıcının doğru genişlikte dosya seçmesi için görselin ekranda çizildiği gerçek genişlik (vw). Görsel kartı
 * `object-fit: cover` ile doldurur: dikey kartta yatay fotoğraf, kart genişliğinin (kart boyu × fotoğraf oranı) katı
 * kadar geniş çizilir. Paralaks payı da büyüttüğü için eklenir; "nefes" ölçeği yalnızca giriş ve çıkışta büyüttüğü
 * için hesaba katılmaz.
 */
function getCoverSizes(image: IndustryImage, columns: number, cardRatio: number, hasParallax: boolean): string {
  const coverScale = Math.max(1, cardRatio * (image.width / image.height));
  const parallaxScale = hasParallax ? 1 + (PARALLAX * 2.2) / 100 : 1;
  return `${Math.round((100 / columns) * coverScale * parallaxScale)}vw`;
}

/**
 * Sektör mozaiği: farklı boylarda, bitişik fotoğraflı kartlar. İlk satırın üst kenarı hizalıdır; bölüm ekranın
 * tepesine ulaşınca sütunlar farklı hızda kaymaya başlar, görseller nefes alır. Fareyle bir kartın üstüne gelince
 * (veya klavyeyle odaklanınca) kart yerinde genişler, komşuları daralır; sütun boyu sabit kaldığı için sayfa kaymaz. Telefonda tek sütun, sütun kayması ve paralaks yoktur.
 */
export function IndustryMosaic() {
  const { t, i18n } = useTranslation();
  const locale = getLocaleFromPathname(useLocation().pathname);
  const text = useIndustriesText();
  const device = useDevice();
  const hasFinePointer = useHasFinePointer();
  const prefersReducedMotion = usePrefersReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState<ActiveCard | null>(null);
  const { columns, heights, drift } = LAYOUTS[device];
  const isMobile = device === 'mobile';
  const canGrow = hasFinePointer && columns > 1;

  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root || prefersReducedMotion) return;

      gsap.utils.toArray<HTMLElement>('[data-card]').forEach((card) => {
        const visual = card.querySelector<HTMLElement>('[data-visual]');
        const media = card.querySelector<HTMLElement>('[data-media]');
        const scrollTrigger = { trigger: card, start: 'top bottom', end: 'bottom top', scrub: true };

        if (visual) {
          gsap
            .timeline({ scrollTrigger })
            .fromTo(visual, { scale: BREATHE[0] }, { scale: BREATHE[1], ease: 'power2.out', duration: 1 })
            .to(visual, { scale: BREATHE[2], ease: 'power2.in', duration: 1 }, '+=0.3');
        }

        if (media && !isMobile) {
          gsap.fromTo(
            media,
            { yPercent: -PARALLAX, scale: 1 + (PARALLAX * 2.2) / 100 },
            { yPercent: PARALLAX, ease: 'none', scrollTrigger: { ...scrollTrigger } },
          );
        }

        gsap.from(card.querySelectorAll('[data-card-text]'), {
          yPercent: 60,
          opacity: 0,
          duration: 1.2,
          ease: 'expo.out',
          stagger: 0.08,
          scrollTrigger: { trigger: card, start: 'top 75%', once: true },
        });
      });

      gsap.utils.toArray<HTMLElement>('[data-column]').forEach((column, index) => {
        const distance = drift[index] ?? 0;
        if (!distance) return;
        gsap.fromTo(
          column,
          { y: 0 },
          {
            y: distance,
            ease: 'none',
            scrollTrigger: { trigger: root, start: 'top top', end: 'bottom top', scrub: true },
          },
        );
      });
    },
    { scope: rootRef, dependencies: [device, prefersReducedMotion, i18n.language], revertOnUpdate: true },
  );

  // Aktif sütun büyür, diğerleri farkı paylaşır; toplam sabit kalır.
  const template = Array.from({ length: columns }, (_, column) => {
    if (!active || !canGrow) return 'minmax(0, 1fr)';
    const fraction = column === active.column ? 1 + HOVER_GROW : 1 - HOVER_GROW / (columns - 1);
    return `minmax(0, ${fraction}fr)`;
  }).join(' ');

  const cards = INDUSTRIES.map((industry, index) => ({ industry, index }));
  const columnList = Array.from({ length: columns }, (_, column) =>
    cards.filter(({ index }) => index % columns === column),
  );

  return (
    <section
      ref={rootRef}
      className={styles.mosaic}
      data-surface="dark"
      aria-label={text.index.label}
      data-multi-column={columns > 1 || undefined}
      style={{ '--mosaic-columns': columns } as CSSProperties}
    >
      <div className={styles.grid} style={{ gridTemplateColumns: template }}>
        {columnList.map((list, column) => (
          <div key={column} className={styles.column} data-column>
            {list.map(({ industry, index }) => {
              const state = active?.column === column ? (active.id === industry.id ? 'active' : 'sibling') : undefined;
              const enter = () => {
                if (canGrow) setActive({ column, id: industry.id });
              };
              const leave = () => setActive(null);
              const cardRatio = heights[index % heights.length];
              const cover = getIndustryCover(industry.id);

              return (
                <Link
                  key={industry.id}
                  className={styles.card}
                  to={localizePath(industry.path, locale)}
                  style={{ '--card-ratio': cardRatio } as CSSProperties}
                  data-card
                  data-state={state}
                  onPointerEnter={enter}
                  onPointerLeave={leave}
                  onFocus={enter}
                  onBlur={leave}
                >
                  <div className={styles.visual} data-visual>
                    <div className={styles.media} data-media>
                      {/* Sektörün adı kartta yazdığı için fotoğraf dekoratiftir. */}
                      <IndustryPicture
                        image={cover}
                        sizes={getCoverSizes(cover, columns, cardRatio, !isMobile)}
                        className={styles.picture}
                        imageClassName={styles.image}
                        isPriority={index === 0}
                      />
                    </div>
                  </div>
                  <div className={styles.text}>
                    <h2 className={styles.title} data-card-text>
                      {t(industry.labelKey)}
                    </h2>
                    <p className={styles.summary} data-card-text>
                      {text.items[industry.id].summary}
                    </p>
                  </div>
                  <div className={styles.blur} aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
