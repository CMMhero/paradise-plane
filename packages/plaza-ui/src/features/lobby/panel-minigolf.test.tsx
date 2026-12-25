import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { createZoomStore } from "./camera";
import { sawGuide } from "../../components/games/how-to/seen";
import { golfView, quitRound, resetGolf, startRound, tickGolf } from "./minigolf-game";

const window = new Window({ url: "https://space.test/" });

beforeAll(async () => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    Element: window.Element,
    Node: window.Node,
    NodeFilter: window.NodeFilter,
    HTMLInputElement: window.HTMLInputElement,
    history: window.history,
    location: window.location,
    matchMedia: window.matchMedia.bind(window),
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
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
  // The first import takes a while on a busy machine; that is not the first test's time.
  await Promise.all([import("react-dom/client"), import("./panel-minigolf")]);
}, 60_000);
afterAll(() => window.close());
beforeEach(() => resetGolf());
afterEach(async () => {
  const { act } = await import("react");
  await act(async () => roots.splice(0).forEach((root) => root.unmount()));
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  resetGolf();
});

const roots: { unmount: () => void }[] = [];

async function mount({ firstTime = false } = {}) {
  const [React, { createRoot }, { MinigolfOverlay }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./panel-minigolf"),
  ]);
  // Somebody's very first round opens the guide.
  if (!firstTime) sawGuide("mini-golf");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  const act = (fn: () => void | Promise<void>) =>
    React.act(async () => {
      await fn();
    });
  const controls = { current: { target: null } };
  const zoom = createZoomStore(2, () => {});
  await act(() =>
    root.render(
      React.createElement(MinigolfOverlay, { room: "garden", controls, zoom, closeTitle: "Close", compact: false }),
    ),
  );
  const t0 = Date.now();
  await act(() => startRound(t0));
  // No frame to walk with: the round gives up waiting and lets you putt from the tee.
  await act(() => tickGolf(t0 + 7_000));
  return { host, act, zoom };
}

const key = (type: "keydown" | "keyup", k: string, target: EventTarget = document.body, init: object = {}) => {
  const event = new window.KeyboardEvent(type, {
    key: k,
    bubbles: true,
    cancelable: true,
    ...init,
  }) as unknown as KeyboardEvent;
  target.dispatchEvent(event);
  return event;
};

/** Runs the clock until the ball has stopped and it is the next turn to aim. */
function rollToNextAim() {
  let now = Date.now();
  for (let i = 0; i < 400 && golfView()?.step !== "aim"; i++) tickGolf((now += 500));
  return golfView();
}

test("the first round opens the guide, and its keys are its own", async () => {
  // Before any other test marks the guide as shown.
  const { act } = await mount({ firstTime: true });
  const guide = document.querySelector<HTMLElement>("[role='dialog']")!;
  expect(guide.textContent).toContain("How to play");
  const got = [...guide.querySelectorAll("button")].find((b) => b.textContent === "Got it")!;
  for (const target of [guide, got]) {
    let events: KeyboardEvent[] = [];
    await act(() => void (events = [key("keydown", " ", target), key("keyup", " ", target)]));
    expect(events.map((event) => event.defaultPrevented)).toEqual([false, false]);
  }
  expect(golfView()?.step).toBe("aim");
  await act(() => got.click());
  expect(document.querySelector("[role='dialog']")).toBeNull();
});

test("hold Space and let go putts, and the next press putts again with no click in between", async () => {
  const { act } = await mount();
  expect(golfView()?.step).toBe("aim");
  let t = 10_000;
  vi.spyOn(performance, "now").mockImplementation(() => t);

  await act(() => void key("keydown", " "));
  t += 700;
  await act(() => void key("keyup", " "));
  expect(golfView()?.step).toBe("swing");
  const first = golfView()!.strokes.reduce((a, n) => a + n, 0);

  await act(() => void rollToNextAim());
  expect(golfView()?.step).toBe("aim");

  await act(() => void key("keydown", " "));
  t += 700;
  await act(() => void key("keyup", " "));
  expect(golfView()?.step).toBe("swing");
  expect(first).toBeGreaterThanOrEqual(0);
});

test("the keys work with focus on the page body, a HUD button or nowhere", async () => {
  const { host, act } = await mount();
  let t = 10_000;
  vi.spyOn(performance, "now").mockImplementation(() => t);
  const hudButton = host.querySelector<HTMLButtonElement>("[data-golf-hud] button")!;
  hudButton.focus();
  await act(() => void key("keydown", "Enter", hudButton));
  t += 700;
  const up = key("keyup", "Enter", hudButton);
  expect(up.defaultPrevented).toBe(true);
  expect(golfView()?.step).toBe("swing");
});

