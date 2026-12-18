import { describe, expect, test } from "vite-plus/test";
import { createApiClient, type GetToken } from "./api-client";

type Sent = { url: string; authorization: string | null };

/** A fake server: answers each request with the next status, records what was sent. */
function fakeFetch(statuses: number[]) {
  const sent: Sent[] = [];
  const fetch = async (url: string, init: RequestInit) => {
    sent.push({ url, authorization: new Headers(init.headers).get("Authorization") });
    return new Response(null, { status: statuses.shift() ?? 200 });
  };
  return { sent, fetch };
}

/** Tokens t1, t2, ...: a forced refresh mints the next one. */
function tokens() {
  const asked: (boolean | undefined)[] = [];
  let n = 1;
  const getToken: GetToken = async (options) => {
    asked.push(options?.forceRefresh);
    if (options?.forceRefresh) n += 1;
    return `t${n}`;
  };
  return { asked, getToken };
}

describe("createApiClient", () => {
  test("sends the token as a bearer header to the API base", async () => {
    const server = fakeFetch([200]);
    const client = createApiClient({ apiBase: "/plaza/api/", getToken: tokens().getToken, fetch: server.fetch });
    expect((await client.fetch("/xp/me")).status).toBe(200);
    expect(server.sent).toEqual([{ url: "/plaza/api/xp/me", authorization: "Bearer t1" }]);
  });

  test("on 401, forces a token refresh and retries once", async () => {
    const server = fakeFetch([401, 200]);
    const source = tokens();
    const client = createApiClient({ getToken: source.getToken, fetch: server.fetch });
    expect((await client.fetch("/games", { method: "POST", body: "{}" })).status).toBe(200);
    expect(server.sent.map((s) => s.authorization)).toEqual(["Bearer t1", "Bearer t2"]);
    expect(source.asked).toEqual([undefined, true]);
  });

  test("gives up after the one retry", async () => {
    const server = fakeFetch([401, 401, 200]);
    const client = createApiClient({ getToken: tokens().getToken, fetch: server.fetch });
    expect((await client.fetch("/me")).status).toBe(401);
    expect(server.sent).toHaveLength(2);
  });

  test("does not retry other failures", async () => {
    const server = fakeFetch([403]);
    const client = createApiClient({ getToken: tokens().getToken, fetch: server.fetch });
    expect((await client.fetch("/me")).status).toBe(403);
    expect(server.sent).toHaveLength(1);
  });

  test("leaves a request with its own Authorization (a device token) alone", async () => {
    const server = fakeFetch([401]);
    const source = tokens();
    const client = createApiClient({ getToken: source.getToken, fetch: server.fetch });
    await client.fetch("/public/standby/d/feed", { headers: { Authorization: "Bearer device" } });
    expect(server.sent).toEqual([{ url: "/plaza/api/public/standby/d/feed", authorization: "Bearer device" }]);
    expect(source.asked).toEqual([]);
  });

  test("a null token (dev cookie session) sends no header and is not retried", async () => {
    const server = fakeFetch([401]);
    const client = createApiClient({ getToken: async () => null, fetch: server.fetch });
    expect((await client.fetch("/me")).status).toBe(401);
    expect(server.sent).toEqual([{ url: "/plaza/api/me", authorization: null }]);
  });
});
