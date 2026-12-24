/**
 * L'agent de code de l'ordinateur, suivi depuis le téléphone.
 *
 * Les fichiers et les commandes restent là-bas : ici on lit ce que l'agent
 * fait, on lui parle, on l'arrête.
 */
import {makeAutoObservable, runInAction} from 'mobx';

import {ErreurInstance} from '../reseau/client';
import {chatsStore} from './chats';
import {suivreFlux} from './flux';
import {echecDe, liaisonStore, type Echec} from './liaison';

export interface SessionCode {
  id: string;
  titre: string;
  dossier: string;
  vps?: string;
  creee: string;
  maj: string;
  enCours?: boolean;
}

export interface ActionCode {
  callID: string;
  tool: string;
  input: Record<string, unknown>;
  etat: 'encours' | 'fini' | 'echec';
  apercu?: string;
}

export interface TourCode {
  role: 'user' | 'assistant';
  texte: string;
  raisonnement?: string;
  outils: ActionCode[];
}

export interface EvenementCode {
  type?: string;
  data?: Record<string, any>;
  durable?: {seq?: number};
}

/** Ce que l'écran dit pendant que l'agent travaille : une clé de texte, ou une phrase de l'instance. */
export type StatutCode =
  | {
      cle:
        | 'lecture'
        | 'attente'
        | 'chargement'
        | 'reflexion'
        | 'ecriture'
        | 'outil'
        | 'resume'
        | 'nouvelEssai';
    }
  | {message: string};

export type FinCode =
  | {type: 'erreur'; message: string}
  | {type: 'note'; cle: 'longueur' | 'filtre' | 'erreurModele' | 'sansFin'}
  | {type: 'arret'};

export interface EtatTour {
  tours: TourCode[];
  statut: StatutCode | null;
  enCours: boolean;
  fin: FinCode | null;
}

const messageErreur = (e: any): string =>
  typeof e === 'string'
    ? e
    : String(e?.data?.message ?? e?.message ?? e?.name ?? '');

const objet = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};

/** Applique un évènement du tour en cours. Ce qu'on ne connaît pas ne change rien. */
export function appliquerCode(e: EtatTour, brut: EvenementCode): void {
  const d = brut.data ?? {};
  const reponse = (): TourCode => {
    const dernier = e.tours[e.tours.length - 1];
    if (dernier?.role === 'assistant') {
      return dernier;
    }
    e.tours.push({role: 'assistant', texte: '', outils: []});
    return e.tours[e.tours.length - 1];
  };
  const terminer = (fin: FinCode | null) => {
    e.enCours = false;
    e.statut = null;
    e.fin = fin;
    for (const t of e.tours) {
      for (const a of t.outils) {
        if (a.etat === 'encours') {
          a.etat = fin ? 'echec' : 'fini';
        }
      }
    }
  };
  const finirOutil = (ok: boolean, apercu: string) => {
    for (const t of e.tours) {
      const a = t.outils.find(o => o.callID === String(d.callID ?? ''));
      if (a) {
        a.etat = ok ? 'fini' : 'echec';
        a.apercu = apercu || a.apercu;
      }
    }
    e.statut = {cle: 'reflexion'};
  };

  switch (brut.type) {
    case 'session.next.prompted':
      e.enCours = true;
      e.fin = null;
      break;
    case 'helix.statut':
      if (
        d.etat === 'lecture' ||
        d.etat === 'attente' ||
        d.etat === 'chargement'
      ) {
        e.statut = {cle: d.etat};
      } else if (d.etat === 'fin') {
        e.statut = {cle: 'reflexion'};
      } else if (typeof d.message === 'string' && d.message) {
        e.statut = {message: d.message};
      }
      break;
    case 'helix.activite':
      if (
        d.phase === 'reflexion' ||
        d.phase === 'ecriture' ||
        d.phase === 'outil'
      ) {
        e.statut = {cle: d.phase};
      }
      break;
    case 'session.next.reasoning.ended':
      if (typeof d.text === 'string' && d.text.trim()) {
        const r = reponse();
        r.raisonnement = r.raisonnement
          ? `${r.raisonnement}\n\n${d.text}`
          : d.text;
      }
      break;
    case 'session.next.text.ended':
      if (typeof d.text === 'string' && d.text.trim()) {
        const r = reponse();
        r.texte = r.texte ? `${r.texte}\n\n${d.text}` : d.text;
      }
      break;
    case 'session.next.tool.called': {
      const r = reponse();
      const callID = String(d.callID ?? '');
      if (!r.outils.some(o => o.callID === callID)) {
        r.outils.push({
          callID,
          tool: String(d.tool ?? ''),
          input: objet(d.input),
          etat: 'encours',
        });
      }
      e.statut = {cle: 'outil'};
      break;
    }
    case 'session.next.tool.success':
      finirOutil(
        true,
        ((d.content as {text?: string}[] | undefined) ?? [])
          .map(p => p?.text ?? '')
          .join('\n')
          .trim() || String(d.structured?.target ?? ''),
      );
      break;
    case 'session.next.tool.failed':
      // Un outil qui échoue n'arrête pas l'agent : il essaie autre chose.
      finirOutil(false, messageErreur(d.error));
      break;
    case 'session.next.step.failed':
      terminer({type: 'erreur', message: messageErreur(d.error)});
      break;
    case 'session.next.retried':
      e.statut = {cle: 'nouvelEssai'};
      break;
    case 'session.next.compaction.started':
      e.statut = {cle: 'resume'};
      break;
    case 'session.next.step.ended':
      // « tool-calls » n'est pas une fin : l'étape suivante reprend avec le résultat.
      if (
        d.finish === 'tool-calls' ||
        d.finish === 'tool_calls' ||
        typeof d.finish !== 'string'
      ) {
        break;
      }
      terminer(
        d.finish === 'stop'
          ? null
          : {
              type: 'note',
              cle:
                d.finish === 'length'
                  ? 'longueur'
                  : d.finish === 'content-filter'
                    ? 'filtre'
                    : d.finish === 'error'
                      ? 'erreurModele'
                      : 'sansFin',
            },
      );
      break;
  }
}

