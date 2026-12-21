import {
  ARCHIVE_SHELVING,
  objectById,
  roomById,
  type LobbyPropEvent,
  type LobbyServerStats,
  type RoomObject,
} from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from "vite-plus/test";
import type { HostLobbyTools } from "../../host-lobby-tools";
import {
  AISLES,
  crankTo,
  drawConsole,
  drawServerRack,
  drawShelving,
  drawStatusWall,
  nextAisle,
  openAisle,
  resetShelving,
  unitPositions,
} from "./annex-draw";
import {
  acceptReading,
  demandServerStats,
  HISTORY_MAX,
  onServerAlarm,
  resetServerStats,
  serverLoad,
  serverStatsSnapshot,
  setServerStatsFetcher,
} from "./annex-stats";
import { replayProp } from "./prop-relay";
import { annexHandlers } from "./world-handlers-annex";
import { objectAction, objectHandler, objectVerb } from "./world-objects";
import { resetPlay, setPlayFrame, setPlaySender, type PlayFrame } from "./world-play";

const { apiJsonMock } = vi.hoisted(() => ({ apiJsonMock: vi.fn() }));
vi.mock("../common/http", async (original) => ({
  ...(await original<typeof import("../common/http")>()),
  apiJson: apiJsonMock,
}));
vi.mock("./use-lobby-session", () => ({ lobbySession: () => ({ pickRoom: () => {}, publish: () => true }) }));

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLCanvasElement: window.HTMLCanvasElement,
    Element: window.Element,
    SVGElement: window.SVGElement,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of [
    "navigator",
    "Event",
    "MouseEvent",
    "KeyboardEvent",
    "PointerEvent",
    "FocusEvent",
    "CustomEvent",
  ] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());
afterEach(() => {
  resetPlay();
  resetServerStats();
  resetShelving();
  setServerStatsFetcher(null);
  setPlaySender(() => {});
  apiJsonMock.mockReset();
  vi.useRealTimers();
});

const server = roomById("server");
const archive = roomById("archive");
const obj = (room: typeof server, id: string): RoomObject => objectById(room, id)!;

const reading = (
  patch: { t?: number; cpu?: number; memFree?: number; db?: LobbyServerStats["db"] } = {},
): LobbyServerStats => ({
  t: patch.t ?? 1_000,
  host: {
    cpus: 4,
    load: [0.5, 0.4, 0.3],
    cpu: patch.cpu ?? 0.2,
    memTotal: 8e9,
    memFree: patch.memFree ?? 4e9,
    uptime: 90_000,
  },
  disk: { total: 100e9, free: 60e9 },
  process: { uptime: 3_600, rss: 200e6, heapUsed: 50e6, heapTotal: 80e6, loopLag: 2, loopLagP99: 8 },
  db: patch.db === undefined ? { pingMs: 1.5, connections: 4 } : patch.db,
  bus: { kind: "local", pingMs: 0.2 },
  realtime: { sockets: 3, people: 2, roomsOccupied: 1 },
});

const frameIn = (room: typeof server, extra: Partial<PlayFrame> = {}): PlayFrame => ({
  room,
  you: "me",
  self: null,
  moving: false,
  facing: "up",
  people: [],
  objects: undefined,
  now: 0,
  reducedMotion: false,
  font: "sans-serif",
  scale: 1,
  ...extra,
});

