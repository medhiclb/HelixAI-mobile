/**
 * Parler à l'instance reliée : choisir l'adresse qui répond, porter la séance,
 * distinguer « le téléphone a été retiré » de « le réseau ne passe pas ».
 */
import {DecodeurTexte, LecteurSse, type EvenementSse} from './sse';
import {ErreurReseau, type RequeteReseau, type Transport} from './transport';

/** L'instance a répondu, et a dit non. */
export class ErreurInstance extends Error {
  constructor(
    readonly statut: number,
    message: string,
    readonly code?: string,
    readonly corps?: any,
  ) {
    super(message);
    this.name = 'ErreurInstance';
  }
}

export interface ReglageClient {
  adresses: string[];
  empreinte: string | null;
  /** L'adresse qui a répondu la dernière fois, essayée en premier. */
  derniere?: string | null;
  jeton?: string;
  seance?: string;
  langue: () => string;
  surAdresse?: (adresse: string) => void;
  /** L'instance ne connaît plus ce téléphone : tout effacer. */
  surRetrait?: () => void;
}

export interface OptionsAppel {
  methode?: RequeteReseau['methode'];
  corps?: unknown;
  delaiMs?: number;
}

/** Une adresse qui ne répond pas en quatre secondes est passée : la suivante est souvent la bonne. */
const DELAI_SONDE_MS = 4_000;
/** Au-delà, on revérifie l'adresse : le téléphone a pu quitter le Wi-Fi de la maison. */
const ADRESSE_FRAICHE_MS = 30_000;
const DELAI_MS = 30_000;
/** Route légère qui exige la séance : elle départage un vrai retrait d'un refus propre à une route. */
const ROUTE_TEMOIN = '/helix/taches-programmees';

export class ClientHelix {
  private adresse: string | null = null;
  private vueLe = 0;
  private sonde: Promise<string> | null = null;
  private retire = false;

  constructor(
    private transport: Transport,
    private reglage: ReglageClient,
  ) {}

  /** Oublie l'adresse retenue : le réseau a changé, ou un appel a échoué. */
  oublierAdresse() {
    this.adresse = null;
  }

  private entetes(corps: boolean): Record<string, string> {
    const {jeton, seance, langue} = this.reglage;
    return {
      Accept: 'application/json, text/event-stream',
      ...(corps ? {'Content-Type': 'application/json'} : {}),
      ...(jeton ? {Authorization: `Bearer ${jeton}`} : {}),
      ...(seance ? {'X-Helix-Session': seance} : {}),
      'X-Helix-Langue': langue(),
    };
  }

  /** La première adresse qui répond, la dernière bonne d'abord. */
  joindre(): Promise<string> {
    if (this.adresse && Date.now() - this.vueLe < ADRESSE_FRAICHE_MS) {
      return Promise.resolve(this.adresse);
    }
    this.sonde ??= this.chercher().finally(() => {
      this.sonde = null;
    });
    return this.sonde;
  }

  private async chercher(): Promise<string> {
    const {adresses, derniere} = this.reglage;
    const premiere = this.adresse ?? derniere;
    const ordre =
      premiere && adresses.includes(premiere)
        ? [premiere, ...adresses.filter(a => a !== premiere)]
        : adresses;
    let refus: ErreurReseau | null = null;
    for (const adresse of ordre) {
      try {
        // Sans jeton ni séance : on demande seulement s'il y a quelqu'un.
        const r = await this.brut(
          adresse,
          '/health',
          {delaiMs: DELAI_SONDE_MS},
          {},
        );
        if (r.statut >= 200 && r.statut < 300) {
          this.noter(adresse);
          return adresse;
        }
      } catch (e) {
        // Une autre machine à cette adresse : on passe à la suivante, mais
        // c'est elle qu'on racontera si aucune ne convient.
        if (e instanceof ErreurReseau && (e.code === 'epingle' || !refus)) {
          refus = e;
        }
      }
    }
    this.adresse = null;
    throw refus ?? new ErreurReseau('injoignable');
  }

  private noter(adresse: string) {
    this.vueLe = Date.now();
    if (this.adresse !== adresse) {
      this.adresse = adresse;
      this.reglage.derniere = adresse;
      this.reglage.surAdresse?.(adresse);
    }
  }

  private brut(
    adresse: string,
    chemin: string,
    o: OptionsAppel,
    entetes: Record<string, string>,
  ): Promise<{statut: number; texte: string}> {
    return new Promise((resoudre, rejeter) => {
      const decodeur = new DecodeurTexte();
      let statut = 0;
      let texte = '';
      this.transport.ouvrir(
        {
          url: adresse + chemin,
          methode: o.methode ?? 'GET',
          entetes,
          corps: o.corps === undefined ? undefined : JSON.stringify(o.corps),
          epingle: this.reglage.empreinte,
          delaiMs: o.delaiMs ?? DELAI_MS,
        },
        {
          reponse: s => {
            statut = s;
          },
          morceau: octets => {
            texte += decodeur.ecrire(octets);
          },
          fin: () => resoudre({statut, texte: texte + decodeur.finir()}),
          erreur: rejeter,
        },
      );
    });
  }

