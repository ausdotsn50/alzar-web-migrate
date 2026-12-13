# Can the Expo app export as an installable offline PWA, or is a rewrite better?

Research for [issue #2](https://github.com/ausdotsn50/alzar-web-migrate/issues/2). Sources read on 2026-12-13.

## Short answer

Yes, the Expo app can become an installable offline PWA, but Expo does little of the PWA work for you. You write the web app manifest yourself and add a service worker with Workbox. Expo's own guide says it recommends native apps for offline use and calls PWAs "a great option for desktop users". The local database (expo-sqlite) runs on the web in current Expo. On SDK 53, the version the old app uses, Expo marked web support as experimental. Several React Native parts that the old app uses do nothing on the web. The old app is small (about 1,700 lines), so a rewrite is not costly either.

## The old app today

Facts from [ausdotsn50/alzar `mobile/`](https://github.com/ausdotsn50/alzar/tree/main/mobile):

- Expo `~53.0.25`, expo-router `~5.1.10`, expo-sqlite `~15.2.14`, react-native-web `~0.20.0`, React 19.0 ([package.json](https://github.com/ausdotsn50/alzar/blob/main/mobile/package.json)).
- `app.json` already sets `web.output: "static"` and `web.bundler: "metro"` ([app.json](https://github.com/ausdotsn50/alzar/blob/main/mobile/app.json)).
- About 1,700 lines of JS in `app/`, `components/`, `database/`, `utils/`. It imports only from `expo-router`, not from `@react-navigation/*` directly.
- It calls only the async SQLite API (`execAsync`, `getAllAsync`, `getFirstAsync`, `runAsync`) through `SQLiteProvider` ([app/_layout.jsx](https://github.com/ausdotsn50/alzar/blob/main/mobile/app/_layout.jsx), [database/](https://github.com/ausdotsn50/alzar/tree/main/mobile/database)).
- It uses `RefreshControl` on four list screens, `Alert.alert` for the order error message, and `useSafeAreaInsets` for top padding.

## Current Expo

- The current stable SDK is 58, released 2026-10-15 ([Expo changelog](https://expo.dev/changelog)). npm tags `expo@latest` as 58.1.3. Version 59.0.1 is tagged `next`, so SDK 59 is in pre-release ([npm registry, `npm view expo dist-tags`](https://www.npmjs.com/package/expo?activeTab=versions)).
- SDK 58 uses React Native 0.88, React 19.3.0 and react-native-web 0.21.0 ([SDK version table](https://docs.expo.dev/versions/latest/)).
- Since SDK 55, every SDK package has the SDK's major version. For example, expo-sqlite for SDK 58 is `~58.0.19` ([SDK 55 changelog](https://expo.dev/changelog/sdk-55), [expo-sqlite docs](https://docs.expo.dev/versions/latest/sdk/sqlite/)).

## 1. Manifest and service worker

**Expo does not create them. You add both yourself.**

- Expo CLI generates only `favicon.ico` from `web.favicon` ([Expo PWA guide](https://docs.expo.dev/guides/progressive-web-apps/)).
- For the manifest, the guide tells you to write `public/manifest.json` and add `<link rel="manifest" href="/manifest.json" />`. With `static` or `server` output you add the link in `app/+html.tsx`. With `single` output you add it in `public/index.html` ([Expo PWA guide](https://docs.expo.dev/guides/progressive-web-apps/)).
- For the service worker, the guide says "Google's Workbox is the best way". You run `npx expo export -p web`, then `npx workbox-cli generateSW workbox-config.js` against `dist/` ([Expo PWA guide](https://docs.expo.dev/guides/progressive-web-apps/)).
- The guide warns: "Be careful adding service workers as they are known to cause unexpected behavior on web." It adds: "For the best offline mobile experience, create a native app with Expo" ([guide source](https://github.com/expo/expo/blob/main/docs/pages/guides/progressive-web-apps.mdx)).
- SDK 58 changed the default web output to `server` for projects that do not set `web.output`. Server output renders HTML on each request, so it needs a live server. An offline PWA cannot depend on that. The old app already sets `static`, so it keeps prerendered HTML ([SDK 58 changelog](https://expo.dev/changelog/sdk-58)).
- SDK 58 also turns on async routes for web by default ([async routes docs](https://docs.expo.dev/router/web/async-routes/)). Each route becomes a separate JS file. It loads on the first visit to that route. An offline service worker must precache every one of these files. Otherwise a route that the user has not opened yet fails offline. Workbox's `generateSW` over all of `dist/` does this, but you must confirm it.
- The manifest must set `display` to `standalone` or `fullscreen`. Then iOS opens the Home Screen icon as a web app. Without it, iOS saves a plain bookmark ([WebKit blog, iOS 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/)).

A plain React app with Vite needs the same two files. The Expo route has no built-in advantage here.

## 2. expo-sqlite on the web

**It works, with set-up and some open bugs.**

What it needs:

- It runs a prebuilt WebAssembly build of SQLite, called wa-sqlite. This build has no full-text search ([expo-sqlite docs](https://docs.expo.dev/versions/latest/sdk/sqlite/)). The `.wasm` file is about 626 KB before compression ([expo/expo source, sdk-58](https://github.com/expo/expo/tree/sdk-58/packages/expo-sqlite/web/wa-sqlite)).
- You add `wasm` to Metro's `assetExts` in `metro.config.js` ([expo-sqlite docs](https://docs.expo.dev/versions/latest/sdk/sqlite/)).
- The docs tell you to send `Cross-Origin-Embedder-Policy: credentialless` and `Cross-Origin-Opener-Policy: same-origin` from your web server, "to support SharedArrayBuffer" ([expo-sqlite docs, web setup](https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/sqlite.mdx)).
- It stores the database in the Origin Private File System (OPFS) inside a Web Worker. It uses wa-sqlite's `AccessHandlePoolVFS` and `createSyncAccessHandle()` ([worker.ts](https://github.com/expo/expo/blob/sdk-58/packages/expo-sqlite/web/worker.ts), [AccessHandlePoolVFS.js](https://github.com/expo/expo/blob/sdk-58/packages/expo-sqlite/web/wa-sqlite/AccessHandlePoolVFS.js)).

Status by version:

- The SDK 53 docs carried a warning that web support was experimental and not stable ([SDK 53 docs source](https://github.com/expo/expo/blob/sdk-53/docs/pages/versions/v53.0.0/sdk/sqlite.mdx)).
- The SDK 58 docs no longer carry that warning ([SDK 58 docs source](https://github.com/expo/expo/blob/sdk-58/docs/pages/versions/v58.0.0/sdk/sqlite.mdx)).

Browser support:

- `createSyncAccessHandle` (OPFS): Safari and iOS Safari 15.2+, Chrome 102+, Chrome Android 109+ ([MDN browser-compat-data](https://github.com/mdn/browser-compat-data/blob/main/api/FileSystemFileHandle.json)).
- `SharedArrayBuffer`: Safari 15.2+, Chrome Android 89+, but only on a cross-origin-isolated page ([MDN browser-compat-data](https://github.com/mdn/browser-compat-data/blob/main/javascript/builtins/SharedArrayBuffer.json), [MDN SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer)).
- **Safari does not support `COEP: credentialless`**, the value Expo recommends. Chrome does, from version 96 ([MDN browser-compat-data](https://github.com/mdn/browser-compat-data/blob/main/http/headers/Cross-Origin-Embedder-Policy.json)). So on iPhones the page is not cross-origin isolated with Expo's header, and `SharedArrayBuffer` is missing. For isolation on Safari, the server must send `COEP: require-corp`. That value blocks cross-origin resources that do not opt in ([MDN COEP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy)).

Why this is probably not a problem for the old app: in the source, only the synchronous API (`*Sync` calls) uses `SharedArrayBuffer`. The async API passes plain messages to the worker ([WorkerChannel.ts](https://github.com/expo/expo/blob/sdk-58/packages/expo-sqlite/web/WorkerChannel.ts)). The old app uses only async calls. This is my reading of the source. I did not test it on an iPhone.

Open bugs that matter:

- [expo/expo#36835](https://github.com/expo/expo/issues/36835) (open since SDK 53): a second tab or window on the same origin fails with `NoModificationAllowedError`, because OPFS access handles are exclusive.
- [expo/expo#55434](https://github.com/expo/expo/issues/55434) (open, SDK 58): a growing database file freezes Safari for about 15 s. The bug is in the sync API only.
- Many sync-API bugs were fixed during 2026, for example [#47694](https://github.com/expo/expo/issues/47694), [#48623](https://github.com/expo/expo/issues/48623), [#51764](https://github.com/expo/expo/issues/51764). These show the web path is still settling.

Storage safety on iPhone:

- Safari deletes script-writable storage after seven days of Safari use without a visit. Home Screen web apps "have their own counter of days of use", so daily use keeps data ([WebKit blog](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)).
- Since Safari 17, WebKit grants `navigator.storage.persist()` based on heuristics "like whether the website is opened as a Home Screen Web App" ([WebKit storage policy](https://webkit.org/blog/14403/updates-to-storage-policy/)).

expo-sqlite is a local database only. The map needs a shared online database with sync, so either path needs a sync layer on top.

## 3. react-native-web layout and input problems

react-native-web now lives at [react/react-native-web](https://github.com/react/react-native-web). Several components the old app uses are empty on the web:

- `Alert.alert()` is an empty function. On the web, the old app's order error message never shows ([Alert source](https://github.com/react/react-native-web/blob/main/packages/react-native-web/src/exports/Alert/index.ts), [issue #1026](https://github.com/react/react-native-web/issues/1026)).
- `RefreshControl` renders a plain `View` and ignores `onRefresh` ([RefreshControl source](https://github.com/react/react-native-web/blob/main/packages/react-native-web/src/exports/RefreshControl/index.tsx), [issue #1027](https://github.com/react/react-native-web/issues/1027)). The four list screens lose pull-to-refresh. In standalone mode the browser hides the URL bar ([MDN `display`](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/display)), so the user also has no reload button.
- `KeyboardAvoidingView` renders a plain `View` and ignores `behavior` ([KeyboardAvoidingView source](https://github.com/react/react-native-web/blob/main/packages/react-native-web/src/exports/KeyboardAvoidingView/index.tsx)).
- `useWindowDimensions()` values jump during pinch-zoom on iOS Safari ([issue #2779](https://github.com/react/react-native-web/issues/2779), open). Layouts that branch on width can flicker.

Safe areas (notch and home bar in standalone mode):

- From SDK 58, "Expo Router no longer provides safe-area insets on web through react-native-safe-area-context. Use CSS `env(safe-area-inset-*)`" ([SDK 58 changelog](https://expo.dev/changelog/sdk-58)). The old `SafeScreen` component reads `useSafeAreaInsets()`, so it needs a web-specific change.
- `env(safe-area-inset-*)` gives the safe distance from each edge ([MDN `env()`](https://developer.mozilla.org/en-US/docs/Web/CSS/env)). This is the same CSS a plain web app uses.

The old dashboard broke on a small Android phone. That is a layout bug in the app, not a react-native-web bug. Either path must fix it.

## 4. Bundle size and first load

I did not build both apps to measure them (see "Not confirmed"). Published and measured numbers:

- Expo Router v3 (2024) cut "the base JS bundle size for production websites" from 1.48 MB to 1.05 MB ([Router v3 changelog](https://expo.dev/changelog/2024-01-23-router-3)).
- Expo Router 58 reports "minified JS gzip 441 kB to 390 kB". The post does not say which app or platform it measured ([Expo Router 58 blog](https://expo.dev/blog/expo-router-sdk-58-even-more-native)).
- The same post gives the median first-load JavaScript per route: 4.42 MB on SDK 57 and 3.07 MB on SDK 58 with experimental granular chunking. The post does not name the app. It also does not say whether the size is compressed ([Expo Router 58 blog](https://expo.dev/blog/expo-router-sdk-58-even-more-native)).
- For reference, I measured the React DOM 19.3.1 client production file from the npm package. It is 625 KB raw and 110 KB after `gzip -9`. This file is not minified. React itself is 18 KB raw and 5 KB gzipped.
- A Vite React app ships React, React DOM and your code. An Expo web app ships the same, plus react-native-web, expo-router and Expo modules.
- expo-sqlite adds its WebAssembly file and worker code. The `.wasm` file alone is about 626 KB raw ([expo/expo source](https://github.com/expo/expo/tree/sdk-58/packages/expo-sqlite/web/wa-sqlite)). Any in-browser SQLite in a Vite app pays a similar WebAssembly cost.

What follows: an Expo web export loads more JavaScript than a plain React app, because it adds react-native-web, expo-router and Expo modules. I did not measure the size of the gap. A service worker hides the cost after the first visit. The first visit on a slow mobile connection pays it.

## 5. Cost to upgrade from SDK 53 to SDK 58

Expo recommends "upgrading SDK versions incrementally, one at a time" ([upgrade walkthrough](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/)). Each step runs `npm install expo@^N.0.0`, then `npx expo install --fix`, then `npx expo-doctor`. From SDK 53 that is five steps: 54, 55, 56, 57, 58.

Breaking changes on the way that touch this app:

- SDK 54 ([changelog](https://expo.dev/changelog/sdk-54)): React Native 0.81. This is the last SDK with the Legacy Architecture. The app already sets `newArchEnabled: true`. expo-sqlite adds a `localStorage` drop-in.
- SDK 55 ([changelog](https://expo.dev/changelog/sdk-55)): the Legacy Architecture is gone. `app.json` no longer accepts `newArchEnabled` or `edgeToEdgeEnabled`, and the app sets both. Package versions now follow the SDK number.
- SDK 56 ([changelog](https://expo.dev/changelog/sdk-56)): Expo Router no longer depends on react-navigation. Direct `@react-navigation/*` imports break, and Expo gives a codemod. The `expo` package no longer includes `@expo/vector-icons`.
- SDK 57 ([changelog](https://expo.dev/changelog/sdk-57)): React Native 0.86, "intended to have no breaking changes".
- SDK 58 ([changelog](https://expo.dev/changelog/sdk-58)): the router's navigation core changed, and some APIs moved. The default web output is now `server`. Async routes are on by default. Expo Router gives no safe-area insets on web. The strict TypeScript API is the default. expo-sqlite drops libSQL.

For this app the upgrade looks small:

- Its code has no `@react-navigation/*` imports. They appear only in `package.json`.
- It has no sync SQLite calls and no libSQL.
- From expo-router it uses only `Tabs`, `Stack`, `Slot`, `useRouter`, `useLocalSearchParams` and `useFocusEffect`.

The web-only fixes (alerts, refresh, safe areas, headers, manifest, service worker) are extra work on top of the upgrade. SDK 59 is already in pre-release, so one more step will follow soon.

## Not confirmed

- **Real bundle sizes.** I tried to scaffold an SDK 58 app and a Vite React app to compare `dist/` sizes. The tool permission system blocked running the scaffolders, so the numbers above come from Expo's posts and one unminified file.
- **Async-only expo-sqlite on iOS Safari without cross-origin isolation.** The source suggests it works. Nobody tested it on an iPhone for this ticket.
- **Shared storage between an installed app and a browser tab.** On iOS, do a Home Screen app and a Safari tab share OPFS storage? On Android, does an installed PWA plus a Chrome tab trigger the two-tab bug [#36835](https://github.com/expo/expo/issues/36835)? I found no primary source for either.
- **iOS input zoom.** iOS Safari is widely said to zoom into inputs with a font size under 16 px. React Native's default text size is 14. I found no primary WebKit source for the rule.
- **Web support of `react-native-element-dropdown`**, which the order screen uses.

## What this means for the decision

Keep the Expo app and export it as a PWA:

- Pro: the screens, routes and business rules already exist. The SDK upgrade looks small for this app.
- Pro: one codebase can still build an Android APK later, though the map rules out native builds for now.
- Con: Expo does not make the PWA parts. You still write the manifest and service worker, and Expo's own guide steers offline mobile use toward native apps.
- Con: Several React Native parts the app uses do nothing on the web (`Alert`, `RefreshControl`, safe-area insets from SDK 58). Each needs a web fix.
- Con: Expo still marked expo-sqlite on the web as experimental in SDK 53. It has an open multi-tab bug and needs special headers. Safari does not support the header value Expo documents.
- Con: The first load is heavier than a plain React app.

Rewrite as a plain web app (for example React with Vite):

- Pro: Direct use of HTML, CSS, `env(safe-area-inset-*)` and normal inputs. No layer between the app and Safari's layout.
- Pro: A smaller first load. The PWA tools for Vite are standard web tools.
- Pro: The old app is small (about 1,700 lines), so a rewrite costs little. The business rules can be copied, not rebuilt.
- Con: Every screen is rebuilt by hand, including the small-phone layout.
- Con: The storage choice is open again. It depends on the backend and sync tickets, not on this one.

Both paths need the same new parts: a manifest, a service worker, an update strategy, and a sync layer to the shared database.
