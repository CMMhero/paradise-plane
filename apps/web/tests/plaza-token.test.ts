/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: Plaza token cache
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { describe, expect, it } from "vite-plus/test";
import { classifyPlazaError, createPlazaTokenSource, PlazaTokenError, tokenLifetimeMs } from "@/lib/plaza-token";

const b64url = (value: object) =>
  btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const jwt = (claims: object) => `${b64url({ alg: "RS256" })}.${b64url(claims)}.sig`;

/** A fake endpoint: token n carries iat/exp 600 s apart, on a server clock unrelated to the browser's. */
const endpoint = () => {
  let calls = 0;
  const fetchToken = async () => {
    calls += 1;
    const iat = 1_000_000 + calls;
    return { token: jwt({ iat, exp: iat + 600, n: calls }), expires_at: "2000-01-01T00:00:00Z" };
  };
  return { fetchToken, calls: () => calls };
};

describe("createPlazaTokenSource", () => {
  it("reuses a token until about 60 s before it expires", async () => {
    let clock = 0;
    const server = endpoint();
    const source = createPlazaTokenSource({ fetchToken: server.fetchToken, now: () => clock });
    const first = await source.token();
    clock = 539_000;
    expect(await source.token()).toBe(first);
    expect(server.calls()).toBe(1);
    clock = 540_000;
    expect(await source.token()).not.toBe(first);
    expect(server.calls()).toBe(2);
  });

  it("ignores a browser clock that disagrees with the server", async () => {
    // expires_at is in the past by the browser clock; the iat/exp lifetime still applies.
    const server = endpoint();
    const source = createPlazaTokenSource({ fetchToken: server.fetchToken, now: () => Date.now() });
    await source.token();
    await source.token();
    expect(server.calls()).toBe(1);
  });

  it("fetches a new token on forceRefresh", async () => {
    const server = endpoint();
    const source = createPlazaTokenSource({ fetchToken: server.fetchToken, now: () => 0 });
    const first = await source.token();
    const second = await source.token({ forceRefresh: true });
    expect(second).not.toBe(first);
    expect(await source.token()).toBe(second);
  });

  it("shares one request between concurrent callers", async () => {
    const server = endpoint();
    const source = createPlazaTokenSource({ fetchToken: server.fetchToken, now: () => 0 });
    const tokens = await Promise.all([source.token(), source.getToken(), source.getToken({ forceRefresh: true })]);
    expect(new Set(tokens).size).toBe(1);
    expect(server.calls()).toBe(1);
  });

  it("getToken answers null on failure and recovers afterwards", async () => {
    let fail = true;
    const server = endpoint();
    const source = createPlazaTokenSource({
      fetchToken: () => (fail ? Promise.reject(new PlazaTokenError(503, "oidc_not_configured")) : server.fetchToken()),
      now: () => 0,
    });
    expect(await source.getToken()).toBeNull();
    await expect(source.token()).rejects.toBeInstanceOf(PlazaTokenError);
    fail = false;
    expect(await source.getToken()).toMatch(/\./);
  });
});

describe("tokenLifetimeMs", () => {
  it("falls back to expires_at when the token has no readable claims", () => {
    expect(tokenLifetimeMs({ token: "opaque", expires_at: new Date(10_000).toISOString() }, 4_000)).toBe(6_000);
  });

  it("falls back to two minutes when nothing is readable", () => {
    expect(tokenLifetimeMs({ token: "opaque", expires_at: "soon" }, 0)).toBe(120_000);
  });
});

describe("classifyPlazaError", () => {
  it.each([
    [new PlazaTokenError(404, "not_found"), "not_configured"],
    [new PlazaTokenError(403, "no_access"), "no_access"],
    [new PlazaTokenError(403, "inactive_member"), "no_access"],
    [new PlazaTokenError(403, "cross_origin"), "error"],
    [new PlazaTokenError(503, "oidc_not_configured"), "error"],
    [new PlazaTokenError(undefined, undefined), "error"],
    [new Error("boom"), "error"],
  ])("%s -> %s", (error, expected) => {
    expect(classifyPlazaError(error)).toBe(expected);
  });
});
