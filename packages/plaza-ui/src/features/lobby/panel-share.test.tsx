import { roomById, type ShareState } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { FakePeer, FakeStream, FakeTrack } from "./share-fakes.test-util";
import type { PeerFactory } from "./share-peers";
import { applyShareEvent, resetShareStore, setShares, shareDock } from "./share-store";

/** The Share panel and its dock in each state, against a controller with a fake picker. */

const { viewMock, roleMock, holder } = vi.hoisted(() => ({
  viewMock: vi.fn(),
  roleMock: vi.fn(() => "member"),
  holder: { controller: null as null | import("./share").ShareController },
}));
vi.mock("./use-lobby-session", () => ({ useLobbyView: viewMock, lobbySession: () => ({ publish: () => true }) }));
vi.mock("../../hooks/use-me", () => ({ useMe: () => ({ data: { role: roleMock() } }) }));
vi.mock("./share", async (original) => {
  const actual = await original<typeof import("./share")>();
  const { useSyncExternalStore } = await import("react");
  return {
    ...actual,
    shareController: () => holder.controller!,
    useShareLocal: () => useSyncExternalStore(holder.controller!.subscribe, () => holder.controller!.local),
  };
});

const window = new Window({ url: "https://space.test/" });
beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLVideoElement: window.HTMLVideoElement,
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
    MediaStream: FakeStream,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  // happy-dom only takes its own MediaStream here; the fakes stand in.
  let source: unknown = null;
  Object.defineProperty(window.HTMLMediaElement.prototype, "srcObject", {
    configurable: true,
    get: () => source,
    set: (value: unknown) => {
      source = value;
    },
  });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());
// The panel pulls in the whole UI kit: load it once, outside any test's time limit.
beforeAll(async () => {
  await Promise.all([import("./panel-share"), import("./share-dock"), import("react-dom/client")]);
}, 60_000);

const meeting = roomById("meeting");
const screen = meeting.objects.find((object) => object.kind === "meetingscreen")!;
const podium = meeting.objects.find((object) => object.kind === "meetingpodium")!;
const sent: Record<string, unknown>[] = [];
let picker: ReturnType<typeof vi.fn>;

async function controllerWith(getDisplayMedia: boolean) {
  const { createShareController } = await import("./share");
  holder.controller?.dispose();
  holder.controller = createShareController({
    send: (data) => void sent.push(data as Record<string, unknown>),
    getDisplayMedia: getDisplayMedia ? (picker as never) : null,
    createPeer: ((config: RTCConfiguration) => new FakePeer(config)) as unknown as PeerFactory,
    fetchIce: async () => [],
  });
}

const share = (patch: Partial<ShareState> = {}): ShareState => ({
  object: "screen",
  sid: "s1",
  presenter: "ana",
  presenter_name: "Ana",
  since: 1,
  paused: false,
  viewers: [],
  request: null,
  ...patch,
});

beforeEach(async () => {
  sent.length = 0;
  window.localStorage.clear();
  roleMock.mockReturnValue("member");
  picker = vi.fn(async () => new FakeStream([new FakeTrack("video")]));
  viewMock.mockReturnValue({
    you: "budi",
    room: "meeting",
    mutedUntil: null,
    people: [
      { sub: "ana", name: "Ana" },
      { sub: "budi", name: "Budi" },
      { sub: "cici", name: "Cici" },
    ],
  });
  resetShareStore();
  setShares([], { room: "meeting", you: "budi", t: Date.now(), now: Date.now() });
  await controllerWith(true);
});
afterEach(() => holder.controller?.dispose());

async function mount(node: (React: typeof import("react")) => import("react").ReactNode) {
  const [React, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => root.render(node(React)));
  return {
    host,
    act: (fn: () => void | Promise<void>) => React.act(async () => fn()),
    unmount: () => React.act(async () => root.unmount()).then(() => host.remove()),
  };
}
const button = (host: HTMLElement, text: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(text)) as HTMLButtonElement | undefined;
async function panel(object = screen) {
  const { SharePanel } = await import("./panel-share");
  return mount((React) => React.createElement(SharePanel, { object, room: meeting, onClose: () => {} }));
}

