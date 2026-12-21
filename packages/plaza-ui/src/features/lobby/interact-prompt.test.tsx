import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { createInteractStore } from "./interact-store";
import { placePrompt } from "./interact-prompt";
import type { InteractTarget } from "./interact-targets";

const window = new Window({ url: "https://space.test/" });
let reduce = false;

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.assign(window, {
    matchMedia: () => ({ matches: reduce, addEventListener() {}, removeEventListener() {} }),
  });
  for (const name of ["navigator", "Event", "MouseEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

const pet = (id: string): InteractTarget => ({
  kind: "pet",
  petId: id,
  id: `pet:${id}`,
  label: `Pat ${id}`,
  verb: "Pat",
  emoji: "🐾",
  pos: { x: 0, y: 0 },
  reach: { x: 0, y: 0 },
  hit: 18,
  priority: 2,
});

async function mount(props: { hidden?: boolean; coarse?: boolean; count?: number }) {
  const [{ act }, { createRoot }, { InteractPrompt }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./interact-prompt"),
  ]);
  const store = createInteractStore();
  const targets = Array.from({ length: props.count ?? 1 }, (_, i) => pet(String.fromCharCode(97 + i)));
  store.publish(targets, targets[0]!.id);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const activated: string[] = [];
  const picked: string[] = [];
  const draw = (hidden: boolean) =>
    act(() => {
      root.render(
        <InteractPrompt
          store={store}
          hidden={hidden}
          coarse={props.coarse ?? false}
          onActivate={(target) => activated.push(target.id)}
          onSelect={(id) => picked.push(id)}
        />,
      );
    });
  await draw(props.hidden ?? false);
  return { host, draw, activated, picked, act };
}

test("shows the emoji, the action and the key, as a real button with the key shortcut", async () => {
  reduce = false;
  const { host } = await mount({});
  const button = host.querySelector("button")!;
  expect(button.textContent).toContain("Pat a");
  expect(button.textContent).toContain("E");
  expect(button.getAttribute("aria-keyshortcuts")).toBe("E");
  expect(host.querySelector("[role=status]")?.getAttribute("aria-live")).toBe("polite");
  expect(button.className).toContain("min-h-11");
  expect(button.className).toContain("min-w-11");
  expect(button.className).toContain("transition-transform");
});

test("the hidden prop removes it, and it comes back", async () => {
  const { host, draw } = await mount({ hidden: true });
  expect(host.querySelector("button")).toBeNull();
  await draw(false);
  expect(host.querySelector("button")).not.toBeNull();
  await draw(true);
  expect(host.querySelector("button")).toBeNull();
});

test("the button activates the selected target", async () => {
  const { host, activated, act } = await mount({});
  await act(() => {
    host.querySelector("button")!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }) as unknown as Event);
  });
  expect(activated).toEqual(["pet:a"]);
});

test("reduced motion drops the transition", async () => {
  reduce = true;
  const { host } = await mount({});
  expect(host.querySelector("button")!.className).not.toContain("transition-transform");
  reduce = false;
});

test("two or more targets show a pager: Tab hint on a keyboard, 44px chips on touch", async () => {
  const keyboard = await mount({ count: 3 });
  const pager = keyboard.host.querySelector("[data-interact-pager]")!;
  expect(pager.textContent).toContain("1/3");
  expect(pager.textContent).toContain("Tab");
  expect(pager.querySelectorAll("button")).toHaveLength(0);

  const touch = await mount({ count: 3, coarse: true });
  const chips = touch.host.querySelectorAll("[data-interact-pager] button");
  expect(chips).toHaveLength(3);
  expect(chips[0]!.className).toContain("min-h-11");
  expect(touch.host.querySelector("button")!.textContent).toContain("Tap");
  await touch.act(() => {
    chips[2]!.dispatchEvent(new window.MouseEvent("click", { bubbles: true }) as unknown as Event);
  });
  expect(touch.picked).toEqual(["pet:c"]);
});

test("placePrompt keeps off your own name tag and inside the stage", () => {
  const stage = { width: 800, height: 600 };
  const free = placePrompt({ anchor: { x: 400, y: 300 }, lift: 20, drop: 20, height: 44, selfTag: null, stage });
  expect(free).toEqual({ x: 400, y: 236, side: "above" });
  // Your tag sits exactly where the prompt would.
  const tag = { x0: 350, x1: 450, y0: 230, y1: 260 };
  const flipped = placePrompt({ anchor: { x: 400, y: 300 }, lift: 20, drop: 20, height: 44, selfTag: tag, stage });
  expect(flipped.side).toBe("below");
  const boxed = placePrompt({
    anchor: { x: 400, y: 300 },
    lift: 20,
    drop: 20,
    height: 44,
    selfTag: { ...tag, y1: 400 },
    stage,
  });
  expect(boxed.side).toBe("over-tag");
  expect(boxed.y + 44).toBeLessThanOrEqual(tag.y0);
  const edge = placePrompt({ anchor: { x: -50, y: 2 }, lift: 20, drop: 20, height: 44, selfTag: null, stage });
  expect(edge.x).toBeGreaterThanOrEqual(110);
  expect(edge.y).toBeGreaterThanOrEqual(8);
});
