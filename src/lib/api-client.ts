export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const isFormData = typeof FormData !== "undefined" && init.body instanceof FormData;
  if (init.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, { ...init, cache: "no-store", headers });
  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const errorPayload = typeof payload === "object" && payload !== null ? payload as { error?: unknown; code?: unknown } : null;
    const message = typeof errorPayload?.error === "string" ? errorPayload.error : "The request could not be completed.";
    const code = typeof errorPayload?.code === "string" ? errorPayload.code : undefined;
    throw new ApiError(message, response.status, code);
  }

  return payload as T;
}
