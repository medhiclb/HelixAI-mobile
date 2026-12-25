import {DecodeurTexte, LecteurSse, type EvenementSse} from '../reseau/sse';
import {
  ErreurReseau,
  remplacerTransport,
  transportHelix,
  TransportNatif,
  type EvenementNatif,
  type SuiviReseau,
} from '../reseau/transport';

const octets = (t: string) => new Uint8Array(Buffer.from(t, 'utf8'));

describe('la lecture d’un flux', () => {
  it('ne coupe ni un caractère ni un évènement, quel que soit le découpage', () => {
    const flux =
      ': veille\n\nevent: suite\nid: 4\ndata: {"t":"é 語 🙂"}\r\n\r\ndata: a\ndata: b\n\n';
    const tout = octets(flux);
    for (let taille = 1; taille < 12; taille++) {
      const recus: EvenementSse[] = [];
      const l = new LecteurSse(e => recus.push(e));
      for (let i = 0; i < tout.length; i += taille) {
        l.ecrire(tout.slice(i, i + taille));
      }
      expect(recus).toEqual([
        {type: 'suite', id: '4', donnees: '{"t":"é 語 🙂"}'},
        {type: 'message', id: undefined, donnees: 'a\nb'},
      ]);
    }
  });

  // Hermes rend un `Uint8Array` nu là où Node rend un `Buffer` : sans ce
  // déguisement, l'essai passait et le téléphone ne lisait aucune réponse.
  it('lit aussi le texte sous le moteur des téléphones', () => {
    const hermes = jest
      .spyOn(Buffer.prototype, 'subarray')
      .mockImplementation(function (this: Buffer, ...bornes) {
        const [debut = 0, fin = this.length] = bornes as number[];
        return new Uint8Array(
          this.buffer as ArrayBuffer,
          this.byteOffset + debut,
          fin - debut,
        ) as Buffer;
      });
    try {
      const d = new DecodeurTexte();
      const tout = octets('{"a":"é"}');
      const lu = d.ecrire(tout.slice(0, 7)) + d.ecrire(tout.slice(7));
      expect(lu + d.finir()).toBe('{"a":"é"}');
    } finally {
      hermes.mockRestore();
    }
  });

  it('rend le caractère resté coupé à la fin', () => {
    const d = new DecodeurTexte();
    expect(d.ecrire(octets('é').slice(0, 1))).toBe('');
    expect(d.finir()).toBe('\ufffd');
  });
});

describe('le module natif vu de l’application', () => {
  const monter = () => {
    let recevoir!: (e: EvenementNatif) => void;
    const module = {requete: jest.fn(), annuler: jest.fn()};
    const t = new TransportNatif(module, r => (recevoir = r));
    const suivi: jest.Mocked<SuiviReseau> = {
      reponse: jest.fn(),
      morceau: jest.fn(),
      fin: jest.fn(),
      erreur: jest.fn(),
    };
    return {t, module, suivi, recevoir: (e: EvenementNatif) => recevoir(e)};
  };
  const requete = {
    url: 'https://h.test/',
    methode: 'GET' as const,
    entetes: {},
    delaiMs: 1,
  };

  it('transmet l’empreinte, et ne l’invente pas quand il n’y en a pas', () => {
    const {t, module, suivi} = monter();
    t.ouvrir({...requete, epingle: 'abc'}, suivi);
    t.ouvrir({...requete, epingle: null}, suivi);
    expect(module.requete.mock.calls[0][1].epingle).toBe('abc');
    expect('epingle' in module.requete.mock.calls[1][1]).toBe(false);
  });

  it('rend les morceaux, puis une seule fin', () => {
    const {t, module, suivi, recevoir} = monter();
    t.ouvrir({...requete, epingle: null}, suivi);
    const id = module.requete.mock.calls[0][0];
    recevoir({id, type: 'reponse', statut: 200, entetes: {'X-A': '1'}});
    recevoir({id, type: 'morceau', donnees: 'w6k='});
    recevoir({id, type: 'fin'});
    recevoir({id, type: 'erreur', code: 'coupe'});
    expect(suivi.reponse).toHaveBeenCalledWith(200, {'x-a': '1'});
    expect(Buffer.from(suivi.morceau.mock.calls[0][0]).toString()).toBe('é');
    expect(suivi.fin).toHaveBeenCalledTimes(1);
    expect(suivi.erreur).not.toHaveBeenCalled();
  });

  it('coupe la requête native et n’écoute plus ce qui arrive après', () => {
    const {t, module, suivi, recevoir} = monter();
    const couper = t.ouvrir({...requete, epingle: null}, suivi);
    const id = module.requete.mock.calls[0][0];
    couper();
    couper();
    recevoir({id, type: 'fin'});
    expect(module.annuler).toHaveBeenCalledTimes(1);
    expect(suivi.erreur).toHaveBeenCalledTimes(1);
    expect(suivi.erreur.mock.calls[0][0].code).toBe('annule');
    expect(suivi.fin).not.toHaveBeenCalled();
  });

  it('un code inconnu reste une erreur', () => {
    const {t, module, suivi, recevoir} = monter();
    t.ouvrir({...requete, epingle: null}, suivi);
    recevoir({id: module.requete.mock.calls[0][0], type: 'erreur', code: '?'});
    expect(suivi.erreur.mock.calls[0][0].code).toBe('interne');
  });

  it('sans module natif, n’appelle personne', () => {
    remplacerTransport(null);
    const erreurs: ErreurReseau[] = [];
    const reseau = jest.spyOn(global, 'fetch');
    transportHelix().ouvrir(
      {...requete, epingle: null},
      {
        reponse: () => {},
        morceau: () => {},
        fin: () => {},
        erreur: e => erreurs.push(e),
      },
    );
    expect(erreurs.map(e => e.code)).toEqual(['interne']);
    expect(reseau).not.toHaveBeenCalled();
    reseau.mockRestore();
  });
});
