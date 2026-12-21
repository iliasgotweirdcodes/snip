export type User = { id: string; email: string };
export type ShortLink = { id: string; code: string; url: string; createdAt: string; expiresAt: string | null };
export type CreatedLink = { code: string; url: string; expiresAt: string | null };
export type LinkStats = { totalClicks: number; days: { date: string; clicks: number }[] };
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...init?.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string | string[] } | null;
    const message = Array.isArray(body?.message) ? body.message.join('. ') : body?.message;
    throw new ApiError(message || `Request failed (${response.status})`, response.status);
  }
  return response.status === 204 ? undefined as T : await response.json() as T;
}
export async function getMe(): Promise<User | null> {
  try { return await api<User>('/api/auth/me'); }
  catch (error) { if (error instanceof ApiError && error.status === 401) return null; throw error; }
}
export const register = (email: string, password: string) => api<User>('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) });
export const login = (email: string, password: string) => api<User>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
export const logout = () => api<void>('/api/auth/logout', { method: 'POST' });
export const createLink = (url: string) => api<CreatedLink>('/api/links', { method: 'POST', body: JSON.stringify({ url }) });
export const listLinks = () => api<ShortLink[]>('/api/links');
export const getLinkStats = (id: string) => api<LinkStats>(`/api/links/${encodeURIComponent(id)}/stats`);
export const deleteLink = (id: string) => api<void>(`/api/links/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const shortUrl = (code: string) => `${window.location.origin}/r/${code}`;
