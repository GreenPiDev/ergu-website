import { ArrowClockwiseIcon } from '@phosphor-icons/react/dist/csr/ArrowClockwise';
import { ArrowCounterClockwiseIcon } from '@phosphor-icons/react/dist/csr/ArrowCounterClockwise';
import { FloppyDiskIcon } from '@phosphor-icons/react/dist/csr/FloppyDisk';
import { type CSSProperties, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useBlocker } from 'react-router';
import {
  DEFAULT_PRODUCT_FACILITIES,
  FACILITY_IDS,
  type FacilityId,
  type ProductFacilitiesResponse,
  type ProductFacilityMap,
  sortFacilities,
  USAGE_PRODUCT_IDS,
  type UsageProductId,
} from '../../../shared/productFacilities';
import { AdminApiError } from '../../components/admin/adminApi';
import { AdminDialog } from '../../components/admin/AdminDialog';
import dialogStyles from '../../components/admin/collection/ItemFormDialog.module.css';
import { fetchProductUsage, saveProductUsage } from '../../components/admin/productUsage/productUsageApi';
import { facilityColorToken } from '../../content/facilities';
import { USAGE_PRODUCT_ROWS } from '../../content/products';
import pageStyles from './AdminPage.module.css';
import styles from './AdminProductUsagePage.module.css';

type ErrorKey = 'storageNotConfigured' | 'sessionExpired' | 'unknown';

function errorKey(error: unknown): ErrorKey {
  if (error instanceof AdminApiError) {
    if (error.code === 'storage_not_configured') return 'storageNotConfigured';
    if (error.code === 'unauthorized') return 'sessionExpired';
  }
  return 'unknown';
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; errorKey: ErrorKey }
  | { status: 'ready'; saved: ProductFacilitiesResponse };

function isSameMap(a: ProductFacilityMap, b: ProductFacilityMap): boolean {
  return USAGE_PRODUCT_IDS.every((id) => a[id].length === b[id].length && a[id].every((value, i) => value === b[id][i]));
}

function facilityStyle(id: FacilityId): CSSProperties {
  return { '--facility-color': `var(${facilityColorToken(id)})` } as CSSProperties;
}

/**
 * Ürün kullanım alanları (`/admin-panel/product-usage`): hangi ürünün şehirdeki hangi lokasyonlarda kullanıldığı.
 * Ana sayfada lokasyona tıklanınca açılan ürün paneli buradan beslenir. Masaüstünde tablo, dar ekranda ürün başına
 * kart; değişiklikler "Kaydet" ile toplu yazılır. Metinler `admin` › `productUsage.*`, ürün ve lokasyon adları sitenin
 * çevirisinden gelir.
 */
