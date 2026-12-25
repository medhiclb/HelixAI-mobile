/**
 * Les Chats de l'ordinateur, menés avec ses modèles.
 *
 * Ils appartiennent à l'instance : le téléphone les lit, y ajoute, et n'écrit
 * jamais à partir d'une lecture ratée ni d'une copie plus courte que celle de
 * l'instance (voir `enregistrer`).
 */
import {makeAutoObservable, runInAction} from 'mobx';

import {ErreurInstance, type ClientHelix} from '../reseau/client';
import {ErreurReseau} from '../reseau/transport';
import {echecDe, liaisonStore, type Echec} from './liaison';

export interface ModelePC {
  id: string;
  uid?: string;
  backendLabel?: string;
  roles?: string[];
  loaded?: boolean;
  params?: string;
  origine?: 'local' | 'agence' | 'cle';
  pays?: string;
  fournisseur?: string;
  surCetteMachine?: {etat?: string; raison?: string};
}

export interface OutilChat {
  name: string;
  libelle?: string;
  cible?: string;
  ok: boolean;
  duree?: number;
}

export interface MessagePC {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  reasoning?: string;
  outils?: OutilChat[];
  sources?: {n: number; base: string; document: string}[];
  sourcesWeb?: {n: number; titre: string; adresse: string}[];
  createdAt: string;
  [inconnu: string]: unknown;
}

/** Tel que l'instance le garde. Les champs que le téléphone ne connaît pas sont rendus intacts. */
export interface ChatPC {
  id: string;
  title: string;
  ownerId: string;
  origin?: 'local' | 'cloud';
  modelUid?: string;
  surface?: string;
  archivedBy?: string[];
  pinnedBy?: string[];
  messages: MessagePC[];
  createdAt: string;
  updatedAt: string;
  [inconnu: string]: unknown;
}

/** La réponse en train d'arriver : ce qui ne se garde pas avec le Chat. */
export interface ReponseEnCours {
  message: MessagePC;
  outilEnCours: string | null;
  statut: string | null;
}

const ALEA = 'abcdefghijklmnopqrstuvwxyz234567';
export function nouvelId(): string {
  let s = Date.now().toString(36);
  for (let i = 0; i < 6; i++) {
    s += ALEA[Math.floor(Math.random() * 32)];
  }
  return s;
}

export function titreDepuis(texte: string): string {
  const net = texte.trim().replace(/\s+/g, ' ');
  return net.length <= 48 ? net : `${net.slice(0, 48).trimEnd()}...`;
}

/**
 * Ce qui part au modèle : ni réponse vide, ni question restée sans réponse
 * juste avant une autre (deux questions de suite font refuser certains modèles).
 */
export function messagesPourModele(
  messages: MessagePC[],
): {role: string; content: string}[] {
  return messages
    .filter(m => m.content.trim())
    .filter(
      (m, i, tous) => !(m.role === 'user' && tous[i + 1]?.role === 'user'),
    )
    .map(({role, content}) => ({role, content}));
}

/** Un modèle qui répond à des messages, d'après les rôles déclarés par la passerelle. */
export const modeleDeChat = (m: ModelePC): boolean =>
  !m.roles || m.roles.length === 0 || m.roles.includes('chat');

/** Applique un évènement propre à Helix à la réponse en cours. */
export function appliquerEvenement(
  r: ReponseEnCours,
  e: any,
): {erreur?: string; coupee?: string} {
  const m = r.message;
  switch (e?.type) {
    case 'tool_start':
      r.outilEnCours = e.libelle ?? e.name ?? null;
      r.statut = null;
      break;
    case 'tool_end':
      r.outilEnCours = null;
      m.outils = [
        ...(m.outils ?? []),
        {
          name: String(e.name ?? ''),
          ...(e.libelle ? {libelle: e.libelle} : {}),
          ...(e.cible ? {cible: e.cible} : {}),
          ok: e.ok !== false,
        },
      ];
      break;
    case 'statut':
      r.statut = e.message || null;
      break;
    case 'reflexion_requalifiee': {
      // Le modèle réfléchissait à voix haute : ces derniers caractères ne sont pas la réponse.
      const n = Math.min(Number(e.caracteres) || 0, m.content.length);
      if (n > 0) {
        const coupe = m.content.length - n;
        m.reasoning = (m.reasoning ?? '') + m.content.slice(coupe);
        m.content = m.content.slice(0, coupe);
      }
      break;
    }
    case 'sources':
      m.sources = e.sources ?? [];
      break;
    case 'sources_web':
      m.sourcesWeb = e.sources ?? [];
      break;
    case 'coupee':
      return {coupee: String(e.message ?? '')};
    case 'error':
      return {erreur: String(e.message ?? '')};
  }
  return {};
}

