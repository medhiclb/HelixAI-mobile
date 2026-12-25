<div align="center">

<img src="docs/helix.png" alt="Helix" width="96" />

# Helix for iPhone and Android

**The phone companion of [HelixAI](https://github.com/medhiclb/HelixAI), the sovereign AI you host yourself.**

An AI that runs on the phone, offline. And, once linked, the AI of your own computer.

English · [Français](README.fr.md)

</div>

## What it does

**On the phone.** Download a model suited to your device and chat without a connection. Chats stay on the phone. The built-in catalogue only offers models under Apache-2.0 or MIT, at a pinned revision.

**With your computer.** Scan a QR code and find on the phone:

- the models of your computer and the chats saved there, which you can continue;
- **Code**: your sessions, live progress, the changes made, a stop button;
- approvals: Helix shows exactly what is about to run, you accept or refuse;
- scheduled tasks and their reports.

Every chat says where it runs, on this phone or on my computer. Helix never switches from one to the other by itself.

## Privacy

- No account, no telemetry, no advertising, no purchases.
- Helix only talks to the computer you linked, and to Hugging Face when you search for or download a model.
- The phone recognises your computer by its key, learned from the QR code. If another machine answers, the connection is cut before anything is sent.
- The link's secrets are kept in the iOS Keychain or the Android Keystore.
- Remove the phone from the computer, and everything that came from it is erased from the phone. A network failure never erases anything.

## Install

You need Node 22.21 or later and Yarn 1.22, then the [React Native environment](https://reactnative.dev/docs/set-up-your-environment) for your platform.

```bash
yarn install
```

**Android** (Android 7 or later)

Download the trial APK from [Releases](https://github.com/medhiclb/HelixAI-mobile/releases), or build it:

```bash
yarn build:android:release
```

The APK is in `android/app/build/outputs/apk/release/`. Copy it to the phone and open it. The CI of this repository also builds one on each change (`helix-android-essai`). These builds are signed with a debug key: to distribute the app, sign it with your own.

**iPhone** (a Mac with Xcode is required)

```bash
cd ios && pod install && cd ..
open ios/PocketPal.xcworkspace
```

Choose your team under "Signing & Capabilities", plug in the iPhone, then press Run.

## Link your computer

1. On the computer, open Helix, then **Settings, Profile, Link a phone**. Enter your password: a QR code appears. It works once, for ten minutes.
2. On the phone, open **My computer**, then **Scan the QR code**. You can also paste the link.
3. Check the name of the machine, then confirm.

At home, the phone and the computer must be on the same Wi-Fi. Elsewhere, install a private network (Tailscale, WireGuard) on both before linking: the QR code will carry that address too, and Helix picks the one that answers. The computer must be on.

To unlink, use **Remove this phone** in the app, or the same list on the computer.

## Develop

```bash
yarn lint
yarn typecheck
yarn test
yarn l10n:validate
yarn helix:essai-swift   # Mac: the iOS network module against a real TLS server
```

Helix code lives in `src/helix/`, with its native modules in `ios/PocketPal/Helix/` and `android/app/src/main/java/com/pocketpalai/helix/`. The contract with the computer is in [docs/CONTRAT-HELIX.md](docs/CONTRAT-HELIX.md).

## Licence and thanks

Helix mobile is a fork of [PocketPal AI](https://github.com/a-ghorbani/pocketpal-ai) by Asghar Ghorbani, under the [MIT licence](LICENSE). Helix additions are under [AGPL-3.0](LICENSES/AGPL-3.0.txt), like HelixAI. Details in [NOTICE](NOTICE). Thank you also to [llama.cpp](https://github.com/ggml-org/llama.cpp), [llama.rn](https://github.com/mybigday/llama.rn) and [whisper.cpp](https://github.com/ggml-org/whisper.cpp).
