/**
 * Open the business-owner dashboard for one slug as an admin.
 *
 * Calls POST /api/admin/impersonate { slug }, then opens the returned
 * dashboard_url (business dashboard + one-time pass) in a new tab.
 * Falls back to the legacy ?business= URL only if the API is unavailable
 * (501 / missing route) so Matt can still navigate while the migration
 * is pending — the business dashboard will not auto-sign-in in that case.
 */

import { api, ApiError } from '../api/client.js';
import { endpoints } from '../api/endpoints.js';
import { businessDashboardViewUrl } from '../config/env.js';

/**
 * @param {string} slug
 * @returns {Promise<{ ok: true, url: string, via: 'pass'|'legacy' } | { ok: false, error: string }>}
 */
export async function openDashboardAsAdmin(slug) {
  const clean = String(slug || '').trim();
  if (!clean) return { ok: false, error: 'Missing business slug.' };

  // Open the tab synchronously, inside the click, then point it at the URL once the API answers. Opening after an
  // await is treated as a popup by Safari and blocked.
  const tab = window.open('about:blank', '_blank');
  if (tab) tab.opener = null;
  const go = (u) => {
    if (tab && !tab.closed) tab.location.href = u;
    else window.open(u, '_blank', 'noopener,noreferrer');
  };

  try {
    const data = await api.post(endpoints.admin.impersonate(), { slug: clean });
    const url = data?.dashboard_url || null;
    if (!url || !data?.pass) {
      if (tab) tab.close();
      return { ok: false, error: 'The API did not return a dashboard pass.' };
    }
    go(url);
    return { ok: true, url, via: 'pass' };
  } catch (err) {
    const status = err instanceof ApiError ? err.status : 0;
    // Migration not applied yet, or older API without the route.
    if (status === 501 || status === 404 || status === 405) {
      const legacy = businessDashboardViewUrl(clean);
      if (legacy) {
        go(legacy);
        return {
          ok: true,
          url: legacy,
          via: 'legacy',
          warning:
            status === 501
              ? 'Impersonation audit table is not set up yet — opened without a signed-in pass.'
              : 'Impersonation endpoint not available — opened without a signed-in pass.',
        };
      }
    }
    if (tab && !tab.closed) tab.close();
    const message =
      (err instanceof ApiError && err.message) ||
      err?.message ||
      'Could not open the business dashboard.';
    return { ok: false, error: message };
  }
}
