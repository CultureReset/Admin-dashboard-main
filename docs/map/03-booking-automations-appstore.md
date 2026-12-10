# Map 03 - Booking Platform, Automations, App Store

Scope: sidebar groups **Booking Platform (15 entries)**, **Automations (3)** and **App Store**.
Source of truth read: `src/modules/registry.js`, `src/api/endpoints.js`, `src/api/bookingResources.js`, every JSX file under `src/modules/{booking,automations,appstore,store}`, shared `src/ui/{CrudSection,DataTable,MonthCalendar}.jsx`, `src/components/{EntityPicker,AppStoreView}.jsx`. API read (read-only) from `/home/user/gcr-api-clean/routes/*.js`. Nothing was executed against live.

Note on the brief: the registry currently lists **5 visible App Store entries, not 2** (Store, Connections catalog, Connections, App Manager, Business Apps) plus one hidden route (Store item). All are documented below. "Connections" (`/booking/connections`) lives in the `booking/` folder but is registered under the App Store group.

## How to read the Status column

Status comes from the verified live test (`/tmp/claude-0/s/232396010314/scratchpad/live/book/report.md`) where one exists, otherwise from reading the code.

| Tag | Meaning |
| --- | --- |
| OK (live) | Exercised on live by the test run and worked, persisted after reload |
| BROKEN live, fixed c1bd6d2 | Failed on live; fixed on the API branch in commit c1bd6d2, **not deployed** |
| CAPPED live, fixed 3779e6f | Truncated list on live (PostgREST 1,000-row cap / limit 500); fixed on API branch commit 3779e6f, **not deployed** |
| Read-only (live) | Page loaded and returned data on live; no write control |
| Not tested (outward) | Deliberately not clicked because it sends something outward |
| Not tested (owner OK) | Not touched because it edits real businesses |
| Code-read only | Not exercised live; behaviour inferred from JSX + handler |

Handler column format is `file:line`, all under `/home/user/gcr-api-clean/routes/`. `admin-platform.js` is mounted at `/api/admin/platform` (server.js:355). All its routes use `adminRequired`.

## Shared controls (appear on many screens)

| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business picker (`EntityPicker`, "All businesses..." / "Pick a business...") | Type to search, pick one business, or the X to clear. Narrows the page to that business; on create forms it supplies the business the new row belongs to. The list is loaded **once** for the whole app and shared. | `GET /api/admin/gcr/entities` (admin.js:188) | none | No | OK (live); 4,156 businesses load |
| Table search box (`DataTable`) | Client-side text filter over the loaded rows (only the columns marked searchable). Bookings uses a server-side `q` instead. | none (Bookings: `GET .../platform/bookings?q=`) | none | No | OK (live) |
| Column header click | Sorts the loaded rows asc / desc / off. | none | none | No | Code-read only |
| Pager Previous / Next | Client-side paging, `defaultPageSize` 50 (`src/config`, env `VITE_DEFAULT_PAGE_SIZE`). Only the loaded rows are paged. | none | none | No | OK (live) on Business Apps |
| Refresh / Reload (header) | Re-runs the page's GET calls. | the page's GETs | none | No | OK (live) |
| Modal X / Cancel / Escape | Closes the modal without saving. | none | none | No | Code-read only |
| Confirm dialog (`useConfirm`) | Gate before every delete / remove / disconnect / real run. Confirm proceeds, Cancel aborts. | none | none | No | OK (live) |

---

# PART 1 - BOOKING PLATFORM

Data model (registry comment + `endpoints.bookingPlatform`): `offerings` is the catalog, `bookings` is the one ledger, `booking_calendar` holds every date claim, `business_availability` holds per-date remaining counts, `entity.daily_capacity` is the number the parser counts down from. Everything is operator-wide (all businesses) with an optional `?slug=` narrowing; the "slug is never taken from the request" rule applies to owner routes, these are admin routes where naming a business is the point.

Connections between sections (summary):
Overview -> Offerings / Bookings / Date Claims / Promos / Connections. Sources -> Date Claims. Calendar Feeds -> Sources, Date Claims. Inventory -> Openings, Offerings, Directory entity. Availability -> Calendar Feeds, Inventory. Openings -> Inventory, Directory entity, Trip Swipe (deals feed / swipe cards), SMS blast. Business Calendar <-> Industry Calendars <-> Availability Search <-> Find a Match <-> Website Calendar (all cross-link). Business Calendar is also the **Calendar tab inside the Directory Entity Editor** (`BusinessCalendarPanel`).

---

## 1.1 Overview - `/booking` (route id `booking-overview`)

Purpose: headline booking counts, platform-wide or for one business, plus which outside platforms each business is wired to.

Data shown
| Item | Fields | API endpoint | Handler | DB table |
| --- | --- | --- | --- | --- |
| 8 stat tiles | bookings, upcoming_bookings, pending_bookings, offerings, active_offerings, calendar_entries, promos, waivers (null shows "-" and "table not present") | `GET /api/admin/platform/summary?slug=` | admin-platform.js:2330 | bookings, offerings, booking_calendar, promos, waivers (count queries) |
| Connected integrations table | provider, business, status, account, updated_at | `GET /api/admin/platform/integrations` | admin-platform.js:480 | source_connections (status only, no credentials) |

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh (header) | Reloads tiles and integrations | summary + integrations GETs | - | No | OK (live) |
| Scope business picker | Filters tiles to one business and the integrations table to that slug (client-side filter) | `GET .../platform/summary?slug=` | - | No | OK (live) |
| Stat tiles (8) | Display only, not clickable | - | - | No | OK (live); live shows 954 offerings |
| Manage chips: Offerings, Bookings, Calendar, Promos, Connections | Navigate to `/booking/offerings`, `/booking/bookings`, `/booking/date-claims`, `/booking/promos`, `/booking/connections` | - | - | No | Code-read only |
| Reload (Connected integrations card) | Reloads integrations only | `GET .../platform/integrations` | - | No | OK (live); table empty on live |
| Integrations table: business link | Opens `/directory/entity/<slug>` | - | - | No | Code-read only (no rows on live) |
| Table search / pager | Appear only when more than 10 / 25 rows | - | - | No | n/a, empty on live |

Hard-coded: the tile list and tones; the empty-state text "Nothing has connected FareHarbor or another provider yet".
Gaps: "Connected integrations" reads `source_connections`, but the "Connections" chip goes to the **Composio** screen (`entity_connections`) - two different connection systems under one word. Live: the integrations card is empty.

---

## 1.2 Offerings - `/booking/offerings` (`booking-offerings`)

Purpose: the booking catalog (charters, cruises, rentals, rooms, add-ons) with tiered prices.

