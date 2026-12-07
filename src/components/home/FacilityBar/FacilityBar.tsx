import { useRef, type CSSProperties } from 'react';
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
}

/** Şehir hero'sunun altında, sağa yaslı tek satır lokasyon butonları (Barlow). Dar ekranda satır yatay kayar. */
export function FacilityBar({ selected, onSelect, onPreview }: FacilityBarProps) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const reducedMotion = usePrefersReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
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

  const renderItems = (hidden: boolean) =>
    FACILITY_IDS.map((id) => (
      <li key={id}>
        <button
          type="button"
          className={styles.button}
          // Seçili ve hover çerçevesi perdeyle aynı renkte: lokasyonun token'ı.
          style={{ '--facility-color': `var(${facilityColorToken(id)})` } as CSSProperties}
          aria-pressed={selected === id}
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
        <ul className={styles.list} role="group" aria-label={t('home.facilities.label')}>
          {renderItems(false)}
        </ul>
      )}
    </div>
  );
}
