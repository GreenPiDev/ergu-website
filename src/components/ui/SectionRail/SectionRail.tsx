import { type RefObject, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollTrigger, useGSAP } from '../../../animations/gsap';
import { useSmoothScroll } from '../../../hooks/useSmoothScroll';
import styles from './SectionRail.module.css';

// Bir bölüm, üst kenarı ekranın bu yüksekliğine gelince etkin sayılır.
const ACTIVE_LINE_PERCENT = 55;

// Kaydırma durduktan bu kadar sonra ray masaüstünde sağa çekilir.
const IDLE_DELAY_MS = 1200;

function formatNumber(value: number) {
  return String(value).padStart(2, '0');
}

export type SectionRailItem = {
  key: string;
  /** Çevrilmiş kısa bölüm adı. */
  label: string;
};

type SectionRailProps = {
  /** Doğrudan alt öğeleri bölümler olan kapsayıcı. Sıra `items` ile aynı olmalıdır. */
  sequenceRef: RefObject<HTMLElement | null>;
  items: readonly SectionRailItem[];
};

/**
 * Uzun sayfalarda hangi bölümde olunduğunu ve ne kadar kaldığını gösterir, istenen bölüme atlatır.
 * Masaüstünde sağda dikey ray, mobilde ve dikey tablette altta şerittir.
 *
 * Masaüstünde ray vurgu renginde çizilir. Vurgu renkli zeminlerde kaybolacağı için o bölümler
 * `data-rail-solid` taşır. Rayın üstünde düz renkli bir kopyası durur ve yalnızca bu bölümlerle örtüşen kısmı
 * görünecek şekilde kırpılır; renk, bölüm sınırı rayın üstünden geçtikçe satır satır değişir.
 * Ray içeriğin üstüne binmesin diye bölümlerin sağında masaüstünde `--rail-width` kadar yer bırakılır.
 * Masaüstünde ray yalnızca kaydırılırken sağdan gelir, kaydırma durunca kısa süre sonra geri çekilir;
 * fare üstündeyken veya klavye odağı içindeyken açık kalır.
 */
