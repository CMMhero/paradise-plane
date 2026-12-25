import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import type { ItemFacts } from "./item-facts";

// One tip for a whole panel of tiles.
const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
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
    fetch: () => Promise.reject(new Error("no network in tests")),
  });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

const FACTS: Record<string, ItemFacts> = {
  "hat:crown": { name: "Crown hat", rarity: "legendary", how: "To unlock: Level 22." },
  "hat:cap": { name: "Cap", rarity: "common", how: "Yours from the start." },
};

async function mount() {
  const [{ act }, { createRoot }, { TipArea, tipKey }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./item-tip"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let draws = 0;
  const Tile = ({ id }: { id: string }) => {
    draws++;
    return (
      <button type="button" {...tipKey(id)}>
        <span>{id}</span>
      </button>
    );
  };
  await act(async () =>
    root.render(
      <TipArea factsOf={(key) => FACTS[key] ?? null}>
        <Tile id="hat:crown" />
        <Tile id="hat:cap" />
        <p>nothing here</p>
      </TipArea>,
    ),
  );
  const [crown, cap] = [...host.querySelectorAll("button")] as unknown as [HTMLElement, HTMLElement];
  const over = (el: Element, pointerType = "mouse") =>
    act(async () => {
      const event = new window.MouseEvent("pointerover", { bubbles: true });
      Object.defineProperty(event, "pointerType", { value: pointerType });
      el.dispatchEvent(event as unknown as Event);
    });
  const settle = () => act(async () => new Promise((done) => setTimeout(done, 120)));
  const tip = () => document.querySelector("[data-item-tip]");
  return {
    act,
    host,
    crown,
    cap,
    over,
    settle,
    tip,
    draws: () => draws,
    unmount: () => act(async () => root.unmount()),
  };
}

test("the mouse shows a tile's name, rarity and how to get it, and moving on draws no tile again", async () => {
  const view = await mount();
  const before = view.draws();
  await view.over(view.crown.firstElementChild!);
  expect(view.tip()?.textContent).toContain("Crown hat");
  expect(view.tip()?.textContent).toContain("Legendary");
  expect(view.tip()?.textContent).toContain("To unlock: Level 22.");
  await view.over(view.cap);
  expect(view.tip()?.textContent).toContain("Yours from the start.");
  expect(view.draws()).toBe(before);
  await view.over(view.host.querySelector("p")!);
  await view.settle();
  expect(view.tip()).toBeNull();
  await view.unmount();
}, 60_000);

test("a finger opens none; the keyboard does, and the control is described by it", async () => {
  const view = await mount();
  await view.over(view.crown, "touch");
  expect(view.tip()).toBeNull();
  await view.act(async () => view.crown.focus());
  expect(view.tip()).not.toBeNull();
  const described = document.getElementById(view.crown.getAttribute("aria-describedby")!);
  expect(described?.textContent).toBe("Legendary. To unlock: Level 22.");
  await view.act(async () => view.crown.blur());
  await view.settle();
  expect(view.tip()).toBeNull();
  expect(view.crown.hasAttribute("aria-describedby")).toBe(false);
  await view.unmount();
}, 60_000);

test("a scroll takes the tip away; it comes back for the tile that stops under the mouse", async () => {
  const view = await mount();
  await view.act(async () => {
    const event = new window.MouseEvent("pointermove", { bubbles: true, clientX: 5, clientY: 5 });
    Object.defineProperty(event, "pointerType", { value: "mouse" });
    view.crown.dispatchEvent(event as unknown as Event);
  });
  await view.over(view.crown);
  Object.assign(document, { elementFromPoint: () => view.cap });
  await view.act(async () => void window.dispatchEvent(new window.Event("scroll")));
  expect(view.tip()).toBeNull();
  await view.act(async () => new Promise((done) => setTimeout(done, 220)));
  expect(view.tip()?.textContent).toContain("Cap");
  await view.unmount();
  expect(view.tip()).toBeNull();
}, 60_000);
