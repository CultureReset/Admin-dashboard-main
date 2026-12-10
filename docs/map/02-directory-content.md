# 02 - GCR Directory and Content sections

Scope: sidebar groups "GCR Directory" (`group: 'directory'`) and "Content" (`group: 'content'`) in `src/modules/registry.js`.
Method: every control below was read from the JSX; each API handler was read in `/home/user/gcr-api-clean/routes/*.js`. Nothing was edited and no live API was called by this job. Live status comes from `/tmp/claude-0/s/232396010314/scratchpad/live/dir/report.md`.

Notes on accuracy:
- Handler line numbers are as read at writing time. `routes/admin.js` was being edited while this was written, so lines may drift by a few; the route string is the stable key.
- The brief said Directory has 7 sections. The registry has **8 visible entries** (Businesses, Entity Editor, Business Profiles, Site Editor, Facts, Claims, Sign-ups, Page modules) plus two hidden slug routes (`/directory/entity/:slug`, `/directory/profile/:slug`). All 8 are covered. Content has 11 visible entries, as briefed. One Content entry (AI Config) is a screen from the `ai/` folder, and one Directory entry (Sign-ups) is a screen from the `platform/` folder.
- All admin routes in `routes/admin.js` use `authRequired` (line 52): accepts `ADMIN_SECRET` / service key, or a JWT with `role: admin`. Other admin routers use `adminRequired`. No handler in this document takes the business from a request body except where stated (the admin names a slug on purpose).
- Shared UI behaviour (applies to every table below): `DataTable` gives a search box (client-side), clickable sortable headers, and client paging at 50 rows (`config.defaultPageSize`, `VITE_DEFAULT_PAGE_SIZE`). `CrudSection` gives Refresh / Add / per-row Edit / per-row Delete (with a confirm dialog). `SchemaForm` gives Save/Cancel and per-field validation. Image fields are a URL box plus a preview only (no upload) - `ui/Field.jsx` `ImageUrlControl`.

Status legend:
- **OK (live)** - exercised through the real UI on the live system and persisted.
- **OK (code)** - read in JSX and handler, not exercised live; no defect found.
- **BROKEN** - fails on live.
- **DEFECT** - works but wrong/misleading (details in the row).
- **FIX PENDING** - fixed in source (working tree or branch) but not in the deployed build.
- **STALE BUNDLE** - deployed JS differs from source in the repo.

Crawl result for all pages (GET only, desktop and 390px): no 4xx/5xx on any GET; no horizontal overflow at 390.

---

# PART A - GCR DIRECTORY

---

## A1. GCR Businesses

- Route: `/directory/businesses` (id `gcr-businesses`) - `src/modules/directory/Businesses.jsx`
- Purpose: The searchable list of every directory entity; entry point to edit, invite an owner, impersonate an owner, or delete.
- Data shown:

| Field | Source | API | Handler | DB table |
| --- | --- | --- | --- | --- |
| Thumbnail, Business (name + slug), Subtype, City, Rating, Live/Hidden + Featured badges | `useEntities()` shared provider, one fetch for the whole app | `GET /api/admin/gcr/entities` (no query) | `routes/admin.js:188` (pages through all rows 1000 at a time; selects `id, slug, name, entity_type, entity_subtype, city, is_active, featured, hero_image_url, rating, icon, parent_slug`) | `entity` |
| Header count "N entities" | length of the list | same | same | `entity` |

Live: 4,156 rows, 84 pages of 50.

Controls:

| Control | What it does (plain English) | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh (header) | Re-downloads the whole entity list | `GET /api/admin/gcr/entities` | - | No | OK (live) |
| Add business (header) | Opens the "Add business" modal (below) | - | - | No | OK (live) (opens) |
| Search box | Filters the loaded rows by name, slug, city as you type | none (client) | - | No | OK (live) |
| Type select ("All types" + one option per distinct `entity_subtype` and `entity_type` found in the data) | Filters rows to that subtype/type | none (client) | - | No | DEFECT: options are derived from data, ~400 raw values including near-duplicates (`boat-charter` and `boat_charter`) |
| Status select (Any status / Live only / Hidden only) | Filters on `is_active` | none (client) | - | No | OK (live) |
| Column headers | Sort asc/desc (default Business A-Z) | none | - | No | OK (live) |
| Pager Previous / Next | Page through 50 at a time | none | - | No | OK (live) ("51-100 of 4,156") |
| Row click | Opens Entity Editor for that slug (`/directory/entity/:slug`) | none | - | No | OK (code) |
| Row: Edit | Same as row click | none | - | No | OK (code) |
| Row: Invite owner | Jumps to Platform > Business Logins with the slug pre-filled (`/platform/business-logins?slug=`) so an owner invite can be sent there | none here | - | No (the invite itself is sent from that screen) | OK (code) |
| Row: View as owner (`OpenOwnerDashboard`) | Opens a blank tab immediately, asks the API for a single-use ~15 min pass, then loads the owner dashboard in that tab as that business | `POST /api/admin/impersonate` `{slug}` | `admin_impersonation_audit` (jti, admin email, slug, expiry, UA, IP) | Yes - opens the owner dashboard URL in a new browser tab; pass is a signed token. Pop-up blocked: copies the link to the clipboard | OK (code); API answers 501 if the audit table is missing |
| Row: Delete | Confirm "Delete permanently", then deletes the entity | `DELETE /api/admin/gcr/entities/:slug` | `entity` (delete). Whether child rows (menus, hours, photos...) go too depends on DB foreign-key cascades, which this job could not check; the dialog text claims "everything attached" | No | OK (code), UNVERIFIED cascade |

**Add business modal** (title "Add business"; `SchemaForm` over `entityInfoSchema`; initial values `is_active: true`, `entity_type: restaurant`, `state: AL`). Every field below is in the modal; the same list is the Entity Editor Info tab (A2, tab Info). Submit button "Create business", Cancel.

Submit: `POST /api/admin/gcr/entities` body `{ entity: {...picked fields} }` -> handler `routes/admin.js:229`. It requires `slug` and `name` (400 otherwise), then does `insert({...entity, is_active: true})` into `entity`; optional `tags`/`hours` arrays are accepted by the API but the dashboard never sends them. On success the screen toasts, reloads the list and navigates to `/directory/entity/<slug>`.

**Status: BROKEN (live).** The POST returns 500 `malformed array literal: ""` because `known_for` is a `text[]` column and the form sends a string. `highlights`, `good_for`, `secondary_subtypes` send `[]` and are fine. Create cannot succeed from the UI. Error shows in the modal; nothing is created. Second defect: the API forces `is_active: true` on insert, so the "Visible on the public site" toggle is ignored on create.

---

## A2. Entity Editor

- Route: `/directory/entity` and hidden `/directory/entity/:slug` (id `gcr-entity-editor`) - `src/modules/directory/EntityEditor.jsx`
- Purpose: Edit everything about one business across 11 tabs. One shared record is loaded once and every tab saves through the same PATCH, so a save on one tab refreshes the others.
- Data shown (header and loaded record): `GET /api/admin/gcr/entities/:slug` -> `routes/admin.js:254` -> returns `{ entity, hours, photos, tags }` from tables `entity`, `entity_hours`, `entity_photos`, `entity_tags` (all 4 queried in parallel; 404 `Not found` if no entity). Header shows name, slug, Live/Hidden, Featured, entity_type badges.
- Selected business: URL `:slug` wins, otherwise the shared selection `cc_admin_entity` kept in localStorage via `usePersistentState`; the active tab is remembered in `cc_admin_entity_tab`.
- Writes through `PATCH /api/admin/gcr/entities/:slug` (`routes/admin.js:277`) for Info, Tags, Features, Pages, Photos "Set as hero". The PATCH answers HTTP 207 `{success:false, errors}` when some sub-writes fail; `useEntityRecord` turns that into an error toast, so a partial failure is not shown as success. It also: validates `parent_slug` (not self, must be an active entity) and renames it to the real column `parent_entity_slug`.

### Page-level controls

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads the record | `GET /api/admin/gcr/entities/:slug` | - | No | OK (code) |
| Open owner dashboard | Same impersonation flow as A1 "View as owner" | `POST /api/admin/impersonate` | `admin_impersonation_audit` | Yes - new browser tab + signed pass | OK (code) |
| Invite owner | Navigates to Platform > Business Logins with `?slug=` | none | - | No | OK (code) |
| Reindex for AI | Asks the API to queue a re-index of this business for the AI search and shows chunks/status in a toast | `POST /api/admin/gcr/reindex/:slug` -> `routes/admin.js:2397` | nothing | No | DEFECT: the handler is a stub. It reads the entity and returns `{chunks_indexed: 0, embedding_status: 'pending'}` and indexes nothing. The toast says "Reindex queued" but nothing is queued. `GET /api/admin/rag-status` is also a stub returning 0 |
| All businesses | Goes to `/directory/businesses` | none | - | No | OK (code) |
| "Editing" picker (EntityPicker) | Choose which business to edit; changes URL to `/directory/entity/<slug>` and the shared selection | none (uses the cached entity list) | - | No | OK (code) |
| Tab bar (11 tabs, below) | Switches tab; remembered | none | - | No | OK (code) |

