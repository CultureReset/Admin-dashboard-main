# Admin-dashboard-main

**What it is:** the CyberCheck / Gulf Coast Radar operator console. It is a React 19 + Vite single-page app with 105 sections, all declared in one registry file.
**What it does:** an admin signs in against the `gcr-api-clean` API. They can then see and edit every business on the platform, including directory listings, menus and QR codes, booking, content, Trip Swipe, automations, the App Store and the Ghost box fleet. A few NEXT GENT screens talk to Paperclip through an admin-gated proxy.
**Status:** working as a front end, and changing daily. Two PRs (#45, #46) were merged into `main` on 2026-12-10; a branch with 7 more commits is still unmerged (see "Changes on 2026-12-09 and 12-10"). It builds, lints and deploys to Vercel. By the repo's own `HANDOFF.md`, though, no screen has been verified against the real production database, and two sections (Listing Data, Find a Match) are known to be built on the wrong schema.

Production: `https://admin-dashboard-main.vercel.app`. The screen a business owner signs in to is a separate app, `Dashboards-users-`.

![Overview](docs/images/overview.png)

## Where it fits

In A NEXT GENT this is the **operator / admin surface** for CyberCheck (the private business network) and GCR (the public visitor guide).

- **Data.** All business data goes through `gcr-api-clean` on Vercel, which sits on the GCR Supabase project. This repo holds no database key.
- **Paperclip.** The `NEXT GENT` group (Store publishing, Core menu, Platform businesses, Platform users) calls Paperclip, the work authority on :3100. It goes through `api/paperclip.js`, a Vercel edge function that forwards to `PAPERCLIP_SERVER_URL`.
- **Ghost boxes.** `Platform → Ghost boxes` is a read-only fleet view of every Ghost box: release, online state and core health, from `/api/admin/ghost/*` on gcr-api-clean.
- **Not here.** The dashboard does not approve anything and does not drive a box. `GhostBoxes.jsx` says driving a box is the owner's act.
- **Catalogue.** `a-next-gent` lists this repo in its `operator` profile (pinned to an older `claude/...` branch).

## How it works

1. **`src/main.jsx` → `src/App.jsx`.**
   - `AuthProvider` (`src/auth/AuthContext.jsx`) checks the stored token. It decodes the JWT to fail fast on expiry or the wrong role, then calls the API's verify endpoint. The shell is not rendered until the server accepts the token.
   - Login is `POST /api/admin/login`. The token is kept in `localStorage` under `VITE_AUTH_TOKEN_KEY`.
   - `EntityProvider` (`src/components/EntityPicker.jsx`) loads the business directory once, and every per-business screen reads the selection from it.
2. **`src/modules/registry.js`** lists every section with its id, label, group, path, lazy `load()`, description, `hidden` and `status`. The sidebar, the router and the Overview/Sections index are all generated from it.
   - Count: about 105 sections in 12 groups (the 12-10 Moderation screen made it one more than the figures below, which were counted before it). Earlier group sizes: nextgent 4, home 2, menu 7, directory 9, booking 17, content 11, ai 4, engagement 7, tripswipe 18, automation 4, appstore 6, platform 15.
   - 9 are `status: 'partial'` and 6 are `hidden`.
3. **`src/api/endpoints.js`** (939 lines) holds every gcr-api-clean path as a function. **`src/api/client.js`** wraps `fetch`:
   - It adds the Bearer token, encodes JSON and enforces the timeout.
   - It raises typed `ApiError`s (missing endpoint 404/405, auth 401/403, network 0) and treats `207 {success:false}` as a failure.
   - **`createResource.js`, `resources.js` and `bookingResources.js`** turn CRUD into descriptors.
4. **Generic UI** in `src/ui/`:
   - `DataTable` (server-driven sort and paging) and `SchemaForm` (field descriptors, server field errors)
   - `CrudSection`, `Modal`, `Tabs`, `Toast` and `MonthCalendar`
   - Theme tokens live in `src/styles/theme.css`.
5. **Data screen** (`src/modules/platform/Data.jsx`, added in November). One editor for every list registered at `/api/admin/data/resources`. Columns and forms are built from what the API reports, so no table names are hard-coded.
6. **Paperclip proxy** (`api/paperclip.js`, edge runtime). `vercel.json` rewrites `/api/paperclip/:path*` to `/api/paperclip?__pc=...`, and the function then:
   - checks the caller's Bearer token against `ADMIN_VERIFY_URL` (default: an admin-only gcr-api-clean route);
   - forwards only `accept`, `accept-language`, `content-type` and `user-agent` to `PAPERCLIP_SERVER_URL/api/...`, so cookies and the admin token never reach Paperclip;
   - strips `set-cookie` from the reply.

   `src/api/paperclip.js` is the client (`/companies`, `/admin/users`, `/store/admin/items`, `/store/admin/menu`, and auth `/auth/*`).
7. **No `/node` rewrite.** The former rewrite of `/node/*` to a personal Tailscale host was removed from `vercel.json`.

## What's inside

| Path | Contents |
|---|---|
| `src/App.jsx`, `src/main.jsx` | Root: auth gate, entity provider, router |
| `src/config/env.js` | The only place config is read (`window.__ADMIN_CONFIG__` > `VITE_*` > default) |
| `src/api/` | `endpoints.js` (all paths), `client.js` (fetch wrapper), `createResource.js`, `resources.js`, `bookingResources.js`, `paperclip.js` (Paperclip client) |
| `src/auth/` | `AuthContext.jsx`, `LoginPage.jsx`, `tokenStore.js` (JWT storage and decode) |
| `src/shell/` | `AppShell`, `Sidebar`, `TopBar`, `SectionBoundary` (error boundary), `useTheme` |
| `src/ui/` | DataTable, SchemaForm, Field, Modal, Tabs, Toast, MonthCalendar, CrudSection, primitives, `formValues.js` |
| `src/components/` | `EntityPicker`, `ConfigCard`, `SectionedItemsEditor`, `OpenOwnerDashboard`, `AppStoreView` |
| `src/hooks/` | `useAsync` (plus `useDebounced`), `useResource` |
| `src/lib/` | Field and column helpers, `contentSchemas`, `csv`, `moduleCatalog`/`moduleKeys`, `openDashboardAsAdmin` (one-time pass via `POST /api/admin/impersonate`) |
| `src/modules/registry.js` | The one list of sections |
| `src/modules/sectionMap.generated.json` | Section → endpoints map (generated by `scripts/generate-section-map.mjs`) |
| `src/modules/nextgent/` | Paperclip screens: StorePublishing, CoreMenu, Businesses, Users, SignIn |
| `src/modules/home/` | Overview and the Sections index |
| `src/modules/menu/` | Menu builder, QR menus and tracker, referral partners, daily update links, reviews |
| `src/modules/directory/` | Businesses, Entity Editor (with `tabs/`: info, hours, photos, tags, features, pages, sections, content, collections, attributes, calendar), Business Profile, Claims, Site Editor, Facts (fill-in and review queues, evidence) |
| `src/modules/booking/` | Offerings, bookings ledger, promos, sources, calendar feeds, availability, openings, inventory/capacity, industries, Match, website calendar |
| `src/modules/content/` | Events, artists, specials, ads, rails, coupons, SEO, bulk upload and bulk events |
| `src/modules/ai/` | AI config and settings, test chat, organize, RAG index |
| `src/modules/engagement/` | Analytics, behaviour, customers, GCR reviews, messaging, message consent, social |
| `src/modules/tripswipe/` | Trip Swipe tourist app admin: cards (Sponsored, Tonight), swipe questions, points, SMS blasts/QR/settings, opt-in forms, leads, photos, concierge test |
| `src/modules/automations/` | Automation builder (trigger plus steps), versions, rollouts, runs, run log |
| `src/modules/appstore/`, `src/modules/store/` | Older app manager and business apps; new Store (items, versions, plans, grants, deploy preview) |
| `src/modules/platform/` | Ghost boxes, Businesses, Business logins, Leads, Bookings, Sales pages, AR hunts, Integrations, People, Users, Data, Intake, Signups, Text the Dashboard, API keys, Settings |
| `api/paperclip.js` | Vercel edge function: admin-gated Paperclip proxy |
| `scripts/` | `audit-endpoints.mjs` (checks every path against a gcr-api-clean checkout), `generate-section-map.mjs`, `smoke-test.mjs` (read-only live API test), `test-form-values.mjs` (node:test) |
| `docs/DEPLOY.md` | Database SQL, API deploy, dashboard deploy, "prove it" check, what still won't work, rollback |
| `docs/ENDPOINT-STATUS.md` | Which legacy paths resolve, partial sections, availability model, structured listing data |
| `docs/images/` | 5 screenshots used in this README (overview, store, ghost-boxes, automations, where-it-fits) |
| `HANDOFF.md` | Warning: nothing has been verified against the real database (see Gaps) |
| `openings.png` | A stray screenshot at the repo root |
| `vercel.json`, `vite.config.js`, `index.html`, `package.json` | Build, rewrites and headers; dev proxy; runtime-config hook |
| `.env.example`, `.env.production` | Public build defaults (API URL, token key, names). No secrets. |
| `.vercel-redeploy` | A dated file used only to force a Vercel rebuild |

## Run / deploy

```bash
npm install
cp .env.example .env
npm run dev                 # http://localhost:5173 (PORT overrides)
npm run build               # dist/
npm run lint                # oxlint src
npm run audit:endpoints     # node scripts/audit-endpoints.mjs [../gcr-api-clean]
npm run sections:map        # regenerate the section map
npm run sections:check
npm run verify              # lint + endpoint audit + section check + build
node scripts/smoke-test.mjs --base <api url> --email <admin email> --password <…>
node --test scripts/test-form-values.mjs
```

Against a local API: `VITE_DEV_API_PROXY=http://localhost:3000 VITE_API_BASE_URL= npm run dev`. The dev server also proxies `/api/paperclip` to `PAPERCLIP_DEV_SERVER` (default `http://localhost:3100`).

**Deploy.** Vercel uses `vercel.json`:
- the framework is vite and the build is `npm run build`, output `dist/`;
- the SPA rewrite skips `assets/` and `api/` only (the `node/` exclusion went with the Tailscale rewrite on 2026-12-10);
- hashed assets are cached for 1 year, and `index.html` is not cached.

**Config: names only.**
- Build/runtime: `VITE_API_BASE_URL`, `VITE_AUTH_TOKEN_KEY`, `VITE_REQUIRED_ROLE`, `VITE_PUBLIC_SITE_URL`, `VITE_BUSINESS_DASHBOARD_URL`, `VITE_APP_NAME`, `VITE_APP_SHORT_NAME`, `VITE_DEFAULT_PAGE_SIZE`, `VITE_REQUEST_TIMEOUT_MS`, `VITE_DEV_API_PROXY`, `PORT`
- Edge function: `PAPERCLIP_SERVER_URL`, `ADMIN_VERIFY_URL`
- Dev: `PAPERCLIP_DEV_SERVER`
- At runtime, a deployment can override any of these by setting `window.__ADMIN_CONFIG__` before the bundle loads.

**Verified here (2026-12-07):**
- `npm ci` and `vite build` succeed.
- `oxlint src` gives 1 warning: a GET with `body` in `src/api/paperclip.js`.
- `scripts/test-form-values.mjs` passes.
- The endpoint audit was not run, because it needs a gcr-api-clean checkout.

## Changes on 2026-12-09 and 12-10

Merged into `main` by the owner account (CultureReset); commit authors are Claude sessions. No files were deleted.

| PR | What it did | Files |
| --- | --- | --- |
| #45 | Behaviour analytics (traffic panel, search terms and empty searches, reservation conversions), SEO audit checks descriptions, business profile loads counts first and fetches section rows when opened, stale screens fixed (leads columns, site editor notice, messaging thread view) | 13 |
| #46 | New Trip Swipe > Moderation screen, behaviour screens from #45, removal of the `/node` rewrites in `vercel.json` (see below), README note | 16 |

Behaviour change to know about: `vercel.json` used to forward `/node`, `/node/` and `/node/*` on the admin site to a personal Tailscale address. Those three rewrites were removed, so `/node` on the admin site now falls through to the app's normal page instead of that host. If anything still relied on that link, it stops working; reverting `d6d1a0ad` only for `vercel.json` would restore it.

Not merged yet: branch `claude/amazing-shannon-y4u3gl` is 7 commits ahead of `main` (65 files): Page modules admin screen, audit fixes for directory, content, menu, booking and Trip Swipe, a lighter sign-in check in the shell, default public site URL `gulfcoastradar.com` for Sales Pages links, and counting "new" claims as pending. None of it is live until merged. It pairs with the page-builder API merged into gcr-api-clean (#162).

## Last month

There were 33 commits on `main` since 2026-11-07:

- **2026-11-09/10: Business logins screen.** A new `Platform → Business logins` screen, plus a fix for the `useAsync().run` errors (PR #26).
- **2026-11-11: README rewrite** (PR #28).
- **2026-11-16/17: UI audit fixes** (PRs #29–#31). Forms were matched to the live API and column names across these areas:
  - Menu & QR, entity details and reviews, Trip Swipe, coupons, social and AR hunts;
  - booking promos (stopped sending the non-column `max_uses`), the Integrations probe for Square, and platform and engagement lists.

  Over the same days, empty dates now go as null and stale "not deployed" notices were removed. These PRs also added:
  - **Facts** (fill-in queue, review queue, evidence, coverage);
  - **view as owner** on Businesses, Entity Editor and Business Profile;
  - Trip Swipe create and edit for Sponsored and Tonight cards and Swipe questions.
- **2026-11-17: Data section** (PR #32). One generic editor over `/api/admin/data/*`, with server-driven sort, paging and field errors. A follow-up commit removed merge-conflict markers that had been committed into `Data.jsx` and `Data.css`.
- **2026-11-28 and 2026-12-01: consolidation** (PR #33). The long-running branch `claude/cybercheck-modular-react-dashboard-7on41c` was merged into `main`. It brought in:
  - the Automations builder, Store, NEXT GENT/Paperclip screens and message consent;
  - the business apps panel and the module catalog.

  The unsafe `api/paperclip/[...path].js`, which forwarded all headers and cookies with no admin check, was replaced with the admin-gated `api/paperclip.js`.

## Gaps and risks

- **Not verified against production.** `HANDOFF.md` states that every verification was against a stub, a fake query builder, or the wrong Supabase project. Rendering a screen proves nothing about whether it works.
- **Listing Data and Find a Match** were rebuilt (2026-12-10) on the live tables `entity_operations`, `bookable_resources`, `vessels`, `entity_amenities` and `fish_species`, per `gcr-api-clean/routes/capabilities.js`. Checked against `information_schema` read-only; not exercised end to end. Open API limits: `GET /api/admin/platform/listing/:slug` orders by a `sort_order` column those tables lack, so existing multi-row data does not load; amenities are read-only; the `/catalog/:name` route has no live tables behind it.
- **Docs disagree on the SQL.**
  - `docs/DEPLOY.md` says to run six SQL files in gcr-api-clean.
  - `HANDOFF.md` says all files in `gcr-api-clean/sql/` are marked DO NOT RUN.
  - Trust `HANDOFF.md`.
- **Partial screens.** 9 sections are `partial`, meaning they depend on routes gcr-api-clean may not serve. `DEPLOY.md` says SMS/Messaging is not mounted in the API.
- **Private host in config.** Removed: the `/node/*` rewrite to a personal Tailscale host is gone from `vercel.json`.
- **Stale references.**
  - A comment in `api/paperclip.js` mentions `api/jarvis/chat.js`, which does not exist in this repo.
  - `docs/DEPLOY.md` and `HANDOFF.md` still point at the old `claude/cybercheck-modular-react-dashboard-7on41c` branch.
- **Two app catalogues.** `src/modules/appstore/` (older) and `src/modules/store/` (new Store) overlap. `docs/ENDPOINT-STATUS.md` lists this as an open question.
- **49 branches on the remote.** Most are old `claude/*`, `feat/*` and `fix/*` work branches. `main` is now the consolidated line.
- **Secrets.** None found in tracked files. `.env.production` holds only public defaults. `HANDOFF.md` names the production Supabase project id. That is not a credential, but it is an internal identifier.
