/**
 * Users and access.
 *
 * Three different things were being called "users":
 *
 *  1. Owner logins. A business owner signs in through Supabase Auth and is
 *     tied to a business by an `entity_owners` row. The API has NO route that
 *     lists those, so the only live figures are the coverage counts from
 *     GET /api/admin/business-invites/coverage and each business's invite
 *     history on the Business logins screen.
 *  2. Platform admins. A row in `platform_admins` (Supabase Auth user id). The
 *     API only reads it to authorise; there is no list/add/remove route.
 *  3. The legacy `users` table, served by GET /api/admin/users. It predates
 *     Supabase Auth and does not contain owners or admins, so it is shown last
 *     and labelled for what it is.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Card, EmptyState, ErrorState, LoadingBlock, Notice, PageHeader, Stat } from '../../ui/primitives.jsx';
import { TabBar } from '../../ui/Tabs.jsx';
import { ListSection } from '../../ui/CrudSection.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api, unwrapList } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { usersResource } from '../../api/resources.js';
import { columns } from '../../lib/fields.jsx';

const TABS = [
  { id: 'owners', label: 'Owner logins' },
  { id: 'admins', label: 'Platform admins' },
  { id: 'legacy', label: 'Legacy users table' },
];

export default function Users() {
  const [tab, setTab] = useState('owners');
  return (
    <>
      <PageHeader
        title="Users and access"
        description="Who can sign in, to which business, and who can run the platform."
      />
      <TabBar tabs={TABS} activeId={tab} onChange={setTab} />
      <div style={{ height: 'var(--space-4)' }} />
      {tab === 'owners' && <Owners />}
      {tab === 'admins' && <Admins />}
      {tab === 'legacy' && <Legacy />}
    </>
  );
}

function Owners() {
  const coverage = useAsync(async () => api.get(endpoints.businessInvites.coverage()), [], { initialData: null });
  const claims = useAsync(
    async () => unwrapList(await api.get(endpoints.claims.list()), ['claims']),
    [],
    { initialData: [] },
  );
  const c = coverage.data && coverage.data.reachable ? coverage.data : null;
  const pendingClaims = (claims.data || []).filter((x) => x.status === 'pending').length;

  return (
    <>
      {coverage.loading && !c && <LoadingBlock />}
      {coverage.error && <ErrorState error={coverage.error} onRetry={coverage.reload} context="owner coverage" />}
      {c && (
        <div className="grid-auto" style={{ marginBottom: 'var(--space-5)' }}>
          <Stat label="Active businesses" value={c.active_businesses} />
          <Stat label="Claimed (have an owner login)" value={c.with_login} tone={c.with_login ? 'success' : 'warning'} />
          <Stat label="Not claimed" value={c.no_login_yet} tone={c.no_login_yet ? 'warning' : 'success'} />
          <Stat label="Invite link waiting" value={c.invite_pending} hint="issued, not yet opened" />
          <Stat label="Pending claim requests" value={claims.error ? '—' : pendingClaims} hint="from the public claim form" />
        </div>
      )}
      <Card title="Hand a business its login">
        <p>
          Pick a business on <Link to="/platform/business-logins">Business logins</Link> to issue a
          one-time link and see its invite history (pending, opened, expired). The{' '}
          <Link to="/directory/businesses">Businesses list</Link> and the Entity Editor both have an
          <em> Invite owner</em> button that opens it already filled in.
        </p>
        <p style={{ marginTop: 8 }}>
          Claim requests from the public form are on <Link to="/directory/claims">Claims</Link>;
          self-serve sign-ups on <Link to="/directory/signups">Sign-ups</Link>.
        </p>
      </Card>
      <div style={{ height: 'var(--space-4)' }} />
      <Notice tone="warning" title="No owner list yet">
        The API cannot list which person owns which business (<code>entity_owners</code> joined to
        Supabase Auth). <code>GET /api/admin/link-user</code> tries and returns a 500 because it embeds a
        relationship that does not exist. Until an owners route is added, claim status is the
        coverage counts above plus each business&apos;s invite history.
      </Notice>
    </>
  );
}

function Admins() {
  return (
    <Card title="Platform admins">
      <EmptyState
        icon="🛡️"
        title="Managed in the database, not here"
        description="Admin rights are a row in platform_admins (a Supabase Auth user id). The API reads that table to authorise 'view as owner' and a few admin routes, but has no route to list, add or remove admins, so this screen cannot show or change them."
      />
      <p className="muted" style={{ marginTop: 'var(--space-3)', fontSize: 12.5 }}>
        Needed from the API: <code>GET/POST/DELETE /api/admin/platform-admins</code>, gated by an existing
        platform admin and audited.
      </p>
    </Card>
  );
}

function Legacy() {
  return (
    <>
      <Notice tone="info" title="This is the legacy users table">
        These are rows in <code>users</code>, which predates Supabase Auth. Business owners and platform
        admins are not stored here, so an empty or short list does not mean nobody can sign in.
      </Notice>
      <div style={{ height: 'var(--space-4)' }} />
      <ListSection
        title="Legacy users"
        description="Read-only — the admin API has no user write route."
        resource={usersResource}
        searchPlaceholder="Search by email or name…"
        emptyTitle="No legacy users"
        columns={[
          columns.primary('email', 'Email', 'name'),
          {
            key: 'role',
            header: 'Role',
            render: (row) =>
              row.role ? (
                <Badge tone={row.role === 'admin' ? 'primary' : 'neutral'}>{row.role}</Badge>
              ) : (
                <span className="faint">—</span>
              ),
          },
          columns.text('entity_slug', 'Business'),
          columns.dateTime('created_at', 'Created'),
        ]}
        initialSort={{ key: 'created_at', direction: 'desc' }}
      />
    </>
  );
}