Data shown
| Item | Fields | API endpoint | Handler | DB table |
| --- | --- | --- | --- | --- |
| Offerings table + stat tiles | name, business, kind, price_from/unit, capacity, active; tiles = total, bookable, up to 4 per-kind counts (computed in the browser from the loaded rows) | `GET /api/admin/platform/offerings?slug=&kind=&limit=500` | admin-platform.js:250 | offerings (+ entity for names) |
| Prices modal list | label, unit, min/max qty, amount | `GET /api/admin/platform/offerings/:id/prices` | admin-platform.js:320 | offering_prices |

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads list | GET offerings | - | No | OK (live) |
| Add offering (header and empty-state) | Opens create modal (business picker, then form) | - | - | No | OK (live) |
| Business picker (toolbar) | Filters list by business | GET offerings `?slug=` | - | No | OK (live); also hides the 500 cap because the filtered set is small |
| Kind select (All kinds + 9 kinds) | Filters list by `kind` | GET offerings `?kind=` | - | No | OK (live) |
| Table search | Filters loaded rows by name/business | - | - | No | CAPPED live, fixed 3779e6f: new record not findable unfiltered |
| Create form: Name*, Description, Kind*, Section, Priced per*, Price from, Capacity, Sort order, Bookable checkbox | Creates an offering for the chosen business; blank values are stripped before sending. If no business chosen: toast "Pick a business first." | `POST /api/admin/platform/offerings` | offerings | No | OK (live) (POST 201) |
| Edit (row) -> same form, "Save offering" | Updates the offering; blank sort_order is dropped, other nulls kept | `PUT /api/admin/platform/offerings/:id` (admin-platform.js:285) | offerings | No | OK (live) (PUT 200, persisted) |
| Delete (row) + confirm | Deletes the offering row; bookings already taken are not removed | `DELETE /api/admin/platform/offerings/:id` (admin-platform.js:297) | offerings | No | Code-read only (the test offering f2c19925... was left over and needs deleting) |
| Prices (row) -> modal | Opens the tier list for that offering | GET prices | - | No | OK (live) |
| Prices modal: Edit (tier) | Opens tier form prefilled | - | - | No | Code-read only |
| Prices modal: Delete (tier) + confirm | Deletes a tier | `DELETE .../platform/offering-prices/:id` (admin-platform.js:349) | offering_prices | No | Code-read only |
| Prices modal: Add a price tier / Add price / Save price | Form: Label*, Amount*, Per, Minimum qty, Maximum qty, Sort order. Blank sort/min/max are dropped. | `POST .../offerings/:id/prices` (admin-platform.js:330) or `PUT .../offering-prices/:id` (admin-platform.js:337) | offering_prices | No | BROKEN live (400 "Could not find the 'amount' column"), fixed c1bd6d2: API maps `amount` -> `price` and strips blank/unknown fields. **Undeployed.** |
| Kind / Per dropdown values | Hard-coded lists, mirror API `OFFERING_KINDS`/`OFFERING_UNITS` | `GET .../platform/offering-meta` exists (admin-platform.js:246) but the JSX does **not** call it | - | No | Code-read only |

Hard-coded: the 9 kinds, 8 units (`bookingResources.js`), list `limit: 500`, default form values kind `service`, unit `person`.
Gaps:
- List limit is hard-coded 500 in the JSX. The API fix (3779e6f) raises the server cap, but the page still **asks for 500**, so with 954 offerings it stays truncated until the JSX limit is raised. Tiles "Offerings / Bookable" show 500.
- Even after c1bd6d2, the tier list renders `price.amount`, `price.min_qty`, `price.max_qty`; the live table columns are `price`, `age_min`, `age_max`, `season`, `duration_label`, `unit`, `party_role`. A saved tier will display a blank price, and min/max qty are silently dropped by the API (`PRICE_FIELDS`). Needs a JSX change.
- No way to edit `details` JSON or `entity_slug`.

---

## 1.3 Bookings - `/booking/bookings` (`booking-bookings`)

Purpose: the cross-business booking ledger (guest, party, money, status).

Data shown: customer_name, email/phone, business, date/end_date/start_time, party (party_size or adults/children), total_price, deposit_paid, status, source. Stat tiles computed in the browser (total, pending, guests, booked value, deposits; cancelled/no_show excluded from money). Endpoint `GET /api/admin/platform/bookings?slug=&status=&q=&from=&to=&limit=500` -> admin-platform.js:146 -> table `bookings`.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads | GET bookings | - | No | OK (live) |
| Add booking | Opens create modal (business picker + form) | - | - | No | OK (live) |
| Business picker | Filter | GET `?slug=` | - | No | OK (live) |
| Status select (Any, pending, confirmed, completed, cancelled, no_show) | Filter | GET `?status=` | - | No | OK (live) (confirmed=2) |
| From date / To date | Filter by `date` range | GET `?from=&to=` | - | No | Code-read only |
| Search box "Search guests by name, email, or phone..." | Server-side search (350 ms debounce) across name/email/phone | GET `?q=` | - | No | Code-read only |
| Create form: Name*, Email, Phone, Date*, End date, Start time, Party size, Adults, Children, Quantity, Total, Deposit paid, Status*, Source | Creates a booking; blanks omitted; needs a business | `POST /api/admin/platform/bookings` (admin-platform.js:182) | bookings (dedupe on entity_slug+source+external_uid when a confirmation id is present) | **No.** The handler contains no SMS/email send; created without email/phone in the live test to be safe. DB triggers were not inspected. | OK (live) (POST 201, persisted) |
| Edit (row) / Save booking | Updates the row (entity_slug cannot change) | `PATCH /api/admin/platform/bookings/:id` (admin-platform.js:198) | bookings | No (handler); not verified for DB triggers | OK (live) (PATCH 200) |
| Confirm (row, pending only) | One-click status -> confirmed | `PATCH .../bookings/:id {status:'confirmed'}` | bookings | No guest notification in the handler; live test did **not** click it to avoid any notification path | Not tested (outward) |
| Delete (row) + confirm "Delete permanently" | Deletes the booking | `DELETE .../bookings/:id` (admin-platform.js:214) | bookings | No | Code-read only (leftover test booking a2208751... still to delete via UI) |
| Stat tiles | Display only | - | - | No | OK (live) |

Hard-coded: statuses and tones (`bookingResources.js`), `limit: 500` (API max 1000), default `status: pending`, `source: admin`.
Gaps: limit 500 with sorting only on loaded rows; Confirm/status changes write nothing to the calendar or availability from this screen (the booking row only); no resend-confirmation or refund control.

---

## 1.4 Date Claims - `/booking/date-claims` (`booking-date-claims`, file `Calendar.jsx`)

Purpose: every date claim from every source (direct, manual block, FareHarbor, Airbnb, iCal, email) in `booking_calendar`; availability is computed from it.

Data: date/end_date, business, source, status, note, from `GET /api/admin/platform/calendar?slug=&source=&from=&to=&limit=1000` -> admin-platform.js:369 -> `booking_calendar`. Default range today to +60 days. Tiles (entries, distinct days, manual blocks, imported) computed in the browser.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | GET calendar | - | No | OK (live) |
| Block dates (header) | Opens modal; **disabled until a business is picked** (no hint shown why) | - | - | No | OK (live) for the disabled state; UX gap |
| Block dates modal: From*, To, Reason; "Block these dates" | Creates a manual claim for the picked business, `source: 'manual block'` | `POST /api/admin/platform/calendar` (admin-platform.js:389) | booking_calendar | No | BROKEN live (400 "Could not find the 'note' column of 'booking_calendar'"), fixed c1bd6d2: API maps `note` -> `title`. **Undeployed.** |
| Business picker | Filter | GET `?slug=` | - | No | OK (live) |
| Source select (built from the loaded rows) | Filter by source text | GET `?source=` | - | No | Code-read only |
| From / To date | Filter range | GET `?from=&to=` | - | No | Code-read only |
| Remove (row) + confirm | Deletes the claim (the booking behind it is not deleted) | `DELETE .../calendar/:id` (admin-platform.js:406) | booking_calendar | No | Not tested (only 3 real rows; could not create a test claim because Block dates failed) |

Hard-coded: source tone map, default 60-day window, `limit: 1000`.
Gaps: the table's "Note" column reads `row.note` but the DB column is `title` and GET does not map it back, so notes appear blank even after the fix (code-read inference). The Block modal sends `note`; works only after c1bd6d2 is deployed.

---

## 1.5 Promos - `/booking/promos` (`booking-promos`)

Purpose: promo codes redeemed at booking time (table `promos`), distinct from Content > Coupons (a link to `/content/coupons` is in the info banner).

