import { LOBBY_ROOMS } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

vi.setConfig({ testTimeout: 30_000 });
import { createAppFocus, escapeAction, mayFocusRoom, modalOpen, topLayer } from "./lobby-layers";
import { objectAction } from "./world-objects";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    HTMLCanvasElement: window.HTMLCanvasElement,
    HTMLInputElement: window.HTMLInputElement,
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
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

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

/** A close button a person can see: present, and not inside anything hidden. */
function visibleClose(root: ParentNode): HTMLButtonElement | null {
  const button = root.querySelector<HTMLButtonElement>("button[aria-label='Close']");
  if (!button) return null;
  for (let node: Element | null = button; node; node = node.parentElement)
    if (node.classList.contains("hidden") || node.hasAttribute("hidden")) return null;
  return button;
}

const key = (target: EventTarget | null, patch: Partial<KeyboardEvent> = {}) => ({
  key: "Escape",
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  defaultPrevented: false,
  target,
  ...patch,
});

test("Escape closes from anywhere in the stage, panel apps included, and leaves a text field first", () => {
  const stage = document.createElement("div");
  stage.innerHTML = `<div data-lobby-app><button id="b">x</button><input id="i" /><div id="ce" contenteditable="true"></div></div><canvas></canvas>`;
  document.body.append(stage);
  const outside = document.createElement("div");
  outside.innerHTML = `<button id="space">Space modal</button>`;
  document.body.append(outside);

  expect(escapeAction(key(stage.querySelector("#b")), stage)).toBe("close");
  expect(escapeAction(key(stage.querySelector("canvas")), stage)).toBe("close");
  expect(escapeAction(key(document.body), stage)).toBe("close");
  expect(escapeAction(key(null), stage)).toBe("close");
  expect(escapeAction(key(stage.querySelector("#i")), stage)).toBe("leave-field");
  expect(escapeAction(key(stage.querySelector("#ce")), stage)).toBe("leave-field");
  // Space's own modals and menus, outside the stage, keep their Escape.
  expect(escapeAction(key(outside.querySelector("#space")), stage)).toBeNull();
  // A layer that used it already (Radix, the chat box, the emote picker, the person card).
  expect(escapeAction(key(stage.querySelector("#b"), { defaultPrevented: true }), stage)).toBeNull();
  expect(escapeAction(key(stage.querySelector("#b"), { key: "e" }), stage)).toBeNull();
  expect(escapeAction(key(stage.querySelector("#b"), { ctrlKey: true }), stage)).toBeNull();
  stage.remove();
  outside.remove();
});

test("the app focus flag clears when focus goes back to the room after a panel closes", () => {
  const stage = document.createElement("div");
  stage.innerHTML = `<div data-lobby-app><button id="close">Close</button></div><canvas tabindex="0"></canvas>`;
  const focus = createAppFocus();
  // Tapping the panel's close button: inside the app.
  expect(focus.pointerDown(stage.querySelector("#close"))).toBe(true);
  // close() focuses the room: the keys are the room's again, without another click.
  expect(focus.focusIn(stage.querySelector("canvas"))).toBe(false);
  expect(focus.active).toBe(false);
  expect(focus.focusIn(stage.querySelector("#close"))).toBe(true);
  expect(focus.pointerDown(stage.querySelector("canvas"))).toBe(false);
});

test("a press outside closes a transient layer; inside, or on its toggle, it does not", async () => {
  const { useOutsideClose } = await import("./lobby-layers");
  let closed = 0;
  const { useRef } = await import("react");
  function Scene() {
    const ref = useRef<HTMLDivElement>(null);
    useOutsideClose(ref, () => closed++, { ignore: "[data-toggle]" });
    return (
      <div>
        <div ref={ref}>
          <button id="inside">in</button>
        </div>
        <button data-toggle id="toggle">
          toggle
        </button>
        <canvas id="room" />
      </div>
    );
  }
  const view = await mount(() => <Scene />);
  const press = (id: string) =>
    view.act(() =>
      view.host.querySelector(`#${id}`)!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })),
    );
  await press("inside");
  await press("toggle");
  expect(closed).toBe(0);
  await press("room");
  expect(closed).toBe(1);
  await view.unmount();
});

