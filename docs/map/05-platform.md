# 05 - Platform (sidebar group "Platform", 15 sections)

Source: `src/modules/registry.js` (group key `platform`, label "Platform"), screens in `src/modules/platform/`, paths in `src/api/endpoints.js`, API in `/home/user/gcr-api-clean/routes/*.js` (`server.js` mounts cited). Live status from `/tmp/claude-0/s/232396010314/scratchpad/live/plat/` (`report.md`, `dump.json`, `mob.out`, test scripts). Handler references are `file:line` inside gcr-api-clean/routes.

Sidebar order is definition order in registry.js: Business logins, Text the Dashboard, Intake (defined first, registry.js ~206-233), then Ghost boxes, Businesses, Leads, Bookings, Sales Pages, AR Hunts, Integrations, People, Users, Data, API Keys, Settings. `Signups.jsx` lives in the platform folder but is registered under the Directory group (`/directory/signups`), so it is NOT one of the 15.

## Status key (Status column)

- **Verified live** = a human-like script on the live dashboard exercised it and the result matched. Test rows were named `ZZ-CLAUDE...` and removed (report: leftovers none, checked on Data/Trip groups, Intake, AR Hunts, Leads, People, Businesses).
- **Loads OK** = page loaded read-only, 0 console errors, 0 4xx/5xx (all 15 pages, report.md).
- **Opened only** = modal/form opened and cancelled, nothing sent.
- **Not run (outward)** = deliberately not pressed live because it emails, texts, POSTs to a third party, calls a paid model, or grants admin rights. Code path read, not live-proven.
- **Not run (write)** = writes a row and was not exercised.
- **Defect** = confirmed problem (see Gaps in that section).

Live caveat: the live build is not identical to the checked-in source. dump.json shows older copy on a few pages (Intake lacks the "rejected" filter button; AR Hunts and Users carry older banner text). Where the report and source disagree it is called out.

Cross-cutting facts for every page below:

- Every call goes through `src/api/client.js` to `/api/admin/...` (or `/api/ar-hunts`, `/api/dashboard-sms`) with the admin token; no Supabase key in the browser.
- On load the shell fires `GET /api/admin/gcr/entities` (EntityProvider, handler admin.js:188, table `entity`) and `GET /api/admin/gcr/claims?limit=1` (auth probe). Both are duplicated on many pages (report: "Duplicated GETs on load"). The claims "limit" is ignored by the handler (admin.js:2243 returns the whole `business_claims` table).
- Shared **EntityPicker** control (used by Business logins, Businesses, Bookings): search box (150 ms debounce, matches name/slug/city, shows first 50), option buttons, selected-chip button (reopens search), "x" clear button. Selection is remembered in localStorage key `cc_admin_entity` (shared across screens). No write, no API beyond the entity list.
- Shared **DataTable** controls (search box, sortable column headers, Previous/Next pager) are client-side unless stated; they write nothing.
- 390 px and 768 px: burger drawer reaches all 11 groups, no horizontal scroll on any of the 15 pages (mob.out). Users tab shows 2 wide elements at 390 px (cosmetic).

---

## 1. Business logins

- **Route:** `/platform/business-logins` (id `platform-business-logins`, `BusinessLogins.jsx`). Accepts `?slug=<business>` deep link.
- **Purpose:** Pick a business, mint a one-time dashboard link (14 days), and optionally email and/or text it, or copy it to deliver by hand.

**Data shown**

| Item | Fields | API | Handler | Table |
| --- | --- | --- | --- | --- |
| Coverage tiles | active_businesses, with_login, invite_pending, no_login_yet, reachable.email / phone_only / neither | `GET /api/admin/business-invites/coverage` | admin-invites.js:57 | `entity` (is_active), `entity_owners`, `business_invites` |
| Business list | name, slug, city | `GET /api/admin/gcr/entities` | admin.js:188 | `entity` |
| Contact prefill | entity.email, entity.phone, name | `GET /api/admin/gcr/entities/:slug` | admin.js:254 | `entity` |
| Links issued | status, email, created_at, accepted_at | `GET /api/admin/business-invites?slug=` | admin-invites.js:89 | `business_invites` (token never returned) |

