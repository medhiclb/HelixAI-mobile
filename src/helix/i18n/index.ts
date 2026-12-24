/**
 * Les textes propres à Helix. Le français est la source ; les huit autres
 * catalogues ont exactement les mêmes clés (`src/helix/__tests__/i18n.test.ts`).
 *
 * Ils vivent à part des catalogues d'origine pour que ceux-ci se mettent à
 * jour sans conflit.
 */
import {uiStore} from '../../store/UIStore';

import ar from './ar.json';
import de from './de.json';
import en from './en.json';
import es from './es.json';
import fr from './fr.json';
import hi from './hi.json';
import ja from './ja.json';
import ru from './ru.json';
import zh from './zh.json';

export type CleTexte = keyof typeof fr;

export const catalogues: Record<string, Record<CleTexte, string>> = {
  fr,
  en,
  es,
  de,
  zh,
  ja,
  ar,
  ru,
  hi,
};

/** À appeler dans le rendu d'un composant `observer` : le texte suit alors la langue choisie. */
export function texte(
  cle: CleTexte,
  valeurs?: Record<string, string | number>,
): string {
  const modele = (catalogues[uiStore.language] ?? fr)[cle] ?? fr[cle] ?? cle;
  return valeurs
    ? modele.replace(/\{(\w+)\}/g, (tout, nom) =>
        nom in valeurs ? String(valeurs[nom]) : tout,
      )
    : modele;
}

export const texteExiste = (cle: string): cle is CleTexte => cle in fr;
