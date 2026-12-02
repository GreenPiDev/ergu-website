import '../i18n/catalog';
import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router';
import { sendStat } from '../analytics/stats';
import { gsap, MOTION, useGSAP } from '../animations/gsap';
import { getPageIntroDelay } from '../animations/pageIntro';
import { usePageRevealHold } from '../animations/pageReveal';
import { CatalogCard } from '../components/catalog/CatalogCard';
import { CatalogReader } from '../components/catalog/CatalogReader';
import { PageHero } from '../components/layout/PageHero/PageHero';
import { type Catalog, CATALOGS, type CatalogId, getEdition } from '../content/catalogs';
import { usePrefersReducedMotion } from '../hooks/useDevice';
import styles from './CatalogPage.module.css';

// Geniş ekranda kapaklar aynı yükseklikte durur; yükseklik en yatay kapağın sütuna sığmasına göre seçilir.
const MAX_COVER_RATIO = Math.max(
  ...CATALOGS.map(({ editions }) => {
    const [width, height] = editions[0].pages[0];
    return width / height;
  }),
);

// Kapaklar inene kadar sayfa geçişi perdesi bekler; yavaş bağlantıda sayfa perdede kalmasın diye sınırlıdır.
const COVER_HOLD_MS = 2500;

// Okuyucunun durumu adreste tutulur, sayfa linkle paylaşılabilir: ?catalog=corporate&lang=en&page=18
const PARAM_CATALOG = 'catalog';
const PARAM_LANGUAGE = 'lang';
const PARAM_PAGE = 'page';

type ReaderState = { catalog: Catalog; locale: string; page: number };

function readReaderState(params: URLSearchParams, siteLocale: string): ReaderState | null {
  const catalog = CATALOGS.find((item) => item.slug === params.get(PARAM_CATALOG));
  if (!catalog) return null;
  const edition = getEdition(catalog, params.get(PARAM_LANGUAGE) ?? siteLocale);
  const page = Math.min(edition.pages.length, Math.max(1, Math.trunc(Number(params.get(PARAM_PAGE))) || 1));
  return { catalog, locale: edition.locale, page };
}

/**
 * E-katalog: kataloglar masada duran basılı kataloglar gibi görünür. "Oku" tam ekran okuyucuyu açar (sayfalar kitap
 * gibi çevrilir), "İndir" PDF'i indirir. Kataloglar ve sayfa görselleri `src/content/catalogs.ts` içindedir.
 */
export function CatalogPage() {
  const { t, i18n } = useTranslation();
  const prefersReducedMotion = usePrefersReducedMotion();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const sectionRef = useRef<HTMLElement>(null);
  // Okuyucu bu sayfada açıldıysa kapatmak geri gider; linkle doğrudan açıldıysa adres temizlenir.
  const openedHereRef = useRef(false);

  const [settledCovers, setSettledCovers] = useState<ReadonlySet<CatalogId>>(new Set());
  usePageRevealHold(settledCovers.size >= CATALOGS.length, COVER_HOLD_MS);

  const reader = readReaderState(params, i18n.language);

  // Okuyucuda hangi katalog açıldıysa sayılır; dil veya sayfa değişimi yeniden saymaz.
  const openedSlug = reader?.catalog.slug;
  useEffect(() => {
    if (openedSlug) sendStat({ type: 'catalog', id: openedSlug });
  }, [openedSlug]);

  const settleCover = useCallback((id: CatalogId) => {
    setSettledCovers((current) => (current.has(id) ? current : new Set(current).add(id)));
  }, []);

  const openReader = (catalog: Catalog, locale: string) => {
    openedHereRef.current = true;
    setParams(
      { [PARAM_CATALOG]: catalog.slug, [PARAM_LANGUAGE]: locale, [PARAM_PAGE]: '1' },
      { preventScrollReset: true },
    );
  };

  const changePage = useCallback(
    (page: number) => {
      setParams(
        (current) => {
          current.set(PARAM_PAGE, String(page));
          return current;
        },
        { replace: true, preventScrollReset: true },
      );
    },
    [setParams],
  );

  const closeReader = useCallback(() => {
    if (openedHereRef.current) {
      openedHereRef.current = false;
      navigate(-1);
    } else {
      setParams({}, { replace: true, preventScrollReset: true });
    }
  }, [navigate, setParams]);

  // Kataloglar perde kalkarken sırayla masaya iner.
  useGSAP(
    () => {
      if (prefersReducedMotion) return;
      gsap.from('[data-catalog-card]', {
        y: 64,
        autoAlpha: 0,
        duration: MOTION.slow,
        ease: MOTION.ease,
        stagger: MOTION.stagger * 3,
        delay: getPageIntroDelay(),
      });
    },
    { scope: sectionRef, dependencies: [prefersReducedMotion] },
  );

  return (
    <>
      <PageHero title={t('nav.main.eCatalog').toLocaleUpperCase(i18n.language)} />
      <section ref={sectionRef} className={styles.shelf} data-surface="light">
        <div className={styles.desk} style={{ '--max-cover-ratio': MAX_COVER_RATIO } as CSSProperties}>
          {CATALOGS.map((catalog, index) => {
            // Sitenin dilindeki baskı; o dilde baskısı olmayan katalog kendi dilinde görünür.
            const edition = getEdition(catalog, i18n.language);
            return (
              <CatalogCard
                key={catalog.id}
                catalog={catalog}
                edition={edition}
                number={index + 1}
                onRead={() => openReader(catalog, edition.locale)}
                onCoverSettled={settleCover}
              />
            );
          })}
        </div>
      </section>

      {reader && (
        <CatalogReader
          key={`${reader.catalog.id}-${reader.locale}`}
          catalog={reader.catalog}
          edition={getEdition(reader.catalog, reader.locale)}
          page={reader.page}
          onPageChange={changePage}
          onClose={closeReader}
        />
      )}
    </>
  );
}
