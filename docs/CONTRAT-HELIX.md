# Contrat téléphone <-> instance Helix (v1, 24/12/2026)

Passerelle : `gateway/src` du dépôt [HelixAI](https://github.com/medhiclb/HelixAI).

## Lien (QR code affiché par le PC)
`helixai://relier#v=1&c=<CODE>&n=<nom de la machine>&e=<empreinte>&a=<url>&a=<url>...`
- champs encodés comme `URLSearchParams` ; le fragment (jamais `?`) ; 1 à 4 adresses `a`, dans l'ordre à essayer
  (nom .local, adresse du Wi-Fi, adresses de réseau privé type Tailscale/WireGuard, qui marchent hors de chez soi).
- `c` : 16 caractères (4 groupes de 4 séparés par des tirets), à usage unique, 10 minutes.
- `e` : SHA-256 en hexadécimal minuscule de la clé publique du serveur (DER SubjectPublicKeyInfo). Présent quand
  le certificat est auto-signé. ABSENT : certificat reconnu, validation normale du système, rien à épingler.
- Toute adresse est en `https:`. Refuser `http:` (sauf 127.0.0.1/localhost dans les essais).

## Épinglage
Avec `e` : accepter la connexion si et seulement si la clé publique présentée a cette empreinte (noms et dates du
certificat ignorés, la clé fait foi ; elle reste la même quand le certificat est refait). Sinon couper AVANT
d'envoyer quoi que ce soit. Vaut pour chaque connexion, redirections interdites.

## Relier
`POST /helix/telephones/relier` (public, 10/min) `{code, nom, plateforme: "ios"|"android"}`
-> 200 `{jeton, seance, expire, compte:{id, email, fullName, organisationId}, produit}` | 4xx `{error:{message, code?}}`
(`code-inconnu` : faux, expiré ou déjà utilisé).
Ensuite chaque requête porte `Authorization: Bearer <jeton>` ET `X-Helix-Session: <seance>`, et `X-Helix-Langue: <langue>`.
La séance dure 30 jours, prolongée à chaque usage, un an au plus. 401 sur une route qui exige la séance = téléphone retiré
depuis le PC : effacer jeton, séance et tout ce qui vient de l'instance, le dire.
Une erreur réseau n'efface JAMAIS rien.
`POST /helix/telephones/quitter` (avec séance) -> le téléphone se retire lui-même.

## Routes existantes à utiliser (lire index.ts et les modules pour les formes exactes)
- `GET /health`, `GET /helix/models`, `POST /v1/chat/completions` (flux SSE, évènements propres à Helix : voir
  `src/lib/gateway.ts` de l'interface, `streamChat`)
- Chats enregistrés sur l'instance : `/helix/data/sessions...` (voir `src/lib/store/sync.ts`, `src/lib/store/sessions*`)
- Code : `/helix/code`, `/helix/code/session`, `/helix/code/prompt`, `/helix/code/interrupt`, `/helix/code/sessions`,
  `/helix/code/sessions/<id>`, `/helix/code/events` (SSE) (voir `src/lib/code*.ts`, `src/hooks/useCode*`)
- Approbations : `GET /helix/approbation`, `POST /helix/approbation/repondre`, `/helix/approbation/evenements` (SSE)
- Tâches programmées et rapports : `/helix/taches-programmees`, `/helix/taches-programmees/rapports`
- Dictée : `POST /helix/dictee`
