/**
 * Compile le vrai module réseau iOS pour ce Mac et l'essaie contre des serveurs
 * HTTPS jetables. `node scripts/helix/essai-swift.mjs` (macOS, outils Xcode).
 */
import {execFileSync, spawn} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {networkInterfaces, tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import tls from './serveur-tls.cjs';

const {serveurTls} = tls;
const ici = dirname(fileURLToPath(import.meta.url));
const racine = join(ici, '../..');
const d = mkdtempSync(join(tmpdir(), 'helix-swift-'));
let echecs = 0;
const verifier = (nom, ok, vu) => {
  console.log(`${ok ? 'ok   ' : 'ECHEC'} ${nom}${ok ? '' : ` : ${JSON.stringify(vu)}`}`);
  if (!ok) echecs++;
};

// Les règles réseau de l'application (ATS) sont celles de son Info.plist : on
// les donne au programme d'essai, sinon il passerait là où l'iPhone refuse.
const ats = execFileSync('plutil', ['-extract', 'NSAppTransportSecurity', 'xml1', '-o', '-',
  join(racine, 'ios/PocketPal/Info.plist')]).toString().match(/<dict>[\s\S]*<\/dict>/)[0];
writeFileSync(join(d, 'Info.plist'), `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>fr.helix-agence.mobile.essai</string>
<key>CFBundleName</key><string>essai</string><key>NSAppTransportSecurity</key>${ats}</dict></plist>`);
const bin = join(d, 'essai');
execFileSync('swiftc', ['-O', '-o', bin, join(racine, 'ios/PocketPal/Helix/HelixReseauCoeur.swift'),
  join(ici, 'essai/main.swift'), '-Xlinker', '-sectcreate', '-Xlinker', '__TEXT', '-Xlinker',
  '__info_plist', '-Xlinker', join(d, 'Info.plist')], {stdio: 'inherit'});

const lancer = (url, epingle, {annulerApres = 0, delai = 5, corps = ''} = {}) =>
  new Promise(ok => {
    const p = spawn(bin, [url, epingle ?? '-', String(annulerApres), String(delai), corps]);
    let s = '';
    p.stdout.on('data', x => (s += x));
    p.stderr.on('data', x => (s += x));
    p.on('close', () => ok(s.trim().split('\n').filter(Boolean).map(l => JSON.parse(l))));
  });

const repondre = (q, r) => {
  if (q.url === '/flux') {
    r.writeHead(200, {'content-type': 'text/event-stream'});
    let n = 0;
    const m = setInterval(() => {
      r.write(`data: ${++n}\n\n`);
      if (n === 5) { clearInterval(m); r.end(); }
    }, 120);
    r.on('close', () => clearInterval(m));
  } else if (q.url === '/sans-fin') {
    r.writeHead(200);
    const m = setInterval(() => r.write('.'), 50);
    r.on('close', () => clearInterval(m));
  } else if (q.url === '/ailleurs') {
    r.writeHead(302, {location: `https://127.0.0.1:${autre.port}/`}).end();
  } else if (q.url === '/muet') {
    // Rien, exprès.
  } else if (q.url === '/coupe') {
    r.writeHead(200, {'content-length': '100'});
    r.write('debut');
    setTimeout(() => r.destroy(), 100);
  } else {
    let recu = '';
    q.on('data', x => (recu += x));
    q.on('end', () => r.writeHead(200, {'x-essai': 'oui'}).end(`${q.method} ${q.headers['x-jeton'] ?? ''} ${recu}`));
  }
};
const bon = await serveurTls(repondre);
const rsa = await serveurTls(repondre, 'rsa');
const autre = await serveurTls(repondre);
const base = `https://127.0.0.1:${bon.port}`;
const code = e => e.at(-1)?.code ?? e.at(-1)?.type;
const texte = e => e.filter(x => x.type === 'morceau').map(x => x.texte).join('');

try {
  let e = await lancer(`${base}/echo`, bon.empreinte, {corps: 'bonjour é'});
  verifier('la bonne clé (P-256) passe, en-têtes et corps arrivent', code(e) === 'fin' && texte(e) === 'POST secret bonjour é' && e[0].statut === 200, e);
  e = await lancer(`https://127.0.0.1:${rsa.port}/echo`, rsa.empreinte);
  verifier('la bonne clé (RSA) passe', code(e) === 'fin', e);

  const avant = {...autre.vu};
  e = await lancer(`https://127.0.0.1:${autre.port}/echo`, bon.empreinte, {corps: 'secret'});
  verifier('une autre clé est refusée', code(e) === 'epingle' && e.length === 1, e);
  verifier('et rien de la requête ne lui est parvenu', autre.vu.requetes === avant.requetes && autre.vu.octets === 0, autre.vu);

  e = await lancer(`${base}/echo`, null);
  verifier('sans empreinte, un certificat inconnu est refusé', code(e) === 'epingle' && e.length === 1, e);

  e = await lancer(`${base}/flux`, bon.empreinte);
  const m = e.filter(x => x.type === 'morceau');
  verifier('la réponse arrive au fil de l’eau', m.length === 5 && m[4].ms - m[0].ms > 300 && code(e) === 'fin', e);

  const coupees = bon.vu.coupees;
  e = await lancer(`${base}/sans-fin`, bon.empreinte, {annulerApres: 0.4});
  await new Promise(ok => setTimeout(ok, 200));
  verifier('annuler coupe la connexion', code(e) === 'annule' && bon.vu.coupees > coupees, e);

  const n = autre.vu.requetes;
  e = await lancer(`${base}/ailleurs`, bon.empreinte);
  verifier('une redirection n’est pas suivie', code(e) === 'redirection' && autre.vu.requetes === n, e);
  e = await lancer(`${base}/muet`, bon.empreinte, {delai: 1});
  verifier('un silence trop long s’arrête', code(e) === 'delai', e);
  e = await lancer(`${base}/coupe`, bon.empreinte);
  verifier('une réponse tronquée n’est pas une fin', code(e) === 'coupe', e);
  e = await lancer('https://127.0.0.1:9/', bon.empreinte);
  verifier('personne au bout : injoignable', code(e) === 'injoignable', e);
  e = await lancer(`http://127.0.0.1:${bon.port}/echo`, bon.empreinte);
  verifier('http est refusé', code(e) === 'interne', e);

  // Les sortes d'adresses que l'ordinateur met dans son QR code.
  const lan = Object.values(networkInterfaces()).flat().find(i => i.family === 'IPv4' && !i.internal)?.address;
  let local = null;
  try {
    local = `${execFileSync('scutil', ['--get', 'LocalHostName']).toString().trim()}.local`;
  } catch {
    // Une machine sans nom Bonjour (un exécuteur de CI) : l'adresse suffit.
  }
  const noms = [lan, local].filter(Boolean);
  for (const h of noms) {
    e = await lancer(`https://${h}:${bon.port}/echo`, bon.empreinte);
    verifier(`certificat auto-signé accepté sur ${h === lan ? 'une adresse du réseau local' : 'un nom .local'}`, code(e) === 'fin', e);
  }
} finally {
  await Promise.all([bon, rsa, autre].map(s => s.fermer()));
  rmSync(d, {recursive: true, force: true});
}
console.log(echecs ? `${echecs} échec(s)` : 'Tout est bon.');
process.exit(echecs ? 1 : 0);
