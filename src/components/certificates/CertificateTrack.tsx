import type Lenis from 'lenis';
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { gsap, MOTION, ScrollTrigger, useGSAP } from '../../animations/gsap';
import { getPageIntroDelay } from '../../animations/pageIntro';
import { useHasFinePointer, useIsMobile, usePrefersReducedMotion } from '../../hooks/useDevice';
import { useSmoothScroll } from '../../hooks/useSmoothScroll';
import { Lightbox } from '../ui/Lightbox/Lightbox';
import { RollArrow, RollText } from '../ui/RollText/RollText';
import { type Certificate, localizedText } from './certificatesApi';
import styles from './CertificateTrack.module.css';

// Kart sığmazken bilgi sütunu bu adımlarla, bölüm genişliğinin en fazla bu oranına kadar genişler.
const INFO_WIDTH_STEP = 24;
const MAX_INFO_WIDTH_RATIO = 0.45;
// Dik düzende görsel bundan küçük olmaz; ekran bu kadar bile yer bırakmıyorsa bölüm uzar.
const MIN_STACKED_IMAGE_HEIGHT = 160;

// Telefondaki şeritte başlığın tamamı yerine yazılan kısaltma, öncelik sırasıyla: ISO kodu, numaralı başka bir
// standart, bilinen bir belge işareti. Yıl (":2015") alınmaz.
const ISO_PATTERN = /(?<![\p{L}\d])[Iıİi][Ss][Oo]((?:\s*\/\s*[A-Z]+)?)[\s-]*(\d+(?:-\d+)?)/u;
const STANDARD_PATTERN = /(?<![\p{L}\d])(?:OHSAS|TS(?:\s+EN)?|EN|SA)\s*\d+(?:-\d+)?/u;
const MARK_PATTERN = /(?<![\p{L}\d])(?:CE|TSE|HACCP|GMP|ATEX)(?![\p{L}\d])/u;

// Hiçbiri yoksa başlığın ilk iki kelimesi yazılır.
function shortName(name: string): string {
  const iso = ISO_PATTERN.exec(name);
  if (iso) return `ISO${iso[1].replace(/\s/g, '')} ${iso[2]}`;
  const code = STANDARD_PATTERN.exec(name) ?? MARK_PATTERN.exec(name);
  return code ? code[0] : name.trim().split(/\s+/).slice(0, 2).join(' ');
}

type CertificateTrackProps = {
  certificates: Certificate[];
  /** Sabitlenecek kapsayıcı: hero ve bu bölüm birlikte. Kaydırırken hero da yerinde kalır. */
  pinRef: RefObject<HTMLElement | null>;
};

/**
 * Telefonda belgeler alt alta satırlardır (solda belge, sağda bilgileri), sayfa doğal dikey kaydırmayla gezilir.
 * Alttaki soldan dolan şerit, üstündeki sayaç ve belge kısaltmasıyla nerede olunduğunu gösterir.
 *
 * Diğer cihazlarda yatay bir şeritte yan yana kartlar olarak dizilir. Bölüm hero'nun altındaki ekranı doldurur, sayfa
 * dikey kaymaz. Kartlar hero ile ilerleme satırı arasındaki alanı doldurur, metin kartın içinde kaymaz:
 *
 * - Fareli cihazlarda hero ile birlikte sabitlenir; aşağı kaydırma ve trackpad'in sağa hareketi şeridi sağa, yukarı
 *   ve sola hareket sola götürür (Lenis bu sayfada iki yönü de dikey kaydırmaya çevirir, ScrollTrigger şeridi
 *   kaydırmaya bağlar).
 * - Dokunmatik cihazlarda şerit doğal yatay kaydırmayla, kart kart oturarak gezilir.
 */
