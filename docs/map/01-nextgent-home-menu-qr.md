# Map 01: NEXT GENT, Home, Menu & QR

Scope: sidebar groups NEXT GENT (4 sections), Home (2) and Menu & QR (7). 13 sections in all.
Source of truth: `src/modules/registry.js` (sidebar and routes), `src/api/endpoints.js` (paths), `src/api/paperclip.js` (NEXT GENT client), screens in `src/modules/{nextgent,home,menu}/`. API handlers are in `/home/user/gcr-api-clean/routes/*.js` (read-only). Live status comes from the live functional test (`live/dir/report.md`) and the NEXT GENT findings supplied for this job. Nothing here was verified by calling the live API again.

Live facts used: 4,156 businesses in the directory.

## Conventions used in every table

- **API call** is `METHOD path` as the browser sends it. `/api/admin/...` calls go to gcr-api-clean with the admin Bearer token (middleware `authRequired` in `middleware/auth.js`, or `adminRequired`). NEXT GENT calls go to `/api/paperclip/...`, which is a Vercel edge function (`api/paperclip.js`) forwarding to `PAPERCLIP_SERVER_URL/api/...`. That server is a separate system (Paperclip) and its source is not in gcr-api-clean, so no handler file:line or DB table can be given for it.
- **Writes to** names the table in the Supabase project `cyber check`. "none" means a read-only control.
- **Sends outward?** is "No" unless it sends SMS, email or another message to a person.
- **Status** values: Works, Works with defect, Broken, Not tested live. Each one cites the live finding.
- Shared list controls: most tables are `DataTable` (`src/ui/DataTable.jsx`), which adds a search box (client-side filter over the loaded rows), clickable column headers (sort asc, desc, off) and a Previous/Next pager (50 rows per page, `VITE_DEFAULT_PAGE_SIZE`). They are listed in each table as "Search", "Column headers" and "Pager". They call no API and write nothing.
- Shared `CrudSection` (`src/ui/CrudSection.jsx`) adds, on the screens that use it: page-header Refresh, a create button, per-row Edit and Delete, a confirm dialog on Delete, and a modal form with Cancel and Create / Save changes. They are described in the tables of the screens that use them.

---

# GROUP: NEXT GENT (Paperclip)

All four screens talk to Paperclip through `/api/paperclip`. They share a sign-in fallback (`src/modules/nextgent/SignIn.jsx`). It renders only when a call returns 401.

**Group-wide live finding:** all 4 screens fail on the live site.
- Store publishing, Core menu, Platform businesses: HTTP 403 "Board access required" from Paperclip, through the `/api/paperclip` proxy.
- Platform users: HTTP 401, because it needs a separate Paperclip sign-in.

**Why (from source):** `api/paperclip.js` only forwards `accept`, `accept-language`, `content-type` and `user-agent`. Cookies and the `Authorization` header are deliberately dropped (README: "cookies and the admin token never reach Paperclip"). Paperclip therefore sees every request as anonymous. Routes that need a signed-in Paperclip "board" user answer 403 or 401. The Paperclip sign-in form posts to `/api/paperclip/auth/sign-in/email`, and the session cookie it sets is not forwarded back on later calls either. So even a successful Paperclip sign-in cannot persist through the proxy as written. This is an inference from reading the proxy code, not a live test.

**Shared gap:** the group's `sectionMap.generated.json` entries are all empty (`ng-store`, `ng-core-menu`, `ng-businesses`, `ng-users`: `[]`). The "All Sections" screen therefore shows "No API calls. This screen is presentational." for them and cannot probe them. That is wrong, because they do call Paperclip.

## 1. Store publishing

- **Route:** `/nextgent` (registry id `ng-store`, file `src/modules/nextgent/StorePublishing.jsx`).
- **Purpose:** create store items (packs, skills, automations, connectors, plugins), release versions, and publish or unpublish them for every business's store.
- **Data shown** (table of items):

| Field | Source |
| --- | --- |
| Item name, then summary or key underneath | `name`, `summary`, `key` |
| Type | `kind` mapped through `KINDS` (Pack, Skill, Automation, Connector, Plugin) |
| Status badge | `status` (published / draft / retired shown as "Unpublished") |
| Latest | `versions[0].version` and `versions[0].channel`, or an em dash |
| Installs | `installCount` |

