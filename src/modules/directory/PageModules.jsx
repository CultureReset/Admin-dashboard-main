/**
 * Page modules admin.
 *
 * Catalog of page_module_types (editable) and a per-business view of
 * entity_page_modules (force-toggle). Contract: docs/PAGE_MODULES_ADMIN_API.md.
 *
 * The API routes do not exist yet. On 404/405/503 each tab shows an explicit
 * "API route not available yet" notice rather than an empty list.
 */

import { useState } from 'react';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingBlock, Notice, PageHeader } from '../../ui/primitives.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api, unwrapList } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';

const routes = endpoints.pageModules;

const isUnavailable = (err) => !!err && (err.isMissingEndpoint || err.status === 503);

function Unavailable({ error, onRetry }) {
  // 503 = the route is deployed but its tables are not on the database yet;
  // 404/405 = the route itself is not deployed.
  const tablesMissing = error.status === 503;
  return (
    <Notice
      tone="warning"
      title={tablesMissing ? 'Page modules are not set up on the database yet' : 'API route not available yet'}
    >
      <p>
        <code>{error.path || 'page-modules'}</code> answered {error.status}
        {error.message ? `: “${error.message}”` : ''}.{' '}
        {tablesMissing
          ? 'The API is running but the page-module tables do not exist there yet, so there is nothing to list or save.'
          : 'The API does not serve this route yet, so there is nothing to list or save.'}{' '}
        The dashboard follows the contract in <code>docs/PAGE_MODULES_ADMIN_API.md</code> and starts working once the API side is in place.
      </p>
      {onRetry && <div style={{ marginTop: 8 }}><Button size="sm" onClick={onRetry}>Check again</Button></div>}
    </Notice>
  );
}

function Failure({ error, onRetry }) {
  return isUnavailable(error) ? <Unavailable error={error} onRetry={onRetry} /> : <ErrorState error={error} onRetry={onRetry} />;
}

const list = (v) => (Array.isArray(v) ? v : []);

/* ------------------------------------------------------------ catalog --- */