export function SectionRail({ sequenceRef, items }: SectionRailProps) {
  const { t, i18n } = useTranslation();
  const lenisRef = useSmoothScroll();
  const rootRef = useRef<HTMLElement>(null);
  const solidLayerRef = useRef<HTMLDivElement>(null);
  const triggersRef = useRef<ScrollTrigger[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isIdle, setIsIdle] = useState(true);

  // Kaydırma sürdükçe ray açık kalır, son kaydırmadan sonra bekleyip boşta sayılır. Gizleme masaüstüne özeldir (CSS).
  useEffect(() => {
    let timer = 0;
    const onScroll = () => {
      setIsIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIsIdle(true), IDLE_DELAY_MS);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(timer);
    };
  }, []);

  // Hareket içermez, hareket azaltma tercihinde de konum bilgisi çalışır.
  useGSAP(
    () => {
      const sequence = sequenceRef.current;
      const root = rootRef.current;
      const solidLayer = solidLayerRef.current;
      if (!sequence || !root || !solidLayer) return;

      const sections = Array.from(sequence.children);

      const triggers = sections.map((section, index) =>
        ScrollTrigger.create({
          trigger: section,
          start: `top ${ACTIVE_LINE_PERCENT}%`,
          end: 'max',
          onEnter: () => setActiveIndex(index),
          onLeaveBack: () => setActiveIndex(Math.max(index - 1, 0)),
        }),
      );
      triggersRef.current = triggers;

      const visibility = ScrollTrigger.create({
        trigger: sequence,
        start: `top ${ACTIVE_LINE_PERCENT}%`,
        end: `bottom ${ACTIVE_LINE_PERCENT}%`,
        onToggle: (self) => setIsVisible(self.isActive),
      });

      // Düz renkli kopya, rayın doygun bölümlerle örtüşen dikey aralığına kırpılır. Ray yalnızca dikeyde
      // ötelendiği için ekrandaki ölçüler kopyanın kendi koordinatlarıyla aynıdır.
      const solidSections = sections.filter((section) => section.hasAttribute('data-rail-solid'));
      const updateSolidClip = () => {
        const rail = root.getBoundingClientRect();
        let top = Infinity;
        let bottom = -Infinity;
        for (const section of solidSections) {
          const rect = section.getBoundingClientRect();
          if (rect.bottom <= rail.top || rect.top >= rail.bottom) continue;
          top = Math.min(top, rect.top);
          bottom = Math.max(bottom, rect.bottom);
        }

        solidLayer.style.clipPath =
          top === Infinity
            ? 'inset(100% 0 0 0)'
            : `inset(${Math.max(top - rail.top, 0)}px 0 ${Math.max(rail.bottom - bottom, 0)}px 0)`;
      };

      ScrollTrigger.create({
        trigger: sequence,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => root.style.setProperty('--progress', String(self.progress)),
      });

      if (solidSections.length > 0) {
        ScrollTrigger.create({ start: 0, end: 'max', onUpdate: updateSolidClip, onRefresh: updateSolidClip });
      }

      // Yapışık bölümlerin konumu ancak sayfa başından doğru ölçülür, dil değişimi sayfanın ortasında olabilir.
      ScrollTrigger.refresh();
      const scroll = window.scrollY;
      setActiveIndex(Math.max(triggers.findLastIndex((trigger) => scroll >= trigger.start), 0));
      setIsVisible(visibility.isActive);
      updateSolidClip();

      return () => {
        triggersRef.current = [];
      };
    },
    { dependencies: [i18n.language, items.length], revertOnUpdate: true },
  );

  const jumpTo = (index: number) => {
    const trigger = triggersRef.current[index];
    if (!trigger) return;

    const target = trigger.start + (window.innerHeight * ACTIVE_LINE_PERCENT) / 100;
    if (lenisRef.current) lenisRef.current.scrollTo(target, { force: true });
    else window.scrollTo(0, target);
  };

  // Ray iki katman olarak çizilir: etkileşimli vurgu renkli katman ve üstünde kırpılan, düz renkli, etkisiz kopya.
  const renderLayer = (isSolidLayer: boolean) => (
    <>
      <p className={styles.counter} aria-hidden="true">
        {formatNumber(activeIndex + 1)}
        <span className={styles.counterTotal}>/{formatNumber(items.length)}</span>
      </p>

      <div className={styles.rail}>
        <ol className={styles.list}>
          {items.map(({ key, label }, index) => {
            const isActive = index === activeIndex;

            return (
              <li key={key}>
                <button
                  className={`${styles.item} ${isActive ? styles.active : ''} ${index === hoveredIndex ? styles.hovered : ''}`}
                  type="button"
                  aria-label={isSolidLayer ? undefined : label}
                  aria-current={isActive && !isSolidLayer ? 'true' : undefined}
                  tabIndex={isSolidLayer ? -1 : undefined}
                  onClick={isSolidLayer ? undefined : () => jumpTo(index)}
                  onPointerEnter={isSolidLayer ? undefined : () => setHoveredIndex(index)}
                  onPointerLeave={isSolidLayer ? undefined : () => setHoveredIndex(null)}
                >
                  <span className={styles.label} aria-hidden="true">
                    {label}
                  </span>
                  <span className={styles.number} aria-hidden="true">
                    {formatNumber(index + 1)}
                  </span>
                  <span className={styles.tick} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>

        <span className={styles.track} aria-hidden="true">
          <span className={styles.fill} />
        </span>
      </div>
    </>
  );

  return (
    <nav
      ref={rootRef}
      className={`${styles.root} ${isVisible ? styles.visible : ''} ${isIdle ? styles.idle : ''}`}
      aria-label={t('sectionRail.label')}
    >
      <div className={styles.layer}>{renderLayer(false)}</div>
      <div ref={solidLayerRef} className={`${styles.layer} ${styles.solidLayer}`} aria-hidden="true" inert>
        {renderLayer(true)}
      </div>
    </nav>
  );
}