export function AdminProductUsagePage() {
  const { t, i18n } = useTranslation('admin');
  const { t: tSite } = useTranslation();
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [edit, setEdit] = useState<ProductFacilityMap | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [saveError, setSaveError] = useState<ErrorKey | null>(null);

  const [reloadCount, setReloadCount] = useState(0);
  useEffect(() => {
    let isActive = true;
    fetchProductUsage()
      .then((saved) => {
        if (!isActive) return;
        setLoad({ status: 'ready', saved });
        setEdit(saved.products);
      })
      .catch((error: unknown) => isActive && setLoad({ status: 'error', errorKey: errorKey(error) }));
    return () => {
      isActive = false;
    };
  }, [reloadCount]);

  const saved = load.status === 'ready' ? load.saved : null;
  const isDirty = saved !== null && edit !== null && !isSameMap(saved.products, edit);

  // Kaydedilmemiş değişiklik varken sekme kapatma ve yenileme uyarı verir, panel içi geçiş pencere açar.
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);
  const blocker = useBlocker(isDirty && !isSaving);

  const retry = () => {
    setLoad({ status: 'loading' });
    setReloadCount((count) => count + 1);
  };

  const change = (next: ProductFacilityMap, message = '') => {
    setEdit(next);
    setNotice(message);
    setSaveError(null);
  };

  const toggle = (product: UsageProductId, facility: FacilityId) => {
    if (!edit) return;
    const current = edit[product];
    const next = current.includes(facility) ? current.filter((id) => id !== facility) : [...current, facility];
    change({ ...edit, [product]: sortFacilities(next) });
  };

  const save = async () => {
    if (!edit) return;
    setIsSaving(true);
    setSaveError(null);
    setNotice('');
    try {
      const result = await saveProductUsage(edit);
      setLoad({ status: 'ready', saved: result });
      setEdit(result.products);
      setNotice(t('productUsage.status.saved'));
    } catch (error) {
      setSaveError(errorKey(error));
    } finally {
      setIsSaving(false);
    }
  };

  const dateFormat = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
  const facilityName = (id: FacilityId) => tSite(`home.facilities.items.${id}`);

  return (
    <>
      <section className={pageStyles.header} data-surface="light">
        <p className={pageStyles.eyebrow}>{t('productUsage.eyebrow')}</p>
        <h1 className={pageStyles.title}>{t('productUsage.title')}</h1>
        <p className={pageStyles.lead}>{t('productUsage.lead')}</p>
        {saved && (
          <p className={saved.isDefault ? styles.draft : pageStyles.count}>
            {saved.isDefault || !saved.updatedAt
              ? t('productUsage.draftNotice')
              : t('productUsage.lastSaved', { date: dateFormat.format(new Date(saved.updatedAt)) })}
          </p>
        )}
      </section>

      <section className={`${pageStyles.body} ${styles.body}`} data-surface="light" data-tone="white">
        {load.status === 'loading' && <p className={pageStyles.empty}>{t('productUsage.status.loading')}</p>}

        {load.status === 'error' && (
          <div className={pageStyles.errorBox} role="alert">
            <p>{t(`productUsage.errors.${load.errorKey}`)}</p>
            <button className={pageStyles.secondaryButton} type="button" onClick={retry}>
              <ArrowClockwiseIcon aria-hidden="true" />
              {t('productUsage.status.retry')}
            </button>
          </div>
        )}

        {saved && edit && (
          <>
            {/* Masaüstü: satırda ürün, sütunda lokasyon. */}
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <caption className={styles.srOnly}>{t('productUsage.tableCaption')}</caption>
                <thead>
                  <tr>
                    <th scope="col" className={styles.productHead}>
                      {t('productUsage.productColumn')}
                    </th>
                    {FACILITY_IDS.map((facility) => (
                      <th key={facility} scope="col" className={styles.facilityHead} style={facilityStyle(facility)}>
                        <span className={styles.dot} aria-hidden="true" />
                        {facilityName(facility)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {USAGE_PRODUCT_ROWS.map((row) => (
                    <tr key={row.id}>
                      <th scope="row" className={styles.productCell} data-child={row.parentLabelKey ? true : undefined}>
                        {row.parentLabelKey && <span className={styles.parent}>{tSite(row.parentLabelKey)}</span>}
                        {tSite(row.labelKey)}
                      </th>
                      {FACILITY_IDS.map((facility) => (
                        <td key={facility} className={styles.checkCell}>
                          <label className={styles.checkLabel}>
                            <input
                              type="checkbox"
                              className={styles.checkbox}
                              checked={edit[row.id].includes(facility)}
                              disabled={isSaving}
                              onChange={() => toggle(row.id, facility)}
                              aria-label={t('productUsage.cellLabel', {
                                product: tSite(row.labelKey),
                                facility: facilityName(facility),
                              })}
                            />
                          </label>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row" className={styles.productCell}>
                      {t('productUsage.columnTotal')}
                    </th>
                    {FACILITY_IDS.map((facility) => (
                      <td key={facility} className={styles.totalCell}>
                        {USAGE_PRODUCT_IDS.filter((id) => edit[id].includes(facility)).length}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Dar ekran: ürün başına kart, lokasyonlar dokunarak seçilen çipler. */}
            <ul className={styles.cards}>
              {USAGE_PRODUCT_ROWS.map((row) => (
                <li key={row.id} className={styles.card}>
                  <div className={styles.cardHead}>
                    <h2 className={styles.cardTitle}>
                      {row.parentLabelKey && <span className={styles.parent}>{tSite(row.parentLabelKey)}</span>}
                      {tSite(row.labelKey)}
                    </h2>
                    <p className={styles.cardCount}>
                      {t('productUsage.facilityCount', { count: edit[row.id].length })}
                    </p>
                  </div>
                  <div className={styles.chips} role="group" aria-label={tSite(row.labelKey)}>
                    {FACILITY_IDS.map((facility) => (
                      <button
                        key={facility}
                        type="button"
                        className={styles.chip}
                        style={facilityStyle(facility)}
                        aria-pressed={edit[row.id].includes(facility)}
                        disabled={isSaving}
                        onClick={() => toggle(row.id, facility)}
                      >
                        <span className={styles.dot} aria-hidden="true" />
                        {facilityName(facility)}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>

            {/* Kaydetme çubuğu: listenin altına yapışık, değişiklik durumu ve eylemler. */}
            <div className={styles.actionBar}>
              <p className={styles.actionStatus} role="status">
                {saveError ? '' : isDirty ? t('productUsage.status.dirty') : notice}
              </p>
              <p className={styles.actionError} role="alert">
                {saveError && t(`productUsage.errors.${saveError}`)}
              </p>
              <div className={styles.actions}>
                <button
                  type="button"
                  className={pageStyles.secondaryButton}
                  disabled={isSaving || isSameMap(edit, DEFAULT_PRODUCT_FACILITIES)}
                  onClick={() => change(DEFAULT_PRODUCT_FACILITIES, t('productUsage.status.draftLoaded'))}
                >
                  {t('productUsage.loadDraft')}
                </button>
                <button
                  type="button"
                  className={pageStyles.secondaryButton}
                  disabled={isSaving || !isDirty}
                  onClick={() => change(saved.products, t('productUsage.status.reverted'))}
                >
                  <ArrowCounterClockwiseIcon aria-hidden="true" />
                  {t('productUsage.revert')}
                </button>
                <button
                  type="button"
                  className={pageStyles.primaryButton}
                  disabled={isSaving || (!isDirty && !saved.isDefault)}
                  onClick={save}
                >
                  <FloppyDiskIcon aria-hidden="true" />
                  {t(isSaving ? 'productUsage.saving' : 'productUsage.save')}
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {blocker.state === 'blocked' && (
        <AdminDialog
          title={t('productUsage.leave.title')}
          closeLabel={t('productUsage.leave.close')}
          size="small"
          onClose={() => blocker.reset()}
        >
          <div className={dialogStyles.form}>
            <p className={dialogStyles.hint}>{t('productUsage.leave.body')}</p>
            <div className={dialogStyles.actions}>
              <button className={dialogStyles.secondary} type="button" onClick={() => blocker.reset()}>
                {t('productUsage.leave.stay')}
              </button>
              <button className={dialogStyles.danger} type="button" onClick={() => blocker.proceed()}>
                {t('productUsage.leave.confirm')}
              </button>
            </div>
          </div>
        </AdminDialog>
      )}
    </>
  );
}