function TypeEditor({ type, onSaved, onCancel }) {
  const toast = useToast();
  const [form, setForm] = useState({
    label: type.label || '',
    description: type.description || '',
    default_on: !!type.default_on,
    default_order: type.default_order ?? 0,
    admin_only: !!type.admin_only,
    entity_types: list(type.entity_types).join(', '),
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!form.label.trim()) return toast.error('Label is required.');
    const order = Number(form.default_order);
    if (!Number.isInteger(order)) return toast.error('Default order must be a whole number.');
    setSaving(true);
    try {
      await api.patch(routes.type(type.key), {
        label: form.label.trim(),
        description: form.description.trim() || null,
        default_on: form.default_on,
        default_order: order,
        admin_only: form.admin_only,
        entity_types: form.entity_types.split(',').map((s) => s.trim()).filter(Boolean),
      });
      toast.success(`${type.key} saved.`);
      onSaved();
    } catch (err) {
      toast.error(isUnavailable(err) ? 'API route not available yet. Nothing was saved.' : err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 'var(--space-2)', padding: 'var(--space-3) 0' }}>
      <input className="ui-input" aria-label="Label" value={form.label} onChange={(e) => set('label', e.target.value)} />
      <input className="ui-input" aria-label="Description" placeholder="Description" value={form.description} onChange={(e) => set('description', e.target.value)} />
      <input className="ui-input" aria-label="Entity types" placeholder="Entity types, comma separated" value={form.entity_types} onChange={(e) => set('entity_types', e.target.value)} />
      <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
        <label><input type="checkbox" checked={form.default_on} onChange={(e) => set('default_on', e.target.checked)} /> Default on</label>
        <label><input type="checkbox" checked={form.admin_only} onChange={(e) => set('admin_only', e.target.checked)} /> Admin only</label>
        <label>
          Order{' '}
          <input className="ui-input" style={{ width: 80 }} type="number" value={form.default_order} onChange={(e) => set('default_order', e.target.value)} />
        </label>
        <Button size="sm" variant="primary" disabled={saving} onClick={save}>Save</Button>
        <Button size="sm" disabled={saving} onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}

function Catalog() {
  const [editing, setEditing] = useState(null);
  const { data, loading, error, reload } = useAsync(
    async () => unwrapList(await api.get(routes.types()), ['types']),
    [],
    { initialData: [] },
  );
  const types = data || [];

  if (loading) return <LoadingBlock />;
  if (error) return <Failure error={error} onRetry={reload} />;
  if (types.length === 0) return <EmptyState icon="🧩" title="No page module types" description="page_module_types is empty." />;

  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {types.map((t) => (
        <li key={t.key} style={{ borderBottom: '1px solid var(--border, #eee)', padding: 'var(--space-3) 0' }}>
          <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
            <strong>{t.label}</strong>
            <span className="faint mono" style={{ fontSize: 11 }}>{t.key}</span>
            <Badge tone={t.default_on ? 'success' : 'neutral'}>{t.default_on ? 'default on' : 'default off'}</Badge>
            {t.admin_only && <Badge tone="warning">admin only</Badge>}
            <span className="faint" style={{ fontSize: 12 }}>order {t.default_order ?? '-'}</span>
            <Button size="sm" onClick={() => setEditing(editing === t.key ? null : t.key)}>
              {editing === t.key ? 'Close' : 'Edit'}
            </Button>
          </div>
          <div className="faint" style={{ fontSize: 12, marginTop: 4 }}>
            Entity types: {list(t.entity_types).join(', ') || 'all'} · Source tables: {list(t.source_tables).join(', ') || 'none'}
          </div>
          {t.description && <p style={{ margin: '4px 0 0' }}>{t.description}</p>}
          {editing === t.key && (
            <TypeEditor type={t} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
          )}
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------ per business --- */

function EntityModules({ slug }) {
  const toast = useToast();
  const [busyKey, setBusyKey] = useState(null);
  const { data, loading, error, reload, setData } = useAsync(
    async () => api.get(routes.entity(slug)),
    [slug],
  );
  const modules = list(data?.modules);

  const send = async (item, label) => {
    setBusyKey(item.module_key);
    try {
      const next = await api.put(routes.entity(slug), { modules: [item] });
      if (next && Array.isArray(next.modules)) setData(next);
      else await reload();
      toast.success(`${item.module_key} ${label}.`);
    } catch (err) {
      toast.error(isUnavailable(err) ? 'API route not available yet. Nothing was saved.' : err);
    } finally {
      setBusyKey(null);
    }
  };

  if (loading) return <LoadingBlock />;
  if (error) return <Failure error={error} onRetry={reload} />;
  if (modules.length === 0) return <EmptyState icon="🧩" title="No modules for this business" description={`Nothing applies to ${slug}.`} />;

  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {modules.map((m) => (
        <li key={m.module_key} style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap', padding: 'var(--space-2) 0', borderBottom: '1px solid var(--border, #eee)' }}>
          <strong style={{ minWidth: 160 }}>{m.label || m.module_key}</strong>
          <span className="faint mono" style={{ fontSize: 11 }}>{m.module_key}</span>
          <Badge tone={m.enabled ? 'success' : 'neutral'}>{m.enabled ? 'on' : 'off'}</Badge>
          {m.admin_only && <Badge tone="warning">admin only</Badge>}
          <Badge tone={m.overridden ? 'info' : 'neutral'}>{m.overridden ? 'forced' : 'default'}</Badge>
          <span className="faint" style={{ fontSize: 12 }}>order {m.sort_order ?? '-'}</span>
          <Button size="sm" disabled={busyKey === m.module_key} onClick={() => send({ module_key: m.module_key, enabled: !m.enabled }, m.enabled ? 'forced off' : 'forced on')}>
            {m.enabled ? 'Force off' : 'Force on'}
          </Button>
          {m.overridden && (
            <Button size="sm" disabled={busyKey === m.module_key} onClick={() => send({ module_key: m.module_key, reset: true }, 'reset to default')}>
              Reset
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Business() {
  const [input, setInput] = useState('');
  const [slug, setSlug] = useState('');
  const submit = (e) => {
    e.preventDefault();
    setSlug(input.trim());
  };
  return (
    <>
      <form onSubmit={submit} style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
        <input className="ui-input" style={{ flex: '1 1 260px' }} placeholder="Business slug" aria-label="Business slug" value={input} onChange={(e) => setInput(e.target.value)} />
        <Button type="submit" variant="primary" disabled={!input.trim()}>Load</Button>
      </form>
      {slug ? <EntityModules key={slug} slug={slug} /> : <EmptyState icon="🔎" title="Enter a business slug" description="The admin names the business explicitly; it is never inferred." />}
    </>
  );
}

export default function PageModules() {
  const [tab, setTab] = useState('catalog');
  return (
    <>
      <PageHeader
        title="Page modules"
        description="Which modules a business page can show: the catalog of types, and per-business overrides."
        actions={
          <>
            <Button variant={tab === 'catalog' ? 'primary' : undefined} onClick={() => setTab('catalog')}>Catalog</Button>
            <Button variant={tab === 'business' ? 'primary' : undefined} onClick={() => setTab('business')}>Business</Button>
          </>
        }
      />
      <Card title={tab === 'catalog' ? 'Module types' : 'Business modules'}>
        {tab === 'catalog' ? <Catalog /> : <Business />}
      </Card>
    </>
  );
}
