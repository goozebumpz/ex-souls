/** Гостевой токен (T-603): выдаётся сервером один раз и живёт в браузере. */
const TOKEN_KEY = 'ex-souls.token';
const TIMEOUT_MS = 8000;

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null): void {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Нет хранилища — токен проживёт до перезагрузки.
  }
}

export interface ApiResponse {
  status: number;
  data: unknown;
}

/** Запрос к серверу с токеном. Сеть недоступна — исключение. */
export async function api(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: unknown,
  keepalive = false,
): Promise<ApiResponse> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    keepalive,
    cache: 'no-store',
    // Запрос при уходе со страницы не ограничиваем по времени: браузер доведёт его сам.
    signal: keepalive ? undefined : AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  return { status: res.status, data };
}
