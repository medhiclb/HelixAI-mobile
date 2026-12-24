# Contributing

Bug reports, ideas and pull requests are welcome. Please follow the [code of conduct](CODE_OF_CONDUCT.md).

## Before a pull request

- Keep it to one logical change, and say how you checked it and on which platform. Attach a capture for a visible change.
- `yarn lint`, `yarn typecheck`, `yarn test` and `yarn l10n:validate` pass. Add tests for what you change.
- Helix code goes in `src/helix/` and the Helix native modules. Keep changes to inherited files small: it keeps fixes from [PocketPal AI](https://github.com/a-ghorbani/pocketpal-ai) easy to bring in.
- If you touch the network modules, `yarn helix:essai-swift` (Mac) and the Kotlin tests must still show that a wrong key is refused before anything is sent.

## Rules of the project

- No telemetry, no account, no purchase. The app only talks to the linked computer and to Hugging Face.
- Dependencies and models under Apache-2.0, MIT or a comparable permissive licence.
- Displayed text goes through the catalogues, in all nine languages: `src/helix/i18n/` for Helix screens (French is the source), `src/locales/` for the rest. Placeholders are written `{name}` in the first, `{{name}}` in the second.
- Secrets stay in the Keychain or Keystore, never in a log.

## Licence

Contributions to Helix additions are under AGPL-3.0, contributions to files inherited from PocketPal AI under MIT. See [NOTICE](NOTICE). You confirm that you have the right to submit your contribution.