Data: code, business, discount (percent or amount), valid from/until, active. `GET /api/admin/platform/promos?slug=&limit=500` -> admin-platform.js:420 -> `promos`. Built with the shared `CrudSection`.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Info banner link "Content -> Coupons" | Navigates to `/content/coupons` | - | - | No | Code-read only |
| Business picker (header) | Filters list **and** supplies the business for a new promo | GET `?slug=` | - | No | OK (live) |
| Refresh | Reload | GET promos | - | No | OK (live) |
| Create promo (header/empty) | Opens modal. Form: Code* (uppercased), Discount type* (percent/amount), Value*, Valid from, Valid until, Active | `POST /api/admin/platform/promos` (admin-platform.js:428) | promos | No | OK (live) (POST 201). UX defect: with no business picked the modal still opens and submit returns raw 400 "entity_slug is required"; the modal has no business field |
| Edit (row) / Save changes | Updates promo | `PUT .../promos/:id` (admin-platform.js:439) | promos | No | OK (live) (PUT 200) |
| Delete (row) + confirm | Deletes promo | `DELETE .../promos/:id` (admin-platform.js:448) | promos | No | Code-read only (leftover ZZ-CLAUDE-TEST10 promo d3c33e31... to delete) |
| Table search / sort / pager | Shared | - | - | No | OK (live) |

Hard-coded: discount types; no `max_uses` field on purpose (live table lacks `max_uses`/`used`, although API `PROMO_FIELDS` still accepts them).
Gaps: no business field in the modal; promos are never applied or validated from this dashboard (redemption is elsewhere).

---

## 1.6 Booking Sources - `/booking/sources` (`booking-sources`)

Purpose: which booking system each business really uses, derived from the confirmation emails that arrived at `gcr-<slug>@parse.gulfcoastradar.com` (no live API connections to Peek, FareHarbor, etc.).

Data
| Item | Fields | API endpoint | Handler | DB table |
| --- | --- | --- | --- | --- |
| Sources / unattached / platform totals | per business: platforms[{platform,label,count}], total, failed, last_seen, bcc_email; unattached list; active_businesses | `GET /api/admin/platform/parser/sources` | admin-platform.js:582 | email_parser_log + entity |
| Not-understood list | created_at, business, from_email, subject | `GET .../parser/log?parsed=false&limit=200` | admin-platform.js:657 | email_parser_log |
| Recent emails modal | received, platform, customer, event date, party, activity | `GET .../parser/log?slug=&limit=100` | admin-platform.js:657 | email_parser_log |

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reloads both queries | the two GETs | - | No | Read-only (live) |
| Info-banner link "the calendar" | -> `/booking/date-claims` | - | - | No | Code-read only |
| Platform chips (toggle) | Click to filter the Attached tab to one platform; click again to clear | none (client filter) | - | No | Read-only (live) |
| Tabs: Attached / Nothing arriving / Not understood (count badges) | Switches the table | - | - | No | Read-only (live) |
| Attached table: business link | -> `/directory/entity/<slug>` | - | - | No | Code-read only |
| Recent emails (row button) | Opens modal listing the last 100 parsed emails for that business | GET parser/log `?slug=` | - | No | Code-read only |
| Nothing arriving: Copy (per row) | Copies the BCC address to the clipboard (label flips to "Copied" for 1.5 s). Toast if the browser blocks clipboard | - | - | No | Code-read only |
| Table search / sort | Shared | - | - | No | Read-only (live) |

Hard-coded: the three tab names; the sample address pattern in the banner; unparsed query limit 200.
Gaps: read-only; no way to reprocess an unparsed email or add an extractor. The API's raw `/api/email-parser/log` is unauthenticated (noted in admin-platform.js:533 comments) - this admin route is the safe replacement.

---

## 1.7 Calendar Feeds - `/booking/feeds` (`booking-feeds`)

Purpose: external iCal (.ics) feeds per business, polled hourly by a cron; each busy date becomes a date claim.

Data: feed label + truncated URL (first 48 chars), business, provider, scope (one unit / whole business), health (Never synced / OK / Failing), last sync; tiles Feeds / Failing / Never synced. `GET /api/admin/platform/calendars?slug=&limit=500` -> admin-platform.js:1042 -> `entity_external_calendars`.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | GET calendars | - | No | OK (live) |
| Add feed | Opens modal; descriptive text shows the picked slug or tells you to pick one. Submit throws "Pick a business above before adding a feed." if none | - | - | No | OK (live) |
| Business picker | Filter and target for Add feed | GET `?slug=` | - | No | OK (live); empty-state message "Pick a business above..." |
| Add feed form: iCal URL* (must start http/https), Label, Provider (Airbnb, VRBO, Booking.com, Google Calendar, Other), Applies to one unit (offering id) | Creates the feed attached to the picked business | `POST .../platform/calendars` (admin-platform.js:1069) | entity_external_calendars | No (no fetch until synced) | OK (live) (POST 201; example `.invalid` URL) |
| Edit (row) / Save feed | Updates url/label/provider/resource | `PATCH .../calendars/:id` (admin-platform.js:1081) | entity_external_calendars | No | OK (live) (PATCH 200) |
| Sync now (row) | Fetches the .ics from the feed URL now and writes its busy dates | `POST .../calendars/:id/sync` (admin-platform.js:1122, calls `syncExternalCalendar` in email-parser.js) | booking_calendar (source `ical:<id>`), business_availability, entity_external_calendars.last_sync_* | **Outward HTTP GET to the third-party calendar URL.** No SMS/email/guest message. May also affect public availability / deals. | Not tested (outward) |
| Remove (row) + confirm "Remove feed" | Deletes the feed **and** the booking_calendar rows it claimed (`source = ical:<id>`) | `DELETE .../calendars/:id` (admin-platform.js:1098) | entity_external_calendars, booking_calendar | No | OK (live) (DELETE 200, verified gone) |
| Info banner links ("Forwarded confirmation emails", "booking calendar") | -> `/booking/sources`, `/booking/date-claims` | - | - | No | Code-read only |
| Business link in table | -> `/directory/entity/<slug>` | - | - | No | Code-read only |

Hard-coded: provider list; 48-char URL truncation (deliberate, the URL is a bearer secret); "polled hourly" copy (cron is `GET /api/email-parser/ical-import/run` on the API side).
Gaps: the full URL is returned to the browser by the API (only hidden in the UI); the Edit form pre-fills the full URL; no per-feed sync history.

---

## 1.8 Inventory & Capacity - `/booking/inventory` (`booking-inventory`)

Purpose: set `entity.daily_capacity` / `capacity_per_slot`, the number the parser subtracts from. A business without it can never report an opening.

Data: per active business: name, type/subtype, daily_capacity, capacity_per_slot, offerings count and kinds, catalog seats, bcc_email; tiles (active businesses, configured, no capacity, with catalog, total daily capacity). `GET /api/admin/platform/capacity?limit=2000` -> admin-platform.js:695 -> `entity` + `offerings`.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | GET capacity | - | No | OK (live) |
| Tabs: No capacity set / Every business / With a catalog (count badges) | Switch filter over the loaded businesses | - | - | No | OK (live) |
| Table search | Filter by name/slug | - | - | No | OK (live) |
| Business link | -> `/directory/entity/<slug>` | - | - | No | Code-read only |
| Catalog link "N items" | -> `/booking/offerings` | - | - | No | Code-read only |
| Set capacity / Edit (row) -> modal | Form: Total per day*, Per departure/time slot. Empty = null ("unknown"), not 0 | `PUT .../platform/capacity/:slug` (admin-platform.js:797) | entity (daily_capacity, capacity_per_slot, updated_at) | No | Not tested (owner OK): editing real businesses |
| Info banner links "Openings", "Offerings" | Navigate | - | - | No | Code-read only |

Hard-coded: tab names; `limit: 2000`.
Gaps: CAPPED live (list stopped at 1000 of 4,156 businesses, so test-restaurant was unreachable; tiles read 1000), fixed 3779e6f (API now pages via `rangeUpTo` to 20,000; **undeployed**). `GET /capacity/test-restaurant` works. The "Total daily capacity" tile sums only the loaded active businesses.

---

## 1.9 Availability - `/booking/availability` (`booking-availability`)

Purpose: `business_availability` per business per date (and time slot), written by the parser, the iCal importer and hand edits.

