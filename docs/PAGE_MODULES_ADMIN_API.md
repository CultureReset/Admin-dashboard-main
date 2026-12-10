# Page modules admin API (contract)

Status: **not implemented** in `gcr-api-clean`. The dashboard screen
(`src/modules/directory/PageModules.jsx`, Directory > Page modules) is wired to
these paths and shows "API route not available yet" on 404/503. Paths are in
`src/api/endpoints.js` under `endpoints.unverified.pageModules`; move them out
of `unverified` once the routes are live.

All routes are admin-only (`platform_admins`). Tables: `page_module_types`
(catalog) and `entity_page_modules` (per-business state). The shapes below are
the API-facing contract; map them to the real columns server side.

## Slug rule

Per gcr-api-clean CLAUDE.md, the slug is never taken from a business owner's
request. These are admin routes: the admin names the slug explicitly in the
path, and the handler must check the caller against `platform_admins` first.
Unknown slug returns 404.

## GET /api/admin/page-modules/types

Response: `{ "types": [ PageModuleType, ... ] }` ordered by `default_order`.

```json
{
  "key": "menu",
  "label": "Menu",
  "description": "Menu sections and items",
  "source_tables": ["menu_sections", "menu_items"],
  "entity_types": ["restaurant", "bar"],
  "default_on": true,
  "default_order": 20,
  "admin_only": false
}
```

## GET /api/admin/page-modules/types/:key

Response: `{ "type": PageModuleType }`. 404 if the key is unknown.

## PATCH /api/admin/page-modules/types/:key

Body (any subset; unknown fields rejected with 400):

| field | type |
| --- | --- |
| `label` | non-empty string |
| `description` | string or null |
| `default_on` | boolean |
| `default_order` | integer |
| `admin_only` | boolean |
| `entity_types` | array of strings |

`key` and `source_tables` are read-only (they bind code to schema). Response:
`{ "type": PageModuleType }` (the updated row).

## GET /api/admin/page-modules/entity/:slug

Returns every module type applicable to the business's entity type, merged with
its `entity_page_modules` rows.

```json
{
  "slug": "some-business",
  "entity_type": "restaurant",
  "modules": [
    {
      "module_key": "menu",
      "label": "Menu",
      "admin_only": false,
      "default_on": true,
      "enabled": true,
      "sort_order": 20,
      "overridden": false
    }
  ]
}
```

`enabled`/`sort_order` are the effective values. `overridden` is true when an
`entity_page_modules` row exists.

## PUT /api/admin/page-modules/entity/:slug

Force-toggle. Body:

```json
{ "modules": [ { "module_key": "menu", "enabled": false, "sort_order": 20 } ] }
```

- `module_key` required and must exist in `page_module_types`; `enabled`
  required boolean; `sort_order` optional integer.
- Upserts one `entity_page_modules` row per item for that slug only.
- `{ "module_key": "menu", "reset": true }` deletes the override, returning the
  module to its type default.

Response: same shape as the GET for the slug (full effective state).

## Errors

JSON `{ "error": "message" }` with 400 (validation), 401/403 (not an admin),
404 (unknown slug/key), 503 (tables not migrated). The dashboard treats 404 and
503 on any of these routes as "API route not available yet".
