import { type CSSProperties, useState } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './Stats.module.css';

const VISIBLE_COUNT = 8;

export interface StatsRow {
  id: string;
  label: string;
  count: number;
}

/** Adı, sayısı ve en büyüğe oranla uzayan çubuğu olan sıralı liste. Uzun listeler kısaltılır. */
export function StatsList({ title, rows }: { title: string; rows: StatsRow[] }) {
  const { t, i18n } = useTranslation('admin');
  const [isExpanded, setIsExpanded] = useState(false);
  const max = Math.max(...rows.map((row) => row.count), 1);

  return (
    <section className={styles.card}>
      <h3 className={styles.cardTitle}>{title}</h3>
      {rows.length === 0 ? (
        <p className={styles.muted}>{t('stats.empty')}</p>
      ) : (
        <ul className={styles.rows}>
          {rows.slice(0, isExpanded ? rows.length : VISIBLE_COUNT).map((row) => (
            <li key={row.id} className={styles.row}>
              <span className={styles.rowLabel}>{row.label}</span>
              <span className={styles.rowValue}>{row.count.toLocaleString(i18n.language)}</span>
              <span
                className={styles.rowBar}
                style={{ '--share': row.count / max } as CSSProperties}
                aria-hidden="true"
              />
            </li>
          ))}
        </ul>
      )}
      {rows.length > VISIBLE_COUNT && (
        <button
          className={styles.more}
          type="button"
          aria-expanded={isExpanded}
          onClick={() => setIsExpanded(!isExpanded)}
        >
          {isExpanded ? t('stats.showLess') : t('stats.showAll', { total: rows.length })}
        </button>
      )}
    </section>
  );
}
