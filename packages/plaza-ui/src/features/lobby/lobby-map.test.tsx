import { LOBBY_ROOMS } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";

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
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  // happy-dom lays nothing out: say the dialog is wide, so every floor is drawn side by side.
  Object.defineProperty(window.HTMLElement.prototype, "clientWidth", { get: () => 900, configurable: true });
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

const EMOJI = /\p{Extended_Pictographic}/u;

test("the map draws each room as a picture and marks places as labelled pins, with no emoji", async () => {
  const [{ act }, { createRoot }, { LobbyMap }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./lobby-map"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const gone: unknown[] = [];
  await act(async () =>
    root.render(
      <LobbyMap
        open
        onClose={() => {}}
        room="hallway"
        you="me"
        counts={{ hallway: 2 }}
        online={[]}
        visited={new Set()}
        positionOf={() => null}
        onGo={(target) => (gone.push(target), true)}
      />,
    ),
  );
  const map = document.querySelector("[data-lobby-map]")!;
  // Wide dialog: every floor is drawn, so every room has a tile with a canvas picture in it.
  for (const room of LOBBY_ROOMS) {
    const tile = map.querySelector(`[data-room="${room.id}"]`);
    expect(tile, room.id).not.toBeNull();
    expect(tile!.querySelector(`canvas[data-room-thumb="${room.id}"]`), room.id).not.toBeNull();
  }
  const pins = [...map.querySelectorAll('[role="img"][aria-label]')].filter((element) => element.tagName === "SPAN");
  expect(pins.length).toBeGreaterThan(5);
  // No emoji anywhere in the map's text or labels (tiles, pins, legend, list).
  const text = `${map.textContent} ${[...map.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).join(" ")}`;
  expect(text).not.toMatch(EMOJI);
  // The list is the keyboard way in: a room row is a real button and starts the walk.
  const row = [...map.querySelectorAll('ul[aria-label="Rooms"] button')].find((button) =>
    button.textContent?.includes("Lounge"),
  );
  await act(async () => (row as unknown as HTMLButtonElement).click());
  expect(gone).toHaveLength(1);
  await act(async () => root.unmount());
});
