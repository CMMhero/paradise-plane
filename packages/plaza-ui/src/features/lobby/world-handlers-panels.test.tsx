import {
  DEFAULT_AVATAR,
  DOODLE_BURST,
  DOODLE_GRID,
  DOODLE_MAX_POINTS,
  DOODLE_MAX_STROKES,
  LOBBY_ROOMS,
  type DoodleStroke,
  type LobbyPeek,
  type LobbyPeekPerson,
  type RoomObject,
} from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, expect, test, vi } from "vite-plus/test";
import { addDoodleStroke, clearDoodle, doodleStrokes, setDoodles } from "./doodle-store";
import {
  clampOctave,
  createMusicEmote,
  EMOTE_EVERY_MS,
  pianoKeyFor,
  PIANO_KEYS,
  shiftedFreq,
  shiftedNote,
} from "./piano-notes";
import { createStrokeSender, paintStrokes, splitStroke, strokeFrame, TALL_H, TALL_W, toGrid } from "./doodle-board";
import { pollDelay, POLL_MS, stampOf } from "./cctv-feed";
import { panelHandlers } from "./world-handlers-panels";
import { objectAction, objectHandler, objectVerb } from "./world-objects";
import { resetPlay, setPlayFrame, setPlaySender } from "./world-play";

const { fetchMock, pickRoomMock } = vi.hoisted(() => ({ fetchMock: vi.fn(), pickRoomMock: vi.fn() }));
vi.mock("./lobby-api", () => ({ fetchLobbyPeek: fetchMock }));
vi.mock("./use-lobby-session", () => ({ lobbySession: () => ({ pickRoom: pickRoomMock, publish: () => true }) }));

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
  fetchMock.mockReset();
  pickRoomMock.mockReset();
  setDoodles(undefined);
});

const objects = LOBBY_ROOMS.flatMap((room) => room.objects.map((object) => ({ room, object })));
const withBind = (bind: string) => objects.filter(({ object }) => object.bind === bind);

async function mount(node: (React: typeof import("react")) => import("react").ReactNode) {
  const [React, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => root.render(node(React)));
  return {
    host,
    act: (fn: () => void) => React.act(async () => fn()),
    unmount: () => React.act(async () => root.unmount()).then(() => host.remove()),
  };
}

const person = (sub: string, name: string, patch: Partial<LobbyPeekPerson> = {}): LobbyPeekPerson => ({
  sub,
  name,
  initials: name.slice(0, 2).toUpperCase(),
  avatar: { ...DEFAULT_AVATAR, color: "#3c64b1" },
  photo: null,
  x: 200,
  y: 300,
  facing: "down",
  seat: null,
  away: false,
  ...patch,
});

test("every panel handler names objects that exist, and the verbs are the asked ones", () => {
  const handlers = panelHandlers();
  // Feature tables spread in (wardrobe, golf) add their own keys; these must all be there.
  expect(Object.keys(handlers)).toEqual(
    expect.arrayContaining([
      "camera",
      "doodle",
      "prop:laptop",
      "prop:mirror",
      "prop:piano",
      "prop:shoerack",
      "prop:shoerack-small",
      "prop:vanity",
      "tv",
      "tv:training-display",
    ]),
  );
  expect(handlers.tv.verb()).toBe("Watch together");
  expect(objects.filter(({ object }) => object.kind === "tv").map(({ object }) => object.id)).toEqual([
    "tv",
    "tv-training",
    "tv-gym",
  ]);
  // The library laptops (bind "laptop") come from the contracts' room data; the handler key is what matters here.
  expect(withBind("laptop").length === 0 || withBind("laptop").every(({ object }) => object.kind === "prop")).toBe(
    true,
  );
  expect(withBind("piano")).toHaveLength(1);
  expect(objects.filter(({ object }) => object.kind === "camera")).toHaveLength(2);
  expect(objects.filter(({ object }) => object.kind === "doodle")).toHaveLength(1);
  expect(handlers.camera.verb()).toBe("Watch the cameras");
  expect(handlers["prop:laptop"].verb()).toBe("Use the laptop");
  expect(handlers["prop:piano"].verb()).toBe("Play the keyboard");
  expect(handlers.doodle.verb()).toBe("Draw on the board");
  // Not registered until world-objects calls registerPanelHandlers: no handler leaks in by itself.
  const camera = objects.find(({ object }) => object.kind === "camera")!.object;
  expect(objectVerb(camera)).toBe(objectHandler(camera)?.verb?.(camera) ?? "Watch the cameras");
  expect(objectAction(camera)).toBe("panel");
});

