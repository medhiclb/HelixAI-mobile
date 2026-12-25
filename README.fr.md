<div align="center">

<img src="docs/helix.png" alt="Helix" width="96" />

# Helix pour iPhone et Android

**Le compagnon de [HelixAI](https://github.com/medhiclb/HelixAI) sur téléphone, l'IA souveraine que vous hébergez vous-même.**

Une IA qui tourne sur le téléphone, sans connexion. Et, une fois relié, l'IA de votre propre ordinateur.

[English](README.md) · Français

</div>

## Ce que fait l'application

**Sur le téléphone.** Téléchargez un modèle adapté à votre appareil et menez vos Chats sans connexion. Ils restent sur le téléphone. Le catalogue intégré ne propose que des modèles sous Apache-2.0 ou MIT, à une révision figée.

**Avec votre ordinateur.** Scannez un QR code et retrouvez sur le téléphone :

- les modèles de l'ordinateur et les Chats qui y sont enregistrés, que vous pouvez poursuivre ;
- **Code** : vos sessions, leur avancée en direct, les changements faits, un bouton pour arrêter ;
- les approbations : Helix montre exactement ce qui va s'exécuter, vous acceptez ou refusez ;
- les tâches programmées et leurs rapports.

Chaque Chat dit où il est mené, sur ce téléphone ou sur mon ordinateur. Helix ne passe jamais de l'un à l'autre de lui-même.

## Vie privée

- Ni compte, ni télémétrie, ni publicité, ni achat.
- Helix ne parle qu'à l'ordinateur que vous avez relié, et à Hugging Face quand vous cherchez ou téléchargez un modèle.
- Le téléphone reconnaît votre ordinateur à sa clé, apprise dans le QR code. Si une autre machine répond, la connexion est coupée avant tout envoi.
- Les secrets du lien sont gardés dans le trousseau d'iOS ou le Keystore d'Android.
- Retirez le téléphone depuis l'ordinateur, et tout ce qui en venait est effacé du téléphone. Une panne de réseau n'efface jamais rien.

## Installer

Il faut Node 22.21 ou plus récent et Yarn 1.22, puis l'[environnement React Native](https://reactnative.dev/docs/set-up-your-environment) de votre plateforme.

```bash
yarn install
```

**Android** (Android 7 ou plus récent)

Téléchargez l'APK d'essai dans [Releases](https://github.com/medhiclb/HelixAI-mobile/releases), ou construisez-le :

```bash
yarn build:android:release
```

L'APK est dans `android/app/build/outputs/apk/release/`. Copiez-le sur le téléphone et ouvrez-le. Le contrôle continu de ce dépôt en construit aussi un à chaque changement (`helix-android-essai`). Ces versions sont signées avec une clé de débogage : pour diffuser l'application, signez-la avec la vôtre.

**iPhone** (il faut un Mac avec Xcode)

```bash
cd ios && pod install && cd ..
open ios/PocketPal.xcworkspace
```

Choisissez votre équipe dans « Signing & Capabilities », branchez l'iPhone, puis lancez.

## Relier votre ordinateur

1. Sur l'ordinateur, ouvrez Helix, puis **Réglages, Profil, Relier un téléphone**. Saisissez votre mot de passe : un QR code s'affiche. Il sert une seule fois, pendant dix minutes.
2. Sur le téléphone, ouvrez **Mon ordinateur**, puis **Scanner le QR code**. Vous pouvez aussi coller le lien.
3. Vérifiez le nom de la machine, puis confirmez.

Chez vous, le téléphone et l'ordinateur doivent être sur le même Wi-Fi. Ailleurs, installez un réseau privé (Tailscale, WireGuard) sur les deux avant de les relier : le QR code portera aussi cette adresse, et Helix prend celle qui répond. L'ordinateur doit être allumé.

Pour défaire le lien, touchez **Retirer ce téléphone** dans l'application, ou retirez-le de la liste sur l'ordinateur.

## Développer

```bash
yarn lint
yarn typecheck
yarn test
yarn l10n:validate
yarn helix:essai-swift   # sur Mac : le module réseau iOS contre un vrai serveur TLS
```

Le code de Helix est dans `src/helix/`, ses modules natifs dans `ios/PocketPal/Helix/` et `android/app/src/main/java/com/pocketpalai/helix/`. Le contrat avec l'ordinateur est dans [docs/CONTRAT-HELIX.md](docs/CONTRAT-HELIX.md).

## Licence et remerciements

Helix mobile est dérivé de [PocketPal AI](https://github.com/a-ghorbani/pocketpal-ai) d'Asghar Ghorbani, sous [licence MIT](LICENSE). Les ajouts de Helix sont sous [AGPL-3.0](LICENSES/AGPL-3.0.txt), comme HelixAI. Le détail est dans [NOTICE](NOTICE). Merci aussi à [llama.cpp](https://github.com/ggml-org/llama.cpp), [llama.rn](https://github.com/mybigday/llama.rn) et [whisper.cpp](https://github.com/ggml-org/whisper.cpp).
