import { type RefObject, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { type CatalogEdition, getPageImage } from '../../content/catalogs';
import { usePrefersReducedMotion } from '../../hooks/useDevice';
import styles from './CatalogFeed.module.css';

// Açılışta bu kadar sayfa hemen indirilir, gerisi kaydırdıkça (tarayıcının lazy yüklemesiyle) gelir.
const EAGER_PAGES = 2;

type CatalogFeedProps = {
  edition: CatalogEdition;
  title: string;
  /** Adresteki sayfa (1'den başlar). Kaydırmayla değişir; dışarıdan değişirse (içindekiler, klavye) oraya kaydırılır. */
  page: number;
  onPageChange: (page: number) => void;
  onZoom: (page: number) => void;
  /** Kaydırılan kapsayıcı; okuyucunun açılış ve kapanış animasyonu bunu kullanır. */
  scrollRef: RefObject<HTMLDivElement | null>;
};

/**
 * Telefonun okuma düzeni: sayfalar tam genişlikte alt alta akar, parmakla doğal kaydırılır. Ekranın ortasından
 * geçen sayfa güncel sayfadır (sayaç ve içindekiler ona göre güncellenir). Sayfaya dokunmak onu büyütür.
 */
export function CatalogFeed({ edition, title, page, onPageChange, onZoom, scrollRef }: CatalogFeedProps) {
  const { t } = useTranslation('catalog');
  const prefersReducedMotion = usePrefersReducedMotion();
  // Kaydırmanın bildirdiği son sayfa. Adresteki sayfa bundan farklıysa değişiklik dışarıdan gelmiştir.
  const reportedPageRef = useRef<number | null>(null);
  const onPageChangeRef = useRef(onPageChange);

  useEffect(() => {
    onPageChangeRef.current = onPageChange;
  }, [onPageChange]);

  // Ekranın üstten %30'undaki çizgiden geçen sayfa bildirilir (kısa yatay sayfalarda da ilk sayfa doğru sayılır).
  // Son sayfalar o çizgiye çıkamayabilir: en alta gelinince son sayfa bildirilir.
  useEffect(() => {
    const feed = scrollRef.current;
    if (!feed) return;
    const report = (visiblePage: number) => {
      if (visiblePage === reportedPageRef.current) return;
      reportedPageRef.current = visiblePage;
      onPageChangeRef.current(visiblePage);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && entry.target instanceof HTMLElement)
            report(Number(entry.target.dataset.feedPage));
        });
      },
      { root: feed, rootMargin: '-30% 0px -69% 0px' },
    );
    const pages = feed.querySelectorAll('[data-feed-page]');
    pages.forEach((element) => observer.observe(element));
    const handleScroll = () => {
      if (feed.scrollTop > 0 && feed.scrollTop + feed.clientHeight >= feed.scrollHeight - 2) report(pages.length);
    };
    feed.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      observer.disconnect();
      feed.removeEventListener('scroll', handleScroll);
    };
  }, [scrollRef]);

  // İlk açılışta (linkle gelen sayfa) ve içindekiler/klavye ile gidilen sayfada oraya kaydırılır.
  useEffect(() => {
    if (page === reportedPageRef.current) return;
    const isFirst = reportedPageRef.current === null;
    reportedPageRef.current = page;
    const feed = scrollRef.current;
    const target = feed?.querySelector<HTMLElement>(`[data-feed-page="${page}"]`);
    if (!feed || !target) return;
    feed.scrollTo({
      top: target.offsetTop - parseFloat(getComputedStyle(feed).paddingTop),
      behavior: isFirst || prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [page, prefersReducedMotion, scrollRef]);

  return (
    <div ref={scrollRef} className={styles.feed} data-lenis-prevent>
      {edition.pages.map(([width, height], index) => {
        const feedPage = index + 1;
        return (
          <div key={feedPage} className={styles.page} data-feed-page={feedPage}>
            <img
              className={styles.image}
              src={getPageImage(edition.id, feedPage, 'full')}
              alt={t('reader.pageAlt', { title, page: feedPage })}
              width={width}
              height={height}
              loading={index < EAGER_PAGES ? 'eager' : 'lazy'}
              decoding="async"
              draggable={false}
              onClick={() => onZoom(feedPage)}
            />
            <span className={styles.number} aria-hidden="true">
              {feedPage}
            </span>
          </div>
        );
      })}
    </div>
  );
}
