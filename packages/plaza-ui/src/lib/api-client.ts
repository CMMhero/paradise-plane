import { trimTrailingSlashes } from "@plaza/contracts";
/**
 * Where a token comes from. Space passes one that returns its short-lived Plaza token
 * (`GET /api/plaza/token/`, Contract 4) and fetches a new one when `forceRefresh` is set.
 * `null` sends no `Authorization` header: the dev host's cookie session, or a paired screen,
 * which sets its own device token per request.
 */
export type GetToken = (options?: { forceRefresh?: boolean }) => Promise<string | null>;

export type ApiClient = {
  /** Base of the Plaza API, such as `/plaza/api`. */
  apiBase: string;
  /** `fetch` for a path under `apiBase` (`/xp/me`), signed with the current token. */
  fetch: (path: string, init?: RequestInit) => Promise<Response>;
};

export const DEFAULT_API_BASE = "/plaza/api";

/**
 * A request that answers 401 is sent once more with a forced token refresh: the token may have
 * expired between Space minting it and Plaza checking it. A request that already carries an
 * `Authorization` header (a paired screen's device token) is sent as it is.
 */
export function createApiClient({
  apiBase = DEFAULT_API_BASE,
  getToken,
  fetch = (input, init) => globalThis.fetch(input, init),
}: {
  apiBase?: string;
  getToken: GetToken;
  fetch?: (input: string, init: RequestInit) => Promise<Response>;
}): ApiClient {
  const base = trimTrailingSlashes(apiBase);
  return {
    apiBase: base,
    async fetch(path, init = {}) {
      const url = `${base}${path}`;
      if (new Headers(init.headers).has("Authorization")) return fetch(url, init);
      const send = async (forceRefresh: boolean) => {
        const token = await getToken(forceRefresh ? { forceRefresh } : undefined);
        const headers = new Headers(init.headers);
        if (token) headers.set("Authorization", `Bearer ${token}`);
        return { token, response: await fetch(url, { ...init, headers }) };
      };
      const first = await send(false);
      if (first.response.status !== 401 || first.token === null) return first.response;
      return (await send(true)).response;
    },
  };
}

/**
 * One client per page, set by the mounted `PlazaRoot` while it renders. The fetch helpers are
 * plain functions called from query functions, outside React, so they read it from here rather
 * than from context. That assumes one Plaza API per page: two `PlazaRoot`s on one page must share
 * an `apiBase` and a token source (the dev host nests two, both the same), or the last to render
 * wins.
 */
let active: ApiClient | null = null;

/** Makes `client` the one `apiFetch` uses. `PlazaRoot` calls it on every render. */
export function setApiClient(client: ApiClient): void {
  active = client;
}

function current(): ApiClient {
  if (!active) throw new Error("Plaza API used outside PlazaApp or StandbyDevicePage");
  return active;
}

/** `fetch` against the Plaza API of the mounted `PlazaApp`. */
export const apiFetch = (path: string, init?: RequestInit) => current().fetch(path, init);

/** Absolute URL of an API path, for links the browser follows itself (the dev login). */
export const apiUrl = (path: string) => `${current().apiBase}${path}`;
