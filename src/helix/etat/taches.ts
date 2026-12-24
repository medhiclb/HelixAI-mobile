/** Les tâches programmées de l'ordinateur et leurs comptes rendus. */
import {makeAutoObservable, runInAction} from 'mobx';

import {echecDe, liaisonStore, type Echec} from './liaison';

export interface ExecutionTache {
  quand: string | number;
  ok: boolean;
  resultat: string;
  dureeMs?: number;
  agent?: string;
}

export interface TacheProgrammee {
  id: string;
  titre: string;
  consigne: string;
  rythme: {
    type: 'jour' | 'jours-ouvres' | 'semaine' | 'mois' | 'jusqu-au-bout';
    jour?: number;
  };
  heure?: string;
  active: boolean;
  prochaine?: string | number | null;
  enCours?: boolean;
  raison?: string;
  executions?: ExecutionTache[];
}

class TachesStore {
  taches: TacheProgrammee[] = [];
  lues = false;
  chargement = false;
  echec: Echec | null = null;
  enLancement = new Set<string>();

  constructor() {
    makeAutoObservable(this);
    liaisonStore.surOubli(() => this.vider());
  }

  vider() {
    this.taches = [];
    this.lues = false;
    this.chargement = false;
    this.echec = null;
    this.enLancement.clear();
  }

  async charger(): Promise<void> {
    const client = liaisonStore.client;
    if (!client) {
      return;
    }
    this.chargement = true;
    try {
      const r = await client.json<{taches: TacheProgrammee[]}>(
        '/helix/taches-programmees',
      );
      runInAction(() => {
        if (liaisonStore.client === client && Array.isArray(r?.taches)) {
          this.taches = r.taches;
          this.lues = true;
          this.echec = null;
        }
      });
    } catch (e) {
      runInAction(() => {
        this.echec = echecDe(e);
      });
    } finally {
      runInAction(() => {
        this.chargement = false;
      });
    }
  }

  async lancer(id: string): Promise<void> {
    const client = liaisonStore.client;
    if (!client || this.enLancement.has(id)) {
      return;
    }
    this.enLancement.add(id);
    let echec: Echec | null = null;
    try {
      // La réponse vient quand la tâche est finie : cela peut être long.
      await client.json(
        `/helix/taches-programmees/${encodeURIComponent(id)}/lancer`,
        {
          methode: 'POST',
          corps: {},
          delaiMs: 30 * 60_000,
        },
      );
    } catch (e) {
      echec = echecDe(e);
    }
    runInAction(() => {
      this.enLancement.delete(id);
    });
    await this.charger();
    if (echec) {
      runInAction(() => {
        this.echec = echec;
      });
    }
  }

  async activer(id: string, active: boolean): Promise<void> {
    const client = liaisonStore.client;
    if (!client) {
      return;
    }
    let echec: Echec | null = null;
    try {
      await client.json(`/helix/taches-programmees/${encodeURIComponent(id)}`, {
        methode: 'POST',
        corps: {active},
      });
    } catch (e) {
      echec = echecDe(e);
    }
    await this.charger();
    if (echec) {
      runInAction(() => {
        this.echec = echec;
      });
    }
  }
}

export const tachesStore = new TachesStore();
