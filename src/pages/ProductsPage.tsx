import '../i18n/products';
import { useTranslation } from 'react-i18next';
import { PageHero } from '../components/layout/PageHero/PageHero';
import { ProductIndex } from '../components/products/ProductIndex';
import { ProductOverview } from '../components/products/ProductOverview';
import { PRODUCTS_NAV } from '../content/navigation';

/** Ürün grupları: başlıklı hero, kategori özeti ve her grubu kendi sayfasına bağlayan dizin. */
export function ProductsPage() {
  const { t, i18n } = useTranslation();

  return (
    <>
      <PageHero title={t(PRODUCTS_NAV.labelKey).toLocaleUpperCase(i18n.language)} />
      <ProductOverview />
      <ProductIndex />
    </>
  );
}
