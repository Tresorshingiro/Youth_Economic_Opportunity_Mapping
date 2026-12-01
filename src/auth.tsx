import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { setAuthExpiredHandler } from './lib/api';

export interface User {
  username: string;
  fullName: string;
}

type Status = 'loading' | 'in' | 'out';

interface AuthState {
  status: Status;
  user: User | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let live = true;
    fetch('/api/auth/session', { credentials: 'same-origin' })
      .then((r) => r.json())
      .then((d: { authenticated?: boolean; user?: User }) => {
        if (!live) return;
        setUser(d.authenticated ? (d.user ?? null) : null);
        setStatus(d.authenticated ? 'in' : 'out');
      })
      .catch(() => live && setStatus('out'));
    return () => {
      live = false;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const d = (await res.json().catch(() => ({}))) as { error?: string; user?: User };
    if (!res.ok) throw new Error(d.error || 'Sign-in failed. Please try again.');
    setUser(d.user ?? null);
    setStatus('in');
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
    setUser(null);
    setStatus('out');
  }, []);

  // Any data call that finds the session gone sends the user to sign-in, keeping their place.
  const here = `${location.pathname}${location.search}`;
  useEffect(() => {
    setAuthExpiredHandler(() => {
      setUser(null);
      setStatus('out');
      if (!here.startsWith('/login')) navigate(`/login?expired=1&next=${encodeURIComponent(here)}`, { replace: true });
    });
    return () => setAuthExpiredHandler(null);
  }, [navigate, here]);

  const value = useMemo(() => ({ status, user, login, logout }), [status, user, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}

/** Only same-site paths are accepted as a post-login destination. */
export function safeNext(next: string | null): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/youth';
  return next;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'loading') {
    return (
      <div className="grid h-full place-items-center" aria-busy="true">
        <div className="skeleton h-10 w-40" />
      </div>
    );
  }
  if (status === 'out') {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  return <>{children}</>;
}
