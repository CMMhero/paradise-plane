/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * Kustomisasi Paradise Task Tracker: gaya Collection Plaza di seluruh Space
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  createPlazaStylesBatcher,
  fetchPlazaStyles,
  isDefaultPlazaStyles,
  isPlazaPage,
  parsePlazaStyle,
  parsePlazaStylesResponse,
  PLAZA_DEFAULT_STYLES,
  plazaAppBackground,
  plazaStylesKey,
  plazaStylesUrl,
  type TPlazaStyles,
} from "@/lib/plaza-styles";

const state = vi.hoisted(() => ({
  availability: "available" as string | undefined,
  features: undefined as string[] | undefined,
  data: undefined as unknown,
  keys: [] as unknown[],
  fetchers: [] as Array<() => Promise<unknown>>,
  mutate: vi.fn<(match: (key: unknown) => boolean) => void>(),
}));

vi.mock("@/hooks/use-plaza", () => ({
  plazaTokens: { getToken: async () => "tok" },
  usePlazaAvailability: () => ({ availability: state.availability, features: state.features }),
}));
// SWR itself is not under test: record the key and fetcher the hook hands it.
vi.mock("swr", () => ({
  mutate: (match: (key: unknown) => boolean) => state.mutate(match),
  default: (key: unknown, fetcher: () => Promise<unknown>) => {
    state.keys.push(key);
    if (key) state.fetchers.push(fetcher);
    return { data: key ? state.data : undefined };
  },
}));

import { refreshPlazaStyles, usePlazaStyles } from "@/hooks/use-plaza-styles";
import { PlazaAvatarBorder, PlazaName, PlazaProfileFrame } from "@/components/plaza/plaza-cosmetics";

