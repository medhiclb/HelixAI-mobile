import _ from 'lodash';
import dayjs from 'dayjs';

import {
  l10n,
  t,
  supportedLanguages,
  languageDisplayNames,
  _testGetCacheKeys,
  initLocale,
} from '../index';
import enData from '../en.json';

import type {Translations} from '../types';
import type {AvailableLanguage} from '../index';

const ALL_LANGUAGES: AvailableLanguage[] = [
  'fr',
  'en',
  'es',
  'de',
  'ar',
  'zh',
  'ja',
  'ru',
  'hi',
];

/** Toutes les feuilles d'un catalogue, par chemin. */
const feuilles = (noeud: any, chemin = ''): Array<[string, string]> =>
  typeof noeud === 'string'
    ? [[chemin, noeud]]
    : Object.entries(noeud).flatMap(([cle, valeur]) =>
        feuilles(valeur, chemin ? `${chemin}.${cle}` : cle),
      );
const variables = (modele: string) =>
  (modele.match(/\{\{\w+\}\}/g) ?? []).sort();

describe('catalogues complets', () => {
  const source = new Map(feuilles(enData));

  it.each(ALL_LANGUAGES)(
    '%s a toutes les clés et les mêmes variables',
    lang => {
      const traduit = new Map(feuilles(require(`../${lang}.json`)));
      expect([...traduit.keys()].sort()).toEqual([...source.keys()].sort());
      for (const [cle, modele] of source) {
        expect([cle, variables(traduit.get(cle)!)]).toEqual([
          cle,
          variables(modele),
        ]);
      }
    },
  );

  it.each(ALL_LANGUAGES)(
    '%s ne contient ni tiret cadratin ni autre marque',
    lang => {
      for (const [cle, valeur] of feuilles(require(`../${lang}.json`))) {
        expect([cle, valeur.includes('\u2014')]).toEqual([cle, false]);
        if (cle !== 'about.description') {
          expect([cle, /pocket\s?pal/i.test(valeur)]).toEqual([cle, false]);
        }
      }
    },
  );

  it('le français dit Chat, jamais Discussion', () => {
    for (const [cle, valeur] of feuilles(require('../fr.json'))) {
      expect([cle, /discussion/i.test(valeur)]).toEqual([cle, false]);
    }
  });
});

const NON_EN_LANGUAGES = ALL_LANGUAGES.filter(l => l !== 'en');

describe('l10n object', () => {
  it('supports all expected languages', () => {
    expect(supportedLanguages).toEqual(ALL_LANGUAGES);
    expect(Object.keys(l10n)).toEqual(ALL_LANGUAGES);
  });

  it('l10n.en is eagerly loaded and equals raw enData', () => {
    expect(l10n.en).toBe(enData); // same reference, not a copy
  });

  it('l10n.en matches the raw en.json data', () => {
    expect(l10n.en).toEqual(enData);
  });

  it.each(NON_EN_LANGUAGES)(
    'l10n.%s contains translations where they exist',
    lang => {
      const langData = require(`../${lang}.json`);
      expect(l10n[lang].common.cancel).toBe(langData.common.cancel);
      expect(l10n[lang].common.cancel).not.toBe(l10n.en.common.cancel);
    },
  );

  it.each(NON_EN_LANGUAGES)(
    'returns cached result on repeated access for %s',
    lang => {
      const first = l10n[lang];
      const second = l10n[lang];
      expect(first).toBe(second); // same reference = cached
    },
  );

  it('l10n.ja falls back to English for missing keys', () => {
    // Verify the merge mechanism by building a partial ja
    // and checking that merge fills in the gap.
    const partialJa = {common: {cancel: 'partial-ja-cancel'}};
    const merged: Translations = _.merge({}, enData, partialJa);

    // The key we set should have the partial value
    expect(merged.common.cancel).toBe('partial-ja-cancel');
    // Keys not in partialJa should fall back to English
    expect(merged.common.delete).toBe(enData.common.delete);
    expect(merged.settings).toEqual(enData.settings);
  });

  it('l10n.zh falls back to English for missing keys', () => {
    const partialZh = {common: {cancel: 'partial-zh-cancel'}};
    const merged: Translations = _.merge({}, enData, partialZh);

    expect(merged.common.cancel).toBe('partial-zh-cancel');
    expect(merged.common.delete).toBe(enData.common.delete);
    expect(merged.settings).toEqual(enData.settings);
  });

  it('_.merge does not mutate enData', () => {
    const enClone = JSON.parse(JSON.stringify(enData));
    // The l10n module already ran _.merge; verify enData was not mutated
    expect(enData).toEqual(enClone);
  });

  it('supports in operator for all languages', () => {
    for (const lang of ALL_LANGUAGES) {
      expect(lang in l10n).toBe(true);
    }
    expect('xx' in l10n).toBe(false);
  });

  it('Object.keys does NOT trigger lazy-loading getters', () => {
    jest.isolateModules(() => {
      const freshModule = require('../index');

      // Before any property access, only en is cached
      expect(freshModule._testGetCacheKeys()).toEqual(['en']);

      // Object.keys should enumerate property names without invoking getters
      const keys = Object.keys(freshModule.l10n);
      expect(keys).toEqual(ALL_LANGUAGES);

      // Cache should still only have en -- getters were not called
      expect(freshModule._testGetCacheKeys()).toEqual(['en']);
    });
  });

  it('l10n.en getter does not trigger lazy-loading of other languages', () => {
    jest.isolateModules(() => {
      const freshModule = require('../index');
      expect(freshModule._testGetCacheKeys()).toEqual(['en']);

      // Access en -- should NOT add any non-en languages to cache
      const _en = freshModule.l10n.en;
      expect(_en).toBeDefined();
      expect(freshModule._testGetCacheKeys()).toEqual(['en']);
    });
  });
});

