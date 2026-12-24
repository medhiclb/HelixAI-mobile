import {Alert, I18nManager} from 'react-native';

import {supportedLanguages} from '../../locales';
import {catalogues} from '../i18n';
import {langueParDefaut, suivreLeSens} from '../langue';

const variables = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort();

describe('les textes de Helix', () => {
  it('existent dans les neuf langues de l’application', () => {
    expect(Object.keys(catalogues).sort()).toEqual(
      [...supportedLanguages].sort(),
    );
  });

  it.each(Object.keys(catalogues))('%s : complet, mêmes variables', langue => {
    const source = catalogues.fr as Record<string, string>;
    const c = catalogues[langue] as Record<string, string>;
    expect(Object.keys(c).sort()).toEqual(Object.keys(source).sort());
    for (const [cle, valeur] of Object.entries(c)) {
      expect([cle, valeur.trim() !== '']).toEqual([cle, true]);
      expect([cle, variables(valeur)]).toEqual([cle, variables(source[cle])]);
      expect([cle, valeur.includes('\u2014')]).toEqual([cle, false]);
    }
  });

  it('dit « Chat », jamais « Discussion »', () => {
    expect(JSON.stringify(catalogues.fr)).not.toMatch(/discussion/i);
  });
});

describe('la langue du téléphone', () => {
  it.each([
    ['fr-CA', 'fr'],
    ['zh-Hant-TW', 'zh'],
    ['hi_IN', 'hi'],
    ['ar', 'ar'],
    ['pt-BR', 'fr'],
    ['', 'fr'],
  ])('%s donne %s', (locale, langue) => {
    expect(langueParDefaut(locale)).toBe(langue);
  });

  it('retourne l’écran pour l’arabe et prévient une fois', () => {
    const force = jest.spyOn(I18nManager, 'forceRTL').mockImplementation();
    const alerte = jest.spyOn(Alert, 'alert').mockImplementation();
    suivreLeSens('ar', {titre: 'T', texte: 'X'});
    expect(force).toHaveBeenLastCalledWith(true);
    expect(alerte).toHaveBeenCalledWith('T', 'X');
    suivreLeSens('fr', {titre: 'T', texte: 'X'});
    expect(force).toHaveBeenLastCalledWith(false);
    expect(alerte).toHaveBeenCalledTimes(1);
  });
});