/** Une ligne d'une modification, telle qu'elle se lit : retirée, ajoutée, inchangée. */
export interface LigneChangement {
  signe: '-' | '+' | ' ';
  texte: string;
}

/** Ce qu'un outil change, lisible sur un petit écran. Vide : il ne modifie pas de fichier. */
export function changements(a: ActionCode): LigneChangement[] {
  const lignes = (
    signe: LigneChangement['signe'],
    v: unknown,
  ): LigneChangement[] =>
    typeof v === 'string' && v !== ''
      ? v
          .replace(/\n$/, '')
          .split('\n')
          .map(texte => ({signe, texte}))
      : [];
  const paire = (o: Record<string, unknown>) => {
    const avant = lignes('-', o.oldString);
    const apres = lignes('+', o.newString);
    let debut = 0;
    while (
      debut < avant.length &&
      debut < apres.length &&
      avant[debut].texte === apres[debut].texte
    ) {
      debut++;
    }
    let fin = 0;
    while (
      fin < avant.length - debut &&
      fin < apres.length - debut &&
      avant[avant.length - 1 - fin].texte ===
        apres[apres.length - 1 - fin].texte
    ) {
      fin++;
    }
    const egal = (l: LigneChangement): LigneChangement => ({
      signe: ' ',
      texte: l.texte,
    });
    return [
      ...avant.slice(0, debut).map(egal),
      ...avant.slice(debut, avant.length - fin),
      ...apres.slice(debut, apres.length - fin),
      ...apres.slice(apres.length - fin).map(egal),
    ];
  };
  switch (a.tool) {
    case 'write':
      return lignes('+', a.input.content);
    case 'edit':
      return paire(a.input);
    case 'multiedit':
      return (Array.isArray(a.input.edits) ? a.input.edits : []).flatMap(x =>
        paire(objet(x)),
      );
    case 'patch':
    case 'apply_patch': {
      const patch = a.input.patchText ?? a.input.patch;
      return typeof patch === 'string'
        ? patch.split('\n').map(l => ({
            signe: l[0] === '+' ? '+' : l[0] === '-' ? '-' : ' ',
            texte: /^[+\- ]/.test(l) ? l.slice(1) : l,
          }))
        : [];
    }
    default:
      return [];
  }
}

/** Sur quoi porte l'action : le fichier, la commande, la recherche. */
export function cibleAction(a: ActionCode, dossier?: string): string {
  const i = a.input;
  const v =
    i.filePath ??
    i.path ??
    i.command ??
    i.pattern ??
    i.url ??
    i.description ??
    '';
  const texte = typeof v === 'string' ? v : '';
  return dossier && texte.startsWith(`${dossier}/`)
    ? texte.slice(dossier.length + 1)
    : texte;
}

