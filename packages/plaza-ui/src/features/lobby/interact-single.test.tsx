import { LOBBY_ROOMS, roomById } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { createPanStore, createZoomStore } from "./camera";
import { createInteractStore } from "./interact-store";
import { collectTargets, type CollectInput, type InteractTarget } from "./interact-targets";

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
  Object.assign(window, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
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

const pantry = roomById("pantry");
const coffee = pantry.objects.find((object) => object.id === "coffee")!;
const hallway = roomById("hallway");
const door = hallway.doors[0]!;
const seats = LOBBY_ROOMS.flatMap((room) => room.seats.map((seat) => ({ room, seat })));
const desk = seats.find(({ seat }) => seat.kind === "desk")!;
const chair = seats.find(({ seat }) => seat.kind !== "desk" && seat.kind !== "bed" && seat.kind !== "hammock")!;

const base: Omit<CollectInput, "room" | "pos"> = { seat: null, taken: new Set(), people: [], pets: [] };

/** Everything the old action bar could show, each as the situation that made it appear. */
const situations: { name: string; input: CollectInput; kind: InteractTarget["kind"] }[] = [
  {
    name: "a door",
    input: { ...base, room: hallway, pos: { x: door.x + door.w / 2, y: door.y + door.h / 2 } },
    kind: "door",
  },
  { name: "an object", input: { ...base, room: pantry, pos: coffee.stand }, kind: "object" },
  { name: "a free seat", input: { ...base, room: chair.room, pos: chair.seat }, kind: "seat" },
  {
    name: "a seat you are on",
    input: { ...base, room: desk.room, pos: desk.seat, seat: desk.seat },
    kind: "stand",
  },
  {
    name: "a desk computer",
    input: { ...base, room: desk.room, pos: desk.seat, seat: desk.seat, computer: "Use the computer" },
    kind: "computer",
  },
  {
    name: "a focus block",
    input: { ...base, room: desk.room, pos: desk.seat, seat: desk.seat, focus: true },
    kind: "focus",
  },
];

async function mountBoth(targets: InteractTarget[], selectedId: string) {
  const [{ act }, { createRoot }, { LobbyHud }, { InteractPrompt }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./lobby-hud"),
    import("./interact-prompt"),
  ]);
  const store = createInteractStore();
  store.publish(targets, selectedId);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <>
        <InteractPrompt store={store} hidden={false} coarse={false} onActivate={() => {}} onSelect={() => {}} />
        <LobbyHud
          room={hallway}
          count={1}
          online
          muted={false}
          link="good"
          hints
          bottom="4rem"
          clearLeft="0.75rem"
          clearRight="0.75rem"
          zoom={createZoomStore(1, () => {})}
          pan={createPanStore()}
          fullscreen={{ on: false, toggle: () => {} }}
          rooms={{ open: false, onOpenChange: () => {}, counts: {}, onPick: () => {} }}
          toast={null}
          todayBlocks={null}
          interactWith={null}
          onInteract={() => {}}
          onCloseInteract={() => {}}
        />
      </>,
    ),
  );
  return { host, unmount: () => act(async () => root.unmount()) };
}

for (const { name, input, kind } of situations) {
  test(`${name} shows one prompt: the floating one, and no button for it in the overlay`, async () => {
    const targets = collectTargets(input);
    const selected = targets.find((target) => target.kind === kind);
    expect(selected, `a ${kind} target is offered`).toBeDefined();
    const { host, unmount } = await mountBoth(targets, selected!.id);
    expect(host.querySelectorAll("[data-interact-prompt]")).toHaveLength(1);
    // The action's words appear on exactly one button in the whole page.
    const named = [...host.querySelectorAll("button")].filter((button) =>
      (button.getAttribute("aria-label") ?? button.textContent ?? "").includes(selected!.label),
    );
    expect(named).toHaveLength(1);
    expect(named[0]!.closest("[data-interact-prompt]")).not.toBeNull();
    await unmount();
  });
}
