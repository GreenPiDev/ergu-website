import 'i18next';
import type admin from '../locales/tr/admin.json';
import type catalog from '../locales/tr/catalog.json';
import type certificates from '../locales/tr/certificates.json';
import type common from '../locales/tr/common.json';
import type contact from '../locales/tr/contact.json';
import type gallery from '../locales/tr/gallery.json';
import type knowledge from '../locales/tr/knowledge.json';
import type projects from '../locales/tr/projects.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: {
      admin: typeof admin;
      catalog: typeof catalog;
      certificates: typeof certificates;
      common: typeof common;
      contact: typeof contact;
      gallery: typeof gallery;
      knowledge: typeof knowledge;
      projects: typeof projects;
    };
  }
}
