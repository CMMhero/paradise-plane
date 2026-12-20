import { LOBBY_ROOMS } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

vi.setConfig({ testTimeout: 30_000 });
import { createAppFocus, escapeAction } from "./lobby-layers";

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
