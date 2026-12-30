import { useEffect, useRef, type CSSProperties, type MutableRefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { useGSAP } from '@gsap/react';
import { gsap } from '../../../animations/gsap';
import { FACILITY_IDS, type FacilityId, facilityColorToken } from '../../../content/facilities';
import { useIsMobile, usePrefersReducedMotion } from '../../../hooks/useDevice';
import styles from './FacilityBar.module.css';

/** Telefondaki bandın hızı (piksel/sn). */
const MARQUEE_SPEED = 38;

interface FacilityBarProps {
  selected: FacilityId | null;
  /** Seçili butona yeniden basınca seçim kalkar (null). */
  onSelect: (facility: FacilityId | null) => void;
  /** Fareyle butonun üstüne gelince lokasyon, ayrılınca null. Yalnızca fare: dokunmada tıklama yeterli. */
  onPreview: (facility: FacilityId | null) => void;
  /** Telefondaki turun o an vurguladığı lokasyon: butonu da aynı renkte yanar. */
  tourFacility: FacilityId | null;
  /** Bant açıkken lokasyonları, bantta görünür ve sağdan girmekte olandan başlayarak sıralayan işlev (tur sırayı buradan alır). */
  rankRef: MutableRefObject<(() => FacilityId[]) | null>;
  /** Butonların kapladığı satır genişliği (px, satırın iç payı dahil): video kartı ilk butona kadar uzanır. Telefon
      bandında ölçülmez, null. */
  onRowWidthChange: (width: number | null) => void;
}

/** Şehir hero'sunun altında, sağa yaslı tek satır lokasyon butonları (Barlow). Dar ekranda satır yatay kayar. */
export function FacilityBar({ selected, onSelect, onPreview, tourFacility, rankRef, onRowWidthChange }: FacilityBarProps) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const reducedMotion = usePrefersReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  // Telefonda butonlar bant gibi sürekli sola akar; hareketi azaltma tercihinde eski kayan satır kalır.
  const isMarquee = isMobile && !reducedMotion;

  // Bant: aynı butonlar iki kez yan yana durur, iz yarı genişliği kadar (xPercent -50) sola kayıp başa sarar, dikiş
  // görünmez. Yalnızca transform. Parmak basılıyken bant durur, bırakınca devam eder.
  useGSAP(
    () => {
      const track = trackRef.current;
      if (!isMarquee || !track) return;
      const tween = gsap.to(track, {
        xPercent: -50,
        duration: track.scrollWidth / 2 / MARQUEE_SPEED,
        ease: 'none',
        repeat: -1,
      });
      const pause = () => tween.pause();
      const resume = () => tween.resume();
      track.addEventListener('pointerdown', pause);
      window.addEventListener('pointerup', resume);
      window.addEventListener('pointercancel', resume);
      return () => {
        track.removeEventListener('pointerdown', pause);
        window.removeEventListener('pointerup', resume);
        window.removeEventListener('pointercancel', resume);
      };
    },
    { scope: trackRef, dependencies: [isMarquee] },
  );

  // Tur sırası bantla eşlenir: bandın %65'ine en yakın buton önce gelir. O nokta bandın sağ yarısıdır, buton yanarken sola
  // kayıp çıkana kadar bir süre görünür kalır. Bantta olmayan (görünmeyen) lokasyonlar sona gider.
  useEffect(() => {
    const track = trackRef.current;
    if (!isMarquee || !track) return;
    rankRef.current = () => {
      const view = track.parentElement?.getBoundingClientRect();
      if (!view) return [...FACILITY_IDS];
      const anchor = view.left + view.width * 0.65;
      const distances = new Map<FacilityId, number>();
      track.querySelectorAll<HTMLElement>('button[data-facility]').forEach((button) => {
        const box = button.getBoundingClientRect();
        // Ekranın içinde tam görünmeyen buton adaydır ama sona kalır.
        const hidden = box.left < view.left || box.right > view.right ? 1e4 : 0;
        const distance = Math.abs(box.left + box.width / 2 - anchor) + hidden;
        const id = button.dataset.facility as FacilityId;
        distances.set(id, Math.min(distances.get(id) ?? Infinity, distance));
      });
      return [...distances.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id);
    };
    return () => {
      rankRef.current = null;
    };
  }, [isMarquee, rankRef]);

  // Satır genişliği butonların kendisinden ölçülür, listenin kutusundan değil: liste kartın bıraktığı yere göre daralıp
  // genişler, butonlar ise yalnızca ekran boyuna, dile ve font yüklenmesine göre değişir. Böylece kart büyüdükçe ölçüm
  // kendini yeniden tetiklemez.
  useEffect(() => {
    const list = listRef.current;
    if (isMarquee || !list) {
      onRowWidthChange(null);
      return;
    }
    const measure = () => {
      const items = list.children;
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const style = getComputedStyle(list);
      const span = last.getBoundingClientRect().right - first.getBoundingClientRect().left;
      onRowWidthChange(Math.ceil(span + parseFloat(style.paddingInlineStart) + parseFloat(style.paddingInlineEnd)));
    };
    const observer = new ResizeObserver(measure);
    Array.from(list.children).forEach((item) => observer.observe(item));
    // İç pay ekran genişliğine göre değişir (dar ekranda kayan satır).
    window.addEventListener('resize', measure);
    measure();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
      onRowWidthChange(null);
    };
  }, [isMarquee, onRowWidthChange]);

  const renderItems = (hidden: boolean) =>
    FACILITY_IDS.map((id) => (
      <li key={id}>
        <button
          type="button"
          className={styles.button}
          // Seçili ve hover çerçevesi perdeyle aynı renkte: lokasyonun token'ı.
          style={{ '--facility-color': `var(${facilityColorToken(id)})` } as CSSProperties}
          aria-pressed={selected === id}
          data-facility={id}
          data-tour={tourFacility === id}
          // Bantın ikinci kopyası yalnızca görsel devamdır: ekran okuyucu ve klavye için tek set yeter.
          tabIndex={hidden ? -1 : undefined}
          onClick={() => onSelect(selected === id ? null : id)}
          onPointerEnter={(event) => event.pointerType === 'mouse' && onPreview(id)}
          onPointerLeave={(event) => event.pointerType === 'mouse' && onPreview(null)}
        >
          {t(`home.facilities.items.${id}`)}
        </button>
      </li>
    ));

  return (
    <div className={styles.root}>
      {isMarquee ? (
        <div className={styles.marquee}>
          <div ref={trackRef} className={styles.track}>
            <ul className={styles.group} role="group" aria-label={t('home.facilities.label')}>
              {renderItems(false)}
            </ul>
            <ul className={styles.group} aria-hidden="true">
              {renderItems(true)}
            </ul>
          </div>
        </div>
      ) : (
        <ul ref={listRef} className={styles.list} role="group" aria-label={t('home.facilities.label')}>
          {renderItems(false)}
        </ul>
      )}
    </div>
  );
}
