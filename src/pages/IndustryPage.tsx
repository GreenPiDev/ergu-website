import '../i18n/industries';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation } from 'react-router';
import { gsap, useGSAP } from '../animations/gsap';
import { revealBatchOnScroll, revealUpOnScroll, revealWordsOnScroll } from '../animations/reveal';
import { IndustryGallery } from '../components/industries/IndustryGallery';
import { IndustryPicture } from '../components/industries/IndustryPicture';
import { useIndustriesText } from '../components/industries/useIndustriesText';
import { PageHero } from '../components/layout/PageHero/PageHero';
import { RollArrow, RollText } from '../components/ui/RollText/RollText';
import { SectionRail } from '../components/ui/SectionRail/SectionRail';
import {
  formatIndustryNumber,
  getIndustryCover,
  getIndustryGallery,
  getIndustryPage,
  getIndustryPosition,
  getNextIndustry,
  INDUSTRIES,
} from '../content/industries';
import { CONTACT_PATH, INDUSTRIES_PATH } from '../content/navigation';
import { useIsMobile, usePrefersReducedMotion } from '../hooks/useDevice';
import { getLocaleFromPathname, localizePath, stripLocale } from '../i18n/locale';
import styles from './IndustryPage.module.css';

// Kapak fotoğrafı bandın içinde bu ölçekten yerine oturur (kaydırmaya bağlı, yalnızca transform).
const COVER_START_SCALE = 1.18;

// Ray sırası, sayfadaki bölüm sırasıyla aynıdır.
const RAIL_KEYS = ['intro', 'approach', 'gallery', 'faq', 'contact'] as const;

/**
 * Sektör sayfası. Bölümler sırayla: koyu zeminde büyük giriş paragrafı ve kaydırdıkça yerine oturan kapak
 * fotoğrafı, numaralı yaklaşım maddeleri, sahadan fotoğraflar, sık sorulan sorular, vurgu renginde iletişime
 * yönlendirme. En altta sıradaki sektörün fotoğraflı bandı vardır. Bölüm rayı konumu gösterir.
 */