Data: date/time slot, business, remaining, booked/capacity, status, written-by (`source_platform`), last_updated; tiles (rows, dates with spots, spots open, full/blocked, no capacity). `GET /api/admin/platform/availability?slug=&from=&to=&status=&limit=1000` -> admin-platform.js:857 -> `business_availability`. Default range today to +30 days.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | GET availability | - | No | OK (live) |
| Business picker, From date, To date, Status select (Any, available, limited, full, blocked, unknown) | Server-side filters | GET with params | - | No | Code-read only |
| Table search "Search businesses..." | Client filter | - | - | No | Code-read only |
| Business link | -> `/directory/entity/<slug>` | - | - | No | Code-read only |
| Edit (row) -> modal | Form: Date*, Time slot, Total capacity, Booked, Remaining (blank = computed), Status (blank = derived), Show on public profile, Source. Blank capacity -> null, blank booked -> 0 | `PUT .../platform/availability` (admin-platform.js:879, upsert keyed on slug+date+time_slot[+resource_id]) | business_availability | No | Not tested (owner OK): only 3 real rows, no create control |
| Delete (row) + confirm "Delete row" | Deletes the row; bookings behind it untouched | `DELETE .../availability/:id` (admin-platform.js:917) | business_availability | No | Not tested (owner OK) |
| Info banner links "iCal feeds", "Inventory & capacity" | Navigate | - | - | No | Code-read only |

Hard-coded: status list/tones; default 30-day window; `limit: 1000`.
Gaps: **no Create button** (only edit/delete of existing rows) although the PUT upserts; "Show on the public profile" writes `visible_on_profile`, which changes what public pages and the website widget show.

---

## 1.10 Business Calendar - `/booking/calendar` and hidden `/booking/calendar/:slug` (`booking-business-calendar`, `...-slug`)

Purpose: one business, one month: what is open, what claimed each date, its units, its feeds. The same panel is the Calendar tab of the Directory Entity Editor.

Data: month grid (status, remaining/total, sources, blocked_by, slots, free units), tiles (industry, open days, claimed days, units, daily capacity), units table, feeds table, bcc_email. `GET /api/admin/platform/business-calendar/:slug?month=YYYY-MM` -> admin-platform.js:1440 -> entity, entity_external_calendars, business_availability + booking_calendar (via availability-engine.js:78-98).

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business picker "Pick a business..." | Navigates to `/booking/calendar/<slug>` (slug lives in the URL, linkable) | GET business-calendar | - | No | Read-only (live) |
| Open profile (header link, once a slug is set) | -> `/directory/entity/<slug>` | - | - | No | Code-read only |
| Embed on their site (header link) | -> `/booking/website-calendar` | - | - | No | Code-read only |
| Month Previous / Next / This month / Reload | Change month; reload | GET `?month=` | - | No | Read-only (live) (this and next month checked) |
| Day cell click | Opens detail card (status, remaining, source list, blocked-by, departure slots, free units) | none | - | No | Code-read only |
| Detail card Close | Hides the card | - | - | No | Code-read only |
| Free-unit badges (in detail) and Units table links | -> `/booking/calendar/<unit-slug>` | - | - | No | Code-read only |
| Units table search | Filter units | - | - | No | Code-read only |
| Links: Inventory & Capacity, Sources, "Add an iCal feed", "Industry Calendars" | Navigate | - | - | No | Read-only (live) ("No capacity on file" notice seen) |

Hard-coded: none beyond copy. Gaps: read-only; claims can only be changed on Date Claims / Availability / Feeds.

---

## 1.11 Industry Calendars - `/booking/industries` and hidden `/booking/industries/:vertical` (`booking-industries`, `booking-industry`)

Purpose: index of industries (index page), then a month grid per industry counting **businesses** open per day.

Data (index): verticals (id, label, default_coverage, unit_word) from `GET /api/admin/platform/verticals` -> admin-platform.js:1251 (list built in `routes/availability-engine.js`, not hard-coded in JSX). Data (detail): `GET /api/admin/platform/industry-calendar?vertical=&month=&coverage=&include_units=&limit=3000` -> admin-platform.js:1588 -> entity, business_availability, booking_calendar.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Industry cards (index) | Click navigates to `/booking/industries/<id>` | - | - | No | Read-only (live) (9 verticals) |
| Info-banner links: Business calendar, Availability Search | Navigate | - | - | No | Code-read only |
| All industries (detail header) | -> `/booking/industries` | - | - | No | Read-only (live) |
| Reload (detail) | Reload | GET industry-calendar | - | No | Read-only (live) |
| Month Previous / Next / This month | Change month | GET `?month=` | - | No | Code-read only |
| Coverage select (industry default / Any open day / Open every day in view) | Override how "open" is counted | GET `?coverage=` | - | No | Code-read only |
| "List units separately" checkbox | Count units individually | GET `?include_units=true` | - | No | Code-read only |
| Day cell click -> card "Open on <date>" + Close | Lists the businesses open that day as links to their calendar | none (uses loaded data) | - | No | Code-read only |
| "Every business in this industry" table: business link, Calendar button, "not set" capacity link (-> `/booking/inventory`), search | Navigate / filter | - | - | No | Read-only (live) |

Hard-coded: emoji icon per vertical id (decorative); `limit: 3000`; the day-status thresholds (open/total <= 25% = limited).
Gaps: the API's entity read is `.limit(limitOf(req, 2000, 5000))` (admin-platform.js:1614), a plain limit, not paged; PostgREST's 1,000-row cap may truncate big industries (not verified live).

---

## 1.12 Find a Match - `/booking/match` (`booking-match`)

Purpose: answer a guest's request: description (structured listing filters) **and** dates, intersected.

Data: capabilities + searchable filter definitions `GET /api/admin/platform/capabilities` -> admin-platform.js:1749; results from `POST /api/admin/platform/match` -> admin-platform.js:2114 (read-only query across capability tables and availability).

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Search (header) | Runs the match with current text, dates and filters (limit 200) | `POST .../platform/match` | none (a read, despite POST) | No | Read-only (live) (condo + dates -> 175 fit, 0 free) |
| "What they are looking for" select | Chooses which capability group's filters show (plus "Amenities & species"); filters from other groups stay active | - | - | No | Read-only (live) |
| Name or city box | Free-text `q` | in match body | - | No | Code-read only |
| "On specific dates" checkbox + From / To date | Include or ignore the date test; defaults tomorrow to +3 days | in match body | - | No | Read-only (live) |
| Filter controls (per field, generated from API) | Number / text input, boolean checkbox, comma-separated list ("must have all, exact spelling"), or chip multi-select | in match body `filters` | - | No | Code-read only |
| Clear N (filters card) | Resets all filters | - | - | No | Code-read only |
| Results: listing link, Calendar button, units sub-table (Free yes/no, dates) | Navigate | - | - | No | Read-only (live) |
| Info link "listing data", "calendar" | -> `/directory/entity`, `/booking/availability` | - | - | No | Code-read only |

Hard-coded: default dates, `limit: 200`, filter semantics text. Filter definitions come from the API, not the JSX.
Gaps: businesses with no listing data can never match; results show "free on capacity alone" vs "confirmed".

---

## 1.13 Availability Search - `/booking/search` (`booking-search`)

Purpose: pick a date range, see what is open across every industry.

