/**
 * Le vrai code de l'application, du lien lu jusqu'aux magasins, contre une
 * instance derrière un vrai TLS auto-signé.
 */
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';

import * as Keychain from 'react-native-keychain';

import {
  CODE,
  instance,
  jusqua,
  type instance as Fabrique,
} from '../../../jest/helix/instance';
import {transportNode} from '../../../jest/helix/transportNode';
import {approbationsStore} from '../etat/approbations';
import {chatsStore} from '../etat/chats';
import {codeStore} from '../etat/code';
import {liaisonStore} from '../etat/liaison';
import {tachesStore} from '../etat/taches';
import {ErreurReseau, remplacerTransport} from '../reseau/transport';

type Instance = Awaited<ReturnType<typeof Fabrique>>;

const ouvrirVrai = transportNode.ouvrir;
let pc: Instance;
let trousseau: string | null;
const ouvertes: Instance[] = [];
const nouvelle = async () => {
  const i = await instance();
  ouvertes.push(i);
  return i;
};
const relier = async (lien = pc.lien()) => {
  expect(await liaisonStore.relier(lien, 'iPhone d’essai')).toBeNull();
};
const demandes = (chemin: string) =>
  pc.recues.filter(r => r.chemin.startsWith(chemin));

beforeEach(async () => {
  trousseau = null;
  (Keychain as any).ACCESSIBLE = {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'ici'};
  (Keychain.setGenericPassword as jest.Mock).mockImplementation(
    async (_u, secret) => {
      trousseau = secret;
    },
  );
  (Keychain.getGenericPassword as jest.Mock).mockImplementation(async () =>
    trousseau ? {password: trousseau} : false,
  );
  (Keychain.resetGenericPassword as jest.Mock).mockImplementation(async () => {
    trousseau = null;
  });
  remplacerTransport(transportNode);
  pc = await nouvelle();
});

afterEach(async () => {
  transportNode.ouvrir = ouvrirVrai;
  await liaisonStore.quitter();
  liaisonStore.lireRetrait();
  remplacerTransport(null);
  await Promise.all(ouvertes.splice(0).map(i => i.fermer()));
});

describe('relier un ordinateur', () => {
  it('échange le code contre une séance, gardée dans le trousseau seulement', async () => {
    const journaux = (['log', 'warn', 'error', 'info'] as const).map(m =>
      jest.spyOn(console, m).mockImplementation(),
    );
    await relier();

    expect(liaisonStore.relie).toBe(true);
    expect(liaisonStore.connexion).toBe('jointe');
    expect(liaisonStore.liaison).toMatchObject({
      machine: 'Mac de Alice',
      derniere: pc.adresse,
      compte: {id: 'alice', fullName: 'Alice'},
      produit: 'Helix',
    });
    expect(demandes('/helix/telephones/relier')[0].corps).toEqual({
      code: CODE,
      nom: 'iPhone d’essai',
      plateforme: 'ios',
    });
    expect(JSON.parse(trousseau!).seance).toBe('seance-telephone');
    expect(
      (Keychain.setGenericPassword as jest.Mock).mock.lastCall[2],
    ).toMatchObject({
      accessible: 'ici',
    });
    for (const j of journaux) {
      expect(JSON.stringify(j.mock.calls)).not.toMatch(
        /seance-telephone|jeton-instance|ABCD-EFGH/,
      );
      j.mockRestore();
    }
  });

  it('une autre machine à cette adresse ne reçoit pas un octet de la demande', async () => {
    const echec = await liaisonStore.relier(
      pc.lien(undefined, 'b'.repeat(64)),
      'x',
    );
    expect(echec).toEqual({type: 'reseau', code: 'epingle'});
    expect(pc.vu.requetes).toBe(0);
    expect(trousseau).toBeNull();
  });

  it('dit pourquoi : code déjà servi, lien illisible', async () => {
    pc.etat.codeValable = false;
    expect(await liaisonStore.relier(pc.lien(), 'x')).toMatchObject({
      type: 'instance',
      code: 'code-inconnu',
      statut: 403,
    });
    expect(await liaisonStore.relier('bonjour', 'x')).toEqual({
      type: 'lien',
      raison: 'pas-un-lien',
    });
    expect(liaisonStore.relie).toBe(false);
  });

  it('se retrouve au lancement suivant', async () => {
    await relier();
    const garde = trousseau;
    await liaisonStore.quitter();
    trousseau = garde;
    pc.etat.retire = false;
    await liaisonStore.charger();
    expect(liaisonStore.relie).toBe(true);
    await tachesStore.charger();
    expect(tachesStore.taches[0].executions?.[0].resultat).toBe('Rien de neuf');
  });

  it('un trousseau illisible n’est pas « aucun ordinateur »', async () => {
    (Keychain.getGenericPassword as jest.Mock).mockRejectedValueOnce(
      new Error('verrouillé'),
    );
    await liaisonStore.charger();
    expect(liaisonStore.illisible).toBe(true);
  });
});

