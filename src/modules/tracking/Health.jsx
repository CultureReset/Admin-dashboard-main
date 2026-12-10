/**
 * Tracking → Tracking health. GET /api/admin/tracking/summary
 * rows { table, total, last_7d, last_30d, newest_at } — one tile per source.
 * A source that recorded nothing in the last 7 days is flagged "silent":
 * either nobody used it, or it stopped capturing. The screen cannot tell which.
 */

import { useMemo } from 'react';
import { Button, ErrorState, LoadingBlock, EmptyState, Notice, PageHeader, Stat } from '../../ui/primitives.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { formatDateTime } from '../../lib/fields.jsx';
import { toCsv, downloadCsv } from '../../lib/csv.js';
import { NotDeployed } from './TrackingList.jsx';
import { humanizeKey, notDeployed, sourceHealth, summaryRows } from './trackingLib.js';
import './tracking.css';

export default function Health() {
  const { data, error, loading, reload } = useAsync(async () => summaryRows(await api.get(endpoints.tracking.summary())), []);
  const rows = useMemo(() => data || [], [data]);
  const silent = rows.filter((r) => r.__silent);

  const exportCsv = () => downloadCsv(`tracking-health-${new Date().toISOString().slice(0, 10)}.csv`,
    toCsv(rows, ['table', 'total', 'last_7d', 'last_30d', 'newest_at']));

  return (
    <>
      <PageHeader
        title="Tracking health"
        description="Is each source still recording? One tile per table, with totals and the newest entry."
        actions={
          <>
            <Button onClick={reload} disabled={loading}>Refresh</Button>
            <Button onClick={exportCsv} disabled={loading || rows.length === 0}>Export CSV</Button>
          </>
        }
      />
      {loading && !data ? (
        <LoadingBlock label="Reading tracking totals…" />
      ) : notDeployed(error) ? (
        <NotDeployed path={endpoints.tracking.summary()} onRetry={reload} />
      ) : error ? (
        <ErrorState error={error} onRetry={reload} />
      ) : rows.length === 0 ? (
        <EmptyState title="No sources reported" description="The API answered with an empty summary." />
      ) : (
        <div className="trk">
          <div className="grid-auto">
            <Stat label="Sources" value={rows.length} />
            <Stat label="Silent (no rows in 7 days)" value={silent.length} tone={silent.length ? 'danger' : 'success'} />
            <Stat label="Rows in total" value={rows.reduce((n, r) => n + sourceHealth(r).total, 0).toLocaleString()} />
          </div>
          {silent.length > 0 && (
            <Notice tone="warning" title={`${silent.length} source${silent.length === 1 ? '' : 's'} silent for 7 days`}>
              Silent means nothing new was recorded, either because nobody used that feature or because capture stopped. Check the newest time on each tile.
            </Notice>
          )}
          <div className="trk-health">
            {rows.map((r) => (
              <div key={r.table} className={`trk-tile ${r.__silent ? 'is-silent' : ''}`} data-silent={r.__silent ? 'true' : 'false'}>
                <div className="trk-tile__head">
                  <span className="trk-tile__name">{humanizeKey(r.table)}</span>
                  {r.__silent ? <span className="trk-silent">silent</span> : <span className="trk-ok">recording</span>}
                </div>
                <div className="trk-tile__total">{Number(r.total ?? 0).toLocaleString()}</div>
                <div className="trk-tile__nums">
                  <span><b>{Number(r.last_7d ?? 0).toLocaleString()}</b> last 7 days</span>
                  <span><b>{Number(r.last_30d ?? 0).toLocaleString()}</b> last 30 days</span>
                </div>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  Newest: {r.newest_at ? formatDateTime(r.newest_at) : r.__empty ? 'nothing recorded' : 'unknown'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