export function CertificateTrack({ certificates, pinRef }: CertificateTrackProps) {
  const { t, i18n } = useTranslation('certificates');
  const hasFinePointer = useHasFinePointer();
  const isMobile = useIsMobile();
  const prefersReducedMotion = usePrefersReducedMotion();
  const lenisRef = useSmoothScroll();
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLOListElement>(null);
  const progressRef = useRef<HTMLSpanElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  const listFillRef = useRef<HTMLSpanElement>(null);
  const listFillLabelRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<ScrollTrigger | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const isPinned = hasFinePointer && !isMobile;
  const mode = isMobile ? 'list' : isPinned ? 'pinned' : 'native';

  const numberFormat = new Intl.NumberFormat(i18n.language, { minimumIntegerDigits: 2 });
  const items = certificates.map((certificate, index) => {
    const number = numberFormat.format(index + 1);
    const title = localizedText(certificate.title, i18n.language);
    return {
      certificate,
      number,
      name: title || t('untitled', { number }),
      description: localizedText(certificate.description, i18n.language),
    };
  });
  const lastIndex = items.length - 1;

  const showProgress = (progress: number) => {
    gsap.set(progressRef.current, { scaleX: progress });
    setCurrentIndex(Math.round(progress * lastIndex));
  };

  // Listede dolgu soldan kayarak gelir; üstündeki beyaz yazı ters yöne aynı miktarda kayıp yerinde kalır.
  // Bakılan belge, ilk satırın ortasından son satırın ortasına kaydırmayla birlikte inen çizgideki satırdır: ekranın
  // orta kısmındadır, sayfanın başında ilk, sonunda son belgeyi gösterir.
  const showListProgress = (progress: number) => {
    gsap.set(listFillRef.current, { x: 0, xPercent: (progress - 1) * 100 });
    gsap.set(listFillLabelRef.current, { x: 0, xPercent: (1 - progress) * 100 });

    const cards = Array.from(trackRef.current?.querySelectorAll<HTMLElement>('[data-card]') ?? []);
    const center = (card: HTMLElement) => card.offsetTop + card.offsetHeight / 2;
    const first = cards[0];
    const last = cards[cards.length - 1];
    if (!first || !last) return;
    const line = center(first) + (center(last) - center(first)) * progress;
    setCurrentIndex(Math.max(0, cards.findLastIndex((card) => card.offsetTop <= line)));
  };

  // Trackpad'in yatay hareketi de sayfayı kaydırsın. Lenis sağlayıcıda bu bileşenden sonra kurulduğu için bir kare
  // beklenir. Lenis yoksa (azaltılmış hareket) yatay hareket elle dikey kaydırmaya çevrilir; ikisinde de tarayıcının
  // geri/ileri kaydırma hareketi tetiklenmez.
  useEffect(() => {
    if (!isPinned) return;

    // Yalnızca burada ayarlanan örnek geri alınır; Lenis arada yeniden kurulduysa yenisine dokunulmaz.
    let configured: Lenis | null = null;
    const frame = requestAnimationFrame(() => {
      configured = lenisRef.current;
      if (configured) configured.options.gestureOrientation = 'both';
    });
    const handleWheel = (event: WheelEvent) => {
      if (lenisRef.current || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      event.preventDefault();
      window.scrollBy(0, event.deltaX);
    };
    window.addEventListener('wheel', handleWheel, { passive: false });

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('wheel', handleWheel);
      if (configured) configured.options.gestureOrientation = 'vertical';
    };
  }, [isPinned, lenisRef]);

  // Kartlar, hero ile alttaki ilerleme satırı arasındaki alanın yüksekliğini alır, belge görseli de buna uyar. En
  // uzun metin sığmalıdır; bunun için bilgi sütunlarının doğal yükseklikleri ölçülür:
  // - Yan yana düzende sığmazsa bilgi sütunu adım adım genişler, metin daha az satıra iner. Yine sığmazsa kart (ve
  //   bölüm) uzar. En geniş belge ekrana sığmayacaksa kart alanı tam doldurmaz.
  // - Dik düzende (bilgiler görselin altında) görsel, metinden kalan yüksekliği alır.
  // Ekran boyutu, font ve dil değişince yeniden ölçülür. Kart genişliği değişeceği için ScrollTrigger yenilenir.
  useLayoutEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track) return;
    // Listede ölçü gerekmez; şeritten geçildiyse eski ölçüler silinir.
    if (isMobile) {
      track.style.removeProperty('--certificate-info-width');
      track.style.removeProperty('--certificate-stacked-image-height');
      track.style.removeProperty('--certificate-card-height');
      ScrollTrigger.refresh();
      return;
    }

    const px = (value: string) => Number.parseFloat(value) || 0;
    let lastKey: string | null = null;

    const measure = () => {
      const cards = Array.from(track.querySelectorAll<HTMLElement>('[data-card]'));
      const infos = cards
        .map((card) => card.querySelector<HTMLElement>('[data-card-info]'))
        .filter((info): info is HTMLElement => info !== null);
      if (cards.length === 0 || infos.length === 0) return;

      // Kartlara kalan yükseklik: ekrandan hero, bölüm boşlukları ve ilerleme satırı düşülür.
      const sectionStyle = getComputedStyle(section);
      const hero = section.previousElementSibling;
      const available =
        window.innerHeight -
        (hero instanceof HTMLElement ? hero.offsetHeight : 0) -
        px(sectionStyle.paddingTop) -
        px(sectionStyle.paddingBottom) -
        px(sectionStyle.rowGap) -
        (footerRef.current?.offsetHeight ?? 0);

      track.style.removeProperty('--certificate-info-width');
      track.style.removeProperty('--certificate-stacked-image-height');
      track.style.removeProperty('--certificate-card-height');
      const cardStyle = getComputedStyle(cards[0]);
      const padding = px(cardStyle.paddingTop) + px(cardStyle.paddingBottom);
      const isStacked = cardStyle.flexDirection === 'column';

      // Sütun karta yayılmasın diye ölçüm anında kendi içeriği kadar bırakılır.
      const tallestInfo = () => {
        infos.forEach((info) => (isStacked ? (info.style.flex = 'none') : (info.style.alignSelf = 'flex-start')));
        const tallest = Math.max(...infos.map((info) => info.offsetHeight));
        infos.forEach((info) => (isStacked ? (info.style.flex = '') : (info.style.alignSelf = '')));
        return tallest;
      };

      let key: string;
      if (isStacked) {
        const room = available - padding - px(cardStyle.rowGap) - tallestInfo();
        const imageHeight = Math.max(MIN_STACKED_IMAGE_HEIGHT, Math.floor(room));
        track.style.setProperty('--certificate-stacked-image-height', `${imageHeight}px`);
        key = `stacked:${imageHeight}:${cards[0].offsetWidth}`;
      } else {
        let width = infos[0].offsetWidth;
        const maxWidth = Math.max(width, section.clientWidth * MAX_INFO_WIDTH_RATIO);
        let tallest = tallestInfo();
        while (tallest + padding > available && width < maxWidth) {
          width = Math.min(maxWidth, width + INFO_WIDTH_STEP);
          track.style.setProperty('--certificate-info-width', `${width}px`);
          tallest = tallestInfo();
        }
        // En geniş belgenin kartı, kenar boşlukları dışında kalan genişliği geçmeyecek en büyük yükseklik.
        const widestRatio = Math.max(
          ...Array.from(
            track.querySelectorAll('img'),
            (image) => Number(image.getAttribute('width')) / Number(image.getAttribute('height')) || 0,
          ),
        );
        const horizontalSpace =
          section.clientWidth -
          px(getComputedStyle(track).paddingLeft) * 2 -
          px(cardStyle.paddingLeft) -
          px(cardStyle.paddingRight) -
          px(cardStyle.columnGap) -
          width;
        const widthLimit = widestRatio > 0 ? horizontalSpace / widestRatio + padding : available;
        const height = Math.max(Math.ceil(tallest + padding), Math.floor(Math.min(available, widthLimit)));
        track.style.setProperty('--certificate-card-height', `${height}px`);
        key = `row:${height}:${width}`;
      }

      if (key === lastKey) return;
      lastKey = key;
      ScrollTrigger.refresh();
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(section);
    // Pencere kısalınca bölümü kartlar yüksek tutar, boyutu değişmez; bu yüzden pencere ayrıca dinlenir.
    window.addEventListener('resize', measure);
    void document.fonts.ready.then(measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [isMobile, items.length, i18n.language]);

  // Sabitlenen bölüm: dikey kaydırma mesafesi şeridin taşan genişliği kadardır.
  useGSAP(
    () => {
      const section = sectionRef.current;
      const track = trackRef.current;
      const pinTarget = pinRef.current;
      if (!isPinned || !section || !track || !pinTarget) return;

      const distance = () => Math.max(0, track.scrollWidth - section.clientWidth);
      const tween = gsap.to(track, {
        x: () => -distance(),
        ease: 'none',
        scrollTrigger: {
          // Hero ve şerit birlikte ekranı doldurur: sayfa açılır açılmaz ikisi birden sabitlenir. Kaydırma yalnızca
          // şeridi hareket ettirir.
          trigger: pinTarget,
          start: 'top top',
          end: () => `+=${distance()}`,
          pin: pinTarget,
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: (self) => showProgress(self.progress),
        },
      });
      triggerRef.current = tween.scrollTrigger ?? null;

      return () => {
        triggerRef.current = null;
      };
    },
    { scope: sectionRef, dependencies: [isPinned, items.length, i18n.language], revertOnUpdate: true },
  );

  // Listede ilerleme sayfanın en üstünden listenin sonu ekrana gelene kadar dolar. Liste ekrandan çıkarken veya zaten
  // ekrana sığıyorsa gösterge gizlenir.
  useGSAP(
    () => {
      const section = sectionRef.current;
      const footer = footerRef.current;
      if (!isMobile || !section || !footer) return;

      const hide = (isHidden: boolean) => footer.toggleAttribute('data-hidden', isHidden);
      showListProgress(0);
      ScrollTrigger.create({
        trigger: section,
        start: 0,
        end: 'bottom bottom',
        onUpdate: (self) => showListProgress(self.progress),
        onRefresh: (self) => {
          showListProgress(self.progress);
          footer.toggleAttribute('data-static', self.end <= self.start);
        },
      });
      ScrollTrigger.create({
        trigger: section,
        start: 'bottom 60%',
        end: 'max',
        onToggle: (self) => hide(self.isActive),
        onRefresh: (self) => hide(self.isActive),
      });

      return () => {
        footer.removeAttribute('data-hidden');
        footer.removeAttribute('data-static');
      };
    },
    { scope: sectionRef, dependencies: [isMobile, items.length, i18n.language], revertOnUpdate: true },
  );

  // Kartlar perde kalkarken sırayla gelir: şeritte sağdan, listede alttan.
  useGSAP(
    () => {
      if (prefersReducedMotion) return;
      gsap.from('[data-card]', {
        ...(isMobile ? { y: 40 } : { x: 120 }),
        autoAlpha: 0,
        duration: MOTION.slow,
        ease: MOTION.ease,
        stagger: MOTION.stagger * 2,
        delay: getPageIntroDelay(),
      });
    },
    { scope: sectionRef, dependencies: [prefersReducedMotion] },
  );

  // Doğal kaydırmada ilerleme şeridin kendi kaydırmasından okunur.
  const handleNativeScroll = () => {
    const track = trackRef.current;
    const section = sectionRef.current;
    if (isPinned || !track || !section) return;
    const max = track.scrollWidth - track.clientWidth;
    showProgress(max > 0 ? track.scrollLeft / max : 0);
  };

  // Sabitlenmiş şeritte klavyeyle odaklanan kart görünür olsun diye sayfa o kartın konumuna kaydırılır.
  const revealCard = (card: HTMLElement) => {
    const trigger = triggerRef.current;
    const section = sectionRef.current;
    if (!isPinned || !trigger || !section) return;
    const cardEnd = card.offsetLeft + card.offsetWidth;
    const viewStart = -Number(gsap.getProperty(trackRef.current, 'x'));
    const viewEnd = viewStart + section.clientWidth;
    if (card.offsetLeft >= viewStart && cardEnd <= viewEnd) return;
    const offset = Math.min(Math.max(0, card.offsetLeft - section.clientWidth * 0.1), trigger.end - trigger.start);
    const target = trigger.start + offset;
    if (lenisRef.current) lenisRef.current.scrollTo(target, { duration: MOTION.slow });
    else window.scrollTo({ top: target });
  };

  const opened = openIndex === null ? null : items[openIndex];
  const counter = (
    <span className={styles.counter}>
      <span className={styles.current}>{items[currentIndex]?.number}</span>
      <span className={styles.total}>/{numberFormat.format(items.length)}</span>
    </span>
  );
  // Listedeki şeritte aynı içerik iki katmandır: zeminde koyu, dolgunun üstünde beyaz.
  const listLabel = (
    <>
      {counter}
      <span className={styles.listName}>{shortName(items[currentIndex]?.name ?? '')}</span>
    </>
  );

  return (
    <section
      ref={sectionRef}
      className={styles.section}
      data-surface="light"
      data-mode={mode}
      aria-label={t('listLabel')}
    >
      <ol ref={trackRef} className={styles.track} onScroll={handleNativeScroll}>
        {items.map(({ certificate, number, name, description }, index) => (
          <li
            key={certificate.id}
            className={styles.card}
            data-card
            onFocus={(event) => revealCard(event.currentTarget)}
          >
            <div className={styles.media} data-card-media>
              <img
                className={styles.image}
                src={certificate.thumbUrl}
                width={certificate.width}
                height={certificate.height}
                alt=""
                loading={index < 4 ? 'eager' : 'lazy'}
                decoding="async"
              />
            </div>
            <div className={styles.info} data-card-info>
              <span className={styles.number} aria-hidden="true">
                {number}
              </span>
              <div className={styles.copy}>
                <h2 className={styles.title}>{name}</h2>
                {description && <p className={styles.description}>{description}</p>}
              </div>
              <button
                className={styles.open}
                type="button"
                aria-label={t('viewLabel', { name })}
                onClick={() => setOpenIndex(index)}
              >
                <RollText text={t('view').toLocaleUpperCase(i18n.language)} />
                <RollArrow />
              </button>
            </div>
            <span className={styles.line} aria-hidden="true" />
          </li>
        ))}
      </ol>

      {isMobile ? (
        <div ref={footerRef} className={styles.listBar} aria-hidden="true">
          <span className={styles.listLabel}>{listLabel}</span>
          <span ref={listFillRef} className={styles.listFill}>
            <span ref={listFillLabelRef} className={styles.listLabel}>
              {listLabel}
            </span>
          </span>
        </div>
      ) : (
        <div ref={footerRef} className={styles.footer} aria-hidden="true">
          {counter}
          <span className={styles.bar}>
            <span ref={progressRef} className={styles.progress} />
          </span>
        </div>
      )}

      {opened && <Lightbox src={opened.certificate.url} alt={opened.name} onClose={() => setOpenIndex(null)} />}
    </section>
  );
}