it('src/helix ne range rien hors du trousseau et n’a qu’une porte sur le réseau', () => {
  const lire = (d: string): string[] =>
    readdirSync(d, {withFileTypes: true}).flatMap(e =>
      e.name.startsWith('__')
        ? []
        : e.isDirectory()
          ? lire(join(d, e.name))
          : /\.tsx?$/.test(e.name)
            ? [readFileSync(join(d, e.name), 'utf8')]
            : [],
    );
  const sources = lire(join(__dirname, '..'));
  expect(sources.length).toBeGreaterThan(20);
  for (const source of sources) {
    expect(source).not.toMatch(
      /AsyncStorage|makePersistable|\bfetch\(|axios|XMLHttpRequest|WebSocket/,
    );
  }
});

describe('les adresses', () => {
  const MORTE = 'https://127.0.0.1:9';

  it('passe à la suivante, puis commence par celle qui a répondu', async () => {
    await relier(pc.lien([MORTE, pc.adresse]));
    expect(liaisonStore.liaison!.derniere).toBe(pc.adresse);
    expect(JSON.parse(trousseau!).derniere).toBe(pc.adresse);
  });

  it('quitte une adresse qui ne répond plus pour une autre du lien', async () => {
    const autre = `https://localhost:${pc.port}`;
    await relier(pc.lien([pc.adresse, autre]));
    await tachesStore.charger();
    expect(liaisonStore.liaison!.derniere).toBe(pc.adresse);
    // Le téléphone a quitté le Wi-Fi : la première adresse ne répond plus.
    transportNode.ouvrir = (r, suivi) => {
      if (!r.url.startsWith(pc.adresse)) {
        return ouvrirVrai(r, suivi);
      }
      suivi.erreur(new ErreurReseau('injoignable'));
      return () => {};
    };
    await tachesStore.charger();
    expect(tachesStore.echec).toBeNull();
    expect(liaisonStore.liaison!.derniere).toBe(autre);
    expect(JSON.parse(trousseau!).derniere).toBe(autre);
  });

  it('une machine étrangère à une adresse du lien est sautée, sans rien recevoir', async () => {
    const etrangere = await nouvelle();
    await relier(pc.lien([etrangere.adresse, pc.adresse]));
    expect(liaisonStore.liaison!.derniere).toBe(pc.adresse);
    expect(etrangere.vu.requetes).toBe(0);
  });

  it('ne rejoue pas une demande qui était partie', async () => {
    await relier();
    let envois = 0;
    transportNode.ouvrir = (r, suivi) => {
      if (r.methode !== 'POST') {
        return ouvrirVrai(r, suivi);
      }
      envois++;
      suivi.erreur(new ErreurReseau('coupe'));
      return () => {};
    };
    await approbationsStore.repondre('a1', true);
    expect(envois).toBe(1);
    expect(approbationsStore.echec).toEqual({type: 'reseau', code: 'coupe'});
  });
});

describe('le retrait', () => {
  it('retiré depuis l’ordinateur : tout s’efface, et c’est dit', async () => {
    await relier();
    pc.etat.chats = [
      {id: 'c1', title: 'Un', ownerId: 'alice', messages: [], updatedAt: '1'},
    ];
    await chatsStore.charger();
    expect(chatsStore.liste).toHaveLength(1);

    pc.etat.retire = true;
    await chatsStore.charger();
    await jusqua(() => trousseau === null, 'trousseau vidé');
    expect(liaisonStore.relie).toBe(false);
    expect(liaisonStore.retirePar).toBe('Mac de Alice');
    expect(chatsStore.chats).toEqual([]);
  });

  it('une panne de réseau n’efface rien', async () => {
    await relier();
    await pc.fermer();
    await liaisonStore.verifier();
    await chatsStore.charger();
    expect(liaisonStore.connexion).toBe('injoignable');
    expect(liaisonStore.relie).toBe(true);
    expect(trousseau).not.toBeNull();
    expect(chatsStore.lus).toBe(false);
    expect(chatsStore.echec).toMatchObject({type: 'reseau'});
  });

  it('un 401 propre à une route n’est pas un retrait', async () => {
    await relier();
    pc.etat.panne['/helix/approbation'] = 401;
    await approbationsStore.relire();
    expect(approbationsStore.echec).toMatchObject({statut: 401});
    expect(liaisonStore.relie).toBe(true);
  });

  it('demandé ici : l’ordinateur est prévenu, et s’il est éteint on le sait', async () => {
    await relier();
    expect(await liaisonStore.quitter()).toEqual({prevenu: true});
    expect(pc.etat.retire).toBe(true);
    expect(trousseau).toBeNull();

    pc = await nouvelle();
    await relier();
    await pc.fermer();
    expect(await liaisonStore.quitter()).toEqual({prevenu: false});
    expect(liaisonStore.relie).toBe(false);
  });
});

describe('les Chats de l’ordinateur', () => {
  const evt = (o: unknown) => `data: ${JSON.stringify(o)}\n\n`;
  const delta = (d: object) => evt({choices: [{delta: d}]});

  it('écrit la réponse au fil de l’eau, avec ce que l’IA a fait', async () => {
    await relier();
    await chatsStore.charger();
    expect(chatsStore.modele).toBe('qwen');
    let suite!: () => void;
    pc.etat.reponseChat = r => {
      r.write(
        evt({helix: {type: 'tool_start', name: 'web', libelle: 'Recherche'}}),
      );
      r.write(
        evt({
          helix: {
            type: 'tool_end',
            name: 'web',
            libelle: 'Recherche',
            ok: true,
          },
        }),
      );
      r.write(delta({content: 'Bon'}));
      suite = () => {
        r.write(delta({content: 'jour é'}));
        r.end('data: [DONE]\n\n');
      };
    };
    const envoi = chatsStore.envoyer('Salut');
    await jusqua(() => chatsStore.reponse?.message.content === 'Bon', 'début');
    expect(chatsStore.reponse!.message.outils).toEqual([
      {name: 'web', libelle: 'Recherche', ok: true},
    ]);
    suite();
    expect(await envoi).toBeNull();

    expect(chatsStore.incomplete).toBeNull();
    expect(chatsStore.enregistrement).toBe('a-jour');
    expect(demandes('/v1/chat/completions')[0].corps).toMatchObject({
      model: 'qwen',
      stream: true,
      tools: true,
      messages: [{role: 'user', content: 'Salut'}],
    });
    const [garde] = pc.etat.chats;
    expect(garde).toMatchObject({
      title: 'Salut',
      ownerId: 'alice',
      organisationId: 'org_a',
      modelUid: 'lm:qwen',
    });
    expect(garde.messages.map((m: any) => m.content)).toEqual([
      'Salut',
      'Bonjour é',
    ]);
  });

  it('arrêter garde ce qui est arrivé et coupe la connexion', async () => {
    await relier();
    await chatsStore.charger();
    pc.etat.reponseChat = r => r.write(delta({content: 'Un début'}));
    const envoi = chatsStore.envoyer('Raconte');
    await jusqua(() => !!chatsStore.reponse?.message.content, 'début');
    chatsStore.arreter();
    await envoi;
    expect(chatsStore.incomplete?.type).toBe('arretee');
    expect(pc.etat.chats[0].messages[1].content).toBe('Un début');
    await jusqua(() => pc.vu.coupees > 0, 'connexion coupée');
  });

  it('ajoute à la copie de l’ordinateur quand elle a changé, sans rien perdre', async () => {
    const chat = {
      id: 'c1',
      title: 'Ensemble',
      ownerId: 'alice',
      champFutur: {garde: true},
      messages: [{id: 'm1', role: 'user', content: 'un', createdAt: '1'}],
      createdAt: '1',
      updatedAt: '1',
    };
    pc.etat.chats = [chat];
    await relier();
    await chatsStore.charger();
    chatsStore.ouvrir('c1');
    pc.etat.avantEcriture = () => {
      pc.etat.revision++;
      pc.etat.chats = [
        {
          ...chat,
          messages: [
            ...chat.messages,
            {id: 'm2', role: 'assistant', content: 'deux', createdAt: '2'},
          ],
        },
      ];
    };
    pc.etat.reponseChat = r => {
      r.write(delta({content: 'quatre'}));
      r.end('data: [DONE]\n\n');
    };
    await chatsStore.envoyer('trois');
    expect(pc.etat.chats).toHaveLength(1);
    expect(pc.etat.chats[0].messages.map((m: any) => m.content)).toEqual([
      'un',
      'deux',
      'trois',
      'quatre',
    ]);
    expect(pc.etat.chats[0].champFutur).toEqual({garde: true});
  });

  it('un Chat effacé sur l’ordinateur n’y est pas remis', async () => {
    pc.etat.chats = [
      {id: 'c1', title: 'x', ownerId: 'alice', messages: [], updatedAt: '1'},
    ];
    await relier();
    await chatsStore.charger();
    chatsStore.ouvrir('c1');
    pc.etat.avantEcriture = () => {
      pc.etat.revision++;
      pc.etat.chats = [];
    };
    expect(await chatsStore.envoyer('encore')).toMatchObject({
      code: 'supprime',
    });
    expect(pc.etat.chats).toEqual([]);
    expect(demandes('/v1/chat/completions')).toHaveLength(0);
  });

  it('rien ne s’écrit après une lecture ratée', async () => {
    await relier();
    pc.etat.panne['/helix/data/sessions'] = 500;
    await chatsStore.charger();
    expect(chatsStore.lus).toBe(false);
    expect(chatsStore.echec).toMatchObject({statut: 500});
    pc.etat.chats = 'illisible' as any;
    delete pc.etat.panne['/helix/data/sessions'];
    await chatsStore.charger();
    expect(chatsStore.lus).toBe(false);
    expect(pc.recues.some(r => r.methode === 'PUT')).toBe(false);
  });

  it('une réponse sans fin annoncée est dite coupée', async () => {
    await relier();
    await chatsStore.charger();
    pc.etat.reponseChat = r => r.end(delta({content: 'à moitié'}));
    await chatsStore.envoyer('Va');
    expect(chatsStore.incomplete?.type).toBe('coupee');
  });
});

describe('Code', () => {
  const evenement = (seq: number, type: string, data: object = {}) =>
    pc.emettre('/helix/code/events', {type, data, durable: {seq}});

  it('suit l’agent en direct, montre ce qu’il change, et l’arrête', async () => {
    await relier();
    await codeStore.charger();
    expect(codeStore.sessions.map(s => s.titre)).toEqual(['Corriger']);
    await codeStore.ouvrir(codeStore.sessions[0]);
    expect(codeStore.tour.tours[0].texte).toBe('Bonjour');
    await jusqua(() => demandes('/helix/code/events').length === 1, 'suivi');
    expect(demandes('/helix/code/events')[0].chemin).toContain('after=10');

    expect(await codeStore.envoyer('Corrige le titre')).toBeNull();
    expect(demandes('/helix/code/prompt')[0].corps).toMatchObject({
      sessionID: 's1',
      text: 'Corrige le titre',
    });
    await jusqua(
      () => pc.flux.filter(f => f.chemin.includes('events')).length === 2,
      'suivi rouvert',
    );
    // La fin d'un tour précédent, puis le nôtre.
    evenement(11, 'session.next.step.ended', {finish: 'stop'});
    evenement(12, 'session.next.prompted', {messageID: 'msg-1'});
    evenement(13, 'session.next.tool.called', {
      callID: 'k',
      tool: 'edit',
      input: {filePath: '/projet/a.ts', oldString: 'a\nb', newString: 'a\nc'},
    });
    evenement(14, 'session.next.tool.success', {callID: 'k', content: []});
    evenement(14, 'session.next.text.ended', {text: 'rejoué'});
    evenement(15, 'session.next.text.ended', {text: 'C’est fait.'});
    await jusqua(
      () => codeStore.tour.tours.at(-1)?.texte === 'C’est fait.',
      'réponse',
    );
    expect(codeStore.tour.enCours).toBe(true);
    expect(codeStore.tour.tours.at(-1)!.outils[0]).toMatchObject({
      tool: 'edit',
      etat: 'fini',
    });

    await codeStore.interrompre();
    expect(demandes('/helix/code/interrupt')[0].corps).toEqual({
      sessionID: 's1',
    });
    expect(codeStore.tour).toMatchObject({
      enCours: false,
      fin: {type: 'arret'},
    });
  });

  it('une demande refusée est rendue à la personne', async () => {
    await relier();
    await codeStore.charger();
    await codeStore.ouvrir(codeStore.sessions[0]);
    pc.etat.panne['/helix/code/prompt'] = 503;
    expect(await codeStore.envoyer('Va')).toMatchObject({statut: 503});
    expect(codeStore.tour.tours).toHaveLength(1);
    expect(codeStore.tour.enCours).toBe(false);
  });
});

describe('les approbations', () => {
  const demande = (id: string) => ({
    id,
    resume: 'Envoyer un courriel',
    detail: {
      outil: 'courriel',
      envoi: {a: 'b@example.test', corps: 'Tout le texte'},
    },
    createdAt: 1,
  });

  it('arrivent en direct, entières, et se tranchent d’ici', async () => {
    pc.etat.approbations = [demande('a1')];
    await relier();
    approbationsStore.suivre();
    await jusqua(() => approbationsStore.aJour, 'première lecture');
    expect(approbationsStore.demandes[0].detail?.envoi?.corps).toBe(
      'Tout le texte',
    );

    pc.emettre('/helix/approbation/evenements', {
      type: 'approbation_demandee',
      ...demande('a2'),
    });
    await jusqua(() => approbationsStore.demandes.length === 2, 'la seconde');

    await approbationsStore.repondre('a1', false);
    expect(demandes('/helix/approbation/repondre')[0].corps).toEqual({
      id: 'a1',
      accord: false,
    });
    expect(approbationsStore.demandes.map(d => d.id)).toEqual(['a2']);

    pc.emettre('/helix/approbation/evenements', {
      type: 'approbation_resolue',
      id: 'a2',
    });
    await jusqua(() => approbationsStore.demandes.length === 0, 'répondue');
  });

  it('une réponse qui n’est pas passée laisse la carte', async () => {
    pc.etat.approbations = [demande('a1')];
    await relier();
    await approbationsStore.relire();
    pc.etat.panne['/helix/approbation/repondre'] = 500;
    await approbationsStore.repondre('a1', true);
    expect(approbationsStore.demandes.map(d => d.id)).toEqual(['a1']);
    expect(approbationsStore.echec).toMatchObject({statut: 500});
  });
});
