export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const AUTH_TOKEN_KEY = 'smartb2b_token';

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const targetUrl = url.startsWith('http') ? url : `${API_BASE}${url}`;
  const token = typeof window !== 'undefined' ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
  const res = await fetch(targetUrl, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data?.error;
    throw new ApiError(
      res.status,
      err?.code || 'REQUEST_FAILED',
      err?.message || 'Có lỗi xảy ra khi gọi máy chủ',
    );
  }
  return data as T;
}