- **Endpoint:** `GET /api/paperclip/store/admin/items`, which the proxy turns into `{PAPERCLIP_SERVER_URL}/api/store/admin/items`. Handler: Paperclip server, not in this repo (not in gcr-api-clean; its `/api/store` is a different, owner-facing router in `routes/store.js`). DB table: Paperclip's own database (store items and versions). Not the Supabase `cyber check` project.
- **Live status:** FAILS, 403 "Board access required".

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Search store items box | Filters the loaded item rows by any column text. | none | none | No | Not usable: table never loads (403) |
| Column headers (Item, Type, Status, Latest, Installs) | Sort the table; the actions column is not sortable. | none | none | No | Not usable (403) |
| Pager Previous / Next | Page through the table, 50 per page. | none | none | No | Not usable (403) |
| Retry (in the error panel, `onRetry`) | Reloads the item list. | `GET /api/paperclip/store/admin/items` | none | No | Broken: returns 403 again |
| Sign-in form (Email, Password, Sign in), shown only if the error is a 401 | Signs you in to Paperclip separately from the dashboard. | `POST /api/paperclip/auth/sign-in/email` | Paperclip session | No | Not shown: the failure is 403, not 401, so the form never appears |
| New item (header button) | Opens the "New store item" modal. | none | none | No | Works (opens), but saving fails |
| New item modal: Name | Free text name of the item. Typing it auto-fills Key as a slug. | none | none | No | n/a |
| New item modal: Key | Lowercase letters, numbers and dashes; cannot change later. | none | none | No | n/a |
| New item modal: Type select | Pack, Skill, Automation, Connector or Plugin. Choosing Plugin shows Plugin key. | none | none | No | n/a |
| New item modal: Plugin key (plugin only) | Names the plugin the item wraps. Required when Type is Plugin. | none | none | No | n/a |
| New item modal: Short description | One or two line summary. | none | none | No | n/a |
| New item modal: Create (disabled until name, key and plugin key as needed are filled) | Creates the item as a draft. | `POST /api/paperclip/store/admin/items` body `{name,key,kind,summary,pluginKey}` | Paperclip store items | No | Broken (no Paperclip board access) |
| New item modal: Cancel / close | Closes the modal without saving. | none | none | No | Works |
| Row: New release | Opens the "New release of X" modal for that item. | none | none | No | Works (opens), saving fails |
| Release modal: Version | Version string, placeholder 1.0.0. Required. | none | none | No | n/a |
| Release modal: Channel select | Stable (everyone) or Fast (early access only). | none | none | No | n/a |
| Release modal: Type select | New feature (enhancement), Bug fix, Security fix. | none | none | No | n/a |
| Release modal: What changed | Changelog text. | none | none | No | n/a |
| Release modal: Contents (hidden for plugin items) | JSON object of skills, agents, routines and menu entries; pre-filled from the previous release. Invalid JSON disables Release and shows the parse error. | none | none | No | n/a |
| Release modal: Required checkbox (only for Security fix) | Forces install on every business, even manual-update ones. | none | none | No | n/a |
| Release modal: Release (disabled without version or with JSON error) | Creates the version. Businesses on automatic updates get it immediately; manual ones see an Update button; a toast reports how many were updated, pending or failed. | `POST /api/paperclip/store/admin/items/:itemId/versions` body `{version,channel,advisoryType,required,changelog,payload}` | Paperclip store versions, then pushes to each business's installed copy | Pushes updated content into businesses' installs (not SMS or email) | Broken (403) |
| Release modal: Cancel | Closes without releasing. | none | none | No | Works |
| Row: Publish (item not yet published) | Makes the item visible in every business's store. | `POST /api/paperclip/store/admin/items/:itemId/publish` | Paperclip store items (`status`) | No | Broken (403) |
| Row: Unpublish (item published) | Retires the item from the store. | `POST /api/paperclip/store/admin/items/:itemId/retire` | Paperclip store items (`status`) | No | Broken (403) |

- **Connects to elsewhere:** Paperclip server only. `adminApi.updateItem` (`PATCH /store/admin/items/:id`) is defined in `src/api/paperclip.js` but no control on this screen uses it, so there is no edit-item button. Items published here appear in each business's own app store (the owner-side `/api/store` in gcr-api-clean is a separate router).
- **Hard-coded values:** item kinds list; channels `stable`/`fast`; advisory types `enhancement`/`bugfix`/`security`; status labels and tones; the example Contents JSON; the key slugify rule; description text "What you publish here shows in every business's store."
- **Gaps / missing:** no edit item, no delete, no version history view, no per-business install list or install counts drill-down, no rollback. Failing for all users now. `required` only has meaning for security releases. The error reaches the screen as 403 so the sign-in prompt never appears and the user is left with a generic error panel. Nothing is probed by All Sections (map is empty).

## 2. Core menu

- **Route:** `/nextgent/menu` (id `ng-core-menu`, `CoreMenu.jsx`).
- **Purpose:** choose which menu entries every business sees before installing anything. Everything else appears only after an install turns it on.
- **Data shown:** a grid of checkboxes, one per catalog entry (`catalog[].key`, `catalog[].label`), ticked if the key is in `core`. Store and Settings are locked on.
- **Endpoint:** `GET /api/paperclip/store/admin/menu` returning `{ core: [...], catalog: [{key,label}] }`. Handler: Paperclip server (not in this repo). Table: Paperclip's own settings storage.
- **Live status:** FAILS, 403 "Board access required".

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Retry (error panel) | Reloads the menu settings. | `GET /api/paperclip/store/admin/menu` | none | No | Broken: 403 |
| Sign-in form (only on 401) | Paperclip sign-in. | `POST /api/paperclip/auth/sign-in/email` | Paperclip session | No | Not shown on live (403 not 401) |
| One checkbox per catalog entry | Adds or removes the entry from the "core" list in the page's local state. Store and Settings are disabled (`LOCKED`). | none until Save | none | No | Not shown (page never loads) |
| Save (header; disabled until the list differs from what was loaded) | Stores the core list and updates the screen with what the server returns. | `PUT /api/paperclip/store/admin/menu` body `{core:[keys]}` | Paperclip menu settings | No | Broken (403) |

- **Connects to elsewhere:** Paperclip server; the entries drive what businesses see in their app menu. Store items' Contents JSON can include a `menu` list that turns more entries on.
- **Hard-coded values:** `LOCKED = {store, settings}` (the code comment says the server enforces it too).
- **Gaps / missing:** no reorder, no per-business override, no preview. Catalog comes only from the server. Whole screen is blocked by auth on live.

## 3. Platform businesses

- **Route:** `/nextgent/businesses` (id `ng-businesses`, `nextgent/Businesses.jsx`).
- **Purpose:** read-only list of every business on the Paperclip server. Not the same list as the GCR directory (4,156 entities in Supabase).
- **Data shown:** Business (`name`), Code (`issuePrefix`), Status badge (`status`; active shows green), Created (`createdAt` as a local date). Default sort: Created, newest first.
- **Endpoint:** `GET /api/paperclip/companies` (Paperclip `GET /api/companies`; "platform admin sees all"). Handler: Paperclip server. Table: Paperclip companies.
- **Live status:** FAILS, 403 "Board access required".

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Search businesses box | Filters loaded rows. | none | none | No | Not usable (403) |
| Column headers (Business, Code, Status, Created) | Sort. | none | none | No | Not usable |
| Pager Previous / Next | Page through rows (50 per page). | none | none | No | Not usable |
| Retry (error panel) | Reloads the list. | `GET /api/paperclip/companies` | none | No | Broken: 403 |
| Sign-in form (only on 401) | Paperclip sign-in. | `POST /api/paperclip/auth/sign-in/email` | Paperclip session | No | Not shown on live |

- **Connects to elsewhere:** Paperclip only. No link to the GCR directory record or to a store install list.
- **Hard-coded values:** none beyond the column set and the "active" check for the green badge.
- **Gaps / missing:** read-only; no row click, no create or suspend, no link to Platform users or to the business's installs. The live failure leaves it unusable.

## 4. Platform users

