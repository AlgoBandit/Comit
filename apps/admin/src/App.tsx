import { type AdminPermission, type AdminRole, can } from '@commit/core';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, type ReactNode, useState } from 'react';
import { AdminApiError, adminApi, setCsrf } from './api';
import { go, usePath } from './router';
import * as P from './pages';

export interface Me {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  csrfToken: string;
}

const NAV: [path: string, label: string, perm: AdminPermission][] = [
  ['/', 'Dashboard', 'metrics:read'],
  ['/users', 'Users', 'users:read'],
  ['/support', 'Support', 'support:read'],
  ['/subscriptions', 'Subscriptions', 'billing:read'],
  ['/ai', 'AI', 'metrics:read'],
  ['/system', 'System', 'metrics:read'],
  ['/security', 'Security', 'security:read'],
  ['/admins', 'Admins', 'admins:manage'],
  ['/audit', 'Audit log', 'audit:read'],
];

export function Link({
  to,
  children,
  className,
}: {
  to: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <a
      href={to}
      className={className}
      onClick={(e) => {
        e.preventDefault();
        go(to);
      }}
    >
      {children}
    </a>
  );
}

export function App() {
  const path = usePath();
  const qc = useQueryClient();
  const me = useQuery({
    queryKey: ['me'],
    enabled: path !== '/setup',
    queryFn: async () => {
      try {
        const m = await adminApi<Me>('/auth/me');
        setCsrf(m.csrfToken);
        return m;
      } catch (e) {
        if (e instanceof AdminApiError && e.status === 401) return null;
        throw e;
      }
    },
  });

  if (path === '/setup') return <P.Setup />;
  if (me.isPending) return <p className="center">Loading…</p>;
  if (me.isError) return <p className="center error">{me.error.message}</p>;
  if (!me.data) return <Login onDone={(m) => qc.setQueryData(['me'], m)} />;

  const admin = me.data;
  const allowed = NAV.filter(([, , p]) => can(admin.role, p));
  const page = (() => {
    const [, a, b] = path.split('/');
    if (path === '/') return <P.Dashboard />;
    if (a === 'users' && b) return <P.UserDetail id={b} role={admin.role} />;
    if (a === 'users') return <P.Users />;
    if (a === 'support' && b) return <P.TicketPage id={b} me={admin} />;
    if (a === 'support') return <P.SupportQueue />;
    if (a === 'subscriptions') return <P.Subscriptions />;
    if (a === 'ai') return <P.Ai />;
    if (a === 'system') return <P.System />;
    if (a === 'security') return <P.Security />;
    if (a === 'admins') return <P.Admins me={admin} />;
    if (a === 'audit') return <P.Audit />;
    return <p>Page not found.</p>;
  })();

  return (
    <div className="shell">
      <nav>
        <strong>COMMIT Admin</strong>
        {allowed.map(([to, label]) => (
          <Link
            key={to}
            to={to}
            className={(to === '/' ? path === '/' : path.startsWith(to)) ? 'on' : ''}
          >
            {label}
          </Link>
        ))}
        <div className="who">
          {admin.name} · {admin.role}
          <br />
          <button
            className="secondary"
            onClick={async () => {
              await adminApi('/auth/logout', { method: 'POST' }).catch(() => undefined);
              setCsrf(null);
              qc.clear();
              qc.setQueryData(['me'], null);
            }}
          >
            Sign out
          </button>
        </div>
      </nav>
      <main>{page}</main>
    </div>
  );
}

function Login({ onDone }: { onDone: (m: Me) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const m = await adminApi<Me>('/auth/login', {
        method: 'POST',
        body: { email, password, code },
      });
      setCsrf(m.csrfToken);
      onDone(m);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="center">
      <h1>COMMIT Admin</h1>
      <form className="stack" onSubmit={submit}>
        <label>
          Email
          <br />
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Password
          <br />
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label>
          Authenticator code
          <br />
          <input
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            required
            value={code}
            onChange={(e) => setCode(e.target.value.trim())}
          />
        </label>
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <button disabled={busy}>Sign in</button>
      </form>
    </div>
  );
}
