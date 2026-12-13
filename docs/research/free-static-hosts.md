# Free static hosts for the Alzar PWA

Research for [#12](https://github.com/ausdotsn50/alzar-web-migrate/issues/12), part of the wayfinder map [#1](https://github.com/ausdotsn50/alzar-web-migrate/issues/1).

Researched on 2026-12-13. Every claim links to the page that owns it. Dates next to a source are the "last updated" date that the page gives. Free tiers change often, so check the linked page again before you rely on a number.

## What we need from a host

[ADR 0001](../adr/0001-rewrite-as-plain-web-app.md) chose a React + TypeScript + Vite app with `vite-plugin-pwa`. The build is a `dist/` folder of static files. The host only serves those files. All shared data goes from the phones to Supabase and PowerSync ([ADR 0002](../adr/0002-supabase-with-powersync.md)), not through the host. So the host sees very little traffic: the app files on first load and after each new release.

The **Station** is a business, so the free tier must allow commercial use.

### What every host must do for a PWA

These rules come from the browser, not from the host. They apply to every candidate.

- **HTTPS.** A service worker only registers in a secure context (HTTPS or `localhost`). ([MDN, `register()`](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register))
- **Short cache on the files that control updates.** The `vite-plugin-pwa` docs say: do not cache `/`, `/sw.js`, `/index.html`, or `/manifest.webmanifest` for long, and never mark them `immutable`. Serve the manifest as `application/manifest+json`. ([vite-plugin-pwa, Deploy](https://vite-pwa-org.netlify.app/deployment/))
- **Browsers help a little.** The default setting is `updateViaCache: 'imports'`. With it, each update check gets the main service worker script from the network. So a long cache on `sw.js` alone does not block updates. A long cache on `index.html` or the manifest can still serve stale files. ([MDN, `register()`](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register))
- **Build-time settings are public.** Vite puts every `VITE_`-prefixed variable into the shipped JavaScript at build time. The Vite docs say these must not hold secrets. ([Vite, Env Variables and Modes](https://vite.dev/guide/env-and-mode)) The Supabase URL and the public (anon) key are made to be public, so this is fine. Only those two values are allowed in the build. Vite also reads variables from the process environment. So values set in a host's dashboard or in CI secrets reach the build with no `.env` file in the repo.
- **iPhone storage.** Safari deletes all script-writable storage of a site after 7 days of Safari use with no visit to that site. A web app added to the Home Screen is "not part of Safari" and has its own day counter. ([WebKit blog, 2020-03-24](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)) WebKit is more likely to grant persistent storage to a Home Screen web app. ([WebKit blog, 2023-08-10](https://webkit.org/blog/14403/updates-to-storage-policy/)) So **Staff members** on iPhone must use the Home Screen app, not a Safari tab. No host can change this.
- **The address is the app's identity.** The installed app, its service worker, and its local data belong to one origin (scheme + host name). Suppose the address changes later, for example from a free subdomain to a custom domain. Then every phone must install the app again and sync its data again. This is an inference from the same-origin rule in [MDN, `register()`](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register). Choose the final address before **Staff members** install the app.

## Cloudflare (Pages, and Workers static assets)

Cloudflare has two ways to serve static files. Pages is the older product. Workers with static assets is the newer one. Both are free for static files.

**Commercial use.** The Cloudflare Self-Serve Subscription Agreement (last updated 2025-09-12) has no personal-only rule for free services. It forbids processing or collecting credit card information on a site that gets free services (§2.2.1(h)). Alzar does not take cards, so this does not apply. Cloudflare can end a free service "in our sole discretion" (§2.6(c)). ([Cloudflare terms](https://www.cloudflare.com/terms/))

**Free address and custom domain.**

- Pages gives `<project>.pages.dev`. ([Pages custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/))
- Workers gives a `workers.dev` address. ([Workers custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/))
- Pages: a subdomain (such as `app.example.com`) on any DNS host works with a CNAME. An apex domain (`example.com`) must move its nameservers to Cloudflare. ([Pages custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/)) Up to 100 custom domains per project on Free. ([Pages limits](https://developers.cloudflare.com/pages/platform/limits/), 2026-11-28)
- Workers: a custom domain needs "an active Cloudflare zone". Cloudflare then makes the DNS records and certificates. ([Workers custom domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/))
- Attaching a domain costs nothing. Buying the domain name itself is never free on any host.

**HTTPS and cache headers.**

- Both serve cacheable assets with `Cache-Control: public, max-age=0, must-revalidate` and an `ETag` by default. So the browser checks for a new file every time. This is already safe for `sw.js` and `index.html`. ([Pages serving](https://developers.cloudflare.com/pages/configuration/serving-pages/), [Workers headers](https://developers.cloudflare.com/workers/static-assets/headers/))
- Both read a `_headers` file in the output folder for custom headers (up to 100 rules). ([Pages limits](https://developers.cloudflare.com/pages/platform/limits/), [Workers headers](https://developers.cloudflare.com/workers/static-assets/headers/))

**Deep links (SPA fallback).**

- Pages: if the build has no top-level `404.html`, Pages serves the root `index.html` for unknown paths. ([Pages serving](https://developers.cloudflare.com/pages/configuration/serving-pages/))
- Workers: set `not_found_handling = "single-page-application"`. Unknown paths then get `index.html` with `200 OK`. ([Workers static assets](https://developers.cloudflare.com/workers/static-assets/))

**GitHub deploy and build-time settings.**

- Pages connects to the GitHub repo and builds on each push. The React (Vite) preset uses `npm run build` and `dist`. Variables go in **Settings > Variables and Secrets** and are available at build time. ([Pages build docs](https://developers.cloudflare.com/pages/configuration/build-configuration/))
- Workers uses Workers Builds. You pick a repo and a branch. A push runs the build command and then `npx wrangler deploy`. Other branches get preview builds. Build variables go in **Settings > Build > Build variables and secrets** and reach only the build, not the running Worker. ([Workers Builds docs](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/))

**Free limits.**

- Static files: on free and paid plans, "requests to static assets are free and unlimited." ([Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/), 2026-12-03) The Workers page uses the same words. ([Workers billing and limitations](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), 2026-11-12) There is no bandwidth cap for static files.
- Pages: 500 builds a month, 1 build at a time, 20-minute build timeout, 20,000 files per site, 25 MiB per file, 100 projects per account. Old deployments are deleted after 30 days unless they are among the latest 100 or the live one. ([Pages limits](https://developers.cloudflare.com/pages/platform/limits/), 2026-11-28)
- Workers: 100,000 Worker requests a day, but plain static file requests do not count. 20,000 files per version, 25 MiB per file. ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/), 2026-11-25) Workers Builds: 3,000 build minutes a month, 1 at a time, 20-minute timeout. ([Workers Builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/), 2026-10-28)
- Unused sites: I found no rule that pauses or deletes an unused site.

**PWA notes.** No extra limits. The default headers already fit a service worker.

## Netlify

**Commercial use.** The Self-Serve Subscription Agreement (last updated 2026-11-04) covers "the individual or entity" that signs up and has no personal-only rule. But the Free Usage Tier has two risks. Netlify can suspend, disable, or remove any free site at any time, with or without notice, "for any reason or no reason" (§5.1). Netlify can also pause services that go over the free capacity (§4.1). ([Netlify Self-Serve Subscription Agreement, PDF](https://www.netlify.com/legal/self-serve-subscription-agreement/)) The pricing page labels Free as for individuals but states no ban. ([Netlify pricing](https://www.netlify.com/pricing/))

**Free address and custom domain.** Every site gets `<name>.netlify.app`. External DNS works for apex and subdomains. ([Netlify domains](https://docs.netlify.com/manage/domains/get-started-with-domains/)) The Free plan includes "Custom domains with SSL". ([Netlify pricing](https://www.netlify.com/pricing/))

**HTTPS and cache headers.** HTTPS is included. Custom headers go in a `_headers` file or in `netlify.toml`, for example `Cache-Control` on one path. ([Netlify headers](https://docs.netlify.com/manage/routing/headers/))

**Deep links.** Add `/*  /index.html  200` to `_redirects`. Real files still win over the rule. ([Netlify rewrites](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/))

**GitHub deploy and build-time settings.** Netlify builds from the connected repo. Set variables in the Netlify UI, CLI, or API. Netlify recommends this over `netlify.toml` to keep values out of the repo. Values can differ for production, deploy previews, and branch deploys. ([Netlify environment variables](https://docs.netlify.com/build/environment-variables/overview/))

- Watch out: a secret value in the build output can make Netlify fail the build. Standard scanning checks only variables marked as secret. "Smart detection" looks for anything that looks like a secret, and it is listed for Personal, Pro, and Enterprise plans. ([Netlify Secrets Controller](https://docs.netlify.com/build/environment-variables/secrets-controller/)) Because Vite puts the anon key in the bundle, do not mark it as secret. If a scan still flags it, list it in `SECRETS_SCAN_OMIT_KEYS` or `SECRETS_SCAN_SMART_DETECTION_OMIT_VALUES`.

**Free limits (credit plan).** ([How credits work](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/how-credits-work/), 2026-12-10)

- 300 credits a month. This is a hard limit. Free cannot buy more credits.
- Each production deploy costs 15 credits. Failed deploys, rollbacks, deploy previews, and branch deploys cost 0 for the deploy itself.
- Bandwidth costs 20 credits per GB. Web requests cost 2 credits per 10,000.
- When the credits run out, **all** sites on the team pause. Visitors see "Site not available" until the next billing cycle.
- Example: 10 releases in a month use 150 credits. That leaves 150 credits, which is 7.5 GB of traffic. With no traffic at all, the cap is 20 production deploys a month.
- Forum posts from July and August 2026 report Free teams blocked from deploying while credits remained. These are user reports. Netlify has not said they are true. ([Netlify forum](https://answers.netlify.com/t/free-team-has-run-out-of-credits-with-30-credits-available-production-deploys-blocked/165400))
- Unused sites: I found no inactivity rule. Removal "for any reason" (above) still applies.

**PWA notes.** The `vite-plugin-pwa` docs have a Netlify page. A pause stops phones that do not have the app cached yet. It also stops updates. Phones that already have the app cached keep working offline.

## Vercel

**Commercial use. Not allowed.** The terms were last updated 2026-10-19. They allow the Hobby plan only "for your personal or non-commercial use." ([Vercel terms, §4](https://vercel.com/legal/terms)) Hobby is the only free plan. ([Vercel Hobby plan](https://vercel.com/docs/plans/hobby), 2026-11-12) **This rules Vercel out for the Station.**

For completeness:

- Free address: `*.vercel.app`. Up to 50 domains per project. ([Vercel Hobby plan](https://vercel.com/docs/plans/hobby))
- Deep links need a `vercel.json` rewrite of `/(.*)` to `/index.html`. Git deploys and dashboard variables work with Vite. ([Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite), 2026-11-14)
- Limits: 100 GB Fast Data Transfer and 1,000,000 CDN requests a month, 100 deployments a day. Going over can pause a Hobby team, and a paused team does not resume on its own. ([Vercel Hobby plan](https://vercel.com/docs/plans/hobby), [Fair use guidelines](https://vercel.com/docs/limits/fair-use-guidelines), 2026-11-12)

## GitHub Pages

**Commercial use. Not allowed for this kind of site.** GitHub Pages is not "allowed to be used as a free web-hosting service to run your online business". The same rule covers an e-commerce site and a site that is mainly for commercial transactions or commercial SaaS. ([GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)) Alzar is the tool the Station uses to log its sales. That is at best a gray area. **Treat GitHub Pages as ruled out.**

For completeness:

- Free address: `<owner>.github.io/<repo>`. ([What is GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)) A project site lives under a sub-path, so the PWA needs Vite's `base` set to `/<repo>/`.
- GitHub Free allows Pages only from public repos. Our repo is public. ([What is GitHub Pages, Enterprise Cloud docs](https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/what-is-github-pages))
- Cache headers: you cannot set them. A test on 2026-12-13 showed `cache-control: max-age=600` on `pages.github.com`. So `index.html` and the manifest can be up to 10 minutes stale. The docs describe no way to set custom headers.
- Deep links: there is no rewrite. Only a custom `404.html`, which is served with a 404 status. ([Custom 404 page](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site)) The common workaround (copy `index.html` to `404.html`) works, but the status stays 404.
- Deploy: a custom GitHub Actions workflow uploads `dist/` with `actions/upload-pages-artifact` and deploys with `actions/deploy-pages`. ([Publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)) Build-time values come from GitHub Actions secrets or variables.
- Limits: 1 GB per site. Soft limit of 100 GB bandwidth a month. Soft limit of 10 builds an hour, but not for custom Actions workflows. Deploys time out after 10 minutes. ([GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits))

## Firebase Hosting

**Commercial use. Allowed.** The Firebase terms (last modified 2026-12-04) ask you to accept that your use "is for purposes related to my trade, business, craft, or profession". ([Firebase terms](https://firebase.google.com/terms)) The free plan is called Spark and needs no payment details. ([Firebase pricing plans](https://firebase.google.com/docs/projects/billing/firebase-pricing-plans)) The terms also mention a separate "Starter Tier" with its own terms. I did not find out whether Hosting falls under it.

**Free address and custom domain.** Each site gets `PROJECT_ID.web.app` and `PROJECT_ID.firebaseapp.com` at no cost, served over SSL by default. ([Hosting quickstart](https://firebase.google.com/docs/hosting/quickstart)) Custom domains are listed on Spark. ([Firebase pricing](https://firebase.google.com/pricing)) Firebase provisions and renews an SSL certificate for each custom domain. ([Connect a custom domain](https://firebase.google.com/docs/hosting/custom-domain)) Up to 36 sites per project. ([Hosting FAQ](https://firebase.google.com/docs/hosting/faq-and-troubleshooting))

**HTTPS and cache headers.** The default browser cache is 1 hour. You **must** add `headers` rules in `firebase.json` to give `index.html`, `sw.js`, and the manifest `Cache-Control: no-cache`. Otherwise `index.html` can be an hour stale. ([Hosting docs](https://firebase.google.com/docs/hosting/full-config))

**Deep links.** Add a rewrite of `**` to `/index.html` in `firebase.json`. A real file always wins over the rewrite. ([Hosting docs](https://firebase.google.com/docs/hosting/full-config))

**GitHub deploy and build-time settings.** `firebase init hosting:github` makes a service account, saves its key as a GitHub secret, and writes GitHub Actions workflows. They deploy a preview channel for each pull request and, optionally, the live site on merge. ([GitHub integration](https://firebase.google.com/docs/hosting/github-integration)) The action does not build the app. You add a build step (`npm ci && npm run build`) yourself. ([action-hosting-deploy](https://github.com/FirebaseExtended/action-hosting-deploy)) So the Supabase URL and anon key come from GitHub Actions secrets or variables given to that step.

**Free limits.**

- Storage: 10 GB. At the limit, you cannot deploy new content. ([Hosting usage and quotas](https://firebase.google.com/docs/hosting/usage-quotas-pricing))
- Transfer: the quotas page says 10 GB a month. The pricing page says 360 MB a day. Over the limit there is a short grace period, then "your sites will be disabled" until the next month. ([Hosting usage and quotas](https://firebase.google.com/docs/hosting/usage-quotas-pricing), [Firebase pricing](https://firebase.google.com/pricing))
- No limit on the number of deploys was found.
- Unused sites: I found no inactivity rule.

**PWA notes.** Works well once the `no-cache` headers are set. Forgetting them is the main risk.

## Comparison

| | Commercial use on free | Free address | Custom domain | Cache headers | SPA fallback | GitHub deploy | Main free limit | Pause or removal |
|---|---|---|---|---|---|---|---|---|
| **Cloudflare Pages** | Yes | `*.pages.dev` | Free. Apex needs Cloudflare DNS | Safe by default, plus `_headers` | Automatic (no `404.html`) | Built-in, dashboard variables | 500 builds/month. Static traffic unlimited | None found. Cloudflare can end free services |
| **Cloudflare Workers static assets** | Yes | `*.workers.dev` | Free. Needs a Cloudflare zone | Safe by default, plus `_headers` | One setting | Workers Builds, build variables | 3,000 build min/month. Static traffic unlimited | None found. Same as Pages |
| **Netlify** | Yes, no ban found | `*.netlify.app` | Free, external DNS works | `_headers` or `netlify.toml` | `_redirects` rule | Built-in, dashboard variables | 300 credits/month: about 20 deploys, or fewer with traffic | Out of credits: **all sites pause**. Free sites removable at any time |
| **Vercel** | **No** (Hobby is non-commercial) | `*.vercel.app` | Free | `vercel.json` | `vercel.json` rewrite | Built-in | 100 GB/month, 100 deploys/day | Team can pause, with no auto-resume |
| **GitHub Pages** | **No** for an online business | `*.github.io/<repo>` | Free | **Cannot set** (fixed 10 min) | **None** (404 workaround) | Actions workflow | 1 GB site, 100 GB/month soft | None found |
| **Firebase Hosting** | Yes | `*.web.app`, `*.firebaseapp.com` | Free | `firebase.json`. **Must** override the 1-hour default | `firebase.json` rewrite | Actions workflow you add a build step to | 10 GB storage. 10 GB/month (or 360 MB/day) transfer | Over transfer: sites off until next month |

## Which hosts fit

- **Best fit: Cloudflare.** It allows commercial use. It gives unlimited free static traffic, safe cache headers by default, and SPA fallback. It builds straight from GitHub with dashboard variables. Pages is the simplest setup (automatic SPA fallback). Workers static assets is the newer product and needs one extra setting. Choosing between them can wait for the deploy ticket.
- **Good fallback: Firebase Hosting.** Commercial use is fine, and the limits are far above what a few phones need. It needs `no-cache` headers in `firebase.json` and a build step in the GitHub workflow.
- **Works, with a risk: Netlify.** The credit cap counts each release. Running out pauses every site until next month. Netlify can also remove free sites at any time.
- **Ruled out: Vercel** (Hobby is personal and non-commercial only) and **GitHub Pages** (no online business use, no cache headers, no real SPA fallback).
- **On every host:** pick the final address before Staff members install the app. iPhone users must open it from the Home Screen.
