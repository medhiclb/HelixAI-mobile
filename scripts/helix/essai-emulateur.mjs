/**
 * Le téléphone et l'ordinateur, pour de vrai (25/12/2026) : un Android émulé
 * déjà démarré, l'application installée, et une instance HelixAI lancée ici.
 *
 *   HELIX_PC=<dépôt HelixAI> PAQUET=<nom du paquet> node scripts/helix/essai-emulateur.mjs <dossier des vues>
 *
 * Le lien est celui que l'instance met dans son QR code, sans y toucher : son
 * adresse, sa clé, son code. Seul le modèle est faux, pour que la réponse soit connue.
 */
import assert from 'node:assert/strict';
import {execFileSync, spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {request} from 'node:https';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const PC = process.env.HELIX_PC;
const PAQUET = process.env.PAQUET;
const VUES = process.argv[2] ?? 'vues';
mkdirSync(VUES, {recursive: true});
const TMP = mkdtempSync(join(tmpdir(), 'helix-emulateur-'));
const MDP = 'Mot-de-passe-essai-2026!';
const attendre = ms => new Promise(r => setTimeout(r, ms));
const adb = (...a) => execFileSync('adb', a, {maxBuffer: 5e7});
const shell = c => adb('shell', c).toString();

/* ---------------------------- le téléphone ---------------------------- */

let vue = 0;
const photo = nom =>
  writeFileSync(
    join(VUES, `${String(++vue).padStart(2, '0')}-${nom}.png`),
    adb('exec-out', 'screencap', '-p'),
  );
function ecran() {
  try {
    shell('uiautomator dump /sdcard/e.xml');
    return shell('cat /sdcard/e.xml');
  } catch {
    return '';
  }
}
const echapper = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** L'élément qui porte ce testID, ou ce texte. */
function element(xml, cherche) {
  // uiautomator écrit parfois l'apostrophe en entité.
  const c = echapper(cherche).replaceAll("'", "(?:'|&apos;|&#39;)");
  const noeud = (xml.match(/<node [^>]*>/g) ?? []).find(n =>
    new RegExp(`(?:resource-id|text|content-desc)="(?:[^"]*:id/)?${c}"`).test(n),
  );
  const b = noeud && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(noeud);
  return b && {x: (+b[1] + +b[3]) >> 1, y: (+b[2] + +b[4]) >> 1, noeud};
}
async function voir(cherche, secondes = 40) {
  const fin = Date.now() + secondes * 1000;
  let xml = '';
  while (Date.now() < fin) {
    xml = ecran();
    // Un système lent propose de fermer une application : ce n'est pas la nôtre qui a planté.
    const patienter = element(xml, 'android:id/aerr_wait') ?? element(xml, 'Wait');
    if (patienter) shell(`input tap ${patienter.x} ${patienter.y}`);
    const e = element(xml, cherche);
    if (e) return e;
    // Une phrase peut être un morceau d'un texte plus long ; un testID, jamais :
    // « liaison » se trouvait dans « echec-liaison », et l'essai disait « ok ».
    if (cherche.includes(' ') && xml.includes(cherche)) return {noeud: xml};
    if (element(xml, 'echec-liaison')) {
      photo('refus');
      throw new Error(`liaison refusée : ${(xml.match(/text="[^"]+"/g) ?? []).join(' ')}`);
    }
    await attendre(700);
  }
  photo('introuvable');
  writeFileSync(join(VUES, 'introuvable.xml'), xml);
  throw new Error(`pas à l'écran : ${cherche}`);
}
async function toucher(cherche) {
  const e = await voir(cherche);
  shell(`input tap ${e.x} ${e.y}`);
  await attendre(1200);
}
/** Ferme l'application, la rouvre, et revient à « Mon ordinateur » par le menu. */
async function relancer() {
  shell(`am force-stop ${PAQUET}`);
  shell(`monkey -p ${PAQUET} -c android.intent.category.LAUNCHER 1`);
  // Juste après l'ouverture, un appui peut se perdre : on recommence tant que le menu est fermé.
  for (let i = 0; ; i++) {
    await toucher('menu-button');
    if (i === 0) photo('chat-du-telephone');
    if (element(ecran(), 'drawer-item-ordinateur')) break;
    if (i > 5) throw new Error('le menu ne s’ouvre pas');
  }
  await aller('drawer-item-ordinateur', 'mon-ordinateur');
}
/**
 * Touche, et recommence si l'écran suivant ne vient pas : sur un émulateur
 * chargé, un appui se perd. Seulement pour des gestes sans effet s'ils sont refaits.
 */
async function aller(cherche, ensuite) {
  for (let i = 0; ; i++) {
    await toucher(cherche);
    for (let j = 0; j < 4; j++) {
      if (element(ecran(), ensuite)) return;
      await attendre(700);
    }
    if (i > 5) throw new Error(`« ${cherche} » ne mène pas à « ${ensuite} »`);
    if (!element(ecran(), cherche)) return void (await voir(ensuite));
  }
}
const ok = nom => console.log(`ok  ${nom}`);

/* ----------------------------- l'ordinateur ----------------------------- */

const recues = [];
const PROJET = join(TMP, 'projet');
mkdirSync(PROJET);
const lm = createServer((req, res) => {
  let corps = '';
  req.on('data', b => (corps += b));
  req.on('end', async () => {
    if (req.url === '/v1/models') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({data: [{id: 'mistralai/ministral-3-3b', object: 'model'}]}));
    }
    if (req.url !== '/v1/chat/completions') return res.writeHead(404).end('{}');
    const d = JSON.parse(corps);
    recues.push(d);
    const mots = 'Bonjour depuis votre ordinateur, tout fonctionne.'.split(/(?= )/);
    if (!d.stream) {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify({choices: [{index: 0, message: {role: 'assistant', content: mots.join('')}, finish_reason: 'stop'}]}));
    }
    res.writeHead(200, {'Content-Type': 'text/event-stream'});
    // Code : le modèle écrit un fichier, puis répond une fois l'outil passé.
    const outils = (d.tools ?? []).map(o => o?.function?.name);
    const demande = JSON.stringify(d.messages);
    if (outils.includes('write') && demande.includes('Ecris un fichier') && !d.messages.some(m => m.role === 'tool')) {
      const appelOutil = {index: 0, id: 'appel-1', type: 'function', function: {name: 'write', arguments: JSON.stringify({filePath: join(PROJET, 'bonjour.txt'), content: 'Écrit depuis le téléphone\n'})}};
      res.write(`data: ${JSON.stringify({choices: [{index: 0, delta: {role: 'assistant', content: null, tool_calls: [appelOutil]}}]})}\n\n`);
      return res.end(`data: ${JSON.stringify({choices: [{index: 0, delta: {}, finish_reason: 'tool_calls'}]})}\n\ndata: [DONE]\n\n`);
    }
    for (const m of mots) {
      res.write(`data: ${JSON.stringify({choices: [{index: 0, delta: {content: m}}]})}\n\n`);
      await attendre(150);
    }
    res.end(`data: ${JSON.stringify({choices: [{index: 0, delta: {}, finish_reason: 'stop'}]})}\n\ndata: [DONE]\n\n`);
  });
});
await new Promise(r => lm.listen(0, '127.0.0.1', r));
const PORT = 41873;
const appel = (chemin, entetes = {}, corps, methode) =>
  new Promise((bon, non) => {
    const brut = corps === undefined ? undefined : JSON.stringify(corps);
    const r = request(
      // Notre propre instance, sur cette machine : c'est le téléphone qui vérifie la clé.
      {host: '127.0.0.1', port: PORT, path: chemin, method: methode ?? (brut ? 'POST' : 'GET'), rejectUnauthorized: false, agent: false, headers: {'Content-Type': 'application/json', ...entetes}},
      res => {
        let t = '';
        res.on('data', x => (t += x)).on('end', () => bon({statut: res.statusCode, corps: t ? JSON.parse(t) : null}));
      },
    );
    r.on('error', non);
    r.end(brut);
  });