/** A canvas context that records what is drawn and accepts anything. */
function fakeCtx() {
  const calls: string[] = [];
  const ctx = new Proxy({} as Record<string | symbol, unknown>, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === "createRadialGradient" || key === "createLinearGradient") return () => ({ addColorStop() {} });
      return (...args: unknown[]) => {
        calls.push(String(key));
        void args;
      };
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

async function mount(node: (React: typeof import("react")) => import("react").ReactNode) {
  const [React, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => root.render(node(React)));
  return {
    host,
    act: (fn: () => void | Promise<void>) => React.act(async () => await fn()),
    unmount: () => React.act(async () => root.unmount()).then(() => host.remove()),
  };
}

const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

describe("handlers", () => {
  test("racks, console and status wall open Server status; the index opens the Archive; the crank runs", () => {
    const handlers = annexHandlers();
    for (const id of ["rack-1", "rack-8", "console", "status-wall"]) {
      const object = obj(server, id);
      expect(objectHandler(object)?.Panel, id).toBe(handlers["prop:server-rack"].Panel);
      expect(objectHandler(object)?.draw, id).toBeTypeOf("function");
      expect(objectAction(object), id).toBe("panel");
    }
    expect(objectVerb(obj(server, "console"))).toBe("Open server status");
    expect(objectAction(obj(archive, "index"))).toBe("panel");
    expect(objectVerb(obj(archive, "index"))).toBe("Search the archive");
    expect(objectAction(obj(archive, "compactor"))).toBe("run");
  });
});

describe("server stats in the browser", () => {
  test("readings build a deduplicated, capped history; the load is the latest CPU", () => {
    acceptReading(reading({ t: 1, cpu: 0.3 }));
    acceptReading(reading({ t: 1, cpu: 0.3 }));
    acceptReading(reading({ t: 2, cpu: 0.6 }));
    expect(serverStatsSnapshot().history.map((s) => s.t)).toEqual([1, 2]);
    expect(serverLoad()).toBe(0.6);
    for (let t = 3; t < HISTORY_MAX + 10; t++) acceptReading(reading({ t }));
    expect(serverStatsSnapshot().history).toHaveLength(HISTORY_MAX);
  });

  test("an alarm is announced once when it starts, again only after it cleared", () => {
    const heard: string[][] = [];
    const off = onServerAlarm((alarms) => heard.push([...alarms]));
    acceptReading(reading({ t: 1, cpu: 0.95 }));
    acceptReading(reading({ t: 2, cpu: 0.97 }));
    acceptReading(reading({ t: 3, cpu: 0.2 }));
    acceptReading(reading({ t: 4, cpu: 0.99, db: null }));
    off();
    expect(heard).toEqual([["cpu"], ["cpu", "dbPing"]]);
  });

  test("demand polls through the fetcher; a failure shows unavailable and keeps the last reading", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(reading({ t: 5 }))
      .mockRejectedValueOnce(new Error("down"));
    setServerStatsFetcher(fetcher);
    vi.useFakeTimers();
    demandServerStats(Date.now());
    await vi.advanceTimersByTimeAsync(1);
    expect(serverStatsSnapshot()).toMatchObject({ status: "ok", latest: { t: 5 } });
    demandServerStats(Date.now());
    await vi.advanceTimersByTimeAsync(5_000);
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(serverStatsSnapshot()).toMatchObject({ status: "unavailable", latest: { t: 5 } });
    expect(serverLoad()).toBeNull();
  });

  test("polling stops once nothing wants it", async () => {
    const fetcher = vi.fn().mockResolvedValue(reading());
    setServerStatsFetcher(fetcher);
    vi.useFakeTimers();
    demandServerStats(Date.now());
    await vi.advanceTimersByTimeAsync(60_000);
    // First ask, then every 5 s until 15 s after the only demand.
    expect(fetcher.mock.calls.length).toBeLessThanOrEqual(5);
    const calls = fetcher.mock.calls.length;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(fetcher).toHaveBeenCalledTimes(calls);
  });
});

