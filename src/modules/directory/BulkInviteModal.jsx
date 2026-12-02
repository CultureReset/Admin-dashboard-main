/**
 * Bulk owner invites.
 *
 *   POST /api/admin/business-invites/bulk
 *   { slugs: [...max 200], channel: 'email' | 'none', dry_run: boolean }
 *
 * Safety rules built into the flow:
 *  1. Every run starts with a dry run. Nothing is created or sent.
 *  2. The dry-run response is checked (`dry_run === true`) before it is shown.
 *  3. Sending needs a separate confirm step that states the exact count and
 *     channel, and a final button. Nothing sends on a single click.
 *  4. Only the businesses the dry run marked "would invite" are sent, so the
 *     confirmed count is the count sent.
 *  5. There is no SMS option. The API refuses it too.
 *  6. Changing the channel or the selection discards the preview and the
 *     confirmation.
 */

import { useEffect, useMemo, useState } from 'react';
import { Badge, Button, Notice } from '../../ui/primitives.jsx';
import { DataTable } from '../../ui/DataTable.jsx';
import { Modal } from '../../ui/Modal.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { api } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { BULK_MAX, RESULT_LABELS, RESULT_TONES } from './ownerStatus.js';

const CHANNELS = [
  { value: 'email', label: 'Email the invite link to each business' },
  { value: 'none', label: 'Copy links only (nothing is emailed)' },
];

function SummaryCounts({ summary }) {
  const entries = Object.entries(summary || {});
  if (!entries.length) return null;
  return (
    <div className="row-wrap" style={{ gap: 8 }}>
      {entries.map(([status, count]) => (
        <Badge key={status} tone={RESULT_TONES[status] || 'neutral'}>
          {count} · {RESULT_LABELS[status] || status}
        </Badge>
      ))}
    </div>
  );
}