**Controls**

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business picker (EntityPicker) | Choose which business to hand a login to; loads contact details and past invites | GET entities, GET entity detail, GET business-invites?slug | - | No | Loads OK; picker search/select Verified live (b2/b3 scripts) |
| Email field | Editable address, prefilled from the listing; used for email send and as the account login | (sent in POST body) | - | No | Verified live (renders) |
| Mobile field | Editable phone, prefilled from listing | (sent in POST body) | - | No | Verified live (renders) |
| Create link | Issues a one-time link and shows it; sends nothing | `POST /api/admin/business-invites` {slug, channel:"none", email?, phone?, force?} (admin-invites.js:100) | `business_invites` (new pending row; older pending rows for the slug set to `revoked`) | No | Not run (write) - would revoke any live pending link |
| Email it | Same, then emails the link to the Email field (browser confirm first). Disabled if Email empty | POST ... channel "email" | `business_invites`; email log via utils/email | YES - email to the business | Not run (outward) |
| Text it | Same, then texts the link to the Mobile field (confirm first). Disabled if Mobile empty | POST ... channel "sms" | `business_invites`; SMS via `utils/sms` | YES - SMS to the business | Not run (outward) |
| Email + text | Both deliveries (confirm first). Disabled unless both fields filled | POST ... channel "both" | `business_invites` | YES - email and SMS | Not run (outward) |
| Copy (on result) | Copies the one-time URL to the clipboard | none | - | No | Not run |
| Link field (read-only) | Selectable URL, selects all on focus | none | - | No | Not run |
| "Press a button again to confirm" notice | If the business already has an owner (409 already_owned) the next press resends with `force:true` | POST again with force | `business_invites` | Per button chosen | Not run |
| Coverage tiles | Read-only counts | GET coverage | - | No | Verified live: 1000 active, 0 have a login, 0 pending, 145 email, 588 phone only, 267 none |

**Connections:** Businesses and Sales Pages "Invite owner" are the older route (`/invite-business`) to the same `business_invites` table; Users > Owner logins links here; coverage numbers are shared with Users.

**Hard-coded:** invite lifetime 14 days (`lib/businessInvite.js`); channel list none/email/sms/both; email subject "Your <name> dashboard is ready"; sender/transport inside `utils/email` and `utils/sms`.

**Gaps:** no "revoke" or "resend" button per past invite; history list shows `i.email` only (phone-only businesses show the synthetic slug login address); coverage "with_login" counts any `entity_owners` row; the 1000 figure looks capped (admin-invites uses `pageAll`, so probably real, but active count equals the PostgREST page size - worth a check).

---

## 2. Text the Dashboard

- **Route:** `/platform/text` (`TextTheDashboard.jsx`).
- **Purpose:** Ask the platform a question by SMS (or test in the browser) and get an answer composed from live data; manage which phone numbers may text in; read the question log.

**Data shown**

| Item | Fields | API | Handler | Table |
| --- | --- | --- | --- | --- |
| Answer | answer, tools_used, duration_ms | `POST /api/dashboard-sms/ask` | dashboard-sms.js:362 | reads many tables via tool queries; writes log |
| Allowlist | phone, label, is_active, last_used_at | `GET /api/dashboard-sms/allowlist` | dashboard-sms.js:376 | `dashboard_sms_allowlist` |
| Log + config | created_at, from_phone, question, answer, allowed, error; tools list; configured.brevo/model | `GET /api/dashboard-sms/log?limit=50` | dashboard-sms.js:409 | `dashboard_sms_log` |

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| 6 example chips | Fill the question box with a canned question | none | - | No | Loads OK |
| Question box | Free text question | none | - | No | Loads OK |
| Ask | Runs the question through the model + read tools and shows the answer (no SMS sent) | `POST /api/dashboard-sms/ask` {question} | (answer() may insert `dashboard_sms_log`, dashboard-sms.js:330-352) | YES - calls Anthropic API (paid). Not an SMS | Not run (outward). Live shows ANTHROPIC_API_KEY "Not set" on API, so it would fail today |
| Phone input + Label input + Add | Adds a number to the allowlist (normalised to +1...) | `POST /api/dashboard-sms/allowlist` {phone,label} (dashboard-sms.js:383) | `dashboard_sms_allowlist` | No (but authorises inbound texts) | Not run (write) |
| Row: Disable / Enable | Flips is_active | `PATCH /api/dashboard-sms/allowlist/:id` {is_active} (:392) | `dashboard_sms_allowlist` | No | Not run (write) |
| Row: Remove (confirm modal) | Deletes the number | `DELETE /api/dashboard-sms/allowlist/:id` (:403) | `dashboard_sms_allowlist` | No | Not run (write) |
| Log: Refresh | Re-reads the log | GET log | - | No | Loads OK |
| Log search + pager | Client-side filter on "Asked" | none | - | No | Loads OK |
| Allowlist pager (10/page), log pager (15/page) | Paging | none | - | No | Loads OK |

Inbound (not on this screen): `POST /api/dashboard-sms/inbound` (dashboard-sms.js:310) replies by SMS through `lib/smsProvider` (BLU phone relay).

**Connections:** Intake example question reads the intake queue; allowlist is the only authentication for inbound texts.

**Hard-coded:** example questions (including a named business, "Caribe Marina"); reply cap 300 chars; log limit 50; "tools" list comes from the API.

**Gaps:** banner says replies need `BREVO_API_KEY` and shows "Not fully configured" when it is unset, but the API now sends replies through the phone relay (Brevo sender is `sendSmsBrevoUnused`), so the warning is stale; live provider-status shows Brevo set while Anthropic is not. No way to edit an allowlist label after adding. Inbound webhook has no screen to prove it works.

---

## 3. Intake

- **Route:** `/platform/intake` (`Intake.jsx`).
- **Purpose:** Work the queue of businesses that submitted their links, and manage the webhook destinations that announce new submissions, with a delivery log.

**Data shown**

