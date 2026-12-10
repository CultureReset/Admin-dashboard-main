/**
 * One paged, searchable, date-filtered, exportable list over a
 * /api/admin/tracking/* route.
 *
 * Nothing here names a column: the table is built from the keys of the rows
 * the API returned. A 404 means the API update has not shipped, and says so.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Notice } from '../../ui/primitives.jsx';
import { DataTable } from '../../ui/DataTable.jsx';
import { useAsync, useDebounced } from '../../hooks/useAsync.js';
import { api } from '../../api/client.js';
import { toCsv, downloadCsv } from '../../lib/csv.js';
import { formatDateTime } from '../../lib/fields.jsx';
import { useToast } from '../../ui/Toast.jsx';
import Drawer from './Drawer.jsx';
import { columnKeys, humanizeKey, isTimeKey, listQuery, normaliseList, notDeployed } from './trackingLib.js';
import './tracking.css';

export const PAGE_SIZE = 50;
const EXPORT_PAGE = 200;
const EXPORT_CAP = 5000;
const MAX_COLUMNS = 8;

export function NotDeployed({ path, onRetry }) {
  return (
    <Notice tone="warning" title="Not deployed yet">
      <p>
        The API route <code>{path}</code> is not live on <code>gcr-api-clean</code> yet, so there is nothing to show.
        Nothing is broken here: this screen starts filling in as soon as the API update ships.
      </p>
      {onRetry && (
        <div style={{ marginTop: 8 }}>
          <Button size="sm" onClick={onRetry}>Check again</Button>
        </div>
      )}
    </Notice>
  );
}

export function cellText(key, value) {
  if (value === null || value === undefined || value === '') return '';
  if (isTimeKey(key, value)) return formatDateTime(value);
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function RowDetails({ row }) {
  return (
    <dl className="trk-kv">
      {Object.entries(row || {}).map(([k, v]) => (
        <div key={k}>
          <dt>{humanizeKey(k)}</dt>
          <dd className={typeof v === 'object' && v !== null ? 'mono' : undefined}>
            {cellText(k, v) || <span className="faint">—</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Search + from/to + export, shared by every list. */
export function useListState() {
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [offset, setOffset] = useState(0);
  useEffect(() => setOffset(0), [q, from, to]);
  return { search, setSearch, q, from, setFrom, to, setTo, offset, setOffset };
}

export function DateRange({ from, to, onFrom, onTo }) {
  return (
    <div className="trk-range">
      <label>
        <span>From</span>
        <input type="date" className="ui-input" value={from} max={to || undefined} onChange={(e) => onFrom(e.target.value)} aria-label="From date" />
      </label>
      <label>
        <span>To</span>
        <input type="date" className="ui-input" value={to} min={from || undefined} onChange={(e) => onTo(e.target.value)} aria-label="To date" />
      </label>
      {from && to && from > to && (
        <span className="trk-range__warn" role="alert">“From” is after “To”, so nothing can match.</span>
      )}
      {(from || to) && (
        <Button size="sm" variant="ghost" onClick={() => { onFrom(''); onTo(''); }}>Clear dates</Button>
      )}
    </div>
  );
}

