import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../auth';
import { ThemeProvider } from '../theme';
import LoginPage from './LoginPage';

function respond(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function renderAt(path: string) {
  return render(
    <ThemeProvider>
      <MemoryRouter initialEntries={[path]}>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/youth" element={<div>Youth page</div>} />
            <Route path="/economy" element={<div>Economy page</div>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>
    </ThemeProvider>,
  );
}

afterEach(() => vi.unstubAllGlobals());

describe('LoginPage', () => {
  it('shows the server error text when sign-in fails', async () => {
    const f = vi.fn(async (url: string) =>
      String(url).includes('/api/auth/session')
        ? respond(200, { authenticated: false })
        : respond(401, { error: 'Too many invalid logins. Please try again later.' }),
    );
    vi.stubGlobal('fetch', f);
    renderAt('/login');
    await userEvent.type(await screen.findByLabelText(/username/i), 'jdoe');
    await userEvent.type(screen.getByLabelText(/password/i), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many invalid logins. Please try again later.');
  });

  it('explains an expired session', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => respond(200, { authenticated: false })));
    renderAt('/login?expired=1');
    expect(await screen.findByText(/your session expired/i)).toBeInTheDocument();
  });

  it('goes to the requested page after signing in', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).includes('/api/auth/session')
          ? respond(200, { authenticated: false })
          : respond(200, { authenticated: true, user: { username: 'jdoe', fullName: 'Jane Doe' } }),
      ),
    );
    renderAt('/login?next=%2Feconomy');
    await userEvent.type(await screen.findByLabelText(/username/i), 'jdoe');
    await userEvent.type(screen.getByLabelText(/password/i), 'pw');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Economy page')).toBeInTheDocument();
  });

  it('ignores an off-site next parameter', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        String(url).includes('/api/auth/session')
          ? respond(200, { authenticated: false })
          : respond(200, { authenticated: true, user: { username: 'jdoe', fullName: 'Jane Doe' } }),
      ),
    );
    renderAt('/login?next=%2F%2Fevil.example');
    await userEvent.type(await screen.findByLabelText(/username/i), 'jdoe');
    await userEvent.type(screen.getByLabelText(/password/i), 'pw');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Youth page')).toBeInTheDocument();
  });
});
