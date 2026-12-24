import _ from 'lodash';
import dayjs from 'dayjs';

import enData from './en.json';

import type {Translations} from './types';

// ─── Language Registry (single source of truth) ──────────────────────
// Les neuf langues de HelixAI, le français en tête : c'est la langue source.
// En ajouter une : 1) l'inscrire ici, 2) poser son JSON dans src/locales/,
// 3) requireLanguageData(), 4) l'accès dans l10n, 5) dayjs dans initLocale(),
// 6) son catalogue dans src/helix/i18n.
const languageRegistry = {
  fr: {displayName: 'Français (FR)'},
  en: {displayName: 'English (EN)'},
  es: {displayName: 'Español (ES)'},
  de: {displayName: 'Deutsch (DE)'},
  ar: {displayName: 'العربية (AR)'},
  zh: {displayName: '中文 (ZH)'},
  ja: {displayName: '日本語 (JA)'},
  ru: {displayName: 'Русский (RU)'},
  hi: {displayName: 'हिन्दी (HI)'},
} as const;

export type AvailableLanguage = keyof typeof languageRegistry;
export const supportedLanguages = Object.keys(
  languageRegistry,
) as AvailableLanguage[];

export const languageDisplayNames: Record<AvailableLanguage, string> = {
  fr: languageRegistry.fr.displayName,
  en: languageRegistry.en.displayName,
  es: languageRegistry.es.displayName,
  de: languageRegistry.de.displayName,
  ar: languageRegistry.ar.displayName,
  zh: languageRegistry.zh.displayName,
  ja: languageRegistry.ja.displayName,
  ru: languageRegistry.ru.displayName,
  hi: languageRegistry.hi.displayName,
};

// ─── Lazy Loading ────────────────────────────────────────────────────
const cache: Partial<Record<AvailableLanguage, Translations>> = {
  en: enData,
};

// Metro bundles these at build time, but JS doesn't parse them until require() is called
function requireLanguageData(lang: AvailableLanguage): object | null {
  switch (lang) {
    case 'fr':
      return require('./fr.json');
    case 'es':
      return require('./es.json');
    case 'de':
      return require('./de.json');
    case 'ar':
      return require('./ar.json');
    case 'zh':
      return require('./zh.json');
    case 'ja':
      return require('./ja.json');
    case 'ru':
      return require('./ru.json');
    case 'hi':
      return require('./hi.json');
    default:
      return null;
  }
}

function getTranslations(lang: AvailableLanguage): Translations {
  if (cache[lang]) {
    return cache[lang]!;
  }
  const langData = requireLanguageData(lang);
  const merged: Translations = langData
    ? _.merge({}, enData, langData)
    : enData;
  cache[lang] = merged;
  return merged;
}

// Expose cache keys for testing lazy-loading behavior
export function _testGetCacheKeys(): string[] {
  return Object.keys(cache);
}

// ─── Getter-based l10n object ────────────────────────────────────────
// Looks like {en: Translations, fr: Translations, ...} but only loads
// non-en languages on first property access.
export const l10n = {
  get fr(): Translations {
    return getTranslations('fr');
  },
  get en(): Translations {
    return enData;
  },
  get es(): Translations {
    return getTranslations('es');
  },
  get de(): Translations {
    return getTranslations('de');
  },
  get ar(): Translations {
    return getTranslations('ar');
  },
  get zh(): Translations {
    return getTranslations('zh');
  },
  get ja(): Translations {
    return getTranslations('ja');
  },
  get ru(): Translations {
    return getTranslations('ru');
  },
  get hi(): Translations {
    return getTranslations('hi');
  },
};

// ─── Interpolation helper ────────────────────────────────────────────
/**
 * Typed interpolation helper.
 * Replaces all {{placeholder}} patterns in the template with values from the params object.
 *
 * @example
 * t(l10n.en.storage.lowStorage, { modelSize: '4 GB', freeSpace: '2 GB' })
 * // => 'Storage low! Model 4 GB > 2 GB free'
 */
export function t(
  template: string,
  params: Record<string, string | number>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key) =>
    String(params[key] ?? `{{${key}}}`),
  );
}

// ─── Dayjs locale ───────────────────────────────────────────────────
export const initLocale = (locale?: AvailableLanguage) => {
  const locales: Record<AvailableLanguage, unknown> = {
    fr: require('dayjs/locale/fr'),
    en: require('dayjs/locale/en'),
    es: require('dayjs/locale/es'),
    de: require('dayjs/locale/de'),
    ar: require('dayjs/locale/ar'),
    zh: require('dayjs/locale/zh'),
    ja: require('dayjs/locale/ja'),
    ru: require('dayjs/locale/ru'),
    hi: require('dayjs/locale/hi'),
  };

  locale ? locales[locale] : locales.en;
  dayjs.locale(locale);
};