Data: `GET /api/admin/platform/search?from=&to=&vertical=&coverage=&q=&only_available=&include_units=&limit=1000` -> admin-platform.js:1266 (entity read `.limit(limitOf(req,1000,4000))`); verticals from admin-platform.js:1251.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Search (header) | Re-runs the search | GET search | - | No | Read-only (live) (11 rows) |
| From / To date | Range; search is skipped with a warning notice when to < from | GET `?from=&to=` | - | No | Read-only (live) |
| Industry select (Every industry + verticals) | Narrow; resets coverage | GET `?vertical=` | - | No | Read-only (live) |
| Coverage select (auto / any open day / every day) | Override rule | GET `?coverage=` | - | No | Code-read only |
| Name, type or city box | 350 ms debounced `q` | GET `?q=` | - | No | Read-only (live) |
| Quick buttons: Today / Tonight + tomorrow / Next 7 days | Set the range from today | - | - | No | Read-only (live) |
| "Only what's open" checkbox (default on) | Hide non-qualifying businesses | GET `?only_available=true` | - | No | Code-read only |
| "List units separately" checkbox | | GET `?include_units=true` | - | No | Code-read only |
| By-industry chips | Toggle the industry filter | - | - | No | Code-read only |
| Results table: business link, Day by day (modal), Calendar button, "Filter matches..." box (hidden when 0 rows) | Navigate / modal with day-by-day grid and unit table | none | - | No | Read-only (live) |
| Info-banner links Capacity, Industry Calendars, calendar page | Navigate | - | - | No | Code-read only |

Hard-coded: default range today to +2 days; `limit: 1000`.
Gaps: same plain-`.limit` truncation risk as Industry Calendars on the server (4,156 businesses vs PostgREST 1,000 cap), not verified live.

---

## 1.14 Website Calendar - `/booking/website-calendar` (`booking-website-calendar`)

Purpose: generate the copy-paste embed snippet for a business and preview the public availability widget.

Data: `GET /api/embed/availability/:slug` (public, no auth, cached ~5 min at edge) -> embed.js:56 -> entity + availability (publicOnly). Snippet is built in the browser from `config.apiBaseUrl` + `/api/embed/availability.js` (embed.js:363).

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Reload preview (header, once a business is picked) | Reloads data and re-renders the iframe | GET embed/availability | - | No | Read-only (live) |
| Business picker | Choose the business | GET embed/availability/:slug | - | No | Read-only (live) (200) |
| "Show the book / call link" checkbox | Adds or removes `data-gcr-book="off"` in the snippet and preview | - | - | No | Code-read only |
| "Preview on a dark site" checkbox | Changes the iframe page background only | - | - | No | Code-read only |
| Copy snippet | Copies the HTML snippet to the clipboard ("Copied" for 1.8 s; toast if blocked) | - | - | No | Read-only (live) |
| Live preview iframe | Runs the real widget in a sandbox (`allow-scripts allow-popups`) | loads `/api/embed/availability.js` | - | No guest data; only counts/colours | Read-only (live) |
| Links: iCal feeds, Inventory & Capacity | Navigate | - | - | No | Code-read only |

Hard-coded: data-attribute names (`data-gcr-availability`, `data-gcr-book`, `data-gcr-month`), five-minute cache copy, iframe height 520.
Gaps: the snippet cannot set `data-gcr-month` (only documented in text); the widget's guest-facing content is not editable here.

---

## 1.15 Openings - `/booking/openings` (`booking-openings`)

Purpose: near-term dates with few spots left, with two ways to sell them: post a deal, or text interested guests.

Data
| Item | Fields | API endpoint | Handler | DB table |
| --- | --- | --- | --- | --- |
| Openings | date, time_slot, business, remaining/total, source, deal_posted; unmarketed count | `GET /api/admin/platform/openings?slug=&days=&threshold=&limit=500` | admin-platform.js:935 | business_availability, entity, gcr_deals |
| Posted deals | headline, valid_date, spots, price, posted-by, channels | `GET .../platform/deals?slug=&active=true&from=today&limit=300` | admin-platform.js:1167 | gcr_deals |

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload both lists | GETs | - | No | Read-only (live) (0 openings, 0 deals) |
| Business picker | Filter | GET `?slug=` | - | No | Read-only (live) |
| Window select (Today, Today + tomorrow, Next 3 days, Next 7 days, Next 14 days) | `days` param | GET openings | - | No | Read-only (live) (refetches) |
| Max spots select (Up to 1, 2, 3, 5, 10, 25) | `threshold` param | GET openings | - | No | Read-only (live) |
| Tabs: Openings / Posted deals | Switch table | - | - | No | Read-only (live) |
| Post deal / Post another (row) -> modal | Form: Headline*, Type*, Valid on*, Deal price, Usual price, Spots left, Spots total, Claim by (link/phone), Booking link, Phone, Deals feed, Trip Swipe card, Feature it, Today only. Prefilled from the opening. | `POST .../platform/deals` (admin-platform.js:1190) | gcr_deals (source `admin`) | **Publicly visible**: appears on the public deals feed and Trip Swipe cards immediately (toast says "live on the deals feed now"). No SMS (the form never sets `promoted_sms`). | Not tested (outward) |
| Text guests (row) -> modal | Opens the outreach form | - | - | No | Not tested (outward) |
| Outreach: "Who to text" select (saved / swiped right) | Chooses audience filter | - | - | No | Not tested (outward) |
| Outreach: Message box (160-char counter, prefilled suggestion) | Edits the SMS text; changing it clears the counted audience | - | - | No | Not tested (outward) |
| Outreach: Count recipients | Counts matching tourists, sends nothing | `POST /api/admin/sms-blast/preview` (admin.js:2167) | none | No | Not tested (outward) |
| Outreach: Send to N (enabled only after a non-zero count) + confirm "cannot be undone" | Texts every counted tourist now | `POST /api/admin/sms-blast` (admin.js:2007) | sms_blast_log | **YES: real SMS to tourists** (opted in with formal message_consent, in town today, saved or swiped right on that business) via the phone relay with 100-ish ms spacing | Not tested (outward) |
| Outreach: Cancel | Closes | - | - | No | Not tested |
| Retire (deal row) + confirm | Sets `is_active:false` so it leaves the feed and swipe cards | `PATCH .../platform/deals/:id` (admin-platform.js:1207) | gcr_deals | No | Not tested (outward-adjacent) |
| Table search, Check capacity link, business links | Filter / navigate | - | - | No | Read-only (live) |

Hard-coded: `MAX_SMS_LENGTH` 160, windows list, thresholds list, default window 3 days and threshold 5, deal-type auto-pick by subtype regex (`charter|fishing` -> charter_opening, `rental` -> rental_gap), headline/SMS templates, `limit: 500`/300.
Gaps: SMS routes use `authRequired` (any valid admin key/JWT) rather than `adminRequired`; the SMS count is computed server-side from consent tables, the JSX never shows who. Deals auto-posted by the parser show as "parser (auto)". There is no UI to re-activate a retired deal.

---

# PART 2 - AUTOMATIONS

Mounted at `/api/admin/automations` (server.js:365), router `routes/automations.js`, all `adminRequired`. Engine: `lib/automationEngine.js`. Tables: `automations`, `automation_versions`, `automation_deployments`, `entity_automations` (per-business installs), `automation_runs`.

Step types the engine offers (API-driven palette, fetched from `GET /meta`, automations.js:147): read this business's data (`data.query`), add a row (`data.insert`), update a row (`data.update`), condition, transform, script (code), ask the AI (`ai.prompt`), call a URL (`http.request`), send a text (`sms.send`), send an email (`email.send`), notify, reply to a new lead (AI assistant, `lead.agent`), log. Side-effect steps are: insert, update, AI, URL, text, email, lead agent. Triggers: manual, schedule (hourly/daily/weekly, checked hourly), event, webhook.

Connections: builds feed the business dashboard's Automations page (`/api/dashboard/...`, automations.js:485+); pushes also appear in Rollouts; runs appear in Run log and the builder Runs tab; Store (App Store group) has a parallel item/version/push system with the same audience model (`lib/audience.js`).

## 2.1 Automations (list) - `/automations` (`automations`)

Purpose: every automation, its trigger, version, install count, how many businesses are behind.

