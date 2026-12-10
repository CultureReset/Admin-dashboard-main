/**
 * Users and access.
 *
 * Three different things were being called "users":
 *
 *  1. Owner logins. A business owner signs in through Supabase Auth and is
 *     tied to a business by an `entity_owners` row. The API can list the owners
 *     of ONE business (GET /api/admin/link-user?entity_slug=, used on the
 *     Businesses screen) but not all of them at once, so this tab shows the
 *     coverage counts from GET /api/admin/business-invites/coverage.
 *  2. Platform admins. A row in `platform_admins` (Supabase Auth user id),
 *     managed through GET/POST/DELETE /api/admin/platform-admins. Where the API
 *     does not serve that route yet the tab says so instead of erroring.
 *  3. The legacy `users` table, served by GET /api/admin/users. It predates
 *     Supabase Auth and does not contain owners or admins, so it is shown last
 *     and labelled for what it is.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, ErrorState, LoadingBlock, Notice, PageHeader, Stat } from '../../ui/primitives.jsx';
import { TabBar } from '../../ui/Tabs.jsx';
import { ListSection } from '../../ui/CrudSection.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { api, unwrapList } from '../../api/client.js';
import { endpoints } from '../../api/endpoints.js';
import { usersResource } from '../../api/resources.js';
import { columns, formatDateTime } from '../../lib/fields.jsx';
import { useAuth } from '../../auth/AuthContext.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { useConfirm } from '../../ui/Modal.jsx';
import './Users.css';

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
      <Notice tone="info" title="Who owns which business">
        There is no all-businesses owner list. To see who controls one listing, pick it under{' '}
        <Link to="/platform/businesses">Platform → Businesses → Entity ownership</Link>
        (<code>GET /api/admin/link-user?entity_slug=…</code>); the counts above and each
        business&apos;s invite history on Business logins cover the rest.
      </Notice>
    </>
  );
}

function Admins() {
  const { user } = useAuth();
  const toast = useToast();
  const [confirm, confirmElement] = useConfirm();
  const list = useAsync(
    async () => unwrapList(await api.get(endpoints.platformAdmins.list()), ['admins']),
    [],
    { initialData: [] },
  );
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);

  const admins = list.data || [];
  const unavailable = list.error?.isMissingEndpoint;
  const myEmail = (user?.email || '').toLowerCase();
  const myId = user?.id || user?.user_id || user?.sub || null;
  const isMe = (a) =>
    (myId && a.user_id === myId) || (myEmail && (a.email || '').toLowerCase() === myEmail);

  async function add(e) {
    e.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      toast.error('Enter a valid email address.');
      return;
    }
    const ok = await confirm({
      title: 'Grant platform admin?',
      message: `${clean} will be able to see every business and use every admin route. Only add people you trust.`,
      confirmLabel: 'Make admin',
      tone: 'primary',
    });
    if (!ok) return;
    setAdding(true);
    try {
      await api.post(endpoints.platformAdmins.list(), { email: clean, note: note.trim() || undefined });
      toast.success(`${clean} is now a platform admin.`);
      setEmail('');
      setNote('');
      list.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setAdding(false);
    }
  }

  async function remove(a) {
    if (isMe(a)) {
      toast.error('You cannot remove your own admin access. Ask another admin to do it.');
      return;
    }
    const ok = await confirm({
      title: 'Remove platform admin?',
      message: `${a.email || a.user_id} will lose all admin access immediately.`,
      confirmLabel: 'Remove admin',
    });
    if (!ok) return;
    setRemoving(a.user_id);
    try {
      await api.del(endpoints.platformAdmins.item(a.user_id));
      toast.success('Admin removed.');
      list.reload();
    } catch (err) {
      toast.error(err);
    } finally {
      setRemoving(null);
    }
  }

  if (unavailable) {
    return (
      <Card title="Platform admins">
        <EmptyState
          icon="🛡️"
          title="Admin management is not deployed yet"
          description="The API has no /api/admin/platform-admins route on this deployment, so admins cannot be listed or changed here. Admin rights are a row in platform_admins until it ships."
        />
        <p className="muted" style={{ marginTop: 'var(--space-3)', fontSize: 12.5 }}>
          Needed from the API: <code>GET/POST /api/admin/platform-admins</code> and{' '}
          <code>DELETE /api/admin/platform-admins/:user_id</code>, gated by an existing platform admin and audited.
        </p>
      </Card>
    );
  }

  return (
    <>
      {confirmElement}
      <Card title="Add a platform admin" subtitle="The person must already have a Supabase Auth account.">
        <form onSubmit={add} className="admin-add-form">
          <label className="admin-add-form__field">
            <span>Email</span>
            <input
              className="ui-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="person@example.com"
              autoComplete="off"
              required
            />
          </label>
          <label className="admin-add-form__field">
            <span>Note (optional)</span>
            <input
              className="ui-input"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Why they have access"
            />
          </label>
          <Button type="submit" variant="primary" loading={adding} disabled={!email.trim()}>
            Add admin
          </Button>
        </form>
      </Card>
      <div style={{ height: 'var(--space-4)' }} />
      <Card title="Platform admins" subtitle={list.loading ? undefined : `${admins.length} total`}>
        {list.loading && !admins.length && <LoadingBlock />}
        {list.error && <ErrorState error={list.error} onRetry={list.reload} context="platform admins" />}
        {!list.loading && !list.error && admins.length === 0 && (
          <EmptyState icon="🛡️" title="No platform admins returned" description="That would lock everyone out, so check the API response." />
        )}
        {admins.length > 0 && (
          <div className="admin-table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Note</th>
                  <th>Added</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {admins.map((a) => (
                  <tr key={a.user_id}>
                    <td>
                      {a.email || <span className="faint">{a.user_id}</span>}{' '}
                      {isMe(a) && <Badge tone="primary">you</Badge>}
                    </td>
                    <td>{a.note || <span className="faint">—</span>}</td>
                    <td>{formatDateTime(a.created_at) || <span className="faint">—</span>}</td>
                    <td style={{ textAlign: 'right' }}>
                      <Button
                        variant="danger"
                        size="sm"
                        loading={removing === a.user_id}
                        disabled={isMe(a)}
                        title={isMe(a) ? 'You cannot remove yourself' : undefined}
                        onClick={() => remove(a)}
                      >
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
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
