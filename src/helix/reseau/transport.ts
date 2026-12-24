/**
 * Ce que l'application attend du module natif `HelixReseau` (Swift et Kotlin).
 *
 * `fetch` ne sait ni vérifier la clé d'un certificat auto-signé, ni interdire
 * une redirection, ni rendre une réponse au fil de l'eau : d'où un module à
 * nous, minuscule, et cette couche qui en fait des appels ordinaires.
 */
import {NativeEventEmitter} from 'react-native';
import {Buffer} from 'buffer';

import HelixReseau from '../../specs/NativeHelixReseau';

/**
 * `injoignable` : la connexion ne s'est pas faite, rien n'est parti.
 * `epingle` : une autre machine a répondu, rien n'est parti non plus.
 * `coupe` : la requête était partie, la réponse n'est pas venue entière.
 */
export type CodeErreurReseau =
  | 'injoignable'
  | 'epingle'
  | 'redirection'
  | 'delai'
  | 'coupe'
  | 'annule'
  | 'interne';

export class ErreurReseau extends Error {
  constructor(readonly code: CodeErreurReseau) {
    super(code);
    this.name = 'ErreurReseau';
  }
}

export interface RequeteReseau {
  url: string;
  methode: 'GET' | 'POST' | 'PUT' | 'DELETE';
  entetes: Record<string, string>;
  corps?: string;
  /** Empreinte attendue de la clé publique, ou null : validation du système. */
  epingle: string | null;
  /** Silence le plus long accepté, avant la réponse puis entre deux morceaux. */
  delaiMs: number;
}

export interface SuiviReseau {
  reponse(statut: number, entetes: Record<string, string>): void;
  morceau(octets: Uint8Array): void;
  fin(): void;
  erreur(e: ErreurReseau): void;
}

export interface Transport {
  /** Lance la requête ; la fonction rendue la coupe. Un seul de `fin` ou `erreur` arrive, une fois. */
  ouvrir(requete: RequeteReseau, suivi: SuiviReseau): () => void;
}

/** L'évènement unique du module natif. */
export type EvenementNatif =
  | {
      id: string;
      type: 'reponse';
      statut: number;
      entetes: Record<string, string>;
    }
  | {id: string; type: 'morceau'; donnees: string}
  | {id: string; type: 'fin'}
  | {id: string; type: 'erreur'; code: string};

export interface ModuleHelixReseau {
  requete(
    id: string,
    options: Omit<RequeteReseau, 'epingle'> & {epingle?: string},
  ): void;
  annuler(id: string): void;
}

const CODES: readonly string[] = [
  'injoignable',
  'epingle',
  'redirection',
  'delai',
  'coupe',
  'annule',
  'interne',
];

export class TransportNatif implements Transport {
  private suivis = new Map<string, SuiviReseau>();
  private n = 0;

  constructor(
    private module: ModuleHelixReseau,
    ecouter: (recevoir: (e: EvenementNatif) => void) => void,
  ) {
    ecouter(e => this.recevoir(e));
  }

  ouvrir(requete: RequeteReseau, suivi: SuiviReseau): () => void {
    const id = `r${++this.n}`;
    this.suivis.set(id, suivi);
    const {epingle, ...reste} = requete;
    this.module.requete(id, epingle ? {...reste, epingle} : reste);
    return () => {
      if (!this.suivis.delete(id)) {
        return;
      }
      this.module.annuler(id);
      suivi.erreur(new ErreurReseau('annule'));
    };
  }

  private recevoir(e: EvenementNatif) {
    const suivi = this.suivis.get(e.id);
    if (!suivi) {
      return;
    }
    if (e.type === 'reponse') {
      const entetes: Record<string, string> = {};
      for (const [cle, valeur] of Object.entries(e.entetes ?? {})) {
        entetes[cle.toLowerCase()] = String(valeur);
      }
      suivi.reponse(e.statut, entetes);
    } else if (e.type === 'morceau') {
      suivi.morceau(Buffer.from(e.donnees, 'base64'));
    } else {
      this.suivis.delete(e.id);
      if (e.type === 'fin') {
        suivi.fin();
      } else {
        suivi.erreur(
          new ErreurReseau(
            CODES.includes(e.code) ? (e.code as CodeErreurReseau) : 'interne',
          ),
        );
      }
    }
  }
}

let transport: Transport | null = null;

/** Pour les essais : le même code, contre un vrai serveur, sans téléphone. */
export function remplacerTransport(t: Transport | null) {
  transport = t;
}

export function transportHelix(): Transport {
  if (!transport) {
    if (!HelixReseau) {
      // Fermé par défaut : sans le module, on n'appelle personne plutôt que
      // de passer par `fetch`, qui ne vérifierait pas la clé.
      return {
        ouvrir: (_r, suivi) => {
          suivi.erreur(new ErreurReseau('interne'));
          return () => {};
        },
      };
    }
    const emetteur = new NativeEventEmitter<{HelixReseau: [EvenementNatif]}>(
      HelixReseau,
    );
    transport = new TransportNatif(HelixReseau, recevoir => {
      emetteur.addListener('HelixReseau', recevoir);
    });
  }
  return transport;
}
