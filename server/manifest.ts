import { z } from 'zod';
import type { Storage } from './storage.js';

/**
 * Koleksiyonların kayıt listesi R2'de tek bir JSON dosyasında durur (`<klasör>/index.json`), ayrı veritabanı yoktur.
 * Dosya `{ version: 1, <listField>: [...] }` biçimindedir ve ETag ile koşullu yazılır.
 */
export type ManifestLocation = {
  /** R2 anahtarı, ör. `projects/index.json`. */
  key: string;
  /** Listenin alan adı. Galeride mevcut veriyle uyum için `photos`, diğerlerinde `items`. */
  listField: string;
};

const manifestSchema = z.object({ version: z.literal(1) }).loose();

export async function readList<T>(
  storage: Storage,
  location: ManifestLocation,
  itemSchema: z.ZodType<T>,
): Promise<{ items: T[]; etag: string | null }> {
  const stored = await storage.getJson(location.key);
  if (!stored) return { items: [], etag: null };
  const manifest = manifestSchema.parse(stored.data);
  return { items: z.array(itemSchema).parse(manifest[location.listField] ?? []), etag: stored.etag };
}

const MAX_WRITE_ATTEMPTS = 4;

/**
 * Listeyi okur, `change` ile değiştirir ve koşullu yazar. Arada başka bir istek listeyi değiştirdiyse baştan okur.
 * `change` `null` dönerse yazmadan çıkar (ör. kayıt bulunamadı).
 */
export async function updateList<T, R>(
  storage: Storage,
  location: ManifestLocation,
  itemSchema: z.ZodType<T>,
  change: (items: T[]) => { items: T[]; result: R } | null,
): Promise<R | null> {
  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt += 1) {
    const { items, etag } = await readList(storage, location, itemSchema);
    const changed = change(structuredClone(items));
    if (!changed) return null;
    const manifest = { version: 1, [location.listField]: changed.items };
    if ((await storage.putJson(location.key, manifest, etag)) === 'ok') return changed.result;
  }
  throw new Error(`${location.key} art arda çakışma nedeniyle yazılamadı.`);
}
