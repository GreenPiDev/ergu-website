import enProjects from '../locales/en/projects.json';
import trProjects from '../locales/tr/projects.json';
import i18n from './index';

// Yalnızca projeler ve referanslar sayfalarında kullanılır, sayfaların kendi parçasıyla birlikte yüklenir.
i18n.addResourceBundle('tr', 'projects', trProjects);
i18n.addResourceBundle('en', 'projects', enProjects);