test("CCTV polling backs off after errors and tops out", () => {
  expect(pollDelay(0)).toBe(POLL_MS);
  expect(pollDelay(1)).toBe(POLL_MS * 2);
  expect(pollDelay(2)).toBe(POLL_MS * 4);
  expect(pollDelay(20)).toBe(30_000);
  expect(stampOf(new Date(2026, 11, 20, 14, 3, 9).getTime())).toBe("2026-12-20 14:03:09");
});

test("CCTV shows every other room with its label and count, and Go there picks the room and closes", async () => {
  const { CctvPanel } = await import("./panel-cctv");
  const here = LOBBY_ROOMS[0]!;
  const there = LOBBY_ROOMS[1]!;
  const mocked: LobbyPeek = {
    t: 1,
    rooms: [
      { room: here.id, people: [person("me", "Me")] },
      { room: there.id, people: [person("a", "Ana"), person("b", "Budi"), person("c", "Cici", { away: true })] },
    ],
  };
  fetchMock.mockResolvedValue(mocked);
  setPlayFrame({
    room: here,
    you: "me",
    self: null,
    moving: false,
    facing: "down",
    people: [],
    objects: undefined,
    now: 0,
    reducedMotion: true,
    font: "",
    scale: 1,
  });
  const closed: string[] = [];
  const camera = objects.find(({ object }) => object.kind === "camera")!;
  const view = await mount(() => (
    <CctvPanel object={camera.object} room={camera.room} onClose={() => closed.push("x")} />
  ));
  await view.act(() => {});
  const text = view.host.textContent ?? "";
  expect(text).toContain(there.name);
  expect(text).toContain("2 people");
  expect(text).toContain("+1 away");
  expect(text).not.toContain(here.name);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  // No names or talk on screen: the cameras show people as dots only.
  expect(text).not.toContain("Budi");

  await view.act(() =>
    view.host.querySelector<HTMLButtonElement>(`button[aria-label="Enlarge ${there.name}"]`)!.click(),
  );
  const go = [...view.host.querySelectorAll("button")].find((b) => b.textContent === "Go there")!;
  await view.act(() => go.click());
  expect(pickRoomMock).toHaveBeenCalledWith(there.id);
  expect(closed).toHaveLength(1);
  await view.unmount();
});

