/*
 * Minimal JSON client. Uses window.fetch, which the page shim (client/index.html) wraps to attach the
 * per-process session token to same-origin requests.
 */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new ApiError(`HTTP ${res.status}${res.statusText ? `: ${res.statusText}` : ''}`, res.status);
  return res.json() as Promise<T>;
}
