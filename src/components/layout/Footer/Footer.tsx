import { type ReactNode, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { gsap, MOTION, ScrollTrigger, useGSAP } from '../../../animations/gsap';
import { getPageIntroDelay } from '../../../animations/pageIntro';
import { whenPageRevealReady } from '../../../animations/pageReveal';
import { COMPANY, toEmailHref, toPhoneHref } from '../../../content/company';
import { SITE_CREDIT } from '../../../content/credit';
import { usePrefersReducedMotion } from '../../../hooks/useDevice';
import { stripLocale } from '../../../i18n/locale';
import { type ContactCardKind, ContactCardIcon } from '../../contact/ContactCardIcon';
import { RollArrow, RollText } from '../../ui/RollText/RollText';
import styles from './Footer.module.css';
import { PowerLine, type PowerLineHandle, type SurgeTiming } from './PowerLine';

// Enerjilenmeden önce öğelerin soluk hali.
const DIM_OPACITY = 0.18;
// Darbe dalgasının yarı genişliği (px): öğe, dalganın ön kenarı ona değince yanar, arka kenarı geçince söner.
const SURGE_REACH = 60;
// Küçük öğeler (terminaller) en az bu kadar turuncu kalır (sn), yanıp sönme gibi görünmesin diye.
const CHARGE_MIN_HOLD = 0.5;

/**
 * Öğenin görünen içeriğinin yatay sınırları (footer'ın soluna göre). Izgara hücresine yayılan kapsayıcı değil,
 * içindeki öğeler ölçülür; ör. imza sütun boyunca uzar ama yazısı kısadır.
 */
function getContentSpan(item: HTMLElement, rootLeft: number) {
  const rects = Array.from(item.children, (child) => child.getBoundingClientRect());
  if (rects.length === 0) rects.push(item.getBoundingClientRect());
  return {
    left: Math.min(...rects.map((rect) => rect.left)) - rootLeft,
    right: Math.max(...rects.map((rect) => rect.right)) - rootLeft,
  };
}
// Telif yılı. Site açıkken yıl değişmesi önemsizdir, açılışta bir kez hesaplanır.
const YEAR = new Date().getFullYear();

type ContactLink = {
  kind: ContactCardKind;
  href: string;
  /** Hover'da terminalin yanında beliren değer (numara, adres...). */
  value: string;
  label: string;
  isExternal?: boolean;
};

/**
 * İletişim terminali: ince halka içinde ikon, hattın üstündeki bir bağlantı noktası gibi. Hover'da halkanın
 * içi merkezden vurgu rengiyle dolar, ikon koyulaşır; diğer terminaller söner, yanında tuttuğu değer belirir.
 */
function TerminalLink({ kind, href, value, label, isExternal }: ContactLink) {
  return (
    <a
      className={styles.terminal}
      href={href}
      aria-label={label}
      title={label}
      {...(isExternal ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      <span className={styles.terminalFill} aria-hidden="true" />
      <span className={styles.terminalCharge} aria-hidden="true" />
      <ContactCardIcon kind={kind} weight="regular" className={styles.terminalIcon} />
      <ContactCardIcon kind={kind} weight="regular" className={styles.terminalIconCharged} />
      <ContactCardIcon kind={kind} weight="regular" className={styles.terminalIconActive} />
      {/* Ekran okuyucu değeri bağlantının adından duyar. */}
      <span className={styles.terminalValue} aria-hidden="true">
        {value}
      </span>
    </a>
  );
}

/**
 * Darbe geçerken yerinde turuncuya dönen içerik: üstünde turuncu bir kopyası durur, öğe `data-charged`
 * taşıyınca kopya belirir, asıl içerik söner. Ortadaki terminallerle aynı geçiş.
 */
function Chargeable({ children }: { children: ReactNode }) {
  return (
    <span className={styles.charge}>
      <span className={styles.chargeBase}>{children}</span>
      <span className={styles.chargeCopy} aria-hidden="true">
        {children}
      </span>
    </span>
  );
}

/** Siteyi yapan ajansın imzası: ad ve dış bağlantı oku. */
function Credit() {
  const { t, i18n } = useTranslation();

  return (
    <a
      className={styles.credit}
      href={SITE_CREDIT.url}
      target="_blank"
      rel="noopener noreferrer"
      title={t('footer.creditTitle', { name: SITE_CREDIT.name })}
      data-energize=""
    >
      <Chargeable>
        <RollText text={SITE_CREDIT.name.toLocaleUpperCase(i18n.language)} />
        <RollArrow />
      </Chargeable>
    </a>
  );
}

/**
 * Ana sayfa dışındaki sayfaların ince footer'ı. Üst kenarı canlı bir elektrik hattıdır: footer ilk göründüğünde
 * hattan soldan sağa bir enerji darbesi geçer, geçtiği öğeler sırayla yanar. Darbe sağdan çıkınca yenisi soldan gelir.
 */
export function Footer() {
  const { t, i18n } = useTranslation();
  const route = stripLocale(useLocation().pathname);
  const prefersReducedMotion = usePrefersReducedMotion();
  const rootRef = useRef<HTMLElement>(null);
  const lineRef = useRef<PowerLineHandle>(null);
  const chargeCallsRef = useRef<gsap.core.Tween[]>([]);

  const clearCharges = () => {
    chargeCallsRef.current.forEach((call) => call.kill());
    chargeCallsRef.current = [];
    rootRef.current?.querySelectorAll('[data-charged]').forEach((item) => item.removeAttribute('data-charged'));
  };

  // Darbe bir öğenin ortasına varınca öğe turuncuya döner, kısa süre sonra beyaza geri gelir.
  const handleSurge = ({ duration, speed, startX }: SurgeTiming) => {
    const root = rootRef.current;
    if (!root || duration === 0) return;
    chargeCallsRef.current = chargeCallsRef.current.filter((call) => call.isActive() || call.progress() < 1);
    const rootLeft = root.getBoundingClientRect().left;
    root.querySelectorAll<HTMLElement>('[data-energize]').forEach((item) => {
      const { left, right } = getContentSpan(item, rootLeft);
      const chargeAt = Math.max((left - SURGE_REACH - startX) / speed, 0);
      const releaseAt = Math.max((right + SURGE_REACH - startX) / speed, chargeAt + CHARGE_MIN_HOLD);
      chargeCallsRef.current.push(
        gsap.delayedCall(chargeAt, () => item.setAttribute('data-charged', '')),
        gsap.delayedCall(releaseAt, () => item.removeAttribute('data-charged')),
      );
    });
  };
  const [phone] = COMPANY.phones;
  const [email] = COMPANY.emails;
  const contactLinks: ContactLink[] = [
    {
      kind: 'phone',
      href: toPhoneHref(phone),
      value: phone,
      label: t('footer.linkLabel', { label: t('company.labels.phone'), value: phone }),
    },
    {
      kind: 'email',
      href: toEmailHref(email),
      value: email,
      label: t('footer.linkLabel', { label: t('company.labels.email'), value: email }),
    },
    {
      kind: 'linkedin',
      href: COMPANY.social.linkedin,
      value: t('company.labels.linkedin'),
      label: t('company.labels.linkedin'),
      isExternal: true,
    },
  ];

  // Her sayfada footer'a ilk gelinişte hat yeniden enerjilenir.
  useGSAP(
    () => {
      const root = rootRef.current;
      if (!root) return;
      const items = gsap.utils.toArray<HTMLElement>('[data-energize]', root);
      if (prefersReducedMotion) {
        gsap.set(items, { clearProps: 'opacity' });
        return;
      }

      gsap.set(items, { opacity: DIM_OPACITY });
      let trigger: ScrollTrigger | undefined;
      let delayedCall: gsap.core.Tween | undefined;

      const energize = () => {
        const { duration, speed, startX } = lineRef.current?.surge() ?? { duration: 0, speed: 1, startX: 0 };
        const rootLeft = root.getBoundingClientRect().left;
        // Her öğe, ilk darbe görünen içeriğine değdiğinde belirir.
        items.forEach((item) => {
          const { left } = getContentSpan(item, rootLeft);
          const delay = duration === 0 ? 0 : Math.max((left - SURGE_REACH - startX) / speed, 0);
          gsap.to(item, { opacity: 1, duration: MOTION.base, delay, ease: 'power2.out', overwrite: true });
        });
      };

      const cancelReady = whenPageRevealReady(() => {
        delayedCall = gsap.delayedCall(getPageIntroDelay(), () => {
          trigger = ScrollTrigger.create({ trigger: root, start: 'top 95%', once: true, onEnter: energize });
        });
      });

      return () => {
        clearCharges();
        cancelReady();
        delayedCall?.kill();
        trigger?.kill();
        gsap.killTweensOf(items);
      };
    },
    { scope: rootRef, dependencies: [route, prefersReducedMotion], revertOnUpdate: true },
  );

  return (
    <footer ref={rootRef} className={styles.root} data-surface="dark">
      <PowerLine ref={lineRef} areaRef={rootRef} isStatic={prefersReducedMotion} onSurge={handleSurge} />
      <div className={styles.row}>
        <p className={styles.brand} data-energize="">
          <span className={styles.iconWrap}>
            <img className={styles.icon} src="/ergu-icon.png" alt="" width={109} height={118} loading="lazy" />
            <span className={styles.iconCharge} aria-hidden="true" />
          </span>
          <Chargeable>
            {t('footer.copyright', { year: YEAR, name: COMPANY.name }).toLocaleUpperCase(i18n.language)}
          </Chargeable>
        </p>

        <ul className={styles.links} aria-label={t('footer.contactLabel')}>
          {contactLinks.map((link) => (
            <li key={link.kind} data-energize="">
              <TerminalLink {...link} />
            </li>
          ))}
        </ul>

        <Credit />
      </div>
    </footer>
  );
}
