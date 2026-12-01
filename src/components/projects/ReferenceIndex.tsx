import { useTranslation } from 'react-i18next';
import { pickText } from './countryList';
import { CountryIndex } from './CountryIndex';
import { IndexRowContent } from './IndexRow';
import indexRowStyles from './IndexRow.module.css';
import type { Reference } from './referencesApi';

/** Referanslar dizini: projelerle aynı düzen, görselsiz ve etkileşimsiz satırlar (ad ve kapsam). */
export function ReferenceIndex({ references }: { references: Reference[] }) {
  const { i18n } = useTranslation();
  const { t } = useTranslation('projects');
  const countryCount = new Set(references.map((reference) => reference.country.tr.trim().toLocaleLowerCase('tr')))
    .size;

  return (
    <CountryIndex
      items={references}
      lead={t('references.lead')}
      stats={[
        { label: t('references.stats.references'), value: references.length },
        { label: t('references.stats.countries'), value: countryCount },
      ]}
      statsLabel={t('references.stats.label')}
      listLabel={t('references.listLabel')}
      groupCountLabel={(count) => t('references.groupCount', { count })}
      renderRow={(reference, number) => (
        <div className={indexRowStyles.body}>
          <IndexRowContent
            number={number}
            name={pickText(reference.title, i18n.language)}
            scope={pickText(reference.description, i18n.language)}
          />
        </div>
      )}
    />
  );
}