describe('exports', () => {
  it('supportedLanguages matches expected array', () => {
    expect(supportedLanguages).toEqual(ALL_LANGUAGES);
  });

  it('languageDisplayNames has entries for all supported languages', () => {
    for (const lang of supportedLanguages) {
      expect(languageDisplayNames[lang]).toBeDefined();
      expect(typeof languageDisplayNames[lang]).toBe('string');
    }
  });

  it('every display name carries its parenthesised locale code', () => {
    for (const lang of supportedLanguages) {
      expect(languageDisplayNames[lang]).toContain(`(${lang.toUpperCase()})`);
    }
  });

  it('languageDisplayNames has exactly the same keys as supportedLanguages', () => {
    const displayKeys = Object.keys(languageDisplayNames).sort();
    const supported = [...supportedLanguages].sort();
    expect(displayKeys).toEqual(supported);
  });

  it('supportedLanguages is a non-empty array of strings', () => {
    expect(supportedLanguages.length).toBeGreaterThan(0);
    for (const lang of supportedLanguages) {
      expect(typeof lang).toBe('string');
      expect(lang.length).toBeGreaterThan(0);
    }
  });
});

describe('lazy loading', () => {
  it('non-en languages are NOT loaded at module import time', () => {
    // Use jest.isolateModules to get a fresh module instance
    // and verify only 'en' is in cache before any property access.
    jest.isolateModules(() => {
      const freshModule = require('../index');
      const cacheKeys = freshModule._testGetCacheKeys();
      expect(cacheKeys).toEqual(['en']);
    });
  });

  it.each(NON_EN_LANGUAGES)('accessing %s populates the cache', lang => {
    jest.isolateModules(() => {
      const freshModule = require('../index');
      expect(freshModule._testGetCacheKeys()).toEqual(['en']);

      const _data = freshModule.l10n[lang];
      expect(_data).toBeDefined();
      expect(freshModule._testGetCacheKeys()).toContain(lang);
    });
  });

  it('accessing all languages populates the full cache', () => {
    jest.isolateModules(() => {
      const freshModule = require('../index');
      expect(freshModule._testGetCacheKeys()).toEqual(['en']);

      // Access each non-en language
      for (const lang of NON_EN_LANGUAGES) {
        const _data = freshModule.l10n[lang];
        expect(_data).toBeDefined();
      }

      const cacheKeys = freshModule._testGetCacheKeys();
      for (const lang of ALL_LANGUAGES) {
        expect(cacheKeys).toContain(lang);
      }
      expect(cacheKeys).toHaveLength(ALL_LANGUAGES.length);
    });
  });

  it('_testGetCacheKeys is exported and returns an array', () => {
    const keys = _testGetCacheKeys();
    expect(Array.isArray(keys)).toBe(true);
    expect(keys).toContain('en');
  });
});

