/** Un échec en une phrase : celle de l'instance si elle en a une, sinon la nôtre. */
import type {Echec} from './etat/liaison';
import {texte, texteExiste} from './i18n';

export function direEchec(e: Echec): string {
  switch (e.type) {
    case 'lien':
      return texte(`echec.lien.${e.raison}`);
    case 'reseau': {
      const cle = `echec.reseau.${e.code}`;
      return texteExiste(cle) ? texte(cle) : texte('echec.interne');
    }
    case 'instance':
      if (e.code === 'code-inconnu') {
        return texte('echec.code-inconnu');
      }
      return e.message || texte('echec.instance', {statut: e.statut});
    default:
      return texte('echec.interne');
  }
}
