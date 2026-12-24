import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, test, vi } from "vite-plus/test";
import { useFullscreen } from "./use-fullscreen";

const window = new Window({ url: "https://space.test/" });
const keyboard = { lock: vi.fn(async (_keys: string[]) => {}), unlock: vi.fn() };
let element: unknown = null;
Object.assign(window, { matchMedia: () => ({ matches: false }) });
Object.assign(globalThis, {
  window,
  document: window.document,
  HTMLElement: window.HTMLElement,
  screen: { orientation: undefined },
  IS_REACT_ACT_ENVIRONMENT: true,
});
vi.stubGlobal("navigator", { keyboard });
Object.defineProperty(window.document, "fullscreenElement", { get: () => element, configurable: true });
const setElement = (next: unknown) => {
  element = next;
  window.document.dispatchEvent(new window.Event("fullscreenchange"));
};
Object.assign(window.document.documentElement, {
  requestFullscreen: async () => setElement(window.document.documentElement),
});
Object.assign(window.document, { exitFullscreen: async () => setElement(null) });

async function mount(closeTop: () => boolean) {
  let state!: ReturnType<typeof useFullscreen>;
  const host = document.createElement("div");
  const root = createRoot(host);
  const Probe = () => {
    state = useFullscreen("ana", closeTop);
    return null;
  };
  await act(async () => root.render(createElement(Probe)));
  return { state: () => state, unmount: () => act(async () => root.unmount()) };
}

test("full screen asks the browser for Esc and gives it back on exit", async () => {
  const view = await mount(() => false);
  await act(async () => view.state().enter());
  expect(view.state().on).toBe(true);
  expect(keyboard.lock).toHaveBeenCalledWith(["Escape"]);
  keyboard.unlock.mockClear();
  await act(async () => view.state().exit());
  expect(view.state().on).toBe(false);
  expect(keyboard.unlock).toHaveBeenCalled();
  await view.unmount();
});

test("when the browser leaves full screen by itself, an open layer closes first and the lobby stays large", async () => {
  let open = true;
  const view = await mount(() => {
    const was = open;
    open = false;
    return was;
  });
  await act(async () => view.state().enter());
  await act(async () => setElement(null));
  expect(open).toBe(false);
  expect(view.state().on).toBe(true);

  // Back in the browser's full screen with nothing open: Esc leaves ours too.
  await act(async () => view.state().enter());
  await act(async () => setElement(null));
  expect(view.state().on).toBe(false);
  await view.unmount();
});
