import type { z } from "zod";
import { apiFetch } from "../../lib/api-client";

/** An answer that was not 2xx. `code` is the contract's `{ error }` when the server gave one. */
export class ApiError extends Error {
  override name = "ApiError";
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, code: string | null) {
    super(code ?? `request failed with ${status}`);
    this.status = status;
    this.code = code;
  }
}

type Init = { method?: "POST" | "PUT" | "PATCH" | "DELETE"; body?: unknown };

/**
 * Fetch JSON from the Plaza API (`path` under the API base, such as `/focus/blocks`) and parse it with the
 * shared contract. A 204 resolves to `undefined`. The token and the 401 retry come from `apiFetch`.
 */
export async function apiJson<T>(schema: z.ZodType<T>, path: string, init: Init = {}): Promise<T> {
  const response = await apiFetch(path, {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/json",
      ...(init.body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  if (response.status === 204) return undefined as T;
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const code =
      typeof (body as { error?: unknown } | null)?.error === "string" ? (body as { error: string }).error : null;
    throw new ApiError(response.status, code);
  }
  return schema.parse(body);
}
