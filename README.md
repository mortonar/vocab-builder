# Vocab Builder

A personal vocabulary app built with [Expo](https://expo.dev) and [Expo Router](https://docs.expo.dev/router/introduction/).
Look up words (via [freedictionaryapi.com](https://freedictionaryapi.com/), with a manual-entry fallback),
save them to your own word list, and review your definitions and quiz stats over time.
Words are stored locally on-device (via `AsyncStorage`) — there's no backend.

The repo is an [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces) monorepo. The
Expo app lives in `apps/mobile`. Platform-neutral logic (word-list rules and storage format,
dictionary lookup, quiz engine, word suggestions, shared types) lives in the `@vocab-builder/core` library in `packages/core`, which
the `vocab` command-line app in `packages/cli` also uses. Run the commands below from the repo root unless noted.

## Requirements

- Node.js and npm
- For native builds: Xcode (iOS) and/or Android Studio (Android)

## Getting started

Install dependencies:

```bash
npm install
```

Start the dev server:

```bash
npm start
```

This opens the Expo CLI, from which you can launch the app on an iOS simulator, an Android
emulator, a physical device via the [Expo Go](https://expo.dev/go) app, or the web. You can also
target a platform directly:

```bash
npm run ios       # iOS simulator
npm run android   # Android emulator
npm run web       # Browser, at http://localhost:8081
```

Expo CLI commands (`npx expo …`) need to run from `apps/mobile`. For example, to reach the web
build from another device (e.g. your phone) on the same network, start it bound to your LAN and
use your machine's local IP instead of `localhost`:

```bash
cd apps/mobile
npx expo start --web --host lan
```

### On a physical Android/iOS device (Expo Go)

To run the actual native app on your phone (not just the web build) without doing a native build:

1. Install [Expo Go](https://expo.dev/go) — [Android (Play Store)](https://play.google.com/store/apps/details?id=host.exp.exponent) / [iOS (App Store)](https://apps.apple.com/app/expo-go/id982107779).
2. Start the dev server bound to your LAN: `cd apps/mobile && npx expo start --host lan`
3. In Expo Go, scan the QR code the CLI prints, or tap **"Enter URL manually"** and enter
   `exp://<your-machine's-LAN-IP>:8081` (e.g. `exp://192.168.0.8:8081`).

Your phone needs to be on the same Wi-Fi network/subnet as the machine running the dev server.

## Command-line app (`vocab`)

`packages/cli` is a command-line version of Vocab Builder for macOS and Linux (Node.js 22.18+).
It shares the dictionary lookup, word-list rules and quiz logic with the app through
`@vocab-builder/core`, and has no other dependencies.

Install the latest release from the
[Releases page](https://github.com/mortonar/vocab-builder/releases?q=cli-v&expanded=true): each
`vocab CLI` release lists its one-line `npm install -g <tarball URL>` command. Run the same
command for a newer release to update.

Or install from a clone of this repo. The last command puts `vocab` on your PATH:

```bash
npm install
npm run build
npm link -w packages/cli
```

From a clone you can also run it without linking: `npm run vocab -- <command>`.

Run `vocab` on its own for an interactive prompt: type commands without `vocab`, press Tab to
complete commands, dictionary words (after `add` and `lookup`) and your saved words (after
`show`, `edit` and `rm`). `undo` puts back the word you last removed, and `exit` or Ctrl-D quits.

Or run single commands from your shell:

| Command | What it does |
|---|---|
| `vocab add strife` | Looks it up and asks which definition to save if there are several |
| `vocab add zorp -d "My own definition" -p noun` | Saves your own definition |
| `vocab lookup laconic` | Dictionary only; doesn't save |
| `vocab show strife` | Definition, examples, note and quiz stats |
| `vocab list --sort weakest` | Sort by `alpha` (default), `recent` or `weakest` |
| `vocab edit strife -n "think civil war"` | Change the definition (`-d`), part of speech (`-p`) or note (`-n`) |
| `vocab rm strife` | Remove a word (asks first) |
| `vocab export backup.json` | Save your list to a file (`vocab export` alone prints it) |
| `vocab import backup.json` | Add the words from an exported file, with their stats; skips words you already have (`--replace` swaps your whole list) |
| `vocab quiz` | Match words to definitions in batches, like the app (type `1b`, or several: `1b 2a`) |
| `vocab quiz -m tf -c 10` | 10 true/false questions; `-m mixed` splits your words between both kinds |
| `vocab help` | All commands; `vocab help <command>` for options |

Any unique prefix of a command works (`vocab lo strife`, `vocab sh strife`). An ambiguous one
(`vocab l`) lists the matching commands instead of guessing.

Quiz answers update each word's stats right away, shared with `vocab list --sort weakest`, so
stopping a quiz early with `q` keeps what you answered.

### Tab completion in zsh and bash

To complete commands and words at your normal shell prompt (`vocab sh str` + Tab), load the
completion script from your shell's startup file.

zsh: add this to `~/.zshrc`, after the line that runs `compinit`:

```zsh
eval "$(vocab completion zsh)"
```

bash: add this to `~/.bashrc`:

```bash
eval "$(vocab completion bash)"
```

Your words are saved to `~/.local/share/vocab-builder/words.json`, or under `$XDG_DATA_HOME` if
that's set. Override the location with `--data <file>` or `$VOCAB_DATA`. The file uses the same
format as the app's storage. Saves are atomic, and a file that can't be read is never
overwritten.


### Releasing the CLI

1. Bump `"version"` in `packages/cli/package.json` (in a PR, like any change).
2. In the Actions tab, run the **CLI release** workflow on `main`.

It builds and tests everything, packs `vocab-builder-cli-<version>.tgz`, checks that the
tarball installs and runs, then publishes a `cli-v<version>` GitHub Release with the install
command. `@vocab-builder/core` is bundled inside the tarball, since it isn't published to npm.
CLI releases are pre-releases and never "latest", so Obtainium and other app updaters keep
following the Android releases. To build the tarball locally: `npm run pack:cli` (written to
`dist-cli/`).

## Android APK

The **Android APK** GitHub Actions workflow (`.github/workflows/android-apk.yml`) builds an
installable APK on every pull request and every push to `main`. No Expo account or Android
Studio needed.

- **Every merge to `main`** is published as a [GitHub Release](../../releases), versioned
  `1.0.<build number>` (major and minor come from `apps/mobile/app.json`), so each one installs as an
  update over the last.
- **Pull requests** attach a test APK to their run: Actions → the PR's "Android APK" run →
  *Artifacts*.
- **A version tag** (`git tag v2.0.0 && git push origin v2.0.0`) publishes a Release built for
  every CPU type, adding older 32-bit phones and x86 emulators. Everyday builds are 64-bit ARM
  only (`arm64-v8a`), which covers modern phones and keeps builds fast.

### Automatic updates on your phone (Obtainium)

[Obtainium](https://github.com/ImranR98/Obtainium) is a free, open-source Android app that
watches GitHub Releases and installs new versions.

1. Install Obtainium from its [Releases page](https://github.com/ImranR98/Obtainium/releases)
   or F-Droid.
2. In Obtainium, tap **Add app**, paste `https://github.com/mortonar/vocab-builder`, and tap
   **Add**. No GitHub sign-in is needed because the repo is public.
3. If Vocab Builder is already installed from an earlier APK, Obtainium recognises it.
   Otherwise tap **Install**.

Obtainium checks for new Releases in the background and notifies you, or installs updates
itself if you turn that on in its settings.

The APK is signed with React Native's default debug key, which is fine for your own devices
and testers. Play Store releases need a real signing key (for example via an EAS production
build).

### Look up words from any app (Android)

Highlight a word in any app (a browser, an e-reader, a chat) and pick **Vocab Builder** from the
text-selection menu, next to Copy, Share and Define. Depending on the app, it may sit under the
menu's **⋮** overflow. A lookup screen opens with the definition and an **Add to my words**
button, and **Done** takes you back to the app you were reading.

How it works: `apps/mobile/plugins/withProcessTextLookup.js` is an Expo config plugin. During
`expo prebuild` it registers a small invisible activity for Android's `PROCESS_TEXT` intent. That
activity turns the highlighted text into the deep link `vocabbuilder://lookup?word=…`, which opens
the `lookup` route. You need a native build (the APK above, or `npx expo run:android`), since
Expo Go doesn't run custom native code. On web, the same screen is available at
`/lookup?word=…`.

## Checks

The **Checks** workflow runs on every push to `main` and every pull request: TypeScript type
check, `expo-doctor`, and `npm audit` (fails on high or critical advisories in app dependencies).
Dependabot keeps the pinned GitHub Actions versions current.

Run the type check locally with `npm run typecheck` (app and packages).

To upgrade to a future Expo SDK, follow Expo's upgrade guide; `npx expo install --fix` (run in
`apps/mobile`) aligns the Expo-managed packages with the installed SDK.

## Testing

Unit tests for the shared packages (core library and CLI) use Node's built-in test runner
(`node:test`) and need no extra dependencies. This builds the packages first:

```bash
npm test
```

Browser integration tests are written with [Playwright](https://playwright.dev/) and drive the
web build end-to-end (dictionary lookup, adding words, persistence across reloads, deleting
words). They start their own dev server automatically if one isn't already running.

```bash
npm run test:e2e
```

Useful variants:

```bash
cd apps/mobile
npx playwright test --ui        # interactive test runner
npx playwright test --headed    # watch it run in a real browser window
```

## Linting

```bash
npm run lint
```

## Project structure

```
apps/mobile/          Expo app (Android, iOS, Web)
  plugins/            Expo config plugins (Android text-selection lookup)
  src/
    app/              Expo Router routes (file-based routing)
    screens/          Screen components rendered by routes
    components/       Shared UI components
    store/            Zustand store (wraps core's word-list operations; persistence)
    services/         App wiring for core services (word-suggestion loading)
    hooks/            Shared hooks (theme, debounce, etc.)
    constants/        Theme tokens (colors, spacing, fonts)
    types/            App-only type declarations
    utils/            App-specific helpers (id generation via expo-crypto)
  e2e/                Playwright integration tests
packages/
  core/               @vocab-builder/core: types, word-list operations and stored data
                      format, dictionary API client, quiz engine, word suggestions, ids
                      (no React Native dependencies), matching and true/false quiz models
    src/              TypeScript source (the app bundles this directly)
    test/             node:test unit tests
    data/             Vendored, sorted English word list for suggestions
  cli/                @vocab-builder/cli: the `vocab` command-line app
    src/              TypeScript source (compiled to dist/)
    test/             node:test unit and end-to-end tests
```

## Learn more

- [Expo documentation](https://docs.expo.dev/)
- [Expo Router documentation](https://docs.expo.dev/router/introduction/)