### Tab 1 - Info (`tabs/InfoTab.jsx`)

Card "Business information". One form; button **Save information** -> `PATCH /api/admin/gcr/entities/:slug` `{ entity: pickEntityFields(values) }` -> writes `entity` (+`updated_at`). Cancel is absent. Fields (all from `entitySchema.js`; every field is written on every save, blank text is stored as empty text, blank numbers as null):

| Group | Field (column) | Type / notes |
| --- | --- | --- |
| Identity | Business name (`name`) | text, required |
| Identity | Slug (`slug`) | text, required, `^[a-z0-9-]+$`. DEFECT RISK: editable on an existing business; the PATCH filters by the old slug and updates the slug column, but child tables are keyed by `entity_slug`; unless the DB cascades, renaming orphans menus/hours/photos/events, and the page then shows "No entity found" for the old slug. Help text warns it changes the public URL |
| Identity | Subtitle (`subtitle`) | text |
| Identity | Primary type (`entity_type`) | select of 11 hard-coded values (restaurant, coffee, dessert, bakery, activity, service, shopping, hotel, condo, vacation-rental, park); DB CHECK constraint |
| Identity | Subtype (`entity_subtype`) | text |
| Identity | Icon (`icon`) | text (emoji or name) |
| Identity | Description (`description`) | textarea 5 rows |
| Identity | Also appears on (`also_appears_on`) | multiselect of 7 hard-coded pages |
| Identity | Active (`is_active`) | checkbox "Visible on the public site" |
| Identity | Featured (`featured`) | checkbox |
| Contact | Phone (`phone`), Email (`email`), Website (`website_url`), Directions URL (`directions_url`), Call URL (`call_url`) | tel / email / url |
| Address | Address line 1/2 (`address_line_1`, `address_line_2`), City, State, ZIP (`zip`), Latitude, Longitude | text / number step any |
| Booking & ordering | Booking URL (`booking_url`), Reservation URL (`reservation_url`), Order URL (`order_url`), Menu URL (`menu_url`) | url |
| Booking & ordering | Menu PIN (`menu_pin`) | text; the PIN an owner uses to edit their menu without an account (stored and shown in plain text to the admin) |
| Social | Instagram, Facebook, TikTok (`social_instagram`, `social_facebook`, `social_tiktok`) | url |
| Imagery | Hero image URL (`hero_image_url`), Logo URL (`logo_url`) | URL box + preview (no upload) |
| Reputation & pricing | Rating (`rating`, 0-5), Review count (`review_count`), Price range (`price_range`, `$`..`$$$$`) | number / number / select |
| Activity details | Price from, Price to (money), Price unit, Duration text, Duration label, Capacity min/max, Minimum age, Booking advance (days) | `price_from`, `price_to`, `price_unit`, `duration_text`, `duration_label`, `capacity_min`, `capacity_max`, `minimum_age`, `booking_advance_days` |
| Stay details | Bedrooms min/max, Sleeps min/max, Check in, Check out | `bedrooms_min`, `bedrooms_max`, `sleeps_min`, `sleeps_max`, `check_in_time`, `check_out_time` |
| Positioning | Known for (`known_for`, tags), What makes it different (textarea), Highlights, Good for, Secondary subtypes (tags) | `known_for`, `what_makes_it_different`, `highlights`, `good_for`, `secondary_subtypes` |

Sends outward: No. Status: OK (code). Not live-tested for Info save (only create was tried, which fails); note Info shares the same `known_for` tag control as the failing create form, so check array handling on save too.

### Tab 2 - Hours (`tabs/HoursTab.jsx`)

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Per day (Sun-Sat): Opening time input, Closing time input, Closed checkbox | Edit the week locally; Closed greys the times | none until Save | - | No | OK (code) |
| Copy first open day to all | Copies the first open day's times (or Sunday) to all 7 days | none (local) | - | No | OK (code) |
| Save hours | Replaces the whole week | `PUT /api/admin/gcr/entities/:slug/hours` `{hours:[7 rows]}` -> `routes/admin.js:437` | `entity_hours` (delete all rows for slug, then insert 7; not transactional - an insert failure leaves the week empty) | No | OK (code) |
| Happy hour form: Days (`hh_days`), Starts (`hh_start`), Ends (`hh_end`), Description (`hh_description`); button Save happy hour | Sets the happy-hour schedule line shown on the page | `PUT /api/admin/gcr/entities/:slug/happy-hour` -> `routes/admin.js:702` | `entity` (hh_* columns) | No | OK (code) |

### Tab 3 - Photos (`tabs/PhotosTab.jsx`)

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Upload files (multi-select image picker) | Uploads each file; the API stores it and creates the gallery row | `POST /api/admin/gcr/upload-image` (multipart `image`, `entity_slug`) -> `routes/admin.js:1842` | Supabase Storage bucket `entity-media`; `entity_photos` (url, image_path, sort_order = next); later async `ai_description`, `ai_tags`, `ai_analyzed_at` | Yes - fires a background vision-AI call (Anthropic) on each uploaded photo, fire-and-forget | OK (code) |
| Add by URL (opens modal) | Opens a modal | - | - | No | OK (code) |
| Modal fields: Photo URL (`url`, required), Caption (`caption`), Cover photo (`is_cover`), Sort order (`sort_order`); buttons Add photo / Cancel | Adds a gallery row pointing at that URL | `POST /api/admin/gcr/entities/:slug/photos` -> `routes/admin.js:856` | `entity_photos` | No (URL stored as-is, not fetched) | OK (code) |
| Photo card: Set as hero | Copies that photo's url (and `image_path`) into the entity's hero image | `PATCH /api/admin/gcr/entities/:slug` `{entity:{hero_image_url, hero_image_path}}` | `entity` | No | OK (code); `hero_image_path` column existence not verified |
| Photo card: Delete | Confirm, then removes the row | `DELETE /api/admin/gcr/photos/:id` -> `routes/admin.js:865` | `entity_photos` (row only; the storage file is not deleted) | No | OK (code) |
| (display) Cover badge, caption, count in the title | Read only | - | - | No | - |

The `is_cover` flag is saved but "Set as hero" is what drives the public hero; the two are independent.

### Tab 4 - Tags (`tabs/TagsTab.jsx`)

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Tag name input (Enter adds) | Draft tag text | none | - | No | OK (code) |
| Category select (5 hard-coded: amenity, cuisine, vibe, perfect-for, feature, plus any category already on the entity) | Category for the new tag | none | - | No | OK (code) |
| Add tag | Adds to the local list (ignores same name+category duplicates) | none | - | No | OK (code) |
| Chip x button | Removes a tag from the local list | none | - | No | OK (code) |
| Save tags (header) | Replaces all tags with the list | `PATCH /api/admin/gcr/entities/:slug` `{tags:[{tag_name, tag_category}]}` | `entity_tags` (delete all, insert) | No | DEFECT by design: disabled when the list is empty because the API only replaces when the array is non-empty, so you can never clear every tag; a warning says so. Note also the tag delete is not checked for error |
| "Unsaved" badge | Shows pending count | - | - | No | - |

### Tab 5 - Features (`tabs/FeaturesTab.jsx`)

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| 20 toggle chips (aria-pressed), grouped: Service (serves_breakfast, serves_brunch, serves_lunch, serves_dinner, dine_in, takeout, delivery, reservable), Bar (serves_beer, serves_wine, serves_cocktails), Atmosphere (outdoor_seating, live_music, good_for_groups, good_for_kids, pet_friendly), Property (pool, parking) | Flip a yes/no feature locally | none | - | No | OK (code) |
| Save features | Writes all 20 booleans | `PATCH /api/admin/gcr/entities/:slug` `{entity: flags}` | `entity` | No | OK (code) |

Hard-coded list: `FEATURE_FLAGS` in `entitySchema.js` (restaurant-centric; no per-industry flags).

### Tab 6 - Content (`tabs/ContentTab.jsx`)

Reads `GET /api/menu-editor/:slug/data` (`routes/menu-editor.js:218`, PIN/admin auth; returns full menu/drink/happy-hour sections with items), plus `GET /api/admin/gcr/events?slug=&limit=500` (`admin.js:747`) and `GET /api/admin/gcr/specials?slug=&limit=500` (`admin.js:820`). Sub-tab bar with live counts: Menu, Drinks, Happy hour, Events, Specials.

