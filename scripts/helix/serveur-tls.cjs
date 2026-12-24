/**
 * Un serveur HTTPS jetable, à certificat auto-signé, pour essayer le module
 * réseau et le code de l'application. Il compte ce qu'il reçoit : c'est ainsi
 * qu'on sait qu'un refus a bien eu lieu avant le premier octet de la requête.
 */
const {createHash, createPublicKey} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {mkdtempSync, readFileSync, rmSync} = require('node:fs');
const {createServer} = require('node:https');
const {tmpdir} = require('node:os');
const {join} = require('node:path');

/** @returns {{key: Buffer, cert: Buffer, empreinte: string}} */
function certificat(type = 'ec') {
  const d = mkdtempSync(join(tmpdir(), 'helix-tls-'));
  try {
    const cle = type === 'ec' ? ['ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1'] : ['rsa:2048'];
    execFileSync('openssl', ['req', '-x509', '-newkey', ...cle, '-nodes', '-days', '365',
      '-subj', '/CN=Helix', '-addext', 'subjectAltName=DNS:helix.local',
      '-keyout', join(d, 'k'), '-out', join(d, 'c')], {stdio: 'ignore'});
    const cert = readFileSync(join(d, 'c'));
    const spki = createPublicKey(cert).export({type: 'spki', format: 'der'});
    return {key: readFileSync(join(d, 'k')), cert, empreinte: createHash('sha256').update(spki).digest('hex')};
  } finally {
    rmSync(d, {recursive: true, force: true});
  }
}

async function serveurTls(repondre, type) {
  const c = certificat(type);
  const vu = {requetes: 0, octets: 0, coupees: 0};
  const s = createServer({key: c.key, cert: c.cert}, (q, r) => {
    vu.requetes++;
    q.on('data', d => (vu.octets += d.length));
    r.on('close', () => r.writableFinished || vu.coupees++);
    repondre(q, r);
  });
  await new Promise(ok => s.listen(0, '0.0.0.0', ok));
  return {
    port: s.address().port,
    empreinte: c.empreinte,
    vu,
    fermer: () => new Promise(ok => { s.closeAllConnections(); s.close(ok); }),
  };
}

module.exports = {certificat, serveurTls};