const object = LOBBY_ROOMS.flatMap((room) => room.objects.map((entry) => ({ room, entry }))).find(
  ({ entry }) => entry.kind === "screen",
)!;

for (const compact of [false, true])
  test(`an object panel has a visible close button${compact ? " on a short stage (phone on its side)" : ""}`, async () => {
    const { ObjectPanel } = await import("./object-panel");
    let closed = 0;
    const view = await mount(() => (
      <ObjectPanel
        object={object.entry}
        room={object.room}
        onClose={() => closed++}
        closeTitle="Close"
        compact={compact}
      />
    ));
    const button = visibleClose(view.host);
    expect(button).not.toBeNull();
    await view.act(() => button!.click());
    expect(closed).toBe(1);
    await view.unmount();
  });

for (const compact of [false, true])
  test(`a work panel has a visible close button${compact ? " on a short stage (phone on its side)" : ""}`, async () => {
    const { WorkPanel } = await import("./boards/work-panel");
    let closed = 0;
    const view = await mount(() => (
      <WorkPanel tool="create" onClose={() => closed++} closeTitle="Close" compact={compact} />
    ));
    const button = visibleClose(view.host);
    expect(button).not.toBeNull();
    await view.act(() => button!.click());
    expect(closed).toBe(1);
    await view.unmount();
  });

test("the panel header keeps its close button on a short stage, 44px on touch", async () => {
  const { PanelHeader } = await import("./panel-header");
  const view = await mount(() => (
    <PanelHeader heading="Look and settings" onClose={() => {}} closeTitle="Close (Esc)" compact />
  ));
  const button = visibleClose(view.host);
  expect(button?.className).toContain("pointer-coarse:size-11");
  expect(button?.getAttribute("aria-keyshortcuts")).toBe("Escape");
  await view.unmount();
});

test("the room takes focus on open, after a layer closes and after a room change, never out of a field or a modal", () => {
  const stage = document.createElement("div");
  stage.innerHTML = `<canvas tabindex="0"></canvas><button id="chip">Room</button><input id="chat" /><aside><button id="go">Go</button></aside>`;
  const space = document.createElement("div");
  space.innerHTML = `<a id="nav" href="#lobby">Lobby</a><input id="search" />`;
  document.body.append(stage, space);
  const focus = (selector: string) => document.querySelector<HTMLElement>(selector)!.focus();

  // Nothing focused (focus fell to <body> with a closed panel): every reason takes it.
  (document.activeElement as HTMLElement | null)?.blur();
  for (const reason of ["mount", "lost", "room"] as const) expect(mayFocusRoom(document, stage, reason)).toBe(true);

  // The Space nav link that opened the lobby: the page mount takes it; a room change or a layer does not.
  focus("#nav");
  expect(mayFocusRoom(document, stage, "mount")).toBe(true);
  expect(mayFocusRoom(document, stage, "room")).toBe(false);
  expect(mayFocusRoom(document, stage, "lost")).toBe(false);

  // A control inside the stage (the room chip, a panel's Go button): a room change takes it back.
  focus("#go");
  expect(mayFocusRoom(document, stage, "room")).toBe(true);
  expect(mayFocusRoom(document, stage, "lost")).toBe(false);

  // Typing, in the lobby's chat or in Space's search: never.
  for (const field of ["#chat", "#search"]) {
    focus(field);
    for (const reason of ["mount", "lost", "room"] as const) expect(mayFocusRoom(document, stage, reason)).toBe(false);
  }

  // Already on the room: nothing to do.
  focus("canvas");
  expect(mayFocusRoom(document, stage, "mount")).toBe(false);

  // A modal dialog open anywhere (Space's own, a Radix dialog): never, even from <body>.
  (document.activeElement as HTMLElement | null)?.blur();
  const modal = document.createElement("div");
  modal.setAttribute("role", "dialog");
  modal.dataset.state = "open";
  modal.innerHTML = `<button id="inside">OK</button>`;
  document.body.append(modal);
  expect(modalOpen(document)).toBe(true);
  expect(mayFocusRoom(document, stage, "mount")).toBe(false);
  // The same layer playing its closing animation with focus still inside: lost, so the room takes it.
  focus("#inside");
  modal.dataset.state = "closed";
  expect(modalOpen(document)).toBe(false);
  expect(mayFocusRoom(document, stage, "lost")).toBe(true);
  modal.remove();

  // The lobby's own phone sheet is a non-modal dialog: it does not hold focus back.
  const sheet = document.createElement("div");
  sheet.setAttribute("role", "dialog");
  sheet.setAttribute("aria-modal", "false");
  stage.append(sheet);
  expect(modalOpen(document)).toBe(false);
  expect(mayFocusRoom(document, null, "mount")).toBe(false);
  stage.remove();
  space.remove();
});

