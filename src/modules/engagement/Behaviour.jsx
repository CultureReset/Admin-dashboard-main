/**
 * Visitor behaviour across the whole platform.
 *
 * Every number comes from a table the front end already fills. Nothing is
 * modelled, estimated or extrapolated — if it is not recorded, it is not here,
 * and the coverage panel says so out loud.
 *
 * That panel is the point of this screen as much as the numbers are. Low
 * traffic and low tracking look identical on a chart, and telling them apart
 * is the difference between "nobody visited" and "we never asked".
 *
 * GET /api/admin/analytics/platform
 * GET /api/admin/analytics/health
 */

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { useAsync } from '../../hooks/useAsync.js';
import {
  PageHeader, Card, Stat, Notice, Button, Badge,
  LoadingBlock, ErrorState, EmptyState,
} from '../../ui/primitives.jsx';
import { DataTable } from '../../ui/DataTable.jsx';
import { Sparkline, BreakdownBars } from './charts.jsx';

const WINDOWS = [7, 30, 90, 365];

/**
 * Shown where the search card has nothing. Asks the tracking route once, so it
 * can say which of the two it is: the capture route is not deployed, or it is
 * deployed and has recorded nothing.
 */
function SearchCaptureHint() {
  const probe = useAsync(
    async () => api.get(endpoints.tracking.searchTerms(), { query: { limit: 1 } }),
    [],
    { initialData: null },
  );
  const missing = probe.error && (probe.error.status === 404 || probe.error.status === 405);
  let detail = 'Search capture is not deployed or has recorded nothing yet.';
  if (probe.loading) detail = 'Checking search capture…';
  else if (missing) detail = 'Search capture is not deployed yet: the API has no search-terms route.';
  else if (probe.error) detail = `Search capture could not be checked (${probe.error.message}).`;
  else if (probe.data) detail = 'Search capture is deployed but has recorded nothing in this window.';
  return (
    <EmptyState
      title="No searches recorded"
      description={
        <>
          {detail} <Link to="/tracking/search-terms">Open Search terms</Link>
          {' · '}
          <Link to="/tracking/health">Tracking health</Link>
        </>
      }
    />
  );
}


/** Where visitors come from and how they behave, from the full page-event log. */
function TrafficPanel({ traffic }) {
  if (!traffic) return null;
  if (traffic.error) {
    return <Notice tone="warning" title="Traffic detail unavailable">{traffic.error}</Notice>;
  }
  const fmtDwell = traffic.avg_dwell_seconds == null ? '—' : `${traffic.avg_dwell_seconds}s`;
  return (
    <>
      <div className="an__stats">
        <Stat label="Page events" value={traffic.events} hint="every page, bots excluded going forward" />
        <Stat label="Sessions" value={traffic.sessions} />
        <Stat label="Visitors" value={traffic.visitors} />
        <Stat label="Pages / session" value={traffic.pages_per_session ?? '—'} />
        <Stat label="Avg time on page" value={fmtDwell} hint={`${traffic.dwell_recorded} measured`} />
        <Stat label="Direct / untagged" value={traffic.direct_share == null ? '—' : `${traffic.direct_share}%`} hint="no referrer, no UTM" />
      </div>
      <div style={{ height: 'var(--space-4)' }} />
      <Card title="Page events per day" subtitle="all pages, not just business profiles">
        {traffic.events_by_day?.length
          ? <Sparkline points={traffic.events_by_day.map((p) => ({ label: p.date, value: p.views }))} />
          : <EmptyState title="No page events in this window" />}
      </Card>
      <div style={{ height: 'var(--space-4)' }} />
      <div className="an__grid">
        <Card title="Top pages">
          {traffic.top_pages?.length ? <BreakdownBars items={traffic.top_pages} limit={12} /> : <EmptyState title="None" />}
        </Card>
        <Card title="Referrers">
          {traffic.referrers?.length ? <BreakdownBars items={traffic.referrers} /> : <EmptyState title="No referrers recorded" description="Most visits arrive with none: links from texts, QR codes and apps." />}
        </Card>
        <Card title="Campaigns (UTM source)">
          {traffic.campaigns?.length ? <BreakdownBars items={traffic.campaigns} /> : <EmptyState title="No tagged campaigns" description="Add ?utm_source= to links you share and they appear here." />}
        </Card>
        <Card title="Devices">
          {traffic.devices?.length ? <BreakdownBars items={traffic.devices} /> : <EmptyState title="None" />}
        </Card>
        <Card title="Browsers">
          {traffic.browsers?.length ? <BreakdownBars items={traffic.browsers} /> : <EmptyState title="None" />}
        </Card>
        <Card
          title="What people search for"
          subtitle="first page of results"
          actions={<Link to="/tracking/search-terms">All search terms →</Link>}
        >
          {traffic.search_terms?.length ? <BreakdownBars items={traffic.search_terms} limit={12} /> : <SearchCaptureHint />}
        </Card>
        <Card title="Searches with no results" subtitle="what you don't have yet">
          {traffic.searches_without_results?.length ? <BreakdownBars items={traffic.searches_without_results} limit={12} /> : <EmptyState title="None recorded" />}
        </Card>
        <Card title="Operating systems">
          {traffic.os?.length ? <BreakdownBars items={traffic.os} /> : <EmptyState title="None" />}
        </Card>
      </div>
    </>
  );
}

