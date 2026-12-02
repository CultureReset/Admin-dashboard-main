/**
 * Owner status helpers for the Businesses list and the bulk invite tool.
 *
 * Data comes from GET /api/admin/gcr/entities?include=owner_status
 * (gcr-api-clean #139): each row gains owner_status ('linked' | 'invited' |
 * 'none'), invite_expires_at, has_email and has_phone. The API never returns
 * the raw email or phone.
 *
 * Before #139 is deployed the API ignores `include`, so rows carry no
 * owner_status. `statusAvailable` reports that, and the UI shows
 * "unavailable" and disables the bulk action instead of breaking.
 */

import { api, unwrapList } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';

/** Hard cap per bulk run, matching the API (400 above this). */
export const BULK_MAX = 200;

const VALID = new Set(['linked', 'invited', 'none']);

/** Slug -> { owner_status, invite_expires_at, has_email, has_phone }, or null when the API doesn't support it. */
export async function loadOwnerStatus() {
  const payload = await api.get(endpoints.entities.list(), { query: { include: 'owner_status' } });
  const rows = unwrapList(payload, ['entities']);
  const map = new Map();
  for (const row of rows) {
    if (!row?.slug || !VALID.has(row.owner_status)) continue;
    map.set(row.slug, {
      owner_status: row.owner_status,
      invite_expires_at: row.invite_expires_at || null,
      has_email: row.has_email === true,
      has_phone: row.has_phone === true,
    });
  }
  // Not one valid row means the API ignored the opt-in flag (not deployed yet).
  return map.size > 0 ? map : null;
}

export const OWNER_FILTERS = [
  { value: '', label: 'Any owner status' },
  { value: 'none', label: 'No owner' },
  { value: 'none-email', label: 'No owner, has email' },
  { value: 'none-phone-only', label: 'No owner, phone only' },
  { value: 'none-no-contact', label: 'No owner, no contact info' },
  { value: 'invited', label: 'Invited' },
  { value: 'linked', label: 'Linked' },
];

export function matchesOwnerFilter(info, filter) {
  if (!filter) return true;
  if (!info) return false;
  switch (filter) {
    case 'none':
      return info.owner_status === 'none';
    case 'none-email':
      return info.owner_status === 'none' && info.has_email;
    case 'none-phone-only':
      return info.owner_status === 'none' && !info.has_email && info.has_phone;
    case 'none-no-contact':
      return info.owner_status === 'none' && !info.has_email && !info.has_phone;
    default:
      return info.owner_status === filter;
  }
}

/** Plain-English label for each API result status. */
export const RESULT_LABELS = {
  would_invite: 'Would invite',
  already_linked: 'Already has an owner',
  already_invited: 'Invite already pending',
  inactive: 'Hidden (inactive)',
  not_found: 'Not found',
  no_email: 'No email on file',
  invited: 'Invited',
  invited_email_failed: 'Link created, email failed',
  error: 'Error',
};

export const RESULT_TONES = {
  would_invite: 'success',
  invited: 'success',
  already_linked: 'neutral',
  already_invited: 'info',
  inactive: 'neutral',
  not_found: 'danger',
  no_email: 'warning',
  invited_email_failed: 'warning',
  error: 'danger',
};
