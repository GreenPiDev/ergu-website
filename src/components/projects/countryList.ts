import { useEffect, useState } from 'react';
import { z } from 'zod';
import type { Locale } from '../../i18n/locale';

/**
 * Projeler ve referanslar yönetim panelinden girilir (`/admin-panel/projects`, `/admin-panel/references`), listeler
 * sitenin kendi API'sinden gelir (`server/imageCollection.ts`, `server/textCollection.ts`). İki listenin kayıtları
 * ülke taşır ve sitede ülkeye göre gruplanır. İngilizce boşsa Türkçe metin gösterilir.
 */
export const localizedSchema = z.object({ tr: z.string().default(''), en: z.string().default('') });

export type LocalizedText = z.infer<typeof localizedSchema>;

/** Metnin aktif dildeki hâli: İngilizce boşsa Türkçesi. */
export function pickText(text: LocalizedText, language: string): string {
  const locale: Locale = language === 'en' ? 'en' : 'tr';
  return (text[locale] || text.tr).trim();
}

export type ListState<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; items: T[] };

/** Listeyi bir kez çeker. Sayfadan çıkılırsa istek iptal edilir. */
export function useRemoteList<T>(url: string, parse: (data: unknown) => T[]): ListState<T> {
  const [state, setState] = useState<ListState<T>>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal, headers: { Accept: 'application/json' } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`${url} yüklenemedi: ${response.status}`);
        setState({ status: 'ready', items: parse(await response.json()) });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error(error);
        setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [url, parse]);

  return state;
}

export type CountryGroup<T> = { key: string; country: LocalizedText; items: T[] };

/**
 * Kayıtları Türkçe ülke adına göre gruplar (büyük/küçük harf ve baştaki/sondaki boşluk fark etmez). Gruplar ilk
 * kaydın sırasıyla dizilir: liste en yeni üstte olduğu için en son proje eklenen ülke başa gelir.
 */
export function groupByCountry<T extends { country: LocalizedText }>(items: T[]): CountryGroup<T>[] {
  const groups = new Map<string, CountryGroup<T>>();
  for (const item of items) {
    const key = item.country.tr.trim().toLocaleLowerCase('tr');
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { key, country: item.country, items: [item] });
  }
  return [...groups.values()];
}
