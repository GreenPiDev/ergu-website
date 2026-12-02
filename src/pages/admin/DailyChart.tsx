import { type CSSProperties, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StatsDay } from '../../../shared/stats';
import styles from './Stats.module.css';

const COLUMNS = ['views', 'contacts', 'downloads'] as const;

/**
 * Günlük görüntülenme sütunları. Seçili günün değeri grafiğin üstünde yazar (üzerine gelme, dokunma veya kaydırma
 * çubuğu); tüm sayılar altındaki tabloda da bulunur.
 */
export function DailyChart({ days }: { days: StatsDay[] }) {
  const { t, i18n } = useTranslation('admin');
  const [selected, setSelected] = useState(days.length - 1);
  const max = Math.max(...days.map((day) => day.views), 1);
  // Saat dilimi kayması olmasın diye tarih UTC olarak okunup UTC olarak yazılır.
  const formatter = new Intl.DateTimeFormat(i18n.language, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const formatDay = (date: string) => formatter.format(new Date(`${date}T00:00:00Z`));
  const format = (value: number) => value.toLocaleString(i18n.language);
  const current = days[Math.min(selected, days.length - 1)];

  const describe = (day: StatsDay) => t('stats.dailyDay', { date: formatDay(day.date), value: format(day.views) });

  return (
    <section className={styles.card}>
      <h3 className={styles.cardTitle}>{t('stats.daily')}</h3>
      <p className={styles.readout}>{describe(current)}</p>
      <div className={styles.plot} aria-hidden="true">
        <span className={styles.peak}>{format(max)}</span>
        <div className={styles.columns}>
          {days.map((day, index) => (
            <span
              key={day.date}
              className={styles.column}
              data-selected={index === selected || undefined}
              onPointerEnter={() => setSelected(index)}
              onPointerDown={() => setSelected(index)}
            >
              <span className={styles.bar} style={{ '--share': day.views / max } as CSSProperties} />
            </span>
          ))}
        </div>
      </div>
      <div className={styles.axis} aria-hidden="true">
        <span>{formatDay(days[0].date)}</span>
        <span>{formatDay(days[days.length - 1].date)}</span>
      </div>
      {/* Sütunlar 44 px'ten ince olduğu için gün, kaydırma çubuğuyla da seçilir. */}
      <input
        className={styles.slider}
        type="range"
        min={0}
        max={days.length - 1}
        value={Math.min(selected, days.length - 1)}
        onChange={(event) => setSelected(Number(event.target.value))}
        aria-label={t('stats.daily')}
        aria-valuetext={describe(current)}
      />

      <details>
        <summary className={styles.summary}>{t('stats.table')}</summary>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{t('stats.date')}</th>
                {COLUMNS.map((column) => (
                  <th key={column} scope="col">
                    {t(`stats.totals.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((day) => (
                <tr key={day.date}>
                  <th scope="row">{formatDay(day.date)}</th>
                  {COLUMNS.map((column) => (
                    // Dar ekranda sütun başlığı hücrenin yanında yazar.
                    <td key={column} data-label={t(`stats.totals.${column}`)}>
                      {format(day[column])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