Shared `SectionedItemsEditor` controls (Menu / Drinks / Happy hour):

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload the editor payload | `GET /api/menu-editor/:slug/data` | - | No | OK (code) |
| Add section | Modal: Section name (required), Sort order; Menu adds Available days (multiselect), Available from, Available until, Active; button Create section | menu: `POST /api/admin/gcr/entities/:slug/menu-sections` (`admin.js:546`); drinks: `.../drink-sections` (`:668`); happy hour: `.../hh-sections` (`:711`) | `menu_sections` / `drink_sections` / `happy_hour_sections` | No | OK (code) |
| Section: Edit | Same modal prefilled; Save section | `PUT /api/admin/gcr/menu-sections/:id` (`:564`), `drink-sections/:id` (`:616`), `hh-sections/:id` (`:618`) | same tables | No | OK (code) |
| Section: Delete | Confirm, deletes the section (and its items) | `DELETE .../menu-sections/:id` (`:579`), `drink-sections/:id` (`:617`), `hh-sections/:id` (`:619`) | same tables (+ items) | No | OK (code) |
| Section: Add item/drink | Modal for an item (fields below); Add | `POST /api/admin/gcr/entities/:slug/menu-items` (`:621`), `drink-items` (`:677`), `hh-items` (`:720`); body includes `section_id` | `menu_items` / `drink_items` / `happy_hour_items` | No | OK (code) |
| Item: Edit | Same modal prefilled; Save changes | `PUT .../menu-items/:id` (`:646`), `drink-items/:id` (`:686`), `hh-items/:id` (`:729`) | same | No | OK (code) |
| Item: Delete | Confirm, deletes | `DELETE .../menu-items/:id` (`:660`), `drink-items/:id` (`:694`), `hh-items/:id` (`:737`) | same | No | OK (code) |

Item fields: Menu: Item name (req), Description, Price, Market price (`has_market_price`), Tags, Image URL, Available, Featured, Catch of the day, On tap, Sort order. Drinks: Drink name, Description, Price, Image URL. Happy hour: Item name, Description, Happy hour price, Regular price (`original_price`), Image URL.

Events and Specials sub-tabs (`EntityRowList`):

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh / Add event / Add special (and empty-state Add button) | Opens the modal | - | - | No | OK (code) |
| Row: Edit | Modal prefilled; Save changes | `PUT /api/admin/gcr/events/:id` (`:769`) / `specials/:id` (`:842`); `entity_slug` and `entity_name` injected from the editor | `entity_events` / `entity_specials` | No | OK (live, via global screens) |
| Modal Add event / Add special | Create | `POST /api/admin/gcr/events` (`:763`) / `specials` (`:836`) | same | No | OK (live, via global screens) |
| Row: Delete | Confirm, delete | `DELETE .../events/:id` (`:811`) / `specials/:id` (`:848`) | same | No | OK (live) |

Fields: see A-Content sections C1 (Events) and C4 (Specials) - same schemas (`lib/contentSchemas.js`).

Known issue (live): the Menu Builder section (not in this doc) reads the public 120-second-cached `GET /api/gcr/entity/:slug`, so edits show up late there; this tab uses the uncached editor payload so it does not have that delay.

### Tab 7 - Sections (`tabs/SectionsTab.jsx`)

For tours, services, stays (flexible content blocks). Reads `GET /api/admin/entities/:slug/sections` (`admin.js:1348`; tables `entity_sections`, `entity_section_items`). Every edit re-sends the whole list: `POST /api/admin/entities/:slug/sections` (`admin.js:1362`) deletes all items and sections for the slug, then re-inserts; not transactional and a section whose insert fails is silently skipped (`continue`) - a failure mid-way can lose data.

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | `GET .../entities/:slug/sections` | - | No | OK (code) |
| Clear all (visible only if there are sections) | Confirm "Clear everything"; removes all | `DELETE /api/admin/entities/:slug/sections` (`admin.js:1426`) | `entity_section_items`, `entity_sections` | No | OK (code) |
| Add section (header and empty state) | Modal: Section name (req), Section type (req; 9 hard-coded: tour_types, whats_included, highlights, policies, service_packages, what_we_do, faqs, room_types, amenities), Sort order; Save | replace-all POST | `entity_sections` + items | No | OK (code) |
| Section: Add item | Modal: Item name (req), Description, Price from, Image URL; Save | replace-all POST | `entity_section_items` | No | OK (code) |
| Section: Edit | Modal prefilled; Save | replace-all POST | `entity_sections` | No | OK (code) |
| Section: Delete | Confirm; removes section and items | replace-all POST | same | No | OK (code) |
| Item: Edit / Delete | Modal / confirm | replace-all POST | `entity_section_items` | No | OK (code) |

Gap: `routes/admin.js:1402` and the matching item route (`PATCH /gcr/sections/:id/image`, `/gcr/section-items/:id/image`) exist for banner photos but the dashboard never calls them (no upload in this tab). The form also lacks fields the table has (subtitle, price_to, price_label, duration, icon); they are preserved on round trip only because the edit spreads the existing object.

### Tab 8 - Details (`tabs/CollectionsTab.jsx`)

Ten sub-tabs, each a `CrudSection` (Refresh, Add <x>, row Edit, row Delete). All writes pinned to the slug in the path. Handler lines in `routes/admin.js`.

| Sub-tab | List / create | Update / delete | Fields (form) | Table |
| --- | --- | --- | --- | --- |
| Pricing | `GET/POST .../entities/:slug/pricing-items` (`:2408` / `:2429`) | `PUT/DELETE /gcr/pricing-items/:id` (`:2439/:2445`) | Item (req), Tier, Price, Unit, Duration, Minimum age, Description, Sort order | `pricing_items` (by `entity_id`) |
| What's included | `.../whats-included` (`:2415` / `:2452`) | `/gcr/whats-included/:id` (`:2462/:2468`) | Item (req), Icon, Sort order | `whats_included` |
| Requirements | `.../requirements` (`:2422` / `:2522`) | `/gcr/requirements/:id` (`:2532/:2538`) | Requirement (req), Applies to, Detail, Sort order | `requirements` |
| FAQs | `.../faqs` (`:2743` list merges two tables / `:2475` create) | `/gcr/faqs/:id` (`:2488/:2510`) | Question (req), Answer (req), Category, Sort order | `faqs` and legacy `entity_faqs` |
| Schedules | `.../schedules` (`:2773/:2779`) | `/gcr/schedules/:id` (`:2787/:2793`) | Label (req), Type, Start, End, Duration, Days, Notes, Active, Sort order | `activity_schedules` |
| Secondary hours | `.../secondary-hours` (`:2738/:2752`) | `/gcr/secondary-hours/:id` (`:2760/:2766`) | Hours for (req), Day (req, Sun-Sat 0-6), Opens, Closes, Closed this day, Description | `entity_secondary_hours` |
| Team | `.../team` (`:2800/:2806`) | `/gcr/team/:id` (`:2814/:2820`) | Name (req), Role, Specialty, Years of experience, Bio, Photo URL, Sort order | `entity_team_members` |
| Reviews | `.../reviews` (`:2827/:2833`) | `/gcr/reviews/:id` (`:2841/:2847`) | Reviewer (req), Rating 1-5 (req), Title, Source, Review, Approved for public display | `entity_reviews` |
| Policies | `.../policies` (`:2854/:2860`) | `/gcr/policies/:id` (`:2868/:2874`) | Policy (req), Type, Detail | `entity_policies` |
| Blog | `.../blog` (`:2881/:2887`) | `/gcr/blog/:id` (`:2895/:2901`) | Title (req), Slug, Excerpt, Body, Cover image URL, Published at | `entity_blog_posts` |

Every row action sends outward: No. Status for all ten: OK (code); not live-tested. Gaps: Reviews write real-looking reviews that appear publicly; no moderation or "source verified" control. Reviews/policies/blog list routes return a bare array while other lists return objects - the front end unwraps by key and falls back, so this works but is inconsistent.

### Tab 9 - Pages (`tabs/PagesTab.jsx`)

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Primary type select (not set + 11 hard-coded types) | Sets `entity_type`, which decides the main public page | none until Save | - | No | OK (code) |
| 7 page chips (Restaurants, Coffee & Sweets, Things To Do, Services, Shopping, Staying, Public Spots); the primary page is locked "primary" | Toggle extra pages the business also appears on | none until Save | - | No | OK (code) |
| Save placement | Writes both | `PATCH /api/admin/gcr/entities/:slug` `{entity:{entity_type, also_appears_on}}` | `entity` | No | OK (code) |

Hard-coded: `TYPE_TO_PAGE` map (11 types to 7 pages) duplicated in this file and not read from the API.

### Tab 10 - Listing Data (`tabs/AttributesTab.jsx`)

Shows the Booking `AttributesPanel` (same component used in Booking). Link "Try a search against them" -> `/booking/match`. Controls inside (read from `booking/AttributesPanel.jsx`): capability chips, per-capability Add / Edit / Remove rows and a single-row save, species quick-add.
API: `GET /api/admin/platform/listing/:slug`, `GET .../capabilities`, `PUT .../listing/:slug/operations`, `POST .../listing/:slug/:capability`, `PATCH /api/admin/platform/row/:capability/:id`, `DELETE` same, plus `profile-rows/fish-species` (`admin.js:2673/2681`). Handlers live in `routes/admin-platform.js` (documented with Booking). Writes to the capability's own table (varies per capability: units, vessels, trips, gear, packages, spaces...). Sends outward: No. Status: OK (code), not live-tested in this pass.

### Tab 11 - Calendar (`tabs/CalendarTab.jsx`)

