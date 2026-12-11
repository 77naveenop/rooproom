const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export function getCartSession(): string {
  let token = localStorage.getItem('rooproom_cart_session');
  if (!token) {
    token = `sess-${crypto.randomUUID()}`;
    localStorage.setItem('rooproom_cart_session', token);
  }
  return token;
}

export function getAccessToken(): string | null {
  return localStorage.getItem('rooproom_access_token');
}

export function setTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem('rooproom_access_token', accessToken);
  localStorage.setItem('rooproom_refresh_token', refreshToken);
}

export function clearTokens() {
  localStorage.removeItem('rooproom_access_token');
  localStorage.removeItem('rooproom_refresh_token');
  try {
    sessionStorage.removeItem('rooproom_user_cache');
  } catch {
    // ignore storage errors
  }
}

let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessTokenSingleFlight(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const refreshToken = localStorage.getItem('rooproom_refresh_token');
    if (!refreshToken) return null;
    try {
      const rRes = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!rRes.ok) {
        clearTokens();
        window.dispatchEvent(new Event('rooproom:auth-expired'));
        return null;
      }
      const rData = await rRes.json();
      setTokens(rData.accessToken, rData.refreshToken);
      return rData.accessToken as string;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

export function captureRefFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const ref = params.get('ref');
  if (ref && ref.trim().length >= 2) {
    const cleanRef = ref.trim().toUpperCase();
    localStorage.setItem('rooproom_ref_code', cleanRef);
    localStorage.setItem('rooproom_ref_at', String(Date.now()));
    let visitorId = localStorage.getItem('rooproom_visitor_id');
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      localStorage.setItem('rooproom_visitor_id', visitorId);
    }
    fetch(`${API_BASE}/affiliates/track-click`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refCode: cleanRef,
        visitorId,
        referer: document.referrer || undefined,
      }),
    }).catch(() => {});
  }
}

export function getActiveAffiliateCode(): string | undefined {
  const code = localStorage.getItem('rooproom_ref_code');
  const at = Number(localStorage.getItem('rooproom_ref_at') || 0);
  if (!code || !at) return undefined;
  // 14-day default client persistence window
  if (Date.now() - at > 14 * 86400 * 1000) {
    localStorage.removeItem('rooproom_ref_code');
    localStorage.removeItem('rooproom_ref_at');
    return undefined;
  }
  return code;
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { isFormData?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'x-cart-session': getCartSession(),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!options.isFormData && !(options.body instanceof FormData)) {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  }

  const token = getAccessToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && localStorage.getItem('rooproom_refresh_token')) {
    const newAccessToken = await refreshAccessTokenSingleFlight();
    if (newAccessToken) {
      headers['Authorization'] = `Bearer ${newAccessToken}`;
      const retry = await fetch(`${API_BASE}${path}`, { ...options, headers });
      if (!retry.ok) {
        const errBody = await retry.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `Request failed (${retry.status})`);
      }
      const retryCt = retry.headers.get('content-type') || '';
      return retryCt.includes('application/json') ? retry.json() : (retry.text() as unknown as T);
    }
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `Request failed (${res.status})`);
  }

  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    return res.json();
  }
  return res.text() as unknown as T;
}

export function readLocalCache<T>(key: string, maxAgeMs = 10 * 60 * 1000): T | undefined {
  try {
    const raw = localStorage.getItem(`rr_cache_${key}`);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as { ts: number; data: T };
    if (Date.now() - parsed.ts > maxAgeMs) return undefined;
    return parsed.data;
  } catch {
    return undefined;
  }
}

export function writeLocalCache<T>(key: string, data: T): void {
  try {
    localStorage.setItem(`rr_cache_${key}`, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore quota errors
  }
}

export async function publicFetch<T = any>(path: string, cacheKey?: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `Request failed (${res.status})`);
  }
  const data = (await res.json()) as T;
  if (cacheKey) {
    writeLocalCache(cacheKey, data);
  }
  return data;
}

export function formatINR(value: number | string): string {
  const num = Number(value || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}