/** Ce que l'agent ne doit pas reprendre après un arrêt : dit au modèle, jamais montré. */
const APRES_ARRET =
  '[La demande précédente a été arrêtée par la personne : ne la réalise pas, sauf si elle la redemande.]\n\n';

class CodeStore {
  sessions: SessionCode[] = [];
  lues = false;
  chargement = false;
  echec: Echec | null = null;
  etat: {available?: boolean; projectDir?: string; error?: string} | null =
    null;

  ouverte: SessionCode | null = null;
  ouverture = false;
  tour: EtatTour = {tours: [], statut: null, enCours: false, fin: null};
  modele: string | null = null;

  private dernier: number | undefined;
  private arreterFlux: (() => void) | null = null;
  /** Évènements reçus avant de savoir quel message est le nôtre. */
  private tampon: EvenementCode[] | null = null;
  private attendu: string | null = null;
  private arretDemande = false;

  constructor() {
    makeAutoObservable<
      this,
      'dernier' | 'arreterFlux' | 'tampon' | 'attendu' | 'arretDemande'
    >(this, {
      dernier: false,
      arreterFlux: false,
      tampon: false,
      attendu: false,
      arretDemande: false,
    });
    liaisonStore.surOubli(() => this.vider());
  }

  vider() {
    this.fermer();
    this.sessions = [];
    this.lues = false;
    this.chargement = false;
    this.echec = null;
    this.etat = null;
    this.modele = null;
  }

  fermer() {
    this.arreterFlux?.();
    this.arreterFlux = null;
    this.ouverte = null;
    this.ouverture = false;
    this.tour = {tours: [], statut: null, enCours: false, fin: null};
    this.dernier = undefined;
    this.tampon = null;
    this.attendu = null;
    this.arretDemande = false;
  }