  async json<T>(chemin: string, o: OptionsAppel = {}): Promise<T> {
    const entetes = this.entetes(o.corps !== undefined);
    let r: {statut: number; texte: string};
    try {
      r = await this.brut(await this.joindre(), chemin, o, entetes);
    } catch (e) {
      this.oublierAdresse();
      // Rejoué une fois seulement si rien n'est parti, ou si c'est une
      // lecture : une demande déjà reçue ne doit pas être faite deux fois.
      const rejouable =
        e instanceof ErreurReseau &&
        (e.code === 'injoignable' || (e.code === 'coupe' && !o.methode));
      if (!rejouable) {
        throw e;
      }
      r = await this.brut(await this.joindre(), chemin, o, entetes);
    }
    this.vueLe = Date.now();
    return this.lire<T>(chemin, r.statut, r.texte);
  }

  private async lire<T>(
    chemin: string,
    statut: number,
    texte: string,
  ): Promise<T> {
    let corps: any;
    try {
      corps = texte ? JSON.parse(texte) : null;
    } catch {
      corps = undefined;
    }
    if (statut >= 200 && statut < 300) {
      if (corps === undefined) {
        // Une réponse illisible n'est pas une réponse vide : la prendre pour
        // telle ferait croire que l'instance n'a plus rien.
        throw new ErreurInstance(statut, '', 'illisible');
      }
      return corps as T;
    }
    await this.refuser(chemin, statut, corps);
    throw new Error('jamais atteint');
  }

  private async refuser(
    chemin: string,
    statut: number,
    corps: any,
  ): Promise<never> {
    if (statut === 401) {
      await this.verifierRetrait(chemin);
    }
    const e = corps?.error;
    throw new ErreurInstance(
      statut,
      typeof e === 'string'
        ? e
        : typeof e?.message === 'string'
          ? e.message
          : '',
      e?.code,
      corps,
    );
  }

  /**
   * 401 : le téléphone a-t-il été retiré ? Effacer est définitif, donc on le
   * redemande à une route qui n'a pas d'autre raison de refuser.
   */
  private async verifierRetrait(chemin: string) {
    if (!this.reglage.seance || this.retire) {
      return;
    }
    if (chemin !== ROUTE_TEMOIN) {
      try {
        const r = await this.brut(
          await this.joindre(),
          ROUTE_TEMOIN,
          {},
          this.entetes(false),
        );
        if (r.statut !== 401) {
          return;
        }
      } catch {
        return;
      }
    }
    if (!this.retire) {
      this.retire = true;
      this.reglage.surRetrait?.();
    }
  }

  /**
   * Un flux d'évènements. `fini` se résout quand le serveur ferme proprement,
   * se rejette sinon ; `arreter` coupe la connexion.
   */
  flux(
    chemin: string,
    recevoir: (e: EvenementSse) => void,
    o: OptionsAppel & {
      surOuverture?: (entetes: Record<string, string>) => void;
    } = {},
  ): {fini: Promise<void>; arreter: () => void} {
    let couper: (() => void) | null = null;
    let arrete = false;
    const ouvrir = async () => {
      let adresse: string;
      adresse = await this.joindre();
      if (arrete) {
        throw new ErreurReseau('annule');
      }
      const lecteur = new LecteurSse(recevoir);
      const decodeur = new DecodeurTexte();
      let statut = 0;
      let refus = '';
      await new Promise<void>((resoudre, rejeter) => {
        couper = this.transport.ouvrir(
          {
            url: adresse + chemin,
            methode: o.methode ?? 'GET',
            entetes: this.entetes(o.corps !== undefined),
            corps: o.corps === undefined ? undefined : JSON.stringify(o.corps),
            epingle: this.reglage.empreinte,
            delaiMs: o.delaiMs ?? 65_000,
          },
          {
            reponse: (s, entetes) => {
              statut = s;
              if (s >= 200 && s < 300) {
                o.surOuverture?.(entetes);
              }
            },
            morceau: octets => {
              this.vueLe = Date.now();
              if (statut >= 200 && statut < 300) {
                lecteur.ecrire(octets);
              } else {
                refus += decodeur.ecrire(octets);
              }
            },
            fin: () => resoudre(),
            erreur: rejeter,
          },
        );
      });
      if (statut < 200 || statut >= 300) {
        await this.lire(chemin, statut, refus);
      }
    };
    const fini = ouvrir().catch(e => {
      if (e instanceof ErreurReseau && e.code !== 'annule') {
        this.oublierAdresse();
      }
      throw e;
    });
    return {
      fini,
      arreter: () => {
        arrete = true;
        couper?.();
      },
    };
  }
}
