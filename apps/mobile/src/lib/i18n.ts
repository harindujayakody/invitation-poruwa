import { getLocales } from 'expo-localization';
import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from '@/locales/en';
import si from '@/locales/si';

export const LANGUAGES = [
  { code: 'si', label: 'සිංහල' },
  { code: 'en', label: 'English' },
] as const;

const device = getLocales()[0]?.languageCode;

const i18n = createInstance();
i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, si: { translation: si } },
  lng: device === 'si' ? 'si' : 'en',
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
});

export default i18n;
