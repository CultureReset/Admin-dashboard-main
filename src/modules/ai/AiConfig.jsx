/**
 * AI config — which provider and model handles each task.
 *
 * GET /api/admin/ai-config      → { configs: [...], providers: [{ value, label, models }] }
 * PUT /api/admin/ai-config/:task { provider, model, is_active, notes }
 *
 * The provider list comes from the API's own PROVIDERS constant, so the model
 * options here are whatever the backend actually supports rather than a list
 * typed into the dashboard.
 */

import { useMemo, useRef, useState } from 'react';
import { Badge, Button, Card, ErrorState, LoadingBlock, PageHeader } from '../../ui/primitives.jsx';
import { DataTable } from '../../ui/DataTable.jsx';
import { SchemaForm } from '../../ui/SchemaForm.jsx';
import { Modal } from '../../ui/Modal.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { columns, fields } from '../../lib/fields.jsx';

/**
 * The API's PROVIDERS constant is an ARRAY of { value, label, models }
 * (utils/ai-provider.js). Older notes describe a map keyed by provider id, so
 * accept both and normalise to { [id]: { label, models } }. Reading the array
 * as a map turned the provider ids into "0", "1", "2"…
 */
function normalizeProviders(raw) {
  const out = {};
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry === 'string') out[entry] = { label: entry, models: [] };
      else if (entry && (entry.value || entry.id)) {
        const id = entry.value || entry.id;
        out[id] = { label: entry.label || id, models: Array.isArray(entry.models) ? entry.models : [] };
      }
    }
  } else if (raw && typeof raw === 'object') {
    for (const [id, entry] of Object.entries(raw)) {
      const models = Array.isArray(entry) ? entry : Array.isArray(entry?.models) ? entry.models : [];
      out[id] = { label: entry?.label || id, models };
    }
  }
  return out;
}

