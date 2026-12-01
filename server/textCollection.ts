import { z } from 'zod';
import { storedTextShape, type TextRules } from './collectionText.js';
import { apiError, json, methodNotAllowed } from './http.js';
import { getStorage } from './imageCollection.js';
import { readList, updateList } from './manifest.js';
import type { Storage } from './storage.js';

/**
 * Görselsiz koleksiyonlar (referanslar). Kayıtlar yalnızca iki dilli metinlerden oluşur ve R2'de
 * `<klasör>/index.json` dosyasında durur (`manifest.ts`). Panel uçları `server/admin/textCollection.ts` içindedir.
 */
export type TextCollection = TextRules & {
  /** R2 klasörü ve API yolu: `/api/<name>`, `/api/admin/<name>`. */
  name: string;
};

// Referanslar ülkeye göre gruplanır; adı ve ülkesi olmayan referans kaydedilmez.
export const REFERENCES: TextCollection = { name: 'references', hasCountry: true, requireTitle: true };
export const TEXT_COLLECTIONS = [REFERENCES] as const;

const textItemSchema = z.object({
  ...storedTextShape,
  id: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export type TextItem = z.infer<typeof textItemSchema>;

function manifestLocation(collection: TextCollection) {
  return { key: `${collection.name}/index.json`, listField: 'items' };
}

export function readTextItems(storage: Storage, collection: TextCollection) {
  return readList(storage, manifestLocation(collection), textItemSchema);
}

export function updateTextItems<T>(
  storage: Storage,
  collection: TextCollection,
  change: (items: TextItem[]) => { items: TextItem[]; result: T } | null,
): Promise<T | null> {
  return updateList(storage, manifestLocation(collection), textItemSchema, change);
}

/** `pathname` bir metin koleksiyonunun herkese açık listesiyse (`/api/<name>`) o koleksiyon. */
export function findTextListCollection(pathname: string): TextCollection | undefined {
  return TEXT_COLLECTIONS.find((collection) => pathname === `/api/${collection.name}`);
}

/**
 * Site için herkese açık liste: `GET /api/<name>`. Biçim sitedeki istemcinin sözleşmesiyle aynıdır
 * (`src/components/projects/referencesApi.ts`). Kısa süre CDN önbelleğinde tutulur.
 */
export async function handlePublicTextList(request: Request, collection: TextCollection): Promise<Response> {
  if (request.method.toUpperCase() !== 'GET') return methodNotAllowed(['GET']);
  const storage = getStorage();
  if (!storage) return apiError('storage_not_configured', 500);

  const { items } = await readTextItems(storage, collection);
  const list = items.map(({ id, title, description, country }) => ({
    id,
    title,
    description,
    ...(collection.hasCountry && { country: country ?? { tr: '', en: '' } }),
  }));
  return json({ items: list }, 200, { 'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600' });
}
