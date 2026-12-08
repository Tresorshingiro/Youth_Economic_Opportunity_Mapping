import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { setAuthExpiredHandler } from './lib/api';
import { clearSession, currentSession, signIn } from './lib/portal';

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

  // A token from earlier in this tab, while it is still good.
  useEffect(() => {
    const s = currentSession();
    setUser(s ? { username: s.username, fullName: s.fullName } : null);
    setStatus(s ? 'in' : 'out');
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const s = await signIn(username, password);
    setUser({ username: s.username, fullName: s.fullName });
    setStatus('in');
  }, []);

  const logout = useCallback(async () => {
    clearSession();
    setUser(null);
    setStatus('out');
  }, []);

  // Any data call that finds the session gone sends the user to sign-in, keeping their place.
  const here = `${location.pathname}${location.search}`;
  useEffect(() => {
    setAuthExpiredHandler(() => {
      clearSession();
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
