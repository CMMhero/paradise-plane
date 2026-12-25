import { DEFAULT_AVATAR } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

// What a detail plays: an arrival goes in and out once, then as often as asked.
const seen = vi.hoisted(() => ({ plays: [] as { what: string; id: string; once?: boolean }[] }));
vi.mock("./look-stage", () => ({
  LookStage: ({ play }: { play: { what: string; id: string; once?: boolean } | null }) => {
    if (play && seen.plays.at(-1)?.id !== play.id) seen.plays.push(play);
    return null;
  },
}));

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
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

async function mount(controls: boolean) {
  seen.plays.length = 0;
  const [{ act }, { createRoot }, { ItemStage }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./item-stage"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(<ItemStage field="arrival" value="crane" avatar={DEFAULT_AVATAR} controls={controls} asked={false} />),
  );
  const press = (label: string) =>
    act(async () => [...host.querySelectorAll("button")].find((button) => button.textContent === label)!.click());
  return { act, press, unmount: () => act(async () => root.unmount()) };
}

test("in a detail you arrive, stand and leave; Replay and the three moments play it again", async () => {
  const view = await mount(true);
  expect(seen.plays.map((play) => play.what)).toEqual(["in"]);
  expect(seen.plays[0]!.once).toBe(true);
  await view.act(async () => new Promise((done) => setTimeout(done, 3_600)));
  expect(seen.plays.map((play) => play.what)).toEqual(["in", "exit"]);
  await view.press("Replay");
  await view.press("Teleport");
  expect(seen.plays.map((play) => play.what)).toEqual(["in", "exit", "exit", "tp"]);
  expect(new Set(seen.plays.map((play) => play.id)).size).toBe(4);
  await view.unmount();
}, 60_000);

test("a choice made early ends the round trip, and closing leaves no timer", async () => {
  const view = await mount(true);
  await view.press("Teleport");
  await view.act(async () => new Promise((done) => setTimeout(done, 3_600)));
  expect(seen.plays.map((play) => play.what)).toEqual(["in", "tp"]);
  await view.unmount();
  const tile = await mount(false);
  expect(seen.plays).toEqual([{ what: "in", id: "crane:0", once: false }]);
  await tile.unmount();
}, 60_000);
