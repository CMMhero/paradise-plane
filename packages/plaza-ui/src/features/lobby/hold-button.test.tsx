import { Window } from "happy-dom";
import { afterAll, beforeAll, describe, expect, test } from "vite-plus/test";
import { holdChoices } from "./interact-choices";
import { createInteractStore } from "./interact-store";
import type { InteractTarget } from "./interact-targets";
import { actionsLayout, choiceAt, HOLD_GAP, HOLD_PAD, HOLD_ROW, holdMenuLayout, joystickLayout } from "./touch-layout";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.assign(window, { matchMedia: () => ({ matches: true }) });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

const base = { reach: { x: 0, y: 0 }, pos: { x: 0, y: 0 }, hit: 18, priority: 2 };
const pet = (id: string, x = 0): InteractTarget => ({
  ...base,
  kind: "pet",
  petId: id,
  id: `pet:${id}`,
  label: `Pat ${id}`,
  verb: "Pat",
  emoji: "🐾",
  reach: { x, y: 0 },
});
const person = (sub: string, x: number): InteractTarget => ({
  ...base,
  kind: "person",
  sub,
  name: sub,
  id: `person:${sub}`,
  label: `Say hi to ${sub}`,
  verb: "Say hi",
  emoji: "👋",
  reach: { x, y: 0 },
});

const stages = [
  ["small phone in a page", { width: 344, height: 520 }, false],
  ["phone in a page", { width: 388, height: 703 }, false],
  ["phone, full screen", { width: 390, height: 844 }, true],
  ["phone on its side", { width: 844, height: 390 }, true],
  ["small phone on its side", { width: 640, height: 340 }, true],
] as const;

describe("the bubble's layout", () => {
  test.each(stages)("%s: all of it is on the stage, every choice a fingertip high", (_, stage, full) => {
    const actions = actionsLayout(joystickLayout(stage, 260, full), full);
    for (const wanted of [1, 3, 6, 12]) {
      const box = holdMenuLayout(wanted, stage, actions);
      expect(box.count).toBeGreaterThan(0);
      expect(actions.bottom + actions.main + HOLD_GAP + box.height).toBeLessThanOrEqual(stage.height);
      expect(actions.right + box.width).toBeLessThanOrEqual(stage.width);
      expect(HOLD_ROW).toBeGreaterThanOrEqual(44);
      expect(box.colWidth).toBeGreaterThanOrEqual(120);
    }
  });

  test("the thumb on the button is the first choice, up the bubble the others, off it none", () => {
    const [, stage, full] = stages[1];
    const actions = actionsLayout(joystickLayout(stage, 260, full), full);
    const box = holdMenuLayout(4, stage, actions);
    const at = (left: number, up: number) => choiceAt(box, actions.main, left, up);
    expect(at(30, -30)).toBe(0);
    const row = (i: number) => HOLD_PAD + HOLD_ROW * (i + 0.5);
    expect([0, 1, 2, 3].map((i) => at(40, row(i)))).toEqual([0, 1, 2, 3]);
    expect(at(40, box.height + 60)).toBeNull();
    expect(at(box.width + 60, row(1))).toBeNull();
    expect(at(160, -40)).toBeNull();
  });
});

test("choices: the main one first, then nearest first with people after things, and their cards last", () => {
  const did: string[] = [];
  const list = holdChoices({
    targets: [person("Budi", 20), pet("far", 90), person("Citra", 60), pet("near", 30)],
    selectedId: "pet:far",
    pos: { x: 0, y: 0 },
    onActivate: (target) => did.push(target.id),
    onPerson: (sub) => did.push(`card ${sub}`),
  });
  expect(list.map((one) => one.label)).toEqual([
    "Pat far",
    "Pat near",
    "Say hi to Budi",
    "Say hi to Citra",
    "More with Budi",
    "More with Citra",
  ]);
  list.at(-2)!.run();
  expect(did).toEqual(["card Budi"]);
});

