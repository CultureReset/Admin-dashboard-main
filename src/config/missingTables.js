/**
 * Tables some screens depend on that do not exist in the live database yet
 * (checked read-only against information_schema in cyber check, Dec 1, 2026).
 *
 * A screen whose table is listed here shows a "not set up yet" state and makes
 * no calls that would fail. When the table is created on the API side, delete
 * its entry and the screen works as before. No other change needed.
 */

export const MISSING_TABLES = {
  update_links: {
    table: 'update_links',
    what: 'Daily SMS update links',
    detail:
      'gcr-api-clean routes/update-link.js stores every link in public.update_links, which does not exist. Generating a link fails, and "today" always looks empty.',
  },
  integrations: {
    table: 'integrations',
    what: 'Per-business provider connections',
    detail:
      'GET /api/admin/platform/integrations reads public.integrations, which does not exist, so this list cannot load.',
  },
};

export function isTableMissing(name) {
  return Object.prototype.hasOwnProperty.call(MISSING_TABLES, name);
}
