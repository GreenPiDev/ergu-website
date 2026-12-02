import '../../i18n/catalog';

import { ArrowClockwiseIcon } from '@phosphor-icons/react/dist/csr/ArrowClockwise';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STATS_RANGES, type StatsCount, type StatsRange, type StatsReport } from '../../../shared/stats';
import { AdminApiError } from '../../components/admin/adminApi';
import { CATALOGS } from '../../content/catalogs';
import { NAV_PAGES } from '../../content/navigation';
import adminStyles from './AdminPage.module.css';
import { DailyChart } from './DailyChart';
import { fetchStats } from './statsApi';
import styles from './Stats.module.css';
import { StatsList } from './StatsList';

const TOTALS = ['views', 'contacts', 'downloads'] as const;
const DEFAULT_RANGE: StatsRange = 30;

type ErrorKey = 'statsNotConfigured' | 'sessionExpired' | 'unknown';

type State =
  | { status: 'loading' }
  | { status: 'error'; key: ErrorKey }
  | { status: 'ready'; report: StatsReport };

function errorKeyOf(error: unknown): ErrorKey {
  if (error instanceof AdminApiError) {
    if (error.code === 'stats_not_configured') return 'statsNotConfigured';
    if (error.code === 'unauthorized') return 'sessionExpired';
  }
  return 'unknown';
}

/** Site istatistikleri (`/admin-panel/statistics`): ziyaret, iletişim tıklaması ve katalog sayıları. */
export function AdminStatsPage() {
  const { t, i18n } = useTranslation(['admin', 'common', 'catalog']);
  const [range, setRange] = useState<StatsRange>(DEFAULT_RANGE);
  const [state, setState] = useState<State>({ status: 'loading' });
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let isActive = true;
    fetchStats(range)
      .then((report) => isActive && setState({ status: 'ready', report }))
      .catch((error: unknown) => isActive && setState({ status: 'error', key: errorKeyOf(error) }));
    return () => {
      isActive = false;
    };
  }, [range, reloadCount]);

  const reload = (nextRange: StatsRange) => {
    setState({ status: 'loading' });
    setRange(nextRange);
    setReloadCount((count) => count + 1);
  };

  const pageLabel = (path: string) => {
    const page = NAV_PAGES.find((candidate) => candidate.path === path);
    return page ? t(page.labelKey, { ns: 'common' }) : path;
  };

  const catalogLabel = (slug: string) => {
    const catalog = CATALOGS.find((candidate) => candidate.slug === slug);
    return catalog ? t(`catalogs.${catalog.id}.title`, { ns: 'catalog' }) : slug;
  };

  // İndirilen dosyanın adı `ergu-corporate-catalog-tr` gibidir; baskının dili de yazılır.
  const downloadLabel = (id: string) => {
    for (const catalog of CATALOGS) {
      const edition = catalog.editions.find((candidate) => candidate.file === `/catalogs/${id}.pdf`);
      if (edition) return `${catalogLabel(catalog.slug)} (${edition.locale.toLocaleUpperCase(i18n.language)})`;
    }
    return id;
  };

  const rows = (counts: StatsCount[], label: (id: string) => string) =>
    counts.map(({ id, count }) => ({ id, count, label: label(id) }));

  const lists = (report: StatsReport) => [
    {
      group: 'traffic' as const,
      items: [
        { id: 'pages' as const, rows: rows(report.pages, pageLabel) },
        {
          id: 'locales' as const,
          rows: rows(report.locales, (id) => t(id === 'en' ? 'stats.languages.en' : 'stats.languages.tr')),
        },
      ],
    },
    {
      group: 'interest' as const,
      items: [
        {
          id: 'contacts' as const,
          rows: rows(report.contacts, (id) => t(id === 'phone' ? 'stats.channels.phone' : 'stats.channels.email')),
        },
        { id: 'catalogs' as const, rows: rows(report.catalogs, catalogLabel) },
        { id: 'downloads' as const, rows: rows(report.downloads, downloadLabel) },
      ],
    },
  ];

  return (
    <>
      <section className={adminStyles.header} data-surface="light">
        <p className={adminStyles.eyebrow}>{t('stats.eyebrow')}</p>
        <div className={adminStyles.titleRow}>
          <h1 className={adminStyles.title}>{t('stats.title')}</h1>
          <div className={styles.ranges} role="group" aria-label={t('stats.rangeLabel')}>
            {STATS_RANGES.map((value) => (
              <button
                key={value}
                className={styles.range}
                type="button"
                aria-pressed={value === range}
                onClick={() => value !== range && reload(value)}
              >
                {t('stats.range', { days: value })}
              </button>
            ))}
          </div>
        </div>
        <p className={adminStyles.lead}>{t('stats.lead')}</p>
      </section>

      <section className={adminStyles.body} data-surface="light" data-tone="white">
        {state.status === 'loading' && (
          <p className={adminStyles.empty} role="status">
            {t('stats.loading')}
          </p>
        )}

        {state.status === 'error' && (
          <div className={adminStyles.errorBox} role="alert">
            <p>{t(`stats.errors.${state.key}`)}</p>
            <button className={adminStyles.secondaryButton} type="button" onClick={() => reload(range)}>
              <ArrowClockwiseIcon aria-hidden="true" />
              {t('stats.retry')}
            </button>
          </div>
        )}

        {state.status === 'ready' && (
          <div className={styles.page}>
            <dl className={styles.totals}>
              {TOTALS.map((total) => (
                <div key={total} className={styles.card}>
                  <dt className={styles.muted}>{t(`stats.totals.${total}`)}</dt>
                  <dd className={styles.total}>
                    {state.report.days.reduce((sum, day) => sum + day[total], 0).toLocaleString(i18n.language)}
                  </dd>
                </div>
              ))}
            </dl>
            <DailyChart key={range} days={state.report.days} />
            {lists(state.report).map(({ group, items }) => (
              <div key={group} className={styles.group}>
                <h2 className={adminStyles.sectionTitle}>{t(`stats.groups.${group}`)}</h2>
                <div className={styles.grid}>
                  {items.map((item) => (
                    <StatsList key={item.id} title={t(`stats.sections.${item.id}`)} rows={item.rows} />
                  ))}
                </div>
              </div>
            ))}
            <p className={styles.muted}>{t('stats.note')}</p>
          </div>
        )}
      </section>
    </>
  );
}
