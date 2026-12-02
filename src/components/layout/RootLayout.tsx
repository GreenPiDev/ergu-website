import { useEffect, useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation } from 'react-router';
import { useSiteStats } from '../../analytics/useSiteStats';
import { HOME_PATH, MAIN_CONTENT_ID } from '../../content/navigation';
import { getLocaleFromPathname, stripLocale } from '../../i18n/locale';
import { SmoothScrollProvider } from '../../providers/SmoothScrollProvider';
import { CustomCursor } from '../ui/CustomCursor/CustomCursor';
import { Footer } from './Footer/Footer';
import { Header } from './Header/Header';
import { PageTransition } from './PageTransition/PageTransition';
import styles from './RootLayout.module.css';

export function RootLayout() {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const locale = getLocaleFromPathname(pathname);
  const isHome = stripLocale(pathname) === HOME_PATH;

  useSiteStats(stripLocale(pathname), locale);

  // Dilin tek doğruluk kaynağı URL'dir.
  useLayoutEffect(() => {
    void i18n.changeLanguage(locale);
    document.documentElement.lang = locale;
  }, [i18n, locale]);

  useEffect(() => {
    // Geliştirme sunucusunda sekme canlı siteden ayırt edilsin diye başa (Dev) eklenir. Yayın derlemesinde yoktur.
    document.title = import.meta.env.DEV ? `(Dev) ${t('meta.title')}` : t('meta.title');
  }, [t]);

  return (
    <SmoothScrollProvider>
      <a className={styles.skipLink} href={`#${MAIN_CONTENT_ID}`}>
        {t('a11y.skipToContent')}
      </a>
      <Header />
      <main id={MAIN_CONTENT_ID} tabIndex={-1}>
        <Outlet />
      </main>
      {/* Ana sayfa 3D şehirle biter, footer diğer sayfalarda görünür. */}
      {!isHome && <Footer />}
      <CustomCursor />
      <PageTransition />
    </SmoothScrollProvider>
  );
}
