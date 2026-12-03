import enIndustries from '../locales/en/industries.json';
import trIndustries from '../locales/tr/industries.json';
import i18n from './index';

// Metinler uzun olduğu için ana pakete girmez, endüstri sayfalarının kendi parçasıyla birlikte yüklenir.
i18n.addResourceBundle('tr', 'industries', trIndustries);
i18n.addResourceBundle('en', 'industries', enIndustries);