export function IndustryPage() {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const locale = getLocaleFromPathname(pathname);
  const text = useIndustriesText();
  const prefersReducedMotion = usePrefersReducedMotion();
  const isMobile = useIsMobile();
  const rootRef = useRef<HTMLDivElement>(null);
  const sequenceRef = useRef<HTMLDivElement>(null);
  const page = getIndustryPage(stripLocale(pathname));

  useGSAP(
    () => {
      if (prefersReducedMotion) return;

      gsap.utils.toArray<HTMLElement>('[data-reveal-words]').forEach(revealWordsOnScroll);
      gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach(revealUpOnScroll);
      revealBatchOnScroll(gsap.utils.toArray<HTMLElement>('[data-reveal-batch]'));

      // Telefonda kaydırmaya bağlı hareket hafifletilir: kapak sabit durur.
      if (isMobile) return;
      gsap.utils.toArray<HTMLElement>('[data-scrub-scale]').forEach((media) => {
        gsap.fromTo(
          media,
          { scale: COVER_START_SCALE },
          {
            scale: 1,
            ease: 'none',
            scrollTrigger: { trigger: media.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
          },
        );
      });
    },
    {
      scope: rootRef,
      dependencies: [i18n.language, prefersReducedMotion, isMobile, page?.id],
      revertOnUpdate: true,
    },
  );

  if (!page) return <Navigate to={localizePath(INDUSTRIES_PATH, locale)} replace />;

  const name = t(page.labelKey);
  const { lead, approach, faq } = text.items[page.id];
  const next = getNextIndustry(page.id);
  const gallery = getIndustryGallery(page.id);
  // İletişim formu bu parametrelerle konuyu "Teklif talebi" seçili, mesajı sektör adıyla dolu açar.
  const contactHref = `${localizePath(CONTACT_PATH, locale)}?${new URLSearchParams({ topic: 'quote', industry: page.id })}`;

  return (
    <>
      <PageHero title={name.toLocaleUpperCase(i18n.language)} />

      <div ref={rootRef}>
        <div ref={sequenceRef}>
          <section className={`${styles.section} ${styles.intro}`} data-surface="dark">
            <div className={styles.introText}>
              <p className={styles.position} data-reveal>
                {t('position', {
                  ns: 'industries',
                  current: formatIndustryNumber(getIndustryPosition(page.id)),
                  total: formatIndustryNumber(INDUSTRIES.length),
                }).toLocaleUpperCase(i18n.language)}
              </p>
              <p className={styles.lead} data-reveal-words>
                {lead}
              </p>
            </div>
            <div className={styles.cover}>
              <div className={styles.coverMedia} data-scrub-scale>
                {/* Sektörün adı hero'da yazdığı için kapak dekoratiftir. */}
                <IndustryPicture
                  image={getIndustryCover(page.id)}
                  sizes="(max-width: 63.99rem) 100vw, 90vw"
                  className={styles.coverPicture}
                  imageClassName={styles.coverImage}
                />
              </div>
            </div>
          </section>

          <section className={`${styles.section} ${styles.approach}`} data-surface="light">
            <div className={styles.approachHead}>
              <p className={styles.eyebrow}>{text.approachLabel.toLocaleUpperCase(i18n.language)}</p>
              <p className={styles.statement} data-reveal-words>
                {approach.paragraph}
              </p>
            </div>
            <ol className={styles.pillars}>
              {approach.items.map((item, index) => (
                <li key={item.title} className={styles.pillar} data-reveal-batch>
                  <span className={styles.pillarNumber} aria-hidden="true">
                    {formatIndustryNumber(index + 1)}
                  </span>
                  <div className={styles.pillarBody}>
                    <h2 className={styles.pillarTitle}>{item.title}</h2>
                    <p className={styles.text}>{item.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className={`${styles.section} ${styles.gallery}`} data-surface="dark">
            <div className={styles.galleryHead}>
              <h2 className={styles.sectionHeading} data-reveal-words>
                {text.galleryHeading}
              </h2>
              <span className={styles.galleryCount} aria-hidden="true">
                {formatIndustryNumber(gallery.length)}
              </span>
            </div>
            <IndustryGallery industryName={name} images={gallery} />
          </section>

          <section className={`${styles.section} ${styles.faq}`} data-surface="light" data-tone="white">
            <h2 className={`${styles.sectionHeading} ${styles.faqHeading}`} data-reveal-words>
              {text.faqHeading}
            </h2>
            <div className={styles.questions}>
              {faq.map((item, index) => (
                <details key={item.question} className={styles.question} data-reveal-batch>
                  <summary className={styles.summary}>
                    <span className={styles.questionNumber} aria-hidden="true">
                      {formatIndustryNumber(index + 1)}
                    </span>
                    <span className={styles.questionText}>{item.question}</span>
                    <span className={styles.toggle} aria-hidden="true" />
                  </summary>
                  <div className={styles.answer}>
                    <p className={styles.text}>{item.answer}</p>
                  </div>
                </details>
              ))}
            </div>
          </section>

          <section className={`${styles.section} ${styles.contact}`} data-surface="light" data-rail-solid>
            <div className={styles.contactText}>
              <h2 className={styles.contactHeading} data-reveal-words>
                {text.contactCta.heading}
              </h2>
              <p className={styles.contactLead} data-reveal>
                {text.contactCta.text}
              </p>
            </div>
            <div data-reveal>
              <Link className={styles.contactLink} to={contactHref}>
                <RollText text={text.contactCta.action.toLocaleUpperCase(i18n.language)} />
                <RollArrow />
              </Link>
            </div>
          </section>
        </div>

        <SectionRail sequenceRef={sequenceRef} items={RAIL_KEYS.map((key) => ({ key, label: text.rail[key] }))} />

        <section className={styles.next} data-surface="dark">
          <div className={styles.nextMedia}>
            <IndustryPicture
              image={getIndustryCover(next.id)}
              sizes="100vw"
              className={styles.nextPicture}
              imageClassName={styles.nextImage}
            />
          </div>
          <div className={styles.nextVeil} aria-hidden="true" />
          <div className={styles.nextContent}>
            <span className={styles.nextLabel}>{text.nextIndustry.toLocaleUpperCase(i18n.language)}</span>
            <Link className={styles.nextLink} to={localizePath(next.path, locale)}>
              {t(next.labelKey)}
            </Link>
          </div>
          <span className={styles.nextArrow} aria-hidden="true" />
        </section>
      </div>
    </>
  );
}