| Item | Fields | API | Handler | Table |
| --- | --- | --- | --- | --- |
| Queue + counts | business_name, entity_slug, links[kind,url], contact_name/email/phone, created_at, status; counts per status | `GET /api/admin/intake?status=all` | intake.js:169 (mounted server.js:408) | `intake_requests`, `intake_request_links` (limit 500) |
| Destinations | label, url, event, is_active (never the secret) | `GET /api/admin/intake/webhooks/endpoints` | intake.js:225 | `webhook_endpoints` |
| Deliveries | created_at, event, target_url, status, response_code, duration_ms, error; failed_recently | `GET /api/admin/intake/webhooks/deliveries?limit=50` | intake.js:265 | `webhook_deliveries` |

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Status buttons: new / in progress / done / rejected / all | Client-side filter of the already-loaded queue | none (page always loads `status=all`) | - | No | Loads OK. Live build shows only new/in progress/done/all (no "rejected") - older bundle |
| Refresh (header) | Reloads the queue | GET intake | - | No | Loads OK |
| Stat tiles (new, in progress, done, rejected, Failed deliveries) | Counts; failed = non-delivered among last 50 | GET intake, GET deliveries | - | No | Loads OK (all 0 live) |
| "Nothing is listening yet" notice | Shows when zero destinations | - | - | No | Verified live (shown) |
| Queue search + sortable headers + pager (25) | Client-side | none | - | No | Loads OK (queue empty live) |
| Row: business slug link | Opens `/directory/profile/<slug>` | none | - | No | Not run (no rows) |
| Row: link chips | Open the submitted URL in a new tab | none | - | No | Not run (no rows) |
| Row: Open profile | Navigates to the business profile | none | - | No | Not run |
| Row: Done | Marks the request done | `PATCH /api/admin/intake/:id` {status:"done"} (intake.js:202) | `intake_requests` (status, handled_at) | YES - fires `intake.done` to every active matching webhook destination | Not run (no rows live) |
| Add destination (card button) | Opens modal with blank form (event default `intake.created`, active on) | none | - | No | Verified live |
| Destination modal fields: Name, URL (required), Event (required), Signing secret, Active | Define a webhook target | see Save | - | No | Verified live |
| Modal: Add / Save | Creates or updates the destination | `POST .../webhooks/endpoints` (intake.js:233) or `PATCH .../endpoints/:id` (:243) | `webhook_endpoints` | No (until an event fires) | Verified live: create 201, edit 200, then removed |
| Modal: Remove (native `window.confirm`) | Deletes the destination | `DELETE .../endpoints/:id` (intake.js:256) | `webhook_endpoints` | No | Verified live: 200, verified gone |
| Row: Test | Sends a test ping to destinations listening for that event | `POST .../endpoints/:id/test` (intake.js:279) | `webhook_deliveries` (one row per target) | YES - HTTP POST to the destination URL(s) (`test.ping` if event is `*`) | Not run (outward) |
| Row: Edit | Opens the modal prefilled | none | - | No | Verified live |
| Deliveries table + pager (15) | Read-only | GET deliveries | - | No | Loads OK (empty) |

**Connections:** Open profile links into Directory > Profile; deliveries fan out to Zapier/Make/Slack etc.; also emits `intake.created` to business automations (public `POST /api/intake`, intake.js:119, not a screen control). Text the Dashboard can answer "what's waiting in the intake queue".

**Hard-coded:** STATUSES list; event help text (`intake.created`, `intake.done`, `intake.rejected`, `*`); default event; queue limit 500; delivery fetch limit 50.

**Gaps / defects:**
- Live defect: Active toggle OFF at create is ignored (destination always starts on). Current source of `routes/intake.js:233` passes `is_active` when boolean, so this may already be fixed in the repo but not on the live deploy - recheck after next deploy.
- Live defect: Edit PATCH body contained `secret:""` which could wipe a stored secret. Source now has `omitWhenEmpty` on the secret field (`SchemaForm.jsx:173`), again newer than the live bundle.
- Remove uses native `window.confirm`, inconsistent with other pages' modal confirm.
- "Test" fires every active destination matching the event, not only the clicked row (`notify()` fans out); the toast reports `delivered/endpoints` for all.
- No UI to set status "in progress" or "rejected" on a row (only Done); no reopen.

---

## 4. Ghost boxes

- **Route:** `/platform/ghost` (`GhostBoxes.jsx`). Read-only.
- **Purpose:** Fleet view of every Ghost box: release, online, health, last seen, and the shape of what each was asked.

**Data shown**

