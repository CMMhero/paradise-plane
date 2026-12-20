import { describe, expect, test } from "vite-plus/test";
import type { HostQuickLink } from "../../../host-lobby-tools";
import { BOARD_KEYS, createBoardFeed } from "./board-feed";

const link = (id: string): HostQuickLink => ({ id, title: id, url: `https://${id}.test` });

/** A source whose answers the test hands out one by one. */
function deferredSource<T>() {
  const pending: { resolve: (value: T) => void; reject: (error: Error) => void }[] = [];
  const source = () =>
    new Promise<T>((resolve, reject) => {
      pending.push({ resolve, reject });
    });
  return { source, pending, calls: () => pending.length };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup() {
  let clock = 1_000_000;
  const refreshMs = Object.fromEntries(BOARD_KEYS.map((key) => [key, 60_000])) as Record<
    (typeof BOARD_KEYS)[number],
    number
  >;
  const feed = createBoardFeed({ now: () => clock, refreshMs, retryMs: 10_000 });
  return { feed, advance: (ms: number) => (clock += ms) };
}

describe("board feed", () => {
  test("a board nobody serves is off and never fetches", () => {
    const { feed } = setup();
    feed.setSources("ana", {});
    expect(feed.read("quickLinks").status).toBe("off");
  });

  test("the first read fetches once; reads while loading or fresh do not", async () => {
    const { feed, advance } = setup();
    const links = deferredSource<HostQuickLink[]>();
    feed.setSources("ana", { quickLinks: links.source });
    expect(feed.peek("quickLinks").status).toBe("idle");
    expect(feed.read("quickLinks").status).toBe("loading");
    feed.read("quickLinks");
    expect(links.calls()).toBe(1);

    links.pending[0]!.resolve([link("a")]);
    await flush();
    expect(feed.peek("quickLinks")).toMatchObject({ status: "ready", data: [link("a")] });

    advance(59_000);
    feed.read("quickLinks");
    expect(links.calls()).toBe(1);
    // Stale: fetches again, keeping the old data on screen meanwhile.
    advance(1_000);
    expect(feed.read("quickLinks")).toMatchObject({ status: "loading", data: [link("a")] });
    expect(links.calls()).toBe(2);
  });

  test("a failure keeps the last data and retries after the retry wait", async () => {
    const { feed, advance } = setup();
    const links = deferredSource<HostQuickLink[]>();
    feed.setSources("ana", { quickLinks: links.source });
    feed.read("quickLinks");
    links.pending[0]!.resolve([link("a")]);
    await flush();
    feed.refresh("quickLinks");
    links.pending[1]!.reject(new Error("down"));
    await flush();
    expect(feed.peek("quickLinks")).toMatchObject({ status: "error", data: [link("a")] });
    advance(9_000);
    feed.read("quickLinks");
    expect(links.calls()).toBe(2);
    advance(1_000);
    feed.read("quickLinks");
    expect(links.calls()).toBe(3);
  });

  test("a source that throws at once counts as a failure", async () => {
    const { feed } = setup();
    feed.setSources("ana", {
      quickLinks: () => {
        throw new Error("no");
      },
    });
    feed.read("quickLinks");
    await flush();
    expect(feed.peek("quickLinks").status).toBe("error");
  });

  test("another account drops everything and ignores answers still on their way", async () => {
    const { feed } = setup();
    const ana = deferredSource<HostQuickLink[]>();
    const budi = deferredSource<HostQuickLink[]>();
    feed.setSources("ana", { quickLinks: ana.source });
    feed.read("quickLinks");
    ana.pending[0]!.resolve([link("ana-1")]);
    await flush();
    feed.refresh("quickLinks");

    feed.setSources("budi", { quickLinks: budi.source });
    expect(feed.peek("quickLinks")).toMatchObject({ status: "idle", data: null });
    // Ana's late answer must not land on Budi's board.
    ana.pending[1]!.resolve([link("ana-2")]);
    await flush();
    expect(feed.peek("quickLinks").data).toBeNull();

    feed.read("quickLinks");
    budi.pending[0]!.resolve([link("budi-1")]);
    await flush();
    expect(feed.peek("quickLinks").data).toEqual([link("budi-1")]);
  });

  test("the same account keeps its data when sources are replaced, and forgets a board taken away", async () => {
    const { feed } = setup();
    feed.setSources("ana", { quickLinks: async () => [link("a")] });
    feed.read("quickLinks");
    await flush();
    feed.setSources("ana", { quickLinks: async () => [link("b")] });
    expect(feed.peek("quickLinks").data).toEqual([link("a")]);
    feed.setSources("ana", {});
    expect(feed.peek("quickLinks").status).toBe("off");
  });

  test("put stores an answer directly and listeners hear every change", async () => {
    const { feed } = setup();
    let heard = 0;
    const off = feed.subscribe(() => heard++);
    feed.setSources("ana", { quickLinks: async () => [] });
    feed.put("quickLinks", [link("x")]);
    expect(feed.peek("quickLinks")).toMatchObject({ status: "ready", data: [link("x")] });
    expect(heard).toBe(2);
    off();
    feed.put("quickLinks", []);
    expect(heard).toBe(2);
  });
});