- **Route:** `/nextgent/users` (id `ng-users`, `nextgent/Users.jsx`).
- **Purpose:** list everyone who can sign in to Paperclip.
- **Data shown:** Email, Name, Role badge (`isInstanceAdmin` true shows "platform admin", else "member"), Businesses (`activeCompanyMembershipCount`). Header text says newest first, up to 50.
- **Endpoint:** `GET /api/paperclip/admin/users` (the client builds `?query=` support, but the screen calls it with no query). Handler: Paperclip server ("platform admin only"). Table: Paperclip users.
- **Live status:** FAILS, 401. This screen needs a separate Paperclip sign-in. Because it is a 401, the `PaperclipSignIn` form does appear here (the only NEXT GENT screen where it does), but a sign-in cannot persist through the proxy (see group note).

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Paperclip sign-in: Email field | Email for the Paperclip account. Required. | none | none | No | Shown on live; not exercised |
| Paperclip sign-in: Password field | Password. Required. | none | none | No | Shown on live; not exercised |
| Paperclip sign-in: Sign in button | Signs in, then reloads the list. | `POST /api/paperclip/auth/sign-in/email` body `{email,password}` | Paperclip session cookie | No | Unverified; the session cookie is not forwarded back by the proxy (inference from `api/paperclip.js`) |
| Search by email or name box | Filters the loaded rows only. It does not use the server `query` parameter, so it cannot reach beyond the first 50. | none | none | No | Not usable (401) |
| Column headers | Sort. | none | none | No | Not usable |
| Pager Previous / Next | Page through rows. | none | none | No | Not usable |
| Retry (error panel) | Reloads. | `GET /api/paperclip/admin/users` | none | No | Broken: 401 |

- **Connects to elsewhere:** Paperclip only. Separate identity system from the dashboard's own admin login (gcr-api-clean `platform_admins`).
- **Hard-coded values:** "up to 50" in the header text; role labels.
- **Gaps / missing:** read-only; no invite, role change or disable. Search is client-side only so it cannot find users beyond the first 50 the server returns. `adminApi.users(query)` accepts a query but the screen never passes one.

---

# GROUP: HOME

## 5. Overview

- **Route:** `/` (id `overview`, `home/Overview.jsx`). Sidebar has no group heading for Home.
- **Purpose:** landing screen with live directory counters and a jump-list to every section.
- **Data shown and sources:**

| Item | Field(s) | Endpoint | Handler | Table |
| --- | --- | --- | --- | --- |
| Businesses tile (plus "N live, N featured") | count of rows; `is_active`, `featured` | `GET /api/admin/gcr/entities` | `routes/admin.js:188` (authRequired; pages 1,000 rows at a time, returns `{entities,total}`) | `entity` |
| With a hero image tile (plus percent) | `hero_image_url` | same call | same | `entity` |
| Pending claims tile | claims where `(status \|\| 'pending') === 'pending'` | `GET /api/admin/gcr/claims` | `routes/admin.js:2243` (returns every row, no limit) | `business_claims` |
| Ads serving tile (plus "N total") | `is_active` | `GET /api/admin/gcr/ads` | `routes/admin.js:3382` | `ads` |
| Active rails tile (plus "N configured") | `is_active` | `GET /api/admin/gcr/page-rails` | `routes/admin.js:3500` | `page_rails` |
| Listings by city (top 8) | `city` counts | entities call | same | `entity` |
| Listings by type (top 10) | `entity_subtype`, falls back to `entity_type` | entities call | same | `entity` |
| Jump to | the registry nav groups and items | none | n/a | n/a |

- **Live status:** loads with no 4xx or 5xx on any call (crawl). One data defect: Pending claims shows 0 while Claims has 2 rows with status `new`. The screen only counts `status === 'pending'` (missing status counts as pending), so `new` is never counted.

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh (header) | Reloads the entity list, claims, ads and rails. | `GET /api/admin/gcr/entities`, `GET /api/admin/gcr/claims`, `GET /api/admin/gcr/ads`, `GET /api/admin/gcr/page-rails` | none | No | Works |
| Error panel Retry (entities error only) | Reloads the entity list. | `GET /api/admin/gcr/entities` | none | No | Works (not triggered live) |
| Stat tiles (6 of them, not clickable) | Display only. | none | none | No | Works; Pending claims tile wrong (shows 0 while 2 `new` claims exist) |
| Listings by city / type lists | Display only. | none | none | No | Works |
| Jump to: one link chip per section in every labelled group | Navigates to that section (client-side route). Home group has no label so its two items are not listed here. | none | none | No | Works |

- **Connects to elsewhere:** shares the entity list with every EntityPicker (`EntityProvider`). Chips link to all other sections.
- **Hard-coded values:** top 8 cities, top 10 types; tile labels and hints; "Waiting on a decision" / "Nothing waiting"; pending rule `status || 'pending'`; success/warning tone thresholds.
- **Gaps / missing:** Pending claims logic ignores the real claim status `new` (live defect). Tiles are not links, so none of them open Claims, Ads or Rails. No Trip Swipe or booking totals despite the registry description ("totals across GCR, Trip Swipe, and CyberCheck"). The claims call downloads the whole `business_claims` table on each load (the endpoints file notes a "lighter" route exists for another use).

## 6. All Sections

- **Route:** `/sections` (id `sections`, `home/Sections.jsx`).
- **Purpose:** an index of every dashboard screen, what it does, and which API routes it calls, with a "Probe" health check.
- **Data shown:** group cards, each with one row per non-hidden section: icon, label, description, a "route missing" badge when the registry status is `partial`, "N failing" and "N stale keys" badges, endpoint count. Expanded row: id, route path, and each call (`key`, resolved path, probe badge). Stats: Sections, Fully backed, Depend on a missing route, Distinct endpoints, and (after probing) Probe failures.
- **Sources:** the registry (`src/modules/registry.js`), `src/modules/sectionMap.generated.json` (produced by `scripts/generate-section-map.mjs`), and `endpoints.js` path builders. No DB table, no handler of its own. Only the Probe button calls the API.
- **Live status:** works. Probe covers 33 routes; 2 failed: `GET /api/admin/business-invites` returned 400 and `GET /api/admin/platform/search` returned 400, because the probe sends no required parameters. The header reads "0 Fully backed" before a probe is run.

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Probe N routes (header) | Sends a plain GET to every distinct readable route (6 at a time) and tags each ok, missing, unreachable or error. A 401/403 counts as OK ("auth"). Toasts a summary. | `GET` of each probeable path, e.g. `/api/admin/gcr/entities`, `/api/qr/stats/summary` (33 on live) | none | No | Works; 2 false failures (400 for missing parameters) |
| Filter box | Filters sections by name, id, description, endpoint key or path. | none | none | No | Works |
| Section row header button (click to expand or collapse) | Shows or hides the endpoint list for that section. | none | none | No | Works |
| Open <section name> link (inside an expanded row) | Navigates to that section. | none | none | No | Works |
| Stat tiles (Sections, Fully backed, Depend on a missing route, Distinct endpoints, Probe failures) | Display only. | none | none | No | "Fully backed" shows 0 before a probe on live (the live bundle likely differs from this source, which counts every non-`partial` section as backed) |

