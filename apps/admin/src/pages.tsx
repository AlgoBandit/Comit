import { ADMIN_ROLES, type AdminRole, can, SUPPORT_STATUSES } from '@commit/core';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useState } from 'react';
import { adminApi } from './api';
import { Link, type Me } from './App';

/* eslint-disable @typescript-eslint/no-explicit-any -- response shapes are the backend's; pages only display them */
type Any = any;

const when = (v: string | null | undefined) => (v ? new Date(v).toLocaleString() : '—');
const bytes = (n: number) =>
  n >= 1024 ** 3 ? `${(n / 1024 ** 3).toFixed(1)} GB` : `${Math.round(n / 1024 ** 2)} MB`;

function useAdmin<T = Any>(path: string) {
  return useQuery({ queryKey: ['admin', path], queryFn: () => adminApi<T>(path) });
}

function Load({
  q,
  children,
}: {
  q: { isPending: boolean; error: Error | null };
  children: () => ReactNode;
}) {
  if (q.isPending) return <p className="muted">Loading…</p>;
  if (q.error)
    return (
      <p className="error" role="alert">
        {q.error.message}
      </p>
    );
  return <>{children()}</>;
}

const Card = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="card">
    <b>{value}</b>
    <span>{label}</span>
  </div>
);

const Err = ({ error }: { error: Error | null }) =>
  error ? (
    <p className="error" role="alert">
      {error.message}
    </p>
  ) : null;

// ---------- Setup (one-time link) ----------

export function Setup() {
  const token = new URLSearchParams(window.location.search).get('token') ?? '';
  const preview = useQuery({
    queryKey: ['setup', token],
    queryFn: () =>
      adminApi<{ email: string; name: string; secret: string; otpauthUrl: string }>(
        '/auth/setup/preview',
        {
          method: 'POST',
          body: { token },
        },
      ),
  });
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [code, setCode] = useState('');
  const done = useMutation({
    mutationFn: () => adminApi('/auth/setup', { method: 'POST', body: { token, password, code } }),
  });
  if (done.isSuccess)
    return (
      <div className="center">
        <h1>You’re set up</h1>
        <p>
          <a href="/">Sign in</a> with your email, password and a code from your authenticator app.
        </p>
      </div>
    );
  return (
    <div className="center">
      <h1>Set up your admin account</h1>
      <Load q={preview}>
        {() => (
          <>
            <p>
              {preview.data!.name} ({preview.data!.email})
            </p>
            <ol>
              <li>
                In your authenticator app, add an account with this key (time-based):
                <br />
                <code>{preview.data!.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
                <br />
                <a href={preview.data!.otpauthUrl}>
                  Or open it in an authenticator app on this device
                </a>
              </li>
              <li>
                Choose a password of at least 14 characters and enter the current 6-digit code.
              </li>
            </ol>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                done.mutate();
              }}
            >
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Password"
                minLength={14}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <input
                type="password"
                autoComplete="new-password"
                placeholder="Repeat password"
                required
                value={again}
                onChange={(e) => setAgain(e.target.value)}
              />
              {again && again !== password ? (
                <p className="error">The passwords don’t match.</p>
              ) : null}
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="6-digit code"
                pattern="\d{6}"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.trim())}
              />
              <Err error={done.error} />
              <button disabled={done.isPending || password !== again}>Finish setup</button>
            </form>
          </>
        )}
      </Load>
    </div>
  );
}

// ---------- Dashboard ----------

export function Dashboard() {
  const d = useAdmin('/dashboard');
  return (
    <>
      <h1>Dashboard</h1>
      <Load q={d}>
        {() => {
          const x = d.data;
          return (
            <>
              <h3>Users</h3>
              <div className="cards">
                <Card label="Accounts" value={x.users.total} />
                <Card label="Verified" value={x.users.verified} />
                <Card label="New, 7 days" value={x.users.new7d} />
                <Card label="New, 30 days" value={x.users.new30d} />
                <Card label="Signed in, 30 days" value={x.users.signedIn30d} />
                <Card label="Suspended" value={x.users.suspended} />
              </div>
              <h3>Plans and usage</h3>
              <div className="cards">
                <Card label="Plus (live)" value={x.plans.plus} />
                <Card label="Premium (live)" value={x.plans.premium} />
                <Card label="Revenue" value={x.revenue ?? 'Data unavailable'} />
                <Card label="Active commitments" value={x.commitments.active} />
                <Card label="Commitments, 7 days" value={x.commitments.created7d} />
                <Card label="AI operations this month" value={x.aiOpsThisMonth} />
                <Card label="Open tickets" value={x.support.open} />
                <Card label="Waiting for user" value={x.support.pending} />
              </div>
              <p className="muted">
                Revenue is reported by RevenueCat; this server doesn’t store prices.
              </p>
            </>
          );
        }}
      </Load>
    </>
  );
}

