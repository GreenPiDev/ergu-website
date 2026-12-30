import { useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { gsap, MOTION, useGSAP } from '../../../animations/gsap';
import { getFilmEmbedUrl } from '../../../content/film';
import { usePrefersReducedMotion } from '../../../hooks/useDevice';
import { useScrollLock } from '../../../hooks/useSmoothScroll';
// Kapatma düğmesi Lightbox'ınkiyle aynıdır, stili oradan alınır.
import lightboxStyles from '../../ui/Lightbox/Lightbox.module.css';
import styles from './FilmPlayer.module.css';

const CLOSE_TIME_SCALE = 1.5;

type FilmPlayerProps = {
  onClose: () => void;
};

/**
 * Videoyu tam ekran oynatır. YouTube iframe'i yalnızca burada, ziyaretçi açınca yüklenir. Lightbox gibi `body` altına
 * kurulur ve aynı perde hareketiyle açılır: koyu zemin alttan dolar, oynatıcı üstüne oturur.
 */
export function FilmPlayer({ onClose }: FilmPlayerProps) {
  const { t, i18n } = useTranslation();
  const prefersReducedMotion = usePrefersReducedMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  useScrollLock(true);

  useGSAP(
    () => {
      if (prefersReducedMotion || !curtainRef.current || !frameRef.current || !closeButtonRef.current) return;

      timelineRef.current = gsap
        .timeline({ defaults: { ease: MOTION.ease, duration: MOTION.base } })
        .from(curtainRef.current, { scaleY: 0 }, 0)
        .from(frameRef.current, { y: 48, autoAlpha: 0 }, MOTION.stagger * 2)
        // Gizli öğeye odak verilemediği için yalnızca opaklık değişir.
        .from(closeButtonRef.current, { opacity: 0 }, MOTION.stagger * 2);
    },
    { scope: rootRef },
  );

  const close = useCallback(() => {
    const timeline = timelineRef.current;
    if (!timeline || timeline.progress() === 0) {
      onClose();
      return;
    }

    timeline.eventCallback('onReverseComplete', onClose).timeScale(CLOSE_TIME_SCALE).reverse();
  }, [onClose]);

  // Odak kapatma düğmesiyle açılır, kapanınca açan düğmeye döner.
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    closeButtonRef.current?.focus({ preventScroll: true });

    return () => {
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus({ preventScroll: true });
    };
  }, []);

  // Odak iframe'in içindeyken tuşlar sayfaya gelmez: Esc yalnızca odak dışarıdayken kapatır.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [close]);

  // Tab, oynatıcı ile kapatma düğmesi arasında döner. iframe'den çıkan odak klavye olayı üretmediği için iki uçta
  // görünmez bekçiler vardır: odak birine gelince karşı uca aktarılır.
  const focusFrame = () => iframeRef.current?.focus({ preventScroll: true });
  const focusClose = () => closeButtonRef.current?.focus({ preventScroll: true });

  return createPortal(
    <div ref={rootRef} className={styles.root} role="dialog" aria-modal="true" aria-label={t('home.film.player')}>
      <div ref={curtainRef} className={styles.curtain} />

      <span className={styles.guard} tabIndex={0} onFocus={focusFrame} />

      <button
        ref={closeButtonRef}
        className={`${lightboxStyles.close} ${styles.close}`}
        type="button"
        aria-label={t('a11y.close')}
        onClick={close}
      >
        <span className={lightboxStyles.closeMark} aria-hidden="true" />
      </button>

      {/* Oynatıcının çevresindeki zemine tıklamak kapatır. */}
      <div className={styles.stage} onClick={(event) => event.target === event.currentTarget && close()}>
        <div ref={frameRef} className={styles.frame}>
          <iframe
            ref={iframeRef}
            className={styles.iframe}
            src={getFilmEmbedUrl(i18n.language)}
            title={t('home.film.frameTitle')}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            // YouTube gömülü oynatıcısı kaynak sitenin adresini ister, yoksa video açılmaz.
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      </div>

      <span className={styles.guard} tabIndex={0} onFocus={focusClose} />
    </div>,
    document.body,
  );
}