| Item | Fields | API | Handler | Table |
| --- | --- | --- | --- | --- |
| Tiles | boxes, online, businesses, unhealthy, releases[version,boxes] | `GET /api/admin/ghost/summary` | admin-ghost.js:96 (server.js:356) | `ghost_nodes` |
| Boxes table | business_name, name, version, online/revoked/core health, last_seen_at, token_hint | `GET /api/admin/ghost/nodes` | admin-ghost.js:77 | `ghost_nodes` + `entity` (names) |
| Activity | created_at, method, path, status, response_status | `GET /api/admin/ghost/nodes/:id/requests` | admin-ghost.js:124 | `ghost_node_requests` |

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads summary and boxes | GET summary, GET nodes | - | No | Verified live (table empty: 0 boxes) |
| Search box | Client-side filter over boxes | none | - | No | Verified live (ghost search script) |
| Sortable headers (default Last seen desc) | Client sort | none | - | No | Loads OK |
| Row click | Opens the Activity card for that box | GET nodes/:id/requests | - | No | Not run (no boxes) |
| Activity: Close | Closes the card | none | - | No | Not run |
| Notice "not set up" | Appears on HTTP 501 (table missing) | - | - | No | Not shown live (table exists) |

**Connections:** boxes are enrolled by the business from its own dashboard (My Ghost > Enrol a box); operators act as a business via impersonation, not here.

**Hard-coded:** online window 3 minutes (API `ONLINE_WINDOW_MS`); empty-state text; activity limit 50 (API default).

**Gaps:** read-only by design (no revoke, no force-update, no release push); live fleet is empty so activity view, health badges and release tile are unproven; `GET /api/admin/ghost/` (admin-ghost.js:50) exists but unused by the screen.

---

## 5. Businesses

- **Route:** `/platform/businesses` (`Businesses.jsx`).
- **Purpose:** List legacy CyberCheck business accounts; look up and change who owns a listing; send an owner invite.

**Data shown**

| Item | Fields | API | Handler | Table |
| --- | --- | --- | --- | --- |
| Accounts table + 2 tiles | name, subdomain, type, installed_apps count | `GET /api/admin/businesses` | admin.js:4273 | `businesses` (legacy); `site_apps` only with `include_apps=true`, which this page does NOT send |
| Owners of a listing | role, user email/phone/contact_email | `GET /api/admin/link-user?entity_slug=` | admin.js:3238 | `entity_owners`, `users`, `entity`, Supabase Auth admin API |

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload accounts | GET businesses | - | No | Verified live: 626 accounts |
| Listing picker (EntityPicker) | Choose a listing to see/change owners | GET link-user?entity_slug= | - | No | Verified live (picker, owner-list request) |
| Invite an owner (card button; disabled until a listing is picked) | Opens invite modal | none | - | No | Opened only (Verified live, Esc closes) |
| Invite modal: Owner email (required), "Email the link now" toggle (default on), Create invite / Cancel | Creates a claim link; emails it if toggle on | `POST /api/admin/invite-business` {entity_slug,email,send} (admin.js:3005) | `business_invites` (via lib/businessInvite). Does not revoke older pending links | YES if toggle on - email via utils/email | Not run (outward) |
| Result modal: Copy link | Copies claim URL | none | - | No | Not run |
| Result modal: Text it (`sms:` link) | Hands the link to the operator's own SMS app | none (browser link) | - | Via the operator's device, not the platform | Not run |
| Result modal: Email it (`mailto:`) | Hands to operator's mail app | none | - | Via the operator's device | Not run |
| Owner row: Remove (confirm modal) | Unlinks that user from the listing | `DELETE /api/admin/link-user` {user_email, entity_slug} (admin.js:3277) | `entity_owners` (delete); `users.entity_id/entity_slug` cleared if no links remain | No | Not run (write) |
| Link a user -> User email (required), Role select (owner/manager/staff), Link user / Cancel | Links an existing user to the listing | `POST /api/admin/link-user` {user_email, role, entity_slug} (admin.js:2915) | `entity_owners` (upsert), `users` | No | Opened only (form seen, cancelled) |
| Accounts search, sort, pager | Client-side | none | - | No | Verified live (search, sort, next page) |

**Connections:** banner links to Directory > Businesses and Business logins (the supported route). Same `business_invites` table as Business logins and Sales Pages.

**Hard-coded:** roles list; fallback expiry text "14 days"; SMS/mail body text built in the browser.

**Gaps:** "With apps installed" tile is always 0 because the list is fetched without `include_apps=true`; Accounts list is the legacy `businesses` table (626), not the 1000 directory entities; Link a user needs an existing `users` row with an auth id (404/400 otherwise); POST/DELETE link-user are not audited on this screen; no edit of an existing role.

---

## 6. Leads

- **Route:** `/platform/leads` (`Leads.jsx` via `CrudSection`, create and delete off).
- **Purpose:** Sales pipeline for prospective businesses; edit status, plan, notes.

**Data shown:** business_name (+category), name, email, phone, status, plan, source, created_at. `GET /api/admin/sales-leads` (admin.js:2351), table `leads`.

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | GET sales-leads | - | No | Verified live (1 lead) |
| Search, sort, pager | Client-side | none | - | No | Verified live (empty search checked) |
| Row: Edit | Opens modal | none | - | No | Verified live (modal opened/cancelled) |
| Modal: Status select (new, contacted, demo, proposal, won, lost) | Set pipeline stage | on Save | - | No | Verified live (renders) |
| Modal: Plan (text) | Plan name | on Save | - | No | Verified live (renders) |
| Modal: Notes (textarea) | Free notes | on Save | - | No | Verified live (renders) |
| Modal: Save / Cancel | Saves | `PATCH /api/admin/sales-leads/:id` (admin.js:2365) | `leads` (body written straight to the table, plus `updated_at`) | No | Report lists Leads among pages checked for leftovers; Save HTTP result not recorded - treat as Not confirmed |

