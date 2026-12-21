import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import App from './App';

vi.mock('qrcode.react', () => ({ QRCodeCanvas: ({ value }: { value: string }) => <canvas aria-label={`QR code for ${value}`} /> }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function reply(body: unknown, status = 200) {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function setup(path: string, handler: (path: string, method: string) => Response | Promise<Response>) {
  const fetcher = vi.fn((input: string, init?: RequestInit) => Promise.resolve(handler(input, init?.method ?? 'GET')));
  vi.stubGlobal('fetch', fetcher);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></QueryClientProvider>);
  return fetcher;
}

describe('forms and My links', () => {
  it('validates a URL and shows a guest expiry after creation', async () => {
    const fetcher = setup('/', (path) => path === '/api/auth/me' ? reply({}, 401) : reply({ code: 'abc1234', url: 'https://example.com', expiresAt: 'tomorrow' }, 201));
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Shorten link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a valid http or https URL');
    await user.type(screen.getByLabelText('Your long URL'), 'https://example.com');
    await user.click(screen.getByRole('button', { name: 'Shorten link' }));
    expect(await screen.findByText('This guest link expires in 24 hours.')).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith('/api/links', expect.objectContaining({ credentials: 'same-origin' }));
  });

  it('validates registration and submits email and password', async () => {
    const fetcher = setup('/register', (path) => path === '/api/auth/me' ? reply({}, 401) : reply({ id: 'u1', email: 'a@example.com' }, 201));
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Create account' }));
    expect(screen.getByRole('alert')).toHaveTextContent('valid email');
    await user.type(screen.getByLabelText('Email address'), 'a@example.com');
    await user.type(screen.getByLabelText('Password'), 'short');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    expect(screen.getByRole('alert')).toHaveTextContent('at least 8 characters');
    await user.type(screen.getByLabelText('Password'), 'enough');
    await user.click(screen.getByRole('button', { name: 'Create account' }));
    await waitFor(() => expect(fetcher).toHaveBeenCalledWith('/api/auth/register', expect.objectContaining({ method: 'POST', credentials: 'same-origin' })));
  });

  it('shows login errors without storing a token', async () => {
    setup('/login', (path) => path === '/api/auth/me' ? reply({}, 401) : reply({ message: 'Invalid credentials' }, 401));
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email address'), 'a@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials');
  });

  it('protects the list route, then shows, copies and deletes a link', async () => {
    const link = { id: 'l1', code: 'abc1234', url: 'https://example.com', createdAt: '2026-12-21T12:00:00Z', expiresAt: null };
    const copy = vi.fn().mockResolvedValue(undefined);
    let deleted = false;
    const fetcher = setup('/links', (path, method) => {
      if (path === '/api/auth/me') return reply({ id: 'u1', email: 'a@example.com' });
      if (path === '/api/links' && method === 'GET') return reply(deleted ? [] : [link]);
      if (path === '/api/links/l1' && method === 'DELETE') { deleted = true; return reply(null, 204); }
      throw new Error(`Unexpected request ${path}`);
    });
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } });
    expect(await screen.findByText('https://example.com')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Copy http/ }));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    expect(copy).toHaveBeenCalledWith(`${window.location.origin}/r/abc1234`);
    await user.click(screen.getByRole('button', { name: /Delete http/ }));
    expect(await screen.findByText('No links yet')).toBeInTheDocument();
    expect(fetcher).toHaveBeenCalledWith('/api/links/l1', expect.objectContaining({ method: 'DELETE' }));
  });

  it('redirects guests away from My links', async () => {
    setup('/links', () => reply({}, 401));
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument();
  });

  it('shows the stats page with totals and an accessible 30-day chart', async () => {
    const days = Array.from({ length: 30 }, (_, index) => ({ date: `2026-12-${String(index + 1).padStart(2, '0')}`, clicks: index === 20 ? 3 : 0 }));
    const fetcher = setup('/links/l1/stats', (path) => {
      if (path === '/api/auth/me') return reply({ id: 'u1', email: 'a@example.com' });
      if (path === '/api/links/l1/stats') return reply({ totalClicks: 8, days });
      throw new Error(`Unexpected request ${path}`);
    });
    expect(await screen.findByRole('heading', { name: 'Link stats' })).toBeInTheDocument();
    expect(await screen.findByLabelText('8 total clicks')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Bar chart of clicks per day in UTC for the last 30 days/ })).toHaveAccessibleName(expect.stringContaining('2026-12-21: 3'));
    expect(fetcher).toHaveBeenCalledWith('/api/links/l1/stats', expect.objectContaining({ credentials: 'same-origin' }));
  });

  it('shows empty and error states on the stats page', async () => {
    setup('/links/l1/stats', (path) => path === '/api/auth/me' ? reply({ id: 'u1', email: 'a@example.com' }) : reply({ totalClicks: 0, days: [] }));
    expect(await screen.findByText('No clicks yet. Share your short link to see activity here.')).toBeInTheDocument();
    cleanup();
    setup('/links/l1/stats', (path) => path === '/api/auth/me' ? reply({ id: 'u1', email: 'a@example.com' }) : reply({ message: 'Unknown link' }, 404));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load stats for this link.');
  });
});
