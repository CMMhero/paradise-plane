import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

vi.mock("./you-panels", () => ({
  AvatarCustomiser: () => <p>the editor</p>,
  InventoryPanel: () => <p>the bag</p>,
  ShowcasePanel: () => null,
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

test("a frame with a way out shows while the code loads; once here, a panel is there in its first draw", async () => {
  const [{ act }, { createRoot }, { InventoryPanel, loadYouPanels }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./lobby-panels"),
  ]);
  const { flushSync } = await import("react-dom");
  const open = () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const onClose = vi.fn();
    const props = { room: {} as never, onClose, closeTitle: "Close", compact: false, pad: false, onPad: () => {} };
    flushSync(() => root.render(<InventoryPanel {...props} />));
    return { host, onClose, root };
  };
  await act(async () => {
    const first = open();
    expect(first.host.textContent).toContain("Inventory");
    expect(first.host.querySelector('[role="status"]')).not.toBeNull();
    first.host.querySelector<HTMLElement>('[aria-label="Close"]')!.click();
    expect(first.onClose).toHaveBeenCalledOnce();
    await loadYouPanels();
    first.root.unmount();
    const next = open();
    expect(next.host.textContent).toBe("the bag");
    next.root.unmount();
  });
}, 60_000);
