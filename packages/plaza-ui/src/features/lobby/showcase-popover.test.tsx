import { SERIES_1, type ShowcaseItem } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

// The popover refetches on open (staleTime 0); answer from the seeded cache so the seeded rows survive.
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
    detail: "No. 1",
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
  {
    kind: "border",
    ref: "halo",
    label: "Halo ring",
    emoji: "",
    tone: "epic",
    art: "halo",
    finish: null,
    detail: "Avatar border, Epic",
  },
];

async function render(seed?: (client: import("@tanstack/react-query").QueryClient) => void) {
  const [{ act }, { createRoot }, { QueryClient, QueryClientProvider }, api, store, popover] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("./showcase-api"),
    import("./showcase-inspect"),
    import("./showcase-popover"),
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  seed?.(client);
  void api;
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <QueryClientProvider client={client}>
        <popover.ShowcaseInspector />
      </QueryClientProvider>,
    ),
  );
  return { act, client, store, api, unmount: () => act(async () => root.unmount()) };
}

test("closed until someone is inspected", async () => {
  const view = await render();
  expect(document.querySelector("[data-lobby-showcase]")).toBeNull();
  await view.unmount();
});

test("shows their things in the Collection's tiles, and a tile opens to look at only", async () => {
  const view = await render((client) => {
    const data = {
      sub: "p1",
      name: "Sari",
      items,
      picture: "https://space.test/sari.png",
      got: { "border:halo": { how: "Reached level 12", at: "2026-11-03T03:00:00.000Z" } },
    };
    served.set("/lobby/showcase/p1", data);
    client.setQueryData(["lobby", "showcase", "of", "p1"], data);
  });
  await view.act(async () => view.store.openShowcaseInspect("p1"));
  const dialog = document.querySelector<HTMLElement>("[data-lobby-showcase]")!;
  expect(dialog.getAttribute("role")).toBe("dialog");
  expect(dialog.textContent).toContain("Sari's showcase");
  const tiles = [...dialog.querySelectorAll<HTMLElement>("[data-testid=showcase-item]")];
  expect(tiles.map((tile) => tile.dataset.item)).toEqual([`card:${cardId}:holo`, "trophy:t:1", "border:halo"]);
  for (const tile of tiles) expect(tile.querySelector("button.ct .ct-pic [data-preview]")).not.toBeNull();
  expect(tiles[1]!.textContent).toContain("Season champion");
  // Opened: what it is and how they got it, since when; nothing to buy or wear.
  await view.act(async () => tiles[2]!.querySelector("button")!.click());
  const detail = document.querySelector<HTMLElement>("[data-testid=collectible-detail]")!;
  expect(detail.textContent).toContain("How they got it");
  expect(detail.textContent).toContain("Reached level 12");
  expect(detail.textContent).toContain("Unlocked 3 Nov 2026");
  expect(detail.textContent).not.toMatch(/Buy|Equip|Wear in/);
  await view.act(async () => {
    [...detail.querySelectorAll("button")].find((b) => b.textContent?.includes("Close"))!.click();
  });
  // Close button, then Escape.
  expect([...dialog.querySelectorAll("button")].some((b) => b.textContent?.includes("Close"))).toBe(true);
  await view.act(async () => {
    document.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }) as unknown as Event);
  });
  expect(view.store.inspectedShowcase()).toBeNull();
  await view.unmount();
});

test("an empty showcase says so", async () => {
  const view = await render((client) => {
    const data = { sub: "p2", name: "Budi", items: [] };
    served.set("/lobby/showcase/p2", data);
    client.setQueryData(["lobby", "showcase", "of", "p2"], data);
  });
  await view.act(async () => view.store.openShowcaseInspect("p2"));
  expect(document.querySelector("[data-lobby-showcase]")!.textContent).toContain("Nothing to show yet");
  await view.act(async () => view.store.closeShowcaseInspect());
  await view.unmount();
});

test("a failed load shows an error, not a spinner", async () => {
  const view = await render();
  await view.act(async () => view.store.openShowcaseInspect("nobody"));
  // The test fetch rejects; give the query a tick to settle.
  await view.act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(document.querySelector("[role=alert]")!.textContent).toContain("Could not load");
  await view.act(async () => view.store.closeShowcaseInspect());
  await view.unmount();
});
