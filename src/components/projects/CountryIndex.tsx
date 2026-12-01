import { type PointerEvent, type ReactNode, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useGSAP } from '../../animations/gsap';
import { revealBatchOnScroll } from '../../animations/reveal';
import { useIsMobile, usePrefersReducedMotion } from '../../hooks/useDevice';
import { ListProgressBar } from '../ui/ListProgressBar/ListProgressBar';
import { type CountryGroup, groupByCountry, type LocalizedText, pickText } from './countryList';
import styles from './CountryIndex.module.css';

type IndexItem = { id: string; country: LocalizedText };

type CountryIndexProps<T extends IndexItem> = {
  items: T[];
  /** Girişteki büyük cümle. */
  lead: string;
  /** Girişteki özet rakamlar (ör. 25 Proje, 12 Ülke). */
  stats: { label: string; value: number }[];
  statsLabel: string;
  listLabel: string;
  groupCountLabel: (count: number) => string;
  /** Satırın içeriği. `number` sayfadaki sıra numarasıdır (01, 02…). */
  renderRow: (item: T, number: string) => ReactNode;
  onPointerMove?: (event: PointerEvent<HTMLElement>) => void;
  onPointerLeave?: () => void;
};

const padNumber = (value: number) => String(value).padStart(2, '0');

/**
 * Projeler ve referanslar sayfalarının ortak düzeni: kısa giriş ve özet rakamlar, altında ülkeye göre gruplanmış
 * sakin bir dizin. Geniş ekranda ülke adı solda grup boyunca yapışık kalır, satırlar sağda akar.
 */
export function CountryIndex<T extends IndexItem>({
  items,
  lead,
  stats,
  statsLabel,
  listLabel,
  groupCountLabel,
  renderRow,
  onPointerMove,
  onPointerLeave,
}: CountryIndexProps<T>) {
  const { i18n } = useTranslation();
  const prefersReducedMotion = usePrefersReducedMotion();
  const isMobile = useIsMobile();
  const sectionRef = useRef<HTMLElement>(null);
  const groups: CountryGroup<T>[] = useMemo(() => groupByCountry(items), [items]);
  const numberFormat = new Intl.NumberFormat(i18n.language);

  useGSAP(
    () => {
      const section = sectionRef.current;
      if (prefersReducedMotion || !section) return;
      revealBatchOnScroll(Array.from(section.querySelectorAll<HTMLElement>('[data-reveal]')));
    },
    { scope: sectionRef, dependencies: [groups, prefersReducedMotion, i18n.language], revertOnUpdate: true },
  );

  // Sıra numarası gruplar boyunca devam eder: her grubun ilk satırının numarası.
  const groupStarts = useMemo(
    () => groups.map((_, index) => groups.slice(0, index).reduce((total, group) => total + group.items.length, 1)),
    [groups],
  );

  // Telefondaki ilerleme şeridi: sağda bakılan satırın ülkesi. Ülke başlığı kaydırınca ekrandan çıktığı için
  // nerede olunduğunu şerit gösterir. Sıra, sayfadaki satır sırasıdır.
  const progressItems = groups.flatMap((group, groupIndex) => {
    const country = pickText(group.country, i18n.language).toLocaleUpperCase(i18n.language);
    return group.items.map((_, itemIndex) => ({
      number: padNumber(groupStarts[groupIndex] + itemIndex),
      label: country,
    }));
  });

  return (
    <section ref={sectionRef} className={styles.section} data-surface="light">
      <div className={styles.intro}>
        <p className={styles.lead} data-reveal>
          {lead}
        </p>
        <dl className={styles.stats} aria-label={statsLabel} data-reveal>
          {stats.map(({ label, value }) => (
            <div key={label} className={styles.stat}>
              <dt className={styles.statLabel}>{label}</dt>
              <dd className={styles.statValue}>{numberFormat.format(value)}</dd>
            </div>
          ))}
        </dl>
      </div>

      <ol
        className={styles.groups}
        aria-label={listLabel}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
      >
        {groups.map((group, groupIndex) => {
          const country = pickText(group.country, i18n.language);
          return (
            <li key={group.key} className={styles.group}>
              <div className={styles.groupHead} data-reveal>
                <h2 className={styles.country}>{country.toLocaleUpperCase(i18n.language)}</h2>
                <p className={styles.groupCount}>{groupCountLabel(group.items.length)}</p>
              </div>
              <ul className={styles.rows}>
                {group.items.map((item, itemIndex) => (
                  <li key={item.id} className={styles.row} data-reveal data-index-row>
                    {renderRow(item, padNumber(groupStarts[groupIndex] + itemIndex))}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>

      {isMobile && (
        <ListProgressBar
          itemSelector="[data-index-row]"
          items={progressItems}
          total={padNumber(items.length)}
          refreshKey={i18n.language}
        />
      )}
    </section>
  );
}
