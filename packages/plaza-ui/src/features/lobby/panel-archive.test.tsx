import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

/**
 * The archive's work tab, typed into. Kept apart from world-handlers-annex.test.tsx and imported
 * only after the DOM exists: React must load with a window to listen for "input" events.
 */

const window = new Window({ url: "https://space.test/" });

beforeAll(() => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    HTMLFormElement: window.HTMLFormElement,
    HTMLInputElement: window.HTMLInputElement,
    Element: window.Element,
    SVGElement: window.SVGElement,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    MutationObserver: window.MutationObserver,
    NodeFilter: window.NodeFilter,
    getComputedStyle: window.getComputedStyle.bind(window),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  for (const name of [
    "navigator",
    "Event",
    "MouseEvent",
    "KeyboardEvent",
    "PointerEvent",
    "FocusEvent",
    "CustomEvent",
  ] as const)
    Object.defineProperty(globalThis, name, { value: window[name], configurable: true });
});
afterAll(() => window.close());

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test("the work tab lists the host's archive and searches it; links open the host's own pages", async () => {
  const [React, { createRoot }, { HostShelf }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./panel-archive"),
  ]);
  const search = vi.fn(async (query: string) => [
    {
      id: "1",
      title: `Closed ${query || "latest"}`,
      kind: "work-item" as const,
      archivedAt: null,
      href: "/acme/WH-1/",
    },
    {
      id: "2",
      title: "Bad link",
      kind: "page" as const,
      archivedAt: "2026-11-02T00:00:00Z",
      href: "javascript:alert(1)",
    },
  ]);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await React.act(async () => root.render(<HostShelf archive={{ name: "Space", search }} />));
  await React.act(flush);
  expect(host.textContent).toContain("Closed latest");
  const links = [...host.querySelectorAll("a")].map((a) => a.getAttribute("href"));
  // An unsafe href is shown as plain text, never as a link.
  expect(links).toEqual(["/acme/WH-1/"]);
  const input = host.querySelector("input")!;
  await React.act(async () => {
    // oxlint-disable-next-line typescript/unbound-method -- called with .call on the input
    const { set } = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!;
    set!.call(input, "valve");
    input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
  });
  await React.act(async () => {
    host
      .querySelector("form")!
      .dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true }) as unknown as Event);
  });
  await React.act(flush);
  expect(search).toHaveBeenLastCalledWith("valve");
  expect(host.textContent).toContain("Closed valve");
  await React.act(async () => root.unmount());
  host.remove();
});