No Add and no Delete by design.

**Connections:** `leads` is also what the public sign-up form fills; `/api/admin/business-leads` (admin-settings.js:156, same table) is used by Trip Swipe.

**Hard-coded:** LEAD_STATUSES; status badge colours.

**Gaps:** PATCH accepts any column in the body (no allow-list) - the form only sends status/plan/notes so it is safe today; no assignee/follow-up column; only one test lead ("Test User") live.

---

## 7. Bookings

- **Route:** `/platform/bookings` (`Bookings.jsx`). Read-only.
- **Purpose:** For one business, show availability across a date range and bookings of its rental/service resources. Not a cross-business ledger (page says so).

**Data shown**

| Item | Fields | API | Handler | Table |
| --- | --- | --- | --- | --- |
| Availability | available_date, available_slots, booked_slots, blocked, special_pricing | `GET /api/bookings/:slug/date-range?start_date&end_date` (no auth header) | bookings.js:64 | `entity_availability` |
| Resource list | capabilities.resources[slug,name,resource_type] | `GET /api/admin/platform/listing/:slug` | admin-platform.js:1825 | `entity` + capability tables |
| Rental bookings | guest, dates, guests, total, status | `GET /api/rentals/:slug/bookings` (per resource, max 25 + the business slug) | rentals.js:228 | `bookable_resources`, `booking_events` |
| Service bookings | same | `GET /api/services/:slug/bookings` | services.js:211 | `bookable_resources`, `booking_events` |

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business picker | Choose business (remembered across screens) | GET entities | - | No | Verified live (bookings-sel) |
| From / To date inputs | Change range (default today to +30 days) | re-calls date-range | - | No | Loads OK |
| Refresh (header, once a business is picked) | Reload both queries | as above | - | No | Verified live |
| 5 stat tiles | Computed in the browser | - | - | No | Verified live |
| Availability table: search, sort, pager | Client-side | none | - | No | Verified live |
| Resource bookings table: search, sort, pager | Client-side | none | - | No | Verified live |

**Connections:** the page notes the three parallel booking models; the real ledger is `GET /api/admin/platform/bookings` (admin-platform.js:146, used by Booking Platform > Bookings) and is not used here.

**Hard-coded:** 30-day default range; 25-resource cap; warning text naming the three tables; bad per-resource errors are silently swallowed.

**Gaps:** warning banner says the admin cannot read the booking engine, but `admin-platform.js` now serves `/api/admin/platform/bookings` to admins - the banner is out of date and this screen duplicates a weaker view; the date-range call is unauthenticated; no write or edit (PATCH exists on rentals/services but is not used).

---

## 8. Sales Pages

- **Route:** `/platform/sales-pages` (`SalesPages.jsx`).
- **Purpose:** Per-listing public and claim links, copy-link, and owner invitation.

**Data shown:** thumbnail, name, slug, city (from `GET /api/admin/gcr/entities`, admin.js:188, table `entity`). Links are built in the browser as `<publicSiteUrl>/claim?slug=` and `<publicSiteUrl>/<slug>`; no API call for them.

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload entity list | GET entities | - | No | Loads OK |
| Search, sort, pager | Client-side | none | - | No | Verified live (search "golf") |
| Row: Public link | Opens public listing in new tab | none | - | No | Defect live: shows "Configure the public site URL" (config not set) |
| Row: Claim link | Opens claim page in new tab | none | - | No | Same |
| Row: Copy claim link | Copies claim URL | none | - | No | Same |
| Row: Invite owner | Opens invite modal | none | - | No | Opened only (Verified live) |
| Modal: Owner email (required), Send invitation / Cancel | Creates invite AND emails it | `POST /api/admin/invite-business` {entity_slug,email} (admin.js:3005; `send` not passed so email goes out) | `business_invites` | YES - email to that address | Not run (outward) |
| Result modal: read-only link, Copy link | Shows and copies the claim URL | none | - | No | Not run |

**Connections:** same invite route as Businesses; Business logins is the richer replacement.

**Hard-coded:** `config.publicSiteUrl` (default in `config/env.js:86` is the production site hostname; overridden by `VITE_PUBLIC_SITE_URL` / `window.__ADMIN_CONFIG__`); path shapes `/claim?slug=` and `/<slug>`.

**Gaps:** live Settings shows Public site URL "not set", so all three link controls are dead in the live dashboard; "Send invitation" always emails (no skip-email option unlike Businesses); title says "Send invitation" but it also creates a login link - and does not revoke earlier pending invites.

---

## 9. AR Hunts

- **Route:** `/platform/ar-hunts` (`ArHunts.jsx` via `CrudSection`).
- **Purpose:** Create and manage location-based AR scavenger hunts; view who captured each.