describe("live drawing", () => {
  test("the rack LEDs, status wall, beacon and console draw without throwing, offline or alarmed", () => {
    setServerStatsFetcher(() => new Promise(() => {}));
    setPlayFrame(frameIn(server));
    for (const state of ["none", "ok", "alarm"] as const) {
      if (state === "ok") acceptReading(reading({ t: 1 }));
      if (state === "alarm") acceptReading(reading({ t: 2, cpu: 0.95 }));
      const { ctx, calls } = fakeCtx();
      drawServerRack(ctx, obj(server, "rack-1"), 10_000);
      drawStatusWall(ctx, obj(server, "status-wall"), 10_000);
      drawConsole(ctx, obj(server, "console"), 10_000);
      // Rects and rounded rects: the LEDs, bars and screens.
      expect(calls.filter((c) => c === "fillRect" || c === "roundRect").length, state).toBeGreaterThan(20);
    }
  });

  test("busier CPU lights more activity LEDs", () => {
    setServerStatsFetcher(() => new Promise(() => {}));
    const lit = (cpu: number) => {
      acceptReading(reading({ t: cpu * 1000, cpu }));
      let on = 0;
      for (let frame = 0; frame < 30; frame++) {
        const { ctx } = fakeCtx();
        const styles: string[] = [];
        Object.defineProperty(ctx, "fillStyle", {
          set: (v: string) => {
            styles.push(v);
          },
          get: () => "",
        });
        drawServerRack(ctx, obj(server, "rack-2"), frame * 997);
        on += styles.filter((s) => s === "#4ade80").length;
      }
      return on;
    };
    expect(lit(0.95)).toBeGreaterThan(lit(0.05));
  });
});

describe("the archive's shelving", () => {
  test("a crank always opens another aisle, inside the bank", () => {
    for (let current = 0; current < AISLES; current++)
      for (const seed of [0, 0.2, 0.5, 0.99]) {
        const next = nextAisle(current, seed);
        expect(next).not.toBe(current);
        expect(next).toBeGreaterThanOrEqual(0);
        expect(next).toBeLessThan(AISLES);
      }
  });

  test("units slide to the new aisle and stay within the bank", () => {
    setPlayFrame(frameIn(archive));
    crankTo(0, 0);
    const done = unitPositions(10_000);
    expect(done[0]! - ARCHIVE_SHELVING.x).toBeGreaterThan(60);
    crankTo(ARCHIVE_SHELVING.units, 20_000);
    const halfway = unitPositions(20_700);
    const end = unitPositions(30_000);
    expect(end[0]).toBe(ARCHIVE_SHELVING.x);
    expect(halfway[0]!).toBeGreaterThan(end[0]!);
    expect(halfway[0]!).toBeLessThan(done[0]!);
    for (const x of end) expect(x + 40).toBeLessThanOrEqual(ARCHIVE_SHELVING.x + ARCHIVE_SHELVING.w);
    const { ctx, calls } = fakeCtx();
    drawShelving(ctx, obj(archive, "compactor"), 30_000);
    expect(calls).toContain("arc");
  });

  test("cranking moves it here, tells the room with no free text, and earns the feat", () => {
    const sent: Record<string, unknown>[] = [];
    setPlaySender((data) => sent.push(data as Record<string, unknown>));
    const compactor = obj(archive, "compactor");
    setPlayFrame(frameIn(archive, { self: compactor.stand }));
    const before = openAisle();
    objectHandler(compactor)!.run!({
      object: compactor,
      room: archive,
      openPath: () => {},
      openTool: () => {},
      toast: () => {},
    });
    const play = sent.find((d) => d.kind === "prop")!;
    expect(play).toMatchObject({ kind: "prop", object: "compactor", n: openAisle() });
    expect(Object.keys(play).sort()).toEqual(["kind", "n", "object", "seed"]);
    expect(openAisle()).not.toBe(before);
    expect(sent).toContainEqual({ kind: "feat", id: "crank-archive" });
  });

  test("someone else's crank opens the same aisle here; your own echo is ignored", () => {
    const event = (sub: string, n: number): LobbyPropEvent => ({
      kind: "prop",
      object: "compactor",
      seed: "1",
      n,
      sub,
      at: 0,
      x: 340,
      y: 540,
      f: "up",
    });
    expect(replayProp(archive, event("budi", 7), "me", 1_000)).toBe(true);
    expect(openAisle()).toBe(7);
    expect(replayProp(archive, event("me", 2), "me", 2_000)).toBe(false);
    expect(openAisle()).toBe(7);
  });
});

