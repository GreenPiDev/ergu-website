import { useTranslation } from 'react-i18next';
import type { ProductId } from '../../content/products';
import type trProducts from '../../locales/tr/products.json';

export type ProductText = {
  /** "Nedir?" bölümü; bazı ürünlerde birden çok alt başlık var (ör. UPS ve Redresör), bazılarında başlık yok. */
  intro: { heading?: string; paragraphs: string[] }[];
  highlights: { heading: string; paragraphs: string[]; items: { title: string; text: string }[] };
  faq: { heading: string; items: { question: string; answer: string[] }[] };
};

type ProductsBundle = Omit<typeof trProducts, 'items'> & { items: Record<ProductId, ProductText> };

// Ürünlerin yapısı birbirinden farklı olduğu için metinler tek tek anahtar yerine dilin paketinden okunur.
export function useProductsText(): ProductsBundle {
  const { i18n } = useTranslation('products');
  return i18n.getResourceBundle(i18n.language, 'products');
}