**Data shown:** thumbnail (brand_image), brandName/hint, reward, points, captures / maxCaptures, active. `GET /api/ar-hunts` (ar-hunts.js:68, table `ar_hunts`). Captures: `GET /api/ar-hunts/:id/captures` (ar-hunts.js:306, table `ar_hunt_captures`: captured_at, user_id, reward_code, distance_meters, redeemed_at).

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | GET ar-hunts | - | No | Verified live (list empty) |
| Add hunt (header and empty state) | Opens create modal | none | - | No | Verified live |
| Modal fields: Brand/name*, Hint, Image URL, Difficulty (easy/medium/hard, default medium), Latitude*, Longitude*, Reward, Points (default 100), Max captures, Starts, Ends, Active | Define the hunt | on Add | - | No | Verified live (create script filled name, lat, lng) |
| Modal: Add / Save / Cancel | Create or update | `POST /api/ar-hunts` (ar-hunts.js:79) / `PATCH /api/ar-hunts/:id` (:110) | `ar_hunts` | No | Verified live: create, edit (reward), delete round trip; test row removed |
| Row: Captures | Opens captures modal | GET captures | - | No | Verified live (opened on test hunt) |
| Row: Edit | Opens modal prefilled | none | - | No | Verified live |
| Row: Delete (confirm modal) | Deletes hunt | `DELETE /api/ar-hunts/:id` (ar-hunts.js:144) | `ar_hunts` | No | Verified live; confirmed gone |
| Search, sort, pager | Client-side | none | - | No | Loads OK |

**Connections:** `POST /api/ar-hunts/redeem` (endpoints.js `arHunts.redeem`, ar-hunts.js:271) exists in endpoints but no button here.

**Hard-coded:** capture radius 35 m fixed in API (`captureRadiusMeters` validated but not stored, no column); points default 100; difficulty list.

**Gaps:** Active toggle is ignored on create (API forces `active:true`, ar-hunts.js:99) and the form says so; live bundle still carries an older banner saying creation fails (column missing) - the round trip worked in the test, so that banner is stale; coordinates are typed numbers (no map picker); GET returns every hunt, no pagination; no redeem UI.

---

## 10. Integrations

- **Route:** `/platform/integrations` (`Integrations.jsx`).
- **Purpose:** Show which businesses have connected an outside platform, and probe which integration routers the API serves. Never shows credentials.

**Data shown**

| Item | Fields | API | Handler | Table |
| --- | --- | --- | --- | --- |
| Connected businesses + per-provider tiles | provider, business, status, account, updated_at | `GET /api/admin/platform/integrations` | admin-platform.js:480 | `source_connections` + `entity` |
| Router status (8 rows) | available / not mounted / unreachable / error | probes below | various | none |

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Check availability | GETs 8 probe URLs and badges each | GET `/api/stripe/config`, `/api/square/status`, `/api/sms/qr-codes`, `/api/admin/ai-config`, `/api/admin/gcr/analytics`, `/api/qr/stats/summary`, `/api/admin/platform/summary`, `/api/admin/connections/status` | - | No third-party call by the dashboard (composio status handler composio.js:428 calls `composio.health()` server-side) | Verified live (probe run, requests/errors logged in b4 script) |
| Reload (Connected card) | Re-reads connections | GET platform/integrations | - | No | Verified live: 0 connections |
| Provider tiles | Read-only counts | - | - | No | Loads OK |
| Business link (row) | To `/directory/entity/<slug>` | none | - | No | Not run (no rows) |
| Booking Sources link | To `/booking/sources` | none | - | No | Not run |
| Table search | Client-side | none | - | No | Not run |

**Connections:** `source_connections` is the same table as Booking Platform > Connections; ApiKeys links here.

**Hard-coded:** the INTEGRATIONS list (8 names, purposes, probe paths); `VIA_EMAIL_PARSER = 24`; parse address `gcr-<slug>@parse.gulfcoastradar.com`; text naming Peek, FareHarbor, Rezdy, Bokun, Airbnb, VRBO, OpenTable, Toast.

**Gaps:** probe only proves a route is mounted (401/403 counts as "Available"), not that the provider key works; `/api/sms/qr-codes`, `/api/stripe/config` probes are public-site routes with no admin check; 24 is a typed number, not read from the parser; read-only (cannot connect or disconnect).

---

## 11. People

- **Route:** `/platform/people` (`People.jsx`). Read-only.
- **Purpose:** One merged list of everyone: admins/users, business accounts, customers, tourists, claimants.

**Data shown**

| Source | API | Handler | Table |
| --- | --- | --- | --- |
| Admins & users | `GET /api/admin/users` | admin.js:3303 (limit 200) | `users` |
| Business accounts | `GET /api/admin/businesses` | admin.js:4273 | `businesses` |
| Customers | `GET /api/admin/gcr/customers` | admin.js:3472 | `tourist_profiles` |
| Trip Swipe tourists | `GET /api/admin/tourists` | admin-tourists.js:29 | `tourist_profiles`, `tourist_saves`, `tourist_itineraries`, Auth users |
| Claimants | `GET /api/admin/gcr/claims` | admin.js:2243 | `business_claims` |
| Guest tiles | `GET /api/admin/guests/summary` | admin-consent.js:70 | `tourist_guest_usage`, `tourist_profiles`, `message_consent` |

