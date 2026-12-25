import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";

// Collectibles that move: on a tile under the mouse, one at a time; in a detail at once, with Play under reduced motion.
const calm = vi.hoisted(() => ({ on: false }));
vi.mock("../../features/lobby/use-lobby", () => ({ useLobbyMe: () => ({ data: undefined }) }));
vi.mock("../../features/lobby/item-stage", () => ({
  ItemStage: (props: { field: string; value: string; controls: boolean; asked: boolean }) => (
    <i data-stage={`${props.field}:${props.value}`} data-controls={props.controls} data-asked={props.asked} />
  ),
}));

const window = new Window({ url: "https://space.test/" });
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
  Object.assign(window, { matchMedia: () => ({ matches: calm.on }) });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeEach(() => void (calm.on = false));
afterAll(() => window.close());

async function mount(detail = false) {
  const [{ act }, { createRoot }, { ItemPreview }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./item-preview"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const ids = detail ? ["arrival:crane"] : ["arrival:crane", "aura:koi", "hat:crown"];
  await act(async () =>
    root.render(
      ids.map((id) => (
        <button key={id} type="button" data-id={id}>
          <ItemPreview
            subject={{ kind: "look", id }}
            name="Ana"
            size={detail ? "large" : "tile"}
            detail={detail}
            locked
          />
        </button>
      )),
    ),
  );
  const tile = (id: string) => host.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
  const send = (el: HTMLElement, type: string, pointerType = "mouse") =>
    act(async () => {
      const event = new window.MouseEvent(type);
      Object.defineProperty(event, "pointerType", { value: pointerType });
      el.dispatchEvent(event as unknown as Event);
    });
  const rest = (ms = 260) => act(async () => new Promise((done) => setTimeout(done, ms)));
  const stages = () => [...document.querySelectorAll("[data-stage]")].map((el) => el.getAttribute("data-stage"));
  return { act, host, tile, send, rest, stages, unmount: () => act(async () => root.unmount()) };
}

test("a tile is still until the mouse rests on it; the next one takes the turn; leaving stops it", async () => {
  const view = await mount();
  expect(view.stages()).toEqual([]);
  expect(view.host.querySelectorAll("[data-still]")).toHaveLength(2);
  await view.send(view.tile("arrival:crane"), "pointerenter");
  expect(view.stages()).toEqual([]);
  await view.rest();
  expect(view.stages()).toEqual(["arrival:crane"]);
  // Another one without leaving the first (the keyboard and the mouse at once): still only one plays.
  await view.send(view.tile("aura:koi"), "pointerenter");
  await view.rest();
  expect(view.stages()).toEqual(["aura:koi"]);
  await view.send(view.tile("aura:koi"), "pointerleave");
  expect(view.stages()).toEqual([]);
  // A hat does not move by itself, and a finger never plays a tile.
  await view.send(view.tile("hat:crown"), "pointerenter");
  await view.send(view.tile("arrival:crane"), "pointerenter", "touch");
  await view.rest();
  expect(view.stages()).toEqual([]);
  await view.unmount();
}, 60_000);

test("a quick pass, a tile taken away and a hidden tab leave nothing playing", async () => {
  const view = await mount();
  await view.send(view.tile("arrival:crane"), "pointerenter");
  await view.send(view.tile("arrival:crane"), "pointerleave");
  await view.rest();
  expect(view.stages()).toEqual([]);
  await view.send(view.tile("arrival:crane"), "pointerenter");
  await view.rest();
  Object.defineProperty(document, "hidden", { value: true, configurable: true });
  await view.act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  Object.defineProperty(document, "hidden", { value: false, configurable: true });
  expect(view.stages()).toEqual([]);
  await view.send(view.tile("aura:koi"), "pointerenter");
  await view.unmount();
  await new Promise((done) => setTimeout(done, 260));
  expect(view.stages()).toEqual([]);
}, 60_000);

test("a detail plays at once, owned or not, with its buttons and at full colour", async () => {
  const view = await mount(true);
  await view.rest(0);
  expect(view.stages()).toEqual(["arrival:crane"]);
  expect(document.querySelector("[data-stage]")!.getAttribute("data-controls")).toBe("true");
  expect(view.host.innerHTML).not.toContain("grayscale");
  await view.unmount();
}, 60_000);

test("reduced motion: tiles never play; a detail stays still until Play is pressed", async () => {
  calm.on = true;
  const tiles = await mount();
  await tiles.send(tiles.tile("arrival:crane"), "pointerenter");
  await tiles.rest();
  expect(tiles.stages()).toEqual([]);
  await tiles.unmount();
  const view = await mount(true);
  expect(view.stages()).toEqual([]);
  const play = [...view.host.querySelectorAll("button button")].find(
    (button) => button.textContent === "Play",
  ) as HTMLElement;
  await view.act(async () => play.click());
  await view.rest(0);
  expect(document.querySelector("[data-stage]")!.getAttribute("data-asked")).toBe("true");
  await view.unmount();
}, 60_000);
