import { DownloadSimpleIcon } from '@phosphor-icons/react/dist/csr/DownloadSimple';
import { MagnifyingGlassMinusIcon } from '@phosphor-icons/react/dist/csr/MagnifyingGlassMinus';
import { MagnifyingGlassPlusIcon } from '@phosphor-icons/react/dist/csr/MagnifyingGlassPlus';
import {
  type CSSProperties,
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { gsap, MOTION, useGSAP } from '../../animations/gsap';
import { type Catalog, type CatalogEdition, getPageImage } from '../../content/catalogs';
import { useDevice, usePrefersReducedMotion } from '../../hooks/useDevice';
import { useHiddenScrollbar } from '../../hooks/useHiddenScrollbar';
import { useScrollLock } from '../../hooks/useSmoothScroll';
import { GalleryArrow } from '../gallery/GalleryArrow';
import { RollText } from '../ui/RollText/RollText';
import { CatalogFeed } from './CatalogFeed';
import { buildViews, type CatalogView, firstPageOf, viewIndexOfPage, viewPages, viewRange } from './catalogViews';
import styles from './CatalogReader.module.css';
import { formatFileSize } from './formatFileSize';

// Parmak bu kadar (px) yatay kayarsa sayfa çevrilir; bundan az kıpırdayan dokunuş sayfayı büyütür.
const SWIPE_DISTANCE = 48;
const TAP_DISTANCE = 8;
// Açılışta ve kapanışta sayfalar bu kadar (px) aşağıdan gelir, aşağı iner.
const RISE_OFFSET = 84;
// Sayfa çevrilirken yeni bir sayfa istenirse süren çevirme hızlanır, sıradaki hemen başlar.
const TURN_RUSH = 2.5;
const FOCUSABLE_SELECTOR = 'button:not([disabled]):not([tabindex="-1"]), a[href]';

type Size = { width: number; height: number };
type Turn = { from: number; to: number };
type MotionMode = 'flip' | 'none';

type CatalogReaderProps = {
  catalog: Catalog;
  edition: CatalogEdition;
  /** Gösterilen sayfa (1'den başlar); adresteki `page`. */
  page: number;
  onPageChange: (page: number) => void;
  onClose: () => void;
};

/** Sayfa tarafı: görsel veya boş yer (kapak tek açılırken sol taraf boştur). */
function PageFace({
  editionId,
  page,
  title,
  className = '',
}: {
  editionId: CatalogEdition['id'];
  page: number | null;
  title: string;
  className?: string;
}) {
  const { t } = useTranslation('catalog');
  if (page === null) return <div className={`${styles.face} ${styles.empty} ${className}`} />;
  return (
    <div className={`${styles.face} ${className}`}>
      <img
        className={styles.pageImage}
        src={getPageImage(editionId, page, 'full')}
        alt={t('reader.pageAlt', { title, page })}
        decoding="async"
        draggable={false}
        data-page={page}
      />
    </div>
  );
}

/**
 * Kataloğun tam ekran okuyucusu. Dikey katalog geniş ekranda kitap gibi iki sayfa açılır, yatay katalog tek sayfa
 * gösterir; sayfalar CSS 3D ile çevrilir (hareket azaltılmışsa yalnızca değişir). Telefonda sayfalar alt alta akar ve
 * doğal kaydırılır (CatalogFeed). Sayfaya dokunmak onu büyütür; içindekiler ve küçük resim şeridiyle istenen sayfaya gidilir. Yerel `dialog` kullanılmaz,
 * özel imlecin altında kalırdı.
 */
export function CatalogReader({ catalog, edition, page, onPageChange, onClose }: CatalogReaderProps) {
  const { t, i18n } = useTranslation(['catalog', 'common']);
  const prefersReducedMotion = usePrefersReducedMotion();
  const device = useDevice();
  const isSpread = catalog.orientation === 'portrait' && (device === 'desktop' || device === 'tabletLandscape');
  // Telefonda sayfalar alt alta akar (CatalogFeed), çevirme ve kitap sahnesi yoktur.
  const isFeed = device === 'mobile';
  const motionMode: MotionMode = prefersReducedMotion ? 'none' : 'flip';

  const rootRef = useRef<HTMLDivElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const leafRef = useRef<HTMLDivElement>(null);
  const thumbsRef = useRef<HTMLOListElement>(null);
  const chaptersRef = useRef<HTMLOListElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const zoomCloseRef = useRef<HTMLButtonElement>(null);
  const turnTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const closingRef = useRef(false);
  const swipe = useRef<{ id: number; x: number; y: number } | null>(null);

  const [box, setBox] = useState<Size | null>(null);
  // Ekranda duran sayfa. Adresteki sayfa değişince çevirme bitene kadar bundan farklıdır.
  const [shownPage, setShownPage] = useState(page);
  const [turn, setTurn] = useState<Turn | null>(null);
  const [zoomPage, setZoomPage] = useState<number | null>(null);

  useScrollLock(true);
  // Okuyucu açıkken arkadaki sayfanın scrollbar'ı da görünmez.
  useHiddenScrollbar();

  const title = t(`catalogs.${catalog.id}.title`);
  const total = edition.pages.length;
  const views = useMemo(() => buildViews(total, isSpread), [total, isSpread]);
  const lastView = views.length - 1;
  const targetView = Math.min(lastView, Math.max(0, viewIndexOfPage(page, isSpread)));
  const shownView = Math.min(lastView, Math.max(0, viewIndexOfPage(shownPage, isSpread)));

  // Adresteki sayfa ekrandakinden farklıysa geçiş başlar (önceki render'dan gelen durumu ayarlama kalıbı).
  if (!isFeed && !turn && shownView !== targetView) {
    // Hareket azaltılmışsa sayfa çevrilmeden değişir.
    if (motionMode === 'flip') setTurn({ from: shownView, to: targetView });
    else setShownPage(firstPageOf(views[targetView]));
  }

  // Sayfa yuvasının boyutu: sahnenin iç alanına, ilk sayfanın oranıyla sığar. Kitapta iki yuva yan yanadır.
  const [pageWidth, pageHeight] = edition.pages[0];
  const aspect = pageWidth / pageHeight;
  const slot = useMemo<Size | null>(() => {
    if (!box) return null;
    const columns = isSpread ? 2 : 1;
    const height = Math.min(box.height, box.width / (columns * aspect));
    return { width: Math.floor(height * aspect), height: Math.floor(height) };
  }, [aspect, box, isSpread]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (isFeed || !stage) return;
    const measure = () => {
      const style = getComputedStyle(stage);
      setBox({
        width: stage.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
        height: stage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [isFeed]);

  // Açılış: koyu perde alttan dolar, kitap aşağıdan yerine oturur, kontroller belirir.
  const opened = useRef(false);
  useGSAP(
    () => {
      if (opened.current || (!slot && !isFeed) || !curtainRef.current || !bookRef.current) return;
      opened.current = true;
      const controls = gsap.utils.toArray<HTMLElement>('[data-reader-control]', rootRef.current);
      if (prefersReducedMotion) {
        gsap.from([curtainRef.current, bookRef.current, ...controls], {
          opacity: 0,
          duration: MOTION.fast,
        });
        return;
      }
      gsap
        .timeline({ defaults: { ease: MOTION.ease, duration: MOTION.slow } })
        .from(curtainRef.current, { scaleY: 0, duration: MOTION.base }, 0)
        .from(bookRef.current, { y: RISE_OFFSET, autoAlpha: 0 }, MOTION.stagger * 3)
        .from(controls, { opacity: 0, duration: MOTION.base, stagger: MOTION.stagger }, MOTION.base);
    },
    { scope: rootRef, dependencies: [slot !== null, isFeed] },
  );

  // Sayfa çevirme: yaprak omurga çevresinde döner, ön yüzü eski, arka yüzü yeni sayfadır. Bitince yeni görünüm oturur.
  useGSAP(
    () => {
      const leaf = leafRef.current;
      if (!turn || !leaf) return;
      const direction = turn.to > turn.from ? 1 : -1;
      const shades = leaf.querySelectorAll('[data-shade]');
      const finish = () => {
        turnTimelineRef.current = null;
        setShownPage(firstPageOf(views[turn.to]));
        setTurn(null);
      };

      // Art arda çevirmelerde aynı yaprak elemanı kalır; önceki çevirmenin bıraktığı opaklık sıfırlanır.
      gsap.set(leaf, { autoAlpha: 1 });
      const timeline = gsap.timeline({
        defaults: { ease: 'power2.inOut', duration: MOTION.slow },
        onComplete: finish,
      });
      if (isSpread) {
        timeline.fromTo(leaf, { rotationY: 0 }, { rotationY: direction === 1 ? -180 : 180 }, 0);
      } else if (direction === 1) {
        // Tek sayfa ileri: sayfa sola doğru kalkar, arkası boş kâğıttır ve dönerken kaybolur.
        timeline
          .fromTo(leaf, { rotationY: 0 }, { rotationY: -180 }, 0)
          .to(leaf, { autoAlpha: 0, duration: MOTION.base, ease: 'power1.in' }, MOTION.slow - MOTION.base);
      } else {
        // Tek sayfa geri: önceki sayfa soldan dönerek yığının üstüne iner.
        timeline
          .fromTo(leaf, { rotationY: -180 }, { rotationY: 0 }, 0)
          .fromTo(leaf, { autoAlpha: 0 }, { autoAlpha: 1, duration: MOTION.base, ease: 'power1.out' }, 0);
      }
      // Yaprak dikleşirken kararır, yatınca açılır.
      timeline.fromTo(
        shades,
        { opacity: 0 },
        {
          opacity: 0.45,
          duration: MOTION.slow / 2,
          yoyo: true,
          repeat: 1,
          ease: 'sine.inOut',
        },
        0,
      );
      turnTimelineRef.current = timeline;
    },
    { scope: rootRef, dependencies: [turn] },
  );

  // Çevirme sürerken başka sayfa istenirse süren çevirme hızlanır.
  useEffect(() => {
    if (turn && turn.to !== targetView) turnTimelineRef.current?.timeScale(TURN_RUSH);
  }, [targetView, turn]);

  // Komşu görünümlerin sayfaları önceden indirilir, çevirirken boş sayfa görünmez.
  useEffect(() => {
    [targetView - 1, targetView + 1, targetView + 2].forEach((index) => {
      const view = views[index];
      if (!view) return;
      viewPages(view).forEach((neighbour) => {
        const image = new Image();
        image.src = getPageImage(edition.id, neighbour, 'full');
      });
    });
  }, [edition.id, targetView, views]);

  // Şerit ve içindekiler, sayfayı değil yalnızca kendilerini kaydırarak aktif öğeyi ortaya alır.
  const activeChapterIndex = useMemo(() => {
    const lastPage = Math.max(...viewPages(views[targetView]));
    return catalog.chapters.reduce((active, chapter, index) => (chapter.page <= lastPage ? index : active), -1);
  }, [catalog.chapters, targetView, views]);

  useEffect(() => {
    const centre = (list: HTMLElement | null, index: number) => {
      const item = list?.children[index];
      if (!list || !(item instanceof HTMLElement)) return;
      list.scrollTo({
        left: item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2,
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
      });
    };
    centre(thumbsRef.current, firstPageOf(views[targetView]) - 1);
    centre(chaptersRef.current, activeChapterIndex);
  }, [activeChapterIndex, prefersReducedMotion, targetView, views]);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    const controls = gsap.utils.toArray<HTMLElement>('[data-reader-control]', rootRef.current);
    if (prefersReducedMotion || !curtainRef.current || !bookRef.current) {
      gsap.to(rootRef.current, {
        opacity: 0,
        duration: MOTION.fast,
        onComplete: onClose,
      });
      return;
    }
    gsap
      .timeline({
        defaults: { ease: MOTION.ease, duration: MOTION.base },
        onComplete: onClose,
      })
      .to(controls, { opacity: 0, duration: MOTION.fast }, 0)
      .to(bookRef.current, { y: RISE_OFFSET, autoAlpha: 0 }, 0)
      .to(curtainRef.current, { scaleY: 0 }, MOTION.base * 0.6);
  }, [onClose, prefersReducedMotion]);

  const goToView = useCallback(
    (index: number) => {
      if (closingRef.current || index < 0 || index > lastView) return;
      onPageChange(firstPageOf(views[index]));
    },
    [lastView, onPageChange, views],
  );

  // Odak açılışta kapatma düğmesine gider, kapanınca okuyucuyu açan öğeye döner.
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (zoomPage !== null) zoomCloseRef.current?.focus({ preventScroll: true });
  }, [zoomPage]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (zoomPage !== null) setZoomPage(null);
        else close();
      } else if (zoomPage !== null) {
        // Büyütülmüş sayfada oklar görseli kaydırır, sayfa çevirmez.
      } else if (event.key === 'ArrowLeft') goToView(targetView - 1);
      else if (event.key === 'ArrowRight') goToView(targetView + 1);
      else if (event.key === 'Home') goToView(0);
      else if (event.key === 'End') goToView(lastView);
      if (event.key === 'Tab') {
        // Odak okuyucunun (büyütülmüşse büyütme katmanının) içinde döner.
        const scope = zoomPage !== null ? rootRef.current?.querySelector('[data-zoom]') : rootRef.current;
        const focusable = Array.from(scope?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []);
        if (focusable.length === 0) return;
        const current = focusable.indexOf(document.activeElement as HTMLElement);
        const next = (current + (event.shiftKey ? -1 : 1) + focusable.length) % focusable.length;
        event.preventDefault();
        focusable[next].focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [close, goToView, lastView, targetView, zoomPage]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    swipe.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };

  // Yatay kaydırma sayfa çevirir; kıpırdamadan sayfaya dokunmak onu büyütür.
  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.abs(dx) > SWIPE_DISTANCE && Math.abs(dx) > Math.abs(dy)) {
      goToView(targetView + (dx < 0 ? 1 : -1));
      return;
    }
    const target = event.target;
    if (Math.hypot(dx, dy) < TAP_DISTANCE && target instanceof HTMLImageElement && target.dataset.page) {
      setZoomPage(Number(target.dataset.page));
    }
  };

  // Ekrandaki iki taraf ve (çevirme sürerken) dönen yaprağın yüzleri.
  const pages = useMemo(() => {
    const shown = views[shownView];
    if (!turn) return { left: shown[0], right: shown[1] ?? null, leaf: null };
    const from = views[turn.from];
    const to = views[turn.to];
    const forward = turn.to > turn.from;
    if (isSpread) {
      return forward
        ? {
            left: from[0],
            right: to[1],
            leaf: { side: 'right', front: from[1], back: to[0] } as const,
          }
        : {
            left: to[0],
            right: from[1],
            leaf: { side: 'left', front: from[0], back: to[1] } as const,
          };
    }
    return forward
      ? {
          left: to[0],
          right: null,
          leaf: { side: 'single', front: from[0], back: null } as const,
        }
      : {
          left: from[0],
          right: null,
          leaf: { side: 'single', front: to[0], back: null } as const,
        };
  }, [isSpread, shownView, turn, views]);

  // Kapak veya arka kapak tek açıkken kitap o sayfayı ortaya alacak kadar kayar.
  const settledView: CatalogView = views[turn ? turn.to : shownView];
  const shift = isSpread ? (settledView[0] === null ? -0.5 : settledView[1] === null ? 0.5 : 0) : 0;
  const currentView = views[targetView];
  const fileSize = formatFileSize(edition.fileSize, i18n.language);

  const bookStyle = slot
    ? ({
        '--slot-width': `${slot.width}px`,
        '--slot-height': `${slot.height}px`,
        '--shift': shift,
      } as CSSProperties)
    : undefined;

  return createPortal(
    <div
      ref={rootRef}
      className={styles.root}
      role="dialog"
      aria-modal="true"
      aria-label={t('reader.label', { title })}
      data-surface="dark"
      data-feed={isFeed || undefined}
    >
      <div ref={curtainRef} className={styles.curtain} />

      <header className={styles.bar} data-reader-control>
        <p className={styles.title}>
          <span className={styles.titleText}>{title}</span>
          {catalog.editions.length > 1 && (
            <span className={styles.edition}>{edition.locale.toLocaleUpperCase(i18n.language)}</span>
          )}
        </p>
        <p className={styles.counter} aria-hidden="true">
          <span className={styles.current}>{viewRange(currentView)}</span>
          <span className={styles.total}>/ {total}</span>
        </p>
        <div className={styles.barActions}>
          <button
            className={styles.tool}
            type="button"
            aria-label={t('reader.zoomIn')}
            onClick={() => setZoomPage(firstPageOf(currentView))}
          >
            <MagnifyingGlassPlusIcon className={styles.downloadIcon} aria-hidden="true" />
          </button>
          <a
            className={`${styles.tool} ${styles.download}`}
            href={edition.file}
            download
            aria-label={t('downloadLabel', { title, size: fileSize })}
          >
            <DownloadSimpleIcon className={styles.downloadIcon} aria-hidden="true" />
            <span className={styles.downloadLabel}>{t('reader.download')}</span>
          </a>
          <button
            ref={closeButtonRef}
            className={styles.close}
            type="button"
            aria-label={t('common:a11y.close')}
            onClick={close}
          >
            <span className={styles.closeMark} aria-hidden="true" />
            <span className={styles.closeLabel}>
              <RollText text={t('common:a11y.close').toLocaleUpperCase(i18n.language)} />
            </span>
          </button>
        </div>
      </header>
      <p className={styles.srOnly} aria-live="polite">
        {t('reader.announce', { range: viewRange(currentView), total })}
      </p>

      {isFeed ? (
        <CatalogFeed
          edition={edition}
          title={title}
          page={page}
          onPageChange={onPageChange}
          onZoom={setZoomPage}
          scrollRef={bookRef}
        />
      ) : (
        <div
          ref={stageRef}
          className={styles.stage}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            swipe.current = null;
          }}
        >
          {slot && (
            <div
              ref={bookRef}
              className={styles.book}
              style={bookStyle}
              data-spread={isSpread || undefined}
              data-animated={motionMode === 'flip' || undefined}
            >
              <PageFace editionId={edition.id} page={pages.left} title={title} className={styles.left} />
              {isSpread && (
                <PageFace editionId={edition.id} page={pages.right} title={title} className={styles.right} />
              )}
              {pages.leaf && (
                <div ref={leafRef} className={styles.leaf} data-side={pages.leaf.side} aria-hidden="true">
                  <div className={styles.leafFront}>
                    <PageFace editionId={edition.id} page={pages.leaf.front} title={title} />
                    <span className={styles.shade} data-shade />
                  </div>
                  <div className={styles.leafBack}>
                    <PageFace editionId={edition.id} page={pages.leaf.back} title={title} />
                    <span className={styles.shade} data-shade />
                  </div>
                </div>
              )}
            </div>
          )}

          <div className={`${styles.arrow} ${styles.previous}`} data-reader-control>
            <GalleryArrow
              direction={-1}
              label={t('reader.previous')}
              onClick={() => goToView(targetView - 1)}
              disabled={targetView === 0}
            />
          </div>
          <div className={`${styles.arrow} ${styles.next}`} data-reader-control>
            <GalleryArrow
              direction={1}
              label={t('reader.next')}
              onClick={() => goToView(targetView + 1)}
              disabled={targetView === lastView}
            />
          </div>
        </div>
      )}

      {/* Telefonda sayfalar alt alta aktığı için içindekiler ve şerit yoktur, ekran sayfalara kalır. */}
      {!isFeed && (
        <footer className={styles.dock} data-reader-control>
          <nav aria-label={t('reader.chapters')}>
            <ol ref={chaptersRef} className={styles.chapters} data-lenis-prevent>
              {catalog.chapters.map((chapter, index) => (
                <li key={chapter.key}>
                  <button
                    className={styles.chapter}
                    type="button"
                    aria-current={index === activeChapterIndex ? 'true' : undefined}
                    onClick={() => onPageChange(chapter.page)}
                  >
                    <span className={styles.chapterPage}>{String(chapter.page).padStart(2, '0')}</span>
                    {t(`chapters.${catalog.id}.${chapter.key}` as 'chapters.corporate.about')}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          {!isFeed && (
            <nav className={styles.thumbsNav} aria-label={t('reader.pages')}>
              <ol ref={thumbsRef} className={styles.thumbs} data-lenis-prevent>
                {edition.pages.map(([width, height], index) => {
                  const thumbPage = index + 1;
                  const isCurrent = viewPages(currentView).includes(thumbPage);
                  return (
                    <li key={thumbPage}>
                      <button
                        className={styles.thumb}
                        type="button"
                        aria-label={t('reader.goToPage', { page: thumbPage })}
                        aria-current={isCurrent ? 'page' : undefined}
                        onClick={() => onPageChange(thumbPage)}
                        style={{ aspectRatio: `${width} / ${height}` }}
                      >
                        <img
                          className={styles.thumbImage}
                          src={getPageImage(edition.id, thumbPage, 'thumb')}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          draggable={false}
                        />
                        <span className={styles.thumbNumber} aria-hidden="true">
                          {thumbPage}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}
        </footer>
      )}

      {zoomPage !== null && (
        <div className={styles.zoom} role="group" aria-label={t('reader.pageAlt', { title, page: zoomPage })} data-zoom>
          <div className={styles.zoomScroll} data-lenis-prevent>
            <img
              className={styles.zoomImage}
              src={getPageImage(edition.id, zoomPage, 'full')}
              alt={t('reader.pageAlt', { title, page: zoomPage })}
              width={edition.pages[zoomPage - 1][0]}
              height={edition.pages[zoomPage - 1][1]}
              style={{ '--zoom-width': `${edition.pages[zoomPage - 1][0]}px` } as CSSProperties}
              draggable={false}
              onClick={() => setZoomPage(null)}
            />
          </div>
          <button ref={zoomCloseRef} className={styles.zoomClose} type="button" onClick={() => setZoomPage(null)}>
            <MagnifyingGlassMinusIcon className={styles.downloadIcon} aria-hidden="true" />
            {t('reader.zoomOut')}
          </button>
        </div>
      )}
    </div>,
    document.body,
  );
}
