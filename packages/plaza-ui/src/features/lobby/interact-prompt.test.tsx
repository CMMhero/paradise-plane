import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { createInteractStore } from "./interact-store";
import { placeFeetHint, placePrompt } from "./interact-prompt";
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

async function mount(props: { hidden?: boolean; count?: number }) {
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
  const draw = (hidden: boolean) =>
    act(() => {
      root.render(<InteractPrompt store={store} hidden={hidden} onActivate={(target) => activated.push(target.id)} />);
    });
  await draw(props.hidden ?? false);
  return { host, draw, activated, act };
}

test("shows the action and the key, small, as a real button with the key shortcut", async () => {
  reduce = false;
  const { host } = await mount({});
  const button = host.querySelector("button")!;
  expect(button.textContent).toContain("Pat a");
  expect(button.textContent).toContain("E");
  expect(button.getAttribute("aria-keyshortcuts")).toBe("E");
  expect(host.querySelector("[role=status]")?.getAttribute("aria-live")).toBe("polite");
  expect(button.className).toContain("h-6");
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
  expect(host.querySelector("[data-interact-prompt]")!.className).not.toContain("transition-opacity");
  reduce = false;
});

test("two or more targets add a count and the key that picks the next", async () => {
  const { host } = await mount({ count: 3 });
  const pager = host.querySelector("[data-interact-pager]")!;
  expect(pager.textContent).toContain("1/3");
  expect(pager.textContent).toContain("Tab");
  expect(host.querySelectorAll("button")).toHaveLength(1);
});

test("on touch the big button names and does the picked thing; it works while the other thumb steers", async () => {
  const [{ act }, { createRoot }, { TouchActions }, { actionsLayout, joystickLayout }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./touch-actions"),
    import("./touch-layout"),
  ]);
  const store = createInteractStore();
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const did: string[] = [];
  const draw = (ride: { riding: boolean; name: string } | null) =>
    act(() =>
      root.render(
        <TouchActions
          layout={actionsLayout(joystickLayout({ width: 390, height: 844 }, 380, true), true)}
          store={store}
          onActivate={(target) => did.push(target.id)}
          stage={{ width: 390, height: 844 }}
          onPerson={(sub) => did.push(`card ${sub}`)}
          onJump={() => did.push("jump")}
          onEmote={() => did.push("emote")}
          ride={ride}
          onEndRide={() => did.push("end ride")}
        />,
      ),
    );
  await draw(null);
  const button = (label: string) => host.querySelector<HTMLElement>(`button[aria-label="${label}"]`)!;
  // A second finger sends pointer events only, never a click.
  const touch = (element: HTMLElement) =>
    act(() => {
      for (const type of ["pointerdown", "pointerup"])
        element.dispatchEvent(new window.PointerEvent(type, { bubbles: true, cancelable: true }) as unknown as Event);
    });
  await touch(button("Nothing in reach"));
  expect(did).toEqual([]);
  await act(() => void store.publish([pet("a"), pet("b")], "pet:a"));
  await touch(button("Pat a"));
  await touch(button("Jump"));
  expect(did).toEqual(["pet:a", "jump"]);
  await draw({ riding: true, name: "Ayu" });
  await touch(button("Hop off"));
  expect(did.at(-1)).toBe("end ride");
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
  expect(edge.x).toBeGreaterThanOrEqual(80);
  expect(edge.y).toBeGreaterThanOrEqual(8);
});

test("the held item's hint sits under your feet, and steps off someone's face or tag", () => {
  const stage = { width: 800, height: 600 };
  const base = { self: { x: 400, y: 300 }, scale: 1, half: 50, height: 24, tagBelow: false, stage };
  const free = placeFeetHint({ ...base, others: [] })!;
  expect(free.x).toBe(400);
  expect(free.y).toBeGreaterThan(300 + 14);
  expect(placeFeetHint({ ...base, others: [], tagBelow: true })!.y).toBeGreaterThan(free.y + 18);
  // Someone right below: their head and tag are where the hint would go.
  const them = { x: 400, y: 355 };
  const moved = placeFeetHint({ ...base, others: [them] })!;
  expect(moved).not.toEqual(free);
  const face = { x0: them.x - 15, x1: them.x + 15, y0: them.y - 35, y1: them.y - 5 };
  expect(moved.x + 50 <= face.x0 || moved.x - 50 >= face.x1 || moved.y >= face.y1 || moved.y + 24 <= face.y0).toBe(
    true,
  );
  // Shoulder to shoulder all round: no hint rather than one over a face.
  const crowd = [-120, -60, 0, 60, 120].flatMap((dx) => [340, 365, 390].map((y) => ({ x: 400 + dx, y })));
  expect(placeFeetHint({ ...base, others: crowd })).toBeNull();
});
