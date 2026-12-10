/**
 * Content-report moderation (App Store guideline 1.2).
 *
 * GET   /api/admin/moderation/reports?status=open|actioned|dismissed|all → { reports: [...] }
 * PATCH /api/admin/moderation/reports/:id  { status: actioned|dismissed|open, resolution_note? }
 *
 * Served by gcr-api-clean routes/moderation.js (adminRouter). Until the
 * content_reports table is migrated the API answers 503; this screen shows
 * that message instead of an empty queue.
 */

import { useState } from 'react';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingBlock, Notice, PageHeader } from '../../ui/primitives.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api, unwrapList } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { formatDateTime } from '../../lib/fields.jsx';

const STATUSES = [
  { value: 'open', label: 'Open', tone: 'warning' },
  { value: 'actioned', label: 'Actioned', tone: 'success' },
  { value: 'dismissed', label: 'Dismissed', tone: 'neutral' },
  { value: 'all', label: 'All', tone: 'neutral' },
];

function ReportRow({ report, onResolve, busy }) {
  const [note, setNote] = useState(report.resolution_note || '');
  const isOpen = (report.status || 'open') === 'open';
  return (
    <li style={{ display: 'grid', gap: 'var(--space-2)', padding: 'var(--space-3) 0', borderBottom: '1px solid var(--border, #eee)' }}>
      <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
        <Badge tone="info">{report.content_type}</Badge>
        <Badge tone="danger">{report.reason}</Badge>
        <Badge tone={STATUSES.find((s) => s.value === report.status)?.tone}>{report.status}</Badge>
        <span className="faint mono" style={{ fontSize: 11 }}>
          {[`id ${report.content_id}`, report.reporter_is_guest ? 'guest reporter' : 'user reporter', formatDateTime(report.created_at)].join(' · ')}
        </span>
      </div>
      {report.details && <p style={{ margin: 0 }}>{report.details}</p>}
      {!isOpen && report.resolution_note && (
        <p className="faint" style={{ margin: 0 }}>Resolution: {report.resolution_note}</p>
      )}
      <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
        <input
          className="ui-input"
          style={{ flex: '1 1 240px' }}
          placeholder="Resolution note (optional)"
          maxLength={1000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-label="Resolution note"
        />
        {report.status !== 'actioned' && (
          <Button size="sm" variant="success" disabled={busy} onClick={() => onResolve(report, 'actioned', note)}>
            Actioned
          </Button>
        )}
        {report.status !== 'dismissed' && (
          <Button size="sm" variant="danger" disabled={busy} onClick={() => onResolve(report, 'dismissed', note)}>
            Dismiss
          </Button>
        )}
        {!isOpen && (
          <Button size="sm" disabled={busy} onClick={() => onResolve(report, 'open', '')}>
            Reopen
          </Button>
        )}
      </div>
    </li>
  );
}

export default function Moderation() {
  const toast = useToast();
  const [status, setStatus] = useState('open');
  const [busyId, setBusyId] = useState(null);

  const { data, loading, error, reload } = useAsync(
    async () => unwrapList(await api.get(endpoints.moderation.reports(), { query: { status } }), ['reports']),
    [status],
    { initialData: [] },
  );
  const reports = data || [];

  const resolve = async (report, nextStatus, note) => {
    setBusyId(report.id);
    try {
      const body = { status: nextStatus };
      if (note && note.trim()) body.resolution_note = note.trim();
      await api.patch(endpoints.moderation.report(report.id), body);
      toast.success(`Report ${nextStatus}.`);
      await reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader
        title="Moderation"
        description="Reports from users and guests about reviews, photos and artist requests."
        actions={
          <>
            <select className="ui-input ui-input--select" style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)}>
              {STATUSES.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <Button onClick={reload} disabled={loading}>Refresh</Button>
          </>
        }
      />
      <Card title={`${STATUSES.find((s) => s.value === status)?.label} reports`}>
        {loading && <LoadingBlock />}
        {error?.status === 503 && (
          <Notice tone="warning" title="Moderation tables not migrated">
            The API answered 503 <code className="mono">moderation_unavailable</code>: apply{' '}
            <code className="mono">sql/2026-12-10-m-moderation.sql</code> on gcr-api-clean to create{' '}
            <code className="mono">content_reports</code>. Until then reports cannot be listed.
          </Notice>
        )}
        {error && error.status !== 503 && <ErrorState error={error} onRetry={reload} />}
        {!loading && !error && reports.length === 0 && (
          <EmptyState icon="🚩" title={`No ${status === 'all' ? '' : status + ' '}reports`} description="Nothing in this queue." />
        )}
        {!loading && !error && reports.length > 0 && (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {reports.map((r) => (
              <ReportRow key={r.id} report={r} busy={busyId === r.id} onResolve={resolve} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
