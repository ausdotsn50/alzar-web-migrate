# Host the PWA on Cloudflare Workers at a free workers.dev address

The PWA is a folder of static files served by Cloudflare Workers with static assets, at `alzar-wrs.ausdotsn50.workers.dev`. Cloudflare allows commercial use on its free plan, serves static files with no traffic limit, and sends cache headers that suit a service worker. Each push to `main` builds and goes live through Workers Builds. Other branches build at preview links that use a separate test Supabase project and test PowerSync instance.

The address is the app's identity on each phone: the installed app, its service worker, and its unsynced changes belong to it. A new address means every phone signs out, installs the app again, and signs in. So the address was chosen once, before any phone installs the app.

The plan was `app.alzar.workers.dev`, but the Cloudflare account was made with the name `ausdotsn50` (ticket #20). The address follows the account name, so the app went live at `app.ausdotsn50.workers.dev`.

On 2026-12-15, the owner renamed the project to Alzar-WRS and the Worker to `alzar-wrs`. The address is now `alzar-wrs.ausdotsn50.workers.dev`. The old address stopped at once. A phone that installed the app from it must sync, sign out, and install from the new address.

## Considered Options

- Cloudflare Pages, at a shorter `alzar.pages.dev`. Rejected because Cloudflare now points new static sites to Workers and is merging the two. If Cloudflare retires Pages, the move to Workers changes the address.
- A paid domain, such as `app.alzar.com`. It keeps the address across a change of host. Rejected because it breaks the free-tiers-only rule and needs a yearly renewal, and a lapsed domain stops new installs and updates. A forced move costs a few minutes per phone, because the data lives on the server.
- Firebase Hosting. Kept as the fallback host. Netlify, Vercel, and GitHub Pages were dropped during research: a credit cap that pauses every site, and no business use on the free plan.

## Consequences

- Suppose the address is ever forced to change. Then the old address shows only a notice with the new link and a Sign out button. Sign out waits for sync, so no change is lost. The spec gives the steps.
- The Supabase address, the Supabase public key, and the PowerSync address live in Cloudflare's build settings, one set for live and one for previews. They are public by design. No password or service key goes into Cloudflare or this repo.
- The test Supabase project takes the second free Supabase slot. A Rebuild from backup pauses it first, and the quarterly test rebuild uses it as its spare.

Research: [Which free static hosts can serve the PWA, and what does each allow?](https://github.com/ausdotsn50/alzar-wrs/issues/12). Decision: [Where is the PWA hosted, and at what web address?](https://github.com/ausdotsn50/alzar-wrs/issues/13).