writeFileSync(join(TMP, 'profil.json'), JSON.stringify({chiffrement: 'fichier', backends: [{id: 'exo', enabled: false}]}));
const passerelle = spawn(process.execPath, [join(PC, 'gateway/src/index.ts')], {
  cwd: PC,
  env: {...process.env, HOME: join(TMP, 'maison'), HELIX_CONFIG: join(TMP, 'profil.json'), HELIX_DATA_DIR: join(TMP, 'donnees'), HELIX_WORKSPACE: join(TMP, 'espace'), HELIX_CODE_DIR: PROJET, HELIX_GATEWAY_HOST: '0.0.0.0', HELIX_GATEWAY_PORT: String(PORT), HELIX_LMSTUDIO_URL: `http://127.0.0.1:${lm.address().port}/v1`, HELIX_EXO_URL: 'http://127.0.0.1:9/v1', HELIX_SANS_MISE_A_JOUR: '1', HELIX_TOKEN: 'jeton-essai'},
  stdio: ['ignore', 'inherit', 'inherit'],
});
try {
  for (let i = 0; ; i++) {
    try {
      await appel('/health');
      break;
    } catch {
      if (i > 200) throw new Error('la passerelle ne démarre pas');
      await attendre(150);
    }
  }
  const J = {Authorization: 'Bearer jeton-essai'};
  const cree = (await appel('/helix/auth/create', J, {fullName: 'Alice', email: 'alice@example.test', password: MDP})).corps;
  const A = {...J, 'X-Helix-Session': cree.session?.token ?? cree.session ?? cree.token};
  // Le vrai moteur de Code, posé par l'instance elle-même pendant que le téléphone se relie.
  await appel('/helix/code/installer', A, {});
  const chats = async () => (await appel('/helix/data/sessions', A)).corps.value ?? [];
  const invitation = await appel('/helix/telephones/inviter', A, {motDePasse: MDP});
  assert.equal(invitation.statut, 200, JSON.stringify(invitation.corps));

  /* --------------------------- relier --------------------------- */
  shell(`am force-stop ${PAQUET}`);
  shell(`monkey -p ${PAQUET} -c android.intent.category.LAUNCHER 1`);
  await voir('bienvenue-ordinateur', 120);
  await attendre(1500);
  photo('accueil');
  await aller('bienvenue-ordinateur', 'mon-ordinateur');
  photo('mon-ordinateur');
  shell(`am start -a android.intent.action.VIEW -d '${invitation.corps.lien}' ${PAQUET}`);
  await voir('confirmer-liaison');
  photo('confirmer');
  await toucher('bouton-relier');
  await voir('etat-connexion');
  await attendre(1500);
  photo('relie');
  const seances = (await appel('/helix/auth/sessions', A)).corps.sessions;
  assert.ok(seances.some(s => s.telephone === 'android'), "l'ordinateur voit le téléphone");
  ok('relié par le lien du QR code, clé du certificat vérifiée');

  /* ---------------------------- Chat ---------------------------- */
  await aller("Chats de l'ordinateur", 'chats-pc');
  photo('chats-vide');
  await aller('nouveau-chat', 'conversation');
  // Le champ s'ouvre quand le modèle de l'ordinateur est connu : taper avant écrirait ailleurs.
  for (let i = 0; !/enabled="true"/.test((await voir('saisie')).noeud); i++) {
    if (i > 20) {
      photo('saisie-inactive');
      throw new Error("le champ de saisie reste inactif : aucun modèle de l'ordinateur ?");
    }
    await attendre(500);
  }
  photo('chat-nouveau');
  await toucher('saisie');
  shell('input text "Bonjour%sdepuis%smon%stelephone"');
  photo('chat-ecrit');
  await toucher('envoyer');
  await voir('Bonjour depuis votre ordinateur, tout fonctionne.', 60);
  await attendre(2500);
  photo('chat-reponse');
  assert.ok(recues.some(d => JSON.stringify(d.messages).includes('Bonjour depuis mon telephone')), "le modèle de l'ordinateur a reçu la question");
  let gardes = [];
  for (let i = 0; i < 20 && !(gardes[0]?.messages?.length >= 2); i++) {
    await attendre(500);
    gardes = await chats();
  }
  assert.equal(gardes.length, 1);
  assert.deepEqual(gardes[0].messages.map(m => m.role), ['user', 'assistant'], "l'échange est enregistré sur l'ordinateur");
  ok("Chat : question du téléphone, réponse du modèle de l'ordinateur, gardée sur l'ordinateur");

  /* ------------------------- Code, tâches ------------------------- */
  shell('input keyevent 111'); // ferme le clavier
  await relancer();
  await voir('etat-connexion');
  await aller('Tâches programmées', 'taches-pc');
  await attendre(2000);
  photo('taches');
  for (let i = 0; !(await appel('/helix/code', A)).corps.available; i++) {
    if (i > 90) throw new Error("OpenCode n'est pas posé");
    await attendre(1000);
  }
  await relancer();
  await voir('etat-connexion');
  await aller('Code', 'code-pc');
  await attendre(2000);
  photo('code');
  await aller('nouvelle-session', 'session-code');
  await attendre(1500);
  await toucher('saisie');
  shell('input text "Ecris%sun%sfichier"');
  await toucher('envoyer');
  const fichier = join(PROJET, 'bonjour.txt');
  for (let i = 0; !existsSync(fichier); i++) {
    if (i > 60) throw new Error("Code n'a pas écrit le fichier");
    const accord = element(ecran(), 'approbation-accepter');
    if (accord) {
      photo('code-accord');
      shell(`input tap ${accord.x} ${accord.y}`);
    }
    await attendre(1000);
  }
  assert.equal(readFileSync(fichier, 'utf8'), 'Écrit depuis le téléphone\n');
  await voir('Bonjour depuis votre ordinateur, tout fonctionne.', 60);
  await attendre(1500);
  photo('code-fini');
  ok("Code : lancé du téléphone, le fichier est écrit sur l'ordinateur");
  ok('toujours relié après un redémarrage ');

  /* ---------------------------- retrait ---------------------------- */
  const tel = (await appel('/helix/auth/sessions', A)).corps.sessions.find(s => s.telephone);
  await appel('/helix/auth/revoke', A, {id: tel.id});
  await relancer();
  await voir('telephone-retire', 60);
  photo('retire');
  ok("retiré depuis l'ordinateur : le téléphone efface tout et le dit");
} catch (e) {
  try {
    photo('echec');
  } catch {}
  console.error(e);
  process.exitCode = 1;
} finally {
  try {
    const m = await appel('/v1/models', {Authorization: 'Bearer jeton-essai'});
    console.log('modèles', m.statut, JSON.stringify(m.corps).slice(0, 600));
  } catch {}
  passerelle.kill();
  lm.close();
}
