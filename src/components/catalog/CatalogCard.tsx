import { DownloadSimpleIcon } from '@phosphor-icons/react/dist/csr/DownloadSimple';
import { type CSSProperties, useCallback, useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { gsap, MOTION, useGSAP } from '../../animations/gsap';
import { type Catalog, type CatalogEdition, type CatalogId, getPageImage } from '../../content/catalogs';
import { useHasFinePointer, usePrefersReducedMotion } from '../../hooks/useDevice';
import { RollArrow, RollText } from '../ui/RollText/RollText';
import styles from './CatalogCard.module.css';
import { formatFileSize } from './formatFileSize';

// Kapağın altında görünen iç sayfalar (kapaktan sonraki ilk sayfalar), en üstteki kapağa en yakın olandır.
const SHEET_PAGES = [2, 3, 4] as const;

// Fare kapağa gelince iç sayfalar yelpaze gibi açılır. Dikey katalog dar olduğu için daha geniş açılır.
const FAN = {
  landscape: { xPercent: 5, yPercent: -2.5, rotation: 2.5 },
  portrait: { xPercent: 9, yPercent: -1.5, rotation: 4 },
} as const;

type CatalogCardProps = {
  catalog: Catalog;
  edition: CatalogEdition;
  /** Kartın sıra numarası (1'den başlar). */
  number: number;
  onRead: () => void;
  /** Kapak görseli inince (veya inemeyince); sayfa geçişi perdesi kapaklar için bekler. */
  onCoverSettled: (id: CatalogId) => void;
};

/** Masadaki katalog: kapak ve altındaki iç sayfalar, yanında adı, bilgileri, okuma ve indirme. */
export function CatalogCard({ catalog, edition, number, onRead, onCoverSettled }: CatalogCardProps) {
  const { t, i18n } = useTranslation('catalog');
  const prefersReducedMotion = usePrefersReducedMotion();
  const hasFinePointer = useHasFinePointer();
  const rootRef = useRef<HTMLElement>(null);
  const fanRef = useRef<gsap.core.Timeline | null>(null);
  const isFirstEdition = useRef(true);
  const coverRef = useRef<HTMLImageElement>(null);
  const settleCover = useCallback(() => onCoverSettled(catalog.id), [catalog.id, onCoverSettled]);

  // Önbellekten gelen kapak, olay dinleyicisi bağlanmadan yüklenmiş olabilir.
  useLayoutEffect(() => {
    if (coverRef.current?.complete) settleCover();
  }, [edition.id, settleCover]);

  const title = t(`catalogs.${catalog.id}.title`);
  const size = formatFileSize(edition.fileSize, i18n.language);
  const [width, height] = edition.pages[0];
  const siteHasEdition = catalog.editions.some((item) => item.locale === i18n.language);

  // Yelpaze yalnızca farede ve hareket azaltılmamışsa kurulur, hover'da ileri, çıkışta geri oynar.
  useGSAP(
    () => {
      fanRef.current = null;
      if (prefersReducedMotion || !hasFinePointer) return;

      const fan = FAN[catalog.orientation];
      const sheets = gsap.utils.toArray<HTMLElement>('[data-sheet]', rootRef.current);
      const timeline = gsap.timeline({
        paused: true,
        defaults: { ease: MOTION.ease, duration: MOTION.slow },
      });
      timeline.to('[data-cover]', { yPercent: -3, rotation: -1.5, duration: MOTION.base }, 0);
      sheets.forEach((sheet) => {
        const depth = Number(sheet.dataset.sheet);
        timeline.to(
          sheet,
          {
            xPercent: fan.xPercent * depth,
            yPercent: fan.yPercent * depth,
            rotation: fan.rotation * depth,
          },
          MOTION.stagger * (SHEET_PAGES.length - depth),
        );
      });
      fanRef.current = timeline;
    },
    // Baskı değişince görseller yeni elemanlardır, yelpaze onlarla yeniden kurulur.
    {
      scope: rootRef,
      dependencies: [prefersReducedMotion, hasFinePointer, catalog.orientation, edition.id],
      revertOnUpdate: true,
    },
  );

  // Site dili değişince kapak o dilin baskısına yumuşakça geçer.
  useGSAP(
    () => {
      if (isFirstEdition.current) {
        isFirstEdition.current = false;
        return;
      }
      if (prefersReducedMotion) return;
      gsap.from('[data-stack] img', {
        opacity: 0,
        duration: MOTION.base,
        stagger: MOTION.stagger,
      });
    },
    { scope: rootRef, dependencies: [edition.id] },
  );

  return (
    <article
      ref={rootRef}
      className={styles.card}
      data-orientation={catalog.orientation}
      data-catalog-card
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') fanRef.current?.play();
      }}
      onPointerLeave={() => fanRef.current?.reverse()}
    >
      {/* Kapak, kartın kalan yüksekliğine ve genişliğine oranını koruyarak sığar (container query). */}
      <div className={styles.stage}>
        <button
          className={styles.stack}
          type="button"
          onClick={onRead}
          // Fareyle kapağa tıklamak da açar; klavye ve ekran okuyucu için aynı iş "Oku" düğmesindedir.
          tabIndex={-1}
          aria-hidden="true"
          data-stack
          style={{ '--ratio': `${width} / ${height}`, '--ratio-value': width / height } as CSSProperties}
        >
          {[...SHEET_PAGES].reverse().map((page, order) => (
            <img
              key={`${edition.id}-${page}`}
              className={styles.sheet}
              src={getPageImage(edition.id, page, 'thumb')}
              alt=""
              width={width}
              height={height}
              decoding="async"
              draggable={false}
              data-sheet={SHEET_PAGES.length - order}
            />
          ))}
          <img
            key={`${edition.id}-cover`}
            ref={coverRef}
            className={styles.cover}
            src={getPageImage(edition.id, 1, 'full')}
            alt=""
            width={width}
            height={height}
            decoding="async"
            draggable={false}
            data-cover
            onLoad={settleCover}
            onError={settleCover}
          />
        </button>
      </div>

      <div className={styles.info}>
        <p className={styles.number} aria-hidden="true">
          {String(number).padStart(2, '0')}
        </p>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.description}>{t(`catalogs.${catalog.id}.description`)}</p>

        <p className={styles.meta}>
          <span>{t('meta.pages', { count: edition.pages.length })}</span>
          <span aria-hidden="true">·</span>
          <span>{t('meta.file', { size })}</span>
          {!siteHasEdition && <span className={styles.badge}>{t('language.turkishOnly')}</span>}
        </p>
      </div>

      {/* Dar ekranda kartın altında tam genişlikte satır, geniş ekranda bilgilerin altında ortalı. */}
      <div className={styles.actions}>
        <button className={styles.read} type="button" onClick={onRead} aria-label={t('readLabel', { title })}>
          <RollText text={t('read').toLocaleUpperCase(i18n.language)} />
          <RollArrow />
        </button>
        <a className={styles.download} href={edition.file} download aria-label={t('downloadLabel', { title, size })}>
          <DownloadSimpleIcon className={styles.downloadIcon} aria-hidden="true" />
          <RollText text={t('download')} />
        </a>
      </div>
    </article>
  );
}
