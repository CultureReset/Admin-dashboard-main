/**
 * Settings screens whose values the public site (gulfcoastradar.com, the
 * gcr-unified repo) does not use, or uses only partly.
 *
 * HOW TO UPDATE
 *  - The public site starts reading these settings only once BOTH of these are
 *    deployed, API first:
 *      1. gcr-api-clean PR #139  (serves /api/gcr/site-config and /api/gcr/tripswipe/*)
 *      2. gcr-unified PR #61     (reads them, with built-in fallbacks)
 *    When both are live, flip the two flags below to `true`. Every entry that
 *    has an `afterDeploy` block then switches to it ('shown' removes the banner,
 *    'partial' shows the narrower reason). No other edit is needed.
 *  - Entries with no `afterDeploy` stay flagged until the public side changes.
 *  - Keys are module ids from src/modules/registry.js.
 *
 * Source: the admin / gcr-unified / gcr-api-clean cross-reference (Nov 28, 2026),
 * updated against gcr-api-clean #139 and gcr-unified #61 (Dec 1, 2026).
 */

/** Flip to true once the matching PR is merged AND deployed to production. */
export const DEPLOYED = {
  /** gcr-api-clean #139: API routes the public site needs. Gate 1 (deploy first). */
  apiPr139: false,
  /** gcr-unified #61: the public site reads them. Gate 2 (the one that makes values visible). */
  unifiedPr61: false,
};

const publicSideLive = () => DEPLOYED.apiPr139 && DEPLOYED.unifiedPr61;

export const PUBLIC_VISIBILITY = {
  'sms-settings': {
    level: 'not-shown',
    reason:
      'Nothing reads sms_config yet. The public Swipe page asks /api/admin/sms-config, which does not exist, so it uses its built-in popup settings and the hardcoded join number.',
    afterDeploy: {
      level: 'partial',
      reason:
        'The public site reads only the join number (from_number) and the popup settings (popup_enabled, popup_trigger, popup_value). Provider, sender ID, signature, opt-out text, daily cap and the sending switch are not used by the public site.',
    },
  },
  'platform-auth': {
    level: 'not-shown',
    reason: 'Nothing in the API reads auth_config yet. Sign-in is phone-only on the public site.',
    afterDeploy: {
      level: 'partial',
      reason:
        'The public sign-in page reads only email_enabled and sms_enabled. Phone stays on unless email is on, so there is always a way in.',
    },
  },
  'gcr-site-editor': {
    level: 'not-shown',
    reason:
      'The public hero text and the home category tiles are hardcoded. site_hero and category_cards are not read yet.',
    afterDeploy: {
      level: 'partial',
      reason:
        'The home page uses the hero and the tiles whose page is blank or "home". Tiles for other pages are not shown on the public site.',
    },
  },
  'gcr-rails': {
    level: 'not-shown',
    reason:
      'The public site never calls the page-rails route. Rail items only nudge ranking inside the paginated business list.',
  },
  'gcr-ads': {
    level: 'not-shown',
    reason: 'The API serves /api/gcr/ads, but the public site never calls it.',
  },
  'gcr-coupons': {
    level: 'not-shown',
    reason: 'No public route reads coupons, so they cannot be shown or redeemed.',
  },
  'tripswipe-sponsored': {
    level: 'not-shown',
    reason:
      'The public deck only renders a sponsored card that has an images list. This table has a single image_url, so no sponsored card can appear yet.',
    afterDeploy: { level: 'shown' },
  },
  'tripswipe-businesses': {
    level: 'not-shown',
    reason:
      'The public deck looks these rows up by "slug" instead of entity_slug, so it does not apply them yet.',
    afterDeploy: {
      level: 'partial',
      reason:
        'The public deck hides a business when Enabled or "Show in the swipe deck" is off. Boost score and Sponsored are stored but do not change the deck yet.',
    },
  },
  'tripswipe-tonight': {
    level: 'partial',
    reason:
      'Shown in the deck, but the public side reads cta_label instead of cta_text (the button says "Learn More"), ignores the subtitle and ignores priority.',
    afterDeploy: { level: 'shown' },
  },
};

/** The banner to show for a screen right now, or null when nothing needs flagging. */
export function publicVisibilityFor(moduleId) {
  const entry = PUBLIC_VISIBILITY[moduleId];
  if (!entry) return null;
  if (entry.afterDeploy && publicSideLive()) {
    const next = entry.afterDeploy;
    return next.level === 'shown' ? null : { level: next.level, reason: next.reason };
  }
  return { level: entry.level, reason: entry.reason };
}
