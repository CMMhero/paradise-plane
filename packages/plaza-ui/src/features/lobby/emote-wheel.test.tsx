import type { LobbyEmote } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test } from "vite-plus/test";
import { DEFAULT_FAVOURITES } from "./emotes";
import { wheelLayout } from "./emote-wheel-layout";

const window = new Window({ url: "https://space.test/", width: 390, height: 844 });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.assign(window, { matchMedia: () => ({ matches: true }) });
  for (const name of ["navigator", "Event", "MouseEvent", "KeyboardEvent", "PointerEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;

async function mount(disabled = false) {
  const [{ act }, { createRoot }, { EmoteWheel }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./emote-wheel"),
  ]);
  const frame = document.createElement("div");
  const stage = document.createElement("div");
  stage.append(frame);
  document.body.append(stage);
  stage.getBoundingClientRect = () => rect(0, 0, 390, 844);
  frame.getBoundingClientRect = () => rect(150, 560, 226, 226);
  Object.defineProperty(window, "innerWidth", { value: 390, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: 844, configurable: true });
  const played: LobbyEmote[] = [];
  let more = 0;
  const root = createRoot(frame);
  act(() =>
    root.render(
      <EmoteWheel
        size={54}
        style={{ right: 0, bottom: 86 }}
        disabled={disabled}
        favourites={DEFAULT_FAVOURITES}
        onPlay={(emote) => played.push(emote)}
        onMore={() => (more += 1)}
      />,
    ),
  );
  const button = frame.querySelector<HTMLElement>("[data-emote-wheel-button]")!;
  button.getBoundingClientRect = () => rect(322, 646, 54, 54);
  const send = (type: string, x: number, y: number) =>
    act(() => {
      button.dispatchEvent(
        new window.PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerId: 3,
          clientX: x,
          clientY: y,
        }) as unknown as Event,
      );
    });
  const wait = (ms: number) => act(() => new Promise<void>((done) => setTimeout(done, ms)));
  return { frame, played, more: () => more, send, wait, x: 349, y: 673, unmount: () => act(() => root.unmount()) };
}

test("a tap opens the full picker and no wheel", async () => {
  const view = await mount();
  view.send("pointerdown", view.x, view.y);
  view.send("pointerup", view.x, view.y);
  expect(view.more()).toBe(1);
  expect(view.frame.querySelector("[data-emote-wheel]")).toBeNull();
  view.unmount();
});

test("hold, point and let go plays that favourite; letting go in the middle plays nothing", async () => {
  const view = await mount();
  view.send("pointerdown", view.x, view.y);
  await view.wait(300);
  const wheel = view.frame.querySelector("[data-emote-wheel]");
  expect(wheel).not.toBeNull();
  expect(view.frame.querySelectorAll("[data-wheel-slot]")).toHaveLength(DEFAULT_FAVOURITES.length + 1);
  expect(wheel!.textContent).toContain("Cancel");
  // Where the layout puts the wheel for this button, so the test points the way the person would.
  const layout = wheelLayout(10, { left: 8, top: 8, right: 382, bottom: 836 }, { x: view.x, y: view.y });
  const slot = layout.slots[2]!;
  const at = { x: layout.cx + slot.x * 1.1, y: layout.cy + slot.y * 1.1 };
  view.send("pointermove", at.x, at.y);
  expect(view.frame.querySelector("[data-wheel-slot][data-on]")).not.toBeNull();
  view.send("pointerup", at.x, at.y);
  expect(view.played).toEqual([DEFAULT_FAVOURITES[2]]);

  await view.wait(200);
  expect(view.frame.querySelector("[data-emote-wheel]")).toBeNull();
  view.send("pointerdown", view.x, view.y);
  await view.wait(300);
  view.send("pointerup", view.x, view.y);
  expect(view.played).toHaveLength(1);
  expect(view.more()).toBe(0);
  view.unmount();
});

test("the last wedge is More, and a cancelled pointer plays nothing", async () => {
  const view = await mount();
  view.send("pointerdown", view.x, view.y);
  await view.wait(300);
  const layout = wheelLayout(10, { left: 8, top: 8, right: 382, bottom: 836 }, { x: view.x, y: view.y });
  const last = layout.slots[9]!;
  view.send("pointermove", layout.cx + last.x, layout.cy + last.y);
  view.send("pointerup", layout.cx + last.x, layout.cy + last.y);
  expect(view.more()).toBe(1);
  await view.wait(200);
  view.send("pointerdown", view.x, view.y);
  await view.wait(300);
  view.send("pointermove", layout.cx + last.x, layout.cy + last.y);
  view.send("pointercancel", view.x, view.y);
  expect(view.played).toEqual([]);
  expect(view.more()).toBe(1);
  view.unmount();
});

test("with emotes off the wheel stays shut", async () => {
  const view = await mount(true);
  view.send("pointerdown", view.x, view.y);
  await view.wait(300);
  expect(view.frame.querySelector("[data-emote-wheel]")).toBeNull();
  view.unmount();
});