export default function Behaviour() {
  const [days, setDays] = useState(30);

  const query = useAsync(
    async () => api.get(endpoints.analytics.behaviour(), { query: { days } }),
    [days],
    { initialData: null },
  );

  const health = useAsync(
    async () => api.get(endpoints.analytics.behaviourHealth()),
    [],
    { initialData: null },
  );

  const d = query.data;
  const totals = d?.totals || {};

  const topColumns = useMemo(() => [
    {
      key: 'name',
      header: 'Business',
      sortable: true,
      searchable: true,
      render: (row) => (
        <Link to={`/directory/profile/${row.slug}`}>{row.name || row.slug}</Link>
      ),
    },
    { key: 'views', header: 'Views', sortable: true, align: 'right' },
    { key: 'clicks', header: 'Clicks', sortable: true, align: 'right' },
    {
      key: 'ctr',
      header: 'Click rate',
      align: 'right',
      sortable: true,
      value: (row) => (row.views ? row.clicks / row.views : -1),
      render: (row) =>
        row.views ? `${((row.clicks / row.views) * 100).toFixed(1)}%` : <span className="muted">—</span>,
    },
  ], []);

  return (
    <div>
      <PageHeader
        title="Visitor behaviour"
        description="What people did across every business — views, clicks, swipes and saves."
        actions={
          <>
            {WINDOWS.map((w) => (
              <Button key={w} variant={w === days ? 'primary' : 'ghost'} onClick={() => setDays(w)}>
                {w}d
              </Button>
            ))}
            <Button onClick={() => query.reload()}>Refresh</Button>
          </>
        }
      />

      {query.loading && <LoadingBlock label="Reading recorded behaviour…" />}
      {query.error && <ErrorState error={query.error} onRetry={query.reload} context="platform behaviour" />}

      {!query.loading && !query.error && d && (
        <>
          <div className="an__stats">
            <Stat label="Profile views" value={totals.page_views ?? 0} hint={`last ${d.window_days} days`} />
            <Stat label="Businesses viewed" value={totals.businesses_viewed ?? 0} />
            <Stat label="Outbound clicks" value={totals.clicks ?? 0} hint={`${totals.clicks_converted ?? 0} led to a reservation`} />
            <Stat label="Reservation requests" value={totals.conversions ?? 0} hint="confirmed conversions" />
            <Stat label="Swipes" value={totals.swipes ?? 0} hint={`${totals.swipes_right ?? 0} right`} />
            <Stat label="Saves" value={totals.saves ?? 0} />
            <Stat label="Identified visitors" value={totals.identified_visitors ?? 0} hint="signed-in only" />
          </div>

          <Card title="Views per day" subtitle={`since ${d.since}`}>
            {d.views_by_day?.length ? (
              <Sparkline points={d.views_by_day.map((p) => ({ label: p.date, value: p.views }))} />
            ) : (
              <EmptyState title="No views recorded in this window" />
            )}
          </Card>

          <div style={{ height: 'var(--space-4)' }} />

          <div className="an__grid">
            <Card title="Clicks by type" subtitle="what people pressed">
              {d.clicks_by_type?.length
                ? <BreakdownBars items={d.clicks_by_type} />
                : <EmptyState title="No clicks recorded" description="Click tracking fires only on business profiles." />}
            </Card>
            <Card title="Swipes by category" subtitle="Trip Swipe">
              {d.swipes_by_category?.length
                ? <BreakdownBars items={d.swipes_by_category} />
                : <EmptyState title="No swipes in this window" />}
            </Card>
            <Card title="Most saved" subtitle="kept by a tourist">
              {d.most_saved?.length
                ? <BreakdownBars items={d.most_saved} />
                : <EmptyState title="Nothing saved in this window" />}
            </Card>
          </div>

          <div style={{ height: 'var(--space-4)' }} />

          <TrafficPanel traffic={d.traffic} />

          <div style={{ height: 'var(--space-4)' }} />

          <Card title="Most viewed businesses" subtitle="click a name to open its profile">
            <DataTable
              columns={topColumns}
              rows={d.top_businesses || []}
              pageSize={25}
              searchable
              emptyTitle="No views recorded in this window"
            />
          </Card>

          <div style={{ height: 'var(--space-4)' }} />

          <Notice tone="warning" title="What these numbers are — and are not">
            <p>{d.coverage?.page_views}</p>
            <p style={{ marginTop: 8 }}>{d.coverage?.not_tracked}</p>
          </Notice>

          {health.data?.sources && (
            <>
              <div style={{ height: 'var(--space-3)' }} />
              <Card title="Which trackers are feeding data">
                <ul className="an__sources">
                  {health.data.sources.map((s) => (
                    <li key={s.table}>
                      <code>{s.table}</code>
                      <Badge tone={s.error || !s.rows ? 'warning' : s.age_days > 7 ? 'danger' : 'success'}>
                        {s.error ? 'error' : `${s.rows} rows`}
                      </Badge>
                      {s.latest && (
                        <span className="muted" style={{ marginLeft: 8, fontSize: 12 }}>
                          {s.age_days > 7 ? `stalled — last row ${s.age_days} days ago` : `latest ${String(s.latest).slice(0, 10)}`}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                <p className="an__note">{health.data.note}</p>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