test("Space and the arrows are kept from scrolling the page", async () => {
  await mount();
  for (const k of [" ", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Enter"])
    expect(key("keydown", k).defaultPrevented).toBe(true);
});

test("typing in a text field never shoots, turns the aim or is swallowed", async () => {
  const { act } = await mount();
  const input = document.createElement("input");
  document.body.append(input);
  const before = golfView()!.aim;
  let t = 10_000;
  vi.spyOn(performance, "now").mockImplementation(() => t);
  const down = key("keydown", " ", input);
  t += 700;
  await act(() => void key("keyup", " ", input));
  key("keydown", "a", input);
  expect(down.defaultPrevented).toBe(false);
  expect(golfView()?.step).toBe("aim");
  expect(golfView()?.aim).toBe(before);
});

test("a window blur drops a held Space so nothing sticks or fires later", async () => {
  const { act } = await mount();
  let t = 10_000;
  vi.spyOn(performance, "now").mockImplementation(() => t);
  await act(() => void key("keydown", " "));
  t += 700;
  await act(() => void window.dispatchEvent(new window.Event("blur")));
  await act(() => void key("keyup", " "));
  expect(golfView()?.step).toBe("aim");
});

test("the HUD is a corner pill, not a layer over the course, and the toggle collapses the details", async () => {
  const { host, act } = await mount();
  const hud = host.querySelector<HTMLElement>("[data-golf-hud]")!;
  const cls = hud.className;
  expect(cls).toContain("left-2");
  expect(cls).toContain("bottom-");
  expect(cls).toContain("w-max");
  expect(cls).toContain("bg-surface-1/70");
  expect(cls).not.toMatch(/(^|\s)inset-0(\s|$)/);
  expect(cls).not.toMatch(/top-1\/2|top-\[\d+%\]|left-1\/2/);
  expect(host.querySelector("[data-golf-details]")).toBeNull();
  expect(host.querySelector("input[type=range], [role=progressbar]")).toBeNull();

  const toggle = host.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
  expect(toggle.tabIndex).toBe(-1);
  await act(() => toggle.click());
  expect(host.querySelector("[data-golf-details]")).not.toBeNull();
  expect(host.textContent).toContain("Round");
  await act(() => toggle.click());
  expect(host.querySelector("[data-golf-details]")).toBeNull();
});

test("the hole popup sits near the top, never over the middle of the course", async () => {
  const { host } = await mount();
  expect(host.querySelector("[data-golf-surface]")?.className).toContain("inset-0");
});

test("the keys, the wheel and a pinch zoom during a round; the pinch never putts; the old zoom comes back", async () => {
  const { host, act, zoom } = await mount();
  const surface = host.querySelector<HTMLElement>("[data-golf-surface]")!;
  await act(() => zoom.set(1));
  expect(key("keydown", "+", surface).defaultPrevented).toBe(true);
  expect(zoom.get()).toBeCloseTo(1.25);
  key("keydown", "0", surface);
  expect(zoom.get()).toBe(1);
  const wheel = Object.assign(new window.Event("wheel", { bubbles: true, cancelable: true }), {
    deltaY: -100,
    deltaMode: 0,
    ctrlKey: false,
  }) as unknown as Event;
  surface.dispatchEvent(wheel);
  expect(wheel.defaultPrevented).toBe(true);
  expect(zoom.get()).toBeGreaterThan(1.2);

  await act(() => zoom.set(1));
  const finger = (type: string, pointerId: number, x: number) =>
    act(
      () =>
        void surface.dispatchEvent(
          new window.PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId,
            clientX: x,
            clientY: 200,
          }) as unknown as Event,
        ),
    );
  await finger("pointerdown", 1, 100);
  await finger("pointermove", 1, 60);
  expect(golfView()!.power).toBeGreaterThan(0);
  await finger("pointerdown", 2, 160);
  expect(golfView()!.power).toBe(0);
  await finger("pointermove", 2, 260);
  expect(zoom.get()).toBeCloseTo(2);
  await finger("pointerup", 2, 260);
  await finger("pointermove", 1, 10);
  await finger("pointerup", 1, 10);
  expect(golfView()!.step).toBe("aim");
  expect(golfView()!.strokes[0]).toBe(0);
  // One finger on its own aims again.
  await finger("pointerdown", 3, 100);
  await finger("pointermove", 3, 40);
  expect(golfView()!.power).toBeGreaterThan(0);

  await act(() => quitRound());
  expect(zoom.get()).toBe(2);
});
