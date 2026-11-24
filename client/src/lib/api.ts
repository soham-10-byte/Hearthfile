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

export async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    credentials: "include", // Ensure session cookies are sent/received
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