Data: name/key/kind/icon, trigger description, step count, status+version, installs and "N behind", last push; tiles Automations / Published / Installs / Behind latest. `GET /api/admin/automations?status=all|draft|published|archived` -> automations.js:156 -> automations + entity_automations + automation_deployments.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Status buttons: all / draft / published / archived | Filter the list server-side (active one is highlighted) | GET `?status=` | - | No | OK (live) (published = 1 real "Lead assistant") |
| Refresh | Reload | GET | - | No | OK (live) |
| New automation | Opens create modal | - | - | No | OK (live) |
| Create modal: Name*, Key (blank = from name; lowercase/hyphens), Icon, Kind (Automation / Script), Category, What it does; "Create and open" | Creates a draft and navigates to the builder | `POST /api/admin/automations` (automations.js:193) | automations | No | OK (live) (POST 201, builder opened) |
| Automation name link / Open button (row) | -> `/automations/build/:id` | - | - | No | OK (live) |
| Table search "Search automations..." | Filter loaded rows | - | - | No | OK (live) |
| Header sort (name, status, businesses, last push), pager (25/page) | Shared | - | - | No | Code-read only |
| Empty-state notice | Explains create -> test -> publish -> push | - | - | No | Code-read only |

Hard-coded: trigger labels, status tones, `pageSize 25`, default icon.
Gaps: archived automations stay in the list (they only change status); no delete; test automation 6c9f557c... left as archived leftover.

## 2.2 Automation builder - hidden `/automations/build/:id` (`automation-builder`)

Reached from the list/Rollouts. Mentioned here because it holds every automation write and every outward-sending control. Data: `GET /api/admin/automations/meta` (automations.js:147) and `GET /api/admin/automations/:id` (automations.js:217; automation, versions, deployments, last runs, stats, problems).

Header controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Breadcrumb "Automations" | Back to list | - | - | No | OK (live) |
| Reload | Re-reads the saved automation; confirm if there are unsaved changes ("Discard & reload") | GET :id | - | No | Code-read only |
| Archive + confirm | Sets status `archived` and **switches the automation off for every business that has it** (scheduled ones stop firing) | `DELETE /api/admin/automations/:id` (automations.js:274) | automations, entity_automations (enabled=false) | No | Code-read only |
| Save draft (enabled only when changed) | Saves the draft; warns with the first validation problem if any | `PUT /api/admin/automations/:id` (automations.js:250) | automations | No | OK (live) (PUT 200, persisted) |
| Tab bar: Build, Settings, Test, Publish & push, Installs, Versions, Runs | Switch tab | - | - | No | OK (live) |

Build tab
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Identity fields: Name*, Key, Icon, Category, Kind, What it does | Edit the draft (local until Save draft) | - | - | No | OK (live) |
| Trigger "Fires" select (Run by hand / On a schedule / On an event / When a URL is called) | Sets trigger type | - | - | No | Code-read only |
| Schedule: How often (hour/day/week), At (hour), On (weekday), Time zone | Schedule details | - | - | No | Code-read only |
| Event select | Which platform event fires it | - | - | No | Code-read only |
| Add step (header and empty state) -> palette modal | Pick a step type; added with a generated id and defaults | - | - | No | Code-read only |
| Step card header click | Expand/collapse | - | - | No | Code-read only |
| Step: up arrow / down arrow / remove (X) | Reorder / delete the step (draft only) | - | - | No | Code-read only |
| Step fields: Step name, Step id, the step's own fields (generated from the API), Enabled, "If it fails" (carry on / stop the run) | Edit config; JSON fields show "Not valid JSON yet" | - | - | Only when later run (see Test / Install Run now) | Code-read only |

Settings tab
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Add setting | Adds a business-fillable field (`config.<key>`) | - | - | No | Code-read only |
| Setting row: Key, Label, Type (text, textarea, number, boolean, select, tel, email), Default or Options (select: comma list), Help text, remove (X) | Edit the schema | - | - | No | Code-read only |

Test tab
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Business to test against (picker) | Which business's real data to read | - | - | No | Code-read only |
| Trigger payload (JSON) | Stands in for webhook/event body; invalid JSON gives a warning | in body | - | No | Code-read only |
| Dry run checkbox (default on) | On: side effects reported, not done. **Off: texts, emails, writes, AI calls and URL calls really happen** | in body `dry_run` | - | **Off = real SMS/email/HTTP/writes** | Not tested (outward) |
| Run test / Run for real (+ confirm when real) | Saves the draft first if dirty, then runs the **draft** against the business | `POST /api/admin/automations/:id/test` (automations.js:353) | automation_runs (a run record, marked dry run when dry) | Dry run: no. Real: yes | Not tested (outward) |

Publish & push tab
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Changelog box + Publish vN+1 (disabled if unsaved, problems, or archived) | Snapshots the saved draft as the next version; nothing moves | `POST .../:id/publish` (automations.js:286) | automation_versions, automations (version, status published) | No | Not tested (outward) |
| Audience radios: Businesses with a login / Certain industries / Named businesses / Every active listing | Who to push to; industries show a multiselect with counts, named shows a comma list | - | - | No | Not tested (outward) |
| Version select, "New installs start" switched on/off, Notes | Choose which version, initial enabled state, ledger note | in body | - | No | Not tested (outward) |
| Preview audience | Counts targeted, already installed, new + a sample | `POST .../:id/deploy/preview` (automations.js:315) | none | No | Not tested (outward) |
| Push (disabled until preview > 0) + confirm | Installs/updates the version on every targeted business; existing settings kept | `POST .../:id/deploy` (automations.js:327; helper at :64-140) | automation_deployments, entity_automations; also fires an `automation.installed` event for up to 200 businesses | Indirect: from then on **scheduled / event / webhook automations run for those businesses and may send SMS/email**. "Every active listing" is thousands of businesses. No message is sent by the push itself. | Not tested (outward) |
| Pushes-so-far table | History | from detail GET | - | No | Code-read only |

Installs tab
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload installs | `GET .../:id/installs` (automations.js:391) | - | No | Code-read only |
| "-> vN" link on a behind row | Moves that business to the latest version | `PATCH .../:id/installs/:slug {version}` (automations.js:415) | entity_automations | No | Code-read only |
| Switch off / Switch on (row) | Toggles `enabled` | `PATCH .../installs/:slug {enabled}` | entity_automations | No | Code-read only |
| Run now (row) + confirm | Runs the **installed version for real** for that business | `POST .../:id/run` (automations.js:378) | automation_runs plus whatever the steps write | **Yes if steps send SMS/email/HTTP** | Not tested (outward) |
| Remove (row) + confirm | Uninstalls and loses that business's settings | `DELETE .../installs/:slug` (automations.js:427) | entity_automations | No | Code-read only |
| Business link | -> `/directory/profile/<slug>` | - | - | No | Code-read only |
| Table search / sort / pager | Shared | - | - | No | Code-read only |

Versions tab: read-only list of versions (no controls beyond the shared table). Runs tab: Refresh, and click a run row to expand step-by-step output (`Show output` / `Hide output` per step). Status: Code-read only.

Hard-coded: tab list, audience mode labels, weekday names, default time zone `America/Chicago`, default trigger type `manual`. Palette, step fields, triggers, events, time zones and config field types are served by `/meta` (not hard-coded).
Gaps: no rollback button (rollback = push an older version number from the Version select); a draft saved with problems can be saved but not published; no diff between versions.

## 2.3 Rollouts - `/automations/rollouts` (`automation-rollouts`)

Purpose: ledger of every push (version, audience, counts, result).

Data: `GET /api/admin/automations/deployments/recent?limit=200` -> automations.js:455 -> automation_deployments (+ automations for names). Tiles: pushes, new installs, updated, failed (summed in the browser).

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | GET | - | No | Code-read only (not in the live report) |
| Automation link (row) | -> `/automations/build/:id` | - | - | No | Code-read only |
| Table search "Search by automation...", sort, pager (25/page) | Shared | - | - | No | Code-read only |

Hard-coded: `limit: 200` (API caps at 500), audience description strings (same helper exported and reused by the builder). Gaps: read-only; no way to re-run or roll back from here (the copy says rollback happens in the builder).

## 2.4 Run log - `/automations/runs` (`automation-runs`)

Purpose: every execution across every business, including dry runs from the builder.

