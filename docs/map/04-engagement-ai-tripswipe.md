# Map 04 - Engagement, AI Tools, Trip Swipe

Covers sidebar groups **Engagement (7)**, **AI Tools (4)** and **Trip Swipe (19)** of the CyberCheck Admin dashboard.
Sources read: `src/modules/registry.js`, `src/api/endpoints.js`, `src/api/resources.js`, every JSX file under `src/modules/{engagement,ai,tripswipe}/`, and the handlers in `gcr-api-clean/routes/*.js` (read-only). No live APIs were called while writing this.

## How to read this

- **Handler** = `file:line` of the Express route in gcr-api-clean. `admin.js` is mounted at `/api/admin`; other mounts are given per section.
- **Status** values:
  - **Verified live** - exercised in the live test run (`live/trip/report.md`) and worked.
  - **Verified live, defect** - exercised live, works but with the defect named.
  - **Known broken / stub** - known from the owner or from reading the handler; does not do what the label says.
  - **Not live-tested** - the control was read in JSX and the handler was read, but it was not exercised in the live run. Treat as "should work per code", not as proven.
- **Sends outward?** = anything that leaves the system: SMS, email, calls to a third-party API. "No" means the control only reads or writes the database.
- Every table screen uses the shared `DataTable` (`src/ui/DataTable.jsx`). Its controls are the same everywhere and are listed once here, then referred to as **[table]**:
  - Search box (client-side filter, no API call), column-header click (sort, no API call), Previous / Next pager when rows exceed the page size (no API call).
- Screens built on `CrudSection` (`src/ui/CrudSection.jsx`) share these controls, referred to as **[crud]**:
  - **Refresh** (re-runs the list GET), **Add/Create button** (opens modal), row **Edit** (opens modal), row **Delete** (confirm dialog then DELETE), modal **Cancel** / **Create** or **Save changes** (POST or PUT), modal close X / Esc.
  - POST/PUT/DELETE on these screens write the table named for the section. None of them send anything outward.
- Auth: every dashboard call carries the admin token. Handlers use `authRequired` (admin.js) or `adminRequired`. Exceptions where the route has **no auth** are called out under Gaps.

## Anthropic key dependency (read this first)

`ANTHROPIC_API_KEY` is **not configured** on the API and the owner will not add one. Features that depend on it:

| Feature | Where | What happens without the key |
| --- | --- | --- |
| AI Data Organizer - "Organize with AI" | `POST /api/admin/ai-organize` (admin.js:1743), model `claude-opus-4-7` | Anthropic SDK call fails, API returns 500. Dead. |
| AI Data Organizer - "Parse into rows" | `POST /api/admin/gcr/parse-raw-data` (admin.js:4330), model `claude-opus-4-7` | Same: 500 "Parse failed". Dead. (Also feeds the Entity Editor "Raw Data Paste" tab in Directory.) |
| AI Settings - "Run a batch" photo analysis | `POST /api/admin/gcr/backfill-photo-analysis` (admin.js:1875) -> `lib/analyze-photo.js:25` returns `null` when no key | **Silent damage risk:** with no key every photo in the batch is stamped `ai_analyzed_at = now` with no description or tags (admin.js:1899-1901). It reports success ("processed" counts only real results, so it shows 0) but the photos are marked done and will never be retried. Do not press this button until a key exists. |
| Concierge Test / Trip Swipe concierge | `POST /api/tourist/ai-chat` (tourist.js:830) | Uses `XAI_API_KEY` if set, otherwise Anthropic. If neither is set it replies "AI concierge is being set up". So it works only if the xAI key is configured. Not confirmed which. |
| AI Config (Content group, `/content/ai-config`) | `ai_provider_config` (admin.js:3612) | The default provider in `utils/ai-provider.js:46` is `anthropic / claude-sonnet-4-6`; any task left on the default fails. Tasks can be pointed at another provider (OpenAI etc.) there. |

Features that do **not** need the key: AI Chat (stub, calls nothing), AI Index / RAG (stub, calls nothing), Photo repair (needs `GOOGLE_PLACES_API_KEY`), Rehost photos (plain download and upload).

---

# ENGAGEMENT (7)

## E1. Visitor Behaviour
- **Route:** `/engagement/behaviour` - `src/modules/engagement/Behaviour.jsx`
- **Purpose:** What visitors actually did across all businesses (views, clicks, swipes, saves) plus an honest panel of what is not tracked.
- **Data shown:**

| Field | API | Handler | DB table |
| --- | --- | --- | --- |
| Profile views, businesses viewed, views per day, top businesses | `GET /api/admin/analytics/platform?days=N` | `routes/admin-analytics.js:176` | `gcr_page_views`, `entity` |
| Outbound clicks, clicks by type, converted clicks | same | same | `tourist_click_events` |
| Reservation requests (conversions) | same | same | `conversions` |
| Swipes, right swipes, swipes by category | same | same | `tourist_swipe_events` |
| Saves, most saved, identified visitors | same | same | `tourist_saves` |
| Traffic panel (events, sessions, visitors, pages/session, dwell, referrers, UTM, devices, browsers, OS, searches, no-result searches) | same (`traffic` object) | same | `page_views`, `tourist_seen` |
| Coverage warning text | same (`coverage`) | same | n/a (static text from API) |
| "Which trackers are feeding data" | `GET /api/admin/analytics/health` | `admin-analytics.js:295` | row count and latest timestamp probed per table above |

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Window buttons 7d / 30d / 90d / 365d | Re-queries with that many days of history | `GET /api/admin/analytics/platform?days=` | none | No | Not live-tested |
| Refresh | Re-runs the platform query | same | none | No | Not live-tested |
| Business name link (Most viewed table) | Navigates to `/directory/profile/:slug` | none | none | No | Not live-tested |
| Table search / sort / pager (Most viewed businesses, 25 per page) | Filter and sort in browser | none | none | No | Not live-tested |
| Tracker list badges (rows / stalled / error) | Display only | `GET /api/admin/analytics/health` (loaded on open) | none | No | Not live-tested |

- **Connections:** Linked from Analytics notice; business names link to Directory > Business Profile.
- **Hard-coded:** windows `[7,30,90,365]`, default 30; "stalled" = last row older than 7 days (JSX).
- **Gaps:** Read-only. An empty window means unrecorded, not zero (the screen says so). Click tracking exists only on business profiles. Bots are only excluded "going forward".

## E2. Analytics
- **Route:** `/engagement/analytics` - `engagement/Analytics.jsx`
- **Purpose:** Raw counters: directory view roll-ups and platform Trip Swipe totals. Renders whatever scalars/arrays come back.
- **Data shown:**

