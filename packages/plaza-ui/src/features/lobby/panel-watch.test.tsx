import { roomById, type WatchState } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { applyWatchEvent, noteWatchRefusal, resetWatch, setWatchDock, watchDock } from "./watch-store";
import { resetPlay, setPlaySender } from "./world-play";
import { YT_STATE } from "./youtube-api";

/** The Watch panel and mini player against a mocked YouTube IFrame API. */

const { loadMock, createMock, viewMock } = vi.hoisted(() => ({
  loadMock: vi.fn(),
  createMock: vi.fn(),
  viewMock: vi.fn(),
}));
vi.mock("./youtube-api", async (original) => ({
  ...(await original<typeof import("./youtube-api")>()),
  loadYouTubeApi: loadMock,
  createYouTubePlayer: createMock,
}));
vi.mock("./use-lobby-session", () => ({ useLobbyView: viewMock, lobbySession: () => ({ publish: () => true }) }));
vi.mock("../../hooks/use-me", () => ({ useMe: () => ({ data: { role: "member" } }) }));

const window = new Window({ url: "https://space.test/" });
beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    HTMLFormElement: window.HTMLFormElement,
    HTMLInputElement: window.HTMLInputElement,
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
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

const sent: unknown[] = [];
type Fake = { state: number; calls: string[]; events: { onReady: () => void; onStateChange: (s: number) => void } };
let fake: Fake | null = null;

beforeEach(() => {
  sent.length = 0;
  setPlaySender((data) => sent.push(data));
  window.localStorage.clear();
  viewMock.mockReturnValue({
    you: "budi",
    mutedUntil: null,
    people: [
      { sub: "ana", name: "Ana" },
      { sub: "budi", name: "Budi" },
    ],
  });
  loadMock.mockResolvedValue({});
  createMock.mockImplementation((_yt, _el, _id, events) => {
    const player: Fake = { state: YT_STATE.UNSTARTED, calls: [], events };
    fake = player;
    return {
      loadVideoById: () => player.calls.push("load"),
      cueVideoById: () => player.calls.push("cue"),
      playVideo: () => player.calls.push("play"),
      pauseVideo: () => player.calls.push("pause"),
      seekTo: (s: number) => player.calls.push(`seek ${Math.round(s)}`),
      getCurrentTime: () => 0,
      getDuration: () => 0,
      getPlayerState: () => player.state,
      setVolume: () => {},
      mute: () => {},
      unMute: () => {},
      destroy: () => player.calls.push("destroy"),
    };
  });
});
afterEach(() => {
  vi.useRealTimers();
  resetWatch();
  resetPlay();
  fake = null;
  loadMock.mockReset();
  createMock.mockReset();
});

const lounge = roomById("lounge");
const tv = lounge.objects.find((object) => object.id === "tv")!;
const playing = (patch: Partial<WatchState> = {}): WatchState => ({
  object: "tv",
  current: { uid: "u1", id: "dQw4w9WgXcQ", start: 0, title: "A song", by: "ana", by_name: "Ana" },
  queue: [{ uid: "u2", id: "aaaaaaaaaaa", start: 0, title: null, by: "budi", by_name: "Budi" }],
  playing: true,
  started_at: Date.now() - 30_000,
  position: 0,
  votes: [],
  watchers: ["ana"],
  ...patch,
});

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

test("nothing loads from YouTube until the person agrees, and the answer is remembered", async () => {
  applyWatchEvent(playing(), Date.now(), Date.now());
  const { WatchPanel } = await import("./panel-watch");
  const view = await mount((React) => React.createElement(WatchPanel, { object: tv, room: lounge, onClose: () => {} }));
  expect(view.host.textContent).toContain("This loads YouTube. Continue?");
  expect(view.host.textContent).toContain("A song");
  expect(view.host.textContent).toContain("Added by Ana");
  expect(view.host.textContent).toContain("Up next (1/10)");
  expect(view.host.textContent).toContain("Watching: 1 person · Ana");
  expect(loadMock).not.toHaveBeenCalled();
  expect(sent).toEqual([]);
  // Budi did not add what is on: no pause or skip, only the vote.
  expect(button(view.host, "Pause")).toBeUndefined();
  expect(button(view.host, "Vote skip 0/1")).toBeDefined();

  await view.act(() => button(view.host, "Continue")!.click());
  await view.act(async () => {});
  expect(window.localStorage.getItem("plaza.lobby.watch.consent")).toBe("yes");
  expect(loadMock).toHaveBeenCalledTimes(1);
  expect(createMock).toHaveBeenCalledTimes(1);
  expect(createMock.mock.calls[0]![2]).toBe("dQw4w9WgXcQ");
  expect(sent).toContainEqual({ kind: "watch_join", object: "tv", on: true });

  // Closing the panel destroys the player and leaves the video: no sound left behind.
  await view.unmount();
  expect(fake?.calls).toContain("destroy");
  expect(sent.at(-1)).toEqual({ kind: "watch_join", object: "tv", on: false });
});