/**
 * Fusionne nos messages dans la copie de l'instance : la sienne fait foi, on
 * n'y ajoute que les nôtres qui lui manquent. Jamais un message retiré.
 */
export function fusionner(
  serveur: ChatPC,
  miens: MessagePC[],
  modelUid?: string,
): ChatPC {
  const connus = new Set(serveur.messages.map(m => m.id));
  const manquants = miens.filter(m => !connus.has(m.id));
  return {
    ...serveur,
    ...(modelUid ? {modelUid} : {}),
    messages: [...serveur.messages, ...manquants],
    updatedAt: new Date().toISOString(),
  };
}

export type EtatEnregistrement =
  | 'a-jour'
  | 'en-cours'
  | 'echec'
  | 'supprime'
  | 'lecture-seule';

class ChatsStore {
  chats: ChatPC[] = [];
  modeles: ModelePC[] = [];
  modele: string | null = null;
  /** Les Chats ont été lus au moins une fois : sinon « aucun Chat » serait un mensonge. */
  lus = false;
  chargement = false;
  echec: Echec | null = null;

  ouvertId: string | null = null;
  reponse: ReponseEnCours | null = null;
  /** Une réponse arrivée incomplète, dite sous elle : arrêtée, coupée, ou limitée par le modèle. */
  incomplete: {
    messageId: string;
    type: 'arretee' | 'coupee' | 'instance';
    message?: string;
  } | null = null;
  enregistrement: EtatEnregistrement = 'a-jour';

  private revision: number | undefined;
  private organisationId: string | undefined;
  /** Nos messages pas encore confirmés par l'instance, par Chat. */
  private aEnregistrer = new Map<string, MessagePC[]>();
  private arreterFlux: (() => void) | null = null;

  constructor() {
    makeAutoObservable<
      this,
      'revision' | 'organisationId' | 'aEnregistrer' | 'arreterFlux'
    >(this, {
      revision: false,
      organisationId: false,
      aEnregistrer: false,
      arreterFlux: false,
    });
    liaisonStore.surOubli(() => this.vider());
  }

  vider() {
    this.arreterFlux?.();
    this.arreterFlux = null;
    this.chats = [];
    this.modeles = [];
    this.modele = null;
    this.lus = false;
    this.chargement = false;
    this.echec = null;
    this.ouvertId = null;
    this.reponse = null;
    this.incomplete = null;
    this.enregistrement = 'a-jour';
    this.revision = undefined;
    this.organisationId = undefined;
    this.aEnregistrer.clear();
  }

  private get client(): ClientHelix {
    if (!liaisonStore.client) {
      throw new ErreurReseau('interne');
    }
    return liaisonStore.client;
  }

  get ouvert(): ChatPC | null {
    return this.chats.find(c => c.id === this.ouvertId) ?? null;
  }

  /** Les Chats ordinaires de la personne ; Cowork a son écran sur l'ordinateur. */
  get liste(): ChatPC[] {
    const moi = liaisonStore.liaison?.compte.id ?? '';
    const epingle = (c: ChatPC) => (c.pinnedBy?.includes(moi) ? 1 : 0);
    return this.chats
      .filter(c => !c.surface && !c.archivedBy?.includes(moi))
      .slice()
      .sort(
        (a, b) =>
          epingle(b) - epingle(a) ||
          String(b.updatedAt).localeCompare(String(a.updatedAt)),
      );
  }

