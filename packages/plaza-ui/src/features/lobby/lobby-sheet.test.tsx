import { Window } from "happy-dom";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vite-plus/test";

// The sheet must come up even when the page has no frame to spare: on a phone the look editor took them all, and the
// sheet waited below the screen.
const window = new Window({ url: "https://space.test/", innerWidth: 390, innerHeight: 844 });
const frames: FrameRequestCallback[] = [];
beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    getComputedStyle: window.getComputedStyle.bind(window),
    DOMMatrixReadOnly: class {
      m41 = 0;
      m42 = 0;
    },
    // A busy page: a frame is asked for and never comes.
    requestAnimationFrame: (frame: FrameRequestCallback) => frames.push(frame),
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.assign(window, { matchMedia: () => ({ matches: false }) });
  for (const name of ["navigator", "Event", "CustomEvent", "MouseEvent", "KeyboardEvent"] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
beforeEach(() => void (frames.length = 0));
afterAll(() => window.close());

async function mount() {
  const [{ act }, { createRoot }, { LobbySheet }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./lobby-sheet"),
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onClose = vi.fn();
  const show = (open: boolean) =>
    act(async () =>
      root.render(
        <LobbySheet open={open} panelKey="look" label="Your look" start="full" onClose={onClose}>
          <p>the editor</p>
        </LobbySheet>,
      ),
    );
  const sheet = () => document.querySelector<HTMLElement>("[data-lobby-sheet]");
  const wait = (ms: number) => act(async () => new Promise((done) => setTimeout(done, ms)));
  return { act, show, sheet, wait, onClose, unmount: () => act(async () => root.unmount()) };
}

test("the sheet is up without a single frame, and goes the same way", async () => {
  const view = await mount();
  await view.show(true);
  // Where it is going, with the browser moving it there.
  expect(view.sheet()!.style.transform).toBe("translate3d(0,0px,0)");
  expect(view.sheet()!.style.transition).toContain("transform");
  await view.wait(400);
  expect(view.sheet()!.style.transition).toBe("");
  expect(Number.parseFloat(view.sheet()!.style.height)).toBeGreaterThan(400);
  await view.show(false);
  await view.wait(400);
  expect(view.sheet()).toBeNull();
  await view.unmount();
}, 60_000);

test("a second tap while it slides in does not close it; one after it does", async () => {
  const view = await mount();
  await view.show(true);
  const backdrop = document.querySelector<HTMLElement>("[data-lobby-backdrop]")!;
  await view.act(async () => backdrop.click());
  expect(view.onClose).not.toHaveBeenCalled();
  await view.wait(400);
  await view.act(async () => backdrop.click());
  expect(view.onClose).toHaveBeenCalledOnce();
  await view.unmount();
}, 60_000);