export function BulkInviteModal({ open, onClose, slugs, onDone }) {
  const toast = useToast();
  const [channel, setChannel] = useState('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null); // dry-run response
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState(null); // live response

  // A new selection or channel invalidates everything below it.
  const selectionKey = slugs.join('|');
  useEffect(() => {
    setPreview(null);
    setConfirming(false);
    setResult(null);
    setError(null);
  }, [selectionKey, channel, open]);

  const tooMany = slugs.length > BULK_MAX;
  const eligible = useMemo(
    () => (preview?.results || []).filter((r) => r.status === 'would_invite').map((r) => r.slug),
    [preview],
  );
  const channelLabel = channel === 'email' ? 'by email' : 'as copy-only links (no email sent)';

  const runDry = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await api.post(endpoints.businessInvites.bulk(), {
        slugs,
        channel,
        dry_run: true,
      });
      // Refuse anything that is not clearly a dry run.
      if (response?.dry_run !== true || !Array.isArray(response?.results)) {
        throw new Error('Unexpected reply from the API, so nothing was shown as safe. Nothing was sent.');
      }
      setPreview(response);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (!preview || eligible.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const response = await api.post(endpoints.businessInvites.bulk(), {
        slugs: eligible,
        channel,
        dry_run: false,
      });
      setResult(response);
      setConfirming(false);
      const ok = (response?.results || []).filter((r) => r.status === 'invited').length;
      toast.success(`${ok} invite${ok === 1 ? '' : 's'} created.`);
      onDone?.();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const copyLinks = async () => {
    const lines = (result?.results || [])
      .filter((r) => r.claim_url)
      .map((r) => `${r.business_name || r.slug}\t${r.claim_url}`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      toast.success('Links copied.');
    } catch {
      toast.warning('Your browser blocked clipboard access.');
    }
  };

  const resultRows = (result || preview)?.results || [];

  return (
    <Modal
      open={open}
      onClose={busy ? undefined : onClose}
      size="xl"
      title="Invite owners"
      description={`${slugs.length} business${slugs.length === 1 ? '' : 'es'} selected. You'll see a preview first. Nothing is sent until you confirm.`}
    >
      <div className="stack">
        {tooMany && (
          <Notice tone="warning" title={`Too many selected (max ${BULK_MAX} per run)`}>
            Deselect some businesses and try again.
          </Notice>
        )}

        {!result && (
          <div className="ui-field" style={{ maxWidth: 420 }}>
            <label className="ui-field__label" htmlFor="bulk-channel">How to deliver the links</label>
            <select
              id="bulk-channel"
              className="ui-input ui-input--select"
              value={channel}
              disabled={busy}
              onChange={(e) => setChannel(e.target.value)}
            >
              {CHANNELS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
            <p className="ui-field__help">Text messages are never sent from here.</p>
          </div>
        )}

        {error && (
          <Notice tone="danger" title="That didn't work">
            {error.message || String(error)}
          </Notice>
        )}

        {!preview && !result && (
          <div>
            <Button variant="primary" loading={busy} disabled={tooMany || slugs.length === 0} onClick={runDry}>
              Preview (nothing is sent)
            </Button>
          </div>
        )}

        {preview && !result && (
          <>
            <Notice tone="info" title="Preview only. Nothing has been created or sent.">
              <SummaryCounts summary={preview.summary} />
            </Notice>

            {!confirming && (
              <div className="row-wrap">
                <Button
                  variant="primary"
                  disabled={eligible.length === 0 || busy}
                  onClick={() => setConfirming(true)}
                >
                  {eligible.length === 0 ? 'Nobody to invite' : `Continue with ${eligible.length}…`}
                </Button>
                <Button onClick={runDry} loading={busy}>Re-run preview</Button>
              </div>
            )}

            {confirming && (
              <Notice tone="warning" title="Confirm">
                <p>
                  This will create {eligible.length} invite link{eligible.length === 1 ? '' : 's'}{' '}
                  {channelLabel}. Businesses that are already linked or already invited are skipped.
                </p>
                <div className="row-wrap" style={{ marginTop: 8 }}>
                  <Button variant="danger" loading={busy} onClick={send}>
                    {channel === 'email'
                      ? `Yes, email ${eligible.length} invite${eligible.length === 1 ? '' : 's'}`
                      : `Yes, create ${eligible.length} link${eligible.length === 1 ? '' : 's'}`}
                  </Button>
                  <Button disabled={busy} onClick={() => setConfirming(false)}>Back</Button>
                </div>
              </Notice>
            )}
          </>
        )}

        {result && (
          <Notice tone="success" title="Done">
            <SummaryCounts summary={result.summary} />
            <div className="row-wrap" style={{ marginTop: 8 }}>
              <Button size="sm" onClick={copyLinks}>Copy all links</Button>
              <Button size="sm" variant="primary" onClick={onClose}>Close</Button>
            </div>
          </Notice>
        )}

        {resultRows.length > 0 && (
          <DataTable
            dense
            columns={[
              { key: 'business_name', header: 'Business', render: (r) => (
                <>
                  <div>{r.business_name || <span className="faint">—</span>}</div>
                  <code className="mono faint">{r.slug}</code>
                </>
              ) },
              { key: 'has_email', header: 'Contact', render: (r) => (
                <span className="row" style={{ gap: 4 }}>
                  <Badge tone={r.has_email ? 'success' : 'neutral'}>{r.has_email ? 'email' : 'no email'}</Badge>
                  <Badge tone={r.has_phone ? 'success' : 'neutral'}>{r.has_phone ? 'phone' : 'no phone'}</Badge>
                </span>
              ) },
              { key: 'status', header: 'Result', render: (r) => (
                <Badge tone={RESULT_TONES[r.status] || 'neutral'}>{RESULT_LABELS[r.status] || r.status}</Badge>
              ) },
            ]}
            rows={resultRows}
            rowKey="slug"
            searchPlaceholder="Search results…"
            pageSize={25}
          />
        )}
      </div>
    </Modal>
  );
}

export default BulkInviteModal;
