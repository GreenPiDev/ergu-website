import { ArrowUpRightIcon } from '@phosphor-icons/react/dist/csr/ArrowUpRight';
import { type PointerEvent, useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { gsap, useGSAP } from '../../animations/gsap';
import { useHasFinePointer, usePrefersReducedMotion } from '../../hooks/useDevice';
import { Lightbox } from '../ui/Lightbox/Lightbox';
import { groupByCountry, pickText } from './countryList';
import { CountryIndex } from './CountryIndex';
import { IndexRowContent } from './IndexRow';
import indexRowStyles from './IndexRow.module.css';
import styles from './ProjectIndex.module.css';
import type { Project } from './projectsApi';

// Önizleme imlecin bu kadar sağında durur, ekran kenarından en az bu kadar içeride kalır (px).
const PREVIEW_OFFSET = 28;
const PREVIEW_MARGIN = 16;
const PREVIEW_FOLLOW_DURATION = 0.55;

type QuickTo = ReturnType<typeof gsap.quickTo>;

/**
 * Projeler dizini. Fareli cihazlarda satırın üstüne gelince projenin fotoğrafı imlecin yanında belirir ve imleci
 * yumuşakça izler; dokunmatik cihazlarda fotoğraf satırın solunda küçük resim olarak durur. Satıra tıklayınca
 * fotoğraf, ülke, ad ve kapsamla tam ekranda açılır.
 */
export function ProjectIndex({ projects }: { projects: Project[] }) {
  const { i18n } = useTranslation();
  const { t } = useTranslation('projects');
  const hasFinePointer = useHasFinePointer();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [activeId, setActiveId] = useState<string | null>(null);
  // Önizleme görselleri fare listeye ilk girdiğinde iner, dokunmatik cihazda hiç inmez.
  const [isPreviewArmed, setIsPreviewArmed] = useState(false);
  const [viewingIndex, setViewingIndex] = useState<number | null>(null);
  // Lightbox okları listede göründüğü sırayı (ülke gruplarına göre) izler.
  const ordered = useMemo(() => groupByCountry(projects).flatMap((group) => group.items), [projects]);
  const viewing = viewingIndex === null ? null : (ordered[viewingIndex] ?? null);
  const previewRef = useRef<HTMLDivElement>(null);
  const followRef = useRef<{ x: QuickTo; y: QuickTo } | null>(null);
  const lastPointerRef = useRef<{ clientX: number; clientY: number } | null>(null);

  const showPreview = hasFinePointer && isPreviewArmed;

  useGSAP(
    () => {
      const preview = previewRef.current;
      if (!showPreview || !preview) return;
      // Önizleme ilk kurulduğunda sol üstten kaymasın, imlecin son konumunda başlasın.
      if (lastPointerRef.current) gsap.set(preview, placePreview(preview, lastPointerRef.current));
      const duration = prefersReducedMotion ? 0 : PREVIEW_FOLLOW_DURATION;
      followRef.current = {
        x: gsap.quickTo(preview, 'x', { duration, ease: 'power3.out' }),
        y: gsap.quickTo(preview, 'y', { duration, ease: 'power3.out' }),
      };
      return () => {
        followRef.current = null;
      };
    },
    { dependencies: [showPreview, prefersReducedMotion] },
  );

  const handlePointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (!hasFinePointer || event.pointerType !== 'mouse') return;
      lastPointerRef.current = { clientX: event.clientX, clientY: event.clientY };
      if (!isPreviewArmed) setIsPreviewArmed(true);
      const preview = previewRef.current;
      const follow = followRef.current;
      if (!preview || !follow) return;

      const { x, y } = placePreview(preview, lastPointerRef.current);
      // Gizliyken imlecin yanına atlar, görünürken izler.
      if (activeId === null) gsap.set(preview, { x, y });
      follow.x(x);
      follow.y(y);
    },
    [hasFinePointer, isPreviewArmed, activeId],
  );

  const open = (project: Project) => {
    setActiveId(null);
    setViewingIndex(ordered.indexOf(project));
  };

  return (
    <>
      <CountryIndex
        items={projects}
        lead={t('projects.lead')}
        stats={[
          { label: t('projects.stats.projects'), value: projects.length },
          { label: t('projects.stats.countries'), value: countCountries(projects) },
        ]}
        statsLabel={t('projects.stats.label')}
        listLabel={t('projects.listLabel')}
        groupCountLabel={(count) => t('projects.groupCount', { count })}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setActiveId(null)}
        renderRow={(project, number) => {
          const name = pickText(project.title, i18n.language);
          return (
            <button
              className={indexRowStyles.body}
              type="button"
              data-interactive
              data-trailing={hasFinePointer || undefined}
              data-thumb={!hasFinePointer || undefined}
              aria-haspopup="dialog"
              onPointerEnter={(event) => event.pointerType === 'mouse' && setActiveId(project.id)}
              onPointerLeave={() => setActiveId(null)}
              onClick={() => open(project)}
            >
              <IndexRowContent
                number={number}
                name={name}
                scope={pickText(project.description, i18n.language)}
                thumb={
                  !hasFinePointer && (
                    <img
                      className={indexRowStyles.thumb}
                      src={project.thumbUrl}
                      width={project.width}
                      height={project.height}
                      alt=""
                      loading="lazy"
                      decoding="async"
                    />
                  )
                }
                trailing={
                  hasFinePointer && <ArrowUpRightIcon className={indexRowStyles.icon} aria-hidden="true" weight="light" />
                }
              />
            </button>
          );
        }}
      />

      {showPreview &&
        createPortal(
          <div ref={previewRef} className={styles.preview} aria-hidden="true">
            <div className={styles.frame} data-visible={activeId !== null || undefined}>
              {projects.map((project) => (
                <img
                  key={project.id}
                  className={styles.image}
                  src={project.thumbUrl}
                  alt=""
                  decoding="async"
                  data-active={project.id === activeId || undefined}
                />
              ))}
            </div>
          </div>,
          document.body,
        )}

      {viewing && (
        <Lightbox
          src={viewing.url}
          alt={t('projects.photoAlt', { name: pickText(viewing.title, i18n.language) })}
          navPlacement="sides"
          onClose={() => setViewingIndex(null)}
          // Son projeden sonra ilkine, ilkinden önce sonuncuya geçer.
          onPrevious={() => setViewingIndex((index) => ((index ?? 0) - 1 + ordered.length) % ordered.length)}
          onNext={() => setViewingIndex((index) => ((index ?? 0) + 1) % ordered.length)}
          caption={<ProjectCaption project={viewing} language={i18n.language} />}
        />
      )}
    </>
  );
}

/** Önizlemenin konumu: imlecin sağında, dikeyde ortalı, ekranın içinde. */
function placePreview(preview: HTMLElement, { clientX, clientY }: { clientX: number; clientY: number }) {
  const { offsetWidth: width, offsetHeight: height } = preview;
  return {
    x: Math.max(PREVIEW_MARGIN, Math.min(clientX + PREVIEW_OFFSET, window.innerWidth - width - PREVIEW_MARGIN)),
    y: Math.max(PREVIEW_MARGIN, Math.min(clientY - height / 2, window.innerHeight - height - PREVIEW_MARGIN)),
  };
}

function countCountries(projects: Project[]): number {
  return new Set(projects.map((project) => project.country.tr.trim().toLocaleLowerCase('tr'))).size;
}

function ProjectCaption({ project, language }: { project: Project; language: string }) {
  const scope = pickText(project.description, language);
  return (
    <>
      <span className={styles.captionCountry}>{pickText(project.country, language).toLocaleUpperCase(language)}</span>
      <span className={styles.captionName}>{pickText(project.title, language)}</span>
      {scope && <span className={styles.captionScope}>{scope}</span>}
    </>
  );
}
