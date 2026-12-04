export class ApiError extends Error {
  public readonly code: string;
  public readonly status: number;
  public readonly details?: unknown[];

  constructor(code: string, message: string, status: number, details?: unknown[]) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

type TokenGetter = (() => Promise<string | null>) | null;
let authTokenGetter: TokenGetter = null;

export function setAuthTokenGetter(getter: TokenGetter) {
  authTokenGetter = getter;
}

/**
 * Fetch wrapper that automatically includes Clerk Bearer tokens (when Clerk is active)
 * as well as credentials: "include" for session cookies.
 */
export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = new Headers(options.headers);
  if (authTokenGetter && !headers.has("Authorization")) {
    try {
      const token = await authTokenGetter();
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    } catch {
      // Proceed without Bearer token if retrieval fails
    }
  }

  return fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });
}

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const res = await authFetch(url, {
    ...options,
    headers,
  });

  if (res.status === 204) {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errorInfo = data.error || {};
    throw new ApiError(
      errorInfo.code || "REQUEST_FAILED",
      errorInfo.message || "An unexpected error occurred",
      res.status,
      errorInfo.details
    );
  }

  return data as T;
}
