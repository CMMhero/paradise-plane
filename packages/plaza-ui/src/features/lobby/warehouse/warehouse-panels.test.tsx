import { roomById, type WarehouseItemsPage, type WarehouseSummary } from "@plaza/contracts";
import { Window } from "happy-dom";
import { afterAll, beforeAll, expect, test, vi } from "vite-plus/test";

/** The rack and terminal panels against a faked API. */

const window = new Window({ url: "https://space.test/" });
const urls: string[] = [];

const tally = (lines: number, inStock: number, low = 0) => ({
  lines,
  in_stock: inStock,
  low,
  out: lines - inStock,
  qty_available: 100,
  qty_free: 50,
});

const summary: WarehouseSummary = {
  source: "demo",
  demo: true,
  imported_at: new Date().toISOString(),
  row_count: 3,
  total: tally(3, 2, 1),
  categories: [
    { category: "pipes", ...tally(0, 0) },
    { category: "flanges", ...tally(0, 0) },
    { category: "elbows", ...tally(3, 2, 1) },
    { category: "fittings", ...tally(0, 0) },
    { category: "valves", ...tally(0, 0) },
    { category: "gaskets", ...tally(0, 0) },
    { category: "other", ...tally(0, 0) },
  ],
  plants: [{ plant: "PP01", ...tally(3, 2, 1) }],
};

const item = (id: number, code: string, description: string, free: number): WarehouseItemsPage["items"][number] => ({
  id,
  material_code: code,
  description,
  category: "elbows",
  type: "ELBOW 90 LR",
  size_in: "4",
  spec: "S80S 304L",
  unit: "PC",
  qty_available: 26,
  qty_free: free,
  plant: "PP01",
  bin: "WP04 - DDP 184",
});

beforeAll(async () => {
  Object.assign(globalThis, {
    window,
    document: window.document,
    HTMLElement: window.HTMLElement,
    Element: window.Element,
    Node: window.Node,
    DocumentFragment: window.DocumentFragment,
    NodeFilter: window.NodeFilter,
    // Radix's dialog sends its own events; Node's classes are not this window's.
    Event: window.Event,
    CustomEvent: window.CustomEvent,
    MutationObserver: window.MutationObserver,
    getComputedStyle: window.getComputedStyle.bind(window),
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, "navigator", { value: window.navigator, configurable: true });
  // Radix (select, checkbox) checks element and event classes by name.
  const scope = globalThis as Record<string, unknown>;
  const dom = window as unknown as Record<string, unknown>;
  for (const name of Object.getOwnPropertyNames(dom))
    if (/^(HTML\w*Element|SVG\w*Element|\w*Event|Text|Range)$/.test(name) && !(name in scope)) scope[name] = dom[name];
  const { createApiClient, setApiClient } = await import("../../../lib/api-client");
  setApiClient(
    createApiClient({
      apiBase: "/plaza/api",
      getToken: async () => "t",
      fetch: async (url) => {
        urls.push(url);
        if (url.endsWith("/warehouse/summary")) return Response.json(summary);
        if (url.includes("/warehouse/items")) {
          const page: WarehouseItemsPage = url.includes("cursor=2")
            ? { items: [item(3, "I9L3", "ELBOW 90' LR WPB S40 2\" BW", 0)], next_cursor: null }
            : {
                items: [item(1, "I9L1", "ELBOW 90' LR 304/LS S80s 4\" TKB", 7), item(2, "I9L2", "ELBOW 45 LR", 40)],
                next_cursor: "2",
              };
          return Response.json(page);
        }
        return new Response(null, { status: 404 });
      },
    }),
  );
});
afterAll(() => window.close());

async function mount(kind: "rack" | "terminal") {
  const [{ act, createElement }, { createRoot }, { QueryClient, QueryClientProvider }, panels] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("@tanstack/react-query"),
    import("./warehouse-panels"),
  ]);
  const room = roomById("warehouse");
  const object = room.objects.find((o) => (kind === "rack" ? o.id === "rack-elbows" : o.id === "terminal"))!;
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Panel = kind === "rack" ? panels.RackPanel : panels.StockTerminalPanel;
  await act(async () =>
    root.render(
      createElement(QueryClientProvider, { client }, createElement(Panel, { object, room, onClose: () => {} })),
    ),
  );
  return { host, act, unmount: () => act(async () => root.unmount()) };
}

test("a rack shows its category's counts, the demo banner, and its lines with chips", async () => {
  const { host, act, unmount } = await mount("rack");
  await vi.waitFor(() => expect(host.textContent).toContain("I9L1"));
  const text = host.textContent ?? "";
  expect(text).toContain("Demo data.");
  expect(text).toContain("67%");
  expect(text).toContain("Low stock");
  expect(urls.some((url) => url.includes("category=elbows"))).toBe(true);

  // Each line shows its product, small and lazy; a tap opens it large.
  const pictures = [...host.querySelectorAll("td img")];
  expect(pictures[0]?.getAttribute("src")).toMatch(/\/public\/cards\/thumb\/elbow90-ss\.webp\?v=/);
  expect(pictures.every((img) => img.getAttribute("loading") === "lazy" && img.getAttribute("width"))).toBe(true);
  await act(async () => (pictures[0]!.closest("button") as HTMLButtonElement).click());
  const dialog = document.querySelector('[role="dialog"]')!;
  expect(dialog.textContent).toContain("90° elbow, stainless steel. A model of the product");
  expect(dialog.querySelector("img")?.getAttribute("src")).toMatch(/\/public\/cards\/art\/elbow90-ss\.webp\?v=/);
  await act(async () =>
    [...dialog.querySelectorAll("button")].find((button) => button.textContent === "Close")!.click(),
  );

  // Show more loads the next page and appends it.
  const more = [...host.querySelectorAll("button")].find((button) => button.textContent === "Show more")!;
  await act(async () => more.click());
  await vi.waitFor(() => expect(host.textContent).toContain("I9L3"));
  expect(host.textContent).toContain("Out of stock");
  await unmount();
});

test("the terminal lists every category's bars and searches all stock", async () => {
  urls.length = 0;
  const { host, unmount } = await mount("terminal");
  await vi.waitFor(() => expect(host.textContent).toContain("All plants"));
  expect(host.textContent).toContain("Elbows");
  expect(host.querySelector('input[aria-label="Search stock"]')?.getAttribute("placeholder")).toBe("Search all stock");
  await vi.waitFor(() => expect(urls.some((url) => url.includes("/warehouse/items?limit=50"))).toBe(true));
  await unmount();
});