| Field | API | Handler | DB table |
| --- | --- | --- | --- |
| today_visitors (= distinct businesses viewed today), today_views, month_views, top_entities (name, slug, views this month), today_conversions | `GET /api/admin/gcr/analytics` | `admin.js:1664` | `gcr_page_views`, `entity` |
| period_days, total_tourists, total_saves, total_swipes, total_itineraries (all created within the window) | `GET /api/admin/platform-analytics?days=N` | `admin.js:1713` | `tourist_profiles`, `tourist_saves`, `tourist_swipe_events`, `tourist_itineraries` |

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Range select (Last 7 / 14 / 30 / 90 days) | Changes `days` for the Platform card only | `GET /api/admin/platform-analytics?days=` | none | No | Not live-tested |
| Refresh (header) | Reloads both cards | both GETs above | none | No | Not live-tested |
| Reload (each card) | Reloads that card | the card's GET | none | No | Not live-tested |
| "Behaviour" link in info notice | Navigates to `/engagement/behaviour` | none | none | No | Not live-tested |
| "Raw nested values" disclosure | Expands JSON of nested objects | none | none | No | Not live-tested |
| Table search/sort/pager (appears only if rows > 12 / 25) | Browser-side | none | none | No | Not live-tested |

- **Hard-coded:** `today_conversions` is a literal `0` in the API ("no conversion tracking source wired up yet", admin.js:1700). `today_visitors` is not visitors; it is distinct businesses viewed.
- **Gaps:** The "Platform" card's `total_tourists` counts only tourists created inside the window, not all tourists. The GCR card has no date picker. This same `PayloadCard` renderer is reused by Swipe Analytics and AI Feedback.

## E3. Reviews
- **Route:** `/engagement/reviews` - `engagement/GcrReviews.jsx`
- **Purpose:** View and edit the reviews stored against one business at a time.
- **Data shown:** reviewer_name, source_system, rating, body, approved (Public), created_at. `GET /api/admin/gcr/entities/:slug/reviews` (`admin.js:2821`), table `entity_reviews`. The chosen business is remembered in browser storage key `cc_admin_entity`.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business picker (search box, option list, clear X) | Chooses which business to list. Lists first 50 matches of all entities | `GET` entity list (shared `useEntities`) | none | No | Not live-tested |
| Refresh | Reloads list | `GET .../entities/:slug/reviews` | none | No | Not live-tested |
| Add review (header and empty-state) | Opens create modal | none | none | No | Not live-tested |
| Modal fields: Reviewer (required), Reviewer email (optional), Rating 1-5 (required), Source (e.g. Google/Yelp), Title, Review text, Approved for public display (default on) | Form inputs | none | none | No | Not live-tested |
| Modal Create | Adds a review | `POST /api/admin/gcr/entities/:slug/reviews` (`admin.js:2827`) | `entity_reviews` | No | Not live-tested |
| Row Edit then Save changes | Updates a review | `PUT /api/admin/gcr/reviews/:id` (`admin.js:2835`) | `entity_reviews` | No | Not live-tested |
| Row Delete (confirm) | Deletes a review | `DELETE /api/admin/gcr/reviews/:id` (`admin.js:2841`) | `entity_reviews` | No | Not live-tested |
| Table search / sort / pager | Browser-side | none | none | No | Not live-tested |

- **Connections:** Menu & QR > Reviews (`/menu/reviews`) is a different screen about review requests; this one stores the reviews themselves. Public site reads approved rows via `/api/reviews/:slug`.
- **Hard-coded:** rating limited 1-5 in the form; `approved` defaults true; initial sort created_at descending.
- **Gaps:** No directory-wide list, so you cannot see unapproved reviews across all businesses. An unapproved-first moderation queue does not exist. Guest reports of reviews go to Trip Swipe > Moderation, not here.

## E4. Customers
- **Route:** `/engagement/customers` - `engagement/Customers.jsx`
- **Purpose:** Read-only list of Trip Swipe tourists labelled lead / customer / VIP.
- **Data shown:** name (phone as sub-line), status, destination, sms_opt_in, last_active, created_at. `GET /api/admin/gcr/customers` (`admin.js:3472`), table `tourist_profiles`. Status is derived: not `setup_complete` = lead; complete + `sms_opt_in` = vip; otherwise customer. Email is always null (tourist sign-in is phone based).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads list | `GET /api/admin/gcr/customers` | none | No | Not live-tested |
| Table search ("name or phone") / sort / pager | Browser-side | none | none | No | Not live-tested |

- **Connections:** Same people as Trip Swipe > Tourists, with less detail and no actions.
- **Gaps:** No edit, no delete, no export. The API returns every tourist profile unpaged. The `sms_opt_in` flag shown here is not the TCPA ledger (see E5).

## E5. Message Consent
- **Route:** `/engagement/message-consent` - `engagement/MessageConsent.jsx`
- **Purpose:** Read-only TCPA audit ledger of who has granted or revoked text consent.
- **Data shown:** phone_masked, status, scope, entity_slug ("universal (*)" when `*`), method, terms_version, recorded_at. Stat tiles Rows / Granted / Revoked. `GET /api/admin/message-consent?status=` (`routes/admin-consent.js:27`), table `message_consent`. Phones are masked by the API.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Status select: All statuses / Granted only / Revoked only | Filters the ledger (default All, because the API default of "granted" would hide revocations) | `GET /api/admin/message-consent?status=` | none | No | Not live-tested |
| Refresh | Reloads | same | none | No | Not live-tested |
| Table search ("phone, scope, method") / sort / pager | Browser-side | none | none | No | Not live-tested |

- **Connections:** SMS Blasts (T16) targets only phones with a granted row here. Tourists (T3) shows the count of granted rows. A backfill script from `sms_opt_in` exists on the API but is dry-run only and is not reachable from this screen.
- **Gaps:** No way to grant or revoke from the dashboard (read-only by design).

## E6. SMS / Messaging
- **Route:** `/engagement/messaging` - `engagement/Messaging.jsx`
- **Purpose:** Read the SMS threads between one business and its customers.
- **Data shown:** thread list (customer name or phone, channel badge, Inactive badge, last message, last message time) from `GET /api/messaging/conversations/:entity_slug` (`routes/messaging.js:102`, table `message_threads`); thread detail from `GET /api/messaging/conversations/:id/messages` (`messaging.js:131`, table `business_messages`).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business picker | Chooses the business, clears any open thread | none (entity list) | none | No | Not live-tested |
| Refresh (header) | Reloads threads | `GET /api/messaging/conversations/:slug` | none | No | Not live-tested |
| Click a thread row | Opens the message list for that thread | `GET /api/messaging/conversations/:id/messages` | none | No | Not live-tested |
| Back to threads | Returns to list | none | none | No | Not live-tested |
| "SMS Blasts" and "Text Sign-Up QR Codes" links in notice | Navigate | none | none | No | Not live-tested |

