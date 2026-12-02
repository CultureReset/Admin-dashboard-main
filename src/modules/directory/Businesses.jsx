/**
 * GCR Businesses — the directory list.
 *
 * GET  /api/admin/gcr/entities
 * POST /api/admin/gcr/entities
 * Clicking a row opens the Entity Editor for that slug.
 */

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, PageHeader, Notice } from '../../ui/primitives.jsx';
import { DataTable } from '../../ui/DataTable.jsx';
import { SchemaForm } from '../../ui/SchemaForm.jsx';
import { Modal, useConfirm } from '../../ui/Modal.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { useEntities } from '../../components/EntityPicker.jsx';
import { OpenOwnerDashboard } from '../../components/OpenOwnerDashboard.jsx';
import { api } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { columns, formatDate } from '../../lib/fields.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { BulkInviteModal } from './BulkInviteModal.jsx';
import { BULK_MAX, OWNER_FILTERS, loadOwnerStatus, matchesOwnerFilter } from './ownerStatus.js';
import { entityInfoSchema, ENTITY_TYPES, pickEntityFields } from './entitySchema.js';

export default function Businesses() {
  const { entities, loading, error, reload } = useEntities();
  const navigate = useNavigate();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [typeFilter, setTypeFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('');
  const [selected, setSelected] = useState(() => new Set());
  const [inviting, setInviting] = useState(false);
  const [confirm, confirmElement] = useConfirm();

  // Owner status comes from ?include=owner_status (gcr-api-clean #139). Until
  // that is deployed the API ignores it and this resolves to null, which the
  // screen treats as "unavailable".
  const ownerQuery = useAsync(() => loadOwnerStatus(), [], { initialData: null });
  const ownerInfo = ownerQuery.data; // Map | null
  const ownerLoading = ownerQuery.loading;
  const statusAvailable = ownerInfo instanceof Map;

  const rows = useMemo(() => {
    let list = entities;
    if (typeFilter) list = list.filter((e) => e.entity_subtype === typeFilter || e.entity_type === typeFilter);
    if (activeFilter === 'active') list = list.filter((e) => e.is_active);
    if (activeFilter === 'inactive') list = list.filter((e) => !e.is_active);
    if (ownerFilter && statusAvailable) list = list.filter((e) => matchesOwnerFilter(ownerInfo.get(e.slug), ownerFilter));
    return list;
  }, [entities, typeFilter, activeFilter, ownerFilter, ownerInfo, statusAvailable]);

  const toggle = (slug) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else if (next.size < BULK_MAX) next.add(slug);
      return next;
    });
  /** Select the first BULK_MAX filtered businesses that can still be invited. */
  const selectShown = () =>
    setSelected(
      new Set(
        rows
          .filter((e) => e.is_active && ownerInfo?.get(e.slug)?.owner_status === 'none')
          .slice(0, BULK_MAX)
          .map((e) => e.slug),
      ),
    );

  // Build the filter options from the data itself rather than a fixed list,
  // so new subtypes appear without a code change.
  const subtypeOptions = useMemo(() => {
    const seen = new Set();
    for (const entity of entities) {
      if (entity.entity_subtype) seen.add(entity.entity_subtype);
      if (entity.entity_type) seen.add(entity.entity_type);
    }
    return [...seen].sort();
  }, [entities]);

  const handleCreate = async (values) => {
    // POST /gcr/entities expects { entity, tags, hours }.
    await api.post(endpoints.entities.create(), { entity: pickEntityFields(values) });
    toast.success(`${values.name} created.`);
    setCreating(false);
    await reload();
    if (values.slug) navigate(`/directory/entity/${encodeURIComponent(values.slug)}`);
  };

  const handleDelete = async (entity) => {
    const ok = await confirm({
      title: 'Delete business',
      message: `Delete ${entity.name} (${entity.slug})? This removes the entity and everything attached to it.`,
      confirmLabel: 'Delete permanently',
    });
    if (!ok) return;
    try {
      await api.del(endpoints.entities.remove(entity.slug));
      toast.success(`${entity.name} deleted.`, 'Deleted');
      await reload();
    } catch (err) {
      toast.error(err);
    }
  };

  const ownerColumns = [
    {
      key: '__select',
      header: '',
      sortable: false,
      searchable: false,
      stopPropagation: true,
      width: '36px',
      render: (row) => (
        <input
          type="checkbox"
          aria-label={`Select ${row.name}`}
          checked={selected.has(row.slug)}
          disabled={!statusAvailable || (!selected.has(row.slug) && selected.size >= BULK_MAX)}
          onChange={() => toggle(row.slug)}
        />
      ),
    },
  ];

  const tableColumns = [
    ...ownerColumns,
    columns.thumb('hero_image_url'),
    columns.primary('name', 'Business', 'slug'),
    columns.text('entity_subtype', 'Subtype'),
    columns.text('city', 'City'),
    {
      key: 'rating',
      header: 'Rating',
      align: 'right',
      render: (row) => (row.rating ? `${Number(row.rating).toFixed(1)} ★` : <span className="faint">—</span>),
    },
    {
      key: 'is_active',
      header: 'Status',
      render: (row) => (
        <span className="row" style={{ gap: 4 }}>
          <Badge tone={row.is_active ? 'success' : 'neutral'}>{row.is_active ? 'Live' : 'Hidden'}</Badge>
          {row.featured && <Badge tone="primary">Featured</Badge>}
        </span>
      ),
    },
    {
      key: '__owner',
      header: 'Owner',
      value: (row) => ownerInfo?.get?.(row.slug)?.owner_status || '',
      render: (row) => {
        if (ownerLoading) return <span className="faint">…</span>;
        const info = statusAvailable ? ownerInfo.get(row.slug) : null;
        if (!info) return <Badge>unavailable</Badge>;
        if (info.owner_status === 'linked') return <Badge tone="success">Linked</Badge>;
        if (info.owner_status === 'invited') {
          return (
            <Badge tone="info">
              Invited{info.invite_expires_at ? ` · expires ${formatDate(info.invite_expires_at)}` : ''}
            </Badge>
          );
        }
        return <Badge tone="warning">No owner</Badge>;
      },
    },
    {
      key: '__contact',
      header: 'Contact',
      value: (row) => {
        const info = ownerInfo?.get?.(row.slug);
        return info ? `${info.has_email ? 'e' : ''}${info.has_phone ? 'p' : ''}` : '';
      },
      render: (row) => {
        const info = statusAvailable ? ownerInfo.get(row.slug) : null;
        if (!info) return <span className="faint">—</span>;
        return (
          <span className="row" style={{ gap: 4 }}>
            <Badge tone={info.has_email ? 'success' : 'neutral'}>{info.has_email ? 'email' : 'no email'}</Badge>
            <Badge tone={info.has_phone ? 'success' : 'neutral'}>{info.has_phone ? 'phone' : 'no phone'}</Badge>
          </span>
        );
      },
    },
    {
      key: '__actions',
      header: '',
      align: 'right',
      sortable: false,
      searchable: false,
      stopPropagation: true,
      render: (row) => (
        <span className="ui-cell-actions">
          <Button size="sm" onClick={() => navigate(`/directory/entity/${encodeURIComponent(row.slug)}`)}>
            Edit
          </Button>
          <OpenOwnerDashboard slug={row.slug} name={row.name} size="sm" label="View as owner" />
          <Button size="sm" variant="danger" onClick={() => handleDelete(row)}>
            Delete
          </Button>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title="GCR Businesses"
        description={`${entities.length.toLocaleString()} entities in the directory. Click a row to open the full editor.`}
        actions={
          <>
            <Button
              onClick={() => setInviting(true)}
              disabled={!statusAvailable || selected.size === 0}
              title={statusAvailable ? undefined : 'Needs the API update (gcr-api-clean #139)'}
            >
              Invite owners{selected.size ? ` (${selected.size})` : ''}
            </Button>
            <Button onClick={() => { reload(); ownerQuery.reload().catch(() => {}); }} disabled={loading}>Refresh</Button>
            <Button variant="primary" onClick={() => setCreating(true)}>Add business</Button>
          </>
        }
      />

      {!ownerLoading && !statusAvailable && (
        <>
          <Notice tone="info" title="Owner status isn't available yet">
            The Owner and Contact columns, the owner filter and bulk invites need the API update
            (gcr-api-clean #139). Until it is live they show &ldquo;unavailable&rdquo; and bulk invite is
            switched off.
          </Notice>
          <div style={{ height: 'var(--space-4)' }} />
        </>
      )}

      <Card padded={false}>
        <div style={{ padding: 'var(--space-4) var(--space-5)' }}>
          <DataTable
            columns={tableColumns}
            rows={rows}
            loading={loading}
            error={error}
            onRetry={reload}
            rowKey="slug"
            searchPlaceholder="Search by name, slug, or city…"
            onRowClick={(row) => navigate(`/directory/entity/${encodeURIComponent(row.slug)}`)}
            initialSort={{ key: 'name', direction: 'asc' }}
            emptyTitle="No businesses"
            emptyDescription="Nothing has been imported into the GCR directory yet."
            toolbar={
              <>
                <select
                  className="ui-input ui-input--select"
                  style={{ width: 'auto' }}
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                >
                  <option value="">All types</option>
                  {subtypeOptions.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
                <select
                  className="ui-input ui-input--select"
                  style={{ width: 'auto' }}
                  value={activeFilter}
                  onChange={(e) => setActiveFilter(e.target.value)}
                >
                  <option value="">Any status</option>
                  <option value="active">Live only</option>
                  <option value="inactive">Hidden only</option>
                </select>
                {statusAvailable && (
                  <>
                    <select
                      className="ui-input ui-input--select"
                      style={{ width: 'auto' }}
                      aria-label="Owner status"
                      value={ownerFilter}
                      onChange={(e) => setOwnerFilter(e.target.value)}
                    >
                      {OWNER_FILTERS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                    <Button size="sm" onClick={selectShown}>
                      Select up to {BULK_MAX} invitable
                    </Button>
                    {selected.size > 0 && (
                      <Button size="sm" onClick={() => setSelected(new Set())}>
                        Clear ({selected.size})
                      </Button>
                    )}
                  </>
                )}
              </>
            }
          />
        </div>
      </Card>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Add business"
        description="Creates the entity row. Hours, photos, menus, and sections are added from the editor afterwards."
        size="xl"
      >
        <Notice tone="info">
          Only <code>name</code> and <code>slug</code> are required. Everything else can be filled in later.
        </Notice>
        <div style={{ height: 'var(--space-4)' }} />
        <SchemaForm
          schema={entityInfoSchema}
          initialValues={{ is_active: true, entity_type: ENTITY_TYPES[0], state: 'AL' }}
          onSubmit={handleCreate}
          onCancel={() => setCreating(false)}
          submitLabel="Create business"
        />
      </Modal>

      <BulkInviteModal
        open={inviting}
        onClose={() => setInviting(false)}
        slugs={[...selected]}
        onDone={() => {
          setSelected(new Set());
          ownerQuery.reload().catch(() => {});
        }}
      />

      {confirmElement}
    </>
  );
}
