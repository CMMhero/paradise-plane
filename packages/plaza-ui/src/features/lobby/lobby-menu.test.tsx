import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import type { MenuSection } from "./lobby-menu";
import type { Limits, Rect } from "./stage-regions";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLInputElement: window.HTMLInputElement,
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
afterAll(() => window.close());

async function mount(element: import("react").ReactElement) {
  const [{ act }, { createRoot }] = await Promise.all([import("react"), import("react-dom/client")]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(element));
  const press = (key: string) =>
    act(async () => {
      document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
    });
  return {
    host,
    act,
    press,
    render: (next: import("react").ReactElement) => act(async () => root.render(next)),
    unmount: async () => {
      await act(async () => root.unmount());
      host.remove();
    },
  };
}

test("the menu works from the keyboard: search, Enter for the first match, arrows between rows", async () => {
  const { MenuBody } = await import("./lobby-menu");
  const picked: string[] = [];
  const item = (id: string, disabled = false) => ({
    id,
    label: id,
    icon: null,
    disabled,
    onPick: () => picked.push(id),
  });
  const sections: MenuSection[] = [
    { id: "recent", title: "Recent", as: "tiles", repeat: true, items: [item("Games")] },
    { id: "all", title: "All", items: [item("Radio"), item("Games"), item("Focus", true)] },
  ];
  const view = await mount(<MenuBody label="Apps" search="Search apps" sections={sections} />);
  // happy-dom lays nothing out: put the rows under each other.
  const lay = () =>
    [...view.host.querySelectorAll("[data-menu-row]")].forEach((row, index) =>
      Object.assign(row, { getBoundingClientRect: () => ({ left: 0, top: index * 40, width: 100, height: 40 }) }),
    );
  lay();
  const field = view.host.querySelector<HTMLInputElement>("input")!;
  field.focus();
  await view.press("ArrowDown");
  expect(document.activeElement!.textContent).toBe("Games");
  await view.press("ArrowDown");
  expect(document.activeElement!.textContent).toBe("Radio");
  await view.press("ArrowDown");
  // The disabled row is skipped: round to the top.
  await view.press("ArrowDown");
  expect(document.activeElement).toBe(view.host.querySelector("[data-menu-row]"));
  // A letter on a row goes back to the search box.
  await view.press("r");
  expect(document.activeElement).toBe(field);

  await view.act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(field, "ga");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // One Games: the recent strip is a repeat and stays out of a search.
  expect(view.host.querySelectorAll("[data-menu-row]")).toHaveLength(1);
  await view.press("Enter");
  expect(picked).toEqual(["Games"]);
  await view.unmount();
});

test("recent apps: newest first, no repeats, four at most", async () => {
  const { withRecent } = await import("./apps-menu");
  expect(withRecent(["a", "b", "c", "d"], "c")).toEqual(["c", "a", "b", "d"]);
  expect(withRecent(["a", "b", "c", "d"], "e")).toEqual(["e", "a", "b", "c"]);
});

test("every shortcut is on the cheat sheet once", async () => {
  const [{ shortcutGroups }, { SHORTCUTS }] = await Promise.all([import("./shortcut-card"), import("./shortcuts")]);
  const lines = shortcutGroups().flatMap((group) => group.lines.map((line) => line.action));
  for (const entry of SHORTCUTS) expect(lines.filter((line) => line === entry.action)).toHaveLength(1);
});

test("a docked panel's edge resizes it with the keyboard, inside its limits, and goes back to the usual width", async () => {
  const { DockPanel } = await import("./dock-panel");
  const { PanelHeader } = await import("./panel-header");
  const asked: (number | null)[] = [];
  const grown: boolean[] = [];
  const limits: Limits = { min: 300, max: 400 };
  const panel = (rect: Rect | null, room = limits) => (
    <DockPanel
      part="side"
      rect={rect}
      stage={{ width: 1200, height: 700 }}
      limits={room}
      label="Chat"
      expanded={false}
      onExpand={(on) => grown.push(on)}
      onWidth={(width) => asked.push(width)}
      onUse={() => {}}
    >
      <PanelHeader heading="Chat" onClose={() => {}} closeTitle="Close" compact={false} />
    </DockPanel>
  );
  const view = await mount(panel({ x: 802, y: 8, width: 390, height: 600 }));
  const edge = view.host.querySelector<HTMLElement>("[role=separator]")!;
  expect(edge.getAttribute("aria-valuenow")).toBe("390");
  edge.focus();
  await view.press("ArrowLeft");
  await view.press("ArrowRight");
  await view.press("Home");
  await view.press("End");
  await view.press("Enter");
  expect(asked).toEqual([400, 366, 300, 400, null]);

  // Ten pixels to gain is no Wider button.
  expect(view.host.querySelector("button[aria-label='Make wider']")).toBeNull();
  await view.render(panel({ x: 802, y: 8, width: 390, height: 600 }, { min: 300, max: 700 }));
  const wider = view.host.querySelector<HTMLButtonElement>("button[aria-label='Make wider']")!;
  await view.act(async () => wider.click());
  expect(grown).toEqual([true]);
  // Closed, with motion reduced: gone from the page at once.
  Object.assign(window, { matchMedia: () => ({ matches: true }) });
  await view.render(panel(null));
  expect(view.host.querySelector("aside")).toBeNull();
  await view.unmount();
});

test("in a sheet a panel has no Wider button", async () => {
  const { PanelHeader } = await import("./panel-header");
  const view = await mount(<PanelHeader heading="Chat" onClose={() => {}} closeTitle="Close" compact={false} />);
  expect(view.host.querySelectorAll("button")).toHaveLength(1);
  await view.unmount();
});
