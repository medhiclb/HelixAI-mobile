/**
 * Une fausse instance HelixAI derrière un vrai TLS à certificat auto-signé :
 * les routes du contrat (docs/CONTRAT-HELIX.md), avec les formes et les refus
 * de la passerelle.
 */
import type {IncomingMessage, ServerResponse} from 'node:http';

const {serveurTls} = require('../../scripts/helix/serveur-tls.cjs');

export const CODE = 'ABCD-EFGH-JKMN-PQRS';
export const COMPTE = {
  id: 'alice',
  email: 'alice@example.test',
  fullName: 'Alice',
};

type Reponse = ServerResponse<IncomingMessage>;

export async function instance() {
  const etat = {
    codeValable: true,
    retire: false,
    /** Statut à rendre à la place de la réponse normale, par chemin. */
    panne: {} as Record<string, number>,
    revision: 7,
    chats: [] as any[],
    /** Appelée juste avant une écriture : ce que l'ordinateur fait au même moment. */
    avantEcriture: null as null | (() => void),
    reponseChat: null as null | ((r: Reponse) => void),
    approbations: [] as any[],
    codeEvenements: [] as any[],
    enCours: false,
  };
  const recues: {
    methode: string;
    chemin: string;
    entetes: IncomingMessage['headers'];
    corps: any;
  }[] = [];
  const flux: {chemin: string; r: Reponse}[] = [];

  const s = await serveurTls(async (q: IncomingMessage, r: Reponse) => {
    let brut = '';
    for await (const d of q) {
      brut += d;
    }
    const corps = brut ? JSON.parse(brut) : undefined;
    const chemin = q.url!;
    recues.push({methode: q.method!, chemin, entetes: q.headers, corps});
    const json = (statut: number, o: unknown) => {
      r.writeHead(statut, {'Content-Type': 'application/json'});
      r.end(JSON.stringify(o));
    };
    const refus = (statut: number, code: string, message = code) =>
      json(statut, {error: {message, code}});
    const sse = () => {
      r.writeHead(200, {'Content-Type': 'text/event-stream'});
      r.write(': veille\n\n');
      flux.push({chemin, r});
    };

    if (chemin === '/health') {
      return json(200, {ok: true});
    }
    if (chemin === '/helix/telephones/relier') {
      if (!etat.codeValable || corps.code !== CODE) {
        return refus(403, 'code-inconnu');
      }
      etat.codeValable = false;
      return json(200, {
        jeton: 'jeton-instance',
        seance: 'seance-telephone',
        expire: Date.now() + 1e9,
        compte: COMPTE,
        produit: 'Helix',
      });
    }
    if (
      etat.retire ||
      q.headers.authorization !== 'Bearer jeton-instance' ||
      q.headers['x-helix-session'] !== 'seance-telephone'
    ) {
      return refus(401, 'seance-requise');
    }
    if (etat.panne[chemin]) {
      return refus(etat.panne[chemin], 'panne');
    }
    if (chemin === '/helix/telephones/quitter') {
      etat.retire = true;
      return json(200, {ok: true});
    }
    if (chemin === '/helix/taches-programmees') {
      return json(200, {
        taches: [
          {
            id: 't1',
            titre: 'Revue',
            consigne: 'Résume',
            rythme: {type: 'jour'},
            active: true,
            executions: [{quand: 1, ok: true, resultat: 'Rien de neuf'}],
          },
        ],
      });
    }
    if (chemin === '/helix/models') {
      return json(200, {
        models: [
          {id: 'qwen', uid: 'lm:qwen', roles: ['chat'], loaded: true},
          {id: 'plongement', uid: 'lm:plongement', roles: ['embedding']},
        ],
      });
    }
    if (chemin === '/helix/data/accounts') {
      return json(200, {value: [{...COMPTE, organisationId: 'org_a'}]});
    }
    if (chemin === '/helix/data/sessions') {
      return json(200, {value: etat.chats, revision: etat.revision});
    }
    if (chemin.startsWith('/helix/data/sessions/') && q.method === 'PUT') {
      etat.avantEcriture?.();
      etat.avantEcriture = null;
      if (corps.base !== etat.revision) {
        return refus(409, 'revision-depassee');
      }
      etat.chats = [
        ...etat.chats.filter(c => c.id !== corps.value.id),
        corps.value,
      ];
      return json(200, {revision: ++etat.revision});
    }
    if (chemin === '/v1/chat/completions') {
      r.writeHead(200, {'Content-Type': 'text/event-stream'});
      return etat.reponseChat!(r);
    }
    if (chemin === '/helix/approbation') {
      return json(200, {enAttente: etat.approbations});
    }
    if (chemin === '/helix/approbation/evenements') {
      return sse();
    }
    if (chemin === '/helix/approbation/repondre') {
      etat.approbations = etat.approbations.filter(a => a.id !== corps.id);
      return json(200, {ok: true});
    }
    if (chemin === '/helix/code') {
      return json(200, {available: true, projectDir: '/projet'});
    }
    if (chemin === '/helix/code/sessions') {
      return json(200, {
        sessions: [
          {
            id: 's1',
            titre: 'Corriger',
            dossier: '/projet',
            creee: '1',
            maj: '2',
          },
        ],
      });
    }
    if (chemin === '/helix/code/sessions/s1') {
      return json(200, {
        session: {id: 's1', titre: 'Corriger', dossier: '/projet'},
        messages: [{role: 'user', texte: 'Bonjour', outils: []}],
        enCours: etat.enCours,
        dernier: 10,
      });
    }
    if (chemin.startsWith('/helix/code/events')) {
      return sse();
    }
    if (chemin === '/helix/code/prompt') {
      return json(200, {data: {id: 'msg-1'}});
    }
    if (chemin === '/helix/code/interrupt') {
      return json(200, {ok: true});
    }
    return refus(404, 'inconnue');
  });

  return {
    etat,
    recues,
    flux,
    empreinte: s.empreinte as string,
    port: s.port as number,
    vu: s.vu as {requetes: number; octets: number; coupees: number},
    adresse: `https://127.0.0.1:${s.port}`,
    fermer: s.fermer as () => Promise<void>,
    emettre(debut: string, donnees: unknown) {
      for (const f of flux) {
        if (f.chemin.startsWith(debut) && !f.r.destroyed) {
          f.r.write(`data: ${JSON.stringify(donnees)}\n\n`);
        }
      }
    },
    lien(adresses?: string[], empreinte?: string) {
      const p = new URLSearchParams({
        v: '1',
        c: CODE,
        n: 'Mac de Alice',
        e: empreinte ?? s.empreinte,
      });
      for (const a of adresses ?? [`https://127.0.0.1:${s.port}`]) {
        p.append('a', a);
      }
      return `helixai://relier#${p}`;
    },
  };
}

/** Attend qu'une condition devienne vraie, sans dormir un temps deviné. */
export async function jusqua(vrai: () => boolean, quoi: string) {
  const fin = Date.now() + 4_000;
  while (!vrai()) {
    if (Date.now() > fin) {
      throw new Error(`jamais arrivé : ${quoi}`);
    }
    await new Promise(r => setTimeout(r, 10));
  }
}
