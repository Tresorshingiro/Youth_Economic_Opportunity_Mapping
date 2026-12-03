import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider } from './auth';
import { ThemeProvider } from './theme';
import { AppRoutes, ScrollToTop } from './App';

// The map pages pull in @arcgis/core; the shell is what is under test here.
vi.mock('./pages/YouthPage', () => ({ default: () => <div>Youth page body</div> }));
vi.mock('./pages/EconomyPage', () => ({ default: () => <div>Economy page body</div> }));

function LocationProbe() {
  const l = useLocation();
  return <output data-testid="location">{l.pathname + l.search}</output>;
}

function session(authenticated: boolean) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      new Response(JSON.stringify(authenticated ? { authenticated, user: { username: 'jdoe', fullName: 'Jane Doe' } } : { authenticated }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
}

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <AppRoutes />
          <LocationProbe />
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('App shell', () => {
  it('sends a signed-out visitor to sign-in, remembering the page', async () => {
    session(false);
    renderAt('/economy');
    expect(await screen.findByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/login?next=%2Feconomy');
  });

  it('shows the Ministry header, both tabs and the user when signed in', async () => {
    session(true);
    renderAt('/youth');
    expect(await screen.findByText('Youth page body')).toBeInTheDocument();
    expect(screen.getByText('Ministry of Youth and Arts')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Youth Demographics' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Economic Opportunity' })).toBeInTheDocument();
    expect(screen.getByText('Jane Doe')).toBeInTheDocument();
  });

  it('leaves the other page unfiltered when switching tabs', async () => {
    session(true);
    renderAt('/youth?district=12');
    await userEvent.click(await screen.findByRole('link', { name: 'Economic Opportunity' }));
    expect(await screen.findByText('Economy page body')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/economy$/);
  });

  it('redirects the root to the youth page', async () => {
    session(true);
    renderAt('/');
    expect(await screen.findByText('Youth page body')).toBeInTheDocument();
  });
});

describe('ScrollToTop', () => {
  function Nav() {
    const go = useNavigate();
    return (
      <>
        <button onClick={() => go('/economy')}>page</button>
        <button onClick={() => go('/economy?district=52')}>filter</button>
        <button onClick={() => go(-1)}>back</button>
      </>
    );
  }

  it('opens a new page at its top, but keeps the scroll for a filter change and for Back', async () => {
    const scroll = vi.fn();
    vi.stubGlobal('scrollTo', scroll);
    render(<MemoryRouter initialEntries={['/youth']}><ScrollToTop /><Nav /></MemoryRouter>);
    scroll.mockClear();
    await userEvent.click(screen.getByText('page'));
    expect(scroll).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByText('filter'));
    await userEvent.click(screen.getByText('back'));
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});