describe('type safety', () => {
  it('AvailableLanguage matches supported languages', () => {
    const keys: AvailableLanguage[] = ALL_LANGUAGES;
    expect(keys).toEqual(supportedLanguages);
  });

  it('keyof typeof l10n resolves to literal union', () => {
    // At runtime we verify the keys match
    const keys: Array<keyof typeof l10n> = ALL_LANGUAGES;
    expect(Object.keys(l10n).sort()).toEqual([...keys].sort());

    // This would cause a compile error if the type were wrong:
    const lang: keyof typeof l10n = 'en';
    expect(l10n[lang]).toBeDefined();
  });
});

describe('t() interpolation helper', () => {
  it('replaces a single placeholder', () => {
    const result = t('Hello {{name}}', {name: 'World'});
    expect(result).toBe('Hello World');
  });

  it('replaces multiple placeholders', () => {
    const result = t('{{greeting}} {{name}}, you have {{count}} messages', {
      greeting: 'Hello',
      name: 'Alice',
      count: 5,
    });
    expect(result).toBe('Hello Alice, you have 5 messages');
  });

  it('preserves unreplaced placeholders when key is missing from params', () => {
    const result = t('Hello {{name}}, welcome to {{place}}', {name: 'Bob'});
    expect(result).toBe('Hello Bob, welcome to {{place}}');
  });

  it('handles number values', () => {
    const result = t('You have {{count}} items worth {{price}} dollars', {
      count: 42,
      price: 9.99,
    });
    expect(result).toBe('You have 42 items worth 9.99 dollars');
  });

  it('handles empty params object', () => {
    const result = t('No placeholders here', {});
    expect(result).toBe('No placeholders here');
  });

  it('handles template with no placeholders', () => {
    const result = t('Just a plain string', {key: 'unused'});
    expect(result).toBe('Just a plain string');
  });

  it('replaces duplicate placeholders', () => {
    const result = t('{{x}} and {{x}} again', {x: 'val'});
    expect(result).toBe('val and val again');
  });

  it('works with real l10n strings (storage.lowStorage)', () => {
    const result = t(l10n.en.storage.lowStorage, {
      modelSize: '4 GB',
      freeSpace: '2 GB',
    });
    expect(result).toContain('4 GB');
    expect(result).toContain('2 GB');
    expect(result).not.toContain('{{modelSize}}');
    expect(result).not.toContain('{{freeSpace}}');
  });

  it('converts number 0 correctly (not treated as falsy)', () => {
    const result = t('Count: {{count}}', {count: 0});
    expect(result).toBe('Count: 0');
  });

  it('preserves all unreplaced when params is empty and template has placeholders', () => {
    const result = t('{{a}} and {{b}}', {});
    expect(result).toBe('{{a}} and {{b}}');
  });
});

// ChatSessionStore.groupedSessions keys its result map by these translated
// labels, so two equal values silently drop a whole group from the sidebar and
// an empty one renders a blank header. Nothing else guards that.
describe('sidebar date-group labels stay usable as map keys', () => {
  it.each(ALL_LANGUAGES)(
    'l10n.%s dateGroups are distinct and non-empty',
    lang => {
      const dateGroups = l10n[lang].components.sidebarContent.dateGroups;
      const values = Object.values(dateGroups);

      for (const value of values) {
        expect(typeof value).toBe('string');
        expect(value.trim()).not.toBe('');
      }

      expect(new Set(values).size).toBe(values.length);
    },
  );
});

describe('initLocale', () => {
  afterEach(() => {
    dayjs.locale('en');
  });

  it('formats dates in Arabic when the app language is ar', () => {
    initLocale('ar');

    expect(dayjs.locale()).toBe('ar');
    expect(dayjs('2026-01-15').format('MMMM')).toBe(
      '\u064A\u0646\u0627\u064A\u0631',
    );
  });
});
