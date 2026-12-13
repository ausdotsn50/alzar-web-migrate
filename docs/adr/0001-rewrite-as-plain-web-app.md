# Rewrite the PWA as a plain web app, not an Expo web export

The old Alzar app is an Expo app, and Expo can export it to the web. We rewrite the PWA as a plain React, TypeScript, and Vite app instead, with `vite-plugin-pwa` for the manifest and service worker. The old app's storage layer and data code get replaced in both cases, because the sync backend brings its own offline store and the data model changed. On the web, Expo turns `Alert`, `RefreshControl`, and safe-area insets into no-ops, and its web SQLite is experimental. Plain HTML and CSS give direct control over the small-phone layout, which broke in the old app. The old app is about 1,700 lines, so the rewrite costs little. It stays in the repo as a reference for business rules and screens.

## Considered Options

- Upgrade the Expo app from SDK 53 to SDK 58 and export it to the web. Rejected for the reasons above. It would keep one codebase for a later Android APK, but native builds are out of scope.
- Svelte or Vue. Smaller first load, but a new framework to learn, and the sync SDKs support them less well than React.
- Next.js. Adds server rendering that an offline app does not use.

Research: [Can the Expo app export as an installable offline PWA, or is a rewrite better?](https://github.com/ausdotsn50/alzar-web-migrate/issues/2). Decision: [Choose the frontend approach: Expo web export or rewrite](https://github.com/ausdotsn50/alzar-web-migrate/issues/7).
