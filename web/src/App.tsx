import { useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { QRCodeCanvas } from 'qrcode.react';
import { createLink, deleteLink, getLinkStats, getMe, listLinks, login, logout, register, shortUrl, type CreatedLink, type ShortLink, type User } from './api';

function useSession() { return useQuery({ queryKey: ['me'], queryFn: getMe, retry: false }); }
function ErrorText({ message }: { message: string }) { return <p role="alert" className="mt-3 text-sm font-medium text-red-700">{message}</p>; }

function Header() {
  const session = useSession();
  const queryClient = useQueryClient();
  const signOut = useMutation({ mutationFn: logout, onSuccess: () => { queryClient.setQueryData(['me'], null); queryClient.removeQueries({ queryKey: ['links'] }); } });
  return <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 py-6">
    <Link to="/" className="text-2xl font-bold tracking-tight text-stone-900">snip<span className="text-orange-700">.</span></Link>
    <nav aria-label="Main navigation" className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 text-sm font-medium">
      <Link to="/" className="nav-link">Home</Link>
      {session.data ? <><Link to="/links" className="nav-link">My links</Link><button type="button" className="nav-link" onClick={() => signOut.mutate()} disabled={signOut.isPending}>Sign out</button></> : <><Link to="/login" className="nav-link">Log in</Link><Link to="/register" className="button button-small">Create account</Link></>}
    </nav>{signOut.isError && <ErrorText message="Could not sign out. Please try again." />}
  </header>;
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(value); setCopied(true); setError(false); window.setTimeout(() => setCopied(false), 2000); }
    catch { setError(true); }
  }
  return <span className="inline-flex flex-col items-start"><button type="button" className="button button-small" onClick={copy} aria-label={copied ? 'Copied' : `Copy ${value}`}>{copied ? 'Copied' : 'Copy link'}</button>{error && <span role="alert" className="mt-1 text-sm text-red-700">Could not copy. Select the link instead.</span>}</span>;
}

