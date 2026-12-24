/**
 * Le module natif, joué par Node : la même règle que Swift et Kotlin (la clé
 * du certificat se vérifie avant d'écrire le premier octet de la requête), pour
 * essayer tout le code de l'application contre un vrai serveur TLS.
 */
import {createHash} from 'node:crypto';
import {request} from 'node:http';
import {connect} from 'node:tls';

import {
  ErreurReseau,
  type CodeErreurReseau,
  type Transport,
} from '../../src/helix/reseau/transport';

export const transportNode: Transport = {
  ouvrir(requete, suivi) {
    const u = new URL(requete.url);
    let fini = false;
    let silence: ReturnType<typeof setTimeout>;
    const socket = connect({
      host: u.hostname,
      port: Number(u.port || 443),
      rejectUnauthorized: requete.epingle === null,
    });
    const echouer = (code: CodeErreurReseau) => {
      if (!fini) {
        fini = true;
        clearTimeout(silence);
        socket.destroy();
        suivi.erreur(new ErreurReseau(code));
      }
    };
    const vivant = () => {
      clearTimeout(silence);
      silence = setTimeout(() => echouer('delai'), requete.delaiMs);
    };
    vivant();
    let partie = false;
    socket.on('error', () => echouer(partie ? 'coupe' : 'injoignable'));
    socket.on('close', () => echouer(partie ? 'coupe' : 'injoignable'));
    socket.once('secureConnect', () => {
      const cle = socket
        .getPeerX509Certificate()!
        .publicKey.export({type: 'spki', format: 'der'});
      if (
        requete.epingle &&
        createHash('sha256').update(cle).digest('hex') !== requete.epingle
      ) {
        echouer('epingle');
        return;
      }
      partie = true;
      const r = request(
        {
          createConnection: () => socket,
          host: u.hostname,
          path: u.pathname + u.search,
          method: requete.methode,
          headers: {
            ...requete.entetes,
            ...(requete.corps === undefined
              ? {}
              : {'Content-Length': Buffer.byteLength(requete.corps)}),
          },
        },
        reponse => {
          if (reponse.statusCode! >= 300 && reponse.statusCode! < 400) {
            echouer('redirection');
            return;
          }
          vivant();
          suivi.reponse(
            reponse.statusCode!,
            reponse.headers as Record<string, string>,
          );
          reponse.on('data', d => {
            if (!fini) {
              vivant();
              suivi.morceau(d);
            }
          });
          reponse.on('aborted', () => echouer('coupe'));
          reponse.on('end', () => {
            if (!fini && reponse.complete) {
              fini = true;
              clearTimeout(silence);
              socket.destroy();
              suivi.fin();
            }
          });
        },
      );
      r.on('error', () => echouer('coupe'));
      r.end(requete.corps);
    });
    return () => echouer('annule');
  },
};