export default function AiConfig() {
  const toast = useToast();
  const [editing, setEditing] = useState(null);
  // The provider currently chosen in the open form. A ref, not state: changing
  // it must not rebuild the schema, because SchemaForm re-seeds its values
  // whenever the schema identity changes and would discard the edit.
  const liveProvider = useRef(null);

  const { data, loading, error, reload } = useAsync(
    async () => api.get(endpoints.ai.config()),
    [],
    { initialData: null },
  );

  // Guard the shape — an unexpected payload shows an empty table, not a crash.
  const configs = Array.isArray(data?.configs) ? data.configs : [];
  const providers = useMemo(() => normalizeProviders(data?.providers), [data]);

  const providerOptions = useMemo(
    () => Object.entries(providers).map(([value, entry]) => ({ value, label: entry.label })),
    [providers],
  );

  /** Model list narrows to the selected provider's models. */
  const schema = useMemo(
    () => [
      {
        name: 'provider',
        label: 'Provider',
        type: 'custom',
        required: true,
        help: 'Providers the API is configured for.',
        render: ({ value, onChange, disabled }) => (
          <select
            className="ui-input ui-input--select"
            value={value ?? ''}
            disabled={disabled}
            onChange={(e) => {
              liveProvider.current = e.target.value;
              onChange(e.target.value);
            }}
          >
            {!value && <option value="">Choose a provider…</option>}
            {/* A provider saved earlier that the API no longer lists stays selectable. */}
            {value && !providers[value] && <option value={value}>{value}</option>}
            {providerOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        ),
      },
      {
        name: 'model',
        label: 'Model',
        type: 'select',
        required: true,
        options: (values) => values,
        // Rebuilt below via a custom render so it can react to `provider`.
      },
      fields.bool('is_active', 'Active', { defaultValue: true }),
      fields.textarea('notes', 'Notes', { rows: 3 }),
    ],
    [providerOptions, providers],
  );

  // The model options depend on the chosen provider, which SchemaForm's static
  // `options` cannot express — a custom control keeps them in step.
  const dynamicSchema = useMemo(
    () =>
      schema.map((field) =>
        field.name === 'model'
          ? {
              ...field,
              type: 'custom',
              render: ({ value, onChange, disabled, field: f }) => (
                <ModelSelect
                  value={value}
                  onChange={onChange}
                  disabled={disabled}
                  providers={providers}
                  providerOf={liveProvider}
                  label={f.label}
                />
              ),
            }
          : field,
      ),
    [schema, providers],
  );

  const save = async (values) => {
    await api.put(endpoints.ai.configTask(editing.task), values);
    toast.success(`${editing.task} updated.`);
    setEditing(null);
    liveProvider.current = null;
    await reload();
  };

  return (
    <>
      <PageHeader
        title="AI config"
        description="Which model answers each kind of request. Read from the API's own provider registry."
        actions={<Button onClick={reload} disabled={loading}>Refresh</Button>}
      />

      {error && <ErrorState error={error} onRetry={reload} />}
      {loading && <LoadingBlock />}

      {!loading && !error && (
        <>
          <Card padded={false} title="Tasks">
            <div style={{ padding: 'var(--space-4) var(--space-5)' }}>
              <DataTable
                columns={[
                  {
                    key: 'task',
                    header: 'Task',
                    render: (row) => <span className="ui-cell-primary mono">{row.task}</span>,
                  },
                  columns.text('provider', 'Provider'),
                  {
                    key: 'model',
                    header: 'Model',
                    render: (row) => <span className="mono">{row.model}</span>,
                  },
                  columns.bool('is_active', 'Active'),
                  columns.text('notes', 'Notes'),
                  {
                    key: '__actions',
                    header: '',
                    align: 'right',
                    sortable: false,
                    searchable: false,
                    stopPropagation: true,
                    render: (row) => (
                      <Button
                        size="sm"
                        onClick={() => {
                          liveProvider.current = row.provider;
                          setEditing(row);
                        }}
                      >
                        Edit
                      </Button>
                    ),
                  },
                ]}
                rows={configs}
                rowKey="task"
                searchPlaceholder="Search tasks…"
                emptyTitle="No AI tasks configured"
              />
            </div>
          </Card>

          <div style={{ height: 'var(--space-5)' }} />

          <Card title="Available providers" subtitle="Reported by the API.">
            <div className="grid-auto">
              {providerOptions.map(({ value: provider, label }) => (
                <div key={provider} className="ui-stat">
                  <div className="row-wrap" style={{ marginBottom: 8 }}>
                    <strong>{label}</strong>
                    <Badge>{providers[provider].models.length} models</Badge>
                  </div>
                  <div className="row-wrap" style={{ gap: 4 }}>
                    {providers[provider].models.slice(0, 6).map((model) => (
                      <Badge key={model}>{model}</Badge>
                    ))}
                  </div>
                </div>
              ))}
              {providerOptions.length === 0 && (
                <p className="muted">The API did not report any providers.</p>
              )}
            </div>
          </Card>
        </>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Configure “${editing.task}”` : ''}
      >
        {editing && (
          <SchemaForm
            schema={dynamicSchema}
            initialValues={editing}
            columns={1}
            onSubmit={save}
            onCancel={() => setEditing(null)}
            submitLabel="Save configuration"
          />
        )}
      </Modal>
    </>
  );
}

/** Model picker that lists only the selected provider's models. */
function ModelSelect({ value, onChange, disabled, providers, providerOf }) {
  // providerOf is a ref to the provider chosen in the open form; this component
  // re-renders with the form whenever that choice changes.
  const entry = providers?.[providerOf?.current];
  const models = entry?.models || [];

  return (
    <>
      <input
        className="ui-input"
        list="ai-model-options"
        value={value ?? ''}
        disabled={disabled}
        placeholder="Model identifier"
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id="ai-model-options">
        {models.map((model) => (
          <option key={model} value={model} />
        ))}
      </datalist>
    </>
  );
}
