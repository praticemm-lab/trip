function resolveApiBase(): string {
  const configured = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
  if (!configured || /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i.test(configured)) {
    return '/api/v1';
  }
  return configured;
}

const API_BASE = resolveApiBase();

const TOKEN_STORAGE_KEY = 'raahi_access_token';
const CHALLENGE_STORAGE_KEY = 'raahi_challenge_token';
const SETUP_STORAGE_KEY = 'raahi_setup_token';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
  else localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export function getChallengeToken(): string | null {
  return sessionStorage.getItem(CHALLENGE_STORAGE_KEY);
}

export function setChallengeToken(token: string | null): void {
  if (token) sessionStorage.setItem(CHALLENGE_STORAGE_KEY, token);
  else sessionStorage.removeItem(CHALLENGE_STORAGE_KEY);
}

export function getSetupToken(): string | null {
  return sessionStorage.getItem(SETUP_STORAGE_KEY);
}

export function setSetupToken(token: string | null): void {
  if (token) sessionStorage.setItem(SETUP_STORAGE_KEY, token);
  else sessionStorage.removeItem(SETUP_STORAGE_KEY);
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  useAuth = true
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (useAuth) {
    const token = getStoredToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: options.credentials ?? 'same-origin',
      headers,
    });
  } catch {
    throw new ApiError(0, 'Unable to reach the RAAHI server. Please refresh the page and try again.');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let data: Record<string, unknown> | null = null;
  const text = await response.text();
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { detail: text };
    }
  }

  if (response.headers.get('X-Gmp-Quota-Exceeded') === '1') {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }

  if (!response.ok) {
    const errObj = data && typeof data.error === 'object' ? (data.error as { status?: unknown }) : null;
    if (response.status === 429 && errObj?.status === 'RESOURCE_EXHAUSTED') {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
    const message =
      (data && typeof data.detail === 'string' && data.detail) ||
      (data && typeof data.message === 'string' && data.message) ||
      `Request failed (${response.status})`;
    const isSessionError =
      response.headers.get('X-Session-Invalid') === '1' ||
      path.startsWith('/auth/me') ||
      path.startsWith('/auth/ping');
    if (response.status === 401 && useAuth && getStoredToken() && isSessionError) {
      window.dispatchEvent(new CustomEvent('raahi:unauthorized', { detail: message }));
    }
    throw new ApiError(response.status, message);
  }

  return data as T;
}
