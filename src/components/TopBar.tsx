import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ChevronDown, LogOut } from 'lucide-react';
import { useAuth } from '../auth';
import { ThemeToggle } from '../theme';
import coat from '../assets/coat-of-arms.png';

const TABS = [
  { to: '/youth', label: 'Youth Demographics' },
  { to: '/economy', label: 'Economic Opportunity' },
];

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

export default function TopBar() {
  const { user, logout } = useAuth();
  const { search } = useLocation();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  // Carry only the district selection across tabs, nothing page-specific.
  const district = new URLSearchParams(search).get('district');
  const carry = district ? `?district=${encodeURIComponent(district)}` : '';
  const name = user?.fullName || user?.username || '';

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-card/90 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      {/* Phones: title, theme and account on one row, the page tabs full width below. From md up: one row. */}
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 sm:px-4 md:h-16 md:flex-nowrap md:gap-4 md:py-0 lg:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3 md:flex-none">
          <img src={coat} alt="" className="h-8 w-8 shrink-0 object-contain sm:h-9 sm:w-9" />
          <div className="min-w-0 leading-tight">
            <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-muted sm:text-[11px]">Ministry of Youth and Arts</p>
            <p className="truncate text-[13.5px] font-semibold tracking-tight text-ink sm:text-[15px]">Youth Economic Opportunity Mapping</p>
          </div>
        </div>

        <nav aria-label="Pages" className="order-last flex w-full items-center gap-1 rounded-full border border-line bg-surface p-1 md:order-none md:ml-auto md:w-auto">
          {TABS.map((t) => (
            <NavLink key={t.to} to={`${t.to}${carry}`}
              className={({ isActive }) =>
                `flex-1 whitespace-nowrap rounded-full px-3 py-1.5 text-center text-sm font-medium transition md:flex-none md:px-4 ${
                  isActive ? 'bg-accent text-on-accent shadow-sm' : 'text-ink2 hover:bg-card hover:text-ink'
                }`
              }>
              {t.label}
            </NavLink>
          ))}
        </nav>

        <ThemeToggle className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-line text-ink2 transition hover:bg-surface hover:text-ink" />

        {name && (
          <div ref={menuRef} className="relative shrink-0">
            <button type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}
              className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 text-sm text-ink2 transition hover:bg-surface hover:text-ink">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-strong">{initials(name)}</span>
              <span className="hidden max-w-[160px] truncate md:inline">{name}</span>
              <ChevronDown size={14} aria-hidden />
            </button>
            {open && (
              <div role="menu" className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-xl border border-line bg-card py-1 shadow-card">
                <p className="truncate px-3 py-2 text-xs text-muted">Signed in as {user?.username}</p>
                <button role="menuitem" type="button" onClick={() => void logout()}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-ink2 hover:bg-surface hover:text-ink">
                  <LogOut size={14} aria-hidden /> Sign out
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