describe("panels", () => {
  test("Server status shows gauges, lights and numbers; the console earns its feat", async () => {
    const sent: unknown[] = [];
    setPlaySender((data) => sent.push(data));
    setServerStatsFetcher(() => Promise.resolve(reading({ t: 9, cpu: 0.42 })));
    const { ServerStatsPanel } = await import("./panel-server");
    const view = await mount(() => (
      <ServerStatsPanel object={obj(server, "console")} room={server} onClose={() => {}} />
    ));
    await view.act(flush);
    await view.act(flush);
    const text = view.host.textContent ?? "";
    expect(text).toContain("CPU");
    expect(text).toContain("42%");
    expect(text).toContain("Memory");
    expect(text).toContain("Database");
    expect(text).toContain("2 people in 1 room");
    expect(view.host.querySelectorAll("[role=meter]")).toHaveLength(3);
    expect(view.host.querySelector("[data-lobby-app]")).not.toBeNull();
    expect(sent).toContainEqual({ kind: "feat", id: "server-check" });
    await view.unmount();
  });

  test("Server status says it is unavailable when the server does not answer", async () => {
    setServerStatsFetcher(() => Promise.reject(new Error("down")));
    const { ServerStatsPanel } = await import("./panel-server");
    const view = await mount(() => (
      <ServerStatsPanel object={obj(server, "rack-1")} room={server} onClose={() => {}} />
    ));
    await view.act(flush);
    await view.act(flush);
    expect(view.host.querySelector("[role=alert]")?.textContent).toContain("unavailable");
    await view.unmount();
  });

  test("a host with serverStats gets its own tab", async () => {
    setServerStatsFetcher(() => Promise.resolve(reading()));
    const [{ HostLobbyToolsProvider }, { ServerStatsPanel }] = await Promise.all([
      import("../../host-lobby-tools"),
      import("./panel-server"),
    ]);
    const tools: HostLobbyTools = {
      account: "u1",
      serverStats: { name: "Space", read: async () => [{ id: "api", label: "API p95", value: 120, unit: "ms" }] },
    };
    const view = await mount((React) =>
      React.createElement(
        HostLobbyToolsProvider,
        { value: tools },
        <ServerStatsPanel object={obj(server, "console")} room={server} onClose={() => {}} />,
      ),
    );
    await view.act(flush);
    const tabs = [...view.host.querySelectorAll("[role=tab]")].map((tab) => tab.textContent);
    expect(tabs).toEqual(["Plaza", "Space"]);
    await view.unmount();
  });

  test("the Archive lists past crowns, and says where archived work lives without a host", async () => {
    apiJsonMock.mockImplementation(async (_schema: unknown, path: string) => {
      if (path === "/leaderboard/crowns")
        return {
          week: "2026-W50",
          people: [{ place: 1, sub: "a", name: "Ana", avatar_url: null, xp: 420 }],
          division: null,
        };
      if (path.startsWith("/leaderboard/crowns?week=")) throw new Error("before the first crown");
      if (path.startsWith("/leaderboard/season")) return { season: path.slice(-7), classes: [] };
      throw new Error(path);
    });
    const { ArchivePanel } = await import("./panel-archive");
    const view = await mount(() => <ArchivePanel />);
    await view.act(flush);
    await view.act(flush);
    expect(view.host.textContent).toContain("Ana");
    expect(view.host.textContent).toContain("420 XP");
    const tabs = [...view.host.querySelectorAll("[role=tab]")].map((tab) => tab.textContent);
    expect(tabs).toEqual(["Crowns", "Seasons", "Work"]);
    await view.unmount();
  });

  test("with no leaderboard the crowns shelf fails softly", async () => {
    apiJsonMock.mockRejectedValue(new Error("no leaderboard"));
    const { loadCrownWeeks, loadPastSeasons } = await import("./panel-archive");
    await expect(loadCrownWeeks()).rejects.toThrow();
    await expect(loadPastSeasons()).rejects.toThrow();
  });
});
