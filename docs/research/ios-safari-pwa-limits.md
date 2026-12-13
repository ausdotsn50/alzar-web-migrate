# What limits does iOS Safari put on installed PWAs?

Ticket: [#4](https://github.com/ausdotsn50/alzar-web-migrate/issues/4). Map: [#1](https://github.com/ausdotsn50/alzar-web-migrate/issues/1).
Researched on 2026-12-13.

## Short answer

An iPhone Home Screen web app can keep **Orders** offline in IndexedDB. iOS does not apply the 7-day deletion rule to it. When the phone runs out of space, iOS can still delete the data. Persistent storage protects it from that. iOS has no Background Sync, so the app can sync only while it is open. To export a file, the app passes it to the iOS share sheet, which has "Save to Files".

## Which iOS version this covers

- The current release is Safari 27.2 (iOS 27.2), released 2026-10-26. Safari 27.3 is in beta (2026-12-07). Source: [Safari release notes index](https://developer.apple.com/documentation/safari-release-notes).
- The storage rules below date from iOS 13.4 (7-day rule) and iOS 17 (quota and eviction).
- I read the Safari release notes for 26.0 through 27.3 beta. None of them changes these rules, Background Sync, or the share sheet. Sources: [26.0](https://developer.apple.com/documentation/safari-release-notes/safari-26-release-notes), [26.2](https://developer.apple.com/documentation/safari-release-notes/safari-26_2-release-notes), [26.4](https://developer.apple.com/documentation/safari-release-notes/safari-26_4-release-notes), [26.5](https://developer.apple.com/documentation/safari-release-notes/safari-26_5-release-notes), [26.6](https://developer.apple.com/documentation/safari-release-notes/safari-26_6-release-notes), [27.0](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes), [27.2](https://developer.apple.com/documentation/safari-release-notes/safari-27_2-release-notes), [27.3 beta](https://developer.apple.com/documentation/safari-release-notes/safari-27_3-release-notes).
- "Home Screen web app" is Apple's name for an installed PWA. In this file the two mean the same thing.

## 1. When iOS deletes stored data, and the 7-day rule

The 7-day rule does not apply to Home Screen web apps.

- Safari deletes the script-writable storage of a site after seven days of Safari use without a visit to that site. This covers IndexedDB, LocalStorage, and service worker registrations and caches. It applies to iOS 13.4 and later. Source: [WebKit blog, "Full Third-Party Cookie Blocking and More", 2020](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/).
- The same post says Home Screen web apps "are not part of Safari and thus have their own counter of days of use". Use of the app resets the counter. WebKit says it does not expect such an app to lose its data, and calls a deletion "a serious bug". Source: [same post](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/).
- WebKit's tracking prevention page says it more plainly. The first-party domain of a Home Screen web app "is exempt from ITP's 7-day cap on all script-writeable storage". The page gives no version. Source: [Tracking Prevention in WebKit](https://webkit.org/tracking-prevention/).

iOS can still delete data for other reasons. This applies to iOS 17 and later.

- WebKit deletes data in three cases: the app goes over its overall quota, the system is low on storage, or the user has not used the site for a long time. Source: [WebKit blog, "Updates to Storage Policy", 2023](https://webkit.org/blog/14403/updates-to-storage-policy/).
- WebKit deletes a whole origin at once. It picks the least recently used origin first. Source: [same post](https://webkit.org/blog/14403/updates-to-storage-policy/).
- WebKit skips an origin that has an open page or that is in persistent mode. By default every origin is "best-effort", so its data can be deleted. Source: [same post](https://webkit.org/blog/14403/updates-to-storage-policy/).
- The rules cover IndexedDB and the File System API. OPFS (the origin private file system) is part of the File System API. Cache Storage counts too, because it is script-writable storage. Sources: [Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/) (the intro lists "localStorage, IndexedDB, File System"), [Full Third-Party Cookie Blocking](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/) (lists the service worker cache).

The user can turn the web app into a plain bookmark.

- Since iOS 26, every site added to the Home Screen opens as a web app by default. Source: [WebKit Features in Safari 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/).
- At install time the user can turn off "Open as Web App". Then the icon opens Safari, and Safari's 7-day rule applies. Source: [same post](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/).

Deleting the icon is an open question.

- web.dev warns that deleting the icon does not always clear the storage of the PWA. Source: [web.dev Learn PWA, Installation](https://web.dev/learn/pwa/installation).
- I found no Apple source on the fate of the data after the user deletes a Home Screen web app.

## 2. Storage quota and `navigator.storage.persist()`

Quota rules for iOS 17 and later:

- A browser app gets up to 60% of total disk per origin. All origins together get up to 80%. Other apps that embed WebKit get 15% and 20%. Source: [Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/).
- WebKit gives a Home Screen web app the same origin quota and overall quota as a browser app. So it gets up to 60% of disk. Source: [same post](https://webkit.org/blog/14403/updates-to-storage-policy/).
- Safari 17 dropped the old 1 GB starting limit and the prompt to ask for more space. Before iOS 17, writes failed in a Home Screen web app at 1 GB. Source: [WebKit Features in Safari 17.0](https://webkit.org/blog/14445/webkit-features-in-safari-17-0/).
- `navigator.storage.estimate()` reports usage and quota. It works in Safari 17 and later. The quota is an upper limit, not a promise, so the app must handle `QuotaExceededError`. Sources: [Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/), [MDN, `estimate()`](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate).

`persist()` works. A Home Screen web app is the main case where iOS grants it.

- `navigator.storage.persist()` exists since Safari 15.2 (iOS 15.2). Source: [MDN, `StorageManager.persist()`](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist).
- WebKit grants the request "based on heuristics like whether the website is opened as a Home Screen Web App". Eviction skips a persistent origin. This applies to iOS 17 and later. Source: [Updates to Storage Policy](https://webkit.org/blog/14403/updates-to-storage-policy/).
- Apple does not publish the full list of heuristics. The app must check the result of `persist()` or `persisted()`.

## 3. Background Sync and Periodic Background Sync

Neither exists on iOS.

- Safari on iOS does not support the Background Synchronization API (`SyncManager`, `registration.sync`). Sources: [MDN, SyncManager](https://developer.mozilla.org/en-US/docs/Web/API/SyncManager), [MDN compat data](https://github.com/mdn/browser-compat-data/blob/main/api/SyncManager.json) (`safari_ios: false`).
- Safari on iOS does not support Periodic Background Sync or Background Fetch either. Sources: [MDN, PeriodicSyncManager](https://developer.mozilla.org/en-US/docs/Web/API/PeriodicSyncManager), [MDN, BackgroundFetchManager](https://developer.mozilla.org/en-US/docs/Web/API/BackgroundFetchManager).
- web.dev says the same. These APIs "are currently available only on Chromium-based browsers, on Android, and desktop operating systems." Source: [web.dev Learn PWA, Update](https://web.dev/learn/pwa/update).
- Web Push (iOS 16.4 and later) can wake the service worker, but it is not a sync tool. The app must show a notification for every push. WebKit says Web Push "is not an invitation for silent background runtime". If the app breaks the rule, WebKit revokes the push subscription. Sources: [WebKit blog, "Meet Web Push"](https://webkit.org/blog/12945/meet-web-push/), [Web Push for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).

An offline iOS app can sync only while it is open and in front. The app must start the sync itself. Good moments are:

- The app opens.
- The `online` event fires.
- The app comes back to the front (`visibilitychange`).
- The user taps a "Sync now" button.
- The app saves an **Order** while the phone is online.

No primary source lists these moments. They follow from the missing APIs above. After the user closes the app, the service worker cannot retry a failed upload.

## 4. Saving or sharing a CSV or XLSX file on iPhone

The best path is the Web Share API with a file.

- `navigator.share()` exists since iOS 12.1. File sharing and `navigator.canShare()` exist since iOS 14. Sources: [MDN, `Navigator.share()`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share), [MDN, `Navigator.canShare()`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/canShare).
- WebKit's code has no file-type allowlist for sharing. So both `.csv` and `.xlsx` files can go to the share sheet. Source: [WebKit source, `Navigator.cpp`](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/Navigator.cpp) (`canShare()` and `share()`).
- The same code needs a user tap. Without one, `share()` rejects with `NotAllowedError`. Source: [same file](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/page/Navigator.cpp) (`consumeTransientActivation`).
- The iOS share sheet offers "Save to Files", plus Mail, Messages and other apps. Source: [Apple iPhone User Guide, "Download a PDF from Safari"](https://support.apple.com/guide/iphone/download-a-pdf-ipha9ed5131c/ios).
- Call `share()` inside the button's tap handler. Slow async work before the call can use up the tap. Build the file before the tap, or keep the work short.

The fallback is a download link.

- `<a download>` works on iOS since iOS 13. Source: [MDN, `<a>` element](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/a#download).
- Old WebKit bug reports show problems with `blob:` downloads, such as the file name "Unknown". These reports are from iOS 13 and 14. I found no Apple statement on downloads inside a Home Screen web app today. Source: [WebKit bug 167341](https://bugs.webkit.org/show_bug.cgi?id=167341).
- Safari 26.5 fixed a bug with file extensions. Before the fix, a URL and a `Content-Type` that did not agree gave the download the wrong extension. So set the right MIME type on the Blob. Source: [Safari 26.5 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-26_5-release-notes).

Two other APIs do not help on iOS.

- iOS has no `showSaveFilePicker()` (a "Save as" dialog). Source: [MDN, `showSaveFilePicker()`](https://developer.mozilla.org/en-US/docs/Web/API/Window/showSaveFilePicker).
- iOS 26 added `createWritable()`. It writes into OPFS, and the user cannot see OPFS in the Files app. Sources: [MDN, `createWritable()`](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemFileHandle/createWritable), [WebKit Features in Safari 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/).

## 5. Does each Home Screen install have its own storage?

Yes. Storage is separate from Safari, and each install is separate from other installs.

- Apple said at WWDC23 that Home Screen web apps have "separate cookies and storage from the browser". Source: [WWDC23, "What's new in web apps"](https://developer.apple.com/videos/play/wwdc2023/10120/).
- WebKit says "the website data of home screen web applications is kept isolated from Safari". Source: [Tracking Prevention in WebKit](https://webkit.org/tracking-prevention/).
- Since iOS 17.2, iOS copies Safari's cookies into a new web app at install time. Source: [Safari 17.2 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-17_2-release-notes).
- The 17.2 note names only cookies. At WWDC23, Apple said local storage is not copied to a new web app. That remark was about web apps on Mac, so treat it as likely, not proven, for iOS. After the install, cookies and storage stay separate. Source: [WWDC23 session](https://developer.apple.com/videos/play/wwdc2023/10120/).
- One user can install the same site more than once. Apple says this suits "multiple accounts, separate work vs personal usage". This applies to iOS 16.4 and later. Source: [Web Push for Web Apps on iOS and iPadOS](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).
- web.dev says it directly: "Each installation has its own isolated storage." Apple's own pages imply this but do not say it in those words. Source: [web.dev Learn PWA, Installation](https://web.dev/learn/pwa/installation).

## 6. How service worker updates reach an installed PWA

- On each page load in scope, the browser checks for a new service worker. Source: [web.dev, "The service worker lifecycle"](https://web.dev/articles/service-worker-lifecycle).
- Events such as `push` also start a check, but at most once in 24 hours. A worker with different bytes counts as new. Source: [same article](https://web.dev/articles/service-worker-lifecycle).
- A new worker waits until no page uses the old one. `skipWaiting()` ends the wait. `registration.update()` forces a check. The article suggests a check every hour in a long session. Source: [same article](https://web.dev/articles/service-worker-lifecycle).
- Safari supports `registration.update()` since iOS 11.1. Source: [MDN, `ServiceWorkerRegistration.update()`](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/update).
- A Home Screen web app has "no browser-provided UI, such as a toolbar". So the user has no reload button. The app must show its own "New version, tap to reload" prompt. Source: [WWDC23 session](https://developer.apple.com/videos/play/wwdc2023/10120/).
- Manifest changes (name, icon) do not reach an installed app on iOS. web.dev says "the only way to get the new manifest metadata is to re-install the app from the browser." Source: [web.dev Learn PWA, Update](https://web.dev/learn/pwa/update).
- Safari 26.6 now unregisters a service worker whose main script is missing. The page can then register a new one. Source: [Safari 26.6 release notes](https://developer.apple.com/documentation/safari-release-notes/safari-26_6-release-notes).
- Safari 27.0 added the service worker static routing API. Source: [WebKit Features for Safari 27.0](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/).
- iOS can resume a suspended web app without a page load. I found no Apple source on whether iOS checks for an update then. A call to `registration.update()` on `visibilitychange` covers this case.

## Android Chrome differences that change a decision

| Topic | iOS (Safari 27) | Android (Chrome) | Decision impact |
|---|---|---|---|
| Background Sync | No. | Yes, since Chrome 49 ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/SyncManager)). | Build foreground sync for both. Background Sync can be an Android-only extra. |
| Periodic Background Sync | No. | Only for an installed app with a site engagement score above zero. Chrome sets the timing ([Chrome docs](https://developer.chrome.com/docs/capabilities/periodic-background-sync)). | Do not rely on it. |
| `persist()` grant | Heuristics, such as a Home Screen web app ([WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/)). | No prompt. Chrome uses engagement, install or bookmark, and notification permission ([web.dev](https://web.dev/articles/persistent-storage)). | Call `persist()` on both and show the result. |
| Quota and eviction | Up to 60% of disk per origin. Least recently used goes first. | Up to 60% of disk per origin. Least recently used goes first. Low storage does not clear persistent data ([web.dev](https://web.dev/articles/storage-for-the-web)). | The same design works on both. |
| 7-day rule | Not for Home Screen web apps. Yes in Safari tabs. | Chrome's storage docs mention no such rule. | Require the install on iPhone. |
| Share a file | Any type, including `.xlsx`. | Only listed types. The list has `.csv` but not `.xlsx` ([Chromium source](https://chromium.googlesource.com/chromium/src/+/main/components/browser_ui/webshare/android/java/src/org/chromium/components/browser_ui/webshare/ShareServiceImpl.java)). | On Android, export XLSX through a download. |
| Save dialog | None. | `showSaveFilePicker()` since Chrome Android 132 ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/showSaveFilePicker)). | Optional on Android. A download is enough. |
| Install prompt | None. The user adds the app from the Share menu ([web.dev](https://web.dev/learn/pwa/installation)). | The `beforeinstallprompt` event exists ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/BeforeInstallPromptEvent)). | iPhone staff need written install steps. |
| Install more than once | Each install has its own storage. | A shortcut install (no WebAPK) uses the same app and storage ([web.dev](https://web.dev/learn/pwa/installation)). | Tell iPhone staff to install once per phone. |

## What this means for the decision

- Offline **Orders** in IndexedDB are safe enough on iPhone. The condition is that staff install the app. The 7-day rule does not touch a Home Screen web app. Low storage can still wipe data. So call `navigator.storage.persist()` at start. If iOS refuses it, tell staff.
- Make the install a rule on iPhone. The app can detect a Safari tab with the `display-mode: standalone` media query. In a tab, show install steps. Tell staff to leave "Open as Web App" on.
- Design sync to run only while the app is open. Sync on open, on `online`, on return to the front, and from a "Sync now" button. Show a count of **Orders** not yet synced. Android Background Sync is a bonus, not the plan. This feeds the backend and sync tickets.
- Keep the unsynced queue small. A second install cannot see the unsynced **Orders** of the first. The data of a deleted icon can be lost. So sync before any reinstall, and keep one install per phone.
- For export, build the file in the browser, then share or download it. On iPhone, use `navigator.share({ files })`. Staff can then tap "Save to Files" or send the file by Messenger or Mail. On Android, share a CSV file or download an XLSX file. Keep `<a download>` as the fallback everywhere.
- Updates need an in-app prompt. On each return to the front, call `registration.update()`. Show "New version, tap to reload". Do not reload in the middle of an **Order**. This answers the open point on the map about how a new version reaches installed phones.

## Not confirmed

- What iOS does with the data of a web app after the user deletes its Home Screen icon. No Apple source found.
- The full list of heuristics iOS uses to grant `persist()`.
- Whether iOS copies anything other than cookies into a new Home Screen web app. Apple says so only for web apps on Mac.
- How `<a download>` with a `blob:` URL behaves inside a Home Screen web app on iOS 27. Test this on a real iPhone.
- Whether iOS checks for a service worker update on resume without a page load.
