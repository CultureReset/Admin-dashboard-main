/**
 * Structured listing data for one business, on the REAL live tables.
 *
 *   operations -> entity_operations   (one row per business)
 *   resources  -> bookable_resources  (units, rentals, bookable services)
 *   vessels    -> vessels
 *   amenities  -> entity_amenities    (plain text, read-only here)
 *   species    -> fish_species        (edited through the profile-rows route)
 *
 * Every form is built from the column map the API serves
 * (gcr-api-clean/routes/capabilities.js, checked against a live-schema
 * snapshot by `npm run check:columns` there).
 *
 * GET  /api/admin/platform/listing/:slug
 * GET  /api/admin/platform/capabilities?slug=
 * PUT  /api/admin/platform/listing/:slug/operations
 * POST /api/admin/platform/listing/:slug/:capability
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingBlock, Notice, Stat } from '../../ui/primitives.jsx';
import { DataTable } from '../../ui/DataTable.jsx';
import { SchemaForm } from '../../ui/SchemaForm.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { fields as f } from '../../lib/fields.jsx';

const prettify = (v) => String(v).replace(/_/g, ' ');

/** Column descriptor → SchemaForm field. */
function toFormField(column) {
  const help = [
    column.unit && column.unit !== '$' ? `In ${column.unit}.` : null,
    column.search === 'min' ? 'Filterable: at least this.'
      : column.search === 'max' ? 'Filterable: at most this.'
        : column.search === 'has' ? 'Filterable.'
          : column.search === 'eq' ? 'Filterable: exact match.'
            : null,
  ].filter(Boolean).join(' ') || undefined;
  const extra = { help, required: column.required || undefined };

  switch (column.type) {
    case 'int': return f.number(column.name, column.label, { min: 0, step: 1, ...extra });
    case 'decimal': return f.number(column.name, column.label, { min: 0, step: column.step || 0.01, ...extra });
    case 'bool': return f.bool(column.name, column.label, extra);
    case 'time': return f.time(column.name, column.label, extra);
    case 'date': return f.date(column.name, column.label, extra);
    default:
      if (column.long) return f.textarea(column.name, column.label, extra);
      // `suggestions` are a hint, not a constraint — the API stores whatever
      // is typed, so a business can call its boat something nobody listed.
      if (column.suggestions) {
        return f.select(
          column.name,
          column.label,
          [{ value: '', label: '—' }, ...column.suggestions.map((o) => ({ value: o, label: prettify(o) }))],
          extra,
        );
      }
      return f.text(column.name, column.label, extra);
  }
}

function toSchema(columns) {
  const groups = [];
  for (const column of columns) {
    const title = column.group || 'Details';
    let group = groups.find((g) => g.title === title);
    if (!group) { group = { title, fields: [] }; groups.push(group); }
    group.fields.push(toFormField(column));
  }
  return { groups };
}

function toValues(columns, record) {
  const out = {};
  for (const column of columns) {
    const v = record ? record[column.name] : undefined;
    if (v === undefined || v === null) out[column.name] = column.type === 'bool' ? (record ? false : column.default === true) : '';
    else if (column.type === 'time' && typeof v === 'string') out[column.name] = v.slice(0, 5);
    else out[column.name] = v;
  }
  return out;
}

/** Strip empties so a blank field clears the column rather than storing ''. */
function toRecord(columns, values) {
  const out = {};
  for (const column of columns) {
    const v = values[column.name];
    out[column.name] = v === '' || v === undefined ? null : v;
  }
  return out;
}

