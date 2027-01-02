const TOKEN_KEY = "kavach.session";

export type ApiError = Error & { status: number; code?: string; payload?: any };

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage disabled */
  }
}

export async function api<T = any>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {}
): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(path, {
    method: options.method || (options.body !== undefined ? "POST" : "GET"),
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  const detail = data?.detail;

  const code = String(detail?.code || "");
  const lostSession =
    (res.status === 401 && !code.startsWith("face")) ||
    (res.status === 403 &&
      ["face_required", "face_expired", "ip_blocked", "session_ip_changed", "wrong_token_scope"].includes(code));
  if (lostSession) {
    setToken(null);
    window.dispatchEvent(new Event("kavach:logout"));
  }

  if (!res.ok) {
    const message =
      typeof detail === "string" ? detail : detail?.message || `Request failed (${res.status})`;
    const err = new Error(message) as ApiError;
    err.status = res.status;
    err.code = detail?.code;
    err.payload = detail;
    throw err;
  }
  return data as T;
}

export async function download(path: string, filename: string) {
  const token = getToken();
  const res = await fetch(path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
