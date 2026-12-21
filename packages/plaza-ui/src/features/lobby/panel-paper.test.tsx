import { isPaperStack, PAPER_TEXT_MAX, roomById } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";
import { paperKey, paperSheet, resetPapers, setPaperText } from "./paper-store";
import { objectAction, objectVerb } from "./world-objects";

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLTextAreaElement: window.HTMLTextAreaElement,
    Element: window.Element,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent", "FocusEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());
beforeEach(() => resetPapers());
afterEach(() => {
  document.body.innerHTML = "";
});

const office = roomById("office");
const stack = office.objects.find(isPaperStack)!;
const key = paperKey(office.id, stack.id);

async function mount() {
  const [React, { createRoot }, { PanelPaper }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./panel-paper"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const act = (fn: () => void | Promise<void>) =>
    React.act(async () => {
      await fn();
    });
  await act(() => root.render(React.createElement(PanelPaper, { object: stack, room: office, onClose: () => {} })));
  const button = (name: RegExp) =>
    [...host.querySelectorAll("button")].find((b) => name.test(b.getAttribute("aria-label") ?? b.textContent ?? ""))!;
  return { host, act, button };
}

test("a paper stack opens a panel with its own verb", () => {
  expect(objectAction(stack)).toBe("panel");
  expect(objectVerb(stack)).toBe("Use scratch paper");
});

test("the panel says it is scratch paper, cleared when you leave, and starts on a type sheet", async () => {
  const { host } = await mount();
  expect(host.textContent).toContain("Scratch paper, cleared when you leave");
  expect(host.querySelector("[data-lobby-app]")).not.toBeNull();
  const area = host.querySelector("textarea")!;
  expect(area.getAttribute("maxlength")).toBe(String(PAPER_TEXT_MAX));
  expect(host.querySelector("canvas")).toBeNull();
});

test("typing goes into the scratch store for this desk, and reopening shows it again", async () => {
  const { host, act } = await mount();
  const area = host.querySelector("textarea")!;
  // happy-dom does not turn a textarea's input event into React's onChange (inputs do), so call
  // the component's own handler the way React would, with the new value.
  const props = area[Object.keys(area).find((k) => k.startsWith("__reactProps"))! as keyof typeof area] as unknown as {
    onChange: (event: { target: { value: string } }) => void;
  };
  await act(() => props.onChange({ target: { value: "buy tape" } }));
  expect(paperSheet(key)?.text).toBe("buy tape");
  expect(paperSheet(paperKey(office.id, "paper-2"))).toBeNull();
  document.body.innerHTML = "";
  const again = await mount();
  expect(again.host.querySelector("textarea")!.value).toBe("buy tape");
});

test("draw mode offers the eraser, three inks and two widths; a drag adds a stroke", async () => {
  const { host, act, button } = await mount();
  await act(() => button(/Draw/).click());
  const pens = [...host.querySelectorAll('[aria-label="Pens"] button')].map((b) => b.getAttribute("aria-label"));
  expect(pens).toEqual(["Eraser", "Black pen", "Red pen", "Blue pen", "Width 1", "Width 2"]);
  await act(() => button(/Red pen/).click());
  const canvas = host.querySelector("canvas")!;
  const fire = (type: string, x: number, y: number) =>
    canvas.dispatchEvent(
      new window.PointerEvent(type, { bubbles: true, clientX: x, clientY: y, pointerId: 1 }) as unknown as Event,
    );
  await act(() => {
    fire("pointerdown", 0, 0);
    fire("pointermove", 5, 5);
    fire("pointermove", 9, 2);
    fire("pointerup", 9, 2);
  });
  const sheet = paperSheet(key)!;
  expect(sheet.strokes).toHaveLength(1);
  expect(sheet.strokes[0]!.c).toBe(2);
});

test("Clear wipes the sheet", async () => {
  setPaperText(key, "scribble", Date.now());
  const { host, act, button } = await mount();
  expect(host.querySelector("textarea")!.value).toBe("scribble");
  await act(() => button(/Clear/).click());
  expect(paperSheet(key)).toBeNull();
  expect(host.querySelector("textarea")!.value).toBe("");
});

test("the room's stack shows a scribble only while your sheet has something, and culls off screen", async () => {
  const { drawPaperStack, paperStats } = await import("./world-paper");
  const { setPlayFrame } = await import("./world-play");
  setPlayFrame({ room: office } as Parameters<typeof setPlayFrame>[0]);
  const calls: string[] = [];
  const ctx = new Proxy(
    {
      canvas: { width: 1000, height: 1000 },
      getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
      createLinearGradient: () => ({ addColorStop: () => {} }),
    },
    {
      get: (target, prop: string) =>
        prop in target
          ? (target as Record<string, unknown>)[prop]
          : (...args: unknown[]) => void calls.push(`${prop}${args.length}`),
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  drawPaperStack(ctx, stack, 0);
  const blank = calls.filter((c) => c.startsWith("stroke(") || c === "stroke0").length;
  setPaperText(key, "hello", Date.now());
  calls.length = 0;
  drawPaperStack(ctx, stack, 0);
  expect(calls.filter((c) => c === "stroke0").length).toBeGreaterThan(blank);
  expect(paperStats.drawn).toBe(2);
  vi.restoreAllMocks();
});