  get modelesDeChat(): ModelePC[] {
    return this.modeles.filter(modeleDeChat);
  }

  private async lire(): Promise<ChatPC[]> {
    const r = await this.client.json<{
      value: ChatPC[] | null;
      revision?: number;
    }>('/helix/data/sessions');
    // `null` : rien n'a jamais été écrit. Toute autre forme est une lecture
    // ratée, et on n'écrit rien par-dessus une lecture ratée.
    if (!r || (r.value !== null && !Array.isArray(r.value))) {
      throw new ErreurInstance(200, '', 'illisible');
    }
    this.revision = r.revision;
    return (r.value ?? []).filter(
      c => c && typeof c.id === 'string' && Array.isArray(c.messages),
    );
  }

  async charger(): Promise<void> {
    if (this.chargement || !liaisonStore.client) {
      return;
    }
    const client = liaisonStore.client;
    this.chargement = true;
    try {
      const [chats, m] = await Promise.all([
        this.lire(),
        client.json<{models: ModelePC[]}>('/helix/models'),
      ]);
      runInAction(() => {
        if (liaisonStore.client !== client) {
          return;
        }
        this.poser(chats);
        this.poserModeles(m.models ?? []);
        this.lus = true;
        this.echec = null;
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

  private poserModeles(modeles: ModelePC[]) {
    this.modeles = modeles;
    if (!this.modele || !this.modeles.some(x => x.id === this.modele)) {
      const possibles = this.modelesDeChat;
      this.modele = (possibles.find(x => x.loaded) ?? possibles[0])?.id ?? null;
    }
  }

  /**
   * Redemande seulement les modèles. L'ordinateur qui démarre, ou très occupé,
   * n'en annonce aucun un instant ; lue une seule fois, cette réponse laissait
   * « Aucun modèle » et la saisie fermée pour de bon (émulateur, 25/12/2026).
   */
  async relireModeles(): Promise<void> {
    const client = liaisonStore.client;
    if (!client || this.chargement) {
      return;
    }
    try {
      const m = await client.json<{models: ModelePC[]}>('/helix/models');
      runInAction(() => {
        if (liaisonStore.client === client) {
          this.poserModeles(m.models ?? []);
        }
      });
    } catch {
      // Silencieux : la prochaine demande part dans quelques secondes.
    }
  }

  /** Pose la liste lue sans perdre nos messages que l'instance n'a pas encore. */
  private poser(chats: ChatPC[]) {
    this.chats = chats.map(c => {
      const miens = this.aEnregistrer.get(c.id);
      return miens?.length ? fusionner(c, miens) : c;
    });
  }

  choisirModele(id: string) {
    this.modele = id;
  }

  ouvrir(id: string | null) {
    if (this.reponse) {
      this.arreter();
    }
    this.ouvertId = id;
    this.incomplete = null;
    this.enregistrement =
      id && this.aEnregistrer.get(id)?.length ? 'echec' : 'a-jour';
    const chat = this.ouvert;
    const m = this.modeles.find(x => x.uid && x.uid === chat?.modelUid);
    if (m) {
      this.modele = m.id;
    }
  }

  private async organisation(): Promise<string> {
    this.organisationId ??= liaisonStore.liaison?.compte.organisationId;
    if (this.organisationId === undefined) {
      const r = await this.client.json<{
        value: {id: string; organisationId?: string}[];
      }>('/helix/data/accounts');
      const moi = r.value?.find(a => a.id === liaisonStore.liaison?.compte.id);
      this.organisationId = moi?.organisationId ?? 'org_default';
    }
    return this.organisationId;
  }

  private async creer(
    texte: string,
    modele: ModelePC | undefined,
  ): Promise<ChatPC> {
    const maintenant = new Date().toISOString();
    return {
      id: nouvelId(),
      title: titreDepuis(texte),
      ownerId: liaisonStore.liaison!.compte.id,
      visibility: 'prive',
      sharedGroupIds: [],
      sharedWith: [],
      organisationId: await this.organisation(),
      origin:
        !modele?.origine || modele.origine === 'local' ? 'local' : 'cloud',
      modelUid: modele?.uid,
      messages: [],
      createdAt: maintenant,
      updatedAt: maintenant,
    };
  }

  private remplacer(chat: ChatPC) {
    const i = this.chats.findIndex(c => c.id === chat.id);
    if (i < 0) {
      this.chats = [chat, ...this.chats];
    } else {
      this.chats[i] = chat;
    }
  }

  /**
   * Écrit ce Chat, et lui seul. La base est la révision de notre dernière
   * lecture : si l'ordinateur a écrit depuis, il refuse (409), on relit et on
   * ajoute nos messages à sa copie à lui.
   */
  async enregistrer(id: string, nouveau: boolean): Promise<void> {
    this.enregistrement = 'en-cours';
    try {
      for (let essai = 0; ; essai++) {
        const chat = this.chats.find(c => c.id === id);
        if (!chat) {
          return;
        }
        const envoyes = this.aEnregistrer.get(id)?.slice() ?? [];
        try {
          const r = await this.client.json<{revision: number}>(
            `/helix/data/sessions/${encodeURIComponent(id)}`,
            {methode: 'PUT', corps: {value: chat, base: this.revision}},
          );
          runInAction(() => {
            this.revision = r.revision;
            const restants = (this.aEnregistrer.get(id) ?? []).filter(
              m => !envoyes.some(x => x.id === m.id),
            );
            if (restants.length) {
              this.aEnregistrer.set(id, restants);
            } else {
              this.aEnregistrer.delete(id);
            }
            this.enregistrement = 'a-jour';
          });
          return;
        } catch (e) {
          if (
            !(e instanceof ErreurInstance) ||
            e.statut !== 409 ||
            essai >= 4
          ) {
            throw e;
          }
          const lus = await this.lire();
          const duServeur = lus.find(c => c.id === id);
          runInAction(() => {
            const miens = this.aEnregistrer.get(id) ?? [];
            this.poser(lus);
            if (duServeur) {
              this.remplacer(fusionner(duServeur, miens, chat.modelUid));
            } else {
              this.remplacer(chat);
            }
          });
          if (!duServeur && !nouveau) {
            // Effacé depuis l'ordinateur : l'y remettre serait défaire ce geste.
            throw new ErreurInstance(404, '', 'supprime');
          }
        }
      }
    } catch (e) {
      runInAction(() => {
        const code = e instanceof ErreurInstance ? e.code : undefined;
        this.enregistrement =
          code === 'supprime'
            ? 'supprime'
            : code === 'lecture-seule'
              ? 'lecture-seule'
              : 'echec';
      });
      throw e;
    }
  }

  async reessayerEnregistrement(): Promise<void> {
    if (this.ouvertId) {
      await this.enregistrer(this.ouvertId, false).catch(() => {});
    }
  }

  private ajouter(id: string, message: MessagePC) {
    const chat = this.chats.find(c => c.id === id);
    if (!chat) {
      return;
    }
    this.aEnregistrer.set(id, [...(this.aEnregistrer.get(id) ?? []), message]);
    this.remplacer({
      ...chat,
      messages: [...chat.messages, message],
      updatedAt: new Date().toISOString(),
    });
  }

  private retirer(id: string, messageId: string, nouveau: boolean) {
    this.aEnregistrer.delete(id);
    const chat = this.chats.find(c => c.id === id);
    if (nouveau) {
      this.chats = this.chats.filter(c => c.id !== id);
      this.ouvertId = null;
    } else if (chat) {
      this.remplacer({
        ...chat,
        messages: chat.messages.filter(m => m.id !== messageId),
      });
    }
  }

  /** Pose une question. Rend l'échec si elle n'est pas partie : le texte reste alors à la personne. */
  async envoyer(texte: string): Promise<Echec | null> {
    const question = texte.trim();
    if (!question || this.reponse || !liaisonStore.client) {
      return null;
    }
    const client = liaisonStore.client;
    const modele = this.modeles.find(m => m.id === this.modele);
    const nouveau = !this.ouvert;
    const message: MessagePC = {
      id: nouvelId(),
      role: 'user',
      content: question,
      createdAt: new Date().toISOString(),
    };
    this.incomplete = null;
    // Posée avant toute attente : un second appui ne doit pas envoyer deux fois.
    this.reponse = {
      message: {
        id: nouvelId(),
        role: 'assistant',
        content: '',
        createdAt: new Date().toISOString(),
      },
      outilEnCours: null,
      statut: null,
    };
    let id = '';
    try {
      const chat = this.ouvert ?? (await this.creer(question, modele));
      id = chat.id;
      runInAction(() => {
        this.remplacer({...chat, modelUid: modele?.uid ?? chat.modelUid});
        this.ouvertId = id;
        this.ajouter(id, message);
      });
      // La question d'abord : si la réponse se perd, elle est déjà sur l'ordinateur.
      await this.enregistrer(id, nouveau);
    } catch (e) {
      runInAction(() => {
        if (liaisonStore.client === client) {
          this.reponse = null;
          if (id) {
            this.retirer(id, message.id, nouveau);
          }
        }
      });
      return echecDe(e);
    }
    await this.repondre(client, id);
    return null;
  }

  private async repondre(client: ClientHelix, id: string): Promise<void> {
    const envoi = messagesPourModele(
      this.chats.find(c => c.id === id)!.messages,
    );
    let termine = false;
    let note: ChatsStore['incomplete'] = null;
    const idReponse = this.reponse!.message.id;
    const flux = client.flux(
      '/v1/chat/completions',
      e => {
        if (e.donnees === '[DONE]') {
          termine = true;
          return;
        }
        let j: any;
        try {
          j = JSON.parse(e.donnees);
        } catch {
          return;
        }
        runInAction(() => {
          const r = this.reponse;
          if (!r || r.message.id !== idReponse) {
            return;
          }
          if (j.helix) {
            const {erreur, coupee} = appliquerEvenement(r, j.helix);
            const dit = erreur ?? coupee;
            if (dit !== undefined) {
              note = {messageId: idReponse, type: 'instance', message: dit};
            }
            return;
          }
          if (j.error) {
            note = {
              messageId: idReponse,
              type: 'instance',
              message: typeof j.error === 'string' ? j.error : j.error.message,
            };
            return;
          }
          const delta = j.choices?.[0]?.delta;
          if (delta?.reasoning_content) {
            r.message.reasoning =
              (r.message.reasoning ?? '') + delta.reasoning_content;
          }
          if (delta?.content) {
            r.message.content += delta.content;
            r.statut = null;
          }
        });
      },
      {
        methode: 'POST',
        corps: {
          messages: envoi,
          model: this.modele ?? undefined,
          ...(this.modele ? {} : {role: 'chat'}),
          effort: 'moyen',
          tools: true,
          memoire: {chat: id, autresChats: false},
          stream: true,
        },
        // Un modèle qui se charge peut se taire plusieurs minutes.
        delaiMs: 10 * 60_000,
      },
    );
    this.arreterFlux = flux.arreter;
    try {
      await flux.fini;
      if (!termine && !note) {
        note = {messageId: idReponse, type: 'coupee'};
      }
    } catch (e) {
      const echec = echecDe(e);
      note =
        echec.type === 'reseau' && echec.code === 'annule'
          ? {messageId: idReponse, type: 'arretee'}
          : echec.type === 'instance' && echec.message
            ? {messageId: idReponse, type: 'instance', message: echec.message}
            : {messageId: idReponse, type: 'coupee'};
    }
    if (liaisonStore.client !== client) {
      return;
    }
    runInAction(() => {
      const r = this.reponse;
      this.reponse = null;
      this.arreterFlux = null;
      this.incomplete = this.ouvertId === id ? note : null;
      if (r && r.message.content.trim()) {
        this.ajouter(id, {...r.message});
      }
    });
    if (this.aEnregistrer.get(id)?.length) {
      await this.enregistrer(id, false).catch(() => {});
    }
  }

  arreter() {
    this.arreterFlux?.();
  }
}

export const chatsStore = new ChatsStore();
