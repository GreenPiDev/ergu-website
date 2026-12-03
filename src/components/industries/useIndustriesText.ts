import { useTranslation } from 'react-i18next';
import type trIndustries from '../../locales/tr/industries.json';

export type IndustriesBundle = typeof trIndustries;

// Sektörlerin metinleri liste ve nesne olarak kullanıldığı için tek tek anahtar yerine dilin paketinden okunur.
export function useIndustriesText(): IndustriesBundle {
  const { i18n } = useTranslation('industries');
  return i18n.getResourceBundle(i18n.language, 'industries');
}