test("autoplay blocked: Click to join appears and plays inside the click", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout", "Date"] });
  window.localStorage.setItem("plaza.lobby.watch.consent", "yes");
  applyWatchEvent(playing(), Date.now(), Date.now());
  const { WatchScreen } = await import("./watch-screen");
  const view = await mount((React) => React.createElement(WatchScreen, { object: "tv" }));
  await view.act(async () => {});
  await view.act(() => fake!.events.onReady());
  expect(fake!.calls[0]).toBe("load");
  // The browser never starts it.
  await view.act(() => void vi.advanceTimersByTime(4_000));
  const join = button(view.host, "Click to join the video");
  expect(join).toBeDefined();
  fake!.calls.length = 0;
  await view.act(() => {
    join!.click();
    fake!.state = YT_STATE.PLAYING;
    fake!.events.onStateChange(YT_STATE.PLAYING);
  });
  expect(fake!.calls).toEqual(["seek 34", "play"]);
  expect(button(view.host, "Click to join the video")).toBeUndefined();
  await view.unmount();
});

test("a link is checked before it is sent; refusals from the server show under the box", async () => {
  const { WatchPanel } = await import("./panel-watch");
  const view = await mount((React) => React.createElement(WatchPanel, { object: tv, room: lounge, onClose: () => {} }));
  expect(view.host.textContent).toContain("Nothing is on");
  const input = view.host.querySelector("input")!;
  const type = async (value: string) => {
    const { act } = await import("react");
    await act(async () => {
      // oxlint-disable-next-line typescript/unbound-method -- called with .call on the input
      const { set } = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!;
      set!.call(input, value);
      input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
    });
  };
  await type("https://evil.example/watch?v=dQw4w9WgXcQ");
  await view.act(() => button(view.host, "Play")!.click());
  expect(view.host.textContent).toContain("That is not a YouTube video link.");
  expect(sent).toEqual([]);
  await type("https://youtu.be/dQw4w9WgXcQ?t=42");
  await view.act(() => button(view.host, "Play")!.click());
  expect(sent).toEqual([{ kind: "watch_add", object: "tv", link: "https://youtu.be/dQw4w9WgXcQ?t=42" }]);
  await view.act(() => noteWatchRefusal("tv", "too_many", Date.now() + 1));
  expect(view.host.textContent).toContain("You already have 3 videos waiting.");
  await view.unmount();
});

test("the mini player closes when the room changes and the panel takes it back", async () => {
  applyWatchEvent(playing(), Date.now(), Date.now());
  const { WatchDock } = await import("./watch-dock");
  setWatchDock({ room: "lounge", object: "tv" });
  const props = { room: "lounge" as const, bottom: "0px", onOpen: () => {} };
  const view = await mount((React) => React.createElement(WatchDock, props));
  expect(view.host.textContent).toContain("A song");
  await view.unmount();
  const moved = await mount((React) => React.createElement(WatchDock, { ...props, room: "hallway" as const }));
  expect(watchDock()).toBeNull();
  expect(moved.host.textContent).toBe("");
  await moved.unmount();

  setWatchDock({ room: "lounge", object: "tv" });
  const { WatchPanel } = await import("./panel-watch");
  const panel = await mount((React) =>
    React.createElement(WatchPanel, { object: tv, room: lounge, onClose: () => {} }),
  );
  expect(watchDock()).toBeNull();
  await panel.unmount();
});