- **Connects to elsewhere:** reads the registry and the generated map; links to every section. NEXT GENT sections appear with "0 endpoints" because their map entries are empty.
- **Hard-coded values:** `READ_KEY` regex deciding which endpoint keys are probeable (list, get, all, stats, summary, status, config, overview, index, search, count, health, options, settings, feed, current, me, verify); placeholder args `:slug :kind :id`; concurrency 6; the "needs an id" rule.
- **Gaps / missing:** the probe sends no parameters, so any route needing a query or id looks like it failed or is skipped. The probe cannot record methods (POST-only routes would read as missing). Does not probe or list the Paperclip calls. The endpoint map is generated at build time and goes stale until `generate-section-map` is re-run. Probe results are not saved.

---

# GROUP: MENU & QR

Shared pieces used by several screens below:
- **Business picker** (`EntityPicker`, `src/components/EntityPicker.jsx`): a searchable combobox over the entity list loaded once from `GET /api/admin/gcr/entities`. It matches name, slug and city and shows the first 50 matches. The choice is remembered in browser storage under `cc_admin_entity`, shared with Menu Builder, Reviews and the Entity Editor. Controls: a search input, a result list, a Clear action (`allowClear`). No write, no outward send.
- **Entity list columns** carry only `id, slug, name, entity_type, entity_subtype, city, is_active, featured, hero_image_url, rating, icon, parent_slug` (`routes/admin.js:190`). There is no phone or PIN in it.

## 7. Menu Builder

- **Route:** `/menu/builder` (id `menu-builder`, `menu/MenuBuilder.jsx` plus `components/SectionedItemsEditor.jsx`).
- **Purpose:** build and edit one business's food menu, drinks, and happy hour. Same editors as the Entity Editor Content tab.
- **Data shown:** after you pick a business, three tabs (Food menu, Drinks, Happy hour) with an item-count badge each. Each shows sections (name, item count) with their items (image, name, Featured / Unavailable badges, description, price or "Market", original price struck for happy hour).
- **Endpoint (read):** `GET /api/menu-editor/:slug/data` with the admin token (`routes/menu-editor.js:218`, `pinAuth` accepts an admin JWT or `x-admin-token`). Tables read: `entity`, `menu_sections`, `menu_items`, `drink_sections`, `drink_items`, `happy_hour_sections`, `happy_hour_items` (plus specials, events, hours and others the screen ignores). A cache-buster `_` is added after each save.
- **Endpoints (write):** all in `routes/admin.js`, `authRequired`:

| Action | Call | Handler | Table |
| --- | --- | --- | --- |
| Create menu section | `POST /api/admin/gcr/entities/:slug/menu-sections` | admin.js:540 | `menu_sections` |
| Edit menu section | `PUT /api/admin/gcr/menu-sections/:id` | admin.js:558 | `menu_sections` |
| Delete menu section | `DELETE /api/admin/gcr/menu-sections/:id` | admin.js:573 | `menu_sections` |
| Create/edit/delete menu item | `POST /api/admin/gcr/entities/:slug/menu-items`; `PUT`/`DELETE /api/admin/gcr/menu-items/:id` | admin.js:615, 640, 654 | `menu_items` |
| Drink sections | `POST .../entities/:slug/drink-sections`; `PUT`/`DELETE /api/admin/gcr/drink-sections/:id` | admin.js:662, 610-611 | `drink_sections` |
| Drink items | `POST .../entities/:slug/drink-items`; `PUT`/`DELETE /api/admin/gcr/drink-items/:id` | admin.js:671, 680, 688 | `drink_items` |
| Happy hour sections | `POST .../entities/:slug/hh-sections`; `PUT`/`DELETE /api/admin/gcr/hh-sections/:id` | admin.js:705, 612-613 | `happy_hour_sections` |
| Happy hour items | `POST .../entities/:slug/hh-items`; `PUT`/`DELETE /api/admin/gcr/hh-items/:id` | admin.js:714, 723, 731 | `happy_hour_items` |