Data: `GET /api/admin/automations/runs/recent?status=&slug=&limit=200` -> automations.js:436 -> automation_runs. Tiles Shown/OK/Failed/Skipped use server-side status counts.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Status buttons: all / ok / failed / skipped | Filter | GET `?status=` | - | No | Code-read only |
| Refresh | Reload | GET | - | No | Code-read only |
| Business-slug filter box + Filter button (or Enter) | Applies `slug` filter (exact slug) | GET `?slug=` | - | No | Code-read only |
| Run row click | Expands to show each step (status badge, name, type, id, ms, error) | none | - | No | Code-read only |
| Show output / Hide output (per step) | Reveals the step output JSON | - | - | No | Code-read only |

Hard-coded: `limit: 200`; status list. Gaps: no date filter, no automation filter on this page (use the builder Runs tab, last 50); step output can contain business data and is shown in full.

---

# PART 3 - APP STORE

Two systems live here (registry comment): the **Composio** catalogue + connections (`platform_connections`, `platform_connection_categories`, `entity_connections`) which is live, and the older `apps`/`site_apps` system which is empty and superseded (its routes still answer; the screens here use `module_catalog` instead). A third system, the **Store** (`store_*` tables), is the operator's item/version/plan/grant/push system.

Connections: Connections catalog (what is offered) -> Connections (who connected what) -> business dashboard store view (`AppStoreView` is the same file in both repos). Store pushes mirror installs into `entity_modules` (store.js:58-75), which is what App Manager / Business Apps display. Composio needs `COMPOSIO_API_KEY` on the API server.

## 3.1 Store - `/store` (`store`) and hidden `/store/items/:id` (`store-item`)

Purpose: everything the operator ships (apps, modules, maps, parsers, Ghost box releases): who gets it (free, by plan, by grant) and every push.

Data: `GET /api/admin/store/items` (store.js:108), `/meta` (:100), `/plans` (:371), `/businesses/:slug` (:475), item detail `GET /items/:id` (:141). Tables: store_items, store_versions, store_installs, store_deployments, store_plan_items, store_grants, billing_plan, billing_subscription. A 501 shows "The store is not on the database yet" (run `sql/billing.sql`, `sql/store.sql`).

Controls - Store page
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Tabs: Items / Plans / One business | Switch view | - | - | No | Code-read only |
| Items: + Add item -> modal (Name*, Key* lowercase, Kind, Who gets it, One line, Icon, Category; Add / Cancel) | Creates a draft item and opens its page | `POST /api/admin/store/items` (store.js:127) | store_items | No | Code-read only |
| Items: row click | -> `/store/items/:id` | - | - | No | Code-read only |
| Items: table search | Filter | - | - | No | Code-read only |
| Plans: Price / month + Save price (per plan) | Updates a plan's price | `PUT .../store/plans/:key` (store.js:398) | billing_plan | No (affects billing figures) | Code-read only |
| Plans: "Includes" multiselect | Saves **immediately on each change**, sets which "By plan" items the plan includes | `PUT .../plans/:key {item_ids}` | store_plan_items | No | Code-read only |
| Plans: + New plan -> Name, Key, Price / month; Create plan / Cancel | Creates a plan | `POST .../store/plans` (store.js:381) | billing_plan | No | Code-read only |
| One business: slug box + Look up | Shows plan, entitlements and installs for a slug | `GET .../store/businesses/:slug` (store.js:475) | - | No | Code-read only |
| One business: Plan select | **Changes that business's plan the moment you pick one (no confirm)** | `PUT .../store/businesses/:slug/plan` (store.js:497) | billing_subscription (upsert, provider `operator`) | No notification from the API; affects entitlements and possibly billing | Code-read only |
| One business: item name link | -> `/store/items/:id` | - | - | No | Code-read only |

Controls - Store item page (breadcrumb "Store", tabs: Publish & push, Who gets it, Installs, Details)
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Publish: Version*, What changed, Manifest (JSON) + Publish | Creates a new version (manifest must be valid JSON; apps need `runtime`); disabled if archived | `POST .../items/:id/versions` (store.js:174) | store_versions, store_items | No | Code-read only |
| Push: action radios (Release to everyone / Offer early / Install for them / Force this version) | Chooses the push type | - | - | No | Code-read only |
| Push: Version select, audience radios (Businesses with a login / Certain industries / Named businesses / Every active listing), industries multiselect, slugs tags, Notes | Target | - | - | No | Code-read only |
| Preview (not for Release) | Counts will-change / skipped (with reasons and "asked to accept" counts) | `POST .../items/:id/deploy/preview` (store.js:267) | none | No | Code-read only |
| Push (+ confirm; red for Force) | Releases/offers/installs/forces the version. Never forces a version that needs unaccepted permissions (offers instead). | `POST .../items/:id/deploy` (store.js:278) | store_deployments, store_installs, entity_modules (mirror for apps/modules) | No SMS/email from the push. Businesses see "update available" / new installs on their dashboards. | Code-read only |
| Versions and Pushes tables | History | - | - | No | Code-read only |
| Who gets it: slugs tags, Why, Expires (date) + Grant | Gives a business the item by hand | `POST .../store/grants` (store.js:437) | store_grants | No | Code-read only |
| Who gets it: Revoke (grant row) | Removes the grant (no confirm) | `DELETE .../grants/:id` (store.js:466) | store_grants | No | Code-read only |
| Who gets it: "Store -> Plans" link | -> `/store` | - | - | No | Code-read only |
| Installs tab: table search | Filter | `GET .../items/:id/installs` (store.js:350) | - | No | Code-read only |
| Details: Name, Who gets it, One line, Description, Icon, Category + Save | Edits the item | `PUT .../items/:id` (store.js:161) | store_items | No | Code-read only |
| Details: Archive / Unarchive | Hides the item from every business's store (installs stay) / restores | `PUT .../items/:id {status}` | store_items | No | Code-read only |

Gaps: not covered by the live booking test (the report only lists NEXT GENT 403s). Plan select and grant Revoke act without a confirm dialog. Hard-coded: access labels (Free for everyone / By plan / By grant only), audience descriptions, `pageSize 10` on history tables.

## 3.2 Connections catalog - `/apps/store` (`app-store`)

Purpose: the Composio toolkit catalogue; sync it, and switch on the ones businesses may see.

Data: `GET /api/admin/connections/catalog` (composio.js:89: tools, categories, composio_configured) and `GET /api/admin/connections/status` (composio.js:428). Tables `platform_connections`, `platform_connection_categories`. Tiles: offered / in catalogue / categories.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload catalogue | GET catalog | - | No | Code-read only (not in live report) |
| Sync from Composio (confirm "Sync"; disabled when Composio not configured; button text shows progress) | Pulls every Composio toolkit in slices (up to 40 calls). New ones arrive switched **off**; existing choices untouched | `POST /api/admin/connections/sync` (composio.js:167) repeated with cursor | platform_connections, platform_connection_categories | **Outward calls to the Composio API.** No messages to businesses or guests. | Code-read only |
| Search tools box + Clear search | Searches the whole catalogue (ignores the selected category while typing) | - | - | No | Code-read only |
| Category chips (All + per category) + Clear | Filter | - | - | No | Code-read only |
| Tool row click -> detail sheet (Close X / Escape / backdrop) | Shows logo, category, auth scheme, description. No connect buttons in admin mode | - | - | No | Code-read only |
| Offer switch (per row, `role=switch`) | Toggles `is_active` (shown to businesses or not); optimistic, reverts with an error toast | `PUT /api/admin/connections/catalog/:toolId {is_active}` (composio.js:113) | platform_connections | No (changes what every business sees in its store) | Code-read only |
| Pager (Previous, page numbers, Next; 60 per page) | Paging | - | - | No | Code-read only |
| "Try again" (error state) | Reload | GET catalog | - | No | Code-read only |

Hard-coded: `perPage 60`, up-to-40-slice sync loop. Gaps: tools synced with no auth config id cannot be connected by a business; the reorder/edit of a single tool is on the Connections screen (3.3), not here.