Live: 643 total (1 admin/user, 626 business accounts, 7 customers, 7 tourists, 2 claimants); 16,287 guests, 6 SMS OK, 1 formal consent.

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload all 5 sources | the 5 GETs | - | No | Verified live |
| Kind select (Everyone / each source) | Filter table by kind | none | - | No | Verified live (Admins & users, Customers) |
| Search (name, email, phone, business) | Client-side | none | - | No | Verified live (cybercheck, Orange, golf) |
| Sort headers, pager | Client-side | none | - | No | Verified live |
| Business link in a row | To `/directory/entity/<slug>` | none | - | No | Loads OK |
| Stat tiles / "Sources that did not load" card | Counts; shows failed sources with path | - | - | No | Loads OK (none failed) |

**Connections:** drops customers whose id also appears as a tourist (dedupe on user_id/id).

**Hard-coded:** SOURCES array (5 sources, field mappings, tones); row "role" labels.

**Gaps:** `/admin/users` capped at 200 rows; tourists endpoint reads up to 1000 auth users; business accounts mapped `email/phone` fields that `businesses` rows do not return, so the 626 rows show dashes; no per-person detail, edit or delete; each source loaded twice on live (duplicate GETs for claims and businesses).

---

## 12. Users

- **Route:** `/platform/users` (`Users.jsx`), three tabs.
- **Purpose:** Owner login coverage, manage platform admins, and view the legacy `users` table.

**Data shown**

| Tab | Item | API | Handler | Table |
| --- | --- | --- | --- | --- |
| Owner logins | coverage tiles | `GET /api/admin/business-invites/coverage` | admin-invites.js:57 | `entity`, `entity_owners`, `business_invites` |
| Owner logins | pending claims count | `GET /api/admin/gcr/claims` | admin.js:2243 | `business_claims` |
| Platform admins | email, note, added | `GET /api/admin/platform-admins` | admin-platform-admins.js:37 (server.js:229) | `platform_admins` + Supabase Auth |
| Legacy users | email, name, role, business, created | `GET /api/admin/users` | admin.js:3303 | `users` (limit 200) |

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Tab bar: Owner logins / Platform admins / Legacy users table | Switch tab | tab loads | - | No | Verified live (all 3 opened) |
| Links (Business logins, Businesses list, Claims, Sign-ups, Platform > Businesses) | Navigate | none | - | No | Loads OK |
| Admins tab: Email (required), Note, Add admin | Confirm modal "Grant platform admin?" then grants full admin | `POST /api/admin/platform-admins` {email,note} (admin-platform-admins.js:47) | `platform_admins` (upsert) | No - sends nothing; but grants every admin route | Not run (write, security) |
| Admins row: Remove (confirm modal; disabled for yourself) | Revokes admin; API refuses the last admin | `DELETE /api/admin/platform-admins/:userId` (:61) | `platform_admins` | No | Not run (write, security) |
| Legacy tab: search, sort, pager | Client-side; read-only | GET users | - | No | Verified live |

**Connections:** the "no admin route" empty state appears if the API returns 404 on platform-admins (route is mounted in source, server.js:229).

**Hard-coded:** tab ids/labels; email regex; note slice 500 chars (API).

**Gaps:** no list of who owns which business (page sends you to Platform > Businesses one listing at a time); live dump text for this tab ("GET /api/admin/link-user ... returns a 500") is older than the source, so live may still be on an older bundle; admin add requires an existing Auth account; no audit view of admin changes; coverage "Claimed" is `entity_owners` presence.

---

## 13. Data

- **Route:** `/platform/data?list=<key>` (`Data.jsx`, `dataSchema.jsx`).
- **Purpose:** Generic editor over lists registered in `admin_data_resources` (live: Facts: Fact definitions, Fact sources; Visitors: Group members, Itineraries, Itinerary stops, Trip groups). Table, columns and form are all derived from the API.

**Data shown:** `GET /api/admin/data/resources` (admin-data.js:24, table `admin_data_resources`); rows + columns + total `GET /api/admin/data/:key?limit=25&offset&q&sort&dir` (admin-data.js:30, table = registry `table_name`, schema from `lib/businessTables.getSchema`).

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| List chips (grouped by group_label) | Switch the list; URL `?list=` | GET data/:key | - | No | Verified live (all 6 tabs) |
| Search (server-side, 300 ms) | Filters on the label column | GET with `q` | - | No | Verified live |
| Sort headers (server-side) | Order by column | GET with sort/dir | - | No | Verified live |
| Pager Previous/Next (25/page) | Offset paging | GET with offset | - | No | Verified live |
| Refresh | Reload | GET | - | No | Verified live |
| Add new (disabled if registry says can_create false) | Opens create form | none | - | No | Verified live |
| Row Edit / row click | Opens edit form with read-only facts (id, timestamps) | none | - | No | Verified live |
| Form fields (auto from column types: text, textarea, number, bool, select for enum, JSON, tags, date/time, UUID text) | Edit values | on Save | - | No | Verified live (Trip groups: name, description, creator_id, slug) |
| Form Add / Save / Cancel | Creates or updates | `POST /api/admin/data/:key` (admin-data.js:53) / `PATCH /api/admin/data/:key/:id` (:68) | the registered table (Trip groups tested) | No | Verified live: Trip groups create 201, edit 200 |
| Row Delete (only if can_delete; confirm modal) | Deletes row | `DELETE /api/admin/data/:key/:id` (admin-data.js:82) | registered table | No | Verified live: Trip groups delete 200, confirmed gone. Fact lists have no Delete (by registry) |
| "Heads up" note | Shows API note (Facts: "refresh within 15 minutes") | - | - | No | Loads OK |