async function mount() {
  const [{ act }, { createRoot }, { TouchActions }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./touch-actions"),
  ]);
  const stage = { width: 390, height: 844 };
  const layout = actionsLayout(joystickLayout(stage, 380, true), true);
  const store = createInteractStore();
  store.publish([pet("a"), pet("b", 20), pet("c", 40)], "pet:a");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const did: string[] = [];
  act(() =>
    root.render(
      <TouchActions
        layout={layout}
        stage={stage}
        store={store}
        onActivate={(target) => did.push(target.id)}
        onPerson={() => {}}
        onJump={() => {}}
        onEmote={() => {}}
        favourites={[]}
        emotesDisabled={false}
        onPlayEmote={() => {}}
        ride={null}
        onEndRide={() => {}}
      />,
    ),
  );
  const button = host.querySelector<HTMLElement>("[data-hold-button]")!;
  // The button's corner, where the layout says it is.
  const box = { left: 300, top: 600, right: 300 + layout.main, bottom: 600 + layout.main };
  button.getBoundingClientRect = () => ({ ...box, width: layout.main, height: layout.main }) as DOMRect;
  const send = (type: string, x: number, y: number) =>
    act(() => {
      button.dispatchEvent(
        new window.PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 7,
          clientX: x,
          clientY: y,
        }) as unknown as Event,
      );
    });
  const wait = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
  const rowY = (i: number) => box.top - HOLD_GAP - HOLD_PAD - HOLD_ROW * (i + 0.5);
  return {
    host,
    act,
    did,
    send,
    wait,
    rowY,
    x: box.right - 30,
    y: box.top + 40,
    unmount: () => act(() => root.unmount()),
  };
}

test("hold, slide up to one and let go does that one; a quick tap does the main thing", async () => {
  const view = await mount();
  view.send("pointerdown", view.x, view.y);
  view.send("pointerup", view.x, view.y);
  expect(view.did).toEqual(["pet:a"]);
  view.send("pointerdown", view.x, view.y);
  await view.wait(300);
  expect(view.host.querySelectorAll("[data-hold-choice]")).toHaveLength(3);
  view.send("pointermove", view.x, view.rowY(2));
  expect(view.host.querySelector("[data-on]")!.textContent).toContain("Pat c");
  view.send("pointerup", view.x, view.rowY(2));
  expect(view.did).toEqual(["pet:a", "pet:c"]);
  await view.wait(200);
  expect(view.host.querySelector("[data-hold-menu]")).toBeNull();
  view.unmount();
});

test("slid away, or the pointer cancelled: nothing runs", async () => {
  const view = await mount();
  view.send("pointerdown", view.x, view.y);
  await view.wait(300);
  view.send("pointermove", 20, 100);
  expect(view.host.querySelector("[data-on]")).toBeNull();
  expect(view.host.querySelector("[data-hold-button]")!.textContent).toContain("Cancel");
  view.send("pointerup", 20, 100);
  view.send("pointerdown", view.x, view.y);
  await view.wait(300);
  view.send("pointercancel", view.x, view.y);
  view.send("pointerup", view.x, view.y);
  expect(view.did).toEqual([]);
  view.unmount();
});

test("without a pointer it is a menu: arrows move, Enter picks, Escape gives the focus back", async () => {
  const view = await mount();
  const more = [...view.host.querySelectorAll("button")].find((one) => one.textContent === "More actions")!;
  expect(more.getAttribute("aria-haspopup")).toBe("menu");
  view.act(() => more.click());
  const items = [...view.host.querySelectorAll<HTMLElement>("[role=menuitem]")];
  expect(document.activeElement).toBe(items[0]);
  const key = (name: string) =>
    view.act(() => {
      document.activeElement!.dispatchEvent(
        new window.KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }) as unknown as Event,
      );
    });
  key("ArrowUp");
  expect(document.activeElement).toBe(items[1]);
  view.act(() => items[1]!.click());
  expect(view.did).toEqual(["pet:b"]);
  view.act(() => more.click());
  key("Escape");
  expect(document.activeElement).toBe(more);
  view.unmount();
});