// ---------- Users ----------

export function Users() {
  const [input, setInput] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const params = new URLSearchParams({
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
    ...(cursor ? { cursor } : {}),
  });
  const list = useAdmin(`/users?${params}`);
  return (
    <>
      <h1>Users</h1>
      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          setCursor(null);
          setQ(input.trim());
        }}
      >
        <input
          placeholder="Email, name or user id"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          size={40}
        />
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setCursor(null);
          }}
        >
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <button>Search</button>
      </form>
      <Load q={list}>
        {() => (
          <>
            <table>
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Name</th>
                  <th>Status</th>
                  <th>Plan</th>
                  <th>Joined</th>
                  <th>Last sign-in</th>
                </tr>
              </thead>
              <tbody>
                {list.data.items.map((u: Any) => (
                  <tr key={u.id}>
                    <td>
                      <Link to={`/users/${u.id}`}>{u.email ?? '(no email)'}</Link>
                    </td>
                    <td>{u.displayName ?? '—'}</td>
                    <td>
                      {u.status}
                      {u.verified ? '' : ' · unverified'}
                    </td>
                    <td>{u.plan}</td>
                    <td>{when(u.createdAt)}</td>
                    <td>{when(u.lastLoginAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {list.data.items.length === 0 ? <p className="muted">No users match.</p> : null}
            <div className="row">
              {cursor ? (
                <button className="secondary" onClick={() => setCursor(null)}>
                  First page
                </button>
              ) : null}
              {list.data.nextCursor ? (
                <button className="secondary" onClick={() => setCursor(list.data.nextCursor)}>
                  Next page
                </button>
              ) : null}
            </div>
          </>
        )}
      </Load>
    </>
  );
}

export function UserDetail({ id, role }: { id: string; role: AdminRole }) {
  const qc = useQueryClient();
  const u = useAdmin(`/users/${id}`);
  const [reason, setReason] = useState('');
  const [deleteReason, setDeleteReason] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const act = useMutation({
    mutationFn: (action: 'suspend' | 'restore') =>
      adminApi(`/users/${id}/${action}`, { method: 'POST', body: { justification: reason } }),
    onSuccess: () => {
      setReason('');
      return refresh();
    },
  });
  const del = useMutation({
    mutationFn: () =>
      adminApi(`/users/${id}/delete`, { method: 'POST', body: { justification: deleteReason } }),
    onSuccess: () => {
      setDeleteReason('');
      return refresh();
    },
  });
  const sync = useMutation({
    mutationFn: () => adminApi(`/users/${id}/subscription/sync`, { method: 'POST' }),
    onSuccess: refresh,
  });
  return (
    <Load q={u}>
      {() => {
        const x = u.data;
        const usageRows: [string, string, string][] = [
          [
            'Active commitments',
            String(x.usage.used.activeCommitments),
            String(x.usage.limits.activeCommitments),
          ],
          [
            'AI operations this month',
            String(x.usage.used.aiOpsPerMonth),
            String(x.usage.limits.aiOpsPerMonth),
          ],
          [
            'Shared commitments',
            String(x.usage.used.activeSharedCommitments),
            String(x.usage.limits.activeSharedCommitments),
          ],
          ['Storage', bytes(x.usage.used.storageBytes), bytes(x.usage.limits.storageBytes)],
        ];
        return (
          <>
            <h1>{x.email ?? '(no email)'}</h1>
            <p className="muted">
              {x.displayName ?? 'No name'} · {x.status} · {x.verified ? 'verified' : 'unverified'} ·
              joined {when(x.createdAt)} · last sign-in {when(x.lastLoginAt)} · {x.timezone ?? '—'}{' '}
              · {x.locale ?? '—'} · {x.activeSessions} active session(s)
            </p>
            <p className="muted">Commitment contents are private and never shown here.</p>
            {x.status === 'pending_deletion' ? (
              <p className="warn">
                Will be permanently deleted on {when(x.deletionScheduledAt)} (started by{' '}
                {x.deletionByAdmin
                  ? 'an admin: only Restore below cancels it'
                  : 'the user: signing in cancels it'}
                ).
              </p>
            ) : null}

            <h3>Plan</h3>
            <p>
              {x.subscription.plan} ({x.subscription.status})
              {x.subscription.expiresAt ? `, until ${when(x.subscription.expiresAt)}` : ''}
              {x.subscription.store ? ` · ${x.subscription.store}` : ''}
            </p>
            {can(role, 'billing:sync') ? (
              <div className="row">
                <button
                  className="secondary"
                  disabled={sync.isPending}
                  onClick={() => sync.mutate()}
                >
                  Re-sync from RevenueCat
                </button>
                <Err error={sync.error} />
              </div>
            ) : null}
            <table>
              <thead>
                <tr>
                  <th>Usage</th>
                  <th>Used</th>
                  <th>Limit</th>
                </tr>
              </thead>
              <tbody>
                {usageRows.map(([k, a, b]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{a}</td>
                    <td>{b}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {can(role, 'users:suspend') && x.status !== 'deleted' ? (
              <>
                <h3>
                  {x.status === 'active'
                    ? 'Suspend account'
                    : x.status === 'suspended'
                      ? 'Restore account'
                      : 'Cancel deletion'}
                </h3>
                <p className="muted">
                  {x.status === 'active'
                    ? 'Signs the user out everywhere and blocks sign-in. Their data is kept.'
                    : x.status === 'suspended'
                      ? 'Lets the user sign in again.'
                      : 'Stops the deletion and lets the user sign in again.'}{' '}
                  The reason is saved in the audit log.
                </p>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act.mutate(x.status === 'active' ? 'suspend' : 'restore');
                  }}
                >
                  <input
                    placeholder="Reason (at least 10 characters)"
                    minLength={10}
                    maxLength={500}
                    required
                    size={50}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <button disabled={act.isPending || reason.trim().length < 10}>
                    {x.status === 'active' ? 'Suspend' : 'Restore'}
                  </button>
                </form>
                <Err error={act.error} />
              </>
            ) : null}

            {can(role, 'users:delete') && (x.status === 'active' || x.status === 'suspended') ? (
              <>
                <h3>Delete account</h3>
                <p className="muted">
                  For a verified request from the account holder. Signs them out and deletes the
                  account and everything in it after 30 days. Signing in does not cancel it; only
                  Restore does. Their store subscription is not cancelled.
                </p>
                <form
                  className="row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (window.confirm(`Delete ${x.email ?? 'this account'} in 30 days?`))
                      del.mutate();
                  }}
                >
                  <input
                    placeholder="Reason, e.g. ticket reference (at least 10 characters)"
                    minLength={10}
                    maxLength={500}
                    required
                    size={50}
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                  />
                  <button
                    className="danger"
                    disabled={del.isPending || deleteReason.trim().length < 10}
                  >
                    Delete in 30 days
                  </button>
                </form>
                <Err error={del.error} />
              </>
            ) : null}

            <h3>Security events</h3>
            <table>
              <tbody>
                {x.securityEvents.map((e: Any, i: number) => (
                  <tr key={i}>
                    <td>{e.type}</td>
                    <td>{when(e.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h3>Support tickets</h3>
            {x.tickets.length === 0 ? <p className="muted">None.</p> : null}
            <ul>
              {x.tickets.map((t: Any) => (
                <li key={t.id}>
                  <Link to={`/support/${t.id}`}>{t.subject}</Link> · {t.status}
                </li>
              ))}
            </ul>
          </>
        );
      }}
    </Load>
  );
}

// ---------- Support ----------

export function SupportQueue() {
  const [status, setStatus] = useState('open');
  const [assignee, setAssignee] = useState('');
  const params = new URLSearchParams({
    ...(status ? { status } : {}),
    ...(assignee ? { assignee } : {}),
  });
  const list = useAdmin(`/support/tickets?${params}`);
  return (
    <>
      <h1>Support</h1>
      <div className="row">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">Any status</option>
          {SUPPORT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
          <option value="">Anyone</option>
          <option value="me">Assigned to me</option>
          <option value="none">Unassigned</option>
        </select>
      </div>
      <Load q={list}>
        {() => (
          <table>
            <thead>
              <tr>
                <th>Subject</th>
                <th>User</th>
                <th>Topic</th>
                <th>Status</th>
                <th>Assignee</th>
                <th>Last message</th>
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((t: Any) => (
                <tr key={t.id}>
                  <td>
                    <Link to={`/support/${t.id}`}>{t.subject}</Link>
                  </td>
                  <td>{t.userEmail ?? '—'}</td>
                  <td>{t.category}</td>
                  <td>{t.status}</td>
                  <td>{t.assignee?.name ?? '—'}</td>
                  <td>{when(t.lastMessageAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Load>
    </>
  );
}

/** Messages are user-written: always plain text (React escapes), never markup. */
export function Messages({
  messages,
}: {
  messages: {
    id: string;
    fromSupport: boolean;
    authorName: string | null;
    body: string;
    createdAt: string;
  }[];
}) {
  return (
    <>
      {messages.map((m) => (
        <div key={m.id} className={m.fromSupport ? 'message support' : 'message'}>
          <div className="muted">
            {m.fromSupport ? `${m.authorName ?? 'Support'} (support)` : 'User'} ·{' '}
            {when(m.createdAt)}
          </div>
          {m.body}
        </div>
      ))}
    </>
  );
}

export function TicketPage({ id, me }: { id: string; me: Me }) {
  const qc = useQueryClient();
  const t = useAdmin(`/support/tickets/${id}`);
  const [body, setBody] = useState('');
  const [status, setStatus] = useState('pending');
  const write = can(me.role, 'support:write');
  const saved = () => qc.invalidateQueries({ queryKey: ['admin'] });
  const reply = useMutation({
    mutationFn: () =>
      adminApi(`/support/tickets/${id}/messages`, { method: 'POST', body: { body, status } }),
    onSuccess: () => {
      setBody('');
      return saved();
    },
  });
  const update = useMutation({
    mutationFn: (patch: object) =>
      adminApi(`/support/tickets/${id}`, { method: 'PATCH', body: patch }),
    onSuccess: saved,
  });
  return (
    <Load q={t}>
      {() => {
        const x = t.data;
        return (
          <>
            <h1>{x.subject}</h1>
            <p className="muted">
              <Link to={`/users/${x.user.id}`}>{x.user.email ?? '(no email)'}</Link> (
              {x.user.status}) · {x.category} · {x.status} · assignee {x.assignee?.name ?? 'none'}
            </p>
            {write ? (
              <div className="row">
                {x.assignee?.id !== me.id ? (
                  <button
                    className="secondary"
                    onClick={() => update.mutate({ assigneeAdminId: me.id })}
                  >
                    Assign to me
                  </button>
                ) : null}
                {x.status !== 'closed' ? (
                  <button className="secondary" onClick={() => update.mutate({ status: 'closed' })}>
                    Close
                  </button>
                ) : null}
                <Err error={update.error} />
              </div>
            ) : null}
            <Messages messages={x.messages} />
            {write ? (
              <form
                className="stack"
                style={{ maxWidth: 640 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  reply.mutate();
                }}
              >
                <textarea
                  rows={5}
                  maxLength={5000}
                  required
                  placeholder="Reply to the user (plain text)"
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                />
                <label>
                  After sending, mark as{' '}
                  <select value={status} onChange={(e) => setStatus(e.target.value)}>
                    {SUPPORT_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
                <Err error={reply.error} />
                <button disabled={reply.isPending || !body.trim()}>Send reply</button>
              </form>
            ) : null}
          </>
        );
      }}
    </Load>
  );
}

// ---------- Billing, AI, system, security ----------

export function Subscriptions() {
  const [plan, setPlan] = useState('');
  const s = useAdmin(`/subscriptions${plan ? `?plan=${plan}` : ''}`);
  return (
    <>
      <h1>Subscriptions</h1>
      <select value={plan} onChange={(e) => setPlan(e.target.value)}>
        <option value="">All paid plans</option>
        <option value="plus">Plus</option>
        <option value="premium">Premium</option>
      </select>
      <Load q={s}>
        {() => (
          <>
            {!s.data.billingAvailable ? (
              <p className="error">
                RevenueCat is not configured on this server: purchases can’t be confirmed.
              </p>
            ) : null}
            <table>
              <thead>
                <tr>
                  <th>User</th>
                  <th>Plan</th>
                  <th>Store</th>
                  <th>Renews</th>
                  <th>Expires</th>
                  <th>Last sync</th>
                </tr>
              </thead>
              <tbody>
                {s.data.items.map((r: Any) => (
                  <tr key={r.userId}>
                    <td>
                      <Link to={`/users/${r.userId}`}>{r.email ?? r.userId}</Link>
                    </td>
                    <td>
                      {r.plan}
                      {r.isSandbox ? ' (sandbox)' : ''}
                    </td>
                    <td>{r.store}</td>
                    <td>{r.billingIssue ? 'payment problem' : r.willRenew ? 'yes' : 'no'}</td>
                    <td>{when(r.expiresAt)}</td>
                    <td>{when(r.syncedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {s.data.items.length === 0 ? (
              <p className="muted">No live paid subscriptions.</p>
            ) : null}
            <h3>Recent RevenueCat events</h3>
            <table>
              <tbody>
                {s.data.recentEvents.map((e: Any) => (
                  <tr key={e.id}>
                    <td>
                      {e.type}
                      {e.known ? '' : ' (unknown type)'}
                    </td>
                    <td>
                      {e.userId ? <Link to={`/users/${e.userId}`}>user</Link> : 'no matching user'}
                    </td>
                    <td>{when(e.receivedAt)}</td>
                    <td>{e.processedAt ? 'processed' : 'not processed'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Load>
    </>
  );
}

const Pairs = ({ data }: { data: Record<string, number> }) =>
  Object.keys(data).length ? (
    <table>
      <tbody>
        {Object.entries(data).map(([k, v]) => (
          <tr key={k}>
            <td>{k}</td>
            <td>{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <p className="muted">None.</p>
  );

export function Ai() {
  const a = useAdmin('/ai');
  return (
    <>
      <h1>AI</h1>
      <Load q={a}>
        {() => (
          <>
            {!a.data.configured ? (
              <p className="error">OpenAI is not configured: AI features answer “unavailable”.</p>
            ) : null}
            <div className="cards">
              <Card label={`Operations, ${a.data.period}`} value={a.data.opsThisMonth} />
              <Card label="Users using AI this month" value={a.data.usersThisMonth} />
              <Card label="Users at the Free limit" value={a.data.atFreeLimit} />
              <Card label="Model" value={a.data.model ?? '—'} />
            </div>
            <h3>Capture jobs, last 7 days</h3>
            <Pairs data={a.data.captureJobs7d} />
            <h3>Errors, last 7 days</h3>
            <Pairs data={a.data.errors7d} />
          </>
        )}
      </Load>
    </>
  );
}

export function System() {
  const s = useAdmin('/system');
  return (
    <>
      <h1>System</h1>
      <Load q={s}>
        {() => (
          <>
            <div className="cards">
              <Card label="Environment" value={s.data.env} />
              <Card label="Database" value={s.data.database ? 'OK' : 'Down'} />
              <Card label="Redis" value={s.data.redis ? 'OK' : 'Down'} />
              <Card label="API uptime" value={`${Math.round(s.data.uptimeSec / 60)} min`} />
            </div>
            <h3>Queues</h3>
            <table>
              <thead>
                <tr>
                  <th>Queue</th>
                  <th>Waiting</th>
                  <th>Active</th>
                  <th>Delayed</th>
                  <th>Failed</th>
                  <th>Completed</th>
                </tr>
              </thead>
              <tbody>
                {s.data.queues.map((q: Any) => (
                  <tr key={q.name}>
                    <td>{q.name}</td>
                    {q.counts ? (
                      ['waiting', 'active', 'delayed', 'failed', 'completed'].map((k) => (
                        <td key={k}>{q.counts[k]}</td>
                      ))
                    ) : (
                      <td colSpan={5}>Data unavailable</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <h3>Integrations (configured or not; values are never shown)</h3>
            <table>
              <tbody>
                {Object.entries(s.data.integrations).map(([k, v]) => (
                  <tr key={k}>
                    <td>{k}</td>
                    <td>{v ? 'configured' : 'not configured'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Load>
    </>
  );
}

export function Security() {
  const s = useAdmin('/security');
  return (
    <>
      <h1>Security</h1>
      <Load q={s}>
        {() => (
          <>
            <div className="cards">
              <Card label="User failed sign-ins, 24 h" value={s.data.userFailedLogins24h} />
              <Card label="Refresh token reuse, 7 days" value={s.data.refreshTokenReuse7d} />
              <Card label="Suspended users" value={s.data.suspendedUsers} />
              <Card label="Admin failed sign-ins, 24 h" value={s.data.adminFailedLogins24h} />
            </div>
            <h3>Recent admin sign-ins</h3>
            <table>
              <tbody>
                {s.data.recentAdminSignIns.map((l: Any, i: number) => (
                  <tr key={i}>
                    <td>{l.ok ? 'OK' : 'Failed'}</td>
                    <td>{l.email ?? 'unknown email'}</td>
                    <td>{l.ip ?? '—'}</td>
                    <td>{when(l.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Load>
    </>
  );
}

// ---------- Owner only ----------

export function Admins({ me }: { me: Me }) {
  const qc = useQueryClient();
  const list = useAdmin('/admins');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<AdminRole>('support');
  const saved = () => qc.invalidateQueries({ queryKey: ['admin', '/admins'] });
  const invite = useMutation({
    mutationFn: () => adminApi('/admins', { method: 'POST', body: { email, name, role } }),
    onSuccess: () => {
      setEmail('');
      setName('');
      return saved();
    },
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: object }) =>
      adminApi(`/admins/${id}`, { method: 'PATCH', body: patch }),
    onSuccess: saved,
  });
  return (
    <>
      <h1>Admins</h1>
      <Load q={list}>
        {() => (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>State</th>
                <th>Last sign-in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {list.data.items.map((a: Any) => (
                <tr key={a.id}>
                  <td>{a.name}</td>
                  <td>{a.email}</td>
                  <td>
                    {a.id === me.id ? (
                      a.role
                    ) : (
                      <select
                        value={a.role}
                        onChange={(e) =>
                          update.mutate({ id: a.id, patch: { role: e.target.value } })
                        }
                      >
                        {ADMIN_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td>{a.disabled ? 'disabled' : a.setupComplete ? 'active' : 'setup pending'}</td>
                  <td>{when(a.lastLoginAt)}</td>
                  <td>
                    {a.id === me.id ? (
                      '(you)'
                    ) : (
                      <button
                        className="secondary"
                        onClick={() =>
                          update.mutate({ id: a.id, patch: { disabled: !a.disabled } })
                        }
                      >
                        {a.disabled ? 'Enable' : 'Disable'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Load>
      <Err error={update.error} />
      <h3>Invite an admin</h3>
      <p className="muted">
        They get a one-time setup link by email (password + authenticator app).
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          invite.mutate();
        }}
      >
        <input
          type="email"
          placeholder="Email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          placeholder="Name"
          required
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <select value={role} onChange={(e) => setRole(e.target.value as AdminRole)}>
          {ADMIN_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <button disabled={invite.isPending}>Send invite</button>
      </form>
      <Err error={invite.error} />
      {invite.isSuccess ? <p>Invite sent.</p> : null}
    </>
  );
}

export function Audit() {
  const [cursor, setCursor] = useState<string | null>(null);
  const log = useAdmin(`/audit-logs${cursor ? `?cursor=${cursor}` : ''}`);
  return (
    <>
      <h1>Audit log</h1>
      <p className="muted">Every admin call, newest first. Entries can’t be changed or deleted.</p>
      <Load q={log}>
        {() => (
          <>
            <table>
              <thead>
                <tr>
                  <th>When</th>
                  <th>Admin</th>
                  <th>Action</th>
                  <th>Result</th>
                  <th>Target</th>
                  <th>Reason</th>
                  <th>IP</th>
                </tr>
              </thead>
              <tbody>
                {log.data.items.map((r: Any) => (
                  <tr key={r.id}>
                    <td>{when(r.createdAt)}</td>
                    <td>{r.adminEmail ?? '—'}</td>
                    <td>{r.action}</td>
                    <td>{r.status}</td>
                    <td>{r.targetId ? `${r.targetType ?? ''} ${r.targetId}` : '—'}</td>
                    <td>{r.justification ?? ''}</td>
                    <td>{r.ip ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row">
              {cursor ? (
                <button className="secondary" onClick={() => setCursor(null)}>
                  Newest
                </button>
              ) : null}
              {log.data.nextCursor ? (
                <button className="secondary" onClick={() => setCursor(log.data.nextCursor)}>
                  Older
                </button>
              ) : null}
            </div>
          </>
        )}
      </Load>
    </>
  );
}
