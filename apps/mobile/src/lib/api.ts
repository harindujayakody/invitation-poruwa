import { Platform } from 'react-native';

import { API_URL, authClient } from './auth';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    // The whole error response, for details like a daily limit.
    public body: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

// Calls the suba.lk API as the signed-in member. Native sends the stored session cookie; web uses the browser's.
export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API_URL}/api${path}`, {
    method: init.method ?? 'GET',
    credentials: 'include',
    headers: {
      'content-type': 'application/json',
      ...(Platform.OS === 'web' ? {} : { cookie: await authClient.getCookie() }),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? 'request_failed', data);
  return data as T;
}
