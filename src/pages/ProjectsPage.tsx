import '../i18n/projects';
import { useTranslation } from 'react-i18next';
import { usePageRevealHold } from '../animations/pageReveal';
import { PageHero } from '../components/layout/PageHero/PageHero';
import { IndexStatus } from '../components/projects/IndexStatus';
import { ProjectIndex } from '../components/projects/ProjectIndex';
import { useProjects } from '../components/projects/projectsApi';

// Perde liste gelene kadar bekler; yavaş bağlantıda sayfa perdede kalmasın diye sınırlıdır.
const REVEAL_HOLD_MS = 6000;

/**
 * Projeler: yönetim panelinden girilir (`/admin-panel/projects`), liste API'den gelir (projectsApi.ts). Hero'nun
 * altında ülkeye göre gruplanmış sade bir dizin (ProjectIndex).
 */
export function ProjectsPage() {
  const { t, i18n } = useTranslation();
  const { t: tProjects } = useTranslation('projects');
  const state = useProjects();
  usePageRevealHold(state.status !== 'loading', REVEAL_HOLD_MS);

  return (
    <>
      <PageHero title={t('nav.main.projectList').toLocaleUpperCase(i18n.language)} />
      {state.status === 'ready' && state.items.length > 0 ? (
        <ProjectIndex projects={state.items} />
      ) : (
        <IndexStatus
          message={
            state.status === 'loading'
              ? tProjects('projects.status.loading')
              : state.status === 'error'
                ? tProjects('projects.status.error')
                : tProjects('projects.status.empty')
          }
        />
      )}
    </>
  );
}
