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

/** The portal: a token for any sign-in, and the user's name. */
const portalOk = () => vi.fn(async (url: string) =>
  String(url).endsWith('/sharing/rest/generateToken')
    ? respond(200, { token: 'tok', expires: Date.now() + 3_600_000, ssl: true })
    : respond(200, { username: 'jdoe', fullName: 'Jane Doe' }));

describe('LoginPage', () => {
  it('shows the reason the portal gives when sign-in fails', async () => {
    // The portal answers 200 with an error body, its lockout notice in `details`.
    const f = vi.fn(async () => respond(200, { error: { code: 400, message: 'Unable to generate token.', details: ['Too many invalid logins. Please try again later.'] } }));
    vi.stubGlobal('fetch', f);
    renderAt('/login');
    await userEvent.type(await screen.findByLabelText(/username/i), 'jdoe');
    await userEvent.type(screen.getByLabelText(/password/i), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many invalid logins. Please try again later.');
  });

  it('explains an expired session', async () => {
    renderAt('/login?expired=1');
    expect(await screen.findByText(/your session expired/i)).toBeInTheDocument();
  });

  it('goes to the requested page after signing in', async () => {
    vi.stubGlobal('fetch', portalOk());

    renderAt('/login?next=%2Feconomy');
    await userEvent.type(await screen.findByLabelText(/username/i), 'jdoe');
    await userEvent.type(screen.getByLabelText(/password/i), 'pw');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Economy page')).toBeInTheDocument();
    // The token is asked of the portal for this site, and kept for the tab only.
    const [url, init] = (fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe('https://gh.space.gov.rw/portal/sharing/rest/generateToken');
    const body = new URLSearchParams(String(init.body));
    expect(body.get('client')).toBe('referer');
    expect(body.get('referer')).toBe(window.location.origin);
    expect(JSON.parse(window.sessionStorage.getItem('yeom:session')!)).toMatchObject({ token: 'tok', fullName: 'Jane Doe' });
  });

  it('ignores an off-site next parameter', async () => {
    vi.stubGlobal('fetch', portalOk());

    renderAt('/login?next=%2F%2Fevil.example');
    await userEvent.type(await screen.findByLabelText(/username/i), 'jdoe');
    await userEvent.type(screen.getByLabelText(/password/i), 'pw');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText('Youth page')).toBeInTheDocument();
  });
});