const FANCY: TPlazaStyles = {
  border: "legendary",
  name_style: "gold",
  card_style: "steel",
  background: "dots",
  title: "none",
  chat_bubble: "neon",
  chat_color: "#4f8ef7",
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

/** Runs the hook once (server render) and returns what it gave back. */
const runHook = (sub: string | null) => {
  let out: TPlazaStyles | undefined;
  function Probe() {
    out = usePlazaStyles(sub);
    return null;
  }
  renderToStaticMarkup(<Probe />);
  return out!;
};

beforeEach(() => {
  state.availability = "available";
  state.features = undefined;
  state.data = undefined;
  state.keys = [];
  state.fetchers = [];
});

describe("parsePlazaStyle", () => {
  it("reads a chat bubble, and takes only a plain hex colour for it", () => {
    // An older Plaza sends neither.
    expect(parsePlazaStyle({ border: "rare" })).toMatchObject({ chat_bubble: "classic", chat_color: null });
    expect(parsePlazaStyle({ chat_bubble: "tint", chat_color: "#4f8ef7" })).toMatchObject({
      chat_bubble: "tint",
      chat_color: "#4f8ef7",
    });
    for (const chat_color of ["red", "url(x)", "#4f8ef7;x", 3])
      expect(parsePlazaStyle({ chat_color }).chat_color).toBeNull();
    expect(isDefaultPlazaStyles({ ...PLAZA_DEFAULT_STYLES, chat_bubble: "neon" })).toBe(false);
  });

  it("keeps valid ids and drops anything that is not a safe class name, per field", () => {
    expect(parsePlazaStyle(FANCY)).toEqual(FANCY);
    expect(parsePlazaStyle({ ...FANCY, border: "x y", name_style: "<b>", card_style: 3, background: null })).toEqual({
      ...PLAZA_DEFAULT_STYLES,
      chat_bubble: FANCY.chat_bubble,
      chat_color: FANCY.chat_color,
    });
    expect(parsePlazaStyle("nope")).toEqual(PLAZA_DEFAULT_STYLES);
  });

  it("reads the response map and treats an unknown shape as empty", () => {
    expect(parsePlazaStylesResponse({ styles: { a: FANCY, b: {} } })).toEqual({ a: FANCY, b: PLAZA_DEFAULT_STYLES });
    expect(parsePlazaStylesResponse({ styles: [] })).toEqual({});
    expect(parsePlazaStylesResponse(null)).toEqual({});
  });

  it("knows the default look", () => {
    expect(isDefaultPlazaStyles({ ...PLAZA_DEFAULT_STYLES })).toBe(true);
    expect(isDefaultPlazaStyles({ ...PLAZA_DEFAULT_STYLES, border: "rare" })).toBe(false);
  });
});

describe("fetchPlazaStyles", () => {
  it("asks for every sub in one signed request", async () => {
    const fetchImpl = vi.fn(async () => json(200, { styles: { a: FANCY } }));
    const out = await fetchPlazaStyles(["a", "b/c"], async () => "tok", fetchImpl as unknown as typeof fetch);
    expect(out).toEqual({ a: FANCY });
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl).toHaveBeenCalledWith("/plaza/api/collection/styles?sub=a&sub=b%2Fc", {
      headers: { Accept: "application/json", Authorization: "Bearer tok" },
    });
    expect(plazaStylesUrl(["x"])).toBe("/plaza/api/collection/styles?sub=x");
  });

  it("retries a 401 once with a fresh token", async () => {
    const getToken = vi.fn(async (o?: { forceRefresh?: boolean }) => (o?.forceRefresh ? "new" : "old"));
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(json(200, { styles: { a: FANCY } }));
    expect(await fetchPlazaStyles(["a"], getToken, fetchImpl)).toEqual({ a: FANCY });
    expect(getToken).toHaveBeenLastCalledWith({ forceRefresh: true });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("throws on feature_off, server errors and a missing token", async () => {
    const off = vi.fn(async () => json(404, { error: "feature_off" }));
    await expect(fetchPlazaStyles(["a"], async () => "tok", off as unknown as typeof fetch)).rejects.toThrow();
    const never = vi.fn();
    await expect(fetchPlazaStyles(["a"], async () => null, never)).rejects.toThrow();
    expect(never).not.toHaveBeenCalled();
  });
});

/** A batcher clock the test advances by hand. */
const manual = () => {
  const runs: Array<() => void> = [];
  return { schedule: (run: () => void) => runs.push(run), flush: () => runs.splice(0).forEach((run) => run()) };
};

describe("createPlazaStylesBatcher", () => {
  it("coalesces loads into one request with each sub once", async () => {
    const clock = manual();
    const fetchBatch = vi.fn(async (subs: string[]) => Object.fromEntries(subs.map((s) => [s, FANCY])));
    const batcher = createPlazaStylesBatcher({ fetchBatch, schedule: clock.schedule });
    const loads = ["a", "b", "a", "c"].map((sub) => batcher.load(sub));
    clock.flush();
    expect(await Promise.all(loads)).toEqual([FANCY, FANCY, FANCY, FANCY]);
    expect(fetchBatch).toHaveBeenCalledOnce();
    expect(fetchBatch).toHaveBeenCalledWith(["a", "b", "c"]);
  });

  it("splits at the server's limit", async () => {
    const clock = manual();
    const fetchBatch = vi.fn(async () => ({}));
    const batcher = createPlazaStylesBatcher({ fetchBatch, schedule: clock.schedule, maxBatch: 2 });
    const loads = ["a", "b", "c", "d", "e"].map((sub) => batcher.load(sub));
    clock.flush();
    await Promise.all(loads);
    expect(fetchBatch.mock.calls).toEqual([[["a", "b"]], [["c", "d"]], [["e"]]]);
  });

  it("falls back to the default look for unknown subs and failed requests", async () => {
    const clock = manual();
    const fetchBatch = vi.fn().mockResolvedValueOnce({ a: FANCY }).mockRejectedValueOnce(new Error("down"));
    const batcher = createPlazaStylesBatcher({ fetchBatch, schedule: clock.schedule });
    const first = [batcher.load("a"), batcher.load("ghost")];
    clock.flush();
    expect(await Promise.all(first)).toEqual([FANCY, PLAZA_DEFAULT_STYLES]);
    const second = batcher.load("a");
    clock.flush();
    expect(await second).toEqual(PLAZA_DEFAULT_STYLES);
  });
});

describe("usePlazaStyles", () => {
  it("asks only when Plaza is open and the Arena (Collection) is on", () => {
    expect(plazaStylesKey(true, "a")).toEqual(["PLAZA_STYLES", "a"]);
    expect(plazaStylesKey(true, undefined)).toBeNull();

    runHook("a");
    state.features = ["profiles"];
    runHook("a");
    state.features = undefined;
    state.availability = "not_configured";
    runHook("a");
    state.availability = undefined;
    runHook("a");
    expect(state.keys).toEqual([["PLAZA_STYLES", "a"], null, null, null]);
  });

  it("returns the default look until styles arrive, then the styles", () => {
    expect(runHook("a")).toEqual(PLAZA_DEFAULT_STYLES);
    state.data = FANCY;
    expect(runHook("a")).toEqual(FANCY);
  });

  describe("batching across hooks", () => {
    const fetchSpy = vi.fn(async (url: string) => {
      const subs = new URL(url, "http://x").searchParams.getAll("sub");
      return json(200, { styles: Object.fromEntries(subs.map((s) => [s, { ...FANCY, name_style: s }])) });
    });
    beforeEach(() => {
      fetchSpy.mockClear();
      vi.stubGlobal("fetch", fetchSpy);
    });
    afterEach(() => vi.unstubAllGlobals());

    it("sends one request for many avatars and gives each its own styles", async () => {
      for (const sub of ["u1", "u2", "u3", "u2"]) runHook(sub);
      const results = await Promise.all(state.fetchers.map((fetcher) => fetcher()));
      expect(fetchSpy).toHaveBeenCalledOnce();
      expect(fetchSpy.mock.calls[0]![0]).toBe("/plaza/api/collection/styles?sub=u1&sub=u2&sub=u3");
      expect(results.map((r) => (r as TPlazaStyles).name_style)).toEqual(["u1", "u2", "u3", "u2"]);
    });

    it("resolves to the default look when Plaza answers with an error", async () => {
      fetchSpy.mockImplementationOnce(async () => json(503, {}));
      runHook("u1");
      expect(await state.fetchers[0]!()).toEqual(PLAZA_DEFAULT_STYLES);
    });
  });
});

describe("Plaza cosmetics wrappers", () => {
  it("render plain markup for the default look without loading the cosmetics", () => {
    const html = renderToStaticMarkup(
      <PlazaProfileFrame userId="a" className="frame" innerClassName="inner">
        <PlazaAvatarBorder userId="a">
          <img alt="Ana" />
        </PlazaAvatarBorder>
        <PlazaName userId="a" className="nm">
          Ana
        </PlazaName>
      </PlazaProfileFrame>
    );
    expect(html).toBe('<div class="frame"><img alt="Ana"/><span class="nm">Ana</span></div>');
  });

  it("show the plain name while the styled one loads, so the person is always named", () => {
    state.data = FANCY;
    const html = renderToStaticMarkup(
      <PlazaName userId="a" className="nm">
        Ana
      </PlazaName>
    );
    expect(html).toContain("Ana");
  });
});

describe("after wearing something else in Plaza", () => {
  it("reads the styles again, and nothing else", () => {
    refreshPlazaStyles();
    const match = state.mutate.mock.calls.at(-1)![0];
    expect(match(plazaStylesKey(true, "u1"))).toBe(true);
    expect(match(["PLAZA_PROFILE", "u1"])).toBe(false);
    expect(match("PLAZA_STYLES")).toBe(false);
  });
});

describe("the background behind the app", () => {
  const worn = (over: object) => ({ ...PLAZA_DEFAULT_STYLES, background: "cyber", ...over });

  it("shows only for the person who switched it on and wears one, and never in the lobby or on the display", () => {
    expect(plazaAppBackground(worn({}), "/ws/projects")).toBeNull();
    expect(plazaAppBackground(worn({ app_background: true }), "/ws/projects")).toBe("cyber");
    expect(plazaAppBackground(worn({ app_background: true, background: "none" }), "/ws/projects")).toBeNull();
    expect(plazaAppBackground(worn({ app_background: true }), "/ws/plaza/profile")).toBe("cyber");
    for (const path of ["/ws/plaza/lobby", "/ws/plaza/lobby/", "/ws/plaza/standby"])
      expect(plazaAppBackground(worn({ app_background: true }), path)).toBeNull();
  });

  it("reads the switch from the answer only when it is exactly true", () => {
    expect(parsePlazaStyle({ app_background: true }).app_background).toBe(true);
    for (const value of [false, "true", 1, null, undefined])
      expect(parsePlazaStyle({ app_background: value })).not.toHaveProperty("app_background");
  });

  it("opens Space's own surface on Plaza pages only", () => {
    expect(isPlazaPage("/ws/plaza")).toBe(true);
    expect(isPlazaPage("/ws/plaza/profile")).toBe(true);
    expect(isPlazaPage("/ws/projects/plaza")).toBe(false);
    expect(isPlazaPage("/ws/plazas")).toBe(false);
  });
});