## 3.3 Connections - `/booking/connections` (`booking-connections`, registered in App Store group)

Purpose: which business has connected which Composio tool, plus hand-editing catalogue entries.

Data: `GET /api/admin/connections?slug=` (composio.js:415; entity_connections + names), `/catalog`, `/status`. Tiles: tools offered, connected, awaiting authorisation, Composio state.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload status, catalog, connections | GETs | - | No | Code-read only |
| Add tool (header, Tool catalog tab only) and empty-state button | Opens the tool form | - | - | No | Code-read only |
| Tabs: Connections / Tool catalog | Switch | - | - | No | Code-read only |
| Connections tab: business picker, search | Filter | GET `?slug=` | - | No | Code-read only |
| Connect a tool (needs a business) -> modal: search box, per-tool Connect (disabled with no auth config or already connected; first 100 shown) | Starts a Composio authorisation **on behalf of that business**; opens the returned authorisation page in a new browser tab | `POST /api/admin/connections/:slug/:toolId/connect` (composio.js:430) | entity_connections (pending) | **Outward call to Composio**; the OAuth page opens in your browser. No guest/business message. 501 if Composio is not configured. | Code-read only |
| Check (row, pending only) | Re-reads authorisation status from Composio | `POST .../:slug/:toolId/refresh` (composio.js:448) | entity_connections | Outward call to Composio (status read) | Code-read only |
| Disconnect (row, not already disconnected) + confirm | Deletes the Composio account and marks it disconnected | `DELETE .../:slug/:toolId` (composio.js:457) | entity_connections | Outward call to Composio (delete account) | Code-read only |
| Tool catalog tab: Edit (row) -> form (Tool ID*, Name*, Description, Category, Logo URL, Icon, Composio app key, Auth config id, Auth scheme, Sort order, Featured, Listed) | Saves a tool (ID immutable after save) | `POST /catalog` (composio.js:97, upsert on tool_id) or `PUT /catalog/:toolId` (composio.js:113) | platform_connections | No | Code-read only |
| Tool catalog tab: Unlist (row) + confirm | Sets `is_active:false` (connected businesses keep their connection) | `DELETE .../catalog/:toolId` (composio.js:128) | platform_connections | No | Code-read only |
| Banners (Composio not configured / unreachable) | Info only | GET status | - | No | Code-read only |

Hard-coded: status tones; connect list capped at 100 visible. Gaps: overlaps with 3.2 for catalogue editing; "Disconnect" removes the real third-party account link.

## 3.4 App Manager - `/apps/manager` (`app-manager`)

Purpose: read-only list of installable apps (`module_catalog`).

Data: `GET /api/admin/entity-modules/summary` -> admin.js:3887 -> `module_catalog` (+ `entity_modules`). Shows app name/icon/key, Core badge, category, Listed/Hidden, About.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload | GET summary | - | No | Code-read only |
| Table search "Search apps...", sort, pager | Shared | - | - | No | Code-read only |

Gaps: no add/edit; the banner says to install via Business Apps and ship versions via Store. The older `apps` table and `/api/admin/apps` are intentionally not used.

## 3.5 Business Apps - `/apps/business-apps` (`biz-apps`)

Purpose: every directory business with the apps installed from `entity_modules`; install or uninstall per business.

Data: `GET /api/admin/gcr/entities` (admin.js:188; ~4,156 rows) and `GET /api/admin/entity-modules/summary` (admin.js:3887: catalog, installs_by_slug, totals). Tiles: businesses, with installs, total installs, apps in catalogue. Paged client-side, 50/page.

Controls
| Control | What it does | API call | Writes to | Sends outward? | Status |
| --- | --- | --- | --- | --- | --- |
| Refresh | Reload both | GETs | - | No | OK (live) |
| Table search "Search by name or slug..." | Filter | - | - | No | OK (live) |
| Open dashboard (row; disabled while opening; no slug = disabled) | Opens the business's own dashboard in a new tab signed in as admin via a short-lived pass; falls back to an unauthenticated link if the pass route returns 404/405/501 | `POST /api/admin/impersonate {slug}` (admin-impersonate.js:68) | admin_impersonation_audit | No message. Opens a browser tab acting as the business. | Not tested (impersonation) |
| Manage (row) -> modal listing the catalogue | Opens the per-business install list | none (data already loaded) | - | No | OK (live) |
| Install (modal row) | Enables that app for the business | `POST /api/admin/businesses/:slug/modules {key, enabled:true}` (admin.js:3982) | entity_modules (upsert) | No | OK (live) (POST 200, "Team 1" persisted) |
| Uninstall (modal row, hidden for Core apps) + confirm | Sets `enabled=false` | same POST `{enabled:false}` | entity_modules (row stays, `enabled=false`) | No | OK (live) (200) |

Hard-coded: none beyond copy. Gaps: uninstall never deletes the `entity_modules` row (a leftover `team` / `enabled=false` row for test-restaurant remains); installs here do not write `store_installs`, so the Store's per-item Installs tab does not see them; no bulk install.

---

# Cross-cutting gaps and hard-coded values (summary)

1. **Undeployed API fixes the dashboard depends on:** c1bd6d2 (price tiers `amount`->`price`, calendar `note`->`title`) and 3779e6f (list caps via `rangeUpTo`: offerings, capacity, calendars/feeds, parser log, integrations). Until deployed: price tiers and Block dates fail on live, and Inventory / Offerings stay truncated.
2. **JSX still needs changes even after those deploys:** Offerings requests `limit: 500`; price tier list reads `amount`/`min_qty`/`max_qty` (live columns are `price`, `age_min`, `age_max`, ...); Date Claims table reads `note` (column is `title`).
3. **Likely-truncating reads not covered by the fix:** `/search` and `/industry-calendar` read `entity` with a plain `.limit(4000/5000)`; PostgREST caps at 1,000 (not verified live).
4. **Outward-sending controls (all deliberately not exercised in the live test):** Openings -> Send to N (real SMS to opted-in in-town tourists via `/api/admin/sms-blast`); Openings -> Post deal (public deals feed + Trip Swipe cards); Calendar Feeds -> Sync now (HTTP fetch of third-party URL); Builder -> Run for real, Installs -> Run now, Push (installs automations whose schedules/events then send SMS/email); Connections -> Connect/Check/Disconnect and Catalog sync (calls to Composio); Business Apps -> Open dashboard (impersonation). Bookings Confirm and the Bookings create/edit handlers contain **no** send code.
5. **Actions with no confirm dialog:** Store plan select (changes billing_subscription), Store grant Revoke, Catalogue Offer switch, Plan "Includes" multiselect.
6. **UX gaps:** Date Claims "Block dates" disabled with no explanation; Promos modal has no business field; Availability has no Create button; Overview "Connections" chip vs "Connected integrations" card are different systems.
7. **Hard-coded in the dashboard:** offering kinds/units, booking statuses, availability statuses, deal types, iCal providers, promo types, SMS length 160, openings windows and thresholds, default date windows (60/30/3/2 days), industry emoji icons, list limits (500/1000/2000/3000), pager size 50 (config), default time zone America/Chicago, Store access labels. Served by the API instead: step types, triggers, events, industries, verticals, capabilities and filters, module catalogue, Composio tools.
8. **Registry vs brief:** App Store shows 5 sidebar entries (not 2). The hidden routes are `/booking/calendar/:slug`, `/booking/industries/:vertical`, `/automations/build/:id`, `/store/items/:id`.
9. **Leftover live test data to clean up (from the test report):** offering f2c19925-6571-445a-b33b-e84266e1cfcb, booking a2208751-701f-4298-9647-8e5f5223c319, promo d3c33e31-2226-4172-b0af-496162eba581, archived automation 6c9f557c-77bd-401c-a6ce-e58fd37e6d09, `entity_modules` row team/enabled=false for test-restaurant.