**Connections:** Facts rows feed the facts engine and Chronicle; Visitors lists are Trip Swipe data.

**Hard-coded:** page size 25; ID shown as 8-char UUID; nothing names a table (by design).

**Gaps / defects:**
- Live defect: Trip groups `creator_id` is a bare UUID text box with no picker and no required marker; blank gives a 400 not-null error after submit.
- Fact lists cannot be deleted (registry `can_delete` false) - edit to switch off instead.
- Generic editing means a typo in a Fact definition or source changes live answers (no preview or undo).

---

## 14. API Keys

- **Route:** `/platform/api-keys` (`ApiKeys.jsx`). Read-only on purpose.
- **Purpose:** Show which provider API keys the API process has (never the keys).

**Data shown:** provider id, env var name, configured yes/no, last 4 characters (`GET /api/admin/provider-status`, admin-settings.js:118, reads `process.env`; no table). Live: 5 set, 8 not set, 13 total.

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | GET provider-status | - | No | Verified live |
| 3 tiles | Configured / Not set / Known | - | - | No | Verified live |
| Table search, sort (default configured first), pager | Client-side | none | - | No | Verified live |
| Links: AI Config, Integrations, Booking Platform > Connections | Navigate | none | - | No | Loads OK |

**Hard-coded:** the 13-provider list lives in the API (`PROVIDER_ENV`: anthropic, openai, groq, xai, stripe, square, smtp, brevo, twilio, resend, sendgrid, composio, google_places).

**Gaps:** cannot add or rotate a key (by design, change env var and redeploy); "Set" does not mean the key is valid; Anthropic shows Not set, which is why Text the Dashboard "Ask" cannot work; the last-4 fingerprint is shown (low sensitivity, but note it).

---

## 15. Settings

- **Route:** `/platform/settings` (`Settings.jsx`).
- **Purpose:** Dashboard (not API) configuration: session, theme, runtime config values, and which sections are partial.

**Data shown:** signed-in email and role (from auth context); config values from `config/env.js` (API base URL, public site URL, token key name, required role, app name, page size, timeout); section counts from `registry.js`. No table.

**Controls**

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Sign out | Ends the session and returns to login | none | local token | No | Verified live (sign-out/in OK per shell test) |
| Test the API connection | Times a call proving the token works; shows OK/Failed with ms | `GET /api/admin/provider-status` (`auth.verify`, admin-settings.js:118) | - | No | Verified live (settings test) |
| Switch to light/dark | Toggles theme, saved in the browser | none | localStorage | No | Verified live (persists across reload) |
| Config table | Read-only | none | - | No | Verified live: API base `https://gcr-api-clean.vercel.app`, public site "not set", role admin, page size 50, timeout 45000 ms |
| Sections card | Lists modules marked `partial` | none | - | No | Verified live: "99 sections across 12 groups", none partial |

**Hard-coded:** config setting list and env var names; instructions for `window.__ADMIN_CONFIG__`.

**Gaps:** nothing here is editable (config needs a rebuild or config.js); public site URL unset live, which disables Sales Pages links; shell: no group collapse, no command palette, deep link when signed out lands on `/` after login rather than the deep link (report).

---

## Group-level summary

- **Outward-sending controls (all unproven live, by design):** Business logins Email it / Text it / Email + text; Businesses Invite modal (when toggle on); Sales Pages Send invitation; Intake Done (fires webhooks) and Test; Text the Dashboard Ask (calls Anthropic). Also grants power: Users > Add admin.
- **Only writes proven live:** Data/Trip groups create-edit-delete, Intake destination create-edit-delete, AR hunt create-edit-delete. All test rows removed.
- **Top defects:** Intake Active toggle ignored at create and secret blanked on edit (live build; source appears fixed), Data creator_id UUID box, Sales Pages links dead (public URL unset), stale banners (Text the Dashboard "BREVO", Bookings "admin cannot read", AR/Users old text), Businesses "apps installed" always 0, duplicate GETs on load, Intake lacks status controls beyond Done.
- **Auth note:** `routes/admin.js` endpoints (`link-user`, `invite-business`, `sales-leads`, `users`, `businesses`, `gcr/*`) use that file's own local `authRequired` (ADMIN key or JWT), whereas the newer routers use `adminRequired`; worth confirming the local gate also checks admin role.
