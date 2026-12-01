import '../i18n/projects';
import { useTranslation } from 'react-i18next';
import { usePageRevealHold } from '../animations/pageReveal';
import { PageHero } from '../components/layout/PageHero/PageHero';
import { IndexStatus } from '../components/projects/IndexStatus';
import { ReferenceIndex } from '../components/projects/ReferenceIndex';
import { useReferences } from '../components/projects/referencesApi';

// Perde liste gelene kadar bekler; yavaş bağlantıda sayfa perdede kalmasın diye sınırlıdır.
const REVEAL_HOLD_MS = 6000;

/**
 * Referanslar: yönetim panelinden girilir (`/admin-panel/references`), liste API'den gelir (referencesApi.ts).
 * Projelerle aynı dizin düzeni, görselsiz (ReferenceIndex).
 */
export function ReferencesPage() {
  const { t, i18n } = useTranslation();
  const { t: tProjects } = useTranslation('projects');
  const state = useReferences();
  usePageRevealHold(state.status !== 'loading', REVEAL_HOLD_MS);

  return (
    <>
      <PageHero title={t('nav.main.references').toLocaleUpperCase(i18n.language)} />
      {state.status === 'ready' && state.items.length > 0 ? (
        <ReferenceIndex references={state.items} />
      ) : (
        <IndexStatus
          message={
            state.status === 'loading'
              ? tProjects('references.status.loading')
              : state.status === 'error'
                ? tProjects('references.status.error')
                : tProjects('references.status.empty')
          }
        />
      )}
    </>
  );
}
