/**
 * Settings screens whose values the public site (gulfcoastradar.com, the
 * gcr-unified repo) does not use, or uses only partly.
 *
 * This is the one place to update when a public-site fix ships: delete the
 * entry (or move it from 'not-shown' to 'partial') and the banner on that
 * screen changes. Keys are module ids from src/modules/registry.js.
 *
 * Source: the admin / gcr-unified / gcr-api-clean cross-reference
 * (Nov 28, 2026). Checked against gcr-unified `master` @ 23b5832.
 */

export const PUBLIC_VISIBILITY = {
  'sms-settings': {
    level: 'not-shown',
    reason:
      'Nothing reads sms_config. The public Swipe page asks /api/admin/sms-config, which does not exist, so it uses its built-in popup settings and the hardcoded join number.',
  },
  'platform-auth': {
    level: 'not-shown',
    reason: 'Nothing in the API reads auth_config. Sign-in options are fixed in code.',
  },
  'gcr-site-editor': {
    level: 'not-shown',
    reason:
      'The public hero text and the category tiles are hardcoded on the public site. site_hero and category_cards are not read (there is no public category-cards route).',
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
  },
  'tripswipe-businesses': {
    level: 'not-shown',
    reason:
      'The public deck looks these rows up by "slug" instead of entity_slug, so it does not apply them yet.',
  },
  'tripswipe-tonight': {
    level: 'partial',
    reason:
      'Shown in the deck, but the public side reads cta_label instead of cta_text (the button says "Learn More"), ignores the subtitle and ignores priority.',
  },
};

export function publicVisibilityFor(moduleId) {
  return PUBLIC_VISIBILITY[moduleId] || null;
}
