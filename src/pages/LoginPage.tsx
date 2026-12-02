import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, Lock } from 'lucide-react';
import { safeNext, useAuth } from '../auth';
import { ThemeToggle } from '../theme';
import coat from '../assets/coat-of-arms.png';

export default function LoginPage() {
  const { status, login } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const next = safeNext(params.get('next'));
  const expired = params.get('expired') === '1';

  if (status === 'in' && !busy) return <Navigate to={next} replace />;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(username.trim(), password);
      navigate(next, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed. Please try again.');
      setBusy(false);
    }
  }

  return (
    <div className="relative grid min-h-full place-items-center overflow-hidden bg-surface px-4 py-10 sm:py-12">
      {/* Soft cobalt glow behind the card */}
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-accent opacity-[0.07] blur-3xl" />
      <ThemeToggle className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-lg border border-line bg-card text-ink2 hover:text-ink" />

      <main className="relative w-full max-w-[400px]">
        <div className="mb-6 flex flex-col sm:mb-8 items-center text-center">
          <img src={coat} alt="Coat of arms of the Republic of Rwanda" className="h-16 w-16 object-contain sm:h-20 sm:w-20" />
          <p className="mt-4 text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">Ministry of Youth and Arts</p>
          <h1 className="mt-1 text-xl font-semibold sm:text-2xl tracking-tight text-ink">Youth Economic Opportunity Mapping</h1>
        </div>

        <form onSubmit={onSubmit} className="rounded-2xl border border-line bg-card p-5 shadow-card sm:p-7" noValidate>
          <h2 className="text-base font-semibold text-ink">Sign in</h2>
          <p className="mt-1 text-sm text-muted">Use your portal account.</p>

          {expired && !error && (
            <p className="mt-4 rounded-lg bg-accent-soft px-3 py-2 text-sm text-accent-strong">Your session expired. Please sign in again.</p>
          )}
          {error && (
            <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
              {error}
            </p>
          )}

          <label htmlFor="username" className="mt-5 block text-sm font-medium text-ink2">Username</label>
          <input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required
            className="mt-1.5 block w-full rounded-lg border border-line bg-card px-3 py-2.5 text-base text-ink outline-none sm:text-sm transition focus:border-accent focus:ring-4 focus:ring-accent/15" />

          <label htmlFor="password" className="mt-4 block text-sm font-medium text-ink2">Password</label>
          <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required
            className="mt-1.5 block w-full rounded-lg border border-line bg-card px-3 py-2.5 text-base text-ink outline-none sm:text-sm transition focus:border-accent focus:ring-4 focus:ring-accent/15" />

          <button type="submit" disabled={busy || !username || !password}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-on-accent shadow-sm transition hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : null}
            {busy ? 'Signing in…' : 'Sign in'}
          </button>

          <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted">
            <Lock size={13} className="mt-0.5 shrink-0" aria-hidden />
            Your password goes only to the portal. This app keeps the resulting session on its server and never stores your password.
          </p>
        </form>
      </main>
    </div>
  );
}
