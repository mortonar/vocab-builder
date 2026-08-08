# Vocab Builder

A personal vocabulary app built with [Expo](https://expo.dev) and [Expo Router](https://docs.expo.dev/router/introduction/).
Look up words (via the [Free Dictionary API](https://dictionaryapi.dev/), with a manual-entry fallback),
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
