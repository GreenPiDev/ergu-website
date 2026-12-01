import { z } from 'zod';
import { type ListState, localizedSchema, useRemoteList } from './countryList';

/** Referanslar: `GET /api/references` (`server/textCollection.ts`). Başlık referans adı, açıklama kapsamdır. */
const API_URL = '/api/references';

const referenceSchema = z.object({
  id: z.string().min(1),
  title: localizedSchema,
  description: localizedSchema,
  country: localizedSchema,
});

const responseSchema = z.object({ items: z.array(referenceSchema) });

export type Reference = z.infer<typeof referenceSchema>;

const parseReferences = (data: unknown): Reference[] => responseSchema.parse(data).items;

export function useReferences(): ListState<Reference> {
  return useRemoteList(API_URL, parseReferences);
}
