import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HOME_FILM } from '../../../content/film';
import { FilmPlayer } from './FilmPlayer';
import styles from './HomeFilm.module.css';

/** Kart iskelet olarak şehirle birlikte gelir, içi en erken bu kadar sonra dolar (ms): kapak önbellekten anında gelse
    de iskelet bir an görünür, kartın dolduğu fark edilir. */
const FILL_DELAY_MS = 900;

type HomeFilmProps = {
  /** Şehir ekranda ve lokasyon paneli kapalıyken true. */
  visible: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Kartın kapladığı genişlik (px, sağdaki boşluk dahil): lokasyon bandı soldan bu kadar yer bırakır. */
  onReserveChange: (width: number) => void;
};

/**
 * Ana sayfanın sol altında, lokasyon butonlarıyla alttan hizalı video kartı. Kapak yereldir, YouTube yalnızca oynatıcı açılınca
 * yüklenir. Kart küçültülünce yerinde yalnızca "Video" düğmesi kalır. Durum sayfada tutulur, saklanmaz.
 */
export function HomeFilm({ visible, open, onOpenChange, onReserveChange }: HomeFilmProps) {
  const { t } = useTranslation();
  const [delayPassed, setDelayPassed] = useState(false);
  const [posterLoaded, setPosterLoaded] = useState(false);
  const posterRef = useRef<HTMLImageElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const reopenRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLElement>(null);

  // Bandın bıraktığı yer kartın gerçek genişliğinden gelir: ekran boyuna, dile ve küçültülmüş hale göre değişir.
  // Kart gizliyken de yer korunur, lokasyon paneli açılıp kapanırken bant kaymaz.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(([entry]) => {
      const box = entry.borderBoxSize[0];
      onReserveChange(box ? box.inlineSize : root.offsetWidth);
    });
    observer.observe(root);
    return () => {
      observer.disconnect();
      onReserveChange(0);
    };
  }, [onReserveChange]);

  // Çerçeve şehirle birlikte gelir; kapak, oynat işareti ve yazılar kapak inip bekleme dolunca iskeletin yerine solar.
  useEffect(() => {
    if (!visible || delayPassed) return;
    const timer = window.setTimeout(() => setDelayPassed(true), FILL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [visible, delayPassed]);

  // Kapak React bağlanmadan inmişse load olayı kaçar, bu yüzden ayrıca bakılır.
  useEffect(() => {
    if (posterRef.current?.complete) setPosterLoaded(true);
  }, []);

  // Küçültme düğmesi kartla birlikte kalkar, odak yerine gelen düğmeye geçer.
  const collapse = () => {
    setCollapsed(true);
    window.requestAnimationFrame(() => reopenRef.current?.focus({ preventScroll: true }));
  };

  const shown = visible;
  const filled = delayPassed && posterLoaded;

  return (
    <>
      <aside ref={rootRef} className={styles.root} data-shown={shown} inert={!shown} aria-label={t('home.film.label')}>
        {collapsed ? (
          <button ref={reopenRef} className={styles.chip} type="button" onClick={() => onOpenChange(true)}>
            <span className={styles.chipMark} aria-hidden="true" />
            <span className={styles.chipText}>{t('home.film.reopen')}</span>
          </button>
        ) : (
          <div className={styles.card} data-filled={filled}>
            <button className={styles.open} type="button" aria-label={t('home.film.open')} onClick={() => onOpenChange(true)}>
              <span className={styles.media}>
                <span className={styles.shimmer} />
                <picture>
                  <source srcSet={HOME_FILM.poster.avif} type="image/avif" />
                  <img
                    ref={posterRef}
                    className={styles.poster}
                    src={HOME_FILM.poster.webp}
                    width={HOME_FILM.poster.width}
                    height={HOME_FILM.poster.height}
                    alt=""
                    // Sayfa açılır açılmaz iner (küçük dosya): iskelet uzun beklemesin.
                    decoding="async"
                    onLoad={() => setPosterLoaded(true)}
                    // Kapak inmezse kart iskelette kalmaz, oynat işareti ve yazılarla dolar.
                    onError={() => setPosterLoaded(true)}
                  />
                </picture>
                <span className={styles.play} aria-hidden="true">
                  <span className={styles.playMark} />
                </span>
              </span>
              <span className={styles.meta} aria-hidden="true">
                <span className={styles.eyebrow}>{t('home.film.eyebrow')}</span>
                <span className={styles.title}>{t('home.film.title')}</span>
              </span>
            </button>
            <button className={styles.dismiss} type="button" aria-label={t('home.film.minimize')} onClick={collapse}>
              <span className={styles.dismissMark} aria-hidden="true" />
            </button>
          </div>
        )}
      </aside>
      {open && <FilmPlayer onClose={() => onOpenChange(false)} />}
    </>
  );
}
