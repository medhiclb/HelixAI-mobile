/**
 * Le même code contre la vraie passerelle HelixAI, lancée pour l'essai dans un
 * dossier jetable. Demande une copie du dépôt HelixAI avec ses dépendances :
 *
 *   HELIX_DEPOT=/chemin/vers/HelixAI yarn jest passerelle --coverage=false
 *
 * Sans cette variable, l'essai est passé : le contrôle continu de ce dépôt n'a
 * pas la passerelle, et `instance.test.ts` en joue les formes.
 */
import {spawn, type ChildProcess} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {request} from 'node:https';
import {createServer as serveurHttp} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

import * as Keychain from 'react-native-keychain';

import {jusqua} from '../../../jest/helix/instance';
import {transportNode} from '../../../jest/helix/transportNode';
import {approbationsStore} from '../etat/approbations';
import {chatsStore} from '../etat/chats';
import {codeStore} from '../etat/code';
import {liaisonStore} from '../etat/liaison';
import {tachesStore} from '../etat/taches';
import {remplacerTransport} from '../reseau/transport';

const DEPOT = process.env.HELIX_DEPOT;
const MDP = 'Mot-de-passe-essai-2026!';
jest.setTimeout(60_000);

(DEPOT ? describe : describe.skip)('face à la vraie passerelle', () => {
  let d: string;
  let p: ChildProcess;
  let port: number;
  let seance = '';
  let trousseau: string | null = null;
  const modele = serveurHttp((q, r) => {
    if (q.url!.endsWith('/models')) {
      r.setHeader('Content-Type', 'application/json');
      r.end(JSON.stringify({object: 'list', data: [{id: 'essai-7b'}]}));
      return;
    }
    q.resume().on('end', () => {
      r.setHeader('Content-Type', 'text/event-stream');
      for (const content of ['Bon', 'jour ', 'é']) {
        r.write(
          `data: ${JSON.stringify({choices: [{index: 0, delta: {content}}]})}\n\n`,
        );
      }
      r.write(
        `data: ${JSON.stringify({choices: [{index: 0, delta: {}, finish_reason: 'stop'}]})}\n\n`,
      );
      r.end('data: [DONE]\n\n');
    });
  });

  const appel = (chemin: string, corps?: unknown): Promise<any> =>
    new Promise((resoudre, rejeter) => {
      const brut = corps === undefined ? undefined : JSON.stringify(corps);
      const r = request(
        {
          host: '127.0.0.1',
          port,
          path: chemin,
          method: brut === undefined ? 'GET' : 'POST',
          rejectUnauthorized: false,
          agent: false,
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer jeton-essai',
            'X-Helix-Session': seance,
          },
        },
        res => {
          let t = '';
          res
            .on('data', x => (t += x))
            .on('end', () => resoudre(t ? JSON.parse(t) : null));
        },
      );
      r.on('error', rejeter);
      r.end(brut);
    });

  beforeAll(async () => {
    d = mkdtempSync(join(tmpdir(), 'helix-mobile-'));
    await new Promise<void>(ok => modele.listen(0, '127.0.0.1', ok));
    port = await new Promise(ok => {
      const s = createServer();
      s.listen(0, '127.0.0.1', () => {
        const libre = (s.address() as any).port;
        s.close(() => ok(libre));
      });
    });
    await new Promise<void>((ok, non) => {
      spawn(
        join(DEPOT!, 'node_modules/.bin/esbuild'),
        [
          join(DEPOT!, 'gateway/src/index.ts'),
          '--bundle',
          '--platform=node',
          '--format=cjs',
          '--log-level=error',
          `--outfile=${join(d, 'gateway.cjs')}`,
        ],
        {cwd: DEPOT},
      ).on('exit', c => (c === 0 ? ok() : non(new Error(`esbuild ${c}`))));
    });
    writeFileSync(
      join(d, 'profil.json'),
      JSON.stringify({
        chiffrement: 'fichier',
        autoProvision: false,
        backends: [{id: 'exo', enabled: false}],
      }),
    );
    p = spawn(process.execPath, [join(d, 'gateway.cjs')], {
      cwd: d,
      env: {
        PATH: process.env.PATH,
        HOME: join(d, 'home'),
        HELIX_CONFIG: join(d, 'profil.json'),
        HELIX_DATA_DIR: join(d, 'data'),
        HELIX_WORKSPACE: join(d, 'espace'),
        HELIX_GATEWAY_HOST: '0.0.0.0',
        HELIX_GATEWAY_PORT: String(port),
        HELIX_LMSTUDIO_URL: `http://127.0.0.1:${(modele.address() as any).port}/v1`,
        HELIX_EXO_URL: 'http://127.0.0.1:9/v1',
        HELIX_TOKEN: 'jeton-essai',
      } as any,
      stdio: 'ignore',
    });
    for (let i = 0; ; i++) {
      try {
        await appel('/health');
        break;
      } catch (e) {
        if (i > 150) {
          throw e;
        }
        await new Promise(r => setTimeout(r, 100));
      }
    }
    const cree = await appel('/helix/auth/create', {
      fullName: 'Alice',
      email: 'alice@example.test',
      password: MDP,
    });
    seance =
      typeof cree.session === 'string'
        ? cree.session
        : (cree.session?.token ?? cree.token);
    (Keychain as any).ACCESSIBLE = {};
    (Keychain.setGenericPassword as jest.Mock).mockImplementation(
      async (_u, s) => {
        trousseau = s;
      },
    );
    (Keychain.resetGenericPassword as jest.Mock).mockImplementation(
      async () => {
        trousseau = null;
      },
    );
    remplacerTransport(transportNode);
  });

  afterAll(async () => {
    remplacerTransport(null);
    modele.close();
    if (p) {
      const fini = new Promise(r => p.once('exit', r));
      p.kill();
      await fini;
    }
    rmSync(d, {recursive: true, force: true});
  });

  it('relie, mène un Chat, lit Code, les approbations et les tâches, puis s’efface au retrait', async () => {
    const {lien} = await appel('/helix/telephones/inviter', {motDePasse: MDP});
    expect(await liaisonStore.relier(lien, 'iPhone d’essai')).toBeNull();
    expect(liaisonStore.liaison).toMatchObject({compte: {fullName: 'Alice'}});

    await tachesStore.charger();
    expect(tachesStore.lues).toBe(true);
    await chatsStore.charger();
    expect(chatsStore.echec).toBeNull();
    expect(chatsStore.modelesDeChat.map(m => m.id)).toContain('essai-7b');

    expect(await chatsStore.envoyer('Salut')).toBeNull();
    expect(chatsStore.incomplete).toBeNull();
    expect(chatsStore.enregistrement).toBe('a-jour');
    // L'ordinateur, avec sa propre séance, lit le même Chat.
    const vus = await appel('/helix/data/sessions');
    expect(vus.value).toHaveLength(1);
    expect(vus.value[0].messages.map((m: any) => m.content)).toEqual([
      'Salut',
      'Bonjour é',
    ]);

    approbationsStore.suivre();
    await jusqua(() => approbationsStore.aJour, 'approbations');
    expect(approbationsStore.demandes).toEqual([]);

    await codeStore.charger();
    expect(codeStore.echec).toBeNull();
    expect(codeStore.sessions).toEqual([]);

    const {sessions} = await appel('/helix/auth/sessions');
    const moi = sessions.find((s: any) => s.telephone);
    expect(moi).toMatchObject({poste: 'iPhone d’essai', telephone: 'ios'});
    await appel('/helix/auth/revoke', {id: moi.id});
    await tachesStore.charger();
    await jusqua(() => trousseau === null, 'retrait');
    expect(liaisonStore.relie).toBe(false);
    expect(liaisonStore.retirePar).toBeTruthy();
  });
});
