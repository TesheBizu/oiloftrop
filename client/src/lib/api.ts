/**
 * lib/api.ts
 *
 * Talks to the server. A failed request throws an ApiError whose message can be
 * shown on the page as it is.
 */
export class ApiError extends Error {
  /** The HTTP status, or 0 when the server could not be reached */
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('The server is not answering. Check your connection and try again', 0);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(data?.error ?? 'The server is not answering. Try again in a moment', response.status);
  }
  return data as T;
}