- **Connections:** Blasts and QR sign-ups live in Trip Swipe. The API also has `POST /api/messaging/messages` (`messaging.js:157`) which really sends an SMS through `utils/sendSms`, but **this screen has no reply box and never calls it**.
- **Gaps:** Read-only; cannot reply or start a thread from the dashboard. The `/messages` route sits on a path shaped like the `:entity_slug` route; both are admin-only. Per-business only, no inbox across businesses.

## E7. Social & Connections
- **Route:** `/engagement/social` - `engagement/Social.jsx`
- **Purpose:** Manage social post cards (Instagram/Facebook) that appear on the GCR home feed and business profiles.
- **Data shown:** thumb, caption, entity_slug, card_type, source link, Home feed Shown/Hidden, post_date. `GET /api/admin/social-posts?limit=500` (`admin.js:4158`), table `social_posts`.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Scrape post URLs (header) | Opens scrape modal | none | none | No | Not live-tested |
| Scrape modal: Attach to business picker (optional), Post URLs textarea (one per line or commas), Card type select (Post/Reel/Story), "Show on home feed" checkbox | Inputs | none | none | No | Not live-tested |
| Scrape modal: Scrape | For each URL asks Facebook/Instagram oEmbed for image/caption, saves a card | `POST /api/admin/social-posts/scrape` (`admin.js:4001`) | `social_posts` (upsert on post_url) | **Yes - server fetches graph.facebook.com / instagram.com / facebook.com oEmbed** (uses `FB_APP_ID`/`FB_APP_SECRET` if set). No message to people. | Not live-tested |
| Scrape modal: Close | Closes modal | none | none | No | Not live-tested |
| Refresh | Reloads list | `GET /api/admin/social-posts` | none | No | Verified live |
| Add post | Opens create modal | none | none | No | Verified live |
| Create modal fields: Business slug (required), Card type, Post URL, Image URL, Caption, Show on home feed, Show on business profile, Posted at | Inputs | none | none | No | Verified live, defect |
| Modal Create | Adds a post | `POST /api/admin/social-posts` (`admin.js:4120`) | `social_posts` | No | **Verified live, defect:** returns 400 "post_url or image_url required" because the form does not mark Post URL / Image URL as required; also accepts a slug that does not exist as a business |
| Row Edit then Save changes | Updates a post (Post URL locked after save) | `PUT /api/admin/social-posts/:id` (`admin.js:4175`) | `social_posts` | No | Verified live |
| Row Delete (confirm) | Deletes a post | `DELETE /api/admin/social-posts/:id` (`admin.js:4190`) | `social_posts` | No | Verified live |
| Table search / sort / pager | Browser-side | none | none | No | Verified live |

- **Connections:** Cards feed the public home feed (`GET /api/gcr/social-posts/feed`, `gcr.js:2631`). "Show on business profile" affects Directory profile pages.
- **Hard-coded:** list limit 500 (API default 50); card types Post/Reel/Story; scrape default `show_on_home` true.
- **Gaps:** Title says "& Connections" but no connection (account linking) UI exists on this screen; that is App Store > Connections. A new post has no "Active" toggle (API forces `is_active: true`). Scrape cannot attach a post to a business by name, only slug.

---

# AI TOOLS (4)

## A1. AI Chat
- **Route:** `/ai/chat` - `ai/AiChat.jsx`
- **Purpose:** Ask the GCR knowledge base a question. **In practice a stub.**
- **Data shown:** the transcript kept in browser memory only. API: `POST /api/admin/gcr/ask` (`admin.js:2902`). The handler validates `question` and returns the fixed string "RAG search not yet implemented. Contact admin to enable." with `sources: []`. It touches no table and calls no AI. (Also this route has **no auth check**.)

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Question input + Send (or Enter) | Posts the question; shows the answer as an error bubble when it is the placeholder text, and displays the "not built yet" warning | `POST /api/admin/gcr/ask` | none | No | **Known broken / stub** (always the placeholder reply) |
| Clear conversation (header, once messages exist) | Empties the on-screen transcript | none | none | No | Not live-tested |

- **Connections:** Would read the index managed in A3; that index is also empty. Trip Swipe > Concierge Test is the working chat (different API).
- **Gaps:** No saved history (the screen says so; no history route exists). Does not need the Anthropic key because it never calls an AI.

## A2. AI Data Organizer
- **Route:** `/ai/organize` - `ai/AiOrganize.jsx`
- **Purpose:** Paste messy text (menu, press release, email) and turn it into rows for one business.
- **Data shown:** preview table of parsed items (first 7 non-object columns), or a JSON preview of the "Organize with AI" result.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business picker | Chooses the target business (needed for Save) | none | none | No | Not live-tested |
| Data type select: Menu items / Drinks / Happy hour / Events / Specials | Tells the parser what the text is | none | none | No | Not live-tested |
| Raw text textarea | Input | none | none | No | Not live-tested |
| Parse into rows | Sends text to an AI that returns a list of items | `POST /api/admin/gcr/parse-raw-data` (`admin.js:4330`) | none (preview only) | **Yes - calls Anthropic API** (`claude-opus-4-7`) | **Known broken: needs `ANTHROPIC_API_KEY`, not configured** |
| Organize with AI | Sends text for a full structured read, merged with what the business already has; preview only | `POST /api/admin/ai-organize` (`admin.js:1743`) | none | **Yes - calls Anthropic API** (`claude-opus-4-7`) | **Known broken: needs `ANTHROPIC_API_KEY`, not configured** |
| Clear | Empties text and results | none | none | No | Not live-tested |
| Save to <business> (after a parse) | Writes the previewed items to the business | `POST /api/admin/gcr/save-parsed-items` (`admin.js:4377`) | `menu_sections`+`menu_items`, `drink_sections`+`drink_items`, `happy_hour_sections`+`happy_hour_items` (all into a section named "Imported Items"), `entity_specials`, or `entity_events`, depending on type | No | Not live-tested (unreachable in practice, because Parse fails first) |
| Items table (search off, no paging) | Display only | none | none | No | n/a |

- **Hard-coded:** model `claude-opus-4-7` on both AI routes; `max_tokens` 2048; data types fixed to five (hours was removed because the save route rejects it); events/specials rows created `is_active: true`.
- **Gaps:** Cannot be used until a key exists or the routes are moved to another provider (the provider switchboard in `utils/ai-provider.js` is not used by these two routes; they call Anthropic directly). Save is not de-duplicated: running it twice inserts the items twice.