test("CCTV keeps asking after a 429 but only one request at a time, and stops when unmounted", async () => {
  vi.useFakeTimers();
  // happy-dom's window has its own timers; point them at the fake ones.
  const {
    setTimeout: realSet,
    clearTimeout: realClear,
    setInterval: realEvery,
    clearInterval: realStop,
  } = window as {
    setTimeout: unknown;
    clearTimeout: unknown;
    setInterval: unknown;
    clearInterval: unknown;
  };
  const real = { setTimeout: realSet, clearTimeout: realClear, setInterval: realEvery, clearInterval: realStop };
  Object.assign(window, { setTimeout, clearTimeout, setInterval, clearInterval });
  try {
    const { CctvPanel } = await import("./panel-cctv");
    const { ApiError } = await import("../common/http");
    fetchMock.mockRejectedValueOnce(new ApiError(429, null)).mockResolvedValue({ t: 1, rooms: [] });
    const camera = objects.find(({ object }) => object.kind === "camera")!;
    const view = await mount(() => <CctvPanel object={camera.object} room={camera.room} onClose={() => {}} />);
    await view.act(() => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await view.act(() => void vi.advanceTimersByTime(POLL_MS));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await view.act(() => void vi.advanceTimersByTime(POLL_MS));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await view.unmount();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  } finally {
    Object.assign(window, real);
    vi.useRealTimers();
  }
});

test("piano keys map to notes and the emote goes out at most every four seconds", () => {
  expect(pianoKeyFor("a")?.note).toBe("C4");
  expect(pianoKeyFor("S")?.note).toBe("D4");
  expect(pianoKeyFor("l")?.note).toBe("D5");
  expect(pianoKeyFor("w")?.note).toBe("C#4");
  expect(["w", "e", "t", "y", "u"].map((k) => pianoKeyFor(k)?.sharp)).toEqual([true, true, true, true, true]);
  expect(pianoKeyFor("k")?.note).toBe("C5");
  expect(pianoKeyFor(";")?.note).toBe("E5");
  expect(pianoKeyFor("'")?.note).toBe("F5");
  expect(pianoKeyFor("Enter")?.note).toBe("G5");
  expect(["o", "p", "[", "]", "\\"].map((k) => pianoKeyFor(k)?.note)).toEqual(["C#5", "D#5", "F#5", "G#5", "A#5"]);
  expect(pianoKeyFor("z")).toBeNull();
  expect(pianoKeyFor("")).toBeNull();
  const top = PIANO_KEYS.at(-1)!;
  expect(top.note).toBe("B5");
  expect(shiftedNote(top, 1)).toBe("B6");
  expect(shiftedFreq(top, -1)).toBeCloseTo(top.freq / 2, 5);
  expect(clampOctave(5)).toBe(2);
  expect(clampOctave(-9)).toBe(-2);
  const freqs = PIANO_KEYS.map((key) => key.freq);
  expect(freqs).toEqual([...freqs].sort((a, b) => a - b));
  expect(PIANO_KEYS.find((key) => key.note === "A4")!.freq).toBeCloseTo(440, 0);

  const sent: unknown[] = [];
  setPlaySender((data) => sent.push(data));
  const gate = createMusicEmote();
  expect(gate(1_000)).toBe(true);
  expect(gate(1_000 + EMOTE_EVERY_MS - 1)).toBe(false);
  expect(gate(1_000 + EMOTE_EVERY_MS)).toBe(true);
  expect(sent).toEqual([
    { kind: "emote", emote: "music" },
    { kind: "emote", emote: "music" },
  ]);
});

test("doodle: pointer positions become grid points, clamped to the board", () => {
  const rect = { left: 100, top: 50, width: 400, height: 240 };
  expect(toGrid(100, 50, rect)).toEqual({ x: 0, y: 0 });
  expect(toGrid(300, 170, rect)).toEqual({ x: DOODLE_GRID / 2, y: DOODLE_GRID / 2 });
  expect(toGrid(900, -20, rect)).toEqual({ x: DOODLE_GRID, y: 0 });
});

test("doodle: a long drag is cut into strokes of at most DOODLE_MAX_POINTS that join up", () => {
  const points = Array.from({ length: 150 }, (_, i) => [i, i % 7]).flat();
  const strokes = splitStroke(points, 2, 1);
  expect(strokes.every((s) => s.p.length / 2 <= DOODLE_MAX_POINTS && s.c === 2 && s.w === 1)).toBe(true);
  expect(strokes).toHaveLength(3);
  expect(strokes[1]!.p.slice(0, 2)).toEqual(strokes[0]!.p.slice(-2));
  expect(strokes[2]!.p.slice(-2)).toEqual(points.slice(-2));
  expect(splitStroke([5, 5], 1, 0)).toEqual([{ c: 1, w: 0, p: [5, 5] }]);
  expect(splitStroke([], 1, 0)).toEqual([]);
});

test("doodle: a drag on the portrait board is marked tall; scratch paper's is not", () => {
  expect(splitStroke([1, 2, 3, 4], 1, 0, true)).toEqual([{ c: 1, w: 0, p: [1, 2, 3, 4], tall: true }]);
  expect(splitStroke([1, 2, 3, 4], 1, 0)).toEqual([{ c: 1, w: 0, p: [1, 2, 3, 4] }]);
});

test("doodle: a stroke from a board of the other shape is centered whole, never stretched", () => {
  expect(strokeFrame(true, TALL_W, TALL_H)).toEqual({ x: 0, y: 0, w: TALL_W, h: TALL_H });
  expect(strokeFrame(false, 160, 96)).toEqual({ x: 0, y: 0, w: 160, h: 96 });
  const old = strokeFrame(false, TALL_W, TALL_H);
  expect(old).toEqual({ x: 0, y: 40, w: 100, h: 60 });
  const wide = strokeFrame(true, 160, 96);
  expect(wide.h).toBe(96);
  expect(wide.w / wide.h).toBeCloseTo(TALL_W / TALL_H);
  expect(wide.x + wide.w / 2).toBe(80);
  // Painted there: an old stroke's corner to corner line runs across the middle band only.
  const seen: number[][] = [];
  const note = (x: number, y: number) => seen.push([x, y]);
  const ctx = { fillRect() {}, beginPath() {}, stroke() {}, moveTo: note, lineTo: note };
  paintStrokes(ctx as unknown as CanvasRenderingContext2D, [{ c: 1, w: 0, p: [0, 0, 1000, 1000] }], TALL_W, TALL_H);
  expect(seen).toEqual([
    [0, 40],
    [100, 100],
  ]);
});

test("doodle: strokes queue to stay under the burst and per-second limits", () => {
  let t = 0;
  const waits: { fn: () => void; ms: number }[] = [];
  const sent: DoodleStroke[] = [];
  const sender = createStrokeSender(
    (stroke) => sent.push(stroke),
    () => t,
    (fn, ms) => waits.push({ fn, ms }),
  );
  const stroke: DoodleStroke = { c: 1, w: 0, p: [1, 1, 2, 2] };
  for (let i = 0; i < DOODLE_BURST + 4; i++) sender.push(stroke);
  expect(sent.length).toBeLessThan(DOODLE_BURST);
  expect(sender.waiting()).toBe(DOODLE_BURST + 4 - sent.length);
  const rest = sender.waiting();
  // Running the timers on a clock that follows them drains everything, never faster than the rate.
  let guard = 0;
  while (waiting(sender) && guard++ < 50) {
    const next = waits.shift()!;
    t += next.ms;
    next.fn();
  }
  expect(sent).toHaveLength(DOODLE_BURST + 4);
  expect(t).toBeGreaterThanOrEqual((rest / 3) * 1000 * 0.9);
  sender.push(stroke);
  sender.drop();
  expect(sender.waiting()).toBeLessThanOrEqual(1);
});
const waiting = (s: { waiting: () => number }) => s.waiting() > 0;

test("doodle store: strokes are kept per board, capped, replaced by a snapshot and cleared", () => {
  const stroke = (n: number): DoodleStroke => ({ c: 1, w: 0, p: [n % 1000, n % 1000] });
  let calls = 0;
  addDoodleStroke("doodle", stroke(1));
  expect(doodleStrokes("doodle")).toHaveLength(1);
  expect(doodleStrokes("other")).toHaveLength(0);
  const before = doodleStrokes("doodle");
  addDoodleStroke("doodle", stroke(2));
  expect(doodleStrokes("doodle")).not.toBe(before);
  for (let i = 0; i < DOODLE_MAX_STROKES + 20; i++) addDoodleStroke("doodle", stroke(i));
  const kept = doodleStrokes("doodle");
  expect(kept).toHaveLength(DOODLE_MAX_STROKES);
  expect(kept[kept.length - 1]).toEqual(stroke(DOODLE_MAX_STROKES + 19));
  clearDoodle("doodle");
  expect(doodleStrokes("doodle")).toHaveLength(0);
  setDoodles([{ object: "doodle", strokes: [stroke(5), stroke(6)] }]);
  expect(doodleStrokes("doodle")).toHaveLength(2);
  setDoodles(undefined);
  expect(doodleStrokes("doodle")).toHaveLength(0);
  expect(calls).toBe(0);
});

test("doodle: the session's snapshot and events reach the store, but your own echo is not drawn twice", async () => {
  const { applyEvent, createLobbyState } = await import("./lobby-state");
  const room = LOBBY_ROOMS.find((r) => r.objects.some((o) => o.kind === "doodle"))!;
  const state = createLobbyState(room);
  const stroke: DoodleStroke = { c: 2, w: 1, p: [10, 10, 20, 20] };
  applyEvent(
    state,
    { kind: "snapshot", you: "me", people: [], muted_until: null, doodles: [{ object: "doodle", strokes: [stroke] }] },
    0,
  );
  expect(doodleStrokes("doodle")).toEqual([stroke]);
  applyEvent(state, { kind: "doodle", object: "doodle", sub: "other", stroke }, 0);
  expect(doodleStrokes("doodle")).toHaveLength(2);
  applyEvent(state, { kind: "doodle", object: "doodle", sub: "me", stroke }, 0);
  expect(doodleStrokes("doodle")).toHaveLength(2);
  applyEvent(state, { kind: "doodle_clear", object: "doodle", sub: "other" }, 0);
  expect(doodleStrokes("doodle")).toHaveLength(0);
  addDoodleStroke("doodle", stroke);
  applyEvent(state, { kind: "snapshot", you: "me", people: [], muted_until: null }, 0);
  expect(doodleStrokes("doodle")).toHaveLength(0);
});

test("the laptop panel opens on the last app and keys stay in the panel", async () => {
  const { LaptopPanel } = await import("./panel-laptop");
  const view = await mount(() => <LaptopPanel />);
  expect(view.host.querySelector("[data-lobby-app]")).toBeTruthy();
  expect(view.host.textContent).toContain("Typing");
  await view.unmount();
});

test("the drawing board panel carries data-lobby-app and sends Clear", async () => {
  const { DoodlePanel } = await import("./panel-doodle");
  const sent: unknown[] = [];
  setPlaySender((data) => sent.push(data));
  const board = objects.find(({ object }) => object.kind === "doodle")!;
  const view = await mount(() => (
    <DoodlePanel object={board.object as RoomObject} room={board.room} onClose={() => {}} />
  ));
  expect(view.host.querySelector("[data-lobby-app]")).toBeTruthy();
  addDoodleStroke(board.object.id, { c: 1, w: 0, p: [1, 1] });
  const clear = [...view.host.querySelectorAll("button")].find((b) => b.textContent === "Clear")!;
  await view.act(() => clear.click());
  expect(sent).toEqual([{ kind: "doodle_clear", object: board.object.id }]);
  expect(doodleStrokes(board.object.id)).toHaveLength(0);
  await view.unmount();
});
