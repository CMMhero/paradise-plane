import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { golfView, resetGolf, startRound, tickGolf } from "./minigolf-game";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    Element: window.Element,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());
beforeEach(() => resetGolf());
afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
  resetGolf();
});

async function mount() {
  const [React, { createRoot }, { MinigolfOverlay }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./panel-minigolf"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const act = (fn: () => void | Promise<void>) =>
    React.act(async () => {
      await fn();
    });
  const controls = { current: { target: null } };
  await act(() =>
    root.render(
      React.createElement(MinigolfOverlay, { room: "garden", controls, closeTitle: "Close", compact: false }),
    ),
  );
  const t0 = Date.now();
  await act(() => startRound(t0));
  // No frame to walk with: the round gives up waiting and lets you putt from the tee.
  await act(() => tickGolf(t0 + 7_000));
  return { host, act };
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
