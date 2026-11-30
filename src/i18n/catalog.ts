import enCatalog from '../locales/en/catalog.json';
import trCatalog from '../locales/tr/catalog.json';
import i18n from './index';

// Yalnızca e-katalog sayfasında kullanılır, sayfanın kendi parçasıyla birlikte yüklenir.
i18n.addResourceBundle('tr', 'catalog', trCatalog);
i18n.addResourceBundle('en', 'catalog', enCatalog);
