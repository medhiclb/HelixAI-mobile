/**
 * Lecture d'un flux d'évènements (SSE) reçu en morceaux d'octets quelconques.
 *
 * Un caractère accentué ou un sinogramme peut être coupé entre deux morceaux :
 * on garde les octets incomplets au lieu de les décoder tout de suite, sans
 * quoi « é » deviendrait deux losanges au milieu d'une réponse.
 */
import {Buffer} from 'buffer';

/** Nombre d'octets de fin qui forment un caractère UTF-8 encore incomplet. */
function resteIncomplet(o: Uint8Array): number {
  for (let recul = 1; recul <= 3 && recul <= o.length; recul++) {
    const x = o[o.length - recul];
    if (x < 0x80) {
      return 0;
    }
    if (x >= 0xc0) {
      const attendu = x >= 0xf0 ? 4 : x >= 0xe0 ? 3 : 2;
      return attendu > recul ? recul : 0;
    }
  }
  return 0;
}

export class DecodeurTexte {
  private reste: Uint8Array = new Uint8Array(0);

  ecrire(octets: Uint8Array): string {
    const tout = Buffer.concat([this.reste, octets]);
    const n = resteIncomplet(tout);
    this.reste = new Uint8Array(tout.subarray(tout.length - n));
    return tout.subarray(0, tout.length - n).toString('utf8');
  }

  /** Fin du flux : un caractère resté coupé s'affiche comme tel. */
  finir(): string {
    const t = Buffer.from(this.reste).toString('utf8');
    this.reste = new Uint8Array(0);
    return t;
  }
}

export interface EvenementSse {
  type: string;
  donnees: string;
  id?: string;
}

export class LecteurSse {
  private decodeur = new DecodeurTexte();
  private tampon = '';
  private lignes: string[] = [];

  constructor(private recevoir: (e: EvenementSse) => void) {}

  ecrire(octets: Uint8Array) {
    this.tampon += this.decodeur.ecrire(octets);
    let i: number;
    while ((i = this.tampon.search(/\r\n|\n|\r(?!$)/)) >= 0) {
      const ligne = this.tampon.slice(0, i);
      this.tampon = this.tampon.slice(
        this.tampon.startsWith('\r\n', i) ? i + 2 : i + 1,
      );
      this.ligne(ligne);
    }
  }

  private ligne(ligne: string) {
    if (ligne !== '') {
      // « : veille » : la passerelle montre seulement que la ligne vit.
      if (!ligne.startsWith(':')) {
        this.lignes.push(ligne);
      }
      return;
    }
    const donnees: string[] = [];
    let type = 'message';
    let id: string | undefined;
    for (const l of this.lignes) {
      const i = l.indexOf(':');
      const champ = i < 0 ? l : l.slice(0, i);
      const valeur = i < 0 ? '' : l.slice(i + 1).replace(/^ /, '');
      if (champ === 'data') {
        donnees.push(valeur);
      } else if (champ === 'event') {
        type = valeur;
      } else if (champ === 'id') {
        id = valeur;
      }
    }
    this.lignes = [];
    if (donnees.length > 0) {
      this.recevoir({type, donnees: donnees.join('\n'), id});
    }
  }
}