/** Live tables need a NOT NULL slug the form does not ask for. */
function withSlug(record) {
  if (record.slug || !record.name) return record;
  const base = String(record.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'item';
  return { ...record, slug: `${base}-${Math.random().toString(36).slice(2, 6)}` };
}

export default function AttributesPanel({ slug }) {
  const [open, setOpen] = useState(null);   // which capability is expanded

  const listing = useAsync(
    async () => (slug ? api.get(endpoints.bookingPlatform.listing(slug)) : null),
    [slug],
    { initialData: null },
  );

  const meta = useAsync(
    async () => (slug ? api.get(endpoints.bookingPlatform.capabilities(slug)) : null),
    [slug],
    { initialData: null },
  );

  // Open whatever the business already uses; fall back to the suggestion.
  useEffect(() => {
    if (open) return;
    if (!listing.data) {
      // listing failed: still let the editor open on the first capability
      const first = meta.data?.capabilities?.[0]?.key;
      if (listing.error && first) setOpen(first);
      return;
    }
    const used = listing.data.in_use || [];
    setOpen(used[0] || (listing.data.suggested || [])[0] || 'operations');
  }, [listing.data, listing.error, meta.data, open]);

  const capabilities = useMemo(
    () => (Array.isArray(meta.data?.capabilities) ? meta.data.capabilities : []),
    [meta.data],
  );

  if (!slug) {
    return <EmptyState icon="📐" title="No business selected" description="Pick a business to edit its listing data." />;
  }
  if ((listing.loading && !listing.data) || (meta.loading && !meta.data)) return <LoadingBlock />;
  if (meta.error) return <ErrorState error={meta.error} onRetry={meta.reload} />;
  if (!meta.data) return null;
  // The listing call can fail outright while the editor still works (the API
  // orders rows by a `sort_order` column some of these tables lack). Show the
  // editor with no rows rather than a dead error card, and say why.
  if (!listing.data && !listing.error) return null;

  const orderingFailed = Boolean(listing.error);
  const data = listing.data || { in_use: [], suggested: [], capabilities: {}, lists: {}, children: [] };
  const inUse = new Set(data.in_use || []);
  const suggested = new Set(data.suggested || []);
  const reload = () => listing.reload();

  return (
    <>
      {orderingFailed && (
        <>
          <Notice tone="warning" title="This business's existing rows could not be loaded">
            <p>
              The API answered “{listing.error.message}”{listing.error.status ? ` (${listing.error.status})` : ''}.
              {' '}It sorts rows by a <code>sort_order</code> column that some of these tables do not have, so ordering is unavailable and the saved rows were not returned.
              You can still add rows below; they save normally.
            </p>
            <div style={{ marginTop: 8 }}><Button size="sm" onClick={listing.reload}>Try again</Button></div>
          </Notice>
          <div style={{ height: 'var(--space-4)' }} />
        </>
      )}

      <Notice tone="info" title="Live listing tables">
        <p>
          Operating details (<code>entity_operations</code>), bookable resources
          (<code>bookable_resources</code>) and vessels (<code>vessels</code>). Any business can
          fill in any of them. Try them in <Link to="/booking/match">Find a Match</Link>.
        </p>
      </Notice>

      <div style={{ height: 'var(--space-4)' }} />

      <div className="grid-auto" style={{ marginBottom: 'var(--space-5)' }}>
        <Stat label="In use" value={inUse.size} tone={inUse.size ? 'success' : 'warning'} hint={[...inUse].join(', ') || 'nothing yet'} />
        <Stat label="Available" value={capabilities.length} hint="every one, to every business" />
        <Stat label="Type" value={data.entity_subtype || data.entity_type || '—'} />
        {data.children?.length > 0 && <Stat label="Child listings" value={data.children.length} tone="primary" />}
      </div>

      <Card title="What this business has" subtitle="Click one to fill it in. Nothing is restricted.">
        <div className="row-wrap" style={{ gap: 6 }}>
          {capabilities.map((c) => (
            <button
              key={c.key}
              type="button"
              className={`ui-multi__chip ${open === c.key ? 'is-active' : ''}`}
              onClick={() => setOpen(c.key)}
              title={c.hint}
            >
              {c.label}
              {inUse.has(c.key) && ' ✓'}
              {!inUse.has(c.key) && suggested.has(c.key) && ' ·'}
            </button>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 'var(--space-3)', fontSize: 12 }}>
          Rows are shown in whatever order the API returns them; ordering by position is not available here.
        </p>
        <p className="muted" style={{ marginTop: 'var(--space-3)', fontSize: 12 }}>
          ✓ already filled in · &nbsp;·&nbsp; suggested for this kind of business
        </p>
      </Card>

      <div style={{ height: 'var(--space-4)' }} />

      {capabilities
        .filter((c) => c.key === open)
        .map((c) => (
          <CapabilityEditor
            key={c.key}
            slug={slug}
            capability={c}
            state={data.capabilities[c.key]}
            onChanged={reload}
          />
        ))}

      <div style={{ height: 'var(--space-5)' }} />

      <EntityLists
        slug={slug}
        lists={meta.data.entity_lists || []}
        values={data.lists || {}}
      />

      {data.children?.length > 0 && (
        <>
          <div style={{ height: 'var(--space-5)' }} />
          <Card padded={false} title="Child listings" subtitle="Each is its own entity with its own capabilities.">
            <div style={{ padding: 'var(--space-4) var(--space-5)' }}>
              <DataTable
                columns={[
                  {
                    key: 'name',
                    header: 'Listing',
                    render: (r) => (
                      <Link to={`/directory/entity/${encodeURIComponent(r.slug)}`}>{r.name || r.slug}</Link>
                    ),
                  },
                  { key: 'entity_subtype', header: 'Type', hideOn: 'narrow' },
                ]}
                rows={data.children}
                rowKey="slug"
                searchPlaceholder="Search…"
              />
            </div>
          </Card>
        </>
      )}
    </>
  );
}

/** One capability: its single row, or its list of rows. */
function CapabilityEditor({ slug, capability, state, onChanged }) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);

  const columns = capability.columns || [];

  const saveSingle = async (values) => {
    await api.put(endpoints.bookingPlatform.listingOperations(slug), {
      record: toRecord(columns, values),
    });
    toast.success(`Saved to ${capability.table}.`);
    onChanged();
  };

  const add = async (values) => {
    await api.post(endpoints.bookingPlatform.listingRows(slug, capability.key), withSlug(toRecord(columns, values)));
    toast.success(`Added to ${capability.table}.`);
    setAdding(false);
    onChanged();
  };

  const update = async (values) => {
    await api.patch(endpoints.bookingPlatform.capabilityRow(capability.key, editing.id), toRecord(columns, values));
    toast.success('Saved.');
    setEditing(null);
    onChanged();
  };

  const remove = async (row) => {
    try {
      await api.del(endpoints.bookingPlatform.capabilityRow(capability.key, row.id));
      toast.success('Removed.');
      onChanged();
    } catch (err) {
      toast.error(err.message, 'Could not remove');
    }
  };

  if (capability.single) {
    return (
      <Card title={capability.label} subtitle={`${capability.hint} Writes to ${capability.table}.`}>
        <SchemaForm
          key={`${slug}-${capability.key}`}
          schema={toSchema(columns)}
          initialValues={toValues(columns, state?.row)}
          submitLabel="Save"
          onSubmit={saveSingle}
        />
      </Card>
    );
  }

  const rows = state?.rows || [];
  const preview = columns.filter((c) => c.search || c.required).slice(0, 5);

  return (
    <>
      <Card
        padded={false}
        title={capability.label}
        subtitle={`${capability.hint} Rows in ${capability.table}.`}
        actions={
          <Button size="sm" variant="primary" onClick={() => { setAdding((v) => !v); setEditing(null); }}>
            {adding ? 'Cancel' : `Add ${capability.label.replace(/s$/, '').toLowerCase()}`}
          </Button>
        }
      >
        <div style={{ padding: 'var(--space-4) var(--space-5)' }}>
          {adding && (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <SchemaForm schema={toSchema(columns)} submitLabel="Add" onSubmit={add} onCancel={() => setAdding(false)} />
            </div>
          )}
          {editing && (
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <SchemaForm
                key={editing.id}
                schema={toSchema(columns)}
                initialValues={toValues(columns, editing)}
                submitLabel="Save"
                onSubmit={update}
                onCancel={() => setEditing(null)}
              />
            </div>
          )}
          {rows.length === 0 && !adding ? (
            <p className="muted">Nothing recorded yet. Use the button above to add the first one.</p>
          ) : (
            <DataTable
              columns={[
                {
                  key: 'name',
                  header: 'Name',
                  render: (r) => r.name || <span className="faint">untitled</span>,
                },
                ...preview.filter((c) => c.name !== 'name').map((c) => ({
                  key: c.name,
                  header: c.label,
                  hideOn: c.required ? undefined : 'narrow',
                  render: (r) => {
                    const v = r[c.name];
                    if (v === null || v === undefined || v === '') return <span className="faint">—</span>;
                    if (typeof v === 'boolean') return v ? <Badge tone="success">yes</Badge> : <Badge tone="neutral">no</Badge>;
                    return `${v}${c.unit && c.unit !== '$' ? ` ${c.unit}` : ''}`;
                  },
                })),
                {
                  key: '__actions',
                  header: '',
                  align: 'right',
                  sortable: false,
                  searchable: false,
                  stopPropagation: true,
                  render: (r) => (
                    <span className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                      <Button size="sm" onClick={() => { setEditing(r); setAdding(false); }}>Edit</Button>
                      <Button size="sm" variant="danger" onClick={() => remove(r)}>Remove</Button>
                    </span>
                  ),
                },
              ]}
              rows={rows}
              rowKey="id"
              searchPlaceholder={`Search ${capability.label.toLowerCase()}…`}
            />
          )}
        </div>
      </Card>

    </>
  );
}