- **Live status:** create, edit and delete of sections and items all work (tested on a real business with the tester's own section and item, then deleted). Defect: the deployed screen reads the public `GET /api/gcr/entity/:slug`, which is edge cached (`Cache-Control: public, max-age=120`), so saves do not show for up to about 2 minutes and look as if they failed. Note that the source in this repo reads `/api/menu-editor/:slug/data` instead (see `useEntityFull.js`), so the live bundle is out of step with the source. Re-deploying the current source should fix the delay; this was not verified.

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business picker (search, choose, clear) | Chooses which business you are editing; remembered across screens. | `GET /api/admin/gcr/entities` (once) | none | No | Works |
| Refresh (header, shown once a business is chosen) | Re-reads the menu data with a fresh cache-buster. | `GET /api/menu-editor/:slug/data?_=n` | none | No | Works |
| Tab bar: Food menu / Drinks / Happy hour (with count badges) | Switches which list is edited. | none | none | No | Works |
| Section card Refresh | Same reload. | `GET /api/menu-editor/:slug/data?_=n` | none | No | Works |
| Add section (card button, and the empty-state button) | Opens the section modal. | none | none | No | Works |
| Section modal: Section name (required) | Name of the section, e.g. Starters. | none | none | No | n/a |
| Section modal: Sort order | Lower numbers first. | none | none | No | n/a |
| Section modal (food menu only): Available days, Available from, Available until, Active | Day and time window for e.g. a lunch menu, and on/off. | none | none | No | n/a |
| Section modal: Create section / Save section | Creates or updates the section. | `POST .../:slug/menu-sections` (or drink-sections, hh-sections) / `PUT .../menu-sections/:id` (or drink-sections, hh-sections) | `menu_sections` / `drink_sections` / `happy_hour_sections` | No | Works (appears after cache delay on the live bundle) |
| Section modal: Cancel | Closes the modal. | none | none | No | Works |
| Section header: Add item / Add drink | Opens the item modal for that section. | none | none | No | Works |
| Section header: Edit | Opens the section modal filled in. | none | none | No | Works |
| Section header: Delete (+ confirm "Delete section and every item inside it?") | Deletes the section; the code message says every item inside it goes too. | `DELETE /api/admin/gcr/menu-sections/:id` (or drink-sections, hh-sections) | `menu_sections` / `drink_sections` / `happy_hour_sections` (items removed with it if the database cascades; the handler does not delete items itself) | No | Works |
| Item modal, food: Item name (required), Description, Price, Market price checkbox, Tags, Image URL, Available, Featured, Catch of the day, On tap, Sort order | The fields of a menu item. | none | none | No | n/a |
| Item modal, drinks: Drink name (required), Description, Price, Image URL | The fields of a drink. | none | none | No | n/a |
| Item modal, happy hour: Item name (required), Description, Happy hour price, Regular price, Image URL | The fields of a happy hour item. | none | none | No | n/a |
| Item modal: Add item / Save changes | Creates or updates the item; the section id is added by the screen. | `POST /api/admin/gcr/entities/:slug/menu-items` (drink-items, hh-items) / `PUT /api/admin/gcr/menu-items/:id` (drink-items, hh-items) | `menu_items` / `drink_items` / `happy_hour_items` | No | Works (see cache delay) |
| Item modal: Cancel | Closes. | none | none | No | Works |
| Item row: Edit | Opens the item modal filled in. | none | none | No | Works |
| Item row: Delete (+ confirm) | Deletes the item. | `DELETE /api/admin/gcr/menu-items/:id` (drink-items, hh-items) | `menu_items` / `drink_items` / `happy_hour_items` | No | Works |
| Error panel Retry | Reloads. | `GET /api/menu-editor/:slug/data` | none | No | Works |

- **Connects to elsewhere:** Entity Editor (Content tab uses the same component), QR Menus (the data a QR code shows), Menu Editors Hub, Daily SMS Links (owners edit the same tables from their phone). Saves call `invalidateCache` for the slug on the API side, but the public endpoint's edge cache still lags (live finding).
- **Hard-coded values:** the three list definitions; the happy hour subtitle that sends you to the Entity Editor Hours tab for the schedule; default days (all seven) when none are sent (API side, `admin.js:544`).
- **Gaps / missing:** no drag to reorder (sort order is a typed number); no options or variations editor (routes exist at admin.js:2583-2620 but are not wired here); no bulk import (import-menu routes exist in endpoints.js but are not used here); no image upload, only a URL field; the happy hour schedule is not editable here. The "section deleted" message promises items go too, but the admin delete handler only deletes the section row.

## 8. QR Menus

- **Route:** `/menu/qr-menus` (id `qr-menus`, `menu/QrMenus.jsx`).
- **Purpose:** per business, the public QR menu link, and a preview of the data that link shows.
- **Data shown:** table of every business (`thumb(hero_image_url)`, Business with slug, Type `entity_subtype`, City) plus a "Menu link" column and a Preview data button. Link built as `{publicSiteUrl}/m/{slug}`. The preview modal shows section count, item count, and each section's items with price (`$price`, "Market", or a dash).
- **Endpoints:** `GET /api/admin/gcr/entities` (`routes/admin.js:188`, table `entity`); preview `GET /api/menu-editor/:slug/qr-menu` sent without auth (`routes/menu-editor.js:1001`, public; only for active entities; tables `entity`, `menu_sections`, `menu_items`, `drink_sections`, `drink_items`, `happy_hour_sections`, `happy_hour_items`, `entity_specials`, `entity_events`, `entity_hours`, `entity_sides`, `entity_daily_features`).
- **Live status:** works. The Menu link column is empty on live: a "Public site URL not configured" warning shows because `VITE_PUBLIC_SITE_URL` is not set in the deployment. Preview is GET only and works. (The source default in `src/config/env.js` is `https://www.gulfcoastradar.com`, so the live bundle was built from different config or code; unverified.)

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh (header) | Reloads the business list. | `GET /api/admin/gcr/entities` | none | No | Works |
| Search businesses box | Filters loaded rows. | none | none | No | Works |
| Column headers (Business, Type, City) | Sort (default Business A to Z). | none | none | No | Works |
| Pager Previous / Next | 50 per page (4,156 rows, so about 84 pages). | none | none | No | Works |
| Menu link: Open | Opens `{site}/m/{slug}` in a new tab. | none (browser opens the public site) | none | No | Not available on live: column empty because the site URL is not configured |
| Menu link: Copy / "Copied" | Copies the link to the clipboard; warns if the browser blocks it. | none | none | No | Not available on live (no link) |
| Preview data (row) | Opens a modal and loads that business's QR menu data. | `GET /api/menu-editor/:slug/qr-menu` (no auth) | none | No | Works |
| Preview modal close | Closes the modal. | none | none | No | Works |
| Preview modal Retry (on error) | Reloads the preview. | `GET /api/menu-editor/:slug/qr-menu` | none | No | Works |

- **Connects to elsewhere:** the `/m/:slug` page on the public site (the destination of printed QR codes); Menu Builder is where its data is edited; QR Tracker holds the printed codes themselves (a code's destination must be pointed here by hand).
- **Hard-coded values:** link pattern `/m/{slug}`; the `publicSiteUrl` setting (`VITE_PUBLIC_SITE_URL`, default `https://www.gulfcoastradar.com` in source).
- **Gaps / missing:** no QR image is generated or downloaded, despite the name; the screen shows links, not codes. The row list shows every business even those with no menu. Only shows sections from the menu (food) list in the preview; drinks, happy hour and specials that the API returns are ignored. No link between a business and its printed QR code. Link column empty on live.

## 9. QR Tracker

- **Route:** `/menu/qr-tracker` (id `qr-tracker`, `menu/QrTracker.jsx`).
- **Purpose:** inventory of QR codes, scan counts, and the numbered placement locations.
- **Data shown:**
  - Summary tiles (computed in the browser from `GET /api/qr/stats/summary`, `routes/qr.js:297`, table `qr_codes`): codes, active codes, total scans, never scanned.
  - QR codes tab: Label with code, # (`seq_number`), Placement (`location`), Type, Destination (`destination_url`, link), Scans (`scan_count`), Active. List from `GET /api/qr` (`qr.js:129`, `authRequired`, table `qr_codes`, newest sequence first).
  - Locations tab: ID, Location name, Notes from `GET /api/qr/locations` (`qr.js:312`, `adminRequired`, table `qr_locations`; returns a map keyed by id that the screen turns into rows).
  - Scans modal: When (`scanned_at`), Device (`device_type`), Browser (`user_agent`) from `GET /api/qr/:id/scans` (`qr.js:265`, table `qr_scans`, last 500).
- **Live status:** works. Code create, edit, delete and Locations create, edit, delete all pass. Minor: the location ID displays with a thousands separator (for example "9,998").

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh stats (header) | Reloads the four summary tiles only. | `GET /api/qr/stats/summary` | none | No | Works |
| Tab bar: QR codes / Locations | Switches tab. | none | none | No | Works |
| (QR codes tab) Refresh | Reloads the codes list. | `GET /api/qr` | none | No | Works |
| (QR codes tab) Search codes box, column headers, pager | Filter, sort, page the loaded list. | none | none | No | Works |
| (QR codes tab) Create QR code (header and empty-state button) | Opens the create modal. | none | none | No | Works |
| Code modal: Label (required) | Name of the code. | none | none | No | n/a |
| Code modal: Destination URL | Where a scan lands; blank sends scans to the default site. | none | none | No | n/a |
| Code modal: Placement | Free text where it is placed (stored in `location`). | none | none | No | n/a |
| Code modal: Type | Free text type, default general. | none | none | No | n/a |
| Code modal: Active toggle | Turns the code on or off (default on). | none | none | No | n/a |
| Code modal: Notes | Free text. | none | none | No | n/a |
| Code modal: Create | Creates a code with the next sequence number and a generated unique code. | `POST /api/qr` | `qr_codes` | No | Works |
| Code modal: Save changes | Updates label, destination, active, type, notes, location. | `PATCH /api/qr/:id` (`qr.js:242`) | `qr_codes` | No | Works |
| Code modal: Cancel | Closes. | none | none | No | Works |
| Row: Scans | Opens the scan history modal for that code. | `GET /api/qr/:id/scans` | none | No | Works |
| Scans modal: column headers, close, Retry (on error) | Sort by When, Device, Browser; close; reload. | `GET /api/qr/:id/scans` (Retry) | none | No | Works |
| Row: Edit | Opens the code modal filled in. | none | none | No | Works |
| Row: Delete (+ confirm) | Deletes the code. | `DELETE /api/qr/:id` (`qr.js:256`) | `qr_codes` | No | Works |
| (Locations tab) Refresh / Search / headers / pager | Reload and browse the locations list. | `GET /api/qr/locations` | none | No | Works |
| (Locations tab) Add location (header and empty state) | Opens the location modal. | none | none | No | Works |
| Location modal: Location ID (required, 1 to 9999) | The number printed on the sticker. Saving an existing ID renames it. | none | none | No | n/a |
| Location modal: Location name (required), Notes | Name and notes. | none | none | No | n/a |
| Location modal: Create / Save changes | Creates or upserts the location by id (no separate update route). | `POST /api/qr/locations` (`qr.js:322`) | `qr_locations` | No | Works |
| Location modal: Cancel | Closes. | none | none | No | Works |
| Location row: Edit | Opens the modal filled in. | none | none | No | Works |
| Location row: Delete (+ confirm) | Deletes the location. | `DELETE /api/qr/locations/:id` (`qr.js:235`) | `qr_locations` | No | Works |

- **Connects to elsewhere:** codes are scanned through the public `POST /api/qr/scan/:code` and `GET /api/qr/r/:code` (`qr.js:98`, `343`) and feed `scan_count`. Referral partners also get a `qr_codes` row (see screen 11, where that step fails). SMS QR codes in Trip Swipe live in a separate table via `/api/sms/qr-codes`.
- **Hard-coded values:** location ID range 1 to 9999; default type text "general"; placement stored as `fixed` when the API gets none; summary tile names derived from the field names.
- **Gaps / missing:** no batch create (`POST /api/qr/batch`, count 1 to 5000, exists but has no button), no QR image or print sheet, no per-code alert settings (`PATCH /api/qr/:id/alert`, `/alert-settings/global` exist), no events view (`/api/qr/:id/events`), no digests. Scan list capped at 500. Summary is summed in the browser. Location IDs show a thousands separator.

## 10. Reviews

- **Route:** `/menu/reviews` (id `reviews`, `menu/Reviews.jsx`).
- **Purpose:** read-only view of one business's approved public reviews. The screen's own notice sends you to Engagement then Reviews to add, edit, unapprove or delete.
- **Data shown:** Approved reviews count, Average rating (with colour tone), 1 to 5 star counts, then a table (Reviewer `reviewer_name` with `title`, Rating badge, Review `body`, Received `created_at`).
- **Endpoints:** `GET /api/reviews/:slug?limit=200` (`routes/reviews.js:81`, public, no auth; table `entity_reviews` where `approved = true`, public columns only) and `GET /api/reviews/:slug/stats` (`reviews.js:91`, table `entity_reviews`; returns `total`, `average` as a string, `distribution`).
- **Live status:** loads with no errors (crawl). Not otherwise exercised (read-only).

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business picker | Chooses the business to read. | `GET /api/admin/gcr/entities` (once) | none | No | Works |
| Refresh (header, once a business is chosen) | Reloads reviews and stats. | `GET /api/reviews/:slug?limit=200`, `GET /api/reviews/:slug/stats` | none | No | Works (not exercised deeply) |
| Link "Engagement then Reviews" (in the notice) | Navigates to `/engagement/reviews`. | none | none | No | Works |
| Search reviews box, column headers, pager | Filter, sort (default newest first), page the loaded reviews. | none | none | No | Works |
| Error panel Retry (reviews or stats) | Reloads that query. | the matching GET | none | No | Works |
| Stat tiles | Display only. | none | none | No | Works |

- **Connects to elsewhere:** Engagement then Reviews (the admin-side editor that shows unapproved rows).
- **Hard-coded values:** page size of 200 on the request (`limit: 200`); star buckets 1 to 5; rating colour thresholds 4 and 3; text explaining that `/api/reviews/request` and `/api/reviews/requests` do not exist.
- **Gaps / missing:** the registry description ("Review requests, responses, and POS-triggered review flows") promises more than the screen does: the review-request SMS flow, responses and POS webhook do not exist here or in the API. No approve, unapprove, reply or delete control (use the Engagement screen). Only the first 200 approved reviews are loaded, while the reported total can be higher. The stats call and the list call are separate, so the totals can disagree briefly.

## 11. Referral Partners

- **Route:** `/menu/referral-partners` (id `referral-partners`, `menu/ReferralPartners.jsx`, built on `CrudSection`).
- **Purpose:** people or businesses who distribute QR codes, their commission rate, and what they have earned.
- **Data shown:** Partner (name, with `qr_code` underneath), Type, Email, Phone, Rate (shown as a percent), Sign-ups (`total_signups`), Paid (`total_paid`), Active. List from `GET /api/qr/partners` (`routes/qr.js:459`, `adminRequired`, table `referral_partners`, sorted by `total_signups`). Stats modal: Sign-ups, Bookings, Earned, last-30-day versions of each, and a table of up to 20 recent events (When, Event, Commission) from `GET /api/qr/partners/:id/stats` (`qr.js:507`, tables `referral_partners`, `referral_events`).
- **Live status:** BROKEN on create. `POST /api/qr/partners` returns 500 "Something went wrong" but the partner row IS inserted (it appears in the list with a generated code, e.g. `ref-xxxxxxxx`). Cause in `qr.js:482`: `await supabase.from('qr_codes').insert(...).catch(() => {})`. The `.catch` is not a function on the query builder, so the handler throws after the partner insert. The matching `qr_codes` row is never created, so the partner's QR code is not tracked in QR Tracker. A user who sees the error may retry and create duplicates. Edit (PUT) returns 200 and works. There is no Delete button and no DELETE route, so a test partner could only be removed with SQL.

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh (header) | Reloads partners. | `GET /api/qr/partners` | none | No | Works |
| Add partner (header, empty state) | Opens the partner modal. | none | none | No | Works (opens) |
| Partner modal: Name (required), Email, Phone, Type (default rental when blank), Referral rate (0 to 1, default 0.05), Paid out to date, Offer shown to guests | Fields of a partner. | none | none | No | n/a |
| Partner modal: Create | Creates the partner and a referral code, and should also register a trackable QR code. | `POST /api/qr/partners` (`qr.js:467`) | `referral_partners` (row is written); `qr_codes` (intended, never written because of the `.catch` bug) | No | Broken: 500 returned although the partner row is saved, and the QR row is missing |
| Partner modal: Save changes | Updates name, email, phone, type, rate, offer text, total paid (allow-listed columns only). | `PUT /api/qr/partners/:id` (`qr.js:494`) | `referral_partners` | No | Works |
| Partner modal: Cancel | Closes. | none | none | No | Works |
| Search partners box, column headers, pager | Filter, sort, page. | none | none | No | Works |
| Row: Stats | Opens the performance modal. | `GET /api/qr/partners/:id/stats` | none | No | Not tested live |
| Stats modal: close, Retry, column headers on events table, pager | Close; reload; sort recent events. | `GET /api/qr/partners/:id/stats` (Retry) | none | No | Not tested live |
| Row: Edit | Opens the partner modal filled in. | none | none | No | Works |
| Row: Delete | Not present (`canDelete={false}`). | none | none | No | Gap: no delete route exists |

- **Connects to elsewhere:** the partner's QR code is meant to appear in QR Tracker (it does not, because of the bug). Public tracking uses `POST /api/qr/referral/scan`, `/referral/attribute` and `GET /api/qr/partner-portal/:code` (the partner's own page; no screen here links to it). `Active` is displayed but has no editor field.
- **Hard-coded values:** default referral rate 0.05; default type `rental`; default offer text "Welcome to the Gulf Coast! Get $10 off your first activity booking." (applied by the API); the 30-day window and the 20 recent events.
- **Gaps / missing:** fix the `.catch` bug (use `await` with error check, or try and catch); no delete or deactivate; Active has no toggle; no payout recording beyond typing `total_paid`; no link to the partner portal URL or a way to copy the partner's QR link. `total_signups` on the list comes from the stored counter, while Stats counts events, so the numbers can differ. No outward message is sent when a partner is created.

## 12. Daily SMS Links

- **Route:** `/menu/daily-update-links` (id `daily-update-links`, `menu/DailyUpdateLinks.jsx`).
- **Purpose:** mint a one-time "update your menu and specials" link for a business, optionally text it to the owner, and see which links were made today and whether they were used.
- **Data shown:** "Today's links" table (Business `entity_name` with slug, Type `link_type`, Generated `created_at`, Used `submitted_at` or "Not yet", Link `url`). Generated link card shows URL, Copy button and an Expires badge when `expires_at` is returned. List from `GET /api/update/today` (`routes/update-link.js:170`, `adminRequired`; tables `update_links`, `entity`).
- **Live status:** the page loaded with no 4xx or 5xx in the crawl. Generate and Text-it were not exercised in the live test, because Text-it sends a real SMS to a real phone and the link is a live editing credential.

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh today (header) | Reloads today's link list. | `GET /api/update/today` | none | No | Works (list loads) |
| Business picker | Chooses the business. | `GET /api/admin/gcr/entities` (once) | none | No | Works |
| Owner's mobile field | Phone number for the text. Optional for Generate, required for Text it. | none | none | No | Works |
| Generate (card button; disabled with no business) | Makes or returns today's link for that business. If one already exists for the same business, type and day, the same one comes back (`existing: true`). The link expires 30 hours after creation. | `POST /api/update/generate` body `{entity_slug,biz_name}` (`update-link.js:121`; the API ignores `biz_name`; `link_type` defaults to `full`) | `update_links` (insert, only if none exists today) | No | Not tested live |
| Text it to the owner (card button; disabled with no business; warns if phone is empty) | Makes or reuses the link and sends an SMS to the number typed. Message text: "Hi! Here's your daily update link for {name}: {url} Update your menu, specials, photos and more. Expires tonight." Sends via Twilio from the gateway number. If SMS is not configured, the API answers 200 with `success:false` and the screen shows a warning and still shows the link so you can send it by hand. On success it reloads Today's links. | `POST /api/update/send-sms` body `{entity_slug,biz_name,phone}` (`update-link.js:141`) | `update_links` (insert, with `send_phone`) | Yes: SMS (Twilio) to the phone entered, containing a live edit link | Not tested live (real SMS) |
| Generated link: URL (opens in new tab) | Opens the link. | none (browser opens it) | none | No | Not tested |
| Generated link: Copy / "Copied" | Copies the URL; warns if the browser blocks it. | none | none | No | Not tested |
| Today's links: Search box, column headers (default Generated, newest first), pager | Filter, sort, page the table. Table is hidden when the list is empty (shows "Nothing today"). | none | none | No | Works |
| Today's links: Link "Open" (per row) | Opens that link. | none | none | No | Not tested |
| Error panel Retry (for Today's links) | Reloads. | `GET /api/update/today` | none | No | Works |

- **Connects to elsewhere:** the link opens a public mobile editor served by gcr-api-clean (`routes/update-link.js` `/:token/...`, validated by token and optional passcode) that writes to the same menu and specials tables as Menu Builder. The link base URL comes from `platformConfig.linksBase()`. Link data uses the `update_links` table.
- **Hard-coded values:** link expiry 30 hours (API); SMS body text (API); `link_type` default `full`; placeholder phone "+1 251 555 0100"; the page text "Owner's mobile".
- **Gaps / missing:** the entity list carries no phone number, so the phone must be typed every time. The passcode route (`PUT /api/update/links/:token/passcode`) and per-link status (`GET /api/update/status/:slug`) exist but have no control. No resend, revoke or delete of a link. No send log. `link_type` cannot be chosen. The Used column only records the first write through the link. The text claims "Expires tonight" but the real expiry is 30 hours after creation. Phone numbers are not validated or normalised in the browser. No consent or opt-out check before sending.

## 13. Menu Editors Hub

- **Route:** `/menu/editors-hub` (id `menu-editors-hub`, `menu/MenuEditorsHub.jsx`).
- **Purpose:** lists every business with a link into the standalone PIN-protected menu editor and a "Check" that confirms the editor can load data.
- **Data shown:** stats (Businesses count; Checked this session with "N loaded successfully"); table (thumb, Business with slug, Type, City, Editor result badge). The editor link is `{publicSiteUrl}/menu-editor?slug={slug}`. A notice explains that the PIN is the `menu_pin` column on the entity, set on the Entity Editor's Info tab.
- **Endpoints:** `GET /api/admin/gcr/entities` (`admin.js:188`, table `entity`); Check calls `GET /api/menu-editor/:slug/data` with the admin token (`menu-editor.js:218`; tables as in Menu Builder).
- **Live status:** works. Check is GET only and works. The Open editor button is hidden on live, because the notice "Set VITE_PUBLIC_SITE_URL to generate direct editor links" shows (the site URL is not configured on the deploy).

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh (header) | Reloads the business list. | `GET /api/admin/gcr/entities` | none | No | Works |
| Search businesses box, column headers (default Business A to Z), pager | Filter, sort, page. | none | none | No | Works |
| Check (row) | Loads the editor's data for that business and shows the section count (green) or the error (red); toasts the result. | `GET /api/menu-editor/:slug/data` | none | No | Works |
| Open editor (row link, only when the site URL is set) | Opens the standalone editor in a new tab. | none (browser opens the public site) | none | No | Not available on live (no URL) |
| Error panel Retry | Reloads the list. | `GET /api/admin/gcr/entities` | none | No | Works |
| Stat tiles | Display only. | none | none | No | Works |

- **Connects to elsewhere:** the standalone editor on the public site (`/menu-editor`, PIN login at `POST /api/menu-editor/:slug/auth`); the Entity Editor Info tab for the PIN; the same menu data as Menu Builder. Note: the link this hub builds (`/menu-editor?slug=`) is different from the link Daily SMS Links gives owners (`{linksBase}/{slug}/edit?token=...` from the API).
- **Hard-coded values:** link pattern `/menu-editor?slug={slug}`; `publicSiteUrl` setting; text about `menu_pin`.
- **Gaps / missing:** does not show whether a business has a PIN set (the intro says it shows "PIN status", but the entity list does not carry `menu_pin`, so it cannot); Check does not test the PIN login path, only the admin bypass; no way to set or reset a PIN from here. The Check section count reads `menu_sections` only. Open editor missing on live.

---

## Cross-cutting findings for this group

1. NEXT GENT is entirely down on live (403 on three screens, 401 on one) because the proxy drops cookies and the Authorization header. Needs a Paperclip-side service credential (or a forwarded signed identity) in `api/paperclip.js`. The sign-in form only appears for 401, not 403.
2. Menu & QR depends on `VITE_PUBLIC_SITE_URL` for link columns (QR Menus, Menu Editors Hub). Not set on the live deploy, so those columns are empty. The source default would work, which means the live bundle or env differs from this source.
3. Referral Partners create returns 500 after inserting the partner (`routes/qr.js:482`, `.catch` on a query builder). Needs a fix in gcr-api-clean, not in the dashboard.
4. Overview "Pending claims" ignores claim status `new` (2 real claims on live).
5. Menu Builder on the live bundle reads a cached public endpoint, so saves seem to fail for up to 2 minutes. Current source uses the uncached menu-editor endpoint.
6. Only Daily SMS Links sends anything outward (SMS through Twilio). No control in these 13 screens sends email.
7. No source file was edited and no live API was called while producing this map.