## A3. AI Index / RAG
- **Route:** `/ai/rag-index` - `ai/RagIndex.jsx`
- **Purpose:** Rebuild the retrieval index so the concierge can answer from business content. **In practice a stub.**
- **Data shown:** stat tiles from `GET /api/admin/rag-status` (`admin.js:2377`): always `indexed_businesses: 0`, `total_chunks: 0`, `last_updated: null`, total active businesses from table `entity`. A warning banner appears whenever chunks are 0.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh status | Reloads the stats | `GET /api/admin/rag-status` | none | No | Known stub (always zeros) |
| Business picker | Chooses a business | none | none | No | Not live-tested |
| Reindex | Reindexes one business | `POST /api/admin/gcr/reindex/:slug` (`admin.js:2391`) | none - handler only reads `entity` and answers `{chunks_indexed: 0, embedding_status: 'pending'}` | No | Known stub (nothing is indexed) |
| Reindex all active | After a browser confirm, loops over every active business, one POST each, with progress "done of total / failed" | `POST /api/admin/gcr/reindex/:slug` x N | none | No | Known stub (N harmless calls) |
| "This session" log | Display of the results above | none | none | No | n/a |

- **Connections:** AI Chat (A1) and Trip Swipe > AI Feedback (T5) read this status. Concierge answers actually use live directory tools, not this index.
- **Gaps:** Nothing to build embeddings, no vector table. Reindex-all fires hundreds of requests that do nothing.

## A4. AI Settings
- **Route:** `/ai/settings` - `ai/AiSettings.jsx`
- **Purpose:** Show the AI provider registry and run three photo maintenance batch jobs.
- **Data shown:** raw JSON of providers (`GET /api/admin/ai-config` -> `providers`, `admin.js:3612`, constant `PROVIDERS` in `utils/ai-provider.js`; the same call reads `ai_provider_config`); photo repair status (`GET /api/admin/repair-photos/status`, `admin.js:3688`, table `entity_photos`: candidate_entities, candidate_photo_rows).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Providers - Refresh | Reloads provider JSON | `GET /api/admin/ai-config` | none | No | Not live-tested |
| Photo analysis - Run a batch | Asks the vision model to describe up to 25 un-analysed photos (up to 200 if called with `limit`; the button sends none) and reports processed/remaining | `POST /api/admin/gcr/backfill-photo-analysis` (`admin.js:1875`) | `entity_photos` (`ai_description`, `ai_tags`, `ai_analyzed_at`) | **Yes - one Anthropic call per photo** (`claude-haiku-4-5`) | **Known broken, and risky:** no Anthropic key, so analysis returns nothing and each photo is still stamped analysed (see top of doc). Do not use |
| Photo repair - Check status | Counts candidate broken photo rows | `GET /api/admin/repair-photos/status` | none | No | Not live-tested |
| Photo repair - Run repair / Run next batch | Fixes up to 8 businesses per press by re-fetching real photos from Google Places into storage; deletes rows it cannot recover; continues from a cursor | `POST /api/admin/repair-photos` (`admin.js:3701`) | storage bucket `entity-photos`, `entity_photos` (may **delete** unrecoverable rows) | **Yes - calls Google Places API** (needs `GOOGLE_PLACES_API_KEY`, else 500) | Not live-tested |
| Rehost photos - Business picker, Image URLs textarea (one per line or commas), URL count badge | Inputs | none | none | No | Not live-tested |
| Rehost photos - Rehost | Downloads each URL on the server, uploads to storage, adds a photo row; failed URLs are left in the box for retry | `POST /api/admin/gcr/rehost-photos` (`admin.js:3785`) | storage `entity-photos`, `entity_photos` | **Yes - server fetches the listed image URLs** | Not live-tested |

- **Connections:** The model-per-task chooser is **AI Config** in the Content group (`/content/ai-config`, `ai/AiConfig.jsx`, `PUT /api/admin/ai-config/:task`), not on this screen. The title "AI settings" is therefore a read-only registry plus batch jobs.
- **Hard-coded:** batch sizes 25 (analysis) and 8 (repair, API max 20); vision model `claude-haiku-4-5-20251001` in `lib/analyze-photo.js`.
- **Gaps:** Providers are shown as raw JSON with no keys status; `GET /api/admin/provider-status` (admin-settings.js:118) would show which provider keys exist but is not shown here.

---

# TRIP SWIPE (19)

Shared notes: Trip Swipe is the tourist-facing discovery app. Overview tiles and several screens call the same list endpoints. Pages that are plain `CrudSection` use **[crud]**.

## T1. Overview
- **Route:** `/tripswipe` - `tripswipe/Overview.jsx`
- **Purpose:** Headline numbers and shortcut chips into the other 18 screens.
- **Data shown:**

| Field | API | Handler | DB table |
| --- | --- | --- | --- |
| Tourists (count) | `GET /api/admin/tourists` | `admin-tourists.js:29` | `tourist_profiles`, `tourist_saves`, `tourist_itineraries` |
| Businesses in the deck (enabled) / configured | `GET /api/admin/tripswipe/settings` | `admin.js:1598` | `tripswipe_business_settings` |
| Sponsored placements | `GET /api/admin/tripswipe/sponsored` | `admin.js:1480` | `tripswipe_sponsored` |
| Active tonight cards / total | `GET /api/admin/tripswipe/promo-cards` | `admin.js:1539` | `tripswipe_promo_cards` |

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads all four queries | the four GETs | none | No | Not live-tested |
| Section chips (one per Trip Swipe screen) | Navigate (tooltip = description) | none | none | No | Not live-tested |

- **Gaps:** **Verified live defect:** "Active tonight cards" showed 1 for a card that was inactive (the count is `active !== false`; test card was deployed inactive). Counts treat a null `active` as active. The Sponsored tile counts all rows including inactive ones.

## T2. Businesses
- **Route:** `/tripswipe/businesses` - `tripswipe/Businesses.jsx`
- **Purpose:** Choose which listings appear in the swipe deck and boost them.
- **Data shown:** per business: name, slug, boost_score, Sponsored badge, Deck Shown/Hidden. Tiles Configured / In the deck / Directory listings. `GET /api/admin/tripswipe/settings` (`admin.js:1598`) and `/settings/:slug` (`admin.js:1612`), table `tripswipe_business_settings`.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads | `GET /api/admin/tripswipe/settings` | none | No | Not live-tested |
| Business picker + Edit settings | Opens the settings modal for any business, even with no row yet | `GET /api/admin/tripswipe/settings/:slug` | none | No | Not live-tested |
| Row Edit | Same modal for that row | same | none | No | Not live-tested |
| Modal toggles: Enabled, Show in Trip Swipe, Sponsored; Boost score (number) | Inputs | none | none | No | Not live-tested |
| Modal Save settings / Cancel | Creates or updates the business's row | `PUT /api/admin/tripswipe/settings/:slug` (`admin.js:1627`) | `tripswipe_business_settings` | No | Not live-tested |
| Table search / sort / pager | Browser-side | none | none | No | Not live-tested |

- **Connections:** The "Sponsored" toggle here is separate from the Sponsored placements screen (T9); they are two different tables.
- **Gaps:** Page description mentions "how their cards look" but there are no card-appearance fields. GET routes have no auth (see Gaps summary). No delete of a settings row.