function LinkQrCode({ code }: { code: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  function download() {
    if (!canvas.current) return;
    const anchor = document.createElement('a');
    anchor.href = canvas.current.toDataURL('image/png');
    anchor.download = `snip-${code}.png`;
    anchor.click();
  }
  return <div className="flex flex-col items-start gap-2"><QRCodeCanvas ref={canvas} value={shortUrl(code)} size={128} marginSize={2} title={`QR code for ${shortUrl(code)}`} /><button type="button" className="button-secondary" onClick={download} aria-label={`Download PNG QR code for ${shortUrl(code)}`}>Download PNG</button></div>;
}

function Home() {
  const session = useSession();
  const queryClient = useQueryClient();
  const [url, setUrl] = useState('');
  const [validation, setValidation] = useState('');
  const [created, setCreated] = useState<CreatedLink | null>(null);
  const create = useMutation({ mutationFn: createLink, onSuccess: (link) => { setCreated(link); setUrl(''); queryClient.invalidateQueries({ queryKey: ['links'] }); } });
  function submit(event: FormEvent) {
    event.preventDefault();
    try { const parsed = new URL(url); if (!['http:', 'https:'].includes(parsed.protocol) || url.length > 2048) throw new Error(); setValidation(''); setCreated(null); create.mutate(url); }
    catch { setValidation('Enter a valid http or https URL (up to 2048 characters).'); }
  }
  return <main className="mx-auto grid min-h-[70vh] max-w-5xl items-center gap-10 py-10 md:grid-cols-[1.2fr_0.8fr] md:py-20">
    <section><p className="eyebrow">THE SIMPLE LINK SHORTENER</p><h1 className="mt-5 max-w-xl text-5xl font-bold leading-[1.08] tracking-tight text-stone-900 sm:text-6xl">Long link?<br /><span className="text-orange-700">Make it small.</span></h1><p className="mt-6 max-w-lg text-lg leading-relaxed text-stone-700">Create a clean link in seconds. Share it anywhere.</p>
      <form onSubmit={submit} noValidate className="mt-10 max-w-xl"><label htmlFor="url" className="label">Your long URL</label><div className="flex flex-col gap-3 sm:flex-row"><input id="url" type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/your-long-link" className="input flex-1" aria-invalid={!!validation} aria-describedby={validation ? 'url-error' : undefined} /><button className="button" disabled={create.isPending}>{create.isPending ? 'Shortening…' : 'Shorten link'}</button></div>{validation && <div id="url-error"><ErrorText message={validation} /></div>}{create.isError && <ErrorText message={create.error.message} />}</form>
      <p className="mt-4 text-sm text-stone-600">No account needed. {session.data ? 'Your links are saved to your account.' : 'Guest links expire in 24 hours.'}</p>
      {created && <div className="mt-8 rounded-2xl border border-orange-200 bg-orange-50 p-5" role="status"><p className="font-semibold text-stone-900">Your short link is ready</p><div className="mt-3 flex flex-wrap items-start gap-5"><div><div className="flex flex-wrap items-center gap-3"><a href={shortUrl(created.code)} className="break-all font-medium text-orange-800 underline">{shortUrl(created.code)}</a><CopyButton value={shortUrl(created.code)} /></div>{created.expiresAt && <p className="mt-3 text-sm text-stone-700">This guest link expires in 24 hours.</p>}</div><LinkQrCode code={created.code} /></div></div>}
    </section>
    <aside className="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm sm:p-10"><div className="mb-8 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-100 text-3xl text-orange-700" aria-hidden="true">↗</div><h2 className="text-2xl font-semibold tracking-tight">Keep the links that matter.</h2><p className="mt-3 leading-relaxed text-stone-700">Create an account to keep your links in one place. Come back, copy them, or remove them whenever you need.</p><Link to={session.data ? '/links' : '/register'} className="mt-6 inline-block font-semibold text-orange-800 underline">{session.data ? 'See my links' : 'Create a free account'}</Link></aside>
  </main>;
}

function AuthPage({ mode }: { mode: 'register' | 'login' }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [validation, setValidation] = useState('');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = useSession();
  const mutation = useMutation({ mutationFn: () => mode === 'register' ? register(email, password) : login(email, password), onSuccess: (user: User) => { queryClient.setQueryData(['me'], user); navigate('/links'); } });
  if (session.isPending) return <main className="page-center" role="status">Checking your session…</main>;
  if (session.data) return <Navigate to="/links" replace />;
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setValidation('Enter a valid email address.'); return; }
    if (mode === 'register' && password.length < 8) { setValidation('Password must be at least 8 characters.'); return; }
    if (!password) { setValidation('Enter your password.'); return; }
    setValidation(''); mutation.mutate();
  }
  return <main className="page-center"><div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-7 shadow-sm sm:p-10"><p className="eyebrow">{mode === 'register' ? 'SAVE YOUR LINKS' : 'WELCOME BACK'}</p><h1 className="mt-3 text-3xl font-bold tracking-tight">{mode === 'register' ? 'Create account' : 'Log in'}</h1><p className="mt-2 text-stone-700">{mode === 'register' ? 'Keep your links ready whenever you need them.' : 'Pick up where you left off.'}</p>
    <form onSubmit={submit} noValidate className="mt-8 space-y-5"><div><label className="label" htmlFor="email">Email address</label><input className="input w-full" id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></div><div><label className="label" htmlFor="password">Password</label><input className="input w-full" id="password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} aria-describedby={mode === 'register' ? 'password-hint' : undefined} />{mode === 'register' && <p id="password-hint" className="mt-2 text-sm text-stone-600">At least 8 characters.</p>}</div>{validation && <ErrorText message={validation} />}{mutation.isError && <ErrorText message={mutation.error.message} />}<button className="button w-full" disabled={mutation.isPending}>{mutation.isPending ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Log in'}</button></form>
    <p className="mt-6 text-center text-sm text-stone-700">{mode === 'register' ? 'Already have an account?' : 'New to snip?'} <Link className="font-semibold text-orange-800 underline" to={mode === 'register' ? '/login' : '/register'}>{mode === 'register' ? 'Log in' : 'Create account'}</Link></p></div></main>;
}

function LinkRow({ link }: { link: ShortLink }) {
  const queryClient = useQueryClient();
  const remove = useMutation({ mutationFn: () => deleteLink(link.id), onSuccess: () => queryClient.invalidateQueries({ queryKey: ['links'] }) });
  return <li className="flex flex-col gap-4 border-b border-stone-200 py-5 last:border-0 sm:flex-row sm:items-center sm:justify-between"><div className="min-w-0"><a className="break-all font-semibold text-orange-800 underline" href={shortUrl(link.code)}>{shortUrl(link.code)}</a><p className="mt-1 break-all text-sm text-stone-700">{link.url}</p><p className="mt-1 text-xs text-stone-600">Created {new Date(link.createdAt).toLocaleDateString()} · {link.expiresAt ? 'Expires in 24 hours' : 'Never expires'}</p><Link to={`/links/${link.id}/stats`} className="mt-2 inline-block font-semibold text-orange-800 underline">View stats</Link></div><div className="flex shrink-0 flex-wrap items-start gap-2"><LinkQrCode code={link.code} /><CopyButton value={shortUrl(link.code)} /><button type="button" className="button-secondary" aria-label={`Delete ${shortUrl(link.code)}`} onClick={() => remove.mutate()} disabled={remove.isPending}>{remove.isPending ? 'Deleting…' : 'Delete'}</button></div>{remove.isError && <ErrorText message={remove.error.message} />}</li>;
}