/** Fetch every page (capped) and download it. */
export async function exportAll({ path, q, from, to, name, keys }) {
  const all = [];
  let offset = 0;
  let total = Infinity;
  while (offset < total && all.length < EXPORT_CAP) {
    const page = normaliseList(await api.get(path, { query: listQuery({ limit: EXPORT_PAGE, offset, q, from, to }) }));
    all.push(...page.rows);
    if (page.total !== null) total = page.total;
    if (page.rows.length < EXPORT_PAGE) break;
    offset += EXPORT_PAGE;
  }
  const columns = keys && keys.length ? keys : columnKeys(all);
  downloadCsv(`${name}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(all, columns));
  return { count: all.length, capped: all.length >= EXPORT_CAP };
}

export default function TrackingList({
  path,
  name,
  searchPlaceholder = 'Search…',
  emptyTitle = 'Nothing recorded yet',
  emptyDescription,
  /** Custom handler for a row click (default: details drawer). */
  onOpen,
  extraColumns = [],
  intro,
}) {
  const toast = useToast();
  const { search, setSearch, q, from, setFrom, to, setTo, offset, setOffset } = useListState();
  const [open, setOpen] = useState(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(
    async () => normaliseList(await api.get(path, { query: listQuery({ limit: PAGE_SIZE, offset, q, from, to }) })),
    [path, offset, q, from, to],
  );
  const { data, error, loading, reload } = useAsync(load, [load]);
  const rows = useMemo(() => data?.rows || [], [data]);
  const total = data?.total ?? null;
  const keys = useMemo(() => columnKeys(rows), [rows]);

  const columns = useMemo(() => {
    const shown = keys.slice(0, MAX_COLUMNS).map((k, i) => ({
      key: k,
      header: humanizeKey(k),
      sortable: false,
      // two identity columns stay on a phone, four on a tablet; the rest are in the details drawer
      hideOn: i < 2 ? undefined : i < 4 ? 'narrow' : 'medium',
      render: (row) => {
        const text = cellText(k, row[k]);
        const time = isTimeKey(k, row[k]);
        return text ? <span className={`trk-cell${time ? ' trk-cell--time' : ''}`} title={text}>{text}</span> : <span className="faint">—</span>;
      },
    }));
    // Rows are clickable, but a <tr> is not reachable by keyboard; this button is.
    const openCol = {
      key: '__open',
      header: '',
      align: 'right',
      sortable: false,
      searchable: false,
      stopPropagation: true,
      render: (row) => (
        <Button size="sm" variant="ghost" onClick={() => (onOpen ? onOpen(row) : setOpen(row))} aria-label="Open details">
          Details
        </Button>
      ),
    };
    return [...shown, ...extraColumns, openCol];
  }, [keys, extraColumns, onOpen]);

  async function doExport() {
    setExporting(true);
    try {
      const { count, capped } = await exportAll({ path, q, from, to, name });
      toast.success(`Exported ${count} row${count === 1 ? '' : 's'}${capped ? ` (capped at ${EXPORT_CAP})` : ''}.`);
    } catch (err) {
      toast.error(err);
    } finally {
      setExporting(false);
    }
  }

  const missing = notDeployed(error);
  const hasFilter = Boolean(q || from || to);

  return (
    <div className="trk">
      {intro}
      {missing ? (
        <NotDeployed path={path} onRetry={reload} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(row, i) => row?.id ?? `${offset}-${i}`}
            loading={loading}
            error={error}
            onRetry={reload}
            searchable
            searchPlaceholder={searchPlaceholder}
            externalSearch={search}
            onExternalSearchChange={setSearch}
            serverPage={{ offset, limit: PAGE_SIZE, total, onChange: setOffset }}
            onRowClick={(row) => (onOpen ? onOpen(row) : setOpen(row))}
            emptyTitle={hasFilter ? 'No matches' : emptyTitle}
            emptyDescription={
              hasFilter
                ? 'Nothing matches that search or date range.'
                : emptyDescription || 'The API answered, but this table has no rows yet.'
            }
            toolbar={<DateRange from={from} to={to} onFrom={setFrom} onTo={setTo} />}
            actions={
              <>
                <Button onClick={reload} disabled={loading}>Refresh</Button>
                <Button onClick={doExport} loading={exporting} disabled={loading || Boolean(error) || rows.length === 0}>
                  Export CSV
                </Button>
              </>
            }
          />
          {total !== null && !loading && !error && (
            <p className="muted trk-total">{total.toLocaleString()} row{total === 1 ? '' : 's'}{hasFilter ? ' match' : ' in total'}.</p>
          )}
        </>
      )}
      <Drawer open={Boolean(open)} onClose={() => setOpen(null)} title="Details">
        {open && <RowDetails row={open} />}
      </Drawer>
    </div>
  );
}
