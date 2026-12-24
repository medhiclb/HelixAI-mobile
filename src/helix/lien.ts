/**
 * Le lien du QR code affiché par l'ordinateur (docs/CONTRAT-HELIX.md) :
 * `helixai://relier#v=1&c=<CODE>&n=<machine>&e=<empreinte>&a=<url>&a=<url>`.
 *
 * Tout est dans le fragment. Ce texte contient un code qui vaut une séance :
 * il ne s'écrit dans aucun journal, et une erreur ne le recopie jamais.
 */

export interface LienHelix {
  code: string;
  machine: string;
  /** SHA-256 (hexadécimal minuscule) de la clé publique, ou null : certificat reconnu par le système. */
  empreinte: string | null;
  adresses: string[];
}

export type RaisonLien =
  | 'pas-un-lien'
  | 'version'
  | 'code'
  | 'empreinte'
  | 'adresse';

export type LectureLien =
  | {ok: true; lien: LienHelix}
  | {ok: false; raison: RaisonLien};

const ADRESSES_MAX = 4;
const PREFIXE = /^helixai:\/\/relier\/?#/i;

/** Un lien `helixai://relier`, bon ou mauvais : assez pour savoir à qui le confier. */
export const estLienHelix = (texte: string | null | undefined): boolean =>
  !!texte && /^\s*helixai:\/\/relier/i.test(texte);

/**
 * Décodage fait à la main : `URL` et `URLSearchParams` de React Native ne
 * suivent pas toutes les versions d'Android sur un schéma inconnu, et ce lien
 * décide de la machine à laquelle le téléphone fera confiance.
 */
function champs(fragment: string): [string, string][] {
  return fragment
    .split('&')
    .filter(Boolean)
    .map(paire => {
      const i = paire.indexOf('=');
      const [cle, valeur] =
        i < 0 ? [paire, ''] : [paire.slice(0, i), paire.slice(i + 1)];
      return [
        decodeURIComponent(cle.replace(/\+/g, ' ')),
        decodeURIComponent(valeur.replace(/\+/g, ' ')),
      ];
    });
}

const HOTE =
  /^(?:\[[0-9a-f:.]+\]|[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?)(?::(\d{1,5}))?$/i;

/** Origine nettoyée (`https://hote:port`), ou null si l'adresse ne se suit pas. */
export function adresseValide(brute: string): string | null {
  const m = /^(https?):\/\/([^/?#\\@\s]+)\/?$/i.exec(brute.trim());
  if (!m) {
    return null;
  }
  const schema = m[1].toLowerCase();
  const hote = HOTE.exec(m[2]);
  if (!hote || (hote[1] !== undefined && !(+hote[1] > 0 && +hote[1] < 65536))) {
    return null;
  }
  // http en clair : seulement pour les essais, sur la machine elle-même.
  if (
    schema === 'http' &&
    !/^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(m[2])
  ) {
    return null;
  }
  return `${schema}://${m[2].toLowerCase()}`;
}

// Un nom de machine s'affiche : ni caractère de contrôle, ni marque qui
// retournerait le sens du texte.
const INVISIBLES =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g;

export function lireLien(texte: string): LectureLien {
  const net = texte.trim();
  if (!PREFIXE.test(net) || net.length > 4000) {
    return {ok: false, raison: 'pas-un-lien'};
  }
  let paires: [string, string][];
  try {
    paires = champs(net.slice(net.indexOf('#') + 1));
  } catch {
    return {ok: false, raison: 'pas-un-lien'};
  }
  const un = (cle: string) => paires.find(([c]) => c === cle)?.[1];
  if (un('v') !== '1') {
    return {ok: false, raison: 'version'};
  }
  const code = (un('c') ?? '').toUpperCase();
  if (!/^(?:[A-Z0-9]{4}-){3}[A-Z0-9]{4}$/.test(code)) {
    return {ok: false, raison: 'code'};
  }
  // Une empreinte présente mais illisible n'est pas « absente » : la prendre
  // pour telle ferait accepter n'importe quel certificat reconnu.
  const e = un('e');
  if (e !== undefined && !/^[0-9a-f]{64}$/.test(e)) {
    return {ok: false, raison: 'empreinte'};
  }
  const brutes = paires.filter(([c]) => c === 'a').map(([, v]) => v);
  const adresses = brutes.map(adresseValide);
  if (
    adresses.length === 0 ||
    adresses.length > ADRESSES_MAX ||
    adresses.some(a => a === null)
  ) {
    return {ok: false, raison: 'adresse'};
  }
  return {
    ok: true,
    lien: {
      code,
      machine: (un('n') ?? '').replace(INVISIBLES, ' ').trim().slice(0, 40),
      empreinte: e ?? null,
      adresses: [...new Set(adresses as string[])],
    },
  };
}
