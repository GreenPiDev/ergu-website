import { z } from 'zod';

/**
 * Koleksiyon kayıtlarının iki dilli metinleri. Görsel koleksiyonları (`imageCollection.ts`) ve görselsiz metin
 * koleksiyonları (`textCollection.ts`) aynı alanları kullanır:
 *
 * - `title`: başlık (galeride fotoğraf adı, projelerde proje adı, referanslarda firma veya tesis adı).
 * - `description`: açıklama (projelerde ve referanslarda teknik kapsam).
 * - `country`: ülke. Yalnızca `hasCountry` olan koleksiyonlarda tutulur, sitede kayıtlar buna göre gruplanır.
 *
 * Sınırlar paneldeki formla aynıdır (`src/components/admin/collection/ItemFormDialog.tsx`).
 */
export const TITLE_MAX = 120;
export const DESCRIPTION_MAX = 1000;
export const COUNTRY_MAX = 80;

export const localizedText = (max: number) =>
  z.object({ tr: z.string().trim().max(max).default(''), en: z.string().trim().max(max).default('') });

export type LocalizedText = z.infer<ReturnType<typeof localizedText>>;

/** Kayıtta saklanan metin alanları. */
export const storedTextShape = {
  title: localizedText(TITLE_MAX),
  description: localizedText(DESCRIPTION_MAX),
  country: localizedText(COUNTRY_MAX).optional(),
};

const textInputSchema = z.object(storedTextShape);

export type TextFields = z.infer<typeof textInputSchema>;

export type TextRules = {
  /** Kayıtlar ülke taşır; Türkçe ülke adı zorunludur. */
  hasCountry?: boolean;
  /** Türkçe başlık zorunludur. */
  requireTitle?: boolean;
};

/**
 * İstekteki metinleri koleksiyonun kurallarına göre doğrular. Ülke alanı olmayan koleksiyonda gelen ülke atılır.
 * Geçersizse `null`: çağıran `invalid_request` döner.
 */
export function parseTextInput(body: unknown, rules: TextRules): TextFields | null {
  const parsed = textInputSchema.safeParse(body);
  if (!parsed.success) return null;
  const { title, description, country } = parsed.data;
  if (rules.requireTitle && !title.tr) return null;
  if (!rules.hasCountry) return { title, description };
  if (!country?.tr) return null;
  return { title, description, country };
}