test("idle: the privacy notice comes once before the browser's picker, then the share starts", async () => {
  const { SHARE_NOTICE } = await import("./panel-share");
  const view = await panel(podium);
  expect(view.host.textContent).toContain("Nobody is sharing right now.");
  expect(view.host.textContent).toContain("pick a single window");
  await view.act(() => button(view.host, "Share screen")!.click());
  expect(view.host.textContent).toContain(SHARE_NOTICE);
  expect(picker).not.toHaveBeenCalled();
  await view.act(() => button(view.host, "Continue")!.click());
  expect(picker).toHaveBeenCalledTimes(1);
  expect(sent).toEqual([{ kind: "share_start", object: "screen" }]);
  expect(window.localStorage.getItem("plaza.lobby.share.notice")).toBe("yes");
  await view.unmount();
});

test("a browser that cannot share says so and offers no Share button that works", async () => {
  await controllerWith(false);
  const view = await panel();
  expect(button(view.host, "Share screen")!.disabled).toBe(true);
  expect(view.host.textContent).toContain("phones and tablets cannot");
  await view.unmount();
});

test("muted people cannot present", async () => {
  viewMock.mockReturnValue({ ...viewMock(), mutedUntil: new Date(Date.now() + 60_000).toISOString() });
  const view = await panel();
  expect(button(view.host, "Share screen")!.disabled).toBe(true);
  expect(view.host.textContent).toContain("You are muted");
  await view.unmount();
});

test("someone else presents: name, take over, stop watching, mini player; only a moderator stops it", async () => {
  applyShareEvent(share({ viewers: ["budi"] }), Date.now(), Date.now());
  const view = await panel();
  expect(view.host.textContent).toContain("Presenting now");
  expect(view.host.textContent).toContain("Ana");
  expect(view.host.textContent).toContain("Watching (1/8)");
  expect(button(view.host, "Take over")).toBeDefined();
  expect(button(view.host, "Stop this share")).toBeUndefined();
  await view.act(() => button(view.host, "Stop watching")!.click());
  expect(sent.at(-1)).toEqual({ kind: "share_watch", object: "screen", sid: "s1", on: false });
  expect(view.host.textContent).toContain("You stopped watching.");
  expect(button(view.host, "Watch again")).toBeDefined();
  await view.act(() => button(view.host, "Mini player")!.click());
  expect(shareDock()).toEqual({ room: "meeting", object: "screen" });
  await view.unmount();

  roleMock.mockReturnValue("admin");
  const modView = await panel();
  await modView.act(() => button(modView.host, "Stop this share")!.click());
  expect(sent.at(-1)).toEqual({ kind: "share_stop", object: "screen", sid: "s1" });
  await modView.unmount();
});

test("presenting: pause, stop, and a take-over ask to answer, also in the persistent bar", async () => {
  viewMock.mockReturnValue({ ...viewMock(), you: "ana" });
  setShares([], { room: "meeting", you: "ana", t: Date.now(), now: Date.now() });
  window.localStorage.setItem("plaza.lobby.share.notice", "yes");
  const view = await panel();
  await view.act(() => button(view.host, "Share screen")!.click());
  await view.act(() =>
    applyShareEvent(share({ request: { by: "cici", name: "Cici", at: Date.now() } }), Date.now(), Date.now()),
  );
  expect(view.host.textContent).toContain("You are sharing");
  expect(view.host.textContent).toContain("Cici asks to take over the screen.");
  await view.act(() => button(view.host, "Pause sharing")!.click());
  expect(sent.at(-1)).toEqual({ kind: "share_pause", object: "screen", sid: "s1", paused: true });

  const { ShareDock } = await import("./share-dock");
  const dock = await mount((React) =>
    React.createElement(ShareDock, { room: "meeting", bottom: "0px", onOpen: () => {} }),
  );
  expect(dock.host.textContent).toContain("You are sharing (paused)");
  await dock.act(() => button(dock.host, "Hand over")!.click());
  expect(sent.at(-1)).toEqual({ kind: "share_handover", object: "screen", sid: "s1", accept: true });
  await dock.act(() => button(dock.host, "Stop")!.click());
  expect(sent.at(-1)).toEqual({ kind: "share_stop", object: "screen", sid: "s1" });
  expect(dock.host.textContent).not.toContain("You are sharing");
  await dock.unmount();
  await view.unmount();
});

test("the mini player closes when you leave the room", async () => {
  applyShareEvent(share({ viewers: ["budi"] }), Date.now(), Date.now());
  const { setShareDock } = await import("./share-store");
  setShareDock({ room: "meeting", object: "screen" });
  const { ShareDock } = await import("./share-dock");
  const React = await import("react");
  const dock = await mount(() => React.createElement(ShareDock, { room: "office", bottom: "0px", onOpen: () => {} }));
  expect(shareDock()).toBeNull();
  expect(dock.host.textContent).toBe("");
  await dock.unmount();
});
