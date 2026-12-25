import { LOBBY_ROOMS } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { createPanStore, createZoomStore } from "./camera";
import type { HudProps } from "./lobby-hud";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    SVGElement: window.SVGElement,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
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
// Loaded here, not in the first test: on a busy machine that alone can outlast a test's five seconds.
beforeAll(async () => {
  await Promise.all([import("react-dom/client"), import("./lobby-hud")]);
}, 60_000);
afterAll(() => window.close());

const room = LOBBY_ROOMS.find((candidate) => candidate.id === "hallway")!;

async function render(overrides: Partial<HudProps> = {}) {
  const [{ act, useState }, { createRoot }, { LobbyHud }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./lobby-hud"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let toggled = 0;
  const zoom = createZoomStore(1, () => {});

  function Harness() {
    const [open, setOpen] = useState(false);
    return (
      <LobbyHud
        room={room}
        count={3}
        link="good"
        hints
        bottom="4rem"
        clearLeft="0.75rem"
        clearRight="0.75rem"
        zoom={zoom}
        fullscreen={{ on: false, toggle: () => (toggled += 1) }}
        rooms={{
          open,
          onToggle: () => setOpen(!open),
          minimap: <i data-testid="minimap" />,
          startFolded: false,
        }}
        toast={null}
        todayBlocks={null}
        {...overrides}
      />
    );
  }

  await act(async () => root.render(<Harness />));
  const button = (label: string | RegExp) =>
    [...document.querySelectorAll("button")].find((element) =>
      typeof label === "string"
        ? element.getAttribute("aria-label") === label
        : label.test(element.getAttribute("aria-label") ?? ""),
    ) as unknown as HTMLButtonElement | undefined;
  return {
    host,
    act,
    button,
    zoom,
    toggled: () => toggled,
    unmount: () => act(async () => root.unmount()),
  };
}

test("one control: the room's name opens the rooms and the map, the minimap folds in under it", async () => {
  const { act, button, unmount } = await render();
  const control = button(/^Lobby, 3 of \d+ here\. Rooms and map$/)!;
  expect(control.getAttribute("aria-keyshortcuts")).toBe("M R");
  expect(control.getAttribute("aria-expanded")).toBe("false");
  await act(async () => control.click());
  expect(control.getAttribute("aria-expanded")).toBe("true");
  await act(async () => control.click());

  expect(document.querySelector("[data-testid=minimap]")).not.toBeNull();
  await act(async () => button("Hide the minimap")!.click());
  expect(document.querySelector("[data-testid=minimap]")).toBeNull();
  await unmount();
  // This browser remembers it.
  const again = await render();
  expect(document.querySelector("[data-testid=minimap]")).toBeNull();
  await again.act(async () => again.button("Show the minimap")!.click());
  expect(document.querySelector("[data-testid=minimap]")).not.toBeNull();
  await again.unmount();
});

test("without a minimap to show there is nothing to fold", async () => {
  const { button, unmount } = await render({
    rooms: { open: true, onToggle: () => {}, minimap: null, startFolded: false },
  });
  expect(button(/the minimap$/)).toBeUndefined();
  await unmount();
});

test("zoom and full screen sit over the room, small, top right", async () => {
  const { button, zoom, toggled, act, unmount } = await render();
  const group = document.querySelector('[role="group"][aria-label="Zoom"]')!;
  expect(group).not.toBeNull();
  const order = [...group.querySelectorAll("button")].map((element) => element.getAttribute("aria-label"));
  expect(order).toEqual(["Zoom out", "Reset zoom, now 100%", "Zoom in"]);
  for (const element of group.querySelectorAll("button")) expect(element.className).toMatch(/\bsize-8\b/);

  await act(async () => button("Zoom in")!.click());
  expect(zoom.get()).toBeGreaterThan(1);

  const full = button("Full screen")!;
  expect(full.getAttribute("aria-keyshortcuts")).toBe("F");
  await act(async () => full.click());
  expect(toggled()).toBe(1);
  await unmount();
});

test("the old toolbar buttons are gone from the room's overlay", async () => {
  const { button, unmount } = await render();
  expect(button("Rooms")).toBeUndefined();
  expect(button("Keyboard shortcuts")).toBeUndefined();
  await unmount();
});

test("the time of day is on the walls, not in a chip over the room", async () => {
  const { host, unmount } = await render();
  // Only the library's room pomodoro is a timer chip; the hallway has none and no local clock.
  expect(host.querySelector('[role="timer"]')).toBeNull();
  expect(host.textContent).not.toMatch(/🕒/);
  await unmount();
});

test("Recenter shows only while the room is dragged away from you, and brings the view back", async () => {
  const pan = createPanStore();
  const { button, act, unmount } = await render({ pan });
  expect(button("Recenter on you")).toBeUndefined();
  await act(async () => pan.set({ x: 200, y: 150 }));
  const recenter = button("Recenter on you")!;
  expect(recenter.getAttribute("aria-keyshortcuts")).toBe("C");
  await act(async () => recenter.click());
  expect(pan.get()).toBeNull();
  expect(button("Recenter on you")).toBeUndefined();
  await unmount();
});

test("the overlay offers nothing to do where you stand: that is the one prompt's job", async () => {
  const { host, unmount } = await render();
  const names = [...host.querySelectorAll("button")].map((element) => element.getAttribute("aria-label") ?? "");
  expect(names.some((name) => /^(Enter|Sit|Stand|Lie|Wake|Start a focus|Use the computer)/.test(name))).toBe(false);
  expect(host.textContent).not.toMatch(/\bEnter\b|Sit\b|Stand up|Lie down|Start a focus block/);
  await unmount();
});