  async charger(): Promise<void> {
    const client = liaisonStore.client;
    if (!client || this.chargement) {
      return;
    }
    this.chargement = true;
    try {
      const [r, etat] = await Promise.all([
        client.json<{sessions: SessionCode[]}>('/helix/code/sessions'),
        client.json<CodeStore['etat']>('/helix/code'),
      ]);
      runInAction(() => {
        if (liaisonStore.client === client && Array.isArray(r?.sessions)) {
          this.sessions = r.sessions
            .slice()
            .sort((a, b) => String(b.maj).localeCompare(String(a.maj)));
          this.etat = etat;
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

  async ouvrir(session: SessionCode): Promise<void> {
    this.fermer();
    this.ouverte = session;
    await this.relire();
  }

  /** Relit la conversation entière : au retour dans l'application, des évènements ont pu passer. */
  async relire(): Promise<void> {
    const client = liaisonStore.client;
    const id = this.ouverte?.id;
    if (!client || !id) {
      return;
    }
    this.ouverture = true;
    try {
      const h = await client.json<{
        session: SessionCode;
        messages: TourCode[];
        enCours: boolean;
        dernier: number;
      }>(`/helix/code/sessions/${encodeURIComponent(id)}`, {delaiMs: 90_000});
      runInAction(() => {
        if (
          this.ouverte?.id !== id ||
          !Array.isArray(h?.messages) ||
          this.tampon
        ) {
          return;
        }
        this.ouverte = {...this.ouverte, ...h.session};
        this.tour = {
          tours: h.messages.map(m => ({
            role: m.role,
            // La consigne posée après un arrêt s'adresse au modèle : la personne ne l'a pas écrite.
            texte:
              m.role === 'user'
                ? String(m.texte ?? '').replace(APRES_ARRET, '')
                : String(m.texte ?? ''),
            raisonnement: m.raisonnement,
            outils: (m.outils ?? []).map(o => ({...o, input: objet(o.input)})),
          })),
          statut: h.enCours ? {cle: 'reflexion'} : null,
          enCours: h.enCours,
          fin: h.enCours ? null : this.tour.fin,
        };
        this.dernier = typeof h.dernier === 'number' ? h.dernier : undefined;
        this.echec = null;
        this.abonner(id);
      });
    } catch (e) {
      runInAction(() => {
        this.echec = echecDe(e);
      });
    } finally {
      runInAction(() => {
        this.ouverture = false;
      });
    }
  }

  private abonner(id: string) {
    this.arreterFlux?.();
    const client = liaisonStore.client;
    if (!client) {
      return;
    }
    this.arreterFlux = suivreFlux(
      client,
      () =>
        `/helix/code/events?sessionID=${encodeURIComponent(id)}` +
        (this.dernier === undefined ? '' : `&after=${this.dernier}`),
      {
        recevoir: e => {
          if (this.ouverte?.id === id) {
            this.recevoir(e);
          }
        },
      },
    );
  }

  private recevoir(e: EvenementCode) {
    const seq = e.durable?.seq;
    if (typeof seq === 'number') {
      if (this.dernier !== undefined && seq <= this.dernier) {
        return;
      }
      this.dernier = seq;
    }
    if (this.tampon) {
      this.tampon.push(e);
      return;
    }
    if (e.type === 'session.next.prompted') {
      const mien = this.attendu !== null && e.data?.messageID === this.attendu;
      if (mien) {
        this.attendu = null;
      } else if (this.attendu !== null && e.data?.relanceHelix !== true) {
        return;
      }
    } else if (this.attendu !== null) {
      // La fin d'un tour précédent : elle terminerait la demande qui vient de partir.
      return;
    }
    appliquerCode(this.tour, e);
    if (!this.tour.enCours && this.arretDemande) {
      this.tour.fin = {type: 'arret'};
    }
  }

  /** Envoie une demande à l'agent. Rend l'échec si elle n'est pas partie. */
  async envoyer(texte: string): Promise<Echec | null> {
    const client = liaisonStore.client;
    const demande = texte.trim();
    if (!client || !demande || this.tampon || this.tour.enCours) {
      return null;
    }
    const model = this.modele ?? chatsStore.modele ?? undefined;
    const apresArret = this.tour.fin?.type === 'arret';
    this.tampon = [];
    this.arretDemande = false;
    this.tour.tours.push({role: 'user', texte: demande, outils: []});
    this.tour.enCours = true;
    this.tour.fin = null;
    this.tour.statut = {cle: 'attente'};
    this.echec = null;
    const depuis = this.tour;
    try {
      if (!this.ouverte) {
        const r = await client.json<any>('/helix/code/session', {
          methode: 'POST',
          corps: {model, effort: 'moyen'},
          // Le moteur de code peut démarrer à ce moment-là.
          delaiMs: 5 * 60_000,
        });
        const id = r?.data?.id ?? r?.id;
        if (!id) {
          throw new ErreurInstance(200, '', 'illisible');
        }
        const maintenant = new Date().toISOString();
        runInAction(() => {
          this.ouverte = {
            id,
            titre: demande.slice(0, 80),
            dossier: this.etat?.projectDir ?? '',
            creee: maintenant,
            maj: maintenant,
          };
        });
      }
      const id = this.ouverte!.id;
      this.abonner(id);
      const r = await client.json<any>('/helix/code/prompt', {
        methode: 'POST',
        corps: {
          sessionID: id,
          text: apresArret ? APRES_ARRET + demande : demande,
          model,
          effort: 'moyen',
        },
        delaiMs: 10 * 60_000,
      });
      runInAction(() => {
        if (this.tour !== depuis) {
          return;
        }
        const relance = r?.helixRelance?.sessionID;
        const recus = this.tampon ?? [];
        this.tampon = null;
        this.attendu = r?.data?.id ?? null;
        if (relance && relance !== id) {
          // L'instance a refait la demande dans une autre session : on la suit.
          this.ouverte = {...this.ouverte!, id: relance};
          this.dernier = undefined;
          this.abonner(relance);
        } else {
          this.dernier = undefined;
          for (const e of recus) {
            this.recevoir(e);
          }
        }
      });
      return null;
    } catch (e) {
      runInAction(() => {
        if (this.tour === depuis) {
          this.tampon = null;
          this.tour.tours.pop();
          this.tour.enCours = false;
          this.tour.statut = null;
        }
      });
      return echecDe(e);
    }
  }

  async interrompre(): Promise<void> {
    const client = liaisonStore.client;
    const id = this.ouverte?.id;
    if (!client || !id) {
      return;
    }
    this.arretDemande = true;
    try {
      await client.json('/helix/code/interrupt', {
        methode: 'POST',
        corps: {sessionID: id},
      });
      runInAction(() => {
        if (this.ouverte?.id === id) {
          this.tour.enCours = false;
          this.tour.statut = null;
          this.tour.fin = {type: 'arret'};
        }
      });
    } catch (e) {
      // L'agent travaille peut-être encore : l'écran continue de le montrer.
      runInAction(() => {
        this.arretDemande = false;
        this.echec = echecDe(e);
      });
    }
  }

  choisirModele(id: string) {
    this.modele = id;
  }
}

export const codeStore = new CodeStore();
