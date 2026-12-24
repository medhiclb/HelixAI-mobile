/**
 * Les actions que l'IA de l'ordinateur propose et que la personne accepte ou
 * refuse. Le téléphone montre tout ce qui partira ; il ne résume rien.
 */
import {makeAutoObservable, runInAction} from 'mobx';

import {echecDe, liaisonStore, type Echec} from './liaison';
import {suivreFlux} from './flux';

export interface DetailApprobation {
  outil?: string;
  cible?: string;
  cibles?: string[];
  destination?: string;
  destinataire?: string;
  employe?: string;
  surface?: string;
  commande?: string;
  url?: string;
  envoi?: {
    a?: string | string[];
    cc?: string | string[];
    objet?: string;
    corps?: string;
    enReponse?: unknown;
  };
  arguments?: unknown;
  tache?: string;
  texteFinal?: string;
  unique?: boolean;
  horsMachine?: unknown;
  [autre: string]: unknown;
}

export interface DemandeApprobation {
  id: string;
  resume: string;
  detail?: DetailApprobation;
  createdAt: string | number;
}

class ApprobationsStore {
  demandes: DemandeApprobation[] = [];
  /** La liste vient d'être lue et le flux est ouvert : « rien à approuver » est vrai. */
  aJour = false;
  enReponse = new Set<string>();
  echec: Echec | null = null;

  private resolues = new Set<string>();
  private arreter: (() => void) | null = null;

  constructor() {
    makeAutoObservable<this, 'resolues' | 'arreter'>(this, {
      resolues: false,
      arreter: false,
    });
    liaisonStore.surOubli(() => this.cesser());
  }

  suivre() {
    const client = liaisonStore.client;
    if (!client || this.arreter) {
      return;
    }
    this.arreter = suivreFlux(client, '/helix/approbation/evenements', {
      ouvert: () => {
        this.relire();
      },
      coupe: () =>
        runInAction(() => {
          this.aJour = false;
        }),
      recevoir: e =>
        runInAction(() => {
          if (e.type === 'approbation_demandee' && e.id) {
            if (
              !this.resolues.has(e.id) &&
              !this.demandes.some(d => d.id === e.id)
            ) {
              this.demandes.push({
                id: e.id,
                resume: e.resume ?? '',
                detail: e.detail,
                createdAt: e.createdAt,
              });
            }
          } else if (
            e.type === 'approbation_resolue' ||
            e.type === 'approbation_expiree'
          ) {
            // Retenu : une lecture partie juste avant la rapporterait encore.
            this.resolues.add(e.id);
            this.demandes = this.demandes.filter(d => d.id !== e.id);
          }
        }),
    });
  }

  cesser() {
    this.arreter?.();
    this.arreter = null;
    this.demandes = [];
    this.aJour = false;
    this.echec = null;
    this.enReponse.clear();
    this.resolues.clear();
  }

  async relire(): Promise<void> {
    const client = liaisonStore.client;
    if (!client) {
      return;
    }
    const avant = new Set(this.demandes.map(d => d.id));
    try {
      const r = await client.json<{enAttente: DemandeApprobation[]}>(
        '/helix/approbation',
      );
      runInAction(() => {
        if (liaisonStore.client !== client || !Array.isArray(r?.enAttente)) {
          return;
        }
        const lues = r.enAttente.filter(d => !this.resolues.has(d.id));
        // Arrivées par le flux pendant la lecture : elle ne pouvait pas les voir.
        const arrivees = this.demandes.filter(
          d => !avant.has(d.id) && !lues.some(l => l.id === d.id),
        );
        this.demandes = [...lues, ...arrivees];
        this.aJour = true;
        this.echec = null;
      });
    } catch (e) {
      runInAction(() => {
        this.aJour = false;
        this.echec = echecDe(e);
      });
    }
  }

  async repondre(id: string, accord: boolean): Promise<void> {
    const client = liaisonStore.client;
    if (!client || this.enReponse.has(id)) {
      return;
    }
    this.enReponse.add(id);
    try {
      await client.json('/helix/approbation/repondre', {
        methode: 'POST',
        corps: {id, accord},
      });
      runInAction(() => {
        this.resolues.add(id);
        this.demandes = this.demandes.filter(d => d.id !== id);
        this.echec = null;
      });
    } catch (e) {
      // On ne sait pas si l'ordinateur a reçu la réponse : il le dira. La
      // carte ne disparaît pas sur une supposition.
      await this.relire();
      runInAction(() => {
        this.echec = echecDe(e);
      });
    } finally {
      runInAction(() => {
        this.enReponse.delete(id);
      });
    }
  }
}

export const approbationsStore = new ApprobationsStore();
