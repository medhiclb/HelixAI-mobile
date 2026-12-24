/**
 * Le téléphone est-il relié à un ordinateur, et lui parle-t-il en ce moment ?
 *
 * Deux règles tiennent tout le fichier : une panne de réseau n'efface jamais
 * rien, et un retrait décidé sur l'ordinateur efface tout, tout de suite.
 */
import {makeAutoObservable, runInAction} from 'mobx';
import {Platform} from 'react-native';

import {
  garderLiaison,
  lireLiaison,
  oublierLiaison,
  type Liaison,
} from '../coffre';
import {lireLien, type RaisonLien} from '../lien';
import {ClientHelix, ErreurInstance} from '../reseau/client';
import {ErreurReseau, transportHelix} from '../reseau/transport';

export type Connexion =
  | 'inconnue'
  | 'essai'
  | 'jointe'
  | 'injoignable'
  | 'autre-machine';

/** Ce que l'écran dit quand un geste échoue : une clé de texte, ou la phrase de l'instance. */
export type Echec =
  | {type: 'lien'; raison: RaisonLien}
  | {type: 'reseau'; code: ErreurReseau['code']}
  | {type: 'instance'; message: string; code?: string; statut: number}
  | {type: 'interne'};

export function echecDe(e: unknown): Echec {
  if (e instanceof ErreurReseau) {
    return {type: 'reseau', code: e.code};
  }
  if (e instanceof ErreurInstance) {
    return {
      type: 'instance',
      message: e.message,
      code: e.code,
      statut: e.statut,
    };
  }
  return {type: 'interne'};
}

class LiaisonStore {
  liaison: Liaison | null = null;
  /** Le trousseau a été lu : avant, « non relié » ne se dit pas. */
  pret = false;
  /** Le trousseau n'a pas pu être lu : ce n'est pas « aucun ordinateur ». */
  illisible = false;
  connexion: Connexion = 'inconnue';
  /** Le nom de l'ordinateur qui a retiré ce téléphone, tant que la personne ne l'a pas lu. */
  retirePar: string | null = null;
  /** Un lien reçu (QR code, adresse ouverte), en attente de l'accord de la personne. */
  lienRecu: string | null = null;

  client: ClientHelix | null = null;
  langue: () => string = () => 'fr';
  private aVider: (() => void)[] = [];

  constructor() {
    makeAutoObservable<this, 'aVider'>(this, {
      client: false,
      langue: false,
      aVider: false,
    });
  }

  get relie(): boolean {
    return this.liaison !== null;
  }

  /** Chaque store qui garde des données de l'instance s'inscrit ici pour être vidé avec le lien. */
  surOubli(vider: () => void) {
    this.aVider.push(vider);
  }

  async charger(): Promise<void> {
    try {
      const l = await lireLiaison();
      runInAction(() => {
        this.illisible = false;
        this.pret = true;
        if (l) {
          this.ouvrir(l);
        }
      });
    } catch {
      runInAction(() => {
        this.pret = true;
        this.illisible = true;
      });
    }
  }

  private ouvrir(l: Liaison) {
    this.liaison = l;
    const client: ClientHelix = new ClientHelix(transportHelix(), {
      adresses: l.adresses.slice(),
      empreinte: l.empreinte,
      derniere: l.derniere,
      jeton: l.jeton,
      seance: l.seance,
      langue: () => this.langue(),
      surAdresse: adresse => {
        if (this.liaison && this.client === client) {
          runInAction(() => {
            this.liaison = {...this.liaison!, derniere: adresse};
            this.connexion = 'jointe';
          });
          // Un confort, pas une donnée : si le trousseau refuse, on réessaiera les adresses dans l'ordre.
          garderLiaison(this.liaison!).catch(() => {});
        }
      },
      surRetrait: () => {
        if (this.client === client) {
          this.oublier(l.machine).catch(() => {});
        }
      },
    });
    this.client = client;
  }

  recevoirLien(texte: string) {
    this.lienRecu = texte;
  }

  oublierLienRecu() {
    this.lienRecu = null;
  }

  lireRetrait() {
    this.retirePar = null;
  }

  /** Relie ce téléphone ; rend l'échec à dire, ou null. */
  async relier(texte: string, nom: string): Promise<Echec | null> {
    const lu = lireLien(texte);
    if (!lu.ok) {
      return {type: 'lien', raison: lu.raison};
    }
    const {code, machine, empreinte, adresses} = lu.lien;
    let trouvee: string | null = null;
    const provisoire = new ClientHelix(transportHelix(), {
      adresses,
      empreinte,
      langue: () => this.langue(),
      surAdresse: a => {
        trouvee = a;
      },
    });
    try {
      const r = await provisoire.json<any>('/helix/telephones/relier', {
        methode: 'POST',
        corps: {
          code,
          nom,
          plateforme: Platform.OS === 'ios' ? 'ios' : 'android',
        },
      });
      if (
        typeof r?.jeton !== 'string' ||
        typeof r?.seance !== 'string' ||
        !r.compte?.id
      ) {
        return {type: 'interne'};
      }
      const l: Liaison = {
        machine,
        empreinte,
        adresses,
        derniere: trouvee,
        jeton: r.jeton,
        seance: r.seance,
        expire: r.expire,
        compte: {
          id: String(r.compte.id),
          email: String(r.compte.email ?? ''),
          fullName: String(r.compte.fullName ?? ''),
          ...(typeof r.compte.organisationId === 'string'
            ? {organisationId: r.compte.organisationId}
            : {}),
        },
        produit: String(r.produit ?? ''),
      };
      this.viderTout();
      await garderLiaison(l);
      runInAction(() => {
        this.retirePar = null;
        this.lienRecu = null;
        this.illisible = false;
        this.pret = true;
        this.ouvrir(l);
        this.connexion = 'jointe';
      });
      return null;
    } catch (e) {
      return echecDe(e);
    }
  }

  /** Demande si l'ordinateur répond, et si ce téléphone y est toujours. */
  async verifier(): Promise<void> {
    const client = this.client;
    if (!client) {
      return;
    }
    this.connexion = 'essai';
    client.oublierAdresse();
    let etat: Connexion;
    try {
      await client.json('/helix/taches-programmees');
      etat = 'jointe';
    } catch (e) {
      etat =
        e instanceof ErreurInstance
          ? 'jointe'
          : e instanceof ErreurReseau && e.code === 'epingle'
            ? 'autre-machine'
            : 'injoignable';
    }
    runInAction(() => {
      if (this.client === client) {
        this.connexion = etat;
      }
    });
  }

  /**
   * La personne retire ce téléphone. On prévient l'ordinateur d'abord ; s'il
   * ne répond pas, on efface quand même ici et on le dit : la séance reste à
   * retirer là-bas.
   */
  async quitter(): Promise<{prevenu: boolean}> {
    let prevenu = false;
    try {
      await this.client?.json('/helix/telephones/quitter', {
        methode: 'POST',
        corps: {},
        delaiMs: 8_000,
      });
      prevenu = true;
    } catch {}
    await this.oublier(null);
    return {prevenu};
  }

  private viderTout() {
    this.client = null;
    this.liaison = null;
    this.connexion = 'inconnue';
    for (const vider of this.aVider) {
      vider();
    }
  }

  private async oublier(retirePar: string | null) {
    runInAction(() => {
      this.viderTout();
      this.retirePar = retirePar;
    });
    await oublierLiaison();
  }
}

export const liaisonStore = new LiaisonStore();