/**
 * Amenities and target species attached to the business itself.
 *
 * Both are plain text on live tables. The API's replace-everything list writer
 * would wipe entity_amenities.category (2,946 of 3,072 rows have one) and every
 * regulation column on fish_species, so neither is written through it:
 * amenities are shown read-only, species go through the per-row profile route.
 */
function EntityLists({ slug, lists, values }) {
  return (
    <>
      {lists.map((list) =>
        list.key === 'species' ? (
          <SpeciesCard key={list.key} slug={slug} />
        ) : (
          <Card
            key={list.key}
            title={`${list.label} — the business itself`}
            subtitle={`Plain text rows in ${list.join}. Read-only here.`}
          >
            {(values[list.key] || []).length === 0 ? (
              <p className="muted">None recorded.</p>
            ) : (
              <div className="row-wrap" style={{ gap: 4 }}>
                {[...new Set(values[list.key])].map((v) => (
                  <Badge key={v} tone="neutral">{v}</Badge>
                ))}
              </div>
            )}
            <p className="muted" style={{ marginTop: 'var(--space-3)', fontSize: 12 }}>
              Editing needs a per-row API route for entity_amenities (see the handoff report); the
              replace-all list writer would discard each row&apos;s category.
            </p>
          </Card>
        ),
      )}
    </>
  );
}