## T3. Tourists
- **Route:** `/tripswipe/tourists` - `tripswipe/Tourists.jsx`
- **Purpose:** See, inspect and delete Trip Swipe accounts.
- **Data shown:** name, email, phone, SMS OK badge, opted-in time, saves count, itineraries count, joined (`GET /api/admin/tourists`, `admin-tourists.js:29`, tables `tourist_profiles` + counts from `tourist_saves`, `tourist_itineraries`). Tiles: Tourists, SMS OK, Guests (browse only), Formal consent grants (`GET /api/admin/guests/summary`, `admin-consent.js:70`, tables `tourist_guest_usage`, `message_consent`, `tourist_profiles`).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads list | `GET /api/admin/tourists` | none | No | Not live-tested |
| Table search / sort / pager; row click | Row click opens detail | none | none | No | Not live-tested |
| Row View | Opens the detail modal | `GET /api/admin/tourists/:id` (`admin-tourists.js:85`), `GET .../preferences` (`:129`) | none | No | Not live-tested |
| Row Delete (confirm "Delete permanently") | Deletes the tourist and all their saves/itineraries | `DELETE /api/admin/tourists/:id` (`admin-tourists.js:121`) | **Supabase auth user** (`auth.admin.deleteUser`), cascade to `tourist_*` tables | No | Not live-tested |
| Detail: Saves Reload | Reloads detail | `GET /api/admin/tourists/:id` | none | No | Not live-tested |
| Detail: Saves row Remove (confirm) | Removes one saved place | `DELETE /api/admin/tourists/:id/saves/:saveId` (`:107`) | `tourist_saves` | No | Not live-tested |
| Detail: Itinerary row Remove (confirm) | Removes one stop | `DELETE /api/admin/tourists/:id/itinerary/:itinId` (`:114`) | `tourist_itineraries` | No | Not live-tested |
| Detail: Preferences Recompute | Re-derives interest scores from swipes; API answers at once and recomputes in the background | `POST /api/admin/tourists/:id/recompute-preferences` (`:155`) | `user_preference_scores` (background; silently does nothing if the helper is not exported) | No | Not live-tested |

- **Connections:** Concierge Test (T6) impersonates these users. SMS Blasts (T16) filters on their phones/saves/swipes. Customers (E4) is a thinner view of the same table.
- **Gaps:** Delete is irreversible and removes the login. Recompute returns "ok" even if nothing recomputed. The `email` column shows the auth email; guests with no phone are only counted, not listed.

## T4. Swipe Analytics
- **Route:** `/tripswipe/analytics` - `tripswipe/Analytics.jsx`
- **Purpose:** Swipe volume, likes, nopes and like rate for a period.
- **Data shown:** total_seen, total_likes, total_nopes, like_rate, categories table. `GET /api/admin/tripswipe-analytics?period=` (`admin.js:1437`), table `tourist_swipe_events`.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Period select: Today / Last 7 days / Last month | Changes the period | `GET /api/admin/tripswipe-analytics?period=today\|week\|month` | none | No | **Known issue: "All time" returns zeros** (see Gaps) |
| Refresh | Reloads | same | none | No | Not live-tested |
| Card Reload, table search/sort | Browser or reload | same | none | No | Not live-tested |

- **Hard-coded:** default period `week`. The handler recognises only `today`, `week`, `month`; any other value leaves `since = now`, which yields an empty result and zeros. That is why an "All time" option returns zeros. The current source offers only the three valid options, so an "All time" entry means the deployed build differs from this source or the owner added a custom value.
- **Gaps:** `total_seen` counts every swipe event, not unique tourists. "Last month" is one calendar month back. The handler reads all matching rows into memory (no cap).

## T5. AI Feedback
- **Route:** `/tripswipe/ai` - `tripswipe/AiFeedback.jsx`
- **Purpose:** Placeholder for concierge quality; composes two other signals.
- **Data shown:** Engagement card = `GET /api/admin/tripswipe-analytics?period=week` (same as T4); Retrieval index card = `GET /api/admin/rag-status` (always zeros, see A3).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads both cards | the two GETs | none | No | Not live-tested |
| Card Reload buttons, table search | Reload or browser | same | none | No | Not live-tested |
| Links: Concierge Test, Entity Editor (`/directory/entity`), AI Index / RAG, AI Config (`/content/ai-config`) | Navigate | none | none | No | Not live-tested |

- **Gaps:** No per-answer rating exists anywhere in the API (the screen says so). Despite the name, it shows no feedback. Conversations are stored (`tourist_ai_conversations` / `tourist_ai_messages`) but no admin route lists them.

