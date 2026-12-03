import '../i18n/industries';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { gsap, useGSAP } from '../animations/gsap';
import { revealUpOnScroll, revealWordsOnScroll } from '../animations/reveal';
import { PageHero } from '../components/layout/PageHero/PageHero';
import { IndustryStack } from '../components/industries/IndustryStack';
import { useIndustriesText } from '../components/industries/useIndustriesText';
import { formatIndustryNumber, INDUSTRIES } from '../content/industries';
import { INDUSTRIES_NAV } from '../content/navigation';
import { usePrefersReducedMotion } from '../hooks/useDevice';
import styles from './IndustriesPage.module.css';

/** Sektörler: başlıklı hero, kısa giriş ve her sektörü kendi sayfasına bağlayan, üst üste binen paneller. */
export function IndustriesPage() {
  const { t, i18n } = useTranslation();
  const text = useIndustriesText();
  const prefersReducedMotion = usePrefersReducedMotion();
  const introRef = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      if (prefersReducedMotion) return;
      gsap.utils.toArray<HTMLElement>('[data-reveal-words]').forEach(revealWordsOnScroll);
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach(revealUpOnScroll);
    },
    { scope: introRef, dependencies: [i18n.language, prefersReducedMotion], revertOnUpdate: true },
  );

  return (
    <>
      <PageHero title={t(INDUSTRIES_NAV.labelKey).toLocaleUpperCase(i18n.language)} />

      <section ref={introRef} className={styles.intro} data-surface="light" data-tone="white">
        <p className={styles.count} data-reveal>
          <span className={styles.countNumber}>{formatIndustryNumber(INDUSTRIES.length)}</span>
          <span className={styles.countLabel}>
            {text.index.countLabel.toLocaleUpperCase(i18n.language)}
          </span>
        </p>
        <p className={styles.lead} data-reveal-words>
          {text.index.lead}
        </p>
      </section>

      <IndustryStack />
    </>
  );
}
