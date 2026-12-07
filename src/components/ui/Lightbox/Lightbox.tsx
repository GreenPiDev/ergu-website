import { type MouseEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { gsap, MOTION, useGSAP } from '../../../animations/gsap';
import { usePrefersReducedMotion } from '../../../hooks/useDevice';
import { useScrollLock } from '../../../hooks/useSmoothScroll';
import styles from './Lightbox.module.css';

const CLOSE_TIME_SCALE = 1.5;

// Fotoğraf değişirken eskisi gidilen yönün tersine kayıp kaybolur, yenisi gidilen yönden gelir.
const SWAP_OFFSET_PX = 48;

type LightboxProps = {
  src: string;
  alt: string;
  onClose: () => void;
  /** Küçük yazılı belgeler ekrana sığdırılmaz, gerçek boyutunda açılır ve kaydırılır. */
  isDocument?: boolean;
  /** Görselin altında gösterilen bilgi (ör. proje adı ve kapsamı). */
  caption?: ReactNode;
  /** Verilirse görselin altında önceki/sonraki düğmeleri çıkar, sol/sağ ok tuşları da aynı işi yapar. */
  onPrevious?: () => void;
  onNext?: () => void;
  /** Düğmelerin yeri: `below` alt yazının altı, `sides` geniş ekranda görselin iki yanı (dar ekranda altta kalır). */
  navPlacement?: 'below' | 'sides';
};

/**
 * Görseli tam ekran gösterir. Yapışık bölümlerdeki transform'lardan etkilenmemesi için `body` altına kurulur.
 * Yerel `dialog` kullanılmaz, üst katmana çıkıp özel imlecin altında kalırdı.
 */
export function Lightbox({ src, alt, onClose, isDocument = false, caption, onPrevious, onNext, navPlacement = 'below' }: LightboxProps) {
  const { t } = useTranslation();
  const prefersReducedMotion = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const captionRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const hasNavigation = Boolean(onPrevious && onNext);
  // Ekrandaki görsel; yeni görsel inip eskisi çıkana kadar eskisi kalır.
  const [shownSrc, setShownSrc] = useState(src);
  // 1: sonraki (sağdan gelir), -1: önceki (soldan gelir).
  const directionRef = useRef(1);
  const isSwappingRef = useRef(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  useScrollLock(true);

  // Perde hareketi burada da tekrar eder: siyah zemin alttan dolar, görsel üstüne oturur.
  useGSAP(
    () => {
      if (prefersReducedMotion || !curtainRef.current || !imageRef.current || !closeButtonRef.current) return;

      timelineRef.current = gsap
        .timeline({ defaults: { ease: MOTION.ease, duration: MOTION.base } })
        .from(curtainRef.current, { scaleY: 0 }, 0)
        .from(imageRef.current, { y: 48, autoAlpha: 0 }, MOTION.stagger * 2)
        // Gizli öğeye odak verilemediği için yalnızca opaklık değişir.
        .from(closeButtonRef.current, { opacity: 0 }, MOTION.stagger * 2);
      if (captionRef.current) {
        timelineRef.current.from(captionRef.current, { y: 24, autoAlpha: 0 }, MOTION.stagger * 4);
      }
      if (navRef.current) {
        timelineRef.current.from(navRef.current.querySelectorAll('button'), { opacity: 0 }, MOTION.stagger * 4);
      }
    },
    { scope: rootRef },
  );

  // Yeni görsel önceden indirilir; eski görselin çıkışı ve indirme bitince görsel değişir.
  useEffect(() => {
    if (src === shownSrc) return;
    const imageElement = imageRef.current;
    const preload = new Image();
    preload.src = src;
    const loaded = preload.decode().catch(() => undefined);
    let isCancelled = false;

    const leave =
      prefersReducedMotion || !imageElement
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            gsap.killTweensOf(imageElement);
            gsap.to(imageElement, {
              x: -directionRef.current * SWAP_OFFSET_PX,
              autoAlpha: 0,
              duration: MOTION.fast,
              ease: 'power2.in',
              onComplete: resolve,
              onInterrupt: resolve,
            });
          });

    void Promise.all([leave, loaded]).then(() => {
      if (isCancelled) return;
      isSwappingRef.current = true;
      setShownSrc(src);
    });

    return () => {
      isCancelled = true;
    };
  }, [src, shownSrc, prefersReducedMotion]);

  // Yeni görsel ekrana yazıldığı anda gidilen yönden gelir.
  useLayoutEffect(() => {
    const imageElement = imageRef.current;
    if (!isSwappingRef.current || !imageElement) return;
    isSwappingRef.current = false;
    if (prefersReducedMotion) return;

    gsap.fromTo(
      imageElement,
      { x: directionRef.current * SWAP_OFFSET_PX, autoAlpha: 0 },
      { x: 0, autoAlpha: 1, duration: MOTION.base, ease: MOTION.ease },
    );
  }, [shownSrc, prefersReducedMotion]);

  const showPrevious = useCallback(() => {
    directionRef.current = -1;
    onPrevious?.();
  }, [onPrevious]);

  const showNext = useCallback(() => {
    directionRef.current = 1;
    onNext?.();
  }, [onNext]);

  const close = useCallback(() => {
    const timeline = timelineRef.current;
    if (!timeline || timeline.progress() === 0) {
      onClose();
      return;
    }

    timeline.eventCallback('onReverseComplete', onClose).timeScale(CLOSE_TIME_SCALE).reverse();
  }, [onClose]);

  // Odak kapatma düğmesiyle açılır; Tab yalnızca pencerenin düğmeleri arasında döner.
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    closeButtonRef.current?.focus({ preventScroll: true });

    return () => {
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowLeft' && onPrevious) showPrevious();
      if (event.key === 'ArrowRight' && onNext) showNext();
      if (event.key !== 'Tab') return;

      event.preventDefault();
      const buttons = Array.from(rootRef.current?.querySelectorAll('button') ?? []);
      if (buttons.length === 0) return;
      const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
      const step = event.shiftKey ? -1 : 1;
      buttons[(current + step + buttons.length) % buttons.length].focus({ preventScroll: true });
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [close, onPrevious, onNext, showPrevious, showNext]);

  // Görsele, alt yazıya ve gezinme düğmelerine tıklamak kapatmaz, çevresindeki zemine tıklamak kapatır.
  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target === imageRef.current) return;
    if (target instanceof Node && captionRef.current?.contains(target)) return;
    if (target instanceof Node && navRef.current?.contains(target)) return;
    close();
  };

  const image = (
    <img ref={imageRef} className={`${styles.image} ${isDocument ? styles.documentImage : ''}`} src={shownSrc} alt={alt} />
  );

  return createPortal(
    <div ref={rootRef} className={styles.root} role="dialog" aria-modal="true" aria-label={alt}>
      <div ref={curtainRef} className={styles.curtain} />

      <div
        className={`${styles.stage} ${isDocument ? styles.documentStage : ''}`}
        onClick={handleBackdropClick}
        data-nav={hasNavigation ? navPlacement : undefined}
        data-lenis-prevent={isDocument ? true : undefined}
      >
        {caption || hasNavigation ? (
          <figure className={styles.figure}>
            {image}
            {caption && (
              <figcaption ref={captionRef} className={styles.caption}>
                {caption}
              </figcaption>
            )}
            {hasNavigation && (
              <div ref={navRef} className={styles.nav}>
                <button
                  className={`${styles.navButton} ${styles.previous}`}
                  type="button"
                  aria-label={t('a11y.previousPhoto')}
                  onClick={showPrevious}
                >
                  <span className={styles.navMark} aria-hidden="true" />
                </button>
                <button
                  className={`${styles.navButton} ${styles.next}`}
                  type="button"
                  aria-label={t('a11y.nextPhoto')}
                  onClick={showNext}
                >
                  <span className={styles.navMark} aria-hidden="true" />
                </button>
              </div>
            )}
          </figure>
        ) : (
          image
        )}
      </div>

      <button ref={closeButtonRef} className={styles.close} type="button" aria-label={t('a11y.close')} onClick={close}>
        <span className={styles.closeMark} aria-hidden="true" />
      </button>
    </div>,
    document.body,
  );
}