## T6. Concierge Test
- **Route:** `/tripswipe/concierge-test` - `tripswipe/ConciergeTest.jsx`
- **Purpose:** Talk to the tourist concierge as a chosen tourist to see what that person would see.
- **Data shown:** reply text, plus badges for businesses the answer drew on (`sources[].names`). `POST /api/tourist/ai-chat?as_tourist=<user_id>` (`routes/tourist.js:830`; admin impersonation auth at `:726-742`). Tourist list from `GET /api/admin/tourists`.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Tourist select ("choose a tourist") | Picks whom to impersonate; resets the conversation id | `GET /api/admin/tourists` (to fill the list) | none | No | Verified live: anonymous (no tourist) is rejected (400 "Admin must pass as_tourist") |
| Question input + Send (disabled until a tourist is chosen) | Sends the message with prior `conversation_id` | `POST /api/tourist/ai-chat?as_tourist=` | `tourist_ai_conversations`, `tourist_ai_messages`, and `tourist_memories` (the concierge's "remember" tool) **for the impersonated tourist** | **Yes - calls the AI provider (xAI if `XAI_API_KEY`, else Anthropic).** Optional URL fetch is a guest/real-tourist feature, not sent by this screen | Anonymous rejected (verified live); with a tourist chosen: Not live-tested |
| Clear (header) | Empties transcript and conversation id | none | none | No | Not live-tested |

- **Gaps:** Testing writes real chat history and may write memories onto a real tourist's profile; use a test account. If neither AI key is set the reply is "AI concierge is being set up". Image/URL features are not exposed here.

## T7. Swipe Questions
- **Route:** `/tripswipe/questions` - `tripswipe/SwipeQuestions.jsx`
- **Purpose:** Edit the onboarding questions new tourists answer.
- **Data shown:** #, question text, type, options badges, Active. `GET /api/admin/setup-questions` (`routes/setup-questions.js:25`), table `tourist_setup_questions`.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Renumber order (header) | Renumbers `sort_order` 0..n-1, one PUT per changed row | `GET` list then `PUT /api/admin/setup-questions/:id` per row (`setup-questions.js:57`) | `tourist_setup_questions` | No | Not live-tested |
| Refresh / Add question / row Edit / row Delete | [crud] | `GET`, `POST` (`:32`), `PUT /:id`, `DELETE /:id` (`:66`) | `tourist_setup_questions` | No | Verified live (create, edit, search, delete persisted after reload) |
| Modal fields: Question (required), Type (free text), Sort order, Settings and choices (JSON), Active | Inputs; blanks sent as null | none | none | No | **Verified live, defect:** Type shows placeholder "text" but a blank Type is sent as `question_type: null` |
| Table search / sort / pager | Browser-side | none | none | No | Verified live |

- **Hard-coded:** blank sort_order stored as 100 by the API. Valid type names are only in help text (text, single_choice, multi_select, daterange).
- **Gaps:** The bulk `PUT /reorder` route exists (`:48`, steps of ten) but is unused (the screen does row by row). Deleting a question does not remove already-stored answers.

## T8. Opt-In Forms
- **Route:** `/tripswipe/optin-forms` - `tripswipe/OptInForms.jsx`
- **Purpose:** Define keyword campaigns: a tourist texts a keyword, gets a magic link, fills in a form, and is recorded as consenting.
- **Data shown:** keyword, business, consent scope, field count, Active. `GET /api/admin/optin-campaigns` (`routes/admin-optin-campaigns.js:42`), tables `optin_campaigns`, `optin_campaign_fields`. Shows a "migration not applied" notice if the API answers 503.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads | `GET /api/admin/optin-campaigns` | none | No | Verified live |
| Add campaign (header and empty state) | Opens blank campaign modal | none | none | No | Verified live |
| Modal fields: Keyword (forced upper case), Entity slug (blank = platform-wide), SMS number, SMS body, Reply template (must contain `{{url}}`), Page title, Submit label, Page subtitle, CTA label, Consent scope (Universal / Business), Terms version, Hero image URL, Active | Inputs | none | none | No | Verified live |
| Field builder: Add field, Field key (snake_case), Input type (text, date, daterange, radio, select, number, checkbox, consent), Label, Help text, Placeholder, Maps to (`tourist_profiles.col` / `answers.key` / `consent`), Options (comma list), Required, move up / move down, Remove | Builds the form tourists see | none | none | No | Verified live |
| Modal Save (create) | Creates the campaign and its fields | `POST /api/admin/optin-campaigns` (`admin-optin-campaigns.js:56`) | `optin_campaigns`, `optin_campaign_fields` | **Indirectly:** once active, the platform auto-replies by SMS to anyone who texts the keyword to the gateway number (the dashboard itself sends nothing at save time) | Verified live (CRUD) |
| Modal Save (edit) | Replaces the campaign and its full field list | `PUT /api/admin/optin-campaigns/:id` (`:73`) | same | Same indirect effect | Verified live |
| Row Edit / row Delete (confirm: "magic links stop working") | Opens editor / deletes | `DELETE /api/admin/optin-campaigns/:id` (`:79`) | `optin_campaigns` (+ fields) | No | Verified live |
| Modal Cancel | Closes | none | none | No | Verified live |
| Table search / sort / pager | Browser-side | none | none | No | Verified live |

- **Hard-coded:** default SMS number `+12562849584` (the shared BLU gateway phone), default reply template "Welcome! Tap to finish signup: {{url}} (expires in 30 min). Reply STOP to opt out.", default terms version `2026-10-21.v1`, default page title "Finish signing up", submit label "Continue"; field key regex `^[a-z][a-z0-9_]{0,63}$`; sort_order re-numbered in tens.
- **Connections:** Consent captured here lands in `message_consent` (E5) and gates SMS Blasts (T16). Text sign-up QR codes (T12) use a different keyword scheme (`BEACHES <code>`).
- **Gaps:** 409 on duplicate keyword; 503 if tables are missing. No preview of the tourist-facing page. Changing the default SMS number only affects the record, not which phone receives texts.

## T9. Sponsored
- **Route:** `/tripswipe/sponsored` - `tripswipe/Sponsored.jsx`
- **Purpose:** Paid cards injected into the swipe deck.
- **Data shown:** thumb, business name and slug, label, priority, Active. `GET /api/admin/tripswipe/sponsored` (`admin.js:1480`), table `tripswipe_sponsored`.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh / Add placement / row Edit / row Delete | [crud] | `GET`, `POST` (`:1494`), `PUT /:id` (`:1508`), `DELETE /:id` (`:1525`) | `tripswipe_sponsored` | No | Verified live (CRUD) |
| Modal fields: Business name, Entity slug (one of the two required), Label (placeholder "Sponsored"), Image URL, Priority (default 0), Active (default on) | Inputs; blanks sent as null | none | none | No | Verified live |
| Table search / sort / pager (default priority descending) | Browser-side | none | none | No | Verified live |

- **Gaps:** No start/end dates or billing fields. Writes clear the public deck cache. Overview counts inactive rows too (T1).

## T10. Tonight Cards
- **Route:** `/tripswipe/tonight` - `tripswipe/TonightCards.jsx`
- **Purpose:** Promo cards shown in the swipe deck.
- **Data shown:** thumb, title/subtitle, button text, priority, Active. `GET /api/admin/tripswipe/promo-cards` (`admin.js:1539`), table `tripswipe_promo_cards`.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh / Add card / row Edit / row Delete | [crud] | `GET`, `POST` (`:1553`), `PUT /:id` (`:1567`), `DELETE /:id` (`:1584`) | `tripswipe_promo_cards` | No | Verified live (CRUD) |
| Modal fields: Title (required), Subtitle, Image URL, Button text (placeholder "See more"), Button URL, Priority, Active | Inputs | none | none | No | Verified live |
| Table search / sort / pager | Browser-side | none | none | No | Verified live |

- **Gaps:** No date/time columns despite the "tonight" name, so cards do not expire by themselves. Button URL is free text and is not validated for safety.

## T11. Points & Rewards
- **Route:** `/tripswipe/points` - `tripswipe/Points.jsx`
- **Purpose:** What earns points, tier thresholds, redemption.
- **Data shown:** `GET /api/admin/settings/points_config` (`routes/admin-settings.js:63`), table `platform_settings` (key `points_config`).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Reload (card header) | Reloads the stored values | `GET /api/admin/settings/points_config` | none | No | Not live-tested |
| Fields: points per swipe / save / check-in / review / referral; Bronze / Silver / Gold thresholds; Redemption enabled; Points per dollar; Terms shown to users | Inputs | none | none | No | Not live-tested |
| Save settings | Writes whole config (unknown existing keys are merged back so they are not lost) | `PUT /api/admin/settings/points_config` (`admin-settings.js:79`, replaces the stored value) | `platform_settings` | No | Not live-tested |

- **Gaps:** The API only stores these numbers. Whether the tourist app awards points per these values depends on the app reading `points_config`; nothing in this repo proves it does. The Tourist detail "points" badge reads `profile.points`, a different source.

## T12. Text Sign-Up QR Codes
- **Route:** `/tripswipe/sms-qr` - `tripswipe/SmsQr.jsx`
- **Purpose:** Printable QR codes that open a pre-filled text message so a tourist can sign up by SMS; counts scans.
- **Data shown:** label (+ keyword), "Visitor texts" body, `sms:` link, scan count, created. `GET /api/sms/qr-codes` (`routes/sms.js:386`), tables `sms_qr_codes`, `sms_qr_scans`. Scan list: `GET /api/sms/qr-codes/:id/scans` (`sms.js:403`, adds names from `tourist_profiles`).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads | `GET /api/sms/qr-codes` | none | No | Verified live |
| Create QR code, modal Label (required), Create | Makes a code with a random 5 character keyword | `POST /api/sms/qr-codes` (`sms.js:366`) | `sms_qr_codes` | No (the QR is printed by a person; the phone sends only when a visitor scans) | Verified live |
| Row Delete (confirm) | Removes the code and its scan log | `DELETE /api/sms/qr-codes/:id` (`sms.js:422`) | `sms_qr_codes` (scans by cascade) | No | Verified live |
| Row "View scans" | Opens modal listing When / Phone / Name | `GET /api/sms/qr-codes/:id/scans` | none | No | Verified live |
| `sms:` link cell | Opens the sms: link | none | none | No | Not live-tested |
| Table search / sort / pager | Browser-side | none | none | No | Verified live |

- **Hard-coded:** sms body is `BEACHES <KEYWORD>`; destination number is the platform SMS gateway number.
- **Gaps:** Edit is disabled (`canEdit={false}`), so a label cannot be renamed. The dashboard shows the `sms:` link but does not draw the QR image.

## T13. Auth Settings
- **Route:** `/tripswipe/auth-settings` - `tripswipe/AuthSettings.jsx` (registry id `platform-auth`)
- **Purpose:** Toggles for which tourist sign-in methods the app offers.
- **Data shown:** `GET /api/admin/settings/auth_config` (`admin-settings.js:63`), table `platform_settings` (key `auth_config`).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Reload | Reloads | `GET /api/admin/settings/auth_config` | none | No | Not live-tested |
| Toggles: Email + password, Magic link, SMS code, Google, Apple, Facebook, Continue as guest, Require verification | Inputs | none | none | No | Not live-tested |
| Fields: Session length (days), Redirect after sign-in (URL) | Inputs | none | none | No | Not live-tested |
| Save settings | Stores the config | `PUT /api/admin/settings/auth_config` (`admin-settings.js:79`) | `platform_settings` | No | Not live-tested |

- **Gaps:** **Probably decorative.** The notice itself says sign-in lives in `/api/tourist-auth` and the Supabase project. Nothing in the API was found that reads `auth_config`, so these toggles likely change nothing a tourist sees. Confirm before relying on it.

## T14. Button Config
- **Route:** `/tripswipe/button` - `tripswipe/ButtonConfig.jsx`
- **Purpose:** Shows how the Trip Swipe entry button renders on the public site.
- **Data shown:** type, label, url, raw JSON. `GET /api/admin/trip-swipe-button` (`admin.js:2238`), no table: the label is hard-coded and the URL comes from env `TRIP_SWIPE_URL` (default in `lib/platformConfig.js`). Route has no auth (public by design).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads | `GET /api/admin/trip-swipe-button` | none | No | Not live-tested |
| Destination link | Opens the URL in a new tab | none | none | No | Not live-tested |

- **Hard-coded (in API):** `{type:'iframe', label:'🌊 Start Swiping'}`.
- **Gaps:** Read-only; changing it needs an env change and redeploy.

## T15. SMS Settings
- **Route:** `/tripswipe/sms-settings` - `tripswipe/SmsSettings.jsx`
- **Purpose:** Records the SMS provider choice, sender details and the "text me" popup on the Trip Swipe site.
- **Data shown:** `GET /api/admin/settings/sms_config` (`admin-settings.js:63`), table `platform_settings` (key `sms_config`). The public `GET /api/admin/sms-config` (`admin-settings.js:46`, no auth) returns only the popup fields.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Reload | Reloads | `GET /api/admin/settings/sms_config` | none | No | Not live-tested |
| Fields: Provider select (brevo / twilio / none), Sending enabled, Sender ID, From number | Inputs | none | none | No | Not live-tested |
| Fields: Show the text-me prompt, Trigger, Trigger value | Inputs (public popup) | none | none | No | Not live-tested |
| Fields: Message signature, Opt-out text, Daily send cap | Inputs | none | none | No | Not live-tested |
| Save settings | Stores the config (existing keys are merged back) | `PUT /api/admin/settings/sms_config` (`admin-settings.js:79`) | `platform_settings` | No (it changes a stored record only) | Not live-tested |
| Link: SMS Blasts | Navigate | none | none | No | Not live-tested |

- **Gaps:** **Misleading options.** The provider select offers brevo/twilio/none, but the API states all texts go through one phone relay (`lib/smsProvider.js`: "Twilio is not used"), reading credentials from env. Only the three popup fields are consumed (by the public site). Provider, enabled, signature, opt-out text and daily cap are recorded but nothing in the blast code was found that enforces them.

## T16. SMS Blasts
- **Route:** `/tripswipe/sms-blasts` - `tripswipe/SmsBlasts.jsx`
- **Purpose:** **Send one text to many tourists** who have formal consent, narrowed by filters.
- **Data shown:** History table (sent time, message, Delivered, Targeted). `GET /api/admin/sms-blasts` (`admin.js:2145`, last 50, table `sms_blast_log`).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh history | Reloads history | `GET /api/admin/sms-blasts` | none | No | Not live-tested |
| Message textarea (live character and segment count at 160 per segment) | Compose; any edit clears the counted audience | none | none | No | Not live-tested |
| Filter "Who": In town today / Everyone opted in | Narrows to tourists whose trip dates include today, or everyone | none (used in next calls) | none | No | Not live-tested |
| Filter Interest tags (comma list), Tag match (Any / All), Minimum interest score | Narrow by preference tags (match and score disabled until tags typed) | none | none | No | Not live-tested |
| Filter Category engaged with | Narrow to people who swiped right or saved in that category | none | none | No | Not live-tested |
| Filter Interested in one business: signal select (Saved / Swiped right) + entity slug | Narrow to people who saved or swiped right on that business | none | none | No | Not live-tested |
| Link to Booking > Openings | Navigate (the place to blast about a last-minute opening) | none | none | No | Not live-tested |
| **Count audience** | Counts matching recipients without sending | `POST /api/admin/sms-blast/preview` (`admin.js:2161`) | none | No | Not live-tested |
| **Send to N** (disabled until counted and N > 0) | After a confirm dialog ("texts N people immediately and cannot be undone") sends the message to each phone, 80 ms apart | `POST /api/admin/sms-blast` (`admin.js:2001`) | `sms_blast_log` (message, filters, counts, sent_by) | **YES - real SMS to real people via the phone relay gateway. Irreversible.** | **Not live-tested (deliberately not fired)** |
| Warning notices; history search / sort / pager | Display / browser-side | none | none | No | Not live-tested |

- **Hard-coded:** default filters in_town_only true, match_type any, interest_signal saved; 160-character segment count (relay accepts up to 320); audience = phones with a granted `message_consent` row intersected with tourist profiles (not the `sms_opt_in` flag).
- **Connections:** Audience comes from Message Consent (E5) and Tourists (T3); Booking > Openings pre-fills filters here.
- **Gaps:** The blast does not append a signature or opt-out line (the Auth/SMS Settings values are not applied). Send is a single long request (80 ms x recipients) so large lists risk a timeout while still sending. Failures are only reported as a count in a toast. If the log insert fails it is swallowed. The saved-business filter and tag filters are read exactly as the API names them; any unrecognised key silently widens the audience (the screen's comments warn about this).

## T17. Business Leads
- **Route:** `/tripswipe/business-leads` - `tripswipe/BusinessLeads.jsx`
- **Purpose:** Inbound interest from the public sign-up form.
- **Data shown:** business name/slug, status, first seen. `GET /api/admin/business-leads` (`admin-settings.js:156`), table `leads` (same rows as Platform > Leads).

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads | `GET /api/admin/business-leads` | none | No | Not live-tested |
| Row Edit then Save changes (Status: new / contacted / qualified / won / lost; Notes) | Updates the lead | `PATCH /api/admin/business-leads/:id` (`admin-settings.js:173`) | `leads` | No | Not live-tested |
| Link to Platform > Leads | Navigate | none | none | No | Not live-tested |
| Table search / sort / pager | Browser-side | none | none | No | Not live-tested |

- **Gaps:** No Add (read-only creation), no Delete (no DELETE route). The table shows only three columns; contact details are not visible on this screen.

## T18. Guest Photos
- **Route:** `/tripswipe/community-photos` - `tripswipe/CommunityPhotos.jsx`
- **Purpose:** Approve or reject photos submitted by visitors.
- **Data shown:** image, caption/slug, status badge, submitted_by, date. `GET /api/admin/community-photos?status=` (`admin-settings.js:208`), table `tourist_photos`.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Status select: Pending / Approved / Rejected | Chooses queue (default Pending) | `GET /api/admin/community-photos?status=` | none | No | Not live-tested |
| Refresh | Reloads | same | none | No | Not live-tested |
| Approve (hidden on approved photos) | Marks photo approved so it can go public | `PATCH /api/admin/community-photos/:id` `{status:'approved'}` (`admin-settings.js:224`) | `tourist_photos` | No | Not live-tested |
| Reject (confirm; hidden on rejected) | Marks rejected | same with `rejected` | `tourist_photos` | No | Not live-tested |

- **Gaps:** A DELETE route exists (`admin-settings.js:246`) but there is no delete button. The submitter is not notified of either decision. A "missing endpoint" notice appears if the route is not deployed.

## T19. Moderation
- **Route:** `/tripswipe/moderation` - `tripswipe/Moderation.jsx`
- **Purpose:** Queue of user and guest reports of reviews, photos and artist requests (App Store guideline 1.2).
- **Data shown:** content type, reason, status, content id, guest/user reporter, date, details, resolution note. `GET /api/admin/moderation/reports?status=` (`routes/moderation.js:125`, up to 200 oldest first), table `content_reports`. A 503 "moderation tables not migrated" notice appears until `sql/2026-12-10-m-moderation.sql` is applied.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Status select: Open / Actioned / Dismissed / All | Chooses queue (default Open) | `GET .../reports?status=` | none | No | Not live-tested |
| Refresh | Reloads | same | none | No | Not live-tested |
| Resolution note input (max 1000 characters, per report) | Optional note | none | none | No | Not live-tested |
| Actioned | Marks the report actioned with the note | `PATCH /api/admin/moderation/reports/:id` `{status:'actioned', resolution_note}` (`moderation.js:134`) | `content_reports` (status, note, reviewed_at, reviewed_by) | No | Not live-tested |
| Dismiss | Marks dismissed | same, `dismissed` | `content_reports` | No | Not live-tested |
| Reopen (non-open reports) | Sets back to open and clears note | same, `open` | `content_reports` | No | Not live-tested |

- **Gaps:** **"Actioned" does not remove or hide the reported review/photo.** It only records a status; the content itself has to be handled separately (Reviews E3, or Guest Photos T18). There is no link from a report to the content. The reporter is not notified. The user-blocking feature (`user_blocks`) has no admin screen.

---

# Cross-section connections

- Message Consent (E5) -> gates SMS Blasts (T16). Tourists (T3) shows consent counts. Opt-In Forms (T8) and Text Sign-Up QR (T12) are how consent and phones get collected.
- Customers (E4), Tourists (T3) and Concierge Test (T6) all point at `tourist_profiles` / `/api/admin/tourists`.
- Analytics (E2), Visitor Behaviour (E1), Swipe Analytics (T4), AI Feedback (T5) all read the same event tables; E2/T4/T5 share one generic card renderer.
- AI Index / RAG (A3) status feeds AI Chat (A1) and AI Feedback (T5). Model choice is in Content > AI Config.
- Moderation (T19) refers to content managed in Reviews (E3) and Guest Photos (T18).
- Messaging (E6) and Booking > Openings both lead to SMS Blasts.

# Gaps summary (things a person should know)

1. **Unauthenticated admin-path routes** (no `authRequired`): `GET /api/admin/tripswipe/sponsored`, `/promo-cards`, `/settings`, `/settings/:slug` (public reads for the app; rows are not sensitive), `GET /api/admin/trip-swipe-button`, `GET /api/admin/sms-config` (popup fields only), and `POST /api/admin/gcr/ask` (stub).
2. **Dead or stub features:** AI Chat, AI Index / RAG (both always empty), AI Organizer (needs Anthropic key), Auth Settings (probably decorative), SMS Settings except popup fields (not enforced).
3. **Silent-damage risk:** AI Settings photo analysis stamps photos "analysed" even when the key is missing.
4. **Real-world sends from this group:** only SMS Blasts (T16) sends messages to people. Opt-In Forms (T8) arms an auto-reply. Social scrape, photo repair/rehost and all AI calls are server-to-third-party calls.
5. **Destructive actions:** Tourist delete (removes login), photo repair (deletes unrecoverable rows), delete buttons on every CRUD screen.
6. **Live defects recorded:** Swipe Questions blank Type sent as null; Social create form does not mark Post URL/Image URL required and accepts non-existent slugs; Overview counts an inactive tonight card as active; Swipe Analytics "All time" returns zeros.
7. **Coverage of the live test:** only Swipe Questions, Tonight Cards, Sponsored, Opt-In Forms, Text Sign-Up QR, Social (and the anonymous Concierge check) were exercised live. All other statuses above are code-reading only.