Read-only. Shows `BusinessCalendarPanel`: Month navigation, Reload, day click (opens day detail, Close). API: `GET /api/admin/platform/business-calendar/:slug?month=`. Links: "Open as its own page" -> `/booking/calendar/:slug`, "Embed it on their website" -> `/booking/website-calendar`. Writes to: none. Sends outward: No. Status: OK (code).

Connections: Businesses (A1), Claims (A6), Sign-ups (A7), Events/Specials (C1/C4), Seo (C9), Facts (A5, "open business" opens Facts not the editor), Platform > Business Logins, Booking (listing data and calendar), Menu Builder (same menu tables, different read path).
Hard-coded: ENTITY_TYPES, GCR_PAGES, FEATURE_FLAGS, SECTION_TYPES, DEFAULT_CATEGORIES (tags), TYPE_TO_PAGE.
Gaps: no way to create a business from this screen (Add lives only on A1, and is broken); Reindex is a stub; no undo; no audit trail of edits; Slug rename risk; Tags cannot be cleared; hours and sections writes are delete-then-insert.

---

## A3. Business Profiles

- Route: `/directory/profile` (picker) and hidden `/directory/profile/:slug` (id `gcr-business-profile`) - `src/modules/directory/BusinessProfile.jsx` (+ `BusinessAppsPanel.jsx`)
- Purpose: A schema-driven mirror of the business's own owner dashboard. The API discovers every table that has an `entity_slug` column (live schema) and the screen renders each as a section; any row in any such table is editable.
- Status overall: **BROKEN on the live build** - throws `ReferenceError: Cannot access 'de' before initialization` (minified, `BusinessProfile-CLXVDohr.js`) at both viewports, caught by the section-crash boundary (message plus Retry). **FIX PENDING**: fixed on branch (per the live report); not in the deployed build, so no control below could be exercised live. All statuses below are therefore OK (code) at best.

Data shown:

