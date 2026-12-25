import { SERIES_1, type ShowcaseItem } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

// Your own showcase in the lobby panel: read only, from the seeded cache.
const served = vi.hoisted(() => new Map<string, unknown>());
vi.mock("../common/http", () => ({
  apiJson: (_schema: unknown, path: string) =>
    served.has(path) ? Promise.resolve(served.get(path)) : Promise.reject(new Error("no network in tests")),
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

const cardId = SERIES_1[0]!.id;
const items: ShowcaseItem[] = [
  {
    kind: "card",
    ref: `${cardId}:holo`,
    label: "A card",
    emoji: "🃏",
    tone: "rare",
    art: cardId,
    finish: "holo",
    detail: "Series 1 No. 1",
  },
  {
    kind: "trophy",
    ref: "t:1",
    label: "Season champion",
    emoji: "🏆",
    tone: "gold",
    art: null,
    finish: null,
    detail: "Season 3, 1st place",
  },
];

async function render(data?: { items: ShowcaseItem[] }) {
  const [{ act }, { createRoot }, { QueryClient, QueryClientProvider }, panel] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("./showcase-panel"),
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  if (data) {
    served.set("/lobby/showcase", data);
    client.setQueryData(["lobby", "showcase"], data);
  }
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <panel.ShowcasePanel name="Ana" onClose={() => {}} closeTitle="Close" compact={false} />
      </QueryClientProvider>,
    ),
  );
  return { host, unmount: () => act(async () => root.unmount()) };
}

test("shows your rarest things and the automatic line, with nothing to edit", async () => {
  const view = await render({ items });
  const text = view.host.textContent ?? "";
  expect(text).toContain("Your rarest finds, picked automatically.");
  expect(text).toContain("Season champion");
  expect(view.host.querySelectorAll("[data-testid=showcase-item]")).toHaveLength(2);
  expect(view.host.querySelector("input")).toBeNull();
  // Close, and one button a tile that opens it to look at.
  expect(view.host.querySelectorAll("button:not(.ct)")).toHaveLength(1);
  expect(text).not.toMatch(/pin|choose|remove|move/i);
  await view.unmount();
}, 60_000);

test("an empty showcase explains how it fills", async () => {
  const view = await render({ items: [] });
  expect(view.host.textContent).toContain("Nothing to show yet");
  await view.unmount();
}, 60_000);
