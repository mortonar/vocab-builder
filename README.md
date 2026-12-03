# Vocab Builder

A personal vocabulary app built with [Expo](https://expo.dev) and [Expo Router](https://docs.expo.dev/router/introduction/).
Look up words (via [freedictionaryapi.com](https://freedictionaryapi.com/), with a manual-entry fallback),
save them to your own word list, and review your definitions and quiz stats over time.
Words are stored locally on-device (via `AsyncStorage`) — there's no backend.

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

To reach the web build from another device (e.g. your phone) on the same network, start it bound
to your LAN and use your machine's local IP instead of `localhost`:

```bash
npx expo start --web --host lan
```

### On a physical Android/iOS device (Expo Go)

To run the actual native app on your phone (not just the web build) without doing a native build:

1. Install [Expo Go](https://expo.dev/go) — [Android (Play Store)](https://play.google.com/store/apps/details?id=host.exp.exponent) / [iOS (App Store)](https://apps.apple.com/app/expo-go/id982107779).
2. Start the dev server bound to your LAN: `npx expo start --host lan`
3. In Expo Go, scan the QR code the CLI prints, or tap **"Enter URL manually"** and enter
   `exp://<your-machine's-LAN-IP>:8081` (e.g. `exp://192.168.0.8:8081`).

Your phone needs to be on the same Wi-Fi network/subnet as the machine running the dev server.

## Android APK

The **Android APK** GitHub Actions workflow (`.github/workflows/android-apk.yml`) builds an
installable APK on every push to `main` and on every pull request. No Expo account or Android
Studio needed.

1. Open the repo's **Actions** tab and pick the latest "Android APK" run.
2. Download the `VocabBuilder-….apk` file under *Artifacts*.
3. Open it on your phone; allow installs from that source the first time.

Day-to-day builds target 64-bit ARM phones only (`arm64-v8a`), which keeps them fast. Push a
version tag (`git tag v1.0.0 && git push origin v1.0.0`) to build for all CPU types (adding
older 32-bit phones and x86 emulators) and publish the APK as a GitHub Release with a permanent
download link. You can also start a build by hand from Actions → Android APK → *Run workflow*,
optionally ticking "all_abis".

The APK is signed with React Native's default debug key, which is fine for your own devices and
testers. Play Store releases need a real signing key (for example via an EAS production build).

## Checks

The **Checks** workflow runs on every push to `main` and every pull request: TypeScript type
check, `expo-doctor`, and `npm audit` (fails on high or critical advisories in app dependencies).
Dependabot keeps the pinned GitHub Actions versions current.

To upgrade to a future Expo SDK, follow Expo's upgrade guide; `npx expo install --fix` aligns
the Expo-managed packages with the installed SDK.

## Testing

Browser integration tests are written with [Playwright](https://playwright.dev/) and drive the
web build end-to-end (dictionary lookup, adding words, persistence across reloads, deleting
words). They start their own dev server automatically if one isn't already running.

```bash
npm run test:e2e
```

Useful variants:

```bash
npx playwright test --ui        # interactive test runner
npx playwright test --headed    # watch it run in a real browser window
```

## Linting

```bash
npm run lint
```

## Project structure

```
src/
  app/          Expo Router routes (file-based routing)
  screens/      Screen components rendered by routes
  components/   Shared UI components
  store/        Zustand store (word list state + persistence)
  services/     Dictionary API client, word-suggestion lookup
  hooks/        Shared hooks (theme, debounce, etc.)
  constants/    Theme tokens (colors, spacing, fonts)
  types/        Shared TypeScript types
  data/         Vendored word list used for typeahead suggestions
e2e/            Playwright integration tests
```

## Learn more

- [Expo documentation](https://docs.expo.dev/)
- [Expo Router documentation](https://docs.expo.dev/router/introduction/)