function StatsPage() {
  const { id = '' } = useParams();
  const session = useSession();
  const stats = useQuery({ queryKey: ['stats', id], queryFn: () => getLinkStats(id), enabled: !!session.data && !!id, retry: false });
  if (session.isPending) return <main className="page-center" role="status">Checking your session…</main>;
  if (session.isError) return <main className="page-center"><ErrorText message="Could not check your session. Refresh to try again." /></main>;
  if (!session.data) return <Navigate to="/login" replace />;
  return <main className="mx-auto w-full max-w-5xl py-12 sm:py-20"><Link to="/links" className="font-semibold text-orange-800 underline">← My links</Link><h1 className="mt-6 text-4xl font-bold tracking-tight">Link stats</h1>{stats.isPending ? <p className="mt-10" role="status">Loading stats…</p> : stats.isError ? <div className="mt-10"><ErrorText message="Could not load stats for this link." /><button className="button-secondary mt-3" onClick={() => stats.refetch()}>Try again</button></div> : <section className="mt-10 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8"><p className="text-sm font-medium text-stone-700">Total clicks</p><p className="mt-1 text-5xl font-bold" aria-label={`${stats.data.totalClicks} total clicks`}>{stats.data.totalClicks}</p><h2 className="mt-10 text-xl font-semibold">Clicks per day, last 30 days (UTC)</h2>{stats.data.totalClicks === 0 && <p className="mt-2 text-stone-700">No clicks yet. Share your short link to see activity here.</p>}<div className="mt-6 h-72" role="img" aria-label={`Bar chart of clicks per day in UTC for the last 30 days. ${stats.data.days.map((day) => `${day.date}: ${day.clicks}`).join(', ')}`}><ResponsiveContainer width="100%" height="100%"><BarChart data={stats.data.days} accessibilityLayer><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" tickFormatter={(date: string) => date.slice(5)} interval="preserveStartEnd" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="clicks" name="Clicks" fill="#9a3412" /></BarChart></ResponsiveContainer></div></section>}</main>;
}

function MyLinks() {
  const session = useSession();
  const links = useQuery({ queryKey: ['links'], queryFn: listLinks, enabled: !!session.data, retry: false });
  if (session.isPending) return <main className="page-center" role="status">Checking your session…</main>;
  if (session.isError) return <main className="page-center"><ErrorText message="Could not check your session. Refresh to try again." /></main>;
  if (!session.data) return <Navigate to="/login" replace />;
  return <main className="mx-auto w-full max-w-5xl py-12 sm:py-20"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">YOUR SPACE</p><h1 className="mt-2 text-4xl font-bold tracking-tight">My links</h1><p className="mt-3 text-stone-700">Everything you have shortened, all in one place.</p></div><Link to="/" className="button">Shorten a link</Link></div><section className="mt-10 rounded-3xl border border-stone-200 bg-white px-5 py-2 shadow-sm sm:px-8" aria-label="Saved links">{links.isPending ? <p className="py-10 text-stone-700" role="status">Loading your links…</p> : links.isError ? <div className="py-10"><ErrorText message="Could not load your links." /><button className="button-secondary mt-3" onClick={() => links.refetch()}>Try again</button></div> : links.data.length === 0 ? <div className="py-12 text-center"><h2 className="text-xl font-semibold">No links yet</h2><p className="mt-2 text-stone-700">Shorten your first URL to see it here.</p><Link to="/" className="mt-5 inline-block font-semibold text-orange-800 underline">Shorten a link</Link></div> : <ul>{links.data.map((link) => <LinkRow key={link.id} link={link} />)}</ul>}</section></main>;
}

export default function App() {
  return <div className="flex min-h-screen flex-col bg-stone-50 px-5 text-stone-900 sm:px-8"><Header /><Routes><Route path="/" element={<Home />} /><Route path="/register" element={<AuthPage mode="register" />} /><Route path="/login" element={<AuthPage mode="login" />} /><Route path="/links" element={<MyLinks />} /><Route path="/links/:id/stats" element={<StatsPage />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes><footer className="mx-auto mt-auto w-full max-w-5xl border-t border-stone-200 py-5 text-sm text-stone-600">Small links, simply made.</footer></div>;
}
