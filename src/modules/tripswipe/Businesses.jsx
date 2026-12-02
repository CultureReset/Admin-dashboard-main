/**
 * Per-entity Trip Swipe settings.
 *
 * GET /api/admin/tripswipe/settings           all rows
 * GET /api/admin/tripswipe/settings/:slug     one entity
 * PUT /api/admin/tripswipe/settings/:slug     save
 */

import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Card, LoadingBlock, PageHeader, Stat } from '../../ui/primitives.jsx';
import { DataTable } from '../../ui/DataTable.jsx';
import { SchemaForm } from '../../ui/SchemaForm.jsx';
import { Modal } from '../../ui/Modal.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { EntityPicker, useEntities } from '../../components/EntityPicker.jsx';
import { api, unwrapList, unwrapItem } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { columns, fields } from '../../lib/fields.jsx';

// `tripswipe_business_settings` on the live database has only:
// entity_slug, enabled, show_on_tripswipe, sponsored, boost_score
// (plus id/created_at/updated_at). The API spreads the request body straight
// into the row, so any other key makes the save fail. The form edits exactly
// these columns and `toPayload` sends nothing else.
const SETTINGS_COLUMNS = ['enabled', 'show_on_tripswipe', 'sponsored', 'boost_score'];

const settingsSchema = {
  groups: [
    {
      title: 'Deck',
      fields: [
        fields.bool('enabled', 'Enabled', {
          defaultValue: true,
          help: 'Master switch for this business in Trip Swipe.',
        }),
        fields.bool('show_on_tripswipe', 'Show in the swipe deck', { defaultValue: true }),
        fields.bool('sponsored', 'Sponsored', { defaultValue: false }),
        fields.number('boost_score', 'Boost score', {
          step: 1,
          defaultValue: 0,
          help: 'Higher values surface earlier in the deck.',
        }),
      ],
    },
  ],
};

/** Keep only real columns; blank numbers become null. */
function toPayload(values) {
  const out = {};
  for (const key of SETTINGS_COLUMNS) {
    if (!(key in values)) continue;
    let v = values[key];
    if (key === 'boost_score') v = v === '' || v == null ? null : Number(v);
    out[key] = v;
  }
  return out;
}

/** Shown in the deck only when both switches are on (missing = on, the API default). */
const inDeck = (row) => row.enabled !== false && row.show_on_tripswipe !== false;

export default function TripSwipeBusinesses() {
  const toast = useToast();
  const { entities } = useEntities();
  const [editingSlug, setEditingSlug] = useState(null);
  const [editingValues, setEditingValues] = useState(null);
  const [loadingOne, setLoadingOne] = useState(false);
  const [pickSlug, setPickSlug] = useState(null);

  const { data, loading, error, reload } = useAsync(
    async () => unwrapList(await api.get(endpoints.tripswipe.settings()), ['settings']),
    [],
    { initialData: [] },
  );

  const settings = data || [];
  const nameBySlug = useMemo(
    () => Object.fromEntries(entities.map((e) => [e.slug, e.name])),
    [entities],
  );

  const rows = useMemo(
    () =>
      settings.map((row) => ({
        ...row,
        __name: nameBySlug[row.entity_slug] || row.entity_slug,
      })),
    [settings, nameBySlug],
  );

  const enabled = settings.filter(inDeck).length;

  /** Load the individual row before editing — the list may be a summary. */
  useEffect(() => {
    if (!editingSlug) {
      setEditingValues(null);
      return;
    }
    let cancelled = false;
    setLoadingOne(true);
    api
      .get(endpoints.tripswipe.settingsForSlug(editingSlug))
      .then((payload) => {
        if (!cancelled) setEditingValues(unwrapItem(payload, ['settings', 'setting']) || {});
      })
      .catch(() => {
        // No row yet for this entity — start from an empty form.
        if (!cancelled) setEditingValues({});
      })
      .finally(() => {
        if (!cancelled) setLoadingOne(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editingSlug]);

  const save = async (values) => {
    await api.put(endpoints.tripswipe.settingsForSlug(editingSlug), toPayload(values));
    toast.success(`${nameBySlug[editingSlug] || editingSlug} saved.`);
    setEditingSlug(null);
    await reload();
  };

  return (
    <>
      <PageHeader
        title="Trip Swipe businesses"
        description="Which listings appear in the swipe deck, and how their cards look."
        actions={<Button onClick={reload} disabled={loading}>Refresh</Button>}
      />

      <div className="grid-auto" style={{ marginBottom: 'var(--space-5)' }}>
        <Stat label="Configured" value={settings.length} />
        <Stat label="In the deck" value={enabled} tone="success" />
        <Stat label="Directory listings" value={entities.length} />
      </div>

      <Card title="Configure a business" subtitle="Pick any listing, whether or not it has settings yet.">
        <div className="row-wrap" style={{ alignItems: 'flex-end' }}>
          <EntityPicker value={pickSlug} onChange={setPickSlug} label="Business" />
          <Button variant="primary" disabled={!pickSlug} onClick={() => setEditingSlug(pickSlug)}>
            Edit settings
          </Button>
        </div>
      </Card>

      <div style={{ height: 'var(--space-5)' }} />

      <Card padded={false} title="Configured businesses">
        <div style={{ padding: 'var(--space-4) var(--space-5)' }}>
          <DataTable
            columns={[
              columns.primary('__name', 'Business', 'entity_slug'),
              columns.number('boost_score', 'Boost'),
              columns.bool('sponsored', 'Sponsored'),
              {
                key: 'show_on_tripswipe',
                header: 'Deck',
                render: (row) =>
                  inDeck(row) ? <Badge tone="success">Shown</Badge> : <Badge>Hidden</Badge>,
              },
              {
                key: '__actions',
                header: '',
                align: 'right',
                sortable: false,
                searchable: false,
                stopPropagation: true,
                render: (row) => (
                  <Button size="sm" onClick={() => setEditingSlug(row.entity_slug)}>Edit</Button>
                ),
              },
            ]}
            rows={rows}
            loading={loading}
            error={error}
            onRetry={reload}
            rowKey="entity_slug"
            searchPlaceholder="Search businesses…"
            emptyTitle="Nothing configured"
            emptyDescription="Pick a business above to add its Trip Swipe settings."
          />
        </div>
      </Card>

      <Modal
        open={Boolean(editingSlug)}
        onClose={() => setEditingSlug(null)}
        size="lg"
        title={editingSlug ? `Trip Swipe — ${nameBySlug[editingSlug] || editingSlug}` : ''}
      >
        {loadingOne && <LoadingBlock />}
        {!loadingOne && editingValues && (
          <SchemaForm
            schema={settingsSchema}
            initialValues={editingValues}
            onSubmit={save}
            onCancel={() => setEditingSlug(null)}
            submitLabel="Save settings"
          />
        )}
      </Modal>
    </>
  );
}