test("the social panel's close button and tabs are 44px on touch, compact or not", async () => {
  const { SocialPanel } = await import("./social-panel");
  for (const compact of [false, true]) {
    let closed = 0;
    const view = await mount(() => (
      <SocialPanel
        tab="chat"
        onTab={() => {}}
        onClose={() => closed++}
        closeTitle="Close"
        compact={compact}
        unread={{ chat: 0, messages: 0 }}
        onlineCount={3}
        chat={<p>chat</p>}
        messages={<p>messages</p>}
        people={<p>people</p>}
      />
    ));
    const button = visibleClose(view.host);
    expect(button?.className).toContain("pointer-coarse:size-11");
    for (const tab of view.host.querySelectorAll("[role='tab']"))
      expect(tab.className).toContain("pointer-coarse:h-11");
    await view.act(() => button!.click());
    expect(closed).toBe(1);
    await view.unmount();
  }
});

// Every object that opens a panel (cameras, keyboard, laptop, watch, share, doodle, paper, arcade,
// archive, server, racks, boards…) goes through ObjectPanel, whose header always has the X. One
// object per kind, so a new panel kind cannot ship without a way out.
const panelObjects = [
  ...new Map(
    LOBBY_ROOMS.flatMap((room) => room.objects.map((entry) => ({ room, entry })))
      .filter(({ entry }) => objectAction(entry) === "panel")
      .map((item) => [`${item.entry.kind}:${item.entry.bind ?? ""}`, item] as const),
  ).values(),
];

test("there are object panels to check", () => {
  expect(panelObjects.length).toBeGreaterThan(5);
});

for (const { room, entry } of panelObjects)
  test(`the ${entry.kind}${entry.bind ? ` (${entry.bind})` : ""} panel has a visible close button on a short stage`, async () => {
    const [{ ObjectPanel }, { QueryClient, QueryClientProvider }] = await Promise.all([
      import("./object-panel"),
      import("@tanstack/react-query"),
    ]);
    let closed = 0;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
    const view = await mount(() => (
      <QueryClientProvider client={client}>
        <ObjectPanel object={entry} room={room} onClose={() => closed++} closeTitle="Close" compact />
      </QueryClientProvider>
    ));
    const button = visibleClose(view.host);
    expect(button).not.toBeNull();
    await view.act(() => button!.click());
    expect(closed).toBe(1);
    await view.unmount();
    client.clear();
  });

test("Escape closes what floats first, then the docked map or panel used last, then nothing is left for it", () => {
  expect(topLayer({ help: true, picker: true, map: true, panel: true }, "map")).toBe("help");
  expect(topLayer({ apps: true, help: true, panel: true }, "panel")).toBe("apps");
  expect(topLayer({ wheel: true, card: true }, "panel")).toBe("wheel");
  expect(topLayer({ drink: true, rooms: true, panel: true }, "panel")).toBe("drink");
  expect(topLayer({ card: true, picker: true, panel: true }, "panel")).toBe("picker");
  expect(topLayer({ mapDialog: true, panel: true }, "panel")).toBe("mapDialog");
  expect(topLayer({ map: true, panel: true }, "map")).toBe("map");
  expect(topLayer({ map: true, panel: true }, "panel")).toBe("panel");
  // The one used last is shut already: the other one.
  expect(topLayer({ map: true }, "panel")).toBe("map");
  expect(topLayer({ panel: true }, "map")).toBe("panel");
  expect(topLayer({}, "map")).toBeNull();
});
