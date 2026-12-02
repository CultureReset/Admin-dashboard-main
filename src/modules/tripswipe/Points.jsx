/**
 * Points & rewards.
 *
 * Edits the `public.points_config` row (id = 1) through
 * GET/PUT /api/tourist/points-config (admin only, gcr-api-clean
 * routes/tourist.js). That row is what the API actually uses:
 * `awardPoints` reads `earn[reason]` and GET /api/tourist/points reads `tiers`.
 *
 * Earlier this screen edited platform_settings[points_config], which nothing
 * reads, so changes never took effect.
 */

import { useRef } from 'react';
import { Notice, PageHeader } from '../../ui/primitives.jsx';
import { ConfigCard } from '../../components/ConfigCard.jsx';
import { endpoints } from '../../api/endpoints.js';
import { fields } from '../../lib/fields.jsx';

/** Earn reasons present in the live row. Unknown keys are kept as-is on save. */
const EARN_KEYS = [
  ['save', 'Save a place'],
  ['super_like', 'Super like'],
  ['check_in', 'Check-in'],
  ['review', 'Review'],
  ['photo', 'Photo upload'],
  ['video', 'Video upload'],
  ['social_tag', 'Social tag'],
  ['verified_booking', 'Verified booking'],
];

const earnField = (key) => `earn__${key}`;

const validateTiers = (value) => {
  if (typeof value !== 'string' || !value.trim()) return 'Add at least one tier.';
  let parsed;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null; // SchemaForm reports invalid JSON itself.
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return 'Tiers must be a list.';
  for (const t of parsed) {
    if (!t || typeof t.name !== 'string' || !t.name.trim()) return 'Every tier needs a name.';
    if (typeof t.min !== 'number' || t.min < 0) return `Tier "${t.name}" needs a numeric min of 0 or more.`;
  }
  return null;
};

const schema = {
  groups: [
    {
      title: 'Points earned per action',
      fields: EARN_KEYS.map(([key, label]) =>
        fields.number(earnField(key), label, { min: 0, step: 1 }),
      ),
    },
    {
      title: 'Tiers',
      fields: [
        fields.json('tiers', 'Tiers', {
          rows: 10,
          validate: validateTiers,
          help: 'A list of { "name", "min", "perks" }. "min" is the points balance needed to reach the tier.',
        }),
      ],
    },
  ],
};

export default function Points() {
  // The full earn object as loaded, so keys this form doesn't list survive a save.
  const loadedEarn = useRef({});

  const toFormValues = (config) => {
    const earn = config?.earn && typeof config.earn === 'object' ? config.earn : {};
    loadedEarn.current = earn;
    const values = { tiers: JSON.stringify(Array.isArray(config?.tiers) ? config.tiers : [], null, 2) };
    for (const [key] of EARN_KEYS) values[earnField(key)] = earn[key] ?? null;
    return values;
  };

  const toRequestBody = (values) => {
    const earn = { ...loadedEarn.current };
    for (const [key] of EARN_KEYS) {
      const v = values[earnField(key)];
      if (v === null || v === undefined || v === '') delete earn[key];
      else earn[key] = Number(v);
    }
    return { earn, tiers: values.tiers };
  };

  return (
    <>
      <PageHeader
        title="Points & rewards"
        description="What earns points, and the tiers a balance unlocks."
      />
      <Notice tone="info" title="Source">
        Edits the <code className="mono">points_config</code> table (row 1) via{' '}
        <code className="mono">/api/tourist/points-config</code>. This is the table the points
        API reads when it awards points and reports tiers. Leaving an action blank means it earns nothing.
      </Notice>
      <div style={{ height: 'var(--space-4)' }} />
      <ConfigCard
        title="Points configuration"
        subtitle="Read from and written to /api/tourist/points-config."
        schema={schema}
        getPath={endpoints.tripswipe.pointsConfig}
        responseKeys={['config']}
        toFormValues={toFormValues}
        toRequestBody={toRequestBody}
      />
    </>
  );
}