function SpeciesCard({ slug }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const rows = useAsync(
    async () => {
      const res = await api.get(endpoints.profile.rows(slug, 'fish-species'));
      return Array.isArray(res) ? res : res?.rows || [];
    },
    [slug],
    { initialData: [] },
  );

  const add = async (e) => {
    e.preventDefault();
    const species = name.trim();
    if (!species) return;
    setBusy(true);
    try {
      await api.post(endpoints.profile.rows(slug, 'fish-species'), { species });
      setName('');
      rows.reload();
    } catch (err) {
      toast.error(err.message, 'Could not add');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    try {
      await api.del(endpoints.profile.row('fish-species', row.id));
      rows.reload();
    } catch (err) {
      toast.error(err.message, 'Could not remove');
    }
  };

  return (
    <>
      <div style={{ height: 'var(--space-4)' }} />
      <Card title="Target species — the business itself" subtitle="Rows in fish_species (season, limits and methods are kept).">
        {rows.loading && !rows.data?.length && <LoadingBlock />}
        {rows.error && <ErrorState error={rows.error} onRetry={rows.reload} />}
        {!rows.loading && !rows.error && (rows.data || []).length === 0 && <p className="muted">None recorded.</p>}
        <div className="row-wrap" style={{ gap: 6 }}>
          {(rows.data || []).map((r) => (
            <span key={r.id} className="row" style={{ gap: 4, alignItems: 'center' }}>
              <Badge tone="info">{r.species}{r.season ? ` · ${r.season}` : ''}</Badge>
              <Button size="sm" variant="link" onClick={() => remove(r)} aria-label={`Remove ${r.species}`}>×</Button>
            </span>
          ))}
        </div>
        <form className="row-wrap" style={{ gap: 6, marginTop: 'var(--space-3)' }} onSubmit={add}>
          <input
            className="ui-input"
            style={{ width: 'auto', minWidth: 180 }}
            value={name}
            placeholder="Add a species, e.g. Red snapper"
            aria-label="Species"
            onChange={(e) => setName(e.target.value)}
          />
          <Button type="submit" size="sm" loading={busy} disabled={!name.trim()}>Add</Button>
        </form>
      </Card>
    </>
  );
}
