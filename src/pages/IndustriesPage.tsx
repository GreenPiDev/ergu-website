import '../i18n/industries';
import { useRef } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { gsap, useGSAP } from '../animations/gsap';
import { revealWordsOnScroll } from '../animations/reveal';
import { PageHero } from '../components/layout/PageHero/PageHero';
import { IndustryMosaic } from '../components/industries/IndustryMosaic';
import { useIndustriesText } from '../components/industries/useIndustriesText';
import { ListProgressBar } from '../components/ui/ListProgressBar/ListProgressBar';
import { INDUSTRIES } from '../content/industries';
import { INDUSTRIES_NAV } from '../content/navigation';
import { useIsMobile, usePrefersReducedMotion } from '../hooks/useDevice';
import styles from './IndustriesPage.module.css';

/** Sektörler: başlıklı hero, kısa giriş ve her sektörü kendi sayfasına bağlayan, farklı boylarda kartlardan oluşan mozaik. */
export function IndustriesPage() {
  const { t, i18n } = useTranslation();
  const text = useIndustriesText();
  const prefersReducedMotion = usePrefersReducedMotion();
  const isMobile = useIsMobile();
  const numberFormat = new Intl.NumberFormat(i18n.language, { minimumIntegerDigits: 2 });
  const introRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion) return;
      gsap.utils.toArray<HTMLElement>('[data-reveal-words]').forEach(revealWordsOnScroll);
    },
    {
      scope: introRef,
      dependencies: [i18n.language, prefersReducedMotion],
      revertOnUpdate: true,
    },
  );

  return (
    <>
      <PageHero title={t(INDUSTRIES_NAV.labelKey).toLocaleUpperCase(i18n.language)} />

      {/* Giriş ve mozaik tek kâğıt zemini paylaşır: ızgara giriş metninden kartların arasına kesintisiz akar. */}
      <div className={styles.backdrop} data-backdrop="light" data-tone="white">
        <section ref={introRef} className={styles.intro} data-surface="light" data-tone="white">
          <p className={styles.lead} data-reveal-words>
            {/* Metindeki `<br/>`'ler geniş ekranda satır sonlarını sabitler, dar ekranda gizlenir ve metin kendiliğinden akar. */}
            <Trans
              ns="industries"
              defaults={text.index.lead}
              components={{ br: <br className={styles.lineBreak} /> }}
            />
          </p>
        </section>

        <IndustryMosaic />

        {/* Telefonda tek sütunlu mozaiğin ilerleme şeridi. Mozaiğin içine konmaz: oradaki `container-type` sabit
            konumlu şeridi ekrana değil bölüme bağlardı. Kapsayıcı mozaikle bittiği için şerit de onunla biter. */}
        {isMobile && (
          <ListProgressBar
            itemSelector="[data-card]"
            items={INDUSTRIES.map((industry, index) => ({
              number: numberFormat.format(index + 1),
              label: t(industry.labelKey),
            }))}
            total={numberFormat.format(INDUSTRIES.length)}
            refreshKey={i18n.language}
          />
        )}
      </div>
    </>
  );
}
