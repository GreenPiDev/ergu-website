import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { parseTextInput } from '../collectionText.js';
import { apiError, json, methodNotAllowed, readJsonBody } from '../http.js';
import { getStorage } from '../imageCollection.js';
import type { Storage } from '../storage.js';
import { readTextItems, updateTextItems, type TextCollection, type TextItem } from '../textCollection.js';

/**
 * Panelin görselsiz koleksiyon uçları (oturum `handler.ts` içinde doğrulanır). `<name>` koleksiyonun adıdır
 * (`references`):
 *
 * - `GET    /api/admin/<name>`      → kayıt listesi
 * - `POST   /api/admin/<name>`      { title, description, country? } → listenin başına ekler
 * - `PATCH  /api/admin/<name>/:id`  { title, description, country? } → metinleri günceller
 * - `DELETE /api/admin/<name>/:id`  → listeden siler
 */
const idSchema = z.uuid();

async function createItem(request: Request, storage: Storage, collection: TextCollection): Promise<Response> {
  const text = parseTextInput(await readJsonBody(request), collection);
  if (!text) return apiError('invalid_request', 400);

  const now = new Date().toISOString();
  const item: TextItem = { id: randomUUID(), ...text, createdAt: now, updatedAt: now };
  const saved = await updateTextItems(storage, collection, (items) => ({ items: [item, ...items], result: item }));
  return saved ? json({ item: saved }, 201) : apiError('conflict', 409);
}

async function updateItem(request: Request, storage: Storage, collection: TextCollection, id: string) {
  const text = parseTextInput(await readJsonBody(request), collection);
  if (!text) return apiError('invalid_request', 400);

  const updated = await updateTextItems(storage, collection, (items) => {
    const index = items.findIndex((item) => item.id === id);
    if (index === -1) return null;
    const item = { ...items[index], ...text, updatedAt: new Date().toISOString() };
    items[index] = item;
    return { items, result: item };
  });
  return updated ? json({ item: updated }) : apiError('not_found', 404);
}

async function deleteItem(storage: Storage, collection: TextCollection, id: string): Promise<Response> {
  const removed = await updateTextItems(storage, collection, (items) => {
    if (!items.some((item) => item.id === id)) return null;
    return { items: items.filter((item) => item.id !== id), result: true };
  });
  return removed ? json({ ok: true }) : apiError('not_found', 404);
}

/** `subPath`, `/api/admin/<name>` sonrasındaki kısımdır: '' veya '/<id>'. */
export async function handleAdminTextCollection(
  request: Request,
  collection: TextCollection,
  method: string,
  subPath: string,
): Promise<Response> {
  const storage = getStorage();
  if (!storage) return apiError('storage_not_configured', 500);

  if (subPath === '') {
    if (method === 'GET') return json({ items: (await readTextItems(storage, collection)).items });
    if (method === 'POST') return createItem(request, storage, collection);
    return methodNotAllowed(['GET', 'POST']);
  }

  const id = idSchema.safeParse(subPath.slice(1));
  if (!id.success) return apiError('not_found', 404);
  if (method === 'PATCH') return updateItem(request, storage, collection, id.data);
  if (method === 'DELETE') return deleteItem(storage, collection, id.data);
  return methodNotAllowed(['PATCH', 'DELETE']);
}