| Field | API | Handler | DB |
| --- | --- | --- | --- |
| Picker list (name, subtype/type, city, slug; first 400 after search) | `GET /api/admin/gcr/entities` | `admin.js:188` | `entity` |
| Header: name, sections-with-data, total rows, tables searched, entity type, city; section nav with row counts; module chips ("Its own sections") | `GET /api/admin/gcr/profile/:slug?rows=0` (and `&include_empty=true` for the "not used" catalogue) | `routes/business-profile.js:161` | every slug-keyed table (discovered live), `entity`, `entity_modules` |
| Section rows | `GET /api/admin/gcr/profile/:slug/:table` | `business-profile.js:301` (table validated against live schema, filtered `entity_slug = :slug`) | the chosen table |
| Analytics pane (views, clicks, saves, swipes, times shown, three rates, views-per-day sparkline, click breakdown, coverage notes) | `GET /api/admin/analytics/entity/:slug?days=30` | `routes/admin-analytics.js:92` | analytics event tables |
| Apps panel | `GET /api/admin/businesses/:id/modules` (`:id` is `entity.id`) | `admin.js:3953` | `module_catalog`, `entity_modules` |

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Picker: search box | Filters the business list client-side (name/slug/city) | none | - | No | OK (code) |
| Picker: business button | Opens `/directory/profile/<slug>` | none | - | No | OK (code) |
| All businesses (header) | Back to the picker | none | - | No | OK (code) |
| Open dashboard (header) | Mints an admin pass and opens the owner dashboard in a new tab; if the API says 501/404/405 it falls back to a legacy `?business=` URL which does not auto-sign-in | `POST /api/admin/impersonate` | `admin_impersonation_audit` | Yes - new tab with signed pass | OK (code) |
| Show what is missing / Hide empty | Toggles `include_empty` so zero-row tables are listed | `GET .../profile/:slug?rows=0&include_empty=true` | - | No | OK (code) |
| Open owner dashboard (header) | Second impersonation button (duplicate of "Open dashboard", different helper) | `POST /api/admin/impersonate` | `admin_impersonation_audit` | Yes - new tab | OK (code); DEFECT: two buttons do the same thing |
| Refresh | Clears the row cache and reloads | profile GET | - | No | OK (code) |
| Apps panel: Refresh | Reload apps | `GET /api/admin/businesses/:id/modules` | - | No | OK (code) |
| Apps panel: Install / Uninstall per app (core apps have no Uninstall) | Turns an app (module) on or off for this business | `POST /api/admin/businesses/:id/modules` `{key, enabled}` (`admin.js:3982`) | `entity_modules` | No | OK (code); the panel disables buttons and shows "Pending API" if the route 404s |
| Inner nav toggle (hamburger, mobile) | Opens the section drawer | none | - | No | OK (code) |
| Nav: Analytics | Shows the analytics pane | analytics GET | - | No | OK (code) |
| Nav: "+ Add a section" (with count of unused tables) | Opens the "Add a section" modal | none | - | No | OK (code) |
| Nav: section buttons grouped by derived group, sorted by total rows | Opens that table; rows load on open | `GET .../profile/:slug/:table` | - | No | OK (code) |
| Analytics: Refresh | Reload stats | analytics GET | - | No | OK (code) |
| Section card: Add | New row in this table (disabled until rows have loaded) | opens row editor | - | No | OK (code) |
| Section card: Edit (single-row table) / row Edit (multi-row DataTable, 25 per page, search) | Opens the row editor | none | - | No | OK (code) |
| Row editor (modal, form generated from the table's column types; hides id, entity_slug, entity_id, site_id, created_at, updated_at): fields shown are those this business already uses; "+ Add a field (N not used yet)" reveals the rest with a "Find a field" box and Done | Save changes / Add row; Cancel; Delete (existing rows only, no confirm dialog beyond the click) | create `POST /api/admin/gcr/profile/:slug/:table` (`business-profile.js:427`; slug forced from URL); update `PATCH .../profile/:slug/:table/:id` (`:397`; pinned to id AND slug); delete `DELETE` (`:449`) | the chosen slug-keyed table (any of ~100+ tables) | No | OK (code). API returns `ignored` field names; the toast lists them. DEFECT risk: Delete has no confirm |
| Ingest: "Fill from a website or listing" (opens panel) | Opens the importer | none | - | No | OK (code) |
| Ingest: URLs textarea (up to 8 used), notes textarea (4,000 chars), Close, Read and propose | The API fetches each URL, sends the text with the table's real columns to an AI model and returns proposed rows; nothing is saved | `POST /api/admin/gcr/ingest/:slug/:table` -> `routes/ingest.js:127` | nothing (proposals only) | **Yes** - the API fetches the pasted external URLs and calls the Anthropic API (`INGEST_MODEL`, default a Claude model). 503 if `ANTHROPIC_API_KEY` unset | OK (code), costs money per run |
| Ingest: "Review & add" per proposed row | Opens the row editor pre-filled with the proposal; saving there writes it | then the create call above | the chosen table | No | OK (code) |
| "Add a section" modal: search box + one chip per unused table | Starts the first row in a table the business has never used | opens row editor | - | No | OK (code) |

Connections: opened from the Directory picker only (the sidebar entry opens the picker, not the businesses list); links to the owner dashboard; Apps panel overlaps the App Store group (`entity_modules`).
Hard-coded: none for sections (by design), but field ordering list (`FIRST`) and the "dull column" list; `?days=30`; picker shows first 400 results only.
Gaps: crash on live; `profile.run()` is called after saves (uses `useAsync` API); no way to delete a whole section/table at once; edits bypass any per-table business rules the owner dashboard enforces (it is a raw column editor).

---

## A4. Site Editor

- Route: `/directory/site-editor` (id `gcr-site-editor`) - `src/modules/directory/SiteEditor.jsx`
- Purpose: Edit the public homepage hero text/image/button and the category tiles that link to each category page.
- Data shown:

| Field | API | Handler | DB |
| --- | --- | --- | --- |
| Hero (headline, subheadline, background image, button text, button URL) | `GET /api/admin/settings/site_hero` | `routes/admin-settings.js:63` | `platform_settings` (key `site_hero`, JSON value) |
| Category tiles (thumb, Tile, Page, Category, Order, Active) | `GET /api/admin/gcr/category-cards` | `admin-settings.js:266` (503 if table missing) | `category_cards` |

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Hero card: Reload | Re-reads the hero JSON | `GET /api/admin/settings/site_hero` | - | No | OK (code) |
| Hero form fields: Headline, Subheadline, Background image (URL + preview), Button text, Button URL; **Save settings** | Saves the hero JSON | `PUT /api/admin/settings/site_hero` -> `admin-settings.js:79` (upsert on key) | `platform_settings` | No (public site reads it later) | OK (code); the card refuses to draw the form after a non-404 load failure so a bad load cannot blank the hero |
| Category tiles: Refresh | Reload tiles | GET category-cards | - | No | OK (live) |
| Category tiles: Add tile (header and empty state) | Modal: Title (req), Page (select of 7), Category, Image URL, Link URL, Sort order, Active; Create | `POST /api/admin/gcr/category-cards` -> `admin-settings.js:283` | `category_cards` | No | OK (live) - but DEFECT: blank Sort order returns 400 not-null violation on `sort_order`; works with a number (tested with 99) |
| Row: Edit | Same modal; Save changes | `PUT /api/admin/gcr/category-cards/:id` -> `:294` | `category_cards` | No | OK (live) |
| Row: Delete | Confirm; delete | `DELETE /api/admin/gcr/category-cards/:id` -> `:308` | `category_cards` | No | OK (live) |
| Page rails card: "Open page rails" link | Goes to `/content/rails` | none | - | No | OK (code) |
| Warning notice | Shown only if the API answers 503 (table missing) | - | - | No | Not triggered live |

Connections: Page Rails (C6); public site. Hard-coded: the 7 GCR pages in the tile Page select (`GCR_PAGES`); settings key `site_hero`.
Gaps: no tile reorder control other than typing a number; page text says "manual rails" while Rails now writes "sponsored" (see C6); hero has no preview.

---

## A5. Facts

- Route: `/directory/facts` (id `gcr-facts`) - `src/modules/directory/Facts.jsx`
- Purpose: Curate structured facts about businesses (e.g. "has parking"): answer unknowns by hand, approve or reject AI-proposed answers, see per-fact completeness.
- Data and handlers: all in `routes/facts-curation.js` (admin router, mounted `/api/admin/facts`) and `routes/facts.js`; tables from `lib/factCuration.js`, `lib/factEvidence.js`, `lib/factProposer.js`.

| Tab | Shows | API | Handler | DB |
| --- | --- | --- | --- | --- |
| Fill in | Open questions grouped by domain for the picked business | `GET /api/admin/facts/questions?slug=` | `facts-curation.js:42` | view `fact_gaps` (+ registry tables) |
| Review queue | Rows of proposed answers: Business, Fact, Proposed value, Confidence, Note, Proposed date | `GET /api/admin/facts/proposed` | `:53` | `fact_observations` (status = review) |
| Evidence & propose | Evidence items (label, source, text) the model would read, with counts | `GET /api/admin/facts/evidence?slug=` | `:67` | tables listed in `fact_evidence_sources` |
| Coverage | Fact, Domain, Known, Yes, No, Depends, Own, Inherited, Computed | `GET /api/facts/coverage` | `routes/facts.js:55` | view `fact_coverage` |

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Tab bar (Fill in, Review queue, Evidence & propose, Coverage) | Switch view | none | - | No | OK (code) |
| Business picker (Fill in and Evidence tabs only; shared selection) | Choose the business | none | - | No | OK (code) |
| Fill in: per-question input (bool select Unanswered/Yes/No; choice select; text or number input) | Enter an answer locally | none until Save | - | No | OK (code) |
| Fill in: Depends / Not sure buttons per question | Mark the answer "maybe" or "unknown" instead of a value (toggle) | none until Save | - | No | OK (code) |
| Fill in: Save N answers | Sends all answers entered | `POST /api/admin/facts/answers` `{slug, answers:[{fact, value|maybe|unknown}]}` -> `facts-curation.js:48` | `fact_observations` (recorded as an administrator's answer, actor admin) | No | OK (code); server errors list per-fact reasons in a red notice |
| Fill in: Clear | Discards the local draft | none | - | No | OK (code) |
| Review queue: business slug button | Selects that business and switches to Fill in | none | - | No | OK (code) |
| Review queue: Approve | Confirms the AI proposal so it counts | `POST /api/admin/facts/proposed/:id` `{approve:true}` -> `:57` | `fact_observations` (status to confirmed, reviewer, time) | No | OK (code) |
| Review queue: Reject (confirm dialog) | Marks it rejected | same with `approve:false` | `fact_observations` | No | OK (code) |
| Review queue: search | Filters rows | none | - | No | OK (code) |
| Evidence & propose: Propose answers | Reads the evidence and asks an AI model to propose answers for still-unknown facts; results wait in the review queue | `POST /api/admin/facts/propose` `{slug}` -> `:78` | `fact_extraction_runs` (run log), and proposals into `fact_observations` | **Yes** - calls an AI model (cost per run) | OK (code) |
| Coverage: search | Filters facts | none | - | No | OK (code) |

Connections: Entity Editor (same business); Owner dashboard (owners answer the same questions at `/api/business/facts`); public `/api/facts` search.
Hard-coded: none; questions and choices come from registry tables. Tab ids only.
Gaps: no "unanswer / edit an approved fact" control; proposal results are lost on reload (only the queue persists); no bulk approve; no cost display for Propose.

---

## A6. Claims

- Route: `/directory/claims` (id `gcr-claims`) - `src/modules/directory/Claims.jsx`
- Purpose: Review owners' requests to take control of an existing listing; approving links the owner.
- Data shown: `GET /api/admin/gcr/claims` -> `routes/admin.js:2249` -> table `business_claims` (all columns, newest first, no paging). Columns: Business (`business_name` + `entity_slug`), Contact, Email, Phone, Status badge, Submitted. Stat tiles Pending / Approved / Rejected.

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | `GET /api/admin/gcr/claims` | - | No | OK (live) |
| Status filter select (All statuses, Pending, Approved, Rejected) | Filter rows | none | - | No | DEFECT (live): the public claim form stores status `new`; the deployed UI maps only missing status to pending, so 2 real `new` claims showed 0 Pending / 0 Approved / 0 Rejected and no Approve/Reject buttons. **FIX PENDING**: working-tree `Claims.jsx` (uncommitted) adds `claimStatus()` mapping `new` to pending; matching change in `Overview.jsx` |
| Search box, column sort, pager | Filter/sort | none | - | No | OK (live) |
| Row: Open (only if `entity_slug`) | Opens the Entity Editor for the listing | none | - | No | OK (code) |
| Row: Approve (only if pending) | Sets status approved with no notes and, server-side, links the owner (see below) | `PATCH /api/admin/gcr/claims/:id` `{status:'approved'}` -> `admin.js:2259` | `business_claims`; then `entity_owners` upsert and `users` update (if the claimant already has an auth account) OR a new `business_invites` row | **Yes** - when the claimant has no account yet, the API emails them an invite ("Your claim for X was approved... Set Up Your Account") via `utils/email`. No confirm dialog before sending | OK (code); not run on live (real data) |
| Row: Reject (only if pending) | Sets status rejected | same with `rejected` | `business_claims` | No | OK (code) |
| Row: Review (opens modal) | Shows contact, email, phone, role, message and a decision form | none | - | No | OK (code) |
| Modal form: Decision select (Pending / Approved / Rejected, required), Notes textarea; **Save decision** / Cancel | Saves status and notes (approving here also triggers the owner link/invite email) | `PATCH /api/admin/gcr/claims/:id` `{status, notes}` | same as above | Yes (invite email on approve) | OK (code) |

Server detail (`admin.js:2259`): `link_owner:false` in the body would skip owner linking, but the dashboard never sends it, so every approval links/invites. If the user exists with an auth id: upsert `entity_owners` (role owner) and set `users.entity_id/entity_slug`. Otherwise: `createBusinessInvite` (7-ish days TTL, `INVITE_TTL_DAYS`) and an email send; `send_error` and `claim_url` are returned but the dashboard ignores them (so a failed email is invisible).
Connections: Entity Editor; Overview "Pending claims" tile; Sign-ups (A7) is the other review queue; Platform > Business Logins for manual invites.
Hard-coded: `CLAIM_STATUSES` (pending/approved/rejected), tone map.
Gaps: no email-failure feedback; no `new` status in the filter; no paging; claims fields assumed (`business_name`, `contact_name`).

---

## A7. Sign-ups

- Route: `/directory/signups` (id `gcr-signups`) - `src/modules/platform/Signups.jsx` (file lives under platform/)
- Purpose: Self-registered businesses (created hidden) wait here; approving makes the listing public.
- Data shown: list `GET /api/admin/signups` -> `routes/admin-signups.js:25` (table `business_signups`, newest first, limit 200); detail `GET /api/admin/signups/:id` -> `:51` (signup plus the current `entity` row). Columns: Business (`submitted_name`, `entity_slug`), Phone, Similar (duplicate count badge), Status, Signed up. Stat tiles Waiting / Approved / Rejected (counted from the loaded rows only).

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | list GET | - | No | OK (code) |
| Status filter (Waiting default, Approved, Rejected, All) | Filter rows | none | - | No | OK (code) |
| Search, sort, pager; row click | Row click opens the review modal | none | - | No | OK (code) |
| Row: Approve (pending only) | Confirm "Approve and publish"; sets approved and makes the listing public | `PATCH /api/admin/signups/:id` `{status:'approved'}` -> `admin-signups.js:79` | `business_signups` (status, reviewed_at, reviewed_by); `entity` (`is_active`, `show_in_listings` true) | No email is sent; effect is public on the website | OK (code) |
| Row: Reject (pending only) | Sets rejected, no confirm; if it had been approved, the listing is hidden again | same `rejected` | `business_signups`; `entity` hidden if reversing approval | No | OK (code) |
| Row: Review | Opens the modal | detail GET | - | No | OK (code) |
| Modal (read-only block: phone, phone verified, email, website, listing, type, public now, reviewed by, notes; "Similar listings" list with Open buttons; warning if possible duplicates) | Lets you check for counterfeits | detail GET | - | No | OK (code) |
| Modal: Open this listing / similar listing Open | Goes to the Entity Editor | none | - | No | OK (code) |
| Modal form: Decision select (pending/approved/rejected), Notes; **Save decision** / Cancel | Same PATCH with notes | `PATCH /api/admin/signups/:id` | same | No | OK (code) |

Connections: Claims (A6) (different purpose); Entity Editor; the intake that creates the sign-up (owner phone sign-up, outside this doc).
Hard-coded: statuses; default filter "pending".
Gaps: approving does not notify the owner; "Reject" has no reason prompt; no pagination beyond 200.

---

## A8. Page modules

- Route: `/directory/page-modules` (id `page-modules`) - `src/modules/directory/PageModules.jsx`
- Purpose: Control which blocks (modules) a business page can show: the global catalogue of module types and a per-business force on/off.
- Live status: on the deployed bundle the route showed "Page not found / That section does not exist" (expected: the deployed dashboard predates this section; the API side exists - `routes/admin-page-modules.js`, mounted `/api/admin/page-modules`, `server.js:358`). No controls could be exercised live.
- Data shown:

| Tab | Shows | API | Handler | DB |
| --- | --- | --- | --- | --- |
| Catalog | Each type: label, key, default on/off, admin only, order, entity types, source tables, description | `GET /api/admin/page-modules/types` | `admin-page-modules.js:34` | `page_module_types` |
| Business | Modules for one business: label, key, on/off, admin-only, forced vs default, order | `GET /api/admin/page-modules/entity/:slug` | `:74` | `page_module_types` + `entity_page_modules` (effective layout via `lib/pageModules`) |

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Catalog / Business buttons (header) | Switch tab | none | - | No | OK (code) |
| Catalog: Edit / Close per type | Opens the inline editor | none | - | No | OK (code) |
| Type editor: Label (req), Description, Entity types (comma separated), Default on, Admin only, Order (whole number); Save / Cancel | Edits the catalogue entry for every business | `PATCH /api/admin/page-modules/types/:key` -> `admin-page-modules.js:49` | `page_module_types` | No (changes public page layout) | OK (code) |
| Business: slug text box + Load | Loads a business by typing its slug (not a picker) | `GET .../entity/:slug` | - | No | OK (code) |
| Business: Force off / Force on per module | Overrides the default for this business | `PUT /api/admin/page-modules/entity/:slug` `{modules:[{module_key, enabled}]}` -> `:81` | `entity_page_modules` | No | OK (code) |
| Business: Reset (only if forced) | Removes the override | `PUT` `{modules:[{module_key, reset:true}]}` | `entity_page_modules` (delete) | No | OK (code) |

Unavailable handling: 404/405/503 shows "API route not available yet" (the 503 is the API's `layout_unavailable` when its tables are missing).
Connections: public layout route `/api/gcr/entity/:slug/layout` and owner `/api/business/layout`; Entity Editor.
Hard-coded: none; contract in `docs/PAGE_MODULES_ADMIN_API.md`.
Gaps: Business tab uses a free-text slug instead of the picker; no create/delete of module types (PATCH only).

---

# PART B - CONTENT

---

## C1. Events

- Route: `/content/events` (id `gcr-events`) - `src/modules/content/Events.jsx`
- Purpose: Every event across all businesses; create, edit, delete, fix event types.
- Data: `GET /api/admin/gcr/events?limit=2000` -> `routes/admin.js:747` -> `entity_events` (all rows, inactive too, ordered by date, capped 2000). Columns: image, Event, Business (name looked up from the entity list; clickable), Date, Time, Artist, Cover (or "Free"), Status (Live/Inactive + Weekly).

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Backfill types (header) | Guesses an `event_type` (karaoke, trivia, bingo, open_mic, drag_show, comedy, dj, happy_hour, brunch_event, wine/beer_tasting, kids_event, festival, tournament, fundraiser, art_show, market, default live_music) for every event missing one, from name and description | `POST /api/admin/gcr/events/backfill-types` -> `admin.js:776` | `entity_events.event_type` (one UPDATE per event; no confirm) | No | OK (code); not run live |
| Refresh | Reload | list GET | - | No | OK (live) |
| Add event | Opens the modal | none | - | No | OK (live) |
| Business filter (EntityPicker in toolbar) | Filter rows to one business; also pre-selects the business for Add | none | - | No | OK (code) |
| Search, sort (default date asc), pager | Filter/sort | none | - | No | OK (live) |
| Business name link in a row | Opens the Entity Editor | none | - | No | OK (code) |
| Row: Edit | Opens the modal | none | - | No | OK (live) |
| Row: Delete | Confirm; delete | `DELETE /api/admin/gcr/events/:id` -> `:811` | `entity_events` | No | OK (live) |
| Modal: Business picker (required before the form appears) | Choose which business | none | - | No | OK (live) |
| Modal form fields: Event name (req), Description, Date, Start time, End time, Day of week (select Mon-Sun), Recurring ("Repeats weekly"), Cover charge, Artist name, Image URL (URL+preview), Active (default true); Create event / Save changes / Cancel | Creates/updates the event; `entity_slug` and denormalised `entity_name` are added by the screen | create `POST /api/admin/gcr/events` (`:763`); edit `PUT /api/admin/gcr/events/:id` (`:769`) | `entity_events` | No | OK (live): create (inactive honoured), edit, delete all persisted |

Connections: Entity Editor > Content > Events (same table); Bulk Events (C11) and Bulk Upload; public events feeds; Song Requests / Artists (the form's Artist is free text, not linked to the artist roster).
Hard-coded: limit 2000; day names; the backfill keyword list lives in the API.
Gaps: Artist is not a foreign key to Artists; `event_type` has no field in the form (only the backfill sets it); the two API PUT/POST handlers pass `req.body` straight to the table (any unknown column causes 500).

---

## C2. Artists

- Route: `/content/artists` (id `gcr-artists`) - `src/modules/content/Artists.jsx`
- Purpose: Roster of reusable performer profiles (admin table).
- Data: `GET /api/admin/artists` -> `routes/admin.js:1949` -> table `artists` (list key `artists`). Columns: photo, Artist (+ genre), Hometown, Spotify link ("Listen"), Active, Upload photo.

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh / Add artist / search / sort / pager | Standard CrudSection | list GET | - | No | OK (live) |
| Upload photo (per row; opens image file picker) | Uploads a file for that artist and sets `image_url` | `POST /api/admin/artists/:id/photo` multipart -> `admin.js:1978` | Storage bucket `entity-media` (path `artists/<id>-<ts>.<ext>`, upsert); `artists.image_url` | No | OK (code) |
| Row: Edit | Modal: Name (req), Genre, Hometown, Bio, Photo URL, Website, Spotify, Instagram, Facebook, TikTok, Active (default true); Save changes | `PUT /api/admin/artists/:id` -> `:1966` (whitelisted fields only; 400 "Nothing to change" if empty) | `artists` | No | OK (live) |
| Add artist (modal, same fields; Create) | Creates; slug auto-generated unique from name | `POST /api/admin/artists` -> `:1924` | `artists` | No | OK (live) |
| Row: Delete | Confirm; delete | `DELETE /api/admin/artists/:id` -> `:1991` | `artists` | No | OK (live) |

Connections: DEFECT/gap - Song Requests & Tips (C3) reads a different table, `artist_profiles` (`/api/artists`), not this `artists` roster; the two are unrelated, so an artist added here never appears there. Events use free-text artist names.
Hard-coded: none.
Gaps: roster is orphaned from events and from the request queue.

---

## C3. Song Requests & Tips

- Route: `/content/artist-profiles` (id `artist-profiles`) - `src/modules/content/ArtistProfiles.jsx`
- Purpose: See an artist's live song-request queue and tip totals; mark requests accepted/played/skipped.
- Data:

| Field | API | Handler | DB |
| --- | --- | --- | --- |
| Artist dropdown (name and genre) | `GET /api/artists` (public, no auth header sent) | `routes/artists.js:11` | `artist_profiles` (active only) |
| Queue rows (song, status, tip, requester, message, time) | `GET /api/artists/:slug/queue` (public, no auth) | `artists.js:145` | `song_requests` (excludes skipped and expired; oldest first) |
| Stats: Requests, Pending (status `submitted`), Tips (sum of `amount` for `payment_status = paid`) | computed client-side | - | - |

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Artist dropdown | Chooses the artist | queue GET | - | No | OK (code) |
| Refresh queue | Reload | queue GET | - | No | OK (code) |
| Per request: buttons Accepted, Played, Skip (the button for the current status is hidden) | Sets the request's status; Played stamps `played_at`, Skip stamps `skipped_at` (skipped rows then drop out) | `PATCH /api/artists/:slug/queue/:id` `{status}` -> `artists.js:181` (adminRequired; 400 on any other status) | `song_requests.request_status`, `played_at`, `skipped_at` | No | OK (code) |

Connections: Artists (C2) - separate table (see above); public song-request flow `/api/artists/:slug/request`.
Hard-coded: `QUEUE_STATUSES`, the three settable statuses.
Gaps: no "declined"; queue GET is public and returns fan names and notes to anyone who knows a slug; PATCH sends the admin token but the lists are fetched unauthenticated; no refund or payout view for tips.

---

## C4. Specials

- Route: `/content/specials` (id `gcr-specials`) - `src/modules/content/Specials.jsx`
- Purpose: All specials/offers across businesses.
- Data: `GET /api/admin/gcr/specials?limit=2000` -> `routes/admin.js:820` -> `entity_specials` (newest id first). Columns: image, Special, Business (link), Discount (discount_text, else "N% off"/"$N off"), When (days/day + start time), Ends, Status.

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh, Add special, Business filter (EntityPicker), search, sort, pager, business link, row Edit | As in Events | list GET | - | No | OK (live) |
| Row: Delete | Confirm; delete | `DELETE /api/admin/gcr/specials/:id` -> `:848` | `entity_specials` | No | OK (live) |
| Modal: Business picker, then fields: Special name (req), Description, Discount text, Discount type (Percent off / Amount off / Fixed price), Discount value, Days (text), Day of week, Start time, End time, Start date, End date, Image URL, Active (default true); Create special / Save changes | Create/update | `POST /api/admin/gcr/specials` (`:836`) / `PUT /api/admin/gcr/specials/:id` (`:842`) | `entity_specials` | No | OK (live) (create, edit, delete persisted) |

Connections: Entity Editor > Content > Specials; Bulk Upload "Specials"; public site.
Hard-coded: discount type options, limit 2000.
Gaps: no `event_type`-like category; discount fields not cross-validated with discount_text.

---

## C5. Ad Network (labelled "Ad Network", header "Ad network")

- Route: `/content/ads` (id `gcr-ads`) - `src/modules/content/Ads.jsx`
- Purpose: Rotating sponsored ads shown on free-tier QR menus and across the public site.
- Data: `GET /api/admin/gcr/ads` -> `routes/admin.js:3388` -> table `ads` (newest first). Columns: image, Advertiser (+ tagline), Badge, Link (button text), Weight, Active ("Serving"/"Paused").

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh, search, sort, pager | Standard | list GET | - | No | OK (live) |
| Add ad / row Edit modal: Advertiser (req), Tagline, Badge text, Image URL, Logo URL, Button text (default "Learn More" on create), Button URL, Weight (relative share of impressions; blank means 1), Active (default true) | Create / update | `POST /api/admin/gcr/ads` (`:3395`); `PUT /api/admin/gcr/ads/:id` (`:3415`) | `ads` | No (serves outward to the public site and QR menus) | OK (live) |
| Row: Delete | Confirm; delete | `DELETE /api/admin/gcr/ads/:id` (`:3434`) | `ads` | No | OK (live) |

Connections: Overview "Ads serving" tile reads the same list; QR menus (Menu group).
Hard-coded: none beyond default CTA text in the API.
Gaps: no impression/click counts shown; no schedule (start/end) fields, so an ad runs until deactivated.

---

## C6. Page Rails

- Route: `/content/rails` (id `gcr-rails`) - `src/modules/content/Rails.jsx`
- Purpose: Manage the carousels on each public page. A rail is either sponsored (hand-pinned businesses in slots) or algorithmic (fills itself).
- Data:

| Field | API | Handler | DB |
| --- | --- | --- | --- |
| Rails table (emoji+title+eyebrow, Page, Type badge, Limit, Order, Active) | `GET /api/admin/gcr/page-rails` | `routes/admin.js:3506` | `page_rails` |
| Slots (in modal) | `GET /api/admin/gcr/page-rails/:id/items` | `:3565` | `page_rail_items` |

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | list GET | - | No | OK (live) |
| Page filter select (All pages + Home + 7 category pages) | Filter | none | - | No | OK (code) |
| Add rail | Opens the rail modal (pre-selects filtered page) | none | - | No | OK (code) |
| Search, sort (default Order), pager | Standard | none | - | No | OK (live) |
| Row: Slots | Opens the slots modal (sponsored rails only; algorithmic shows "fills itself") | items GET | - | No | NOT TESTED (cannot create a sponsored rail in the deployed UI) |
| Row: Edit / Add rail modal fields: Page (req; Home + 7), Title (req), Eyebrow, Emoji, Rail type (req; Sponsored / Algorithmic in source), Algorithm (req when algorithmic; Top rated, Near you, For you, Newest in source), Category filter, Card limit (default 12), Sort order, Active (default true); Create rail / Save rail | Create / update | `POST /api/admin/gcr/page-rails` (`:3515`; requires page+title, `rail_type` in sponsored/algorithm, valid algorithm) / `PUT /api/admin/gcr/page-rails/:id` (`:3539`, no validation of type/algorithm) | `page_rails` | No (live public pages change) | STALE BUNDLE + DEFECT (see below) |
| Row: Delete | Confirm; delete | `DELETE /api/admin/gcr/page-rails/:id` (`:3558`) | `page_rails` (+ slots if cascade) | No | OK (live) |
| Slots modal: Add a business (EntityPicker), then slot form: Sort order, Badge text, Paid placement (`is_ad`), Starts at, Ends at; Pin to rail / Cancel | Pins a business to a sponsored rail (API checks the slug exists) | `POST /api/admin/gcr/page-rails/:id/items` (`:3572`) | `page_rail_items` | No | Not tested live |
| Slots: Edit (modal, same slot fields; Save slot) | Updates | `PUT /api/admin/gcr/page-rail-items/:id` (`:3593`) | `page_rail_items` | No | Not tested live |
| Slots: Remove | Confirm; delete | `DELETE /api/admin/gcr/page-rail-items/:id` (`:3608`) | `page_rail_items` | No | Not tested live |

Live findings:
- STALE BUNDLE: the deployed bundle's Rail type dropdown offers "manual" (the old word), which the API rejects (400 `rail_type must be 'sponsored' or 'algorithm'`); a blank type is also 400. Only type = algorithm with the algorithm typed as free text `top_rated` worked in the deployed UI; create/edit/delete then worked. The repo source already has the corrected selects (sponsored/algorithm, 4-value algorithm select) - needs a redeploy.
- DEFECT (API): `POST` ignores the form's Active toggle and forces `is_active: true`. A test rail went live on the public restaurants page for about 10 seconds.
- Not tested: pinning slots (needs a sponsored rail).

Connections: Site Editor (A4) links here; public `GET /api/gcr/page-rails/:page`; Ad Network is a separate system.
Hard-coded: RAIL_PAGES (Home + 7), RAIL_TYPES, ALGORITHMS, default card limit 12 (API).
Gaps: no drag-to-reorder; PUT accepts invalid type values; "near_you" and "for_you" need visitor context that the admin cannot preview; no live preview.

---

## C7. AI Config

- Route: `/content/ai-config` (id `ai-config`) - `src/modules/ai/AiConfig.jsx` (also appears in the AI Tools group elsewhere)
- Purpose: Choose which AI provider and model handles each named AI task.
- Data: `GET /api/admin/ai-config` -> `routes/admin.js:3618` -> `{configs, providers}`; `configs` from table `ai_provider_config` (ordered by task), `providers` is the constant `PROVIDERS` in `utils/ai-provider.js:216` (Anthropic, OpenAI, Google, Groq, Mistral, Ollama with model lists). Columns: Task, Provider, Model, Active, Notes. A second card lists providers and the first 6 model names each.

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | GET ai-config | - | No | OK (code) |
| Task search, sort | Filter/sort | none | - | No | OK (code) |
| Row: Edit | Opens "Configure <task>" | none | - | No | OK (code) |
| Modal: Provider select (required), Model (free-text with a suggestion list for the chosen provider, required), Active (default true), Notes; Save configuration / Cancel | Changes which AI answers that task from now on | `PUT /api/admin/ai-config/:task` `{provider, model, is_active, notes}` -> `admin.js:3625` (400 if provider or model missing; upsert on task; clears the API's AI-config cache) | `ai_provider_config` | Indirectly - subsequent calls for that task go to the chosen vendor (costs and data leave to that provider) | OK (code) |

Connections: the AI features everywhere (Ingest, Facts propose, concierge, parse, etc.) read this table via `callAI`.
Hard-coded: provider/model lists live in the API constant; the form does not enforce that the model belongs to the provider (free text).
Gaps: cannot create a new task (edit-only existing tasks); no test-call button; no key status per provider on this page (see Platform settings "provider status").

---

## C8. Coupons

- Route: `/content/coupons` (id `gcr-coupons`) - `src/modules/content/Coupons.jsx`
- Purpose: Platform-wide promo codes (separate from per-business coupons).
- Data: `GET /api/admin/gcr/coupons` -> `routes/admin.js:3442` -> table `gcr_coupons` (newest first). Columns: Code, Type, Value (`N%` or `$N.NN`), Max uses, Used (`uses_count`), Expires, Description.

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh, search, sort, pager | Standard | list GET | - | No | OK (live) |
| Create coupon (modal): Code (req; trimmed and upper-cased), Type (Percent off / Amount off; anything else saved as percentage), Amount (req), Max uses (blank = unlimited), Expires (date), Description; Create / Cancel | Creates an active coupon | `POST /api/admin/gcr/coupons` -> `admin.js:3448` | `gcr_coupons` (`active: true`) | No | OK (live) |
| Row: Delete | Confirm; delete | `DELETE /api/admin/gcr/coupons/:id` -> `:3466` | `gcr_coupons` | No | OK (live) |
| (no Edit) | Edit is deliberately off - the API has no update route | - | - | - | By design |

Connections: Stripe/billing flows that redeem codes (outside this doc).
Hard-coded: the two types.
Gaps: no deactivate toggle (only delete, which loses history); no usage detail; duplicate-code protection depends on a DB unique constraint (not verified).

---

## C9. Tags & SEO

- Route: `/content/seo` (id `gcr-seo`) - `src/modules/content/Seo.jsx`
- Purpose: Edit SEO keywords, "known for" tags and the description of one business, and audit the directory for missing search metadata.
- Data:

| Field | API | Handler | DB |
| --- | --- | --- | --- |
| Audit table and the three stat tiles (Listings, Complete, Needs attention) | `GET /api/admin/gcr/entities` (list) | `admin.js:188` | `entity` (only the 12 list columns) |
| Selected business record for the form | `GET /api/admin/gcr/entities/:slug` | `admin.js:254` | `entity` |

Live: 0 Complete / 4,156 Needs attention (every listing). **Root cause found in code**: the audit tests `description` (must be 50+ characters), but the list endpoint does not select `description` (its column list is `id, slug, name, entity_type, entity_subtype, city, is_active, featured, hero_image_url, rating, icon, parent_slug`), so every listing counts as missing its description. The "Missing" column and tile counts are wrong until the audit fetches `description` (or the API list adds it). Other tested gaps: no hero image, no subtype, no city, no rating.

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload the entity list | list GET | - | No | OK (live) |
| Business picker (shared selection `cc_admin_entity`) | Choose the business to edit | none | - | No | OK (code) |
| Form: SEO keywords (tags, `seo_keywords`), Known for (tags, `known_for`), Description (textarea; "meta description"); **Save SEO fields** | Writes those three fields | `PATCH /api/admin/gcr/entities/:slug` `{entity:{seo_keywords, known_for, description}}` | `entity` | No | OK (code); same `text[]` handling as the failing create (`known_for`) - verify |
| Audit: "Only show listings with gaps" checkbox (default on) | Filter | none | - | No | OK (code) |
| Audit: search, sort (default gap count desc), pager | Standard | none | - | No | OK (live) |
| Row: Select | Loads that business into the form above | none | - | No | OK (code) |
| Row: Open | Opens the Entity Editor | none | - | No | OK (code) |

Connections: Entity Editor (Info tab holds the same fields); public prerender meta descriptions.
Hard-coded: 50-character description threshold; the five audited fields.
Gaps: audit criteria wrong (above); no bulk edit; no tag taxonomy editor (tags are edited per entity in Entity Editor > Tags; "Tags" in the title is only the keyword/known-for fields).

---

## C10. Bulk Upload

- Route: `/content/bulk-upload` (id `bulk-upload`) - `src/modules/content/BulkUpload.jsx`
- Purpose: Import many rows from a CSV into businesses, menus, drinks, events, specials or photos. CSV is parsed in the browser (`lib/csv.js`).
- Data shown: file name and counts, "Ready to import" and "Will be skipped" tiles, the first 8 headers of the first 200 rows in a preview table, a result notice with failures.

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Target chips: Businesses, Menu items, Drinks, Events, Specials, Photos | Chooses what the CSV becomes; shows the expected columns | none | - | No | OK (code) |
| Business picker (shown for every target except Businesses) | Attaches the rows to one listing | none | - | No | OK (code) |
| Select CSV (file picker, `.csv`) / Clear | Loads and parses the file locally | none | - | No | OK (code) |
| Import N rows | Sends the data. Businesses: one request per row. Others: one request for the whole file. Menu and Drinks first show a "Replace" confirm | see below | see below | No | OK (code) (not exercised live) |

Per target:

| Target | API | Handler | Writes to | Behaviour |
| --- | --- | --- | --- | --- |
| Businesses | `POST /api/admin/gcr/import-entity` per row `{entity}` | `admin.js:873` | `entity` upsert on `slug` (and tags/hours/photos if sent; dashboard sends none) | Updates existing businesses with matching slug. Flags `is_active`/`featured` are sent only if the CSV has the column. Any CSV column not in the table, or array columns sent as strings (e.g. `known_for`), will fail that row |
| Menu items | `POST /api/admin/gcr/import-menu` `{entity_slug, sections}` | `:895` | `menu_items`, `menu_sections` | **Deletes all existing sections and items for the business first**, then inserts (hence the confirm) |
| Drinks | `.../import-drinks` | `:906` | `drink_items`, `drink_sections` | Same replace |
| Events | `.../import-events` | `:929` | `entity_events` | Adds; not idempotent - running twice duplicates |
| Specials | `.../import-specials` | `:938` | `entity_specials` | Adds; not idempotent |
| Photos | `.../import-photos` | `:1146` | `entity_photos` | Adds rows pointing at the URLs (no fetch); not idempotent |

Sends outward: none (no URL is fetched).
Connections: Entity Editor (the results), Bulk Events (C11) duplicates the Events path.
Hard-coded: TARGETS list and expected-columns hints; preview 200 rows / 8 columns.
Gaps: the API also offers `import-master` (everything for one entity), `import-happyhour`, `import-section-based` (the "default CSV format" that creates businesses by name+address and upserts menu items), and `import-gcr-items` (`admin.js:3325`), none of which are exposed in this screen; no dry-run on the server; no row-level error detail for batch targets; no upload size limit shown.

---

## C11. Bulk Events

- Route: `/content/bulk-events` (id `bulk-events`) - `src/modules/content/BulkEvents.jsx`
- Purpose: Add many events to one business from a CSV file or pasted text.

Controls:

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business picker ("Events will be attached to") | Choose the business | none | - | No | OK (code) |
| Upload CSV | Loads a file into the text box | none | - | No | OK (code) |
| Insert template | Fills the box with a 2-row example (event_name, description, event_date, start_time, end_time, artist_name, cover_charge, recurring) | none | - | No | OK (code) |
| Clear (visible when text present) | Empties the box and result | none | - | No | OK (code) |
| Text area (monospace) | Paste or type CSV; first row is the header | none | - | No | OK (code) |
| Preview card: valid / skipped badges; list of skipped lines (needs `event_name`); preview table (Event, Date, Start, End, Artist, Cover) | Local validation | none | - | No | OK (code) |
| Import N events | Sends all valid rows in one request; shows "N events were added" | `POST /api/admin/gcr/import-events` `{entity_slug, events}` -> `admin.js:929` | `entity_events` (always `is_active: true`) | No | OK (code); not idempotent (a second click or re-upload duplicates the events; there is no duplicate check) |

Connections: same endpoint as Bulk Upload > Events; Entity Editor > Content > Events; Events (C1).
Hard-coded: the template text.
Gaps: exact duplicate of the Bulk Upload "Events" target (two screens, same API); the API ignores any `is_active`, `event_type`, `image_url` the CSV might carry beyond what the handler maps (it maps image_url but not `event_type`).

---

# Cross-section notes

- Overview tiles ("Pending claims", "Ads serving") read the Claims and Ads endpoints; the Claims `new` mapping fix is only in the uncommitted `Overview.jsx` and `Claims.jsx` in `/home/user/admin-dashboard-main`.
- Impersonation (View as owner / Open owner dashboard / Open dashboard): `POST /api/admin/impersonate`, mounted separately from the catch-all admin router (`routes/admin-impersonate.js:68`), writes an audit row each time. These are the only controls in these two groups that open a signed session on another site.
- Things in these groups that reach outside the database: Claim approve (invite email), Photo upload (AI vision call), Business Profile ingest (fetches external URLs and calls Anthropic), Facts propose (AI call), AI Config (redirects future AI traffic), owner-dashboard impersonation (browser tab), Ad Network and Page Rails (change what the public sees). Everything else only reads or writes Supabase tables through gcr-api-clean.
- Dashboard architecture check: none of these screens talks to Supabase directly; all calls go through `src/api/client.js` to gcr-api-clean.
- Items that need a fix or a decision, ranked by effect: (1) Add business 500 (`known_for` array); (2) Business Profiles crash on the live build; (3) Claims `new` status not counted/approvable (fix in working tree); (4) Tags & SEO audit false "0 complete" (description not in list payload); (5) Page Rails stale bundle + API forces `is_active: true` on create; (6) Reindex for AI is a stub; (7) Slug is editable in the Info tab with no cascade check; (8) Artists table vs `artist_profiles` split; (9) delete-then-insert patterns for hours/tags/sections are not transactional.
