import { z } from 'zod';
import { type ListState, localizedSchema, useRemoteList } from './countryList';

/**
 * Projeler: `GET /api/projects` (`server/imageCollection.ts › handlePublicList`). Görseller de aynı adresten
 * aktarılır, proje dosyalarında tutulmaz. Başlık proje adı, açıklama teknik kapsamdır.
 */
const API_URL = '/api/projects';

const projectSchema = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
  thumbUrl: z.string().min(1),
  width: z.number().positive(),
  height: z.number().positive(),
  title: localizedSchema,
  description: localizedSchema,
  country: localizedSchema,
});

const responseSchema = z.object({ images: z.array(projectSchema) });

export type Project = z.infer<typeof projectSchema>;

const parseProjects = (data: unknown): Project[] => responseSchema.parse(data).images;

export function useProjects(): ListState<Project> {
  return useRemoteList(API_URL, parseProjects);
}
