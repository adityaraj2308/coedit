export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function api<T = any>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    if (
      response.status === 401 &&
      !path.startsWith("/auth/") &&
      !path.startsWith("/public/")
    )
      window.dispatchEvent(new Event("coedit-session-expired"));
    const data = await response
      .json()
      .catch(() => ({ message: `Request failed (${response.status})` }));
    throw new ApiError(data.message ?? "Request failed", response.status);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
